// Run from repository root: node --test app/tests/workshop-routes.test.js
// The Workshop's address (engine/workshop.js, docs/workshop.md): with WORKSHOP=1 it answers under /api/v1/workshop/ and no other
// spelling, to an open screen or a signed-in session of the running game. What stays the same while it is off is in
// workshop-baseline.test.js, which runs without the switch.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const Workshop = require("../engine/workshop.js");
const { game } = require("./auth-kit.js");

const AT = "/api/v1/workshop/capabilities";
const on = (t, mode) => game(t, { mode, env: { WORKSHOP: "1" } });
const code = body => body && body.error && body.error.code;
const answer = (role, id = "main") => ({ version: 1, role, game: id, operations: role === "dm" ? ["capabilities", "imports"] : ["capabilities"], kinds: ["item", "spell", "weapon", "armor", "magic-item", "feat", "background", "race", "ability", "subclass", "class", "effect", "condition", "npc", "monster", "poison", "disease", "trap", "madness", "mechanic", "lore"], formats: ["homebrew-json", "csv", "rooms-zip", "bundle-zip"] });

test("the prefix is the Workshop's exactly", () => {
  for (const p of ["/api/v1/workshop", "/api/v1/workshop/", "/api/v1/workshop/capabilities"]) assert.equal(Workshop.owns(p), true, p);
  for (const p of ["/api/workshop", "/api/v1/workshopping", "/api/v1/Workshop", "/api/v1/v1/workshop", "/api/v1/game/workshop", "/workshop", ""]) assert.equal(Workshop.owns(p), false, p);
});

test("trusted: an open screen is told what the Workshop can do, as the role its connection has", async t => {
  const s = await on(t, "trusted"), dm = await s.screen(null, "role=dm&name=DM"), player = await s.screen(null, "role=player&name=Ann");
  const ask = (headers, o) => s.req(AT, { headers, ...o });
  assert.deepEqual((await ask({ "x-connection": dm.id })).slice(0, 2), [200, answer("dm")]);
  // the role is the connection's, whatever the request claims
  assert.deepEqual((await s.req(AT + "?role=dm", { headers: { "x-connection": player.id, "x-role": "dm", "x-name": "DM" } })).slice(0, 2), [200, answer("player")]);
  for (const headers of [{}, { "x-connection": "nobody" }, { "x-role": "dm", "x-name": "DM" }]) {
    const [status, body] = await ask(headers);
    assert.deepEqual([status, code(body)], [403, "JOIN_REQUIRED"], JSON.stringify(headers));
  }
  const [status, body, r] = await ask({ "x-connection": dm.id }, { method: "POST", body: {} });
  assert.deepEqual([status, code(body), r.headers.get("allow")], [405, "METHOD_NOT_ALLOWED", "GET"]);
});

test("every Workshop answer has a request id of its own, made by the server; other routes have none", async t => {
  const s = await on(t, "trusted"), dm = await s.screen(null, "role=dm&name=DM"), ids = [];
  for (const [p, headers] of [[AT, { "x-connection": dm.id, "x-request-id": "mine" }], [AT, {}], ["/api/v1/workshop/nothing", { "x-connection": dm.id }]]) ids.push((await s.req(p, { headers }))[2].headers.get("x-request-id"));
  for (const id of ids) assert.match(id, /^[0-9a-f-]{36}$/);
  assert.equal(new Set(ids).size, 3);
  assert.equal((await s.req("/api/version"))[2].headers.get("x-request-id"), null);
});

for (const mode of ["trusted", "protected"]) test(mode + ": switched on, no other spelling reaches it and the other v1 names answer as before", async t => {
  const s = await on(t, mode), cookie = mode === "protected" ? await s.dmLogin() : undefined, dm = await s.screen(cookie, "role=dm&name=DM");
  const ask = p => s.req(p, { cookie, headers: { "x-connection": dm.id } });
  assert.equal((await ask(AT))[0], 200);
  for (const p of ["/api/workshop", "/api/workshop/capabilities", "/api/v1/v1/workshop/capabilities", "/api/v1/workshopping", "/api/v1/workshop", "/api/v1/workshop/", "/api/v1/workshop//capabilities", "/api/v1/workshop/capabilities/x", "/api/v1/Workshop/capabilities"]) {
    const [status, body] = await ask(p);
    assert.deepEqual([status, code(body)], [404, "NOT_FOUND"], p);
  }
  for (const p of ["/rules-catalog", "/rules-catalog?kind=item", "/catalog"]) assert.deepEqual((await ask("/api/v1" + p)).slice(0, 2), (await ask("/api" + p)).slice(0, 2), p);
});

test("protected: the session decides; a player may ask what it can do and nothing else, and a connection of another session is no help", async t => {
  const s = await on(t, "protected"), dm = await s.dmLogin(), { cookie: ann } = await s.player(dm, "Ann"), screen = await s.screen(dm, "");
  assert.deepEqual((await s.req(AT, { cookie: dm })).slice(0, 2), [200, answer("dm")], "a program with a session needs no screen");
  assert.deepEqual((await s.req(AT, { cookie: ann })).slice(0, 2), [200, answer("player")]);
  const nobody = await s.req(AT);
  assert.deepEqual([nobody[0], code(nobody[1])], [401, "AUTH_REQUIRED"]);
  assert.match(nobody[2].headers.get("x-request-id"), /^[0-9a-f-]{36}$/, "a refusal by the gate has its id too");
  const borrowed = await s.req(AT, { cookie: ann, headers: { "x-connection": screen.id } });
  assert.deepEqual([borrowed[0], code(borrowed[1])], [403, "JOIN_REQUIRED"]);
  const other = await s.req("/api/v1/workshop/anything", { cookie: ann });
  assert.deepEqual([other[0], code(other[1])], [403, "DM_REQUIRED"]);
});

for (const mode of ["trusted", "protected"]) test(mode + ": after a change of game the old screen is refused and the new one is told the new game", async t => {
  const s = await on(t, mode), cookie = mode === "protected" ? await s.dmLogin() : undefined, old = await s.screen(cookie, "role=dm&name=DM");
  const [, [campaign]] = await s.req("/api/library/campaigns", { cookie });
  const [status, made] = await s.req("/api/games", { cookie, method: "POST", body: { campaign: campaign.ref } });
  assert.equal(status, 201, JSON.stringify(made));
  const stale = await s.req(AT, { cookie, headers: { "x-connection": old.id } });
  assert.deepEqual([stale[0], code(stale[1])], [409, "STALE_CONNECTION"]);
  const now = await s.screen(cookie, "role=dm&name=DM" + (made.dmKey ? "&gamekey=" + encodeURIComponent(made.dmKey) : ""));
  assert.deepEqual((await s.req(AT, { cookie, headers: { "x-connection": now.id } })).slice(0, 2), [200, answer("dm", made.game.id)]);
});

test("asking writes no file, and only the value 1 switches it on", async t => {
  const s = await on(t, "trusted"), dm = await s.screen(null, "role=dm&name=DM"), list = () => fs.readdirSync(s.data, { recursive: true }).sort();
  const before = list();
  assert.equal((await s.req(AT, { headers: { "x-connection": dm.id } }))[0], 200);
  assert.deepEqual(list(), before);
  const off = await game(t, { mode: "trusted", env: { WORKSHOP: "0" } }), screen = await off.screen(null, "role=dm&name=DM");
  const [status, body, r] = await off.req(AT, { headers: { "x-connection": screen.id } });
  assert.deepEqual([status, code(body), r.headers.get("x-request-id")], [404, "NOT_FOUND", null]);
});
