"use strict";
// The collections the Workshop has installed, and which of them each game uses (docs/workshop.md). They are kept in the server's database
// (docs/engineering/sqlite-foundation.md), which is loaded and made only when this is started: WORKSHOP_STORE=1. Every installed collection is
// in every game by itself (fill); a DM switches one off for a game, and that is kept. Giving a game a collection writes no saved game: the
// rules catalog lists its entries beside the others (contentOf).
const crypto = require("node:crypto");
const Contract = require("./content-contract.js");
const Kinds = require("./homebrew-kinds.js");
const Rulesets = require("./rulesets.js");
const { accepts } = require("./built-in-packs.js");

// Whose a collection is: "dm" for the DM of this server, "dm:<id>" for another DM who signs in with a code of their own. The server says which
// when it asks (who). Each installs, gives new versions and lets out what is their own; what somebody else keeps they see and use only once
// that one shares it (docs/shared-homebrew.md). Players are never asked for here.
const KEEPER = "dm";
// The id of a server's first game, as in game-library.js: its files are the data folder itself.
const NO_AUTHOR = "Unknown author";

// The monsters of the free rules by their keys, whose numbers an NPC may use. Read when the first one is asked for.
let free = null;
const freeMonsters = () => free || readMonsters(require("../catalogs/srd-5.1/monsters.json"));
const readMonsters = rows => (free = new Map(rows.map(({ id, ...m }) => ["srd-5-1:monster:" + id, m])));
const freeMonster = key => freeMonsters().get(key) || null;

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

// games(): the ids of the games there are, which are given what is installed and whose content is read, at the start. changed(gameId): what a game uses is another now.
// shipped(): the collections that come with the application, as storage/built-in.js reads them; they are put in the database when it opens, so
// that a homebrew file can depend on them. The app plays them from its own files: they are in no list here, and a game gets those that
// its homebrew needs without anybody being asked. ownGames: false when open() gives the database the server plays from: its games are there already.
// stocking: a promise, when that database is stocked by the server itself (storage/shipped.js); its games then use the free rules and their campaign whatever a person gives them.
// layoutOf(gameId): "root" for the game that lives in the data folder itself, else "folder". open(): an open database. Replaced by tests.
function create({ dataDir, games = () => [], layoutOf = () => "folder", changed = () => {}, open = () => require("../storage/beside-files.js").store(dataDir), keeperName = () => "Another DM", shipped = () => [], stocking = null, ownGames = true, onlyDm = () => true, warn = () => {} }) {
  let storage = null, repo = null, rows = null, last = Promise.resolve();
  const creatures = new Map(); // game id -> [monsters for the DM's list, by name]
  const people = new Map(); // game id -> [NPCs for the DM's list, by name], as npc.js personOf gives them
  const conditions = new Map(); // game id -> [conditions for the DM's list, by name]: { key, name, text, does, dmOnly }
  const effects = new Map(); // game id -> [effect definitions for the DM's list]
  const used = new Map(); // game id -> { releases, choose, origins }: which versions it uses, for its backup and its heroes
  const content = new Map(); // game id -> { "hb-...": [options] }
  const opening = open().then(s => { storage = s; repo = require("../storage/repositories/content.js").create(s); rows = require("../storage/repositories/games.js").create(s); }).catch(e => { warn("The Workshop's database could not be opened: " + e.message); return e; });
  // (the first in line of changes, so that none is made before the games there are have what is installed)
  const started = (last = opening.then(async () => { if (repo) for (const id of games()) { await filled(id); await load(id); } }).catch(e => warn("The Workshop's installed content could not be read: " + e.message)));
  const stocked = started.then(async () => {
    if (stocking) return stocking();
    const all = repo ? shipped() : []; if (!all.length) return;
    const there = (await repo.listCollections({ ruleset: Rulesets.DEFAULT, principal: KEEPER, limit: 100 })).filter(own), missing = all.filter(c => c.problems.length || (c.pack && !there.some(t => t.sourceId === c.id && t.releases.some(r => r.version === c.version && r.digest === c.digest))));
    if (missing.length) for (const r of await require("../storage/built-in.js").publishAll(storage, missing)) if (r.problems.length) warn(`The collection ${r.id} ${r.version} was not put in the Workshop's database: ` + r.problems.slice(0, 3).join(" "));
  }).catch(e => warn("The application's own collections could not be put in the Workshop's database: " + e.message));
  const ready = async () => {
    const e = await opening; if (!repo) throw e;
    await stocked;
    if (["crashed", "blocked"].includes(storage.health().state)) await storage.reopen();
    return repo;
  };
  const told = act => async (...a) => { try { return await act(await ready(), ...a); } catch (e) { throw explain(e, warn); } };
  // What is looked at before a change must still be so when it is made: one change at a time.
  const alone = act => (...a) => { const run = last.then(() => act(...a)); last = run.catch(() => {}); return run; };

  const own = c => Contract.BUILT_IN.includes(c.sourceId) || c.made === true; // made: a campaign of this server, which it keeps by itself (storage/own-campaigns.js)
  // What a game uses, without the application's own collections.
  async function usedBy(gameId) {
    const { releases, bindings } = await repo.readGameContent(gameId), needed = releases.filter(own).map(r => r.releaseId);
    return { releases: releases.filter(r => !own(r)), bindings: bindings.filter(b => !needed.includes(b.releaseId)) };
  }
  // These releases, and the application's own ones they were matched with when they were installed: one of each, since a game uses one.
  // In the database of the server a game keeps what it has of them, unless its homebrew asks for a later version, which holds that one.
  async function withNeeded(ids, gameId, who, from) {
    const seen = async id => await repo.readRelease(id, { principal: who, gameId, shared: true }) || (from && await repo.readRelease(id, { principal: who, gameId: from }));
    const more = new Map();
    if (stocking) for (const r of (await repo.readGameContent(gameId)).releases.filter(own)) more.set(r.sourceId, { releaseId: r.releaseId, revision: (await repo.readRelease(r.releaseId, { principal: KEEPER, gameId })).revision, version: r.version });
    for (const id of ids) for (const d of (await seen(id) || { dependencies: [] }).dependencies) if (own({ sourceId: d.source }) && d.required !== false && d.releaseId && more.get(d.source)?.releaseId !== d.releaseId && !(more.get(d.source)?.version && accepts(d.source, d.versions, more.get(d.source).version))) {
      const { revision } = await repo.readRelease(d.releaseId, { principal: KEEPER }); // two may have been matched with different versions: the newer holds the older
      if (!(more.get(d.source)?.revision > revision)) more.set(d.source, { releaseId: d.releaseId, revision });
    }
    return [...ids, ...[...more.values()].map(m => m.releaseId).sort()];
  }
  // The database knows a game from the first time it is given a collection. Its record and its state stay in its files.
  // Answers its epoch, which a restored backup moves on when the game itself is in the database.
  async function known(gameId) {
    const there = await rows.readGame(gameId); if (there) return there.epoch;
    if (!ownGames) refuse(404, "NOT_FOUND", "There is no such game any more.");
    try { await rows.addGame({ gameId, ruleset: Rulesets.DEFAULT, layout: layoutOf(gameId) }); } catch (e) { if (!await rows.readGame(gameId)) throw e; } // (somebody else's request was first)
    return (await rows.readGame(gameId)).epoch;
  }
  // Without shared and gameId only what this DM keeps, and the application's own.
  async function collections(repo, { ruleset, gameId, who, shared }) {
    const out = [];
    for (let offset = 0; ; offset += 100) { const some = await repo.listCollections({ ruleset, principal: who, gameId, shared, limit: 100, offset }); out.push(...some); if (some.length < 100) return out; }
  }
  // Among a DM's own, a collection is known again by its id and its author: the same id from somebody else is another collection.
  const mine = (all, { id, author = NO_AUTHOR }) => all.find(c => c.type === "homebrew" && c.sourceId === id && c.creator === author);

  // What a checked pack is to be compared with: { installed, against, known, matched }. against: the newest release of its own collection. known: the
  // keys of the collections it needs, in a version it accepts.
  const context = told(async (repo, { source, ruleset, dependencies = [] }, who = KEEPER) => {
    const all = await collections(repo, { ruleset, who }), own = mine(all, source), newest = own && own.releases[0], known = [], matched = [];
    for (const d of dependencies) for (const c of all.filter(c => c.sourceId === d.source)) {
      const r = c.releases.find(r => accepts(d.source, d.versions, r.version)); if (!r) continue;
      matched.push(c.sourceId); known.push(...(await repo.readRelease(r.releaseId, { principal: who })).definitions.map(x => x.key));
    }
    return { installed: newest ? (await repo.exportRelease(newest.releaseId, { principal: who })).pack.entries : [], against: newest ? { sourceKey: own.sourceKey, releaseId: newest.releaseId, version: newest.version } : null, known, matched };
  });

  // Installs exactly what was approved: digest is what the DM was shown, against what it was compared with then. The same key again gives the
  // same answer. { status: "published" | "unchanged", releaseId, sourceKey, digest, findings }
  const publish = alone(told(async (repo, { pack, digest, against }, key, who = KEEPER) => {
    if (!keyOk(key)) refuse(400, "KEY_REQUIRED", "Send an Idempotency-Key of 8 to 100 letters, digits or . : _ -");
    if (Contract.packDigest(pack) !== digest) refuse(409, "PLAN_STALE", "This is not what was approved. Look at the import again.");
    const find = async () => mine(await collections(repo, { ruleset: pack.ruleset, who }), pack.source), before = await find(), newest = before && before.releases[0];
    // (a repeated request finds its own release there)
    if ((newest ? newest.releaseId : null) !== (against ? against.releaseId : null) && !(before && before.releases.some(r => r.digest === digest)))
      refuse(409, "PLAN_STALE", "Another version of this collection was installed meanwhile. Look at the import again to see what is different now.");
    const name = pack.source.author || NO_AUTHOR, { creatorId } = await repo.addCreator({ principal: who, name, request: "creator-" + sha(name).slice(0, 48) });
    const done = await repo.publish(pack, { principal: who, creatorId, request: requestOf("install", key), references: Kinds.references });
    if (done.status === "refused") refuse(422, "INSTALL_REFUSED", "The collection cannot be installed as it is.", { detail: done.findings });
    return { status: done.status, releaseId: done.release, sourceKey: (await find()).sourceKey, digest, findings: done.findings };
  }));
  // Installed is in every game (fill).
  const install = async (...a) => { const done = await publish(...a); await everyGame(); return done; };

  // Lets the other DMs of this server find and use a collection, or no longer. Only its keeper does. A game that uses it keeps it either way.
  // One that needs homebrew the others may not see would be of no use to them, so that is shared first.
  const sharing = alone(told(async (repo, { sourceKey, shared }, who = KEEPER) => {
    if (typeof shared !== "boolean" || typeof sourceKey !== "string" || !/^src_[0-9a-f]{32}$/.test(sourceKey)) refuse(400, "BAD_REQUEST", 'Send { sharing: "shared" } or { sharing: "private" }.');
    const all = (await collections(repo, { ruleset: Rulesets.DEFAULT, who })).filter(c => !own(c) && c.keeper === who), it = all.find(c => c.sourceKey === sourceKey);
    if (!it) refuse(404, "NOT_FOUND", "You keep no such collection. Only the DM who installed one can share it.");
    if (shared) {
      const closed = (await repo.readRelease(it.releases[0].releaseId, { principal: who })).dependencies.map(d => all.find(c => c.releases.some(r => r.releaseId === d.releaseId))).filter(c => c && c.sharing !== "shared");
      if (closed.length) refuse(409, "NEEDS_SHARED", it.sourceId + " needs " + closed.map(c => c.sourceId).join(" and ") + ", which other DMs cannot see. Share that first.");
    }
    await repo.shareCollection({ principal: who, sourceKey, shared });
    return { sourceKey, sharing: shared ? "shared" : "private" };
  }));
  const share = async (...a) => { const done = await sharing(...a); if (done.sharing === "shared") await everyGame(); return done; };

  // What a game's versions hold, as the rules catalog lists it. Of a key two collections have, the one the game chose counts.
  async function load(gameId) {
    const { releases, bindings } = await usedBy(gameId), from = new Map(bindings.map(b => [b.key, b.releaseId])), out = {}, put = [], monsters = [], somebody = [], blocks = new Map(), labels = [], uses = [], origins = new Map(), times = new Map();
    for (const { releaseId, digest } of releases) {
      const { pack } = await repo.exportRelease(releaseId, { principal: KEEPER, playedIn: gameId }), namespace = Contract.namespaceOf(pack.source.id), collection = { id: pack.source.id, author: pack.source.author || NO_AUTHOR, version: pack.packVersion };
      const origin = Object.freeze({ releaseId, digest, source: { id: pack.source.id, author: collection.author }, version: pack.packVersion, ruleset: pack.ruleset, license: pack.license });
      uses.push({ releaseId, digest, source: origin.source, version: origin.version });
      for (const e of pack.entries) {
        const key = Contract.formatKey({ namespace, kind: e.kind, id: e.id }); times.set(key, (times.get(key) || 0) + 1); if (from.get(key) === releaseId) origins.set(key, origin); if (from.get(key) !== releaseId) continue;
        if (e.kind === "effect") put.push(Kinds.presetOf(e, key));
        if (e.kind === "condition") labels.push({ key, ...Kinds.conditionOf(e), collection });
        if (e.kind === "npc") somebody.push([e, key, collection]);
        if (e.kind === "monster") blocks.set(key, { ...e.data, name: e.name });
        if (e.kind === "monster") { const made = Kinds.creatureOf(e); if (made) monsters.push({ ...made, key, collection }); }
        const option = Kinds.optionOf(e);
        // two versions of a collection may have a class in one and a path in the other by the same id: the first one stays
        if (option && !(out[namespace] || []).some(o => o.kind === option.kind && o.id === option.id)) (out[namespace] = out[namespace] || []).push({ ...option, collection });
      }
    }
    used.set(gameId, { releases: uses, choose: Object.fromEntries([...times].filter(([k, n]) => n > 1 && from.has(k)).map(([k]) => [k, from.get(k)])), origins });
    creatures.set(gameId, monsters.sort((a, b) => a.name.localeCompare(b.name)));
    people.set(gameId, somebody.map(([e, key, collection]) => ({ ...Kinds.personOf(e, key, id => blocks.get(id) || freeMonster(id)), collection })).sort((a, b) => a.name.localeCompare(b.name)));
    conditions.set(gameId, labels.sort((a, b) => a.name.localeCompare(b.name)));
    effects.set(gameId, put.sort((a, b) => a.name.localeCompare(b.name))); content.set(gameId, out); await changed(gameId);
    return out;
  }
  // ---------- every installed collection is in every game ----------
  // Gives a game the collections it does not have and nobody switched off for it: the shared ones, and, while this server's DM is the only one
  // who signs in as DM (onlyDm), that DM's own, so that nothing private is shown to another DM. Each in its
  // newest version (a game that has one keeps the version it has). One at a time, so that one that cannot be used holds up nothing, and a
  // key that two have stays with the one that was there first. true: the game has more now.
  async function fill(gameId) {
    // (a new game of a server that plays from its database is there from its first save on; server.js calls again then)
    if (!games().includes(gameId) || !ownGames && !await rows.readGame(gameId)) return false;
    const off = new Set((await repo.readGameContent(gameId)).off), have = new Set((await usedBy(gameId)).releases.map(r => r.sourceKey));
    const since = c => c.releases[c.releases.length - 1].publishedAt;
    let left = (await collections(repo, { ruleset: Rulesets.DEFAULT, gameId, who: KEEPER, shared: true }))
      .filter(c => !own(c) && (c.sharing === "shared" || c.keeper === KEEPER && onlyDm()) && !have.has(c.sourceKey) && !off.has(c.sourceKey))
      .sort((a, b) => String(since(a)).localeCompare(String(since(b))));
    if (!left.length) return false;
    const epoch = await known(gameId), why = new Map(); let more = true, added = false;
    while (more) { // (again while one went in: another may have needed it)
      more = false;
      for (const c of left) {
        const { releases, bindings } = await usedBy(gameId);
        const done = await repo.setGameReleases({ gameId, epoch, principal: KEEPER, shared: true, releases: await withNeeded([...releases.map(r => r.releaseId), c.releases[0].releaseId], gameId, KEEPER), choose: Object.fromEntries(bindings.map(b => [b.key, b.releaseId])), request: requestOf("all", crypto.randomUUID()) });
        if (done.status === "refused") why.set(c, done.findings.map(f => f.message).slice(0, 3).join(" "));
        else { why.delete(c); left = left.filter(x => x !== c); more = added = true; }
      }
    }
    for (const [c, said] of why) warn(`The collection ${c.sourceId} could not be put in the game ${gameId}: ${said}`);
    return added;
  }
  const filled = gameId => fill(gameId).catch(e => { warn(`The installed collections could not be put in the game ${gameId}: ${e.message}`); return false; });
  // A game that was not there at the start, and what it uses.
  async function join(gameId) { await opening; if (!repo) return; await alone(filled)(gameId); await load(gameId).catch(e => warn("The Workshop's installed content could not be read: " + e.message)); }
  // After an install or a share: every game there is. Only those that have more now are read again.
  async function everyGame() {
    for (const id of games()) if (await alone(filled)(id)) await load(id).catch(e => warn("The Workshop's installed content could not be read: " + e.message));
  }

  // Asked while the game runs, so it answers at once. A game that was not there at the start is read now, and changed() tells of it.
  function contentOf(gameId) {
    if (!content.has(gameId)) { content.set(gameId, {}); join(gameId).catch(e => { content.delete(gameId); warn("The Workshop's installed content could not be read: " + e.message); }); }
    return content.get(gameId);
  }
  // Waits until what a game uses is read: before it is opened, when it was made after the start.
  const read = async gameId => { await opening; if (repo && !used.has(gameId)) await join(gameId); };
  const effectsOf = gameId => { contentOf(gameId); return effects.get(gameId) || []; };
  const creaturesOf = gameId => { contentOf(gameId); return creatures.get(gameId) || []; };
  const peopleOf = gameId => { contentOf(gameId); return people.get(gameId) || []; };
  const conditionsOf = gameId => { contentOf(gameId); return conditions.get(gameId) || []; };
  // Where an entry of a game comes from: { releaseId, digest, source: { id, author }, version, ruleset, license }, or null.
  const originOf = (gameId, key) => { contentOf(gameId); const u = used.get(gameId); return (u && u.origins.get(key)) || null; };
  // Which versions a game uses, for its backup: { releases: [{ releaseId, digest, source, version }], choose }. null while they are not known.
  const usesOf = gameId => { contentOf(gameId); const u = used.get(gameId); return u ? { releases: u.releases, choose: u.choose } : null; };
  // The same from a backup, checked, since it is a file. Throws an Error that says what is wrong.
  function readUses(v) {
    const text = (s, max) => typeof s === "string" && s.length > 0 && s.length <= max, release = id => /^rel_[0-9a-f]{32}$/.test(id), record = o => !!o && typeof o === "object" && !Array.isArray(o);
    if (!record(v) || !Array.isArray(v.releases) || v.releases.length > 100 || !record(v.choose) || Object.keys(v.choose).length > 2000
      || !v.releases.every(r => record(r) && release(r.releaseId) && /^sha256:[0-9a-f]{64}$/.test(r.digest) && record(r.source) && text(r.source.id, 100) && text(r.source.author, 200) && text(r.version, 100))
      || !Object.entries(v.choose).every(([k, id]) => Contract.parseKey(k) && release(id))) throw new Error("its collections cannot be read");
    return v;
  }
  const keysIn = groups => Object.entries(groups).flatMap(([namespace, list]) => list.map(e => ({ key: namespace + ":" + e.kind + ":" + e.id, name: e.name })));

  // Every collection this DM keeps, others share or the game uses, with its versions, the newest first. inGame: the version the game uses.
  // mine: this DM keeps it, and nobody else changes it; keeper is the name of whoever does.
  const sources = told(async (repo, { ruleset, gameId, who = KEEPER }) => {
    const used = new Map((await usedBy(gameId)).releases.map(r => [r.sourceKey, r.releaseId]));
    return (await collections(repo, { ruleset, gameId, who, shared: true })).filter(c => !own(c)).map(({ keeper, ...c }) => ({ ...c, mine: keeper === who, ...(keeper === who ? {} : { keeper: keeperName(keeper) }), inGame: used.get(c.sourceKey) || null }));
  });
  // A release and the homebrew it needs, what is needed first: [{ releaseId, pack, digest, shareable, needs }].
  async function withHomebrew(id, who, got = new Map()) {
    if (got.has(id)) return got;
    const r = await repo.readRelease(id, { principal: who }), whole = r && r.type === "homebrew" && await repo.exportRelease(id, { principal: who });
    if (!whole) refuse(404, "NOT_FOUND", "There is no such collection here any more. Open the list again.");
    const needs = [];
    for (const d of r.dependencies) if (d.releaseId) {
      const app = own({ sourceId: d.source }); if (!app) await withHomebrew(d.releaseId, who, got);
      const { version, digest } = await repo.readRelease(d.releaseId, { principal: who }); needs.push({ source: d.source, version, digest, withApp: app });
    }
    return got.set(id, { releaseId: id, pack: whole.pack, digest: whole.digest, shareable: whole.shareable, needs });
  }
  const nameOf = c => c.pack.source.id + " " + c.pack.packVersion;
  const heldBy = all => { const no = [...all.values()].find(c => !c.shareable); return no ? `${nameOf(no)} does not say that it may be passed on. Whoever made it says so in the file's license.` : null; };
  // Every installed version of this DM's own, and whether it may be passed on: only when its license and those of all it needs say so.
  const outgoing = told(async (repo, { ruleset, who = KEEPER }) => {
    const out = [];
    for (const c of (await collections(repo, { ruleset, who })).filter(c => !own(c))) for (const { releaseId } of c.releases) {
      const all = await withHomebrew(releaseId, who), { pack, needs } = all.get(releaseId);
      out.push({ releaseId, id: pack.source.id, author: pack.source.author || NO_AUTHOR, version: pack.packVersion, entries: pack.entries.length, dmOnly: pack.entries.filter(e => e.dmOnly).length, needs: needs.filter(d => !d.withApp).map(d => d.source + " " + d.version), held: heldBy(all) });
    }
    return out;
  });
  // These versions with all the homebrew they need, for engine/homebrew-bundle.js.
  const packed = told(async (repo, ids, who = KEEPER) => {
    const all = new Map(); for (const id of ids) await withHomebrew(id, who, all);
    const held = heldBy(all); if (held) refuse(409, "NOT_SHAREABLE", held);
    return [...all.values()];
  });
  const view = (gameId, { releases, bindings }) => ({ game: gameId, releases, entries: bindings.length, tag: `"${sha(JSON.stringify([gameId, releases.map(r => r.releaseId), bindings])).slice(0, 32)}"` });
  const game = told(async (repo, gameId) => view(gameId, await usedBy(gameId)));


  // The versions a game uses, in place of those it had; an empty list takes them all out, and what is taken out stays switched off. match: the tag of what the asker saw. choose:
  // { "<key>": releaseId } for a key two collections have. wornBy(key): the names of the heroes who have that entry; when one would lose it, it is
  // refused unless evenIfUsed is true.
  const use = alone(told(async (repo, { gameId, releases, choose = {}, evenIfUsed = false }, match, key, wornBy = () => [], who = KEEPER) => {
    if (!keyOk(key)) refuse(400, "KEY_REQUIRED", "Send an Idempotency-Key of 8 to 100 letters, digits or . : _ -");
    if (typeof match !== "string" || !match) refuse(428, "REVISION_REQUIRED", "Send the ETag of the game's collections as If-Match.");
    const text = v => typeof v === "string" && /^rel_[0-9a-f]{32}$/.test(v);
    if (!Array.isArray(releases) || releases.length > 100 || !releases.every(text) || !choose || typeof choose !== "object" || Array.isArray(choose) || Object.keys(choose).length > 2000 || !Object.entries(choose).every(([k, v]) => Contract.parseKey(k) && text(v)))
      refuse(400, "BAD_REQUEST", "Send { releases: [ids], choose: { key: id } }.");
    const there = await usedBy(gameId), now = view(gameId, there), means = new Map(there.bindings.map(b => [b.key, b.releaseId]));
    const same = JSON.stringify(there.releases.map(r => r.releaseId).sort()) === JSON.stringify([...releases].sort()) && Object.entries(choose).every(([k, v]) => means.get(k) === v);
    // (a repeated request finds its own change there)
    if (match !== now.tag && !same) refuse(412, "REVISION_CHANGED", "The game's collections were changed meanwhile. Read them again first.");
    if (!evenIfUsed && !same) {
      const kept = new Set();
      for (const id of releases) for (const { key } of (await repo.readRelease(id, { principal: who, gameId, shared: true }) || { definitions: [] }).definitions) kept.add(key);
      const lost = keysIn(await load(gameId)).filter(e => !kept.has(e.key)).map(e => ({ ...e, heroes: wornBy(e.key) })).filter(e => e.heroes.length);
      if (lost.length) refuse(409, "IN_USE", "Heroes of this game have entries it would no longer have. Take them off first, or send evenIfUsed.", { detail: lost });
    }
    const epoch = await known(gameId);
    const done = await repo.setGameReleases({ gameId, epoch, principal: who, shared: true, takeOut: true, releases: await withNeeded(releases, gameId, who), choose, request: requestOf("use", key + " " + match) });
    if (done.status === "refused") refuse(422, "USE_REFUSED", "The game cannot use these collections together.", { detail: done.findings });
    await load(gameId);
    return view(gameId, await usedBy(gameId));
  }));

  // A copied game uses what the game it was copied from uses, and has switched off what that one has.
  const copy = alone(told(async (repo, from, to) => {
    const { releases, bindings } = await usedBy(from); if (!releases.length && !(await repo.readGameContent(from)).off.length) return;
    const epoch = await known(to);
    const done = await repo.setGameReleases({ gameId: to, epoch, principal: KEEPER, from, releases: await withNeeded(releases.map(r => r.releaseId), to, KEEPER, from), choose: Object.fromEntries(bindings.map(b => [b.key, b.releaseId])), request: requestOf("copy", from + " " + to) });
    if (done.status === "refused") refuse(422, "USE_REFUSED", "The copy could not be given the same collections.", { detail: done.findings });
    await load(to);
  }));

  // A restored game uses the versions it used when the backup was made (readUses), and what is installed since, unless it is switched off. They are found again by what is in them, so also in the
  // database of another installation that has the same collections. What is not there for this DM is left out and named: { changed, warnings }.
  const restore = alone(told(async (repo, gameId, { releases, choose }, who = KEEPER) => {
    const all = await collections(repo, { ruleset: Rulesets.DEFAULT, gameId, who, shared: true }), now = await usedBy(gameId), to = new Map(), warnings = [];
    for (const r of releases) {
      const same = all.flatMap(c => c.releases.map(x => ({ c, x }))).filter(({ c, x }) => x.digest === r.digest && c.sourceId === r.source.id && c.creator === r.source.author);
      const at = same.find(({ x }) => x.releaseId === r.releaseId) || same[0];
      if (at) to.set(r.releaseId, at.x.releaseId); else warnings.push(`The collection ${r.source.id} ${r.version} by ${r.source.author} is not installed here, or its keeper does not share it, so the game does not use it`);
    }
    const wanted = [...to.values()], chosen = Object.fromEntries(Object.entries(choose).filter(([, id]) => to.has(id)).map(([k, id]) => [k, to.get(id)])), means = new Map(now.bindings.map(b => [b.key, b.releaseId]));
    if (JSON.stringify(now.releases.map(r => r.releaseId).sort()) === JSON.stringify([...wanted].sort()) && Object.entries(chosen).every(([k, id]) => means.get(k) === id)) return { changed: false, warnings };
    const epoch = await known(gameId);
    const done = await repo.setGameReleases({ gameId, epoch, principal: who, shared: true, releases: await withNeeded(wanted, gameId, who), choose: chosen, request: requestOf("restore", crypto.randomUUID()) });
    if (done.status === "refused") return { changed: false, warnings: [...warnings, "The game keeps the collections it uses now, since those of the backup do not work together: " + done.findings.map(f => f.message).slice(0, 3).join(" ")] };
    await load(gameId);
    return { changed: true, warnings };
  }));
  const putBack = async (gameId, ...a) => { const done = await restore(gameId, ...a); if (await alone(filled)(gameId)) await load(gameId); return done; };

  // ---------- browsing by creator (read only) ----------
  // Every installed collection this DM sees, by who made it, with the names of what is in the version the game uses, else the newest.
  const browse = told(async (repo, { ruleset, gameId, who = KEEPER }) => {
    const inGame = new Map((await usedBy(gameId)).releases.map(r => [r.sourceKey, r.releaseId])), creators = new Map();
    for (const c of (await collections(repo, { ruleset, gameId, who, shared: true })).filter(c => !own(c))) {
      const release = c.releases.find(r => r.releaseId === inGame.get(c.sourceKey)) || c.releases[0];
      const { definitions } = await repo.readRelease(release.releaseId, { principal: who, gameId, shared: true });
      const creator = creators.get(c.creator) || creators.set(c.creator, { creator: c.creator, links: [], collections: [] }).get(c.creator);
      if (c.url && !creator.links.includes(c.url)) creator.links.push(c.url);
      creator.collections.push({ id: c.sourceId, version: release.version, release: release.releaseId, inGame: inGame.has(c.sourceKey), entries: definitions.map(({ key, kind, name, dmOnly }) => ({ key, kind, name, dmOnly })).sort((a, b) => a.name.localeCompare(b.name)) });
    }
    return [...creators.values()].sort((a, b) => a.creator.localeCompare(b.creator));
  });
  // One entry's card: { key, kind, name, creator, collection, version, dmOnly, option?, page? }. option: as the rules lists have it (for a
  // kind that has a place there); page: a monster's stat block, or the words of anything else, in Markdown.
  const card = told(async (repo, { release, key, gameId, who = KEEPER }) => {
    const whole = /^rel_[0-9a-f]{32}$/.test(release) && await repo.readRelease(release, { principal: who, gameId, shared: true });
    const e = whole && whole.definitions.some(d => d.key === key) && await repo.exportRelease(release, { principal: who, playedIn: gameId });
    const at = e && Contract.parseKey(key), entry = e && e.pack.entries.find(x => x.kind === at.kind && x.id === at.id);
    if (!entry) refuse(404, "NOT_FOUND", "There is no such entry here any more. Open the list again.");
    const out = { key, kind: entry.kind, name: entry.name, creator: whole.creator, collection: whole.sourceId, version: e.pack.packVersion, dmOnly: !!entry.dmOnly };
    const option = Kinds.optionOf(entry), monster = entry.kind === "monster" && Kinds.creatureOf(entry);
    if (option) out.option = { ...option, collection: { id: whole.sourceId, author: whole.creator, version: e.pack.packVersion } };
    else out.page = monster && monster.note || String(entry.data.text || "");
    if (entry.kind === "monster" && entry.data.source?.attribution) out.credit = entry.data.source.attribution;
    return out;
  });

  const close = async () => { await stocked; if (storage) await storage.close(); };
  return { context, install, share, sources, browse, card, outgoing, packed, game, use, copy, join, contentOf, effectsOf, creaturesOf, peopleOf, conditionsOf, originOf, usesOf, readUses, putBack, read, close, opened: started };
}

module.exports = { create, freeMonsters, readMonsters, LibraryError };
