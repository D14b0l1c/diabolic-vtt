// Run from repository root: node --test app/tests/game-state-api.test.js
// GET /api/v1/game/state (DM connection only, read only): view=dm is the whole game with exploration; view=player&hero= is
// exactly what a connected player's screen with that hero is sent, so a DM can check what players receive. The player view
// leaves out hidden tokens, the hidden monster whose turn it is, the DM's door and light state and the DM's rolls.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const ExplorationStore = require("../engine/exploration-store.js");
const { apiFixture } = require("./api-test-kit.js");

const sheet = (id, name, owner) => ({ id, name, owner, cls: "Fighter", level: 3, hp: 20, hpMax: 20, ac: 14 });
const token = (id, name, map, extra) => ({ id, url: "/letter/T-10.svg", name, kind: "monster", owner: "Test DM", size: 1, hidden: false, map, x: 0.5, y: 0.5, ...extra });

// A game written before the server starts: Hero A (Player One), a seen monster, a hidden one whose turn it is, DM-only rolls,
// door state and exploration.
async function game(t) {
  const f = await apiFixture(t);
  f.url = (await (await f.get("/api/catalog")).json()).maps[0].url;
  await f.s.stop();
  const url = f.url;
  f.explored = ExplorationStore.toJSON(ExplorationStore.record(ExplorationStore.reset(), { map: url, heroId: "hero-00a", grid: { squaresAcross: 20, width: 1, height: 1 }, squares: [0, 1] }));
  fs.writeFileSync(f.stateFile, JSON.stringify({
    map: url,
    sheets: [{ ...sheet("hero-00a", "Test Hero A", "Player One"), room: url }, { ...sheet("hero-00b", "Test Hero B", "Player Two"), room: url }],
    tokens: [
      { ...token("tok-a", "Test Hero A", url, { kind: "player", owner: "Player One", sheetId: "hero-00a", x: 0.1, y: 0.1 }) },
      token("tok-seen", "Seen Monster", url, { hp: 7, hpMax: 10 }),
      token("tok-hidden", "Hidden Monster", url, { hidden: true, hp: 30, hpMax: 30 }),
    ],
    init: { [url]: { order: [{ id: "i1", name: "Hidden Monster", tokenId: "tok-hidden", value: 20, hidden: true }, { id: "i2", name: "Test Hero A", tokenId: "tok-a", value: 12, hero: true }], turn: 0, round: 1, waiting: false } },
    encounterRolls: [{ id: "er1", owner: "Player Two", sheetId: "hero-00b", map: url, status: "pending", label: "Wisdom save", expr: "1d20", secretNote: "dm only" }],
    monsterCombatRolls: [{ id: "mc1", map: url, text: "Hidden Monster attacks" }],
    darknessDoorState: { [url]: { "door-1": { open: true } } },
    exploration: f.explored,
  }));
  await f.s.start();
  f.dmScreen = await f.screen("dm", "Test DM");
  f.dm = f.dmHeaders();
  f.state = async query => { const r = await f.get("/api/v1/game/state" + query, f.dm); assert.equal(r.status, 200, await r.clone().text()); return r.json(); };
  return f;
}

test("view=player is exactly what that hero's connected screen is sent, and leaves out what players may not know", async t => {
  const f = await game(t);
  const player = await f.screen("player", "Player One", "&hero=hero-00a");
  const view = await f.state("?view=player&hero=hero-00a");
  const { chat, ...sent } = player.hello.state;
  assert.deepEqual(view, sent, "the same view the screen got");

  const ids = view.tokens.map(x => x.id).sort();
  assert.deepEqual(ids, ["tok-a", "tok-seen"], "no hidden token");
  assert.equal(view.tokens.find(x => x.id === "tok-seen").hp, undefined, "a monster's hit points are not sent");
  const it = view.init[f.url];
  assert.equal(it.hiddenTurn, true);
  assert.equal(it.turn, -1);
  assert.deepEqual(it.order.map(o => o.name), ["Test Hero A"], "the hidden monster is not in the order");
  for (const k of ["darknessDoorState", "monsterCombatRolls", "revealAreas", "visits", "fought", "progress"]) assert.equal(k in view, false, k);
  assert.deepEqual(view.encounterRolls, [], "another player's pending roll is not sent");
  assert.doesNotMatch(JSON.stringify(view), /Hidden Monster|dm only|tok-hidden/);

  // Player Two's view has that player's own pending roll, and only the fields a screen needs
  const two = await f.state("?view=player&hero=hero-00b");
  assert.deepEqual(two.encounterRolls, [{ id: "er1", label: "Wisdom save", sheetId: "hero-00b", expr: "1d20" }]);
  const twoScreen = await f.screen("player", "Player Two", "&hero=hero-00b");
  const { chat: c2, ...sent2 } = twoScreen.hello.state;
  assert.deepEqual(two, sent2);
});

test("view=player without a hero is the table's view; an unknown hero or view is refused", async t => {
  const f = await game(t);
  const table = await f.state("?view=player");
  assert.deepEqual(table.tokens.map(x => x.id).sort(), ["tok-a", "tok-seen"]);
  const r = await f.get("/api/v1/game/state?view=player&hero=hero-zzz", f.dm);
  assert.equal(r.status, 404);
  assert.equal((await r.json()).error.code, "NO_HERO");
  const v = await f.get("/api/v1/game/state?view=everything", f.dm);
  assert.equal(v.status, 400);
  assert.equal((await v.json()).error.code, "BAD_VIEW");
});

test("view=dm is the whole game with exploration; nothing is changed by reading it", async t => {
  const f = await game(t);
  await new Promise(r => setTimeout(r, 500)); // a save the start-up asked for is written
  const before = fs.readFileSync(f.stateFile, "utf8");
  const dm = await f.state("?view=dm");
  const { exploration, ...rest } = dm;
  assert.deepEqual(exploration, f.explored);
  // the game exactly as it is written to disk (a backup is that), apart from the server-private movement ledger
  const b = await (await f.post("/api/v1/game/backups", undefined, f.dm)).json();
  const { movementLedger, ...written } = JSON.parse(fs.readFileSync(require("node:path").join(f.backups, b.id + ".json"), "utf8"));
  assert.deepEqual(dm, written);
  assert.equal(rest.tokens.find(x => x.id === "tok-hidden").hidden, true);
  assert.deepEqual(rest.monsterCombatRolls, [{ id: "mc1", map: f.url, text: "Hidden Monster attacks" }]);
  assert.deepEqual(await f.state(""), dm, "dm is the default view");
  await f.state("?view=player&hero=hero-00a");
  await new Promise(r => setTimeout(r, 400));
  assert.equal(fs.readFileSync(f.stateFile, "utf8"), before, "reading saves nothing");
});

test("only a connected DM may read the game state", async t => {
  const f = await game(t);
  await f.screen("player", "Player One");
  for (const h of [{ "x-role": "player", "x-name": "Player One" }, { "x-role": "dm", "x-name": "Player One" }, {}]) {
    for (const q of ["", "?view=dm", "?view=player&hero=hero-00a"]) {
      const r = await f.get("/api/v1/game/state" + q, h);
      assert.equal(r.status, 403, JSON.stringify(h) + q);
      assert.deepEqual(await r.json(), { error: { code: "DM_REQUIRED", message: "DM connection required" } });
    }
  }
  const post = await f.post("/api/v1/game/state", "{}", f.dm);
  assert.equal(post.status, 405);
});

// Protected mode (AUTH_MODE=protected): the DM's signed-in session only; nobody is 401, a player 403, whichever view.
test("protected: the game state is the DM session's only", async t => {
  const s = await require("./auth-kit.js").game(t);
  const dm = await s.dmLogin(), brin = await s.player(dm, "Brin");
  for (const q of ["", "?view=dm", "?view=player"]) {
    assert.equal((await s.req("/api/v1/game/state" + q))[0], 401, q);
    assert.equal((await s.req("/api/v1/game/state" + q, { cookie: brin.cookie }))[0], 403, q);
    assert.equal((await s.req("/api/v1/game/state" + q, { cookie: dm }))[0], 200, q);
  }
  assert.equal((await s.req("/api/v1/game/backups", { cookie: brin.cookie }))[0], 403);
  assert.equal((await s.req("/api/v1/game/backups", { cookie: dm }))[0], 200);
});
