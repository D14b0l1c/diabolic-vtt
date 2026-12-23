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
    const acts = Array.isArray(t.behaviours) && t.behaviours.length && t.behaviours.every(b => record(b) && word(b.text) && GROUPS.includes(b.group));
    if (!die || !outcomes || !acts) { bad("its dice, outcomes or behaviours cannot be read."); continue; }
    const maps = {};
    for (const [name, m] of Object.entries(record(t.maps) ? t.maps : {}).slice(0, 100)) {
      const url = mapUrl(name), grid = record(m) && Array.isArray(m.grid) && m.grid.length === 2 && m.grid.every(n => whole(n, 1, 400)) ? m.grid : null;
      const spots = grid && GROUPS.every(g => Array.isArray(m[g]) && m[g].length && m[g].every(p => Array.isArray(p) && p.length === 2 && whole(p[0], 1, grid[0]) && whole(p[1], 1, grid[1])));
      // "once": a room, rolled the first time the group comes in; "one": a guardian or boss, exactly one of it
      if (url && record(m) && m.once === true) { maps[url] = { name, grid, once: true, one: m.one === true, guarding: [], moving: [], ambush: [], element: m.element === true }; continue; }
      if (!url || !spots) { warn(`a map was left out of ${t.name}: ${String(name).slice(0, 80)} needs its grid and squares for guarding, moving and ambush.`); continue; }
      maps[url] = { name, grid: [...grid], guarding: m.guarding, moving: m.moving, ambush: m.ambush, element: m.element === true };
    }
    if (!Object.keys(maps).length) { bad("it covers no map of this campaign."); continue; }
    const element = record(t.element) && whole(t.element.die, 2, 100) && whole(t.element.results, 1, t.element.die) ? { die: t.element.die, results: t.element.results } : null;
    tables.push({ name: t.name.trim(), creature: t.creature.trim(), token: t.token, dice: { ...t.dice }, outcomes: t.outcomes, behaviours: t.behaviours, element, maps });
  }
  return tables.length ? { level: raw.level === "campaign" ? "campaign" : "map", tables } : null;
}

const tableFor = (data, map) => data.tables.find(t => Object.hasOwn(t.maps, map)) || null;

// One encounter for a group of `heroes` heroes. Something always comes: the first die says only how it comes.
// from: where the group comes in, { x, y } as fractions of the picture, when it is known.
// sure: it comes in plain sight, never from hiding (a party's first road)
function generate(table, map, { heroes, from, sure: told, grid, open }, roll) {
  const at = table.maps[map], sure = told || !!at.once, d = roll(table.dice.encounter), outcome = table.outcomes.find(o => d >= o.from && d <= o.to);
  const out = { kind: outcome ? outcome.kind : "none", encounter: d, count: 0, behaviour: "", group: "", squares: [], sure: !!sure };
  if (!["patrol", "ambush", "enhanced"].includes(out.kind) || (sure && out.kind === "ambush")) out.kind = "patrol";
  // how many: each hero going rolls a die, halved and rounded to the nearest whole (1d4: 1, 1, 2, 2), and the rolls are added
  out.countRolls = Array.from({ length: Math.min(MAX_GROUP, Math.max(1, heroes || 1)) }, () => roll(table.dice.count));
  out.count = Math.min(MAX_GROUP, out.countRolls.reduce((sum, n) => sum + Math.max(1, Math.round(n / 2)), 0));
  if (at.one) out.count = 1;
  out.behaviourRoll = roll(table.dice.behaviour);
  const act = table.behaviours[(out.behaviourRoll - 1) % table.behaviours.length];
  out.behaviour = act.text;
  out.group = out.kind === "ambush" ? "ambush" : sure && act.group === "ambush" ? "moving" : act.group; // the sure one is in plain sight
  out.squares = squares(grid || at.grid, from, out.count, roll, open);
  if (table.element && at.element) {
    out.elementRoll = roll(table.element.die);
    out.element = out.elementRoll <= table.element.results ? out.elementRoll : roll(table.element.results); // "choose one": the dice choose
  }
  return out;
}

// Random squares all over the map, as fractions of the picture (the middle of a square): never the outermost ring, where the
// ways out are, and not within a few squares of where the group comes in (from: { x, y } as fractions).
function squares([cols, rows], from, count, roll, open) {
  const free = [];
  for (let r = 2; r < rows; r++) for (let c = 2; c < cols; c++) {
    if ((!open || open(c, r)) && (!from || Math.hypot(c - 0.5 - from.x * cols, r - 0.5 - from.y * rows) > 4)) free.push({ x: (c - 0.5) / cols, y: (r - 0.5) / rows });
  }
  const out = [];
  while (out.length < count && free.length) out.push(...free.splice(roll(free.length) - 1, 1));
  return out;
}

module.exports = { FILE, GROUPS, normalize, tableFor, generate, squares };
