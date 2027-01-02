"use strict";
// The library of the builders (docs/builder-library.md): what somebody makes with a builder is kept here, apart from every game and
// campaign, until it is changed, saved as a file, or added to a campaign or a game as a copy. This has the rules; the records
// themselves are in the store it is given, and each kind (a monster, a spell) brings its own check. No files, no SQL, no HTTP.
//
// Whose a thing is: owner, the server's own word for a DM; without one it is the DM of this server's ("dm"). Everybody who asks is named with
// who. Another DM sees a thing only once its owner has shared it, uses it, and makes a copy of their own to change; they never change, share
// or delete it, and its owner's notes are not told (docs/shared-homebrew.md).
//
// A record is { kind, id, name, owner?, shared?, dmOnly?, data, own?, origin?, rev, createdAt, updatedAt }: data is the data of one entry of a homebrew file, and
// id can be that entry's id. own is what its maker keeps with it and what never goes in a file (notes, for one). own.shelf is the name its
// maker files it under on the Homebrew Builder's page (a creator, or a collection of their own): the maker's alone, in no file and in no game.
//
//   store   list({ kinds, withData })            the records by name, without data and own unless they are asked for
//           get({ kind, id })                    one, whole, or null
//           put([record])                        all of them or none, and answers them. rev: the one each was read with, 0 for a new
//                                                one; fails with the code REVISION_CONFLICT when another one is stored
//           remove({ kind, id, rev })            true, or false when there is none; the same failure
//           added({ operationId })               what was added under this name, or null
//           add({ operationId, kind, id, name, target, copy, waiting })   notes it; target: { type: "game" | "campaign", id }; copy: the
//                                                record as it was then
//           waiting({ gameId })                  what still waits for that game, oldest first
//           arrived({ operationId })             it waits no longer
//   kinds   { monster: { check({ id, name, dmOnly, data }) } }: { name, data, findings }, data null when it cannot be kept.
//           credited(data, name), where there is one: the data with the name of the DM whose it is, unless it names somebody
const crypto = require("node:crypto"), { isDeepStrictEqual } = require("node:util");

class BuilderError extends Error {
  constructor(status, code, message, findings) { super(message); this.name = "BuilderError"; this.status = status; this.code = code; if (findings) this.findings = findings; }
}
const no = (status, code, message, findings) => { throw new BuilderError(status, code, message, findings); };
const record = v => v !== null && typeof v === "object" && !Array.isArray(v);
const line = (v, max) => String(v ?? "").replace(/[\u0000-\u001f\u007f]+/g, " ").trim().slice(0, max);
const ID = /^[a-z0-9][a-z0-9-]{0,63}$/, OPERATION = /^[A-Za-z0-9][A-Za-z0-9._-]{7,79}$/;
// an id a homebrew file can use as it is: the first name and six characters by chance. A rename does not change it.
const SIX = "abcdefghjkmnpqrstuvwxyz23456789";
const idFor = name => (line(name, 120).normalize("NFKD").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+/, "").slice(0, 53).replace(/-+$/, "") || "thing") + "-" + Array.from({ length: 6 }, () => SIX[crypto.randomInt(SIX.length)]).join("");
const LIMITS = Object.freeze({ each: 5000, atOnce: 500, bytes: 512 * 1024 }), SHELF = 60;
const CHANGED = "This was changed on another screen since you opened it. Nothing was saved: open it again to see what it is now, or save yours as a copy.";

const OWNER = "dm", ownerOf = r => r.owner || OWNER;

function create({ store, kinds, newId = idFor, nameOf = () => "Another DM" }) {
  const kindOf = kind => (typeof kind === "string" && Object.hasOwn(kinds, kind) ? kinds[kind] : no(404, "UNKNOWN_KIND", "The builders make no such thing."));
  // Another DM's thing always says whose it is, so that a copy of it in a game or a file does too.
  const originFor = (r, who) => (ownerOf(r) === who || (r.origin && r.origin.author) ? r.origin : { source: "shared on this server", ...r.origin, author: nameOf(ownerOf(r)) });
  // as who is told of it; keeper: the name of the DM whose it is, when that is somebody else
  const head = (r, who) => { const { kind, id, name, dmOnly, shared, rev, createdAt, updatedAt } = r, origin = originFor(r, who); return { kind, id, name, ...(dmOnly ? { dmOnly: true } : {}), ...(shared ? { shared: true } : {}), ...(ownerOf(r) === who ? {} : { keeper: nameOf(ownerOf(r)) }), rev, createdAt, updatedAt, ...(origin ? { origin } : {}) }; };
  const ownFor = (r, who) => (r.own && ownerOf(r) !== who ? (r.own.role ? { role: r.own.role } : undefined) : r.own);
  // a kind that keeps its credit in its data (credited) has it there too, so that it goes along into a game
  const dataFor = (r, who) => (ownerOf(r) !== who && kinds[r.kind].credited ? kinds[r.kind].credited(r.data, nameOf(ownerOf(r))) : r.data);
  const whole = (r, who) => ({ ...head(r, who), data: dataFor(r, who), ...(ownFor(r, who) ? { own: ownFor(r, who) } : {}) });
  const seenBy = who => r => ownerOf(r) === who || r.shared === true;

  // what is asked to be kept, checked: { record, findings }
  function checked(kind, { id, name, dmOnly, data, own, origin }) {
    const r = kindOf(kind).check({ id, name: line(name, 120), ...(dmOnly === true ? { dmOnly: true } : {}), data }), error = r.findings.find(f => f.severity === "error");
    if (!r.data || !line(r.name, 120)) no(400, "NOT_USABLE", error ? error.message : "This cannot be kept as it is.", r.findings);
    const out = { kind, id, name: line(r.name, 120), ...(dmOnly === true ? { dmOnly: true } : {}), data: r.data, ...(ownOf(own) ? { own: ownOf(own) } : {}), ...(origin ? { origin } : {}) };
    if (Buffer.byteLength(JSON.stringify(out)) > LIMITS.bytes) no(413, "TOO_LARGE", "This is too large to keep.");
    return { record: out, findings: r.findings };
  }
  // the maker's own notes and the part it plays: plain text
  function ownOf(v) {
    if (!record(v)) return undefined;
    const notes = typeof v.notes === "string" ? v.notes.replace(/\r\n?/g, "\n").replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, "").trim().slice(0, 20000) : "", role = line(v.role, 20), shelf = line(v.shelf, SHELF);
    return notes || role || shelf ? { ...(role ? { role } : {}), ...(notes ? { notes } : {}), ...(shelf ? { shelf } : {}) } : undefined;
  }
  // where a thing comes from, as its file said: words only
  function originOf(v) {
    if (!record(v)) return undefined;
    const out = {}; for (const k of ["source", "author", "license", "url", "redistribution", "attribution"]) if (typeof v[k] === "string" && line(v[k], 2000)) out[k] = line(v[k], k === "attribution" ? 2000 : k === "url" ? 500 : 200);
    return Object.keys(out).length ? out : undefined;
  }
  async function put(list) {
    try { return await store.put(list); }
    catch (e) { if (e.code === "REVISION_CONFLICT") no(409, "CHANGED_MEANWHILE", CHANGED); throw e; }
  }
  const revision = rev => (Number.isSafeInteger(rev) && rev > 0 ? rev : no(400, "REVISION_NEEDED", "Say which version was opened (rev)."));
  // What somebody else keeps for themselves answers like something that is not there.
  async function found(kind, id, who) {
    kindOf(kind); const r = typeof id === "string" && ID.test(id) ? await store.get({ kind, id }) : null;
    return r && seenBy(who)(r) ? r : no(404, "NOT_FOUND", "This is not in the library any more.");
  }
  async function owned(kind, id, who) {
    const r = await found(kind, id, who);
    return ownerOf(r) === who ? r : no(403, "NOT_YOURS", r.name + " is " + nameOf(ownerOf(r)) + "'s. You can use it, or make a copy of your own and change that.");
  }

  // filed: each of the asker's own also says the name it is filed under (shelf), when it has one
  async function list({ kinds: wanted = [], withData = false, filed = false, who = OWNER } = {}) {
    const of = wanted.length ? [...new Set(wanted)] : Object.keys(kinds); of.forEach(kindOf);
    const told = r => (withData === true ? whole(r, who) : { ...head(r, who), ...(filed === true && ownerOf(r) === who && r.own && r.own.shelf ? { shelf: r.own.shelf } : {}) });
    return (await store.list({ kinds: of, withData: withData === true || filed === true })).filter(seenBy(who)).map(told);
  }
  const get = async (kind, id, who = OWNER) => whole(await found(kind, id, who), who);
  // how many of each of these kinds there are, whoever keeps them: for asking whether there is room
  async function count(of) { const out = Object.fromEntries(of.map(k => [k, 0])); for (const r of await store.list({ kinds: of })) out[r.kind]++; return out; }
  // Several new ones at once, all or none: [{ kind, name, dmOnly?, data, own?, origin? }] -> the records, each with its findings.
  // withIds: the server chose their ids itself (idFor), since they refer to each other.
  async function make(things, { withIds = false, who = OWNER } = {}) {
    if (!Array.isArray(things) || !things.length || things.length > LIMITS.atOnce) no(400, "BAD_REQUEST", "Give 1 to " + LIMITS.atOnce + " things to keep.");
    const ready = things.map(t => (record(t) ? checked(t.kind, { ...t, id: withIds ? t.id : newId(t.name), origin: originOf(t.origin) }) : no(400, "BAD_REQUEST", "Give the things to keep as a list.")));
    for (const kind of new Set(ready.map(r => r.record.kind)))
      if ((await store.list({ kinds: [kind] })).length + ready.filter(r => r.record.kind === kind).length > LIMITS.each) no(507, "LIBRARY_FULL", "The library holds up to " + LIMITS.each + " of these. Delete some first.");
    return (await put(ready.map(r => ({ ...r.record, ...(who === OWNER ? {} : { owner: who }), rev: 0 })))).map((r, i) => ({ ...whole(r, who), findings: ready[i].findings }));
  }
  // Which of these things, as make takes them with their ids, the asker keeps already, word for word: { fresh, there }. there are the kept ones.
  // Only the asker's own count, and one that was changed since is not the same. refs(kind, data): the "kind:id" it points at; rekey(kind,
  // data, ids) as for copy. What is fresh points at the kept ones. Nothing in things may hold itself.
  async function sift(things, { who = OWNER, refs = () => [], rekey = (k, data) => data } = {}) {
    const plain = v => JSON.parse(JSON.stringify(v)), at = t => t.kind + ":" + t.id, all = new Map(things.map(t => [at(t), t])), ids = new Map(), done = new Map(), mine = new Map();
    for (const r of await store.list({ kinds: [...new Set(things.map(t => t.kind))], withData: true })) if (ownerOf(r) === who) { const k = r.kind + ":" + r.name; mine.set(k, [...(mine.get(k) || []), r]); }
    const look = t => {
      if (done.has(at(t))) return;
      done.set(at(t), null); for (const need of refs(t.kind, t.data)) if (all.has(need)) look(all.get(need));
      const c = checked(t.kind, { ...t, data: rekey(t.kind, t.data, ids), origin: undefined }).record;
      const same = (mine.get(c.kind + ":" + c.name) || []).find(r => !!r.dmOnly === !!c.dmOnly && isDeepStrictEqual(plain(r.data), plain(c.data)));
      if (same) { ids.set(at(t), same.id); done.set(at(t), same); }
    };
    things.forEach(look);
    return { fresh: things.filter(t => !done.get(at(t))).map(t => ({ ...t, data: rekey(t.kind, t.data, ids) })), there: [...new Set(things.map(t => done.get(at(t))).filter(Boolean))].map(r => head(r, who)) };
  }
  // Saves a changed one. rev: the version that was opened. What is not given stays as it is, so a name alone is a rename.
  async function save({ kind, id, rev, ...change }, who = OWNER) {
    const old = await owned(kind, id, who); revision(rev);
    if (change.name !== undefined && !line(change.name, 120)) no(400, "NAME_NEEDED", "Give it a name.");
    const given = Object.fromEntries(["name", "dmOnly", "data", "own"].filter(k => change[k] !== undefined).map(k => [k, change[k]]));
    if (record(given.own)) given.own = { ...old.own, ...given.own }; // what is not named stays: the notes of a thing that is filed elsewhere, the shelf of one whose notes change
    const c = checked(kind, { ...old, ...given, id });
    return { ...whole((await put([{ ...c.record, ...marks(old), rev }]))[0], who), findings: c.findings };
  }
  const marks = r => ({ ...(r.owner ? { owner: r.owner } : {}), ...(r.shared ? { shared: true } : {}) });
  // Lets the other DMs see and use things, or no longer: all of them or none. needs(things) finds what they cannot do without. When that is
  // private it is refused with its names, unless withNeeded says that it is to be shared too. Copies that were made of a thing stay.
  // Taking a thing back that a shared one of the same DM cannot do without (neededBy(things) finds those) is refused with their names,
  // unless they are taken back with it or anyway says so: the other DMs could no longer use them.
  async function share(things, shared, { who = OWNER, needs = async () => [], withNeeded = false, neededBy = async () => [], anyway = false } = {}) {
    if (typeof shared !== "boolean" || !Array.isArray(things) || !things.length || things.length > LIMITS.atOnce || !things.every(record)) no(400, "BAD_REQUEST", "Say what to share: { things: [{ kind, id }], shared: true or false }.");
    const at = r => r.kind + "/" + r.id, all = new Map(); for (const t of things) { const r = await owned(t.kind, t.id, who); all.set(at(r), r); }
    if (shared) {
      const closed = []; for (const t of await needs([...all.values()].map(r => whole(r, who)))) if (!all.has(at(t))) { const r = await found(t.kind, t.id, who); if (!r.shared) closed.push(r); }
      if (closed.length && !withNeeded) no(409, "NEEDS_SHARED", "This needs " + closed.slice(0, 5).map(r => r.name).join(", ") + (closed.length > 5 ? " and " + (closed.length - 5) + " more" : "") + ", which other DMs cannot see yet.");
      for (const r of closed) all.set(at(r), r);
    } else if (!anyway) {
      const left = (await neededBy([...all.values()].filter(r => r.shared).map(r => whole(r, who)))).filter(u => !all.has(at(u)));
      if (left.length) no(409, "STILL_NEEDED", left.slice(0, 5).map(u => u.name).join(", ") + (left.length > 5 ? " and " + (left.length - 5) + " more" : "") + (left.length === 1 ? " needs" : " need") + " this and " + (left.length === 1 ? "stays" : "stay") + " shared: the other DMs could no longer use " + (left.length === 1 ? "it" : "them") + ".");
    }
    const change = [...all.values()].filter(r => !!r.shared !== shared);
    if (change.length) await put(change.map(({ shared: was, createdAt, updatedAt, ...r }) => ({ ...r, ...(shared ? { shared: true } : {}) })));
    return { shared, things: [...all.values()].map(({ kind, id, name }) => ({ kind, id, name })) };
  }
  // A copy is the asker's own and private. What it cannot do without and somebody else keeps is copied with it (parts(thing): those things;
  // rekey(kind, data, ids): the data pointing at the copies, ids being "kind:id" -> the new id), so that the copy neither changes with its
  // keeper's things nor stops working when they are no longer shared. What the asker cannot see is never among them: parts refuses then.
  async function copy(kind, id, who = OWNER, { parts = async () => [], rekey = (k, data) => data } = {}) {
    const old = await found(kind, id, who), all = [old];
    for (const p of await parts(whole(old, who))) { const r = await found(p.kind, p.id, who); if (ownerOf(r) !== who) all.push(r); }
    const taken = new Map(), ids = new Map(all.map(r => [r.kind + ":" + r.id, newId(r.name)])), ready = [];
    for (const r of all) {
      if (!taken.has(r.kind)) taken.set(r.kind, new Set((await store.list({ kinds: [r.kind] })).filter(seenBy(who)).map(x => x.name.toLowerCase())));
      const names = taken.get(r.kind), base = r.name.replace(/ copy( \d+)?$/i, "").slice(0, 50).trim() + " copy"; let name = base;
      for (let n = 2; names.has(name.toLowerCase()); n++) name = base + " " + n;
      names.add(name.toLowerCase());
      ready.push({ ...r, id: ids.get(r.kind + ":" + r.id), data: all.length > 1 ? rekey(r.kind, dataFor(r, who), ids) : dataFor(r, who), own: ownFor(r, who), origin: originFor(r, who), name });
    }
    return (await make(ready, { who, withIds: all.length > 1 }))[0];
  }
  async function remove(kind, id, rev, who = OWNER) {
    const old = await owned(kind, id, who);
    try { await store.remove({ kind, id, rev: revision(rev) }); }
    catch (e) { if (e.code === "REVISION_CONFLICT") no(409, "CHANGED_MEANWHILE", CHANGED); throw e; }
    return head(old, who);
  }

  // Adds a copy to a campaign or a game. target: { type, id, name, place(copy), later, parts(copy) }: place puts the copy there and is not called
  // for a game that is not open (later), whose copy waits here with what parts(copy) answers, the things it cannot do without. The same operationId is done once, however often it is sent.
  const doing = new Map();
  function add(kind, id, operationId, target, who = OWNER) {
    if (typeof operationId !== "string" || !OPERATION.test(operationId)) no(400, "OPERATION_NEEDED", "Adding needs an operationId of 8 to 80 letters and digits.");
    const before = doing.get(operationId) || Promise.resolve();
    const now = before.catch(() => {}).then(() => addOnce(kind, id, operationId, target, who)).finally(() => { if (doing.get(operationId) === now) doing.delete(operationId); });
    doing.set(operationId, now); return now;
  }
  async function addOnce(kind, id, operationId, target, who) {
    kindOf(kind);
    const say = (r, repeated) => ({ status: r.waiting ? "waiting" : "added", name: r.name, target: { ...r.target }, ...(repeated ? { repeated: true } : {}) });
    const had = await store.added({ operationId });
    if (had) {
      if (had.kind !== kind || had.id !== id || had.target.type !== target.type || had.target.id !== target.id) no(409, "OPERATION_REUSED", "This operationId was used for something else.");
      return say(had, true);
    }
    const r = await found(kind, id, who), told = whole(r, who), copyOf = { operationId, ...told };
    if (!target.later) await target.place(copyOf);
    // what it cannot do without waits with it, so that it arrives whole whatever becomes of those in the library meanwhile
    const parts = target.later && target.parts ? await target.parts(told) : [];
    const noted = { operationId, kind, id, name: r.name, copy: { ...told, ...(parts.length ? { parts } : {}), ...(who === OWNER ? {} : { asker: who }) }, target: { type: target.type, id: target.id }, waiting: !!target.later };
    await store.add(noted);
    return say(noted, false);
  }
  // What waits for a game that has just been opened. place(copy, who), who being the DM who added it, must do nothing when it did it before: the note that it arrived may
  // have been lost. One that cannot be placed stays waiting, and failed is told.
  async function deliver(gameId, place, failed = () => {}) {
    const done = [];
    for (const w of await store.waiting({ gameId })) {
      try { const { asker = OWNER, ...copyOf } = w.copy; await place({ operationId: w.operationId, ...copyOf }, asker); await store.arrived({ operationId: w.operationId }); done.push(w.name); }
      catch (e) { failed(w, e); }
    }
    return done;
  }
  return Object.freeze({ list, get, count, share, sift, create: make, put: save, copy, remove, add, deliver, kinds: Object.keys(kinds) });
}

// A store in memory, for tests and for trying the pages out: it keeps nothing.
function memoryStore({ now = () => new Date().toISOString() } = {}) {
  const things = new Map(), adds = new Map(), clone = v => (v === undefined ? undefined : JSON.parse(JSON.stringify(v))), at = (kind, id) => kind + "/" + id;
  const conflict = () => Object.assign(new Error("Another version is stored."), { code: "REVISION_CONFLICT" });
  return {
    list: async ({ kinds, withData }) => [...things.values()].filter(r => kinds.includes(r.kind)).map(({ data, own, ...r }) => clone(withData ? { ...r, data, own } : r)).sort((a, b) => a.name.localeCompare(b.name) || (a.id < b.id ? -1 : 1)),
    get: async ({ kind, id }) => clone(things.get(at(kind, id))) || null,
    put: async list => {
      for (const r of list) { const old = things.get(at(r.kind, r.id)); if ((old ? old.rev : 0) !== r.rev) throw conflict(); }
      return list.map(r => { const old = things.get(at(r.kind, r.id)), next = clone({ ...r, rev: r.rev + 1, createdAt: old ? old.createdAt : now(), updatedAt: now() }); things.set(at(r.kind, r.id), next); return clone(next); });
    },
    remove: async ({ kind, id, rev }) => { const old = things.get(at(kind, id)); if (!old) return false; if (old.rev !== rev) throw conflict(); return things.delete(at(kind, id)); },
    added: async ({ operationId }) => clone(adds.get(operationId)) || null,
    add: async r => { adds.set(r.operationId, clone(r)); },
    waiting: async ({ gameId }) => [...adds.values()].filter(r => r.waiting && r.target.type === "game" && r.target.id === gameId).map(clone),
    arrived: async ({ operationId }) => { adds.get(operationId).waiting = false; }
  };
}

module.exports = { create, memoryStore, BuilderError, LIMITS, SHELF, idFor, line };
