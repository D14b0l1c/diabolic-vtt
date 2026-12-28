// Run from repository root: node --test app/tests/storage/content-schema.test.js
// The content tables themselves: which there are, their rules, a release that raw SQL cannot change either, and the upgrade from
// a database that has only the first step.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const sqlite = require("node:sqlite");
const Migrations = require("../../storage/sqlite/migrations/index.js");
const Connection = require("../../storage/sqlite/connection.js");
const Rulesets = require("../../engine/rulesets.js");
const { folder, installed, opened, raw, tree, refusal } = require("./storage-kit.js");

const TABLES = ["asset_blobs", "asset_refs", "campaign_sources", "campaigns", "content_licenses", "content_sources", "creators", "definition_edges", "definitions",
  "game_bindings", "game_releases", "receipts", "release_dependencies", "releases", "rulesets"];
const RULES = "test-rules", hex = (c, n) => c.repeat(n), rel = c => "rel_" + hex(c, 32), sha = c => "sha256:" + hex(c, 64);
const tables = db => db.prepare("SELECT name FROM sqlite_schema WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name").all().map(r => r.name);
const dump = db => JSON.stringify([db.prepare("SELECT * FROM sqlite_schema ORDER BY name").all(), tables(db).map(t => db.prepare(`SELECT * FROM ${t}`).all()), Connection.pragma(db, "user_version")]);

function database(t, steps) {
  const db = Connection.openDatabase(sqlite, path.join(folder(t), "x.sqlite"), { create: true });
  t.after(() => db.close());
  Connection.configure(db);
  Migrations.applyMigrations(db, Migrations.loadMigrations().slice(0, steps));
  return db;
}
// Two published releases, the second needing the first, and a draft, written by hand.
function filled(t) {
  const db = database(t);
  db.exec(`INSERT INTO rulesets VALUES ('${RULES}', 'Test', 'test-core'), ('other-rules', 'Other', 'other-core');
    INSERT INTO creators VALUES ('c1', 'dm', 'Harbor Lab', NULL, 'now');
    INSERT INTO content_licenses VALUES ('l1', NULL, NULL, NULL, 'unknown');
    INSERT INTO asset_blobs VALUES ('${sha("1")}', 4, 'image/png', 2, 2, 'sha256/11', 'now'), ('${sha("2")}', 4, 'image/png', 2, 2, 'sha256/22', 'now')`);
  for (const [i, c] of ["a", "b", "d"].entries()) {
    db.exec(`INSERT INTO content_sources VALUES ('s${c}', 'c1', '${RULES}', 'pack-${c}', 'hb-pack-${c}', 'homebrew', NULL, 'Pack', NULL, 'private', 'now');
      INSERT INTO releases VALUES ('${rel(c)}', 's${c}', '${RULES}', 1, '1.0.0', '${sha(c)}', 1, 'l1', NULL, '{}');
      INSERT INTO definitions VALUES ('${rel(c)}', 'hb-pack-${c}:item:rope', 'item', 'Rope', 0, 1, '{}'), ('${rel(c)}', 'hb-pack-${c}:item:hook', 'item', 'Hook', 0, 1, '{}');
      INSERT INTO asset_refs VALUES ('${rel(c)}/${sha("1")}', '${sha("1")}', 'c1', '${rel(c)}', 'l1')`);
    if (i) db.exec(`INSERT INTO release_dependencies VALUES ('${rel(c)}', 'pack-a', '${RULES}', '["1.0.0"]', 1, '${rel("a")}');
      INSERT INTO definition_edges VALUES ('${rel(c)}', 'hb-pack-${c}:item:rope', 0, 'uses', '${rel("a")}', 'hb-pack-a:item:hook', 'item')`);
    if (c !== "d") db.exec(`UPDATE releases SET published_at = 'now' WHERE release_id = '${rel(c)}'`);
  }
  return db;
}
const broken = (db, sql, why) => { const before = dump(db); assert.throws(() => db.exec(sql), e => (e.errcode & 0xff) === 19 && (!why || why.test(e.message)), sql); assert.equal(dump(db), before, sql); };

test("the second step makes these tables and no others, all strict, with an index behind every foreign key", t => {
  const db = database(t);
  assert.deepEqual(tables(db).filter(n => !["installation", "schema_migrations", "storage_jobs"].includes(n)), TABLES);
  for (const r of db.prepare("PRAGMA table_list").all()) if (TABLES.includes(r.name)) assert.equal(r.strict, 1, r.name);
  for (const name of TABLES) {
    const indexes = db.prepare(`PRAGMA index_list(${name})`).all().map(i => db.prepare(`PRAGMA index_info(${i.name})`).all().map(c => c.name)), keys = Map.groupBy(db.prepare(`PRAGMA foreign_key_list(${name})`).all(), f => f.id);
    for (const key of keys.values()) assert.ok(indexes.some(i => i[0] === key[0].from || key.some(k => k.from === i[0] && k.from !== "ruleset_id")), name + ": " + key.map(k => k.from));
  }
  assert.equal(db.prepare("SELECT count(*) AS n FROM rulesets").get().n, 0, "a ruleset's row comes from the registry");
  const sql = fs.readFileSync(path.join(__dirname, "../../storage/sqlite/migrations/0002-content.sql"), "utf8");
  for (const r of Rulesets.list()) assert.ok(!sql.includes(r.id));
});

test("lists use their index, and a game's key is found by its own", t => {
  const db = database(t), plan = sql => db.prepare("EXPLAIN QUERY PLAN " + sql).all().map(r => r.detail).join("; ");
  assert.match(plan("SELECT public_id FROM definitions WHERE release_id = 'x' AND kind = 'item' ORDER BY name COLLATE NOCASE, public_id"), /^SEARCH definitions USING COVERING INDEX definition_list/);
  assert.match(plan("SELECT game_id FROM game_releases WHERE release_id = 'x'"), /COVERING INDEX release_usage/);
  assert.match(plan("SELECT * FROM game_bindings WHERE game_id = 'x' AND public_id = 'y'"), /PRIMARY KEY/);
  assert.match(plan("SELECT source_key FROM content_sources WHERE ruleset_id = 'x'"), /INDEX content_sources_ruleset/);
});

test("rows that make no sense are refused", t => {
  const db = filled(t), d = rel("d");
  for (const sql of [
    `INSERT INTO content_sources VALUES ('sx', 'nobody', '${RULES}', 'x', 'hb-x', 'homebrew', NULL, 'X', NULL, 'private', 'now')`,
    `INSERT INTO content_sources VALUES ('sx', 'c1', 'no-rules', 'x', 'hb-x', 'homebrew', NULL, 'X', NULL, 'private', 'now')`,
    `INSERT INTO content_sources VALUES ('sx', 'c1', '${RULES}', 'pack-a', 'hb-pack-a', 'homebrew', NULL, 'X', NULL, 'private', 'now')`, // the same creator's id twice
    `INSERT INTO content_sources VALUES ('sx', 'c1', '${RULES}', 'x', 'hb-x', 'campaign', NULL, 'X', NULL, 'private', 'now')`,
    `INSERT INTO releases VALUES ('${rel("e")}', 'sa', 'other-rules', 2, '2.0.0', '${sha("e")}', 1, 'l1', NULL, '{}')`, // not the collection's ruleset
    `INSERT INTO releases VALUES ('${rel("e")}', 'sa', '${RULES}', 2, '2.0.0', '${sha("E")}', 1, 'l1', NULL, '{}')`,
    `INSERT INTO releases VALUES ('rel_1', 'sa', '${RULES}', 2, '2.0.0', '${sha("e")}', 1, 'l1', NULL, '{}')`,
    `INSERT INTO releases VALUES ('${rel("e")}', 'sa', '${RULES}', 2, '2.0.0', '${sha("e")}', 1, 'l1', NULL, '[]')`,
    `INSERT INTO releases VALUES ('${rel("e")}', 'sa', '${RULES}', 2, '1.0.0', '${sha("e")}', 1, 'l1', NULL, '{}')`, // the version label again
    `INSERT INTO releases VALUES ('${rel("e")}', 'sa', '${RULES}', 2, '2.0.0', '${sha("a")}', 1, 'l1', NULL, '{}')`, // the digest again
    `INSERT INTO releases VALUES ('${rel("e")}', 'sa', '${RULES}', 2, '2.0.0', '${sha("e")}', 1, 'l1', 'now', '{}')`, // published before it is filled
    `INSERT INTO release_dependencies VALUES ('${d}', 'x', '${RULES}', '["1"]', 1, NULL)`,
    `INSERT INTO release_dependencies VALUES ('${rel("d")}', 'x', 'other-rules', '["1"]', 0, NULL)`,
    `INSERT INTO release_dependencies VALUES ('${d}', 'x', '${RULES}', '["1"]', 1, '${d}')`,
    `INSERT INTO definitions VALUES ('${d}', 'hb-pack-d:item:x', 'spell', 'X', 0, 1, '{}')`,
    `INSERT INTO definitions VALUES ('${d}', 'hb-pack-d:item:x', 'item', 'X', 0, 1, '[]')`,
    `INSERT INTO definitions VALUES ('${d}', 'hb-pack-d:item:x', 'item', 'X', 2, 1, '{}')`,
    `INSERT INTO definition_edges VALUES ('${d}', 'hb-pack-d:item:rope', 1, 'uses', '${rel("a")}', 'hb-pack-a:item:hook', 'spell')`,
    `INSERT INTO definition_edges VALUES ('${d}', 'hb-pack-d:item:rope', 1, 'uses', '${rel("b")}', 'hb-pack-b:item:hook', 'item')`, // no dependency of it
    `INSERT INTO asset_blobs VALUES ('${sha("3")}', 4, 'image/png', 2, 2, '../x', 'now')`,
    `INSERT INTO asset_blobs VALUES ('${sha("3")}', 0, 'image/png', 2, 2, 'x', 'now')`,
    `INSERT INTO asset_refs VALUES ('c1/${sha("3")}', '${sha("3")}', 'c1', NULL, NULL)`, // no such file
    `INSERT INTO asset_refs VALUES ('mine', '${sha("2")}', 'c1', NULL, NULL)`,
    `INSERT INTO game_releases VALUES ('main', '${d}', 'sd', '${RULES}')`, // not published
    `INSERT INTO game_releases VALUES ('main', '${rel("a")}', 'sb', '${RULES}')`,
    `INSERT INTO game_bindings VALUES ('main', 'hb-pack-a:item:rope', '${rel("a")}', 'item')`, // the game does not use it
    `INSERT INTO campaigns VALUES ('k1', 'c1', 'keep', 'no-rules', 'Keep', 'now')`,
    `INSERT INTO receipts VALUES (NULL, 'main', NULL, 'dm', 'r1', '${sha("a")}', NULL, 'set', 'main', 'now')`,
    `INSERT INTO receipts VALUES (NULL, NULL, NULL, 'dm', 'r1', '${sha("a")}', 3, 'set', 'x', 'now')`
  ]) broken(db, sql);
  db.exec(`INSERT INTO campaigns VALUES ('k1', 'c1', 'keep', 'other-rules', 'Keep', 'now')`);
  broken(db, `INSERT INTO campaign_sources VALUES ('k1', 'sa', 'other-rules', 1, NULL)`);
  broken(db, `INSERT INTO campaign_sources VALUES ('k1', 'sa', '${RULES}', 1, NULL)`);
  db.exec(`INSERT INTO game_releases VALUES ('main', '${rel("a")}', 'sa', '${RULES}'); INSERT INTO game_bindings VALUES ('main', 'hb-pack-a:item:rope', '${rel("a")}', 'item')`);
  broken(db, "DELETE FROM game_releases");
  db.exec(`INSERT INTO receipts VALUES (NULL, NULL, NULL, 'dm', 'r1', '${sha("a")}', NULL, 'set', 'x', 'now')`);
  broken(db, `INSERT INTO receipts VALUES (NULL, NULL, NULL, 'dm', 'r1', '${sha("b")}', NULL, 'set', 'x', 'now')`);
});

test("raw SQL cannot change, add to, take from, replace or remove a published release", t => {
  const db = filled(t), b = rel("b"), d = rel("d"), still = /does not change|not deleted|a release is new|FOREIGN KEY|there already/;
  const last = table => db.prepare(`SELECT rowid AS n FROM ${table} WHERE release_id = ? LIMIT 1`).get(b).n;
  for (const sql of [
    `UPDATE releases SET pack = '{"x":1}' WHERE release_id = '${b}'`,
    `UPDATE releases SET published_at = NULL WHERE release_id = '${b}'`,
    `UPDATE OR REPLACE releases SET release_id = '${b}' WHERE release_id = '${d}'`,
    `DELETE FROM releases WHERE release_id = '${b}'`,
    `INSERT OR REPLACE INTO releases VALUES ('${b}', 'sb', '${RULES}', 1, '1.0.0', '${sha("b")}', 1, 'l1', NULL, '{"x":1}')`,
    `INSERT OR REPLACE INTO releases VALUES ('${rel("e")}', 'sb', '${RULES}', 2, '1.0.0', '${sha("e")}', 1, 'l1', NULL, '{"x":1}')`,
    `INSERT OR REPLACE INTO releases (rowid, release_id, source_key, ruleset_id, revision, version_label, digest, format, license_id, pack) VALUES (${last("releases")}, '${rel("e")}', 'sb', '${RULES}', 2, '2', '${sha("e")}', 1, 'l1', '{}')`,
    `INSERT INTO releases VALUES ('${b}', 'sb', '${RULES}', 1, '1.0.0', '${sha("b")}', 1, 'l1', NULL, '{}') ON CONFLICT DO UPDATE SET pack = '{"x":1}'`,
    `INSERT INTO definitions VALUES ('${b}', 'hb-pack-b:item:new', 'item', 'New', 0, 1, '{}')`,
    `INSERT OR REPLACE INTO definitions VALUES ('${b}', 'hb-pack-b:item:rope', 'item', 'New', 0, 1, '{}')`,
    `INSERT OR REPLACE INTO definitions (rowid, release_id, public_id, kind, name, dm_only, format, body) VALUES (${last("definitions")}, '${d}', 'hb-pack-d:item:new', 'item', 'New', 0, 1, '{}')`,
    `UPDATE definitions SET body = '{"x":1}' WHERE release_id = '${b}'`,
    `UPDATE OR REPLACE definitions SET release_id = '${b}' WHERE release_id = '${d}'`,
    `DELETE FROM definitions WHERE release_id = '${b}'`,
    `INSERT INTO definition_edges VALUES ('${b}', 'hb-pack-b:item:hook', 0, 'uses', '${b}', 'hb-pack-b:item:rope', 'item')`,
    `INSERT OR REPLACE INTO definition_edges VALUES ('${b}', 'hb-pack-b:item:rope', 0, 'uses', '${b}', 'hb-pack-b:item:rope', 'item')`,
    `UPDATE definition_edges SET relation = 'x' WHERE release_id = '${b}'`,
    `DELETE FROM definition_edges WHERE release_id = '${b}'`,
    `INSERT INTO release_dependencies VALUES ('${b}', 'x', '${RULES}', '["1"]', 0, NULL)`,
    `INSERT OR REPLACE INTO release_dependencies VALUES ('${b}', 'pack-a', '${RULES}', '["1"]', 0, NULL)`,
    `UPDATE release_dependencies SET required = 0 WHERE release_id = '${b}'`,
    `DELETE FROM release_dependencies WHERE release_id = '${b}'`,
    `INSERT INTO asset_refs VALUES ('${b}/${sha("2")}', '${sha("2")}', 'c1', '${b}', 'l1')`,
    `INSERT OR REPLACE INTO asset_refs VALUES ('${b}/${sha("1")}', '${sha("1")}', 'c1', '${b}', 'l1')`,
    `UPDATE asset_refs SET license_id = 'l1' WHERE release_id = '${b}'`,
    `DELETE FROM asset_refs WHERE release_id = '${b}'`,
    "UPDATE content_licenses SET redistribution = 'allowed'",
    "INSERT OR REPLACE INTO content_licenses VALUES ('l1', NULL, NULL, NULL, 'allowed')",
    "DELETE FROM content_licenses",
    "UPDATE asset_blobs SET mime = 'text/html'",
    `INSERT OR REPLACE INTO asset_blobs VALUES ('${sha("1")}', 9, 'text/html', NULL, NULL, 'sha256/11', 'now')`,
    "UPDATE content_sources SET creator_id = 'c2'",
    "DELETE FROM content_sources"
  ]) {
    broken(db, sql, /UPDATE content|DELETE FROM content|asset_blobs/.test(sql) ? null : still);
    // the same without the foreign keys, which another program may leave off
    db.exec("PRAGMA foreign_keys = OFF");
    if (!/^DELETE FROM content/.test(sql)) broken(db, sql);
    db.exec("PRAGMA foreign_keys = ON");
  }
  // a draft can be given up
  db.exec(`DELETE FROM definition_edges WHERE release_id = '${d}'; DELETE FROM asset_refs WHERE release_id = '${d}'; DELETE FROM definitions WHERE release_id = '${d}'; DELETE FROM release_dependencies WHERE release_id = '${d}'; DELETE FROM releases WHERE release_id = '${d}'`);
  assert.equal(db.prepare("PRAGMA foreign_key_check").all().length, 0);
});

test("a database with only the first step: refused until asked, upgraded whole, its rows kept, and nothing the second time", async t => {
  const { dir, file } = await installed(t, { steps: 1 });
  raw(file, db => { assert.ok(!tables(db).includes("releases")); db.exec("INSERT INTO storage_jobs VALUES ('old', 'test', 'done', NULL, 'then', 'then')"); });
  const before = tree(dir);
  await assert.rejects(opened(t, dir), refusal("SCHEMA_OUTDATED"));
  assert.deepEqual(tree(dir), before);
  let s = await opened(t, dir, { migrate: true });
  assert.deepEqual([s.health().applied, s.health().schemaVersion], [[2], 2]);
  assert.deepEqual((await s.call("job.list")).map(j => j.id), ["old"]);
  assert.equal((await s.call("database.check")).ok, true);
  await s.close();
  s = await opened(t, dir);
  assert.deepEqual(s.health().applied, []);
  await s.close();
  assert.ok(raw(file, db => TABLES.every(n => tables(db).includes(n))));
});

test("the content step failing at its end leaves the database as it was", t => {
  const db = database(t, 1), [first, second] = Migrations.loadMigrations(), before = dump(db);
  assert.throws(() => Migrations.applyMigrations(db, [first, { ...second, sql: second.sql + "\nINSERT INTO rulesets VALUES ('x', NULL, 'x');" }]), refusal("MIGRATION_FAILED"));
  assert.equal(dump(db), before);
  assert.deepEqual(Migrations.applyMigrations(db, [first, second]), [2]);
});
