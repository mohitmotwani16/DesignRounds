import { test } from "node:test";
import assert from "node:assert/strict";
import { checkoutSignature, signaturesMatch, webhookSignature } from "./signature.js";
import { keyAllowed, keyMode, setGateway, resetGateway } from "./gateway.js";
import { confirmationSources } from "./sources.js";
import { canMove } from "./states.js";
import { addDays, addMonths, selectRefundPolicy, unfulfilledCapture } from "./refund-policies.js";
import { passFor, priceFor } from "./plans.js";
import { currencyForCountry, requestCurrency } from "./region.js";

// Vector computed independently: printf 'order_TEST123|pay_TEST456' | openssl dgst -sha256 -hmac 'testsecret'
const VECTOR = { order: "order_TEST123", payment: "pay_TEST456", secret: "testsecret", signature: "a9b4ccb352592a3044e8535acb0147c99b3a16d4066e258ad58f8284e6f52a13" };

test("checkout signature matches the documented HMAC-SHA256 of order|payment", () => {
  assert.equal(checkoutSignature(VECTOR.order, VECTOR.payment, VECTOR.secret), VECTOR.signature);
});

test("signatures for another payment, another secret, or other lengths are rejected", () => {
  const good = checkoutSignature(VECTOR.order, VECTOR.payment, VECTOR.secret);
  assert.equal(signaturesMatch(good, checkoutSignature(VECTOR.order, "pay_OTHER", VECTOR.secret)), false);
  assert.equal(signaturesMatch(good, checkoutSignature(VECTOR.order, VECTOR.payment, "wrong")), false);
  assert.equal(signaturesMatch(good, "abc"), false);
  assert.equal(signaturesMatch(undefined, good), false);
});

test("webhook signature covers the exact raw bytes", () => {
  const body = Buffer.from('{"event":"payment.captured"}');
  const sig = webhookSignature(body, "whsec_test");
  assert.equal(signaturesMatch(sig, webhookSignature(body, "whsec_test")), true);
  assert.equal(signaturesMatch(sig, webhookSignature(Buffer.from('{"event":"payment.captured" }'), "whsec_test")), false);
});

test("the state machine allows only the documented moves", () => {
  assert.equal(canMove("created", "captured"), true);
  assert.equal(canMove("failed", "captured"), true, "a retried payment on the same order can still settle");
  assert.equal(canMove("refunded", "captured"), false);
  assert.equal(canMove("captured", "created"), false);
  assert.equal(canMove("captured", "partially_refunded"), true);
});

test("calendar arithmetic clamps month ends and counts days inclusively", () => {
  assert.equal(addMonths("2027-01-31", 1), "2027-02-28");
  assert.equal(addMonths("2028-02-29", 12), "2029-02-28");
  assert.equal(addDays("2027-03-01", -1), "2027-02-28");
});

test("refund policies: no grant, full revoke, then partial review", () => {
  const granted = { granted_until: "2027-01-31", granted_from: "2027-01-01", amount_minor: 100 };
  assert.equal(selectRefundPolicy({ payment: { ...granted, granted_until: null }, refundedTotal: 100 }).name, "no-grant");
  assert.equal(selectRefundPolicy({ payment: granted, refundedTotal: 100 }).name, "revoke-grant");
  assert.equal(selectRefundPolicy({ payment: granted, refundedTotal: 40 }).name, "partial-review");
});

test("capture problems map to the right refund", () => {
  assert.deepEqual(unfulfilledCapture.decide("duplicate_capture").refund, "duplicate");
  assert.equal(unfulfilledCapture.decide("amount_mismatch").refund, "full");
  assert.throws(() => unfulfilledCapture.decide("made_up"));
});

test("pass catalogue: unknown codes are refused, the server owns the price", () => {
  assert.equal(passFor("plus-test").prices.INR.total, 100);
  assert.equal(passFor("plus-test; drop table"), null);
  assert.equal(passFor("__proto__"), null);
});

test("real passes charge the published prices, GST included in India", () => {
  const quarter = passFor("plus-3m");
  const year = passFor("plus-12m");
  assert.deepEqual(priceFor(quarter, "INR"), { base: 189900, tax: 34182, total: 224082 });
  assert.deepEqual(priceFor(year, "INR"), { base: 399900, tax: 71982, total: 471882 });
  assert.deepEqual(priceFor(quarter, "USD"), { base: 4900, tax: 0, total: 4900 });
  assert.deepEqual(priceFor(year, "USD"), { base: 9900, tax: 0, total: 9900 });
  assert.equal(quarter.termMonths, 3);
  assert.equal(year.termMonths, 12);
  assert.equal(priceFor(passFor("plus-test"), "USD"), null, "the test pass is INR only");
  assert.equal(priceFor(quarter, "EUR"), null);
});

test("checkout source rejects a bad signature before calling Razorpay", async () => {
  process.env.RAZORPAY_KEY_ID = "rzp_test_unitsuite";
  process.env.RAZORPAY_KEY_SECRET = VECTOR.secret;
  let called = false;
  setGateway({ keyId: "rzp_test_x", fetchPayment: async () => { called = true; return {}; } });
  try {
    await assert.rejects(
      confirmationSources.checkout.facts({ orderId: VECTOR.order, paymentId: VECTOR.payment, signature: "00" }),
      (error) => error.code === "SIGNATURE_MISMATCH"
    );
    assert.equal(called, false);
    const facts = await confirmationSources.checkout.facts({ orderId: VECTOR.order, paymentId: VECTOR.payment, signature: VECTOR.signature });
    assert.equal(called, true);
    assert.equal(facts.length, 1);
  } finally {
    resetGateway();
  }
});

test("reconciliation source keeps only captured payments", async () => {
  setGateway({
    keyId: "rzp_test_x",
    fetchOrderPayments: async () => [
      { id: "pay_a", order_id: "order_1", status: "captured", amount: 100, currency: "INR" },
      { id: "pay_b", order_id: "order_1", status: "failed", amount: 100, currency: "INR" },
    ],
  });
  try {
    const facts = await confirmationSources.reconciliation.facts({ orderId: "order_1" });
    assert.deepEqual(facts.map((fact) => fact.paymentId), ["pay_a"]);
  } finally {
    resetGateway();
  }
});

test("webhook source reads the payment from a signed event", () => {
  const facts = confirmationSources.webhook.facts({ event: "payment.captured", payload: { payment: { entity: { id: "pay_w", order_id: "order_w", status: "captured", amount: 100, currency: "INR", method: "upi" } } } });
  assert.deepEqual(facts, [{ orderId: "order_w", paymentId: "pay_w", status: "captured", amount: 100, currency: "INR", method: "upi" }]);
});

// A stand-in for an Express request: only the header lookup region.js uses.
function fakeRequest(headers) {
  const lower = Object.fromEntries(Object.entries(headers).map(([key, value]) => [key.toLowerCase(), value]));
  return { get: (name) => lower[name.toLowerCase()] };
}

function withEnv(values, fn) {
  const saved = Object.fromEntries(Object.keys(values).map((key) => [key, process.env[key]]));
  for (const [key, value] of Object.entries(values)) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
  try {
    return fn();
  } finally {
    for (const [key, value] of Object.entries(saved)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
}

test("India pays in rupees; every other country, and an unknown one, pays in dollars", () => {
  assert.equal(currencyForCountry("IN"), "INR");
  assert.equal(currencyForCountry("US"), "USD");
  assert.equal(currencyForCountry("AE"), "USD");
  assert.equal(currencyForCountry(null), "USD");
});

test("on Vercel the currency follows the edge's country header", () => {
  withEnv({ VERCEL: "1", DEV_COUNTRY: undefined }, () => {
    assert.equal(requestCurrency(fakeRequest({ "x-vercel-ip-country": "IN" })), "INR");
    assert.equal(requestCurrency(fakeRequest({ "x-vercel-ip-country": "in" })), "INR");
    assert.equal(requestCurrency(fakeRequest({ "x-vercel-ip-country": "GB" })), "USD");
    assert.equal(requestCurrency(fakeRequest({})), "USD");
    assert.equal(requestCurrency(fakeRequest({ "x-vercel-ip-country": "IN; drop" })), "USD");
  });
});

test("off Vercel the country header is ignored and DEV_COUNTRY decides", () => {
  withEnv({ VERCEL: undefined, DEV_COUNTRY: undefined }, () => {
    assert.equal(requestCurrency(fakeRequest({ "x-vercel-ip-country": "US" })), "INR");
  });
  withEnv({ VERCEL: undefined, DEV_COUNTRY: "US" }, () => {
    assert.equal(requestCurrency(fakeRequest({ "x-vercel-ip-country": "IN" })), "USD");
  });
});

test("key ids say whether they are test or live keys", () => {
  assert.equal(keyMode("rzp_test_AbC123"), "test");
  assert.equal(keyMode("rzp_live_AbC123"), "live");
  assert.equal(keyMode("rzp_test_"), null);
  assert.equal(keyMode("sk_test_123"), null);
  assert.equal(keyMode(undefined), null);
});

test("live keys work only in production; test keys work everywhere", () => {
  assert.equal(keyAllowed("rzp_live_AbC123", "production"), true);
  assert.equal(keyAllowed("rzp_live_AbC123", "preview"), false);
  assert.equal(keyAllowed("rzp_live_AbC123", "development"), false);
  for (const env of ["production", "preview", "development"]) assert.equal(keyAllowed("rzp_test_AbC123", env), true);
  assert.equal(keyAllowed("not_a_key", "production"), false);
});

test("invoice dates use India time and the April-to-March financial year", async () => {
  const { financialYear, indiaDate, invoiceAmounts, invoiceNumber } = await import("./invoices.js");
  assert.equal(indiaDate(new Date("2026-12-31T19:00:00Z")), "2027-01-01", "after 18:30 UTC it is the next day in India");
  assert.equal(financialYear("2026-12-31"), "2026-27");
  assert.equal(financialYear("2027-03-31"), "2026-27");
  assert.equal(financialYear("2027-04-01"), "2027-28");
  assert.equal(invoiceNumber("DR", "2026-27", 7), "DR/2026-27/0007");
  const odd = invoiceAmounts({ currency: "INR", amountMinor: 1181, taxMinor: 181 });
  assert.deepEqual([odd.cgst, odd.sgst, odd.taxable, odd.total], [90, 91, 1000, 1181], "an odd paisa goes to SGST");
  assert.equal(invoiceAmounts({ currency: "USD", amountMinor: 9900, taxMinor: 0 }).kind, "export_invoice");
});

test("invoice amounts are grouped the Indian way for rupees", async () => {
  const { invoiceMoney } = await import("./invoice-pdf.js");
  assert.equal(invoiceMoney(471882, "INR"), "INR 4,718.82");
  assert.equal(invoiceMoney(12345678, "INR"), "INR 1,23,456.78");
  assert.equal(invoiceMoney(9900, "USD"), "USD 99.00");
  assert.equal(invoiceMoney(123456789, "USD"), "USD 1,234,567.89");
});
