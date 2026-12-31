import { transaction } from "../../db.js";
import { sendInvoiceEmail } from "../../email.js";
import { issueInvoice } from "./invoices.js";
import { requestRefund } from "./refunds.js";
import { settleCapture } from "./settle.js";

// Settles captures from any source, then queues the refunds the settlement asks for and
// issues the invoice for a new grant. Every confirmation path (checkout, webhook,
// reconciliation) goes through here.
export async function confirmCaptures(captures, { source, eventId = null }) {
  const results = [];
  for (const capture of captures) {
    const result = await settleCapture(capture, { source, eventId });
    for (const refund of result.refunds) {
      await requestRefund({
        paymentId: result.payment.id,
        requestId: `auto:${refund.reason}:${refund.razorpayPaymentId}`,
        amount: refund.amount,
        reason: refund.note,
        razorpayPaymentId: refund.razorpayPaymentId,
      });
    }
    if (result.outcome === "granted") result.invoice = await invoiceAfterGrant(result.payment.id);
    results.push(result);
  }
  return results;
}

// The invoice is issued after the grant has committed, in its own transaction, so a
// problem with invoicing can never take a paid pass away. Whatever is missed here, the
// reconciliation sweep issues later.
async function invoiceAfterGrant(paymentId) {
  let invoice = null;
  try {
    invoice = await transaction((tx) => issueInvoice(tx, paymentId));
  } catch (error) {
    console.error("[invoices] could not issue the invoice for payment", paymentId, error?.message ?? error);
    return null;
  }
  if (invoice) {
    sendInvoiceEmail(invoice).catch((error) => console.error("[invoices] invoice email failed for", invoice.number, error?.message ?? error));
  }
  return invoice;
}
