import assert from "node:assert/strict";
import { test } from "node:test";
import { clearGuestDraft, readGuestDraft, sameDiagram, writeGuestDraft } from "./guestDraft.js";

function memoryStorage({ failWrites = false } = {}) {
  const items = new Map();
  return {
    getItem: (key) => (items.has(key) ? items.get(key) : null),
    setItem: (key, value) => {
      if (failWrites) throw new Error("QuotaExceededError");
      items.set(key, String(value));
    },
    removeItem: (key) => items.delete(key),
    items,
  };
}

const diagram = {
  nodes: [{ id: "n1", type: "systemNode", position: { x: 0, y: 0 }, data: { kind: "service", label: "API" } }],
  edges: [],
};

test("a draft is kept per round and survives a reload", () => {
  const store = memoryStorage();
  assert.equal(writeGuestDraft("url-shortener", diagram, store), true);
  assert.deepEqual(readGuestDraft("url-shortener", store).diagram, diagram);
  assert.equal(readGuestDraft("chat-app", store), null, "other rounds have their own draft");
});

test("an empty canvas removes the draft, and clearing removes it", () => {
  const store = memoryStorage();
  writeGuestDraft("url-shortener", diagram, store);
  writeGuestDraft("url-shortener", { nodes: [], edges: [] }, store);
  assert.equal(readGuestDraft("url-shortener", store), null);
  writeGuestDraft("url-shortener", diagram, store);
  clearGuestDraft("url-shortener", store);
  assert.equal(readGuestDraft("url-shortener", store), null);
});

test("blocked storage reports failure instead of throwing", () => {
  assert.equal(writeGuestDraft("url-shortener", diagram, memoryStorage({ failWrites: true })), false);
});

test("a broken or mismatched stored value is ignored", () => {
  const store = memoryStorage();
  store.setItem("designrounds:guest-canvas:url-shortener", "{not json");
  assert.equal(readGuestDraft("url-shortener", store), null);
  store.setItem("designrounds:guest-canvas:url-shortener", JSON.stringify({ version: 1, promptId: "other", diagram }));
  assert.equal(readGuestDraft("url-shortener", store), null);
  store.setItem("designrounds:guest-canvas:url-shortener", JSON.stringify({ version: 1, promptId: "url-shortener", diagram: { nodes: "x" } }));
  assert.equal(readGuestDraft("url-shortener", store), null);
});

test("sameDiagram compares stored designs", () => {
  assert.equal(sameDiagram(diagram, JSON.parse(JSON.stringify(diagram))), true);
  assert.equal(sameDiagram(diagram, { nodes: [], edges: [] }), false);
});
