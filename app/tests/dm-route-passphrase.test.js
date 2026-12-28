// A trusted table with DM_PASSPHRASE set: the DM's routes and the rules entries kept for the DM answer the DM's own connection
// or the passphrase, never a request that only names the DM. Without a passphrase, and in protected mode, all is as before.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { apiFixture } = require("./api-test-kit.js");
const AuthKit = require("./auth-kit.js");
const spec = require("../openapi.json");

const PASS = "lantern and key", NAMED = { "x-role": "dm", "x-name": "Test DM" };
const SECRET = "Clockwork Doom";
// what is off without a switch is switched on, so that its routes are asked too and not only missing
const EVERYTHING = { WORKSHOP: "1", MAP_BUILDER: "1" };
const table = async (t, passphrase = PASS) => {
  const f = await apiFixture(t, { env: { DM_PASSPHRASE: passphrase, AUTH_MODE: "", ...EVERYTHING } });
  f.dm = await f.screen("dm", "Test DM", passphrase ? "&key=" + encodeURIComponent(passphrase) : "");
  assert.equal(f.dm.hello.you.dm, true);
  f.player = await f.screen("player", "Player One");
  const r = await f.post("/api/action", { type: "customAdd", entry: { kind: "ability", name: SECRET, dmOnly: true } }, { "x-connection": f.dm.id });
  assert.equal(r.status, 204, await r.text());
  return f;
};
// every operation the API description marks as the DM's connection's, without an alternative that needs nothing
const DM_ROUTES = Object.entries(spec.paths).flatMap(([address, ops]) => Object.entries(ops)
  .filter(([, op]) => (op.security || []).length && op.security.every(s => "dmConnection" in s))
  .map(([method, op]) => ({ method: method.toUpperCase(), address: address.replace("{digest}", "0".repeat(64)).replace(/\{[^}]+\}/g, "none-such"), op })));
// Drawing rooms and the Workshop belong to a screen: only the DM's own open one is let in, and the passphrase in a header is no
// screen. The Workshop asks who is there before it asks who is the DM.
const ownScreen = route => /^\/api\/(map-projects|v1\/workshop)(\/|$)/.test(route.address);
const refusals = (route, joined) => route.address.startsWith("/api/v1/workshop/") && !joined ? "JOIN_REQUIRED" : "DM_REQUIRED";
const ask = (f, route, headers) => route.method === "GET" ? f.get(route.address, headers) : route.method === "POST" ? f.post(route.address, {}, headers)
  : fetch(f.base + route.address, { method: route.method, headers, body: "{}" });
const abilities = async (f, headers = {}, query = "&role=dm") => {
  const list = await (await f.get("/api/rules-catalog?kind=ability" + query, headers)).json();
  const kinds = await (await f.get("/api/rules-catalog?" + query.slice(1), headers)).json();
  return { names: list.options.map(o => o.name), count: kinds.kinds.find(k => k.kind === "ability").count, id: (list.options[0] || {}).id };
};

test("with a passphrase, naming the DM opens none of the DM's routes", { timeout: 120000 }, async t => {
  const f = await table(t);
  for (const a of ["/api/map-configuration", "/api/map-setups/status", "/api/map-manage", "/api/map-upload", "/api/v1/game/state", "/api/v1/game/backups", "/api/local-ai/status", "/api/creator"])
    assert.ok(DM_ROUTES.some(r => r.address === a), a + " is among the routes tried");
  assert.ok(DM_ROUTES.some(ownScreen), "the routes of a screen are tried too");
  for (const route of DM_ROUTES)
    for (const headers of [NAMED, { ...NAMED, "x-connection": f.player.id }, { ...NAMED, "x-connection": "no-such-connection" }]) {
      const r = await ask(f, route, headers);
      assert.equal(r.status, 403, route.method + " " + route.address);
      assert.equal((await r.json()).error.code, refusals(route, headers["x-connection"] === f.player.id));
    }
  assert.equal((await f.get("/api/map-setups/status", { ...NAMED, "x-dm-key": "wrong" })).status, 403);
  // key= in the address is the event stream's only
  assert.equal((await f.get("/api/map-setups/status?key=" + encodeURIComponent(PASS), NAMED)).status, 403);
  // the catalog answers everybody, as a player here
  assert.ok(!("doors" in await (await f.get("/api/catalog", NAMED)).json()));
});

test("with a passphrase, the DM's connection or the passphrase opens every DM route", { timeout: 120000 }, async t => {
  const f = await table(t);
  for (const headers of [{ "x-connection": f.dm.id }, { "x-dm-key": PASS }, { "x-connection": f.dm.id, "x-dm-key": "wrong" }])
    for (const route of DM_ROUTES) {
      const r = await ask(f, route, headers);
      if (ownScreen(route) && !headers["x-connection"]) { assert.equal(r.status, 403, route.method + " " + route.address); continue; }
      assert.notEqual(r.status, 403, route.method + " " + route.address + " " + await r.text());
    }
  for (const headers of [{ "x-connection": f.dm.id }, { "x-dm-key": PASS }])
    assert.ok("doors" in await (await f.get("/api/catalog", headers)).json());
});

test("with a passphrase, the rules entries kept for the DM are the DM's, in lists, counts and by id", async t => {
  const f = await table(t);
  let id;
  for (const headers of [{ "x-connection": f.dm.id }, { "x-dm-key": PASS }]) {
    const seen = await abilities(f, headers);
    assert.deepEqual([seen.names, seen.count], [[SECRET], 1]);
    id = seen.id;
    assert.equal((await (await f.get("/api/rules-catalog/entry?role=dm&id=" + encodeURIComponent(id), headers)).json()).name, SECRET);
  }
  assert.deepEqual((await abilities(f, { "x-connection": f.dm.id }, "&role=player")).names, [], "role=player still shows the DM the players' list");
  for (const headers of [{}, NAMED, { "x-connection": f.player.id }, { "x-dm-key": "wrong" }]) {
    const seen = await abilities(f, headers);
    assert.deepEqual([seen.names, seen.count], [[], 0]);
    const r = await f.get("/api/rules-catalog/entry?role=dm&id=" + encodeURIComponent(id), headers);
    assert.equal(r.status, 404);
    assert.ok(!(await r.text()).includes(SECRET));
  }
  assert.ok((await (await f.get("/api/rules-catalog?kind=weapon&role=dm")).json()).options.length, "the open entries are still everybody's");
});

test("wrong passphrases on the DM's routes and the rules catalog count toward the one limit", async t => {
  const f = await table(t);
  for (let i = 0; i < 20; i++) await (await f.get(i % 2 ? "/api/map-setups/status" : "/api/rules-catalog?role=dm", { "x-dm-key": "wrong" + i })).text();
  assert.equal((await f.get("/api/map-setups/status", { "x-dm-key": PASS })).status, 403, "even the right one waits");
  assert.deepEqual((await abilities(f, { "x-dm-key": PASS })).names, []);
  assert.equal((await f.get("/api/games", { "x-dm-key": PASS })).status, 429, "the dashboard shares the count");
  assert.equal((await f.get("/api/map-setups/status", { "x-connection": f.dm.id })).status, 200, "the DM's screen goes on");
});

test("a game with a DM key of its own asks the same, and its DM joins as before", { timeout: 120000 }, async t => {
  const f = await apiFixture(t, { env: { DM_PASSPHRASE: "", AUTH_MODE: "", ...EVERYTHING } });
  const made = await f.post("/api/games", { campaign: "mounted/diabolic-vtt" }), { game, dmKey } = await made.json();
  assert.equal(made.status, 201);
  assert.equal((await f.post("/api/games/" + game.id + "/resume", {}, { "x-game-key": dmKey })).status, 200);
  const dm = await f.screen("dm", "Test DM", "&gamekey=" + encodeURIComponent(dmKey)), player = await f.screen("player", "Player One", "&code=" + game.joinCode);
  assert.deepEqual([dm.hello.you.dm, player.hello.you.dm], [true, false]);
  const add = await f.post("/api/action", { type: "customAdd", entry: { kind: "ability", name: SECRET, dmOnly: true } }, { "x-connection": dm.id });
  assert.equal(add.status, 204, await add.text());
  for (const route of DM_ROUTES)
    for (const headers of [NAMED, { ...NAMED, "x-connection": player.id }, { ...NAMED, "x-game-key": "wrong" }, { ...NAMED, "x-game-key": game.joinCode }]) {
      const r = await ask(f, route, headers);
      assert.equal(r.status, 403, route.method + " " + route.address);
      assert.equal((await r.json()).error.code, refusals(route, headers["x-connection"] === player.id));
    }
  for (const headers of [{}, NAMED, { "x-connection": player.id }]) { const seen = await abilities(f, headers); assert.deepEqual([seen.names, seen.count], [[], 0]); }
  for (const headers of [{ "x-connection": dm.id }, { "x-game-key": dmKey }]) {
    assert.equal((await f.get("/api/map-setups/status", headers)).status, 200);
    assert.deepEqual((await abilities(f, headers)).names, [SECRET]);
  }
});

test("without a passphrase nothing changes", async t => {
  const f = await table(t, "");
  const old = await f.get("/api/map-setups/status", NAMED);
  assert.deepEqual([old.status, old.headers.get("deprecation")], [200, "true"]);
  assert.equal((await f.get("/api/map-setups/status", { "x-connection": f.dm.id })).status, 200);
  for (const headers of [{}, { "x-role": "dm", "x-name": "Nobody" }, { ...NAMED, "x-connection": f.player.id }, { "x-dm-key": "anything" }])
    assert.equal((await f.get("/api/map-setups/status", headers)).status, 403);
  const seen = await abilities(f);
  assert.deepEqual([seen.names, seen.count], [[SECRET], 1]);
  assert.deepEqual((await abilities(f, {}, "&role=player")).names, []);
});

test("protected mode: the session decides, and the passphrase in a header is no key", async t => {
  const s = await AuthKit.game(t), dm = await s.dmLogin(), brin = await s.player(dm, "Brin");
  assert.equal((await s.act(dm, { type: "customAdd", entry: { kind: "ability", name: SECRET, dmOnly: true } }))[0], 204);
  const get = (p, cookie, headers) => s.req(p, { cookie, headers });
  assert.equal((await get("/api/map-setups/status", dm))[0], 200);
  assert.equal((await get("/api/rules-catalog?kind=ability&role=dm", dm))[1].options.length, 1);
  for (const headers of [NAMED, { "x-dm-key": PASS }]) {
    assert.equal((await get("/api/map-setups/status", brin.cookie, headers))[0], 403);
    assert.equal((await get("/api/map-setups/status", undefined, headers))[0], 401);
    assert.deepEqual((await get("/api/rules-catalog?kind=ability&role=dm", brin.cookie, headers))[1].options, []);
  }
});
