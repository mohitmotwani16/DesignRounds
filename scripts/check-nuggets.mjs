#!/usr/bin/env node
// Checks the nugget content and refreshes the public catalog (src/data/nuggets.json):
// - every library question has a ladder: one shared design and 5–6 drills, easy to hard;
// - every ladder follows the ladder rules (see server/modules/nuggets/schema.js);
// - retired v1 drills still parse, and no current drill reuses a retired id.
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const dir = path.join(root, "server", "content", "nuggets");
const retiredDir = path.join(dir, "retired");
const load = (file) => import(new URL(file, import.meta.url).href);

const problems = [];
const { validateNuggetFile, validateRetiredFile } = await load("../server/modules/nuggets/schema.js");
const { prompts } = await load("../src/data/prompts.js");
const jsonFiles = (folder) => (existsSync(folder) ? readdirSync(folder).filter((name) => name.endsWith(".json")) : []);
const read = (folder, name) => JSON.parse(readFileSync(path.join(folder, name), "utf8"));

const retiredIds = new Set();
for (const name of jsonFiles(retiredDir)) {
  try {
    for (const nugget of validateRetiredFile(read(retiredDir, name)).nuggets) retiredIds.add(nugget.id);
  } catch (error) {
    problems.push(`retired/${name}: ${error.message}`);
  }
}

const ladders = new Map();
for (const name of jsonFiles(dir)) {
  try {
    const file = validateNuggetFile(read(dir, name));
    if (`${file.promptId}.json` !== name) problems.push(`${name}: promptId is ${file.promptId}; the file must be named after it`);
    for (const nugget of file.nuggets) {
      if (retiredIds.has(nugget.id)) problems.push(`${name}: ${nugget.id} reuses the id of a retired drill`);
      if (nugget.status !== "published") problems.push(`${name}: ${nugget.id} is not published`);
    }
    ladders.set(file.promptId, file);
  } catch (error) {
    problems.push(`${name}: ${error.message}`);
  }
}

const libraryIds = new Set(prompts.map((prompt) => prompt.id));
for (const prompt of prompts) {
  if (!ladders.has(prompt.id)) problems.push(`${prompt.id}: library question has no nugget ladder (run npm run nuggets:build -- ${prompt.id})`);
}
for (const promptId of ladders.keys()) {
  if (!libraryIds.has(promptId)) problems.push(`${promptId}.json: not a library question`);
}

if (!problems.length) {
  try {
    const { importNuggetFiles, publicCatalogJson, publicDesignsJson } = await load("../server/modules/nuggets/index.js");
    importNuggetFiles();
    writeFileSync(path.join(root, "src", "data", "nuggets.json"), `${publicCatalogJson()}\n`);
    writeFileSync(path.join(root, "src", "data", "nugget-designs.json"), `${publicDesignsJson()}\n`);
  } catch (error) {
    problems.push(error.message);
  }
}

if (problems.length) {
  console.error(`Nugget check failed:\n${problems.map((problem) => `  - ${problem}`).join("\n")}`);
  process.exit(1);
}
const drills = [...ladders.values()].reduce((sum, file) => sum + file.nuggets.length, 0);
console.log(`Nuggets OK: ${ladders.size} ladders, ${drills} drills, ${retiredIds.size} retired (src/data/nuggets.json and nugget-designs.json refreshed)`);
