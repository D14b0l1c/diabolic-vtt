// Run from repository root: node --test app/tests/storage/game-rows.test.js
// The characters, gear, spells, fights and effects of a game as rows beside its live game (storage/game-rows.js, storage/sqlite/game-rows.js): what
// stands in which table, that nothing is lost, that both are saved or neither, that rows which are not those of the game are never read, and
// what a player may be told. game-rows-play.test.js does it with a server and the campaigns.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const sqlite = require("node:sqlite");
const path = require("node:path");
const fs = require("node:fs");
const { folder, installed, opened, raw, refusal } = require("./storage-kit.js");
const Kit = require("./saved-games-kit.js");
const { HALL, CAVE, abil, saves, copyOf, game, spoiler } = require("./game-rows-kit.js");
const Rows = require("../../storage/game-rows.js");
const { HANDLERS, readTables } = require("../../storage/sqlite/game-rows.js");
const Migrations = require("../../storage/sqlite/migrations/index.js");
const Connection = require("../../storage/sqlite/connection.js");
const Generations = require("../../storage/sqlite/generations.js");
const Direct = require("../../storage/sqlite/direct.js");
const Games = require("../../storage/repositories/games.js");
const Heroes = require("../../storage/repositories/saved-heroes.js");
const Actors = require("../../storage/repositories/actors.js");
const { creatureOf } = require("../../engine/homebrew-kinds.js");
const Content = require("../../storage/repositories/content.js");
const BuiltIn = require("../../storage/built-in.js");
const Play = require("../../storage/play.js");
const { importFiles } = require("../../storage/compat/import.js");

const COMMIT = { principal: "system:commit", digest: "sha256:" + "0".repeat(64), result: "{}" };
let commands = 0;
// Commits a game as the server does: the text, and what that changes in the rows. rows: false leaves the whole of it to the database
async function save(storage, state, { gameId = "main", was, rows, ...more } = {}) {
  const at = (await Games.create(storage).listGames()).find(g => g.gameId === gameId), text = JSON.stringify(state);
  const made = await storage.call("game.commit", { games: [{ gameId, epoch: at.epoch, rev: at.rev, state: { savedAt: 1, text, ...((was || rows) && { rows: rows || Rows.changes(Rows.units(was), Rows.units(state)) }) }, ...more }], receipt: { ...COMMIT, gameId, command: "command-" + ++commands } });
  return made.games[0];
}
async function begun(t, states = { main: game() }) {
  const at = await installed(t), storage = await opened(t, at.dir), games = Games.create(storage), actors = Actors.create(storage);
  for (const [gameId, state] of Object.entries(states)) { await games.addGame({ gameId, ruleset: "5e-2014", layout: gameId === "main" ? "root" : "folder" }); await games.addState({ gameId, savedAt: 1, text: JSON.stringify(state) }); }
  return { ...at, storage, games, actors };
}
const same = (have, want, why) => assert.deepEqual(have, want.toSorted((a, b) => (JSON.stringify(a) < JSON.stringify(b) ? -1 : 1)), why);
const tablesOf = (file, gameId = "main") => raw(file, db => readTables(db, gameId)), textOf = (file, gameId = "main") => raw(file, db => db.prepare("SELECT payload FROM snapshots WHERE game_id = ?").get(gameId).payload);
const sound = async (actors, what, gameId = "main") => { const r = await actors.check(gameId); assert.deepEqual([r.state, r.wrong], ["ready", []], what); return r; };
const some = (rows, ...cols) => rows.map(r => cols.map(c => r[c])).sort((a, b) => (JSON.stringify(a) < JSON.stringify(b) ? -1 : 1)); // their order means nothing

// ---------- what stands where ----------
test("each table holds what it should, and the game can be put together again from them", async t => {
  const { file, actors } = await begun(t), g = tablesOf(file), state = game(), W = "sheet:wiz";
  await sound(actors);
  same(some(g.actors, "actor_id", "role", "name", "label", "race", "race_from", "companion_of", "hp", "hp_max", "temp_hp", "ac"), [
    ["sheet:captain", "monster", null, "The one in front", "Hobgoblin", "sheet", null, 40, 40, null, 18], ["sheet:guide", "npc", "Guide", null, "Human", "sheet", null, 4, 4, null, null], ["sheet:oak", "hero", "Oak", null, "Dwarf", "sheet", null, 28, 28, null, 17],
    [W, "hero", "Ember", null, "Elf", "sheet", null, 20, 31, 4, 12], ["sheet:wolf", "companion", "Snow", null, "Wolf", "sheet", "sheet:oak", 9, 11, null, null], ["token:t-lurker", "monster", null, "Shape", "Mire Lurker", "form", null, 30, 30, null, 14],
    ["token:t-rat", "monster", null, "Giant Rat 3", "Giant Rat", "name", null, 3, 7, null, 12], ["token:t-smith", "npc", "The Smith", null, null, null, null, null, null, null, null]]);
  same(some(g.actor_scores, "actor_id", "ability", "score", "save_proficient"), Object.keys(abil).sort().map(a => [W, a, abil[a], Number(saves[a])]));
  same(some(g.actor_skills, "skill", "proficiency"), [["arcana", 2], ["stealth", 0]]);
  same(some(g.actor_classes, "actor_id", "position", "listed", "class_id", "level", "subclass_id"), [["sheet:captain", 0, 0, "fighter", 4, null], ["sheet:oak", 0, 0, "fighter", 3, null], [W, 0, 1, "wizard", 5, "evocation"], [W, 1, 1, "cleric", 1, null]]);
  same(some(g.placements, "token_id", "actor_id", "map", "x", "size", "elevation", "hidden").slice(0, 3), [["t-captain", "sheet:captain", HALL, 0.6, 1, null, 0], ["t-lurker", "token:t-lurker", HALL, 0.9, 2, null, 1], ["t-oak", "sheet:oak", HALL, 0.3, 1, null, 0]]);
  same(some(g.encounters, "map", "number", "round", "turn", "waiting"), [[HALL, 4, 2, 1, 0]]);
  same(some(g.participants, "participant_id", "position", "token_id", "actor_id", "initiative", "is_hero", "hidden"), [["o-1", 0, "t-wiz", W, 17, 1, 0], ["o-2", 1, "t-lurker", "token:t-lurker", 12.5, 0, 1], ["o-3", 2, "t-rat", "token:t-rat", 9, 0, 0], ["o-4", 3, null, null, 1, 0, 0]]);
  same(some(g.purses, "purse_id", "place", "copper"), [["party", "party", 500], ["set-aside", "set-aside", 2000], [W, "actor", 1203]]);
  const held = g.held_items.toSorted((a, b) => (a.item_id < b.item_id ? -1 : 1));
  same(some(held, "item_id", "place", "name", "written_id", "quantity", "equipped", "attuned", "charges_max", "secret", "resolution"), [
    ["ground/d-gem", "ground", "Gem", null, null, null, null, null, 1, "free-text"], ["ground/d-key", "ground", "Iron Key", null, null, null, null, null, 0, "free-text"], ["party/p-1", "party", "Sealed Letter", null, 1, null, null, null, 1, "free-text"], ["party/p-2", "party", "Tent", null, 1, null, null, null, 0, "free-text"],
    ["sheet:oak/text/0", "actor", null, null, null, null, null, null, 0, "free-text"], [W + "/carried/0", "actor", "Silver Horn", null, 2, null, null, null, 0, "free-text"], [W + "/carried/1", "actor", "Odd Lamp", "custom:item:lamp", 1, null, null, null, 0, "unmatched"],
    [W + "/equipment/0", "actor", null, "dagger", null, null, null, null, 0, "unmatched"], [W + "/equipment/1", "actor", null, "chain-shirt", null, 1, null, null, 0, "unmatched"], [W + "/equipment/2", "actor", null, "wand-of-magic-missiles", null, null, 1, 7, 0, "unmatched"],
    [W + "/equipment/3", "actor", null, "rope", 3, null, null, null, 0, "unmatched"], [W + "/equipment/4", "actor", null, "no-such-thing", null, null, null, null, 0, "unmatched"], [W + "/equipment/5", "actor", "Home Blade", "home-blade", null, null, null, null, 0, "inline"], [W + "/notes/0", "actor", null, null, null, null, null, null, 0, "free-text"]]);
  assert.deepEqual([held[4].written, held.at(-1).written], [state.sheets[1].inventory, "A jar of moths"], "what somebody typed is kept as it is, and not taken apart");
  same(some(g.actor_spells, "actor_id", "written_id", "class_id", "status", "written"), [["sheet:oak", null, null, null, "Once a day: light"], [W, "shield", "wizard", "prepared", null], [W, "light", "wizard", "known", null], [W, "bless", "cleric", "granted", null]]);
  same(some(g.slot_pools, "counted", "pool", "level", "used", "maximum"), [["game", "slot:1", 1, 1, null], ["sheet", "slot:1", 1, 2, 4], ["sheet", "slot:2", 2, null, 3], ["sheet", "slot:3", 3, null, 3]], "a wizard of 5 and a cleric of 1 have the slots of a caster of 6");
  same(some(g.actor_resources, "actor_id", "counted", "resource", "used"), [[W, "game", "feature:x", 2], [W, "sheet", "feature:arcane-recovery", 1]]);
  same(some(g.effect_clocks, "clock_id", "map", "clock", "round"), [["main", HALL, 5, 2]]);
  same(some(g.concentrations, "concentration_id", "actor_id", "name", "visibility"), [["bless-1", W, "Bless", "public"]]);
  same(some(g.active_effects, "effect_id", "target_actor", "source_actor", "name", "stacking", "duration", "expires_at", "uses_left", "concentration_id", "secret"), [
    ["fx-1", "sheet:oak", W, "Bless", "highest", "rounds", 13, null, "bless-1", 0], ["fx-2", "token:t-rat", "token:t-lurker", "Slow Rot", null, null, null, 2, null, 1], ["fx-3", "sheet:oak", "token:t-lurker", "Unseen Mark", null, null, null, null, null, 1]]);
  same(some(g.actor_conditions, "actor_id", "token_id", "condition", "level", "written"), [["sheet:oak", "t-oak", "prone", null, null], [W, null, null, null, "tired"], ["token:t-rat", "t-rat", "exhaustion 2", 2, null], ["token:t-rat", "t-rat", "poisoned", null, null]]);
  // and back: to the letter, but for what is not covered
  const back = Rows.parts(g);
  assert.equal(JSON.stringify([back.sheets, back.tokens, back.fights]), JSON.stringify([state.sheets, state.tokens, state.init]));
  assert.deepEqual([back.party, back.counted, back.effects, back.clocks, back.concentration], [state.party, { wiz: state.fightUses.wiz }, state.effects.ledger.effects, state.effects.clocks, state.effects.concentration.by]);
  assert.deepEqual(Object.keys(back.ground), ["d-key", "d-gem"], "a thing that somebody took lies no longer there");
});

test("a hero without a name, an NPC without a race and a creature of no kind are found and explained, and stop nothing", async t => {
  const state = game();
  Object.assign(state.sheets[1], { name: "", race: null }); delete state.sheets[3].race; delete state.sheets[4].race; state.tokens.push({ id: "t-old", name: "Old", map: HALL, x: 0, y: 0 }); state.sheets.push(null, "x");
  const { actors, storage } = await begun(t, { main: state }), { notes } = await sound(actors);
  assert.deepEqual(notes.map(n => n.code + " " + n.at).sort(), ["KIND_MISSING sheet:captain", "NAME_MISSING sheet:oak", "NOT_COVERED sheets/5", "NOT_COVERED sheets/6", "RACE_MISSING sheet:guide", "RACE_MISSING sheet:oak", "RACE_MISSING token:t-smith", "ROLE_MISSING token:t-old"]);
  for (const { code } of notes) assert.match(Rows.NOTES[code], /^[A-Z].*\.$/);
  await save(storage, { ...state, map: CAVE }, { was: state }); await sound(actors);
  const { notes: good } = await begun(t).then(x => sound(x.actors));
  assert.deepEqual(good, [{ code: "RACE_MISSING", at: "token:t-smith" }], "a token without a sheet has no place for a race");
});

test("the rule is also the tables' own: a creature has no personal name, a companion is somebody's, and nothing points into another game", async t => {
  const { file } = await begun(t, { main: game(), "g-0000000001": game() });
  raw(file, db => {
    db.exec("PRAGMA foreign_keys = ON");
    for (const sql of ["UPDATE actors SET name = 'Bob' WHERE actor_id = 'token:t-rat'", "UPDATE actors SET label = 'x' WHERE actor_id = 'sheet:wiz'", "UPDATE actors SET companion_of = 'sheet:wiz' WHERE actor_id = 'sheet:guide'", "UPDATE actors SET role = 'villain'",
      "UPDATE placements SET actor_id = 'sheet:nobody'", "DELETE FROM actors WHERE actor_id = 'sheet:wiz'", "UPDATE purses SET copper = -1", "UPDATE purses SET place = 'party' WHERE place = 'actor'", "UPDATE held_items SET actor_id = NULL WHERE place = 'actor'", "UPDATE held_items SET actor_id = 'sheet:wiz' WHERE place = 'party'",
      "UPDATE held_items SET quantity = 0", "UPDATE held_items SET resolution = 'pinned'", "UPDATE actors SET hp = 'many'", "INSERT INTO actors (game_id, actor_id, position, source) VALUES ('g-nowhere', 'a', 0, 'sheet')"]) assert.throws(() => db.exec(sql), e => (e.errcode & 0xff) === 19, sql);
  });
});

// ---------- changes ----------
test("the same creature in two games is two, and a change, a new copy and the end of one leave the other alone", async t => {
  const second = "g-0000000001", { file, storage, actors } = await begun(t, { main: game(), [second]: game() }), next = game();
  next.sheets[0].hp = 1; next.tokens.splice(3, 1); next.effects.ledger.effects.splice(1, 1);
  await save(storage, next, { gameId: second, was: game() });
  await sound(actors, "main"); await sound(actors, "second", second);
  assert.deepEqual([tablesOf(file), tablesOf(file, second)].map(g => [g.actors.find(a => a.actor_id === "sheet:wiz").hp, g.actors.length]), [[20, 8], [1, 7]]);
  // an older copy is put in the place of the game
  await save(storage, game(), { gameId: second, replaced: true }); await sound(actors, "again", second);
  assert.deepEqual(tablesOf(file, second).actors.map(a => ({ ...a, game_id: 0 })), tablesOf(file).actors.map(a => ({ ...a, game_id: 0 })));
  const at = (await Games.create(storage).listGames()).find(g => g.gameId === second), main = (await Games.create(storage).listGames()).find(g => g.gameId === "main");
  await storage.call("game.commit", { games: [{ gameId: "main", epoch: main.epoch, rev: main.rev }], removed: [{ gameId: second, epoch: at.epoch, rev: at.rev }], receipt: { ...COMMIT, gameId: "main", command: "command-delete" } });
  assert.ok(Object.values(tablesOf(file, second)).every(r => !r.length)); await sound(actors, "the other after a commit that changed nothing in it");
});

test("only what changed is written, and a thing that goes from hand to hand is never in two places", async t => {
  const { file, storage, actors } = await begun(t); let was = game();
  const step = async (what, change, most) => {
    const next = copyOf(was); change(next);
    const { put, drop } = Rows.changes(Rows.units(was), Rows.units(next));
    assert.ok(put.length + drop.length <= most, what + ": " + JSON.stringify([put.map(r => r[0]), drop]));
    await save(storage, next, { was }); await sound(actors, what); was = next;
    const horns = tablesOf(file).held_items.filter(i => i.name === "Silver Horn"); assert.equal(horns.reduce((n, i) => n + (i.quantity ?? 1), 0), 2, what);
    return horns.map(i => [i.place, i.actor_id]);
  };
  await step("chat", s => { s.chat = ["hello"]; }, 0);
  await step("a step", s => { s.tokens[0].x = 0.26; }, 1);
  await step("a wound", s => { s.sheets[0].hp--; }, 1);
  await step("the next turn", s => { s.init[HALL].turn = 2; }, 1);
  assert.deepEqual(await step("to the party", s => { const [horn] = s.sheets[0].carried.splice(0, 1); s.party.items.push({ id: "p-3", ...horn, shown: true }); }, 4), [["party", null]]);
  assert.deepEqual(await step("to the other hero", s => { const { id, shown, ...horn } = s.party.items.pop(); s.sheets[1].carried = [horn]; }, 3), [["actor", "sheet:oak"]]);
  assert.deepEqual(await step("onto the ground", s => { delete s.sheets[1].carried; for (const id of ["d-1", "d-2"]) s.things[id] = { map: HALL, x: 0.5, y: 0.5, kind: "item", name: "Silver Horn" }; }, 4), [["ground", null], ["ground", null]]);
  await step("everybody leaves", s => { s.sheets = []; s.tokens = []; s.init = {}; delete s.effects; }, 100);
});

// a random game after another, each saved as what changed since the one before
test("whatever a saved game holds, its rows are made and give it back, or say that they cannot", { timeout: 120000 }, async t => {
  const db = Connection.openDatabase(sqlite, path.join(folder(t), "x.sqlite"), { create: true }); t.after(() => db.close());
  Migrations.applyMigrations(db, Migrations.loadMigrations()); db.exec("PRAGMA synchronous = OFF");
  const storage = Direct.over(db); await Games.create(storage).addGame({ gameId: "main", ruleset: "5e-2014", layout: "root" });
  const spoil = spoiler(20260105);
  let was = null;
  for (let i = 0; i < 250; i++) {
    const next = JSON.parse(JSON.stringify(i % 25 ? { ...game(), ...Object.fromEntries(Object.entries(game()).map(([k, v]) => [k, spoil(v)])) } : game()));
    await save(storage, next, { was });
    const r = await storage.call("rows.check", { gameId: "main" });
    assert.deepEqual([r.state, r.wrong], ["ready", []], "game " + i + ": " + JSON.stringify(next).slice(0, 2000));
    was = next;
  }
  assert.equal((await storage.call("database.check")).ok, true);
});

// ---------- both or neither ----------
for (const fault of ["exit-at:INSERT INTO held_items", "exit-at:DELETE FROM actors", "exit-at:INSERT INTO receipts", "exit-before-commit", "no-room"]) test("a change that is not committed leaves the saved game and its rows as they were: " + fault, async t => {
  const { dir, file, storage } = await begun(t); await storage.close();
  const text = textOf(file), rows = JSON.stringify(tablesOf(file)), broken = await opened(t, dir, { fault }), next = game();
  next.sheets[0].carried.pop(); next.tokens = next.tokens.filter(k => k.id !== "t-smith"); next.party.items.push({ id: "p-9", name: "Net".repeat(20000), qty: 1 });
  await assert.rejects(save(broken, next, { was: game() }));
  await broken.close();
  assert.deepEqual([textOf(file), JSON.stringify(tablesOf(file))], [text, rows]);
  const s = await opened(t, dir); await sound(Actors.create(s)); await save(s, next, { was: game() }); await sound(Actors.create(s));
});

test("rows that cannot be written do not keep the game from being saved; they are gone, nobody reads them, and they are made again", async t => {
  const { file, storage, actors } = await begun(t), next = { ...game(), map: CAVE }, bad = { put: [["placements", Rows.TABLES.placements.cols.map(c => ({ token_id: "t", position: 0, actor_id: "sheet:nobody", rest: "{}" })[c] ?? null)]], drop: [] };
  assert.equal((await save(storage, next, { rows: bad })).rowsFailed, true);
  assert.equal(JSON.parse(textOf(file)).map, CAVE);
  const seen = await actors.check("main"); assert.deepEqual([seen.state, seen.problem, seen.wrong], ["failed", "CONSTRAINT", []]);
  assert.ok(Object.values(tablesOf(file)).every(r => !r.length));
  await assert.rejects(actors.dm().listActors("main"), refusal("ROWS_OUTDATED"));
  assert.equal((await save(storage, game(), { was: next })).rowsFailed, true, "not made from half of it");
  assert.deepEqual(await actors.rebuild("main"), { made: true, state: "ready" }); await sound(actors);
  assert.deepEqual(await actors.rebuild("main"), { made: false, state: "ready" });
});

// ---------- making them again ----------
const TROUBLE = { missing: "DELETE FROM $", "of another version": "UPDATE game_rows SET format = 99", "of an earlier moment": "UPDATE game_rows SET rev = rev + 5", "of the game before an older copy": "UPDATE game_rows SET epoch = epoch + 1" };
for (const [what, sql] of Object.entries(TROUBLE)) test("rows that are " + what + " are never read, and are made again when the game is opened, also after that was interrupted", async t => {
  const source = folder(t), dir = path.join(folder(t), "data"); Kit.small(source); fs.writeFileSync(path.join(source, "state.json"), JSON.stringify(game()));
  await importFiles(source, dir, { activate: true }); await (await Play.open(dir)).close();
  const file = Generations.databaseFile(dir, Generations.inspect(dir).generation), good = JSON.stringify(tablesOf(file));
  raw(file, db => { if (what === "missing") for (const n of [...Object.keys(Rows.TABLES).toReversed(), "game_rows"]) db.exec(sql.replace("$", n)); else { db.exec(sql); db.exec("UPDATE actors SET hp = 999"); } });
  let s = await opened(t, dir); const state = (await Actors.create(s).check("main")).state; assert.equal(state, what === "missing" ? "missing" : "outdated");
  await assert.rejects(Actors.create(s).dm().listActors("main"), refusal("ROWS_OUTDATED")); await s.close();
  for (const fault of ["exit-at:INSERT INTO placements", "exit-before-commit"]) { // the worker is lost halfway
    s = await opened(t, dir, { fault }); await assert.rejects(Actors.create(s).rebuild("main")); await s.close();
    s = await opened(t, dir); assert.equal((await Actors.create(s).check("main")).state, state, "as it was"); await s.close();
  }
  await (await Play.open(dir)).close();
  s = await opened(t, dir); await sound(Actors.create(s)); assert.equal(JSON.stringify(tablesOf(file)), good);
  const rev = (await Games.create(s).listGames()).find(g => g.gameId === "main").rev; assert.equal(raw(file, db => db.prepare("SELECT rev FROM game_rows WHERE game_id = 'main'").get().rev), rev);
});

test("the check finds a row that was changed, taken away or put in behind its back", async t => {
  const { file, storage, dir } = await begun(t); await storage.close();
  for (const [table, sql] of [["actors", "UPDATE actors SET hp = 1 WHERE actor_id = 'sheet:wiz'"], ["held_items", "DELETE FROM held_items WHERE item_id = 'party/p-1'"], ["actor_resources", "INSERT INTO actor_resources (game_id, actor_id, counted, resource, used) VALUES ('main', 'sheet:oak', 'sheet', 'x', 1)"]]) {
    const copy = path.join(path.dirname(file), "copy.sqlite"); fs.copyFileSync(file, copy);
    const r = raw(copy, db => { db.exec(sql); return HANDLERS["rows.check"](db, { gameId: "main" }); });
    assert.equal(r.state, "ready"); assert.ok(r.wrong.some(w => w.startsWith(table + ":")), JSON.stringify(r)); fs.rmSync(copy);
  }
  const s = await opened(t, dir); await sound(Actors.create(s));
});

test("a database from before the tables gets them, empty, and its games are written into them when they are opened; whether or not the step before this one has tables", async t => {
  const { dir, file } = await installed(t, { steps: 3 });
  await assert.rejects(opened(t, dir), refusal("SCHEMA_OUTDATED"));
  const s = await opened(t, dir, { migrate: true }), actors = Actors.create(s);
  assert.deepEqual(s.health().applied, [4, 5, 6, 7, 8, 9, 10, 11, 12]);
  await Games.create(s).addGame({ gameId: "main", ruleset: "5e-2014", layout: "root" });
  assert.deepEqual(await actors.check("main"), { state: "none", problem: null, wrong: [], notes: [] });
  raw(file, db => db.prepare("INSERT INTO snapshots (game_id, format, saved_at, payload) VALUES ('main', 1, 1, ?)").run(JSON.stringify(game()))); // as an older program left it
  assert.equal((await actors.check("main")).state, "missing"); assert.equal((await actors.rebuild("main")).made, true); await sound(actors);
  // without a step 4, and with one that makes tables
  const steps = Migrations.loadMigrations(), mine = steps.find(m => m.name === "game-rows");
  for (const between of [[], [{ ...steps[3], sql: "CREATE TABLE rules_things (n INTEGER) STRICT;" }]]) {
    const db = Connection.openDatabase(sqlite, path.join(folder(t), "x.sqlite"), { create: true }); t.after(() => db.close());
    Migrations.applyMigrations(db, [...steps.slice(0, 3), ...between, mine].map((m, i) => ({ ...m, version: i + 1 })));
    assert.ok(db.prepare("SELECT 1 FROM sqlite_schema WHERE name = 'actors'").get());
  }
});

test("a database whose games have rows of the step before: they are taken away in an order that no foreign key minds, and written anew", async t => {
  const { file, storage } = await begun(t); await storage.close(); const names = ["game_rows", ...Object.keys(Rows.TABLES)], now = raw(file, db => names.map(n => [n, db.prepare(`SELECT * FROM ${n}`).all()])); assert.ok(now.every(([, rows]) => rows.length), "one of everything");
  const db = Connection.openDatabase(sqlite, path.join(folder(t), "x.sqlite"), { create: true }), steps = Migrations.loadMigrations(), of = steps.findIndex(m => m.name === "own-npcs-and-conditions"); t.after(() => db.close());
  Connection.configure(db); Migrations.applyMigrations(db, steps.slice(0, of));
  db.exec("INSERT INTO rulesets VALUES ('x', 'Test', 'test-core'); INSERT INTO games (game_id, ruleset_id, layout, metadata) VALUES ('main', 'x', 'root', '{}')");
  for (const [n, rows] of now) { const cols = db.prepare(`PRAGMA table_info(${n})`).all().map(c => c.name), put = db.prepare(`INSERT INTO ${n} (${cols}) VALUES (${cols.map(() => "?")})`); for (const r of rows) put.run(...cols.map(c => r[c])); }
  Migrations.applyMigrations(db, steps); for (const n of names) assert.equal(db.prepare(`SELECT count(*) AS n FROM ${n}`).get().n, 0, n);
  assert.deepEqual(db.prepare("PRAGMA foreign_key_check").all(), []); assert.equal(db.prepare("SELECT count(*) AS n FROM games").get().n, 1);
});

// ---------- which entry is meant ----------
test("an own condition and an NPC are tied to their entries, and a player is told of a condition only when its entry is not the DM's alone", async t => {
  const own = k => "hb-pier:condition:" + k, state = game(); state.tokens[1].conds = ["prone", own("tarred"), own("watched"), own("gone")]; Object.assign(state.sheets[2], { brew: "hb-pier:npc:snow" });
  const { storage, actors } = await begun(t, { main: state }), repo = Content.create(storage), { creatorId } = await repo.addCreator({ principal: "dm-1", name: "Pier" });
  const { release } = await repo.publish({ format: "diabolic-vtt-homebrew", schemaVersion: 1, source: { id: "pier" }, packVersion: "1.0.0", ruleset: "5e-2014", license: { id: "CC0-1.0", redistribution: "allowed" }, entries: [{ kind: "condition", id: "tarred", name: "Tarred", data: { does: ["speed-half"] } }, { kind: "condition", id: "watched", name: "Watched", dmOnly: true, data: {} }, { kind: "npc", id: "snow", name: "Snow", data: { race: "Wolf" } }] }, { principal: "dm-1", creatorId });
  assert.equal((await repo.setGameReleases({ gameId: "main", principal: "dm-1", releases: [release] })).status, "set"); await sound(actors, "with a collection");
  const of = async (side, id) => { const a = await side.readActor("main", id); return [a.conditions.map(c => [c.condition, c.resolution]), a.definition_key]; }, dm = actors.dm(), two = actors.player("Player Two");
  assert.deepEqual(await of(dm, "sheet:oak"), [[["prone", null], [own("tarred"), "pinned"], [own("watched"), "pinned"], [own("gone"), "unmatched"]], null]); assert.deepEqual((await of(two, "sheet:oak"))[0], [["prone", null], [own("tarred"), "pinned"]]);
  assert.equal((await of(dm, "sheet:wolf"))[1], "hb-pier:npc:snow"); const wolf = await two.readActor("main", "sheet:wolf"); assert.equal(wolf.name, "Snow"); assert.ok(!JSON.stringify(wolf).includes("hb-pier"));
});

test("an item, a spell or a creature is tied to an exact entry only where the game uses one, by its id or by exactly its name; nothing is guessed at", { timeout: 120000 }, async t => {
  const state = game(); state.sheets[0].build.equipment.push({ id: "srd-5-1:weapon:dagger" }, "Dagger", { name: "Dagger" }); state.sheets[1].carried = [{ name: "Dagger", qty: 1 }, { name: "Dagger of my aunt", qty: 1 }, { name: "dagger", qty: 1 }]; state.tokens[3].brew = "custom:monster:rat";
  const { storage, actors, file } = await begun(t, { main: state }), pins = () => Object.fromEntries(tablesOf(file).held_items.filter(i => i.written_id).map(i => [i.written_id, [i.resolution, i.definition_key, i.definition_kind]]));
  assert.ok(Object.values(pins()).every(([r, key]) => ["unmatched", "inline"].includes(r) && key === null));
  const [{ release }] = await BuiltIn.publishAll(storage, BuiltIn.load().filter(c => c.id === "srd-5-1"));
  assert.equal((await Content.create(storage).setGameReleases({ gameId: "main", principal: "dm-1", releases: [release] })).status, "set");
  await sound(actors, "looked up again when the game uses a collection");
  const now = pins();
  assert.deepEqual([now.dagger, now["srd-5-1:weapon:dagger"], now["chain-shirt"], now["no-such-thing"], now.Dagger, now["home-blade"], now["custom:item:lamp"]], [["pinned", "srd-5-1:weapon:dagger", "weapon"], ["pinned", "srd-5-1:weapon:dagger", "weapon"], ["pinned", "srd-5-1:armor:chain-shirt", "armor"],
    ["unmatched", null, null], ["unmatched", null, null], ["inline", null, null], ["unmatched", null, null]]);
  assert.deepEqual(tablesOf(file).held_items.filter(i => /dagger/i.test(i.name)).map(i => [i.list, i.name, i.resolution, i.definition_key, i.written_id]).sort(), [["carried", "Dagger of my aunt", "free-text", null, null], ["carried", "Dagger", "pinned", "srd-5-1:weapon:dagger", null],
    ["carried", "dagger", "free-text", null, null], ["equipment", "Dagger", "free-text", null, null]], "exactly that name, and in a list; not what somebody typed into the builder");
  assert.deepEqual(tablesOf(file).actor_spells.map(s => [s.written_id, s.resolution, s.definition_key]), [[null, "free-text", null], ["shield", "pinned", "srd-5-1:spell:shield"], ["light", "pinned", "srd-5-1:spell:light"], ["bless", "pinned", "srd-5-1:spell:bless"]]);
  // an entry of this table
  await save(storage, state, { was: state, custom: [{ key: "custom:weapon:dagger-1", position: 0, kind: "weapon", name: "Dagger", body: "{}" }] }); await sound(actors);
  assert.deepEqual(tablesOf(file).held_items.filter(i => i.list === "carried" && /dagger/i.test(i.name)).map(i => i.resolution), ["free-text", "free-text", "free-text"], "the table has one of that name too, so it could be either");
  const custom = [{ key: "custom:item:lamp", position: 0, kind: "item", name: "Odd Lamp", body: "{}" }, { key: "custom:monster:rat", position: 1, kind: "monster", name: "Rat", body: "{}" }];
  await save(storage, state, { was: state, custom }); await sound(actors);
  assert.deepEqual([pins()["custom:item:lamp"][0], tablesOf(file).actors.find(a => a.actor_id === "token:t-rat").resolution], ["custom", "custom"]);
  await save(storage, state, { was: state, custom: [] }); await sound(actors); assert.equal(pins()["custom:item:lamp"][0], "unmatched");
  await Content.create(storage).setGameReleases({ gameId: "main", principal: "dm-1", releases: [] }); await sound(actors); assert.equal(pins().dagger[0], "unmatched");
});

// ---------- who may be told ----------
test("the DM is told all, with a mark on what no player may know; a player only what the table knows and what is that player's own", async t => {
  const { actors } = await begun(t), dm = actors.dm(), one = actors.player("Player One"), two = actors.player("Player Two");
  const all = await dm.listActors("main"), seen = await one.listActors("main");
  assert.deepEqual(all.filter(a => a.dmOnly).map(a => a.actorId).sort(), ["sheet:guide", "token:t-lurker"], "one is hidden and one is on no map");
  assert.deepEqual((await dm.listActors("main", "monster")).map(a => [a.shownAs, a.race]).sort(), [["Giant Rat 3", "Giant Rat"], ["Shape", "Mire Lurker"], ["The one in front", "Hobgoblin"]]);
  assert.deepEqual(seen.map(a => a.actorId).sort(), all.filter(a => !a.dmOnly).map(a => a.actorId).sort());
  assert.deepEqual(seen.filter(a => a.mine).map(a => a.actorId), ["sheet:wiz"]);
  assert.deepEqual([...new Set(seen.flatMap(Object.keys))].sort(), ["actorId", "mine", "places", "role", "shownAs"], "no hit points and no kind of a creature");
  // one of them whole
  const oak = await two.readActor("main", "sheet:oak"), oakDm = await dm.readActor("main", "sheet:oak");
  assert.deepEqual([oak.name, oak.effects.map(e => [e.name, e.rounds_left]), oakDm.effects.map(e => [e.name, e.dmOnly])], ["Oak", [["Bless", 8]], [["Bless", false], ["Unseen Mark", true]]]);
  assert.ok(!JSON.stringify(oak).includes("lurker"), "nor who put it there");
  assert.deepEqual([(await two.readActor("main", "sheet:wolf")).name, await one.readActor("main", "sheet:wolf"), await actors.player("").readActor("main", "sheet:wolf").catch(e => e.code)], ["Snow", null, "INVALID_ARGUMENT"], "a companion is its hero's player's");
  for (const id of ["sheet:oak", "token:t-rat", "token:t-lurker", "sheet:nobody"]) assert.equal(await one.readActor("main", id), null, id);
  const ember = await one.readActor("main", "sheet:wiz"); assert.deepEqual([ember.classes.length, ember.items.length, ember.spells.length, ember.purse.copper, ember.concentration.length, ember.places.length], [2, 9, 3, 1203, 1, 1]);
  // who holds what
  const held = await one.listHoldings("main"), heldDm = await dm.listHoldings("main");
  assert.deepEqual([[...new Set(held.items.map(i => i.actorId ?? i.place))].sort(), held.items.filter(i => i.place === "party").map(i => i.name), held.purses.map(p => p.purseId)], [["party", "sheet:wiz"], ["Tent"], ["party", "sheet:wiz"]]);
  assert.deepEqual([heldDm.items.length, heldDm.items.filter(i => i.dmOnly).map(i => i.name).sort(), heldDm.purses.filter(p => p.dmOnly).map(p => p.purseId)], [14, ["Gem", "Iron Key", "Sealed Letter"], ["set-aside"]]);
  assert.deepEqual((await one.listHoldings("main", "sheet:oak")), { items: [], purses: [] });
  // who fights
  const [fight] = await one.listFights("main"), [fightDm] = await dm.listFights("main", HALL);
  assert.deepEqual([fight.order.map(o => o.id), fight.now, "number" in fight], [["o-1", "o-3"], null, false], "whose turn it is, is not told when nobody sees them");
  assert.deepEqual([fightDm.order.map(o => [o.id, o.dmOnly]), fightDm.now], [[["o-1", false], ["o-2", true], ["o-3", false], ["o-4", true]], "o-2"]);
  for (const what of [seen, held, fight, oak, ember]) for (const word of ["Lurker", "Shape", "Sealed", "Unseen", "Slow Rot", "dmOnly", "t-lurker"]) assert.ok(!JSON.stringify(what).includes(word), word);
});

test("nobody is asked for without saying who asks", async t => {
  const { storage, actors } = await begun(t);
  for (const op of ["actor.list", "holding.list", "fight.read"]) { await assert.rejects(storage.call(op, { gameId: "main" }), refusal("INVALID_ARGUMENT")); await assert.rejects(storage.call(op, { gameId: "main", reader: "player" }), refusal("INVALID_ARGUMENT")); }
  await assert.rejects(actors.player().listActors("main"), refusal("INVALID_ARGUMENT")); await assert.rejects(actors.dm().listActors("g-0000000009"), refusal("NOT_FOUND"));
});

// ---------- the saved heroes ----------
test("a saved hero is in rows too, without what only a game knows, and goes with its document", async t => {
  const { file, storage, actors, dir } = await begun(t), heroes = Heroes.create(storage), sheet = game().sheets[0], at = { savedAt: 1, seen: [] };
  await heroes.addHero({ heroId: "wiz", ...at, text: JSON.stringify({ version: 1, id: "wiz", player: "Player One", sheet }) }); await heroes.addHero({ heroId: "gone", removed: true, ...at, text: JSON.stringify({ version: 1, id: "gone", sheet: {}, removed: true }) });
  await heroes.addHero({ heroId: "old", ...at, text: JSON.stringify({ version: 1, id: "old", sheet: { id: "old", name: 7, cls: "A cook", inventory: "Spoons", items: null } }) });
  assert.deepEqual(await actors.checkHeroes(), []);
  const all = n => raw(file, db => db.prepare("SELECT * FROM " + n).all());
  same(some(all("hero_sheets"), "hero_id", "player", "name", "race", "level"), [["old", null, null, null, null], ["wiz", "Player One", "Ember", "Elf", 6]]);
  assert.deepEqual(["hero_scores", "hero_skills", "hero_items", "hero_spells"].map(n => all(n).length), [6, 2, 10, 3]);
  same(some(all("hero_classes"), "hero_id", "class_id", "level", "written"), [["old", null, null, "A cook"], ["wiz", "wizard", 5, null], ["wiz", "cleric", 1, null]]);
  await storage.close(); raw(file, db => db.exec("UPDATE hero_sheets SET format = 99 WHERE hero_id = 'wiz'; DELETE FROM hero_items WHERE hero_id = 'old'"));
  const s = await opened(t, dir), again = Actors.create(s);
  assert.deepEqual((await again.checkHeroes()).map(h => [h.heroId, h.state]), [["old", "different"], ["wiz", "outdated"]]);
  assert.deepEqual([await again.rebuildHeroes(), (await again.checkHeroes()).map(h => h.heroId)], [{ made: 1 }, ["old"]]);
});

test("an import says what is missing in a character, and refuses nothing for it", async t => {
  const source = folder(t), target = path.join(folder(t), "db"); Kit.small(source);
  const state = game(); state.sheets[1].name = ""; fs.writeFileSync(path.join(source, "state.json"), JSON.stringify(state));
  for (const status of ["imported", "unchanged"]) {
    const r = await importFiles(source, target);
    assert.deepEqual([r.status, r.blocked, r.asRows.failed, r.asRows.heroes, r.asRows.notes.filter(n => n.gameId === "main")], [status, false, [], [], [{ gameId: "main", code: "NAME_MISSING", at: "sheet:oak" }, { gameId: "main", code: "RACE_MISSING", at: "token:t-smith" }]]);
  }
});

test("which magic items are held and what each does, and who of a fight has which stat block; a player is told of neither what is a secret nor a block", { timeout: 120000 }, async t => {
  const state = game(); state.party.items.push({ id: "p-3", name: "Bag of Holding", qty: 1, shown: true }, { id: "p-4", name: "Ring of Jumping", qty: 1 }, { id: "p-5", name: "Grey Stone", qty: 1, shown: true });
  state.sheets[0].build.equipment.push({ id: "hb-pier:magic-item:grey-stone" }); state.tokens[3].brew = creatureOf((m => ({ name: m.name, data: m }))(require("../../catalogs/srd-5.1/monsters.json").find(m => m.id === "giant-rat"))).id;
  const { storage, actors } = await begun(t, { main: state }), repo = Content.create(storage), dm = actors.dm(), one = actors.player("Player One"), two = actors.player("Player Two");
  assert.deepEqual([await dm.listMagicItems("main"), await actors.listStatBlocks("main")], [[], []], "without a collection");
  const [{ release }] = await BuiltIn.publishAll(storage, BuiltIn.load().filter(c => c.id === "srd-5-1")), { creatorId } = await repo.addCreator({ principal: "dm-1", name: "Pier" });
  const own = await repo.publish({ format: "diabolic-vtt-homebrew", schemaVersion: 1, source: { id: "pier" }, packVersion: "1.0.0", ruleset: "5e-2014", license: { id: "CC0-1.0", redistribution: "allowed" }, entries: [{ kind: "magic-item", id: "grey-stone", name: "Grey Stone", dmOnly: true, data: { text: "It listens." } }] }, { principal: "dm-1", creatorId });
  assert.equal((await repo.setGameReleases({ gameId: "main", principal: "dm-1", releases: [release, own.release] })).status, "set"); await sound(actors);
  const all = await dm.listMagicItems("main"), of = list => list.map(i => [i.entry, i.holder ?? i.place, i.attuned]).sort();
  assert.deepEqual(of(all), [["Bag of Holding", "party", false], ["Grey Stone", "Ember", false], ["Grey Stone", "party", false], ["Ring of Jumping", "party", false], ["Wand of Magic Missiles", "Ember", true]]);
  assert.deepEqual(all.filter(i => i.dmOnly).map(i => i.entry).sort(), ["Grey Stone", "Grey Stone", "Ring of Jumping"]); const wand = all.find(i => i.entry === "Wand of Magic Missiles");
  assert.deepEqual([wand.collection, wand.rarities, wand.details.charges_max, wand.data.description.length > 0], ["System Reference Document 5.1", ["uncommon"], 7, true]);
  assert.deepEqual([of(await one.listMagicItems("main")), of(await two.listMagicItems("main"))], [[["Bag of Holding", "party", false], ["Wand of Magic Missiles", "Ember", true]], [["Bag of Holding", "party", false]]]);
  // what a player reads of an item whose entry is the DM's alone is what is written in it, and no more
  const told = JSON.stringify([await one.readActor("main", "sheet:wiz"), await one.listHoldings("main"), await one.listMagicItems("main")]); assert.ok(!told.includes(own.release) && !told.includes("It listens") && !/"definition(_key)?":"hb-pier/.test(told) && !told.includes("dmOnly"));
  assert.ok((await one.listHoldings("main")).items.filter(i => i.name === "Grey Stone").every(i => i.definition === null && i.resolution === "free-text")); assert.equal((await dm.listHoldings("main")).items.find(i => i.name === "Grey Stone").definition, "hb-pier:magic-item:grey-stone");
  const blocks = await actors.listStatBlocks("main", HALL); assert.deepEqual(blocks.map(b => [b.name, b.entry, b.map, b.data.type]), [["Giant Rat 3", "Giant Rat", HALL, "beast"]]); assert.deepEqual(await actors.listStatBlocks("main", CAVE), []);
  assert.ok(!("listStatBlocks" in one) && !("listStatBlocks" in dm)); await save(storage, state, { was: state, custom: [] }); await sound(actors);
});
