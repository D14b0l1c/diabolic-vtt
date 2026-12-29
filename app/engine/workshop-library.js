"use strict";
// The collections the Workshop has installed, and which of them each game uses (docs/workshop.md). They are kept in the server's database
// (docs/engineering/sqlite-foundation.md), which is loaded and made only when this is started: WORKSHOP_STORE=1. Installing changes no
// game, and giving a game a collection writes no saved game: the rules catalog lists its entries beside the others (contentOf).
const crypto = require("node:crypto");
const Contract = require("./content-contract.js");
const Kinds = require("./homebrew-kinds.js");
const Rulesets = require("./rulesets.js");
const { accepts } = require("./built-in-packs.js");

// Whoever is the DM of this server looks after what is installed. Players are never asked for here.
const KEEPER = "dm";
// The id of a server's first game, as in game-library.js: its files are the data folder itself.
const ROOT_GAME = "main";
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

// games(): the ids of the games there are, whose content is read at the start. changed(gameId): what a game uses is another now.
// shipped(): the collections that come with the application, as storage/built-in.js reads them; they are put in the database when it opens, so
// that a homebrew file can depend on them. The app plays them from its own files: they are in no list here, and a game gets those that
// its homebrew needs without anybody being asked. ownGames: false when open() gives the database the server plays from: its games are there already.
// stocking: a promise, when that database is stocked by the server itself (storage/shipped.js); its games then use the free rules and their campaign whatever a person gives them.
// layoutOf(gameId): "root" for the game that lives in the data folder itself, else "folder". open(): an open database. Replaced by tests.
function create({ dataDir, games = () => [], layoutOf = () => "folder", changed = () => {}, open = () => require("../storage/beside-files.js").store(dataDir), shipped = () => [], stocking = null, ownGames = true, warn = () => {} }) {
  let storage = null, repo = null, rows = null, last = Promise.resolve();
  const creatures = new Map(); // game id -> [monsters for the DM's list, by name]
  const people = new Map(); // game id -> [NPCs for the DM's list, by name], as npc.js personOf gives them
  const conditions = new Map(); // game id -> [conditions for the DM's list, by name]: { key, name, text, does, dmOnly }
  const effects = new Map(); // game id -> [effect definitions for the DM's list]
  const used = new Map(); // game id -> { releases, choose, origins }: which versions it uses, for its backup and its heroes
  const content = new Map(); // game id -> { "hb-...": [options] }
  const opening = open().then(s => { storage = s; repo = require("../storage/repositories/content.js").create(s); rows = require("../storage/repositories/games.js").create(s); }).catch(e => { warn("The Workshop's database could not be opened: " + e.message); return e; });
  const started = opening.then(async () => { if (repo) for (const id of games()) await load(id); }).catch(e => warn("The Workshop's installed content could not be read: " + e.message));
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
  async function withNeeded(ids, gameId) {
    const more = new Map();
    if (stocking) for (const r of (await repo.readGameContent(gameId)).releases.filter(own)) more.set(r.sourceId, { releaseId: r.releaseId, revision: (await repo.readRelease(r.releaseId, { principal: KEEPER, gameId })).revision, version: r.version });
    for (const id of ids) for (const d of (await repo.readRelease(id, { principal: KEEPER }) || { dependencies: [] }).dependencies) if (own({ sourceId: d.source }) && d.required !== false && d.releaseId && more.get(d.source)?.releaseId !== d.releaseId && !(more.get(d.source)?.version && accepts(d.source, d.versions, more.get(d.source).version))) {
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
  async function collections(repo, { ruleset, gameId }) {
    const out = [];
    for (let offset = 0; ; offset += 100) { const some = await repo.listCollections({ ruleset, principal: KEEPER, gameId, limit: 100, offset }); out.push(...some); if (some.length < 100) return out; }
  }
  // A collection is known again by its id and its author: the same id from somebody else is another collection.
  const mine = (all, { id, author = NO_AUTHOR }) => all.find(c => c.type === "homebrew" && c.sourceId === id && c.creator === author);

  // What a checked pack is to be compared with: { installed, against, known, matched }. against: the newest release of its own collection. known: the
  // keys of the collections it needs, in a version it accepts.
  const context = told(async (repo, { source, ruleset, dependencies = [] }) => {
    const all = await collections(repo, { ruleset }), own = mine(all, source), newest = own && own.releases[0], known = [], matched = [];
    for (const d of dependencies) for (const c of all.filter(c => c.sourceId === d.source)) {
      const r = c.releases.find(r => accepts(d.source, d.versions, r.version)); if (!r) continue;
      matched.push(c.sourceId); known.push(...(await repo.readRelease(r.releaseId, { principal: KEEPER })).definitions.map(x => x.key));
    }
    return { installed: newest ? (await repo.exportRelease(newest.releaseId, { principal: KEEPER })).pack.entries : [], against: newest ? { sourceKey: own.sourceKey, releaseId: newest.releaseId, version: newest.version } : null, known, matched };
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
    const { releases, bindings } = await usedBy(gameId), from = new Map(bindings.map(b => [b.key, b.releaseId])), out = {}, put = [], monsters = [], somebody = [], blocks = new Map(), labels = [], uses = [], origins = new Map(), times = new Map();
    for (const { releaseId, digest } of releases) {
      const { pack } = await repo.exportRelease(releaseId, { principal: KEEPER }), namespace = Contract.namespaceOf(pack.source.id), collection = { id: pack.source.id, author: pack.source.author || NO_AUTHOR, version: pack.packVersion };
      const origin = Object.freeze({ releaseId, digest, source: { id: pack.source.id, author: collection.author }, version: pack.packVersion, ruleset: pack.ruleset, license: pack.license });
      uses.push({ releaseId, digest, source: origin.source, version: origin.version });
      for (const e of pack.entries) {
        const key = Contract.formatKey({ namespace, kind: e.kind, id: e.id }); times.set(key, (times.get(key) || 0) + 1); if (from.get(key) === releaseId) origins.set(key, origin); if (from.get(key) !== releaseId) continue;
        if (e.kind === "effect") put.push(Kinds.presetOf(e, key));
        if (e.kind === "condition") labels.push({ key, ...Kinds.conditionOf(e), collection });
        if (e.kind === "npc") somebody.push([e, key, collection]);
        if (e.kind === "monster") blocks.set(key, { ...e.data, name: e.name });
        if (e.kind === "monster") { const made = Kinds.creatureOf(e); if (made) monsters.push({ ...made, collection }); }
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
  // Asked while the game runs, so it answers at once. A game that was not there at the start is read now, and changed() tells of it.
  function contentOf(gameId) {
    if (!content.has(gameId)) { content.set(gameId, {}); opening.then(() => repo && load(gameId)).catch(e => { content.delete(gameId); warn("The Workshop's installed content could not be read: " + e.message); }); }
    return content.get(gameId);
  }
  // Waits until what a game uses is read: before it is opened, when it was made after the start.
  const read = async gameId => { await opening; if (repo && !used.has(gameId)) await load(gameId).catch(e => warn("The Workshop's installed content could not be read: " + e.message)); };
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

  // Every installed collection with its versions, the newest first. inGame: the version the game uses.
  const sources = told(async (repo, { ruleset, gameId }) => {
    const used = new Map((await usedBy(gameId)).releases.map(r => [r.sourceKey, r.releaseId]));
    return (await collections(repo, { ruleset, gameId })).filter(c => !own(c)).map(c => ({ ...c, inGame: used.get(c.sourceKey) || null }));
  });
  // A release and the homebrew it needs, what is needed first: [{ releaseId, pack, digest, shareable, needs }].
  async function withHomebrew(id, got = new Map()) {
    if (got.has(id)) return got;
    const r = await repo.readRelease(id, { principal: KEEPER }), whole = r && r.type === "homebrew" && await repo.exportRelease(id, { principal: KEEPER });
    if (!whole) refuse(404, "NOT_FOUND", "There is no such collection here any more. Open the list again.");
    const needs = [];
    for (const d of r.dependencies) if (d.releaseId) {
      const app = own({ sourceId: d.source }); if (!app) await withHomebrew(d.releaseId, got);
      const { version, digest } = await repo.readRelease(d.releaseId, { principal: KEEPER }); needs.push({ source: d.source, version, digest, withApp: app });
    }
    return got.set(id, { releaseId: id, pack: whole.pack, digest: whole.digest, shareable: whole.shareable, needs });
  }
  const nameOf = c => c.pack.source.id + " " + c.pack.packVersion;
  const heldBy = all => { const no = [...all.values()].find(c => !c.shareable); return no ? `${nameOf(no)} does not say that it may be passed on. Whoever made it says so in the file's license.` : null; };
  // Every installed version, and whether it may be passed on: only when its license and those of all it needs say so.
  const outgoing = told(async (repo, { ruleset }) => {
    const out = [];
    for (const c of (await collections(repo, { ruleset })).filter(c => !own(c))) for (const { releaseId } of c.releases) {
      const all = await withHomebrew(releaseId), { pack, needs } = all.get(releaseId);
      out.push({ releaseId, id: pack.source.id, author: pack.source.author || NO_AUTHOR, version: pack.packVersion, entries: pack.entries.length, dmOnly: pack.entries.filter(e => e.dmOnly).length, needs: needs.filter(d => !d.withApp).map(d => d.source + " " + d.version), held: heldBy(all) });
    }
    return out;
  });
  // These versions with all the homebrew they need, for engine/homebrew-bundle.js.
  const packed = told(async (repo, ids) => {
    const all = new Map(); for (const id of ids) await withHomebrew(id, all);
    const held = heldBy(all); if (held) refuse(409, "NOT_SHAREABLE", held);
    return [...all.values()];
  });
  const view = (gameId, { releases, bindings }) => ({ game: gameId, releases, entries: bindings.length, tag: `"${sha(JSON.stringify([gameId, releases.map(r => r.releaseId), bindings])).slice(0, 32)}"` });
  const game = told(async (repo, gameId) => view(gameId, await usedBy(gameId)));


  // The versions a game uses, in place of those it had; an empty list takes them all out. match: the tag of what the asker saw. choose:
  // { "<key>": releaseId } for a key two collections have. wornBy(key): the names of the heroes who have that entry; when one would lose it, it is
  // refused unless evenIfUsed is true.
  const use = alone(told(async (repo, { gameId, releases, choose = {}, evenIfUsed = false }, match, key, wornBy = () => []) => {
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
      for (const id of releases) for (const { key } of (await repo.readRelease(id, { principal: KEEPER }) || { definitions: [] }).definitions) kept.add(key);
      const lost = keysIn(await load(gameId)).filter(e => !kept.has(e.key)).map(e => ({ ...e, heroes: wornBy(e.key) })).filter(e => e.heroes.length);
      if (lost.length) refuse(409, "IN_USE", "Heroes of this game have entries it would no longer have. Take them off first, or send evenIfUsed.", { detail: lost });
    }
    const epoch = await known(gameId);
    const done = await repo.setGameReleases({ gameId, epoch, principal: KEEPER, releases: await withNeeded(releases, gameId), choose, request: requestOf("use", key + " " + match) });
    if (done.status === "refused") refuse(422, "USE_REFUSED", "The game cannot use these collections together.", { detail: done.findings });
    await load(gameId);
    return view(gameId, await usedBy(gameId));
  }));

  // A copied game uses what the game it was copied from uses.
  const copy = alone(told(async (repo, from, to) => {
    const { releases, bindings } = await usedBy(from); if (!releases.length) return;
    const epoch = await known(to);
    const done = await repo.setGameReleases({ gameId: to, epoch, principal: KEEPER, releases: await withNeeded(releases.map(r => r.releaseId), to), choose: Object.fromEntries(bindings.map(b => [b.key, b.releaseId])), request: requestOf("copy", from + " " + to) });
    if (done.status === "refused") refuse(422, "USE_REFUSED", "The copy could not be given the same collections.", { detail: done.findings });
    await load(to);
  }));

  // A restored game uses the versions it used when the backup was made (readUses). They are found again by what is in them, so also in the
  // database of another installation that has the same collections. What is not there is left out and named: { changed, warnings }.
  const putBack = alone(told(async (repo, gameId, { releases, choose }) => {
    const all = await collections(repo, { ruleset: Rulesets.DEFAULT, gameId }), now = await usedBy(gameId), to = new Map(), warnings = [];
    for (const r of releases) {
      const same = all.flatMap(c => c.releases.map(x => ({ c, x }))).filter(({ c, x }) => x.digest === r.digest && c.sourceId === r.source.id && c.creator === r.source.author);
      const at = same.find(({ x }) => x.releaseId === r.releaseId) || same[0];
      if (at) to.set(r.releaseId, at.x.releaseId); else warnings.push(`The collection ${r.source.id} ${r.version} by ${r.source.author} is not installed here, so the game does not use it`);
    }
    const wanted = [...to.values()], chosen = Object.fromEntries(Object.entries(choose).filter(([, id]) => to.has(id)).map(([k, id]) => [k, to.get(id)])), means = new Map(now.bindings.map(b => [b.key, b.releaseId]));
    if (JSON.stringify(now.releases.map(r => r.releaseId).sort()) === JSON.stringify([...wanted].sort()) && Object.entries(chosen).every(([k, id]) => means.get(k) === id)) return { changed: false, warnings };
    const epoch = await known(gameId);
    const done = await repo.setGameReleases({ gameId, epoch, principal: KEEPER, releases: await withNeeded(wanted, gameId), choose: chosen, request: requestOf("restore", crypto.randomUUID()) });
    if (done.status === "refused") return { changed: false, warnings: [...warnings, "The game keeps the collections it uses now, since those of the backup do not work together: " + done.findings.map(f => f.message).slice(0, 3).join(" ")] };
    await load(gameId);
    return { changed: true, warnings };
  }));

  const close = async () => { await stocked; if (storage) await storage.close(); };
  return { context, install, sources, outgoing, packed, game, use, copy, contentOf, effectsOf, creaturesOf, peopleOf, conditionsOf, originOf, usesOf, readUses, putBack, read, close, opened: started };
}

module.exports = { create, freeMonsters, readMonsters, LibraryError };
