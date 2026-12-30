// Run from repository root: node --test app/tests/storage/saved-games.test.js
// Today's data folders into a new database and out again: the same files to the last byte, the same games on the unchanged server,
// what cannot be read kept and named, and nothing half done after a crash. The source is only read.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { importFiles } = require("../../storage/compat/import.js");
const { exportFiles, compareFolders } = require("../../storage/compat/export.js");
const { discover } = require("../../storage/compat/discover.js");
const Generations = require("../../storage/sqlite/generations.js");
const Games = require("../../storage/repositories/games.js");
const Setups = require("../../storage/repositories/room-setups.js");
const Files = require("../../storage/repositories/files.js");
const Heroes = require("../../storage/repositories/saved-heroes.js");
const Imports = require("../../storage/repositories/imports.js");
const Fixture = require("../storage-fixture-kit.js");
const Kit = require("./saved-games-kit.js");
const { folder, opened, raw, tree, child, wasKilled, refusal } = require("./storage-kit.js");
const { put, sha, idOf, PNG } = Kit;

const NOTHING_LOST = { different: [], missing: [], extra: [] };
const lost = ({ different, missing, extra }) => ({ different, missing, extra });
// { root, source, target, out }: folders of one test; make fills the source
function place(t, make = Kit.small) { const root = folder(t), at = n => path.join(root, n); fs.mkdirSync(at("source")); make(at("source")); return { root, source: at("source"), target: at("target"), out: at("out") }; }
const codes = (r, blocking) => r.issues.filter(i => i.blocking === blocking).map(i => i.code).sort();
// everything in a generation but its own names and dates
function rowsOf(file) {
  const own = new Set(["run_id", "installation_id", "generation_id", "created_at", "applied_at", "started_at", "finished_at"]);
  return raw(file, db => Object.fromEntries(db.prepare("SELECT name FROM sqlite_schema WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name").all().map(({ name }) =>
    [name, db.prepare("SELECT * FROM " + name).all().map(r => JSON.stringify(Object.entries(r).filter(([k]) => !own.has(k)))).sort()])));
}

test("an installation made by the server itself goes in and comes out the same, and the server shows the same games, heroes, rooms and pictures", async t => {
  const f = await Fixture.build(t), key = { "x-game-key": f.second.dmKey };
  const bytes = async url => { const r = await fetch(f.s.base + url); return [url, r.status, r.headers.get("content-type"), sha(Buffer.from(await r.arrayBuffer()))]; };
  const shown = async () => {
    await f.settled();
    const dm = await f.screen("dm", "Test DM"), me = { "x-connection": dm.id }, heroes = await f.get("/api/saved-heroes", me), rooms = [];
    for (const map of [f.maps.LANDING, f.maps.CELLAR]) rooms.push((await f.get("/api/map-configuration?map=" + encodeURIComponent(map), me)).configuration);
    const out = { games: await f.get("/api/games", key), heroes, rooms, backups: await f.get("/api/v1/game/backups", me), pictures: [await bytes(f.pictures.ada), ...await Promise.all(heroes.heroes.filter(h => h.picture).map(h => bytes(h.picture)))] };
    await f.close(dm); await f.settled();
    return out;
  };
  const seen = await shown(), before = await f.capture();
  assert.deepEqual([seen.games.games.length, seen.heroes.heroes.length, seen.pictures.length > 1, seen.pictures[0][1], seen.backups.length, seen.rooms.map(r => r.doorIds)], [2, 2, true, 200, 1, [["landing-gate", "secret-panel"], ["cellar-shade"]]]);
  await f.s.stop();
  for (const file of [f.stateFile, f.second.stateFile]) fs.rmSync(file + ".tmp", { force: true }); // on Windows a server that is stopped is ended at once, also while it writes one
  const target = path.join(f.root, "target"), out = path.join(f.root, "out"), was = tree(f.data);
  const r = await importFiles(f.data, target, { activate: true });
  assert.deepEqual([r.status, r.activated, r.blocked, codes(r, true), codes(r, false)], ["imported", true, false, [], ["FIRST_GAME_CAMPAIGN", "PICTURE_MISSING"]]);
  assert.equal(r.counts.games, 2); assert.equal(r.counts.heroes, 2); assert.equal(r.counts.backups, 1);
  assert.deepEqual(tree(f.data), was, "the source is as it was");
  await exportFiles(target, out);
  assert.deepEqual(compareFolders(f.data, out), { same: Object.keys(Fixture.listFiles(f.data)).length, json: [], left: [], ...NOTHING_LOST });
  assert.deepEqual(Fixture.listFiles(out), Fixture.listFiles(f.data));
  // the very same server program on the exported folder
  fs.renameSync(f.data, path.join(f.root, "first")); fs.renameSync(out, f.data);
  await f.s.start();
  assert.deepEqual(await shown(), seen);
  assert.deepEqual(await f.capture(), before);
  await f.post("/api/games/" + f.second.id + "/resume", {}, key);
  assert.equal(JSON.parse(fs.readFileSync(path.join(f.data, "games/active.json"), "utf8")).id, f.second.id, "the other game opens with its key");
});

test("both layouts, saves of every earlier version, unknown fields, odd names and files: the same to the last byte", async t => {
  const p = place(t, Kit.installation), was = tree(p.source), r = await importFiles(p.source, p.target, { activate: true });
  assert.deepEqual(codes(r, true), []);
  assert.deepEqual(codes(r, false), ["BACKUP_UNREADABLE", "FIRST_GAME_CAMPAIGN", "PICTURE_MISSING", "SET_ASIDE", "UNKNOWN_FILE"]);
  const n = Kit.VERSIONS.length;
  assert.deepEqual(r.counts, { games: n + 1, states: n + 1, setups: 2, mapNames: 2, customEntries: 2 + JSON.parse(Kit.save("v0.7.0")).customContent.length, backups: 4, heroes: 2, files: r.counts.files });
  const done = await exportFiles(p.target, p.out), all = Object.keys(Fixture.listFiles(p.source)).length;
  assert.deepEqual(tree(p.source), was);
  const c = compareFolders(p.source, p.out);
  assert.deepEqual(lost(c), NOTHING_LOST);
  assert.deepEqual([c.same, c.json, c.left.length, done.files], [all - Kit.LEFT_OUT, [], Kit.LEFT_OUT, all - Kit.LEFT_OUT]);
  if (process.platform !== "win32") assert.equal(fs.statSync(path.join(p.out, "auth.json")).mode & 0o777, 0o600);
  for (const f of ["backups/game-2026-01-01T00-00-00-000Z.json", "state.json", "games/active.json"]) assert.equal(fs.statSync(path.join(p.out, f)).mtime.getTime(), fs.statSync(path.join(p.source, f)).mtime.getTime(), f + " keeps its date");
  // out and in again gives the same rows
  const second = path.join(p.root, "second"), again = await importFiles(p.out, second, { activate: true }), strip = rows => { const { import_files, import_runs, ...rest } = rows; return rest; };
  assert.deepEqual(strip(rowsOf(Generations.databaseFile(second, again.generation))), strip(rowsOf(Generations.databaseFile(p.target, r.generation))));
});

test("through the repositories: games, their documents, rooms, entries, files, backups and heroes, without the secrets", async t => {
  let made; const p = place(t, dir => { made = Kit.installation(dir); });
  await importFiles(p.source, p.target, { activate: true });
  const s = await opened(t, p.target), games = Games.create(s), setups = Setups.create(s), files = Files.create(s), heroes = Heroes.create(s);
  const list = await games.listGames(), main = await games.readGame("main");
  assert.deepEqual(list.map(g => [g.gameId, g.layout, g.ruleset, g.rev, g.epoch]), [...Kit.VERSIONS.map((_, i) => [idOf(i), "folder", "5e-2014", 0, 1]), ["main", "root", "5e-2014", 0, 1]]);
  assert.ok(!Object.values(Kit.SECRETS).some(x => JSON.stringify(list).includes(x)), "a list of games has no code and no key");
  assert.deepEqual(await games.readAccess("main"), { joinCode: Kit.SECRETS.joinCode, dmKeyHash: Kit.SECRETS.keyHash });
  assert.deepEqual(JSON.parse(main.record).colour, { of: ["the", "cover"] });
  assert.deepEqual(JSON.parse((await games.readState("main")).text), made.state);
  assert.equal((await games.readActive()).gameId, idOf(2));
  // the same key in two games
  const [here, there] = [await games.listCustomEntries("main"), await games.listCustomEntries(idOf(2))];
  assert.deepEqual([here[0].key, there[0].key, JSON.parse(here[0].body).homemade, JSON.parse(there[0].body).text], ["custom:item:rope-aaaaaa", "custom:item:rope-aaaaaa", { by: ["Mira", null, -1.5] }, "Another rope."]);
  assert.deepEqual((await setups.listSetups("main")).map(x => x.map).sort(), [made.hall, made.mine].sort());
  assert.deepEqual(JSON.parse((await setups.readSetup("main", sha(made.hall))).text).laterField, [1, 2.5, "\u00e9 e\u0301"]);
  assert.deepEqual((await setups.listNames("main")).map(x => x.name), ["My cave", "Not there \ud83d\ude00"]);
  assert.deepEqual((await files.listBackups("main")).map(b => [b.kind, b.readable]), [["manual", false], ["before-reset", true], ["before-restore", true], ["manual", true]]);
  const pictures = []; for await (const f of files.listFiles({ gameId: "main", kind: "token-picture" })) pictures.push([f.path, f.bytes]);
  assert.deepEqual(pictures, [["uploads/a..b 'c' #1 %41.png", PNG.length + 1], ["uploads/ab12-mira \u00e9.png", PNG.length], ["uploads/empty.png", 0]]);
  assert.deepEqual((await heroes.listHeroes()).map(h => [h.heroId, h.removed, !!h.picturePath]), [["hero-1", false, true], ["hero-2 \u00e9", true, false]]);
  assert.deepEqual((await heroes.readHero("hero-1")).seen.map(x => x.gameId), ["main", "g-deletedgam"]);
  assert.equal(await games.readGame("g-0000000000"), null);
  assert.equal(await games.readState("g-0000000000"), null);
  await assert.rejects(games.addGame({ gameId: "main", layout: "root", ruleset: "5e-2014" }), refusal("CONSTRAINT"));
  assert.equal((await s.call("database.check")).ok, true);
});

test("the same files again change nothing; other files make another database beside it; one in use is not replaced", async t => {
  const p = place(t), first = await importFiles(p.source, p.target), was = rowsOf(Generations.databaseFile(p.target, first.generation));
  assert.deepEqual([first.status, first.activated, Generations.inspect(p.target).state], ["imported", false, "recovery"]);
  const again = await importFiles(p.source, p.target);
  assert.deepEqual([again.status, again.generation], ["unchanged", first.generation]);
  assert.deepEqual(rowsOf(Generations.databaseFile(p.target, first.generation)), was);
  const elsewhere = path.join(p.root, "elsewhere"), other = await importFiles(p.source, elsewhere);
  assert.deepEqual(rowsOf(Generations.databaseFile(elsewhere, other.generation)), was, "the same source gives the same rows");
  assert.equal((await importFiles(p.source, p.target, { activate: true })).activated, true);
  await assert.rejects(importFiles(p.source, p.target, { activate: true }), refusal("ALREADY_INITIALISED"));
  put(p.source, "uploads/b.png", PNG);
  const next = await importFiles(p.source, p.target), now = Generations.inspect(p.target);
  assert.deepEqual([next.status, now.generation, now.generations.length], ["imported", first.generation, 2]);
  // a stored file that was changed is noticed by the next look, and by an export
  const stored = path.join(p.target, "db/assets/sha256", sha(PNG).slice(0, 2), sha(PNG));
  fs.writeFileSync(stored, "x");
  await assert.rejects(importFiles(p.source, p.target), refusal("DATABASE_DAMAGED"));
  await assert.rejects(exportFiles(p.target, p.out), refusal("DATABASE_DAMAGED"));
  assert.ok(!fs.existsSync(p.out) && !fs.readdirSync(p.root).some(n => n.includes("unfinished")));
});

test("a database that lost its marker after it was played on is not taken for an import that was never used", async t => {
  const p = place(t);
  await importFiles(p.source, p.target, { activate: true });
  await (await opened(t, p.target)).close();
  fs.unlinkSync(path.join(p.target, "db/active.json"));
  await assert.rejects(importFiles(p.source, p.target), refusal("RECOVERY_NEEDED"));
});

const G = "games/" + idOf(1) + "/", DEEP = "[".repeat(1001) + "]".repeat(1001);
const damage = {
  "a saved game cut short": ["state.json", d => put(d, "state.json", '{"chat":[{"text":"' + Kit.SECRETS.chat), "STATE_UNREADABLE"],
  "an empty saved game": ["state.json", d => put(d, "state.json", ""), "STATE_UNREADABLE"],
  "a saved game that is a list": [G + "state.json", d => put(d, G + "state.json", "[]"), "STATE_UNREADABLE"],
  "a saved game that is not UTF-8": ["state.json", d => put(d, "state.json", Buffer.from([123, 34, 255, 34, 58, 49, 125])), "STATE_UNREADABLE"],
  "a saved game nested too deep": ["state.json", d => put(d, "state.json", '{"a":' + DEEP + "}"), "STATE_UNREADABLE"],
  "a record cut short": [G + "game.json", d => put(d, G + "game.json", '{"joinCode":"' + Kit.SECRETS.joinCode), "RECORD_UNREADABLE"],
  "the first game's record cut short": ["games/main/game.json", d => put(d, "games/main/game.json", "{"), "RECORD_UNREADABLE"],
  "a record with a key twice": [G + "game.json", d => put(d, G + "game.json", JSON.stringify(Kit.record(idOf(1))).replace("{", '{"name":"x",')), "JSON_AMBIGUOUS"],
  "a game without a record": [G + "game.json", d => fs.unlinkSync(path.join(d, G + "game.json")), "GAME_WITHOUT_RECORD"],
  "two folders with one game's id": ["games/" + idOf(5) + "/game.json", d => { put(d, "games/" + idOf(5) + "/game.json", Kit.asServer(Kit.record(idOf(1)))); put(d, "games/" + idOf(5) + "/state.json", "{}"); }, "GAME_ID_CONFLICT"],
  "a game whose campaign is gone": [G + "campaign", d => fs.rmSync(path.join(d, G + "campaign"), { recursive: true }), "CAMPAIGN_MISSING"],
  "a campaign for another ruleset": [G + "campaign/campaign.json", d => put(d, G + "campaign/campaign.json", { ruleset: "5e-2024" }), "RULESET_UNKNOWN"],
  "a room setup cut short": [Kit.setupPath("/content/x.png"), d => put(d, Kit.setupPath("/content/x.png"), "{"), "SETUP_UNREADABLE"],
  "map names that are no names": ["map-names.json", d => put(d, "map-names.json", { a: 1 }), "MAP_NAMES_UNREADABLE"],
  "a note of the running game that names none": ["games/active.json", d => put(d, "games/active.json", { id: "g-abcdefghij" }), "ACTIVE_MISSING"],
  "a note of the running game cut short": ["games/active.json", d => put(d, "games/active.json", "{"), "ACTIVE_UNREADABLE"],
  "a hero cut short": [Kit.heroPath("hero-1"), d => put(d, Kit.heroPath("hero-1"), '{"version":1'), "HERO_UNREADABLE"],
  "a hero twice": ["saved-heroes/" + "0".repeat(32) + ".json", d => put(d, "saved-heroes/" + "0".repeat(32) + ".json", Kit.hero("hero-1", { player: "Older" })), "HERO_ID_TWICE"],
  "a hero under another's name": ["saved-heroes/" + "0".repeat(32) + ".json", d => put(d, "saved-heroes/" + "0".repeat(32) + ".json", Kit.hero("hero-9")), "HERO_FILE_NAME"],
  "sign-in records cut short": ["auth.json", d => put(d, "auth.json", '{"sessions":[{"hash":"' + Kit.SECRETS.signIn), "SIGN_IN_UNREADABLE"],
  "a link": ["uploads/link.png", d => fs.symlinkSync(path.join(d, process.platform === "win32" ? "games" : "uploads/a.png"), path.join(d, "uploads/link.png"), "junction"), "LINK"] // on Windows only a folder may have one without more rights
};
for (const [name, [at, spoil, code]] of Object.entries(damage)) test(name + ": named, kept whole, and the database is not put in use", async t => {
  const p = place(t, d => { Kit.small(d); spoil(d); }), was = tree(p.source), r = await importFiles(p.source, p.target, { activate: true });
  assert.deepEqual(r.issues.filter(i => i.blocking).map(i => [i.code, i.path]), [[code, at]]);
  assert.deepEqual([r.blocked, r.activated], [true, false]);
  assert.ok(!Object.values(Kit.SECRETS).some(x => JSON.stringify(r).includes(x)), "the report shows nothing of the file");
  await assert.rejects(Generations.recover(p.target, r.generation), refusal("IMPORT_BLOCKED"));
  assert.equal((await importFiles(p.source, p.target)).status, "unchanged");
  // the original is with the issue, and an export has it where it was
  const file = path.join(p.source, at), bytes = code !== "LINK" && fs.existsSync(file) && fs.statSync(file).isFile() ? fs.readFileSync(file) : null;
  const [{ digest }] = raw(Generations.databaseFile(p.target, r.generation), db => db.prepare("SELECT digest FROM migration_issues WHERE blocking = 1").all());
  assert.equal(digest, bytes?.length && !["RULESET_UNKNOWN"].includes(code) || code === "RULESET_UNKNOWN" ? "sha256:" + sha(bytes) : null);
  if (digest) assert.deepEqual(fs.readFileSync(path.join(p.target, "db/assets/sha256", digest.slice(7, 9), digest.slice(7))), bytes);
  await exportFiles(p.target, p.out);
  assert.deepEqual(lost(compareFolders(p.source, p.out)), NOTHING_LOST);
  assert.deepEqual(tree(p.source), was);
});

test("a folder whose own database, with the installed homebrew, cannot be read is not put in use, and stays as it was", async t => {
  const p = place(t, d => { Kit.small(d); put(d, "db/active.json", '{"format":'); }), was = tree(p.source), r = await importFiles(p.source, p.target, { activate: true });
  assert.deepEqual(r.issues.filter(i => i.blocking).map(i => [i.code, i.path]), [["COLLECTIONS_UNREADABLE", "db"]]);
  assert.deepEqual([r.blocked, r.activated], [true, false]);
  await assert.rejects(Generations.recover(p.target, r.generation), refusal("IMPORT_BLOCKED"));
  assert.deepEqual(tree(p.source), was);
});

test("what is odd and harmless is told, kept and blocks nothing", async t => {
  const p = place(t, d => {
    Kit.small(d);
    const text = Kit.save("v0.5.0").toString();
    put(d, "state.json", text.trimEnd().replace(/}$/, ',"big":12345678901234567890,"twice":1,"twice":2,"customContent":[{"id":"BAD"},7]}'));
    put(d, "games/main/game.json", JSON.stringify(Kit.record("main")));                     // on one line
    put(d, Kit.heroPath("hero-1"), JSON.stringify(Kit.hero("hero-1"), null, 1));
    put(d, "map-configs/" + "a".repeat(64) + ".json", Kit.setup("/content/y.png"));           // under a name that is not its own
    put(d, G + "map-names.json", "{}");
  });
  const r = await importFiles(p.source, p.target, { activate: true });
  assert.deepEqual([codes(r, true), codes(r, false)], [[], ["CUSTOM_ENTRIES_LEFT", "FIRST_GAME_CAMPAIGN", "KEY_TWICE", "NUMBER_INEXACT", "SETUP_ELSEWHERE"]]);
  assert.deepEqual([r.otherSpacing.sort(), r.leftOut], [["games/main/game.json", Kit.heroPath("hero-1")], [G + "map-names.json"]]);
  await exportFiles(p.target, p.out);
  const c = compareFolders(p.source, p.out);
  assert.deepEqual([lost(c), c.json.sort(), c.left], [NOTHING_LOST, ["games/main/game.json", Kit.heroPath("hero-1")], [G + "map-names.json"]]);
  assert.ok(fs.readFileSync(path.join(p.out, "state.json")).equals(fs.readFileSync(path.join(p.source, "state.json"))));
});

test("only the first game, only games of their own folders, and nothing at all", async t => {
  const one = place(t, d => put(d, "state.json", Kit.save("v0.4.0"))), r = await importFiles(one.source, one.target);
  assert.deepEqual([r.counts.games, r.active, r.blocked], [1, "main", false]);
  await exportFiles(one.target, one.out);
  assert.deepEqual(Object.keys(Fixture.listFiles(one.out)), ["state.json"], "no record and no note are made up");
  const two = place(t, d => { put(d, G + "game.json", Kit.asServer(Kit.record(idOf(1)))); put(d, G + "campaign/a.md", "a"); }), q = await importFiles(two.source, two.target);
  assert.deepEqual([q.counts.games, q.counts.states, q.active, codes(q, false)], [1, 0, null, ["ACTIVE_NOT_SAID"]], "no first game is made up, and a game that was never opened has no state");
  const none = place(t, () => {});
  await assert.rejects(importFiles(none.source, none.target), refusal("NOT_FOUND"));
  assert.ok(!fs.existsSync(none.target));
});

test("a name that is not UTF-8: its contents are kept, its name cannot be, and that blocks", { skip: process.platform !== "linux" && "only Linux has such names" }, async t => {
  const p = place(t, d => { Kit.small(d); fs.writeFileSync(Buffer.concat([Buffer.from(path.join(d, "uploads") + "/x"), Buffer.from([255]), Buffer.from(".png")]), "odd"); });
  const r = await importFiles(p.source, p.target);
  assert.deepEqual(r.issues.filter(i => i.blocking).map(i => [i.code, i.path]), [["NAME_UNREADABLE", "uploads/x%ff.png"]]);
  assert.equal(fs.readFileSync(path.join(p.target, "db/assets/sha256", sha("odd").slice(0, 2), sha("odd")), "utf8"), "odd");
});

test("a very large save goes in and out whole", async t => {
  const line = i => ({ id: "c" + i, who: "Player One", text: "Line " + i + " \u00e9\ud83d\ude00 " + "x".repeat(300), at: i / 7 });
  const p = place(t, d => put(d, "state.json", { ...JSON.parse(Kit.save("v0.7.0")), chat: Array.from({ length: 80000 }, (_, i) => line(i)) })), bytes = fs.statSync(path.join(p.source, "state.json")).size;
  assert.ok(bytes > 25e6);
  const start = performance.now(), r = await importFiles(p.source, p.target, { activate: true }), middle = performance.now();
  await exportFiles(p.target, p.out);
  t.diagnostic(`${(bytes / 1e6).toFixed(1)} MB: in ${Math.round(middle - start)} ms, out ${Math.round(performance.now() - middle)} ms, database ${(fs.statSync(Generations.databaseFile(p.target, r.generation)).size / 1e6).toFixed(1)} MB`);
  assert.deepEqual(lost(compareFolders(p.source, p.out)), NOTHING_LOST);
  const s = await opened(t, p.target);
  assert.equal(JSON.parse((await Games.create(s).readState("main")).text).chat.length, 80000, "also through the worker");
});

test("files that change while they are read: nothing is taken over", async t => {
  const p = place(t), real = fs.renameSync;
  // the first file that is stored: at that moment somebody plays on
  let done = false;
  fs.renameSync = (a, b) => { real(a, b); if (!done && b.includes("assets")) { done = true; put(p.source, "state.json", '{"chat":[]}', 1800000000000); } };
  try { await assert.rejects(importFiles(p.source, p.target), refusal("SOURCE_CHANGED")); } finally { fs.renameSync = real; }
  assert.deepEqual([Generations.inspect(p.target).state, Generations.inspect(p.target).unfinished], ["uninitialised", []]);
  assert.equal((await importFiles(p.source, p.target)).status, "imported");
});

// killed: at a commit, at a file of the store, at the name of the new database, and at the marker
for (const [name, when] of [["commit", "2"], ["commit", "7"], ["commit", "14"], [sha(PNG).slice(0, 8), "after"], ["20", "before"], ["20", "after"], ["active.json", "before"], ["active.json", "after"]])
  test("killed at " + name + " " + when + ": the source is untouched, nothing half done is used, and the next run ends it", async t => {
    const p = place(t), was = tree(p.source);
    fs.mkdirSync(p.target);
    assert.ok(wasKilled(await child(t, ["import", p.target, name, when], { env: { SOURCE: p.source } }).ended));
    assert.deepEqual(tree(p.source), was);
    const complete = name === "active.json" || (name === "20" && when === "after"), inUse = name === "active.json" && when === "after", there = Generations.inspect(p.target);
    assert.deepEqual([there.generations.length, there.state], [complete ? 1 : 0, inUse ? "ready" : complete ? "recovery" : "uninitialised"]);
    const r = await importFiles(p.source, p.target, { activate: !inUse });
    assert.deepEqual([r.status, r.activated], [complete ? "unchanged" : "imported", !inUse]);
    assert.deepEqual([Generations.inspect(p.target).generations.length, Generations.inspect(p.target).unfinished], [1, []]);
    assert.ok(!fs.readdirSync(path.join(p.target, "db/assets")).some(n => n.startsWith(".new-")));
    await exportFiles(p.target, p.out);
    assert.deepEqual(lost(compareFolders(p.source, p.out)), NOTHING_LOST);
  });

test("an export goes only into a folder of its own, and of the database that is named", async t => {
  const p = place(t), r = await importFiles(p.source, p.target);
  fs.mkdirSync(p.out); put(p.out, "mine.txt", "x");
  await assert.rejects(exportFiles(p.target, p.out), refusal("PRIOR_DATA"));
  assert.deepEqual(fs.readdirSync(p.out), ["mine.txt"]);
  fs.unlinkSync(path.join(p.out, "mine.txt"));
  await assert.rejects(exportFiles(p.target, p.out, { generation: "20200101T000000Z-00000000" }), refusal("GENERATION_INVALID"));
  assert.equal((await exportFiles(p.target, p.out, { generation: r.generation })).generation, r.generation);
  await assert.rejects(exportFiles(path.join(p.root, "nothing"), path.join(p.root, "o2")), refusal("NOT_INITIALISED"));
});
