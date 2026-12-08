import { useEffect, useState } from "react";
import { LoaderCircle } from "lucide-react";
import { api } from "../api.js";
import { LEARNER_STEPS, ROUND_STEPS, biggestDrop } from "../data/activation.js";

const WINDOWS = [7, 30, 90];

const percent = (part, whole) => (whole ? `${Math.round((part / whole) * 100)}%` : "–");

function FunnelSteps({ steps, counts, label }) {
  const first = counts[steps[0][0]];
  const worst = biggestDrop(steps, counts);
  return (
    <ol className="funnel" aria-label={label}>
      {steps.map(([key, name, hint], index) => {
        const value = counts[key];
        const previous = index ? counts[steps[index - 1][0]] : null;
        return (
          <li key={key} className={key === worst ? "funnel-worst" : ""}>
            <div className="funnel-label">
              <strong>{name}</strong>
              {hint && <small>{hint}</small>}
            </div>
            <div className="funnel-bar" aria-hidden="true"><span style={{ width: first ? `${Math.max(2, (value / first) * 100)}%` : "0%" }} /></div>
            <div className="funnel-count">
              <strong>{value.toLocaleString("en-IN")}</strong>
              <small>{index ? `${percent(value, previous)} of previous` : "100%"}{key === worst ? " · biggest drop" : ""}</small>
            </div>
          </li>
        );
      })}
    </ol>
  );
}

// Counted from our own tables, so it covers every account, not only people who
// accepted analytics cookies (server/modules/activation.js).
export function ActivationFunnel() {
  const [days, setDays] = useState(30);
  const [state, setState] = useState({ status: "loading" });
  useEffect(() => {
    let cancelled = false;
    setState({ status: "loading" });
    api.adminActivation(days)
      .then((data) => { if (!cancelled) setState({ status: "ready", data }); })
      .catch((error) => { if (!cancelled) setState({ status: "error", error }); });
    return () => { cancelled = true; };
  }, [days]);

  return (
    <>
      <div className="admin-filters">
        {WINDOWS.map((span) => <button key={span} aria-pressed={days === span} onClick={() => setDays(span)}>Last {span} days</button>)}
      </div>
      {state.status === "loading" && <p className="learn-loading"><LoaderCircle size={16} className="spin" /> Loading…</p>}
      {state.status === "error" && <p className="form-error">{state.error.message}</p>}
      {state.status === "ready" && (
        <div className="activation">
          <section>
            <h2>New learners</h2>
            <p className="activation-lede">People who signed up in the last {days} days, and the furthest each one got. Admin accounts are left out.</p>
            <FunnelSteps steps={LEARNER_STEPS} counts={state.data.learners} label="Learner funnel" />
            <p className="activation-note">{state.data.learners.onboarded} of {state.data.learners.signed_up} finished onboarding. Incident drills: {state.data.learners.started_drill} started one, {state.data.learners.finished_drill} finished one.</p>
          </section>
          <section>
            <h2>Rounds</h2>
            <p className="activation-lede">Every full round started in the last {days} days.</p>
            <FunnelSteps steps={ROUND_STEPS} counts={state.data.rounds} label="Round funnel" />
            <dl className="admin-stats activation-leaks">
              <div><dt>Finished, reviewable, no review</dt><dd>{state.data.rounds.finished_not_reviewed}</dd></div>
              <div><dt>Finished too small to review</dt><dd>{state.data.rounds.finished_too_small}</dd></div>
              <div><dt>Left unfinished over a day</dt><dd>{state.data.rounds.left_unfinished}</dd></div>
            </dl>
          </section>
        </div>
      )}
    </>
  );
}
