import { useState } from "react";
import { ArrowRight, LoaderCircle } from "lucide-react";
import { api } from "../api.js";
import { navigate } from "../router.js";

// Starts the next drill up the same question's ladder (same design, a harder incident).
export function NextLevelButton({ next, small = false }) {
  const [state, setState] = useState({ busy: false, error: "" });
  const go = async () => {
    setState({ busy: true, error: "" });
    try {
      const { session } = await api.startNuggetSession({ nuggetId: next.id });
      navigate(`/workspace/${session.id}`);
    } catch (error) {
      setState({ busy: false, error: error.message || "Could not start the next drill." });
    }
  };
  return (
    <>
      <button type="button" className={`button button-dark${small ? " button-small" : ""}`} onClick={go} disabled={state.busy}>
        {state.busy ? <LoaderCircle size={15} className="spin" /> : null}
        Next: level {next.level} · {next.difficulty} <ArrowRight size={small ? 14 : 15} />
      </button>
      {state.error && <p className="form-error" role="alert">{state.error}</p>}
    </>
  );
}
