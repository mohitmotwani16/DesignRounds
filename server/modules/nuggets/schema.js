import crypto from "node:crypto";
import { z } from "zod";
import { dimensionIds } from "../ai/rubric.js";
import { integer, list, oneOf, text } from "../ai/schema.js";

// Nugget content files, one per library question (server/content/nuggets/<promptId>.json).
//
// Version 2 (current): the question has ONE shared design already drawn on the canvas, and
// a ladder of 5–6 incident drills on that same design, from easy to hard. Each drill
// highlights the part of the design that is failing.
//
// Version 1 (retired): every drill carried its own small diagram. Those files live in
// server/content/nuggets/retired/ only so that sessions started on them still resolve.

export const NUGGET_SCHEMA_VERSION = 2;
export const DIFFICULTIES = ["easy", "medium", "hard"];
export const LADDER_SIZE = { min: 5, max: 6 };
// How many drills of each difficulty a ladder holds: "1 or 2 easy, 2 or 3 medium, 1 or 2 hard".
export const LADDER_MIX = { easy: { min: 1, max: 2 }, medium: { min: 2, max: 3 }, hard: { min: 1, max: 2 } };
// Drill length by difficulty, in minutes.
export const MINUTES_BY_DIFFICULTY = { easy: { min: 2, max: 3 }, medium: { min: 3, max: 4 }, hard: { min: 4, max: 5 } };
export const DESIGN_NODES = { min: 8, max: 18 };
// Kept for the retired v1 format.
export const MAX_NUGGETS_PER_PARENT = LADDER_SIZE.max;

const ID = /^[a-z][a-z0-9_.-]{1,63}$/;
const SLUG = /^[a-z0-9][a-z0-9-]{1,62}$/;

const finite = z.number().finite().min(-1e6).max(1e6);
const nodeId = z.string().min(1).max(80);

const columnSchema = z.object({
  name: z.string().min(1).max(64),
  type: z.string().max(40).optional(),
  keys: z.array(z.enum(["pk", "fk", "part", "sort"])).max(4).optional(),
  ref: z.string().max(120).optional(),
});

const nodeSchema = z.object({
  id: nodeId,
  type: z.enum(["systemNode", "groupNode", "textNode", "noteNode", "tableNode", "pointNode"]),
  position: z.object({ x: finite, y: finite }),
  width: z.number().finite().min(20).max(4000).optional(),
  height: z.number().finite().min(20).max(4000).optional(),
  zIndex: z.number().int().min(-10).max(1000).optional(),
  data: z.object({
    kind: z.string().max(64),
    label: z.string().max(120),
    subtitle: z.string().max(120).optional(),
    note: z.string().max(2000).optional(),
    color: z.string().max(24).optional(),
    columns: z.array(columnSchema).max(60).optional(),
  }),
});

const edgeSchema = z.object({
  id: nodeId,
  source: nodeId,
  target: nodeId,
  sourceHandle: z.string().max(40).nullable().optional(),
  targetHandle: z.string().max(40).nullable().optional(),
  label: z.string().max(80).optional(),
  data: z.object({
    style: z.enum(["sync", "async"]).optional(),
    bidirectional: z.boolean().optional(),
    bend: z.object({ x: finite, y: finite }).optional(),
  }).optional(),
});

export const diagramSchema = z.object({
  nodes: z.array(nodeSchema).max(400),
  edges: z.array(edgeSchema).max(800),
  viewport: z.object({ x: finite, y: finite, zoom: z.number().finite().min(0.05).max(8) }).optional(),
}).superRefine((diagram, ctx) => {
  const nodeIds = new Set(diagram.nodes.map((node) => node.id));
  if (nodeIds.size !== diagram.nodes.length) ctx.addIssue({ code: "custom", message: "duplicate node id" });
  const edgeIds = new Set(diagram.edges.map((edge) => edge.id));
  if (edgeIds.size !== diagram.edges.length) ctx.addIssue({ code: "custom", message: "duplicate edge id" });
  for (const edge of diagram.edges) {
    if (!nodeIds.has(edge.source) || !nodeIds.has(edge.target)) {
      ctx.addIssue({ code: "custom", message: `edge ${edge.id} references a missing node` });
    }
  }
});

const miniAgendaItem = z.object({
  id: z.string().regex(ID),
  stage: z.literal("incident"),
  dimension: oneOf(dimensionIds, "Rubric dimension for this drill."),
  weight: integer(1, 3, "Weight for scoring context."),
  required: z.literal(true),
  goal: text(300, "What a strong fix achieves."),
  opener: text(400, "How the interviewer opens the drill."),
  evidence: z.object({
    strong: text(400),
    adequate: text(400),
    weak: text(400),
  }),
  misconceptions: list(z.object({
    id: z.string().regex(ID),
    pattern: text(240),
    challenge: text(300),
  }), { max: 3 }).default([]),
  probes: list(text(300), { min: 1, max: 3 }),
  hints: list(text(300), { min: 1, max: 2 }),
  referenceFix: text(800, "Private: what a strong fix looks like, for debrief."),
});

export const miniPackSchema = z.object({
  agenda: z.tuple([miniAgendaItem]),
  pacing: z.object({
    incident: z.number().min(0.5).max(1),
    wrap_up: z.number().min(0).max(0.5),
  }),
});

const nuggetCore = {
  id: z.string().min(3).max(120),
  title: text(120, "Short title for the incident."),
  minutes: z.number().int().min(2).max(5),
  parentAgendaItemId: z.string().regex(ID).optional(),
  scenario: z.object({
    symptoms: text(600, "What the learner sees in the UI."),
    interviewerSetup: text(800, "Private context for the model."),
  }),
  incident: z.object({
    nodeIds: list(nodeId, { min: 1, max: 12 }),
    edgeIds: list(nodeId, { max: 12 }).default([]),
    headline: text(200, "One-line failure summary."),
  }),
  miniPack: miniPackSchema,
  status: z.enum(["draft", "published"]).default("published"),
  source: z.enum(["hand", "generated", "cursor"]).default("hand"),
};

/** A drill in the current (v2) format: it sits on the question's shared design. */
export const nuggetSchema = z.object({
  ...nuggetCore,
  level: z.number().int().min(1).max(LADDER_SIZE.max),
  difficulty: z.enum(DIFFICULTIES),
}).strict();

export const parentFileSchema = z.object({
  schemaVersion: z.literal(NUGGET_SCHEMA_VERSION),
  promptId: z.string().min(1).max(80),
  packVersion: z.string().optional(),
  inputsFingerprint: z.string().optional(),
  design: z.object({
    summary: text(700, "What the existing architecture on the canvas does, for the learner."),
    diagram: diagramSchema,
  }),
  nuggets: list(nuggetSchema, { min: 1, max: LADDER_SIZE.max }),
});

/** A retired v1 drill, kept so that old sessions can still look it up. */
export const retiredNuggetSchema = z.object({ ...nuggetCore, diagram: diagramSchema });

export const retiredFileSchema = z.object({
  promptId: z.string().min(1).max(80),
  packVersion: z.string().optional(),
  inputsFingerprint: z.string().optional(),
  nuggets: z.array(retiredNuggetSchema).min(1).max(40),
});

function checkIds(promptId, nuggets) {
  const ids = new Set();
  for (const nugget of nuggets) {
    const slug = nugget.id.slice(promptId.length + 1);
    if (!nugget.id.startsWith(`${promptId}/`) || !slug) throw new Error(`nugget id ${nugget.id} must be ${promptId}/<slug>`);
    if (ids.has(nugget.id)) throw new Error(`duplicate nugget id ${nugget.id}`);
    ids.add(nugget.id);
  }
}

function checkIncident(nugget, diagram) {
  const nodeIds = new Set(diagram.nodes.map((node) => node.id));
  const edgeIds = new Set(diagram.edges.map((edge) => edge.id));
  for (const id of nugget.incident.nodeIds) {
    if (!nodeIds.has(id)) throw new Error(`${nugget.id}: incident node ${id} not in the design`);
  }
  for (const id of nugget.incident.edgeIds) {
    if (!edgeIds.has(id)) throw new Error(`${nugget.id}: incident edge ${id} not in the design`);
  }
}

/** The shape every shared design must have so that it reads well on the canvas. */
export function designProblems(diagram) {
  const problems = [];
  const nodes = diagram.nodes;
  if (nodes.length < DESIGN_NODES.min || nodes.length > DESIGN_NODES.max) {
    problems.push(`the design has ${nodes.length} components; it needs ${DESIGN_NODES.min}–${DESIGN_NODES.max}`);
  }
  const linked = new Set(diagram.edges.flatMap((edge) => [edge.source, edge.target]));
  const loose = nodes.filter((node) => !linked.has(node.id)).map((node) => node.id);
  if (loose.length) problems.push(`components with no connection: ${loose.join(", ")}`);
  const selfLoops = diagram.edges.filter((edge) => edge.source === edge.target).map((edge) => edge.id);
  if (selfLoops.length) problems.push(`edges that connect a component to itself: ${selfLoops.join(", ")}`);
  // A system node is 178 x ~58 px; two boxes closer than that overlap on the canvas.
  for (let a = 0; a < nodes.length; a += 1) {
    for (let b = a + 1; b < nodes.length; b += 1) {
      const dx = Math.abs(nodes[a].position.x - nodes[b].position.x);
      const dy = Math.abs(nodes[a].position.y - nodes[b].position.y);
      if (dx < 190 && dy < 72) problems.push(`components ${nodes[a].id} and ${nodes[b].id} overlap`);
    }
  }
  return problems;
}

/** Every rule a ladder has to follow, as readable problems (empty when it is fine). */
export function ladderProblems(nuggets) {
  const problems = [];
  if (nuggets.length < LADDER_SIZE.min || nuggets.length > LADDER_SIZE.max) {
    problems.push(`the ladder has ${nuggets.length} drills; it needs ${LADDER_SIZE.min}–${LADDER_SIZE.max}`);
  }
  nuggets.forEach((nugget, index) => {
    if (nugget.level !== index + 1) problems.push(`${nugget.id} is at position ${index + 1} but has level ${nugget.level}; levels run 1, 2, 3… in order`);
    const range = MINUTES_BY_DIFFICULTY[nugget.difficulty];
    if (range && (nugget.minutes < range.min || nugget.minutes > range.max)) {
      problems.push(`${nugget.id} is ${nugget.difficulty} so it should take ${range.min}–${range.max} minutes, not ${nugget.minutes}`);
    }
  });
  for (let index = 1; index < nuggets.length; index += 1) {
    const before = DIFFICULTIES.indexOf(nuggets[index - 1].difficulty);
    const after = DIFFICULTIES.indexOf(nuggets[index].difficulty);
    if (after < before) problems.push(`${nuggets[index].id} (${nuggets[index].difficulty}) comes after a ${nuggets[index - 1].difficulty} drill; order the ladder easy → medium → hard`);
  }
  for (const difficulty of DIFFICULTIES) {
    const count = nuggets.filter((nugget) => nugget.difficulty === difficulty).length;
    const { min, max } = LADDER_MIX[difficulty];
    if (count < min || count > max) problems.push(`the ladder has ${count} ${difficulty} drill(s); it needs ${min}–${max}`);
  }
  const seen = new Map();
  for (const nugget of nuggets) {
    const key = [...nugget.incident.nodeIds].sort().join("|");
    if (seen.has(key)) problems.push(`${nugget.id} highlights exactly the same components as ${seen.get(key)}; each drill should break a different part`);
    else seen.set(key, nugget.id);
  }
  return problems;
}

/** Parse and check a current (v2) file. Published ladders must follow every ladder rule. */
export function validateNuggetFile(raw) {
  const file = parentFileSchema.parse(raw);
  checkIds(file.promptId, file.nuggets);
  for (const nugget of file.nuggets) checkIncident(nugget, file.design.diagram);
  const design = designProblems(file.design.diagram);
  if (design.length) throw new Error(`${file.promptId}: ${design.join("; ")}`);
  const ladder = ladderProblems(file.nuggets);
  if (ladder.length) throw new Error(`${file.promptId}: ${ladder.join("; ")}`);
  return file;
}

export function validateRetiredFile(raw) {
  const file = retiredFileSchema.parse(raw);
  checkIds(file.promptId, file.nuggets);
  for (const nugget of file.nuggets) checkIncident(nugget, nugget.diagram);
  return file;
}

export function isSlug(value) {
  return SLUG.test(value);
}

// The key list given to JSON.stringify filters nested objects too, so this hash covers only
// a few fields. Retired drills keep exactly this version (sessions on them store it); a
// current drill also folds in its full content and the shared design.
export function nuggetContentVersion(nugget, design = null) {
  const { status: _s, ...rest } = nugget;
  const json = JSON.stringify(rest, Object.keys(rest).sort());
  const full = design ? JSON.stringify({ nugget: rest, design }) : "";
  return `nugget-${crypto.createHash("sha256").update(json + full).digest("hex").slice(0, 8)}`;
}

/** Map a nugget miniPack into a Problem Pack shape the Conductor already understands. */
export function miniPackAsProblemPack(nugget) {
  const item = nugget.miniPack.agenda[0];
  return {
    incidentDrill: true,
    opening: nugget.scenario.symptoms,
    clarifications: [],
    clarificationPolicy: "This is a short incident drill. Do not reveal the full fix; coach the learner toward it.",
    agenda: [{
      ...item,
      stage: "deep_dive",
      triggers: { componentKinds: [], keywords: [] },
      moveOnSummary: item.referenceFix.slice(0, 300),
      learnTopics: [],
    }],
    curveballs: [],
    vocabulary: [],
    alternatives: [],
    exemplars: [],
    pacing: { requirements: 0, high_level: 0, deep_dive: nugget.miniPack.pacing.incident, wrap_up: nugget.miniPack.pacing.wrap_up },
  };
}

export const INCIDENT_STAGE = "deep_dive";
