import { useEffect, useRef, useState } from "react";
import { ArrowRight, Check, ChevronRight, MessageCircle, Minus } from "lucide-react";
import { api } from "../api.js";
import { track } from "../analytics.js";
import { COMMUNICATION, PLUS_FEATURES, RUBRIC } from "../data/plans.js";
import { CURRENCIES, formatMoney, PASSES } from "../data/passes.js";
import { SiteFooter, useReveal } from "../components/site.jsx";
import { useAuth } from "../auth.jsx";
import { Link } from "../router.js";
import { topicPath } from "../learn/catalog.js";
import RazorpayCheckout from "../components/RazorpayCheckout.jsx";
import { useVisitorCurrency } from "../useVisitorCurrency.js";

// Free against Plus, row by row. true and false render as a mark; text is shown as is.
// No counts here (questions, reviews): the free tier is described by what it covers.
const COMPARE = [
  ["Practice questions", "A selection in every discipline", "Every question, every level"],
  ["Architecture canvas with autosave and version history", true, true],
  ["Live AI interviewer, by voice or text", "Your first round, on a free question", "Every round"],
  ["Feedback on how you communicate", "In your free interviewer round", true],
  ["Hints when you're stuck", "In your free interviewer round", true],
  ["AI review of your design, scored on the full rubric", true, true],
  ["What the review reads", "Your diagram and “Why this choice?” notes", "Your diagram, notes and the interview"],
  ["Review detail", "Scores, top strength and top risk", "Coaching on every decision"],
  ["Review again after fixing your design", false, true],
  ["System design handbook and roadmaps", true, true],
];

// India sees rupees with GST; everyone else sees dollars (see useVisitorCurrency). The
// prerendered page shows rupees; buying waits until the server has answered.
// The passes, priced from src/data/passes.js: the same table the server charges from.

// How much less a longer pass costs per month than the shortest one, rounded down so it
// never overstates the saving: the 1-year pass against four 3-month passes.
function savingPercent(pass, currency) {
  const shortest = [...PASSES].sort((a, b) => a.termMonths - b.termMonths)[0];
  if (shortest.code === pass.code) return 0;
  const sameTermCost = (shortest.prices[currency].base / shortest.termMonths) * pass.termMonths;
  return Math.floor(((sameTermCost - pass.prices[currency].base) / sameTermCost) * 100);
}

function PassPicker({ user, onPlus, onPaid }) {
  const visitorCurrency = useVisitorCurrency();
  const known = Boolean(CURRENCIES[visitorCurrency]);
  const currency = known ? visitorCurrency : "INR";

  return (
    <div className={`plus-passes${known ? "" : " is-pending"}`} aria-busy={visitorCurrency === null}>
      {visitorCurrency === "unknown" && (
        <p className="plus-currency-note" role="alert">We couldn't load your price. Reload the page to try again.</p>
      )}

      <div className="plus-pass-grid">
        {PASSES.map((pass) => {
          const price = pass.prices[currency];
          return (
            <article key={pass.code} className={`plus-pass${pass.bestValue ? " is-best" : ""}`}>
              {pass.bestValue && <span className="plus-pass-badge">Best value</span>}
              <h3>{pass.name}</h3>
              <p className="plus-pass-price">{formatMoney(price.base, currency)}</p>
              {CURRENCIES[currency].taxRate > 0 && <p className="plus-pass-detail">{formatMoney(price.base, currency)} + {formatMoney(price.tax, currency)} ({Math.round(CURRENCIES[currency].taxRate * 100)}% {CURRENCIES[currency].taxName}) = <strong>{formatMoney(price.total, currency)}</strong></p>}
              {savingPercent(pass, currency) > 0 && <p className="plus-pass-save">{savingPercent(pass, currency)}% less than buying 3-month passes</p>}
              {!known ? (
                <div className="plus-pass-action"><button type="button" className="btn lp-btn" disabled>{user ? `Buy ${pass.name}` : "Sign in to buy"}</button></div>
              ) : user ? (
                <RazorpayCheckout
                  planCode={pass.code}
                  currency={currency}
                  label={onPlus ? `Extend by ${pass.termLabel}` : `Buy ${pass.name}`}
                  description={`DesignRounds Plus · ${pass.name}`}
                  email={user.email}
                  onPaid={(result) => onPaid(pass, currency, result)}
                />
              ) : (
                <div className="plus-pass-action"><Link className="btn lp-btn" to={`/signin?next=${encodeURIComponent("/plus")}`}>Sign in to buy <ArrowRight size={17} /></Link></div>
              )}
            </article>
          );
        })}
      </div>

      {onPlus && <p className="plus-pass-note">A new pass starts the day after your current access ends.</p>}
      <p className="plus-pass-terms">
        One-time payment that doesn't renew. All purchases are final, except payment errors (<Link to="/refunds">refund policy</Link>).
        Pay by UPI, card, netbanking or wallet, processed securely by Razorpay. Your invoice is emailed to you and kept under Orders on your profile.
      </p>
    </div>
  );
}

// Shown for one minute after a payment: the invoice for that order, once it is issued (just
// after the grant, so it is looked up a few times). Later downloads live under Orders on the
// profile page. Nothing is shown when no invoice is issued (invoicing switched off).
const INVOICE_VISIBLE_MS = 60_000;

function InvoiceReady({ orderId }) {
  const [invoice, setInvoice] = useState(null);
  const [visible, setVisible] = useState(true);
  useEffect(() => {
    if (!orderId) return undefined;
    let live = true;
    let hide = null;
    setInvoice(null);
    setVisible(true);
    (async () => {
      for (let attempt = 0; attempt < 6 && live; attempt += 1) {
        await new Promise((resolve) => setTimeout(resolve, 1500));
        const result = await api.myOrders().catch(() => null);
        const found = result?.orders?.find((order) => order.orderId === orderId)?.invoice;
        if (found && live) {
          setInvoice(found);
          hide = setTimeout(() => { if (live) setVisible(false); }, INVOICE_VISIBLE_MS);
          return;
        }
      }
    })();
    return () => { live = false; if (hide) clearTimeout(hide); };
  }, [orderId]);
  if (!invoice || !visible) return null;
  return (
    <div className="plus-invoice-ready" role="status">
      <span>Your invoice {invoice.number} is ready.</span>
      <a href={`/api/v1/payments/invoices/${invoice.id}/pdf`} download>Download PDF <ArrowRight size={14} /></a>
      <small>You can download it again any time from <Link to="/profile#orders">Orders</Link> on your profile.</small>
    </div>
  );
}

// The closing call to action scrolls back to the passes at the top.
function focusPasses(event) {
  const target = document.getElementById("passes");
  if (!target) return;
  event.preventDefault();
  target.scrollIntoView({ behavior: "smooth", block: "center" });
  target.querySelector("button, a")?.focus({ preventScroll: true });
}

export default function PlusPage() {
  const ref = useRef(null);
  useReveal(ref);
  const { user, refresh } = useAuth();
  const onPlus = user?.plan === "plus";

  // After a verified payment, reload the account so the page (and the rest of the app) sees Plus.
  const [paidOrderId, setPaidOrderId] = useState(null);
  function handlePaid(pass, currency, result) {
    track("plus_purchased", { pass: pass.code, currency });
    refresh();
    setPaidOrderId(result?.orderId ?? null);
  }

  return (
    <main className="lp plus-page dot-ground" ref={ref}>
      <section className="plus-hero wrap" aria-labelledby="plus-title">
        <nav className="crumbs" aria-label="Breadcrumb"><Link to="/">Home</Link><ChevronRight size={13} /><Link to="/#pricing">Pricing</Link><ChevronRight size={13} /><span aria-current="page">Plus</span></nav>
        <h1 id="plus-title" className="rise" style={{ "--d": 0 }}>DesignRounds Plus</h1>
        <p className="plus-sub rise" style={{ "--d": 1 }}>For the last weeks before your interviews: every round, a live AI interviewer to talk your design through with, and feedback on both the design and the way you explain it.</p>
        <div id="passes" className="plus-buy rise" style={{ "--d": 2 }}>
          {onPlus ? (
            <p className="plus-status">
              <Check size={18} /> You're on Plus{user.planExpiresAt ? ` through ${user.planExpiresAt}` : ""}. Every round and the live interviewer are unlocked.
            </p>
          ) : (
            <p className="plus-price">Choose your pass<small>One pass. Every round. No renewals, no surprises.</small></p>
          )}
          <PassPicker user={user} onPlus={onPlus} onPaid={handlePaid} />
          {paidOrderId && <InvoiceReady orderId={paidOrderId} />}
        </div>
      </section>

      <section className="lp-section wrap" aria-labelledby="plus-included-title">
        <h2 id="plus-included-title" className="lp-h2 reveal">What's included</h2>
        <ul className="plus-features">
          {PLUS_FEATURES.map((feature, index) => (
            <li key={feature.title} className="reveal" style={{ transitionDelay: `${index * 60}ms` }}>
              <span className="plus-check" aria-hidden="true"><Check size={16} /></span>
              <h3>{feature.title}</h3>
              <p>{feature.text}</p>
            </li>
          ))}
        </ul>
      </section>

      <section className="lp-section plus-grades wrap" aria-labelledby="plus-grades-title">
        <div className="plus-grades-head reveal">
          <h2 id="plus-grades-title" className="lp-h2">Feedback on what interviewers grade</h2>
          <p className="lp-lead">Every review scores your design on a weighted rubric. With Plus, the interviewer also judges how you explain it, answer by answer.</p>
        </div>
        <div className="plus-rubrics">
          <div className="plus-rubric reveal">
            <h3>Your design</h3>
            <ul>
              {RUBRIC.map((dimension) => (
                <li key={dimension.id}>
                  <strong>{dimension.name}</strong>
                  <span>{dimension.text} <Link to={topicPath(dimension.guide)}>Guide: {dimension.guideTitle}</Link></span>
                </li>
              ))}
            </ul>
          </div>
          <div className="plus-rubric plus-rubric-talk reveal">
            <h3><MessageCircle size={20} aria-hidden="true" /> How you communicate</h3>
            <ul>
              {COMMUNICATION.map((signal) => (
                <li key={signal.name}><strong>{signal.name}</strong><span>{signal.text}</span></li>
              ))}
            </ul>
            <p className="plus-rubric-note">The interviewer notes these on every answer, typed or spoken, and the final review sums them up with what to practise next.</p>
          </div>
        </div>
      </section>

      <section className="lp-section wrap" aria-labelledby="plus-compare-title">
        <h2 id="plus-compare-title" className="lp-h2 reveal">Free vs Plus</h2>
        <div className="table-wrap plus-compare reveal">
          <table>
            <thead><tr><th scope="col">Feature</th><th scope="col">Free</th><th scope="col">Plus</th></tr></thead>
            <tbody>
              {COMPARE.map(([feature, inFree, inPlus]) => (
                <tr key={feature}>
                  <th scope="row">{feature}</th>
                  {[inFree, inPlus].map((value, index) => (
                    <td key={index}>{value === true ? <Check size={18} aria-label="Included" /> : value === false ? <Minus size={18} aria-label="Not included" /> : value}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {!onPlus && (
        <section className="lp-close" aria-labelledby="plus-close-title">
          <div className="lp-close-copy">
            <h2 id="plus-close-title">Ready for every round?</h2>
            <p>Pick a pass for the weeks before your interviews. Not sure yet? Every free feature stays free: start a round and the review will show you where you stand.</p>
            <a className="btn lp-btn lp-btn-on-accent" href="#passes" onClick={focusPasses}>Choose a pass <ArrowRight size={17} /></a>
          </div>
        </section>
      )}
      <SiteFooter />
    </main>
  );
}
