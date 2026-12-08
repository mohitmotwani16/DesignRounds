import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { designProblems, ladderProblems } from "./schema.js";

const drill = (level, difficulty, minutes, nodeIds = [`n${level}`]) => ({ id: `q/d${level}`, level, difficulty, minutes, incident: { nodeIds, edgeIds: [] } });
const good = [drill(1, "easy", 2), drill(2, "easy", 3), drill(3, "medium", 3), drill(4, "medium", 4), drill(5, "hard", 4), drill(6, "hard", 5)];

describe("ladder rules", () => {
  it("accepts 2 easy, 2 medium, 2 hard and 1 easy, 3 medium, 1 hard", () => {
    assert.deepEqual(ladderProblems(good), []);
    assert.deepEqual(ladderProblems([drill(1, "easy", 2), drill(2, "medium", 3), drill(3, "medium", 3), drill(4, "medium", 4), drill(5, "hard", 5)]), []);
  });

  it("rejects too few or too many drills", () => {
    assert.match(ladderProblems(good.slice(0, 4)).join(), /needs 5–6/);
    assert.match(ladderProblems([...good, drill(7, "hard", 5)]).join(), /needs 5–6/);
  });

  it("rejects a mix outside 1–2 easy, 2–3 medium, 1–2 hard", () => {
    const noHard = [drill(1, "easy", 2), drill(2, "easy", 2), drill(3, "medium", 3), drill(4, "medium", 3), drill(5, "medium", 4)];
    assert.match(ladderProblems(noHard).join(), /0 hard/);
  });

  it("rejects a ladder that is not ordered easy to hard", () => {
    const swapped = [good[0], good[4], good[2], good[3], good[1], good[5]].map((entry, index) => ({ ...entry, level: index + 1 }));
    assert.match(ladderProblems(swapped).join(), /order the ladder/);
  });

  it("rejects levels out of order and minutes that do not fit the difficulty", () => {
    assert.match(ladderProblems([{ ...good[0], level: 2 }, ...good.slice(1)]).join(), /levels run/);
    assert.match(ladderProblems([{ ...good[0], minutes: 5 }, ...good.slice(1)]).join(), /2–3 minutes/);
  });

  it("rejects two drills that break exactly the same components", () => {
    const twins = good.map((entry, index) => (index === 1 ? { ...entry, incident: { nodeIds: ["n1"], edgeIds: [] } } : entry));
    assert.match(ladderProblems(twins).join(), /same components/);
  });
});

describe("shared design rules", () => {
  const node = (id, x, y) => ({ id, type: "systemNode", position: { x, y }, data: { kind: "service", label: id } });
  const nodes = Array.from({ length: 8 }, (_, index) => node(`n${index}`, 40 + index * 250, 40));
  const edges = nodes.slice(1).map((entry, index) => ({ id: `e${index}`, source: nodes[index].id, target: entry.id }));

  it("accepts a connected design without overlaps", () => {
    assert.deepEqual(designProblems({ nodes, edges }), []);
  });

  it("flags overlapping boxes, loose components and too small a design", () => {
    assert.match(designProblems({ nodes: [...nodes.slice(0, 7), node("n7", 60, 50)], edges }).join(), /overlap/);
    assert.match(designProblems({ nodes, edges: edges.slice(1) }).join(), /no connection: n0/);
    assert.match(designProblems({ nodes: nodes.slice(0, 5), edges: edges.slice(0, 4) }).join(), /needs 8–18/);
  });
});
