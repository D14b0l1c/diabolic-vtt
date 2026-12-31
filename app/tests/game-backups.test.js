// Run from repository root: node --test app/tests/game-backups.test.js
// The DM backs the game up, plays on and restores it, all from a connected DM screen: /api/v1/game/backups. A backup is the
// whole game as it is saved (exploration and the movement ledger included); a restore first backs up the current game, takes
// the chosen one through the same checks as state.json at start, saves it and sends every screen the restored game. A file
// that is not a game changes nothing; ids cannot reach outside the backup folders; only a DM connection may use any of it.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const ExplorationStore = require("../engine/exploration-store.js");
const { apiFixture, until } = require("./api-test-kit.js");

const sheet = (id, name, owner) => ({ id, name, owner, cls: "Fighter", level: 3, hp: 20, hpMax: 20, ac: 14 });
const saved = f => fs.readFileSync(f.stateFile, "utf8");
const savedNow = async f => { await until("the game is saved", () => fs.existsSync(f.stateFile)); return saved(f); };

// The DM's screen and a game with a hero and a chat line, saved.
async function game(t, more) {
  const f = await apiFixture(t, more);
  f.dmScreen = await f.screen("dm", "Test DM");
  await f.action({ type: "sheet", sheet: sheet("hero-00a", "Test Hero A", "Player One") });
  await f.action({ type: "chat", text: "before the backup" });
  await until("the chat line is saved", () => fs.existsSync(f.stateFile) && saved(f).includes("before the backup"));
  f.dm = f.dmHeaders();
  f.backup = async () => { const r = await f.post("/api/v1/game/backups", undefined, f.dm); assert.equal(r.status, 201, await r.clone().text()); return r.json(); };
  f.list = async () => (await f.get("/api/v1/game/backups", f.dm)).json();
  f.restore = id => f.post("/api/v1/game/backups/" + encodeURIComponent(id) + "/restore", undefined, f.dm);
  return f;
}

// With the builders on the maps are in the server's database, and an answer waits until they are saved.
test("a backup is downloaded whole on a server with the builders switched on", async t => {
  const f = await game(t, { env: { BUILDERS: "1" } });
  const b = await f.backup(), text = fs.readFileSync(path.join(f.backups, b.id + ".json"), "utf8");
  const d = await f.get("/api/v1/game/backups/" + b.id, f.dm);
  assert.equal(d.status, 200);
  assert.match(d.headers.get("content-disposition"), new RegExp(`attachment; filename="${b.id}\\.json"`));
  assert.equal(d.headers.get("content-length"), String(Buffer.byteLength(text)));
  assert.equal(await d.text(), text);
  assert.equal((await f.get("/api/v1/game/backups/game-2020-01-01T00-00-00-000Z", f.dm)).status, 404);
});

test("back up, play on, restore: the saved game is the backup again, byte for byte", async t => {
  const f = await game(t);
  // nothing waiting to be saved: the backup and state.json are written from the same game
  await new Promise(r => setTimeout(r, 400));
  const b = await f.backup();
  assert.match(b.id, /^game-\d{4}-\d\d-\d\dT[\d-]+Z$/);
  assert.ok(!Number.isNaN(Date.parse(b.at)));
  const file = path.join(f.backups, b.id + ".json");
  const text = fs.readFileSync(file, "utf8");
  assert.equal(b.bytes, Buffer.byteLength(text));
  assert.equal(text, saved(f), "the backup is the game as it is saved");

  const list = await f.list();
  assert.deepEqual(list.map(({ id, kind, bytes }) => ({ id, kind, bytes })), [{ id: b.id, kind: "manual", bytes: b.bytes }]);

  // download: the file itself, as an attachment
  const d = await f.get("/api/v1/game/backups/" + b.id, f.dm);
  assert.equal(d.status, 200);
  assert.match(d.headers.get("content-type"), /application\/json/);
  assert.match(d.headers.get("content-disposition"), new RegExp(`attachment; filename="${b.id}\\.json"`));
  assert.equal(await d.text(), text);

  // play on: more chat, another hero
  await f.action({ type: "chat", text: "after the backup" });
  await f.action({ type: "sheet", sheet: sheet("hero-00b", "Test Hero B", "Player Two") });
  await until("the game moved on", () => saved(f).includes("Test Hero B"));
  const moved = saved(f);

  const r = await f.restore(b.id);
  assert.equal(r.status, 200);
  const out = await r.json();
  assert.equal(out.restored, b.id);
  assert.match(out.before, /^before-restore-/);
  assert.deepEqual(out.warnings, []);
  assert.equal(saved(f), text, "state.json is the backup again");

  // the game before the restore was kept as a backup of its own
  const pre = fs.readFileSync(path.join(f.backups, out.before + ".json"), "utf8");
  assert.equal(pre, moved);
  const kinds = (await f.list()).map(x => x.kind).sort();
  assert.deepEqual(kinds, ["before-restore", "manual"]);

  // and it lasts: a restart starts from the restored game
  await f.s.stop(); await f.s.start();
  const again = await f.screen("dm", "Test DM");
  assert.deepEqual(again.hello.state.sheets.map(s => s.name), ["Test Hero A"]);
  const lines = again.hello.state.chat.map(e => e.text);
  assert.ok(lines.includes("before the backup") && !lines.includes("after the backup"));
});

test("every connected screen is sent the restored game", async t => {
  const f = await game(t);
  const b = await f.backup();
  await f.action({ type: "chat", text: "after the backup" });
  const player = await f.screen("player", "Player One");
  assert.ok(player.hello.state.chat.some(e => e.text === "after the backup"));
  const hellos = { dm: f.dmScreen.messages.filter(m => m.type === "hello").length, player: player.messages.filter(m => m.type === "hello").length };
  assert.equal((await f.restore(b.id)).status, 200);
  for (const [who, sc] of [["dm", f.dmScreen], ["player", player]]) {
    const m = await until(who + " is sent the restored game", () => sc.messages.filter(m => m.type === "hello").length > hellos[who] && sc.last("hello"));
    assert.equal(m.you.connection, sc.id, "the same connection");
    const lines = m.state.chat.map(e => e.text);
    assert.ok(lines.includes("before the backup") && !lines.includes("after the backup"), who);
    assert.deepEqual(m.state.sheets.map(s => s.name), ["Test Hero A"]);
  }
  assert.equal("doors" in player.last("hello").catalog, false, "a player is sent the players' catalog");
});

test("a backup that is not a game is refused and the live game is untouched", async t => {
  const f = await game(t);
  await new Promise(r => setTimeout(r, 400));
  const before = saved(f);
  for (const [id, text] of [["game-broken", "{\"map\": \"/x\", \"tokens\": ["], ["game-list", "[1,2,3]"], ["game-null", "null"], ["game-empty", ""]]) {
    fs.writeFileSync(path.join(f.backups, id + ".json"), text);
    const r = await f.restore(id);
    assert.equal(r.status, 409, id);
    const e = await r.json();
    assert.equal(e.error.code, "BAD_BACKUP");
    assert.match(e.error.message, /cannot be restored.*The game was not changed\./);
  }
  assert.equal(saved(f), before, "state.json is as it was");
  assert.equal((await f.list()).some(x => x.kind === "before-restore"), false, "nothing was backed up for a restore that never happened");
  const dm = await f.screen("dm", "Test DM");
  assert.ok(dm.hello.state.chat.some(e => e.text === "before the backup"));
  assert.equal((await f.restore("game-does-not-exist")).status, 404);
});

test("import: a game file is checked and kept as a manual backup, not played", async t => {
  const f = await game(t);
  await new Promise(r => setTimeout(r, 400));
  const live = saved(f);
  const other = JSON.parse(live);
  other.chat = [{ id: "c1", who: "Test DM", text: "an imported game" }];
  const r = await f.post("/api/v1/game/backups/import", JSON.stringify(other), f.dm);
  assert.equal(r.status, 201);
  const b = await r.json();
  assert.match(b.id, /^game-/);
  assert.deepEqual(b.warnings, []);
  assert.equal(saved(f), live, "the game being played is not changed by an import");
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(f.backups, b.id + ".json"), "utf8")), other);
  assert.equal((await f.restore(b.id)).status, 200);
  assert.deepEqual(JSON.parse(saved(f)).chat.map(e => e.text), ["an imported game"]);

  for (const bad of ["not json", "[]", "\"a game\""]) {
    const x = await f.post("/api/v1/game/backups/import", bad, f.dm);
    assert.equal(x.status, 400, bad);
    assert.equal((await x.json()).error.code, "BAD_BACKUP");
  }
  const big = await f.post("/api/v1/game/backups/import", "x".repeat(10e6 + 1), f.dm).catch(e => e);
  if (!(big instanceof Error)) assert.equal(big.status, 413);
  assert.equal((await f.list()).filter(x => x.kind === "manual").length, 1, "nothing stored for a refused import");
});

test("ids that are not backups are refused: nothing outside the backup folders is read or restored", async t => {
  const f = await game(t);
  fs.writeFileSync(path.join(f.root, "game-outside.json"), "{}");
  const ids = ["..%2Fstate", "..%2F..%2Fgame-outside", "state", "map-names", "%2e%2e", "game-a%5C..%5Cstate", "game-%00x", ".game-x", "game-" + "x".repeat(80)];
  for (const id of ids) {
    for (const [method, p] of [["GET", ""], ["POST", "/restore"]]) {
      const r = await (method === "GET" ? f.get("/api/v1/game/backups/" + id, f.dm) : f.post("/api/v1/game/backups/" + id + p, undefined, f.dm));
      assert.ok([400, 404].includes(r.status), method + " " + id + ": " + r.status);
      const t = await r.text();
      assert.doesNotMatch(t, /"sheets"/, id);
    }
  }
  assert.equal(fs.readFileSync(path.join(f.root, "game-outside.json"), "utf8"), "{}");
});

test("only a connected DM may list, make, download, import or restore backups", async t => {
  const f = await game(t);
  const b = await f.backup();
  await f.screen("player", "Player One");
  const refused = [
    { "x-role": "player", "x-name": "Player One" },
    { "x-role": "dm", "x-name": "Somebody Else" },
    {},
  ];
  for (const h of refused) {
    for (const [method, p, body] of [["GET", ""], ["POST", ""], ["GET", "/" + b.id], ["POST", "/" + b.id + "/restore"], ["POST", "/import", "{}"]]) {
      const r = method === "GET" ? await f.get("/api/v1/game/backups" + p, h) : await f.post("/api/v1/game/backups" + p, body, h);
      assert.equal(r.status, 403, method + " " + p + " " + JSON.stringify(h));
      assert.deepEqual(await r.json(), { error: { code: "DM_REQUIRED", message: "DM connection required" } });
    }
  }
  assert.equal((await f.list()).length, 1, "nothing was made");
});

test("exploration and the movement ledger survive a backup and a restore", async t => {
  const f = await game(t);
  const url = (await (await f.get("/api/catalog", f.dm)).json()).maps[0].url;
  const grid = { squaresAcross: 20, width: 1, height: 1 };
  await new Promise(r => setTimeout(r, 400));
  await f.s.stop();
  const game0 = JSON.parse(saved(f));
  const explored = ExplorationStore.toJSON(ExplorationStore.record(ExplorationStore.reset(), { map: url, heroId: "hero-00a", grid, squares: [0, 1, 2, 21] }));
  game0.tokens = [{ id: "tok-a", url: "/letter/T-10.svg", name: "Test Hero A", kind: "player", owner: "Player One", sheetId: "hero-00a", size: 1, hidden: false, map: url, x: 0.1, y: 0.1 }];
  game0.init = { [url]: { order: [{ id: "i1", name: "Test Hero A", tokenId: "tok-a", value: 15, hero: true }], turn: 0, round: 2, waiting: false } };
  game0.exploration = explored;
  game0.movementLedger = [{ map: url, tokenId: "tok-a", round: 2, feet: 15, warnedAt: null }];
  fs.writeFileSync(f.stateFile, JSON.stringify(game0));
  await f.s.start();
  await f.screen("dm", "Test DM");
  const b = await f.backup();
  const kept = JSON.parse(fs.readFileSync(path.join(f.backups, b.id + ".json"), "utf8"));
  assert.deepEqual(kept.exploration, explored);
  assert.deepEqual(kept.movementLedger, game0.movementLedger);
  // a new night forgets both
  await f.action({ type: "campaignReset" });
  await until("the reset is saved", () => !("exploration" in JSON.parse(saved(f))));
  const r = await f.restore(b.id);
  assert.equal(r.status, 200);
  const now = JSON.parse(saved(f));
  assert.deepEqual(now.exploration, explored);
  assert.deepEqual(now.movementLedger, game0.movementLedger);
  assert.deepEqual(now.init, game0.init);
  // the reset's own backup is listed as one
  assert.ok((await f.list()).some(x => x.kind === "before-reset" && /^state-before-reset-/.test(x.id)));
});

test("a saved game with a damaged Devil's Die roll or list entry is restored without it, and players can still join", async t => {
  const f = await game(t);
  const whole = JSON.parse(await savedNow(f));
  for (const [what, damage] of [["the Devil's Die roll", { expedition: {} }], ["the Devil's Die roll", { expedition: { round: 2, dest: [{ n: 4 }] } }], ["a chat line", { chat: [...whole.chat, null] }],
    ["a group sent out", { sent: [null] }], ["a roll asked for", { encounterRolls: [null] }]]) {
    const r = await f.post("/api/v1/game/backups/import", JSON.stringify({ ...whole, ...damage }), f.dm);
    assert.equal(r.status, 201, await r.clone().text());
    const { id, warnings } = await r.json();
    assert.ok(warnings.some(w => /could not be used and was left out/.test(w)), what + " is said to be left out: " + JSON.stringify(warnings));
    assert.equal((await f.restore(id)).status, 200);
    const player = await f.screen("player", "Player One"); // without the repair the join fails here
    assert.equal(player.hello.type, "hello", what);
    player.res.destroy();
    const now = JSON.parse(saved(f));
    assert.equal(now.expedition, null);
    assert.ok([...now.chat, ...now.sent, ...now.encounterRolls].every(x => x && typeof x === "object"));
    assert.ok(now.chat.some(m => m.text === "before the backup"), "the rest of the game is kept");
  }
});

test("restoring a backup never puts a hero's older sheet over the saved hero of the server", async t => {
  const f = await game(t);
  const heroes = path.join(f.data, "saved-heroes");
  const savedHero = id => fs.readdirSync(heroes).filter(n => n.endsWith(".json")).map(n => JSON.parse(fs.readFileSync(path.join(heroes, n), "utf8"))).find(e => e.id === id);
  const inGame = id => JSON.parse(saved(f)).sheets.find(s => s.id === id);
  const level = (id, n) => f.action({ type: "sheet", sheet: { ...inGame(id), level: n } });
  await f.action({ type: "sheet", sheet: sheet("hero-00b", "Test Hero B", "Player Two") });
  await until("both heroes are saved heroes", () => fs.existsSync(heroes) && savedHero("hero-00a") && savedHero("hero-00b"));
  assert.equal(savedHero("hero-00a").sheet.level, 3);
  const backup = await f.backup();
  // since the backup: one hero gains levels (any game of this server loads it so), the other is changed and then removed from the saved heroes
  await level("hero-00a", 5); await level("hero-00b", 4);
  await until("the saved heroes have the new levels", () => savedHero("hero-00a").sheet.level === 5 && savedHero("hero-00b").sheet.level === 4);
  await f.action({ type: "heroRemove", id: "hero-00b" });
  await until("the second saved hero is removed", () => savedHero("hero-00b").removed);

  assert.equal((await f.restore(backup.id)).status, 200);
  await f.action({ type: "chat", text: "after the restore" });
  await until("the restored game is saved again", () => saved(f).includes("after the restore"));
  assert.deepEqual([inGame("hero-00a").level, inGame("hero-00b").level], [3, 3], "the game has the heroes of the backup");
  assert.equal(savedHero("hero-00a").sheet.level, 5, "the saved hero is not the backup's");
  assert.equal(savedHero("hero-00b").removed, true, "a removed hero is not brought back");

  // a change made in the restored game is saved as ever
  await level("hero-00a", 4);
  await until("the saved hero is level 4", () => savedHero("hero-00a").sheet.level === 4);
});

test("a saved game with a damaged question or offer is restored without it, and the table still plays by itself", async t => {
  // a table whose DM has gone quiet: the server takes the next step itself, several times a second
  const f = await apiFixture(t, { env: { AUTO_DM_IDLE_MS: "1", AUTO_STEP_MS: "150" } });
  f.dm = f.dmHeaders();
  await f.screen("dm", "Test DM");
  await f.action({ type: "sheet", sheet: sheet("hero-00a", "Test Hero A", "Player One") });
  await f.action({ type: "chat", text: "before the backup" });
  await until("the chat line is saved", () => fs.existsSync(f.stateFile) && saved(f).includes("before the backup"));
  const whole = JSON.parse(saved(f));
  for (const damage of [{ dmAsks: 5 }, { dmAsks: [null] }, { reactions: "x" }, { joinAsks: { a: 1 } }, { noticeAsks: "x" }, { noticeAsks: [null] }, { guidedDue: 5 }, { leaveAsks: { "hero-00a": null } },
    { guided: { room: { id: "r" } } }, { exitAsk: 5 }]) {
    const what = JSON.stringify(damage), [part] = Object.keys(damage);
    const r = await f.post("/api/v1/game/backups/import", JSON.stringify({ ...whole, ...damage }), f.dm);
    assert.equal(r.status, 201, await r.clone().text());
    const { id, warnings } = await r.json();
    assert.ok(warnings.some(w => w.includes(part) && /could not be used and was left out/.test(w)), what + " is said to be left out: " + JSON.stringify(warnings));
    const from = f.s.output.length;
    assert.equal((await f.post("/api/v1/game/backups/" + id + "/restore", undefined, f.dm)).status, 200);
    await new Promise(done => setTimeout(done, 300)); // a few steps of the table
    assert.doesNotMatch(f.s.output.slice(from), /TypeError/, what); // without the repair every step fails here
    const now = JSON.parse(saved(f));
    assert.ok(now[part] === undefined || (typeof now[part] === "object" && Object.values(now[part]).every(x => x && typeof x === "object")), what);
    assert.ok(now.chat.some(m => m.text === "before the backup"), "the rest of the game is kept");
  }
});
