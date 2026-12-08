import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { z } from "zod";
import { componentKinds } from "../ai/components.js";
import { clean } from "../ai/context.js";
import { dimensionIds } from "../ai/rubric.js";
import { runTask } from "../ai/run.js";
import { integer, list, oneOf, text } from "../ai/schema.js";
import { inputsFor } from "../pks/inputs.js";
import { finishPack } from "../pks/schema.js";
import { getPack, publishedVersion, readPackFiles } from "../pks/index.js";
import {
  DESIGN_NODES,
  DIFFICULTIES,
  LADDER_MIX,
  LADDER_SIZE,
  MINUTES_BY_DIFFICULTY,
  NUGGET_SCHEMA_VERSION,
  designProblems,
  isSlug,
  ladderProblems,
  validateNuggetFile,
} from "./schema.js";

// Builds a question's nugget ladder: one shared design (the architecture already on the
// canvas) and 5–6 incident drills on it, easy to hard. One model call per question, with
// the result checked against every ladder rule and sent back for repair when it fails.

export const NUGGET_BUILDER = "nugget-ladder-v2";

const contentDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "content", "nuggets");
const retiredDir = path.join(contentDir, "retired");

// Canvas grid for the shared design: columns run left to right along the request/data
// flow, rows stack parallel components. A system node is 178 x ~58 px.
const GRID = { columns: 7, rows: 5, x0: 40, y0: 40, dx: 250, dy: 130 };

const designNode = z.object({
  id: text(40, "Short unique id such as n-cache or n-orders-db"),
  kind: text(64, "A component kind from component_kinds"),
  label: text(40, "Short label on the canvas, 1–4 words"),
  column: integer(0, GRID.columns - 1, "Grid column, 0 = leftmost (clients); later columns are further along the flow"),
  row: integer(0, GRID.rows - 1, "Grid row within the column, 0 = top"),
});

const designEdge = z.object({
  id: text(40, "Short unique id such as e1"),
  source: text(40, "Source node id"),
  target: text(40, "Target node id"),
  label: text(40, "Short edge label (what flows), or an empty string"),
  style: z.enum(["sync", "async"]).describe("async for queues, streams, events and background jobs"),
});

const ladderDrill = z.object({
  slug: text(60, "Lowercase-hyphenated slug for this drill, unique within the question, e.g. hot-key-stampede"),
  level: integer(1, LADDER_SIZE.max, "Position on the ladder, 1 = easiest"),
  difficultyReason: text(300, "Why this drill meets the definition of its difficulty: how many components, what trade-off, what failure mode"),
  difficulty: z.enum(DIFFICULTIES).describe("easy, medium or hard"),
  title: text(90, "Short incident title the learner sees on the card"),
  minutes: integer(2, 5, "Drill length: easy 2–3, medium 3–4, hard 4–5"),
  parentAgendaItemId: text(40, "Matching agenda item id from the question's agenda, or an empty string"),
  symptoms: text(520, "What the learner sees: concrete production symptoms with numbers. Never name the root cause or the fix."),
  interviewerSetup: text(700, "Private: the root cause in this design and why it happens"),
  incidentNodeIds: list(text(40), { min: 1, max: 4 }, "Ids of the design nodes that are failing (highlighted)"),
  incidentEdgeIds: list(text(40), { min: 0, max: 4 }, "Ids of the design edges involved, if any"),
  headline: text(160, "One-line failure summary shown on the canvas banner; names the failure, not the fix"),
  dimension: oneOf(dimensionIds, "Rubric dimension this drill exercises"),
  weight: integer(1, 3, "1 for easy, 2 for medium, 3 for hard"),
  goal: text(260, "What a strong fix achieves"),
  opener: text(360, "The interviewer's first message: restates the symptom in one line, points at the highlighted components and asks what broke and how to fix it. No hint at the cause."),
  strong: text(380, "What a strong answer contains"),
  adequate: text(380, "What an adequate answer contains"),
  weak: text(380, "What a weak answer looks like"),
  misconceptions: list(z.object({
    id: text(40, "Short dotted id such as cache.more_servers"),
    pattern: text(220, "The wrong idea"),
    challenge: text(280, "The question that exposes it"),
  }), { min: 1, max: 2 }, "Likely wrong answers"),
  probes: list(text(260), { min: 1, max: 3 }, "Follow-up questions"),
  hints: list(text(260), { min: 1, max: 2 }, "Hint ladder, gentle first"),
  referenceFix: text(720, "Private: the strong fix, used for the debrief"),
});

const ladderOutput = z.object({
  designSummary: text(600, "2–3 sentences for the learner: what this existing architecture does and its main flows"),
  nodes: list(designNode, { min: DESIGN_NODES.min, max: DESIGN_NODES.max }, `The shared design: ${DESIGN_NODES.min}–${DESIGN_NODES.max} components`),
  edges: list(designEdge, { min: DESIGN_NODES.min - 1, max: 30 }, "Connections between components"),
  drills: list(ladderDrill, { min: LADDER_SIZE.min, max: LADDER_SIZE.max }, `${LADDER_SIZE.min}–${LADDER_SIZE.max} drills, ordered easy to hard`),
});

const SYSTEM = `You write incident-drill ladders for a system design practice site.

A learner opens one design question. The canvas already shows a complete, sensible production architecture for that question: the shared design. It is not the learner's work. On that same design, the learner works through a ladder of ${LADDER_SIZE.min}–${LADDER_SIZE.max} short incident drills, from easy to hard. Each drill breaks one part of the design in production, highlights it, and asks the learner what failed and how to fix it, in a short chat with an AI interviewer.

The shared design
- ${DESIGN_NODES.min}–${DESIGN_NODES.max} components with kinds from component_kinds. It is the architecture a strong candidate would draw for this question, with every component a drill needs.
- Lay it out on a grid: column 0 holds clients, then gateways, services, then caches, queues and stores further right; rows stack components that sit side by side. No two components share a cell. Keep related components close.
- Every component is connected. Labels are short (1–4 words). Edge labels say what flows.

The ladder
- Mix: ${LADDER_MIX.easy.min}–${LADDER_MIX.easy.max} easy, ${LADDER_MIX.medium.min}–${LADDER_MIX.medium.max} medium, ${LADDER_MIX.hard.min}–${LADDER_MIX.hard.max} hard, ordered easy first, levels 1, 2, 3… Pick the mix that suits the question.
- easy (${MINUTES_BY_DIFFICULTY.easy.min}–${MINUTES_BY_DIFFICULTY.easy.max} min, weight 1): one component, an obvious symptom, one well-known fix a junior engineer should know (a missing index, no TTL, a timeout without retry, a single instance with no replica, an unbounded queue, a wrong HTTP status or config value).
- medium (${MINUTES_BY_DIFFICULTY.medium.min}–${MINUTES_BY_DIFFICULTY.medium.max} min, weight 2): two components interact and the fix has a real trade-off the learner must name (cache invalidation and staleness, a hot partition, backpressure, retries that cause duplicates, fan-out cost, sync vs async on the critical path).
- hard (${MINUTES_BY_DIFFICULTY.hard.min}–${MINUTES_BY_DIFFICULTY.hard.max} min, weight 3): the root cause spans two or more components and involves concurrency, partial failure, consistency or scale (exactly-once and ordering, split brain, stale leader, cross-region consistency, cascading failure and retry storms, thundering herds, a safe migration, re-shard or backfill). A strong answer needs at least three distinct parts: the root cause, a fix that still holds when things fail, and its trade-offs or how to roll it out and verify it safely.
- A drill whose whole fix is one fact or one setting (change a status code, add a TTL, add an index, raise a limit) is easy, never medium or hard. Check each drill against these definitions and say why in difficultyReason.
- Each drill breaks a different part of the design and highlights different components; together they cover the question's core ideas. Prefer the question's own agenda topics.
- Incidents name only components and edges that exist in the shared design.
- Symptoms read like an on-call page: concrete metrics, timings, user impact. They never state the root cause or the fix; the learner must find it.
- The opener restates the symptom, points at the highlighted parts and asks what broke and how to fix it. It never hints at the cause or the fix ("think about expiry", "how do browsers cache…" are not allowed in the opener). Hints are the only nudges: the first is gentle, the second more direct, and neither states the fix.
- Titles and headlines describe the symptom or failure, not the fix.
- Write in plain, precise English. No marketing tone.

Earlier drills for the question may be given as material: reuse their good ideas, but rewrite them for the shared design and the ladder. Output valid JSON only.`;

function retiredDrills(promptId) {
  const file = path.join(retiredDir, `${promptId}.json`);
  if (!existsSync(file)) return [];
  const { nuggets } = JSON.parse(readFileSync(file, "utf8"));
  return nuggets.map((nugget) => ({
    title: nugget.title,
    symptoms: nugget.scenario.symptoms,
    rootCause: nugget.scenario.interviewerSetup,
    fix: nugget.miniPack.agenda[0].referenceFix,
  }));
}

function retiredIds(promptId) {
  const file = path.join(retiredDir, `${promptId}.json`);
  if (!existsSync(file)) return new Set();
  return new Set(JSON.parse(readFileSync(file, "utf8")).nuggets.map((nugget) => nugget.id));
}

async function packFor(promptId) {
  const version = await publishedVersion(promptId);
  if (version) {
    const { pack } = await getPack(promptId, version);
    return { pack, version };
  }
  const file = readPackFiles().find((entry) => entry.promptId === promptId);
  if (!file) return { pack: null, version: undefined };
  const inputs = await inputsFor(promptId);
  const pack = finishPack(file.content, { promptId, inputsFingerprint: inputs.fingerprint, builder: "manual" });
  return { pack, version: pack.version };
}

function agendaFor(pack) {
  if (!pack) return [];
  return pack.agenda
    .filter((item) => item.stage === "deep_dive" || item.stage === "high_level")
    .map((item) => ({ id: item.id, stage: item.stage, goal: item.goal, strong: item.evidence?.strong }));
}

function buildUser({ inputs, agenda, drills, kinds, problems, previous }) {
  const { brief } = inputs;
  return [
    `<question>${clean(brief.title)}: ${clean(brief.description)}</question>`,
    `<question_difficulty>${clean(brief.difficulty)}</question_difficulty>`,
    brief.requirements.length ? `<requirements>${brief.requirements.map(clean).join(" | ")}</requirements>` : "",
    brief.considerations.length ? `<considerations>${brief.considerations.map(clean).join(" | ")}</considerations>` : "",
    brief.expectedOutcome ? `<expected_outcome>${clean(brief.expectedOutcome)}</expected_outcome>` : "",
    agenda.length ? `<agenda>${JSON.stringify(agenda)}</agenda>` : "<agenda>none: use the question's core ideas</agenda>",
    drills.length ? `<earlier_drills>${JSON.stringify(drills)}</earlier_drills>` : "",
    `<component_kinds>${kinds.join(", ")}</component_kinds>`,
    previous ? `<previous_attempt>${JSON.stringify(previous)}</previous_attempt>` : "",
    problems?.length
      ? `The previous attempt broke these rules. Fix every one and return the whole corrected ladder:\n${problems.map((problem) => `- ${problem}`).join("\n")}`
      : "Write the shared design and the ladder.",
  ].filter(Boolean).join("\n");
}

// Places nodes on the grid. A node whose cell is taken moves to the next free row of its
// column (then the next column), so the layout never overlaps.
function layout(nodes) {
  const taken = new Set();
  return nodes.map((node) => {
    let column = Math.min(Math.max(node.column, 0), GRID.columns - 1);
    let row = Math.min(Math.max(node.row, 0), GRID.rows - 1);
    for (let tries = 0; taken.has(`${column}:${row}`) && tries < GRID.columns * GRID.rows; tries += 1) {
      row += 1;
      if (row >= GRID.rows) { row = 0; column = (column + 1) % GRID.columns; }
    }
    taken.add(`${column}:${row}`);
    return {
      id: node.id,
      type: "systemNode",
      position: { x: GRID.x0 + column * GRID.dx, y: GRID.y0 + row * GRID.dy },
      data: { kind: node.kind, label: node.label },
    };
  });
}

const escapeRegExp = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/**
 * The learner reads the drill text (and the debrief), so internal node ids such as
 * `n-collector` become the label on the canvas ("Log Collectors"). An id that is a plain
 * word ("cache") is replaced only when it is quoted in backticks, so prose stays intact.
 */
export function withLabels(file) {
  const nodes = file.design.diagram.nodes;
  const rules = nodes.flatMap((node) => {
    const id = escapeRegExp(node.id);
    const quoted = { pattern: new RegExp(`\`${id}\``, "g"), label: node.data.label };
    return /[-_]/.test(node.id) ? [quoted, { pattern: new RegExp(`(?<![\\w-])${id}(?![\\w-])`, "g"), label: node.data.label }] : [quoted];
  });
  const fix = (value) => (typeof value === "string" ? rules.reduce((text, rule) => text.replace(rule.pattern, rule.label), value) : value);
  const deep = (value) => {
    if (Array.isArray(value)) return value.map(deep);
    if (value && typeof value === "object") return Object.fromEntries(Object.entries(value).map(([key, entry]) => [key, deep(entry)]));
    return fix(value);
  };
  return {
    ...file,
    design: { ...file.design, summary: fix(file.design.summary) },
    nuggets: file.nuggets.map((nugget) => ({
      ...nugget,
      title: fix(nugget.title),
      scenario: deep(nugget.scenario),
      incident: { ...nugget.incident, headline: fix(nugget.incident.headline) },
      miniPack: {
        ...nugget.miniPack,
        agenda: nugget.miniPack.agenda.map(({ id, stage, dimension, weight, required, misconceptions, ...prose }) => ({
          id, stage, dimension, weight, required,
          ...deep(prose),
          misconceptions: misconceptions.map(({ id: misconceptionId, ...rest }) => ({ id: misconceptionId, ...deep(rest) })),
        })),
      },
    })),
  };
}

function toFile(promptId, output, options) {
  return withLabels(rawFile(promptId, output, options));
}

function rawFile(promptId, output, { packVersion, fingerprint, agendaIds, publish }) {
  const nodes = layout(output.nodes);
  const edges = output.edges.map((edge) => ({
    id: edge.id,
    source: edge.source,
    target: edge.target,
    ...(edge.label?.trim() ? { label: edge.label.trim() } : {}),
    ...(edge.style === "async" ? { data: { style: "async" } } : {}),
  }));
  const drills = [...output.drills].sort((a, b) => a.level - b.level);
  return {
    schemaVersion: NUGGET_SCHEMA_VERSION,
    promptId,
    ...(packVersion ? { packVersion } : {}),
    inputsFingerprint: fingerprint,
    design: {
      summary: output.designSummary,
      diagram: { viewport: { x: 0, y: 0, zoom: 0.8 }, nodes, edges },
    },
    nuggets: drills.map((drill) => {
      const parentAgendaItemId = agendaIds.has(drill.parentAgendaItemId?.trim()) ? drill.parentAgendaItemId.trim() : undefined;
      return {
        id: `${promptId}/${drill.slug}`,
        level: drill.level,
        difficulty: drill.difficulty,
        title: drill.title,
        minutes: drill.minutes,
        ...(parentAgendaItemId ? { parentAgendaItemId } : {}),
        scenario: { symptoms: drill.symptoms, interviewerSetup: drill.interviewerSetup },
        incident: { nodeIds: drill.incidentNodeIds, edgeIds: drill.incidentEdgeIds, headline: drill.headline },
        miniPack: {
          agenda: [{
            id: "incident.fix",
            stage: "incident",
            dimension: drill.dimension,
            weight: drill.weight,
            required: true,
            goal: drill.goal,
            opener: drill.opener,
            evidence: { strong: drill.strong, adequate: drill.adequate, weak: drill.weak },
            misconceptions: drill.misconceptions.map((entry, index) => ({
              ...entry,
              id: /^[a-z][a-z0-9_.-]{1,63}$/.test(entry.id) ? entry.id : `misconception.${index + 1}`,
            })),
            probes: drill.probes,
            hints: drill.hints,
            referenceFix: drill.referenceFix,
          }],
          // Harder drills leave a little more room for the debrief.
          pacing: drill.difficulty === "hard" ? { incident: 0.8, wrap_up: 0.2 } : { incident: 0.85, wrap_up: 0.15 },
        },
        status: publish ? "published" : "draft",
        source: "generated",
      };
    }),
  };
}

/** Every rule the model's output can break, as readable problems for a repair round. */
function outputProblems(promptId, output, file, { kinds, takenIds }) {
  const problems = [];
  const nodeIds = new Set(output.nodes.map((node) => node.id));
  if (nodeIds.size !== output.nodes.length) problems.push("two components share an id");
  const edgeIds = new Set(output.edges.map((edge) => edge.id));
  if (edgeIds.size !== output.edges.length) problems.push("two edges share an id");
  for (const node of output.nodes) {
    if (!kinds.has(node.kind)) problems.push(`component ${node.id} has kind "${node.kind}", which is not in component_kinds`);
  }
  for (const edge of output.edges) {
    if (!nodeIds.has(edge.source) || !nodeIds.has(edge.target)) problems.push(`edge ${edge.id} connects a component that does not exist`);
  }
  const cells = new Map();
  for (const node of output.nodes) {
    const cell = `${node.column}:${node.row}`;
    if (cells.has(cell)) problems.push(`components ${cells.get(cell)} and ${node.id} share grid cell column ${node.column}, row ${node.row}`);
    else cells.set(cell, node.id);
  }
  const slugs = new Set();
  for (const drill of output.drills) {
    if (!isSlug(drill.slug)) problems.push(`slug "${drill.slug}" must be lowercase letters, digits and hyphens`);
    if (slugs.has(drill.slug)) problems.push(`two drills use the slug ${drill.slug}`);
    slugs.add(drill.slug);
    if (takenIds.has(`${promptId}/${drill.slug}`)) problems.push(`slug ${drill.slug} was used by an earlier drill; choose a new slug`);
    for (const id of drill.incidentNodeIds) if (!nodeIds.has(id)) problems.push(`drill ${drill.slug} highlights component ${id}, which is not in the design`);
    for (const id of drill.incidentEdgeIds) if (!edgeIds.has(id)) problems.push(`drill ${drill.slug} highlights edge ${id}, which is not in the design`);
    const expectedWeight = { easy: 1, medium: 2, hard: 3 }[drill.difficulty];
    if (drill.weight !== expectedWeight) problems.push(`drill ${drill.slug} is ${drill.difficulty} so its weight should be ${expectedWeight}`);
  }
  problems.push(...designProblems(file.design.diagram));
  problems.push(...ladderProblems(file.nuggets));
  return [...new Set(problems)];
}

function fakeOutput({ inputs, agenda }) {
  const nodes = [
    ["n-client", "client", "Clients", 0, 1], ["n-gw", "api-gateway", "API gateway", 1, 1], ["n-lb", "load-balancer", "Load balancer", 2, 1],
    ["n-app", "service", "App service", 3, 1], ["n-cache", "cache", "Cache", 4, 0], ["n-db", "database", "Primary DB", 4, 1],
    ["n-replica", "database", "Read replica", 4, 2], ["n-queue", "queue", "Event queue", 5, 1], ["n-worker", "worker", "Workers", 6, 1],
  ].map(([id, kind, label, column, row]) => ({ id, kind, label, column, row }));
  const edges = [["n-client", "n-gw"], ["n-gw", "n-lb"], ["n-lb", "n-app"], ["n-app", "n-cache"], ["n-app", "n-db"], ["n-db", "n-replica"], ["n-app", "n-queue"], ["n-queue", "n-worker"]]
    .map(([source, target], index) => ({ id: `e${index + 1}`, source, target, label: "", style: target === "n-worker" ? "async" : "sync" }));
  const plan = [["easy", ["n-cache"]], ["easy", ["n-gw"]], ["medium", ["n-app", "n-db"]], ["medium", ["n-queue", "n-worker"]], ["hard", ["n-db", "n-replica"]], ["hard", ["n-app", "n-cache", "n-db"]]];
  const drills = plan.map(([difficulty, incidentNodeIds], index) => {
    const item = agenda[index % Math.max(agenda.length, 1)];
    const goal = item?.goal ?? `Keep ${inputs.brief.title} healthy under load.`;
    return {
      slug: `drill-${index + 1}`,
      difficultyReason: `Placeholder ${difficulty} drill.`,
      level: index + 1,
      difficulty,
      title: goal.split(/[.:;]/)[0].slice(0, 80),
      minutes: MINUTES_BY_DIFFICULTY[difficulty].min,
      parentAgendaItemId: item?.id ?? "",
      symptoms: `Production metrics degraded on ${inputs.brief.title}: elevated latency and errors on the highlighted components.`,
      interviewerSetup: goal,
      incidentNodeIds,
      incidentEdgeIds: [],
      headline: goal.slice(0, 150),
      dimension: "reliability",
      weight: { easy: 1, medium: 2, hard: 3 }[difficulty],
      goal,
      opener: "Look at the highlighted components. What broke, and how would you fix it?",
      strong: item?.strong ?? "Names the root cause and a fix that holds.",
      adequate: "Names the failing component but not the root cause.",
      weak: "Adds servers without explaining the failure.",
      misconceptions: [{ id: "scale.only", pattern: "More servers fix everything.", challenge: "Would more servers change the root cause?" }],
      probes: ["How would you confirm the fix worked?"],
      hints: ["Start from the highlighted component."],
      referenceFix: goal,
    };
  });
  return { designSummary: `A reference architecture for ${inputs.brief.title}.`, nodes, edges, drills };
}

function ladderTask(attemptInput) {
  return {
    name: "nugget_build",
    system: SYSTEM,
    buildUser: () => buildUser(attemptInput),
    output: ladderOutput,
    fake: () => fakeOutput(attemptInput),
  };
}

/** Builds and checks a question's ladder file. Throws when every repair round still fails. */
export async function buildNuggetsForPrompt(promptId, { fake = false, publish = false, attempts = 3, log = () => {} } = {}) {
  const inputs = await inputsFor(promptId);
  if (!inputs) throw new Error("unknown question");
  const { pack, version } = await packFor(promptId);
  const agenda = agendaFor(pack);
  const agendaIds = new Set(agenda.map((item) => item.id));
  const kinds = componentKinds();
  const context = { inputs, agenda, drills: retiredDrills(promptId), kinds: [...kinds].sort() };
  const takenIds = retiredIds(promptId);

  let problems = [];
  let previous = null;
  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    const task = ladderTask({ ...context, problems, previous });
    const output = fake
      ? ladderOutput.parse(task.fake())
      : (await runTask(task, {}, { userId: null, sessionId: null, meter: false })).data;
    const file = toFile(promptId, output, { packVersion: version, fingerprint: inputs.fingerprint, agendaIds, publish: publish || fake });
    problems = outputProblems(promptId, output, file, { kinds, takenIds });
    if (!problems.length) {
      validateNuggetFile(file);
      return file;
    }
    log(`attempt ${attempt} for ${promptId} broke ${problems.length} rule(s): ${problems.slice(0, 4).join("; ")}`);
    previous = output;
  }
  throw new Error(`ladder still breaks rules after ${attempts} attempts: ${problems.join("; ")}`);
}
