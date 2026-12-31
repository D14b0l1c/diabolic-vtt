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
  "game_bindings", "game_collections_off", "game_releases", "receipts", "release_dependencies", "releases", "rulesets"];
const PLAY = ["backup_manifests", "custom_entries", "game_maps", "games", "hero_library", "hero_seen", "import_files", "import_runs", "kept_files", "map_configs", "migration_issues", "snapshots"];
const DETAILS = ["ability_details", "armor_details", "background_details", "class_details", "class_features", "condition_details", "condition_effects", "effect_details", "effect_operations", "feat_details", "item_details", "magic_item_details", "magic_item_rarities",
  "monster_details", "monster_features", "npc_details", "race_details", "race_traits", "release_details", "spell_classes", "spell_details", "subclass_details", "weapon_details", "weapon_properties"];
const ROWS = ["game_rows", "actors", "actor_scores", "actor_skills", "actor_classes", "placements", "encounters", "participants", "purses", "held_items", "actor_spells", "slot_pools", "actor_resources", "effect_clocks", "concentrations",
  "active_effects", "actor_conditions", "hero_sheets", "hero_scores", "hero_skills", "hero_classes", "hero_items", "hero_spells"];
const MADE = ["library_entries", "library_additions", "map_projects", "map_drafts", "map_edits", "map_releases", "map_assets"];
const IN_TABLES = ["game_rest", "whole_copies"], EFFECTS = ["campaign_details", "definition_effect_levels", "definition_effect_subjects", "definition_effects", "hazard_details"];
const ALL = [...TABLES, ...PLAY, ...DETAILS, ...ROWS, ...MADE, ...IN_TABLES, ...EFFECTS];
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
function filled(t, steps = 4) {
  const db = database(t, steps);
  db.exec(`INSERT INTO rulesets VALUES ('${RULES}', 'Test', 'test-core'), ('other-rules', 'Other', 'other-core');
    ${steps > 2 ? `INSERT INTO games (game_id, ruleset_id, layout, metadata) VALUES ('main', '${RULES}', 'root', '{}');` : ""}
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

test("the steps after the first make these tables and no others, all strict, with an index behind every foreign key", t => {
  const db = database(t);
  assert.deepEqual(tables(db).filter(n => !["installation", "schema_migrations", "storage_jobs"].includes(n)), ALL.toSorted());
  for (const r of db.prepare("PRAGMA table_list").all()) if (ALL.includes(r.name)) assert.equal(r.strict, 1, r.name);
  for (const name of ALL) {
    const indexes = db.prepare(`PRAGMA index_list(${name})`).all().map(i => db.prepare(`PRAGMA index_info(${i.name})`).all().map(c => c.name)), keys = Map.groupBy(db.prepare(`PRAGMA foreign_key_list(${name})`).all(), f => f.id);
    for (const key of keys.values()) assert.ok(indexes.some(i => i[0] === key[0].from || key.some(k => k.from === i[0] && k.from !== "ruleset_id")), name + ": " + key.map(k => k.from));
  }
  assert.equal(db.prepare("SELECT count(*) AS n FROM rulesets").get().n, 0, "a ruleset's row comes from the registry");
  for (const { sql } of Migrations.loadMigrations()) for (const r of Rulesets.list()) assert.ok(!sql.includes(r.id));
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
  assert.deepEqual([s.health().applied, s.health().schemaVersion], [[2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12], 12]);
  assert.deepEqual((await s.call("job.list")).map(j => j.id), ["old"]);
  assert.equal((await s.call("database.check")).ok, true);
  await s.close();
  s = await opened(t, dir);
  assert.deepEqual(s.health().applied, []);
  await s.close();
  assert.ok(raw(file, db => [...TABLES, ...DETAILS].every(n => tables(db).includes(n))));
});

test("the content step failing at its end leaves the database as it was", t => {
  const db = database(t, 1), [first, second, third] = Migrations.loadMigrations(), before = dump(db);
  assert.throws(() => Migrations.applyMigrations(db, [first, { ...second, sql: second.sql + "\nINSERT INTO rulesets VALUES ('x', NULL, 'x');" }]), refusal("MIGRATION_FAILED"));
  assert.equal(dump(db), before);
  assert.deepEqual(Migrations.applyMigrations(db, [first, second, third]), [2, 3]);
});

test("the step for saved games: what is there stays, what a game uses points at the game, and a row of no game stops it whole", t => {
  const [first, second, third] = Migrations.loadMigrations(), db = filled(t, 2);
  assert.ok(!tables(db).includes("games"));
  db.exec(`INSERT INTO receipts VALUES (7, NULL, NULL, 'dm', 'r1', '${sha("a")}', NULL, 'set', 'x', 'now'); INSERT INTO game_releases VALUES ('main', '${rel("a")}', 'sa', '${RULES}')`);
  const before = dump(db);
  assert.throws(() => Migrations.applyMigrations(db, [first, second, third]), refusal("MIGRATION_FAILED"));
  assert.equal(dump(db), before);
  db.exec("DELETE FROM game_releases");
  assert.deepEqual(Migrations.applyMigrations(db, [first, second, third]), [3]);
  assert.deepEqual(db.prepare("SELECT receipt_id AS id, command_id AS command FROM receipts").all().map(r => ({ ...r })), [{ id: 7, command: "r1" }]);
  assert.deepEqual(db.prepare("PRAGMA foreign_key_check").all(), []);
  for (const [name, columns] of [["game_releases", ["game_id", "ruleset_id"]], ["receipts", ["game_id"]]])
    assert.ok([...Map.groupBy(db.prepare(`PRAGMA foreign_key_list(${name})`).all().filter(f => f.table === "games"), f => f.id).values()].some(k => k.map(c => c.from).sort().join() === columns.join()), name);
  assert.ok(db.prepare("PRAGMA foreign_key_list(game_bindings)").all().some(f => f.table === "game_releases"));
  // and nothing of the step's own scaffolding is left
  assert.ok(!JSON.stringify(db.prepare("SELECT * FROM sqlite_schema").all()).includes("_next"));
});

test("games, their documents and what an import left: rows that make no sense are refused", t => {
  const db = filled(t, 8), run = `INSERT INTO import_runs VALUES ('run', '${sha("a")}', 'running', 'now', NULL)`;
  db.exec(`${run}; INSERT INTO installation (singleton, installation_id, generation_id, created_at) VALUES (1, 'i', 'g', 'now'); INSERT INTO games (game_id, ruleset_id, layout, metadata) VALUES ('g-1', 'other-rules', 'folder', '{}'); INSERT INTO snapshots VALUES ('main', 1, 0, '{}'); INSERT INTO kept_files VALUES ('uploads/a.png', 'token-picture', 'main', '${sha("1")}', 4, 0)`);
  for (const sql of [
    `INSERT INTO games (game_id, ruleset_id, layout, metadata) VALUES ('g-2', '${RULES}', 'root', '{}')`, // a second first game
    `INSERT INTO games (game_id, ruleset_id, layout, metadata) VALUES ('g-2', 'no-rules', 'folder', '{}')`,
    `INSERT INTO games (game_id, ruleset_id, layout, metadata) VALUES ('g-2', '${RULES}', 'folder', '{"joinCode":"ABCDEF"}')`, // a secret among the rest
    `INSERT INTO games (game_id, ruleset_id, layout, metadata) VALUES ('g-2', '${RULES}', 'folder', '{"dmKeyHash":"x"}')`,
    "UPDATE games SET rev = -1", "UPDATE games SET game_id = 'g-3' WHERE game_id = 'g-1'", "DELETE FROM games WHERE game_id = 'main'",
    "UPDATE installation SET active_game_id = 'g-9'",
    "INSERT INTO snapshots VALUES ('g-1', 1, 0, '[]')", "INSERT INTO snapshots VALUES ('g-1', 1, 0, '{')", "INSERT INTO snapshots VALUES ('g-9', 1, 0, '{}')", "INSERT INTO snapshots VALUES ('main', 1, 0, '{}')",
    "INSERT INTO game_rest VALUES ('g-1', '\"chat\"', '[]')", "INSERT INTO game_rest VALUES ('main', 'chat', '[]')", "INSERT INTO game_rest VALUES ('main', '\"chat\"', '[')", "INSERT INTO whole_copies VALUES ('main', 1, 0, 0, '[]')",
    `INSERT INTO map_configs VALUES ('main', 'short', NULL, 0, '{}')`, `INSERT INTO map_configs VALUES ('main', '${hex("a", 64)}', NULL, 0, 'x')`,
    "INSERT INTO custom_entries VALUES ('main', 'custom:item:a', 0, 'spell', 'A', '{}')", "INSERT INTO custom_entries VALUES ('g-1', 'custom:item:a', 0, 'item', 'A', '{}')", // the second: no saved game to own it
    `INSERT INTO kept_files VALUES ('../auth.json', 'other', NULL, '${sha("1")}', 4, 0)`, `INSERT INTO kept_files VALUES ('/etc/x', 'other', NULL, '${sha("1")}', 4, 0)`, `INSERT INTO kept_files VALUES ('a/../../x', 'other', NULL, '${sha("1")}', 4, 0)`,
    `INSERT INTO kept_files VALUES ('x', 'other', NULL, '${sha("3")}', 4, 0)`, "INSERT INTO kept_files VALUES ('x', 'other', NULL, NULL, 4, 0)",
    "INSERT INTO backup_manifests VALUES ('backups/none.json', 'main', 'none', 'manual', 1, 0, 1)",
    "INSERT INTO hero_library VALUES ('h', 0, 'saved-heroes/pictures/none.png', 0, '{}')", "INSERT INTO hero_seen VALUES ('h', 'main', 0, 'x')",
    "INSERT INTO import_files VALUES ('none', 'x', 'other', NULL, 0, '" + sha("a") + "', 0, 'file', NULL)", "UPDATE import_runs SET state = 'verified'",
    "INSERT INTO migration_issues VALUES (NULL, 'none', 'X', 1, '', NULL, 'x', NULL, NULL)", `DELETE FROM asset_blobs WHERE digest = '${sha("1")}'`,
    `INSERT INTO game_releases VALUES ('g-1', '${rel("a")}', 'sa', '${RULES}')`, // the game is of another ruleset
    `INSERT INTO game_releases VALUES ('g-9', '${rel("a")}', 'sa', '${RULES}')`,
    `INSERT INTO receipts VALUES (NULL, 'g-9', 1, 'dm', 'r1', '${sha("a")}', NULL, 'set', 'x', 'now')`,
    `INSERT INTO receipts VALUES (NULL, 'main', 2, 'dm', 'r1', '${sha("a")}', NULL, 'set', 'x', 'now')`, // not the game's epoch
    `INSERT INTO receipts VALUES (NULL, 'main', 1, 'dm', 'r1', '${sha("a")}', 1, 'set', 'x', 'now')`      // a revision that has not been
  ]) broken(db, sql);
  db.exec(`UPDATE games SET rev = 3, epoch = 2 WHERE game_id = 'main'; INSERT INTO receipts VALUES (NULL, 'main', 2, 'dm', 'r1', '${sha("a")}', 3, 'set', 'x', 'now')`);
  broken(db, "UPDATE games SET rev = 2 WHERE game_id = 'main'"); broken(db, "UPDATE games SET epoch = 1 WHERE game_id = 'main'");
  // a file that came with an import is measured once
  db.exec(`INSERT INTO asset_blobs VALUES ('${sha("5")}', 9, 'application/octet-stream', NULL, NULL, 'sha256/55', 'now')`);
  broken(db, `UPDATE asset_blobs SET bytes = 8 WHERE digest = '${sha("5")}'`);
  db.exec(`UPDATE asset_blobs SET mime = 'image/png', width = 2, height = 2 WHERE digest = '${sha("5")}'`);
  broken(db, `UPDATE asset_blobs SET width = 3 WHERE digest = '${sha("5")}'`);
});
