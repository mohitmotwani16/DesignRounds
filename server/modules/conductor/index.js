import crypto from "node:crypto";
import { query, queryOne } from "../../db.js";
import { HttpError } from "../../http.js";
import { conductorEnabledForNewRounds } from "../../flags.js";
import { canvasNotes, diffSnapshots, snapshotOf } from "../ai/canvas.js";
import { filterFillerWords, parseAnswerContext } from "../ai/communication.js";
import { isAnonymousKind, isSignificantKind } from "../ai/components.js";
import { aiConfig } from "../ai/config.js";
import { clean, describeDiagram, nameComponents } from "../ai/context.js";
import { DATA_MODEL_HOW_TO, isDataModelKind } from "../ai/data-model.js";
import { AiError } from "../ai/errors.js";
import { leadingFields, runTask, runTaskStream } from "../ai/run.js";
import { formatTurns, summaryOutput } from "../ai/tasks/interviewer.js";
import { getPack, publishedVersion, renderProblem } from "../pks/index.js";
import { getNuggetRecord } from "../nuggets/index.js";
import { limitsFor } from "../plans.js";
import { promptById } from "../rounds.js";
import { TOPICS } from "../../../src/learn/catalog.js";
import { candidateSnapshot, conventions as ucsConventions, defaultMode, renderUniversal, ucsVersion } from "../ucs/index.js";
import { applyTurn, nextPoorResponseState } from "./apply.js";
import { canvasSignals } from "./canvas.js";
import { assembleBlocks } from "./assemble.js";
import { CLOSED, FOCUS_AREAS, KIND_FOR_MOVE, bandAtLeast, creditedBand } from "./moves.js";
import {
  nuggetDebriefSent,
  nuggetDrillConventions,
  nuggetIncidentResolved,
  nuggetInterviewerExplainedFix,
  nuggetLearnerNearFix,
  nuggetReferenceFix,
  nuggetWrapMessage,
} from "./nugget.js";
import { clockOf, focusItem, nextPendingItem, plan as makePlan, tickPlan } from "./plan.js";
import * as store from "./store.js";
import { conductorTask } from "./task.js";
import { WRAP_UP_TEXT, accrueActiveMs, decideTick } from "./ticks.js";
import { validateOutput, questionCount, withoutVerdict } from "./validate.js";

// The Interview Conductor (docs/design/interview-conductor.md): runs one live round.
// Each turn is PLAN (code) -> one model call -> VALIDATE (code) -> APPLY (code). The
// model picks a move and writes the words; code decides what is allowed and what the
// learner has demonstrated.

const GUIDED_OPENING_LINE = "This is a guided round: I'll tell you when an answer is good, point you to something to read if we move past a gap, and you can ask for a hint whenever you're stuck.";
const learnTitles = new Map(TOPICS.map((topic) => [topic.slug, topic.short ?? topic.title]));

// Whether a new round of this question should run on the Conductor.
export async function v3PackFor(promptId) {
  if (!conductorEnabledForNewRounds()) return null;
  return publishedVersion(promptId);
}

export function effectiveMinutes(session, prompt) {
  if (session?.session_kind === "nugget" && session.nugget_id) {
    return getNuggetRecord(session.nugget_id)?.nugget.minutes ?? 4;
  }
  return prompt?.minutes ?? 45;
}

export async function conductorPackVersion(session) {
  if (session.session_kind === "nugget" && session.nugget_id) {
    if (!conductorEnabledForNewRounds()) return null;
    return getNuggetRecord(session.nugget_id)?.version ?? null;
  }
  return v3PackFor(session.prompt_id);
}

// A ladder drill's opener already restates the symptom in one line (the full symptoms are on
// the canvas banner), so it opens alone. Retired drills' openers assumed the symptoms came first.
function nuggetOpening(nugget) {
  const item = nugget.miniPack.agenda[0];
  const text = nugget.level ? item.opener : `${nugget.scenario.symptoms} ${item.opener}`;
  return text.replace(/\s+/g, " ").trim();
}

export function nuggetOpeningText(nuggetId) {
  const record = getNuggetRecord(nuggetId);
  return record ? nuggetOpening(record.nugget) : null;
}

const LEGACY_FULL_ROUND_OPENING = /start with the requirements|Before you draw much, start with the requirements/i;

/** True when the stored opening is the generic full-round line, not an incident drill. */
export function isLegacyFullRoundOpening(content) {
  return Boolean(content && LEGACY_FULL_ROUND_OPENING.test(content));
}

/** (Re)start the Conductor or replace a stale v2/full-round opening for a nugget session. */
export function nuggetInterviewNeedsBootstrap({ stateRow, hasTurns, firstTurn, packVersion }) {
  if (!hasTurns) return true;
  if (isLegacyFullRoundOpening(firstTurn?.content)) return true;
  if (packVersion) {
    if (stateRow.engine !== "v3") return true;
    if (stateRow.stage === "requirements" || stateRow.stage === "high_level") return true;
    if (firstTurn?.move !== "open") return true;
  }
  return false;
}

export async function startNuggetRound(conn, { session, user }) {
  const record = getNuggetRecord(session.nugget_id);
  if (!record) throw new HttpError(404, "NOT_FOUND", "This incident drill is no longer available.");
  const { nugget, pack, version } = record;
  const prompt = promptById.get(session.prompt_id);
  const completed = await conn.queryOne("select count(*)::int as n from practice_sessions where user_id = $1 and status = 'completed'", [user.id]);
  const candidate = candidateSnapshot(user, { roundsCompleted: completed.n });
  const mode = session.interview_mode ?? defaultMode({ difficulty: prompt?.difficulty ?? "Intermediate", candidate });
  const agenda = pack.agenda;
  const first = agenda[0]?.id ?? null;
  await store.createRound(conn, {
    session,
    pins: { mode, ucsVersion: ucsVersion(), packVersion: version, route: `${aiConfig.vendor}/${aiConfig.tasks.interviewer.model}`, candidate },
    agenda,
    openingText: nuggetOpening(nugget),
    firstItemId: first,
    initialStage: "deep_dive",
  });
}

export function openingFor(pack, mode) {
  return mode === "guided" ? `${pack.opening}\n\n${GUIDED_OPENING_LINE}` : pack.opening;
}

// The opening (section 9): inside the caller's transaction, after interview_state exists.
// Pins the UCS version, pack version, route, mode and candidate snapshot; copies the
// agenda; says the pack's opening line; and opens the first requirements item silently.
export async function startRound(conn, { session, user, packVersion }) {
  const prompt = promptById.get(session.prompt_id);
  const record = await getPack(prompt.id, packVersion);
  const completed = await conn.queryOne("select count(*)::int as n from practice_sessions where user_id = $1 and status = 'completed'", [user.id]);
  const candidate = candidateSnapshot(user, { roundsCompleted: completed.n });
  const mode = session.interview_mode ?? defaultMode({ difficulty: prompt.difficulty, candidate });
  const agenda = record.pack.agenda;
  const first = nextPendingItem(agenda.map((item, position) => ({ itemId: item.id, position, stage: item.stage, weight: item.weight, required: item.required, status: "pending" })), "requirements");
  await store.createRound(conn, {
    session,
    pins: { mode, ucsVersion: ucsVersion(), packVersion, route: `${aiConfig.vendor}/${aiConfig.tasks.interviewer.model}`, candidate },
    agenda,
    openingText: openingFor(record.pack, mode),
    firstItemId: first?.itemId ?? null,
  });
}

// The mode can change only before the learner has said anything: it changes how the
// round is judged. The opening line is rewritten to match.
export async function changeMode(conn, { session, state, mode }) {
  await conn.query("update practice_sessions set interview_mode = $2 where id = $1", [session.id, mode]);
  if (state.engine !== "v3") return;
  let openingText;
  if (session.session_kind === "nugget" && session.nugget_id) {
    const record = getNuggetRecord(session.nugget_id);
    if (!record) throw new HttpError(404, "NOT_FOUND", "This incident drill is no longer available.");
    openingText = nuggetOpening(record.nugget);
  } else {
    const record = await getPack(session.prompt_id, state.pack_version);
    openingText = openingFor(record.pack, mode);
  }
  await conn.query("update interview_state set mode = $2, updated_at = now() where session_id = $1", [session.id, mode]);
  await conn.query("update interview_turns set content = $2 where session_id = $1 and seq = 1 and kind = 'opening'", [session.id, openingText]);
  await store.appendEvents(conn, session.id, [{ type: "mode_changed", payload: { mode } }]);
}

async function context({ session, user, stateRow }) {
  const round = store.toRound(stateRow);
  const prompt = promptById.get(session.prompt_id);
  if (session.session_kind === "nugget" && session.nugget_id) {
    const record = getNuggetRecord(session.nugget_id);
    if (!record) throw new HttpError(404, "NOT_FOUND", "This incident drill is no longer available.");
    const baseConventions = await ucsConventions({ version: round.ucsVersion, mode: round.mode, hintsPerRound: limitsFor(user, session).hintsPerRound });
    const conventions = nuggetDrillConventions(baseConventions);
    round.activeMs = accrueActiveMs({ activeMs: round.activeMs, lastActivityAt: round.lastActivityAt, now: Date.now(), capMs: conventions.activityGapCapMs });
    const items = await store.itemsFor(session.id);
    const design = describeDiagram(session.diagram);
    const agenda = new Map(record.pack.agenda.map((item) => [item.id, item]));
    return {
      round,
      prompt,
      record: { pack: record.pack, rendered: record.rendered, version: record.version, nugget: record.nugget },
      conventions,
      items,
      design,
      agenda,
      isNugget: true,
    };
  }
  const record = await getPack(prompt.id, round.packVersion);
  const conventions = await ucsConventions({ version: round.ucsVersion, mode: round.mode, hintsPerRound: limitsFor(user, session).hintsPerRound });
  round.activeMs = accrueActiveMs({ activeMs: round.activeMs, lastActivityAt: round.lastActivityAt, now: Date.now(), capMs: conventions.activityGapCapMs });
  const items = await store.itemsFor(session.id);
  const design = describeDiagram(session.diagram);
  const agenda = new Map(record.pack.agenda.map((item) => [item.id, item]));
  return { round, prompt, record, conventions, items, design, agenda, isNugget: false };
}

const learnerText = (turn) => {
  const answer = parseAnswerContext(turn.answer_context);
  return answer?.filteredContent ?? (turn.kind === "audio" ? filterFillerWords(turn.content) : turn.content);
};

// Learner text a quote may come from: recent turns (typed, and spoken in both raw and
// filler-reduced form) plus every note on the canvas.
function quoteSources(turns, diagram) {
  const sources = [];
  for (const turn of turns) {
    if (turn.role !== "learner" || !["message", "audio"].includes(turn.kind) || !turn.content) continue;
    const spoken = turn.kind === "audio";
    sources.push({ turnSeq: turn.seq, kind: turn.kind, spoken, text: turn.content });
    const filtered = learnerText(turn);
    if (filtered && filtered !== turn.content) sources.push({ turnSeq: turn.seq, kind: turn.kind, spoken, text: filtered });
  }
  for (const note of canvasNotes(diagram)) sources.push({ turnSeq: null, kind: "note", spoken: false, text: note });
  return sources;
}

// A move the model may not make, twice, is replaced by a template (section 5.5).
function templatedFallback({ plan, pack, items }) {
  const agenda = new Map(pack.agenda.map((item) => [item.id, item]));
  const base = { assessments: [], clarificationIds: [], newAssumption: "", nodeIds: [], coveredNodeIds: [], problems: ["fallback"] };
  if (plan.allowedMoves.length === 1 && plan.allowedMoves[0] === "hint") {
    const focus = items.find((item) => item.itemId === plan.focusItemId);
    const hints = agenda.get(plan.focusItemId)?.hints ?? [];
    return { ...base, move: "hint", focusItemId: plan.focusItemId, message: hints[Math.min(focus?.hintLevel ?? 0, hints.length - 1)] ?? "Think about which part of your design carries the most load, and what happens when one machine isn't enough." };
  }
  if (plan.dataModelItemId && plan.allowedMoves.includes("ask_to_draw")) {
    return { ...base, move: "ask_to_draw", focusItemId: plan.dataModelItemId, message: `Before we go deeper, let's get the data model on the canvas: the main tables and their key columns. ${DATA_MODEL_HOW_TO}` };
  }
  if (plan.nextItemId) {
    const focusOpen = items.some((item) => item.itemId === plan.focusItemId && item.status === "open");
    return { ...base, move: focusOpen ? "move_on" : "open", focusItemId: plan.nextItemId, message: `Let's look at another part. ${agenda.get(plan.nextItemId)?.opener ?? ""}`.trim() };
  }
  return { ...base, move: "wrap_up", focusItemId: null, message: WRAP_UP_TEXT };
}

// One model call (with one retry if the move isn't allowed), validated. Streams the
// message only once the move has passed the gate.
async function converse({ ctx, session, user, turns, plan, trigger, learner, selected, changes, onDelta, onReset }) {
  const { round, record, items, conventions, design } = ctx;
  const sources = quoteSources(turns, session.diagram);
  const openers = Object.fromEntries(record.pack.agenda.map((item) => [item.id, item.opener]));
  let rejection = "";
  for (let attempt = 1; attempt <= 2; attempt += 1) {
    // A rejected first attempt may already be on the learner's screen.
    if (attempt > 1) onReset?.();
    const blocks = await assembleBlocks({ round, record, items, conventions, design, turns, plan, trigger, selected, changes, rejection });
    const input = { blocks, fake: { plan, learnerText: learner ? learnerText(learner) : "", trigger, openers } };
    const gate = (raw) => {
      const { move } = leadingFields(raw);
      return move && !plan.allowedMoves.includes(move) ? `move ${move}` : null;
    };
    let data;
    try {
      ({ data } = await (onDelta ? runTaskStream : runTask)(conductorTask, input, { userId: user.id, sessionId: session.id, onDelta, onReset, gate }));
    } catch (error) {
      if (error.code !== "GATE_REJECTED") throw error;
      rejection = `${error.detail?.move ?? "unknown"} isn't allowed; allowed moves: ${plan.allowedMoves.join(", ")}`;
      await store.logEvents(session.id, [{ type: "move_rejected", payload: { move: error.detail?.move ?? null, attempt, stage: "gate" } }]);
      continue;
    }
    const verified = validateOutput({ output: data, plan, items, pack: record.pack, sources, designIds: design.componentIds, mode: round.mode, conventions });
    if (verified.unearned) {
      // Praising a non-answer: this turn may not advance. Probe or redirect instead.
      plan = { ...plan, allowedMoves: plan.allowedMoves.filter((move) => move !== "acknowledge_advance") };
      rejection = `acknowledge_advance needs an answer you can quote for ${plan.focusItemId}, and the candidate hasn't given one; probe or redirect instead. Allowed moves: ${plan.allowedMoves.join(", ")}`;
      await store.logEvents(session.id, [{ type: "move_rejected", payload: { move: verified.move, attempt, stage: "unearned" } }]);
      continue;
    }
    if (!verified.moveAllowed) {
      rejection = `${verified.move} isn't allowed; allowed moves: ${plan.allowedMoves.join(", ")}`;
      await store.logEvents(session.id, [{ type: "move_rejected", payload: { move: verified.move, attempt, stage: "validate" } }]);
      continue;
    }
    if (verified.verdict) {
      // Asked again once; a second verdict is cut out rather than costing the whole reply.
      await store.logEvents(session.id, [{ type: "verdict_removed", payload: { move: verified.move, attempt } }]);
      if (attempt === 1) {
        rejection = "Don't give an overall verdict on how the candidate did (such as \"you did very well\" or \"a strong session\"): the review after the round does that. Name specific things instead.";
        continue;
      }
      verified.message = withoutVerdict(verified.message);
      data = { ...data, message: verified.message };
    }
    if (!verified.message && verified.move !== "stay_silent") throw new AiError("INVALID_OUTPUT", "The interviewer returned an empty reply.");
    const flags = [
      verified.droppedAssessments ? { type: "assessment_dropped", payload: { count: verified.droppedAssessments } } : null,
      verified.multipleQuestions ? { type: "multiple_questions", payload: {} } : null,
      verified.leakSuspected ? { type: "leak_suspected", payload: { move: verified.move } } : null,
    ].filter(Boolean);
    return { verified, data, flags };
  }
  const verified = templatedFallback({ plan, pack: record.pack, items });
  return { verified, data: null, flags: [{ type: "fallback_used", payload: { reason: "move_rejected_twice", move: verified.move } }] };
}

function notesFor(data, learner, verified) {
  if (!data || !learner || !["message", "audio"].includes(learner.kind)) return null;
  return {
    communication: { signals: [...new Set(data.communication.signals)], note: data.communication.note },
    answerContext: {
      technicalContext: data.answerContext.technicalContext,
      communicationGaps: [...new Set(data.answerContext.communicationGaps)],
      filteredContent: learner.kind === "audio" ? filterFillerWords(learner.content) : learner.content,
    },
    assessment: verified.assessments,
  };
}

// What the canvas shows and where the candidate has taken the interview, for the planner.
async function signalsFor({ session, record, round, turns }) {
  const learner = turns.filter((turn) => turn.role === "learner" && ["message", "audio"].includes(turn.kind) && turn.content);
  const drawAsks = (await query("select payload from interview_events where session_id = $1 and type = 'draw_requested'", [session.id])).map((row) => row.payload);
  return canvasSignals({
    drawAsks,
    agenda: record.pack.agenda,
    diagram: session.diagram,
    learnerTexts: learner.map(learnerText),
    seed: session.id,
    learnerTurnsSinceAsk: learner.filter((turn) => turn.seq > (round.lastDrawAskSeq ?? 0)).length,
  });
}

// The shape of the conversation so far, so the interviewer doesn't only ask questions.
function conversationOf(turns) {
  const said = turns.filter((turn) => turn.role === "interviewer" && turn.move && !["nudge", "time_check"].includes(turn.move));
  let questionStreak = 0;
  for (const turn of [...said].reverse()) {
    if (questionCount(turn.content) === 0) break;
    questionStreak += 1;
  }
  return { lastMove: said.at(-1)?.move ?? null, questionStreak };
}

function tickTemplateText(ctx, decision) {
  if (decision.text) return decision.text;
  if (decision.move === "wrap_up" && ctx.isNugget) {
    return nuggetWrapMessage(ctx.record.nugget, decision.threshold === 1 ? "We're at time for this drill." : "Good — that addresses this incident.");
  }
  if (decision.move === "wrap_up") return WRAP_UP_TEXT;
  return decision.text ?? "";
}

function finishNuggetWrap(ctx, verified, turns) {
  if (!ctx.isNugget || verified.move !== "wrap_up") return verified.message;
  if (String(verified.message ?? "").includes("Quick debrief:")) return verified.message;
  if (nuggetDebriefSent(turns)) return verified.message;
  const lead = verified.message?.trim() || "Good — that addresses this incident.";
  return nuggetWrapMessage(ctx.record.nugget, lead.endsWith(".") ? lead.slice(0, -1) : lead);
}

const MONTH_START = "(date_trunc('month', now() at time zone 'UTC') at time zone 'UTC')";

async function nuggetReplyAllowance(user, session) {
  const limits = limitsFor(user, session);
  const row = await queryOne(
    `select count(*) filter (where session_id = $2) as round_used,
            count(*) filter (where created_at >= ${MONTH_START}) as month_used
       from ai_credits where user_id = $1 and kind = 'interview_turn' and status <> 'released'`,
    [user.id, session.id]
  );
  return {
    turns: { used: Number(row.round_used), limit: limits.interviewTurnsPerRound },
    month: { used: Number(row.month_used), limit: limits.interviewTurnsPerMonth },
  };
}

/** Append a template wrap-up with mini debrief when the drill ended without one (reply limit, time, etc.). */
export async function ensureNuggetDebriefIfDue({ session, user }) {
  if (session.session_kind !== "nugget" || !session.nugget_id) return null;
  const stateRow = await queryOne("select * from interview_state where session_id = $1", [session.id]);
  if (!stateRow || stateRow.engine !== "v3") return null;
  if (stateRow.pending_since && Date.now() - new Date(stateRow.pending_since).getTime() < 90_000) return null;
  if (await queryOne("select 1 as ok from interview_turns where session_id = $1 and role = 'interviewer' and content like '%Quick debrief:%' limit 1", [session.id])) {
    return null;
  }

  const ctx = await context({ session, user, stateRow });
  const { round, record, items, prompt } = ctx;
  const allowance = await nuggetReplyAllowance(user, session);
  const atReplyLimit = allowance.turns.used >= allowance.turns.limit || allowance.month.used >= allowance.month.limit;
  const clock = clockOf({ state: round, pacing: record.pack.pacing, minutes: effectiveMinutes(session, prompt) });
  const timedOut = clock.roundElapsedMs >= clock.roundBudgetMs;
  const lastInterviewer = (await store.recentTurns(session.id, round.summarizedThrough)).filter((turn) => turn.role === "interviewer").at(-1);
  const lastWasWrapWithoutDebrief = lastInterviewer?.move === "wrap_up" && !String(lastInterviewer.content ?? "").includes("Quick debrief:");

  if (!atReplyLimit && !timedOut && !lastWasWrapWithoutDebrief) return null;

  const lead = atReplyLimit
    ? "We're out of replies for this drill"
    : timedOut
      ? "We're at time for this drill"
      : "Let's close this drill";
  const message = nuggetWrapMessage(record.nugget, lead);
  const verified = { move: "wrap_up", focusItemId: null, assessments: [], clarificationIds: [], newAssumption: "", message, nodeIds: [], coveredNodeIds: [] };
  const plan = { focusItemId: null, nextItemId: null, allowedMoves: ["wrap_up"] };
  const result = applyTurn({ items, state: round, plan, verified, turn: { learnerSeq: null, interviewerSeq: null } });
  result.events.push({ type: "nugget_debrief", payload: { reason: atReplyLimit ? "reply_limit" : timedOut ? "time" : "wrap_without_debrief" } });
  return store.saveTurn({
    session,
    before: items,
    result,
    learnerTurn: null,
    notes: null,
    interviewer: { kind: KIND_FOR_MOVE.wrap_up, trigger: "tick", content: message, move: "wrap_up", agendaItemId: null, nodeIds: [] },
    stateExtras: {
      activeMs: round.activeMs,
      covered: round.covered,
      snapshot: round.snapshot,
      timeWarnings: [...new Set([...round.timeWarnings, timedOut ? 1 : null].filter((entry) => entry !== null))],
      poorResponseStreak: round.poorResponseStreak,
      poorResponseItemId: round.poorResponseItemId,
    },
    creditId: null,
  });
}

// A learner message, voice answer or hint request. `reserved` comes from the route's
// reservation (turn inserted, credit taken, reply pending).
export async function handleLearnerTurn({ session, user, reserved, selectedNodeId, hint, onDelta, onReset }) {
  const ctx = await context({ session, user, stateRow: reserved.state });
  const { round, record, items, conventions, design, agenda, prompt } = ctx;
  const turns = await store.recentTurns(session.id, round.summarizedThrough);
  const trigger = hint ? "hint" : "reply";
  const minutes = effectiveMinutes(session, prompt);
  const plan = makePlan({
    items, state: round, conventions, agenda, curveballs: record.pack.curveballs ?? [], pacing: record.pack.pacing, minutes,
    turn: { kind: reserved.learner.kind, text: learnerText(reserved.learner) }, trigger, addedKinds: addedKinds(round.snapshot, session.diagram),
    canvas: await signalsFor({ session, record, round, turns }),
    conversation: conversationOf(turns),
    incidentDrill: ctx.isNugget,
  });
  const selected = selectedNodeId && design.labels.has(selectedNodeId) ? { id: selectedNodeId, label: design.labels.get(selectedNodeId) } : null;
  let { verified, data, flags } = await converse({ ctx, session, user, turns, plan, trigger, learner: reserved.learner, selected, onDelta, onReset });
  const focusBefore = items.find((item) => item.itemId === plan.focusItemId);
  const focusAssessment = verified.assessments.find((assessment) => assessment.itemId === plan.focusItemId);
  const refFix = nuggetReferenceFix(record);
  const learnerSaid = learnerText(reserved.learner);
  const ballpark = ctx.isNugget && refFix && nuggetLearnerNearFix(learnerSaid, refFix);
  const resolvedNow = ctx.isNugget && !nuggetDebriefSent(turns) && (
    nuggetIncidentResolved(focusBefore)
    || (focusAssessment && bandAtLeast(focusAssessment.band, "adequate"))
    || nuggetInterviewerExplainedFix(verified.message, refFix)
    || ballpark
  );
  if (resolvedNow && verified.move !== "wrap_up") {
    onReset?.();
    verified = {
      ...verified,
      move: "wrap_up",
      focusItemId: null,
      message: nuggetWrapMessage(ctx.record.nugget, ballpark ? "You're in the right ballpark" : undefined),
      nodeIds: [],
      coveredNodeIds: verified.coveredNodeIds ?? [],
    };
  }
  verified.message = finishNuggetWrap(ctx, verified, turns);
  const poorResponse = nextPoorResponseState({ assessment: focusAssessment, focusItemId: plan.focusItemId, streak: round.poorResponseStreak, itemId: round.poorResponseItemId });
  const poorResponseStreak = poorResponse.streak;
  const poorResponseItemId = poorResponse.itemId;
  if (poorResponseStreak >= 3) {
    onReset?.();
    if (ctx.isNugget) {
      verified = {
        ...verified,
        move: "wrap_up",
        focusItemId: null,
        message: nuggetWrapMessage(ctx.record.nugget, "Let's close this drill"),
        nodeIds: [],
        coveredNodeIds: [],
      };
    } else {
      const move = plan.nextItemId ? "move_on" : "wrap_up";
      verified = {
        ...verified,
        move,
        focusItemId: move === "move_on" ? plan.nextItemId : null,
        message: move === "move_on"
          ? `Let's try a different angle. ${agenda.get(plan.nextItemId)?.opener ?? ""}`.trim()
          : WRAP_UP_TEXT,
        nodeIds: [],
        coveredNodeIds: [],
      };
    }
  }
  const result = applyTurn({ items, state: round, plan, verified, turn: { learnerSeq: reserved.learner.seq, interviewerSeq: reserved.learner.seq + 1 } });
  result.events.push(...flags);
  if (poorResponseStreak >= 3) result.events.push({ type: "poor_response_redirect", payload: { itemId: plan.focusItemId, streak: poorResponseStreak, move: verified.move } });
  const saved = await store.saveTurn({
    session,
    before: items,
    result,
    learnerTurn: hint ? null : reserved.learner,
    notes: hint ? null : notesFor(data, reserved.learner, verified),
    interviewer: { kind: KIND_FOR_MOVE[verified.move] ?? "question", trigger, content: nameComponents(verified.message, design.labels), move: verified.move, agendaItemId: verified.focusItemId, nodeIds: verified.nodeIds },
    stateExtras: {
      activeMs: round.activeMs,
      covered: [...new Set([...round.covered, ...verified.coveredNodeIds])],
      snapshot: snapshotOf(session.diagram),
      timeWarnings: round.timeWarnings,
      poorResponseStreak: poorResponseStreak >= 3 ? 0 : poorResponseStreak,
      poorResponseItemId: poorResponseStreak >= 3 ? null : poorResponseItemId,
    },
    creditId: reserved.creditId,
  });
  const debrief = await ensureNuggetDebriefIfDue({ session, user });
  if (!debrief?.turn) return saved;
  return { ...saved, state: debrief.state, extraTurns: [debrief.turn] };
}

// The major parts of the design the interviewer hasn't discussed yet, best first: a
// component that matters on its own (a store, cache, queue, gateway...) or a specific one
// the agenda asks about (a worker, scheduler...), with no "Why this choice?" note, that
// hasn't come up in the conversation and hasn't been asked about. Agenda matches come
// first; a significant component off the agenda still counts once it's connected to the
// design, and is asked about under the current focus item. Generic boxes (a plain
// service, a client) never trigger a question on their own.
function undiscussedParts({ diagram, covered, items, agenda, stage, focusItemId }) {
  const degree = new Map();
  for (const edge of diagram?.edges ?? []) {
    degree.set(edge.source, (degree.get(edge.source) ?? 0) + 1);
    degree.set(edge.target, (degree.get(edge.target) ?? 0) + 1);
  }
  const fallback = items.find((item) => item.itemId === focusItemId && !CLOSED.has(item.status))?.itemId
    ?? items.find((item) => !CLOSED.has(item.status) && item.stage === stage)?.itemId
    ?? null;
  const parts = [];
  for (const entry of diffSnapshots(null, snapshotOf(diagram), diagram).added) {
    if (entry.hasNote || covered.has(entry.id) || isAnonymousKind(entry.kind)) continue;
    const onAgenda = canvasItemFor([entry], items, agenda, stage);
    if (onAgenda) parts.push({ ...onAgenda, onAgenda: true });
    else if (isSignificantKind(entry.kind) && (degree.get(entry.id) ?? 0) > 0 && fallback) parts.push({ itemId: fallback, entry, onAgenda: false });
  }
  return parts.sort((a, b) => Number(b.onAgenda) - Number(a.onAgenda));
}

// What the model is told about the part it should ask about.
function partToAskAbout(part) {
  if (isDataModelKind(part.entry.kind)) {
    return [
      `Not discussed yet: data model table [${part.entry.id}] ${part.entry.kind} "${part.entry.label}" (${part.entry.columns ? `${part.entry.columns} columns` : "no columns yet"}), with no "Why this choice?" note${part.onAgenda ? "" : " (not on your agenda, so tie it to the current focus)"}.`,
      "Ask one short question about this table, the way an interviewer would when a schema appears on the whiteboard: what one row represents, which key the main queries use, or how it is partitioned. If it has no columns yet, ask what its key columns are. Name the table.",
    ].join("\n");
  }
  return [
    `Not discussed yet: [${part.entry.id}] ${part.entry.kind} "${part.entry.label}", with no "Why this choice?" note${part.onAgenda ? "" : " (not on your agenda, so tie it to the current focus)"}.`,
    "Ask one short question about this component, the way an interviewer would when they notice it on the whiteboard: why they added it, what it does for this system's main use case, or what they'd use instead and what that trades off. Name the component.",
  ].join("\n");
}

// Maps a significant, unexplained new component to the agenda item it most likely
// belongs to, through the pack's trigger kinds.
function canvasItemFor(added, items, agenda, stage) {
  const stages = ["requirements", "high_level", "deep_dive", "wrap_up"];
  for (const entry of added) {
    const match = items
      .filter((item) => !CLOSED.has(item.status) && (agenda.get(item.itemId)?.triggers.componentKinds ?? []).includes(entry.kind))
      .sort((a, b) => Number(b.status === "open") - Number(a.status === "open") || Math.abs(stages.indexOf(a.stage) - stages.indexOf(stage)) - Math.abs(stages.indexOf(b.stage) - stages.indexOf(stage)) || a.position - b.position)[0];
    if (match) return { itemId: match.itemId, entry };
  }
  return null;
}

const tickKeyOf = (design, ledgerVersion, reason) => crypto.createHash("sha256").update(`${design.text}\0${ledgerVersion}\0${reason}`).digest("hex").slice(0, 16);

/** Component kinds newly added to the canvas since the conductor's last snapshot. */
function addedKinds(snapshot, diagram) {
  return diffSnapshots(snapshot, snapshotOf(diagram), diagram).added.map((entry) => entry.kind);
}

// A background tick (section 6). Returns { action: "none", reason } or the turn it
// produced. `reserveCredit` and `releaseCredit` come from the route, which owns credits.
export async function handleTick({ session, user, stateRow, body, reserveCredit, releaseCredit }) {
  if (!(await store.claimTick(session.id))) return { action: "none", reason: "busy" };
  try {
    const ctx = await context({ session, user, stateRow });
    const { round, record, items, conventions, design, agenda, prompt } = ctx;
    const now = Date.now();
    const clock = clockOf({ state: round, pacing: record.pack.pacing, minutes: effectiveMinutes(session, prompt) });
    const current = snapshotOf(session.diagram);
    const diff = diffSnapshots(round.snapshot, current, session.diagram);
    const covered = new Set(round.covered);
    const parts = ctx.isNugget ? [] : undiscussedParts({ diagram: session.diagram, covered, items, agenda, stage: round.stage, focusItemId: round.focusItemId });
    const mapped = parts[0] ?? null;
    const turns = await store.recentTurns(session.id, round.summarizedThrough);
    const debriefDone = ctx.isNugget && nuggetDebriefSent(turns);
    const { last, lastLearnerAt, idleSinceAt, lastIdleHintAt } = await store.lastTurns(session.id);
    const focus = focusItem(items, round);
    const focusExhausted = Boolean(focus && (focus.followUps >= conventions.maxFollowUpsPerItem || bandAtLeast(focus.band, "adequate") || nuggetIncidentResolved(focus)));
    const limits = limitsFor(user, session);
    const decision = decideTick({
      typing: Boolean(body.typing),
      pending: Boolean(round.pendingSince && now - new Date(round.pendingSince).getTime() < 90_000),
      now, mode: round.mode, conventions, clock, timeWarnings: round.timeWarnings, stage: round.stage,
      lastTurn: last, idleSinceAt, lastIdleHintAt, lastLearnerAt, lastProactiveAt: round.lastProactiveAt, lastNudgeAt: round.lastNudgeAt,
      proactiveLeft: limits.proactiveChecksPerRound - round.proactiveChecks, focusExhausted,
      canvasThin: design.componentCount < conventions.minCanvasComponents || design.edgeCount < conventions.minCanvasConnections,
      canvas: { unexplained: Boolean(mapped), itemId: mapped?.itemId ?? null, major: diff.added.length + diff.removed.length >= 3 || diff.edgeChanges >= 3, changedSinceLearner: diff.added.length + diff.removed.length + diff.edgeChanges > 0 },
      incidentDrill: ctx.isNugget,
      debriefDone,
    });

    if (decision.action === "none") {
      // Minor or already-explained changes are absorbed so they never trigger a question.
      await store.touchState(session.id, { activeMs: round.activeMs, snapshot: parts.length ? undefined : current });
      return { action: "none", reason: decision.why };
    }

    if (decision.action === "close") {
      try {
        const closed = await store.closeIdleSession({ session, idleAt: round.ledgerVersion, activeMs: round.activeMs });
        return closed ? { action: "closed" } : { action: "none", reason: "already_closed" };
      } catch (error) {
        if (error instanceof store.RoundBusy) return { action: "none", reason: "busy" };
        throw error;
      }
    }

    if (decision.action === "template") {
      const templateText = tickTemplateText(ctx, decision);
      const verified = { move: decision.move, focusItemId: null, assessments: [], clarificationIds: [], newAssumption: "" };
      const plan = { focusItemId: focus?.itemId ?? null, nextItemId: null, allowedMoves: [decision.move] };
      const result = decision.move === "wrap_up"
        ? applyTurn({ items, state: round, plan, verified, turn: { learnerSeq: null, interviewerSeq: null } })
        : { items, state: { stage: round.stage, focusItemId: round.focusItemId, assumptions: round.assumptions, stageStartedMs: round.stageStartedMs, hintsUsed: round.hintsUsed, clarificationsAsked: round.clarificationsAsked, ledgerVersion: round.ledgerVersion, lastDrawAskSeq: round.lastDrawAskSeq, componentsAtDrawAsk: round.componentsAtDrawAsk }, events: [] };
      const warnings = decision.move === "time_check" ? [...new Set([...round.timeWarnings, ...decision.alsoRecord])] : decision.move === "wrap_up" ? [...new Set([...round.timeWarnings, 1])] : round.timeWarnings;
      result.events.push({ type: decision.move === "time_check" ? "time_warning" : decision.move === "nudge" ? "nudge" : "stage_changed", payload: { threshold: decision.threshold ?? null } });
      try {
        const saved = await store.saveTurn({
          session, before: items, result, learnerTurn: null, notes: null,
          interviewer: { kind: KIND_FOR_MOVE[decision.move], trigger: "tick", content: templateText, move: decision.move, agendaItemId: null },
          stateExtras: { activeMs: round.activeMs, covered: round.covered, snapshot: round.snapshot, timeWarnings: warnings, nudged: decision.move === "nudge", idleHinted: decision.move === "idle_hint", poorResponseStreak: round.poorResponseStreak, poorResponseItemId: round.poorResponseItemId },
          creditId: null,
          idleAt: round.ledgerVersion,
        });
        return { action: "say", ...saved };
      } catch (error) {
        if (error instanceof store.RoundBusy) return { action: "none", reason: "busy" };
        throw error;
      }
    }

    // Model-backed: an exact repeat of a tick already decided is answered from the key.
    const tickKey = tickKeyOf(design, round.ledgerVersion, decision.kind);
    if (stateRow.last_tick_key === tickKey) return { action: "none", reason: "cached" };
    const creditId = await reserveCredit();
    if (!creditId) return { action: "none", reason: "not_now" };
    try {
      const turns = await store.recentTurns(session.id, round.summarizedThrough);
      const base = makePlan({ items, state: round, conventions, agenda, curveballs: record.pack.curveballs ?? [], pacing: record.pack.pacing, minutes: effectiveMinutes(session, prompt), trigger: "tick", turn: { kind: "tick", text: "" }, canvas: await signalsFor({ session, record, round, turns }), incidentDrill: ctx.isNugget });
      const plan = tickPlan({ base, kind: decision.kind, itemId: decision.itemId, items });
      const changes = decision.kind === "canvas" && mapped ? partToAskAbout(mapped) : "";
      const { verified, flags } = await converse({ ctx, session, user, turns, plan, trigger: `tick:${decision.kind}`, learner: null, changes });
      if (verified.move === "stay_silent" || !verified.message) {
        await releaseCredit(creditId);
        await store.touchState(session.id, { activeMs: round.activeMs, snapshot: current, tickKey });
        return { action: "none", reason: "skip" };
      }
      verified.message = finishNuggetWrap(ctx, verified, turns);
      const result = applyTurn({ items, state: round, plan, verified, turn: { learnerSeq: null, interviewerSeq: null } });
      result.events.push({ type: "tick_model", payload: { kind: decision.kind } }, ...flags);
      const saved = await store.saveTurn({
        session, before: items, result, learnerTurn: null, notes: null,
        interviewer: { kind: KIND_FOR_MOVE[verified.move] ?? "question", trigger: "tick", content: nameComponents(verified.message, design.labels), move: verified.move, agendaItemId: verified.focusItemId, nodeIds: verified.nodeIds },
        // The part asked about counts as discussed, so it's never asked about twice.
        stateExtras: { activeMs: round.activeMs, covered: [...new Set([...round.covered, ...verified.coveredNodeIds, ...(decision.kind === "canvas" && mapped ? [mapped.entry.id] : [])])], snapshot: current, timeWarnings: round.timeWarnings, proactive: true, tickKey, poorResponseStreak: round.poorResponseStreak, poorResponseItemId: round.poorResponseItemId },
        creditId,
      });
      return { action: "ask", ...saved };
    } catch (error) {
      await releaseCredit(creditId);
      throw error;
    }
  } finally {
    await store.releaseTick(session.id);
  }
}

// What the learner may see about the round's state: never item ids or goals.
export function presentV3State(row, sessionOrPromptId) {
  const session = typeof sessionOrPromptId === "object" ? sessionOrPromptId : null;
  const promptId = session?.prompt_id ?? sessionOrPromptId;
  const prompt = promptById.get(promptId);
  const budgetMs = (session ? effectiveMinutes(session, prompt) : prompt?.minutes ?? 45) * 60_000;
  return {
    engine: "v3",
    stage: row.stage,
    hintsUsed: row.hints_used,
    mode: row.mode,
    ...(session?.session_kind === "nugget" ? {} : { focusArea: FOCUS_AREAS[row.stage] }),
    clock: { elapsedMs: Number(row.active_ms), budgetMs },
    sessionKind: session?.session_kind ?? "full",
    nuggetId: session?.nugget_id ?? null,
  };
}

// Summaries on v3 rounds: the notepad already holds coverage, so the summary keeps
// reasoning, commitments and tone (UCS tasks/summary.md).
export async function summarize({ round, previous, turns, userId, sessionId }) {
  const system = (await renderUniversal({ version: round.ucs_version, task: "interview_summary" })).map((block) => block.text).join("\n\n");
  const task = {
    name: "interview_summary",
    system,
    buildUser: ({ previous: before, turns: fold }) => `<previous_summary>\n${clean(before, 4000) || "(none)"}\n</previous_summary>\n\n<new_turns>\n${formatTurns(fold)}\n</new_turns>`,
    output: summaryOutput,
    fake: ({ previous: before, turns: fold }) => ({ summary: `${before ? `${before} ` : ""}(Sample summary of ${fold.length} turns.)`.slice(0, 3000) }),
  };
  return runTask(task, { previous, turns }, { userId, sessionId });
}

// The final review's view of the notepad (UCS tasks/review.md explains how to use it).
export async function reviewLedger(sessionId, promptId) {
  const state = await queryOne("select engine, ucs_version, pack_version, mode from interview_state where session_id = $1", [sessionId]);
  if (state?.engine !== "v3") return null;
  const session = await queryOne("select session_kind, nugget_id from practice_sessions where id = $1", [sessionId]);
  const items = await store.itemsFor(sessionId);
  const addendum = (await renderUniversal({ version: state.ucs_version, task: "review" })).map((block) => block.text).join("\n\n");
  const lines = items.map((item) => {
    // The first answer and the latest, so a recovery shows where the candidate started.
    const shown = item.evidence.length > 2 ? [item.evidence[0], item.evidence.at(-1)] : item.evidence;
    const quotes = shown.map((entry) => `"${clean(entry.quote, 120)}"${entry.band ? ` (${entry.band})` : ""}`).join(" then ");
    const credited = creditedBand(item);
    const help = [
      item.hintLevel ? `${item.hintLevel} hint(s)` : "",
      item.challenges ? "challenged" : "",
      item.misconceptions.length ? `misconception ${item.misconceptions.map((entry) => `${entry.id}${entry.resolved ? " (corrected)" : " (not corrected)"}`).join(", ")}` : "",
    ].filter(Boolean).join(" · ");
    const band = credited && credited !== item.band ? `credited ${credited} (reached ${item.band} only with help)` : credited ?? "no band";
    return `- ${item.itemId} · ${item.stage} · ${item.dimension} · weight ${item.weight} · ${item.status} · ${band}${help ? ` · ${help}` : ""}${item.drawRequests ? ` · asked to draw ${item.drawRequests}x` : ""}${quotes ? ` · ${quotes}` : ""}`;
  });
  let packReview = "";
  if (session?.session_kind === "nugget" && session.nugget_id) {
    // Nuggets use the mini debrief in chat, not a full pack review block.
  } else {
    const record = await getPack(promptId, state.pack_version);
    packReview = renderProblem(record, { task: "review" }).filter((entry) => entry.id === "pks.review").map((entry) => entry.text).join("\n\n");
  }
  // The structured items back the deterministic score checks (ai/scoring.js).
  const scoring = items.map((item) => ({ dimension: item.dimension, weight: item.weight, status: item.status, band: creditedBand(item), helped: creditedBand(item) !== item.band }));
  return { addendum, text: `<interview_ledger>\n${lines.join("\n")}\n</interview_ledger>`, packReview, packVersion: state.pack_version, mode: state.mode, items: scoring };
}

// After the round: per agenda item, what was covered and what a strong answer adds
// (never exemplar outlines), with Learn links.
export async function debrief(sessionId, promptId) {
  const state = await queryOne("select engine, pack_version from interview_state where session_id = $1", [sessionId]);
  if (state?.engine !== "v3") return null;
  const session = await queryOne("select session_kind, nugget_id from practice_sessions where id = $1", [sessionId]);
  const pack = session?.session_kind === "nugget" && session.nugget_id
    ? getNuggetRecord(session.nugget_id)?.pack
    : (await getPack(promptId, state.pack_version)).pack;
  if (!pack) return null;
  const agenda = new Map(pack.agenda.map((item) => [item.id, item]));
  const items = await store.itemsFor(sessionId);
  return {
    items: items.map((item) => {
      const meta = agenda.get(item.itemId);
      return {
        id: item.itemId,
        area: FOCUS_AREAS[item.stage],
        topic: meta?.goal ?? "",
        required: item.required,
        status: item.status,
        band: creditedBand(item),
        quotes: item.evidence.slice(0, 2).map((entry) => entry.quote),
        strongAnswer: meta?.evidence.strong ?? "",
        learn: (meta?.learnTopics ?? []).map((slug) => ({ slug, title: learnTitles.get(slug) ?? slug })),
      };
    }),
  };
}

/** Ledger debrief + reference fix + cached communication for the Review tab after a drill closes. */
export async function nuggetDrillReview(session, stateRow, turns) {
  if (session.session_kind !== "nugget" || !session.nugget_id || stateRow?.engine !== "v3") return null;
  if (!nuggetDebriefSent(turns)) return null;
  const spoke = turns.some((turn) => turn.role === "learner");
  const debriefData = await debrief(session.id, session.prompt_id);
  const referenceFix = nuggetReferenceFix(getNuggetRecord(session.nugget_id));
  const communication = stateRow?.drill_communication ?? null;
  const communicationPending = Boolean(aiConfig.enabled && spoke && !communication);
  return {
    referenceFix: referenceFix ?? null,
    debrief: debriefData,
    communication,
    communicationPending,
  };
}
