// The steps of the admin activation funnel (src/pages/ActivationFunnel.jsx), counted by
// server/modules/activation.js: from a new account to a first review, then coming back.
// Each step is a subset of the one before (server/modules/activation.js counts every
// learner by the furthest stage their rounds reached), so "% of previous" is a real
// conversion rate. Onboarding is required before practising, so it is shown as a note.
export const LEARNER_STEPS = [
  ["signed_up", "Signed up", "Accounts created in the window"],
  ["started_round", "Started a round", "Opened a full design round"],
  ["placed_component", "Placed a component", "Put at least one component on the canvas"],
  ["reviewable_design", "Built a reviewable design", "3+ components and 2+ connections"],
  ["finished_round", "Finished a reviewable round", "Pressed Finish with a reviewable design"],
  ["got_review", "Got a review", "At least one review came back"],
  ["came_back", "Came back after a review", "Practised on two or more days"],
];

export const ROUND_STEPS = [
  ["started", "Started"],
  ["placed_component", "Placed a component"],
  ["reviewable_design", "Reviewable design"],
  ["finished", "Finished while reviewable"],
  ["reviewed", "Reviewed"],
];

// The step that loses the largest share of the people who reached the one before it:
// the place to work on first. Null when nobody drops out.
export function biggestDrop(steps, counts) {
  let worst = null;
  for (let index = 1; index < steps.length; index += 1) {
    const before = counts[steps[index - 1][0]] ?? 0;
    const lost = before - (counts[steps[index][0]] ?? 0);
    if (before > 0 && lost > 0 && (!worst || lost / before > worst.rate)) worst = { key: steps[index][0], rate: lost / before };
  }
  return worst?.key ?? null;
}
