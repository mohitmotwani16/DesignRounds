import assert from "node:assert/strict";
import { test } from "node:test";
import { REVIEWABLE, designSize, finishOffer, isReviewable } from "../../src/data/review-rules.js";
import { LEARNER_STEPS, ROUND_STEPS, biggestDrop } from "../../src/data/activation.js";

const allowance = (remaining) => ({ remaining, round: { used: 0, limit: 1 }, month: { used: 0, limit: 5 } });
const node = (type) => ({ type });

test("design size counts service components only, like the review", () => {
  const nodes = [node("systemNode"), node(undefined), node("textNode"), node("noteNode"), node("groupNode"), node("tableNode"), node("pointNode")];
  assert.deepEqual(designSize(nodes, [{}, {}, {}]), { components: 2, connections: 3 });
  assert.deepEqual(designSize(), { components: 0, connections: 0 });
});

test("a design is reviewable from the review's minimums", () => {
  assert.equal(isReviewable(REVIEWABLE), true);
  assert.equal(isReviewable({ components: REVIEWABLE.components - 1, connections: 10 }), false);
  assert.equal(isReviewable({ components: 10, connections: REVIEWABLE.connections - 1 }), false);
});

test("finishing offers the review only when it can be given", () => {
  const big = { components: 5, connections: 4 };
  assert.equal(finishOffer({ size: big, allowance: allowance(1), aiAvailable: true }), "review");
  assert.equal(finishOffer({ size: big, allowance: allowance(0), aiAvailable: true }), "finish_only", "no reviews left");
  assert.equal(finishOffer({ size: big, allowance: allowance(1), aiAvailable: false }), "finish_only", "AI unavailable");
  assert.equal(finishOffer({ size: big, allowance: null, aiAvailable: false }), "finish_only", "allowance couldn't load");
  assert.equal(finishOffer({ size: { components: 2, connections: 1 }, allowance: allowance(1), aiAvailable: true }), "too_small");
});

test("the biggest drop is the largest share lost between two steps", () => {
  const counts = { started: 20, placed_component: 18, reviewable_design: 9, finished: 6, reviewed: 2 };
  // 10% lost, then 50%, then 33%, then 67%.
  assert.equal(biggestDrop(ROUND_STEPS, counts), "reviewed");
  assert.equal(biggestDrop(ROUND_STEPS, { started: 0, placed_component: 0, reviewable_design: 0, finished: 0, reviewed: 0 }), null);
  assert.equal(biggestDrop(ROUND_STEPS, { started: 3, placed_component: 3, reviewable_design: 3, finished: 3, reviewed: 3 }), null);
});

test("every funnel step has a key, a name and a hint", () => {
  for (const [key, name, hint] of LEARNER_STEPS) assert.ok(key && name && hint);
  assert.equal(new Set(LEARNER_STEPS.map(([key]) => key)).size, LEARNER_STEPS.length);
});
