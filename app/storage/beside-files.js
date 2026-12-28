"use strict";
// The server's database while its games are in files: the Workshop's collections and the builders' library live in it (docs/engineering/
// sqlite-foundation.md). It is opened once for all who use it, with one connection, one lock and one queue, and closed when the last one
// closes it. A server that plays from the database gives them PLAY.store instead of this.
const open = new Map(); // data folder -> { users, storage (a promise) }
const closing = new Map(); // data folder -> until the last one is closed: only then is its lock free

async function start(dataDir) {
  await closing.get(dataDir);
  const Client = require("./sqlite/client.js"), Generations = require("./sqlite/generations.js"); // here, so that nothing is loaded before somebody wants it
  if (Generations.inspect(dataDir).state === "uninitialised") await Generations.initialise(dataDir, { besideSavedGames: true });
  return Client.open(dataDir, { upgrade: true });
}

// Opens the database of a data folder, and makes it the first time. Answers { call, health, reopen, close, upgradedFrom }.
async function store(dataDir) {
  let one = open.get(dataDir);
  if (!one) open.set(dataDir, one = { users: 0, storage: start(dataDir), again: null });
  one.users++;
  let storage, gone = false;
  try { storage = await one.storage; } catch (e) { if (!--one.users || open.get(dataDir) === one) open.delete(dataDir); throw e; }
  return {
    call: async (op, args) => { if (one.again) await one.again.catch(() => {}); return storage.call(op, args); },
    health: () => storage.health(), upgradedFrom: storage.upgradedFrom,
    // one at a time, whoever asks, and nothing when another has done it already
    reopen: async () => { if (one.again || ["crashed", "blocked"].includes(storage.health().state)) await (one.again ??= storage.reopen().finally(() => { one.again = null; })); },
    async close() {
      if (gone) return; gone = true;
      if (--one.users) return;
      if (open.get(dataDir) === one) open.delete(dataDir);
      const done = storage.close().finally(() => { if (closing.get(dataDir) === settled) closing.delete(dataDir); }), settled = done.catch(() => {});
      closing.set(dataDir, settled);
      await done;
    }
  };
}

module.exports = { store };
