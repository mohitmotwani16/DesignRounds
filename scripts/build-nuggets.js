// Builds nugget ladders: one shared design and 5–6 easy-to-hard incident drills per
// library question, written to server/content/nuggets/<promptId>.json. A question's old
// v1 drills are moved to server/content/nuggets/retired/ first, so past sessions still work.
//
//   npm run nuggets:build -- url-shortener chat-system   (these questions)
//   npm run nuggets:build -- --missing                    (every question without a ladder)
//   npm run nuggets:build -- --all --force                (rebuild every question)
//   npm run nuggets:build -- --fake ...                   (offline placeholder ladders)
//   npm run nuggets:build -- --concurrency=4 ...          (parallel model calls, default 3)
import "../server/env.js";
import { readFileSync, existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { close, connect } from "../server/db.js";
import { describeAi } from "../server/modules/ai/config.js";
import { importPackFiles } from "../server/modules/pks/index.js";
import { buildNuggetsForPrompt } from "../server/modules/nuggets/builder.js";
import { parentsMissingNuggetFiles, writeLadderFile } from "../server/modules/nuggets/live.js";
import { NUGGET_SCHEMA_VERSION } from "../server/modules/nuggets/schema.js";
import { prompts } from "../src/data/prompts.js";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const outDir = path.join(root, "server", "content", "nuggets");
const args = process.argv.slice(2);
const flag = (name) => args.includes(`--${name}`);
const fake = flag("fake");
const force = flag("force");
const concurrency = Math.max(1, Number(args.find((arg) => arg.startsWith("--concurrency="))?.split("=")[1] ?? 3));
const ids = args.filter((arg) => !arg.startsWith("--"));

const known = new Set(prompts.map((prompt) => prompt.id));
let targets = flag("all") ? prompts.map((prompt) => prompt.id) : flag("missing") ? parentsMissingNuggetFiles() : ids;
const unknown = targets.filter((id) => !known.has(id));
if (unknown.length) {
  console.error(`Not library questions: ${unknown.join(", ")}`);
  process.exit(1);
}
if (!targets.length) {
  console.error("Usage: npm run nuggets:build -- [--fake] [--force] [--concurrency=N] (--all | --missing | <prompt-id> ...)");
  process.exit(flag("missing") ? 0 : 1);
}

function hasLadder(promptId) {
  const file = path.join(outDir, `${promptId}.json`);
  if (!existsSync(file)) return false;
  try {
    return JSON.parse(readFileSync(file, "utf8")).schemaVersion === NUGGET_SCHEMA_VERSION;
  } catch {
    return false;
  }
}

if (!force) {
  const skipped = targets.filter(hasLadder);
  if (skipped.length) console.log(`Skipping ${skipped.length} question(s) that already have a ladder (use --force to rebuild).`);
  targets = targets.filter((id) => !hasLadder(id));
}

await connect();
await importPackFiles();
console.log(`Building ladders for ${targets.length} question(s)${fake ? " (fake)" : ""} with ${describeAi()}, ${concurrency} at a time\n`);

const failed = [];
let written = 0;

async function buildOne(id) {
  const tries = fake ? 1 : 4;
  for (let round = 0; ; round += 1) {
    try {
      return await buildNuggetsForPrompt(id, { fake, publish: true, log: (line) => console.log(`  … ${line}`) });
    } catch (error) {
      const retryable = round < tries - 1 && /503|429|rate|demand|unavailable|timeout|provider|INVALID_OUTPUT|cut off/i.test(`${error.code ?? ""} ${error.message}`);
      if (!retryable) throw error;
      // Quota errors (429) clear on the order of a minute; other provider errors sooner.
      const rateLimited = /429|RATE_LIMITED|rate/i.test(`${error.code ?? ""} ${error.message}`);
      const waitMs = (rateLimited ? 60_000 : 15_000) * (round + 1);
      console.log(`  retry ${id} in ${waitMs / 1000}s (${error.code ?? ""} ${error.message.slice(0, 160)})`);
      await new Promise((resolve) => setTimeout(resolve, waitMs));
    }
  }
}

const queue = [...targets];
async function worker() {
  while (queue.length) {
    const id = queue.shift();
    const started = Date.now();
    try {
      const file = await buildOne(id);
      writeLadderFile(file);
      written += 1;
      const mix = file.nuggets.map((nugget) => nugget.difficulty[0].toUpperCase()).join("");
      console.log(`  ok   ${id}: ${file.nuggets.length} drills [${mix}], ${file.design.diagram.nodes.length} components, ${Math.round((Date.now() - started) / 1000)}s`);
    } catch (error) {
      failed.push(id);
      console.error(`  fail ${id}: ${error.message.slice(0, 600)}`);
    }
  }
}
await Promise.all(Array.from({ length: Math.min(concurrency, targets.length) }, worker));
await close();
console.log(`\nDone. ${written} written, ${failed.length} failed.`);
if (failed.length) console.log(`Failed: ${failed.join(" ")}`);
process.exit(failed.length ? 1 : 0);
