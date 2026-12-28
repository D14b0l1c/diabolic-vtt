"use strict";
// The one thread that owns the writable connection. It is given a database file that must already be there, checks that it is
// the right one, claims it, and then answers one named request at a time. client.js starts it and keeps the queue.
const { parentPort, workerData } = require("node:worker_threads");
const { OPERATIONS, StorageError, checkRequest, packError } = require("../contract.js");
const { loadSqlite, mapError, openDatabase, configure, transaction } = require("./connection.js");
const Migrations = require("./migrations/index.js");
const { HANDLERS, PREPARE } = require("./operations.js");

let db = null, epoch = 0;

function open({ file, installation, generation, migrate }) {
  const migrations = Migrations.loadMigrations();
  db = openDatabase(loadSqlite(), file);
  const before = Migrations.schemaStatus(db, migrations); // before anything is written: a newer database stays as it is
  if (before.version === 0) throw new StorageError("SCHEMA_INCONSISTENT", "It has no steps at all.");
  const own = db.prepare("SELECT installation_id, generation_id FROM installation").get();
  if (own?.installation_id !== installation || own.generation_id !== generation) throw new StorageError("GENERATION_INVALID", "The database belongs to another installation or copy.");
  if (before.pending.length && !migrate) throw new StorageError("SCHEMA_OUTDATED", "It is at step " + before.version + " of " + migrations.length + ".");
  configure(db);
  const applied = Migrations.applyMigrations(db, migrations);
  epoch = transaction(db, () => db.prepare("UPDATE installation SET writer_epoch = writer_epoch + 1 RETURNING writer_epoch AS n").get().n);
  return { schemaVersion: migrations.length, applied, writerEpoch: epoch };
}

function run({ op, args }) {
  const { kind } = checkRequest(op, args), handler = HANDLERS[op];
  if (kind !== "write") return handler(db, args);
  const values = Object.hasOwn(PREPARE, op) ? PREPARE[op](args) : args;
  return transaction(db, () => {
    // whoever opened this database last is its writer: this holds even if the lock file was deleted under a running server
    if (db.prepare("SELECT writer_epoch AS n FROM installation").get().n !== epoch) throw new StorageError("LOCK_LOST");
    return handler(db, values);
  });
}

function onMessage(m) {
  if (m.close) {
    let error = null;
    try { db.exec("PRAGMA wal_checkpoint(TRUNCATE)"); } catch (e) { error = packError(mapError(e)); } // what is left in the log is kept and read at the next opening
    try { db.close(); } catch (e) { error = packError(mapError(e)); }
    parentPort.postMessage({ closed: true, error });
    parentPort.close();
    return;
  }
  try {
    const result = run(m);
    parentPort.postMessage({ id: m.id, result, committed: OPERATIONS[m.op].kind === "write" });
  } catch (e) { parentPort.postMessage({ id: m.id, error: packError(mapError(e)) }); }
}

try {
  const ready = open(workerData);
  parentPort.on("message", onMessage);
  parentPort.postMessage({ ready });
} catch (e) {
  try { db?.close(); } catch {}
  parentPort.postMessage({ refused: packError(mapError(e)) });
}
