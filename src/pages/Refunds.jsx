import { ChevronRight } from "lucide-react";
import { SiteFooter } from "../components/site.jsx";
import { Link } from "../router.js";
import { CONTACT_EMAIL } from "./Privacy.jsx";

export const REFUNDS_UPDATED = "January 2, 2027";

// The cancellation and refund policy on its own page, as Razorpay asks merchants to
// publish it. The Terms summarise it and link here.
export default function RefundsPage() {
  return (
    <main className="guide-page">
      <div className="wrap guide-wrap">
        <nav className="crumbs" aria-label="Breadcrumb"><Link to="/">Home</Link><ChevronRight size={13} /><span aria-current="page">Cancellation and refunds</span></nav>
        <article className="prose">
          <header>
            <span className="kicker">Last updated {REFUNDS_UPDATED}</span>
            <h1>Cancellation and refund policy</h1>
          </header>
          <p>Plus is sold as a pass: a one-time payment for 3 or 12 months of access that doesn't renew. There's no subscription to cancel, and you're never charged again unless you buy another pass.</p>

          <h2>All purchases are final</h2>
          <p>Once a pass is active it can't be cancelled, paused or refunded, including if you stop using it before it ends or delete your account. Try the free rounds first to see whether Plus is right for you.</p>

          <h2>Payment errors</h2>
          <p>The one exception is a payment error. We return the money if:</p>
          <ul>
            <li>you were charged twice for the same order,</li>
            <li>you were charged but Plus wasn't activated, or</li>
            <li>you were charged an amount or currency different from the price shown.</li>
          </ul>
          <p>We usually detect these ourselves and return the payment without you having to ask. The money goes back to the original payment method, usually within 5 to 7 working days depending on your bank.</p>

          <h2>A failed payment that was debited</h2>
          <p>If a payment failed but your bank still took the money, it is normally reversed by your bank within 5 to 7 working days. If it isn't, write to us and we'll trace it with Razorpay.</p>

          <h2>How to reach us</h2>
          <p>Email <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a> from the address on your account with the payment date, the amount and, if you have it, the Razorpay payment ID from your payment confirmation. Your orders are listed under Orders on your <Link to="/profile#orders">profile page</Link>. We reply within 48 hours. See also our <Link to="/terms">Terms of Service</Link> and <Link to="/contact">contact details</Link>.</p>
        </article>
      </div>
      <SiteFooter />
    </main>
  );
}
