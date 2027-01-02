import { ChevronRight } from "lucide-react";
import { SiteFooter } from "../components/site.jsx";
import { Link } from "../router.js";
import { CONTACT_EMAIL } from "./Privacy.jsx";

// How to reach DesignRounds, for support, payments and grievances.
export default function ContactPage() {
  return (
    <main className="guide-page">
      <div className="wrap guide-wrap">
        <nav className="crumbs" aria-label="Breadcrumb"><Link to="/">Home</Link><ChevronRight size={13} /><span aria-current="page">Contact</span></nav>
        <article className="prose">
          <header>
            <h1>Contact us</h1>
          </header>
          <p>Email <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a> for anything about DesignRounds: your account, a practice round, a payment, an invoice or a complaint. Writing from the address on your account helps us find it quickly.</p>

          <h2>Payments and invoices</h2>
          <p>Include the payment date, the amount and, if you have it, the Razorpay payment ID. Your orders and invoices are under Orders on your <Link to="/profile#orders">profile page</Link>. Refunds are covered by our <Link to="/refunds">cancellation and refund policy</Link>.</p>

          <h2>Something not working</h2>
          <p>Use "Report a problem" at the bottom of any page. It sends us the page you were on, which helps us fix it faster.</p>

          <h2 id="grievances">Grievances</h2>
          <p>Send complaints to the same address. We acknowledge them within 48 hours and aim to resolve them within 30 days.</p>
        </article>
      </div>
      <SiteFooter />
    </main>
  );
}
