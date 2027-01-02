import { query } from "../../db.js";
import { confirmCaptures } from "./confirm.js";
import { gateway } from "./gateway.js";
import { issueMissingInvoices } from "./invoices.js";
import { issueRefund } from "./refunds.js";
import { sendPlanEndingReminders } from "./reminders.js";
import { confirmationSources } from "./sources.js";
import { applyRefundProcessed, expireOrder, markRefundFailed } from "./settle.js";

// The safety net for the two ways money goes missing: a checkout callback and a webhook
// both lost, and a refund request that crashed before Razorpay recorded it. Runs on a
// schedule (see routes.js). Every step is idempotent, so overlapping runs are harmless.
export async function reconcilePayments() {
  const report = { orders: 0, granted: 0, expired: 0, refunds: 0, errors: 0 };

  const orders = await query(
    `select id, status, razorpay_order_id, created_at < now() - interval '24 hours' as stale
       from payments
      where status in ('created', 'failed') and created_at < now() - interval '10 minutes'
        and created_at > now() - interval '7 days'
      order by created_at limit 100`
  );
  for (const order of orders) {
    report.orders++;
    try {
      const captures = await confirmationSources.reconciliation.facts({ orderId: order.razorpay_order_id });
      const results = await confirmCaptures(captures, { source: "reconciliation" });
      report.granted += results.filter((result) => result.outcome === "granted").length;
      if (captures.length === 0 && order.stale && order.status === 'created') {
        const result = await expireOrder(order.id);
        if (result.outcome === "expired") report.expired++;
      }
    } catch (error) {
      report.errors++;
      console.error("[payments] reconciliation of an order failed:", order.id, error.message);
    }
  }

  const refunds = await query(
    `select * from refunds
      where (status = 'requested' and created_at < now() - interval '5 minutes')
         or (status = 'pending' and created_at < now() - interval '30 minutes')
      order by created_at limit 100`
  );
  for (const refund of refunds) {
    try {
      // Ask Razorpay what happened to this refund, matched by our id or its own.
      const remote = await gateway().fetchPaymentRefunds(refund.razorpay_payment_id);
      const match = remote.find((item) => item.id === refund.razorpay_refund_id || item.notes?.refund_id === refund.id);
      if (!match) {
        // Razorpay never recorded it, so asking again cannot refund twice.
        if (refund.status === "requested") {
          await issueRefund(refund);
          report.refunds++;
        }
        continue;
      }
      if (match.status === "processed") {
        await applyRefundProcessed({ id: match.id, paymentId: match.payment_id, amount: match.amount, notes: match.notes });
        report.refunds++;
      } else if (match.status === "failed") {
        await markRefundFailed({ id: match.id }, "Razorpay rejected the refund");
      } else if (!refund.razorpay_refund_id) {
        await query(
          "update refunds set status = 'pending', razorpay_refund_id = $2, updated_at = now() where id = $1 and status = 'requested'",
          [refund.id, match.id]
        );
      }
    } catch (error) {
      report.errors++;
      console.error("[payments] reconciliation of a refund failed:", refund.id, error.message);
    }
  }

  // Invoices for captured payments that have none (invoicing was off, or issuing failed).
  try {
    const invoices = await issueMissingInvoices();
    report.invoices = invoices.issued;
  } catch (error) {
    report.errors++;
    console.error("[invoices] issuing missed invoices failed:", error.message);
  }

  // "Your Plus pass ends soon" emails, a week ahead. The sweep runs at 09:00 India time.
  try {
    const reminders = await sendPlanEndingReminders();
    report.reminders = reminders.sent;
  } catch (error) {
    report.errors++;
    console.error("[payments] Plus ending reminders failed:", error.message);
  }

  return report;
}
