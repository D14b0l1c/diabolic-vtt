"use strict";
// Which database is the real one. Every complete copy (a generation) has a folder of its own, and one small file names the
// one in use:
//
//   <data>/db/active.json                             the marker: the installation and the generation in use, with a sum
//   <data>/db/generations/<id>/diabolic.sqlite        a complete database (its -wal and -shm files belong to it)
//   <data>/db/generations/<id>/generation.json        written last, before the folder gets its name: what the copy is
//   <data>/db/generations/.staging-<id>/              a copy that was never finished; nothing opens it
//   <data>/db/assets/sha256/<ab>/<digest>              files that stay files, shared by all generations (sqlite/assets.js)
//
// A new database is made only by initialise(), and only where there is no trace of an earlier one. A marker that is missing or
// cannot be trusted beside such a trace means recovery: a person chooses with recover(), and nothing is guessed or made anew.
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const SafeWrite = require("../../engine/safe-write.js");
const { StorageError } = require("../contract.js");
const Connection = require("./connection.js");
const Details = require("./details.js");
const Lock = require("./lock.js");
const Migrations = require("./migrations/index.js");
const { probe: probeRuntime } = require("./probe.js");

const MARKER = "active.json", GENERATIONS = "generations", MANIFEST = "generation.json", DATABASE = "diabolic.sqlite", STAGING = ".staging-", ASSETS = "assets";
const FORMAT = 1;
const ID = /^\d{8}T\d{6}Z-[0-9a-f]{8}$/, UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
// what the game keeps in a data folder today
const LEGACY = ["state.json", "games", "saved-heroes", "auth.json", "campaigns"];

const sumOf = body => crypto.createHash("sha256").update(JSON.stringify(body)).digest("hex");
const signed = body => JSON.stringify({ ...body, sha256: sumOf(body) }, null, 2) + "\n";
// Reads the marker or a manifest. Gives { value } or { problem }.
function readSigned(file) {
  let raw;
  try { raw = JSON.parse(fs.readFileSync(file, "utf8")); }
  catch (e) { return { problem: e.code === "ENOENT" ? "missing" : e.code ? "unreadable (" + e.code + ")" : "damaged" }; }
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return { problem: "damaged" };
  const { sha256, ...body } = raw;
  if (sha256 !== sumOf(body)) return { problem: "damaged" };
  if (body.format !== FORMAT) return { problem: "from another version of the program" };
  if (!ID.test(body.generation) || !UUID.test(body.installation)) return { problem: "damaged" };
  return { value: body };
}
// The names in a folder; none when it is not there. Any other failure is not "empty".
function names(dir) {
  try { return fs.readdirSync(dir); }
  catch (e) { if (e.code === "ENOENT") return []; throw new StorageError("STORAGE_IO", "The folder " + dir + " could not be read (" + e.code + ").", { cause: e }); }
}
const databaseFile = (dataDir, id) => path.join(dataDir, "db", GENERATIONS, id, DATABASE);

// What is in the data folder, read without changing it or opening a database:
// { state: "uninitialised" | "ready" | "recovery", reason, installation, generation, generations: [complete ids], unfinished: [folders] }
function inspect(dataDir) {
  const db = path.join(dataDir, "db"), top = names(db), inside = names(path.join(db, GENERATIONS));
  const generations = inside.filter(n => ID.test(n) && !describe(dataDir, n).problem).sort();
  const unfinished = inside.filter(n => n.startsWith(STAGING)), marker = readSigned(path.join(db, MARKER));
  const out = { state: "recovery", reason: "", installation: "", generation: "", generations, unfinished };
  if (marker.value) {
    const { installation, generation } = marker.value, there = describe(dataDir, generation);
    if (there.problem) out.reason = "The database in use, " + generation + ", is " + there.problem + ".";
    else if (there.value.installation !== installation) out.reason = "The database in use, " + generation + ", belongs to another installation.";
    else Object.assign(out, { state: "ready", installation, generation });
    return out;
  }
  // the lock, its note, a test folder, stored files that no database names and copies never finished are no trace of a database that was in use
  const known = n => [Lock.LOCK, Lock.OWNER, Lock.OWNER + ".tmp", GENERATIONS, ASSETS].includes(n) || n.startsWith(".sqlite-probe-");
  const traces = [...top.filter(n => !known(n)), ...inside.filter(n => !n.startsWith(STAGING))];
  if (marker.problem === "missing" && !traces.length) out.state = "uninitialised";
  else out.reason = "The file that names the database in use is " + marker.problem + ".";
  return out;
}

// One generation's own description, and whether its database file is there. { value } or { problem }.
function describe(dataDir, id) {
  if (!ID.test(id)) return { problem: "not a generation" };
  const m = readSigned(path.join(dataDir, "db", GENERATIONS, id, MANIFEST));
  if (m.problem) return { problem: m.problem === "missing" ? "missing or incomplete" : m.problem };
  if (m.value.generation !== id) return { problem: "described as another one" };
  let stat = null;
  try { stat = fs.lstatSync(databaseFile(dataDir, id)); } catch {}
  return stat?.isFile() && stat.size > 0 ? m : { problem: "without its database file" };
}

const newId = at => at.replace(/[-:]/g, "").replace(/\.\d+/, "") + "-" + crypto.randomBytes(4).toString("hex");
const failure = e => e.errcode === undefined && e.code && !(e instanceof StorageError) ? new StorageError("STORAGE_IO", "(" + e.code + ")", { cause: e }) : Connection.mapError(e);

// Begins a new generation: an empty database in a staging folder, which no one else opens. Gives { id, db, finish(), abandon() }.
// finish() closes it and gives the folder its name, so that it is complete, but not in use until activate() names it; abandon()
// removes it. A process that dies in between leaves the staging folder.
function begin(lock, installation, sqlite) {
  lock.check();
  const at = new Date().toISOString(), id = newId(at);
  const all = path.join(lock.dir, GENERATIONS), staging = path.join(all, STAGING + id), migrations = Migrations.loadMigrations();
  let db = null;
  const closed = () => { const open = db; db = null; open?.close(); }; // the last connection to close puts the whole log into the database file
  const tried = fn => { try { return fn(); } catch (e) { try { closed(); } catch {} throw failure(e); } };
  return tried(() => {
    fs.mkdirSync(staging, { recursive: true });
    db = Connection.openDatabase(sqlite, path.join(staging, DATABASE), { create: true });
    Connection.configure(db);
    Migrations.applyMigrations(db, migrations);
    Connection.transaction(db, () => db.prepare("INSERT INTO installation (singleton, installation_id, generation_id, created_at) VALUES (1, ?, ?, ?)").run(installation, id, at));
    return {
      id, db,
      finish: () => tried(() => {
        lock.check();
        closed();
        SafeWrite.replaceFile(path.join(staging, MANIFEST), signed({ format: FORMAT, installation, generation: id, createdAt: at, schemaVersion: migrations.length }), { retries: 20 });
        SafeWrite.move(staging, path.join(all, id));
        SafeWrite.flushFolder(all);
        SafeWrite.flushFolder(lock.dir);
        return id;
      }),
      abandon() { try { closed(); } catch {} fs.rmSync(staging, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 }); }
    };
  });
}
// Makes a new, empty, complete generation beside any others.
const create = (lock, installation, sqlite) => begin(lock, installation, sqlite).finish();
// Removes the copies that were never finished. Only under the lock: no one can be working on one.
function sweep(lock) {
  lock.check();
  const all = path.join(lock.dir, GENERATIONS);
  for (const n of names(all)) if (n.startsWith(STAGING)) fs.rmSync(path.join(all, n), { recursive: true, force: true, maxRetries: 5, retryDelay: 50 });
}

// Opens a closed generation, checks every page and link in it, and closes it. readOnly: for a copy made by copyTo.
function verify(dataDir, id, sqlite, { readOnly = false } = {}) {
  const about = ID.test(id) ? describe(dataDir, id) : { problem: "not a generation" };
  if (about.problem) throw new StorageError("GENERATION_INVALID", String(id).slice(0, 40) + " is " + about.problem + ".");
  const file = databaseFile(dataDir, id), db = Connection.openDatabase(sqlite, file, { readOnly });
  try {
    if (Migrations.schemaStatus(db, Migrations.loadMigrations()).version < 1) throw new StorageError("GENERATION_INVALID", "It has no steps at all.");
    const own = db.prepare("SELECT installation_id, generation_id FROM installation").get();
    if (own?.installation_id !== about.value.installation || own.generation_id !== id) throw new StorageError("GENERATION_INVALID", "The database belongs to another installation or copy.");
    const found = Object.values(db.prepare("PRAGMA integrity_check(1)").get())[0];
    if (found !== "ok") throw new StorageError("DATABASE_DAMAGED", String(found).slice(0, 200));
    if (db.prepare("PRAGMA foreign_key_check").all().length) throw new StorageError("DATABASE_DAMAGED", "Rows are left that point at nothing.");
  } catch (e) { throw Connection.mapError(e); }
  finally { db.close(); }
  if (fs.existsSync(file + "-wal")) throw new StorageError("GENERATION_INVALID", "Something else has it open.");
  return about.value;
}

// An import that did not end, or that found something a person must solve first, is not put in use.
function refuseBlocked(dataDir, id, sqlite) {
  const db = Connection.openDatabase(sqlite, databaseFile(dataDir, id));
  try {
    if (!db.prepare("SELECT 1 FROM sqlite_schema WHERE name = 'migration_issues'").get()) return; // from before there were imports
    const open = db.prepare("SELECT count(*) AS n FROM migration_issues WHERE blocking = 1 AND resolved_at IS NULL").get().n, running = db.prepare("SELECT 1 FROM import_runs WHERE state = 'running'").get();
    if (open || running) throw new StorageError("IMPORT_BLOCKED", open ? "Problems left: " + open + "." : "The import did not end.");
  } catch (e) { throw Connection.mapError(e); }
  finally { db.close(); }
}

// Copies the database of a generation to a new file, through SQLite's own backup, so also while a server has it open and
// changes it: all pages are taken in one step, as they are at one moment, and no server waits for it. The copy is one file that
// needs no log beside it. The source is not changed, but when nobody else has it open, closing it puts its log into it, as
// every ordinary close does. The database file itself is never read here with fs (sqlite/lock.js says why).
const ALL_PAGES = 0x7fffffff;
async function copyTo(dataDir, id, file, sqlite) {
  const about = ID.test(id) ? describe(dataDir, id) : { problem: "not a generation" };
  if (about.problem) throw new StorageError("GENERATION_INVALID", String(id).slice(0, 40) + " is " + about.problem + ".");
  const from = Connection.openDatabase(sqlite, databaseFile(dataDir, id));
  let copy;
  try {
    from.exec("PRAGMA query_only = ON");
    await sqlite.backup(from, Connection.fullName(file), { rate: ALL_PAGES });
    copy = Connection.openDatabase(sqlite, file);
    if (Connection.pragma(copy, "journal_mode = DELETE") !== "delete") throw new StorageError("CONNECTION_UNSAFE", "journal_mode");
  } catch (e) { throw Connection.mapError(e); }
  finally { try { copy?.close(); } finally { from.close(); } }
}

// Puts a verified generation in use, with the database closed. The marker is replaced in one step: a crash leaves the old one
// or the new one. A folder that is in recovery is left alone unless recover is true.
function activate(lock, dataDir, id, sqlite, { recover = false } = {}) {
  const place = inspect(dataDir), marker = path.join(lock.dir, MARKER);
  if (place.state === "recovery" && !recover) throw new StorageError("RECOVERY_NEEDED", place.reason);
  const { installation } = verify(dataDir, id, sqlite);
  refuseBlocked(dataDir, id, sqlite);
  if (place.installation && installation !== place.installation) throw new StorageError("GENERATION_INVALID", id + " belongs to another installation.");
  lock.check();
  try {
    if (recover && fs.existsSync(marker)) fs.copyFileSync(marker, marker + ".replaced-" + Date.now()); // kept, to find out what happened
    SafeWrite.replaceFile(marker, signed({ format: FORMAT, installation, generation: id, activatedAt: new Date().toISOString() }), { retries: 20 });
  } catch (e) { throw new StorageError("STORAGE_IO", "(" + e.code + ")", { cause: e }); }
  return { installation, generation: id };
}

// Brings a database that an earlier version of the program made up to date, without changing it: a copy is upgraded, checked and put in
// use, and the one from before stays beside it as it was. A failure or a stop at any moment leaves the old one in use. Gives the ids
// { from, to }, or null when nothing is pending. Only with the lock, and with nobody using the database.
async function upgrade(lock, dataDir, sqlite) {
  const place = inspect(dataDir), migrations = Migrations.loadMigrations();
  if (place.state !== "ready") return null; // whoever opens it says why it cannot be opened
  const from = place.generation, file = databaseFile(dataDir, from), all = path.join(lock.dir, GENERATIONS), old = Connection.openDatabase(sqlite, file);
  try { if (!Migrations.schemaStatus(old, migrations).pending.length) return null; } catch (e) { throw Connection.mapError(e); } finally { old.close(); }
  lock.check();
  sweep(lock);
  const at = new Date().toISOString(), id = newId(at), staging = path.join(all, STAGING + id);
  let db = null;
  try {
    const need = fs.statSync(file).size * 2, disk = fs.statfsSync(all);
    if (disk.bavail * disk.bsize < need) throw new StorageError("STORAGE_FULL", "The upgrade keeps the database from before, and needs " + Math.ceil(need / 1e6) + " MB for that.");
    fs.mkdirSync(staging, { recursive: true });
    await copyTo(dataDir, from, path.join(staging, DATABASE), sqlite);
    db = Connection.openDatabase(sqlite, path.join(staging, DATABASE));
    Connection.configure(db);
    Migrations.applyMigrations(db, migrations);
    Details.fill(db);
    Connection.transaction(db, () => db.prepare("UPDATE installation SET generation_id = ?").run(id));
    db.close(); db = null;
    lock.check();
    SafeWrite.replaceFile(path.join(staging, MANIFEST), signed({ format: FORMAT, installation: place.installation, generation: id, createdAt: at, schemaVersion: migrations.length }), { retries: 20 });
    SafeWrite.move(staging, path.join(all, id));
    SafeWrite.flushFolder(all);
    activate(lock, dataDir, id, sqlite);
    return { from, to: id };
  } catch (e) {
    try { db?.close(); } catch {}
    fs.rmSync(staging, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 });
    throw failure(e);
  }
}

// The checks every maintenance step starts with, and the lock around it. step may be async.
async function maintain(dataDir, { load = Connection.loadSqlite, probe = probeRuntime }, step) {
  if (!fs.existsSync(dataDir)) throw new StorageError("STORAGE_IO", "The data folder " + dataDir + " is not there.");
  const runtime = await probe({ load });
  if (!runtime.ok) throw new StorageError(runtime.code || "RUNTIME_UNSUPPORTED", runtime.reason);
  const sqlite = load(), lock = Lock.acquire(dataDir, { sqlite });
  try { return await step(lock, sqlite); } finally { lock.release(); }
}

// Makes the first database of an installation. Refused where there is one, where there was one, and, unless
// besideSavedGames is true, where the game has kept its files: those are not read, and a new database would not have them.
function initialise(dataDir, { besideSavedGames = false, ...runtime } = {}) {
  return maintain(dataDir, runtime, (lock, sqlite) => {
    const place = inspect(dataDir);
    if (place.state === "ready") throw new StorageError("ALREADY_INITIALISED");
    if (place.state === "recovery") throw new StorageError("RECOVERY_NEEDED", place.reason);
    const prior = names(dataDir).filter(n => LEGACY.includes(n));
    if (prior.length && !besideSavedGames) throw new StorageError("PRIOR_DATA", "Found: " + prior.join(", ") + ".");
    return activate(lock, dataDir, create(lock, crypto.randomUUID(), sqlite), sqlite, { recover: true }); // there is a generation and no marker now, by our own hand
  });
}

// A person's answer to RECOVERY_NEEDED: this generation, named in full, is the one to use.
function recover(dataDir, id, runtime = {}) {
  return maintain(dataDir, runtime, (lock, sqlite) => {
    if (inspect(dataDir).state !== "recovery") throw new StorageError("INVALID_ARGUMENT", "This data folder does not need recovery.");
    return activate(lock, dataDir, id, sqlite, { recover: true });
  });
}

module.exports = { ASSETS, ID, inspect, describe, begin, create, sweep, verify, copyTo, activate, upgrade, maintain, initialise, recover, databaseFile };
