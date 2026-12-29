"use strict";
// What the server works on while it plays from the database: the games as they were last committed, and over them what the turn that
// is running has changed. It gives the same functions as today's files (storage/legacy/), which answer at once; nothing of it is saved,
// and nobody may be told of it, before take() gave the changes as one plan and settle() was told that the plan is committed. drop()
// forgets them. There is no SQL and no waiting here: play.js reads what is needed first, and storage/turns.js says when.
//
// Of every game its record and dates are here; the documents (live game, room setups, map names) only of those that were opened.
const { StorageError } = require("./contract.js");
const Documents = require("./compat/documents.js");
const Layout = require("./compat/layout.js");
const Rows = require("./game-rows.js");
const Rulesets = require("../engine/rulesets.js");
const { MAX_BYTES } = require("../engine/map-configuration.js");

const failure = (code, message) => Object.assign(new Error(message), { code });
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// games: [{ gameId, epoch, rev, record, joinCode, dmKeyHash, savedAt }]; active: { gameId, note }; heroes: [{ heroId, text, seen }]; tables: games are to be kept in tables;
// shipped(gameId): the releases of the application's own collections that a new game uses
function create({ games, active, heroes, tables = false, shipped = () => [] }) {
  const rows = new Map(games.map(g => [g.gameId, g])), docs = new Map(), library = new Map(heroes.map(h => [h.heroId, h]));
  let note = active.note, stamps = 0, change = null, after = [], undone = [];
  const fresh = () => ({ games: new Map(), removed: new Set(), note: undefined, heroes: new Map() });
  change = fresh();

  // ---------- the documents of a game ----------
  const document = (key, s) => ({ key, map: s.map ?? undefined, savedAt: s.savedAt, text: s.text, stamp: String(++stamps) });
  // Puts what was read from the database in its place. d: { text, setups: [{ key, map, savedAt, text }], names: [{ file, name }] }
  function put(gameId, d) { docs.set(gameId, { text: d.text, setups: new Map(d.setups.map(s => [s.key, document(s.key, s)])), names: d.names, custom: undefined }); }
  const isOpen = gameId => docs.has(gameId) || !rows.has(gameId);
  const nothing = { text: null, setups: new Map(), names: [], custom: undefined };
  function committed(gameId) {
    if (docs.has(gameId)) return docs.get(gameId);
    if (!rows.has(gameId)) return nothing;
    throw new StorageError("INTERNAL", "The documents of game " + gameId + " were not read before they were needed.");
  }
  // the changes of a game, made when the first one comes
  function edit(gameId) {
    if (!change.games.has(gameId)) change.games.set(gameId, { setups: new Map() });
    return change.games.get(gameId);
  }
  const edited = gameId => change.games.get(gameId);

  // ---------- the live game (storage/legacy/game-state.js) ----------
  const textOf = gameId => edited(gameId)?.text ?? committed(gameId).text;
  const states = {
    load(gameId) { const text = textOf(gameId); return text === null ? { found: "none" } : { found: "game", state: JSON.parse(text) }; },
    save(gameId, text) { if (text === committed(gameId).text) { if (edited(gameId)) delete edited(gameId).text; } else edit(gameId).text = text; },
    exists: gameId => edited(gameId)?.text !== undefined || (rows.get(gameId)?.savedAt ?? null) !== null,
    peek(gameId) { const text = textOf(gameId); return text === null ? null : JSON.parse(text); },
    copy(gameId, newId) { const text = textOf(gameId); if (text === null) return false; edit(newId).text = text; return true; },
    date(gameId) { const at = edited(gameId)?.text !== undefined ? Date.now() : rows.get(gameId)?.savedAt ?? null; return at === null ? null : new Date(at).toISOString(); }
  };
  // The rules entries of the table are looked up as rows of their own, and the live game owns them: told with each save of it.
  function custom(gameId, raw) {
    const text = JSON.stringify(raw ?? []);
    if (text !== committed(gameId).custom && edited(gameId)?.text !== undefined) edit(gameId).custom = text;
  }

  // The text of the running game. In tables the rest is worked out on the way and kept for rows_(), so that a large game is written once.
  let parted = null;
  function textFor(state) {
    if (!tables) return JSON.stringify(state);
    const parts = Rows.covered(state), rest = Rows.split(state, parts);
    parted = { state, parts, rest, text: Rows.textOf(state, rest) };
    return parted.text;
  }

  // So are its characters, fights and gear (game-rows.js), told in the same way. state: the live game the text was made from. Only what the
  // turn changed in them goes to the database.
  function rows_(gameId, state) {
    const e = edited(gameId);
    if (e?.text === undefined) return;
    try {
      const had = parted?.state === state && parted.text === e.text ? parted : null, parts = had?.parts ?? Rows.covered(state), rest = had?.rest ?? (tables ? Rows.split(state, parts) : null);
      if (rest && !had && Rows.textOf(state, rest) !== e.text) throw new Error("The text is that of another game."); // else that would be noticed only when the game is opened
      e.units = { of: e.text, by: Rows.units(state, parts), rest };
    } catch { delete e.units; }
    parted = null; // the database tries it with the text, and says when it cannot
  }
  // null when it is for the database to make them from the text: of a game that is new, a copy or not read here. With tables, { rows, rest },
  // each unit that changed proven to come back from its rows
  function rowsChanged(gameId, e) {
    if (e.units?.of !== e.text || !docs.has(gameId) || docs.get(gameId).text === null) return null;
    const was = docs.get(gameId);
    try {
      if (!was.units || (tables && !was.rest)) { const state = JSON.parse(was.text), parts = Rows.covered(state); was.units = Rows.units(state, parts); was.rest = tables ? Rows.split(state, parts) : undefined; }
      return { rows: Rows.changes(was.units, e.units.by, tables), ...(tables && { rest: Rows.restChanges(was.rest, e.units.rest) }) };
    } catch { return null; }
  }

  // ---------- the records (storage/legacy/game-records.js) ----------
  const partsOf = gameId => (change.removed.has(gameId) ? null : edited(gameId)?.record ?? (rows.has(gameId) ? rows.get(gameId) : null));
  const readRecord = parts => { const text = parts && Documents.joinRecord(parts); return text === null ? undefined : JSON.parse(text); };
  const records = {
    list: () => [...new Set([...rows.keys(), ...change.games.keys()])].filter(id => readRecord(partsOf(id)) !== undefined),
    load: gameId => readRecord(partsOf(gameId)),
    // The game and everything of it in the database; what it left in the saved heroes stays, as with files.
    remove(gameId) { change.games.delete(gameId); change.removed.add(gameId); },
    save(gameId, record) { if (!same(record, readRecord(partsOf(gameId)))) edit(gameId).record = Documents.splitRecord(record); },
    loadActive() { const text = change.note ?? note; return text === null ? undefined : JSON.parse(text); },
    saveActive(v) { change.note = JSON.stringify(v, null, 2) + "\n"; }
  };

  // ---------- room setups and map names (storage/legacy/room-setups.js) ----------
  const setupAt = (gameId, key) => { const e = edited(gameId); return e && e.setups.has(key) ? e.setups.get(key) : committed(gameId).setups.get(key) ?? null; };
  const setupOf = (gameId, map) => setupAt(gameId, Documents.setupKey(map));
  function read(s) {
    if (!s) return null;
    if (Buffer.byteLength(s.text) > MAX_BYTES) throw new Error("Configuration exceeds size limit");
    return s.text;
  }
  const keysOf = gameId => [...new Set([...committed(gameId).setups.keys(), ...(edited(gameId)?.setups.keys() ?? [])])].filter(k => setupAt(gameId, k)).sort();
  const setups = {
    prepare() {},
    load: (gameId, map) => read(setupOf(gameId, map)),
    save(gameId, map, text) { const key = Documents.setupKey(map); committed(gameId); edit(gameId).setups.set(key, document(key, { map, savedAt: Date.now(), text })); },
    remove(gameId, map) { if (!setupOf(gameId, map)) throw failure("ENOENT", "There is no room setup for " + map + "."); edit(gameId).setups.set(Documents.setupKey(map), null); },
    exists: (gameId, map) => !!setupOf(gameId, map),
    stamp: (gameId, map) => setupOf(gameId, map)?.stamp ?? "none",
    list: gameId => keysOf(gameId).map(key => ({ name: key + ".json", load: () => read(setupAt(gameId, key)), isOf: map => Documents.setupKey(map) === key })),
    move(gameId, from, to, text) { if (setupOf(gameId, to)) return false; setups.save(gameId, to, text); setups.remove(gameId, from); return true; },
    together(gameId, maps, fn) {
      committed(gameId);
      const had = new Map(edited(gameId)?.setups);
      try { return fn((map, text) => { if (!maps.includes(map)) throw new Error("A room setup was saved that was not named before: " + map); setups.save(gameId, map, text); }); }
      catch (e) { edit(gameId).setups = had; throw Object.assign(e, { notPutBack: [] }); }
    },
    loadNames: gameId => Object.fromEntries((edited(gameId)?.names ?? committed(gameId).names).map(n => [n.file, n.name])),
    saveNames(gameId, names) { const list = Documents.splitNames(names); if (!same(list, edited(gameId)?.names ?? committed(gameId).names)) edit(gameId).names = list; }
  };

  // Everything of a game but its record, for another one: the live game, its rules entries, the room setups and the map names.
  function copyGame(from, to) {
    const was = committed(from), e = edited(from), next = edit(to);
    next.copyOf = from; // the collections it uses are rows that the commit copies
    if (states.copy(from, to)) custom(to, JSON.parse(next.text).customContent);
    for (const key of keysOf(from)) next.setups.set(key, setupAt(from, key));
    const names = e?.names ?? was.names; if (names.length) next.names = names;
  }

  // ---------- the saved heroes (engine/saved-heroes.js) ----------
  const heroStore = {
    load: () => [...new Map([...library, ...change.heroes]).values()].map(h => JSON.parse(Documents.joinHero(h))),
    save(entry) { change.heroes.set(entry.id, { heroId: entry.id, removed: entry.removed === true, picture: entry.picture, ...Documents.splitHero(entry) }); }
  };

  // ---------- a turn's changes as one plan ----------
  // what waits for the end of the turn (a file to remove, a folder to put back) needs one too
  const hasChanges = () => after.length > 0 || undone.length > 0 || change.removed.size > 0 || change.note !== undefined || change.heroes.size > 0 || [...change.games.values()].some(e => e.text !== undefined || e.record || e.names || e.setups.size > 0 || e.replaced);
  // Everything that changed, for the operation "game.commit" without its receipt; the running game is always in it, because the receipt
  // is its. running: that game. The changes stay here until settle() or drop().
  function take(running) {
    const at = Date.now(), ids = new Set([running, ...change.games.keys()]);
    const game = gameId => {
      const e = change.games.get(gameId) ?? { setups: new Map() }, row = rows.get(gameId), changed = e.text === undefined ? null : rowsChanged(gameId, e);
      return {
        gameId, epoch: row?.epoch ?? 1, rev: row?.rev ?? 0, ...(e.replaced && { replaced: true }),
        ...(!row && e.copyOf && { copyOf: e.copyOf }), ...(!row && { create: { ruleset: Rulesets.DEFAULT, layout: gameId === Layout.ROOT_ID ? "root" : "folder", ...(shipped(gameId).length && { shipped: shipped(gameId) }) } }),
        ...(e.record && { record: { record: e.record.record, joinCode: e.record.joinCode, dmKeyHash: e.record.dmKeyHash } }), ...(e.text !== undefined && { state: { savedAt: at, text: e.text, ...(tables && { tables }), ...changed } }),
        ...(e.setups.size && { setups: [...e.setups].map(([key, s]) => (s ? { key, map: s.map, savedAt: s.savedAt, text: s.text } : { key, savedAt: at })) }), ...(e.names && { names: e.names }),
        ...(e.custom !== undefined && { custom: Documents.customEntries(JSON.parse(e.custom)) })
      };
    };
    const removed = [...change.removed].filter(id => rows.has(id)).map(id => ({ gameId: id, epoch: rows.get(id).epoch, rev: rows.get(id).rev }));
    return {
      games: [...ids].map(game), ...(removed.length && { removed }), ...(change.note !== undefined && { active: { gameId: JSON.parse(change.note).id, note: change.note } }),
      ...(change.heroes.size && { heroes: [...change.heroes.values()].map(({ picture, ...h }) => ({ ...h, savedAt: at, ...(picture && { picturePath: Layout.heroPicture(picture) }) })) })
    };
  }
  // a file that could not be removed is only left over: the commit stands
  const run = list => { for (const fn of list) try { fn(); } catch (e) { console.error("After a change was saved or given up: " + e.message); } };
  // The plan is committed: numbers says where each of its games stands now, [{ gameId, epoch, rev }].
  function settle(plan, numbers) {
    for (const g of plan.games) {
      const e = change.games.get(g.gameId), at = numbers.find(n => n.gameId === g.gameId), row = rows.get(g.gameId) ?? { gameId: g.gameId, record: "{}", savedAt: null };
      const known = isOpen(g.gameId), old = known ? committed(g.gameId) : nothing, next = { text: old.text, setups: new Map(old.setups), names: old.names, custom: old.custom, units: old.units, rest: old.rest };
      rows.set(g.gameId, { ...row, epoch: at.epoch, rev: at.rev, ...(e?.record && { ...e.record }), ...(g.state && { savedAt: g.state.savedAt }) });
      if (e) {
        if (e.text !== undefined) { next.text = e.text; const told = e.units?.of === e.text ? e.units : null; next.units = told?.by; next.rest = told?.rest ?? undefined; }
        if (e.names) next.names = e.names;
        if (e.custom !== undefined) next.custom = e.custom;
        for (const [key, s] of e.setups) if (s) next.setups.set(key, s); else next.setups.delete(key);
      }
      if (known) docs.set(g.gameId, next); // of a game that was not opened only the record can have changed
    }
    for (const id of change.removed) { rows.delete(id); docs.delete(id); }
    if (change.note !== undefined) note = change.note;
    for (const [id, h] of change.heroes) library.set(id, h);
    const then = after;
    change = fresh(); after = []; undone = [];
    run(then);
  }
  function drop() {
    const then = undone;
    change = fresh(); after = []; undone = [];
    run(then.reverse());
  }

  return {
    states, records, setups, heroes: heroStore, custom, textFor, rows: rows_, copyGame, put, isOpen, hasChanges, take, settle, drop,
    // An older copy was put in the place of this game: commands of before count no more.
    replaced(gameId) { edit(gameId).replaced = true; },
    // Files are no part of a commit. What takes one away waits until the commit is made; what made one is undone when it is not.
    afterwards(fn) { after.push(fn); }, ifDropped(fn) { undone.push(fn); },
    // the documents of games that do not run are not kept
    keepOnly(gameId) { for (const id of docs.keys()) if (id !== gameId) docs.delete(id); },
    at: gameId => { const r = rows.get(gameId); return r ? { epoch: r.epoch + Number(!!edited(gameId)?.replaced), rev: r.rev } : null; },
    textNow: gameId => (docs.has(gameId) ? docs.get(gameId).text : null),
    activeId: () => (note === null ? null : JSON.parse(note).id)
  };
}

module.exports = { create };
