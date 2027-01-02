import Razorpay from "razorpay";
import { deploymentEnv } from "../../flags.js";
import { HttpError } from "../../http.js";

// The only module that calls Razorpay. Everything else goes through gateway(), so tests
// can replace it with a fake (setGateway) and the money logic runs without the network.

let live = null;
let override = null;

export function setGateway(fake) {
  override = fake;
}

export function resetGateway() {
  override = null;
}

// Test and live keys share the same variable names; each Vercel environment holds its
// own values (test keys in Development and Preview, live keys in Production). Razorpay
// key ids say which they are: rzp_test_… or rzp_live_….
export function keyMode(keyId) {
  if (/^rzp_test_[A-Za-z0-9]+$/.test(keyId ?? "")) return "test";
  if (/^rzp_live_[A-Za-z0-9]+$/.test(keyId ?? "")) return "live";
  return null;
}

// Live keys take real money, so they work only on the production deployment. Anywhere
// else (a laptop, a Vercel preview) a live key is refused and payments stay off, even
// if someone copied the wrong value. Test keys work everywhere.
export function keyAllowed(keyId, env = deploymentEnv) {
  const mode = keyMode(keyId);
  return mode === "test" || (mode === "live" && env === "production");
}

let warned = false;

function credentials() {
  // Trimmed: a key pasted into a dashboard often carries a space or line break.
  const keyId = (process.env.RAZORPAY_KEY_ID ?? "").trim();
  const keySecret = (process.env.RAZORPAY_KEY_SECRET ?? "").trim();
  if (!keyId || !keySecret || !keyAllowed(keyId)) {
    if (!warned) {
      warned = true;
      const missing = [!keyId && "RAZORPAY_KEY_ID", !keySecret && "RAZORPAY_KEY_SECRET"].filter(Boolean);
      console.error(missing.length
        ? `[payments] Payments are off in the ${deploymentEnv} environment: ${missing.join(" and ")} not set.`
        : keyMode(keyId) === "live"
          ? `[payments] Refusing a live Razorpay key in the ${deploymentEnv} environment; use rzp_test_ keys here.`
          : "[payments] RAZORPAY_KEY_ID is not a Razorpay key id (expected rzp_test_… or rzp_live_…).");
    }
    return null;
  }
  return { keyId, keySecret };
}

function liveGateway() {
  const creds = credentials();
  if (!creds) throw new HttpError(503, "PAYMENTS_UNAVAILABLE", "Payments are not available right now.");
  const { keyId, keySecret } = creds;
  if (!live || live.keyId !== keyId) {
    const rzp = new Razorpay({ key_id: keyId, key_secret: keySecret });
    live = {
      keyId,
      createOrder: (params) => rzp.orders.create(params),
      fetchOrder: (orderId) => rzp.orders.fetch(orderId),
      fetchOrderPayments: async (orderId) => (await rzp.orders.fetchPayments(orderId)).items ?? [],
      fetchPayment: (paymentId) => rzp.payments.fetch(paymentId),
      createRefund: (paymentId, params) => rzp.payments.refund(paymentId, params),
      fetchPaymentRefunds: async (paymentId) => (await rzp.payments.fetchMultipleRefund(paymentId)).items ?? [],
    };
  }
  return live;
}

export function gateway() {
  return override ?? liveGateway();
}

// The key id is public: the browser needs it to open Checkout. The secret never leaves the server.
export function publicKeyId() {
  return override?.keyId ?? credentials()?.keyId ?? null;
}

export function webhookSecret() {
  return (process.env.RAZORPAY_WEBHOOK_SECRET ?? "").trim() || null;
}

// Checkout signatures are made with the key secret, so only the server can check them.
export function checkoutSecret() {
  return credentials()?.keySecret ?? null;
}
