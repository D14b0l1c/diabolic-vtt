// Run from repository root: node --test app/tests/game-records-storage.test.js
// The interface the library keeps the games' records and the note of which game runs through (app/storage/legacy/game-records.js):
// the cases every way of keeping them must pass, against the files of today, and then what is true of the files only.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const GameRecords = require("../storage/legacy/game-records.js");
const GameLibrary = require("../engine/game-library.js");
const CASES = require("./storage/game-records-cases.js");

const failure = code => Object.assign(new Error("test failure " + code), { code });
const refuse = (code = "ETEST") => () => { throw failure(code); };
// the functions of fs named in put are replaced while fn runs
async function swapped(put, fn) {
  const real = Object.fromEntries(Object.keys(put).map(n => [n, fs[n]]));
  Object.assign(fs, put);
  try { return await fn(); } finally { Object.assign(fs, real); }
}
const HALF = fs.writeFileSync;
const FAILS = {
  "the second file is not opened": { openSync: refuse() },
  "the disk is full halfway": { writeFileSync: (fd, data) => { HALF(fd, String(data).slice(0, 3)); throw failure("ETEST"); } },
  "it is not flushed": { fsyncSync: refuse() },
  "it does not take the old one's place": { renameSync: refuse() },
};
function files(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "vtt-game-records-")), dir = path.join(root, "games");
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const put = (file, text) => { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, text); };
  return {
    root, dir, store: GameRecords.create({ dir }),
    put: (id, text) => put(path.join(dir, id, "game.json"), text), putActive: text => put(path.join(dir, "active.json"), text),
    everything: () => Object.fromEntries(fs.readdirSync(root, { recursive: true, withFileTypes: true }).filter(e => e.isFile()).map(e => path.join(e.parentPath, e.name)).sort().map(f => [path.relative(root, f), fs.readFileSync(f, "base64")])),
    saveFails: Object.keys(FAILS), failing: (when, fn) => swapped(FAILS[when], fn),
  };
}

for (const { name, run } of CASES) test("files: " + name, t => run(files(t)));

test("a record is games/<id>/game.json, indented and with a line end; it is written beside it under a name of its own, flushed and renamed", async t => {
  const f = files(t), log = [], open = new Map(), real = { ...fs };
  const short = p => path.relative(f.dir, String(p)).split(path.sep).join("/").replace(/\.[0-9a-f]{8}\.tmp$/, ".<8>.tmp") || ".";
  await swapped({
    mkdirSync: (p, ...a) => { log.push("folder " + short(p)); return real.mkdirSync(p, ...a); },
    openSync: (p, ...a) => { const fd = real.openSync(p, ...a); open.set(fd, short(p)); log.push("open " + short(p) + " " + a[0]); return fd; },
    writeFileSync: (fd, d) => { log.push("write " + open.get(fd)); return real.writeFileSync(fd, d); },
    fsyncSync: fd => { log.push("flush " + open.get(fd)); return real.fsyncSync(fd); },
    renameSync: (a, b) => { log.push("rename " + short(a) + " " + short(b)); return real.renameSync(a, b); },
    copyFileSync: refuse(), unlinkSync: refuse(),
  }, () => { f.store.save("main", { id: "main" }); f.store.saveActive({ id: "main", at: "now" }); });
  const written = (folder, file) => ["folder " + folder, "open " + file + ".<8>.tmp wx", "write " + file + ".<8>.tmp", "flush " + file + ".<8>.tmp", "rename " + file + ".<8>.tmp " + file, ...(process.platform === "win32" ? [] : ["open " + folder + " r", "flush " + folder])];
  assert.deepEqual(log, [...written("main", "main/game.json"), ...written(".", "active.json")]);
  assert.equal(fs.readFileSync(path.join(f.dir, "main", "game.json"), "utf8"), '{\n  "id": "main"\n}\n');
  assert.equal(fs.readFileSync(path.join(f.dir, "active.json"), "utf8"), '{\n  "id": "main",\n  "at": "now"\n}\n');
});

test("every folder beside the games is listed, a loose file is not: what is a game's id is for the caller to say", t => {
  const f = files(t);
  for (const n of ["main", "g-0123456789", ".new-g-0123456789", "notes"]) fs.mkdirSync(path.join(f.dir, n), { recursive: true });
  f.putActive("{}");
  assert.deepEqual(f.store.list().sort(), [".new-g-0123456789", "g-0123456789", "main", "notes"]);
});

function library(t) {
  const f = files(t), content = path.join(f.root, "content"), warnings = [];
  fs.mkdirSync(path.join(content, "Lairs", "images"), { recursive: true });
  return { ...f, content, warnings, lib: GameLibrary.create({ dataDir: f.root, contentDir: content, title: "Test", warn: m => warnings.push(m) }) };
}

test("the library leaves out a record it cannot use and says so once, and writes nothing over it", t => {
  const f = library(t), bad = { "g-aaaaaaaaaa": "{not json", "g-bbbbbbbbbb": "null", "g-cccccccccc": '{"version":1,"id":"main"}', "g-dddddddddd": " ".repeat(65537) };
  for (const [id, text] of Object.entries(bad)) f.put(id, text);
  fs.mkdirSync(path.join(f.dir, "g-eeeeeeeeee"));
  f.putActive('{"id":"g-aaaaaaaaaa"}');
  for (let i = 0; i < 2; i++) assert.deepEqual([f.lib.games(), f.lib.game("g-bbbbbbbbbb"), f.lib.game("g-eeeeeeeeee"), f.lib.activeId()], [[], null, null, "main"]);
  assert.deepEqual(f.warnings.map(w => w.match(/^The game record (\S+) cannot be read and is left out: ./)[1]).sort(), Object.keys(bad), "a folder without a record is no fault");
  for (const [id, text] of Object.entries(bad)) assert.equal(fs.readFileSync(path.join(f.dir, id, "game.json"), "utf8"), text);
});

test("today: the date of the first game is the age of its last save, not of the game", t => {
  const f = library(t), real = fs.statSync, at = new Date("2026-01-02T03:04:05.678Z");
  fs.writeFileSync(path.join(f.root, "state.json"), "{}");
  fs.statSync = (p, ...a) => (p === path.join(f.root, "state.json") ? { birthtime: at } : real(p, ...a));
  try { assert.equal(f.lib.rootGame().createdAt, at.toISOString()); } finally { fs.statSync = real; }
});

test("today: a game whose save cannot be read is duplicated with that save, and asking what it holds names no hero and moves nothing", async t => {
  const f = library(t), id = f.lib.rootGame().id, state = path.join(f.root, "state.json");
  fs.writeFileSync(state, '{"sheets":[{"name":"Ada"}');
  assert.deepEqual(f.lib.contents(id).heroes, []);
  const { game } = f.lib.duplicateGame(id, "Copy");
  assert.equal(fs.readFileSync(path.join(f.dir, game.id, "state.json"), "utf8"), fs.readFileSync(state, "utf8"));
  assert.deepEqual(fs.readdirSync(f.root).sort(), ["content", "games", "state.json"]);
  await swapped({ copyFileSync: refuse("ENOSPC") }, () => assert.throws(() => f.lib.duplicateGame(id, "No"), e => e.code === "ENOSPC"));
  assert.deepEqual(fs.readdirSync(f.dir).sort(), [game.id, "main"].sort(), "a copy that fails leaves nothing");
});
