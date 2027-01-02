import { query, queryOne, transaction } from "../../db.js";
import { CURRENCIES } from "../../../src/data/passes.js";
import { passFor } from "./plans.js";

// GST invoices. One per captured payment, issued in the same transaction as the grant
// (settle.js) so a paid pass always has its invoice and numbers never skip.
//
// The seller's details come from settings (see .env.example, "Invoices"). Until the
// required ones are set, invoicing is off: nothing is issued and the reconciliation
// sweep issues the missed ones later, in payment order, once it is switched on.
//
// Tax treatment (confirm with your accountant):
//   INR: a tax invoice. The buyer's state is not collected, so the place of supply is
//        taken as the seller's state and the GST is shown as CGST + SGST, half each.
//   USD: an export invoice under the seller's LUT, without GST.

const REQUIRED = ["INVOICE_SELLER_NAME", "INVOICE_GSTIN", "INVOICE_ADDRESS", "INVOICE_STATE"];
const GSTIN = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;

// The seller as invoices print it, or null when invoicing is not configured.
export function invoiceSeller(env = process.env) {
  if (REQUIRED.some((key) => !String(env[key] ?? "").trim())) return null;
  const gstin = env.INVOICE_GSTIN.trim().toUpperCase();
  if (!GSTIN.test(gstin)) {
    console.error("[invoices] INVOICE_GSTIN is not a valid GSTIN; invoicing stays off.");
    return null;
  }
  return {
    name: env.INVOICE_SELLER_NAME.trim(),
    gstin,
    address: env.INVOICE_ADDRESS.trim(),
    state: env.INVOICE_STATE.trim(),
    stateCode: gstin.slice(0, 2),
    lut: String(env.INVOICE_LUT ?? "").trim() || null,
    email: String(env.INVOICE_CONTACT_EMAIL ?? "").trim() || null,
    prefix: String(env.INVOICE_PREFIX ?? "DR").trim() || "DR",
  };
}

// Invoices are dated in India time, whatever the server's clock zone.
export function indiaDate(now = new Date()) {
  return new Date(now.getTime() + 330 * 60_000).toISOString().slice(0, 10);
}

// The Indian financial year a date falls in: 2026-12-31 -> "2026-27", 2027-03-31 -> "2026-27".
export function financialYear(isoDate) {
  const [year, month] = isoDate.split("-").map(Number);
  const start = month >= 4 ? year : year - 1;
  return `${start}-${String((start + 1) % 100).padStart(2, "0")}`;
}

export function invoiceNumber(prefix, year, sequence) {
  return `${prefix}/${year}/${String(sequence).padStart(4, "0")}`;
}

// Splits a payment into the invoice's amounts. GST is split between CGST and SGST with
// any odd paisa on SGST, so the halves always add back to the tax charged.
export function invoiceAmounts({ currency, amountMinor, taxMinor }) {
  if (currency !== "INR") {
    return { kind: "export_invoice", taxable: amountMinor, cgst: 0, sgst: 0, igst: 0, total: amountMinor };
  }
  const cgst = Math.floor(taxMinor / 2);
  return { kind: "tax_invoice", taxable: amountMinor - taxMinor, cgst, sgst: taxMinor - cgst, igst: 0, total: amountMinor };
}

const INVOICEABLE = ["captured", "partially_refunded"];

// Issues the invoice for a captured payment inside the caller's transaction. Returns the
// invoice, the existing one if it was already issued, or null when invoicing is off.
export async function issueInvoice(tx, paymentId, { now = new Date(), seller = invoiceSeller() } = {}) {
  if (!seller) return null;
  const existing = await tx.queryOne(`select ${PUBLIC_COLUMNS} from invoices where payment_id = $1`, [paymentId]);
  if (existing) return existing;

  const payment = await tx.queryOne(
    `select p.id, p.user_id, p.plan_code, p.term_months, p.currency, p.amount_minor, p.tax_minor, p.status,
            p.granted_from::text as granted_from, p.granted_until::text as granted_until,
            p.razorpay_payment_id, p.method, u.email, u.display_name
       from payments p join users u on u.id = p.user_id
      where p.id = $1`,
    [paymentId]
  );
  // A pass that was partly refunded was still sold; a full refund or an open review was not.
  if (!payment || !INVOICEABLE.includes(payment.status)) return null;

  const issuedOn = indiaDate(now);
  const year = financialYear(issuedOn);
  const counter = await tx.queryOne(
    `insert into invoice_counters (financial_year, last_number) values ($1, 1)
     on conflict (financial_year) do update set last_number = invoice_counters.last_number + 1
     returning last_number`,
    [year]
  );
  const amounts = invoiceAmounts({ currency: payment.currency, amountMinor: payment.amount_minor, taxMinor: payment.tax_minor });
  const pass = passFor(payment.plan_code);
  const line = {
    description: `DesignRounds Plus · ${pass?.name ?? payment.plan_code}`,
    detail: `Access ${payment.granted_from} to ${payment.granted_until} (${payment.term_months} month${payment.term_months === 1 ? "" : "s"})`,
    gstRatePercent: amounts.kind === "tax_invoice" ? Math.round(CURRENCIES.INR.taxRate * 100) : 0,
    quantity: 1,
    paymentId: payment.razorpay_payment_id,
    method: payment.method,
  };
  const buyer = {
    name: payment.display_name || null,
    email: payment.email,
    placeOfSupply: payment.currency === "INR" ? `${seller.state} (${seller.stateCode})` : "Outside India",
  };
  const { prefix, ...sellerOnInvoice } = seller;
  return tx.queryOne(
    `insert into invoices (payment_id, user_id, number, financial_year, sequence, kind, issued_on, currency,
                           taxable_minor, cgst_minor, sgst_minor, igst_minor, total_minor, seller, buyer, line)
     values ($1, $2, $3, $4, $5, $6, $7::date, $8, $9, $10, $11, $12, $13, $14::jsonb, $15::jsonb, $16::jsonb)
     returning ${PUBLIC_COLUMNS}`,
    [payment.id, payment.user_id, invoiceNumber(prefix, year, counter.last_number), year, counter.last_number, amounts.kind,
      issuedOn, payment.currency, amounts.taxable, amounts.cgst, amounts.sgst, amounts.igst, amounts.total,
      JSON.stringify(sellerOnInvoice), JSON.stringify(buyer), JSON.stringify(line)]
  );
}

// Issues invoices for captured payments that have none, oldest capture first, so numbers
// follow the order of sale. Used by the sweep, e.g. after invoicing is first switched on.
export async function issueMissingInvoices({ now = new Date(), limit = 200 } = {}) {
  const seller = invoiceSeller();
  if (!seller) return { issued: 0, skipped: "not_configured" };
  const missing = await query(
    `select p.id from payments p left join invoices i on i.payment_id = p.id
      where p.status in ('captured', 'partially_refunded') and p.user_id is not null and i.id is null
      order by p.captured_at nulls last, p.created_at
      limit $1`,
    [limit]
  );
  let issued = 0;
  for (const { id } of missing) {
    const invoice = await transaction((tx) => issueInvoice(tx, id, { now, seller }));
    if (invoice) issued += 1;
  }
  return { issued };
}

const PUBLIC_COLUMNS = `id, number, kind, issued_on::text as issued_on, currency, taxable_minor, cgst_minor, sgst_minor,
  igst_minor, total_minor, seller, buyer, line, payment_id, user_id`;

export function listInvoices(userId) {
  return query(`select ${PUBLIC_COLUMNS} from invoices where user_id = $1 order by issued_on desc, sequence desc`, [userId]);
}

export function findInvoice(id) {
  return queryOne(`select ${PUBLIC_COLUMNS} from invoices where id = $1`, [id]);
}
