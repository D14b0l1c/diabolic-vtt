"use strict";
// A database for a maintenance step that holds the lock and runs with no server and no worker: the same call(operation, values) as
// sqlite/client.js, on a connection of this thread. Never for a database that somebody plays on: each call stops the thread.
const Connection = require("./connection.js");
const Generations = require("./generations.js");
const Migrations = require("./migrations/index.js");
const { StorageError } = require("../contract.js");
const { perform } = require("./operations.js");

const over = db => ({ call: async (op, args = {}) => { try { return perform(db, op, args); } catch (e) { throw Connection.mapError(e); } } });

// Opens a complete generation, in use or not: { call, close(), used, db }. used: whether a server has ever had it open to write. One that
// needs an upgrade step is refused. Only under the lock of its data folder.
function open(dataDir, id, sqlite) {
  const about = Generations.describe(dataDir, id);
  if (about.problem) throw new StorageError("GENERATION_INVALID", String(id).slice(0, 40) + " is " + about.problem + ".");
  const db = Connection.openDatabase(sqlite, Generations.databaseFile(dataDir, id));
  try {
    const { version, pending } = Migrations.schemaStatus(db, Migrations.loadMigrations());
    if (pending.length) throw new StorageError("SCHEMA_OUTDATED", "It is at step " + version + ".");
    Connection.configure(db);
    const used = db.prepare("SELECT writer_epoch AS n FROM installation").get().n > 0;
    return { ...over(db), db, used, close: () => db.close() };
  } catch (e) { db.close(); throw Connection.mapError(e); }
}

module.exports = { over, open };
