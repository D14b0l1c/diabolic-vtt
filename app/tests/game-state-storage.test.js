// Run from repository root: node --test app/tests/game-state-storage.test.js
// The interface the server saves and loads a game through (app/storage/legacy/game-state.js): the cases every way of keeping a
// game must pass, against the files of today, and then what is true of the files only: their names, bytes and order of writing.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const GameState = require("../storage/legacy/game-state.js");
const CASES = require("./storage/game-state-cases.js");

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
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "vtt-game-state-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const folder = id => path.join(dir, id), file = id => path.join(folder(id), "state.json"), read = f => { try { return fs.readFileSync(f, "utf8"); } catch (e) { if (e.code === "ENOENT") return null; throw e; } };
  for (const id of ["main", "g-0123456789"]) fs.mkdirSync(folder(id)); // the library makes a game's folder, not this
  return {
    dir, file, folder, store: GameState.create({ folder }),
    put: (id, text) => fs.writeFileSync(file(id), text), saved: id => read(file(id)), kept: read,
    everything: () => Object.fromEntries(fs.readdirSync(dir, { recursive: true, withFileTypes: true }).filter(e => e.isFile()).map(e => path.join(e.parentPath, e.name)).sort().map(f => [path.relative(dir, f), fs.readFileSync(f, "base64")])),
    saveFails: Object.keys(FAILS), failing: (when, fn) => swapped(FAILS[when], fn),
    notSetAside: fn => swapped({ renameSync: refuse("EACCES"), copyFileSync: refuse("ENOSPC") }, fn),
  };
}

for (const { name, run } of CASES) test("files: " + name, t => run(files(t)));

test("the game is state.json in its folder: written beside it, flushed, renamed, the folder flushed, and no copy of the last one kept", async t => {
  const f = files(t), log = [], open = new Map(), real = { ...fs };
  f.store.save("main", '{"old":1}');
  await swapped({
    openSync: (p, ...a) => { const fd = real.openSync(p, ...a); open.set(fd, path.basename(p)); log.push("open " + path.basename(p) + " " + a[0]); return fd; },
    writeFileSync: (fd, d) => { log.push("write " + open.get(fd)); return real.writeFileSync(fd, d); },
    fsyncSync: fd => { log.push("flush " + open.get(fd)); return real.fsyncSync(fd); },
    closeSync: fd => { log.push("close " + open.get(fd)); return real.closeSync(fd); },
    renameSync: (a, b) => { log.push("rename " + path.basename(a) + " " + path.basename(b)); return real.renameSync(a, b); },
    copyFileSync: refuse(), unlinkSync: refuse(),
  }, () => f.store.save("main", '{"new":"é"}'));
  assert.deepEqual(log, ["open state.json.tmp w", "write state.json.tmp", "flush state.json.tmp", "close state.json.tmp", "rename state.json.tmp state.json",
    ...(process.platform === "win32" ? [] : ["open main r", "flush main", "close main"])]);
  assert.deepEqual(f.everything(), { [path.join("main", "state.json")]: Buffer.from('{"new":"é"}').toString("base64") });
});

test("the disk's own error reaches the caller as it is, and a swap refused because the file is busy is tried 20 times more", async t => {
  const f = files(t), rename = fs.renameSync, full = failure("ENOSPC");
  let refused = 0;
  const busy = times => ({ renameSync: (...a) => { if (refused < times) { refused++; throw failure("EBUSY"); } return rename(...a); } });
  await swapped({ writeFileSync: () => { throw full; } }, () => assert.throws(() => f.store.save("main", "{}"), e => e === full));
  await swapped(busy(20), () => f.store.save("main", '{"a":1}'));
  refused = 0;
  await swapped(busy(21), () => assert.throws(() => f.store.save("main", '{"a":2}'), e => e.code === "EBUSY"));
  assert.deepEqual([refused, f.saved("main"), fs.readdirSync(f.folder("main"))], [21, '{"a":1}', ["state.json"]]);
});

test("an unread file is renamed to state.corrupt-<time>.json beside it; where that is refused it is copied, and the original stays", async t => {
  const f = files(t);
  f.put("main", "{");
  const moved = f.store.load("main");
  assert.equal(path.dirname(moved.keptAs), f.folder("main"));
  assert.match(path.basename(moved.keptAs), /^state\.corrupt-\d{4}-\d\d-\d\dT\d\d-\d\d-\d\d-\d{3}Z\.json$/);
  assert.equal(moved.place, f.file("main"));
  assert.deepEqual(fs.readdirSync(f.folder("main")), [path.basename(moved.keptAs)]);
  f.put("g-0123456789", "[");
  const copied = await swapped({ renameSync: refuse("EBUSY") }, () => f.store.load("g-0123456789"));
  assert.deepEqual([copied.found, f.kept(copied.keptAs), f.saved("g-0123456789"), f.store.exists("g-0123456789")], ["unreadable", "[", "[", true]);
});

test("a file the disk refuses to read is set aside like any other unreadable one: only a missing file is a new game", async t => {
  const f = files(t), read = fs.readFileSync;
  f.put("main", '{"whole":true}');
  const r = await swapped({ readFileSync: (p, ...a) => { if (p === f.file("main")) throw failure("EIO"); return read(p, ...a); } }, () => f.store.load("main"));
  assert.deepEqual([r.found, r.reason.code, f.kept(r.keptAs)], ["unreadable", "EIO", '{"whole":true}']);
});

test("the date of a game is the age of its file, which every save makes anew", t => {
  const f = files(t), seen = [];
  const at = { birthtime: new Date("2026-01-02T03:04:05.678Z") };
  return swapped({ statSync: p => { seen.push(p); return at; } }, () => assert.equal(f.store.date("main"), "2026-01-02T03:04:05.678Z")).then(() => assert.deepEqual(seen, [f.file("main")]));
});

test("a copy that the disk refuses is the disk's own error, and only a missing game is none", async t => {
  const f = files(t);
  f.put("main", "{}");
  await swapped({ copyFileSync: refuse("ENOSPC") }, () => assert.throws(() => f.store.copy("main", "g-0123456789"), e => e.code === "ENOSPC"));
});

test("the server reaches the live game's file only through the interface, and the image has the interface in it", () => {
  const app = path.join(__dirname, ".."), server = fs.readFileSync(path.join(app, "server.js"), "utf8");
  assert.doesNotMatch(server, /["'`]state\.json(\.tmp)?["'`]/, "no path to state.json is made in server.js");
  assert.deepEqual([...server.matchAll(/gameStates\.(\w+)\(/g)].map(m => m[1]).sort(), ["exists", "exists", "exists", "load", "peek", "peek", "peek", "peek", "save", "save"], "one peek and the second save are those of a server that plays from the database, one peek marks an unfinished restore; two more exists and two peeks look at a Create session that is not the open game");
  const library = fs.readFileSync(path.join(app, "engine", "game-library.js"), "utf8");
  assert.doesNotMatch(library, /["'`](state|game|active)\.json["'`]/, "nor to a game's files in the library");
  assert.deepEqual([...library.matchAll(/\bstates\.(\w+)\(/g)].map(m => m[1]).sort(), ["copy", "date", "peek"]);
  const docker = fs.readFileSync(path.join(app, "Dockerfile"), "utf8");
  for (const m of server.matchAll(/require\("\.\/(\w+)\//g)) assert.match(docker, new RegExp("^COPY " + m[1] + " \\./" + m[1] + "$", "m"));
});
