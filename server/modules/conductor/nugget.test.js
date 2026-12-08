import assert from "node:assert/strict";
import { test } from "node:test";
import { plan as makePlan } from "./plan.js";
import { DRILL_COMMUNICATION_STALE_MS, drillCommunicationPending, nuggetDebriefSent, nuggetDrillConventions, nuggetIncidentResolved, nuggetInterviewerExplainedFix, nuggetLearnerNearFix, nuggetWrapMessage } from "./nugget.js";
import { decideTick } from "./ticks.js";

const conventions = { maxFollowUpsPerItem: 2, maxChallengesPerMisconception: 1, hintsPerRound: 3, stageOverrunFactor: 1.5, wrapUpAt: 0.95, maxAssessmentsPerTurn: 4, minCanvasComponents: 3, minCanvasConnections: 2, drawCooldownTurns: 2, maxDrawRequestsPerItem: 2, timeWarnings: [0.8], idleNudgeMs: 180_000, drawingWithoutTalkingMs: 240_000, proactiveCooldownMs: 90_000 };

test("nuggetIncidentResolved when band is adequate", () => {
  assert.equal(nuggetIncidentResolved({ status: "open", band: "adequate" }), true);
  assert.equal(nuggetIncidentResolved({ status: "open", band: "weak" }), false);
  assert.equal(nuggetIncidentResolved({ status: "answered", band: "adequate" }), true);
});

test("nuggetWrapMessage includes reference debrief", () => {
  const text = nuggetWrapMessage({ miniPack: { agenda: [{ referenceFix: "Use CRDT merge." }] } });
  assert.match(text, /Quick debrief: Use CRDT merge\./);
});

test("plan: incident drill with adequate focus allows wrap_up only", () => {
  const agenda = new Map([["incident.fix", { id: "incident.fix", stage: "deep_dive", triggers: { keywords: [], componentKinds: [] } }]]);
  const items = [{ itemId: "incident.fix", position: 0, stage: "deep_dive", dimension: "x", weight: 3, required: true, status: "open", band: "adequate", followUps: 0, hintLevel: 0, challenges: 0, misconceptions: [], evidence: [], openedSeq: 1, closedSeq: null, drawRequests: 0 }];
  const state = { stage: "deep_dive", focusItemId: "incident.fix", assumptions: [], activeMs: 60_000, stageStartedMs: 0, hintsUsed: 0, clarificationsAsked: [], ledgerVersion: 0, lastDrawAskSeq: null, componentsAtDrawAsk: null };
  const result = makePlan({ items, state, conventions, agenda, pacing: { deep_dive: 0.85, wrap_up: 0.15 }, minutes: 4, incidentDrill: true });
  assert.ok(result.allowedMoves.includes("wrap_up"));
  assert.ok(!result.allowedMoves.includes("move_on"));
  assert.ok(!result.allowedMoves.includes("curveball"));
});

test("decideTick: incident drill skips canvas proactive questions", () => {
  const clock = { roundElapsedMs: 60_000, roundBudgetMs: 240_000, stageElapsedMs: 30_000, stageBudgetMs: 200_000 };
  const none = decideTick({
    typing: false, pending: false, now: Date.now(), mode: "realistic", conventions, clock, timeWarnings: [],
    stage: "deep_dive", lastTurn: null, idleSinceAt: null, lastIdleHintAt: null, lastLearnerAt: null,
    lastProactiveAt: null, lastNudgeAt: null, proactiveLeft: 3, focusExhausted: false,
    canvas: { unexplained: true, itemId: "n-app", major: false, changedSinceLearner: false },
    incidentDrill: true, debriefDone: false,
  });
  assert.equal(none.action, "none");
});

test("nuggetDebriefSent detects debrief in turns", () => {
  assert.equal(nuggetDebriefSent([{ role: "interviewer", content: "Quick debrief: fix it." }]), true);
  assert.equal(nuggetDebriefSent([{ role: "interviewer", content: "Tell me more." }]), false);
});

test("nuggetLearnerNearFix matches overlapping learner answer", () => {
  const ref = "Use a distributed lock with lease renewal and fencing tokens.";
  assert.equal(nuggetLearnerNearFix("I'd add distributed lock, lease renewal, fencing tokens on writes.", ref), true);
  assert.equal(nuggetLearnerNearFix("Maybe scale out more servers?", ref), false);
});

test("nuggetDrillConventions tightens follow-ups", () => {
  const tight = nuggetDrillConventions({ maxFollowUpsPerItem: 3, wrapUpAt: 0.95 });
  assert.equal(tight.maxFollowUpsPerItem, 1);
  assert.equal(tight.wrapUpAt, 0.9);
});

test("nuggetInterviewerExplainedFix matches reference language", () => {
  const ref = "Use a distributed lock with lease renewal and fencing tokens.";
  assert.equal(nuggetInterviewerExplainedFix("You need distributed lock with lease renewal and fencing tokens on the writer.", ref), true);
  assert.equal(nuggetInterviewerExplainedFix("Can you say more about latency?", ref), false);
});

test("drill communication is pending until it arrives or the attempts run out", () => {
  const now = Date.parse("2026-12-08T12:00:00Z");
  const typed = [{ role: "learner", kind: "message", content: "Don't cache misses." }];
  const at = (msAgo) => new Date(now - msAgo).toISOString();
  assert.equal(drillCommunicationPending({ drill_communication_attempts: 0 }, typed, now), true, "one typed answer is enough");
  assert.equal(drillCommunicationPending({ drill_communication: { rating: "solid" } }, typed, now), false, "arrived");
  assert.equal(drillCommunicationPending({}, [{ role: "learner", kind: "audio", content: "" }], now), false, "nothing to judge");
  assert.equal(drillCommunicationPending({}, [{ role: "learner", kind: "hint_request", content: "" }], now), false, "a hint request is not an answer");
  assert.equal(drillCommunicationPending({ drill_communication_attempts: 1, drill_communication_started_at: at(5_000) }, typed, now), true, "first call running");
  assert.equal(drillCommunicationPending({ drill_communication_attempts: 2, drill_communication_started_at: at(5_000) }, typed, now), true, "last call still running");
  assert.equal(drillCommunicationPending({ drill_communication_attempts: 2, drill_communication_started_at: at(DRILL_COMMUNICATION_STALE_MS + 1) }, typed, now), false, "last call lost");
  assert.equal(drillCommunicationPending({ drill_communication_attempts: 2, drill_communication_started_at: null }, typed, now), false, "both calls failed");
});
