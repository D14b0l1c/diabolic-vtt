// Run from repository root: node --test app/tests/storage/migrations.test.js
// The upgrade steps: numbered, unchanged, each applied once with its record, and a database that does not match is refused.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const sqlite = require("node:sqlite");
const Migrations = require("../../storage/sqlite/migrations/index.js");
const Connection = require("../../storage/sqlite/connection.js");
const { folder, installed, opened, raw, tree, refusal } = require("./storage-kit.js");

const sum = s => crypto.createHash("sha256").update(s).digest("hex");
// a folder of steps, and the list that goes with it
function steps(t, ...sql) {
  const dir = folder(t), list = sql.map((s, i) => { const file = "000" + (i + 1) + "-step.sql"; fs.writeFileSync(path.join(dir, file), s); return { version: i + 1, file, sha256: sum(s) }; });
  return { dir, list, load: () => Migrations.loadMigrations(dir, list) };
}
function database(t) {
  const file = path.join(folder(t), "x.sqlite"), db = Connection.openDatabase(sqlite, file, { create: true });
  Connection.configure(db);
  t.after(() => { try { db.close(); } catch {} });
  return { db, file };
}
const tables = db => db.prepare("SELECT name FROM sqlite_schema WHERE type = 'table' ORDER BY name").all().map(r => r.name);
const FIRST = Migrations.loadMigrations()[0].sql;

test("the steps of this program are in order and unchanged, and the first makes only the installation's own tables", t => {
  const all = Migrations.loadMigrations(), { db } = database(t);
  assert.deepEqual(all.map(m => m.version), all.map((_, i) => i + 1));
  assert.deepEqual(Migrations.applyMigrations(db, all.slice(0, 1)), [1]);
  assert.deepEqual(tables(db), ["installation", "schema_migrations", "storage_jobs"]);
  assert.equal(Connection.pragma(db, "user_version"), 1);
  assert.deepEqual({ ...db.prepare("SELECT version, checksum FROM schema_migrations").get() }, { version: 1, checksum: all[0].checksum });
});

test("a changed, missing, extra or misnumbered step file is refused; other line ends are not a change", t => {
  const s = steps(t, FIRST, "CREATE TABLE a (n INTEGER) STRICT;\n"), second = path.join(s.dir, "0002-step.sql");
  assert.equal(s.load().length, 2);
  fs.writeFileSync(second, "CREATE TABLE a (n INTEGER) STRICT;\r\n");
  assert.equal(s.load().length, 2);
  fs.writeFileSync(second, "CREATE TABLE a (n TEXT) STRICT;\n");
  assert.throws(s.load, refusal("MIGRATION_INVALID"));
  fs.unlinkSync(second);
  assert.throws(s.load, refusal("MIGRATION_INVALID"));
  assert.throws(() => Migrations.loadMigrations(s.dir, [{ ...s.list[0], version: 2 }]), refusal("MIGRATION_INVALID"));
  fs.writeFileSync(path.join(s.dir, "0003-step.sql"), "");
  assert.throws(() => Migrations.loadMigrations(s.dir, s.list.slice(0, 1)), refusal("MIGRATION_INVALID"));
});

test("a step may not end its transaction or change the connection", t => {
  for (const sql of ["COMMIT;", "CREATE TABLE a (n INTEGER) STRICT; COMMIT;", "PRAGMA foreign_keys = OFF;", "BEGIN;", "begin immediate;", "ATTACH 'x' AS y;"])
    assert.throws(steps(t, sql).load, refusal("MIGRATION_INVALID"), sql);
  assert.equal(steps(t, "CREATE TRIGGER x AFTER INSERT ON a\nBEGIN\n  SELECT 1;\nEND;").load().length, 1);
});

test("a step that fails leaves the steps before it, and nothing of itself", t => {
  const { db } = database(t), all = steps(t, FIRST, "CREATE TABLE a (n INTEGER) STRICT;", "CREATE TABLE b (n INTEGER) STRICT; INSERT INTO b VALUES ('x');").load();
  assert.throws(() => Migrations.applyMigrations(db, all), refusal("MIGRATION_FAILED"));
  assert.equal(Migrations.schemaStatus(db, all).version, 2);
  assert.ok(tables(db).includes("a") && !tables(db).includes("b"));
});

test("a second upgrade does nothing", t => {
  const { db } = database(t), all = steps(t, FIRST, "CREATE TABLE a (n INTEGER) STRICT;").load(), record = () => JSON.stringify(db.prepare("SELECT * FROM schema_migrations").all());
  assert.deepEqual(Migrations.applyMigrations(db, all, () => "first"), [1, 2]);
  const before = record();
  assert.deepEqual(Migrations.applyMigrations(db, all, () => "second"), []);
  assert.equal(record(), before);
});

test("an upgrade through the worker: refused until asked for, applied once, nothing the second time, and then too new for this program", async t => {
  const { dir, file } = await installed(t), fault = "next-version", next = Migrations.loadMigrations().length + 1;
  await assert.rejects(opened(t, dir, { fault }), refusal("SCHEMA_OUTDATED"));
  await assert.rejects(opened(t, dir, { fault: "bad-next-version", migrate: true }), refusal("MIGRATION_FAILED"));
  let s = await opened(t, dir, { fault, migrate: true });
  assert.deepEqual([s.health().applied, s.health().schemaVersion], [[next], next]);
  await s.close();
  s = await opened(t, dir, { fault, migrate: true });
  assert.deepEqual([s.health().applied, s.health().schemaVersion], [[], next]);
  await s.close();
  const before = tree(dir);
  await assert.rejects(opened(t, dir, { migrate: true }), refusal("SCHEMA_TOO_NEW"));
  assert.deepEqual(tree(dir), before, "a newer database is not touched");
  assert.equal(raw(file, db => Connection.pragma(db, "user_version")), next);
});

const TAMPERED = {
  "a changed sum": ["UPDATE schema_migrations SET checksum = '" + "0".repeat(64) + "'", "SCHEMA_INCONSISTENT"],
  "a missing row": ["DELETE FROM schema_migrations", "SCHEMA_INCONSISTENT"],
  "a gap": ["UPDATE schema_migrations SET version = 99 WHERE version = 1", "SCHEMA_INCONSISTENT"],
  "no record": ["DROP TABLE schema_migrations", "SCHEMA_INCONSISTENT"],
  "a lower number than its record": ["PRAGMA user_version = 0", "SCHEMA_INCONSISTENT"],
  "a far newer number": ["PRAGMA user_version = 99", "SCHEMA_TOO_NEW"]
};
for (const [name, [sql, code]] of Object.entries(TAMPERED)) test("a database with " + name + " is refused and left as it is", async t => {
  const { dir, file } = await installed(t);
  raw(file, db => db.exec(sql));
  const before = tree(dir);
  await assert.rejects(opened(t, dir, { migrate: true }), refusal(code));
  assert.deepEqual(tree(dir), before);
});
