"use strict";
// A database that an earlier version of the program made: a copy is upgraded and put in use, and the one from before stays.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const Generations = require("../../storage/sqlite/generations.js");
const Migrations = require("../../storage/sqlite/migrations/index.js");
const { installed, opened, raw, child, wasKilled, refusal } = require("./storage-kit.js");

const NOW = Migrations.loadMigrations().length;
const version = file => raw(file, db => db.prepare("SELECT max(version) AS n FROM schema_migrations").get().n);
const jobs = async s => (await s.call("job.list")).map(j => j.id);
// at the step before the tables of content, with something in it
async function older(t, steps = 3) {
  const made = await installed(t, { steps });
  raw(made.file, db => db.exec("INSERT INTO storage_jobs VALUES ('old', 'test', 'done', NULL, 'then', 'then')"));
  return made;
}

for (const steps of [1, 3, NOW - 1]) test("from step " + steps + ": upgraded once, with its rows, and the one from before is as it was", async t => {
  const { dir, file, generation, installation } = await older(t, steps);
  await assert.rejects(opened(t, dir), refusal("SCHEMA_OUTDATED"));
  let s = await opened(t, dir, { upgrade: true });
  assert.equal(s.upgradedFrom, generation);
  assert.deepEqual([s.health().schemaVersion, s.health().applied, await jobs(s)], [NOW, [], ["old"]]);
  assert.equal((await s.call("database.check")).ok, true);
  await s.call("job.start", { id: "new", job: "test" });
  await s.close();
  const place = Generations.inspect(dir);
  assert.deepEqual([place.state, place.installation, place.generations.length, place.unfinished], ["ready", installation, 2, []]);
  assert.notEqual(place.generation, generation);
  assert.deepEqual([version(file), raw(file, db => db.prepare("SELECT count(*) AS n FROM storage_jobs").get().n)], [steps, 1]);
  s = await opened(t, dir, { upgrade: true });
  assert.deepEqual([s.upgradedFrom, (await jobs(s)).sort()], ["", ["new", "old"]]);
  assert.equal(Generations.inspect(dir).generations.length, 2, "nothing is copied when nothing is pending");
  await s.close();
});

test("what was saved last and is still in the log is in the copy", async t => {
  const { dir, file } = await older(t);
  const { DatabaseSync } = require("node:sqlite"), db = new DatabaseSync(file);
  t.after(() => { try { db.close(); } catch {} });
  db.exec("PRAGMA journal_mode = WAL; PRAGMA wal_autocheckpoint = 0; INSERT INTO storage_jobs VALUES ('late', 'test', 'done', NULL, 'then', 'then')");
  const s = await opened(t, dir, { upgrade: true });
  assert.deepEqual((await jobs(s)).sort(), ["late", "old"]);
  await s.close(); db.close();
});

test("a step that fails, and a disk without room, leave the old database in use and nothing half done", async t => {
  const { dir, generation, file } = await older(t), load = Migrations.loadMigrations, statfs = fs.statfsSync;
  const unchanged = () => { const p = Generations.inspect(dir); assert.deepEqual([p.state, p.generation, p.generations, p.unfinished, version(file)], ["ready", generation, [generation], [], 3]); };
  Migrations.loadMigrations = (...a) => load(...a).map((m, i) => i === NOW - 1 ? { ...m, sql: m.sql + "\nINSERT INTO no_such_table VALUES (1);" } : m);
  try { await assert.rejects(opened(t, dir, { upgrade: true }), refusal("MIGRATION_FAILED")); } finally { Migrations.loadMigrations = load; }
  unchanged();
  fs.statfsSync = (...a) => ({ ...statfs(...a), bavail: 0, bsize: 4096 });
  try { await assert.rejects(opened(t, dir, { upgrade: true }), refusal("STORAGE_FULL")); } finally { fs.statfsSync = statfs; }
  unchanged();
  const s = await opened(t, dir, { upgrade: true });
  assert.deepEqual(await jobs(s), ["old"]);
  await s.close();
});

// The names are those of the files and the folder that the upgrade puts in place, in that order.
for (const [name, when, changed] of [["generation.json", "before", false], ["generation.json", "after", false], ["2", "before", false], ["2", "after", false], ["active.json", "before", false], ["active.json", "after", true]])
  test("killed " + when + " " + (name === "2" ? "the copy" : name) + " has its name: the old database or the new one, whole, and the next start goes on", async t => {
    const { dir, generation, file } = await older(t);
    assert.ok(wasKilled(await child(t, ["upgrade", dir, name, when]).ended));
    const place = Generations.inspect(dir);
    assert.equal(place.state, "ready");
    assert.equal(place.generation !== generation, changed);
    assert.equal(version(file), 3);
    const s = await opened(t, dir, { upgrade: true });
    assert.deepEqual([s.health().schemaVersion, await jobs(s)], [NOW, ["old"]]);
    assert.equal(s.upgradedFrom, changed ? "" : generation);
    await s.close();
    assert.deepEqual(Generations.inspect(dir).unfinished, []);
    assert.ok(fs.existsSync(path.join(dir, "db", "generations", generation, "diabolic.sqlite")));
  });
