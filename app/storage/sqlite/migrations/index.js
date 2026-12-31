"use strict";
// The upgrade steps of the database: numbered files, applied in order, each once, and never changed after a release.
// To add one: write the next numbered .sql file and add its line to STEPS with the sum that the error message gives.
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const { StorageError } = require("../../contract.js");
const { pragma, transaction, mapError } = require("../connection.js");

const STEPS = [
  { version: 1, file: "0001-installation.sql", sha256: "b329df0c564f0517dd3118e7ffab7ab1be2c66e892ad0d2933d5f5ac7d106ca8" },
  { version: 2, file: "0002-content.sql", sha256: "799dfeff344d21d1ea845141eac8875a60371cd73bae36bcc6025f99b092a751" },
  { version: 3, file: "0003-saved-games.sql", sha256: "8db4cbba618e7074c3a2be9bf3a5bc8d7ca2756c1ded717a9e065ca92249bcfc" },
  { version: 4, file: "0004-content-details.sql", sha256: "e30610daf577222a72511a5732136ad56120c9e96b0a7231b7a697ae108e85c4" },
  { version: 5, file: "0005-game-rows.sql", sha256: "ed5f1a1f07cfd7aadda87bd97791569f862c1254389ad53e0207326deab4be2b" },
  { version: 6, file: "0006-own-npcs-and-conditions.sql", sha256: "799ed37ff6649d1056539393f7b59dc5ab7a17dd28b41fab58df08d6a2908e59" },
  { version: 7, file: "0007-library.sql", sha256: "0d9f8984426fe6a98f026562aace511a6d9e1bda2607a44812f45df6226ce0d2" },
  { version: 8, file: "0008-games-in-tables.sql", sha256: "78888bd9e455cc3546b071655d9f705e2d951ae598e0d5da0eb3d5fc47031bf8" },
  { version: 9, file: "0009-effects-and-hazards.sql", sha256: "3c31aa91d93a9c1ad6bfc10a49d6e15d1f5a06ae6e2db4cca8d0e023a3cb5fd7" },
  { version: 10, file: "0010-campaigns-made-here.sql", sha256: "36fdcb71d020f9c5823855733886db763e22b1beca8867280833c514e9e546dc" },
  { version: 11, file: "0011-shared-homebrew.sql", sha256: "164dc4467b24ae8204c255f2b676bbcc18b2d904df7745c92fb8c73e463019b8" },
  { version: 12, file: "0012-collections-switched-off.sql", sha256: "600d14d1846b34d59a0814ca4e3a3a533b6b1d6b9402cd2e7c84bda8c24d7b5d" }
];

// A step runs inside the transaction that records it, so it may not end that transaction or change the connection.
const FORBIDDEN = /(^|;)\s*((COMMIT|ROLLBACK|SAVEPOINT|RELEASE|PRAGMA|ATTACH|DETACH|VACUUM)\b|BEGIN\s*(;|TRANSACTION|DEFERRED|IMMEDIATE|EXCLUSIVE))/im;

// Reads the steps and checks each against its sum. Line ends are made the same first: a Windows checkout may change them.
function loadMigrations(dir = __dirname, steps = STEPS) {
  const wrong = why => { throw new StorageError("MIGRATION_INVALID", why); };
  const unlisted = fs.readdirSync(dir).filter(f => f.endsWith(".sql") && !steps.some(s => s.file === f));
  if (unlisted.length) wrong(unlisted[0] + " is not on the list.");
  return steps.map((step, i) => {
    if (step.version !== i + 1 || !step.file.startsWith(String(step.version).padStart(4, "0") + "-")) wrong("Step " + (i + 1) + " is out of order.");
    let sql;
    try { sql = fs.readFileSync(path.join(dir, step.file), "utf8").replace(/\r\n/g, "\n"); } catch (e) { wrong(step.file + " cannot be read (" + e.code + ")."); }
    const sum = crypto.createHash("sha256").update(sql).digest("hex");
    if (sum !== step.sha256) wrong(step.file + " was changed (its sum is " + sum + ").");
    if (FORBIDDEN.test(sql)) wrong(step.file + " has a command that a step may not have.");
    return { version: step.version, name: step.file.slice(5, -4), checksum: sum, sql };
  });
}

// Compares the database's own record of its steps with the program's, changing nothing. Gives { version, pending }.
function schemaStatus(db, migrations) {
  let version, rows = [];
  try {
    version = pragma(db, "user_version");
    const tables = db.prepare("SELECT count(*) AS n FROM sqlite_schema WHERE name NOT LIKE 'sqlite_%'").get().n;
    if (version > migrations.length) throw new StorageError("SCHEMA_TOO_NEW", "It is at step " + version + " and this program knows " + migrations.length + ".");
    if (tables) rows = db.prepare("SELECT version, checksum FROM schema_migrations ORDER BY version").all();
  } catch (e) {
    if (/no such (table|column)/.test(e.message)) throw new StorageError("SCHEMA_INCONSISTENT", "It has no record of its steps.");
    throw mapError(e);
  }
  if (rows.some((r, i) => r.version !== i + 1)) throw new StorageError("SCHEMA_INCONSISTENT", "A step is missing from the record.");
  if (rows.length > migrations.length) throw new StorageError("SCHEMA_TOO_NEW", "It has " + rows.length + " steps and this program knows " + migrations.length + ".");
  if (version !== rows.length) throw new StorageError("SCHEMA_INCONSISTENT", "Its number is " + version + " and its record has " + rows.length + " steps.");
  const changed = rows.find((r, i) => r.checksum !== migrations[i].checksum);
  if (changed) throw new StorageError("SCHEMA_INCONSISTENT", "Step " + changed.version + " is not the one that was applied.");
  return { version, pending: migrations.slice(version) };
}

// Applies what is pending. Each step, its row and the schema number are one transaction. Gives the numbers applied: none the
// second time. The status is read again inside each transaction, so a step can never run twice.
function applyMigrations(db, migrations, now = () => new Date().toISOString()) {
  const applied = [];
  for (const step of schemaStatus(db, migrations).pending) {
    try {
      transaction(db, () => {
        if (schemaStatus(db, migrations).version !== step.version - 1) throw new StorageError("SCHEMA_INCONSISTENT", "It changed during the upgrade.");
        db.exec(step.sql);
        db.prepare("INSERT INTO schema_migrations (version, name, checksum, applied_at) VALUES (?, ?, ?, ?)").run(step.version, step.name, step.checksum, now());
        db.exec("PRAGMA user_version = " + step.version);
        if (db.prepare("PRAGMA foreign_key_check").all().length) throw new StorageError("CONSTRAINT", "Rows are left that point at nothing.");
      });
    } catch (e) {
      if (e.outcome === "uncertain" || ["SCHEMA_INCONSISTENT", "SCHEMA_TOO_NEW", "STORAGE_FULL", "STORAGE_IO", "DATABASE_DAMAGED"].includes(e.code)) throw e;
      throw new StorageError("MIGRATION_FAILED", "Step " + step.version + ": " + e.message, { cause: e });
    }
    applied.push(step.version);
  }
  return applied;
}

module.exports = { loadMigrations, schemaStatus, applyMigrations };
