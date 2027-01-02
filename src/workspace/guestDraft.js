// A design made before signing in (issue #147). Visitors can draw on a free round
// without an account; the canvas is kept in this browser, one draft per round. After
// sign-in the workspace copies the draft into the learner's real session and removes
// it only once the server has saved it, so a failed save loses nothing.
//
// Stored as { version, promptId, diagram, updatedAt } under designrounds:guest-canvas:<id>.

const PREFIX = "designrounds:guest-canvas:";
const FORMAT = 1;
// The server refuses diagrams past its own limits; this only keeps a broken or
// hostile value from filling storage or the canvas.
const MAX_BYTES = 900_000;

const keyFor = (promptId) => `${PREFIX}${promptId}`;

function storage(store) {
  if (store) return store;
  try { return typeof window === "undefined" ? null : window.localStorage; } catch { return null; }
}

const hasContent = (diagram) => Array.isArray(diagram?.nodes) && diagram.nodes.length > 0;

export function readGuestDraft(promptId, store) {
  const local = storage(store);
  if (!local || !promptId) return null;
  try {
    const raw = local.getItem(keyFor(promptId));
    if (!raw || raw.length > MAX_BYTES) return null;
    const value = JSON.parse(raw);
    if (value?.version !== FORMAT || value.promptId !== promptId || !hasContent(value.diagram)) return null;
    if (!Array.isArray(value.diagram.edges)) value.diagram.edges = [];
    return { diagram: value.diagram, updatedAt: typeof value.updatedAt === "string" ? value.updatedAt : "" };
  } catch {
    return null;
  }
}

// Returns false when the browser won't store it (private mode, full storage), so the
// canvas can warn that the design isn't being kept.
export function writeGuestDraft(promptId, diagram, store) {
  const local = storage(store);
  if (!local || !promptId) return false;
  try {
    if (!hasContent(diagram)) {
      local.removeItem(keyFor(promptId));
      return true;
    }
    const raw = JSON.stringify({ version: FORMAT, promptId, diagram, updatedAt: new Date().toISOString() });
    if (raw.length > MAX_BYTES) return false;
    local.setItem(keyFor(promptId), raw);
    return true;
  } catch {
    return false;
  }
}

export function clearGuestDraft(promptId, store) {
  const local = storage(store);
  if (!local || !promptId) return;
  try { local.removeItem(keyFor(promptId)); } catch { /* nothing to clear */ }
}

// Whether a server diagram still matches a draft that was copied into it. Used to drop
// the local copy only once the account has it.
export function sameDiagram(a, b) {
  return JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
}
