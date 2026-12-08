import catalog from "./nuggets.json";

// Every current drill, in ladder order (level 1 = easiest) within each question.
export const nuggets = catalog;

export const DIFFICULTIES = [
  { id: "easy", label: "Easy", rank: 1 },
  { id: "medium", label: "Medium", rank: 2 },
  { id: "hard", label: "Hard", rank: 3 },
];

export function difficultyMeta(id) {
  return DIFFICULTIES.find((entry) => entry.id === id) ?? null;
}

export function validDifficulty(id) {
  return DIFFICULTIES.some((entry) => entry.id === id) ? id : "";
}

export function nuggetById(id) {
  return nuggets.find((entry) => entry.id === id) ?? null;
}

export function nuggetsForParent(parentPromptId) {
  return nuggets
    .filter((entry) => entry.parentPromptId === parentPromptId)
    .sort((a, b) => (a.level ?? 0) - (b.level ?? 0));
}

export function nuggetCountFor(parentPromptId) {
  return nuggetsForParent(parentPromptId).length;
}

let designs;

/**
 * A question's shared design, { summary, components, diagram }, or null. The file is only
 * fetched when a question page first needs it.
 */
export function loadNuggetDesign(promptId) {
  designs ??= import("./nugget-designs.json").then((module) => module.default);
  return designs.then((all) => all[promptId] ?? null);
}

/** How many drills of each difficulty a list holds: { easy, medium, hard }. */
export function difficultyMix(items) {
  return Object.fromEntries(DIFFICULTIES.map(({ id }) => [id, items.filter((item) => item.difficulty === id).length]));
}
