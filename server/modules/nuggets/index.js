import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { prompts } from "../../../src/data/prompts.js";
import { isPlus } from "../plans.js";
import { canAccessRound, promptById } from "../rounds.js";
import { estimateTokens } from "../ucs/index.js";
import { renderIncidentBrief, renderPack } from "../pks/render.js";
import { miniPackAsProblemPack, nuggetContentVersion, validateNuggetFile, validateRetiredFile } from "./schema.js";

const contentDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "content", "nuggets");
const retiredDir = path.join(contentDir, "retired");

const byId = new Map();
const byParent = new Map();
const designs = new Map();
let loaded = false;

const jsonFiles = (dir) => (existsSync(dir) ? readdirSync(dir).filter((file) => file.endsWith(".json")).sort() : []);
const readJson = (dir, name) => JSON.parse(readFileSync(path.join(dir, name), "utf8"));

function loadAll() {
  if (loaded) return;
  loaded = true;
  // Current ladders: one shared design per question, drills ordered easy -> hard.
  for (const name of jsonFiles(contentDir)) {
    const file = validateNuggetFile(readJson(contentDir, name));
    const published = file.nuggets.filter((nugget) => nugget.status === "published");
    if (!published.length) continue;
    designs.set(file.promptId, file.design);
    const ladderSize = published.length;
    const entries = published.map((nugget) => ({
      ...nugget,
      diagram: file.design.diagram,
      parentPromptId: file.promptId,
      ladderSize,
      version: nuggetContentVersion(nugget, file.design),
    }));
    byParent.set(file.promptId, entries);
    for (const entry of entries) byId.set(entry.id, entry);
  }
  // Retired drills: only so that sessions started on them still resolve. Never listed or picked.
  for (const name of jsonFiles(retiredDir)) {
    const file = validateRetiredFile(readJson(retiredDir, name));
    for (const nugget of file.nuggets) {
      if (byId.has(nugget.id)) throw new Error(`retired nugget ${nugget.id} reuses the id of a current drill`);
      byId.set(nugget.id, { ...nugget, parentPromptId: file.promptId, retired: true, version: nuggetContentVersion(nugget) });
    }
  }
}

export function reloadNuggets() {
  loaded = false;
  byId.clear();
  byParent.clear();
  designs.clear();
  loadAll();
}

export function getNugget(nuggetId) {
  loadAll();
  return byId.get(nuggetId) ?? null;
}

export function nuggetsForParent(parentPromptId) {
  loadAll();
  return byParent.get(parentPromptId) ?? [];
}

/** Current drills only (retired ones are excluded), in ladder order per question. */
export function allPublishedNuggets() {
  loadAll();
  return [...byParent.values()].flat();
}

export function designForParent(parentPromptId) {
  loadAll();
  return designs.get(parentPromptId) ?? null;
}

/** The drill one level up the same ladder, or null at the top (or for a retired drill). */
export function nextNuggetInLadder(nugget) {
  if (!nugget || nugget.retired) return null;
  const ladder = nuggetsForParent(nugget.parentPromptId);
  const index = ladder.findIndex((entry) => entry.id === nugget.id);
  return index >= 0 ? ladder[index + 1] ?? null : null;
}

// Interviewer calibration per difficulty, so an easy drill is not graded like a hard one.
const DIFFICULTY_BRIEF = {
  easy: "Easy: one component and one well-known fix. Credit a correct, plainly stated fix; do not demand edge cases or trade-offs the scenario does not raise.",
  medium: "Medium: two parts interact and the fix carries a trade-off. Expect the candidate to name the trade-off and how they would confirm the fix worked.",
  hard: "Hard: a failure across several components or under concurrency and partial failure. Expect a correct root cause, a fix that holds under failure, its trade-offs, and how to roll it out or verify it safely.",
};

const BRIEF_DIFFICULTY = { easy: "Beginner", medium: "Intermediate", hard: "Advanced" };

export function getNuggetRecord(nuggetId) {
  const nugget = getNugget(nuggetId);
  if (!nugget) return null;
  const version = nugget.version;
  const pack = { ...miniPackAsProblemPack(nugget), version };
  const parent = promptById.get(nugget.parentPromptId);
  const brief = {
    title: nugget.title,
    difficulty: BRIEF_DIFFICULTY[nugget.difficulty] ?? parent?.difficulty ?? "Intermediate",
    minutes: nugget.minutes,
    description: nugget.scenario.symptoms,
    requirements: [],
    considerations: [],
    expectedOutcome: "",
    prerequisites: [],
  };
  const rendered = renderPack(pack, brief);
  const incidentBrief = renderIncidentBrief(nugget, parent, {
    difficulty: nugget.difficulty ? `Level ${nugget.level} of ${nugget.ladderSize}. ${DIFFICULTY_BRIEF[nugget.difficulty]}` : "",
    design: designs.get(nugget.parentPromptId)?.summary ?? "",
  });
  rendered.interviewer.brief = { text: incidentBrief, tokens: estimateTokens(incidentBrief) };
  return { nugget, pack, version, rendered };
}

/** Parents with at least one published nugget, optionally filtered for random pool. */
export function eligibleParents(user, { forRandomPool = false } = {}) {
  loadAll();
  const parents = [...byParent.keys()].filter((id) => (byParent.get(id)?.length ?? 0) > 0);
  if (!forRandomPool) return parents.map((id) => promptById.get(id)).filter(Boolean);
  return parents
    .map((id) => promptById.get(id))
    .filter((prompt) => prompt && (isPlus(user) || prompt.access === "free"));
}

function pickRandom(items) {
  return items[Math.floor(Math.random() * items.length)];
}

const withDifficulty = (pool, difficulty) => (difficulty ? pool.filter((nugget) => nugget.difficulty === difficulty) : pool);

export function pickNugget(user, { nuggetId, parentPromptId, random = false, difficulty = null } = {}) {
  loadAll();
  if (nuggetId) {
    const nugget = getNugget(nuggetId);
    if (!nugget || nugget.retired) throw new Error("NOT_FOUND");
    const parent = promptById.get(nugget.parentPromptId);
    if (!parent || !canAccessRound(user, parent)) throw new Error("PLAN_REQUIRED");
    return nugget;
  }
  if (parentPromptId) {
    const parent = promptById.get(parentPromptId);
    if (!parent) throw new Error("NOT_FOUND");
    if (!canAccessRound(user, parent)) throw new Error("PLAN_REQUIRED");
    const pool = withDifficulty(nuggetsForParent(parentPromptId), difficulty);
    if (!pool.length) throw new Error("NO_NUGGETS");
    return pickRandom(pool);
  }
  if (random) {
    const parents = eligibleParents(user, { forRandomPool: true });
    if (!parents.length) throw new Error("NO_NUGGETS");
    const pool = parents.flatMap((parent) => withDifficulty(nuggetsForParent(parent.id), difficulty));
    if (!pool.length) throw new Error("NO_NUGGETS");
    // Pick the question first so a question with six drills is not favoured over one with five.
    const parentIds = [...new Set(pool.map((nugget) => nugget.parentPromptId))];
    const parentId = pickRandom(parentIds);
    return pickRandom(pool.filter((nugget) => nugget.parentPromptId === parentId));
  }
  throw new Error("INVALID_PICK");
}

export function publicNuggetSummary(nugget) {
  const parent = promptById.get(nugget.parentPromptId);
  return {
    id: nugget.id,
    title: nugget.title,
    minutes: nugget.minutes,
    difficulty: nugget.difficulty ?? null,
    level: nugget.level ?? null,
    ladderSize: nugget.ladderSize ?? null,
    parentPromptId: nugget.parentPromptId,
    parentTitle: parent?.title ?? nugget.parentPromptId,
    track: parent?.track ?? null,
    access: parent?.access ?? "free",
    icon: parent?.icon ?? null,
    symptomsPreview: nugget.scenario.symptoms.slice(0, 160),
  };
}

export function publicNuggetCatalog() {
  loadAll();
  return allPublishedNuggets().map(publicNuggetSummary);
}

/** Sync public metadata into src/data/nuggets.js for prerender (run from check script). */
export function publicCatalogJson() {
  return JSON.stringify(publicNuggetCatalog(), null, 2);
}

/**
 * Each question's shared design for the brief on the Nuggets page: the summary, the distinct
 * components in reading order (top row first, left to right) and a compact copy of the diagram
 * to draw. Written by the check script.
 */
export function publicDesignCatalog() {
  loadAll();
  const out = {};
  for (const [promptId, design] of [...designs.entries()].sort(([a], [b]) => a.localeCompare(b))) {
    const nodes = [...design.diagram.nodes].sort((a, b) => a.position.y - b.position.y || a.position.x - b.position.x);
    // Replicas share a label ("LSM Engine" on every node): list it once, with a count.
    const counts = new Map();
    for (const node of nodes) counts.set(node.data.label, (counts.get(node.data.label) ?? 0) + 1);
    const components = [...counts].map(([label, count]) => (count > 1 ? `${label} ×${count}` : label));
    // A compact copy of the canvas for the page's drawing: node positions relative to the
    // top-left node, and edges as index pairs into `nodes`.
    const minX = Math.min(...nodes.map((node) => node.position.x));
    const minY = Math.min(...nodes.map((node) => node.position.y));
    const index = new Map(nodes.map((node, i) => [node.id, i]));
    const diagram = {
      nodes: nodes.map((node) => [node.data.label, node.position.x - minX, node.position.y - minY]),
      edges: design.diagram.edges.filter((edge) => index.has(edge.source) && index.has(edge.target)).map((edge) => [index.get(edge.source), index.get(edge.target)]),
    };
    out[promptId] = { summary: design.summary, components, diagram };
  }
  return out;
}

export function publicDesignsJson() {
  // Compact: this file is loaded by the browser when a question page opens.
  return JSON.stringify(publicDesignCatalog());
}

export function importNuggetFiles() {
  reloadNuggets();
  const current = allPublishedNuggets().length;
  const retired = byId.size - current;
  if (byId.size) console.log(`[nuggets] loaded ${current} drill(s) in ${byParent.size} ladder(s)${retired ? `, ${retired} retired` : ""}`);
}
