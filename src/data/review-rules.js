// What a design needs before it can be reviewed, shared by the server (which enforces it,
// server/modules/reviews.js), the finish dialog and the admin funnel.
export const REVIEWABLE = { components: 3, connections: 2 };

// Components are service nodes only, the same count the review checks (server/modules/ai/context.js).
export function designSize(nodes = [], edges = []) {
  return { components: nodes.filter((node) => node.type === "systemNode" || !node.type).length, connections: edges.length };
}

export const isReviewable = (size) => size.components >= REVIEWABLE.components && size.connections >= REVIEWABLE.connections;

// What finishing a full round can offer: its review straight away, a warning that the
// design is too small to review, or (no reviews left, or AI unavailable) a plain finish.
export function finishOffer({ size, allowance, aiAvailable }) {
  if (!isReviewable(size)) return "too_small";
  if (!aiAvailable || !allowance || allowance.remaining <= 0) return "finish_only";
  return "review";
}
