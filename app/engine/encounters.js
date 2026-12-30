"use strict";
// Diabolic VTT - random encounters the table rolls and places by itself (content/encounters.json, optional in a campaign
// pack). A table names the maps it covers, its dice, and the squares a group stands on. Several tables may name the same
// map: then its group is a mix of their creatures ("number", generateAll). Nothing is
// rolled ahead for anyone to read: the server rolls when a group sets out for a map and puts the creatures down as it gets
// there. Pure: nothing here touches the game or names a campaign; dice come from the caller, roll(n) = 1 to n.
const Spawn = require("./encounter-spawn.js");
const FILE = "content/encounters.json";
const record = v => v !== null && typeof v === "object" && !Array.isArray(v);
const word = (v, max = 200) => typeof v === "string" && !!v.trim() && v.length <= max && !/[\u0000-\u001f<>]/.test(v);
const whole = (v, lo, hi) => Number.isInteger(v) && v >= lo && v <= hi;
const KINDS = ["none", "sign", "patrol", "ambush", "enhanced"];
const GROUPS = ["guarding", "moving", "ambush"];
const MAX_GROUP = 12;
// "1d4": how strongly a creature claims a share of a map's group when several tables name the same map
const dice = v => { const m = typeof v === "string" && /^([1-9])d([1-9]\d?)$/.exec(v.trim()); return m ? { n: +m[1], die: +m[2] } : null; };
// "area": [first column, first row, last column, last row]: the one part of a map a creature keeps to
const box = v => Array.isArray(v) && v.length === 4 && v.every(n => whole(n, 1, 400)) && v[0] <= v[2] && v[1] <= v[3] ? [...v] : null;

// "spawn", for the whole file or for one table (which goes first): how many come at some levels, a list of
// { levels: "1-3", schemaVersion: 1, spawn: { ... } } (engine/encounter-spawn.js). A level in none of them keeps the table's own dice.
function bands(raw, whose, warn) {
  if (raw === undefined) return null;
  const out = [], bad = why => warn(`${whose}: ${why}, so it is not used.`);
  if (!Array.isArray(raw)) { bad("its spawn is not a list"); return null; }
  for (const b of raw.slice(0, 20)) {
    const m = record(b) && /^(\d{1,2})(?:-(\d{1,2}))?$/.exec(String(b.levels)), from = m ? +m[1] : 0, to = m ? +(m[2] || m[1]) : 0;
    if (!m || from < 1 || to > 20 || from > to) { bad("a spawn rule needs its levels, such as \"1-3\""); continue; }
    if (out.some(o => from <= o.to && to >= o.from)) { bad(`a second spawn rule for levels ${b.levels}`); continue; }
    const { spawn, findings } = Spawn.validate({ schemaVersion: b.schemaVersion, spawn: b.spawn });
    if (!spawn) { bad(`the spawn rule for levels ${b.levels}: ` + findings.find(f => f.severity === "error").message.replace(/\.$/, "")); continue; }
    out.push({ from, to, rule: spawn });
  }
  return out.length ? out : null;
}
const ruleAt = (list, level) => { const b = (list || []).find(b => level >= b.from && level <= b.to); return b ? b.rule : null; };

// The file checked against the campaign's maps (mapUrl(name) answers a map's address or ""). A table or map that cannot be
// used is said and left out; null when nothing usable is left.
function normalize(raw, mapUrl, warn = () => {}) {
  if (!record(raw) || raw.version !== 1 || !Array.isArray(raw.tables)) { warn("it is not a version 1 list of tables."); return null; }
  const tables = [], common = bands(raw.spawn, "the file", warn);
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
      // "area": it keeps to that part of the map and is no part of the map's group; "passive": it waits there until provoked
      const area = record(m) ? box(m.area) : null, own = area ? { area, ...(m.passive === true ? { passive: true } : {}) } : {};
      if (url && record(m) && m.once === true) { maps[url] = { name, grid, once: true, one: m.one === true, guarding: [], moving: [], ambush: [], element: m.element === true, ...own }; continue; }
      if (!url || !spots) { warn(`a map was left out of ${t.name}: ${String(name).slice(0, 80)} needs its grid and squares for guarding, moving and ambush.`); continue; }
      maps[url] = { name, grid: [...grid], guarding: m.guarding, moving: m.moving, ambush: m.ambush, element: m.element === true };
    }
    if (!Object.keys(maps).length) { bad("it covers no map of this campaign."); continue; }
    const element = record(t.element) && whole(t.element.die, 2, 100) && whole(t.element.results, 1, t.element.die) ? { die: t.element.die, results: t.element.results } : null;
    if (t.number !== undefined && !dice(t.number)) warn(`${t.name}: its number is not dice such as "1d4", so 1d4 is used.`);
    const perHero = t.perHero === undefined ? null : whole(t.perHero, 1, MAX_GROUP) ? t.perHero : (warn(`${t.name}: its perHero is not a whole number from 1 to ${MAX_GROUP}, so it is not used.`), null);
    const most = t.most === undefined ? null : record(t.most) && whole(t.most.toLevel, 1, 20) && whole(t.most.count, 1, MAX_GROUP) ? { toLevel: t.most.toLevel, count: t.most.count } : (warn(`${t.name}: its most is not { "toLevel": 1 to 20, "count": 1 to ${MAX_GROUP} }, so it is not used.`), null);
    const spawn = t.spawn === undefined ? common : bands(t.spawn, t.name, warn);
    tables.push({ ...(perHero ? { perHero } : {}), ...(most ? { most } : {}), ...(spawn ? { spawn } : {}), name: t.name.trim(), creature: t.creature.trim(), token: t.token, dice: { ...t.dice }, number: dice(t.number), outcomes: t.outcomes, behaviours: t.behaviours, element, maps });
  }
  return tables.length ? { level: raw.level === "campaign" ? "campaign" : "map", tables } : null;
}

const tableFor = (data, map) => data.tables.find(t => Object.hasOwn(t.maps, map)) || null;
// every table that names the map, in the order they are listed: several creatures may share one map
const tablesFor = (data, map) => data.tables.filter(t => Object.hasOwn(t.maps, map));

// Who gets how many of a group of `total`: claims are the creatures' own rolls, in listed order. Every creature gets one
// first, so none of a map's creatures is left out; with fewer in the group than there are creatures, the ones that rolled
// highest come (a tie: the dice choose when roll is given, else the one listed first). The rest of the group is handed out
// one at a time to the creature with the most of its roll left (a tie: the one listed first); what no roll covers goes to
// the first.
function mix(total, claims, roll) {
  const left = claims.map(n => Math.max(0, Math.floor(n) || 0)), out = claims.map(() => 0);
  let rest = Math.max(0, Math.floor(total) || 0);
  if (!out.length) return out;
  if (rest >= out.length) for (let k = 0; k < out.length; k++) { out[k] = 1; left[k] = Math.max(0, left[k] - 1); rest--; }
  else {
    const open = out.map((_, k) => k);
    while (rest > 0) {
      const top = Math.max(...open.map(k => left[k])), tied = open.filter(k => left[k] === top);
      const k = tied.length > 1 && roll ? tied[roll(tied.length) - 1] : tied[0];
      out[k] = 1; open.splice(open.indexOf(k), 1); rest--;
    }
    return out;
  }
  for (let i = 0; i < rest; i++) {
    let best = 0;
    for (let k = 1; k < left.length; k++) if (left[k] > left[best]) best = k;
    if (left[best] > 0) left[best]--; else best = 0;
    out[best]++;
  }
  return out;
}

// Everything a map's tables bring for a group of heroes, as a list of { table, rolled }. The creatures that roam the map share
// one group: how many in all is the first table's roll, exactly as for a map with one table, and each creature's "number" dice
// say who they are (mix). A creature with an area of its own is rolled apart: one of it, in its area (1d2 of it for five heroes
// or more), and it is no part of the group. only: "roaming" leaves those out.
function generateAll(tables, map, opts, roll, only) {
  const roam = tables.filter(t => !t.maps[map].area), parts = [];
  if (roam.length) {
    const base = generate(roam[0], map, opts, roll);
    if (roam.length === 1) { if (base.count) parts.push({ table: roam[0], rolled: base }); }
    else {
      const claims = roam.map(t => { const d = t.number || { n: 1, die: 4 }; let sum = 0; for (let i = 0; i < d.n; i++) sum += roll(d.die); return sum; });
      const shares = mix(base.count, claims, roll);
      let at = 0;
      roam.forEach((table, i) => {
        const spots = base.squares.slice(at, at + shares[i]); at += shares[i];
        if (!shares[i]) return;
        const rolled = { ...base, count: shares[i], squares: spots, total: base.count, number: claims[i], numberDice: table.number || { n: 1, die: 4 } };
        if (i && table.element && table.maps[map].element) { rolled.elementRoll = roll(table.element.die); rolled.element = rolled.elementRoll <= table.element.results ? rolled.elementRoll : roll(table.element.results); }
        else if (i) { delete rolled.element; delete rolled.elementRoll; }
        parts.push({ table, rolled });
      });
    }
  }
  if (only !== "roaming") for (const table of tables.filter(t => t.maps[map].area)) {
    const at = table.maps[map], d = { n: 1, die: 2 };
    const rolled = generate(table, map, { ...opts, heroes: 1, sure: true, from: null, area: at.area, spawn: null }, roll);
    let n = 0; for (let i = 0; i < d.n; i++) n += roll(d.die);
    rolled.number = n; rolled.numberDice = d; rolled.count = (opts.party || opts.heroes || 1) >= 5 ? Math.min(MAX_GROUP, n) : 1;
    rolled.group = "guarding"; rolled.area = at.area; if (at.passive) rolled.passive = true;
    const [cols, rows] = opts.grid || at.grid;
    rolled.box = [(at.area[0] - 1) / cols, (at.area[1] - 1) / rows, at.area[2] / cols, at.area[3] / rows]; // as fractions of the picture
    rolled.squares = squares([cols, rows], null, rolled.count, roll, opts.open, at.area);
    // for each of them, every square of the chamber it may stand on, nearest first, for when its own is taken (no dice)
    const inside = squares([cols, rows], null, cols * rows, () => 1, opts.open, at.area), far = (a, b) => Math.round(((a.x - b.x) * cols) ** 2 + ((a.y - b.y) * rows) ** 2);
    rolled.chamber = rolled.squares.map(spot => [...inside].sort((a, b) => far(a, spot) - far(b, spot)));
    parts.push({ table, rolled });
  }
  return parts;
}

// One encounter for a group of `heroes` heroes. Something always comes: the first die says only how it comes.
// from: where the group comes in, { x, y } as fractions of the picture, when it is known.
// sure: it comes in plain sight, never from hiding (a party's first road)
// spawn: spawn(table) answers { rule, times, level } when somebody set how many come (engine/encounter-spawn.js), else null: rule takes the place of
// the table's own dice, times is the difficulty's; the table's own limit holds for it as well.
// level: for the campaign's own rule at that level (table.spawn). joins: { counted, standing } when the heroes come to a group that is already
// there: with them it is no more than the rule lets come for everybody counted.
function generate(table, map, { heroes, level, there, from, sure: told, grid, open, area, spawn, joins }, roll) {
  const at = table.maps[map], sure = told || !!at.once, d = roll(table.dice.encounter), outcome = table.outcomes.find(o => d >= o.from && d <= o.to);
  const out = { kind: outcome ? outcome.kind : "none", encounter: d, count: 0, behaviour: "", group: "", squares: [], sure: !!sure };
  if (!["patrol", "ambush", "enhanced"].includes(out.kind) || (sure && out.kind === "ambush")) out.kind = "patrol";
  const set = spawn && !at.one ? spawn(table) : null, party = Math.max(1, heroes || 1), own = at.one || at.area || (set && set.rule) ? null : ruleAt(table.spawn, level);
  if (own) {
    const by = set || {}, most = Math.min(Spawn.limit(own, { heroes: joins ? joins.counted : party, level }), by.most ? Spawn.forAll(by.most, joins ? joins.counted : party) : MAX_GROUP, table.perHero ? table.perHero * party : MAX_GROUP, table.most && level <= table.most.toLevel ? table.most.count : MAX_GROUP, MAX_GROUP);
    const r = Spawn.roll(own, { heroes: party, level, times: by.times }, roll), rule = { ...own, spawn: { ...own.spawn, maximum: { type: "fixed", count: most } } };
    out.count = Math.min(r.count, joins ? Math.max(0, most - joins.standing) : most); out.countRolls = r.rolls; out.rule = Spawn.words(rule);
  } else {
    // how many: each hero going rolls a die, halved and rounded to the nearest whole (1d4: 1, 1, 2, 2), and the rolls are added
    out.countRolls = Array.from({ length: Math.min(MAX_GROUP, Math.max(1, heroes || 1)) }, () => roll(table.dice.count));
    out.count = Math.min(MAX_GROUP, out.countRolls.reduce((sum, n) => sum + Math.max(1, Math.round(n / 2)), 0));
    // "perHero": the campaign's own limit, at most so many of it for each hero going
    if (table.perHero && out.count > table.perHero * Math.max(1, heroes || 1)) { out.count = table.perHero * Math.max(1, heroes || 1); out.capped = true; }
    if (set && set.rule) { const r = Spawn.roll(set.rule, { heroes: party, level: set.level, times: set.times, most: set.most }, roll); out.count = r.count; out.countRolls = r.rolls; out.rule = Spawn.words(set.rule); delete out.capped; if (set.room !== undefined) out.count = Math.min(out.count, set.room); }
    else if (set) out.count = Math.max(1, Math.min(MAX_GROUP, table.perHero ? table.perHero * party : set.most ? Spawn.forAll(set.most, party) : MAX_GROUP, Math.round(out.count * set.times)));
  }
  // "most": while the heroes are of a low level, never more than so many together (there: those that stand already); a rule somebody set for how many come goes before it
  if (table.most && !(set && set.rule) && level <= table.most.toLevel && out.count > table.most.count - (there || 0)) { out.count = Math.max(0, table.most.count - (there || 0)); out.capped = "level"; }
  if (at.one) out.count = 1;
  out.behaviourRoll = roll(table.dice.behaviour);
  const act = table.behaviours[(out.behaviourRoll - 1) % table.behaviours.length];
  out.behaviour = act.text;
  out.group = out.kind === "ambush" ? "ambush" : sure && act.group === "ambush" ? "moving" : act.group; // the sure one is in plain sight
  out.squares = squares(grid || at.grid, from, out.count, roll, open, area);
  if (table.element && at.element) {
    out.elementRoll = roll(table.element.die);
    out.element = out.elementRoll <= table.element.results ? out.elementRoll : roll(table.element.results); // "choose one": the dice choose
  }
  return out;
}

// Random squares all over the map, as fractions of the picture (the middle of a square): never the outermost ring, where the
// ways out are, and not within a few squares of where the group comes in (from: { x, y } as fractions). area: only inside
// that rectangle of squares ([first column, first row, last column, last row]); there the open squares are used when it has any.
function squares([cols, rows], from, count, roll, open, area) {
  let free = [];
  const [c1, r1, c2, r2] = area || [2, 2, cols - 1, rows - 1];
  const fill = open => { for (let r = Math.max(2, r1); r <= Math.min(rows - 1, r2); r++) for (let c = Math.max(2, c1); c <= Math.min(cols - 1, c2); c++) {
    if ((!open || open(c, r)) && (!from || Math.hypot(c - 0.5 - from.x * cols, r - 0.5 - from.y * rows) > 4)) free.push({ x: (c - 0.5) / cols, y: (r - 0.5) / rows });
  } };
  fill(open);
  // a chamber with no open square in it (drawn over a wall, or a map whose walls moved): the open squares nearest to it,
  // never a square inside a wall; only a map with no open square at all falls back to the chamber as it is drawn
  if (area && open && !free.length) {
    const mid = { c: (c1 + c2) / 2, r: (r1 + r2) / 2 }, near = [];
    for (let r = 2; r <= rows - 1; r++) for (let c = 2; c <= cols - 1; c++) if (open(c, r)) near.push({ d: Math.hypot(c - mid.c, r - mid.r), x: (c - 0.5) / cols, y: (r - 0.5) / rows });
    near.sort((a, b) => a.d - b.d);
    free = near.slice(0, Math.max(count, 1)).map(({ x, y }) => ({ x, y }));
    if (!free.length) fill(null);
  }
  const out = [];
  while (out.length < count && free.length) out.push(...free.splice(roll(free.length) - 1, 1));
  return out;
}

// What the players are told of what came, in plain words with the dice. kept: [{ creature, count, number, dice, chamber,
// hidden }]; lead: the roll of the group that roams the map { rolls, die, one, whole: a die for each group, counted in full,
// capped: the table's "perHero" held it down, "level": its "most" };
// more: the name of a hero who came later.
// Creatures lying in ambush are not named. "" when there is nothing to tell.
const many = name => {
  const i = name.indexOf(" of "), head = i > 0 ? name.slice(0, i) : name, tail = i > 0 ? name.slice(i) : "";
  return (/lf$/.test(head) ? head.slice(0, -1) + "ves" : /(?:horse|wo|snow)man$/i.test(head) ? head.slice(0, -2) + "en" : /[^aeiou]y$/.test(head) ? head.slice(0, -1) + "ies" : /(s|x|ch|sh)$/.test(head) ? head + "es" : head + "s") + tail;
};
const listed = a => (a.length < 3 ? a.join(" and ") : a.slice(0, -1).join(", ") + " and " + a.at(-1));
function words(kept, lead, more) {
  const n = k => `${k.count} ${k.count > 1 ? many(k.creature) : k.creature}`;
  const seen = kept.filter(k => !k.hidden && !k.chamber), waiting = kept.filter(k => !k.hidden && k.chamber), out = [];
  if (seen.length) {
    const total = seen.reduce((sum, k) => sum + k.count, 0);
    out.push(`${more ? more + " arrives: " : ""}${listed(seen.map(n))} ${total === 1 ? "appears" : "appear"}!`);
    if (lead && lead.rule) out.push(`Dice: ${lead.rule}${lead.rolls.length ? " (" + lead.rolls.join(", ") + ")" : ""} = ${total} in all.`);
    else if (lead && !lead.one && lead.rolls) out.push(lead.whole ? `Dice: a d${lead.die} for each group (${lead.rolls.join(", ")}) = ${total} in all.` : `Dice: a d${lead.die} for each hero, halved (${lead.rolls.join(", ")}) = ${total} in all${lead.capped === "level" ? ", the most at this level" : lead.capped ? ", the most for this many heroes" : ""}.`);
    const shares = seen.filter(k => k.number);
    if (shares.length) out.push(shares.map(k => `${k.creature} ${k.dice} rolled ${k.number}`).join(", ") + ".");
  }
  if (waiting.length) out.push(`Waiting in ${waiting.length > 1 ? "their chambers" : "its chamber"}: ${listed(waiting.map(n))}.`);
  return out.join(" ");
}

module.exports = { words, FILE, GROUPS, normalize, tableFor, tablesFor, mix, generate, generateAll, squares, bands, ruleAt };
