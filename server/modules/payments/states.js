// Payment states and the moves allowed between them. A move is applied only if the row is
// still in an allowed "from" state (compare-and-set), so two writers can't both move it.

export const STATUS = Object.freeze({
  CREATED: "created",
  FAILED: "failed",
  EXPIRED: "expired",
  CAPTURED: "captured",
  NEEDS_REVIEW: "needs_review",
  PARTIALLY_REFUNDED: "partially_refunded",
  REFUNDED: "refunded",
});

const NEXT = {
  created: ["captured", "failed", "expired", "needs_review"],
  failed: ["captured", "failed", "needs_review"],
  expired: ["captured", "needs_review"],
  captured: ["partially_refunded", "refunded", "needs_review"],
  partially_refunded: ["partially_refunded", "refunded", "needs_review"],
  needs_review: ["captured", "partially_refunded", "refunded"],
  refunded: [],
};

export function canMove(from, to) {
  return (NEXT[from] ?? []).includes(to);
}

// The states in which a capture can still be settled into a grant.
export const SETTLABLE = ["created", "failed", "expired", "needs_review"];

// Statuses that mean money was captured and is held by the learner's order.
export const CAPTURED_LIKE = ["captured", "partially_refunded", "refunded"];

// Moves a payment to `to` if it is in one of `from`. Returns the updated row, or null when
// the row was not in an allowed state (someone else moved it first, or it never could).
export async function moveStatus(tx, paymentId, from, to) {
  for (const state of from) {
    if (!canMove(state, to)) throw new Error(`illegal payment transition ${state} -> ${to}`);
  }
  const rows = await tx.query(
    "update payments set status = $3, updated_at = now() where id = $1 and status = any($2::text[]) returning *",
    [paymentId, from, to]
  );
  return rows[0] ?? null;
}

// Read dates as text: the driver would otherwise hand back Date objects whose day shifts with the server time zone.
export const PAYMENT_COLUMNS = `id, user_id, plan_code, term_months, amount_minor, currency, razorpay_order_id,
  razorpay_payment_id, status, captured_minor, refunded_minor, method, granted_from::text as granted_from,
  granted_until::text as granted_until, review_note, created_at::text as created_at`;
