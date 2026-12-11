// Run from repository root: node --test app/tests/api-v1-alias.test.js
// Every /api/<path> route also answers as /api/v1/<path> through the same handler: the same status, headers and bytes, for a
// player and for the DM. POST /api/v1/action takes the sender from x-connection as /api/action does, /api/v1/events is the live
// channel, and v1's own /api/v1/game/... routes keep their names.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { apiFixture } = require("./api-test-kit.js");
const { dmConnection } = require("./server-test-kit.js");

// status, headers (all but Date, which moves with the clock) and body bytes
async function answer(f, p, headers) {
  const r = await f.get(p, headers);
  const h = Object.fromEntries([...r.headers].filter(([k]) => k !== "date"));
  return { status: r.status, headers: h, body: Buffer.from(await r.arrayBuffer()) };
}
async function same(f, p, headers = {}) {
  const old = await answer(f, "/api" + p, headers), v1 = await answer(f, "/api/v1" + p, headers);
  assert.equal(v1.status, old.status, p + ": status");
  assert.deepEqual(v1.headers, old.headers, p + ": headers");
  assert.ok(v1.body.equals(old.body), p + ": body");
  return old;
}

test("GET routes answer the same under /api/v1 for a player and for the DM", async t => {
  const f = await apiFixture(t, { rooms: ["00 Start", "01 Cellar"] });
  const dm = { "x-connection": await dmConnection(f.base) };
  const cat = JSON.parse((await same(f, "/catalog", dm)).body);
  const map = cat.maps[0].url;
  assert.ok(map, "the catalog has a map");
  const kinds = JSON.parse((await same(f, "/rules-catalog")).body).kinds;
  assert.ok(Array.isArray(kinds) && kinds.length, "the rules catalog has kinds");
  const kind = typeof kinds[0] === "string" ? kinds[0] : kinds[0].kind || kinds[0].id;

  // a player (no connection): open routes, and the DM-only ones refused alike
  for (const p of ["/version", "/guest-name", "/catalog", "/rules-catalog?kind=" + encodeURIComponent(kind), "/rules-catalog?kind=nope",
    "/rules-catalog/entry?id=nope", "/openapi.json", "/docs"]) await same(f, p);
  for (const p of ["/map-configuration?map=" + encodeURIComponent(map), "/map-setups/status", "/map-setups/export", "/hero-preview?map=" + encodeURIComponent(map)]) {
    const r = await same(f, p);
    assert.equal(r.status, 403, p + " refuses a player");
  }
  const ai = await same(f, "/local-ai/status");
  assert.equal(ai.status, 403);

  // the DM, by its connection
  for (const p of ["/catalog", "/map-configuration?map=" + encodeURIComponent(map), "/map-configuration?map=nope", "/map-setups/status",
    "/map-setups/export", "/hero-preview?map=" + encodeURIComponent(map)]) {
    const r = await same(f, p, dm);
    if (!p.includes("nope")) assert.equal(r.status, 200, p + " answers the DM");
  }
  // the DM's catalog is not the player's
  assert.ok("doors" in JSON.parse((await answer(f, "/api/v1/catalog", dm)).body));
  assert.ok(!("doors" in JSON.parse((await answer(f, "/api/v1/catalog")).body)));
});

test("v1's own game routes keep their names; there is no second alias", async t => {
  const f = await apiFixture(t);
  const dm = { "x-connection": await dmConnection(f.base) };
  const r = await f.get("/api/v1/game/state", dm);
  assert.equal(r.status, 200);
  assert.ok(Array.isArray((await r.json()).sheets));
  assert.equal((await f.get("/api/v1/game/backups", dm)).status, 200);
  const refused = await f.get("/api/v1/game/state");
  assert.equal(refused.status, 403);
  assert.equal((await refused.json()).error.code, "DM_REQUIRED");
  assert.equal((await f.get("/api/v1/v1/version")).status, 404);
  assert.equal((await f.get("/api/game/state", dm)).status, 404, "/api/v1/game is not an alias of /api/game");
});

test("POST /api/v1/action takes the sender from x-connection, and /api/v1/events is the live channel", async t => {
  const f = await apiFixture(t);
  const map = (await (await f.get("/api/catalog")).json()).maps[0].url;
  // a DM screen on the versioned stream name; its hello's connection id is what its requests send
  const dmScreen = await f.s.connect(f.base + "/api/v1/events?role=dm&name=" + encodeURIComponent("Test DM"), (res, done) => {
    let rest = "";
    res.setEncoding("utf8");
    res.on("data", chunk => {
      rest += chunk;
      for (let i; (i = rest.indexOf("\n\n")) >= 0; rest = rest.slice(i + 2)) {
        const line = rest.slice(0, i);
        if (line.startsWith("data: ")) { const m = JSON.parse(line.slice(6)); if (m.type === "hello") done(m); }
      }
    });
  });
  assert.equal(dmScreen.you.dm, true);
  const dm = { "x-connection": dmScreen.you.connection, "Content-Type": "application/json" };

  // a DM-only action: refused without the DM's connection, done with it
  let r = await f.post("/api/v1/action", { type: "grid", url: map, cols: 12 }, { "Content-Type": "application/json" });
  assert.equal(r.status, 403);
  assert.deepEqual((await r.json()).error.code, "DM_REQUIRED");
  r = await f.post("/api/v1/action", { type: "grid", url: map, cols: 12 }, dm);
  assert.equal(r.status, 204, await r.text());
  const game = await (await f.get("/api/v1/game/state", dm)).json();
  assert.ok(game.grid[map], "the grid was set through /api/v1/action");

  // a chat line from the DM's connection is the DM's, whatever the body says
  r = await f.post("/api/v1/action", { type: "chat", text: "said through v1", who: "Somebody Else" }, dm);
  assert.equal(r.status, 204);
  const line = (await (await f.get("/api/v1/game/state", dm)).json()).chat.find(e => e.text === "said through v1");
  assert.ok(line, "the chat line was kept");
  assert.equal(line.who, "Test DM");

  // the old name still works, and the refusals are the same JSON
  r = await f.post("/api/action", { type: "nope" }, dm);
  const old = { status: r.status, body: await r.text() };
  r = await f.post("/api/v1/action", { type: "nope" }, dm);
  assert.deepEqual({ status: r.status, body: await r.text() }, old);
  assert.equal(old.status, 400);
});

test("/api/v1/version reports the app version from package.json and says the API is v1", async t => {
  const version = require("../package.json").version;
  const f = await apiFixture(t, { env: { APP_VERSION: version, APP_BUILD: "abc1234" } });
  const v = JSON.parse((await same(f, "/version")).body);
  assert.equal(v.version, version);
  assert.equal(v.build, "abc1234");
  assert.equal(v.api, "1", "the v in /api/v1/ is the api field, not the app version");
});
