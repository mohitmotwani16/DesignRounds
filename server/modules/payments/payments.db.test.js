import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";

// Real database behaviour: a throwaway embedded Postgres, migrated from scratch.
const dataDir = await mkdtemp(path.join(os.tmpdir(), "dr-payments-"));
process.env.PGLITE_DIR = dataDir;
const db = await import("../../db.js");
const { setGateway, resetGateway } = await import("./gateway.js");
const { confirmCaptures } = await import("./confirm.js");
const { settleCapture, applyRefundProcessed, expireOrder } = await import("./settle.js");
const { requestRefund } = await import("./refunds.js");
const { reconcilePayments } = await import("./reconcile.js");
const { moveStatus, PAYMENT_COLUMNS } = await import("./states.js");

let refundCalls = [];
let orderPayments = {};
let refundsByPayment = {};

before(async () => {
  process.env.RAZORPAY_KEY_ID = "rzp_test_dbsuite";
  process.env.RAZORPAY_KEY_SECRET = "testsecret";
  await db.connect({ migrate: true });
  setGateway({
    keyId: "rzp_test_x",
    createRefund: async (paymentId, params) => {
      refundCalls.push({ paymentId, ...params });
      return { id: `rfnd_${refundCalls.length}`, status: "pending" };
    },
    fetchOrderPayments: async (orderId) => orderPayments[orderId] ?? [],
    fetchPaymentRefunds: async (paymentId) => refundsByPayment[paymentId] ?? [],
  });
});

after(async () => {
  resetGateway();
  await db.close();
  await rm(dataDir, { recursive: true, force: true });
});

let seq = 0;
async function newUser(label = "u") {
  seq += 1;
  const row = await db.queryOne(
    "insert into users (email, plan) values ($1, 'free') returning id",
    [`${label}-${seq}-${Date.now()}@example.test`]
  );
  return row.id;
}

async function newOrder(userId, planCode = "plus-test") {
  seq += 1;
  const orderId = `order_T${seq}${Date.now()}`;
  const row = await db.queryOne(
    `insert into payments (user_id, plan_code, term_months, amount_minor, currency, razorpay_order_id)
     values ($1, $2, 1, 100, 'INR', $3) returning id`,
    [userId, planCode, orderId]
  );
  return { paymentRowId: row.id, orderId };
}

const capture = (orderId, paymentId, overrides = {}) => ({
  orderId, paymentId, status: "captured", amount: 100, currency: "INR", method: "upi", ...overrides,
});

const payment = (id) => db.queryOne(`select ${PAYMENT_COLUMNS} from payments where id = $1`, [id]);
const user = (id) => db.queryOne("select plan, plan_expires_at::text as plan_expires_at from users where id = $1", [id]);

test("concurrent confirmations from checkout, webhook and sweep grant exactly once", async () => {
  const userId = await newUser("race");
  const { paymentRowId, orderId } = await newOrder(userId);
  const facts = capture(orderId, `pay_race${seq}`);

  const results = await Promise.all([
    settleCapture(facts, { source: "checkout" }),
    settleCapture(facts, { source: "webhook", eventId: `evt_race_${seq}` }),
    settleCapture(facts, { source: "reconciliation" }),
  ]);
  const outcomes = results.map((result) => result.outcome).sort();
  assert.deepEqual(outcomes, ["already_settled", "already_settled", "granted"]);

  const settled = await payment(paymentRowId);
  assert.equal(settled.status, "captured");
  assert.ok(settled.granted_from && settled.granted_until);
  const access = await user(userId);
  assert.equal(access.plan, "plus");
  assert.equal(access.plan_expires_at, settled.granted_until, "access ends exactly where the grant says");
});

test("a pass bought while Plus stacks from the day after current access ends", async () => {
  const userId = await newUser("stack");
  const first = await newOrder(userId);
  await settleCapture(capture(first.orderId, `pay_s1_${seq}`), { source: "checkout" });
  const firstRow = await payment(first.paymentRowId);

  const second = await newOrder(userId);
  await settleCapture(capture(second.orderId, `pay_s2_${seq}`), { source: "checkout" });
  const secondRow = await payment(second.paymentRowId);

  assert.equal(secondRow.granted_from, addOneDay(firstRow.granted_until));
  assert.equal((await user(userId)).plan_expires_at, secondRow.granted_until);
});

test("an amount mismatch is never granted: it is flagged and refunded", async () => {
  const userId = await newUser("mismatch");
  const { paymentRowId, orderId } = await newOrder(userId);
  const before = refundCalls.length;

  const [result] = await confirmCaptures([capture(orderId, `pay_mm_${seq}`, { amount: 500 })], { source: "webhook", eventId: `evt_mm_${seq}` });
  assert.equal(result.outcome, "unfulfilled");

  const row = await payment(paymentRowId);
  assert.equal(row.status, "needs_review");
  assert.equal(row.granted_until, null);
  assert.equal((await user(userId)).plan, "free");
  assert.equal(refundCalls.length, before + 1, "the captured money goes back");
  assert.equal(refundCalls.at(-1).amount, 500);
  assert.match(row.review_note, /did not match the order/);
});

test("a second capture on a settled order is refunded and never granted again", async () => {
  const userId = await newUser("dup");
  const { paymentRowId, orderId } = await newOrder(userId);
  const original = `pay_orig_${seq}`;
  await settleCapture(capture(orderId, original), { source: "checkout" });
  const until = (await payment(paymentRowId)).granted_until;
  const before = refundCalls.length;

  const [result] = await confirmCaptures([capture(orderId, `pay_extra_${seq}`)], { source: "webhook", eventId: `evt_dup_${seq}` });
  assert.equal(result.outcome, "unfulfilled");
  assert.equal(refundCalls.length, before + 1);
  assert.equal(refundCalls.at(-1).paymentId, `pay_extra_${seq}`);

  const row = await payment(paymentRowId);
  assert.equal(row.razorpay_payment_id, original);
  assert.equal(row.granted_until, until, "access did not change");
});

test("a full refund takes back the pass it paid for", async () => {
  const userId = await newUser("revoke");
  const { paymentRowId, orderId } = await newOrder(userId);
  const paymentId = `pay_rv_${seq}`;
  await settleCapture(capture(orderId, paymentId), { source: "checkout" });
  assert.equal((await user(userId)).plan, "plus");

  const requested = await requestRefund({ paymentId: paymentRowId, requestId: `req-revoke-${seq}`, reason: "test refund" });
  const refund = await db.queryOne("select status, razorpay_refund_id from refunds where id = $1", [requested.id]);
  assert.equal(refund.status, "pending");
  const outcome = await applyRefundProcessed({ id: refund.razorpay_refund_id, paymentId, amount: 100 }, { eventId: `evt_rv_${seq}` });
  assert.equal(outcome.outcome, "processed");
  assert.equal(outcome.policy, "revoke-grant");

  const row = await payment(paymentRowId);
  assert.equal(row.status, "refunded");
  assert.equal(row.refunded_minor, 100);
  assert.equal((await user(userId)).plan, "free", "the grant started today, so it ends before today");
});

test("a partial refund keeps access and leaves a review note", async () => {
  const userId = await newUser("partial");
  const { paymentRowId, orderId } = await newOrder(userId);
  const paymentId = `pay_pt_${seq}`;
  await settleCapture(capture(orderId, paymentId), { source: "checkout" });
  const until = (await payment(paymentRowId)).granted_until;

  await applyRefundProcessed({ id: `rfnd_pt_${seq}`, paymentId, amount: 40 }, { eventId: `evt_pt_${seq}` });
  const row = await payment(paymentRowId);
  assert.equal(row.status, "partially_refunded");
  assert.equal(row.refunded_minor, 40);
  assert.equal((await user(userId)).plan_expires_at, until);
  assert.match(row.review_note, /Partially refunded/);
});

test("a refund after a later purchase leaves access alone", async () => {
  const userId = await newUser("superseded");
  const older = await newOrder(userId);
  const olderPaymentId = `pay_old_${seq}`;
  await settleCapture(capture(older.orderId, olderPaymentId), { source: "checkout" });
  const newer = await newOrder(userId);
  await settleCapture(capture(newer.orderId, `pay_new_${seq}`), { source: "checkout" });
  const expiry = (await user(userId)).plan_expires_at;

  await applyRefundProcessed({ id: `rfnd_old_${seq}`, paymentId: olderPaymentId, amount: 100 }, { eventId: `evt_old_${seq}` });
  assert.equal((await user(userId)).plan_expires_at, expiry, "the later pass still stands");
  assert.match((await payment(older.paymentRowId)).review_note, /later purchase/);
});

test("refund requests are idempotent and cannot exceed what is left", async () => {
  const userId = await newUser("refund-idem");
  const { paymentRowId, orderId } = await newOrder(userId);
  await settleCapture(capture(orderId, `pay_ri_${seq}`), { source: "checkout" });
  const before = refundCalls.length;

  const first = await requestRefund({ paymentId: paymentRowId, requestId: `same-request-${seq}`, amount: 30, reason: "customer asked" });
  const again = await requestRefund({ paymentId: paymentRowId, requestId: `same-request-${seq}`, amount: 30, reason: "customer asked" });
  assert.equal(first.id, again.id);
  assert.equal(refundCalls.length, before + 1, "Razorpay was asked once");

  await assert.rejects(
    requestRefund({ paymentId: paymentRowId, requestId: `too-much-${seq}`, amount: 100, reason: "too much" }),
    (error) => error.status === 400
  );
});

test("the same webhook event applied twice changes nothing the second time", async () => {
  const userId = await newUser("dedupe");
  const { paymentRowId, orderId } = await newOrder(userId);
  const paymentId = `pay_dd_${seq}`;
  await settleCapture(capture(orderId, paymentId), { source: "checkout" });
  const refund = { id: `rfnd_dd_${seq}`, paymentId, amount: 20 };

  const first = await applyRefundProcessed(refund, { eventId: `evt_dd_${seq}` });
  const second = await applyRefundProcessed(refund, { eventId: `evt_dd_${seq}` });
  assert.equal(first.outcome, "processed");
  assert.equal(second.outcome, "already_processed");
  assert.equal((await payment(paymentRowId)).refunded_minor, 20);
});

test("the database refuses rows the rules forbid", async () => {
  const userId = await newUser("constraints");
  const { paymentRowId, orderId } = await newOrder(userId);
  await assert.rejects(
    db.query("update payments set status = 'captured' where id = $1", [paymentRowId]),
    /check constraint/i,
    "captured without a Razorpay payment id"
  );
  await assert.rejects(
    db.query("insert into payments (user_id, plan_code, term_months, amount_minor, razorpay_order_id) values ($1, 'plus-test', 1, 100, $2)", [userId, orderId]),
    /unique/i,
    "a second row for the same order"
  );
  await assert.rejects(
    db.query("update payments set refunded_minor = amount_minor + 1 where id = $1", [paymentRowId]),
    /check constraint/i,
    "refunding more than was paid"
  );
});

test("an illegal status move is refused inside the transaction", async () => {
  const userId = await newUser("illegal");
  const { paymentRowId, orderId } = await newOrder(userId);
  await settleCapture(capture(orderId, `pay_il_${seq}`), { source: "checkout" });
  await applyRefundProcessed({ id: `rfnd_il_${seq}`, paymentId: `pay_il_${seq}`, amount: 100 }, { eventId: `evt_il_${seq}` });
  await assert.rejects(
    db.transaction((tx) => moveStatus(tx, paymentRowId, ["refunded"], "captured")),
    /illegal payment transition/
  );
});

test("the sweep settles a capture whose callback and webhook were lost, and expires abandoned orders", async () => {
  const userId = await newUser("sweep");
  const stuck = await newOrder(userId);
  await db.query("update payments set created_at = now() - interval '11 minutes' where id = $1", [stuck.paymentRowId]);
  orderPayments[stuck.orderId] = [{ id: `pay_sw_${seq}`, order_id: stuck.orderId, status: "captured", amount: 100, currency: "INR", method: "card" }];

  const abandoned = await newOrder(userId);
  await db.query("update payments set created_at = now() - interval '25 hours' where id = $1", [abandoned.paymentRowId]);
  orderPayments[abandoned.orderId] = [];

  const report = await reconcilePayments();
  assert.ok(report.granted >= 1);
  assert.ok(report.expired >= 1);
  assert.equal((await payment(stuck.paymentRowId)).status, "captured");
  assert.equal((await payment(abandoned.paymentRowId)).status, "expired");
});

test("the sweep finds a refund Razorpay recorded but we never heard back about", async () => {
  const userId = await newUser("lost-refund");
  const { paymentRowId, orderId } = await newOrder(userId);
  const paymentId = `pay_lr_${seq}`;
  await settleCapture(capture(orderId, paymentId), { source: "checkout" });

  const refund = await requestRefund({ paymentId: paymentRowId, requestId: `lost-refund-${seq}`, amount: 25, reason: "lost reply" });
  await db.query("update refunds set created_at = now() - interval '6 minutes', status = 'requested', razorpay_refund_id = null where id = $1", [refund.id]);
  refundsByPayment[paymentId] = [{ id: `rfnd_lr_${seq}`, payment_id: paymentId, amount: 25, status: "processed", notes: { refund_id: refund.id } }];

  await reconcilePayments();
  const row = await db.queryOne("select status, razorpay_refund_id from refunds where id = $1", [refund.id]);
  assert.equal(row.status, "processed");
  assert.equal((await payment(paymentRowId)).refunded_minor, 25);
});

test("expireOrder never touches an order that has already moved on", async () => {
  const userId = await newUser("expire");
  const { paymentRowId, orderId } = await newOrder(userId);
  await settleCapture(capture(orderId, `pay_ex_${seq}`), { source: "checkout" });
  assert.equal((await expireOrder(paymentRowId)).outcome, "unchanged");
});

function addOneDay(isoDate) {
  const date = new Date(`${isoDate}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + 1);
  return date.toISOString().slice(0, 10);
}

// ------------------------------------------------------------------ invoices

const { issueInvoice, issueMissingInvoices, financialYear, indiaDate } = await import("./invoices.js");
const { renderInvoicePdf } = await import("./invoice-pdf.js");

const SELLER_ENV = {
  INVOICE_SELLER_NAME: "Example Labs LLP",
  INVOICE_GSTIN: "27AAAAA0000A1Z5",
  INVOICE_ADDRESS: "1 Test Street, Pune 411001",
  INVOICE_STATE: "Maharashtra",
  INVOICE_LUT: "AD270000000000X",
  INVOICE_PREFIX: "TST",
};
function withInvoicing(on) {
  for (const [key, value] of Object.entries(SELLER_ENV)) {
    if (on) process.env[key] = value;
    else delete process.env[key];
  }
}

// An order for a real pass at its real price (amount includes GST for INR).
async function pricedOrder(userId, { planCode = "plus-3m", currency = "INR", amount = 224082, tax = 34182 } = {}) {
  seq += 1;
  const orderId = `order_I${seq}${Date.now()}`;
  const row = await db.queryOne(
    `insert into payments (user_id, plan_code, term_months, amount_minor, tax_minor, currency, razorpay_order_id)
     values ($1, $2, 3, $3, $4, $5, $6) returning id`,
    [userId, planCode, amount, tax, currency, orderId]
  );
  return { paymentRowId: row.id, orderId, amount, currency };
}

const invoiceFor = (paymentRowId) => db.queryOne("select * from invoices where payment_id = $1", [paymentRowId]);

test("a grant issues a numbered GST invoice that splits the tax into CGST and SGST", async () => {
  withInvoicing(true);
  try {
    const userId = await newUser("inv");
    const { paymentRowId, orderId, amount } = await pricedOrder(userId);
    const [result] = await confirmCaptures([capture(orderId, `pay_inv${seq}`, { amount, method: "card" })], { source: "checkout" });
    assert.equal(result.outcome, "granted");
    const invoice = await invoiceFor(paymentRowId);
    const year = financialYear(indiaDate());
    assert.match(invoice.number, new RegExp(`^TST/${year}/\\d{4}$`));
    assert.equal(invoice.kind, "tax_invoice");
    assert.equal(invoice.taxable_minor, 189900);
    assert.equal(invoice.cgst_minor + invoice.sgst_minor, 34182);
    assert.equal(invoice.cgst_minor, 17091);
    assert.equal(invoice.total_minor, 224082);
    assert.equal(invoice.seller.gstin, "27AAAAA0000A1Z5");
    assert.equal(invoice.buyer.placeOfSupply, "Maharashtra (27)");
    assert.equal(invoice.line.gstRatePercent, 18);

    // Settling the same capture again issues nothing new.
    await confirmCaptures([capture(orderId, `pay_inv${seq}`, { amount, method: "card" })], { source: "webhook", eventId: `evt_inv_${seq}` });
    const count = await db.queryOne("select count(*)::int as n from invoices where payment_id = $1", [paymentRowId]);
    assert.equal(count.n, 1);

    const pdf = renderInvoicePdf({ ...invoice, issued_on: indiaDate() });
    const body = pdf.toString("latin1");
    assert.ok(body.startsWith("%PDF-1.4"));
    assert.ok(body.includes(invoice.number) && body.includes("INR 2,240.82") && body.includes("CGST @ 9%"));
    const startxref = Number(body.match(/startxref\n(\d+)/)[1]);
    assert.ok(body.slice(startxref).startsWith("xref"), "the cross-reference offset points at the xref table");
  } finally {
    withInvoicing(false);
  }
});

test("a dollar payment gets an export invoice under the LUT, without GST", async () => {
  withInvoicing(true);
  try {
    const userId = await newUser("export");
    const { paymentRowId, orderId, amount } = await pricedOrder(userId, { currency: "USD", amount: 4900, tax: 0 });
    await confirmCaptures([capture(orderId, `pay_usd${seq}`, { amount, currency: "USD", method: "card" })], { source: "checkout" });
    const invoice = await invoiceFor(paymentRowId);
    assert.equal(invoice.kind, "export_invoice");
    assert.equal(invoice.cgst_minor + invoice.sgst_minor + invoice.igst_minor, 0);
    assert.equal(invoice.total_minor, 4900);
    assert.equal(invoice.buyer.placeOfSupply, "Outside India");
    const text = renderInvoicePdf(invoice).toString("latin1");
    assert.ok(text.includes("USD 49.00") && text.includes("under LUT AD270000000000X"));
  } finally {
    withInvoicing(false);
  }
});

test("with invoicing off nothing is issued; switched on, the sweep issues them in payment order without gaps", async () => {
  withInvoicing(false);
  const userId = await newUser("late");
  const first = await pricedOrder(userId);
  const second = await pricedOrder(userId);
  await confirmCaptures([capture(first.orderId, `pay_late1${seq}`, { amount: first.amount })], { source: "checkout" });
  await confirmCaptures([capture(second.orderId, `pay_late2${seq}`, { amount: second.amount })], { source: "checkout" });
  assert.equal(await invoiceFor(first.paymentRowId), null);
  assert.equal((await issueMissingInvoices()).skipped, "not_configured");

  withInvoicing(true);
  try {
    const report = await reconcilePayments();
    assert.ok(report.invoices >= 2);
    const a = await invoiceFor(first.paymentRowId);
    const b = await invoiceFor(second.paymentRowId);
    assert.ok(a && b);
    assert.equal(b.sequence, a.sequence + 1, "the later payment gets the next number");
    assert.equal((await issueMissingInvoices()).issued, 0, "a second sweep issues nothing");

    const all = await db.query("select sequence from invoices where financial_year = $1 order by sequence", [a.financial_year]);
    all.forEach((row, index) => assert.equal(row.sequence, index + 1, "numbers run 1, 2, 3… with no gaps"));
  } finally {
    withInvoicing(false);
  }
});

test("only captured payments are invoiced, and an invalid GSTIN keeps invoicing off", async () => {
  withInvoicing(true);
  try {
    const userId = await newUser("unpaid");
    const { paymentRowId } = await pricedOrder(userId);
    const invoice = await db.transaction((tx) => issueInvoice(tx, paymentRowId));
    assert.equal(invoice, null);

    process.env.INVOICE_GSTIN = "NOT-A-GSTIN";
    assert.equal((await issueMissingInvoices()).skipped, "not_configured");
  } finally {
    withInvoicing(false);
  }
});

test("a buyer can delete their account; the payment and invoice stay without the link", async () => {
  withInvoicing(true);
  try {
    const userId = await newUser("leaver");
    const { paymentRowId, orderId, amount } = await pricedOrder(userId);
    await confirmCaptures([capture(orderId, `pay_leave${seq}`, { amount })], { source: "checkout" });
    await db.query("delete from users where id = $1", [userId]);
    const kept = await db.queryOne("select user_id, status from payments where id = $1", [paymentRowId]);
    assert.equal(kept.user_id, null);
    assert.equal(kept.status, "captured");
    const invoice = await invoiceFor(paymentRowId);
    assert.equal(invoice.user_id, null);
    assert.match(invoice.buyer.email, /^leaver-/);
  } finally {
    withInvoicing(false);
  }
});

test("a processed refund of a duplicate capture closes its refund row and leaves access alone", async () => {
  const userId = await newUser("dupdone");
  const { paymentRowId, orderId } = await newOrder(userId);
  await settleCapture(capture(orderId, `pay_first_${seq}`), { source: "checkout" });
  const until = (await user(userId)).plan_expires_at;
  const extra = `pay_second_${seq}`;
  await confirmCaptures([capture(orderId, extra)], { source: "webhook", eventId: `evt_dupdone_${seq}` });
  const refund = await db.queryOne("select * from refunds where razorpay_payment_id = $1", [extra]);
  assert.ok(refund.razorpay_refund_id, "the refund was sent to Razorpay");

  const result = await applyRefundProcessed({ id: refund.razorpay_refund_id, paymentId: extra, amount: 100, notes: { refund_id: refund.id } });
  assert.equal(result.outcome, "duplicate_refunded");
  assert.equal((await db.queryOne("select status from refunds where id = $1", [refund.id])).status, "processed");
  assert.equal((await payment(paymentRowId)).status, "captured");
  assert.equal((await user(userId)).plan_expires_at, until);
});

test("a capture for an account deleted before it arrived is refunded, not left stuck", async () => {
  const userId = await newUser("gone");
  const { paymentRowId, orderId } = await newOrder(userId);
  await db.query("delete from users where id = $1", [userId]);
  const before = refundCalls.length;
  const [result] = await confirmCaptures([capture(orderId, `pay_gone_${seq}`)], { source: "webhook", eventId: `evt_gone_${seq}` });
  assert.equal(result.outcome, "unfulfilled");
  assert.equal(refundCalls.length, before + 1);
  const row = await payment(paymentRowId);
  assert.equal(row.status, "needs_review");
  assert.match(row.review_note, /account was deleted/);
});

test("the sweep also rechecks orders that failed once, and never expires them", async () => {
  const userId = await newUser("retry");
  const { paymentRowId, orderId } = await newOrder(userId);
  await db.query("update payments set status = 'failed', created_at = now() - interval '2 days' where id = $1", [paymentRowId]);
  orderPayments[orderId] = [{ id: `pay_retry_${seq}`, order_id: orderId, status: "captured", amount: 100, currency: "INR", method: "card" }];
  await reconcilePayments();
  assert.equal((await payment(paymentRowId)).status, "captured");
  assert.equal((await user(userId)).plan_expires_at !== null, true);
});

test("a partly refunded pass still gets its invoice", async () => {
  withInvoicing(true);
  try {
    const userId = await newUser("partinv");
    const { paymentRowId } = await pricedOrder(userId);
    await db.query(
      `update payments set status = 'partially_refunded', razorpay_payment_id = $2, captured_minor = amount_minor, refunded_minor = 100,
              granted_from = current_date, granted_until = current_date + 90 where id = $1`,
      [paymentRowId, `pay_part_${seq}`]
    );
    const invoice = await db.transaction((tx) => issueInvoice(tx, paymentRowId));
    assert.ok(invoice?.number);
    assert.match(invoice.issued_on, /^\d{4}-\d{2}-\d{2}$/, "dates come back as text, ready for the email");
  } finally {
    withInvoicing(false);
  }
});

const { sendPlanEndingReminders } = await import("./reminders.js");

test("a Plus member is reminded once, a week before the pass ends", async () => {
  // Console delivery only: never send real email from a test.
  const saved = { SMTP_HOST: process.env.SMTP_HOST, RESEND_API_KEY: process.env.RESEND_API_KEY };
  delete process.env.SMTP_HOST;
  delete process.env.RESEND_API_KEY;
  try {
    const soon = await newUser("ending");
    const later = await newUser("later");
    await db.query("update users set plan = 'plus', plan_expires_at = current_date + 5 where id = $1", [soon]);
    await db.query("update users set plan = 'plus', plan_expires_at = current_date + 60 where id = $1", [later]);
    const reminded = (id) => db.queryOne("select plan_reminder_sent_for::text as sent, plan_expires_at::text as ends from users where id = $1", [id]);

    await sendPlanEndingReminders();
    assert.equal((await reminded(soon)).sent, (await reminded(soon)).ends);
    assert.equal((await reminded(later)).sent, null);

    const again = await sendPlanEndingReminders();
    assert.equal(again.sent, 0, "the same end date is never reminded twice");

    // A new pass moves the end date, and that end date gets its own reminder later.
    await db.query("update users set plan_expires_at = current_date + 6 where id = $1", [soon]);
    assert.ok((await sendPlanEndingReminders()).sent >= 1);
  } finally {
    for (const [key, value] of Object.entries(saved)) if (value !== undefined) process.env[key] = value;
  }
});
