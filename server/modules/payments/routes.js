import crypto from "node:crypto";
import express from "express";
import { z } from "zod";
import { query, queryOne } from "../../db.js";
import { createLimiter, HttpError, parse, route } from "../../http.js";
import { isAdmin, requireAdmin, requireUser } from "../identity.js";
import { confirmCaptures } from "./confirm.js";
import { gateway, publicKeyId } from "./gateway.js";
import { renderInvoicePdf } from "./invoice-pdf.js";
import { findInvoice, listInvoices } from "./invoices.js";
import { passFor, priceFor, SUPPORTED_CURRENCIES } from "./plans.js";
import { reconcilePayments } from "./reconcile.js";
import { requestCurrency } from "./region.js";
import { requestRefund } from "./refunds.js";
import { applyRefundProcessed, markFailed, markRefundFailed } from "./settle.js";
import { confirmationSources } from "./sources.js";
import { SETTLABLE } from "./states.js";

// HTTP surface of the payments module. The webhook is split out because it must read the
// raw body (the signature covers the exact bytes), so it is mounted before the JSON parser.

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const orderLimiter = createLimiter({ name: "user-payment-order", windowMs: 10 * 60_000, max: 10 });
const checkLimiter = createLimiter({ name: "user-payment-check", windowMs: 10 * 60_000, max: 60 });

// A payment that gave (and still gives) Plus access: captured, or only partly refunded.
const grantedPayment = (payment) => Boolean(payment?.granted_until) && ["captured", "partially_refunded"].includes(payment.status);

// Razorpay refused our request (credentials, validation or an outage). The learner gets a
// generic 500; the detail goes to the log. Auth failures are 500 too, not 401: a 401 would
// look like "sign in" to the learner.
function providerFailure(error) {
  console.error("[payments] Razorpay request failed:", error?.statusCode ?? "", error?.error?.description ?? error?.message ?? error);
  return new HttpError(500, "PAYMENT_PROVIDER_ERROR", "We couldn't start the payment. Try again in a moment.");
}

// currency is what the page showed the buyer. The server charges in the visitor's own
// currency regardless; the field only lets it refuse when the two differ.
const orderBody = z.object({
  planCode: z.string().trim().min(1).max(40),
  currency: z.enum(SUPPORTED_CURRENCIES).optional(),
});
const verifyBody = z.object({
  razorpay_order_id: z.string().trim().min(1).max(100),
  razorpay_payment_id: z.string().trim().min(1).max(100),
  razorpay_signature: z.string().trim().min(1).max(256),
});
const refundBody = z.object({
  requestId: z.string().trim().min(8).max(80),
  amountMinor: z.number().int().positive().optional(),
  reason: z.string().trim().min(3).max(200),
});

export const paymentsWebhookRouter = express.Router();

paymentsWebhookRouter.post("/payments/webhooks", express.raw({ type: "application/json", limit: "256kb" }), route(async (req, res) => {
  const eventId = req.get("x-razorpay-event-id");
  if (!eventId || !Buffer.isBuffer(req.body)) throw new HttpError(400, "INVALID_REQUEST", "Missing event id.");
  confirmationSources.webhook.authenticate({ rawBody: req.body, signature: req.get("x-razorpay-signature") });

  let event;
  try {
    event = JSON.parse(req.body.toString("utf8"));
  } catch {
    throw new HttpError(400, "INVALID_REQUEST", "Malformed event.");
  }
  const outcome = await handleWebhook(event, eventId);
  res.json({ received: true, outcome });
}));

// Dispatches a verified event to the matching strategy. Unknown events are acknowledged
// so Razorpay stops retrying them.
async function handleWebhook(event, eventId) {
  switch (event.event) {
    case "payment.captured":
    case "order.paid": {
      const results = await confirmCaptures(confirmationSources.webhook.facts(event), { source: "webhook", eventId });
      return results.map((result) => result.outcome).join(",") || "ignored";
    }
    case "payment.failed": {
      const payment = event.payload?.payment?.entity;
      if (!payment?.order_id) return "ignored";
      await markFailed(payment.order_id, eventId);
      return "failed";
    }
    case "refund.processed": {
      const refund = event.payload?.refund?.entity;
      if (!refund) return "ignored";
      await applyRefundProcessed({ id: refund.id, paymentId: refund.payment_id, amount: refund.amount, notes: refund.notes }, { eventId });
      return "refund_applied";
    }
    case "refund.failed": {
      const refund = event.payload?.refund?.entity;
      if (!refund) return "ignored";
      await markRefundFailed({ id: refund.id }, refund.error_description ?? null);
      return "refund_failed";
    }
    default:
      return "ignored";
  }
}

export const paymentsRouter = express.Router();

// Which currency this visitor pays in, from where the request comes from (see region.js).
// It depends on the caller's IP address, so no cache may keep it.
paymentsRouter.get("/payments/pricing", route(async (req, res) => {
  res.set("Cache-Control", "private, no-store");
  res.json({ currency: requestCurrency(req) });
}));

// Creates the Razorpay order and our row for it. The browser names a pass; the server
// picks the currency from the visitor's location and decides the amount, GST included.
paymentsRouter.post("/payments/orders", requireUser, route(async (req, res) => {
  const { planCode, currency: shown } = parse(orderBody, req.body);
  const pass = passFor(planCode);
  if (!pass) throw new HttpError(400, "INVALID_REQUEST", "planCode: unknown pass.");
  const currency = requestCurrency(req);
  if (shown && shown !== currency) {
    throw new HttpError(409, "PRICE_REGION_CHANGED", "Your location changed since this page loaded, so the price did too. Reload the page to see your price.");
  }
  const price = priceFor(pass, currency);
  if (!price) throw new HttpError(400, "INVALID_REQUEST", "currency: this pass isn't sold in that currency.");
  if (!(await orderLimiter(req.user.id))) throw new HttpError(429, "RATE_LIMITED", "Too many payment attempts. Try again in a few minutes.");

  const client = gateway();
  const keyId = publicKeyId();
  let order;
  try {
    order = await client.createOrder({
      amount: price.total,
      currency,
      receipt: crypto.randomUUID(),
      notes: { user_id: req.user.id, plan_code: pass.code },
    });
  } catch (error) {
    throw providerFailure(error);
  }
  await query(
    `insert into payments (user_id, plan_code, term_months, amount_minor, tax_minor, currency, razorpay_order_id)
     values ($1, $2, $3, $4, $5, $6, $7)`,
    [req.user.id, pass.code, pass.termMonths, price.total, price.tax, currency, order.id]
  );
  res.status(201).json({ keyId, orderId: order.id, amount: price.total, currency, label: pass.name });
}));

// The browser's Checkout callback. Proves the payment is ours, then settles it. The
// webhook and the sweep are the backstops if this response never arrives.
paymentsRouter.post("/payments/verify", requireUser, route(async (req, res) => {
  const body = parse(verifyBody, req.body);
  const owner = await queryOne("select user_id from payments where razorpay_order_id = $1", [body.razorpay_order_id]);
  if (!owner || owner.user_id !== req.user.id) throw new HttpError(404, "NOT_FOUND", "No such order.");

  const captures = await confirmationSources.checkout.facts({
    orderId: body.razorpay_order_id,
    paymentId: body.razorpay_payment_id,
    signature: body.razorpay_signature,
  });
  if (captures.some((capture) => capture.status !== "captured")) {
    throw new HttpError(409, "PAYMENT_NOT_CAPTURED", "This payment isn't complete yet. Your access will update once Razorpay confirms it.");
  }
  const [result] = await confirmCaptures(captures, { source: "checkout" });
  // "Already settled" is a success only if that settlement granted access: a mismatched
  // capture is settled too, into review and a refund.
  if (result.outcome === "granted" || (result.outcome === "already_settled" && grantedPayment(result.payment))) {
    res.json({
      verified: true,
      status: result.outcome === "granted" ? "granted" : "already_granted",
      planExpiresAt: result.payment?.granted_until ?? null,
    });
    return;
  }
  throw new HttpError(409, "PAYMENT_NOT_FULFILLED", "We couldn't complete this payment. It will be refunded.");
}));

// Asks Razorpay about one of the signed-in user's own orders and settles any capture it
// finds. The checkout calls this when /payments/verify failed after the customer paid (a
// slow bank, a dropped connection), so the page can wait for the real result instead of
// offering to pay again. The webhook and the daily sweep settle the same order anyway.
paymentsRouter.post("/payments/orders/:orderId/check", requireUser, route(async (req, res) => {
  const orderId = String(req.params.orderId);
  if (!/^order_[A-Za-z0-9]{6,40}$/.test(orderId)) throw new HttpError(404, "NOT_FOUND", "No such order.");
  const owner = await queryOne("select user_id, status from payments where razorpay_order_id = $1", [orderId]);
  if (!owner || owner.user_id !== req.user.id) throw new HttpError(404, "NOT_FOUND", "No such order.");
  if (!(await checkLimiter(req.user.id))) throw new HttpError(429, "RATE_LIMITED", "Too many checks. Try again in a few minutes.");

  if (SETTLABLE.includes(owner.status)) {
    let captures;
    try {
      captures = await confirmationSources.reconciliation.facts({ orderId });
    } catch (error) {
      throw providerFailure(error);
    }
    await confirmCaptures(captures, { source: "reconciliation" });
  }
  const payment = await queryOne("select status, granted_until::text as granted_until from payments where razorpay_order_id = $1", [orderId]);
  res.set("Cache-Control", "private, no-store");
  res.json({
    state: grantedPayment(payment) ? "granted" : SETTLABLE.includes(payment.status) && payment.status !== "needs_review" ? "pending" : "unfulfilled",
    planExpiresAt: grantedPayment(payment) ? payment.granted_until : null,
  });
}));

// Admin: refund a payment, in full or in part. Repeating a request with the same requestId is safe.
paymentsRouter.post("/admin/payments/:id/refund", requireAdmin, route(async (req, res) => {
  if (!UUID.test(req.params.id)) throw new HttpError(404, "NOT_FOUND", "No such payment.");
  const body = parse(refundBody, req.body);
  const row = await requestRefund({
    paymentId: req.params.id,
    requestId: body.requestId,
    amount: body.amountMinor ?? null,
    reason: body.reason,
  });
  console.log(`[admin] ${req.user.id} requested a refund on payment ${req.params.id}`);
  res.status(202).json({ refund: { id: row.id, status: row.status, amountMinor: row.amount_minor, reason: row.reason, failureNote: row.failure_note ?? null } });
}));

// Admin: payments for review, optionally filtered by status.
const STATUSES = ["created", "failed", "expired", "captured", "needs_review", "partially_refunded", "refunded"];
paymentsRouter.get("/admin/payments", requireAdmin, route(async (req, res) => {
  const status = typeof req.query.status === "string" && STATUSES.includes(req.query.status) ? req.query.status : null;
  const rows = await query(
    `select p.id, p.status, p.plan_code, p.currency, p.amount_minor, p.tax_minor, p.refunded_minor, p.review_note,
            p.razorpay_order_id, p.razorpay_payment_id, p.granted_until::text as granted_until,
            p.created_at::text as created_at, u.email
       from payments p left join users u on u.id = p.user_id
      where ($1::text is null or p.status = $1)
      order by p.created_at desc limit 200`,
    [status]
  );
  res.json({ payments: rows });
}));

// A CSV cell. Quoted when needed, and a leading = + - @ is defused so a spreadsheet
// never runs a customer's text as a formula.
function csvCell(value) {
  let text = value === null || value === undefined ? "" : String(value);
  if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}
const major = (minor) => (minor === null || minor === undefined ? "" : (minor / 100).toFixed(2));
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

// Admin: every payment as CSV, for the accountant. Optional from/to (YYYY-MM-DD, India
// time, inclusive) on the payment's creation date. Amounts are in rupees or dollars.
paymentsRouter.get("/admin/payments/export.csv", requireAdmin, route(async (req, res) => {
  const from = ISO_DATE.test(req.query.from ?? "") ? req.query.from : null;
  const to = ISO_DATE.test(req.query.to ?? "") ? req.query.to : null;
  const rows = await query(
    `select ((p.created_at at time zone 'UTC') + interval '330 minutes')::date::text as payment_date, p.status, p.plan_code, u.email,
            p.currency, p.amount_minor, p.tax_minor, p.refunded_minor, p.method,
            coalesce(u.email, i.buyer->>'email') as email_or_invoice, i.number as invoice_number, i.issued_on::text as invoice_date, i.kind as invoice_kind,
            i.taxable_minor, i.cgst_minor, i.sgst_minor, i.igst_minor,
            p.granted_from::text as access_from, p.granted_until::text as access_until,
            p.razorpay_order_id, p.razorpay_payment_id
       from payments p left join users u on u.id = p.user_id
       left join invoices i on i.payment_id = p.id
      where ($1::date is null or ((p.created_at at time zone 'UTC') + interval '330 minutes')::date >= $1::date)
        and ($2::date is null or ((p.created_at at time zone 'UTC') + interval '330 minutes')::date <= $2::date)
      order by p.created_at`,
    [from, to]
  );
  const header = ["Payment date", "Status", "Pass", "Customer email", "Currency", "Amount paid", "GST included", "Taxable value",
    "CGST", "SGST", "IGST", "Refunded", "Method", "Invoice number", "Invoice date", "Invoice type", "Access from", "Access until",
    "Razorpay order", "Razorpay payment"];
  const lines = rows.map((row) => [
    row.payment_date, row.status, row.plan_code, row.email ?? row.email_or_invoice ?? "(account deleted)", row.currency, major(row.amount_minor), major(row.tax_minor),
    major(row.taxable_minor ?? (row.amount_minor - row.tax_minor)), major(row.cgst_minor), major(row.sgst_minor), major(row.igst_minor),
    major(row.refunded_minor), row.method, row.invoice_number, row.invoice_date, row.invoice_kind, row.access_from, row.access_until,
    row.razorpay_order_id, row.razorpay_payment_id,
  ].map(csvCell).join(","));
  const name = `designrounds-payments${from ? `-from-${from}` : ""}${to ? `-to-${to}` : ""}.csv`;
  res.set("Content-Type", "text/csv; charset=utf-8");
  res.set("Content-Disposition", `attachment; filename="${name}"`);
  res.set("Cache-Control", "private, no-store");
  res.send(`\ufeff${[header.join(","), ...lines].join("\r\n")}\r\n`);
}));

// The signed-in user's invoices, newest first.
paymentsRouter.get("/payments/invoices", requireUser, route(async (req, res) => {
  const rows = await listInvoices(req.user.id);
  res.set("Cache-Control", "private, no-store");
  res.json({
    invoices: rows.map((row) => ({ id: row.id, number: row.number, issuedOn: row.issued_on, currency: row.currency,
      totalMinor: row.total_minor, description: row.line.description })),
  });
}));

// The signed-in user's paid orders, newest first, each with its invoice when one was issued.
// Orders that never took money (created, failed, expired) are left out.
paymentsRouter.get("/payments/orders", requireUser, route(async (req, res) => {
  const rows = await query(
    `select p.razorpay_order_id, p.plan_code, p.status, p.currency, p.amount_minor, p.captured_minor, p.refunded_minor,
            p.granted_from::text as granted_from, p.granted_until::text as granted_until,
            (((coalesce(p.captured_at, p.created_at)) at time zone 'UTC') + interval '330 minutes')::date::text as paid_on,
            i.id as invoice_id, i.number as invoice_number
       from payments p left join invoices i on i.payment_id = p.id
      where p.user_id = $1 and p.status in ('captured', 'partially_refunded', 'refunded', 'needs_review')
      order by coalesce(p.captured_at, p.created_at) desc`,
    [req.user.id]
  );
  res.set("Cache-Control", "private, no-store");
  res.json({
    orders: rows.map((row) => ({
      orderId: row.razorpay_order_id,
      pass: passFor(row.plan_code)?.name ?? row.plan_code,
      status: row.status,
      paidOn: row.paid_on,
      currency: row.currency,
      amountMinor: row.captured_minor ?? row.amount_minor,
      refundedMinor: row.refunded_minor,
      accessFrom: row.granted_from,
      accessUntil: row.granted_until,
      invoice: row.invoice_id ? { id: row.invoice_id, number: row.invoice_number } : null,
    })),
  });
}));

// One invoice as a PDF, for its owner or an admin.
paymentsRouter.get("/payments/invoices/:id/pdf", requireUser, route(async (req, res) => {
  if (!UUID.test(req.params.id)) throw new HttpError(404, "NOT_FOUND", "No such invoice.");
  const invoice = await findInvoice(req.params.id);
  if (!invoice || (invoice.user_id !== req.user.id && !isAdmin(req.user))) throw new HttpError(404, "NOT_FOUND", "No such invoice.");
  res.set("Content-Type", "application/pdf");
  res.set("Content-Disposition", `attachment; filename="invoice-${invoice.number.replace(/[^A-Za-z0-9-]+/g, "-")}.pdf"`);
  res.set("Cache-Control", "private, no-store");
  res.send(renderInvoicePdf(invoice));
}));

// Scheduled sweep. GET because Vercel Cron only sends GET (as for /internal/maintenance).
// Authenticated with the same bearer secret as the maintenance job; without CRON_SECRET
// the endpoint does not exist.
paymentsRouter.get("/internal/payments/reconcile", route(async (req, res) => {
  const secret = process.env.CRON_SECRET;
  if (!secret) throw new HttpError(404, "NOT_FOUND", "Not found.");
  const expected = Buffer.from(`Bearer ${secret}`);
  const given = Buffer.from(req.get("authorization") || "");
  if (given.length !== expected.length || !crypto.timingSafeEqual(given, expected)) {
    throw new HttpError(401, "AUTH_REQUIRED", "Sign in to continue.");
  }
  res.json(await reconcilePayments());
}));
