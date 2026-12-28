"use strict";
// The data folder of a server that plays from the database, as the tests know it: with state.json, game.json and the other files that
// the database keeps as rows. Reading one answers what is committed now. Nothing here is used without the switch (run.js).
const fs = require("node:fs");
const path = require("node:path");
const { execFileSync } = require("node:child_process");
const Layout = require("../../storage/compat/layout.js");
const Documents = require("../../storage/compat/documents.js");
const { HANDLERS: GameRows, readLive } = require("../../storage/sqlite/game-rows.js");

const real = { ...fs }; // before hook.js puts its own in their place
const ROWS = new Set(["live-state", "game-record", "active-game", "room-setup", "map-names", "saved-hero"]);
const slashes = p => p.split(path.sep).join("/");
const isRow = rel => ROWS.has(Layout.classify(slashes(rel)).kind);

// The database in use, or null while the games of this folder are in files.
function databaseOf(data) {
  try { return path.join(data, "db", "generations", JSON.parse(real.readFileSync(path.join(data, "db", "active.json"), "utf8")).generation, "diabolic.sqlite"); }
  catch { return null; }
}
// A connection of its own for each look, that cannot write: fn(all, db) with all(sql, ...values)
function look(data, fn) {
  const { DatabaseSync } = require("node:sqlite"), db = new DatabaseSync(databaseOf(data), { readOnly: true });
  try { db.exec("PRAGMA busy_timeout = 5000; BEGIN"); return fn(Object.assign((sql, ...values) => db.prepare(sql).all(...values), { live: gameId => readLive(db, gameId).text }), db); } finally { db.close(); }
}
// Every such file with its text not read yet: { path, at (its date or null), text() }
function files(all) {
  const out = [], put = (name, at, text) => out.push({ path: name, at, text });
  for (const g of all("SELECT game_id AS gameId, layout, metadata AS record, join_code AS joinCode, dm_key_hash AS dmKeyHash FROM games ORDER BY game_id")) {
    const places = Layout.placesOf(g), record = Documents.joinRecord(g), names = all("SELECT file_name AS file, name FROM game_maps WHERE game_id = ? ORDER BY position", g.gameId);
    if (record !== null) put(places.record, null, () => record);
    for (const s of all("SELECT saved_at AS at FROM snapshots WHERE game_id = ?", g.gameId)) put(places.state, s.at, () => all.live(g.gameId));
    for (const s of all("SELECT config_key AS key, saved_at AS at FROM map_configs WHERE game_id = ? ORDER BY config_key", g.gameId))
      put(places.setup(s.key), s.at, () => all("SELECT document FROM map_configs WHERE game_id = ? AND config_key = ?", g.gameId, s.key)[0].document);
    if (names.length) put(places.names, null, () => Documents.joinNames(names));
  }
  const [{ note }] = all("SELECT active_note AS note FROM installation");
  if (note !== null) put(Layout.ACTIVE, null, () => note);
  for (const h of all("SELECT hero_id AS id, saved_at AS at, document AS text FROM hero_library ORDER BY hero_id"))
    put(Layout.heroFile(Documents.heroName(h.id)), h.at, () => Documents.joinHero({ text: h.text, seen: all("SELECT game_id AS gameId, hash FROM hero_seen WHERE hero_id = ? ORDER BY position", h.id) }));
  return out;
}
// One of them: { text, at }, or null when the database has none of that name.
const read = (data, rel) => look(data, all => { const f = files(all).find(x => x.path === slashes(rel)); return f ? { text: f.text(), at: f.at } : null; });
const names = data => look(data, all => files(all).map(f => f.path));

// What a server that has ended must not leave: [text]. A game's file beside the database that the database does not know of, rows that
// point at nothing, a list of the table's own rules entries that is not the one in the game, or characters and fights as rows that are not.
function faults(data, tables = false) { // tables: games were to be kept in tables, so those that were saved are
  if (!databaseOf(data)) return [];
  const out = real.readdirSync(data, { recursive: true }).filter(n => !/^db([\\/]|$)/.test(n) && isRow(n) && !/(^|[\\/])campaign[\\/]/.test(n)).map(n => "A file that belongs in the database: " + n);
  look(data, (all, db) => {
    if (all("PRAGMA foreign_key_check").length) out.push("Rows in the database point at nothing.");
    // one that was only opened stays as the import brought it, and so does the copy of a file with another spacing
    if (tables && all("SELECT payload AS text, saved_at AS at, (SELECT max(finished_at) FROM import_runs) AS came FROM snapshots WHERE format <> 2").some(r => r.at > Date.parse(r.came) && JSON.stringify(JSON.parse(r.text)) === r.text)) out.push("A game that was saved is not kept in tables.");
    for (const { id } of all("SELECT game_id AS id FROM snapshots")) {
      let text; try { text = all.live(id); } catch (e) { out.push(e.message); continue; }
      const want = Documents.customEntries(JSON.parse(text).customContent), have = all("SELECT public_id AS key, position, kind, name, body FROM custom_entries WHERE game_id = ? ORDER BY position", id).map(r => ({ ...r }));
      if (JSON.stringify(want) !== JSON.stringify(have)) out.push("The rules entries of game " + id + " are not those in the game.");
      const rows = GameRows["rows.check"](db, { gameId: id });
      if (rows.state !== "ready" || rows.wrong.length) out.push("The characters and fights as rows of game " + id + " are not those in the game: " + [rows.state, rows.problem, ...rows.wrong].filter(Boolean).join("; "));
    }
    for (const h of GameRows["rows.checkHeroes"](db)) out.push("The rows of the saved hero " + h.heroId + " are not its document: " + h.state);
  });
  return out;
}

// ---------- there and back, with no server on the folder ----------
const emptied = (data, keep = []) => { for (const n of real.readdirSync(data)) if (!keep.includes(n)) real.rmSync(path.join(data, n), { recursive: true, force: true, maxRetries: 5, retryDelay: 50 }); };
const beside = data => real.mkdtempSync(path.join(path.dirname(data), "." + path.basename(data) + "-on-database-"));

// The files of the folder become its database, as tools/import_saved_games.js --activate makes it.
async function intoDatabase(data) {
  const { importFiles } = require("../../storage/compat/import.js");
  real.mkdirSync(data, { recursive: true });
  const work = beside(data);
  try {
    const nothing = path.join(data, "nothing-yet.tmp"), empty = !real.readdirSync(data).length;
    if (empty) real.writeFileSync(nothing, "x"); // an import wants something to look at; this kind is left out
    let r;
    try { r = await importFiles(data, work, { activate: true }); }
    catch (e) { if (e.code !== "NOT_FOUND") throw e; real.writeFileSync(nothing, "x"); r = await importFiles(data, work, { activate: true }); } // nothing but empty folders
    if (r.blocked) throw new Error("IMPORT_BLOCKED: " + r.issues.filter(i => i.blocking).map(i => i.code + " " + i.path).join("; "));
    emptied(data);
    real.renameSync(path.join(work, "db"), path.join(data, "db"));
  } finally { real.rmSync(work, { recursive: true, force: true }); }
}
// And the way back, as --export writes it.
async function intoFiles(data) {
  const { exportFiles } = require("../../storage/compat/export.js");
  const work = beside(data);
  try {
    await exportFiles(data, path.join(work, "files"));
    emptied(data);
    for (const n of real.readdirSync(path.join(work, "files"))) real.renameSync(path.join(work, "files", n), path.join(data, n));
  } finally { real.rmSync(work, { recursive: true, force: true }); }
}
const intoFilesNow = data => { execFileSync(process.execPath, ["--no-warnings", __filename, data], { stdio: ["ignore", "ignore", "pipe"] }); };

if (require.main === module) intoFiles(process.argv[2]).catch(e => { console.error(e); process.exitCode = 1; });
module.exports = { real, isRow, databaseOf, read, names, faults, intoDatabase, intoFilesNow };
