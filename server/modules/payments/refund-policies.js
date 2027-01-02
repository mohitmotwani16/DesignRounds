// Dates are UTC calendar days, as isPlus() compares them. plan_expires_at is the last day
// of access, inclusive; a pass granted on `from` runs through `from + term months - 1 day`.

export function utcToday(now = new Date()) {
  return now.toISOString().slice(0, 10);
}

export function addDays(isoDate, days) {
  const date = new Date(`${isoDate}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

// Calendar months, clamped to the month's length: 31 Jan + 1 month is 28 Feb, not 3 Mar.
export function addMonths(isoDate, months) {
  const [year, month, day] = isoDate.split("-").map(Number);
  const total = year * 12 + (month - 1) + months;
  const targetYear = Math.floor(total / 12);
  const targetMonth = total % 12;
  const lastDay = new Date(Date.UTC(targetYear, targetMonth + 1, 0)).getUTCDate();
  const iso = new Date(Date.UTC(targetYear, targetMonth, Math.min(day, lastDay))).toISOString().slice(0, 10);
  return iso;
}

export function dateOnly(value) {
  if (!value) return null;
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value.toISOString().slice(0, 10);
  return String(value).slice(0, 10);
}

export async function appendNote(tx, paymentId, text) {
  await tx.query(
    "update payments set review_note = trim(both from concat_ws(' ', nullif(review_note, ''), $2::text)), updated_at = now() where id = $1",
    [paymentId, text]
  );
}

// STRATEGY: what a refund means for access. The first policy whose `applies` is true runs.
// Each `apply` runs inside the refund's transaction, with the payment and user rows locked.
export const refundPolicies = Object.freeze([
  Object.freeze({
    name: "no-grant",
    // A capture we never granted (settled as unfulfilled): refunding it changes nothing.
    applies: ({ payment }) => payment.granted_until === null,
    async apply() {
      return { access: "unchanged" };
    },
  }),

  Object.freeze({
    name: "revoke-grant",
    // A full refund takes back the pass it paid for, if no later purchase has moved access on.
    applies: ({ payment, refundedTotal }) => refundedTotal >= payment.amount_minor,
    async apply(tx, { payment, user, today }) {
      if (dateOnly(user.plan_expires_at) !== payment.granted_until) {
        await appendNote(tx, payment.id, "Refunded after a later purchase extended access; access left unchanged for review.");
        return { access: "unchanged" };
      }
      // The day before this pass started: back-to-back passes end where the earlier one did.
      const through = addDays(payment.granted_from, -1);
      if (through < today) {
        await tx.query("update users set plan = 'free', plan_expires_at = $2::date, updated_at = now() where id = $1", [user.id, through]);
      } else {
        await tx.query("update users set plan_expires_at = $2::date, updated_at = now() where id = $1", [user.id, through]);
      }
      return { access: "revoked", through };
    },
  }),

  Object.freeze({
    name: "partial-review",
    // A partial refund leaves access alone and leaves the decision to a person.
    applies: () => true,
    async apply(tx, { payment }) {
      await appendNote(tx, payment.id, "Partially refunded; access unchanged, decide manually.");
      return { access: "unchanged" };
    },
  }),
]);

export function selectRefundPolicy(ctx) {
  return refundPolicies.find((policy) => policy.applies(ctx));
}

// STRATEGY: what to do with a capture we cannot fulfil. Every reason refunds the money;
// the reason decides which amount and what the review note says.
export const unfulfilledCapture = Object.freeze({
  decide(reason) {
    const notes = {
      amount_mismatch: "Captured amount did not match the order; refunded.",
      currency_mismatch: "Captured currency did not match the order; refunded.",
      unknown_plan: "The pass for this order no longer exists; refunded.",
      account_deleted: "The account was deleted before the payment was captured; refunded.",
      duplicate_capture: "A second capture on an order that was already settled; the extra payment is refunded.",
    };
    if (!notes[reason]) throw new Error(`no refund decision for ${reason}`);
    return { refund: reason === "duplicate_capture" ? "duplicate" : "full", note: notes[reason] };
  },
});
