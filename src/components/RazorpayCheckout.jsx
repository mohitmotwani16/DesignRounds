import { useEffect, useRef, useState } from "react";
import { CreditCard, LoaderCircle } from "lucide-react";
import { api } from "../api.js";

// Razorpay Standard Web Checkout: create an order on the server, open Razorpay's modal,
// then verify the signature on the server. Membership is not granted here.

const CHECKOUT_SRC = "https://checkout.razorpay.com/v1/checkout.js";
let checkoutScript = null;

// checkout.js is loaded on first use, once per page.
function loadCheckout() {
  if (window.Razorpay) return Promise.resolve();
  if (!checkoutScript) {
    checkoutScript = new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = CHECKOUT_SRC;
      script.async = true;
      script.onload = () => resolve();
      script.onerror = () => {
        checkoutScript = null;
        reject(new Error("The payment window didn't load. Check your connection and try again."));
      };
      document.body.appendChild(script);
    });
  }
  return checkoutScript;
}

// Asks Checkout for a "Pay by UPI ID" section (UPI collect) above Razorpay's usual
// methods. Razorpay decides whether to show it: NPCI retired collect for merchant
// payments in February 2026, so on most accounts it is left out and the usual methods
// (UPI QR or UPI apps, cards, netbanking, wallets) appear as before.
const CHECKOUT_DISPLAY = {
  blocks: {
    upi_id: { name: "Pay by UPI ID", instruments: [{ method: "upi", flows: ["collect"] }] },
  },
  sequence: ["block.upi_id"],
  preferences: { show_default_blocks: true },
};

// The server prices the pass from its code and currency; nothing here sets an amount.
// phase: idle | creating | open | verifying | confirming | held | paid
// After the customer has paid, the button never comes back: if the server can't confirm at
// once, the page waits for the real result ("confirming"), and if that takes too long it
// stays locked ("held") with a pointer to Orders, so nobody pays a second time by mistake.

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// "2027-12-31" -> "31 Dec 2027".
function accessDate(value) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value ?? "");
  if (!match) return value;
  return new Date(+match[1], +match[2] - 1, +match[3]).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
}

export default function RazorpayCheckout({ planCode, currency, label, description, email, onPaid, className = "btn lp-btn" }) {
  const [phase, setPhase] = useState("idle");
  const [message, setMessage] = useState("");
  const [tone, setTone] = useState("");
  const live = useRef(true);
  useEffect(() => () => { live.current = false; }, []);

  function succeed(result, orderId) {
    setPhase("paid");
    setTone("success");
    setMessage(result.planExpiresAt ? `Payment received. Plus is active through ${accessDate(result.planExpiresAt)}.` : "Payment received. Plus is active.");
    onPaid?.({ ...result, orderId });
  }

  // Asks the server to look the order up with Razorpay, for about two minutes.
  async function waitForConfirmation(orderId) {
    setPhase("confirming");
    setTone("");
    setMessage("Payment received. We're confirming it with Razorpay, which can take a minute. Please don't pay again.");
    for (let attempt = 0; attempt < 14 && live.current; attempt += 1) {
      await sleep(attempt < 4 ? 3000 : 10_000);
      if (!live.current) return;
      const result = await api.checkPaymentOrder(orderId).catch(() => null);
      if (result?.state === "granted") {
        succeed(result, orderId);
        return;
      }
      if (result?.state === "unfulfilled") {
        setPhase("held");
        setTone("error");
        setMessage("We couldn't complete this payment, so it will be returned to your original payment method within 5 to 7 working days.");
        return;
      }
    }
    if (!live.current) return;
    setPhase("held");
    setTone("");
    setMessage("We're still confirming your payment. Your access will update within a few minutes, and the order will appear under Orders on your profile.");
  }

  function fail(text) {
    setTone("error");
    setMessage(text);
    setPhase("idle");
  }

  async function pay() {
    setPhase("creating");
    setTone("");
    setMessage("");
    let order;
    try {
      await loadCheckout();
      order = await api.createPaymentOrder({ planCode, currency });
    } catch (error) {
      fail(error.message || "We couldn't start the payment. Try again in a moment.");
      return;
    }

    const checkout = new window.Razorpay({
      key: order.keyId,
      amount: order.amount,
      currency: order.currency,
      order_id: order.orderId,
      name: "DesignRounds",
      description,
      prefill: { email },
      theme: { color: "#2b59c3" },
      config: { display: CHECKOUT_DISPLAY },
      modal: {
        ondismiss: () => {
          setPhase("idle");
          setTone("");
          setMessage("Payment cancelled.");
        },
      },
      handler: async (response) => {
        setPhase("verifying");
        try {
          const result = await api.verifyPayment({
            razorpay_order_id: response.razorpay_order_id,
            razorpay_payment_id: response.razorpay_payment_id,
            razorpay_signature: response.razorpay_signature,
          });
          if (!live.current) return;
          succeed(result, response.razorpay_order_id);
        } catch {
          // Razorpay says the customer paid; only the confirmation failed. Wait for it.
          waitForConfirmation(response.razorpay_order_id);
        }
      },
    });

    checkout.on("payment.failed", (response) => {
      // The modal stays open so the learner can try another method; the message explains why.
      setTone("error");
      setMessage(response.error?.description || "The payment failed. Try again or use another method.");
    });

    setPhase("open");
    checkout.open();
  }

  const busy = phase === "creating" || phase === "verifying" || phase === "open" || phase === "confirming";
  const buttonText = phase === "creating" ? "Starting…"
    : phase === "verifying" || phase === "confirming" ? "Confirming your payment…"
    : phase === "open" ? "Complete payment in the window…"
    : phase === "held" ? "Payment received"
    : label;

  return (
    <div className="razorpay-checkout">
      <button type="button" className={className} onClick={pay} disabled={busy || phase === "paid" || phase === "held"}>
        {busy ? <LoaderCircle size={16} className="spin" /> : <CreditCard size={16} />} {buttonText}
      </button>
      {message && (
        <p className={`checkout-message${tone ? ` is-${tone}` : ""}`} role={tone === "error" ? "alert" : "status"}>{message}</p>
      )}
    </div>
  );
}
