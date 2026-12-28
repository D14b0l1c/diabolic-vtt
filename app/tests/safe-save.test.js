// Run from repository root: node --test app/tests/safe-save.test.js
// Saved games, game records and saved heroes are replaced so that a power cut leaves a whole file (engine/safe-write.js):
// flushed to the disk before the rename, the folder flushed after it; a write that fails leaves the old file and no second file.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const vm = require("node:vm");
const SafeWrite = require("../engine/safe-write.js");
const GameState = require("../storage/legacy/game-state.js");
const SavedHeroes = require("../engine/saved-heroes.js");
const GameLibrary = require("../engine/game-library.js");

const OLD = '{"old":true}';
const failure = code => Object.assign(new Error("test failure " + code), { code });
function folder(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "vtt-safe-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
}
function saveFile(t) { const dir = folder(t), file = path.join(dir, "state.json"); fs.writeFileSync(file, OLD); return { dir, file }; }
// fs[name] is replaced by make(real) while fn runs
function swapped(name, make, fn) {
  const real = fs[name];
  fs[name] = make(real);
  try { return fn(); } finally { fs[name] = real; }
}
function onPlatform(platform, fn) {
  const was = Object.getOwnPropertyDescriptor(process, "platform");
  Object.defineProperty(process, "platform", { ...was, value: platform });
  try { return fn(); } finally { Object.defineProperty(process, "platform", was); }
}
// every file call of one replace, in order, as "name what"
function calls(fn) {
  const log = [], open = new Map(), names = ["openSync", "writeFileSync", "fsyncSync", "closeSync", "renameSync"], real = {};
  for (const n of names) real[n] = fs[n];
  fs.openSync = (p, ...a) => { let fd; try { fd = real.openSync(p, ...a); } catch (e) { log.push("open refused " + path.basename(p)); throw e; } open.set(fd, path.basename(p)); log.push("open " + path.basename(p)); return fd; };
  fs.writeFileSync = (fd, ...a) => { log.push("write " + open.get(fd)); return real.writeFileSync(fd, ...a); };
  fs.fsyncSync = fd => { log.push("flush " + open.get(fd)); return real.fsyncSync(fd); };
  fs.closeSync = fd => { log.push("close " + open.get(fd)); return real.closeSync(fd); };
  fs.renameSync = (a, b) => { log.push("rename " + path.basename(a) + " " + path.basename(b)); return real.renameSync(a, b); };
  try { fn(); } finally { Object.assign(fs, real); }
  return log;
}

test("the new content is written, flushed and closed before the rename; the folder is flushed after it where it can be", t => {
  const { dir, file } = saveFile(t), name = path.basename(dir);
  const log = calls(() => SafeWrite.replaceFile(file, "new é"));
  const first = ["open state.json.tmp", "write state.json.tmp", "flush state.json.tmp", "close state.json.tmp", "rename state.json.tmp state.json"];
  assert.deepEqual(log.slice(0, 5), first);
  if (process.platform === "win32") assert.equal(log.length, 5, "Windows cannot flush a folder");
  else assert.deepEqual(log.slice(5), ["open " + name, "flush " + name, "close " + name]);
  assert.equal(fs.readFileSync(file, "utf8"), "new é");
  assert.deepEqual(fs.readdirSync(dir), ["state.json"]);
});

test("the bytes saved are the bytes given", t => {
  const { file } = saveFile(t), bytes = Buffer.from([0, 255, 13, 10, 128, 0]);
  SafeWrite.replaceFile(file, bytes);
  assert.deepEqual(fs.readFileSync(file), bytes);
  SafeWrite.replaceFile(file, "");
  assert.equal(fs.statSync(file).size, 0);
});

test("a write that fails leaves the old file as it was and no second file", t => {
  const { dir, file } = saveFile(t);
  const halfWritten = real => (fd, data) => { real(fd, String(data).slice(0, 3)); throw failure("ENOSPC"); };
  for (const [name, make, code] of [
    ["writeFileSync", halfWritten, "ENOSPC"],
    ["fsyncSync", () => () => { throw failure("EIO"); }, "EIO"],
    ["renameSync", () => () => { throw failure("EXDEV"); }, "EXDEV"],
  ]) {
    assert.throws(() => swapped(name, make, () => SafeWrite.replaceFile(file, "new content")), e => e.code === code, name);
    assert.equal(fs.readFileSync(file, "utf8"), OLD, name);
    assert.deepEqual(fs.readdirSync(dir), ["state.json"], name);
  }
});

test("a second file that cannot be opened is not removed, and the old file stays", t => {
  const { dir, file } = saveFile(t);
  fs.writeFileSync(file + ".tmp", "somebody else's");
  assert.throws(() => SafeWrite.replaceFile(file, "new", { flag: "wx" }), e => e.code === "EEXIST");
  assert.equal(fs.readFileSync(file + ".tmp", "utf8"), "somebody else's");
  assert.equal(fs.readFileSync(file, "utf8"), OLD);
  assert.deepEqual(fs.readdirSync(dir).sort(), ["state.json", "state.json.tmp"]);
});

test("a filesystem that cannot flush still saves", t => {
  const { file } = saveFile(t);
  for (const code of ["EINVAL", "ENOSYS", "ENOTSUP"]) {
    swapped("fsyncSync", () => () => { throw failure(code); }, () => SafeWrite.replaceFile(file, code));
    assert.equal(fs.readFileSync(file, "utf8"), code);
  }
});

test("a folder that cannot be opened or flushed does not fail the save", t => {
  const { dir, file } = saveFile(t);
  onPlatform("linux", () => {
    for (const code of ["EPERM", "EISDIR", "EINVAL", "EIO"]) {
      const warned = t.mock.method(console, "warn", () => {});
      swapped("openSync", real => (p, ...a) => { if (p === dir) throw failure(code); return real(p, ...a); }, () => SafeWrite.replaceFile(file, "open " + code));
      assert.equal(fs.readFileSync(file, "utf8"), "open " + code);
      let folderFd;
      swapped("openSync", real => (p, ...a) => p === dir ? (folderFd = real(file, "r+")) : real(p, ...a), () =>
        swapped("fsyncSync", real => fd => { if (fd === folderFd) throw failure(code); return real(fd); }, () => SafeWrite.replaceFile(file, "flush " + code)));
      assert.equal(fs.readFileSync(file, "utf8"), "flush " + code);
      assert.equal(warned.mock.callCount(), code === "EIO" ? 2 : 0, "only a real disk error is said: " + code);
      warned.mock.restore();
    }
  });
  assert.deepEqual(fs.readdirSync(dir), ["state.json"]);
});

test("a swap refused because the file is busy is tried again, as often as asked", t => {
  const { dir, file } = saveFile(t);
  let refused = 0;
  const busy = times => real => (...a) => { if (refused < times) { refused++; throw failure("EBUSY"); } return real(...a); };
  swapped("renameSync", busy(20), () => SafeWrite.replaceFile(file, "new", { retries: 20 }));
  assert.equal(fs.readFileSync(file, "utf8"), "new");
  refused = 0;
  assert.throws(() => swapped("renameSync", busy(21), () => SafeWrite.replaceFile(file, "newer", { retries: 20 })), e => e.code === "EBUSY");
  assert.equal(refused, 21);
  assert.equal(fs.readFileSync(file, "utf8"), "new");
  assert.deepEqual(fs.readdirSync(dir), ["state.json"]);
});

test("the saved game: the server writes it flushed, byte for byte, and a failed save keeps the last one", t => {
  const { dir, file } = saveFile(t), server = fs.readFileSync(path.join(__dirname, "..", "server.js"), "utf8");
  const start = server.indexOf("function writeState()"), end = server.indexOf("\n}\n", start) + 3;
  let text = '{"sheets":[],"name":"é"}';
  const health = {};
  const write = vm.runInNewContext(server.slice(start, end) + "writeState", { gameStates: GameState.create({ folder: () => dir }), GAME_ID: "main", stateText: () => text, saveHealth: health });
  const log = calls(write);
  assert.ok(log.indexOf("flush state.json.tmp") >= 0 && log.indexOf("flush state.json.tmp") < log.indexOf("rename state.json.tmp state.json"));
  assert.equal(fs.readFileSync(file, "utf8"), text);
  assert.deepEqual([health.ok, health.error], [true, null]);
  text = '{"sheets":[1]}';
  assert.throws(() => swapped("fsyncSync", () => () => { throw failure("EIO"); }, write), e => e.code === "EIO");
  assert.deepEqual([health.ok, health.error], [false, "test failure EIO"]);
  assert.equal(fs.readFileSync(file, "utf8"), '{"sheets":[],"name":"é"}');
  assert.deepEqual(fs.readdirSync(dir), ["state.json"]);
});

test("a game record that cannot be flushed keeps the old one", t => {
  const dir = folder(t), content = path.join(dir, "content"), data = path.join(dir, "data");
  fs.mkdirSync(path.join(content, "Lairs", "images"), { recursive: true });
  const lib = GameLibrary.create({ dataDir: data, contentDir: content, title: "Test" });
  const game = lib.rootGame(), home = lib.gameDir(game), record = path.join(data, "games", game.id, "game.json"), before = fs.readFileSync(record);
  assert.ok(home);
  assert.throws(() => swapped("fsyncSync", () => () => { throw failure("EIO"); }, () => lib.renameGame(game.id, "Two")), e => e.code === "EIO");
  assert.deepEqual(fs.readFileSync(record), before);
  assert.deepEqual(fs.readdirSync(path.dirname(record)).filter(n => n.endsWith(".tmp")), []);
  lib.renameGame(game.id, "Two");
  assert.equal(JSON.parse(fs.readFileSync(record, "utf8")).name, "Two");
});

test("a saved hero and its picture that cannot be flushed keep the old ones", t => {
  const root = folder(t), dir = path.join(root, "saved-heroes"), picture = path.join(root, "face.png"), warnings = [];
  const heroes = SavedHeroes.create({ dir, warn: m => warnings.push(m) }), game = { id: "main", name: "Test" };
  const hero = name => [{ sheet: { id: "hero-1", name }, player: "Player One", picture: { file: picture, ext: "png" } }];
  const files = () => Object.fromEntries(fs.readdirSync(dir, { recursive: true, withFileTypes: true }).filter(e => e.isFile()).map(e => [e.name, fs.readFileSync(path.join(e.parentPath, e.name), "base64")]));
  fs.writeFileSync(picture, "first picture");
  heroes.sync(hero("First"), game);
  const before = files();
  assert.equal(Object.keys(before).length, 2);
  fs.writeFileSync(picture, "the second picture");
  swapped("fsyncSync", () => () => { throw failure("EIO"); }, () => heroes.sync(hero("Second"), game));
  assert.deepEqual(files(), before);
  assert.equal(warnings.length, 1);
  assert.equal(heroes.get("hero-1").sheet.name, "First");
  heroes.sync(hero("Second"), game);
  assert.equal(heroes.get("hero-1").sheet.name, "Second");
});
