"use strict";
// One server at a time for one data folder.
//
// The lock is an exclusive SQLite lock held on db/lock.sqlite, an empty file, for as long as the server lives. The operating
// system holds it for the process and drops it when the process ends, however it ends, so there is no stale lock to judge:
// a process number, which can be used again or mean another process in another container, never decides anything.
// db/owner.json only says who holds the lock, for the person who reads the error.
//
// Never open lock.sqlite (or the database) with fs in this process: on Linux, closing any handle on a file drops every lock
// that the process has on it. stat is safe.
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const crypto = require("node:crypto");
const SafeWrite = require("../../engine/safe-write.js");
const { StorageError } = require("../contract.js");
const { loadSqlite, fullName } = require("./connection.js");
const { checkFilesystem } = require("./probe.js");

const LOCK = "lock.sqlite", OWNER = "owner.json";
const held = new Set(); // a connection that is not referred to would be closed, and its lock dropped with it

function readOwner(file) {
  try {
    const o = JSON.parse(fs.readFileSync(file, "utf8"));
    return o && typeof o === "object" ? { pid: Number(o.pid) || 0, host: String(o.host || "").slice(0, 100), startedAt: String(o.startedAt || "").slice(0, 40) } : null;
  } catch { return null; }
}
const identity = file => { try { const s = fs.statSync(file, { bigint: true }); return s.dev + ":" + s.ino; } catch { return ""; } };

// Takes the lock on <dataDir>/db or throws; it never waits. Gives { dir, verified, previous, check(), release() }: previous
// is who had it before, when that server did not close it properly.
function acquire(dataDir, { sqlite = loadSqlite(), filesystem = checkFilesystem } = {}) {
  const dir = path.join(dataDir, "db"), file = path.join(dir, LOCK), ownerFile = path.join(dir, OWNER);
  const storage = filesystem(fs.existsSync(dir) ? dir : dataDir); // before a folder is made there
  if (!storage.ok) throw new StorageError("FILESYSTEM_UNSUPPORTED", storage.detail);
  try { fs.mkdirSync(dir); } catch (e) { if (e.code !== "EEXIST") throw new StorageError("STORAGE_IO", "The folder " + dir + " could not be made (" + e.code + ").", { cause: e }); }
  let db;
  try {
    db = new sqlite.DatabaseSync(fullName(file), { allowExtension: false });
    db.exec("PRAGMA busy_timeout = 0");
    db.exec("PRAGMA journal_mode = MEMORY"); // nothing is ever written, so no second file, and a full disk is no obstacle
    db.exec("BEGIN EXCLUSIVE");
    if (fs.statSync(file).size !== 0) throw new Error("lock.sqlite is not the empty file it should be");
  } catch (e) {
    try { db?.close(); } catch {}
    if ([5, 6].includes(e.errcode & 0xff)) {
      const o = readOwner(ownerFile);
      throw new StorageError("INSTALLATION_LOCKED", o ? "It says it is process " + o.pid + " on " + o.host + ", started " + o.startedAt + "." : "", { cause: e });
    }
    throw new StorageError("LOCK_UNUSABLE", "(" + e.message + ")", { cause: e });
  }
  held.add(db);
  const mine = identity(file), token = crypto.randomUUID(), previous = readOwner(ownerFile);
  // the note is a courtesy: a full disk must not keep an owner from opening the database to look at it
  try { SafeWrite.replaceFile(ownerFile, JSON.stringify({ pid: process.pid, host: os.hostname(), startedAt: new Date().toISOString(), token }) + "\n", { retries: 20 }); } catch {}
  let released = false;
  return {
    dir, previous, verified: storage.verified,
    // The lock is on the file that was there: if that was deleted or replaced, another server could have locked the new one.
    check() { if (released || identity(file) !== mine) throw new StorageError("LOCK_LOST"); },
    release() {
      if (released) return;
      released = true;
      try { if (JSON.parse(fs.readFileSync(ownerFile, "utf8")).token === token) fs.unlinkSync(ownerFile); } catch {} // before the lock goes: after it, the note may be another's
      try { db.close(); } finally { held.delete(db); }
    }
  };
}

module.exports = { LOCK, OWNER, acquire };
