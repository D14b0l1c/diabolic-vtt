// Run from repository root: node --test app/tests/player-started-dm-join.test.js
// A game a player started to play with no DM takes a DM from any device with its join code: the DM sits down, changes what
// needs changing and gets up again, and the players carry on. A game a DM started keeps to its DM key, and a deployment with a
// DM passphrase keeps to its passphrase.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { apiFixture, until } = require("./api-test-kit.js");

const J = { "content-type": "application/json" };
const caller = f => async (p, body, keys = [], headers = {}) => {
  const h = { ...J, ...(keys.length ? { "x-game-key": keys.join(",") } : {}), ...headers };
  const r = body === undefined ? await f.get(p, h) : await f.post(p, body, h);
  return [r.status, await r.json().catch(() => null)];
};
// a screen: the first message it is sent, and everything after it
const screen = (f, role, name, query) => f.s.connect(f.s.base + "/api/events?role=" + role + "&name=" + name + query, (res, done) => {
  let rest = ""; const all = []; res.setEncoding("utf8");
  res.on("data", b => { rest += b; for (let i; (i = rest.indexOf("\n\n")) >= 0; rest = rest.slice(i + 2)) { const line = rest.slice(0, i); if (!line.startsWith("data: ")) continue; const m = JSON.parse(line.slice(6)); all.push(m); if (all.length === 1) done({ ...m, res, all }); } });
});
const sheetsOf = s => { const last = s.all.filter(m => m.state || (m.type === "hello" && m.state)).at(-1); return last ? last.state.sheets : s.state.sheets; };
const HERO = { id: "hero-00a", name: "Test Hero", cls: "Fighter", level: 1, hp: 12, hpMax: 12, ac: 16, abil: { str: 16, dex: 12, con: 14, int: 10, wis: 10, cha: 10 }, attacks: [{ name: "Longsword", hit: 5, dmg: "1d8+3" }] };

test("a player-started game: a DM joins from a second device with the join code, overrides health, leaves, and the players go on", async t => {
  const f = await apiFixture(t), ask = caller(f);
  const [status, out] = await ask("/api/games", { campaign: "mounted/diabolic-vtt", by: "player" });
  assert.equal(status, 201, JSON.stringify(out));
  const game = out.game, key = out.dmKey;
  assert.equal(game.openDm, true); assert.ok(key, "the browser that started the game is still given its DM key to keep");
  // the player who started it plays, and makes a hero
  const mia = await screen(f, "player", "Mia", "&code=" + game.joinCode);
  assert.equal(mia.type, "hello"); assert.equal(mia.you.dm, false);
  assert.equal((await f.post("/api/action", { type: "sheet", sheet: HERO }, { ...J, "x-connection": mia.you.connection })).status, 204);
  // another device asks to be the DM: nothing given is refused with words that say what to do; a wrong code is refused
  const none = await screen(f, "dm", "Dad", "");
  assert.deepEqual([none.type, none.code], ["refused", "DM_KEY"]); assert.match(none.message, /type the game's join code/);
  assert.equal((await screen(f, "dm", "Dad", "&gamekey=ZZZZZ2")).code, "DM_KEY");
  assert.deepEqual((await ask("/api/games/" + game.id + "/resume", {}))[0], 403);
  // with the join code: the dashboard's Continue, then the DM's screen
  assert.equal((await ask("/api/games/" + game.id + "/resume", {}, [game.joinCode]))[0], 200);
  const dad = await screen(f, "dm", "Dad", "&gamekey=" + game.joinCode.toLowerCase());
  assert.equal(dad.type, "hello"); assert.equal(dad.you.dm, true);
  assert.equal((await (await f.get("/api/health")).json()).dmConnected, true);
  // the DM overrides the hero's health
  assert.equal((await f.post("/api/action", { type: "sheetPatch", id: "hero-00a", patch: { hp: 3 } }, { ...J, "x-connection": dad.you.connection })).status, 204);
  await until("the player's screen has the new health", () => (sheetsOf(mia).find(s => s.id === "hero-00a") || {}).hp === 3);
  // the DM leaves: the game goes on with its players, who still act
  dad.res.destroy();
  await until("the DM has left", async () => !(await (await f.get("/api/health")).json()).dmConnected);
  assert.equal((await ask("/api/games/running"))[1].id, game.id);
  assert.equal((await f.post("/api/action", { type: "chat", text: "we carry on" }, { ...J, "x-connection": mia.you.connection })).status, 204);
  await until("the players' chat goes on", () => mia.all.some(m => m.type === "chat" && m.entry && m.entry.text === "we carry on"));
  assert.equal((sheetsOf(mia).find(s => s.id === "hero-00a") || {}).hp, 3, "what the DM changed stays");
  // and the DM may come back the same way, or with the game's own DM key
  assert.equal((await screen(f, "dm", "Dad", "&gamekey=" + game.joinCode)).you.dm, true);
  assert.equal((await screen(f, "dm", "Mum", "&gamekey=" + key)).you.dm, true);
});

test("a game a DM started still takes its DM only with its DM key: the join code is a player's", async t => {
  const f = await apiFixture(t), ask = caller(f);
  const [status, out] = await ask("/api/games", { campaign: "mounted/diabolic-vtt", name: "Friday group" });
  assert.equal(status, 201); const game = out.game;
  assert.equal(game.openDm, undefined);
  const refused = await screen(f, "dm", "Dad", "&gamekey=" + game.joinCode);
  assert.deepEqual([refused.type, refused.code, refused.message], ["refused", "DM_KEY", "This game takes its DM only with its DM key."]);
  assert.equal((await ask("/api/games/" + game.id + "/resume", {}, [game.joinCode]))[0], 403);
  assert.equal((await screen(f, "dm", "Dad", "&gamekey=" + out.dmKey)).you.dm, true);
  assert.equal((await screen(f, "player", "Mia", "&code=" + game.joinCode)).type, "hello");
  // "by" from anything but a player's start, and a Create session, are not open
  assert.equal((await ask("/api/games", { campaign: "mounted/diabolic-vtt", by: "dm" }, [out.dmKey]))[1].game.openDm, undefined);
});

test("a deployment with a DM passphrase keeps it: the join code of a player-started game makes nobody its DM", async t => {
  const f = await apiFixture(t, { env: { DM_PASSPHRASE: "open sesame" } }), ask = caller(f);
  const [status, out] = await ask("/api/games", { campaign: "mounted/diabolic-vtt", by: "player" }, [], { "x-dm-key": "open sesame" });
  assert.equal(status, 201, JSON.stringify(out)); const game = out.game;
  const refused = await screen(f, "dm", "Dad", "&gamekey=" + game.joinCode);
  assert.deepEqual([refused.type, refused.code, refused.message], ["refused", "DM_KEY", "This game takes its DM only with its DM key."]);
  assert.equal((await ask("/api/games/" + game.id + "/resume", {}, [game.joinCode]))[0], 403);
});
