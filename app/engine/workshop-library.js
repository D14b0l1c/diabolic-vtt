"use strict";
// The collections the Workshop has installed, and which of them each game uses (docs/workshop.md). They are kept in the server's database
// (docs/engineering/sqlite-foundation.md), which is loaded and made only when this is started: WORKSHOP_STORE=1. Installing changes no
// game, and giving a game a collection writes no saved game: the rules catalog lists its entries beside the others (contentOf).
const crypto = require("node:crypto");
const Contract = require("./content-contract.js");
const Kinds = require("./homebrew-kinds.js");
const Rulesets = require("./rulesets.js");

// Whoever is the DM of this server looks after what is installed. Players are never asked for here.
const KEEPER = "dm";
// The id of a server's first game, as in game-library.js: its files are the data folder itself.
const ROOT_GAME = "main";
const NO_AUTHOR = "Unknown author";

class LibraryError extends Error { constructor(status, code, message, more = {}) { super(message); this.status = status; this.code = code; Object.assign(this, more); } }
const refuse = (...a) => { throw new LibraryError(...a); };
const sha = v => crypto.createHash("sha256").update(v).digest("hex");
const keyOk = key => typeof key === "string" && /^[\w.:-]{8,100}$/.test(key);
// the asker's own key, as the database writes ids
const requestOf = (what, key) => what + "-" + sha(key).slice(0, 48);

const BUSY = ["DATABASE_BUSY", "QUEUE_FULL", "WORKER_CRASHED", "NOT_OPEN"];
function explain(e, warn) {
  if (e instanceof LibraryError) return e;
  if (e && e.code === "REQUEST_REUSED") return new LibraryError(409, "KEY_REUSED", "That Idempotency-Key was used for something else.");
  if (e && e.code === "STORAGE_FULL") return new LibraryError(507, "SPACE_REQUIRED", "The server's disk is full.");
  if (e && e.code === "COMMIT_UNCERTAIN") return new LibraryError(503, "OUTCOME_UNKNOWN", "It is not known whether this was saved. Send the same request again, with the same Idempotency-Key.", { retryAfter: 2 });
  if (e && BUSY.includes(e.code)) return new LibraryError(503, "STORAGE_BUSY", "The database is busy. Try again in a moment.", { retryAfter: 2 });
  warn("The Workshop's database: " + (e && e.message));
  return new LibraryError(503, "STORAGE_UNAVAILABLE", "The database of installed collections cannot be used. The server's log says why.");
}

// Opens the database of a data folder, and makes it the first time.
async function openDatabase(dataDir) {
  const Client = require("../storage/sqlite/client.js"), Generations = require("../storage/sqlite/generations.js");
  if (Generations.inspect(dataDir).state === "uninitialised") await Generations.initialise(dataDir, { besideSavedGames: true });
  return Client.open(dataDir);
}

// games(): the ids of the games there are, whose content is read at the start. changed(gameId): what a game uses is another now.
// open(): an open database. Replaced by tests.
function create({ dataDir, games = () => [], changed = () => {}, open = () => openDatabase(dataDir), warn = () => {} }) {
  let storage = null, repo = null, saved = null, last = Promise.resolve();
  const effects = new Map(); // game id -> [effect definitions for the DM's list]
  const content = new Map(); // game id -> { "hb-...": [options] }
  const opening = open().then(s => { storage = s; repo = require("../storage/repositories/content.js").create(s); saved = require("../storage/repositories/games.js").create(s); }).catch(e => { warn("The Workshop's database could not be opened: " + e.message); return e; });
  const started = opening.then(async () => { if (repo) for (const id of games()) await load(id); }).catch(e => warn("The Workshop's installed content could not be read: " + e.message));
  const ready = async () => {
    const e = await opening; if (!repo) throw e;
    if (["crashed", "blocked"].includes(storage.health().state)) await storage.reopen();
    return repo;
  };
  const told = act => async (...a) => { try { return await act(await ready(), ...a); } catch (e) { throw explain(e, warn); } };
  // What is looked at before a change must still be so when it is made: one change at a time.
  const alone = act => (...a) => { const run = last.then(() => act(...a)); last = run.catch(() => {}); return run; };

  async function collections(repo, { ruleset, gameId }) {
    const out = [];
    for (let offset = 0; ; offset += 100) { const some = await repo.listCollections({ ruleset, principal: KEEPER, gameId, limit: 100, offset }); out.push(...some); if (some.length < 100) return out; }
  }
  // A collection is known again by its id and its author: the same id from somebody else is another collection.
  const mine = (all, { id, author = NO_AUTHOR }) => all.find(c => c.type === "homebrew" && c.sourceId === id && c.creator === author);

  // What a checked pack is to be compared with: { installed, against, known }. against: the newest release of its own collection. known: the
  // keys of the collections it needs, in a version it accepts.
  const context = told(async (repo, { source, ruleset, dependencies = [] }) => {
    const all = await collections(repo, { ruleset }), own = mine(all, source), newest = own && own.releases[0], known = [];
    for (const d of dependencies) for (const c of all.filter(c => c.sourceId === d.source)) {
      const r = c.releases.find(r => d.versions.includes(r.version)); if (r) known.push(...(await repo.readRelease(r.releaseId, { principal: KEEPER })).definitions.map(x => x.key));
    }
    return { installed: newest ? (await repo.exportRelease(newest.releaseId, { principal: KEEPER })).pack.entries : [], against: newest ? { sourceKey: own.sourceKey, releaseId: newest.releaseId, version: newest.version } : null, known };
  });

  // Installs exactly what was approved: digest is what the DM was shown, against what it was compared with then. The same key again gives the
  // same answer. { status: "published" | "unchanged", releaseId, sourceKey, digest, findings }
  const install = alone(told(async (repo, { pack, digest, against }, key) => {
    if (!keyOk(key)) refuse(400, "KEY_REQUIRED", "Send an Idempotency-Key of 8 to 100 letters, digits or . : _ -");
    if (Contract.packDigest(pack) !== digest) refuse(409, "PLAN_STALE", "This is not what was approved. Look at the import again.");
    const find = async () => mine(await collections(repo, { ruleset: pack.ruleset }), pack.source), before = await find(), newest = before && before.releases[0];
    // (a repeated request finds its own release there)
    if ((newest ? newest.releaseId : null) !== (against ? against.releaseId : null) && !(before && before.releases.some(r => r.digest === digest)))
      refuse(409, "PLAN_STALE", "Another version of this collection was installed meanwhile. Look at the import again to see what is different now.");
    const name = pack.source.author || NO_AUTHOR, { creatorId } = await repo.addCreator({ principal: KEEPER, name, request: "creator-" + sha(name).slice(0, 48) });
    const done = await repo.publish(pack, { principal: KEEPER, creatorId, request: requestOf("install", key), references: Kinds.references });
    if (done.status === "refused") refuse(422, "INSTALL_REFUSED", "The collection cannot be installed as it is.", { detail: done.findings });
    return { status: done.status, releaseId: done.release, sourceKey: (await find()).sourceKey, digest, findings: done.findings };
  }));

  // What a game's versions hold, as the rules catalog lists it. Of a key two collections have, the one the game chose counts.
  async function load(gameId) {
    const { releases, bindings } = await repo.readGameContent(gameId), from = new Map(bindings.map(b => [b.key, b.releaseId])), out = {}, put = [];
    for (const { releaseId } of releases) {
      const { pack } = await repo.exportRelease(releaseId, { principal: KEEPER }), namespace = Contract.namespaceOf(pack.source.id), collection = { id: pack.source.id, author: pack.source.author || NO_AUTHOR, version: pack.packVersion };
      for (const e of pack.entries) {
        const key = Contract.formatKey({ namespace, kind: e.kind, id: e.id }); if (from.get(key) !== releaseId) continue;
        if (e.kind === "effect") put.push(Kinds.presetOf(e, key));
        const option = Kinds.optionOf(e);
        if (option) (out[namespace] = out[namespace] || []).push({ ...option, collection });
      }
    }
    effects.set(gameId, put.sort((a, b) => a.name.localeCompare(b.name))); content.set(gameId, out); changed(gameId);
    return out;
  }
  // Asked while the game runs, so it answers at once. A game that was not there at the start is read now, and changed() tells of it.
  function contentOf(gameId) {
    if (!content.has(gameId)) { content.set(gameId, {}); opening.then(() => repo && load(gameId)).catch(e => { content.delete(gameId); warn("The Workshop's installed content could not be read: " + e.message); }); }
    return content.get(gameId);
  }
  const effectsOf = gameId => { contentOf(gameId); return effects.get(gameId) || []; };
  const keysIn = groups => Object.entries(groups).flatMap(([namespace, list]) => list.map(e => ({ key: namespace + ":" + e.kind + ":" + e.id, name: e.name })));

  // Every installed collection with its versions, the newest first. inGame: the version the game uses.
  const sources = told(async (repo, { ruleset, gameId }) => {
    const used = new Map((await repo.readGameContent(gameId)).releases.map(r => [r.sourceKey, r.releaseId]));
    return (await collections(repo, { ruleset, gameId })).map(c => ({ ...c, inGame: used.get(c.sourceKey) || null }));
  });
  const view = (gameId, { releases, bindings }) => ({ game: gameId, releases, entries: bindings.length, tag: `"${sha(JSON.stringify([gameId, releases.map(r => r.releaseId), bindings])).slice(0, 32)}"` });
  const game = told(async (repo, gameId) => view(gameId, await repo.readGameContent(gameId)));

  // The database gives content only to a game it knows. Until the saved games themselves are kept there, a game is known by its id and its
  // rules alone: no name, code or state is written.
  async function register(gameId) {
    if (!await saved.readGame(gameId)) await saved.addGame({ gameId, ruleset: Rulesets.DEFAULT, layout: gameId === ROOT_GAME ? "root" : "folder" });
  }

  // The versions a game uses, in place of those it had; an empty list takes them all out. match: the tag of what the asker saw. choose:
  // { "<key>": releaseId } for a key two collections have. usedBy(key): the names of the heroes who have that entry; when one would lose it, it is
  // refused unless evenIfUsed is true.
  const use = alone(told(async (repo, { gameId, releases, choose = {}, evenIfUsed = false }, match, key, usedBy = () => []) => {
    if (!keyOk(key)) refuse(400, "KEY_REQUIRED", "Send an Idempotency-Key of 8 to 100 letters, digits or . : _ -");
    if (typeof match !== "string" || !match) refuse(428, "REVISION_REQUIRED", "Send the ETag of the game's collections as If-Match.");
    const text = v => typeof v === "string" && /^rel_[0-9a-f]{32}$/.test(v);
    if (!Array.isArray(releases) || releases.length > 100 || !releases.every(text) || !choose || typeof choose !== "object" || Array.isArray(choose) || Object.keys(choose).length > 2000 || !Object.entries(choose).every(([k, v]) => Contract.parseKey(k) && text(v)))
      refuse(400, "BAD_REQUEST", "Send { releases: [ids], choose: { key: id } }.");
    const there = await repo.readGameContent(gameId), now = view(gameId, there), means = new Map(there.bindings.map(b => [b.key, b.releaseId]));
    const same = JSON.stringify(there.releases.map(r => r.releaseId).sort()) === JSON.stringify([...releases].sort()) && Object.entries(choose).every(([k, v]) => means.get(k) === v);
    // (a repeated request finds its own change there)
    if (match !== now.tag && !same) refuse(412, "REVISION_CHANGED", "The game's collections were changed meanwhile. Read them again first.");
    if (!evenIfUsed && !same) {
      const kept = new Set();
      for (const id of releases) for (const { key } of (await repo.readRelease(id, { principal: KEEPER }) || { definitions: [] }).definitions) kept.add(key);
      const lost = keysIn(await load(gameId)).filter(e => !kept.has(e.key)).map(e => ({ ...e, heroes: usedBy(e.key) })).filter(e => e.heroes.length);
      if (lost.length) refuse(409, "IN_USE", "Heroes of this game have entries it would no longer have. Take them off first, or send evenIfUsed.", { detail: lost });
    }
    await register(gameId);
    const done = await repo.setGameReleases({ gameId, principal: KEEPER, releases, choose, request: requestOf("use", key + " " + match) });
    if (done.status === "refused") refuse(422, "USE_REFUSED", "The game cannot use these collections together.", { detail: done.findings });
    await load(gameId);
    return view(gameId, await repo.readGameContent(gameId));
  }));

  // A copied game uses what the game it was copied from uses.
  const copy = alone(told(async (repo, from, to) => {
    const { releases, bindings } = await repo.readGameContent(from); if (!releases.length) return;
    await register(to);
    const done = await repo.setGameReleases({ gameId: to, principal: KEEPER, releases: releases.map(r => r.releaseId), choose: Object.fromEntries(bindings.map(b => [b.key, b.releaseId])), request: requestOf("copy", from + " " + to) });
    if (done.status === "refused") refuse(422, "USE_REFUSED", "The copy could not be given the same collections.", { detail: done.findings });
    await load(to);
  }));

  const close = async () => { await opening; if (storage) await storage.close(); };
  return { context, install, sources, game, use, copy, contentOf, effectsOf, close, opened: started };
}

module.exports = { create, LibraryError };
