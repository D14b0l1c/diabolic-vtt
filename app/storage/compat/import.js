"use strict";
// Takes a data folder of today's layout over into a new, separate database (docs/engineering/sqlite-foundation.md). The folder is only read.
// Asked for by hand, with tools/import_saved_games.js; and by the server when it moves its own games (../switch/to-database.js), into a
// database in the same folder. Then the files that stay files are not stored a second time (stays below).
//
// The new database stays in a staging folder until everything was read back from it and compared with the files. A run that dies
// leaves only that folder, which the next run removes. The same files again are found in the database that has them.
const fs = require("node:fs");
const crypto = require("node:crypto");
const path = require("node:path");
const { StorageError } = require("../contract.js");
const Assets = require("../sqlite/assets.js");
const Collections = require("../sqlite/collections.js");
const Direct = require("../sqlite/direct.js");
const Generations = require("../sqlite/generations.js");
const Games = require("../repositories/games.js");
const Setups = require("../repositories/room-setups.js");
const Files = require("../repositories/files.js");
const Heroes = require("../repositories/saved-heroes.js");
const Imports = require("../repositories/imports.js");
const Actors = require("../repositories/actors.js");
const Json = require("./json-text.js");
const Discover = require("./discover.js");
const { rowFiles } = require("./export.js");
const Elsewhere = require("../legacy/games-in-database.js");
const { standing } = require("../kept-in-place.js");

const sum = (list, of) => list.reduce((n, x) => n + of(x), 0);
// How many of each thing there are. Of a discovery, or of a database: the two must agree.
const countOf = found => ({
  games: found.games.length, states: found.games.filter(g => g.state).length, setups: sum(found.games, g => g.setups.length), mapNames: sum(found.games, g => g.names.length),
  customEntries: sum(found.games, g => g.custom.length), backups: sum(found.games, g => g.backups.length), heroes: found.heroes.length, files: found.files.filter(f => f.place === "file").length
});
async function countIn(storage) {
  const games = Games.create(storage), setups = Setups.create(storage), files = Files.create(storage), out = { games: 0, states: 0, setups: 0, mapNames: 0, customEntries: 0, backups: 0, heroes: (await Heroes.create(storage).listHeroes()).length, files: 0 };
  for (const { gameId } of await games.listGames()) {
    out.games++; out.states += (await games.readState(gameId)) ? 1 : 0; out.setups += (await setups.listSetups(gameId)).length; out.mapNames += (await setups.listNames(gameId)).length;
    out.customEntries += (await games.listCustomEntries(gameId)).length; out.backups += (await files.listBackups(gameId)).length;
  }
  for await (const _ of files.listFiles()) out.files++;
  return out;
}

// Puts what was discovered into an empty database, db. assets has the files before their rows are made. installed: the database of the
// folder that has the Workshop's collections (sqlite/collections.js), or null; own: the store that their files go to.
async function fill(storage, db, assets, found, id, installed, own = assets) {
  const games = Games.create(storage), setups = Setups.create(storage), files = Files.create(storage), heroes = Heroes.create(storage), imports = Imports.create(storage);
  await imports.begin({ id, source: found.digest });
  if (installed) { Collections.copy(installed.db, db, Collections.keeper(found.root, own)); own.flush(); }
  // the originals of what could not be read are stored too, also one whose name could not be kept
  const troubled = new Map(found.files.map(f => [f.path, f])), stored = found.files.filter(f => f.bytes && (f.place === "file" || f.odd));
  for (const f of stored) assets.keep(f.from, f);
  const issues = found.issues.map(i => { const f = troubled.get(i.path); return { ...i, ...(f?.bytes && (f.place === "file" || f.odd) && { digest: f.digest, bytes: f.bytes }) }; });
  assets.flush();
  for (const g of found.games) await games.addGame(g);
  if (installed) Collections.copyUses(installed.db, db, found.games.map(g => g.gameId));
  await files.addFiles(found.files.filter(f => f.place === "file").map(f => ({ ...f, gameId: f.usable ? f.gameId : undefined, digest: f.bytes ? f.digest : undefined })));
  for (const g of found.games) {
    const { gameId } = g;
    if (g.state) await games.addState({ gameId, savedAt: g.state.modifiedAt, text: Json.decode(Discover.read(g.state)) });
    await games.addCustomEntries(gameId, g.custom);
    await setups.addSetups(gameId, g.setups);
    if (g.names.length) await setups.addNames(gameId, g.names);
    await files.addBackups(gameId, g.backups);
  }
  for (const h of found.heroes) await heroes.addHero(h);
  if (found.active.gameId) await games.setActive({ gameId: found.active.gameId, note: found.active.note ?? undefined });
  await imports.addFiles(id, found.files);
  await imports.addIssues(id, issues);
}

// Reads everything back and compares it with the files that were discovered. Throws DATABASE_DAMAGED at the first difference. fresh: it was
// filled just now. Answers what the characters and fights as rows have to tell: { failed: [game], heroes: [saved hero], notes: [{ gameId, code, at }] }.
async function check(storage, db, assets, found, fresh) {
  const wrong = why => { throw new StorageError("DATABASE_DAMAGED", "What was read back is not what was in the files: " + why); };
  const health = await storage.call("database.check"), rows = new Map(found.files.filter(f => f.place === "rows").map(f => [f.path, f])), kept = new Map(found.files.filter(f => f.place === "file").map(f => [f.path, f]));
  if (!health.ok) wrong("the database does not pass its own check.");
  for await (const { path: name, text } of rowFiles(storage)) {
    const f = rows.get(name);
    if (!f) wrong(name + " was not among them.");
    rows.delete(name);
    if ("sha256:" + crypto.createHash("sha256").update(text).digest("hex") === f.digest) continue;
    if (f.same !== "json" || !Json.same(JSON.parse(text), Json.parse(Discover.read(f)).value)) wrong(name + ".");
  }
  for await (const f of Files.create(storage).listFiles()) {
    const was = kept.get(f.path);
    if (!was || f.bytes !== was.bytes || f.kind !== was.kind || (f.digest ?? null) !== (was.bytes ? was.digest : null) || (f.digest && !assets.sound(f.digest, f.bytes))) wrong(f.path + ".");
    kept.delete(f.path);
  }
  for (const [name] of [...rows, ...kept]) wrong(name + " is missing.");
  const [want, have] = [countOf(found), await countIn(storage)];
  for (const k of Object.keys(want)) if (want[k] !== have[k]) wrong(have[k] + " " + k + " instead of " + want[k] + ".");
  const run = await Imports.create(storage).readRun(), issues = await Imports.create(storage).listIssues(run.id);
  if (issues.length !== found.issues.length) wrong("the list of issues.");
  for (const i of issues) if (i.digest && !assets.sound(i.digest, found.files.find(f => f.digest === i.digest).bytes)) wrong("the original of " + i.path + ".");
  const { gameId, note } = await Games.create(storage).readActive();
  if (gameId !== found.active.gameId || note !== found.active.note) wrong("which game runs.");
  if (Collections.about(db, found.games.map(g => g.gameId))?.digest !== found.collections?.digest) wrong("the installed collections.");
  // the rows are a copy of the live games: those of an older version of the program are made again when the game is opened, and a game that
  // cannot be written as rows is played all the same
  const actors = Actors.create(storage), told = { failed: [], heroes: [], notes: [] };
  for (const g of found.games.filter(x => x.state)) {
    const r = await actors.check(g.gameId);
    if (fresh && !["ready", "failed"].includes(r.state) || r.state !== "outdated" && r.wrong.length) wrong("the characters and fights of game " + g.gameId + (r.wrong.length ? " (" + r.wrong.join("; ") + ")." : "."));
    if (r.state === "failed") told.failed.push(g.gameId);
    told.notes.push(...r.notes.map(n => ({ gameId: g.gameId, ...n })));
  }
  for (const h of await actors.checkHeroes()) if (h.state === "different") wrong("the rows of the saved hero " + h.heroId + "."); else if (h.state === "missing") told.heroes.push(h.heroId);
  return told;
}

// What a discovery says, for a report: no join code, key, address or name of a person.
function summary(found) {
  const kinds = {};
  for (const f of found.files) { const k = kinds[f.kind] ??= { files: 0, bytes: 0 }; k.files++; k.bytes += f.bytes; }
  return {
    source: found.digest, files: found.files.length, bytes: sum(found.files, f => f.bytes), kinds, counts: countOf(found), sameBytes: found.files.filter(f => f.same === "bytes").length,
    otherSpacing: found.files.filter(f => f.same === "json").map(f => f.path), leftOut: found.files.filter(f => f.place === "left-out").map(f => f.path),
    active: found.active.gameId, ...(found.collections && { collections: { collections: found.collections.collections, versions: found.collections.versions, games: found.collections.games } }), blocked: found.issues.some(i => i.blocking), issues: found.issues
  };
}

// Whether there is room for a second copy of the files, and for a database and its log, with a quarter to spare.
function needRoom(dir, found) {
  const need = Math.ceil((sum(found.files.filter(f => f.place === "file"), f => f.bytes) + 3 * sum(found.files.filter(f => f.place === "rows"), f => f.bytes)) * 1.25) + 20e6;
  let free; try { const s = fs.statfsSync(dir); free = s.bavail * s.bsize; } catch { return; } // not every system says
  if (free < need) throw new StorageError("STORAGE_FULL", "It takes about " + Math.ceil(need / 1e6) + " MB and there are " + Math.floor(free / 1e6) + " MB.");
}

// The files in the place of a store, for a database in the folder of the files themselves: they were measured when they were discovered,
// and whoever asks for this looks whether they still are what they were.
const STANDING = { keep() {}, flush() {}, sound: () => true };

// The complete copy that was made from these very files and that nobody has played on: { id } or null. A data folder that has no
// marker, and something besides such untouched imports, has lost it: that is for a person to look at.
async function sameImport(target, place, sqlite, source) {
  let found = null, lost = false;
  for (const id of place.generations) {
    let s = null;
    try {
      s = Direct.open(target, id, sqlite);
      const run = await Imports.create(s).readRun();
      if (!run || run.state !== "verified" || s.used) lost = true; else if (run.source === source) found = id;
    } catch (e) { if (place.state === "recovery" || e.code !== "SCHEMA_OUTDATED") throw e; } finally { s?.close(); }
  }
  if (place.state === "recovery" && lost) throw new StorageError("RECOVERY_NEEDED", place.reason);
  return found;
}

// Fills a new database with what was discovered, or finds the one that was filled with the very same and that nobody has played on, and
// reads it back whole. Not in use yet. stays: the database is in the folder of the files, and always a new one. Only under the lock. Answers { generation, status, asRows }.
async function bring({ lock, sqlite, target, place, found, stays = false }) {
  const assets = Assets.create(target), files = stays ? STANDING : assets;
  assets.sweep();
  const generation = stays ? null : await sameImport(target, place, sqlite, found.digest);
  if (generation) {
    const storage = Direct.open(target, generation, sqlite);
    try { return { generation, status: "unchanged", asRows: await check(storage, storage.db, files, found, false) }; } finally { storage.close(); }
  }
  const installation = place.installation || (place.generations.length ? Generations.describe(target, place.generations[0]).value.installation : crypto.randomUUID());
  const made = Generations.begin(lock, installation, sqlite);
  try {
    const storage = Direct.over(made.db), id = "import-" + made.id.toLowerCase();
    const installed = found.collections && Collections.open(found.root);
    try { await fill(storage, made.db, files, found, id, installed, assets); } finally { installed?.close(); }
    const asRows = await check(storage, made.db, files, found, true);
    if (Discover.stamp(Discover.look(found.root)) !== found.stamp) throw new StorageError("SOURCE_CHANGED");
    if (stays) await standing(storage);
    await Imports.create(storage).finish(id);
    return { generation: made.finish(), status: "imported", asRows };
  } catch (e) { made.abandon(); throw e; }
}

// source: a data folder that no server is using; target: another folder, for the database. activate: puts the new database in use there,
// which is refused when one is in use already and when something blocks it. Answers { status, generation, activated, ...summary }; status
// is "imported", or "unchanged" when the target has these files already. Both were read back whole. asRows is what check() answered.
async function importFiles(source, target, { activate = false, ...runtime } = {}) {
  const found = Discover.discover(source);
  if (!found.files.length) throw new StorageError("NOT_FOUND", "There are no saved games in " + found.root + ".");
  fs.mkdirSync(target, { recursive: true });
  needRoom(target, found);
  return Generations.maintain(target, runtime, async (lock, sqlite) => {
    const place = Generations.inspect(target), marker = fs.existsSync(path.join(lock.dir, "active.json"));
    if (place.state === "recovery" && marker) throw new StorageError("RECOVERY_NEEDED", place.reason);
    if (activate && place.state === "ready") throw new StorageError("ALREADY_INITIALISED", "The new one can only stand beside it. Leave out the wish to put it in use.");
    Generations.sweep(lock);
    const { generation, status, asRows } = await bring({ lock, sqlite, target, place, found });
    const answer = { status, generation, activated: false, ...summary(found), asRows };
    if (!activate || answer.blocked) return answer;
    const noted = Elsewhere.note(target); // first: a folder with this database in use is never opened by a server that plays from files
    try { Generations.activate(lock, target, generation, sqlite, { recover: true }); } // there is no marker: that was looked at above
    catch (e) { if (noted) Elsewhere.unnote(target); throw e; }
    return { ...answer, activated: true };
  });
}

module.exports = { importFiles, bring, summary };
