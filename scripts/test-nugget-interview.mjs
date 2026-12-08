import assert from "node:assert/strict";
import { mkdtemp } from "node:fs/promises";
import os from "node:os";
import path from "node:path";

const dataDir = await mkdtemp(path.join(os.tmpdir(), "nugget-interview-"));
Object.assign(process.env, {
  PGLITE_DIR: dataDir,
  AI_PROVIDER: "fake",
  INTERVIEWER_VERSION: "v3",
  DEV_TOOLS: "true",
  ADMIN_EMAILS: "admin@example.com",
  GOOGLE_CLIENT_ID: " ",
  GOOGLE_CLIENT_SECRET: " ",
  TURNSTILE_SITE_KEY: " ",
  TURNSTILE_SECRET_KEY: " ",
});
for (const key of ["DATABASE_URL", "NODE_ENV", "VERCEL"]) delete process.env[key];

const { createApp } = await import("../server/app.js");
const { close } = await import("../server/db.js");

const app = await createApp({ serveFrontend: false });
const server = app.listen(0);
const base = `http://localhost:${server.address().port}`;

let cookie = "";
async function call(method, url, body) {
  const response = await fetch(`${base}${url}`, {
    method,
    headers: {
      ...(body === undefined ? {} : { "Content-Type": "application/json" }),
      ...(cookie ? { Cookie: cookie } : {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const setCookies = typeof response.headers.getSetCookie === "function" ? response.headers.getSetCookie() : [];
  const sessionCookie = setCookies.find((value) => /^(?:__Host-)?dr_session=/.test(value));
  if (sessionCookie) cookie = sessionCookie.split(";")[0];
  const text = await response.text();
  let parsed;
  try { parsed = JSON.parse(text); } catch { parsed = text; }
  return { status: response.status, body: parsed };
}

try {
  const requested = await call("POST", "/api/v1/auth/request-code", { email: "nugget@test.local", turnstileToken: "XXXX.DUMMY.TOKEN.XXXX" });
  const verify = await call("POST", "/api/v1/auth/verify-code", { email: "nugget@test.local", code: requested.body.devCode });
  console.log("verify", verify.status, verify.body?.error?.message || verify.body?.user?.email);
  if (verify.status !== 200) {
    console.log("full verify body", verify.body);
    process.exit(1);
  }

  const start = await call("POST", "/api/v1/sessions", { pick: "random_nugget" });
  console.log("start", start.status, start.body?.error?.message || start.body?.session?.id);
  assert.equal(start.status, 201);
  const sessionId = start.body.session.id;

  const interview = await call("GET", `/api/v1/sessions/${sessionId}/interview`);
  console.log("interview", interview.status, interview.body?.error?.message || { access: interview.body?.access, turns: interview.body?.turns?.length });
  if (interview.status !== 200) {
    console.log("interview body", interview.body);
    process.exit(1);
  }
  assert.equal(interview.body.access, "full");
  assert.ok(interview.body.turns.length >= 1);

  // The ladder: one question's drills share one design and climb from easy to hard.
  const parents = await call("GET", "/api/v1/nuggets/parents");
  assert.equal(parents.status, 200);
  const shortener = parents.body.parents.find((parent) => parent.id === "url-shortener");
  assert.ok(shortener.nuggetCount >= 5 && shortener.nuggetCount <= 6, "5–6 drills");
  assert.ok(shortener.mix.easy >= 1 && shortener.mix.medium >= 2 && shortener.mix.hard >= 1, `mix ${JSON.stringify(shortener.mix)}`);

  const list = await call("GET", "/api/v1/nuggets?parent=url-shortener&limit=10");
  const ladder = list.body.items;
  assert.deepEqual(ladder.map((item) => item.level), ladder.map((_, index) => index + 1));
  assert.equal(ladder[0].difficulty, "easy");
  assert.equal(ladder.at(-1).difficulty, "hard");

  const first = await call("POST", "/api/v1/sessions", { nuggetId: ladder[0].id });
  assert.equal(first.status, 201);
  assert.equal(first.body.session.nugget.level, 1);
  assert.equal(first.body.session.nugget.difficulty, "easy");
  assert.equal(first.body.session.nugget.next.id, ladder[1].id, "level 1 points at level 2");
  const last = await call("POST", "/api/v1/sessions", { nuggetId: ladder.at(-1).id });
  assert.equal(last.body.session.nugget.next, null, "top level has no next");
  const firstIds = first.body.session.diagram.nodes.map((node) => node.id).sort();
  assert.deepEqual(last.body.session.diagram.nodes.map((node) => node.id).sort(), firstIds, "same design on every level");
  for (const id of first.body.session.nugget.incident.nodeIds) assert.ok(firstIds.includes(id), `incident node ${id} is on the design`);

  const hard = await call("POST", "/api/v1/sessions", { parentPromptId: "url-shortener", pick: "random_nugget", difficulty: "hard" });
  assert.equal(hard.body.session.nugget.difficulty, "hard");

  const retired = await call("POST", "/api/v1/sessions", { nuggetId: "url-shortener/cache-stampede" });
  assert.equal(retired.status, 404, "retired drills cannot be started");
  const badDifficulty = await call("POST", "/api/v1/sessions", { pick: "random_nugget", difficulty: "extreme" });
  assert.equal(badDifficulty.status, 400);
  console.log("ok");
} finally {
  server.close();
  await close();
}
