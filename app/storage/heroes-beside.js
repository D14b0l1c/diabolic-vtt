"use strict";
// The saved heroes (engine/saved-heroes.js) in the server's database while the games are in files: on with BUILDERS=1, like the library
// of the builders, and in the tables that a server playing from the database keeps them in too (hero_library).
// Every hero is written to its file first and to the database right after. So a table is never kept waiting by the database, a server
// without BUILDERS goes on with the same heroes, and a move of the games into the database takes them from their files as before. For a
// hero that is in both the file counts, because it is never the older one. One whose file is gone or cannot be read comes back from here.
const { StorageError } = require("./contract.js");
const { splitHero, joinHero } = require("./compat/documents.js");

const AGAIN = 30000; // after a failure, when nothing else is saved meanwhile
const ITS_OWN = ["INVALID_ARGUMENT", "CONSTRAINT"]; // what is wrong with one hero, and not with the database
const partsOf = entry => ({ heroId: entry.id, removed: entry.removed === true, savedAt: Date.now(), ...splitHero(entry) });

// open(): the database { call, health, reopen?, close }. heroes.all(): every saved hero there is, removed ones too;
// heroes.bringBack(entry): one that only the database has.
function create({ open, heroes, warn = () => {}, again = AGAIN }) {
  const waiting = new Map(); // hero -> its parts, as they were when it was saved
  const refused = new Set();
  let storage = null, repo = null, compared = false, running = null, timer = null, closed = false, said = "";

  async function put(parts) {
    try { await repo.putHero(parts); refused.delete(parts.heroId); }
    catch (e) {
      if (!(e instanceof StorageError) || !ITS_OWN.includes(e.code)) throw e;
      if (!refused.has(parts.heroId)) warn("The saved hero " + parts.heroId + " is in its file, but not in the database: " + e.message);
      refused.add(parts.heroId);
    }
  }
  // at the start, and after the database had not been there for a while
  async function compare() {
    const kept = new Map();
    for (const { heroId } of await repo.listHeroes()) kept.set(heroId, JSON.stringify(JSON.parse(joinHero(await repo.readHero(heroId)))));
    const here = new Set();
    for (const entry of heroes.all()) { here.add(entry.id); if (kept.get(entry.id) !== JSON.stringify(entry) && !waiting.has(entry.id)) waiting.set(entry.id, partsOf(entry)); }
    for (const [id, text] of kept) if (!here.has(id)) heroes.bringBack(JSON.parse(text));
    compared = true;
  }
  async function work() {
    try {
      if (!storage) { storage = await open(); repo = require("./repositories/saved-heroes.js").create(storage); }
      if (storage.reopen && ["crashed", "blocked"].includes(storage.health().state)) await storage.reopen();
      if (!compared) await compare();
      while (waiting.size) {
        const [id, parts] = waiting.entries().next().value;
        await put(parts);
        if (waiting.get(id) === parts) waiting.delete(id);
      }
      said = "";
    } catch (e) {
      compared = false;
      if (said !== e.message) warn("The saved heroes are in their files, but could not be written to the database: " + e.message);
      said = e.message;
      if (!closed) { timer = setTimeout(go, again); timer.unref(); }
    }
  }
  // (one saved in the moment in which the work ends begins it again)
  function go() { clearTimeout(timer); return running ??= work().finally(() => { running = null; if (waiting.size && !said && !closed) go(); }); }

  return {
    // now that the heroes can be read; answers when all of them are in the database, or when that failed
    start: () => go(),
    save(entry) { waiting.set(entry.id, partsOf(entry)); if (!closed && !said) go(); },
    async close() {
      if (closed) return; closed = true; clearTimeout(timer);
      if (running) await running;
      if (waiting.size && storage) await work();
      if (storage) await storage.close();
    }
  };
}

module.exports = { create };
