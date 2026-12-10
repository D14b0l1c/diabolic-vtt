"use strict";
// Concentration under the SRD 5.1 (2014) rules, as data: who concentrates on what, the Constitution saves damage asks for,
// and what ends it. Pure functions over a table; the server keeps the table with the game and takes the effects a
// concentration holds off its targets (effects.js removeLinked). Rules data: SRD 5.1, CC BY 4.0 (LICENSE-SRD.md).
// - One concentration per creature. Starting another ends the first, even on the same spell: each casting has its own id,
//   and the effects of one casting on several targets are all linked to that id.
// - Damage: a Constitution save at DC 10 or half the damage taken, whichever is higher, one per damage taken. Damage that
//   temporary hit points absorb is still damage taken.
// - Ends: a failed save, an incapacitating condition, 0 hit points, death, the DM, another concentration.
// A save is kept with the id of the casting it was asked for, so an answer that comes late never ends a newer casting.
const { INCAPACITATING } = require("./conditions-2014.js");
const ID = /^[a-zA-Z0-9][a-zA-Z0-9_.:-]{0,119}$/;
const VISIBILITY = ["secret", "indicator", "named"];
const SAVES = 20, SEEN = 2000;
function id(v) { if (typeof v !== "string" || !ID.test(v)) throw new TypeError("Invalid identifier"); return v; }
function name(v) {
  if (typeof v !== "string") throw new TypeError("Invalid name");
  const s = v.replace(/[\u0000-\u001f\u007f<>]/g, "").trim();
  if (!s || s.length > 60) throw new RangeError("Invalid name");
  return s;
}
function amount(v) { if (!Number.isInteger(v) || v < 0 || v > 10000) throw new RangeError("Invalid damage"); return v; }

// The DC of the Constitution save damage asks for: 10 or half the damage (rounded down), whichever is higher.
function saveDc(damage) { return Math.max(10, Math.floor(amount(damage) / 2)); }
// The condition that ends concentration (an incapacitating one) in a token's list, or null.
function breaker(conds) { const list = Array.isArray(conds) ? conds : []; return INCAPACITATING.find(c => list.includes(c)) || null; }

function createTable() { return { version: 1, by: {}, seen: [] }; }
const copy = t => ({ version: 1, by: { ...t.by }, seen: [...t.seen] });
// visibility: secret (the DM alone knows of it), indicator (others see that the creature concentrates, not on what: the
// default) or named (others see the spell's name too). The creature's own player always sees it unless it is secret.
function cleanRecord(r) {
  if (!r || typeof r !== "object" || Array.isArray(r)) throw new TypeError("Invalid concentration");
  const out = { id: id(r.id), creature: id(r.creature), name: name(r.name), visibility: VISIBILITY.includes(r.visibility) ? r.visibility : "indicator",
    since: Number.isFinite(r.since) ? r.since : 0, saves: [] };
  if (r.source != null) out.source = name(r.source);
  for (const s of Array.isArray(r.saves) ? r.saves.slice(-SAVES) : []) {
    if (!s || typeof s !== "object") throw new TypeError("Invalid save");
    out.saves.push({ id: id(s.id), damage: amount(s.damage), dc: saveDc(s.damage), ...(typeof s.request === "string" && ID.test(s.request) ? { request: s.request } : {}) });
  }
  return out;
}
// A creature starts concentrating (record: { id, creature, name, visibility?, since?, source? }). Answers { table, status,
// ended }: status "started", or "duplicate" when that id was started before (nothing changes); ended, the concentration it
// replaced (its linked effects are the caller's to take off), or null.
function begin(table, record) {
  const r = cleanRecord({ ...record, saves: [] });
  if (table.seen.includes(r.id)) return { table, status: "duplicate", ended: null };
  const next = copy(table), ended = next.by[r.creature] || null;
  next.by[r.creature] = r; next.seen = [...next.seen, r.id].slice(-SEEN);
  return { table: next, status: "started", ended };
}
// A creature's concentration ends. Answers { table, ended } (ended null when it was not concentrating).
function end(table, creature) {
  const ended = table.by[creature] || null; if (!ended) return { table, ended };
  const next = copy(table); delete next.by[creature];
  return { table: next, ended };
}
// The creature with the concentration of that id, or null.
function find(table, concentrationId) { return Object.values(table.by).find(r => r.id === concentrationId) || null; }
// Damage taken by a concentrating creature: a save is asked for (saveId unique, request: the id of the request a player
// answers, if any). Answers { table, save } (save null when the creature is not concentrating).
function damaged(table, creature, { saveId, damage, request }) {
  const r = table.by[creature]; if (!r) return { table, save: null };
  const save = { id: id(saveId), damage: amount(damage), dc: saveDc(damage), ...(request ? { request: id(request) } : {}) };
  const next = copy(table); next.by[creature] = { ...r, saves: [...r.saves, save].slice(-SAVES) };
  return { table: next, save };
}
// A save answered: passed or failed. concentrationId: the casting it was asked for. A save for a casting that has ended,
// or one already answered, changes nothing (status "stale"). Answers { table, status: "held" | "ended" | "stale", ended }.
function resolve(table, { concentrationId, saveId, passed }) {
  const r = find(table, concentrationId);
  if (!r || !r.saves.some(s => s.id === saveId)) return { table, status: "stale", ended: null };
  if (!passed) { const out = end(table, r.creature); return { table: out.table, status: "ended", ended: out.ended }; }
  const next = copy(table); next.by[r.creature] = { ...r, saves: r.saves.filter(s => s.id !== saveId) };
  return { table: next, status: "held", ended: null };
}
// A saved table read back: every record checked; one that fails is left out and named. Answers { table, dropped }.
function restoreTable(raw) {
  const dropped = [], table = createTable();
  if (raw == null) return { table, dropped };
  if (typeof raw !== "object" || Array.isArray(raw)) return { table, dropped: ["the concentration table is not a record"] };
  table.seen = Array.isArray(raw.seen) ? [...new Set(raw.seen.filter(s => typeof s === "string" && ID.test(s)))].slice(-SEEN) : [];
  for (const [k, v] of Object.entries(raw.by && typeof raw.by === "object" && !Array.isArray(raw.by) ? raw.by : {})) {
    try {
      const r = cleanRecord(v);
      if (r.creature !== k) throw new RangeError("Concentration filed under another creature");
      if (find(table, r.id)) throw new RangeError("Repeated concentration");
      table.by[k] = r; if (!table.seen.includes(r.id)) table.seen.push(r.id);
    } catch (e) { dropped.push("concentration of " + String(k).slice(0, 60) + ": " + e.message); }
  }
  return { table, dropped };
}
module.exports = { saveDc, breaker, createTable, begin, end, find, damaged, resolve, restoreTable, VISIBILITY };
