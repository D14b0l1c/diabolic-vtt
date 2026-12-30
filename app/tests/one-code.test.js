// Run from repository root: node --test app/tests/one-code.test.js
// ONE_CODE=1 (docs/dm-dashboard.md, One code for everybody): a game's join code lets its players and its DM in, and one browser
// is the DM at a time. Without the setting nothing changes: a join code is never a DM key, and two DM screens may be connected.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { apiFixture, until } = require("./api-test-kit.js");

const J = { "content-type": "application/json" };
// a request from one browser (device), with the codes or keys it holds: [status, answer]
const caller = f => async (p, body, keys = [], device = "", headers = {}) => {
  const h = { ...J, ...(keys.length ? { "x-game-key": keys.join(",") } : {}), ...(device ? { "x-device": device } : {}), ...headers };
  const r = body === undefined ? await f.get(p, h) : await f.post(p, body, h);
  return [r.status, await r.json().catch(() => null)];
};
const code = ([status, out]) => [status, out && out.error && out.error.code];
// a screen that may be refused: the first message it is sent
const tries = (f, role, name, query) => f.s.connect(f.s.base + "/api/events?role=" + role + "&name=" + name + query, (res, done) => {
  let rest = ""; res.setEncoding("utf8");
  res.on("data", b => { rest += b; const i = rest.indexOf("\n\n"); if (i >= 0) { const m = JSON.parse(rest.slice(0, i).slice(6)); done({ ...m, res }); } });
});
async function fixture(t, env) {
  const f = await apiFixture(t, { env }), ask = caller(f);
  const [status, out] = await ask("/api/games", { campaign: "mounted/diabolic-vtt", name: "Friday group" }, [], "browser-a");
  assert.equal(status, 201, JSON.stringify(out));
  return { f, ask, game: out.game, key: out.dmKey };
}
const dmWith = (c, device) => "&gamekey=" + c + "&device=" + device;

test("one code lets a player and the DM in; a wrong one lets nobody in; the DM key still works", async t => {
  const { f, ask, game, key } = await fixture(t, { ONE_CODE: "1" });
  assert.equal((await ask("/api/games/running"))[1].oneCode, true);
  assert.equal((await tries(f, "player", "Mia", "&code=" + game.joinCode)).type, "hello");
  const wrong = await tries(f, "dm", "Ben", dmWith("ZZZZZ2", "browser-a")); assert.deepEqual([wrong.type, wrong.code], ["refused", "DM_KEY"]);
  const none = await tries(f, "dm", "Ben", "&device=browser-a"); assert.equal(none.code, "DM_KEY", "no code, no DM");
  const dm = await tries(f, "dm", "Ben", dmWith(game.joinCode.toLowerCase(), "browser-a")); assert.equal(dm.type, "hello"); assert.equal(dm.you.dm, true);
  assert.equal((await tries(f, "dm", "Ben", dmWith(key, "browser-a"))).you.dm, true, "the same browser may have a second DM screen");
  assert.equal((await ask("/api/games/" + game.id, undefined, [game.joinCode], "browser-a"))[0], 200);
});

test("one DM at a time: another browser is told who it is and changes nothing; it is let in once the DM leaves", async t => {
  const { f, ask, game } = await fixture(t, { ONE_CODE: "1" }), at = "/api/games/" + game.id, c = [game.joinCode];
  const dm = await tries(f, "dm", "Ben", dmWith(game.joinCode, "browser-a"));
  const second = await tries(f, "dm", "Mia", dmWith(game.joinCode, "browser-b"));
  assert.deepEqual([second.type, second.code], ["refused", "DM_SEATED"]); assert.match(second.message, /^Ben is the DM of this game now/);
  assert.equal((await tries(f, "dm", "Mia", "&gamekey=" + game.joinCode)).code, "DM_SEATED", "a screen that does not say which browser it is counts as another");
  assert.equal((await tries(f, "player", "Mia", "&device=browser-b&code=" + game.joinCode)).type, "hello", "they can play");
  for (const [p, body] of [[at + "/resume", {}], [at + "/rename", { name: "Mine" }], [at + "/duplicate", {}], [at + "/delete", { close: true }], ["/api/games", { campaign: "mounted/diabolic-vtt", name: "Other" }], ["/api/library/campaigns/duplicate", { ref: "mounted/diabolic-vtt" }]])
    assert.deepEqual(code(await ask(p, body, c, "browser-b")), [409, "DM_SEATED"], p);
  assert.equal((await ask("/api/games/running"))[1].id, game.id);
  assert.equal((await ask(at + "/rename", { name: "Saturday" }, c, "browser-a"))[0], 200, "the DM's own browser may");
  dm.res.destroy();
  await until("the DM leaves", async () => !(await (await f.get("/api/health")).json()).dmConnected);
  assert.equal((await ask(at + "/resume", {}, c, "browser-b"))[0], 200);
  assert.equal((await tries(f, "dm", "Mia", dmWith(game.joinCode, "browser-b"))).you.dm, true);
});

test("the server's first game has one DM at a time too: a request that only names the DM is not the DM's", async t => {
  const f = await apiFixture(t, { env: { ONE_CODE: "1" } });
  const dm = await tries(f, "dm", "Ben", "&device=browser-a");
  assert.equal(dm.you.dm, true);
  assert.equal((await tries(f, "dm", "Mia", "&device=browser-b")).code, "DM_SEATED");
  const named = { "x-role": "dm", "x-name": "Ben" };
  assert.deepEqual(code([0, await (await f.get("/api/scaling", named)).json()]), [0, "DM_REQUIRED"]);
  assert.equal((await f.post("/api/action", { type: "campaignReset", role: "dm", who: "Ben" }, { ...J, ...named })).status, 403);
  assert.equal((await f.get("/api/scaling", { "x-connection": dm.you.connection })).status, 200, "the DM's own screen still is");
});

test("a DM screen that is silent gives its place up; one that says it is there keeps it", async t => {
  const { f, game } = await fixture(t, { ONE_CODE: "1", DM_SEAT_MS: "700" });
  const dm = await tries(f, "dm", "Ben", dmWith(game.joinCode, "browser-a")), here = () => f.get("/api/health", { "x-connection": dm.you.connection });
  for (let i = 0; i < 6; i++) { await here(); await new Promise(r => setTimeout(r, 200)); }
  await here();
  assert.equal((await tries(f, "dm", "Mia", dmWith(game.joinCode, "browser-b"))).code, "DM_SEATED", "heard from all along");
  await new Promise(r => setTimeout(r, 900));
  assert.equal((await tries(f, "dm", "Mia", dmWith(game.joinCode, "browser-b"))).you.dm, true, "silent: the place is free");
  const r = await f.post("/api/action", { type: "chat", text: "still the DM?" }, { ...J, "x-connection": dm.you.connection });
  assert.equal(r.status, 409, "the screen that gave its place up acts no more");
});

test("wrong codes are limited: after 20 even the right one waits", async t => {
  const { f, ask, game } = await fixture(t, { ONE_CODE: "1" });
  for (let i = 0; i < 20; i++) assert.deepEqual(code(await ask("/api/games/" + game.id, undefined, ["ZZZZ" + String.fromCharCode(65 + i) + "2"], "browser-b")), [403, "DM_KEY_REQUIRED"]);
  assert.deepEqual(code(await ask("/api/games/" + game.id, undefined, [game.joinCode], "browser-b")), [403, "DM_KEY_REQUIRED"]);
  assert.match((await tries(f, "dm", "Mia", dmWith(game.joinCode, "browser-b"))).message, /Too many wrong codes/);
});

test("off unless it is set: a join code is never a DM key, and two DM screens may be connected", async t => {
  const { f, ask, game, key } = await fixture(t, {});
  assert.equal((await ask("/api/games/running"))[1].oneCode, false);
  assert.equal((await tries(f, "dm", "Mia", dmWith(game.joinCode, "browser-b"))).code, "DM_KEY");
  assert.deepEqual(code(await ask("/api/games/" + game.id, undefined, [game.joinCode])), [403, "DM_KEY_REQUIRED"]);
  assert.equal((await tries(f, "dm", "Ben", dmWith(key, "browser-a"))).you.dm, true);
  assert.equal((await tries(f, "dm", "Mia", dmWith(key, "browser-b"))).you.dm, true);
});
