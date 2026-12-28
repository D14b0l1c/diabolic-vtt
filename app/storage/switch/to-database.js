"use strict";
// Moves the games of a data folder from its files into its database, in the same folder, with nobody doing anything
// (docs/engineering/switching-to-the-database.md). at-start.js asks for it, in a thread of its own (work.js), before the server plays.
//
//   look      what is in the files. Something that cannot be read stops here, before anything is copied
//   room      whether the disk has the room for all that follows
//   backup    a whole backup set in database-switch/backups, read back; the older ones go. Pictures get a second name there and no copy
//   copy      a new database beside anything that is there, read back whole and compared with the files
//   activate  one file gets its name (db/active.json), and from then on the database has the games
//
// Until that one step nothing of the files is changed, and whatever goes wrong or is cut off leaves the server on them. What is left of
// an attempt is removed by the next one. The pictures, campaigns, backups and sign-in records stay where they are.
const fs = require("node:fs");
const path = require("node:path");
const { StorageError } = require("../contract.js");
const Connection = require("../sqlite/connection.js");
const Direct = require("../sqlite/direct.js");
const Generations = require("../sqlite/generations.js");
const Discover = require("../compat/discover.js");
const Imports = require("../repositories/imports.js");
const Backup = require("../installation-backup.js");
const Elsewhere = require("../legacy/games-in-database.js");
const { bring, summary } = require("../compat/import.js");

const mb = n => (n >= 1e9 ? (n / 1e9).toFixed(1) + " GB" : Math.max(1, Math.ceil(n / 1e6)) + " MB");
const count = (n, one) => n + " " + one + (n === 1 ? "" : "s");
const remove = dir => fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 });
const free = dir => { try { const s = fs.statfsSync(dir); return Number(s.blocks) > 0 ? Number(s.bavail) * Number(s.bsize) : null; } catch { return null; } }; // not every system says

// Any failure as one with a code of contract.js
function known(e) {
  if (e instanceof StorageError) return e;
  if (["ENOSPC", "EDQUOT"].includes(e?.code)) return new StorageError("STORAGE_FULL", "(" + e.code + ")", { cause: e });
  if (e instanceof Backup.Refusal) return new StorageError(/There is no room left|not enough room/.test(e.message) ? "STORAGE_FULL" : "BACKUP_FAILED", e.message, { cause: e });
  return e?.errcode === undefined && typeof e?.code === "string" && /^E[A-Z]+$/.test(e.code) ? new StorageError("STORAGE_IO", "(" + e.code + ")", { cause: e }) : Connection.mapError(e);
}

// What a killed attempt left in the log of a database goes into the database now, so that later looks at it find it unchanged.
function settled(dataDir, place, sqlite) {
  if (place.state !== "ready") return;
  try { const db = Connection.openDatabase(sqlite, Generations.databaseFile(dataDir, place.generation)); try { db.exec("PRAGMA wal_checkpoint(TRUNCATE)"); } finally { db.close(); } }
  catch {} // the import says what is wrong with it
}
// The finished copies of attempts that ended just before they were put in use. A copy that a server has played on, the one in use, and
// one that was not made by an import are never among them.
async function sweepCopies(dataDir, place, sqlite) {
  for (const id of place.generations) if (id !== place.generation) {
    let s = null, gone = false;
    try { s = Direct.open(dataDir, id, sqlite); const run = await Imports.create(s).readRun(); gone = !!run && !s.used; } catch {} finally { s?.close(); }
    if (gone) remove(path.dirname(Generations.databaseFile(dataDir, id)));
  }
}
// The backup has the very files that were looked at
function backed(set, found) {
  const list = new Map(Backup.manifestOf(set).files.map(f => [f.path, f]));
  const passing = rel => rel.split("/").some((_, i, parts) => Backup.leftOut(parts.slice(0, i + 1).join("/")));
  for (const f of found.files) if (f.kind !== "temporary" && !passing(f.path) && "sha256:" + list.get(f.path)?.sha256 !== f.digest) throw new StorageError("SOURCE_CHANGED", f.path + ".");
}
function trouble(found) {
  const bad = found.issues.filter(i => i.blocking), first = bad[0];
  return new StorageError("IMPORT_BLOCKED", (bad.length > 1 ? bad.length + " problems. The first is " : "") + first.code + (first.path ? " " + JSON.stringify(first.path) : "") + ": " + first.detail);
}

// say(line): one line for the log; at(step): which step begins. Answers { generation, set, empty, need }. A failure is a StorageError with
// its step, and with need, the room it takes, when the disk had too little.
async function toDatabase(dataDir, { say = () => {}, at = () => {}, ...runtime } = {}) {
  let step = "", set = "", need = 0, made = "";
  const next = name => { step = name; at(name); };
  try {
    next("runtime");
    fs.mkdirSync(dataDir, { recursive: true });
    return await Generations.maintain(dataDir, runtime, async (lock, sqlite) => {
      const sets = Elsewhere.at(dataDir, Elsewhere.SETS), marker = path.join(lock.dir, "active.json");
      const leftover = () => {
        Generations.sweep(lock);
        if (!Elsewhere.noted(dataDir)) Elsewhere.unnote(dataDir); // written for a database that was not put in use after all
        for (const file of [marker, Elsewhere.at(dataDir, Elsewhere.NOTE)]) fs.rmSync(file + ".tmp", { force: true });
        const there = fs.existsSync(sets);
        for (const dir of there ? [dataDir, sets] : [dataDir]) for (const n of fs.readdirSync(dir)) if (n.startsWith(Backup.LINK_TRY)) fs.rmSync(path.join(dir, n), { force: true });
        if (!there) return;
        for (const s of Backup.sets(sets)) if (!s.manifest) remove(path.join(sets, s.name));
      };
      leftover();
      remove(Elsewhere.at(dataDir, Elsewhere.STAGE)); fs.rmSync(Elsewhere.at(dataDir, Elsewhere.BACK), { force: true }); // of a way back that is over
      try {
        next("look");
        let place = Generations.inspect(dataDir);
        if (place.state === "recovery" && fs.existsSync(marker)) throw new StorageError("RECOVERY_NEEDED", place.reason);
        await sweepCopies(dataDir, place, sqlite); place = Generations.inspect(dataDir); // before the look, which would take one for collections it cannot read
        if (place.state === "recovery") throw new StorageError("RECOVERY_NEEDED", place.reason);
        settled(dataDir, place, sqlite);
        const found = Discover.discover(dataDir), about = summary(found), c = about.counts;
        const data = found.files.filter(f => f.kind !== "temporary"), empty = !data.length && place.state === "uninitialised";
        say(empty ? "There are no games yet: this server starts in the database." : "Found " + count(c.games, "game") + ", " + count(c.heroes, "saved hero").replace("heros", "heroes") + ", " + count(c.backups, "backup") + " and " + count(c.files, "other file") + ", " + mb(about.bytes) + " in all.");
        for (const i of found.issues) if (i.blocking) say("BLOCKS  " + i.code + (i.path ? " " + JSON.stringify(i.path) : "") + ": " + i.detail);
        if (about.blocked) throw trouble(found);

        next("room");
        if (!empty) fs.mkdirSync(sets, { recursive: true, mode: 0o700 });
        const link = !empty && Backup.linksWork(dataDir, sets), sum = list => list.reduce((n, f) => n + f.bytes, 0);
        const texts = sum(data.filter(f => f.place === "rows")), was = place.generations.reduce((n, id) => n + fs.statSync(Generations.databaseFile(dataDir, id)).size, 0);
        const copied = empty ? 0 : sum(data.filter(f => !link || !Backup.linkable(f.path))) + was;
        need = Math.ceil((copied + 3 * texts + 2 * was) * 1.25) + 20e6;
        const have = free(dataDir);
        if (have !== null && have < need) throw new StorageError("STORAGE_FULL", "It takes about " + mb(need) + " and " + mb(have) + " are free.");

        if (!empty) {
          next("backup");
          const lines = [];
          set = await Backup.backup({ data: dataDir, to: sets, link, within: true }, l => lines.push(l));
          backed(set, found);
          for (const s of Backup.sets(sets)) if (s.name !== path.basename(set)) remove(path.join(sets, s.name)); // only now that there is a newer whole one
          for (const l of lines) if (/^WARNING/.test(l)) say(l);
          say("The backup is in " + set + ", " + mb(copied) + (link ? " more on the disk; pictures are in it without taking room twice." : " more on the disk."));
        }

        next("copy");
        const { generation, asRows } = await bring({ lock, sqlite, target: dataDir, place, found, stays: true }); made = generation;
        if (asRows.failed.length) say("The characters of " + count(asRows.failed.length, "game") + " could not also be written as rows. They are played all the same.");

        next("activate");
        if (Discover.stamp(Discover.look(found.root)) !== found.stamp) throw new StorageError("SOURCE_CHANGED"); // another server, still at work on the files
        Elsewhere.notePending(dataDir, generation);
        try { Generations.activate(lock, dataDir, generation, sqlite, { recover: place.state !== "ready" }); } // looked at above: only our own copies are there
        catch (e) { if (!Elsewhere.noted(dataDir)) Elsewhere.unnote(dataDir); throw e; }
        // From here on the database has the games, whatever happens. The next start ends what could not be ended now.
        try { Elsewhere.note(dataDir); } catch {}
        return { generation, set, empty, need };
      } catch (e) {
        // what a failed attempt took goes back to the games that are played on, when the room was the trouble also the backup of it
        try { leftover(); if (made && !Elsewhere.noted(dataDir)) remove(path.dirname(Generations.databaseFile(dataDir, made))); if (known(e).code === "STORAGE_FULL" && set) remove(set); } catch {}
        throw e;
      }
    });
  } catch (e) { throw Object.assign(known(e), { step, need }); }
}

module.exports = { toDatabase, known, free, mb };
