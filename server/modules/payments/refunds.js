import { HttpError } from "../../http.js";
import { query, queryOne, transaction } from "../../db.js";
import { gateway } from "./gateway.js";
import { PAYMENT_COLUMNS } from "./states.js";

// Refunds are two steps, so a crash never loses one and never doubles one:
//   1. Record the request in the database (status 'requested'), in its own transaction.
//   2. Ask Razorpay after commit, and record the reply (status 'pending', with its id).
// The same request key always finds the same row, so retrying a request cannot refund twice.
// Razorpay's outcome (processed or failed) arrives by webhook or by the reconciliation sweep.

const OPEN_REFUND_STATES = ["requested", "pending"];
const REFUNDABLE_STATES = ["captured", "partially_refunded", "needs_review"];

// `razorpayPaymentId` is only given for a duplicate capture, which is refunded on its own.
export async function requestRefund({ paymentId, requestId, amount = null, reason, razorpayPaymentId = null }) {
  const outcome = await transaction(async (tx) => {
    const payment = await tx.queryOne(`select ${PAYMENT_COLUMNS} from payments where id = $1 for update`, [paymentId]);
    if (!payment) throw new HttpError(404, "NOT_FOUND", "No such payment.");

    const existing = await tx.queryOne("select * from refunds where payment_id = $1 and request_id = $2 for update", [paymentId, requestId]);
    if (existing) {
      // A failed attempt may be retried with the same key; anything else is returned as it is.
      if (existing.status === "failed") {
        const reset = await tx.queryOne(
          "update refunds set status = 'requested', failure_note = null, updated_at = now() where id = $1 returning *",
          [existing.id]
        );
        return { row: reset, issue: true };
      }
      return { row: existing, issue: false };
    }

    const isDuplicate = Boolean(razorpayPaymentId) && razorpayPaymentId !== payment.razorpay_payment_id;
    if (!isDuplicate && (!payment.razorpay_payment_id || !REFUNDABLE_STATES.includes(payment.status))) {
      throw new HttpError(409, "NOT_REFUNDABLE", "This payment can't be refunded in its current state.");
    }
    const target = isDuplicate ? null : payment.razorpay_payment_id;

    let value = amount;
    if (!isDuplicate) {
      // Money already refunded, or on its way back, can't be refunded twice.
      const inFlight = await tx.queryOne(
        "select coalesce(sum(amount_minor), 0)::int as total from refunds where payment_id = $1 and status = any($2::text[])",
        [paymentId, OPEN_REFUND_STATES]
      );
      const remaining = (payment.captured_minor ?? payment.amount_minor) - payment.refunded_minor - inFlight.total;
      value = amount ?? remaining;
      if (value <= 0 || value > remaining) {
        throw new HttpError(400, "INVALID_REQUEST", `amount: at most ${remaining} paise can still be refunded.`);
      }
    }

    const row = await tx.queryOne(
      `insert into refunds (payment_id, request_id, razorpay_payment_id, amount_minor, reason)
       values ($1, $2, $3, $4, $5) returning *`,
      [paymentId, requestId, target ?? razorpayPaymentId, value, reason]
    );
    return { row, issue: true };
  });

  if (!outcome.issue) return outcome.row;
  await issueRefund(outcome.row);
  // Report where the refund stands now (pending, or failed with a note), not the row before Razorpay was asked.
  return queryOne("select * from refunds where id = $1", [outcome.row.id]);
}

// Step 2: ask Razorpay. Runs after the request is committed; failures are recorded, not thrown.
export async function issueRefund(row) {
  try {
    const refund = await gateway().createRefund(row.razorpay_payment_id, {
      amount: row.amount_minor,
      speed: "normal",
      receipt: row.id,
      notes: { refund_id: row.id, reason: row.reason.slice(0, 200) },
    });
    await query(
      "update refunds set status = 'pending', razorpay_refund_id = $2, updated_at = now() where id = $1 and status = 'requested'",
      [row.id, refund.id]
    );
    return { status: "pending", razorpayRefundId: refund.id };
  } catch (error) {
    const note = [error?.statusCode, error?.error?.description ?? error?.message].filter(Boolean).join(" ") || "Refund request failed";
    console.error("[payments] refund request failed:", row.id, note);
    await query("update refunds set status = 'failed', failure_note = $2, updated_at = now() where id = $1 and status = 'requested'", [row.id, note]);
    return { status: "failed", note };
  }
}
