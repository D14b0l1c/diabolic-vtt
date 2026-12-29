"use strict";
// The SQL behind the live game and its characters, fights, gear, spells and effects as rows (storage/game-rows.js), and those of the saved
// heroes. A game is kept in one of two ways, and snapshots.format says which. Whole: its text in snapshots owns everything, and the rows are a
// copy; when they cannot be made, the game is saved all the same, all rows of it are taken away and game_rows says so. In tables: the rows own
// what they cover and game_rest has the rest; when that cannot be written, the game is saved whole in the same transaction. Everybody who
// wants the text of a live game asks readLive(), and save() is the only one that writes it. Nothing reads rows that are not those of the live game.
const crypto = require("node:crypto");
const { StorageError } = require("../contract.js");
const { mapError } = require("./connection.js");
const Rows = require("../game-rows.js");
const Scaling = require("../../client/scaling.js"); // key(): what the game knows a creature by

const TABLES = Object.entries(Rows.TABLES), NAMES = Object.keys(Rows.TABLES), HERO_NAMES = Object.keys(Rows.HERO_TABLES);
const marks = n => Array(n).fill("?").join(", ");
const PLAN = Object.fromEntries(TABLES.map(([name, { key, pin, cols }]) => {
  const all = ["game_id", ...cols, ...(pin ? Rows.PIN : [])], keys = all.slice(0, key + 1);
  return [name, { put: `INSERT INTO ${name} (${all.join(", ")}) VALUES (${marks(all.length)}) ON CONFLICT (${keys.join(", ")}) DO UPDATE SET ${all.slice(key + 1).map(c => c + " = excluded." + c).join(", ") || "game_id = excluded.game_id"}`,
    drop: `DELETE FROM ${name} WHERE ${keys.map(k => k + " = ?").join(" AND ")}`, read: `SELECT ${all.slice(1).join(", ")} FROM ${name} WHERE game_id = ?`, key, cols, pin }];
}));
const kept = new WeakMap(); // connection -> its prepared statements
const statement = (db, sql) => { if (!kept.has(db)) kept.set(db, new Map()); const of = kept.get(db); if (!of.has(sql)) of.set(sql, db.prepare(sql)); return of.get(sql); };

// ---------- which entry of a collection is meant ----------
// Only entries of what the game uses, and never a guess: what could be two is none. By id: the key as it stands; an id without a collection,
// which is one of the application's own rulebook, as the builder reads it, when one kind alone has it; "campaign:<kind>:<id>", which the rules
// options of a campaign have; and what a monster is put on the map with (homebrew-kinds.js creatureOf). By name, only where the game itself
// goes by the name: a creature on the map that no id names plays the profile its campaign has under that name (also in a form, "Corrupted Elf - Fire Form"), and a thing in a list is the
// rules entry of that name, as when a hero takes it. Then written_id stays null, and that is how a row says it. What a person wrote on a sheet is never looked at.
const OWN = "srd-5-1", THINGS = PLAN.held_items.pin, CREATURE = /^[0-9a-f]{32}$/;
const indexes = new WeakMap(); // connection -> release -> what its entries are called; a release never changes
function indexOf(db, releaseId) {
  if (!indexes.has(db)) indexes.set(db, new Map());
  const of = indexes.get(db);
  if (!of.has(releaseId)) of.set(releaseId, {});
  const index = of.get(releaseId), made = (name, fill) => (index[name] ??= (() => { const m = new Map(); fill((k, key) => m.set(k, [...(m.get(k) ?? []), key])); return m; })());
  const bodies = kind => statement(db, "SELECT public_id AS key, name, body FROM definitions WHERE release_id = ? AND kind = ? ORDER BY public_id").all(releaseId, kind).map(d => ({ ...d, data: JSON.parse(d.body) }));
  return {
    names: kind => made("names " + kind, add => { for (const d of statement(db, "SELECT public_id AS key, name FROM definitions WHERE release_id = ? AND kind = ?").all(releaseId, kind)) add(d.name, d.key); }),
    creatures: () => made("creatures", add => { const { creatureOf } = require("../../engine/homebrew-kinds.js"); for (const d of bodies("monster")) if (!d.data.profile) { const c = creatureOf(d); if (c) add(c.id, d.key); } }),
    profiles: () => made("profiles", add => { for (const d of bodies("monster")) for (const n of new Set([d.name, ...(d.data.profile?.tokenNames ?? [])].map(Scaling.key))) if (n) add(n, d.key); }),
    sheets: () => made("sheets", add => { for (const d of bodies("npc")) if (typeof d.data.sheet?.id === "string") add("sheet:" + d.data.sheet.id, d.key); })
  };
}
// Answers entry(table, get): [release, key, kind], "custom" for one of the table's own, or null. get(column) gives a value of the row.
function matcher(db, gameId) {
  const releases = statement(db, "SELECT g.release_id AS id, s.namespace, s.source_type = 'built-in' AND s.source_id <> '" + OWN + "' AS campaign, c.principal = 'system:campaigns' AS made FROM game_releases g JOIN content_sources s USING (source_key) JOIN creators c USING (creator_id) WHERE g.game_id = ?").all(gameId), known = new Map();
  // a campaign made here, or what a game changed in its copy, comes before the campaign that it was made from
  const made = releases.filter(r => r.made === 1), sets = [made, releases.filter(r => r.campaign === 1)].filter(l => l.length), campaigns = sets.flat();
  // An entry whose kind was wrong in an earlier version, such as a candy that was a plain item, has one of the right kind that stands for it.
  const instead = (r, key, kinds) => { const n = statement(db, "SELECT public_id AS key FROM definition_edges WHERE to_release_id = ? AND to_public_id = ? AND release_id = to_release_id AND relation = 'replaces'").get(r, key), h = n && statement(db, "SELECT kind FROM game_bindings WHERE game_id = ? AND public_id = ? AND release_id = ?").get(gameId, n.key, r); return h && kinds.includes(h.kind) ? [n.key, h.kind] : null; };
  const bound = (key, kinds) => { const h = statement(db, "SELECT release_id AS r, kind FROM game_bindings WHERE game_id = ? AND public_id = ?").get(gameId, key); return h && kinds.includes(h.kind) ? [h.r, ...instead(h.r, key, kinds) ?? [key, h.kind]] : null; };
  const one = (keys, kinds) => { const hits = [...new Map([...new Set(keys)].map(k => bound(k, kinds)).filter(Boolean).map(h => [h[1], h])).values()]; return hits.length === 1 ? hits[0] : null; };
  const first = (lists, find) => { for (const l of lists) { const hit = l.length ? find(l) : null; if (hit) return hit; } return null; };
  const among = (from, kinds, look) => first(from === campaigns ? sets : [from.filter(r => made.includes(r)), from.filter(r => !made.includes(r))], l => one(l.flatMap(r => look(indexOf(db, r.id)) ?? []), kinds));
  function byId(id, kinds) {
    if (id.startsWith("custom:")) return statement(db, "SELECT 1 FROM custom_entries WHERE game_id = ? AND public_id = ?").get(gameId, id) ? "custom" : null;
    if (!releases.length) return null;
    if (kinds.includes("monster") && CREATURE.test(id)) return among(releases, kinds, i => i.creatures().get(id));
    const own = /^campaign:([^:]+):(.+)$/.exec(id); // a later version of the collection may have the same entry under another kind
    if (own) return first(sets, l => one(l.map(c => [c.namespace, own[1], own[2]].join(":")), kinds) ?? one(l.flatMap(c => kinds.map(k => [c.namespace, k, own[2]].join(":"))), kinds));
    return one(id.includes(":") ? [id] : kinds.map(k => OWN + ":" + k + ":" + id), kinds);
  }
  const thing = (name, from) => (statement(db, "SELECT 1 FROM custom_entries WHERE game_id = ? AND name = ?").get(gameId, name) ? null : among(from, THINGS, i => THINGS.flatMap(k => i.names(k).get(name) ?? [])));
  function creature(get) {
    if (!campaigns.length) return null;
    if (get("source") === "sheet") return ["npc", "companion"].includes(get("role")) ? among(campaigns, ["npc"], i => i.sheets().get(get("actor_id"))) : null; // the campaign's own people, as they came with it
    const name = get("role") === "monster" ? get("label") : get("role") === "npc" ? get("name") : null, race = get("race");
    return (get("role") === "monster" && race !== null && among(campaigns, ["monster"], i => i.profiles().get(Scaling.key(race)) ?? i.profiles().get(Scaling.key(race.split(" - ")[0])))) || (name !== null && among(campaigns, ["npc"], i => i.names("npc").get(name))) || null;
  }
  const once = (key, find) => { if (!known.has(key)) known.set(key, find()); return known.get(key); };
  return (table, get) => {
    const id = get("written_id");
    if (id !== null) return once(PLAN[table].pin[0] + " " + id, () => byId(id, PLAN[table].pin));
    if (!releases.length) return null;
    if (table === "held_items") {
      if (get("name") === null || get("written") !== null) return null;
      const built = get("list") === "equipment"; // the builder gives a thing of the rules its id, so there a mere name can only be a campaign's thing
      return once((built ? "built " : "thing ") + get("name"), () => thing(get("name"), built ? campaigns : releases));
    }
    return table === "actors" ? creature(get) : null;
  };
}
// What a row says of its entry: [resolution, release_id, definition_key, definition_kind]
function said(table, get, match) {
  const hit = match(table, get);
  if (Array.isArray(hit)) return ["pinned", ...hit];
  return [get("written_id") !== null ? hit ?? "unmatched" : table === "actors" || table === "actor_conditions" ? null : "free-text", null, null, null];
}
// A row's values as they go into the table: with the entry it means, unless the entry is written on the sheet itself
function complete(name, values, match) {
  const { cols, pin } = PLAN[name];
  if (!pin) return values;
  const at = cols.indexOf("resolution");
  if (values[at] === "inline") return [...values, null, null, null];
  const [resolution, ...entry] = said(name, c => values[cols.indexOf(c)], match);
  return [...values.with(at, resolution), ...entry];
}
// What the game uses, or its own entries, are others now: the rows are looked up again.
const LOOKS = { actors: ["source", "role", "name", "label", "race"], held_items: ["name", "written", "list"] };
function matchAgain(db, gameId) {
  const match = matcher(db, gameId), FOUR = ["resolution", ...Rows.PIN];
  for (const [name, { key, cols, pin }] of TABLES) if (pin) {
    const keys = cols.slice(0, key), set = statement(db, `UPDATE ${name} SET ${FOUR.map(c => c + " = ?").join(", ")} WHERE game_id = ? AND ${keys.map(k => k + " = ?").join(" AND ")}`);
    for (const r of statement(db, `SELECT ${[...keys, "written_id", ...FOUR, ...(LOOKS[name] ?? [])].join(", ")} FROM ${name} WHERE game_id = ? AND resolution IS NOT 'inline'`).all(gameId)) {
      const next = said(name, c => r[c], match);
      if (FOUR.some((c, i) => r[c] !== next[i])) set.run(...next, gameId, ...keys.map(k => r[k]));
    }
  }
}

// ---------- writing ----------
function write(db, gameId, { put, drop }) {
  const match = matcher(db, gameId);
  for (const [name, values] of put) statement(db, PLAN[name].put).run(gameId, ...complete(name, values, match));
  for (const [name, key] of drop) statement(db, PLAN[name].drop).run(gameId, ...key);
}
function clear(db, gameId) { for (const name of NAMES.toReversed()) statement(db, "DELETE FROM " + name + " WHERE game_id = ?").run(gameId); }
const markOf = (db, gameId) => { const r = statement(db, "SELECT format, epoch, rev, state, problem FROM game_rows WHERE game_id = ?").get(gameId); return r ? { ...r } : null; };
const mark = (db, gameId, { epoch, rev }, problem = null) => statement(db, "INSERT INTO game_rows (game_id, format, epoch, rev, state, problem) VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT (game_id) DO UPDATE SET format = excluded.format, epoch = excluded.epoch, rev = excluded.rev, state = excluded.state, problem = excluded.problem")
  .run(gameId, Rows.FORMAT, epoch, rev, problem === null ? "ready" : "failed", problem);
const isOf = (m, at) => !!m && m.format === Rows.FORMAT && m.epoch === at.epoch && m.rev === at.rev;
// A fault of the rows is not one of the game: what they had written is undone and the change goes on. A full or failing disk is the change's.
function apart(db, work, instead) {
  db.exec("SAVEPOINT game_rows");
  try { work(); } catch (e) {
    const { code } = mapError(e);
    if (!["CONSTRAINT", "INTERNAL"].includes(code)) throw e;
    db.exec("ROLLBACK TO game_rows"); instead(code);
  }
  db.exec("RELEASE game_rows");
}
// All rows of a game from its text, in place of those it had. at: where the game stands
function whole(db, gameId, at, text) {
  apart(db, () => { clear(db, gameId); mark(db, gameId, at); write(db, gameId, { put: Rows.allRows(JSON.parse(text)), drop: [] }); },
    code => { clear(db, gameId); mark(db, gameId, at, code); });
}
// The game was changed from before to after, in this transaction, and is kept whole. text: its new live game, if that changed; rows: what that changes in the
// rows of before, if the caller worked it out. Answers whether the rows are those of the game now.
function follow(db, gameId, { before, after, text, rows }) {
  const m = markOf(db, gameId), sound = isOf(m, before) && m.state === "ready";
  if (text === undefined) { if (isOf(m, before)) mark(db, gameId, after, m.problem); return sound; }
  if (isOf(m, before) && m.state === "failed" && rows) { mark(db, gameId, after, m.problem); return false; } // tried again when the game is opened, not at every step
  if (sound && rows) apart(db, () => { write(db, gameId, rows); mark(db, gameId, after); }, code => { clear(db, gameId); mark(db, gameId, after, code); });
  else whole(db, gameId, after, text);
  return markOf(db, gameId).state === "ready";
}

// ---------- the live game, whole or in tables ----------
const WHOLE = 1, TABLED = 2; // snapshots.format
const COPY_MS = 600000; // with the first change after so long, a game in tables is read back whole and compared, and its text is kept beside it
const digestOf = text => "sha256:" + crypto.createHash("sha256").update(text).digest("hex");
const put = (db, gameId, format, savedAt, payload) => statement(db, "INSERT INTO snapshots (game_id, format, saved_at, payload) VALUES (?, ?, ?, ?) ON CONFLICT (game_id) DO UPDATE SET format = excluded.format, saved_at = excluded.saved_at, payload = excluded.payload").run(gameId, format, savedAt, payload);
const formatOf = (db, gameId) => statement(db, "SELECT format FROM snapshots WHERE game_id = ?").get(gameId)?.format ?? null;
const restOf = (db, gameId) => new Map(statement(db, "SELECT part, body FROM game_rest WHERE game_id = ?").all(gameId).map(r => [r.part, r.body]));
const readTables = (db, gameId) => Object.fromEntries(NAMES.map(n => [n, statement(db, PLAN[n].read).all(gameId)]));
// { format, savedAt, text } of a live game, however it is kept, or null when it was never saved. One in tables is put together again, and is
// answered only when it is, sign for sign, what was saved.
function readLive(db, gameId) {
  const r = statement(db, "SELECT format, saved_at AS savedAt, payload AS text FROM snapshots WHERE game_id = ?").get(gameId);
  if (!r || r.format === WHOLE) return r ? { ...r } : null;
  const wrong = why => { throw new StorageError("GAME_DAMAGED", "Game " + gameId + ": " + why); };
  if (r.format !== TABLED) wrong("it is kept in a way that this version of the program does not know (" + r.format + ").");
  const parts = restOf(db, gameId), rows = readTables(db, gameId);
  let text = null; try { text = Rows.join({ frame: r.text, parts }, rows); } catch {}
  if (text === null) wrong("its rows and the rest of it do not fit together.");
  if (digestOf(text) !== JSON.parse(r.text).digest) wrong("what its rows and the rest of it give is not what was saved.");
  return { format: TABLED, savedAt: r.savedAt, text };
}
// Throws unless the database gives the text back that was just written. Which parts differ is said, never what is in them.
function proveLive(db, gameId, text) {
  let back = null; try { back = readLive(db, gameId).text; } catch (e) { if (e.code !== "GAME_DAMAGED") throw e; }
  if (back === text) return;
  let have = null; try { have = JSON.parse(Rows.join({ frame: statement(db, "SELECT payload FROM snapshots WHERE game_id = ?").get(gameId).payload, parts: restOf(db, gameId) }, readTables(db, gameId))); } catch {}
  const want = JSON.parse(text), other = have && Object.keys(want).filter(k => JSON.stringify(want[k]) !== JSON.stringify(have[k]));
  throw new StorageError("CONSTRAINT", !have ? "its rows cannot be put together again" : other.length ? "these parts of it come back different: " + other.join(", ").slice(0, 200) : "it comes back with another spelling or order of names");
}
const framed = (text, frame) => JSON.stringify({ digest: digestOf(text), ...JSON.parse(frame) });
const copyWhole = (db, gameId, { epoch, rev }, text) => statement(db, "INSERT INTO whole_copies (game_id, epoch, rev, copied_at, payload) VALUES (?, ?, ?, ?, ?) ON CONFLICT (game_id) DO UPDATE SET epoch = excluded.epoch, rev = excluded.rev, copied_at = excluded.copied_at, payload = excluded.payload").run(gameId, epoch, rev, Date.now(), text);
function dropTabled(db, gameId) { for (const table of ["game_rest", "whole_copies"]) statement(db, "DELETE FROM " + table + " WHERE game_id = ?").run(gameId); }
const putRest = (db, gameId) => { const s = statement(db, "INSERT INTO game_rest (game_id, part, body) VALUES (?, ?, ?) ON CONFLICT (game_id, part) DO UPDATE SET body = excluded.body"); return ([part, body]) => s.run(gameId, part, body); };

// Runs work, which writes a game into tables. When that breaks a rule or does not come back the same, all it wrote is undone and why is
// answered, else null. A full or failing disk is the change's.
function trying(db, work) {
  let why = null;
  db.exec("SAVEPOINT in_tables");
  try { work(); } catch (thrown) {
    const e = mapError(thrown);
    if (!["CONSTRAINT", "INTERNAL"].includes(e.code)) throw e;
    db.exec("ROLLBACK TO in_tables"); why = thrown instanceof StorageError && e.detail ? e.detail : "its rows cannot be written (" + e.code + ")";
  }
  db.exec("RELEASE in_tables");
  return why;
}
// The whole game into tables, from its text and nothing else, and proven. Answers why not, or null. A text with another spacing than the
// server writes, such as an import may bring, would not come back the same: that game goes into tables when the server saves it.
const OTHER_SPACING = "its file was written with another spacing or order than the server's. The first change puts it into tables";
const intoTables = (db, gameId, at, { savedAt, text }) => (JSON.stringify(JSON.parse(text)) === text ? trying(db, () => {
  const game = JSON.parse(text), rest = Rows.split(game);
  clear(db, gameId); mark(db, gameId, at); write(db, gameId, { put: Rows.allRows(game), drop: [] });
  put(db, gameId, TABLED, savedAt, framed(text, rest.frame));
  statement(db, "DELETE FROM game_rest WHERE game_id = ?").run(gameId); rest.parts.entries().forEach(putRest(db, gameId));
  proveLive(db, gameId, text); copyWhole(db, gameId, at, text);
}) : OTHER_SPACING);
const stayWhole = new WeakMap(); // connection -> the games that could not be kept in tables: tried again when the server starts, not at every step
const givenUp = db => { if (!stayWhole.has(db)) stayWhole.set(db, new Set()); return stayWhole.get(db); };
// Only what changed in a game that is in tables. Now and then all of it is read back and compared, and its whole text kept.
function changeTables(db, gameId, after, { savedAt, text, rows, rest }) {
  write(db, gameId, rows); mark(db, gameId, after);
  rest.put.forEach(putRest(db, gameId)); for (const part of rest.drop) statement(db, "DELETE FROM game_rest WHERE game_id = ? AND part = ?").run(gameId, part);
  put(db, gameId, TABLED, savedAt, framed(text, rest.frame));
  const copy = statement(db, "SELECT copied_at AS at FROM whole_copies WHERE game_id = ?").get(gameId);
  if (!copy || Math.abs(Date.now() - copy.at) >= COPY_MS) { proveLive(db, gameId, text); copyWhole(db, gameId, after, text); }
}
// Saves the live game that a change from before to after made; without state the change was to something else of the game. state: { savedAt,
// text, rows, tables, rest }. tables: it is to be kept in tables; rows and rest: what that changes in those of before, if the caller worked
// it out. Answers { sound: whether the rows are those of the game now, whole: why it is not in tables although it should be, anew: why what the
// caller worked out did not do, so that the tables were written anew from the text }.
function save(db, gameId, { before, after, state }) {
  if (!state) return { sound: follow(db, gameId, { before, after }) };
  const was = formatOf(db, gameId), given = givenUp(db);
  let notTabled = null, anew = null;
  if (state.tables && !given.has(gameId)) {
    if (was === TABLED) {
      const m = markOf(db, gameId);
      if (!state.rows || !state.rest) anew = "what changed in it could not be worked out";
      else if (!isOf(m, before) || m.state !== "ready") anew = "its rows were not those of the game";
      else anew = trying(db, () => changeTables(db, gameId, after, state));
      if (!anew) return { sound: true };
    }
    notTabled = intoTables(db, gameId, after, state);
    if (!notTabled) return { sound: true, ...(anew && { anew }) };
    if (notTabled !== OTHER_SPACING) given.add(gameId);
  }
  put(db, gameId, WHOLE, state.savedAt, state.text);
  if (was === TABLED) dropTabled(db, gameId);
  return { sound: follow(db, gameId, { before, after, text: state.text, rows: state.rows }), ...(notTabled && { whole: notTabled }) };
}

// ---------- the saved heroes ----------
function clearHero(db, heroId) { for (const name of HERO_NAMES.toReversed()) statement(db, "DELETE FROM " + name + " WHERE hero_id = ?").run(heroId); }
function writeHero(db, heroId, removed, text) {
  apart(db, () => {
    clearHero(db, heroId);
    if (removed) return;
    const { player, tables } = Rows.heroRows(JSON.parse(text), heroId);
    for (const [name, list] of Object.entries(tables)) {
      const own = name === "hero_sheets", cols = ["hero_id", ...(own ? ["format", "digest", "player"] : []), ...Rows.HERO_TABLES[name].cols], put = statement(db, `INSERT INTO ${name} (${cols.join(", ")}) VALUES (${marks(cols.length)})`);
      for (const v of list) put.run(heroId, ...(own ? [Rows.FORMAT, digestOf(text), player] : []), ...v);
    }
  }, () => clearHero(db, heroId));
}
const heroSound = (db, { heroId, removed, text }) => { const r = statement(db, "SELECT format, digest FROM hero_sheets WHERE hero_id = ?").get(heroId); return removed ? !r : !!r && r.format === Rows.FORMAT && r.digest === digestOf(text); };
const heroes = db => statement(db, "SELECT hero_id AS heroId, removed, document AS text FROM hero_library ORDER BY hero_id").all();
const heroTables = (db, heroId) => Object.fromEntries(HERO_NAMES.map(n => [n, statement(db, "SELECT * FROM " + n + " WHERE hero_id = ?").all(heroId)]));

// ---------- looking ----------
const standing = (db, gameId) => statement(db, "SELECT epoch, rev FROM games WHERE game_id = ?").get(gameId);
// Compares the rows of a game with its live game: { state, wrong: [text], notes }. state: "none" (never saved), "missing", "outdated", "failed",
// "damaged" (it is kept in tables, and they do not give it back) or "ready". wrong is empty when every row is as it would be made now and the game can be put together again from them.
function check(db, { gameId }) {
  let saved; try { saved = readLive(db, gameId); } catch (e) { if (e.code !== "GAME_DAMAGED") throw e; return { state: "damaged", problem: e.code, wrong: [e.detail], notes: [] }; }
  const m = markOf(db, gameId), at = standing(db, gameId);
  const state = !saved ? "none" : !m ? "missing" : m.state === "failed" ? "failed" : isOf(m, at) ? "ready" : "outdated";
  if (!saved || !m || m.state === "failed") return { state, problem: m?.problem ?? null, wrong: saved && NAMES.some(n => statement(db, PLAN[n].read).get(gameId)) ? ["Rows were left behind."] : [], notes: [] };
  const game = JSON.parse(saved.text), have = readTables(db, gameId), match = matcher(db, gameId), wrong = [];
  const want = Object.fromEntries(NAMES.map(n => [n, new Map()]));
  for (const [name, values] of Rows.allRows(game)) want[name].set(JSON.stringify(values.slice(0, PLAN[name].key)), JSON.stringify(complete(name, values, match)));
  for (const n of NAMES) {
    let other = 0, extra = 0;
    for (const r of have[n]) { const v = Object.values(r), k = JSON.stringify(v.slice(0, PLAN[n].key)); if (!want[n].has(k)) extra++; else if (want[n].get(k) !== JSON.stringify(v)) other++; want[n].delete(k); }
    if (other || extra || want[n].size) wrong.push(`${n}: ${want[n].size} missing, ${extra} too many, ${other} different`);
  }
  let lost; try { lost = Rows.differences(game, have); } catch { lost = ["everything"]; }
  if (lost.length) wrong.push("Not the same when put together again: " + lost.join(", "));
  if (saved.format === WHOLE && restOf(db, gameId).size) wrong.push("A part of the game in tables was left behind.");
  return { state, problem: null, wrong, notes: Rows.notes(game, have) };
}
// The saved heroes whose rows are not their document: [{ heroId, state }]; state is "missing", "outdated" or "different"
function checkHeroes(db) {
  return heroes(db).map(h => {
    if (!heroSound(db, h)) return { heroId: h.heroId, state: statement(db, "SELECT 1 FROM hero_sheets WHERE hero_id = ?").get(h.heroId) ? "outdated" : "missing" };
    if (h.removed) return null;
    let same = false;
    try { same = JSON.stringify(Rows.heroSheet(heroTables(db, h.heroId))) === JSON.stringify(JSON.parse(h.text).sheet ?? {}); } catch {}
    return same ? null : { heroId: h.heroId, state: "different" };
  }).filter(Boolean);
}

// What a read answers from: refused unless the rows are those of the live game, so that nobody is ever told what was so before.
function current(db, gameId) {
  const at = standing(db, gameId), m = at && markOf(db, gameId);
  if (!at) throw new StorageError("NOT_FOUND", "game");
  if (!isOf(m, at) || m.state !== "ready") throw new StorageError("ROWS_OUTDATED");
}
// A row for one who is not the DM is made here from the few columns a player may know, and never by taking away from a whole one. What the
// fog, the walls and stealth hide is not in the database's hands: the caller still shows only what this player's heroes see.
const SHOWN = "p.hidden = 0", HERO = "(a.role = 'hero' AND a.owner = :player)";
const MINE = `(${HERO} OR EXISTS (SELECT 1 FROM actors h WHERE a.role = 'companion' AND h.game_id = a.game_id AND h.actor_id = a.companion_of AND ${HERO.replaceAll("a.", "h.")}))`; // a companion is its hero's
const asDm = r => ({ ...r }), forDm = (r, dmOnly) => ({ ...r, dmOnly: !!dmOnly });
const need = (db, gameId, reader, player) => { current(db, gameId); if (reader === "player" && !player) throw new StorageError("INVALID_ARGUMENT", "A player's view needs the player."); };
const placesOf = (db, gameId, actorId, dm) => statement(db, "SELECT p.token_id AS tokenId, p.map, p.x, p.y, p.size, p.elevation, p.ground_level AS groundLevel" + (dm ? ", p.hidden IS NOT 0 AS dmOnly" : "") + " FROM placements p WHERE p.game_id = ? AND p.actor_id = ?" + (dm ? "" : " AND " + SHOWN) + " ORDER BY p.position").all(gameId, actorId).map(p => (dm ? forDm(p, p.dmOnly) : asDm(p)));
const SEEN = "EXISTS (SELECT 1 FROM placements p WHERE p.game_id = a.game_id AND p.actor_id = a.actor_id AND " + SHOWN + ")";
const OPEN = "(a.role IN ('hero', 'companion') OR " + SEEN + ")"; // a hero is known to the table; anybody else once a token of it is shown

// Whether players may know of an entry. What an item turns out to be, the DM tells: until then a player's row says only what is written in it.
const open = (db, releaseId, key) => releaseId === null || statement(db, "SELECT dm_only FROM definitions WHERE release_id = ? AND public_id = ?").get(releaseId, key)?.dm_only === 0;
const HIDDEN = { release_id: null, definition_key: null, definition_kind: null };

const HANDLERS = {
  "rows.check": check,
  "rows.checkHeroes": checkHeroes,
  // Whether rows.rebuild, or without a game rows.rebuildHeroes, has something to do: a start on sound rows then writes nothing.
  "rows.wanted": (db, { gameId }) => {
    if (gameId === undefined) return heroes(db).some(h => !heroSound(db, h));
    const at = standing(db, gameId), m = markOf(db, gameId);
    return !!at && !!statement(db, "SELECT 1 FROM snapshots WHERE game_id = ?").get(gameId) && !(isOf(m, at) && m.state === "ready");
  },
  // Makes the rows of a game again when they are not those of its live game: missing, older, made by another version, or failed.
  "rows.rebuild": (db, { gameId }) => {
    const at = standing(db, gameId), saved = at && formatOf(db, gameId), m = markOf(db, gameId);
    if (!saved) return { made: false, state: "none" };
    if (isOf(m, at) && m.state === "ready") return { made: false, state: "ready" };
    const live = readLive(db, gameId); // of a game in tables too: rows of an earlier format still give it back, and one that is damaged stays as it is
    if (saved === TABLED) { if (intoTables(db, gameId, at, live) === null) return { made: true, state: "ready" }; put(db, gameId, WHOLE, live.savedAt, live.text); dropTabled(db, gameId); }
    whole(db, gameId, at, live.text);
    return { made: true, state: markOf(db, gameId).state };
  },
  // A game that is kept whole goes into tables, or stays as it is when they would not give it back. For the game that runs when the server starts; another one goes into tables with its first change. Answers why not, or null.
  "state.toTables": (db, { gameId }) => {
    givenUp(db).delete(gameId);
    if (formatOf(db, gameId) !== WHOLE) return { whole: null };
    const whole = intoTables(db, gameId, standing(db, gameId), readLive(db, gameId));
    if (whole && whole !== OTHER_SPACING) givenUp(db).add(gameId);
    return { whole };
  },
  // All there is of a game, as it stands: for putting right one that is damaged. asItIs: what its tables give, right or not, or null.
  "state.pieces": (db, { gameId }) => {
    const r = statement(db, "SELECT format, saved_at AS savedAt, payload FROM snapshots WHERE game_id = ?").get(gameId), c = statement(db, "SELECT epoch, rev, copied_at AS copiedAt, payload AS text FROM whole_copies WHERE game_id = ?").get(gameId), parts = restOf(db, gameId), rows = readTables(db, gameId);
    let asItIs = null; try { asItIs = Rows.join({ frame: r.payload, parts }, rows); if (Object.keys(JSON.parse(asItIs)).length === 0) asItIs = null; } catch {}
    return { kept: r ? { ...r } : null, rest: [...parts], rows, copy: c ? { ...c } : null, asItIs };
  },
  // Reads a game back while the server still has its text: why it does not come back as that, or null. Only a game in tables that stands there.
  "state.prove": (db, { gameId, epoch, rev, text }) => {
    const at = standing(db, gameId);
    if (formatOf(db, gameId) !== TABLED || at.epoch !== epoch || at.rev !== rev) return { why: null };
    try { proveLive(db, gameId, text); return { why: null }; } catch (e) { if (e.code !== "CONSTRAINT") throw e; return { why: e.detail }; }
  },
  // And then puts that text in its place, whole.
  "state.keepWhole": (db, { gameId, epoch, rev, text }) => {
    const at = standing(db, gameId);
    if (at?.epoch !== epoch || at.rev !== rev) throw new StorageError("REVISION_CONFLICT", gameId + " is not at " + epoch + "." + rev + " any more.");
    put(db, gameId, WHOLE, statement(db, "SELECT saved_at AS at FROM snapshots WHERE game_id = ?").get(gameId).at, text); dropTabled(db, gameId); whole(db, gameId, at, text);
    return { gameId };
  },
  "rows.rebuildHeroes": db => { let made = 0; for (const h of heroes(db)) if (!heroSound(db, h)) { writeHero(db, h.heroId, h.removed === 1, h.text); made++; } return { made }; },

  "actor.list": (db, { gameId, reader, player, role = null }) => {
    need(db, gameId, reader, player);
    const dm = reader === "dm", cols = "a.actor_id AS actorId, a.role, coalesce(a.name, a.label) AS shownAs";
    const list = dm ? statement(db, `SELECT ${cols}, a.name, a.race, a.level, a.hp, a.hp_max AS hpMax, a.temp_hp AS tempHp, a.ac, a.owner, a.companion_of AS companionOf, NOT ifnull(${OPEN}, 0) AS dmOnly FROM actors a WHERE a.game_id = :gameId AND (:role IS NULL OR a.role = :role) ORDER BY a.source, a.position`).all({ gameId, role })
      : statement(db, `SELECT ${cols}, ifnull(${MINE}, 0) AS mine FROM actors a WHERE a.game_id = :gameId AND (:role IS NULL OR a.role = :role) AND ${OPEN} ORDER BY a.source, a.position`).all({ gameId, role, player });
    return list.map(({ mine, dmOnly, ...a }) => (dm ? { ...forDm(a, dmOnly), places: placesOf(db, gameId, a.actorId, true) } : { ...a, mine: mine === 1, places: placesOf(db, gameId, a.actorId, false) }));
  },
  // One actor with everything the rows have of it, for the DM and for the player whose hero or companion it is. null for anybody else, as if
  // it were not there.
  "actor.read": (db, { gameId, reader, player, actorId }) => {
    need(db, gameId, reader, player);
    const dm = reader === "dm", a = dm ? statement(db, `SELECT a.*, NOT ifnull(${OPEN}, 0) AS dm_only FROM actors a WHERE a.game_id = :gameId AND a.actor_id = :actorId`).get({ gameId, actorId })
      : statement(db, `SELECT a.*, 0 AS dm_only FROM actors a WHERE a.game_id = :gameId AND a.actor_id = :actorId AND ${MINE}`).get({ gameId, actorId, player });
    if (!a) return null;
    const { game_id, dm_only, position, rest, counted_in_game, ...own } = a;
    const all = (table, by = "actor_id", more = "") => statement(db, `SELECT * FROM ${table} WHERE game_id = ? AND ${by} = ?${more}`).all(gameId, actorId).map(({ game_id: _, actor_id, rest: __, ...r }) => r);
    const fx = all("active_effects", "target_actor", (dm ? "" : " AND secret = 0") + " ORDER BY position").map(({ source, source_actor, turn_of, ...e }) => (dm ? { ...forDm(e, e.secret), source, source_actor, turn_of } : e)); // who put it on may be somebody unseen
    // an own condition may be one that the DM alone knows of: a player is told of it only when its entry is there and says that it is not
    const told = c => c.written_id === null || (c.release_id !== null && statement(db, "SELECT dm_only FROM definitions WHERE release_id = ? AND public_id = ?").get(c.release_id, c.definition_key)?.dm_only === 0);
    if (!dm && own.role === "companion") Object.assign(own, HIDDEN, { written_id: null, resolution: null }); // which entry of a collection it is, is the DM's
    const held = list => list.map(r => (dm || open(db, r.release_id, r.definition_key) ? r : { ...r, ...HIDDEN, resolution: r.written_id === null ? "free-text" : "unmatched" }));
    const clocks = new Map(statement(db, "SELECT clock_id, clock FROM effect_clocks WHERE game_id = ?").all(gameId).map(c => [c.clock_id, c.clock]));
    return { ...own, ...(dm && { dmOnly: dm_only === 1 }), places: placesOf(db, gameId, actorId, dm), scores: all("actor_scores"), skills: all("actor_skills", "actor_id", " ORDER BY position"), classes: all("actor_classes", "actor_id", " ORDER BY position"), purse: all("purses")[0] ?? null,
      items: held(all("held_items", "actor_id", " ORDER BY position")), spells: held(all("actor_spells", "actor_id", " ORDER BY position")), slots: all("slot_pools"), resources: all("actor_resources"), conditions: all("actor_conditions", "actor_id", " ORDER BY position").filter(c => dm || told(c)),
      effects: fx.map(e => ({ ...e, rounds_left: e.expires_at === null || !clocks.has(e.clock_id) ? null : Math.max(0, e.expires_at - clocks.get(e.clock_id)) })), concentration: all("concentrations").filter(c => dm || c.visibility !== "secret") };
  },
  // Who holds what. A player: what its own heroes and companions hold, and what of the party's was shown. What lies on the ground is the DM's
  // to know here: whether a hero stands near enough to see it, only the server can say.
  "holding.list": (db, { gameId, reader, player, actorId = null }) => {
    need(db, gameId, reader, player);
    const dm = reader === "dm", mine = `(i.actor_id IS NOT NULL AND ifnull(${MINE}, 0))`;
    const sql = what => `SELECT ${what} FROM $ i LEFT JOIN actors a ON a.game_id = i.game_id AND a.actor_id = i.actor_id WHERE i.game_id = :gameId AND (:actorId IS NULL OR i.actor_id = :actorId)`;
    const ask = (table, what, shown, order) => statement(db, sql(what).replace("$", table) + (dm ? "" : ` AND (${mine} OR ${shown})`) + order).all({ gameId, actorId, ...(!dm && { player }) });
    return {
      items: ask("held_items", "i.item_id AS itemId, i.place, i.actor_id AS actorId, i.container_id AS containerId, i.map, i.x, i.y, i.list, i.name, i.written, i.written_id AS writtenId, i.definition_key AS definition, i.release_id AS release, i.resolution, ifnull(i.quantity, 1) AS quantity, ifnull(i.equipped, 0) AS equipped, ifnull(i.attuned, 0) AS attuned, i.note, i.secret",
        "(i.place = 'party' AND i.secret = 0)", " ORDER BY i.place, i.actor_id, i.position").map(({ secret, equipped, attuned, release, ...i }) => ({ ...i, ...(!dm && !open(db, release, i.definition) && { definition: null, resolution: i.writtenId === null ? "free-text" : "unmatched" }), equipped: equipped === 1, attuned: attuned === 1, ...(dm && { dmOnly: secret === 1 || i.place === "ground" }) })),
      purses: ask("purses", "i.purse_id AS purseId, i.place, i.actor_id AS actorId, i.copper", "i.place = 'party'", " ORDER BY i.purse_id").map(p => (dm ? forDm(p, p.place === "set-aside") : asDm(p)))
    };
  },
  // The fights, or the one on a map. A player is not told of anybody hidden, not even that a turn or a number is missing: "now" is then null.
  "fight.read": (db, { gameId, reader, player, map = null }) => {
    need(db, gameId, reader, player);
    const dm = reader === "dm", fights = statement(db, "SELECT map, number, round, turn, waiting FROM encounters WHERE game_id = :gameId AND (:map IS NULL OR map = :map) ORDER BY position").all({ gameId, map });
    return fights.map(({ turn, waiting, number, ...f }) => {
      const all = statement(db, "SELECT o.participant_id AS id, o.position, o.token_id AS tokenId, o.actor_id AS actorId, o.name, o.initiative, o.modifier, o.is_hero AS hero, o.pending, (o.hidden IS 0 AND p.hidden IS 0) AS shown FROM participants o LEFT JOIN placements p ON p.game_id = o.game_id AND p.token_id = o.token_id WHERE o.game_id = ? AND o.map = ? ORDER BY o.position").all(gameId, f.map);
      const now = waiting === 1 ? null : all.find(p => p.position === turn && (dm || p.shown === 1))?.id ?? null;
      return { ...f, ...(dm && { number }), waiting: waiting === 1, now, order: all.filter(p => dm || p.shown === 1).map(({ shown, hero, pending, position, modifier, ...p }) => ({ ...p, hero: hero === 1, pending: pending === 1, ...(dm && { modifier, dmOnly: shown !== 1 }) })) };
    }).filter(f => dm || f.order.length);
  },
  // The magic items somebody holds and what each does. A player: those it may see held, and of these the ones that are no secret.
  "holding.magic": (db, { gameId, reader, player }) => {
    need(db, gameId, reader, player);
    const dm = reader === "dm", list = statement(db, `SELECT i.item_id AS itemId, i.place, i.actor_id AS actorId, coalesce(a.name, a.label) AS holder, i.name, i.secret, ifnull(i.quantity, 1) AS quantity, ifnull(i.equipped, 0) AS equipped, ifnull(i.attuned, 0) AS attuned, i.release_id AS r, i.definition_key AS definition, d.name AS entry, d.dm_only AS dmOnly, d.body, s.name AS collection
      FROM held_items i JOIN definitions d ON d.release_id = i.release_id AND d.public_id = i.definition_key JOIN releases USING (release_id) JOIN content_sources s USING (source_key) LEFT JOIN actors a ON a.game_id = i.game_id AND a.actor_id = i.actor_id
      WHERE i.game_id = :gameId AND i.definition_kind = 'magic-item' AND i.place <> 'ground'${dm ? "" : ` AND d.dm_only = 0 AND ((i.actor_id IS NOT NULL AND ifnull(${MINE}, 0)) OR (i.place = 'party' AND i.secret = 0))`} ORDER BY i.place, i.actor_id, i.position`).all({ gameId, ...(!dm && { player }) });
    return list.map(({ r, body, secret, dmOnly, equipped, attuned, ...i }) => {
      const { release_id, public_id, kind, ...details } = statement(db, "SELECT * FROM magic_item_details WHERE release_id = ? AND public_id = ?").get(r, i.definition) ?? {};
      return { ...i, equipped: equipped === 1, attuned: attuned === 1, ...(dm && { dmOnly: secret === 1 || dmOnly === 1 }), details, rarities: statement(db, "SELECT rarity FROM magic_item_rarities WHERE release_id = ? AND public_id = ? ORDER BY rarity").all(r, i.definition).map(x => x.rarity), data: JSON.parse(body) };
    });
  },
  // Who of a fight has which stat block. For the DM alone: there is no other side to ask it from.
  "fight.blocks": (db, { gameId, map = null }) => {
    current(db, gameId);
    return statement(db, `SELECT o.map, o.participant_id AS id, o.actor_id AS actorId, o.name, a.definition_key AS definition, d.name AS entry, s.name AS collection, d.body FROM participants o JOIN encounters e USING (game_id, map) JOIN actors a ON a.game_id = o.game_id AND a.actor_id = o.actor_id JOIN definitions d ON d.release_id = a.release_id AND d.public_id = a.definition_key
      JOIN releases USING (release_id) JOIN content_sources s USING (source_key) WHERE o.game_id = :gameId AND a.definition_kind = 'monster' AND (:map IS NULL OR o.map = :map) ORDER BY e.position, o.position`).all({ gameId, map }).map(({ body, ...b }) => ({ ...b, data: JSON.parse(body) }));
  }
};

module.exports = { HANDLERS, NAMES, COPY_MS, readLive, save, whole, matchAgain, writeHero, readTables, restOf };
