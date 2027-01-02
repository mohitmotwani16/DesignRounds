import { transaction } from "../../db.js";
import { passFor } from "./plans.js";
import { appendNote, addDays, addMonths, dateOnly, selectRefundPolicy, unfulfilledCapture, utcToday } from "./refund-policies.js";
import { moveStatus, PAYMENT_COLUMNS, SETTLABLE, STATUS } from "./states.js";

// The consistency rules in one place.
//
// Every change below runs in one database transaction. Rows are locked in a fixed order
// (payment, then refund, then user) so concurrent webhooks, checkout callbacks and
// reconciliation runs queue behind each other instead of deadlocking. A grant, a status
// move and the event record commit together or not at all. Nothing here calls Razorpay:
// network calls happen after commit, so a slow API never holds a lock.

export class SettlementConflict extends Error {
  constructor(message) {
    super(message);
    this.name = "SettlementConflict";
  }
}

async function recordEvent(tx, eventId, type, paymentId) {
  if (!eventId) return;
  await tx.query(
    "insert into payment_events (id, type, payment_id) values ($1, $2, $3) on conflict (id) do nothing",
    [eventId, type, paymentId]
  );
}

// Settles one captured payment. Returns the outcome and any refunds to issue after commit.
//   granted            access granted (or extended) by this payment
//   already_settled    this capture was settled before; nothing changed
//   unfulfilled        captured, but not grantable; the money is queued for refund
//   not_captured       the facts are not a capture; nothing changed
//   unknown_order      no payment row for this order; nothing changed
export async function settleCapture(facts, { source, eventId = null, now = new Date() } = {}) {
  if (facts.status !== "captured") return { outcome: "not_captured", refunds: [] };

  return transaction(async (tx) => {
    // 1. Lock the order's payment row. Every later decision reads this locked row.
    const payment = await tx.queryOne(`select ${PAYMENT_COLUMNS} from payments where razorpay_order_id = $1 for update`, [facts.orderId]);
    if (!payment) return { outcome: "unknown_order", refunds: [] };

    // 2. Idempotency: this exact capture was already settled (checkout, webhook and sweep may all report it).
    if (payment.razorpay_payment_id === facts.paymentId) {
      return { outcome: "already_settled", payment, refunds: [] };
    }

    // 3. A second capture on an order that already has one: never grant twice; refund the extra.
    if (payment.razorpay_payment_id) {
      const decision = unfulfilledCapture.decide("duplicate_capture");
      await appendNote(tx, payment.id, decision.note);
      await recordEvent(tx, eventId, `settle:${source}`, payment.id);
      return {
        outcome: "unfulfilled",
        payment,
        refunds: [{ razorpayPaymentId: facts.paymentId, amount: facts.amount, reason: "duplicate_capture", note: decision.note }],
      };
    }

    // 4. Does the capture match what we sold? Amount, currency and the pass must all agree.
    const pass = passFor(payment.plan_code);
    const problem = !pass ? "unknown_plan"
      : facts.currency !== payment.currency ? "currency_mismatch"
      : facts.amount !== payment.amount_minor ? "amount_mismatch"
      : !payment.user_id ? "account_deleted"
      : null;

    if (problem) {
      const decision = unfulfilledCapture.decide(problem);
      await tx.query("update payments set razorpay_payment_id = $2, method = $3, captured_minor = $4 where id = $1", [payment.id, facts.paymentId, facts.method, facts.amount]);
      const moved = await moveStatus(tx, payment.id, [STATUS.CREATED, STATUS.FAILED, STATUS.EXPIRED], STATUS.NEEDS_REVIEW);
      if (!moved) throw new SettlementConflict("payment changed while settling");
      await appendNote(tx, payment.id, decision.note);
      await recordEvent(tx, eventId, `settle:${source}`, payment.id);
      return {
        outcome: "unfulfilled",
        payment: { ...payment, razorpay_payment_id: facts.paymentId },
        refunds: [{ razorpayPaymentId: facts.paymentId, amount: facts.amount, reason: problem, note: decision.note }],
      };
    }

    // 5. Lock the user, then grant. A pass starts the day after current access ends, so
    //    passes bought early stack instead of overlapping.
    //    Only current Plus access counts: a free account with a leftover end date starts today.
    const user = await tx.queryOne("select id, plan, plan_expires_at::text as plan_expires_at from users where id = $1 for update", [payment.user_id]);
    if (!user) throw new SettlementConflict("payment belongs to a missing user");
    const today = utcToday(now);
    const current = user.plan === "plus" ? dateOnly(user.plan_expires_at) : null;
    const grantedFrom = current && current >= today ? addDays(current, 1) : today;
    const grantedUntil = addDays(addMonths(grantedFrom, pass.termMonths), -1);

    // 6. Write the grant, then move the status (compare-and-set). The constraints require a
    //    captured row to name its Razorpay payment, so the id is written first. Same transaction.
    await tx.query(
      `update payments set razorpay_payment_id = $2, method = $3, captured_minor = $4, granted_from = $5::date,
              granted_until = $6::date, captured_at = now(), updated_at = now()
        where id = $1`,
      [payment.id, facts.paymentId, facts.method, facts.amount, grantedFrom, grantedUntil]
    );
    const moved = await moveStatus(tx, payment.id, SETTLABLE, STATUS.CAPTURED);
    if (!moved) throw new SettlementConflict("payment changed while settling");
    await tx.query("update users set plan = 'plus', plan_expires_at = $2::date, updated_at = now() where id = $1", [user.id, grantedUntil]);
    await recordEvent(tx, eventId, `settle:${source}`, payment.id);

    return { outcome: "granted", payment: { ...payment, status: STATUS.CAPTURED, granted_from: grantedFrom, granted_until: grantedUntil }, grantedFrom, grantedUntil, refunds: [] };
  });
}

// Applies a refund Razorpay reports as processed. Idempotent on the refund id. A refund
// Razorpay made from its dashboard (not through us) is recorded here too.
export async function applyRefundProcessed(refund, { eventId = null, now = new Date() } = {}) {
  return transaction(async (tx) => {
    // Find the payment through our refund row first: a refund of a duplicate capture names a
    // Razorpay payment that was never stored on the order, so looking it up by payment id fails.
    const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    let ours = await tx.queryOne("select payment_id from refunds where razorpay_refund_id = $1", [refund.id]);
    if (!ours && UUID.test(refund.notes?.refund_id ?? "")) {
      ours = await tx.queryOne("select payment_id from refunds where id = $1", [refund.notes.refund_id]);
    }
    const link = ours
      ? { id: ours.payment_id }
      : await tx.queryOne("select id from payments where razorpay_payment_id = $1", [refund.paymentId]);
    if (!link) return { outcome: "unknown_payment" };

    // Lock in order: payment, refund, user.
    const payment = await tx.queryOne(`select ${PAYMENT_COLUMNS} from payments where id = $1 for update`, [link.id]);
    let row = await tx.queryOne("select * from refunds where razorpay_refund_id = $1 for update", [refund.id]);
    if (!row && refund.notes?.refund_id) {
      row = await tx.queryOne("select * from refunds where id = $1 and payment_id = $2 for update", [refund.notes.refund_id, payment.id]);
    }
    if (!row) {
      row = await tx.queryOne(
        `insert into refunds (payment_id, request_id, razorpay_payment_id, amount_minor, reason, status, razorpay_refund_id)
         values ($1, $2, $3, $4, 'refunded in the Razorpay dashboard', 'requested', $5)
         returning *`,
        [payment.id, `dashboard:${refund.id}`, refund.paymentId, refund.amount, refund.id]
      );
    }
    if (row.status === "processed") return { outcome: "already_processed" };

    await tx.query(
      "update refunds set status = 'processed', razorpay_refund_id = $2, processed_at = now(), updated_at = now() where id = $1",
      [row.id, refund.id]
    );
    await recordEvent(tx, eventId, "refund.processed", payment.id);

    // A refund of a duplicate capture never touches the payment or the access it did not buy.
    if (refund.paymentId !== payment.razorpay_payment_id) return { outcome: "duplicate_refunded" };

    const captured = payment.captured_minor ?? payment.amount_minor;
    const refundedTotal = payment.refunded_minor + refund.amount;
    if (refundedTotal > captured) throw new SettlementConflict("refunds exceed the amount captured");

    const user = await tx.queryOne("select id, plan_expires_at::text as plan_expires_at from users where id = $1 for update", [payment.user_id]);
    const target = refundedTotal === captured ? STATUS.REFUNDED : STATUS.PARTIALLY_REFUNDED;
    const moved = await moveStatus(tx, payment.id, [payment.status], target);
    if (!moved) throw new SettlementConflict("payment changed while refunding");
    await tx.query("update payments set refunded_minor = $2, updated_at = now() where id = $1", [payment.id, refundedTotal]);

    const policy = selectRefundPolicy({ payment: { ...payment, amount_minor: captured }, refundedTotal });
    const result = await policy.apply(tx, { payment, user, today: utcToday(now) });
    return { outcome: "processed", policy: policy.name, access: result.access, refundedTotal };
  });
}

// Marks a refund Razorpay rejected. The payment and access are untouched.
export async function markRefundFailed(refund, reason) {
  return transaction(async (tx) => {
    const row = await tx.queryOne(
      "update refunds set status = 'failed', failure_note = $2, updated_at = now() where razorpay_refund_id = $1 and status <> 'processed' returning id",
      [refund.id, reason ?? "Razorpay rejected the refund"]
    );
    return { outcome: row ? "failed" : "unchanged" };
  });
}

// Marks an order whose checkout never completed. Only ever moves created -> expired.
export async function expireOrder(paymentId) {
  return transaction(async (tx) => {
    const payment = await tx.queryOne("select status from payments where id = $1 for update", [paymentId]);
    if (!payment || payment.status !== STATUS.CREATED) return { outcome: "unchanged" };
    await moveStatus(tx, paymentId, [STATUS.CREATED], STATUS.EXPIRED);
    return { outcome: "expired" };
  });
}

// Records that Razorpay reported an attempt on an open order as failed. Only a created order moves;
// a later successful capture can still settle a failed one.
export async function markFailed(orderId, eventId = null) {
  return transaction(async (tx) => {
    const payment = await tx.queryOne("select id, status from payments where razorpay_order_id = $1 for update", [orderId]);
    if (!payment) return { outcome: "unknown_order" };
    if (payment.status !== STATUS.CREATED) return { outcome: "unchanged" };
    await moveStatus(tx, payment.id, [STATUS.CREATED], STATUS.FAILED);
    await recordEvent(tx, eventId, "payment.failed", payment.id);
    return { outcome: "failed" };
  });
}
