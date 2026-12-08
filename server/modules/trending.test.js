import assert from "node:assert/strict";
import { test } from "node:test";
import { rankTrending } from "./trending.js";
import { TRENDING_FALLBACK, trendingList } from "../../src/learn/trending.js";
import { searchTerm } from "../../src/search-term.js";

test("ranks known guides by this week's readers and flags rising ones", () => {
  const rows = [
    ["genai-system-design-interview-questions", 14, 8],
    ["message-queues", 4, 0],
    ["no-such-guide", 30, 0],
    ["caching/", 5, 5],
    ["sharding", 1, 0],
  ];
  assert.deepEqual(rankTrending(rows), [
    { slug: "genai-system-design-interview-questions", rising: false },
    { slug: "message-queues", rising: true },
    { slug: "caching", rising: false },
  ]);
});

test("a guide needs enough readers to be rising", () => {
  assert.deepEqual(rankTrending([["sharding", 3, 0]]), [{ slug: "sharding", rising: false }]);
});

test("the fallback only lists guides that exist, once each", () => {
  const list = trendingList([...TRENDING_FALLBACK, TRENDING_FALLBACK[0], "removed-guide"], 50);
  assert.equal(list.length, new Set(TRENDING_FALLBACK).size);
  assert.ok(list.every(({ slug }) => TRENDING_FALLBACK.includes(slug)));
});

test("search terms are cleaned before they are recorded", () => {
  assert.equal(searchTerm("  Kafka   EXACTLY once "), "kafka exactly once");
  assert.equal(searchTerm("mail me at someone@example.com please"), "mail me at please");
  assert.equal(searchTerm("order 98765432 status"), "order status");
  assert.equal(searchTerm("x".repeat(80)).length, 60);
  assert.equal(searchTerm(undefined), "");
});
