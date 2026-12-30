"use strict";
// EXPERIMENTAL. Playing from the database (docs/engineering/sqlite-foundation.md, "Playing from the database"). server.js loads this only
// when legacy/chosen.js says so (GAME_STORAGE, EXPERIMENTAL_DATABASE). It opens the database of the data folder, or says why not; reads what the server needs into memory
// (storage/working.js); and makes every change of the running game a turn (storage/turns.js) and one commit.
const crypto = require("node:crypto");
const { StorageError } = require("./contract.js");
const Client = require("./sqlite/client.js");
const Generations = require("./sqlite/generations.js");
const Games = require("./repositories/games.js");
const Setups = require("./repositories/room-setups.js");
const Heroes = require("./repositories/saved-heroes.js");
const Imports = require("./repositories/imports.js");
const Layout = require("./compat/layout.js");
const { place } = require("./kept-in-place.js");
const { note, noted, byServer, takeOver } = require("./legacy/games-in-database.js");
const { putAside } = require("./switch/aside.js");
const Notices = require("./switch/notices.js");
const { free } = require("./switch/to-database.js");
const { OWN } = require("./sqlite/play.js");
const Shipped = require("./shipped.js");
const OwnCampaigns = require("./own-campaigns.js");
const Outbox = require("./outbox.js");
const Turns = require("./turns.js");
const Unsettled = require("./unsettled.js");
const Working = require("./working.js");

const REOPEN_MS = 5000; // how often a disk that refused is tried again, and only when somebody wants to change something
let opened = null;

// Only a database that an import filled, read back whole, and put in use.
async function verified(storage) {
  const run = await Imports.create(storage).readRun();
  if (!run) throw new StorageError("NOT_IMPORTED", "Make one with tools/import_saved_games.js.");
  const open = run.state === "verified" ? (await Imports.create(storage).listIssues(run.id)).filter(i => i.blocking && !i.resolvedAt) : null;
  if (!open || open.length) throw new StorageError("IMPORT_BLOCKED", open ? "Problems left: " + open.length + "." : "The import did not end.");
  const check = await storage.call("database.check");
  if (!check.ok) throw new StorageError("DATABASE_DAMAGED", [...check.problems, check.orphans ? "Rows are left that point at nothing." : ""].filter(Boolean).join("; ").slice(0, 300));
}
// Whether games are kept in tables ("A game kept in tables"). They are where the server itself looks after the database (GAME_STORAGE);
// with EXPERIMENTAL_DATABASE=1 only when EXPERIMENTAL_DATABASE_TABLES is 1. That setting, 1 or 0, has the last word.
function tablesWanted(dataDir, env = process.env) {
  const value = env.EXPERIMENTAL_DATABASE_TABLES || "";
  if (value === "1" || value === "0") return value === "1";
  if (value === "") return env.GAME_STORAGE === "auto" || byServer(dataDir);
  throw new Error("EXPERIMENTAL_DATABASE_TABLES is \"" + String(value).slice(0, 20) + "\". It is 1 to keep games in tables, 0 to keep them as one text each, and is left out otherwise.");
}
const staysWhole = (gameId, why) => console.error("Game " + gameId + " is kept as one whole text and not in tables: " + why + ". It is saved and played as ever, and tried again when the server starts.");
const madeAnew = (gameId, why) => console.error("The tables of game " + gameId + " were all written anew, from the game itself: " + why + ".");

// The characters, fights and gear of a game that is kept whole are only a copy as rows, so what goes wrong with them never keeps a game from being played.
let said = false;
function rowsFailed(e) { if (!said) console.error("The game is saved. Its characters could not also be written as rows" + (e ? ": " + e.message : ".") + " It is tried again when the game is opened."); said = true; }
async function rowsOf(storage, gameId) { // without a game: of the saved heroes
  try {
    if (!await storage.call("rows.wanted", { gameId })) return;
    if (gameId === undefined) await storage.call("rows.rebuildHeroes"); else if ((await storage.call("rows.rebuild", { gameId })).state === "failed") rowsFailed();
  } catch (e) { if (e.code === "GAME_DAMAGED") throw e; rowsFailed(e); }
}
async function readGame(storage, gameId, tables) {
  await rowsOf(storage, gameId);
  const games = Games.create(storage), { whole } = tables && (await games.readSaved(gameId))?.format === 1 ? await games.intoTables(gameId) : {};
  if (whole) staysWhole(gameId, whole);
  const state = await games.readState(gameId), setups = Setups.create(storage), list = [];
  for (const { key } of await setups.listSetups(gameId)) list.push(await setups.readSetup(gameId, key));
  return { text: state ? state.text : null, setups: list, names: await setups.listNames(gameId) };
}
async function readAll(storage, tables, shipped) {
  const games = Games.create(storage), heroes = Heroes.create(storage), rows = [], library = [];
  for (const g of await games.listGames()) rows.push({ gameId: g.gameId, epoch: g.epoch, rev: g.rev, record: g.record, ...await games.readAccess(g.gameId), savedAt: (await games.readSaved(g.gameId))?.savedAt ?? null });
  for (const { heroId } of await heroes.listHeroes()) library.push(await heroes.readHero(heroId));
  await rowsOf(storage);
  const working = Working.create({ games: rows, active: await games.readActive(), heroes: library, tables, shipped });
  const running = working.activeId() ?? Layout.ROOT_ID;
  // Beside a Create session the first game is read too: a server without the Campaign Creator opens that one instead.
  const wanted = working.records.load(running)?.mode === "authoring" ? [running, Layout.ROOT_ID] : [running];
  for (const id of wanted) if (!working.isOpen(id)) working.put(id, await readGame(storage, id, tables));
  return working;
}

// The free rules as the server reads them, from the database; null when it has not got them yet, or cannot answer: then they are those of the files.
async function readRules(storage) {
  try { return await Shipped.rules(storage); }
  catch (e) { console.error("The free rules are read from the program's files and not from the database, where they are not the same: " + e.message + "."); return null; }
}

// options are those of sqlite/client.js, for tests, and tables: whether games are to be kept in tables.
// lookedAfter: whether the server itself looks after the database.
async function open(dataDir, { tables = tablesWanted(dataDir), lookedAfter = process.env.GAME_STORAGE === "auto", ...options } = {}) {
  if (noted(dataDir)) note(dataDir); // one that the server stopped over names the database in use, and an upgrade changes which that is
  const storage = await Client.open(dataDir, { upgrade: true, ...options });
  if (storage.upgradedFrom) console.log("The database was made ready for this version of the program. The one from before is kept in db/generations/" + storage.upgradedFrom + ".");
  try {
    await verified(storage);
    note(dataDir); // from here on no server that plays from files opens this folder
    if (lookedAfter && !byServer(dataDir)) takeOver(dataDir); // moved by hand before: it gets the same guard against older versions as any other
    const placed = await place(storage, dataDir);
    let notice = null;
    if (byServer(dataDir)) { // the files of before are still there after the switch, or an older version has written new ones
      const { old, found, folder } = await putAside(storage, dataDir);
      if (old) console.log("The files whose games are in the database now were put away: " + old + ".");
      if (found) console.warn("\n*** FILES FROM ELSEWHERE ***\n" + found + " saved files were written beside the database, by an older version of the program or by another server. They are kept in " + folder + ".\nThe games are those of the database: nothing of these files is in them.\n");
      notice = Notices.found(dataDir);
    }
    const uses = { of: () => [] }, working = await readAll(storage, tables, gameId => uses.of(gameId)), rules = await readRules(storage);
    const settled = Unsettled.settleAll(dataDir, id => working.records.load(id), id => working.at(id)); // what a stopped server had begun with a folder
    if (settled) console.log("What was not finished when the server stopped was put in order: " + settled + ".");
    return play(storage, working, { placed, notice }, dataDir, tables, uses, rules);
  } catch (e) { await storage.close(); throw e; }
}

function play(storage, working, about, dataDir, tables, uses, rules) {
  const outbox = Outbox.create();
  let hooks = null, triedAt = 0, turns = null, reopening = null, closed = null;
  let kept = null; // the note of the files that this turn changes, or that could not be put back as they were
  const reopen = () => reopening ??= storage.reopen().finally(() => { reopening = null; }); // one at a time, whoever asks

  // A worker that died is started again. A disk that refused is tried again now and then.
  async function wellAgain() {
    if (reopening) await reopening.catch(() => {});
    const { state } = storage.health();
    if (state === "crashed" || (state === "blocked" && Date.now() - triedAt > REOPEN_MS)) { triedAt = Date.now(); await reopen(); }
  }
  // The installed collections are in the same database (engine/workshop-library.js), and this is all they see of it: one connection,
  // one lock, one queue. Only the server closes it.
  const shared = { call: async (op, args) => { if (reopening) await reopening.catch(() => {}); return storage.call(op, args); }, health: () => storage.health(), reopen, close: async () => {} };
  // Files that this turn changes together with the game: told before the first of them is touched (storage/unsettled.js). made: they are new folders.
  function keepFiles(paths, made) {
    if (kept?.lost) putBack();
    if (!kept) {
      const { epoch, rev } = wire.now();
      kept = { game: running(), epoch, rev, files: [] };
      working.afterwards(() => { const k = kept; kept = null; Unsettled.settleFiles(dataDir, k, true); }); working.ifDropped(putBack);
    }
    const had = new Set(kept.files.map(f => f.path)), more = paths.map(p => Unsettled.fileNow(dataDir, p, made)).filter(f => !had.has(f.path));
    if (!more.length) return;
    kept.files.push(...more); Unsettled.noteFiles(dataDir, kept);
  }
  function putBack() {
    if (!kept) return;
    kept.lost = true; Unsettled.settleFiles(dataDir, { ...kept }, false); kept = null;
  }
  const commandOf = plan => ({ gameId: plan.receipt.gameId, epoch: plan.games.reduce((n, g) => (g.gameId === plan.receipt.gameId ? g.epoch + (g.replaced ? 1 : 0) : n), 1), principal: plan.receipt.principal, command: plan.receipt.command });
  const running = () => hooks.running();
  // A game in tables is read back when it is left, while its text is still here to put things right with.
  async function proven() {
    const gameId = tables && hooks && running(), text = gameId && working.textNow(gameId);
    if (text) try { const at = { gameId, ...working.at(gameId), text }, { why } = await storage.call("state.prove", at); if (why) { await storage.call("state.keepWhole", at); staysWhole(gameId, why); } } catch (e) { console.error("Game " + gameId + " could not be read back: " + e.message); }
  }
  const wire = {
    mark: () => hooks.mark(),
    gather({ all, receipt }) {
      hooks.write();
      if (!all && !working.hasChanges()) return null;
      const plan = working.take(running());
      return { ...plan, receipt: { gameId: running(), principal: OWN, digest: "sha256:" + crypto.createHash("sha256").update(receipt.command).digest("hex"), result: "{}", ...receipt } };
    },
    async commit(plan) { if (kept?.lost) try { putBack(); } catch (e) { throw new StorageError("STORAGE_IO", "Files of a change that was not saved could not be put back: " + e.message); } // else the next start would take that change for saved
      await wellAgain(); const made = await storage.call("game.commit", plan); if (made.games.some(g => g.rowsFailed)) rowsFailed();
      for (const g of made.games) if (g.whole) staysWhole(g.gameId, g.whole); else if (g.anew) madeAnew(g.gameId, g.anew);
      return made; },
    settle(plan, { games }) { working.settle(plan, games); working.keepOnly(running()); },
    undo(mark, how) { working.drop(); hooks.undo(mark, how); working.drop(); },
    // Answers what the commit made, or null when it was not made. The receipt decides; the numbers of the games only confirm it.
    async find(plan) {
      if (["crashed", "blocked"].includes(storage.health().state)) await reopen();
      const kept = await storage.call("receipt.read", commandOf(plan)), games = Games.create(storage), at = [];
      for (const g of plan.games) { const r = await games.readGame(g.gameId); if (r) at.push({ gameId: g.gameId, epoch: r.epoch, rev: r.rev }); }
      if (kept && kept.digest === plan.receipt.digest) return { games: at };
      if (plan.games.some(g => (at.find(a => a.gameId === g.gameId)?.rev ?? 0) !== g.rev)) throw new StorageError("REVISION_CONFLICT", "Something else changed the game.");
      return null;
    },
    async reload() {
      await wellAgain();
      const fresh = await readAll(storage, tables, gameId => uses.of(gameId));
      working.drop(); // what the change that was not made had begun
      Object.assign(working, fresh); // the very functions that were handed out go on: see below
    },
    look: c => storage.call("command.look", { gameId: running(), epoch: c.epoch, principal: c.principal, command: c.id }),
    now: () => working.at(running()) ?? { epoch: 1, rev: 0 }
  };
  turns = Turns.create({ outbox, hooks: wire });
  // The application's own collections (shipped.js): put in the database after the start, beside the game, and given to every game. A new game
  // gets them with its first commit from then on.
  const stocked = Promise.withResolvers();
  let stopStock = () => {}, ending = false;
  let made = null; // the campaigns that people make here (own-campaigns.js)
  async function stock(campaigns) {
    const began = performance.now(), { releases, published, problems } = await Shipped.stock(shared, { campaigns, stop: fn => { stopStock = fn; if (ending) fn(); } });
    for (const p of problems) console.error("This was not put in the database, and games are played all the same: " + p);
    uses.of = gameId => Shipped.wanted(releases, hooks.campaignOf(gameId));
    const stays = new Map(); let given = 0;
    for (const { gameId, releases: has } of await shared.call("game.shipped")) {
      if (ending) return;
      const list = uses.of(gameId); if (list.every(id => has.includes(id))) continue;
      const done = await shared.call("game.ship", { gameId, releases: list }).catch(e => { if (e.code === "NOT_FOUND") return { stays: [] }; throw e; }); // it was deleted meanwhile
      if (done.changed) given++;
      for (const s of done.stays) stays.set(s.sourceId + " " + s.version, { ...s, games: [...(stays.get(s.sourceId + " " + s.version)?.games ?? []), gameId] });
    }
    if (published.length || given) console.log("DATABASE  " + (published.length ? "The application's own collections were put in it: " + published.join("; ") + ". " : "") + (given ? given + (given === 1 ? " game" : " games") + " now " + (given === 1 ? "points" : "point") + " at their entries. " : "") + "It took " + ((performance.now() - began) / 1000).toFixed(1) + " s, beside the game.");
    for (const s of stays.values()) console.log("DATABASE  " + s.games.join(", ") + " stays with version " + s.version + " of " + s.sourceId + ": " + s.newer + " does not hold all of it as it was. That changes nothing in play.");
    if (!rules) { rules = await readRules(shared); if (rules) hooks.rules(rules); }
  }
  // the interfaces look their functions up each time, so that reload() can put a new working copy under them
  const through = name => new Proxy({}, { get: (_, fn) => (...args) => working[name][fn](...args) });
  const forGame = { ...about, states: through("states"), records: through("records"), setups: through("setups"),
    heroes: { load: () => working.heroes.load(), save: e => working.heroes.save(e), afterwards: fn => working.afterwards(fn) },
    // hooks: running() the running game's id; mark(); write() puts the running game into states and heroes; undo(mark, { tell })
    // campaignList(): the campaigns made here and the games' copies, as own-campaigns.js wants them
    // campaignOf(gameId): the id of the shipped campaign it is a game of, or null; campaigns: the folder these are in, when it is another; rules(r): the free rules, when they are in the database only now
    start(h) {
      hooks = h;
      stock(h.campaigns).catch(e => { if (!ending) console.error("The application's own collections could not be put in the database, and games are played all the same: " + e.message); }).finally(() => { stocked.resolve(); if (!ending && h.campaignList) { made = OwnCampaigns.create({ storage: shared, list: h.campaignList }); made.run(); } });
      return turns.run({ work: () => turns.changed() });
    },
    // campaignsChanged: something was answered that may have changed a campaign, or which one a game is of
    stocked: () => stocked.promise, campaignsChanged: () => made?.changed(), rules: () => rules,
    turn: turns.run, timer: work => () => { turns.runNow(work); }, changed: turns.changed, watch: outbox.watch,
    read: async gameId => { if (working.isOpen(gameId)) return; await proven(); working.put(gameId, await readGame(storage, gameId)); },
    copyGame: (from, to) => working.copyGame(from, to), flushTree: Unsettled.flushTree, beforeOf: Unsettled.beforeOf,
    // The turn is about to change a folder with it (storage/unsettled.js). stands: what is so when it is committed; else the opposite.
    unsettled(what, stands) {
      Unsettled.note(dataDir, what);
      working.afterwards(() => Unsettled.settle(dataDir, what, stands)); working.ifDropped(() => Unsettled.settle(dataDir, what, !stands));
    },
    store: async () => shared, keepFiles,
    // true once this turn is committed, false when it is not: for what can only follow a change that was saved
    saved: () => new Promise(done => { working.afterwards(() => done(true)); working.ifDropped(() => done(false)); }),
    custom: (gameId, raw) => working.custom(gameId, raw), rows: (gameId, state) => working.rows(gameId, state), textFor: state => working.textFor(state), replaced: gameId => working.replaced(gameId), activeId: () => working.activeId(),
    afterwards: fn => working.afterwards(fn), ifDropped: fn => working.ifDropped(fn),
    at: () => wire.now(), textNow: gameId => working.textNow(gameId),
    health() {
      const t = turns.health(), s = storage.health();
      return { experimental: true, ...t, database: s.state, schemaVersion: s.schemaVersion, restarts: s.restarts, walBytes: s.walBytes, ...wire.now() };
    },
    close: () => closed ??= (async () => { ending = true; stopStock(); await made?.close(); await turns.close(); await proven(); await storage.close(); })()
  };
  return forGame;
}

// ---------- for server.js ----------
// The switch: on only for "1". Anything else that is not plainly off is a mistake, and a mistake never starts another game.
function wanted(value) {
  if (value === "1") return true;
  throw new Error("EXPERIMENTAL_DATABASE is \"" + String(value).slice(0, 20) + "\". It is 1 to play from the database (experimental), and is left out otherwise.");
}
// The opened database, once begin() is done; null before.
const ready = () => opened;
// Opens the database and then loads the server's module again. Nothing starts when there is no database to play from. by: "setting" or
// "folder" when the server itself moved the games there, and not somebody with a command.
function begin(value, dataDir, again, { by = "" } = {}) {
  (async () => {
    if (!by) wanted(value);
    const place_ = Generations.inspect(dataDir);
    if (place_.state === "uninitialised") throw new StorageError("NOT_INITIALISED", "There is none in " + dataDir + ".");
    if (!by) console.warn("EXPERIMENTAL: this server plays from the database in " + dataDir + ". Use it on a test installation only.");
    else console.log("DATABASE  The games are in the database in " + dataDir + ", and the server plays from it." + (by === "folder" ? " GAME_STORAGE is not set, and that changes nothing: files from before would be older. To go back to files, set GAME_STORAGE=files." : ""));
    opened = await open(dataDir);
    if (opened.placed) console.log("The " + opened.placed + " files that the database had kept were put in their places.");
  })().then(again, e => {
    if (["ENOSPC", "EDQUOT"].includes(e.code) || (e.code === "STORAGE_IO" && free(dataDir) !== null && free(dataDir) < 1e6)) e = new StorageError("STORAGE_FULL", (e.code === "STORAGE_IO" ? e.message : "(" + e.code + ")"), { cause: e });
    if (by) {
      console.error("\n*** THE SERVER DID NOT START ***\nThe games are in the database in " + dataDir + ", and it could not be opened.\n" + (e.code ? e.code + ": " : "") + e.message + "\nThe older files were not used in its place: what was played since would be missing. No game was changed. " +
        (e.code === "INSTALLATION_LOCKED" ? "Stop the other server or command first, and never delete the lock.\n" : e.code === "STORAGE_FULL" ? "Make room on the disk, then start the server again.\n" : "docs/engineering/switching-to-the-database.md, \"When something goes wrong\", has the ways to go on.\n"));
      return process.exit(1);
    }
    console.error("\n*** THE SERVER DID NOT START ***\nIt was asked to play from the database (EXPERIMENTAL_DATABASE), and that is not possible.\n" + (e.code ? e.code + ": " : "") + e.message +
      "\nNo game was changed. " + (e.code === "INSTALLATION_LOCKED" ? "Stop the other server or command first, and never delete the lock.\n" :
        e.code === "STORAGE_FULL" ? "Make room on the disk, then start the server again.\n" : "Make a database with tools/import_saved_games.js --activate, or start without EXPERIMENTAL_DATABASE to play from the files.\n"));
    process.exit(1);
  });
}

module.exports = { open, begin, ready };
