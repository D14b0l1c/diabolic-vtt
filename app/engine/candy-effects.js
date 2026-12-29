"use strict";
// Diabolic VTT - what eaten and crushed candy does to the numbers in play. The campaign ledger (campaign-ledger.js) says what was
// eaten and crushed; what each candy gives comes from the campaign's own entry for it (content/collection.json, `effects`), and
// from the roll itself (candy.json: stat and delta) where there is none. Pure: no I/O, no clock, no dice.
//
// Only candy used since the game does this counts (roll.onSheet, written by useCandy): in an older saved game the players wrote
// the bonus on their sheets by hand, and it is never added a second time.
//   treats(c, heroId, entryOf)     [{ id, name, operations }] for a hero, one for each kind of candy, all of that kind together
//   tricks(c, encounter, entryOf)  { ac, speed, attack, names } for a hostile creature of that encounter, or null
//   write(sheet, treats, record, derive)  puts them on a sheet, or takes off what is no longer there; answers { changed, record }
// A built hero holds them among its build's effects ("candy:..."), so everything is worked out from them. On a hand-filled sheet
// the numbers themselves change, and `record` is what was changed, so it can be taken off again.
const Effects = require("./effects.js");
const ABIL = ["str", "dex", "con", "int", "wis", "cha"], MARK = "candy:";
const slug = v => String(v || "").toLowerCase().replace(/['\u2019]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60);
const bound = (n, lo, hi) => Math.max(lo, Math.min(hi, n)), mod = n => Math.floor((n - 10) / 2);
// what one candy adds, as { stat: value } in the words of effects.js
function adds(roll, entryOf) {
  const entry = entryOf && entryOf(slug(roll.name)), told = ((entry && entry.data && entry.data.effects) || []).filter(e => e && e.kind === "add" && typeof e.stat === "string" && Number.isInteger(e.value));
  if (told.length) return Object.fromEntries(told.map(e => [e.stat, e.value]));
  if (!roll.stat || !Number.isInteger(roll.delta)) return {};
  if (roll.stat === "crit") return { criticalThreshold: -roll.delta };
  return { [ABIL.includes(roll.stat) ? "ability." + roll.stat : roll.stat]: roll.delta };
}
const total = (rolls, entryOf) => { const t = {}; for (const r of rolls) for (const [k, v] of Object.entries(adds(r, entryOf))) t[k] = (t[k] || 0) + v; return t; };
const mine = (c, test) => (Array.isArray(c && c.candyLog) ? c.candyLog : []).filter(r => r && r.onSheet === true && r.state === "used" && test(r));

function treats(c, heroId, entryOf) {
  const kinds = new Map();
  for (const r of mine(c, r => r.kind === "treat" && r.eater === heroId && !r.lost && !r.restore)) kinds.set(slug(r.name), [...(kinds.get(slug(r.name)) || []), r]);
  return [...kinds].map(([id, rolls]) => {
    const operations = Object.entries(total(rolls, entryOf)).filter(([stat, value]) => value && Effects.STATS.includes(stat)).map(([stat, value]) => ({ kind: "add", stat, value: bound(value, -100, 100) }));
    return { id: MARK + id, name: (rolls[0].name + (rolls.length > 1 ? " x" + rolls.length : "")).slice(0, 60), operations };
  }).filter(t => t.operations.length).sort((a, b) => (a.id < b.id ? -1 : 1));
}
function tricks(c, encounter, entryOf) {
  if (!Number.isInteger(encounter)) return null;
  const rolls = mine(c, r => r.kind === "trick" && (Number(r.crushedIn) || 0) < encounter), t = total(rolls, entryOf);
  const out = { ac: t.ac || 0, speed: t.speed || 0, attack: t.attack || 0 };
  return out.ac || out.speed || out.attack ? out : null;
}

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const definition = t => Effects.normalizeDefinition({ id: t.id, name: t.name, stack: "unique", duration: { kind: "event", event: "campaign-end" }, operations: t.operations });
const sumOf = (list, stat) => list.reduce((n, t) => n + t.operations.filter(o => o.stat === stat).reduce((m, o) => m + o.value, 0), 0);
// derive(sheet): works a built hero out again from its build
function write(sheet, list, record, derive) {
  if (sheet.build) {
    const all = Array.isArray(sheet.build.effects) ? sheet.build.effects : [], others = all.filter(e => !(e && String(e.id).startsWith(MARK)));
    const want = [...others, ...list.map(definition)];
    if (same(want, all)) return { changed: false, record: null };
    const before = { ...sheet, build: { ...sheet.build } }; derive(before); // (what else changed the maximum in play stays)
    const extra = Number.isFinite(sheet.hpMax) && Number.isFinite(before.hpMax) ? sheet.hpMax - before.hpMax : 0, hp = sheet.hp, max = sheet.hpMax;
    sheet.build = { ...sheet.build, effects: want };
    if (!want.length) delete sheet.build.effects;
    derive(sheet);
    if (Number.isFinite(sheet.hpMax)) { sheet.hpMax = Math.max(1, sheet.hpMax + extra); if (Number.isFinite(hp)) sheet.hp = hp <= 0 ? hp : bound(hp + (Number.isFinite(max) ? sheet.hpMax - max : 0), 0, sheet.hpMax); }
    return { changed: true, record: null };
  }
  const had = record || {}, now = {}, set = (key, was, lo, hi, want) => { // was: the number on the sheet; answers the new one
    if (!Number.isFinite(was)) return was;
    const own = was - (had[key] || 0), next = bound(own + want, Math.min(lo, own), Math.max(hi, own));
    if (next !== own) now[key] = next - own;
    return next;
  };
  const abil = { ...(sheet.abil || {}) }, ac = set("ac", sheet.ac, 0, 99, sumOf(list, "ac")), speed = set("speed", sheet.speed, 0, 1000, sumOf(list, "speed"));
  const con = Number(abil.con);
  for (const k of ABIL) if (abil[k] !== undefined && abil[k] !== "") abil[k] = set(k, Number(abil[k]), 1, 30, sumOf(list, "ability." + k));
  const grown = Number.isFinite(con) ? (mod(Number(abil.con)) - mod(con)) * Math.max(1, Number(sheet.level) || 1) : 0;
  const changed = !same(abil, sheet.abil || {}) || ac !== sheet.ac || speed !== sheet.speed;
  if (changed) {
    Object.assign(sheet, { abil }, ac === undefined ? {} : { ac }, speed === undefined ? {} : { speed });
    if (grown && Number.isFinite(sheet.hpMax)) { const max = Math.max(1, sheet.hpMax + grown); if (Number(sheet.hp) > 0) sheet.hp = bound(sheet.hp + max - sheet.hpMax, 0, max); sheet.hpMax = max; }
  }
  return { changed, record: Object.keys(now).length ? now : null };
}
// A copy of the sheet as it would be with no candy. Only what the candy did is taken off its numbers: they are not worked out anew, because what
// else they rest on may not be there at this moment (a homebrew collection that is switched off, or not read yet when the server starts).
function without(sheet, record, derive) {
  const copy = JSON.parse(JSON.stringify(sheet));
  if (!sheet.build) { write(copy, [], record, derive); return copy; }
  const eaten = JSON.parse(JSON.stringify(sheet)); derive(eaten); write(copy, [], record, derive);
  const plain = v => !!v && typeof v === "object" && !Array.isArray(v);
  const less = (now, a, b) => { // now: on the sheet; a: worked out with the candy; b: without it
    if (same(a, b)) return now;
    if (Number.isFinite(now) && Number.isFinite(a) && Number.isFinite(b)) return now + b - a;
    if (Array.isArray(now) && Array.isArray(a) && Array.isArray(b) && now.length === a.length && a.length === b.length) return now.map((v, i) => less(v, a[i], b[i]));
    if (plain(now) && plain(a) && plain(b)) return Object.fromEntries(Object.keys(now).map(k => [k, less(now[k], a[k], b[k])]));
    return b;
  };
  for (const k of Object.keys(sheet)) if (!["build", "hp", "hpMax"].includes(k)) { const v = less(sheet[k], eaten[k], copy[k]); if (v === undefined) delete copy[k]; else copy[k] = v; }
  return copy;
}
// what a hand-filled sheet has no number for, as the table's own rolls read it
const attackOf = list => sumOf(list, "attack"), critOf = list => bound(20 + sumOf(list, "criticalThreshold"), 2, 20);
const marked = sheet => !!(sheet && sheet.build && Array.isArray(sheet.build.effects) && sheet.build.effects.some(e => e && String(e.id).startsWith(MARK)));
module.exports = Object.freeze({ treats, tricks, write, without, attackOf, critOf, marked });
