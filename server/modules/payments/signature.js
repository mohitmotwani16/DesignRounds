import crypto from "node:crypto";

// Razorpay signs two things. Checkout signs "order_id|payment_id" with the key secret;
// webhooks sign the raw request body with the webhook secret. Both use HMAC-SHA256,
// hex-encoded, and both are compared in constant time.

export function checkoutSignature(orderId, paymentId, keySecret) {
  return crypto.createHmac("sha256", keySecret).update(`${orderId}|${paymentId}`).digest("hex");
}

export function webhookSignature(rawBody, webhookSecret) {
  return crypto.createHmac("sha256", webhookSecret).update(rawBody).digest("hex");
}

// Lengths are compared first: timingSafeEqual throws on unequal lengths.
export function signaturesMatch(expected, received) {
  if (typeof expected !== "string" || typeof received !== "string") return false;
  const a = Buffer.from(expected, "utf8");
  const b = Buffer.from(received, "utf8");
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}
