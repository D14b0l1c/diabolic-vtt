// Protected mode: the event stream (/api/events) and the files are checked on the server. No session, no stream; the role and
// name are the session's whatever the address asks for; a screen shows only its player's own hero; a connection id is no key
// for anybody else's session.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { MAP, until, game } = require("./auth-kit.js");

const AUTH_REQUIRED = JSON.stringify({ error: { code: "AUTH_REQUIRED", message: "Sign in to this game first." } });

test("no session, a made-up cookie or an ended one: the stream is refused 401 in JSON and never opened", async t => {
  const s = await game(t);
  assert.deepEqual(await s.refusedStream(null, "role=dm&name=DM"), [401, "application/json", AUTH_REQUIRED]);
  assert.deepEqual(await s.refusedStream("dvtt_session=" + "x".repeat(43), "role=player&name=Brin"), [401, "application/json", AUTH_REQUIRED]);
  const dm = await s.dmLogin();
  await s.req("/api/auth/logout", { cookie: dm, method: "POST" });
  assert.equal((await s.refusedStream(dm, ""))[0], 401);
  // the v1 alias is the same route, checked the same way
  assert.equal((await s.req("/api/v1/events"))[0], 401);
});

test("the role and name come from the session: a player asking to be the DM, with any key or name, is still that player", async t => {
  const s = await game(t);
  const dm = await s.dmLogin();
  const brin = await s.player(dm, "Brin");
  const screen = await s.screen(brin.cookie, "role=dm&name=DM&key=" + encodeURIComponent("lantern and key") + "&guest=1&device=d1");
  assert.deepEqual({ name: screen.hello.you.name, dm: screen.hello.you.dm }, { name: "Brin", dm: false });
  assert.ok(!("doors" in screen.hello.catalog), "a player's catalog");
  const dmScreen = await s.screen(dm, "role=player&name=Somebody");
  assert.deepEqual({ name: dmScreen.hello.you.name, dm: dmScreen.hello.you.dm }, { name: "DM", dm: true });
  assert.ok("doors" in dmScreen.hello.catalog, "the DM's catalog");
});

test("a screen shows its player's own hero only: another player's hero in the address is not taken, nor in a hero switch", async t => {
  const s = await game(t);
  const dm = await s.dmLogin();
  const brin = await s.player(dm, "Brin");
  await s.player(dm, "Rowan");
  assert.equal((await s.act(dm, { type: "sheet", owner: "Brin", sheet: s.sheet("hero-brin1", "Ash") }))[0], 204);
  assert.equal((await s.act(dm, { type: "sheet", owner: "Rowan", sheet: s.sheet("hero-rowan", "Oak") }))[0], 204);
  const watcher = await s.screen(dm);
  const playing = name => (s.users(watcher).find(u => u.name === name) || {}).playing;
  const other = await s.screen(brin.cookie, "hero=hero-rowan");
  await until("Brin is online", () => s.users(watcher).some(u => u.name === "Brin"));
  assert.equal(playing("Brin"), undefined, "Rowan's hero was not taken");
  const [status, body] = await s.act(brin.cookie, { type: "playing", id: "hero-rowan", connection: other.id }, other.id);
  assert.deepEqual([status, body.error.code], [403, "NOT_YOUR_CHARACTER"]);
  await s.screen(brin.cookie, "hero=hero-brin1");
  await until("Brin plays Ash", () => playing("Brin") === "hero-brin1");
});

test("a connection id is no key: another session's connection is nobody's, and does not make a player the DM", async t => {
  const s = await game(t);
  const dm = await s.dmLogin();
  const brin = await s.player(dm, "Brin");
  const dmScreen = await s.screen(dm);
  // Brin sends the DM's connection id with Brin's own cookie
  const [status, body] = await s.act(brin.cookie, { type: "campaignReset" }, dmScreen.id);
  assert.deepEqual([status, body.error.code], [403, "DM_REQUIRED"]);
  assert.equal((await s.req("/api/map-setups/status", { cookie: brin.cookie, headers: { "x-connection": dmScreen.id } }))[0], 403);
  // and a chat line is said under the session's name, whatever the body claims
  await s.act(brin.cookie, { type: "chat", text: "who am i", who: "DM", role: "dm" });
  await until("the line arrives", () => dmScreen.messages.some(m => m.type === "chat" && m.entry.text === "who am i"));
  assert.equal(dmScreen.messages.find(m => m.type === "chat" && m.entry.text === "who am i").entry.who, "Brin");
  // the DM's own connection with the DM's own cookie works
  assert.equal((await s.req("/api/map-setups/status", { cookie: dm, headers: { "x-connection": dmScreen.id } }))[0], 200);
  // the old x-role and x-name headers count for nothing here
  assert.equal((await s.req("/api/map-setups/status", { cookie: brin.cookie, headers: { "x-role": "dm", "x-name": "DM" } }))[0], 403);
});

test("files: the campaign pack and uploads need a session; the DM's secret notes are the DM's; the page itself is open", async t => {
  const s = await game(t);
  const dm = await s.dmLogin();
  const brin = await s.player(dm, "Brin");
  for (const p of ["/", "/app.js", "/style.css", "/api/health", "/api/version"]) assert.equal((await s.req(p))[0], 200, p);
  assert.equal((await s.req(MAP))[0], 401);
  assert.equal((await s.req(MAP, { cookie: brin.cookie }))[0], 200);
  assert.equal((await s.req("/content/Player%20Guide/Start.md", { cookie: brin.cookie }))[0], 200);
  // the campaign's notes are the DM's, wherever they are; rulebooks and monster profiles too
  for (const p of ["/content/Lairs/Crypt.md", "/books/rules.pdf", "/monster-profiles/x.json"]) assert.equal((await s.req(encodeURI(p), { cookie: brin.cookie }))[0], 403, p);
  assert.match((await s.req("/content/Lairs/Crypt.md", { cookie: dm }))[1], /crypt/i);
  // the sign-in records are never served, by any path
  for (const p of ["/auth.json", "/uploads/../auth.json", "/uploads/..%2fauth.json", "/map-uploads/%2e%2e/auth.json"])
    assert.ok(![200, 304].includes((await s.req(p, { cookie: dm }))[0]), p);
  const secret = await s.req("/content/DM%20Secrets/Plot.md", { cookie: brin.cookie });
  assert.equal(secret[0], 403); assert.ok(!String(secret[1]).includes("butler"));
  assert.match((await s.req("/content/DM%20Secrets/Plot.md", { cookie: dm }))[1], /butler/);
  assert.equal((await s.req("/api/catalog"))[0], 401);
  assert.equal((await s.req("/api/rules-catalog"))[0], 401);
});

test("an ended session closes its open screen, and a reconnect with it is refused", async t => {
  const s = await game(t);
  const dm = await s.dmLogin();
  const brin = await s.player(dm, "Brin");
  const screen = await s.screen(brin.cookie);
  await s.req("/api/auth/logout", { cookie: brin.cookie, method: "POST" });
  await until("the screen is told and closed", () => screen.ended && screen.messages.at(-1).type === "signedOut");
  assert.equal((await s.refusedStream(brin.cookie))[0], 401);
});
