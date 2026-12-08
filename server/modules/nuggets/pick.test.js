import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { allPublishedNuggets, getNugget, getNuggetRecord, importNuggetFiles, nextNuggetInLadder, nuggetsForParent, pickNugget, publicNuggetCatalog, reloadNuggets } from "./index.js";
import { DIFFICULTIES, LADDER_SIZE } from "./schema.js";
import { prompts } from "../../../src/data/prompts.js";

const freeUser = { plan: "free" };

describe("nugget ladders", () => {
  reloadNuggets();
  importNuggetFiles();

  it("gives every library question a ladder of 5–6 drills on one shared design", () => {
    for (const prompt of prompts) {
      const ladder = nuggetsForParent(prompt.id);
      assert.ok(ladder.length >= LADDER_SIZE.min && ladder.length <= LADDER_SIZE.max, `${prompt.id} has ${ladder.length} drills`);
      const designs = new Set(ladder.map((nugget) => nugget.diagram));
      assert.equal(designs.size, 1, `${prompt.id} drills share one design`);
      assert.deepEqual(ladder.map((nugget) => nugget.level), ladder.map((_, index) => index + 1), `${prompt.id} levels run 1..n`);
      for (const difficulty of DIFFICULTIES) assert.ok(ladder.some((nugget) => nugget.difficulty === difficulty), `${prompt.id} has a ${difficulty} drill`);
    }
  });

  it("follows the library's access: free questions have free drills", () => {
    for (const item of publicNuggetCatalog()) {
      const parent = prompts.find((prompt) => prompt.id === item.parentPromptId);
      assert.equal(item.access, parent.access);
      assert.ok(DIFFICULTIES.includes(item.difficulty));
      assert.ok(item.level >= 1 && item.level <= item.ladderSize);
    }
  });

  it("links each drill to the next level, and the top level to none", () => {
    const ladder = nuggetsForParent("url-shortener");
    assert.equal(nextNuggetInLadder(ladder[0]).id, ladder[1].id);
    assert.equal(nextNuggetInLadder(ladder.at(-1)), null);
  });

  it("keeps retired drills reachable for old sessions but never lists or picks them", () => {
    const retired = getNugget("url-shortener/cache-stampede");
    assert.ok(retired?.retired, "retired drill still resolves");
    assert.ok(getNuggetRecord("url-shortener/cache-stampede"), "old sessions still get a record");
    assert.ok(!allPublishedNuggets().some((nugget) => nugget.retired));
    assert.throws(() => pickNugget(freeUser, { nuggetId: "url-shortener/cache-stampede" }), /NOT_FOUND/);
    assert.equal(nextNuggetInLadder(retired), null);
  });

  it("only picks drills from free questions for free users", () => {
    for (let i = 0; i < 30; i += 1) {
      const nugget = pickNugget(freeUser, { random: true });
      assert.equal(prompts.find((prompt) => prompt.id === nugget.parentPromptId)?.access, "free");
    }
  });

  it("honours a difficulty when picking at random", () => {
    for (const difficulty of DIFFICULTIES) {
      assert.equal(pickNugget(freeUser, { random: true, difficulty }).difficulty, difficulty);
      assert.equal(pickNugget(freeUser, { parentPromptId: "url-shortener", random: true, difficulty }).difficulty, difficulty);
    }
  });

  it("rejects a Plus question for a free user", () => {
    assert.throws(() => pickNugget(freeUser, { parentPromptId: "ai-answer-engine", random: true }), /PLAN_REQUIRED/);
  });

  it("briefs the interviewer with the drill's difficulty and the shared design", () => {
    const record = getNuggetRecord(nuggetsForParent("url-shortener")[0].id);
    assert.match(record.rendered.interviewer.brief.text, /Difficulty: Level 1 of \d\. Easy/);
    assert.match(record.rendered.interviewer.brief.text, /The design on the canvas/);
  });
});
