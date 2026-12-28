// Run from repository root: node --test app/tests/storage/game-in-tables.test.js
// A game that its tables own (EXPERIMENTAL_DATABASE_TABLES=1; storage/game-rows.js, storage/sqlite/game-rows.js): it comes back sign for sign as it
// was saved, whatever is in it; the switch may be turned at any start; a wrong row is noticed and never played; and nothing is lost when a
// commit is cut off. With a server: game-in-tables-play.test.js.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const sqlite = require("node:sqlite");
const fs = require("node:fs");
const path = require("node:path");
const { folder, opened, raw, refusal } = require("./storage-kit.js");
const Kit = require("./saved-games-kit.js");
const { CAVE, game, copyOf, spoiler } = require("./game-rows-kit.js");
const { tool } = require("./play-server-kit.js");
const Rows = require("../../storage/game-rows.js");
const { readLive, readTables, restOf, COPY_MS } = require("../../storage/sqlite/game-rows.js");
const Migrations = require("../../storage/sqlite/migrations/index.js");
const Connection = require("../../storage/sqlite/connection.js");
const Generations = require("../../storage/sqlite/generations.js");
const Direct = require("../../storage/sqlite/direct.js");
const Games = require("../../storage/repositories/games.js");
const Actors = require("../../storage/repositories/actors.js");
const Play = require("../../storage/play.js");
const { importFiles } = require("../../storage/compat/import.js");
const { exportFiles, compareFolders } = require("../../storage/compat/export.js");
const { putBack } = require("../../storage/compat/put-back.js");

const FAULTY = path.join(__dirname, "faulty-worker.js"), RECEIPT = { principal: "system:commit", digest: "sha256:" + "0".repeat(64), result: "{}" };
let commands = 0;
// Commits a game as the server does. was: the game before, for what changed; else the database works it out from the text
async function commit(storage, state, { gameId = "main", was, tables = true, change = {}, ...more } = {}) {
  const at = await Games.create(storage).readGame(gameId), text = JSON.stringify(state);
  const parts = was && { rows: Rows.changes(Rows.units(was), Rows.units(state)), rest: Rows.restChanges(Rows.split(was), Rows.split(state)), ...change };
  return (await storage.call("game.commit", { games: [{ gameId, epoch: at.epoch, rev: at.rev, state: { savedAt: 1, text, ...(tables && { tables }), ...parts }, ...more }], receipt: { ...RECEIPT, gameId, command: "command-" + ++commands } })).games[0];
}
const fileOf = dir => Generations.databaseFile(dir, Generations.inspect(dir).generation);
const formatOf = (db, gameId = "main") => db.prepare("SELECT format FROM snapshots WHERE game_id = ?").get(gameId).format;
const everything = db => JSON.stringify(db.prepare("SELECT name FROM sqlite_schema WHERE type = 'table' ORDER BY name").all().filter(t => !["installation"].includes(t.name)).map(({ name }) => [name, db.prepare("SELECT * FROM " + name).all()]));
// An installation whose first game is game(), in a database. spaced: its file is not written as the server writes it
async function begun(t, { spaced = false, state = game() } = {}) {
  const root = folder(), source = path.join(root, "files"), dir = path.join(root, "data"); Kit.small(source);
  fs.writeFileSync(path.join(source, "state.json"), JSON.stringify(state, null, spaced ? 1 : 0));
  await importFiles(source, dir, { activate: true });
  return { root, source, dir, file: fileOf(dir) };
}
// The server's part of playing, without the server: f.state is the game in memory
async function table(t, dir, tables, options = {}) {
  const play = await Play.open(dir, { tables, ...options }), f = { play, state: JSON.parse(play.textNow("main") ?? "null") };
  t.after(() => play.close());
  await play.start({ running: () => "main", mark: () => null, undo: () => { f.state = JSON.parse(play.textNow("main")); }, write() {
    const text = play.textFor(f.state); if (text === play.textNow("main")) return;
    play.states.save("main", text); play.custom("main", f.state.customContent); play.rows("main", f.state);
  } });
  f.step = change => play.turn({ work: () => { change(f.state); play.changed(); } });
  return f;
}
const said = t => { const out = []; t.mock.method(console, "error", m => out.push(m)); return out; };

test("the rest of a game and its rows give its text back, and the text is written the same with the rest at hand", () => {
  const spoil = spoiler(7);
  for (const state of [game(), {}, { sheets: [], tokens: null, init: {}, party: { coins: {}, items: [null, { id: "a" }] }, things: { a: 1 }, effects: { clocks: [] } }, { __proto__: null, party: 5, fightUses: { b: {}, a: {} }, sheets: [{ id: "a" }, { id: "b" }, { id: "a" }] },
    JSON.parse('{"__proto__":{"a":1},"things":{"2":{"kind":"item","map":"m"},"1":{"kind":"book"},"__proto__":{"kind":"item","map":"m"}},"":[],"\\ud800":"\\udc00","n":[1e300,0.1,-1.5e-9,12345678901234567]}'), ...Array.from({ length: 200 }, () => copyOf(Object.fromEntries(Object.entries(game()).map(([k, v]) => [k, spoil(v)]))))]) {
    const rest = Rows.split(state), rows = Object.fromEntries(Object.keys(Rows.TABLES).map(n => [n, []]));
    for (const [n, v] of Rows.allRows(state)) rows[n].push(Object.fromEntries(Rows.TABLES[n].cols.map((c, i) => [c, v[i]])));
    assert.equal(Rows.textOf(state, rest), JSON.stringify(state)); assert.equal(Rows.join(rest, rows), JSON.stringify(state));
    Rows.changes(new Map(), Rows.units(state), true); // each unit gives itself back
  }
  const rest = [...Rows.split(game()).parts.values()].join(); for (const word of ["Ember", "Giant Rat", "Silver Horn", "Sealed Letter", "Slow Rot"]) assert.ok(!rest.includes(word), word + " stands only in the rows");
});

test("whatever a game holds, it comes back from the tables sign for sign, one change after another; or it is kept whole and why is said", { timeout: 200000 }, async t => {
  const db = Connection.openDatabase(sqlite, path.join(folder(), "x.sqlite"), { create: true }); t.after(() => db.close());
  Migrations.applyMigrations(db, Migrations.loadMigrations()); db.exec("PRAGMA synchronous = OFF; PRAGMA foreign_keys = ON");
  const storage = Direct.over(db), games = Games.create(storage), actors = Actors.create(storage), spoil = spoiler(20261228); await games.addGame({ gameId: "main", ruleset: "5e-2014", layout: "root" });
  let was, whole = 0;
  for (let i = 0; i < 300; i++) {
    const next = copyOf(i % 20 ? Object.fromEntries(Object.entries({ ...game(), chat: ["line " + i] }).map(([k, v]) => [k, spoil(v)])) : game()), made = await commit(storage, next, { was });
    const live = await games.readState("main"), what = "game " + i + ": " + JSON.stringify([made, next]).slice(0, 1500);
    assert.equal(live.text, JSON.stringify(next), what); assert.equal(made.anew, undefined, what); assert.equal(live.format, made.whole ? 1 : 2, what);
    const r = await actors.check("main"); assert.deepEqual([r.state, r.wrong], ["ready", []], what);
    was = next; whole += Number(!!made.whole);
  }
  assert.equal(whole, 0, "nothing that such damage makes is beyond them");
  assert.equal((await storage.call("database.check")).ok, true);
});

test("on, off, on and off again at each start, with play in between: nothing is lost, and the files written back are the same", async t => {
  const { root, source, dir, file } = await begun(t), out = i => path.join(root, "out-" + i); let want = game();
  const states = [true, false, false, true, true, false];
  for (const [i, tables] of states.entries()) {
    const f = await table(t, dir, tables), before = raw(file, formatOf);
    assert.equal(JSON.stringify(f.state), JSON.stringify(want), "start " + i);
    assert.equal(before, tables || states[i - 1] ? 2 : 1, "a game is taken into tables at the start, and out of them only by a save");
    for (const change of [s => { s.sheets[0].hp -= 1; }, s => { s.chat = [...(s.chat ?? []), "line " + i]; }, s => { s.tokens.push({ id: "t-new-" + i, name: "New " + i, kind: "monster", map: CAVE, x: 0.5, y: 0.5 }); }, s => { s.party.items.reverse(); }, s => { s.things["d-" + i] = { map: CAVE, x: 0, y: 0, kind: "item", name: "Pebble" }; delete s.things["d-" + (i - 1)]; }]) {
      change(want); assert.equal((await f.step(change)).ok, true);
      const live = raw(file, db => readLive(db, "main")); assert.deepEqual([live.format, live.text], [tables ? 2 : 1, JSON.stringify(want)]);
    }
    await f.play.close();
    if (!tables) assert.equal(raw(file, db => db.prepare("SELECT (SELECT count(*) FROM game_rest) + (SELECT count(*) FROM whole_copies) AS n").get().n), 0, "nothing is left of the other way");
    await exportFiles(dir, out(i)); assert.equal(fs.readFileSync(path.join(out(i), "state.json"), "utf8"), JSON.stringify(want));
    assert.deepEqual(compareFolders(source, out(i)).different, ["state.json"]);
  }
  const f = await table(t, dir, true); await f.play.close(); tool("--target", dir, "--export", out("x")); const c = compareFolders(out(states.length - 1), out("x")); assert.deepEqual([c.different, c.missing, c.extra], [[], [], []]);
  const s = await opened(t, dir), r = await Actors.create(s).check("main"); assert.deepEqual([r.state, r.wrong], ["ready", []]);
});

test("a start on a game that is in tables already writes nothing, and one with another spacing goes into them with its first change", async t => {
  const out = said(t), a = await begun(t); await (await Play.open(a.dir, { tables: true })).close();
  const had = raw(a.file, everything); await (await Play.open(a.dir, { tables: true })).close(); assert.equal(raw(a.file, everything), had);
  await (await Play.open(a.dir)).close(); assert.equal(raw(a.file, everything), had, "nor does one without the switch"); assert.deepEqual(out, []);
  const b = await begun(t, { spaced: true }), play = await Play.open(b.dir, { tables: true }); assert.equal(raw(b.file, formatOf), 1); await play.close(); assert.match(out.join(), /^Game main is kept as one whole text .*another spacing/);
  const f = await table(t, b.dir, true); await f.step(s => { s.chat = ["x"]; }); assert.equal(raw(b.file, formatOf), 2); assert.equal(out.length, 2);
});

test("a text with another spacing that a commit brings, such as the copy of an imported game, stays whole, and its first change puts it into tables", async t => {
  const { dir } = await begun(t), s = await opened(t, dir), at = await Games.create(s).readGame("main"), text = JSON.stringify(game(), null, 1), format = async () => (await Games.create(s).readState("main")).format;
  const { games: [made] } = await s.call("game.commit", { games: [{ gameId: "main", epoch: at.epoch, rev: at.rev, state: { savedAt: 1, text, tables: true } }], receipt: { ...RECEIPT, gameId: "main", command: "command-spaced" } });
  assert.match(made.whole, /another spacing/); assert.equal((await Games.create(s).readState("main")).text, text); assert.equal(await format(), 1);
  assert.equal((await commit(s, { ...game(), chat: ["x"] })).whole, undefined); assert.equal(await format(), 2);
});

test("only 1 turns the switch on, and what is neither on nor off stops the start", async t => {
  const { dir, file } = await begun(t), was = process.env.EXPERIMENTAL_DATABASE_TABLES; t.after(() => { if (was === undefined) delete process.env.EXPERIMENTAL_DATABASE_TABLES; else process.env.EXPERIMENTAL_DATABASE_TABLES = was; });
  for (const [value, format] of [["", 1], ["0", 1], ["1", 2]]) { process.env.EXPERIMENTAL_DATABASE_TABLES = value; await (await Play.open(dir)).close(); assert.equal(raw(file, formatOf), format); }
  process.env.EXPERIMENTAL_DATABASE_TABLES = "yes"; await assert.rejects(Play.open(dir), /EXPERIMENTAL_DATABASE_TABLES is "yes"/);
});

// ---------- damage ----------
const DAMAGE = {
  "a value of a row": "UPDATE actors SET hp = 1 WHERE actor_id = 'sheet:wiz'", "a row that is gone": "DELETE FROM placements WHERE token_id = 't-smith'", "a row that was not there": "INSERT INTO held_items (game_id, item_id, position, place, list, name, secret, resolution, rest) VALUES ('main', 'party/x', 9, 'party', 'party', 'Crown', 0, 'free-text', '{\"name\":null}')",
  "the order": "UPDATE placements SET position = 9 - position", "a part of the rest": "UPDATE game_rest SET body = '\"/content/cave.png\"' WHERE part = '\"map\"'", "a part of the rest that is gone": "DELETE FROM game_rest WHERE part = '\"laterField\"'", "the whole rest": "DELETE FROM game_rest",
  "the frame": "UPDATE snapshots SET payload = '{}' WHERE game_id = 'main'", "the digest": "UPDATE snapshots SET payload = json_set(payload, '$.digest', 'sha256:0') WHERE game_id = 'main'", "all tokens": "DELETE FROM participants; DELETE FROM actor_conditions; DELETE FROM placements", "a way to keep it that nobody knows": "UPDATE snapshots SET format = 3 WHERE game_id = 'main'"
};
test("whatever is wrong in the tables is noticed when the game is opened, with the switch and without; nobody plays it and nothing is written over", async t => {
  const { root, dir, file } = await begun(t); await (await Play.open(dir, { tables: true })).close(); const clean = fs.readFileSync(file);
  for (const [what, sql] of Object.entries(DAMAGE)) {
    fs.writeFileSync(file, clean); raw(file, db => db.exec(sql)); const had = raw(file, everything);
    for (const tables of [true, false]) await assert.rejects(Play.open(dir, { tables }), e => e.code === "GAME_DAMAGED" && !/Ember|Crown/.test(e.message), what);
    const s = await opened(t, dir); await assert.rejects(Games.create(s).readState("main"), refusal("GAME_DAMAGED")); assert.equal((await Actors.create(s).check("main")).state, "damaged"); await assert.rejects(Games.create(s).intoTables("main").then(() => { throw Object.assign(new Error(), { code: "GAME_DAMAGED", outcome: "not-applied" }); }), refusal("GAME_DAMAGED")); await s.close();
    await assert.rejects(exportFiles(dir, path.join(root, "never")), e => e.code === "GAME_DAMAGED", what); assert.ok(!fs.existsSync(path.join(root, "never")));
    assert.equal(raw(file, everything), had, what + ": all is as it was");
  }
});

test("rows of a damaged game that are of another version are not made again from it", async t => {
  const { dir, file } = await begun(t); await (await Play.open(dir, { tables: true })).close();
  raw(file, db => db.exec("UPDATE game_rows SET format = 1")); await (await Play.open(dir, { tables: true })).close(); // sound: read as they are, then written anew
  assert.deepEqual(raw(file, db => [db.prepare("SELECT format FROM game_rows WHERE game_id = 'main'").get().format, readLive(db, "main").text]), [Rows.FORMAT, JSON.stringify(game())]);
  raw(file, db => db.exec("UPDATE game_rows SET format = 1; UPDATE actors SET hp = 1 WHERE actor_id = 'sheet:wiz'")); const had = raw(file, everything);
  await assert.rejects(Play.open(dir, { tables: true }), e => e.code === "GAME_DAMAGED"); assert.equal(raw(file, everything), had);
});

test("the way out: the last whole copy or what the tables give takes its place, and the damaged one is kept in a file", async t => {
  const { dir, file } = await begun(t), f = await table(t, dir, true); await f.step(s => { s.sheets[0].hp = 7; s.customContent = [{ id: "rope-aaaaaa", kind: "item", name: "Rope", text: "Long." }]; }); await f.play.close();
  assert.deepEqual(await putBack(dir, "main", "copy"), { damaged: false }); await assert.rejects(putBack(dir, "g-0000000009", "copy"), e => e.code === "NOT_FOUND");
  raw(file, db => db.exec("UPDATE actors SET ac = 99 WHERE actor_id = 'sheet:oak'")); const bad = fs.readFileSync(file), had = raw(file, everything);
  const about = await putBack(dir, "main"); assert.deepEqual([about.damaged, about.asItIs, typeof about.copiedAt], [true, true, "number"]); assert.equal(raw(file, everything), had, "only looked at");
  const run = (...args) => { try { return [0, tool("--target", dir, "--put-back", "main", ...args)]; } catch (e) { return [e.status, e.stdout]; } };
  { const [code, text] = run(); assert.equal(code, 1); assert.match(text, /damaged[^]*--from copy puts back[^]*--from rows takes/); }
  for (const [from, hp, ac] of [["copy", 20, 17], ["rows", 7, 99]]) {
    fs.writeFileSync(file, bad); const [code, text] = run("--from", from); assert.equal(code, 0, text);
    const kept = JSON.parse(fs.readFileSync(/kept in (.+)/.exec(text)[1], "utf8")); assert.deepEqual([kept.rows.actors.find(a => a.actor_id === "sheet:oak").ac, kept.kept.format, JSON.parse(kept.copy.text).sheets[0].hp], [99, 2, 20]);
    const { epoch } = raw(file, db => db.prepare("SELECT epoch FROM games WHERE game_id = 'main'").get()); assert.equal(epoch, 2, "an older copy took its place: commands of before count no more");
    const g = await table(t, dir, true); assert.deepEqual([g.state.sheets[0].hp, g.state.sheets[1].ac, g.state.tokens.length], [hp, ac, 6]); await g.step(s => { s.chat = ["on we go"]; }); await g.play.close();
    assert.deepEqual(run().slice(0, 1), [0]);
  }
});

// ---------- both or neither ----------
const WRONG_ROW = ["placements", Rows.TABLES.placements.cols.map(c => ({ token_id: "t", position: 0, actor_id: "sheet:nobody", rest: "{}" })[c] ?? null)];
test("rows that cannot be written, or do not give the game back, never cost a change: the tables are written anew, or the game is saved whole, in the same commit", async t => {
  const { dir, file } = await begun(t); await (await Play.open(dir, { tables: true })).close(); let s = await opened(t, dir); const games = Games.create(s), a = game(), b = { ...game(), map: CAVE };
  const now = async () => { const live = await games.readState("main"); return [live.format, live.text]; };
  // what the caller worked out breaks a rule: made again from the text
  let made = await commit(s, b, { was: a, change: { rows: { put: [WRONG_ROW], drop: [] } } }); assert.match(made.anew, /CONSTRAINT/); assert.deepEqual(await now(), [2, JSON.stringify(b)]);
  // what it worked out is wrong and breaks no rule: noticed at the next time that all is read back
  await commit(s, a, { was: b, change: { rows: { put: [["encounters", ["m", 5, 1, 1, 0, 0, "{}"]]], drop: [] } } }); await assert.rejects(games.readState("main"), refusal("GAME_DAMAGED"));
  raw(file, db => db.prepare("UPDATE whole_copies SET copied_at = ?").run(Date.now() - COPY_MS)); made = await commit(s, b, { was: a }); assert.match(made.anew, /come back different: init/); assert.deepEqual(await now(), [2, JSON.stringify(b)]);
  assert.equal(raw(file, db => db.prepare("SELECT payload FROM whole_copies").get().payload), JSON.stringify(b)); await s.close();
  // the tables refuse whatever is written: whole, then not tried at every step, and again after a new start
  raw(file, db => db.exec("CREATE TRIGGER no_rest BEFORE INSERT ON game_rest BEGIN SELECT RAISE(ABORT, 'no'); END")); s = await opened(t, dir); const again = Games.create(s);
  made = await commit(s, a, { was: b }); assert.match(made.whole, /CONSTRAINT/); assert.deepEqual([(await again.readState("main")).format, (await again.readState("main")).text], [1, JSON.stringify(a)]);
  const r = await Actors.create(s).check("main"); assert.deepEqual([r.state, r.wrong], ["ready", []], "the rows are a copy again");
  assert.equal((await commit(s, b, { was: a })).whole, undefined); await s.close();
  const out = said(t); let f = await table(t, dir, true); assert.match(out.join(), /Game main is kept as one whole text and not in tables: its rows cannot be written \(CONSTRAINT\)/); await f.step(x => { x.chat = ["kept"]; }); await f.play.close();
  raw(file, db => db.exec("DROP TRIGGER no_rest")); f = await table(t, dir, true); assert.deepEqual([f.state.chat, raw(file, formatOf)], [["kept"], 2]);
});

test("a game that went wrong in the tables while it was played is put right when the server stops", async t => {
  const { dir, file } = await begun(t), out = said(t), f = await table(t, dir, true); await f.step(s => { s.chat = ["one"]; });
  raw(file, db => db.exec("UPDATE actors SET hp = 1 WHERE actor_id = 'sheet:wiz'")); const want = JSON.stringify(f.state); await f.play.close();
  assert.match(out.join(), /these parts of it come back different: sheets/); assert.deepEqual(raw(file, db => [formatOf(db), readLive(db, "main").text]), [1, want]);
});

test("what the server worked out from another game than it saved is not used", async t => {
  const { dir, file } = await begun(t), out = said(t), play = await Play.open(dir, { tables: true }); t.after(() => play.close()); const state = { ...game(), chat: ["new"] };
  await play.start({ running: () => "main", mark: () => null, undo() {}, write: () => { play.states.save("main", JSON.stringify(state)); play.rows("main", game()); } });
  await play.turn({ work: () => play.changed() }); assert.equal(raw(file, db => readLive(db, "main").text), JSON.stringify(state)); assert.match(out.join(), /written anew, from the game itself: what changed in it could not be worked out/);
});

for (const fault of ["exit-at:INSERT INTO game_rest", "exit-at:INSERT INTO held_items", "exit-before-commit", "exit-after-commit"]) test("going into tables is whole or not at all: " + fault, async t => {
  const { dir, file } = await begun(t); await (await Play.open(dir, { tables: false })).close(); const had = raw(file, everything); said(t); process.env.STORAGE_FAULT = fault;
  try { await assert.rejects(Play.open(dir, { tables: true, workerFile: FAULTY })); } finally { delete process.env.STORAGE_FAULT; }
  if (fault === "exit-after-commit") assert.equal(raw(file, formatOf), 2); else assert.equal(raw(file, everything), had);
  assert.equal(raw(file, db => readLive(db, "main").text), JSON.stringify(game())); const f = await table(t, dir, true); assert.equal(JSON.stringify(f.state), JSON.stringify(game())); assert.equal(raw(file, formatOf), 2);
});

for (const [fault, made] of [["exit-at:UPDATE games SET rev", false], ["exit-at:INSERT INTO receipts", false], ["exit-before-commit", false], ["exit-after-commit", true], ["no-room", false]]) test("a change of a game in tables is whole or not at all: " + fault, async t => {
  const { dir, file } = await begun(t); await (await Play.open(dir, { tables: true })).close(); said(t); process.env.STORAGE_FAULT = fault; let f; try { f = await table(t, dir, true, { workerFile: FAULTY }); } finally { delete process.env.STORAGE_FAULT; }
  const next = s => { s.tokens.splice(1, 2); s.sheets[1].hp = 2; s.chat = ["x".repeat(50000)]; }, want = game(); if (made) next(want);
  assert.equal((await f.step(next)).ok, made); assert.equal(raw(file, db => readLive(db, "main").text), JSON.stringify(want)); assert.equal(JSON.stringify(f.state), JSON.stringify(want));
});

// ---------- more than one game ----------
test("a copy, an older game in the place of one, and the end of one, each in tables, leave the others alone", async t => {
  const { dir, file } = await begun(t), f = await table(t, dir, true), copy = "g-0000000001", live = id => raw(file, db => readLive(db, id));
  assert.equal((await f.play.turn({ work: () => { f.play.copyGame("main", copy); f.play.records.save(copy, { version: 1, id: copy, name: "Again" }); f.play.changed(); } })).ok, true); assert.deepEqual([live(copy).format, live(copy).text], [2, JSON.stringify(game())]);
  await f.step(s => { s.sheets[0].hp = 3; }); assert.deepEqual([JSON.parse(live("main").text).sheets[0].hp, JSON.parse(live(copy).text).sheets[0].hp], [3, 20]);
  await f.play.turn({ work: () => { f.play.replaced("main"); for (const k of Object.keys(f.state)) delete f.state[k]; Object.assign(f.state, game()); f.play.changed(); } }); assert.deepEqual([live("main").format, live("main").text, f.play.at().epoch], [2, JSON.stringify(game()), 2]);
  assert.equal((await f.play.turn({ work: () => { f.play.records.remove(copy); f.play.changed(); } })).ok, true);
  raw(file, db => { for (const { name } of db.prepare("SELECT name FROM sqlite_schema WHERE type = 'table'").all()) if (db.prepare(`PRAGMA table_info(${name})`).all().some(c => c.name === "game_id")) assert.equal(db.prepare(`SELECT count(*) AS n FROM ${name} WHERE game_id = ?`).get(copy).n, 0, name); assert.ok(restOf(db, "main").size && readTables(db, "main").actors.length); });
});

// A later step would run before the program has read the games: with the rows as the owner it may not take them away, as step 6 did.
test("no later step takes rows of a game away", () => {
  const own = [...Object.keys(Rows.TABLES), "game_rows", "game_rest", "snapshots"];
  for (const { version, sql } of Migrations.loadMigrations().filter(m => m.version > 7)) for (const table of own) assert.doesNotMatch(sql, new RegExp("(DROP TABLE|DELETE FROM|UPDATE)\\s+(IF EXISTS\\s+)?" + table + "\\b", "i"), "step " + version);
});
