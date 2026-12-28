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
  NOT_FOUND: "There is no such record, or it belongs to someone else.",
  REQUEST_REUSED: "This request id was already used for something else.",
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

const list = (max, check) => v => Array.isArray(v) && v.length <= max && Array.from(v).every(check);
// an object with these values and no others
const record = args => v => v !== null && typeof v === "object" && !Array.isArray(v) && Object.keys(v).every(k => Object.hasOwn(args, k)) && Object.entries(args).every(([k, check]) => check(v[k]));

const JOB_ID = text(80, /^[A-Za-z0-9][A-Za-z0-9._-]*$/), CODE = text(64, /^[A-Z][A-Z0-9_]*$/);
// Content. PRINCIPAL is the server's own name for whoever asks, after it has made sure of them. SLUG is an id as files write it.
const LINE = max => text(max, /^[^\u0000-\u001f\u007f]*$/), PRINCIPAL = LINE(200), SLUG = text(80, /^[a-z0-9][a-z0-9-]*$/), KEY = text(200, /^[a-z0-9-]+:[a-z-]+:[a-z0-9-]+$/), URL = LINE(500);
const made = prefix => text(40, new RegExp("^" + prefix + "_[0-9a-f]{32}$")), RELEASE = made("rel"), CREATOR = made("cre"), SOURCE = made("src"), CAMPAIGN = made("cam");
const DIGEST = text(71, /^sha256:[0-9a-f]{64}$/), flag = oneOf(true, false), RULESET = text(80);
// Who is reading: a person, and the game they are in if the server let them into it. Neither sees only what comes with the program.
const READER = { principal: optional(PRINCIPAL), gameId: optional(SLUG) };
const REQUEST = { principal: PRINCIPAL, request: optional(JOB_ID) };

// kind: "read" changes nothing; "write" is one transaction, kept whole or not at all; "care" looks after the file itself.
// A later part of the program adds its operation here and its SQL in sqlite/operations.js or sqlite/content.js.
const OPERATIONS = {
  "installation.read": { kind: "read", args: {} },
  "job.start": { kind: "write", args: { id: JOB_ID, job: text(64, /^[a-z][a-z0-9-]*$/) } },
  "job.finish": { kind: "write", args: { id: JOB_ID, outcome: oneOf("done", "failed"), reason: optional(CODE) } },
  "job.list": { kind: "read", args: { state: optional(oneOf("running", "done", "failed")), limit: optional(whole(1, 100)) } },
  "database.check": { kind: "read", args: {} },
  "database.checkpoint": { kind: "care", args: {} },
  // Content: asked for through repositories/content.js, which checks a pack first.
  "creator.add": { kind: "write", args: { ...REQUEST, name: LINE(120), url: optional(URL) } },
  "creator.list": { kind: "read", args: { principal: PRINCIPAL } },
  "asset.record": { kind: "write", args: { ...REQUEST, creatorId: CREATOR, digest: DIGEST, bytes: whole(1, Number.MAX_SAFE_INTEGER), mime: LINE(120), width: optional(whole(1, 65535)), height: optional(whole(1, 65535)) } },
  "release.publish": { kind: "write", args: { ...REQUEST, creatorId: CREATOR, builtIn: flag, pack: text(64000000), choose: list(2000, record({ source: SLUG, releaseId: RELEASE })),
    edges: list(20000, record({ from: KEY, relation: SLUG, to: KEY, path: optional(text(1000)) })) } },
  "release.read": { kind: "read", args: { ...READER, releaseId: RELEASE } },
  "release.export": { kind: "read", args: { principal: PRINCIPAL, releaseId: RELEASE } },
  "collection.list": { kind: "read", args: { ...READER, ruleset: RULESET, limit: optional(whole(1, 200)), offset: optional(whole(0, 1000000)) } },
  "definition.read": { kind: "read", args: { ...READER, releaseId: RELEASE, key: KEY } },
  "game.use": { kind: "write", args: { ...REQUEST, gameId: SLUG, epoch: whole(1, Number.MAX_SAFE_INTEGER), releases: list(200, RELEASE), choose: list(20000, record({ key: KEY, releaseId: RELEASE })) } },
  "game.content": { kind: "read", args: { gameId: SLUG } },
  "campaign.set": { kind: "write", args: { ...REQUEST, creatorId: CREATOR, campaignId: SLUG, title: LINE(120), ruleset: RULESET, collections: list(200, record({ sourceKey: SOURCE, releaseId: optional(RELEASE), required: flag })) } },
  "campaign.read": { kind: "read", args: { principal: PRINCIPAL, campaignKey: CAMPAIGN } }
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
