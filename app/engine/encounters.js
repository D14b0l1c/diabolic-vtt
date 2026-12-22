"use strict";
// Diabolic VTT - random encounters the table rolls and places by itself (content/encounters.json, optional in a campaign
// pack). A table names the maps it covers, its dice, and the squares a group stands on. Nothing is
// rolled ahead for anyone to read: the server rolls when a group sets out for a map and puts the creatures down as it gets
// there. Pure: nothing here touches the game or names a campaign; dice come from the caller, roll(n) = 1 to n.
const FILE = "content/encounters.json";
const record = v => v !== null && typeof v === "object" && !Array.isArray(v);
const word = (v, max = 200) => typeof v === "string" && !!v.trim() && v.length <= max && !/[\u0000-\u001f<>]/.test(v);
const whole = (v, lo, hi) => Number.isInteger(v) && v >= lo && v <= hi;
const KINDS = ["none", "sign", "patrol", "ambush", "enhanced"];
const GROUPS = ["guarding", "moving", "ambush"];
const MAX_GROUP = 12;

// The file checked against the campaign's maps (mapUrl(name) answers a map's address or ""). A table or map that cannot be
// used is said and left out; null when nothing usable is left.
function normalize(raw, mapUrl, warn = () => {}) {
  if (!record(raw) || raw.version !== 1 || !Array.isArray(raw.tables)) { warn("it is not a version 1 list of tables."); return null; }
  const tables = [];
  for (const t of raw.tables.slice(0, 20)) {
    const bad = why => warn(`a table was left out (${record(t) ? String(t.name).slice(0, 60) : "not an object"}): ${why}`);
    if (!record(t) || !word(t.name, 80) || !word(t.creature, 80) || !word(t.token, 400)) { bad("it needs a name, a creature and a token picture."); continue; }
    const die = record(t.dice) && whole(t.dice.encounter, 2, 100) && whole(t.dice.count, 2, 100) && whole(t.dice.behaviour, 2, 100);
    const outcomes = Array.isArray(t.outcomes) && t.outcomes.every(o => record(o) && whole(o.from, 1, 100) && whole(o.to, o.from, 100) && KINDS.includes(o.kind));
    const bands = Array.isArray(t.counts) && t.counts.length && t.counts.every(b => record(b) && whole(b.from, 1, 20) && whole(b.to, b.from, 20) && Array.isArray(b.by) && b.by.length && b.by.every(n => whole(n, 1, MAX_GROUP)) && (b.cap === "heroes" || whole(b.cap, 1, MAX_GROUP)));
    const acts = Array.isArray(t.behaviours) && t.behaviours.length && t.behaviours.every(b => record(b) && word(b.text) && GROUPS.includes(b.group));
    if (!die || !outcomes || !bands || !acts) { bad("its dice, outcomes, counts or behaviours cannot be read."); continue; }
    const maps = {};
    for (const [name, m] of Object.entries(record(t.maps) ? t.maps : {}).slice(0, 100)) {
      const url = mapUrl(name), grid = record(m) && Array.isArray(m.grid) && m.grid.length === 2 && m.grid.every(n => whole(n, 1, 400)) ? m.grid : null;
      const spots = grid && GROUPS.every(g => Array.isArray(m[g]) && m[g].length && m[g].every(p => Array.isArray(p) && p.length === 2 && whole(p[0], 1, grid[0]) && whole(p[1], 1, grid[1])));
      if (!url || !spots) { warn(`a map was left out of ${t.name}: ${String(name).slice(0, 80)} needs its grid and squares for guarding, moving and ambush.`); continue; }
      maps[url] = { name, grid: [...grid], guarding: m.guarding, moving: m.moving, ambush: m.ambush, element: m.element === true };
    }
    if (!Object.keys(maps).length) { bad("it covers no map of this campaign."); continue; }
    const element = record(t.element) && whole(t.element.die, 2, 100) && whole(t.element.results, 1, t.element.die) ? { die: t.element.die, results: t.element.results } : null;
    tables.push({ name: t.name.trim(), creature: t.creature.trim(), token: t.token, dice: { ...t.dice }, outcomes: t.outcomes, counts: t.counts, behaviours: t.behaviours, element, maps });
  }
  return tables.length ? { level: raw.level === "campaign" ? "campaign" : "map", tables } : null;
}

const tableFor = (data, map) => data.tables.find(t => Object.hasOwn(t.maps, map)) || null;

// One encounter for a group of `heroes` heroes where the highest hero is `level`.
// side: "right" when the group comes in on the right of the picture; a group on the move is then the one listed for that side.
// sure: a patrol comes whatever the first die says (a party's first road)
function generate(table, map, { level, heroes, side, sure }, roll) {
  const at = table.maps[map], d = roll(table.dice.encounter), outcome = table.outcomes.find(o => d >= o.from && d <= o.to);
  const out = { kind: outcome ? outcome.kind : "none", encounter: d, count: 0, behaviour: "", group: "", squares: [], sure: !!sure };
  if (sure && !["patrol", "enhanced"].includes(out.kind)) out.kind = "patrol";
  if (!["patrol", "ambush", "enhanced"].includes(out.kind)) return out;
  const L = Math.min(20, Math.max(1, Math.floor(level) || 1)), band = table.counts.find(b => L >= b.from && L <= b.to) || table.counts[table.counts.length - 1];
  const cap = Math.min(MAX_GROUP, Math.max(1, band.cap === "heroes" ? heroes : band.cap));
  out.countRoll = roll(table.dice.count);
  out.count = Math.min(cap, band.by[(out.countRoll - 1) % band.by.length] + (out.kind === "enhanced" ? 1 : 0));
  out.behaviourRoll = roll(table.dice.behaviour);
  const act = table.behaviours[(out.behaviourRoll - 1) % table.behaviours.length];
  out.behaviour = act.text;
  out.group = out.kind === "ambush" ? "ambush" : sure && act.group === "ambush" ? "moving" : act.group; // the sure one is in plain sight
  const listed = at[out.group], half = Math.ceil(listed.length / 2);
  out.squares = squares(at.grid, out.group === "moving" && side === "right" ? [...listed.slice(half), ...listed.slice(0, half)] : listed, out.count);
  if (table.element && at.element) {
    out.elementRoll = roll(table.element.die);
    out.element = out.elementRoll <= table.element.results ? out.elementRoll : roll(table.element.results); // "choose one": the dice choose
  }
  return out;
}

// The group's squares first, then the squares beside them, as fractions of the picture (the middle of a square).
function squares([cols, rows], listed, count) {
  const out = [], seen = new Set();
  const put = ([c, r]) => {
    if (out.length >= count || c < 1 || r < 1 || c > cols || r > rows || seen.has(c + "," + r)) return;
    seen.add(c + "," + r); out.push({ x: (c - 0.5) / cols, y: (r - 0.5) / rows });
  };
  listed.forEach(put);
  for (let step = 1; out.length < count && step < 6; step++) for (const [c, r] of listed) for (const [dc, dr] of [[step, 0], [-step, 0], [0, step], [0, -step]]) put([c + dc, r + dr]);
  return out;
}

module.exports = { FILE, GROUPS, normalize, tableFor, generate };
