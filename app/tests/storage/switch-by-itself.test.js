// Run from repository root: node --test app/tests/storage/switch-by-itself.test.js
// The server moves its games from files into its database by itself, and back (app/storage/switch/): what a failure or a kill at any
// moment leaves, what is tried again and what is not, and which files stay. The whole server is in switch-server.test.js.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");
const { DatabaseSync } = require("node:sqlite");
const { StorageError } = require("../../storage/contract.js");
const Backup = require("../../storage/installation-backup.js");
const Generations = require("../../storage/sqlite/generations.js");
const Chosen = require("../../storage/legacy/chosen.js");
const Elsewhere = require("../../storage/legacy/games-in-database.js");
const Play = require("../../storage/play.js");
const LastTry = require("../../storage/switch/last-try.js");
const Notices = require("../../storage/switch/notices.js");
const { toDatabase } = require("../../storage/switch/to-database.js");
const { toFiles } = require("../../storage/switch/to-files.js");
const { small, installation, put, idOf, save } = require("./saved-games-kit.js");
const { folder, child, wasKilled } = require("./storage-kit.js");

const TIME = { timeout: 300000 }, at = (dir, rel) => path.join(dir, ...rel.split("/")), there = (dir, rel) => fs.existsSync(at(dir, rel));
// Every file of a data folder but the database and what the switch keeps, with its bytes and its date
function files(dir) {
  const out = {};
  for (const e of fs.readdirSync(dir, { recursive: true, withFileTypes: true })) if (e.isFile()) {
    const f = path.join(e.parentPath, e.name), rel = path.relative(dir, f).split(path.sep).join("/");
    if (!/^(db|database-switch)\//.test(rel)) out[rel] = crypto.createHash("sha256").update(fs.readFileSync(f)).digest("hex") + " " + Math.round(fs.statSync(f).mtimeMs);
  }
  return out;
}
const without = (all, ...gone) => Object.fromEntries(Object.entries(all).filter(([f]) => !gone.some(g => g.test(f))));
const PASSING = [/\.tmp$/, /^games\/\.new-/, /\.map-upload-/]; // what a stopped server left of unfinished work
async function played(dir) { const s = await Play.open(dir), out = { notice: s.notice || null, records: s.records.list ? s.records.list().map(r => r.id) : null }; await s.close(); return out; }
const failsWith = (code, step) => e => { assert.ok(e instanceof StorageError, String(e.stack)); assert.deepEqual([e.code, e.step], [code, step]); return true; };
const sets = dir => { try { return fs.readdirSync(at(dir, Elsewhere.SETS)); } catch { return []; } };
const generations = dir => { try { return fs.readdirSync(path.join(dir, "db", "generations")); } catch { return []; } };
const env = GAME_STORAGE => ({ GAME_STORAGE }), start = (dir, value, more = {}) => Chosen.how({ ...env(value), ...more }, dir).start;

test("there and back in the same folder: every file is as it was, the pictures never moved, and one good backup is kept", TIME, async t => {
  const dir = folder(t); installation(dir);
  const before = files(dir), picture = at(dir, "uploads/ab12-mira \u00e9.png"), node = fs.statSync(picture).ino, said = [];
  const done = await toDatabase(dir, { say: l => said.push(l) });
  assert.ok(Elsewhere.noted(dir) && Elsewhere.byServer(dir)); assert.equal(start(dir, ""), "database"); assert.equal(start(dir, "auto"), "database");
  assert.match(said.join("\n"), /Found 9 games/); assert.match(said.join("\n"), /The backup is in /);
  assert.deepEqual(files(dir), before, "until the database is played from, no file is touched");
  await Backup.verified(done.set, () => {}); assert.equal(sets(dir).length, 1);
  await played(dir);
  const now = files(dir), own = /^(state|map-names)\.json$|^games\/active\.json$|^games\/(main|g-\w+)\/(game|state|map-names)\.json$|(^|\/)map-configs\/|^saved-heroes\/[^/]+\.json$|^map-configs$/;
  assert.deepEqual(now["map-configs"] && without(now, own), without(before, own), "all the others are in their places");
  assert.deepEqual(Object.keys(now).filter(f => own.test(f)), ["map-configs"], "no file is left that an older version would play on from");
  assert.equal(fs.statSync(picture).ino, node);
  const old = at(dir, Elsewhere.OLD), run = fs.readdirSync(old); assert.equal(run.length, 1);
  assert.deepEqual(files(path.join(old, run[0])), Object.fromEntries(Object.entries(before).filter(([f]) => own.test(f))), "they are kept as they were");
  assert.throws(() => fs.mkdirSync(at(dir, "map-configs"), { recursive: true }), { code: "EEXIST" });
  assert.equal(start(dir, "files"), "back");
  await toFiles(dir);
  assert.equal(start(dir, ""), "files"); assert.equal(start(dir, "files"), "files");
  assert.deepEqual(without(files(dir), ...PASSING), without(before, ...PASSING));
  // and once more, which makes a new backup and leaves one
  await toDatabase(dir); await played(dir); assert.equal(sets(dir).length, 1); assert.equal(generations(dir).length <= 3, true, "databases do not pile up: " + generations(dir).length);
});

test("a new empty installation begins in the database, with no backup of nothing", TIME, async t => {
  const dir = path.join(folder(t), "data"), done = await toDatabase(dir);
  assert.deepEqual([done.empty, done.set], [true, ""]); assert.ok(Elsewhere.byServer(dir)); await played(dir); assert.deepEqual(sets(dir), []);
});

test("which settings go together, and what a folder without the setting does", async t => {
  const dir = folder(t); small(dir);
  assert.equal(start(dir, ""), "files"); assert.equal(start(dir, "files"), "files"); assert.equal(start(dir, "auto"), "switch");
  assert.equal(start(dir, "yes"), "refuse"); assert.equal(start(dir, "as-before"), "refuse");
  assert.deepEqual(Chosen.how({ EXPERIMENTAL_DATABASE: "1" }, dir), { start: "database", value: "1" }); assert.equal(start(dir, "auto", { EXPERIMENTAL_DATABASE: "1" }), "database"); assert.equal(start(dir, "files", { EXPERIMENTAL_DATABASE: "1" }), "refuse"); assert.equal(start(dir, "", { EXPERIMENTAL_DATABASE: "0" }), "files");
  // a database that somebody made with a command is not left or taken up quietly
  put(dir, "db/games-in-database.json", { since: "2026-01-01" });
  assert.equal(start(dir, ""), "refuse"); assert.equal(start(dir, "auto"), "database"); assert.equal(start(dir, "files"), "back");
  // a note of a switch that did not come to its end counts for nothing
  put(dir, "db/games-in-database.json", { by: "the server", pending: "one" }); assert.equal(start(dir, ""), "files"); assert.equal(start(dir, "auto"), "switch");
  put(dir, "db/active.json", { generation: "two" }); assert.equal(start(dir, ""), "files");
  put(dir, "db/active.json", { generation: "one" }); assert.equal(start(dir, ""), "database");
  put(dir, "db/active.json", "{"); assert.notEqual(start(dir, ""), "files", "what cannot be read never opens the older files");
});

test("each kind of failure leaves the files as they were and no copy behind, says its step and code, and the next try works", TIME, async t => {
  const dir = folder(t); small(dir);
  const before = files(dir), real = { statfs: fs.statfsSync, write: fs.writeSync }, { exec } = DatabaseSync.prototype;
  const unharmed = what => { assert.deepEqual(files(dir), before, what); assert.equal(start(dir, ""), "files", what); assert.deepEqual(generations(dir), [], what); };
  t.after(() => { fs.statfsSync = real.statfs; fs.writeSync = real.write; DatabaseSync.prototype.exec = exec; });
  // the disk is too small
  fs.statfsSync = (...a) => { const s = real.statfs(...a); return { ...s, type: s.type, blocks: 1000, bavail: 10, bsize: 4096 }; };
  await assert.rejects(toDatabase(dir), e => failsWith("STORAGE_FULL", "room")(e) && e.need > 20e6 && /are free/.test(e.message)); fs.statfsSync = real.statfs; unharmed("room"); assert.deepEqual(sets(dir), []);
  // it is full in the middle of the backup, or of the copy
  fs.writeSync = () => { throw Object.assign(new Error("full"), { code: "ENOSPC" }); };
  await assert.rejects(toDatabase(dir), failsWith("STORAGE_FULL", "backup")); fs.writeSync = real.write; unharmed("backup"); assert.deepEqual(sets(dir), []);
  DatabaseSync.prototype.exec = function (sql) { if (sql === "COMMIT" && fs.existsSync(at(dir, Elsewhere.SETS)) && sets(dir).length) throw Object.assign(new Error("database or disk is full"), { code: "ERR_SQLITE_ERROR", errcode: 13 }); return exec.call(this, sql); };
  await assert.rejects(toDatabase(dir), failsWith("STORAGE_FULL", "copy")); DatabaseSync.prototype.exec = exec; unharmed("copy"); assert.deepEqual(sets(dir), [], "the room is given back");
  // a network drive (Windows is asked for its path instead: probe.test.js)
  if (process.platform !== "win32") {
  fs.statfsSync = (...a) => { const s = real.statfs(...a); return { type: 0x6969, blocks: s.blocks, bavail: s.bavail, bsize: s.bsize }; };
  await assert.rejects(toDatabase(dir), failsWith("FILESYSTEM_UNSUPPORTED", "runtime")); fs.statfsSync = real.statfs; unharmed("network");
  }
  // the Node.js is too old, or anything the runtime check does not like
  await assert.rejects(toDatabase(dir, { load: () => { throw Object.assign(new Error("No such built-in module: node:sqlite"), { code: "ERR_UNKNOWN_BUILTIN_MODULE" }); } }), failsWith("RUNTIME_UNSUPPORTED", "runtime")); unharmed("node");
  // a damaged file
  const file = at(dir, "state.json"), text = fs.readFileSync(file), date = fs.statSync(file).mtimeMs / 1000; fs.writeFileSync(file, text.subarray(0, 40));
  await assert.rejects(toDatabase(dir), e => failsWith("IMPORT_BLOCKED", "look")(e) && /state\.json/.test(e.message)); fs.writeFileSync(file, text); fs.utimesSync(file, date, date); unharmed("damaged"); assert.deepEqual(sets(dir), [], "nothing was copied for it");
  // somebody writes to the files meanwhile
  let changed = false;
  await assert.rejects(toDatabase(dir, { at: step => { if (step === "activate") { changed = true; fs.writeFileSync(at(dir, "uploads/new.png"), "x"); } } }), failsWith("SOURCE_CHANGED", "activate")); assert.ok(changed); fs.rmSync(at(dir, "uploads/new.png")); unharmed("changed");
  // any mistake of the program
  await assert.rejects(toDatabase(dir, { at: step => { if (step === "copy") throw new TypeError("a mistake"); } }), e => e.code === "INTERNAL" && e.step === "copy"); unharmed("mistake");
  assert.equal(sets(dir).length <= 1, true, "backups do not pile up");
  await toDatabase(dir); assert.ok(Elsewhere.byServer(dir)); assert.equal(sets(dir).length, 1); await played(dir);
});

test("the same failure is not tried again for the same files and version; other files, another version or more room are", async t => {
  const dir = folder(t); small(dir); fs.mkdirSync(at(dir, "db"), { recursive: true });
  const fail = (code, more = {}) => { const { next } = LastTry.worth(dir, "1"); LastTry.write(dir, { ...next, state: "failed", code, step: "copy", detail: "", need: 0, ...more }); }, again = (v = "1") => LastTry.worth(dir, v).again;
  assert.equal(again(), true); fail("IMPORT_BLOCKED"); assert.equal(again(), false); assert.equal(again("2"), true);
  put(dir, "uploads/b.png", "b", 1700000005000); assert.equal(again(), true, "the files are others"); fail("IMPORT_BLOCKED"); assert.equal(again(), false);
  put(dir, "state.json.tmp", "x"); assert.equal(again(), false, "unfinished work of a stopped server is no change");
  fail("RUNTIME_UNSUPPORTED", { step: "runtime" }); assert.equal(again(), true, "that copies nothing and is looked at each time");
  fail("STORAGE_FULL", { step: "room", need: 1e18 }); assert.equal(again(), false); fail("STORAGE_FULL", { step: "room", need: 1000 }); assert.equal(again(), true);
  fail("STORAGE_FULL", { free: 1e18, need: 1000 }); assert.equal(again(), false, "there was as much room and it did not do"); fail("STORAGE_FULL", { free: 1000, need: 1000 }); assert.equal(again(), true);
  // a server that dies over it
  LastTry.forget(dir); for (let i = 1; i <= LastTry.TRIES; i++) { const { again: go, next } = LastTry.worth(dir, "1"); assert.deepEqual([go, next.tries], [true, i]); LastTry.write(dir, { ...next, step: "copy" }); }
  const over = LastTry.worth(dir, "1"); assert.deepEqual([over.again, over.was.code, over.was.step], [false, "SWITCH_INTERRUPTED", "copy"]); LastTry.write(dir, over.was); assert.equal(again(), false); assert.equal(again("2"), true);
  fs.writeFileSync(at(dir, Elsewhere.LAST_TRY), "{"); assert.equal(again(), true);
});

test("files that an older version wrote beside the database are found, kept and told to the DM; the games stay those of the database", TIME, async t => {
  const dir = folder(t); small(dir); await toDatabase(dir); assert.equal((await played(dir)).notice, null);
  put(dir, "games/active.json", { id: "main" }); put(dir, "state.json", save("v0.7.0"), Date.now()); put(dir, "games/" + idOf(1) + "/state.json", "{}", Date.now());
  const { notice } = await played(dir), [name] = fs.readdirSync(at(dir, Elsewhere.SWITCH)).filter(n => n.startsWith("found-"));
  assert.match(notice.text, /older version/); assert.ok(notice.text.includes(name));
  assert.deepEqual(Object.keys(files(path.join(at(dir, Elsewhere.SWITCH), name))).sort(), ["games/active.json", "games/" + idOf(1) + "/state.json", "state.json"]);
  assert.ok(fs.readFileSync(path.join(at(dir, Elsewhere.SWITCH), name, "state.json")).equals(save("v0.7.0"))); assert.ok(!there(dir, "state.json"));
  assert.equal((await played(dir)).notice.id, notice.id, "the same one at the next start"); assert.equal(Notices.found(dir, Date.now() + 31 * 86400000), null, "and not for ever");
  await toFiles(dir); assert.ok(!fs.readFileSync(at(dir, "state.json")).equals(save("v0.7.0")));
});

test("a second server at work on the folder is left alone", TIME, async t => {
  const dir = folder(t); small(dir); await toDatabase(dir); const s = await Play.open(dir); t.after(() => s.close());
  await assert.rejects(toFiles(dir), e => e.code === "INSTALLATION_LOCKED"); await assert.rejects(Play.open(dir), { code: "INSTALLATION_LOCKED" }); assert.ok(Elsewhere.noted(dir));
});

test("a disk that is full on the way back: what was written of the files is taken away again, so that there is room to play on from the database", TIME, async t => {
  const dir = folder(t); small(dir); await toDatabase(dir); await played(dir); const before = files(dir), made = generations(dir), real = fs.fsyncSync, move = fs.renameSync; t.after(() => { fs.fsyncSync = real; fs.renameSync = move; });
  const full = () => { throw Object.assign(new Error("full"), { code: "ENOSPC" }); }, stage = at(dir, Elsewhere.STAGE); let n = 0;
  fs.fsyncSync = fd => { if (fs.existsSync(stage) && ++n > 2) full(); return real(fd); };
  await assert.rejects(toFiles(dir), failsWith("STORAGE_FULL", "write")); fs.fsyncSync = real; assert.ok(n > 2); assert.ok(!fs.existsSync(stage)); assert.deepEqual(generations(dir), made); assert.deepEqual(files(dir), before);
  // and at the very last moment, when the other database is made already
  fs.renameSync = (a, b) => (b === at(dir, Elsewhere.BACK) ? full() : move(a, b));
  await assert.rejects(toFiles(dir), failsWith("STORAGE_FULL", "write")); fs.renameSync = move; assert.ok(!fs.existsSync(stage)); assert.deepEqual(generations(dir), made);
  await played(dir); await toFiles(dir); assert.equal(start(dir, ""), "files");
});

// ---------- killed at every change of the disk ----------
async function changes(t, what, dir) { return (await child(t, [what, dir]).next()).changes; }
test("killed before any single change of the disk on the way there, the next start is whole on one side and ends it", { timeout: 900000 }, async t => {
  const from = folder(t); small(from); const before = files(from), copy = () => { const d = path.join(folder(t), "data"); fs.cpSync(from, d, { recursive: true, preserveTimestamps: true }); return d; };
  const all = await changes(t, "switch", copy()), sides = { files: 0, database: 0 }; assert.ok(all > 40, String(all));
  await many(all, async n => {
    const dir = copy(); assert.ok(wasKilled(await child(t, ["switch", dir, String(n)]).ended), "at " + n);
    const side = start(dir, ""); sides[side]++;
    if (side === "files") { assert.deepEqual(without(files(dir), ...PASSING), before, "files at " + n); await toDatabase(dir).catch(e => { throw new Error("at " + n, { cause: e }); }); }
    await played(dir); assert.ok(Elsewhere.byServer(dir)); assert.ok(sets(dir).length <= 1, "backups at " + n + ": " + sets(dir)); assert.ok(generations(dir).length <= 1, "databases at " + n + ": " + generations(dir).length);
    assert.equal(fs.readdirSync(at(dir, Elsewhere.SWITCH)).filter(x => x.startsWith("found-")).length, 0, "nothing of our own counts as somebody else's at " + n);
    await toFiles(dir); assert.deepEqual(without(files(dir), ...PASSING), before, "back at " + n);
  });
  assert.ok(sides.files > 10 && sides.database > 10, JSON.stringify(sides));
});
test("killed before any single change of the disk on the way back, the next start is whole on one side and ends it", { timeout: 900000 }, async t => {
  const from = folder(t); small(from); const before = files(from); await toDatabase(from); await played(from);
  const copy = () => { const d = path.join(folder(t), "data"); fs.cpSync(from, d, { recursive: true, preserveTimestamps: true }); return d; };
  const all = await changes(t, "back", copy()), sides = { files: 0, database: 0, back: 0 }; assert.ok(all > 20, String(all));
  await many(all, async n => {
    const dir = copy(); assert.ok(wasKilled(await child(t, ["back", dir, String(n)]).ended), "at " + n);
    const side = start(dir, ""); sides[side]++;
    if (side === "database") { await played(dir); assert.equal(start(dir, ""), "database"); }
    if (side !== "files") await toFiles(dir);
    assert.equal(start(dir, ""), "files"); assert.equal(start(dir, "auto"), "switch"); assert.deepEqual(without(files(dir), ...PASSING), before, "at " + n);
    if (n % 5 === 0) { await toDatabase(dir); await played(dir); await toFiles(dir); assert.deepEqual(files(dir), before, "once more at " + n); }
  });
  assert.ok(sides.database > 5 && sides.back > 5, JSON.stringify(sides));
});
async function many(all, one) { let n = 0; await Promise.all(Array.from({ length: 3 }, async () => { while (n < all) await one(++n); })); }
