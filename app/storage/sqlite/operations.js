"use strict";
// The SQL behind each operation of contract.js. The worker runs a "write" inside one transaction, so what is here only makes
// its changes and throws when it must not. Values are always bound, never written into the SQL.
const { StorageError, checkRequest } = require("../contract.js");
const { pragma, transaction } = require("./connection.js");
const Content = require("./content.js");
const Details = require("./details.js");
const SavedGames = require("./saved-games.js");
const Play = require("./play.js");
const Shipped = require("./shipped.js");
const OwnCampaigns = require("./own-campaigns.js");
const GameRows = require("./game-rows.js");
const Library = require("./library.js");

const now = () => new Date().toISOString();

const HANDLERS = {
  "installation.read": db => {
    const r = db.prepare("SELECT installation_id, generation_id, created_at, writer_epoch FROM installation").get();
    return { installation: r.installation_id, generation: r.generation_id, createdAt: r.created_at, writerEpoch: r.writer_epoch, schemaVersion: pragma(db, "user_version") };
  },
  "job.start": (db, { id, job }) => {
    db.prepare("INSERT INTO storage_jobs (job_id, job, state, started_at) VALUES (?, ?, 'running', ?)").run(id, job, now());
    return { id };
  },
  "job.finish": (db, { id, outcome, reason }) => {
    const r = db.prepare("UPDATE storage_jobs SET state = ?, reason = ?, finished_at = ? WHERE job_id = ? AND state = 'running'").run(outcome, reason ?? null, now(), id);
    if (Number(r.changes) !== 1) throw new StorageError("CONSTRAINT", "No such job is running.");
    return { id };
  },
  "job.list": (db, { state, limit = 20 }) => db.prepare(
    "SELECT job_id AS id, job, state, reason, started_at AS startedAt, finished_at AS finishedAt FROM storage_jobs WHERE ? IS NULL OR state = ? ORDER BY started_at DESC, rowid DESC LIMIT ?")
    .all(state ?? null, state ?? null, limit).map(r => ({ ...r })),
  "database.check": db => {
    const problems = db.prepare("PRAGMA integrity_check(20)").all().map(r => Object.values(r)[0]).filter(v => v !== "ok");
    const orphans = db.prepare("PRAGMA foreign_key_check").all().length;
    return { ok: !problems.length && !orphans, problems, orphans };
  },
  // passive: it moves what it can from the log into the database and waits for nobody
  "database.checkpoint": db => {
    const r = db.prepare("PRAGMA wal_checkpoint(PASSIVE)").get();
    return { waited: r.busy !== 0, pages: r.log, moved: r.checkpointed };
  },
  ...Content.HANDLERS,
  ...Details.HANDLERS,
  ...SavedGames.HANDLERS,
  ...Play.HANDLERS,
  ...Shipped.HANDLERS,
  ...OwnCampaigns.HANDLERS,
  ...GameRows.HANDLERS,
  ...Library.HANDLERS
};
// Work on the values of a request that needs no database, done before its transaction begins. Its answer goes to the handler.
const PREPARE = { ...Content.PREPARE };

// Does one request on a connection: a "write" is one transaction. guard is asked first inside it, and throws to refuse the change.
function perform(db, op, args, guard = () => {}) {
  const { kind } = checkRequest(op, args), handler = HANDLERS[op];
  if (kind !== "write") return handler(db, args);
  const values = Object.hasOwn(PREPARE, op) ? PREPARE[op](args) : args;
  return transaction(db, () => { guard(); return handler(db, values); });
}

module.exports = { HANDLERS, PREPARE, perform };
