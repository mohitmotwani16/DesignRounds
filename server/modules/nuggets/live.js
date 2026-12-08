import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { prompts } from "../../../src/data/prompts.js";
import { aiConfig } from "../ai/config.js";
import { buildNuggetsForPrompt } from "./builder.js";
import { nuggetsForParent, reloadNuggets } from "./index.js";
import { NUGGET_SCHEMA_VERSION } from "./schema.js";

const contentDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "content", "nuggets");
const retiredDir = path.join(contentDir, "retired");

/**
 * Moves a question's v1 drills (each with its own diagram) into retired/, merged with any
 * already there, so that sessions started on them still resolve once a ladder replaces them.
 * Returns how many drills were retired.
 */
export function retireLegacyFile(promptId) {
  const current = path.join(contentDir, `${promptId}.json`);
  if (!existsSync(current)) return 0;
  const file = JSON.parse(readFileSync(current, "utf8"));
  if (file.schemaVersion === NUGGET_SCHEMA_VERSION) return 0;
  if (!existsSync(retiredDir)) mkdirSync(retiredDir, { recursive: true });
  const target = path.join(retiredDir, `${promptId}.json`);
  const retired = existsSync(target) ? JSON.parse(readFileSync(target, "utf8")) : { promptId, nuggets: [] };
  const known = new Set(retired.nuggets.map((nugget) => nugget.id));
  const added = file.nuggets.filter((nugget) => !known.has(nugget.id));
  retired.nuggets.push(...added);
  writeFileSync(target, `${JSON.stringify(retired, null, 2)}\n`);
  return added.length;
}

export function writeLadderFile(file) {
  retireLegacyFile(file.promptId);
  writeFileSync(path.join(contentDir, `${file.promptId}.json`), `${JSON.stringify(file, null, 2)}\n`);
}

/** Placeholder text from `npm run nuggets:build -- --fake`. */
export const SCAFFOLD_MARKER = "Production metrics degraded on";

export function isScaffoldNugget(nugget) {
  return String(nugget?.scenario?.symptoms ?? "").includes(SCAFFOLD_MARKER);
}

export function parentHasScaffoldNuggets(promptId) {
  return nuggetsForParent(promptId).some(isScaffoldNugget);
}

export function nuggetFileExists(promptId) {
  return existsSync(path.join(contentDir, `${promptId}.json`));
}

/** Library questions with no ladder yet (no file, or only the retired v1 format). */
export function parentsMissingNuggetFiles() {
  return prompts
    .map((prompt) => prompt.id)
    .filter((promptId) => {
      if (!nuggetFileExists(promptId)) return true;
      try {
        return JSON.parse(readFileSync(path.join(contentDir, `${promptId}.json`), "utf8")).schemaVersion !== NUGGET_SCHEMA_VERSION;
      } catch {
        return true;
      }
    });
}

const inflight = new Map();

/** One model call per parent (plus repair rounds): writes server/content/nuggets/<promptId>.json and reloads the catalog. */
export async function rebuildParentNuggetsLive(promptId, { publish = true } = {}) {
  if (inflight.has(promptId)) return inflight.get(promptId);
  const job = (async () => {
    const file = await buildNuggetsForPrompt(promptId, { fake: false, publish });
    writeLadderFile(file);
    reloadNuggets();
    console.log(`[nuggets] live-built ${promptId}: ${file.nuggets.length} nugget(s)`);
    return file;
  })();
  inflight.set(promptId, job);
  try {
    return await job;
  } finally {
    inflight.delete(promptId);
  }
}

let queue = Promise.resolve();
let queued = new Set();

function enqueue(promptId) {
  if (queued.has(promptId) || inflight.has(promptId)) return;
  queued.add(promptId);
  queue = queue.then(async () => {
    try {
      await rebuildParentNuggetsLive(promptId);
    } catch (error) {
      console.error(`[nuggets] live build failed for ${promptId}:`, error.message);
    } finally {
      queued.delete(promptId);
    }
  });
}

// Building ladders while the app runs writes content files into the repo, so it is opt-in
// (NUGGETS_LIVE_BUILD=true) and never runs on the fake provider, whose placeholder drills
// must not land in server/content. Ladders are normally built with npm run nuggets:build,
// and check-nuggets fails the build when a library question has none.
function liveBuildEnabled() {
  return process.env.NUGGETS_LIVE_BUILD === "true" && aiConfig.enabled && aiConfig.provider !== "fake";
}

/** Background builds for library questions that have no ladder yet. */
export function scheduleMissingNuggetFiles() {
  if (!liveBuildEnabled()) return;
  for (const promptId of parentsMissingNuggetFiles()) enqueue(promptId);
}

/** Upgrade placeholder drills when a learner starts one (optional). */
export function maybeUpgradeScaffoldParent(parentPromptId) {
  if (process.env.NUGGETS_UPGRADE_SCAFFOLDS !== "true") return;
  if (!liveBuildEnabled()) return;
  if (!parentHasScaffoldNuggets(parentPromptId)) return;
  enqueue(parentPromptId);
}
