"use strict";
// One connection to a database file: opened, recognised, set up and read back, and its transactions. Used by the worker, and
// by the maintenance steps that run with no worker (sqlite/generations.js).
const fs = require("node:fs");
const path = require("node:path");
const { StorageError } = require("../contract.js");

const APPLICATION_ID = 0x44565454; // "DVTT", in the file's own header: a file without it is not ours
const SETTINGS = { busy_timeout: 2500, foreign_keys: 1, synchronous: 2 /* FULL */, wal_autocheckpoint: 1000 };

// Loaded only when the database is really wanted: on some Node lines loading it prints a warning, on others it is not there.
const loadSqlite = () => require("node:sqlite");

// A path as SQLite is given it. On Windows it opens no path of more than 260 letters unless it is written in this longer way, which
// fs does by itself. On other systems it is the path as it is.
const fullName = file => path.toNamespacedPath(file);

const pragma = (db, sql) => Object.values(db.prepare("PRAGMA " + sql).get() || {})[0];

// SQLite's result code (the low byte is the family) as one of ours
function mapError(e) {
  if (e instanceof StorageError) return e;
  const family = typeof e?.errcode === "number" ? e.errcode & 0xff : 0;
  const code = { 5: "DATABASE_BUSY", 6: "DATABASE_BUSY", 8: "STORAGE_IO", 10: "STORAGE_IO", 11: "DATABASE_DAMAGED", 13: "STORAGE_FULL", 14: "STORAGE_IO", 19: "CONSTRAINT", 26: "DATABASE_DAMAGED" }[family] || "INTERNAL";
  return new StorageError(code, family ? "(SQLite " + e.errcode + ": " + e.message + ")" : String(e?.message || e), { cause: e });
}

// Opens a file and knows it for ours, changing nothing in it. SQLite makes an empty database when a file is missing, so
// that is refused here first; only create, for a new copy that nothing uses yet, may make one.
function openDatabase(sqlite, file, { create = false, readOnly = false } = {}) {
  let stat = null;
  try { stat = fs.lstatSync(file); } catch (e) { if (e.code !== "ENOENT") throw new StorageError("STORAGE_IO", e.code, { cause: e }); }
  if (create ? stat : !stat || !stat.isFile() || stat.size === 0)
    throw new StorageError("GENERATION_INVALID", create ? "A database file is already there." : "The database file is missing or empty.");
  let db;
  try {
    db = new sqlite.DatabaseSync(fullName(file), { enableForeignKeyConstraints: true, allowExtension: false, readOnly });
    db.exec("PRAGMA busy_timeout = " + SETTINGS.busy_timeout);
    if (create) db.exec("PRAGMA application_id = " + APPLICATION_ID);
    if (pragma(db, "application_id") !== APPLICATION_ID) throw new StorageError("DATABASE_DAMAGED", "The file is not a Diabolic VTT database.");
    return db;
  } catch (e) { try { db?.close(); } catch {} throw mapError(e); }
}

// The settings that keep saves safe. SQLite ignores what it cannot do, so each is read back.
function configure(db) {
  const wrong = [];
  try {
    if (pragma(db, "journal_mode = WAL") !== "wal") wrong.push("journal_mode");
    for (const [name, value] of Object.entries(SETTINGS)) {
      db.exec("PRAGMA " + name + " = " + value);
      if (pragma(db, name) !== value) wrong.push(name);
    }
  } catch (e) { throw mapError(e); }
  let extensions = true;
  try { db.enableLoadExtension(true); } catch { extensions = false; } // refused, because it was switched off at the opening
  if (extensions) wrong.push("extension loading");
  if (wrong.length) throw new StorageError("CONNECTION_UNSAFE", wrong.join(", "));
}

// Runs fn in one write transaction. A failure before the commit undoes everything. A commit that fails for want of room, for
// a broken rule or for a lock has saved nothing; after any other failed commit nobody can say, and the error says so.
function transaction(db, fn) {
  const undo = () => { try { db.exec("ROLLBACK"); } catch {} }; // SQLite may have undone it already
  try { db.exec("BEGIN IMMEDIATE"); } catch (e) { throw mapError(e); }
  let result;
  try { result = fn(); } catch (e) { undo(); throw mapError(e); }
  try { db.exec("COMMIT"); }
  catch (e) {
    undo();
    const known = mapError(e);
    if (["DATABASE_BUSY", "STORAGE_FULL", "CONSTRAINT"].includes(known.code)) throw known;
    throw new StorageError("COMMIT_UNCERTAIN", known.message, { cause: e });
  }
  return result;
}

module.exports = { APPLICATION_ID, SETTINGS, loadSqlite, fullName, mapError, openDatabase, configure, transaction, pragma };
