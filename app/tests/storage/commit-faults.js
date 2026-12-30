"use strict";
// Loaded before a whole server (node --require): what stands in the file FAULT_FILE happens at the next commit of its database, once.
// "full" stays until the file is gone. "<what> if <SELECT ...>" waits for the commit at which that finds a row. Not a test file; the program itself has no such switches.
const fs = require("node:fs");
const { DatabaseSync } = require("node:sqlite");
const { exec } = DatabaseSync.prototype, FILE = process.env.FAULT_FILE;
const wait = ms => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms), kill = () => { process.kill(process.pid, "SIGKILL"); wait(5000); };
const FAULTS = {
  "kill-before": kill, "kill-after": commit => { commit(); kill(); }, "lost-before": () => process.exit(1), "lost-after": commit => { commit(); process.exit(1); },
  slow: commit => { wait(700); return commit(); },
  full: () => { throw Object.assign(new Error("database or disk is full"), { code: "ERR_SQLITE_ERROR", errcode: 13 }); }
};
// What the server puts in its own lists beside the game is not meant: it is the game's commit. (The worker hears of a request here first.)
let aside = false; const port = require("node:worker_threads").parentPort, { on } = port ?? {}, ASIDE = ["system:built-in", "system:campaigns"];
if (port) port.on = function (name, hear) { return on.call(this, name, name !== "message" ? hear : m => { aside = ["game.ship", "campaign.keep"].includes(m?.op) || ASIDE.includes(m?.args?.principal); return hear(m); }); };
DatabaseSync.prototype.exec = function (sql) {
  const go = () => exec.call(this, sql);
  if (sql !== "COMMIT" || aside) return go();
  let what = ""; try { what = fs.readFileSync(FILE, "utf8"); } catch {}
  const [, name, when] = /^([\w-]+) if (.+)$/.exec(what) || [];
  if (name) { let there = false; try { there = !!this.prepare(when).get(); } catch {} what = there ? name : ""; } // another database, such as one that is only tried out, has no such table
  if (!FAULTS[what]) return go();
  if (what !== "full") fs.unlinkSync(FILE);
  return FAULTS[what](go);
};
