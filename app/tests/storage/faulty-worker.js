"use strict";
// The real worker with one thing going wrong, chosen by STORAGE_FAULT. Its first commit claims the database when it opens, so
// a fault at a commit strikes at the second. Not a test file; the program itself has no such switches.
const { DatabaseSync } = require("node:sqlite");
const Migrations = require("../../storage/sqlite/migrations/index.js");

const fault = process.env.STORAGE_FAULT, { exec, prepare } = DatabaseSync.prototype;
let commits = 0;
const io = () => Object.assign(new Error("disk I/O error"), { code: "ERR_SQLITE_ERROR", errcode: 1034 });
const AT_COMMIT = {
  "exit-before-commit": () => process.exit(1),
  "exit-after-commit": commit => { commit(); process.exit(1); },
  "kill-before-commit": () => process.kill(process.pid, "SIGKILL"),
  "kill-after-commit": commit => { commit(); process.kill(process.pid, "SIGKILL"); },
  "flush-refused": commit => { commit(); throw io(); } // the change is in the file, and the disk says it is not sure
};
DatabaseSync.prototype.exec = function (sql) {
  const go = () => exec.call(this, sql);
  if (sql === "COMMIT" && ++commits > 1 && AT_COMMIT[fault]) return AT_COMMIT[fault](go);
  if (sql === "BEGIN IMMEDIATE" && commits > 0 && fault === "slow") Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 200);
  const done = go();
  if (sql === "COMMIT" && commits === 1 && fault === "no-room") exec.call(this, "PRAGMA max_page_count = 1"); // SQLite takes the size it has now
  return done;
};
// "exit-at:<text>": the worker is gone at the first statement that begins so, in the middle of a change
if (fault?.startsWith("exit-at:")) DatabaseSync.prototype.prepare = function (sql) { if (sql.startsWith(fault.slice(8))) process.exit(1); return prepare.call(this, sql); };
if (fault === "next-version" || fault === "bad-next-version") {
  const load = Migrations.loadMigrations;
  Migrations.loadMigrations = () => [...load(), { version: load().length + 1, name: "test", checksum: "2".repeat(64), sql: "CREATE TABLE later (n INTEGER) STRICT;" + (fault === "bad-next-version" ? "INSERT INTO later VALUES ('x');" : "") }];
}
require("../../storage/sqlite/worker.js");
