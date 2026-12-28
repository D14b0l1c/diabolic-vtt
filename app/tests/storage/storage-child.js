"use strict";
// Another server process for the database tests: node storage-child.js <what> <data folder> [...]. It prints one JSON line for
// each thing done. Not a test file.
const fs = require("node:fs");
const path = require("node:path");
const readline = require("node:readline");
const Generations = require("../../storage/sqlite/generations.js");
const Client = require("../../storage/sqlite/client.js");
const { importFiles } = require("../../storage/compat/import.js");
const Lock = require("../../storage/sqlite/lock.js");
const { loadSqlite } = require("../../storage/sqlite/connection.js");

const [what, dir, name, when] = process.argv.slice(2);
const say = v => fs.writeSync(1, JSON.stringify(v) + "\n");
const failed = e => ({ code: e.code, outcome: e.outcome, message: e.message });
// The process is killed just before or just after a file or folder called name gets that name.
function killAtRename() {
  const real = fs.renameSync;
  fs.renameSync = (a, b) => { const hit = path.basename(b).startsWith(name); if (hit && when === "before") process.kill(process.pid, "SIGKILL"); real(a, b); if (hit) process.kill(process.pid, "SIGKILL"); };
}
function killAtChange() {
  const { DatabaseSync } = loadSqlite(), { exec } = DatabaseSync.prototype, all = { count: 0 }, at = Number(name || 0);
  const tick = () => { if (++all.count === at) process.kill(process.pid, "SIGKILL"); };
  for (const fn of ["renameSync", "linkSync", "unlinkSync", "rmSync", "rmdirSync", "mkdirSync"]) { const real = fs[fn]; fs[fn] = (...a) => { tick(); return real(...a); }; }
  DatabaseSync.prototype.exec = function (sql) { if (sql === "COMMIT") tick(); return exec.call(this, sql); };
  return all;
}
const TASKS = {
  // opens the database and answers lines: "write <id>", "close"
  async hold() {
    let s;
    try { s = await Client.open(dir, process.env.STORAGE_FAULT ? { workerFile: path.join(__dirname, "faulty-worker.js") } : {}); } catch (e) { return say(failed(e)); }
    say({ open: true });
    for await (const line of readline.createInterface({ input: process.stdin })) {
      const [verb, id] = line.split(" ");
      if (verb === "close") { await s.close(); say({ closed: true }); return process.exit(0); }
      say(await s.call("job.start", { id, job: "test" }).catch(failed));
    }
    process.exit(1); // the test is gone
  },
  // saves until it is refused, and says how many were saved
  async fill() {
    const s = await Client.open(dir);
    for (let saved = 0; saved < 5000; saved++) {
      try { await s.call("job.start", { id: "job-" + saved, job: "test" }); }
      catch (e) { say({ saved, ...failed(e), state: s.health().state, next: await s.call("job.start", { id: "next", job: "test" }).catch(failed), read: (await s.call("job.list", { limit: 1 })).length }); break; }
    }
    await s.close();
  },
  async initialise() { killAtRename(); await Generations.initialise(dir); },
  // SOURCE: the data folder to take over. Killed at a rename, or, with the name "commit", at the commit of that number
  async import() {
    if (name === "commit") {
      const { DatabaseSync } = loadSqlite(), { exec } = DatabaseSync.prototype;
      let left = Number(when);
      DatabaseSync.prototype.exec = function (sql) { if (sql === "COMMIT" && !--left) process.kill(process.pid, "SIGKILL"); return exec.call(this, sql); };
    } else killAtRename();
    const { status } = await importFiles(process.env.SOURCE, dir, { activate: true });
    say({ status });
  },
  // Killed just before the change of the disk of that number: a name, a folder, a second name, a removal, or a commit. Without a number it
  // says how many there are. "switch" is what a start with GAME_STORAGE=auto does, "back" what one with GAME_STORAGE=files does
  async switch() { console.log = () => {}; const all = killAtChange(); const Play = require("../../storage/play.js"); await require("../../storage/switch/to-database.js").toDatabase(dir); const s = await Play.open(dir); await s.close(); say({ changes: all.count }); },
  async back() { const all = killAtChange(); await require("../../storage/switch/to-files.js").toFiles(dir); say({ changes: all.count }); },
  // opens a database that needs an upgrade step
  async upgrade() { killAtRename(); const s = await Client.open(dir, { upgrade: true }); say({ from: s.upgradedFrom }); await s.close(); },
  async activate() {
    const sqlite = loadSqlite(), lock = Lock.acquire(dir, { sqlite }), id = Generations.create(lock, Generations.inspect(dir).installation, sqlite);
    say({ id });
    killAtRename();
    Generations.activate(lock, dir, id, sqlite);
  }
};
TASKS[what]();
