// Run from repository root: node --test app/tests/storage/windows.test.js
// What Windows does otherwise, and the storage has to live with: files that others have open, names and paths, read-only copies. It runs on
// every system; what only Windows does is no obstacle on the others.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawn } = require("node:child_process");
const SafeWrite = require("../../engine/safe-write.js");
const Generations = require("../../storage/sqlite/generations.js");
const Layout = require("../../storage/compat/layout.js");
const Unsettled = require("../../storage/unsettled.js");
const { objection } = require("../../../tools/import_saved_games.js");
const { folder, opened } = require("./storage-kit.js");

const WINDOWS = process.platform === "win32";

// Another program has the file open, as a virus scanner or a backup has, and closes it after some time
async function heldFor(t, file, ms) {
  const p = spawn(process.execPath, ["-e", "const fs = require('fs'), fd = fs.openSync(process.argv[1], 'r'); fs.writeSync(1, 'open'); setTimeout(() => fs.closeSync(fd), " + ms + ")", file], { stdio: ["ignore", "pipe", "inherit"] });
  const ended = new Promise(done => p.once("close", done));
  t.after(async () => { p.kill("SIGKILL"); await ended; });
  await new Promise(done => p.stdout.once("data", done));
}

test("a file that another program has open for a moment is replaced when it lets go", async t => {
  const file = path.join(folder(t), "state.json");
  fs.writeFileSync(file, "old");
  await heldFor(t, file, 60);
  SafeWrite.replaceFile(file, "new", { retries: 20 });
  assert.equal(fs.readFileSync(file, "utf8"), "new");
  assert.deepEqual(fs.readdirSync(path.dirname(file)), ["state.json"]);
});

test("a folder with a file that another program has open for a moment gets its name when it lets go", async t => {
  const dir = folder(t), from = path.join(dir, "staging"), to = path.join(dir, "whole");
  fs.mkdirSync(from); fs.writeFileSync(path.join(from, "a.txt"), "a");
  await heldFor(t, path.join(from, "a.txt"), 200);
  SafeWrite.move(from, to);
  assert.equal(fs.readFileSync(path.join(to, "a.txt"), "utf8"), "a");
  assert.throws(() => SafeWrite.move(from, to), e => e.code === "ENOENT", "what is not there is not waited for");
});

test("a new folder with read-only files is flushed, and they can be removed again", t => {
  const dir = path.join(folder(t), "campaign"), file = path.join(dir, "Lairs", "a.md");
  fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, "a"); fs.chmodSync(file, 0o444);
  Unsettled.flushTree(dir);
  fs.rmSync(dir, { recursive: true });
  assert.ok(!fs.existsSync(dir));
});

test("names that Windows does not have, or takes for the same, are found before anything is written", () => {
  const windows = Layout.placer("win32"), linux = Layout.placer("linux");
  for (const name of ["uploads/a:b.png", "campaigns/con/x.md", "uploads/a.", "uploads/a ", "x/NUL.txt", "a\\b"]) { assert.match(windows(name), /Windows/, name); assert.equal(linux(name), ""); }
  for (const name of ["uploads/Mira.png", "games/g-0123456789/campaign/00 Quay map.png"]) { assert.equal(windows(name), "", name); assert.equal(linux(name), ""); }
  assert.match(windows("uploads/mira.PNG"), /capitals/); assert.equal(linux("uploads/mira.PNG"), "");
});

test("a folder is known by any of its names: a link, and on Windows other capitals", t => {
  const dir = folder(t), data = path.join(dir, "Data"), link = path.join(dir, "link");
  fs.mkdirSync(path.join(data, "copy"), { recursive: true }); fs.symlinkSync(data, link, "junction");
  const no = (source, DATA_DIR) => objection({ source, target: "", export: "" }, { env: { DATA_DIR } });
  assert.match(no(path.join(link, "copy"), data), /own data folder/);
  assert.match(no(path.join(data, "copy"), link), /own data folder/);
  if (WINDOWS) assert.match(no(path.join(data.toUpperCase(), "COPY"), data), /own data folder/);
  assert.match(objection({ source: data, target: path.join(link, "new"), export: "" }, { env: {} }), /Each needs a folder of its own/);
});

test("a data folder with a long path holds a database", async t => {
  let dir = folder(t);
  while (dir.length < 280) dir = path.join(dir, "a long name of a folder in the documents of a person");
  fs.mkdirSync(dir, { recursive: true });
  await Generations.initialise(dir);
  const s = await opened(t, dir);
  await s.call("job.start", { id: "a", job: "test" });
  assert.equal((await s.call("job.list")).length, 1);
  await s.close();
});
