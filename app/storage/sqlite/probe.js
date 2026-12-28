"use strict";
// Tries out, on the Node.js that is running, everything the database will rely on, and says in plain words what is missing.
// Nothing here is assumed from a version number alone. The files it makes are in a temporary folder and are removed.
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { loadSqlite, fullName, pragma } = require("./connection.js");

const MIN_SQLITE = "3.51.3"; // the first with the fix for a write-ahead log that is restarted at the wrong moment

// "3.9.0" is older than "3.51.3": the parts are compared as numbers. An unreadable version is never new enough.
function versionAtLeast(version, min) {
  const m = /^(\d+)\.(\d+)\.(\d+)/.exec(String(version));
  if (!m) return false;
  const have = m.slice(1).map(Number), need = min.split(".").map(Number);
  for (let i = 0; i < 3; i++) if (have[i] !== need[i]) return have[i] > need[i];
  return true;
}

// Linux names a filesystem by a number. These are shared over a network, or passed through from another system, and their
// file locks cannot be trusted.
const SHARED = { 0x6969: "NFS", 0x517b: "SMB", 0xff534d42: "SMB (CIFS)", 0xfe534d42: "SMB", 0x01021997: "9P", 0x00c36400: "Ceph", 0x5346414f: "AFS", 0x73757245: "Coda" };
const DISK = ["temporary folder", "wal", "transaction on disk"]; // when these fail it may be the disk and not the Node.js
const FUSE = 0x65735546;
// { ok, verified, detail } for the storage a folder is on. verified false: it may be fine, but this program cannot tell.
function checkFilesystem(dir, { platform = process.platform, statfs = fs.statfsSync, real = fs.realpathSync.native } = {}) {
  if (platform === "win32") {
    let at = path.win32.resolve(dir);
    try { at = real(at); } catch {} // a drive letter, or a link, that stands for a folder of another computer: this gives its name there
    if (/^\\\\(?![?.]\\[A-Za-z]:)/.test(at) || /^\\\\(?![?.]\\[A-Za-z]:)/.test(path.win32.resolve(dir))) return { ok: false, verified: true, detail: "It is a network path (" + dir.slice(0, 2) + "...)." };
    return { ok: true, verified: false, detail: "Windows does not say here whether a drive letter is a network drive." };
  }
  if (platform !== "linux") return { ok: true, verified: false, detail: "The kind of storage is not checked on this system." };
  let type;
  try { type = Number(statfs(dir).type) >>> 0; } catch (e) { return { ok: true, verified: false, detail: "The kind of storage could not be read (" + e.code + ")." }; }
  if (SHARED[type]) return { ok: false, verified: true, detail: "It is " + SHARED[type] + " storage." };
  if (type === FUSE) return { ok: true, verified: false, detail: "It is passed through another program (FUSE), whose locks are not known." };
  return { ok: true, verified: true, detail: "Local storage." };
}

// Whether a failure is the disk's and says nothing of the Node.js: STORAGE_FULL, STORAGE_IO or "". SQLite tells some of a full disk as a
// failure to write, so then the disk is asked.
function diskTrouble(e, dir) {
  const family = typeof e?.errcode === "number" ? e.errcode & 0xff : 0;
  if (["ENOSPC", "EDQUOT"].includes(e?.code) || family === 13) return "STORAGE_FULL";
  if (![8, 10, 14].includes(family) && !["EIO", "EROFS", "EACCES", "EPERM", "ENOENT", "ENOTDIR", "EMFILE"].includes(e?.code)) return "";
  try { const s = fs.statfsSync(dir); if (Number(s.blocks) > 0 && Number(s.bavail) * Number(s.bsize) < 1e6) return "STORAGE_FULL"; } catch {}
  return "STORAGE_IO";
}

// dir: where the temporary folder is made (the database's own disk, once there is one). load: gives the node:sqlite module.
// Gives { ok, code, reason, node, sqlite, checks: [{ name, ok, detail }] }; it never throws. code is an error code of contract.js: what
// is wrong is the Node.js (RUNTIME_UNSUPPORTED), or only the disk that the test was made on (STORAGE_FULL, STORAGE_IO).
async function probe({ dir = os.tmpdir(), load = loadSqlite } = {}) {
  const out = { ok: false, code: "", reason: "", node: process.version, sqlite: "", checks: [] };
  const fail = (name, detail, disk = "") => {
    out.checks.push({ name, ok: false, detail });
    out.code = disk || "RUNTIME_UNSUPPORTED";
    out.reason = disk ? detail : DISK.includes(name) ? detail : detail + " The database needs Node.js 22.22.3 or newer, 24.15.0 or newer, or any 26. This is " + process.version + ".";
    return out;
  };
  let sqlite;
  try { sqlite = load(); } catch { sqlite = null; }
  if (typeof sqlite?.DatabaseSync !== "function") return fail("module", "This Node.js has no built-in SQLite, or it is switched off.");
  out.checks.push({ name: "module", ok: true, detail: "" });
  if (typeof sqlite.backup !== "function") return fail("backup", "The SQLite in this Node.js cannot make a backup of a database in use.");

  let folder, name = "temporary folder", why = "A temporary folder for the test could not be made.";
  const open = [];
  const step = (n, w) => { if (folder) out.checks.push({ name, ok: true, detail: "" }); name = n; why = w; };
  try {
    folder = fs.mkdtempSync(fullName(path.join(path.resolve(dir), ".sqlite-probe-")));
    const file = path.join(folder, "probe.sqlite"), connect = f => { const db = new sqlite.DatabaseSync(fullName(f), { allowExtension: false }); open.push(db); return db; };
    step("version", "The version of SQLite could not be read.");
    const db = connect(file);
    out.sqlite = String(db.prepare("SELECT sqlite_version() AS v").get().v);
    if (!versionAtLeast(out.sqlite, MIN_SQLITE)) return fail("version", "The SQLite in this Node.js is " + out.sqlite + ", and " + MIN_SQLITE + " is the oldest that is safe here.");
    step("json", "The SQLite in this Node.js has no JSON functions.");
    if (db.prepare("SELECT json_valid('{\"a\":[1]}') AS ok, json_extract('{\"a\":[1]}', '$.a[0]') AS one").get().one !== 1) throw new Error("json");
    step("wal", "A write-ahead log could not be used in " + dir + ".");
    if (pragma(db, "journal_mode = WAL") !== "wal") throw new Error("wal");
    db.exec("PRAGMA synchronous = FULL");
    step("strict tables", "The SQLite in this Node.js has no strict tables.");
    db.exec("CREATE TABLE t(n INTEGER NOT NULL, s TEXT NOT NULL) STRICT");
    let strict = false;
    try { db.exec("INSERT INTO t VALUES ('not a number', 'x')"); } catch { strict = true; }
    if (!strict) throw new Error("strict");
    step("bound values", "The SQLite in this Node.js does not keep values apart from commands.");
    const value = "'); DROP TABLE t; --";
    db.exec("BEGIN IMMEDIATE");
    db.prepare("INSERT INTO t VALUES (?, ?)").run(1, value);
    if (db.prepare("SELECT s FROM t WHERE n = ?").get(1).s !== value) throw new Error("bound");
    step("transaction on disk", "A saved change could not be read back from " + dir + ".");
    const other = connect(file), count = d => d.prepare("SELECT count(*) AS n FROM t").get().n;
    if (count(other) !== 0) throw new Error("an unfinished change was seen");
    db.exec("COMMIT");
    if (count(other) !== 1 || !(fs.statSync(file + "-wal").size > 0)) throw new Error("a finished change was not seen");
    step("backup", "The SQLite in this Node.js could not make a backup of a database in use.");
    await sqlite.backup(db, fullName(path.join(folder, "copy.sqlite")));
    if (count(connect(path.join(folder, "copy.sqlite"))) !== 1) throw new Error("backup");
    step("", "");
    out.ok = true;
    return out;
  } catch (e) {
    const disk = diskTrouble(e, dir), said = "(" + String(e?.code === "ERR_SQLITE_ERROR" ? "SQLite " + e.errcode : e?.code || e?.message || e) + ")";
    return fail(name, disk === "STORAGE_FULL" ? "Not even a small file for a test fits in " + dir + ". " + said : why + " " + said, disk);
  }
  finally {
    for (const d of open) try { d.close(); } catch {}
    if (folder) try { fs.rmSync(folder, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 }); } catch {}
  }
}

module.exports = { MIN_SQLITE, versionAtLeast, checkFilesystem, probe };
