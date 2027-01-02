import { useEffect, useRef, useState } from "react";
import { CircleCheck, EyeOff, LoaderCircle, Sparkles, Target, TriangleAlert, X } from "lucide-react";
import { api } from "../api.js";
import { useEscape } from "../components/ui.jsx";
import { MotionModal, useClosableMotion } from "../motion/MotionModal.jsx";
import { REVIEWABLE, finishOffer } from "../data/review-rules.js";
import { track } from "../analytics.js";
import { navigate } from "../router.js";

function plural(count, word) {
  return `${count} ${word}${count === 1 ? "" : "s"}`;
}

// Finishing a full round asks for its review in the same step. The review is the point
// of the round, yet few rounds got one while it was a separate "Get my review" decision
// after finishing. Making it the default (with a way to skip) removes that second step,
// and the copy makes clear the review is private practice, not a test: fear of being
// judged is a known reason people avoid asking for feedback.
export function FinishRoundDialog({ sessionId, isNugget, size, onCancel, onFinish }) {
  const { present, requestClose, onExitComplete } = useClosableMotion(onCancel);
  const [state, setState] = useState(isNugget ? { status: "ready" } : { status: "loading" });
  const [busy, setBusy] = useState(false);
  const primaryRef = useRef(null);
  useEscape(() => { if (!busy) requestClose(); });

  useEffect(() => {
    if (isNugget) return undefined;
    let cancelled = false;
    api.listReviews(sessionId)
      .then((data) => { if (!cancelled) setState({ status: "ready", allowance: data.allowance, aiAvailable: data.aiAvailable }); })
      // Finishing never depends on the review: without the allowance, offer the plain finish.
      .catch(() => { if (!cancelled) setState({ status: "ready", allowance: null, aiAvailable: false }); });
    return () => { cancelled = true; };
  }, [sessionId, isNugget]);

  useEffect(() => { if (state.status === "ready") primaryRef.current?.focus(); }, [state.status]);

  async function finish(review) {
    if (busy) return;
    setBusy(review ? "review" : "plain");
    const finished = await onFinish({ review });
    if (!finished) setBusy(false);
  }

  const offer = isNugget || state.status !== "ready" ? null : finishOffer({ size, ...state });
  const monthLeft = state.allowance ? Math.max(0, state.allowance.month.limit - state.allowance.month.used) : 0;

  return (
    <MotionModal present={present} onExitComplete={onExitComplete} onBackdropClose={() => { if (!busy) requestClose(); }} backdropClass="lock-backdrop">
      <section className="lock-modal finish-modal" role="dialog" aria-modal="true" aria-labelledby="finish-title" aria-describedby="finish-lede">
        <button className="lock-close" onClick={requestClose} disabled={Boolean(busy)} aria-label="Keep designing"><X size={18} /></button>
        <span className="report-icon"><CircleCheck size={20} /></span>
        <h2 id="finish-title">{isNugget ? "Finish this drill?" : "Finish this round?"}</h2>
        <p id="finish-lede" className="lock-lede">Your design is saved and becomes read-only. You can reopen it anytime to keep editing.</p>

        {state.status === "loading" && <p className="finish-loading" role="status"><LoaderCircle size={15} className="spin" /> Checking your reviews…</p>}

        {offer === "review" && (
          <div className="finish-review">
            <strong><Sparkles size={15} /> Your review starts as soon as you finish</strong>
            <ul>
              <li><Target size={14} /> A score on six interview dimensions, tied to the components in your design.</li>
              <li><EyeOff size={14} /> Private: only you see it. It's practice, so a low score just shows what to work on next.</li>
            </ul>
            <small>{state.allowance.round.limit === 1 ? "Uses this round's review" : `Uses 1 of this round's ${state.allowance.round.limit} reviews`} · {monthLeft} left this month. If it fails, it isn't counted.</small>
          </div>
        )}

        {offer === "too_small" && (
          <div className="finish-warning" role="note">
            <TriangleAlert size={16} />
            <p>Reviews need at least {REVIEWABLE.components} components and {REVIEWABLE.connections} connections. You have {plural(size.components, "component")} and {plural(size.connections, "connection")}, so this round would finish without a review.</p>
          </div>
        )}

        {offer === "finish_only" && (
          <p className="finish-note">{!state.aiAvailable
            ? "Reviews are unavailable right now. Finish now, and you can ask for the review from the Review tab later."
            : "You've used the reviews available for this round, so it will finish without a new review."}</p>
        )}

        <div className="lock-actions finish-actions">
          {offer === "review" && (
            <>
              <button ref={primaryRef} className="btn btn-primary" onClick={() => finish(true)} disabled={Boolean(busy)}>
                {busy === "review" ? <LoaderCircle size={16} className="spin" /> : <Sparkles size={16} />} Finish and get my review
              </button>
              <button className="btn btn-ghost" onClick={() => finish(false)} disabled={Boolean(busy)}>
                {busy === "plain" && <LoaderCircle size={16} className="spin" />} Finish without a review
              </button>
            </>
          )}
          {offer === "too_small" && (
            <>
              <button ref={primaryRef} className="btn btn-primary" onClick={requestClose} disabled={Boolean(busy)}>Keep designing</button>
              <button className="btn btn-ghost" onClick={() => finish(false)} disabled={Boolean(busy)}>
                {busy && <LoaderCircle size={16} className="spin" />} Finish anyway
              </button>
            </>
          )}
          {(isNugget || offer === "finish_only") && (
            <>
              <button ref={primaryRef} className="btn btn-primary" onClick={() => finish(false)} disabled={Boolean(busy)}>
                {busy && <LoaderCircle size={16} className="spin" />} {isNugget ? "Finish drill" : "Finish round"}
              </button>
              <button className="btn btn-ghost" onClick={requestClose} disabled={Boolean(busy)}>Keep designing</button>
            </>
          )}
        </div>
      </section>
    </MotionModal>
  );
}

// A visitor's "Finish round" (issue #147): finishing, the review and the interviewer
// need an account. The design stays in this browser and moves into the account on
// sign-in, so signing in loses nothing.
export function GuestSubmitDialog({ promptId, onCancel }) {
  const { present, requestClose, onExitComplete } = useClosableMotion(onCancel);
  const primaryRef = useRef(null);
  useEscape(requestClose);
  useEffect(() => { primaryRef.current?.focus(); }, []);
  return (
    <MotionModal present={present} onExitComplete={onExitComplete} onBackdropClose={requestClose} backdropClass="lock-backdrop">
      <section className="lock-modal finish-modal" role="dialog" aria-modal="true" aria-labelledby="guest-submit-title" aria-describedby="guest-submit-lede">
        <button className="lock-close" onClick={requestClose} aria-label="Keep designing"><X size={18} /></button>
        <span className="report-icon"><CircleCheck size={20} /></span>
        <h2 id="guest-submit-title">Sign in to submit your design</h2>
        <p id="guest-submit-lede" className="lock-lede">It's free. Your design is saved in this browser and moves into your account as soon as you sign in, so you pick up right where you are.</p>
        <div className="finish-review">
          <strong><Sparkles size={15} /> With an account you can</strong>
          <ul>
            <li><Target size={14} /> Finish the round and get a review on six interview dimensions.</li>
            <li><EyeOff size={14} /> Keep your designs private and come back to them from any device.</li>
          </ul>
        </div>
        <div className="lock-actions finish-actions">
          <a ref={primaryRef} className="btn btn-primary" href={guestSignInHref(promptId)} onClick={(event) => { event.preventDefault(); onSignIn(promptId); }}>Sign in to submit</a>
          <button className="btn btn-ghost" onClick={requestClose}>Keep designing</button>
        </div>
      </section>
    </MotionModal>
  );
}

// After sign-in (and onboarding, for a new account) the learner lands on /start/<id>,
// which opens their round; the workspace then copies the browser draft into it.
export const guestSignInHref = (promptId) => `/signin?next=${encodeURIComponent(`/start/${promptId}`)}`;

function onSignIn(promptId) {
  track("guest_round_signin", { prompt_id: promptId });
  navigate(guestSignInHref(promptId));
}
