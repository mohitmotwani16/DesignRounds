import { HttpError } from "../../http.js";
import { checkoutSecret, gateway, webhookSecret } from "./gateway.js";
import { checkoutSignature, signaturesMatch, webhookSignature } from "./signature.js";

// STRATEGY: how we learn that a payment was captured. Each source turns its own input into
// the same facts shape, a list of { orderId, paymentId, status, amount, currency, method }.
// Settlement consumes that shape and never knows which source produced it, so the three
// paths cannot disagree about what a capture is.

function factsFromPayment(payment) {
  return {
    orderId: payment.order_id,
    paymentId: payment.id,
    status: payment.status,
    amount: payment.amount,
    currency: payment.currency,
    method: payment.method ?? null,
  };
}

export const confirmationSources = Object.freeze({
  // The browser's Checkout callback. Proves the callback came from Razorpay for this order
  // (checkout signature), then reads the payment back from Razorpay before trusting it.
  checkout: Object.freeze({
    name: "checkout",
    async facts({ orderId, paymentId, signature }) {
      const secret = checkoutSecret();
      if (!secret) throw new HttpError(503, "PAYMENTS_UNAVAILABLE", "Payments are not available right now.");
      if (!signaturesMatch(checkoutSignature(orderId, paymentId, secret), signature)) {
        throw new HttpError(400, "SIGNATURE_MISMATCH", "We couldn't verify this payment here. If money was taken, your access will update within a few minutes.");
      }
      const payment = await gateway().fetchPayment(paymentId);
      return [factsFromPayment(payment)];
    },
  }),

  // Razorpay's webhook. The raw body is authenticated with the webhook secret, then the
  // payload itself is the evidence, so no second call is needed.
  webhook: Object.freeze({
    name: "webhook",
    authenticate({ rawBody, signature }) {
      const secret = webhookSecret();
      if (!secret) throw new HttpError(503, "PAYMENTS_UNAVAILABLE", "Payments are not available right now.");
      if (!signaturesMatch(webhookSignature(rawBody, secret), signature ?? "")) {
        throw new HttpError(400, "SIGNATURE_MISMATCH", "Webhook signature did not match.");
      }
    },
    facts(event) {
      const payment = event.payload?.payment?.entity;
      return payment ? [factsFromPayment(payment)] : [];
    },
  }),

  // A sweep over orders we are still waiting on. Asks Razorpay for every payment on the
  // order and keeps the captured ones. Covers lost checkout callbacks and lost webhooks.
  reconciliation: Object.freeze({
    name: "reconciliation",
    async facts({ orderId }) {
      const payments = await gateway().fetchOrderPayments(orderId);
      return payments.filter((payment) => payment.status === "captured").map(factsFromPayment);
    },
  }),
});
