"use strict";
// Installed collections, which versions each game uses, and the builders' library, taken whole from one database to another: from the one that the Workshop's
// store keeps beside games in files to the one an import makes, and back (docs/engineering/sqlite-foundation.md). Every id, date and digest
// stays what it was, so a request that is sent again after the move is still known. The database that is read is copied first and only
// the copy is opened, because opening one can already write beside it.
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const crypto = require("node:crypto");
const { StorageError } = require("../contract.js");
const Assets = require("./assets.js");
const Connection = require("./connection.js");
const Generations = require("./generations.js");
const Migrations = require("./migrations/index.js");

const RELEASE = " WHERE release_id = ?", LIBRARY = " WHERE game_id IS NULL"; // (a receipt without a game is the library's: also who a creator is, is found by one)
// What is copied, in an order in which every row finds what it points at; a release goes with everything of it, in the order they were published
const BEFORE = ["rulesets", "content_licenses", "creators", "content_sources"], OF_A_RELEASE = ["release_dependencies", "asset_refs", "definitions", "definition_edges"], AFTER = ["campaigns", "campaign_sources"], MADE = ["library_entries", "library_additions", "map_projects", "map_drafts", "map_edits", "map_releases", "map_assets"], OF_A_GAME = ["game_releases", "game_bindings", "game_collections_off"];
const COLUMNS = new Map();
function columnsOf(db, table) {
  if (!COLUMNS.has(table)) COLUMNS.set(table, db.prepare("SELECT name FROM pragma_table_info(?)").all(table).map(c => c.name).filter(c => c !== "receipt_id"));
  return COLUMNS.get(table);
}
const put = (db, table, how = "") => { const names = columnsOf(db, table), s = db.prepare("INSERT INTO " + table + " (" + names.join(", ") + ") VALUES (" + names.map(() => "?").join(", ") + ")" + how); return row => s.run(...names.map(n => row[n])); };
const rows = (db, table, where = "", ...values) => db.prepare("SELECT " + columnsOf(db, table).join(", ") + " FROM " + table + where).iterate(...values);

// The campaigns made here are no part of it: they are made from their folders, wherever those are (../own-campaigns.js).
const MADE_HERE = "SELECT creator_id FROM creators WHERE principal = 'system:campaigns'", MADE_SOURCES = "SELECT source_key FROM content_sources WHERE creator_id IN (" + MADE_HERE + ")", MADE_RELEASES = "SELECT release_id FROM releases WHERE source_key IN (" + MADE_SOURCES + ")";
const NOT_MADE = { creators: ["creator_id", MADE_HERE], content_sources: ["source_key", MADE_SOURCES], releases: ["release_id", MADE_RELEASES], ...Object.fromEntries([...OF_A_RELEASE.filter(t => t !== "asset_refs"), "game_releases", "game_bindings"].map(t => [t, ["release_id", MADE_RELEASES]])) };
const less = (table, where = "") => (NOT_MADE[table] ? (where ? where + " AND " : " WHERE ") + NOT_MADE[table][0] + " NOT IN (" + NOT_MADE[table][1] + ")" : where);
// The games of a list that use homebrew. The application's own collections alone say nothing: a game played from the database has them anyway (../shipped.js).
function using(db, games) { const uses = db.prepare("SELECT 1 FROM game_releases JOIN content_sources USING (source_key) WHERE game_id = ? AND source_type = 'homebrew' AND source_key NOT IN (" + MADE_SOURCES + ") LIMIT 1"), off = db.prepare("SELECT 1 FROM game_collections_off WHERE game_id = ? LIMIT 1"); return games.filter(id => uses.get(id) || off.get(id)); }
// { collections, versions } of homebrew, and how many of the games (a list of ids) use some; made: how much is in the builders' library, when there is some
function count(db, games) {
  const one = sql => db.prepare(sql).get();
  const { versions, collections } = one("SELECT count(*) AS versions, count(DISTINCT source_key) AS collections FROM releases JOIN content_sources USING (source_key) WHERE source_type = 'homebrew' AND published_at IS NOT NULL AND source_key NOT IN (" + MADE_SOURCES + ")");
  const made = one("SELECT (SELECT count(*) FROM library_entries) + (SELECT count(*) FROM library_additions) + (SELECT count(*) FROM map_projects) AS n").n;
  return { collections, versions, games: using(db, games).length, ...(made ? { made } : {}) };
}
// The same for the same contents, wherever they stand
function digest(db, games) {
  const hash = crypto.createHash("sha256"), add = (table, list) => { for (const r of list) hash.update(JSON.stringify([table, ...Object.values(r)]) + "\n"); };
  const sorted = (table, by, where = "") => add(table, rows(db, table, less(table, where) + " ORDER BY " + by));
  sorted("creators", "creator_id"); sorted("content_licenses", "license_id"); sorted("content_sources", "source_key"); sorted("releases", "release_id"); sorted("release_dependencies", "release_id, source_id");
  sorted("definitions", "release_id, public_id"); sorted("definition_edges", "release_id, public_id, position"); sorted("asset_refs", "ref_id"); sorted("campaigns", "campaign_key"); sorted("campaign_sources", "campaign_key, source_key"); sorted("receipts", "principal, command_id", LIBRARY);
  for (const [table, by] of [["library_entries", "kind, entry_id"], ["library_additions", "position"], ["map_projects", "project_id"], ["map_drafts", "project_id, board_id, revision"], ["map_edits", "project_id, board_id, revision"], ["map_releases", "project_id, release_id"], ["map_assets", "project_id, digest"]]) sorted(table, by);
  for (const id of using(db, games).sort()) { add("game_releases", rows(db, "game_releases", less("game_releases", " WHERE game_id = ?") + " ORDER BY release_id", id)); add("game_bindings", rows(db, "game_bindings", less("game_bindings", " WHERE game_id = ?") + " ORDER BY public_id", id)); }
  return "sha256:" + hash.digest("hex");
}
// null when there is nothing that a person installed: the application's own collections the Workshop puts in by itself
function about(db, games) { const n = count(db, games); return n.versions || n.games || n.made ? { ...n, digest: digest(db, games) } : null; }

// Into a database that has none of it yet. keep(digest, bytes): puts a stored file in its place there.
function copy(from, to, keep) {
  return Connection.transaction(to, () => {
    for (const table of BEFORE) { const add = put(to, table, table === "rulesets" ? " ON CONFLICT DO NOTHING" : ""); for (const r of rows(from, table, less(table))) add(r); }
    const blob = put(to, "asset_blobs");
    for (const b of from.prepare("SELECT * FROM asset_blobs WHERE digest IN (SELECT digest FROM asset_refs UNION SELECT digest FROM map_assets)").all()) { keep(b.digest, b.bytes); blob(b); }
    const handed = put(to, "asset_refs"); for (const r of rows(from, "asset_refs", " WHERE release_id IS NULL")) handed(r);
    const add = put(to, "releases"), publish = to.prepare("UPDATE releases SET published_at = ?" + RELEASE), parts = OF_A_RELEASE.map(t => [t, put(to, t)]);
    for (const { id } of from.prepare("SELECT release_id AS id FROM releases WHERE published_at IS NOT NULL AND source_key NOT IN (" + MADE_SOURCES + ") ORDER BY rowid").all()) {
      const r = from.prepare("SELECT * FROM releases" + RELEASE).get(id);
      add({ ...r, published_at: null });
      for (const [table, one] of parts) for (const x of rows(from, table, RELEASE, id)) one(x);
      publish.run(r.published_at, id); // from here on it cannot change
    }
    for (const table of AFTER) { const one = put(to, table); for (const r of rows(from, table)) one(r); }
    for (const table of MADE) { const one = put(to, table); for (const r of rows(from, table, table === "library_additions" ? " ORDER BY position" : "")) one(r); }
    const receipt = put(to, "receipts"); for (const r of rows(from, "receipts", LIBRARY)) receipt(r);
  });
}
// What these games use, for those that use homebrew. They are there already.
function copyUses(from, to, games) {
  Connection.transaction(to, () => { for (const table of OF_A_GAME) { const add = put(to, table); for (const id of using(from, games)) for (const r of rows(from, table, less(table, " WHERE game_id = ?"), id)) add(r); } });
}

// ---------- the database of a data folder that is only read ----------
const SIDES = ["", "-wal"];
// What changes when somebody writes to the database in use there; "" without one
function stamp(dataDir) {
  const place = Generations.inspect(dataDir); if (place.state !== "ready") return "";
  return JSON.stringify([place.generation, SIDES.map(s => { try { const f = fs.statSync(Generations.databaseFile(dataDir, place.generation) + s); return f.size ? [f.size, f.mtimeMs, f.ino] : 0; } catch { return 0; } })]);
}
// { db, close() } on a copy outside the folder, or null when it has no database. Throws a StorageError when there is one that cannot be used.
function open(dataDir, load = Connection.loadSqlite) {
  const place = Generations.inspect(dataDir);
  if (place.state === "uninitialised") return null;
  if (place.state === "recovery") throw new StorageError("RECOVERY_NEEDED", place.reason);
  let sqlite; try { sqlite = load(); } catch (e) { throw new StorageError("RUNTIME_UNSUPPORTED", "There is a database in the folder.", { cause: e }); }
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "diabolic-vtt-collections-")), file = path.join(dir, "copy.sqlite"), gone = () => fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 });
  let db = null;
  try {
    const before = stamp(dataDir), from = Generations.databaseFile(dataDir, place.generation);
    for (const s of SIDES) try { fs.copyFileSync(from + s, file + s); fs.chmodSync(file + s, 0o600); } catch (e) { if (!s || e.code !== "ENOENT") throw new StorageError(e.code === "ENOSPC" ? "STORAGE_FULL" : "STORAGE_IO", "(" + e.code + ")", { cause: e }); }
    if (stamp(dataDir) !== before) throw new StorageError("SOURCE_CHANGED", "The database.");
    db = Connection.openDatabase(sqlite, file);
    const steps = Migrations.loadMigrations(); Migrations.schemaStatus(db, steps); Migrations.applyMigrations(db, steps);
    if (Connection.pragma(db, "integrity_check(1)") !== "ok" || db.prepare("PRAGMA foreign_key_check").all().length) throw new StorageError("DATABASE_DAMAGED");
    return { db, close() { db.close(); gone(); } };
  } catch (e) { try { db?.close(); } catch {} gone(); throw Connection.mapError(e); }
}
// about() of a data folder
function look(dataDir, games, load) { const s = open(dataDir, load); if (!s) return null; try { return about(s.db, games); } finally { s.close(); } }

// A stored file of one data folder, for copy(): it goes into the store of another
const keeper = (from, to) => (digest, bytes) => to.keep(Assets.create(from).pathOf(digest), { digest, bytes });

module.exports = { about, using, copy, copyUses, stamp, open, look, keeper };
