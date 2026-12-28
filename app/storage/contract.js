"use strict";
// What the rest of the program may ask of the database, and what it is told when that fails (docs/engineering/sqlite-foundation.md).
// Plain data only: no SQL, no files, nothing from node:sqlite. Both sides of the worker check a request against this list.

// code: what it means, in words an owner can act on
const CODES = {
  RUNTIME_UNSUPPORTED: "This Node.js cannot run the database safely.",
  FILESYSTEM_UNSUPPORTED: "The data folder is on storage that cannot hold the database safely, such as a network share.",
  INSTALLATION_LOCKED: "Another running server has this data folder open.",
  LOCK_UNUSABLE: "The lock on the data folder could not be taken.",
  LOCK_LOST: "Another server has taken over this data folder, so this one no longer writes to it.",
  NOT_INITIALISED: "This data folder has no database yet, and one is made only when it is asked for.",
  ALREADY_INITIALISED: "This data folder already has a database.",
  PRIOR_DATA: "This data folder already holds saved games.",
  RECOVERY_NEEDED: "The database cannot be opened until someone has chosen what to do. Nothing was changed.",
  GENERATION_INVALID: "This copy of the database is incomplete, or is not the one it says it is.",
  SCHEMA_TOO_NEW: "The database was made by a newer version of the program.",
  SCHEMA_OUTDATED: "The database must be upgraded before it is opened.",
  SCHEMA_INCONSISTENT: "The record of upgrades in the database does not match this program.",
  MIGRATION_INVALID: "An upgrade step of this program is missing or was changed.",
  MIGRATION_FAILED: "An upgrade step failed and was undone.",
  CONNECTION_UNSAFE: "The database did not accept a setting that keeps saves safe.",
  DATABASE_DAMAGED: "The database file is damaged or is not a database.",
  DATABASE_BUSY: "The database was in use for too long.",
  STORAGE_FULL: "There is no room left to save.",
  STORAGE_IO: "The disk refused to read or write.",
  CONSTRAINT: "The change breaks a rule of the database.",
  UNKNOWN_OPERATION: "There is no such database operation.",
  INVALID_ARGUMENT: "The database operation was asked for with a wrong value.",
  QUEUE_FULL: "Too many database requests are waiting.",
  WRITES_BLOCKED: "Saving is stopped after an earlier failure, until the database is opened again.",
  COMMIT_UNCERTAIN: "It is not known whether the change was saved. Look at what is saved before trying again.",
  WORKER_CRASHED: "The database worker stopped.",
  NOT_OPEN: "The database is not open.",
  INTERNAL: "The database failed in an unexpected way."
};

// outcome: "not-applied" (nothing was changed) or "uncertain" (a change may have been saved: never send it again unseen).
class StorageError extends Error {
  constructor(code, detail = "", { outcome = code === "COMMIT_UNCERTAIN" ? "uncertain" : "not-applied", cause } = {}) {
    super(CODES[code] + (detail ? " " + detail : ""), cause ? { cause } : undefined);
    this.name = "StorageError";
    this.code = code;
    this.detail = detail;
    this.outcome = outcome;
  }
}
// the shape an error has in a message from the worker
const packError = e => e instanceof StorageError ? { code: e.code, detail: e.detail, outcome: e.outcome } : { code: "INTERNAL", detail: String(e && e.message || e).slice(0, 300), outcome: "not-applied" };
const unpackError = p => new StorageError(CODES[p.code] ? p.code : "INTERNAL", p.detail, { outcome: p.outcome });

const text = (max, pattern) => v => typeof v === "string" && v.length > 0 && v.length <= max && (!pattern || pattern.test(v));
const oneOf = (...list) => v => list.includes(v);
const whole = (min, max) => v => Number.isSafeInteger(v) && v >= min && v <= max;
const optional = check => Object.assign(v => v === undefined || check(v), { optional: true });

const JOB_ID = text(80, /^[A-Za-z0-9][A-Za-z0-9._-]*$/), CODE = text(64, /^[A-Z][A-Z0-9_]*$/);

// kind: "read" changes nothing; "write" is one transaction, kept whole or not at all; "care" looks after the file itself.
// A later part of the program adds its operation here and its SQL in sqlite/operations.js.
const OPERATIONS = {
  "installation.read": { kind: "read", args: {} },
  "job.start": { kind: "write", args: { id: JOB_ID, job: text(64, /^[a-z][a-z0-9-]*$/) } },
  "job.finish": { kind: "write", args: { id: JOB_ID, outcome: oneOf("done", "failed"), reason: optional(CODE) } },
  "job.list": { kind: "read", args: { state: optional(oneOf("running", "done", "failed")), limit: optional(whole(1, 100)) } },
  "database.check": { kind: "read", args: {} },
  "database.checkpoint": { kind: "care", args: {} }
};

// Refuses a request that is not on the list, has a value it should not have or lacks one it needs. Gives the operation.
function checkRequest(op, args) {
  const known = typeof op === "string" && Object.hasOwn(OPERATIONS, op) ? OPERATIONS[op] : null;
  if (!known) throw new StorageError("UNKNOWN_OPERATION", JSON.stringify(String(op).slice(0, 60)));
  if (args === null || typeof args !== "object" || Array.isArray(args)) throw new StorageError("INVALID_ARGUMENT", op + " takes an object.");
  for (const k of Object.keys(args)) if (!Object.hasOwn(known.args, k)) throw new StorageError("INVALID_ARGUMENT", op + " has no " + JSON.stringify(k.slice(0, 60)) + ".");
  for (const [k, check] of Object.entries(known.args)) if (!check(args[k])) throw new StorageError("INVALID_ARGUMENT", op + ": " + k + ".");
  return known;
}

module.exports = { CODES, OPERATIONS, StorageError, checkRequest, packError, unpackError };
