// Run from repository root: node --test app/tests/storage/probe.test.js
// The check of the running Node.js: what it needs, what it says when something is missing, and that a Node.js that cannot
// run the database changes nothing in the data folder.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { execFileSync } = require("node:child_process");
const sqlite = require("node:sqlite");
const { probe, versionAtLeast, checkFilesystem } = require("../../storage/sqlite/probe.js");
const Generations = require("../../storage/sqlite/generations.js");
const Client = require("../../storage/sqlite/client.js");
const { folder, installed, tree, refusal } = require("./storage-kit.js");

// node:sqlite with a different answer to some commands. answer(sql) gives a row, throws, or gives undefined for the real thing.
const altered = answer => () => ({ ...sqlite, DatabaseSync: class extends sqlite.DatabaseSync {
  prepare(sql) { const row = answer(sql); return row ? { get: () => row } : super.prepare(sql); }
  exec(sql) { return answer(sql) ? undefined : super.exec(sql); }
} });
const sqliteVersion = v => altered(sql => sql.includes("sqlite_version") ? { v } : undefined);
const noSuch = word => altered(sql => { if (sql.includes(word)) throw new Error("no such thing: " + word); });

test("this Node.js can run the database, and the test leaves nothing behind", async t => {
  const dir = folder(t), r = await probe({ dir });
  assert.equal(r.ok, true, r.reason);
  assert.equal(r.reason, "");
  assert.deepEqual(r.checks.map(c => c.name), ["module", "temporary folder", "version", "json", "wal", "strict tables", "bound values", "transaction on disk", "backup"]);
  assert.deepEqual(fs.readdirSync(dir), []);
});

test("versions are compared as numbers", () => {
  for (const v of ["3.51.3", "3.51.10", "3.54.0", "3.100.0", "4.0.0"]) assert.ok(versionAtLeast(v, "3.51.3"), v);
  for (const v of ["3.51.2", "3.9.0", "3.6.99", "3.50.4", "2.99.99", "", "new", undefined]) assert.ok(!versionAtLeast(v, "3.51.3"), String(v));
});

const UNSUPPORTED = {
  "no module": [() => { throw Object.assign(new Error("No such built-in module: node:sqlite"), { code: "ERR_UNKNOWN_BUILTIN_MODULE" }); }, "module", /no built-in SQLite/],
  "no backup": [() => ({ ...sqlite, backup: undefined }), "backup", /cannot make a backup/],
  "an old SQLite": [sqliteVersion("3.9.4"), "version", /is 3\.9\.4, and 3\.51\.3 is the oldest/],
  "no JSON": [noSuch("json_valid"), "json", /no JSON functions/],
  "no strict tables": [noSuch("STRICT"), "strict tables", /no strict tables/],
  "no write-ahead log": [altered(sql => sql.includes("journal_mode") ? { journal_mode: "delete" } : undefined), "wal", /write-ahead log could not be used/]
};
for (const [name, [load, failing, words]] of Object.entries(UNSUPPORTED)) test("a Node.js with " + name + " is refused in plain words", async t => {
  const dir = folder(t), r = await probe({ dir, load });
  assert.equal(r.ok, false);
  assert.match(r.reason, words);
  assert.equal(r.checks.at(-1).name, failing);
  assert.equal(r.checks.at(-1).ok, false);
  if (failing !== "wal") assert.match(r.reason, /22\.22\.3 or newer/);
  assert.deepEqual(fs.readdirSync(dir), [], "nothing is left behind");
});

test("on an unsupported Node.js nothing is made in a new data folder and nothing changes in an existing one", async t => {
  const load = sqliteVersion("3.51.2"), fresh = folder(t), { dir } = await installed(t), before = tree(dir);
  await assert.rejects(Generations.initialise(fresh, { load }), refusal("RUNTIME_UNSUPPORTED"));
  assert.deepEqual(fs.readdirSync(fresh), []);
  await assert.rejects(Client.open(dir, { load }), refusal("RUNTIME_UNSUPPORTED"));
  assert.deepEqual(tree(dir), before);
});

test("a full disk is said to be one, and not blamed on the Node.js", async t => {
  const load = altered(sql => { if (/CREATE TABLE/.test(sql)) throw Object.assign(new Error("database or disk is full"), { code: "ERR_SQLITE_ERROR", errcode: 13 }); });
  const { dir } = await installed(t), before = tree(dir);
  await assert.rejects(Client.open(dir, { load }), e => { assert.equal(e.code, "STORAGE_FULL"); assert.match(e.message, /no room left/); assert.doesNotMatch(e.message, /Node\.js/); return true; });
  assert.deepEqual(tree(dir), before);
});

test("a Node.js really started without its SQLite is refused, without a crash", t => {
  const script = "require(" + JSON.stringify(path.join(__dirname, "../../storage/sqlite/probe.js")) + ").probe().then(r => console.log(JSON.stringify(r)))";
  if (!process.allowedNodeEnvironmentFlags.has("--experimental-sqlite")) return t.diagnostic("this Node.js cannot switch it off");
  const r = JSON.parse(execFileSync(process.execPath, ["--no-experimental-sqlite", "-e", script], { encoding: "utf8" }));
  assert.equal(r.ok, false);
  assert.match(r.reason, /no built-in SQLite, or it is switched off/);
});

test("shared storage is refused, and storage that cannot be judged is said to be so", () => {
  const linux = type => checkFilesystem("/data", { platform: "linux", statfs: () => ({ type }) });
  assert.deepEqual([linux(0xef53).ok, linux(0xef53).verified], [true, true]);
  for (const type of [0x6969, 0xff534d42, -11317950 /* the same number, signed */, 0xfe534d42, 0x01021997]) assert.equal(linux(type).ok, false, String(type));
  assert.deepEqual([linux(0x65735546).ok, linux(0x65735546).verified], [true, false]);
  const windows = dir => checkFilesystem(dir, { platform: "win32" });
  assert.equal(windows("\\\\server\\games").ok, false);
  assert.equal(windows("\\\\?\\UNC\\server\\games").ok, false);
  for (const at of ["\\\\server\\games", "\\\\?\\UNC\\server\\games"]) assert.equal(checkFilesystem("Z:\\games", { platform: "win32", real: () => at }).ok, false, "a drive letter for " + at);
  for (const dir of ["C:\\games", "\\\\?\\C:\\games"]) assert.deepEqual([windows(dir).ok, windows(dir).verified], [true, false], dir);
});
