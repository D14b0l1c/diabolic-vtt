// Protected mode (AUTH_MODE=protected): signing in and out, the session cookie, join codes, revocation, reconnecting after a
// restart, failed sign-in limits and cross-site requests. And trusted mode (the default) left exactly as it was.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const { PASS, MAP, until, game } = require("./auth-kit.js");

test("the DM signs in with the passphrase; the cookie is HttpOnly and SameSite=Strict; signing out ends the session", async t => {
  const s = await game(t);
  assert.deepEqual((await s.req("/api/auth/session"))[1], { mode: "protected", signedIn: false });
  const wrong = await s.login("dm", "lantern");
  assert.equal(wrong.status, 401); assert.equal(wrong.body.error.code, "BAD_CREDENTIALS"); assert.equal(wrong.cookie, null);
  const right = await s.login("dm", PASS);
  assert.equal(right.status, 200);
  assert.deepEqual({ role: right.body.role, name: right.body.name }, { role: "dm", name: "DM" });
  assert.ok(!("token" in right.body), "a browser never sees the token");
  assert.match(right.setCookie, /^dvtt_session=[A-Za-z0-9_-]{43}; Path=\/; HttpOnly; SameSite=Strict; Max-Age=\d+$/);
  const [, me] = await s.req("/api/auth/session", { cookie: right.cookie });
  assert.equal(me.signedIn, true); assert.equal(me.role, "dm"); assert.ok(me.expiresAt > Date.now());
  // a program may ask for a Bearer token instead
  const bearer = await s.login("dm", PASS); // a second, separate session
  const [, programmed] = await s.req("/api/auth/login", { method: "POST", body: { role: "dm", secret: PASS, bearer: true } });
  assert.match(programmed.token, /^[A-Za-z0-9_-]{43}$/);
  assert.equal((await s.req("/api/v1/game/state", { headers: { Authorization: "Bearer " + programmed.token } }))[0], 200);
  // signing out
  const [status, out, r] = await s.req("/api/auth/logout", { cookie: right.cookie, method: "POST" });
  assert.equal(status, 200); assert.deepEqual(out, { signedIn: false });
  assert.match(r.headers.get("set-cookie"), /Max-Age=0/);
  assert.equal((await s.req("/api/v1/game/state", { cookie: right.cookie }))[0], 401);
  assert.equal((await s.req("/api/v1/game/state", { cookie: bearer.cookie }))[0], 200, "only that session ended");
  // the passphrase is never in a file
  const files = fs.readdirSync(s.data).filter(f => f.endsWith(".json")).map(f => fs.readFileSync(require("node:path").join(s.data, f), "utf8")).join("\n");
  assert.ok(!files.includes(PASS));
});

test("a player signs in with the join code the DM made; resetting the code ends their sessions and closes their screens", async t => {
  const s = await game(t);
  const dm = await s.dmLogin();
  assert.equal((await s.req("/api/auth/players", { method: "POST", body: { action: "add", name: "Brin" } }))[0], 401, "nobody makes codes");
  const brin = await s.player(dm, "Brin");
  assert.equal((await s.req("/api/auth/players", { cookie: brin.cookie }))[0], 403, "a player does not list codes");
  const [, list] = await s.req("/api/auth/players", { cookie: dm });
  assert.deepEqual(list.players.map(p => [p.name, p.sessions]), [["Brin", 1]]);
  assert.ok(!JSON.stringify(list).includes(brin.code), "a code is shown once only");
  assert.equal((await s.req("/api/auth/players", { cookie: dm, method: "POST", body: { action: "add", name: "brin" } }))[0], 409);
  const screen = await s.screen(brin.cookie);
  assert.deepEqual(screen.hello.you.name, "Brin");
  const [, reset] = await s.req("/api/auth/players", { cookie: dm, method: "POST", body: { action: "reset", name: "Brin" } });
  assert.notEqual(reset.code, brin.code);
  await until("Brin's screen is told and closed", () => screen.ended && screen.messages.some(m => m.type === "signedOut"));
  assert.equal((await s.req("/api/catalog", { cookie: brin.cookie }))[0], 401);
  assert.equal((await s.login("player", brin.code, "Brin")).status, 401, "the old code is gone");
  assert.equal((await s.login("player", reset.code, "Brin")).status, 200);
  assert.deepEqual((await s.req("/api/auth/players", { cookie: dm, method: "POST", body: { action: "remove", name: "Brin" } }))[1], { name: "Brin", removed: true });
  assert.equal((await s.login("player", reset.code, "Brin")).status, 401);
});

test("the DM sees who is signed in and ends one session, a player's, or every other", async t => {
  const s = await game(t);
  const dm = await s.dmLogin();
  const brin = await s.player(dm, "Brin"), rowan = await s.player(dm, "Rowan");
  const brinScreen = await s.screen(brin.cookie), rowanScreen = await s.screen(rowan.cookie);
  const [, all] = await s.req("/api/auth/sessions", { cookie: dm });
  assert.deepEqual(all.sessions.map(x => x.name).sort(), ["Brin", "DM", "Rowan"]);
  assert.equal(all.sessions.find(x => x.current).role, "dm");
  assert.equal((await s.req("/api/auth/sessions", { cookie: brin.cookie }))[0], 403);
  const rowanSession = all.sessions.find(x => x.name === "Rowan").id;
  assert.deepEqual((await s.req("/api/auth/sessions", { cookie: dm, method: "POST", body: { action: "revoke", id: rowanSession } }))[1], { ended: 1 });
  await until("Rowan's screen is closed", () => rowanScreen.ended);
  assert.equal(brinScreen.ended, false);
  assert.deepEqual((await s.req("/api/auth/sessions", { cookie: dm, method: "POST", body: { action: "revokeOthers" } }))[1], { ended: 1 });
  await until("Brin's screen is closed", () => brinScreen.ended);
  assert.equal((await s.req("/api/auth/session", { cookie: dm }))[1].signedIn, true, "the DM's own session is kept");
});

test("sessions and codes outlive a restart (only hashes are saved, beside the game, never in it); a screen reconnects", async t => {
  const s = await game(t);
  const dm = await s.dmLogin();
  const brin = await s.player(dm, "Brin");
  await s.act(dm, { type: "chat", text: "before" });
  const auth = await until("the sign-in records are saved", () => fs.existsSync(s.authFile) && fs.readFileSync(s.authFile, "utf8"));
  const token = brin.cookie.split("=")[1];
  assert.ok(!auth.includes(token) && !auth.includes(brin.code) && !auth.includes(brin.code.replace(/-/g, "")), "no token or code in the file");
  const state = await until("the game is saved", () => fs.existsSync(s.stateFile) && fs.readFileSync(s.stateFile, "utf8"));
  assert.ok(!/tokenHash|dvtt_session|"salt"/.test(state), "nothing of sign-in is in the saved game");
  await s.stop(); await s.start();
  const again = await s.screen(brin.cookie);
  assert.equal(again.hello.you.name, "Brin", "the same cookie reconnects after the restart");
  assert.equal((await s.login("player", brin.code, "Brin")).status, 200);
});

test("failed sign-ins wait: 429 with Retry-After after five for one account", async t => {
  const s = await game(t);
  const dm = await s.dmLogin();
  const brin = await s.player(dm, "Brin");
  for (let i = 0; i < 5; i++) assert.equal((await s.login("player", "WRONG-CODE-" + i, "Brin")).status, 401);
  const [status, body, r] = await s.req("/api/auth/login", { method: "POST", body: { role: "player", name: "Brin", secret: brin.code } });
  assert.equal(status, 429); assert.equal(body.error.code, "RATE_LIMITED");
  assert.ok(Number(r.headers.get("retry-after")) > 0);
  assert.equal((await s.login("dm", PASS)).status, 200, "the DM's account is another account");
  assert.equal((await s.req("/api/auth/login", { method: "POST", body: "not json" }))[0], 400);
});

test("a request that changes something from another site is refused; the same from the game's page is not", async t => {
  const s = await game(t);
  const dm = await s.dmLogin();
  const [status, body] = await s.act(dm, { type: "chat", text: "hi" }, undefined);
  assert.equal(status, 204, JSON.stringify(body));
  const cross = await s.req("/api/action", { cookie: dm, method: "POST", body: { type: "chat", text: "evil" }, headers: { Origin: "http://elsewhere.example" } });
  assert.deepEqual([cross[0], cross[1].error.code], [403, "CROSS_SITE"]);
  const fetchSite = await s.req("/api/action", { cookie: dm, method: "POST", body: { type: "chat", text: "evil" }, headers: { "Sec-Fetch-Site": "cross-site" } });
  assert.equal(fetchSite[0], 403);
  const same = await s.req("/api/action", { cookie: dm, method: "POST", body: { type: "chat", text: "ok" }, headers: { Origin: s.base } });
  assert.equal(same[0], 204);
});

test("trusted mode (no AUTH_MODE): no sign-in, nothing saved for it, the page and the DM's routes work as before", async t => {
  const s = await game(t, { mode: "trusted" });
  assert.deepEqual((await s.req("/api/auth/session"))[1], { mode: "trusted", signedIn: false });
  const [status, body] = await s.req("/api/auth/login", { method: "POST", body: { role: "dm", secret: PASS } });
  assert.deepEqual([status, body.error.code], [404, "AUTH_OFF"]);
  assert.equal((await s.req("/api/catalog"))[0], 200);
  assert.equal((await s.req(MAP))[0], 200, "the start room's map is everybody's");
  assert.equal((await s.req("/content/DM%20Secrets/Plot.md"))[0], 404, "the DM's files need the DM's pass, in trusted mode too");
  const dm = await s.screen(null, "role=dm&name=Test%20DM");
  assert.equal(dm.hello.you.dm, true, "asking to be the DM is enough, as before");
  const pass = String(dm.res.headers["set-cookie"] || "").split(";")[0];
  assert.match((await s.req("/content/DM%20Secrets/Plot.md", { cookie: pass }))[1], /butler/, "the DM's screen holds the pass");
  assert.equal((await s.req("/api/v1/game/state", { headers: { "x-connection": dm.id } }))[0], 200);
  assert.equal(fs.existsSync(s.authFile), false);
});

test("protected mode will not start without a DM passphrase of 8 characters, or with a mistyped mode", async t => {
  const { spawnSync } = require("node:child_process");
  const path = require("node:path"), os = require("node:os");
  const data = fs.mkdtempSync(path.join(os.tmpdir(), "vtt-auth-start-"));
  t.after(() => fs.rmSync(data, { recursive: true, force: true }));
  const run = env => spawnSync(process.execPath, [path.join(__dirname, "../server.js")], { env: { ...process.env, PORT: "0", DATA_DIR: data, CONTENT_DIR: data, DM_PASSPHRASE: "", ...env }, encoding: "utf8", timeout: 20000 });
  const short = run({ AUTH_MODE: "protected", DM_PASSPHRASE: "short" });
  assert.equal(short.status, 1); assert.match(short.stderr, /needs DM_PASSPHRASE/);
  const typo = run({ AUTH_MODE: "protect" });
  assert.equal(typo.status, 1); assert.match(typo.stderr, /AUTH_MODE must be/);
});

test("the DM's Sign-ins panel: makes, resets and removes codes and ends sessions through the sign-in routes", async () => {
  const SignIns = require("../client/sign-ins.js");
  const calls = [], answers = { "/api/auth/players": { players: [{ name: "Brin", sessions: 1 }] }, "/api/auth/sessions": { sessions: [{ id: "s1", name: "Brin", role: "player" }] } };
  let confirmIt = true, renders = 0;
  const host = { render: () => { renders++; }, confirm: () => confirmIt,
    fetch: async (url, o = {}) => { const body = o.body ? JSON.parse(o.body) : undefined; calls.push([url, body]);
      if (body && body.name === "Taken") return { ok: false, status: 409, json: async () => ({ error: { code: "NAME_TAKEN", message: "There is already a player with that name." } }) };
      return { ok: true, json: async () => (body && body.action === "add" ? { name: body.name, code: "ABCD-EFGH-JKMN" } : body && body.action === "revokeOthers" ? { ended: 2 } : answers[url] || {}) }; } };
  const c = SignIns.controller(host);
  assert.equal(await c.refresh(), true);
  assert.deepEqual(c.players().map(p => p.name), ["Brin"]);
  await c.add("Rowan");
  assert.deepEqual(c.code(), { name: "Rowan", code: "ABCD-EFGH-JKMN" }, "the new code is shown");
  c.hideCode(); assert.equal(c.code(), null);
  assert.equal(await c.add("Taken"), false);
  assert.equal(c.message(), "There is already a player with that name.");
  confirmIt = false; assert.equal(await c.reset("Brin"), false); assert.equal(await c.remove("Brin"), false);
  assert.ok(!calls.some(([, b]) => b && (b.action === "reset" || b.action === "remove")), "nothing is done without the DM's yes");
  confirmIt = true; await c.remove("Brin"); await c.end("s1"); await c.endOthers();
  assert.equal(c.message(), "Signed out 2.");
  assert.deepEqual(calls.filter(([, b]) => b).map(([u, b]) => u + " " + b.action), ["/api/auth/players add", "/api/auth/players add", "/api/auth/players remove", "/api/auth/sessions revoke", "/api/auth/sessions revokeOthers"]);
  assert.ok(renders > 0);
});
