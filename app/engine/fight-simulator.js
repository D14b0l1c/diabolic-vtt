"use strict";
// Fights played out with dice, to see how hard a group of creatures is before anybody meets it (docs/fight-simulator.md).
//   party(size, L, { mix, state, potions })      the heroes of the model (MODEL below), one to six
//   creature(source, L, { heroes, form, speed }) a creature of any origin: a creature profile, a stat block of the free rules or of
//                                                homebrew, or a scaling profile (scaling.js); { name, make(), notes: what is not played }
//   lairGroup(profile, L, heroes, N)             a lair's whole group under the fair-fight ruling (scaling.js group)
//   population(R, heroes, rule)                  how many come: spawn rules, kept apart from the creatures' numbers
//   fight(party, foes, { R, play, noDM })        one fight
//   measure({ party, foes, fights, seed })       many fights, and the measures of them
//   series({ party, fights, rests, seed })       fights one after another, with the rests between them
// Pure: no file, no network; the dice come from a seed, so the same question always has the same answer.
// A fight follows the order of combat of the SRD 5.1 (surprise, places, initiative, turns, rounds) on open ground of 5-foot squares.
// play "app": creatures do what the tabletop makes them do by itself (server.js monsterGo, play-powers.js monsterSpecial).
// play "rules": what a Dungeon Master may do by the book: legendary actions, every power, attacks moved on to the next hero.
// What the heroes choose is a model, not a table: this compares numbers, it does not foretell an evening.
const Profiles = require("./creature-profiles.js");
const Statblock = require("./monster-statblock.js");
const Scaling = require("../client/scaling.js");
const Moves = require("./monster-moves.js");
const Spawn = require("./encounter-spawn.js");
const { mix: shareOut } = require("./encounters.js");

const BASE_SEED = 20261218;

// ---------- dice ----------
function rng(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
function hashSeed(text) { let h = BASE_SEED; for (const c of text) h = Math.imul(h ^ c.charCodeAt(0), 2654435761) >>> 0; return h; }
const d = (R, n) => 1 + Math.floor(R() * n);
function parseExpr(expr) {
  const terms = [];
  for (const m of String(expr).replace(/\s+/g, "").matchAll(/([+-]?)(?:(\d*)d(\d+)|(\d+))/g)) {
    const sign = m[1] === "-" ? -1 : 1;
    if (m[3]) terms.push({ n: sign * (m[2] ? Number(m[2]) : 1), s: Number(m[3]) }); else terms.push({ k: sign * Number(m[4]) });
  }
  return terms;
}
function roll(R, terms, crit = false) {
  let t = 0;
  for (const x of terms) {
    if (x.k !== undefined) { t += x.k; continue; }
    const n = Math.abs(x.n) * (crit ? 2 : 1); let s = 0; for (let i = 0; i < n; i++) s += d(R, x.s); t += Math.sign(x.n) * s;
  }
  return Math.max(0, t);
}
const dice = (n, s, k = 0) => [{ n, s }, { k }];
// ---------- heroes (MODEL) ----------
// 2014 rules, human, standard array, Constitution +2, average hit points, no feats or magic items. Primary ability
// modifier +3 at levels 1-3, +4 at 4-7, +5 from 8. Three heroes are Fighter, Cleric and Wizard; four add the Rogue; five add the Ranger.
const FULL = [[2], [3], [4, 2], [4, 3], [4, 3, 2], [4, 3, 3], [4, 3, 3, 1], [4, 3, 3, 2], [4, 3, 3, 3, 1], [4, 3, 3, 3, 2], [4, 3, 3, 3, 2, 1], [4, 3, 3, 3, 2, 1],
  [4, 3, 3, 3, 2, 1, 1], [4, 3, 3, 3, 2, 1, 1], [4, 3, 3, 3, 2, 1, 1, 1], [4, 3, 3, 3, 2, 1, 1, 1], [4, 3, 3, 3, 2, 1, 1, 1, 1], [4, 3, 3, 3, 3, 1, 1, 1, 1], [4, 3, 3, 3, 3, 2, 1, 1, 1], [4, 3, 3, 3, 3, 2, 2, 1, 1]];
const HALF = [[], [2], [3], [3], [4, 2], [4, 2], [4, 3], [4, 3], [4, 3, 2], [4, 3, 2], [4, 3, 3], [4, 3, 3], [4, 3, 3, 1], [4, 3, 3, 1], [4, 3, 3, 2], [4, 3, 3, 2], [4, 3, 3, 3, 1], [4, 3, 3, 3, 1], [4, 3, 3, 3, 2], [4, 3, 3, 3, 2]];
const CLASSES = {
  Fighter: { die: 10, prim: "str", mods: { dex: 1, con: 2, int: -1, wis: 1, cha: 0 }, saves: ["str", "con"], melee: true },
  Cleric: { die: 8, prim: "wis", mods: { str: 2, dex: 0, con: 2, int: -1, cha: 1 }, saves: ["wis", "cha"], melee: true, slots: FULL },
  Wizard: { die: 6, prim: "int", mods: { str: -1, dex: 2, con: 2, wis: 1, cha: 0 }, saves: ["int", "wis"], melee: false, slots: FULL },
  Rogue: { die: 8, prim: "dex", mods: { str: 0, con: 2, int: 1, wis: 1, cha: 0 }, saves: ["dex", "int"], melee: true },
  Ranger: { die: 10, prim: "dex", mods: { str: 1, con: 2, int: 0, wis: 2, cha: -1 }, saves: ["str", "dex"], melee: false, slots: HALF }
};
// who comes along, in this order, for parties of one to six
const MIXES = {
  balanced: ["Fighter", "Cleric", "Wizard", "Rogue", "Ranger", "Fighter"],
  martial: ["Fighter", "Rogue", "Ranger", "Fighter", "Rogue", "Cleric"],
  casters: ["Cleric", "Wizard", "Cleric", "Wizard", "Ranger", "Wizard"]
};
// how the heroes come into the fight. tired: 60% of their hit points, no spell slots, Action Surge or Second Wind left.
// depleted: the same with 30% of their hit points.
const STATES = { fresh: null, tired: 0.6, depleted: 0.3 };
const pbOf = L => 2 + Math.floor((L - 1) / 4);
const primOf = L => L < 4 ? 3 : L < 8 ? 4 : 5;
const tierOf = L => 1 + (L >= 5) + (L >= 11) + (L >= 17);
function hero(cls, L) {
  const c = CLASSES[cls], P = primOf(L), pb = pbOf(L);
  const mods = { ...c.mods, [c.prim]: P };
  const save = {}; for (const k of ["str", "dex", "con", "int", "wis", "cha"]) save[k] = mods[k] + (c.saves.includes(k) ? pb : 0);
  const max = c.die + 2 + (L - 1) * (c.die / 2 + 1 + 2);
  const ac = cls === "Fighter" || cls === "Cleric" ? (L < 3 ? 18 : L < 6 ? 19 : 20) : cls === "Wizard" ? 15 : (L < 3 ? 11 : 12) + P;
  const slots = c.slots ? [...c.slots[L - 1]] : [];
  return { cls, L, P, pb, mods, save, max, hp: max, ac, melee: c.melee, die: c.die, hd: L, slotsMax: [...slots], slots, dead: false, down: false, stable: false,
    fails: 0, succ: 0, surge: cls === "Fighter" && L >= 2 ? (L >= 17 ? 2 : 1) : 0, wind: cls === "Fighter" ? 1 : 0, recovery: cls === "Wizard" ? 1 : 0, conc: null };
}
const slotLevels = h => h.slots.reduce((t, n, i) => t + n * (i + 1), 0);
const slotLevelsMax = h => h.slotsMax.reduce((t, n, i) => t + n * (i + 1), 0);
function party(size, L, { mix = "balanced", state = "fresh", potions = 0 } = {}) {
  if (!MIXES[mix] || !(state in STATES) || !(size >= 1 && size <= 6)) throw new Error("No such party: " + [size, mix, state].join(" "));
  return MIXES[mix].slice(0, size).map(cls => {
    const h = hero(cls, L), share = STATES[state];
    if (share) { h.hp = Math.ceil(h.max * share); h.slots = h.slots.map(() => 0); h.surge = h.wind = h.recovery = 0; }
    h.potions = potions; return h;
  });
}
function takeSlot(h, min, highest) {
  if (highest) { for (let i = h.slots.length - 1; i >= min - 1; i--) if (h.slots[i] > 0) { h.slots[i]--; return i + 1; } return 0; }
  for (let i = min - 1; i < h.slots.length; i++) if (h.slots[i] > 0) { h.slots[i]--; return i + 1; }
  return 0;
}
// ---------- creatures ----------
const ABIL = ["str", "dex", "con", "int", "wis", "cha"];
const abilMod = v => Math.floor(((Number(v) || 10) - 10) / 2);
const mean = terms => terms.reduce((t, x) => t + (x.k !== undefined ? x.k : x.n * (x.s + 1) / 2), 0);
const squares = (feet, least = 1) => Math.max(least, Math.floor((Number(feet) || 0) / 5));
// a plain damage type counts; one with conditions written around it is left out (encounter-play.js harm)
const types = list => new Set((Array.isArray(list) ? list : []).flatMap(v => String(v).toLowerCase().split(",").map(x => x.trim())));
const NUMBER = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6 };
const moveOf = m => ({ name: m.name, abil: m.abil, dc: m.dc, terms: m.dice ? parseExpr(m.dice) : null, half: !!m.half, cond: m.cond || "", rounds: m.rounds || 2, area: !!m.area, range: squares(m.range), once: !!m.once,
  targets: m.targets || 0, magic: !!m.magic, fury: m.fury || 0, recharge: m.recharge || 0 });

// Which attacks a Multiattack is made of, when its text says so ("one with its bite and two with its claws"); else null.
function planOf(text, attacks, n) {
  const plan = [], say = String(text || "").toLowerCase();
  for (const a of attacks) {
    const name = a.name.toLowerCase().replace(/s$/, "").replace(/[^a-z ]/g, "."), m = new RegExp("\\b(one|two|three|four|five|six)\\b(?: [a-z']+){0,3}? " + name + "s?\\b").exec(say);
    if (m) for (let i = 0; i < NUMBER[m[1]]; i++) plan.push(a);
  }
  return plan.length === n ? plan : null;
}
// p: a checked creature profile (creature-profiles.js); form: a creature form tag
function fromProfile(p, L, { heroes = 4, form } = {}) {
  const s = Profiles.stats(p, L, { heroes, form }), values = s.values || {}, notes = [], count = Math.max(1, s.attacks || 1);
  const attacks = s.attackList.filter(a => a.expr).map(a => ({ name: a.name, terms: parseExpr(a.expr), atk: a.bonus, ranged: a.kind === "ranged", reach: squares(a.kind === "ranged" ? a.range || 60 : a.reach || 5) }));
  const save = {}; for (const k of ABIL) save[k] = s.saves && s.saves[k] !== undefined ? s.saves[k] : abilMod((s.abilities || {})[k]);
  const moves = [], struck = [], told = (w, why) => notes.push(w.name + ": " + why);
  let regen = 0, magicResistance = false, multi = "";
  for (const w of s.powers || []) {
    const text = String(w.text || ""), heals = /^regeneration/i.test(w.name) && /regains? (\d+) hit points/i.exec(text);
    if (/^multiattack/i.test(w.name)) { multi = text; continue; }
    if (heals) { regen = Number(heals[1]); told(w, "only when played by the rules, and nothing the heroes do stops it"); continue; }
    if (/^magic resistance/i.test(w.name)) { magicResistance = true; told(w, "only when played by the rules"); continue; }
    const m = Moves.fromPower(w);
    if (m && (m.dice || m.cond)) { moves.push(moveOf({ ...m, recharge: w.recharge, fury: (w.cost || {})["Fury charges"] || 0 })); continue; }
    if (w.kind === "action" && w.attack && w.expr) { struck.push({ name: w.name, atk: w.bonus ?? s.atk, terms: parseExpr(w.expr), reach: squares(parseInt(w.range, 10) || 5) }); told(w, "only when played by the rules"); continue; }
    if (/spellcasting/i.test(w.name)) { told(w, "its spells are not played, so it is weaker here than at the table"); continue; }
    if (/^legendary resistance/i.test(w.name) || (w.kind === "passive" && /amphibious|camouflage|keen |speech|darkvision/i.test(w.name))) continue;
    if (w.kind !== "legendary") told(w, "not played");
  }
  const la = s.legendaryActions ?? values["Legendary actions (" + heroes + " heroes)"] ?? 0, lr = s.legendaryResistance ?? values["Legendary Resistance (" + heroes + " heroes)"] ?? 0;
  const strike = (s.powers || []).find(w => w.kind === "legendary" && w.expr && w.per === "round"), own = (s.powers || []).some(w => w.kind === "legendary");
  // a campaign's profile says what its legendary strike does; a stat block's legendary action is taken as one of its attacks
  const legend = la > 0 ? strike ? { terms: parseExpr(strike.expr), times: 1 } : !p.pools.length && !s.hpByHeroes && attacks[0] ? { terms: attacks[0].terms, times: Math.min(3, la) } : null : null;
  if (la > 0) notes.push("Legendary actions: " + (legend ? "only when played by the rules, as " + (legend.times > 1 ? legend.times + " attacks" : "one attack") + " a round" : "not played"));
  if (!attacks.length) notes.push("It has no attack that could be read");
  const plan = count > 1 && attacks.length > 1 ? planOf(multi, attacks, count) : null;
  return { name: s.name, L, hp: s.hp, max: s.hp, ac: s.ac, init: s.init || 0, speed: squares(Profiles.speedOf(s.speed) || 30), count, attacks, plan, save, moves, struck, regen, magicResistance, lr, legend, boss: !!s.hpByHeroes || la > 0, legendary: own || la > 0,
    also: !!s.powersWithAttacks, res: types((s.defenses || {}).resistances), imm: types((s.defenses || {}).damageImmunities), weak: types((s.defenses || {}).vulnerabilities), furies: moves.some(m => m.fury), notes };
}
// A stat block (one entry of catalogs/srd-5.1/monsters.json, or the data of a homebrew monster). One of form "levels" follows L.
function fromStatblock(raw, L, opts = {}) {
  const read = Statblock.check(raw);
  if (!read.data) throw new Error("The stat block of " + ((raw && raw.name) || "this monster") + " cannot be read: " + read.findings.filter(f => f.severity === "error").map(f => f.message).slice(0, 3).join(" "));
  const made = Statblock.compile(read.data), t = fromProfile(Profiles.check(made.profile, m => { throw new Error(m); }), L, opts);
  t.notes.push(...made.byHand);
  return t;
}
const plain = (name, L, x) => ({ name, L, max: x.hp, init: 0, speed: 6, count: 1, plan: null, save: {}, moves: [], struck: [], regen: 0, magicResistance: false, lr: 0, legend: null, boss: false, legendary: false, also: false,
  res: new Set(), imm: new Set(), weak: new Set(), furies: false, notes: [], ...x });
const claw = x => [{ name: "attack", terms: parseExpr(x.dmg), atk: x.atk, ranged: false, reach: 1 }];
// A scaling profile (app/monster-profiles) at level L, alone and at full strength, as a DM sets it down (scaling.js build).
// speed: the speed line of its campaign's note ("20 ft."); the profile has none, and without a line it walks 30 feet.
function fromScaling(p, L, { speed } = {}) {
  const b = Scaling.build(p, L), all = b.abilities.map(a => [a, Moves.fromDescription(a, L, b.dc)]), d = b.defenses || {};
  return plain(p.name, L, { hp: b.hp, ac: b.ac, init: b.init, speed: squares(Profiles.speedOf(speed) || 30), count: b.attacks, attacks: claw(b), save: b.saves, moves: all.filter(x => x[1]).map(x => moveOf(x[1])), res: types(d.resistances || d.resistance), imm: types(d.immunities || d.damageImmunities), weak: types(d.vulnerabilities),
    notes: [...all.filter(x => !x[1]).map(x => x[0].name + ": not played"), ...(b.spells ? ["Its spells are not played, so it is weaker here than at the table"] : [])] });
}
// A lair's whole group under the fair-fight ruling: N creatures share out one attack for each hero and round, one power for
// the whole fight, and the health of the group.
function lairGroup(p, L, heroes, N, { speed } = {}) {
  const b = Scaling.build(p, L), g = Scaling.group(L, heroes, N), pack = { P: g.P, struck: new Set(), round: 0, power: false };
  const moves = Scaling.fit(b.abilities.map(a => Moves.fromDescription(a, L, b.dc)).filter(Boolean), g).map(moveOf);
  return Array.from({ length: N }, () => fresh(plain(p.name, L, { hp: g.hp, ac: g.ac, init: b.init, speed: squares(Profiles.speedOf(speed) || 30), attacks: claw(g), save: b.saves, moves, pack })));
}
// One or two heroes at a table with no DM meet a third, or two thirds, of a fight written for three (server.js packEase).
const eased = (t, heroes) => { const share = heroes / 3, hp = Math.max(1, Math.round(t.max * share)); return heroes < 3 ? { ...t, hp, max: hp, ease: share } : t; };
const fresh = t => ({ ...t, used: new Set(), fury: 0 });
// A creature of any origin, told from its fields: "statLines" a creature profile, "baseAttributes" a scaling profile, else a
// stat block. An entry of a homebrew file ({ kind, name, data }) may be given whole.
function creature(source, L = 1, opts = {}) {
  if (!source || typeof source !== "object") throw new Error("There is no creature to play.");
  const data = source.data && typeof source.data === "object" ? { ...source.data, name: source.data.name || source.name } : source;
  let t = Array.isArray(data.statLines) ? fromProfile(Profiles.check(data, m => { throw new Error(m); }), L, opts) : data.baseAttributes ? fromScaling(data, L, opts) : fromStatblock(data, L, opts);
  if (opts.noDM && opts.heroes) t = eased(t, opts.heroes);
  return { name: t.name, notes: t.notes, template: t, make: () => fresh(t) };
}

// ---------- how many come ----------
// Spawn rules are those of encounter-spawn.js. now: what the campaigns' encounter tables roll today (encounters.js generate).
const SPAWN = Object.freeze({ now: Object.freeze({ schemaVersion: 1, spawn: Object.freeze({ mode: "dice", dice: { count: 1, sides: 4 }, rollPer: "hero", divisor: 2, divide: "each", rounding: "ceil", minimum: 1, maximum: { type: "fixed", count: 12 } }) }) });
const population = (R, heroes, rule = SPAWN.now, more = {}) => Spawn.roll(rule, { heroes, ...more }, n => d(R, n)).count;
// who the group is made of. who: [[anything, die], ...]: each kind rolls its die for its share (encounters.js mix)
function groupOf(R, total, who) {
  const roll = n => d(R, n), shares = who.length > 1 ? shareOut(total, who.map(([, die]) => roll(die)), roll) : [total];
  return who.flatMap(([x], i) => Array.from({ length: shares[i] }, () => x));
}

// ---------- one fight ----------
// opts: { R, stats, play: "app" | "rules", noDM, surprise: "heroes" | "foes", room: [columns, rows], maxRounds }
const HELD = ["incapacitated", "paralyzed", "stunned"], STUCK = ["restrained", "grappled", "paralyzed", "stunned"], SHAKY = ["frightened", "poisoned", "restrained", "prone", "blinded"], OPEN = ["restrained", "paralyzed", "stunned", "blinded"];
const apart = (a, b) => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));
function fight(party, foes, opts) {
  const { R, play = "app", noDM = false, surprise = null, room = [16, 12], maxRounds = 30 } = opts, st = opts.stats || newStats(), book = play === "rules";
  const alive = () => foes.filter(m => m.hp > 0), up = () => party.filter(h => !h.dead && !h.down);
  const bossFight = foes.some(m => m.boss), budget = new Map(party.map(h => [h, bossFight ? 99 : 1])), startHp = party.reduce((t, h) => t + (h.dead ? 0 : h.hp), 0);
  const [cols, rows] = room, mid = rows >> 1, all = [...party, ...foes], powerRound = new Map();
  let round = 0, dealt = 0, taken = 0;
  const has = (c, list) => list.some(k => c.conds.has(k));

  // ---- 1. places: the heroes come in together at one side, the creatures stand anywhere but near them (encounters.js squares)
  const full = (x, y, but) => all.some(c => c !== but && c.x === x && c.y === y && !(c.dead || (c.foe && c.hp <= 0)));
  for (const c of all) { c.x = c.y = -9; c.conds = new Map(); c.react = true; c.dodge = false; }
  for (const h of party) { h.sw = 0; h.hm = 0; h.sg = 0; h.conc = null; }
  party.forEach((h, i) => { h.x = h.melee ? 2 : 1; h.y = mid + (i % 2 ? 1 : -1) * ((i + 1) >> 1); });
  for (const m of foes) {
    m.foe = true;
    for (let k = 0; k < 200; k++) { const x = 1 + d(R, cols - 2), y = 1 + d(R, rows - 2); if (!full(x, y) && Math.hypot(x - 2, y - mid) > 4) { m.x = x; m.y = y; break; } }
    if (m.x < 0) { m.x = cols; m.y = mid; }
  }

  // ---- 2. initiative: one d20 each and one for all creatures of a name; ties by the higher modifier, then by name
  const shared = new Map();
  const order = all.map(c => {
    const mod = c.foe ? c.init : c.mods.dex, die = c.foe && shared.has(c.name) ? shared.get(c.name) : d(R, 20);
    if (c.foe) shared.set(c.name, die);
    return { c, mod, value: die + mod, name: c.name || c.cls };
  }).sort((a, b) => b.value - a.value || b.mod - a.mod || a.name.localeCompare(b.name)).map(o => o.c);
  // surprised: no turn in the first round, and no reaction until that turn has passed
  for (const c of all) if ((surprise === "heroes" && !c.foe) || (surprise === "foes" && c.foe)) { c.surprised = true; c.react = false; }

  // ---- hurting and healing
  function damageHero(h, amount, crit, source) {
    if (h.dead || amount <= 0) return;
    taken += Math.min(amount, h.hp);
    if (h.down) { h.fails += crit ? 2 : 1; h.stable = false; if (amount >= h.max || h.fails >= 3) die(h, source); return; }
    if (h.conc && d(R, 20) + h.save.con < Math.max(10, Math.floor(amount / 2))) { h.conc = null; h.sg = 0; h.hm = 0; }
    h.hp -= amount;
    if (h.hp > 0) return;
    const over = -h.hp; h.hp = 0; st.drops++;
    if (over >= h.max) return die(h, "massive damage");
    h.down = true; h.fails = 0; h.succ = 0; h.stable = false; h.conc = null; h.sg = 0; h.hm = 0; h.conds.clear();
  }
  function die(h, cause) { h.dead = true; h.down = false; h.hp = 0; h.conc = null; h.sg = 0; st.deaths.push(cause); }
  function heal(h, amount) { if (h.dead) return; h.down = false; h.fails = 0; h.succ = 0; h.stable = false; h.hp = Math.min(h.max, h.hp + amount); }
  function hurt(m, amount, type) {
    const v = m.imm.has(type) ? 0 : m.weak.has(type) ? amount * 2 : m.res.has(type) ? Math.floor(amount / 2) : amount, real = Math.min(m.hp, v);
    m.hp -= real; dealt += real;
    if (m.furies && real > 0 && type !== "fire" && m.furyRound !== round) { m.fury = Math.min(3, m.fury + 1); m.furyRound = round; }
  }
  const twoDice = (adv, dis) => { const a = d(R, 20); return adv === dis ? a : adv ? Math.max(a, d(R, 20)) : Math.min(a, d(R, 20)); };

  // ---- moving: nobody stops on a taken square; whoever leaves an enemy's reach is swung at, once a round for each enemy
  function go(c, x, y, safe) {
    if (x === c.x && y === c.y) return;
    const from = { x: c.x, y: c.y };
    if (!safe) for (const e of c.foe ? party : alive()) {
      if (!e.react || has(e, HELD) || (e.foe ? e.hp <= 0 : e.dead || e.down || !e.melee)) continue;
      const use = e.foe ? e.attacks.find(a => !a.ranged) : null, reach = e.foe ? use && use.reach : 1;
      if (!reach || apart(e, from) > reach || Math.max(Math.abs(e.x - x), Math.abs(e.y - y)) <= reach) continue;
      e.react = false; st.opportunity++;
      if (e.foe) monsterStrike(e, c, use); else weapon(e, c, e.pb + (e.cls === "Cleric" ? e.mods.str : e.P), dice(1, 8, e.cls === "Cleric" ? e.mods.str : e.P), "slashing");
      if (c.foe ? c.hp <= 0 : c.dead || c.down) return;
    }
    c.x = x; c.y = y;
  }
  // walks to the nearest free square within `reach` of the target, or as near as `steps` squares get; answers the steps left
  function approach(c, target, reach, steps, safe) {
    const far = apart(c, target); if (far <= reach) return steps;
    if (steps <= 0) return 0;
    let best = null, near = 99;
    if (far - reach <= steps) for (let x = Math.max(1, target.x - reach); x <= Math.min(cols, target.x + reach); x++) for (let y = Math.max(1, target.y - reach); y <= Math.min(rows, target.y + reach); y++) {
      const n = Math.max(Math.abs(c.x - x), Math.abs(c.y - y)); if (n < near && n <= steps && !full(x, y, c)) { near = n; best = [x, y]; }
    }
    if (!best) {
      let left = apart(c, target);
      for (let k = Math.min(steps, far - 1); k > 0 && !best; k--) {
        const x0 = c.x + Math.sign(target.x - c.x) * Math.min(k, Math.abs(target.x - c.x)), y0 = c.y + Math.sign(target.y - c.y) * Math.min(k, Math.abs(target.y - c.y));
        for (const [i, j] of [[0, 0], [0, 1], [0, -1], [1, 0], [-1, 0]]) { const x = x0 + i, y = y0 + j, n = Math.max(Math.abs(target.x - x), Math.abs(target.y - y)); if (x > 0 && y > 0 && x <= cols && y <= rows && n < left && Math.max(Math.abs(c.x - x), Math.abs(c.y - y)) <= steps && !full(x, y, c)) { best = [x, y]; left = n; break; } }
      }
      if (!best) return 0;
      near = steps;
    }
    go(c, best[0], best[1], safe);
    return Math.max(0, steps - near);
  }
  // steps back from the enemies beside it, as far as `steps` allow (after a Disengage)
  function retreat(h, steps) {
    let best = null, far = 1;
    for (let k = 0; k < 12; k++) { const x = Math.max(1, Math.min(cols, h.x + d(R, 2 * steps + 1) - steps - 1)), y = Math.max(1, Math.min(rows, h.y + d(R, 2 * steps + 1) - steps - 1)), n = Math.min(...alive().map(m => Math.max(Math.abs(m.x - x), Math.abs(m.y - y)))); if (n > far && !full(x, y, h)) { far = n; best = [x, y]; } }
    if (best) go(h, best[0], best[1], true);
  }
  const beside = h => alive().some(m => apart(m, h) <= 1);

  // ---- the creatures
  const ease = (m, n) => (m.ease ? Math.max(1, Math.round(n * m.ease)) : n);
  function monsterStrike(m, h, a, bonus = a.atk) {
    const crowded = a.ranged && up().some(x => apart(m, x) <= 1), nat = twoDice(has(h, OPEN), crowded || h.dodge), total = nat + bonus;
    if (nat === 1) return false;
    if (nat !== 20 && total < h.ac + (h.shield === round ? 5 : 0)) return false;
    // Shield, a reaction: when it turns this hit into a miss
    if (nat !== 20 && total < h.ac + 5 && h.cls === "Wizard" && h.react && h.slots[0] > 0 && h.hp < h.max * 0.6 && !has(h, HELD)) { h.slots[0]--; h.react = false; h.shield = round; st.shields++; return false; }
    const crit = nat === 20 || (has(h, ["paralyzed"]) && apart(m, h) <= 1);
    let amount = ease(m, roll(R, a.terms, crit));
    if (h.cls === "Rogue" && h.L >= 5 && h.react && !has(h, HELD)) { h.react = false; amount = Math.floor(amount / 2); } // Uncanny Dodge, a reaction
    damageHero(h, amount, crit, "a hit");
    return true;
  }
  function saveHero(h, abil, dc, extra) {
    if (has(h, ["paralyzed", "stunned"]) && (abil === "str" || abil === "dex")) return false;
    return twoDice(abil === "dex" && (h.dodge || extra), abil === "dex" && has(h, ["restrained"])) + h.save[abil] >= dc;
  }
  function usePower(m, w, targets) {
    if (w.once) m.used.add(w.name); if (w.fury) m.fury -= w.fury; powerRound.set(w.name, round); if (m.pack) m.pack.power = true;
    st.powers++;
    const amount = w.terms ? ease(m, roll(R, w.terms)) : 0;
    for (const h of targets) {
      const made = saveHero(h, w.abil, w.dc), evades = h.cls === "Rogue" && h.L >= 7 && w.abil === "dex" && w.half;
      const took = made ? (w.half && !evades ? Math.floor(amount / 2) : 0) : evades ? Math.floor(amount / 2) : amount;
      if (took) damageHero(h, took, false, "a power");
      if (!made && w.cond && !h.dead && !h.down) h.conds.set(w.cond, { rounds: w.rounds, abil: w.abil, dc: w.dc });
    }
  }
  // the power it uses now instead of attacking (play-powers.js pickMove): a limited one as soon as it reaches somebody, others
  // in every other round; at the app's table only one creature uses the same power in a round
  function pickPower(m, heroes) {
    if (m.pack && m.pack.power) return null;
    const usable = m.moves.filter(w => !m.used.has(w.name) && m.fury >= w.fury && (book || powerRound.get(w.name) !== round))
      .map(w => ({ w, targets: heroes.filter(h => apart(m, h) <= w.range && !(w.cond && !w.terms && h.conds.has(w.cond))) })).filter(x => x.targets.length);
    // by the rules a power is worth its turn when it does about as much as the attacks it takes the place of, or holds somebody
    const worth = x => x.w.cond || (x.w.terms && mean(x.w.terms) * Math.min(x.targets.length, x.w.area ? x.w.targets || 9 : 1) >= 0.8 * m.count * mean(m.attacks[0] ? m.attacks[0].terms : []));
    const pick = book ? usable.find(worth) : usable.find(x => x.w.once) || (round % 2 === 0 ? usable[0] : null);
    return pick && { w: pick.w, targets: pick.targets.slice(0, pick.w.area ? pick.w.targets || pick.targets.length : 1) };
  }
  function monsterTurn(m) {
    for (const h of up()) if (h.sg && apart(m, h) <= 3) { const a = roll(R, [{ n: h.sg, s: 8 }]); hurt(m, monsterSave(m, "wis", 8 + h.pb + h.P, false) ? Math.floor(a / 2) : a, "radiant"); if (m.hp <= 0) return; }
    if (book && m.regen) m.hp = Math.min(m.max, m.hp + m.regen);
    if (book) for (const w of m.moves) if (w.recharge && m.used.has(w.name) && d(R, 6) >= w.recharge) m.used.delete(w.name);
    const heroes = up().sort((a, b) => apart(m, a) - apart(m, b) || b.hp - a.hp); if (!heroes.length) return;
    const found = pickPower(m, heroes);
    if (found) { usePower(m, found.w, found.targets); if (!(m.also || (!book && noDM && m.legendary && party.length >= 3)) || !up().length) return; }
    let steps = up().some(h => h.sg && apart(m, h) <= 3) ? m.speed >> 1 : m.speed; const walk = steps;
    if (book) { const s = m.struck.find(w => !m.used.has(w.name) && mean(w.terms) >= 0.8 * m.count * mean(m.attacks[0] ? m.attacks[0].terms : [])), h = s && heroes.find(x => !x.down && !x.dead && apart(m, x) - s.reach <= steps); if (h) { m.used.add(s.name); steps = approach(m, h, s.reach, steps); if (m.hp > 0) monsterStrike(m, h, s); return; } }
    const melee = m.attacks.find(a => !a.ranged), shot = m.attacks.find(a => a.ranged), reach = melee ? melee.reach : 0;
    let left = m.count, target = null, use = null;
    if (m.pack) { // a lair's group: one attack for each hero in a round, shared out among the creatures still standing
      if (m.pack.round !== round) { m.pack.round = round; m.pack.struck.clear(); }
      const mates = alive().filter(x => x.pack === m.pack); left = Scaling.share(m.pack.P, mates.length, mates.indexOf(m), round);
    }
    while (left > 0 && m.hp > 0) {
      if (!target || target.down || target.dead || m.pack) {
        if (target && !m.pack && !book) return; // the app: what is left of its attacks when the hero falls is lost
        // the one it has in reach, else the nearest, else (one as near) the one with the most health
        const open = up().filter(h => !(m.pack && m.pack.struck.has(h))).sort((a, b) => (apart(m, a) > reach) - (apart(m, b) > reach) || apart(m, a) - apart(m, b) || b.hp - a.hp);
        target = open[0]; if (!target) return;
        use = melee && apart(m, target) <= reach ? melee : null;
        if (!use && melee && apart(m, target) - reach <= steps) { steps = approach(m, target, reach, steps); if (m.hp <= 0) return; if (apart(m, target) <= reach) use = melee; }
        if (!use && shot && apart(m, target) <= shot.reach) use = shot;
        if (!use && steps > 0) { approach(m, target, Math.max(1, reach), steps); steps = 0; if (m.hp <= 0) return; use = melee && apart(m, target) <= reach ? melee : shot && apart(m, target) <= shot.reach ? shot : null; }
        if (!use) { if (!found && left === m.count) { approach(m, target, Math.max(1, reach), walk); if (m.hp > 0) st.dashes++; } return; } // it reaches nobody: its action is a Dash
        if (m.pack) m.pack.struck.add(target);
      }
      const planned = book && m.plan ? m.plan[(m.count - left) % m.plan.length] : null;
      monsterStrike(m, target, planned && planned.ranged === use.ranged && planned.reach >= apart(m, target) ? planned : use);
      left--;
    }
  }
  function monsterSave(m, abil, dc, important) {
    const ok = twoDice(book && m.magicResistance, false) + (m.save[abil] || 0) >= dc;
    if (!ok && book && important && m.lr > 0) { m.lr--; st.lrUsed++; return true; }
    return ok;
  }

  // ---- the heroes
  const resists = (m, type) => m.imm.has(type) || m.res.has(type);
  function weapon(h, m, bonus, terms, type, { crit = 20, extra = null, ranged = false, far = false } = {}) {
    const nat = twoDice(false, has(h, SHAKY) || far || (ranged && beside(h)));
    if (nat === 1 || (nat < crit && nat + bonus < m.ac)) return false;
    hurt(m, roll(R, terms, nat >= crit) + (extra ? roll(R, extra, nat >= crit) : 0), type); return true;
  }
  // The creatures an area catches. With a hero in the thick of it the spell is placed at the edge and catches two at most.
  function caught(h, range, radius) {
    let best = [];
    for (const c of alive()) if (apart(h, c) <= range) { const list = alive().filter(m => apart(m, c) <= radius).sort((a, b) => apart(a, c) - apart(b, c)), cut = up().some(x => apart(x, c) <= radius) ? list.slice(0, 2) : list; if (cut.length > best.length) best = cut; }
    return best;
  }
  function burst(h, list, terms, abil, type) {
    const a = roll(R, terms) + (h.L >= 10 ? h.P : 0);
    for (const m of list) hurt(m, monsterSave(m, abil, 8 + h.pb + h.P, true) ? Math.floor(a / 2) : a, type);
  }
  const weakest = list => list.reduce((x, y) => (!x || y.hp < x.hp ? y : x), null);
  function heroTurn(h) {
    h.react = true; h.dodge = false;
    if (h.down) {
      if (h.stable) return;
      const r = d(R, 20);
      if (r === 20) { heal(h, 1); return; }
      if (r === 1) h.fails += 2; else if (r >= 10) h.succ++; else h.fails++;
      if (h.fails >= 3) die(h, "death saves"); else if (h.succ >= 3) h.stable = true;
      return;
    }
    if (has(h, HELD)) return;
    let steps = has(h, STUCK) ? 0 : 6;
    const foesNow = alive(), many = foesNow.length >= 2, hurtBadly = party.reduce((t, x) => t + x.hp, 0) < party.reduce((t, x) => t + x.max, 0) / 2;
    // one spell slot for each caster in an ordinary fight, a second when it goes badly
    const spend = () => { const b = budget.get(h) + (hurtBadly && !h.more ? 1 : 0); if (b <= 0) return false; if (budget.get(h) > 0) budget.set(h, budget.get(h) - 1); else h.more = true; return true; };
    const helper = party.find(x => x.cls === "Cleric" && !x.dead && !x.down && x.slots.some(n => n > 0));
    // Use an Object: a healing potion for a dying ally when no cleric can help. Help: stabilizing one who is about to die.
    const dying = party.filter(x => x.down && !x.dead && !x.stable).sort((a, b) => b.fails - a.fails)[0];
    if (dying && !helper && apart(h, dying) - 1 <= steps) {
      if (h.potions > 0) { approach(h, dying, 1, steps); if (h.down || h.dead) return; h.potions--; st.potions++; heal(dying, roll(R, [{ n: 2, s: 4 }, { k: 2 }])); return; }
      if (dying.fails === 2) { approach(h, dying, 1, steps); if (h.down || h.dead) return; if (d(R, 20) + h.mods.wis >= 10) dying.stable = true; st.rescues++; return; }
    }
    if (h.cls === "Fighter") {
      if (h.hp < h.max / 2 && h.wind > 0) { h.wind--; h.hp = Math.min(h.max, h.hp + d(R, 10) + h.L); } // a bonus action
      let n = h.L >= 20 ? 4 : h.L >= 11 ? 3 : h.L >= 5 ? 2 : 1;
      const crit = h.L >= 15 ? 18 : h.L >= 3 ? 19 : 20;
      const near = () => { const a = alive(), can = a.filter(m => apart(h, m) - 1 <= steps && (apart(h, m) <= 1 || !beside(h))); return can.length ? weakest(can.some(m => apart(h, m) <= 1) ? can.filter(m => apart(h, m) <= 1) : can) : a.sort((x, y) => apart(h, x) - apart(h, y))[0]; };
      let surged = false;
      for (let i = 0; i < n; i++) {
        const t = near(); if (!t) break;
        steps = approach(h, t, 1, steps); if (h.down || h.dead) return;
        if (apart(h, t) <= 1) { if (!surged && h.surge > 0 && (round <= 2 || bossFight)) { surged = true; h.surge--; n *= 2; } weapon(h, t, h.pb + h.P, dice(1, 8, h.P + 2), "slashing", { crit }); }
        else weapon(h, t, h.pb + h.P, dice(1, 6, h.P), "piercing", { crit, ranged: true, far: apart(h, t) > 6 }); // a thrown javelin
      }
    } else if (h.cls === "Rogue") {
      // Cunning Action: Disengage as a bonus action, out of reach, and a shot; Sneak Attack needs a friend beside the target
      if (beside(h) && h.L >= 2 && steps) retreat(h, steps);
      const engaged = foesNow.filter(m => up().some(x => x !== h && apart(x, m) <= 1)), t = weakest(engaged.length ? engaged : foesNow), bad = has(h, SHAKY) || beside(h);
      weapon(h, t, h.pb + h.P, dice(1, 6, h.P), "piercing", { ranged: true, far: apart(h, t) > 16, extra: engaged.length && !bad ? [{ n: Math.ceil(h.L / 2), s: 6 }] : null });
    } else if (h.cls === "Ranger") {
      if (!h.hm && h.slots.length && (bossFight || many) && spend() && takeSlot(h, 1)) { h.hm = 1; h.conc = "mark"; }
      let slayer = h.L >= 3;
      for (let i = 0; i < (h.L >= 5 ? 2 : 1); i++) {
        const close = alive().filter(m => apart(h, m) <= 1), t = weakest(close.length ? close : alive()); if (!t) break;
        const extra = []; if (h.hm) extra.push({ n: 1, s: 6 }); if (slayer && t.hp < t.max) { extra.push({ n: 1, s: 8 }); slayer = false; }
        weapon(h, t, h.pb + h.P + (close.length ? 0 : 2), dice(1, close.length ? 6 : 8, h.P), "piercing", { ranged: !close.length, extra: extra.length ? extra : null });
      }
    } else if (h.cls === "Cleric") {
      const t = foesNow.sort((x, y) => apart(h, x) - apart(h, y))[0], downed = party.find(x => x.down && !x.dead && apart(h, x) <= 12);
      approach(h, t, h.sg || h.L >= 5 ? 2 : 3, steps); if (h.down || h.dead) return;
      // one spell of a slot a turn: beside a bonus action spell only a cantrip is cast
      let bonus = false, action = false;
      if (downed) { const sl = takeSlot(h, 1); if (sl) { heal(downed, roll(R, [{ n: sl, s: 4 }]) + h.P + 2 + sl); bonus = true; st.heals++; } }
      if (!bonus && h.L >= 5 && !h.sg && (bossFight || many) && h.slots.slice(2).some(n => n > 0) && spend()) { h.sg = takeSlot(h, 3, bossFight); h.conc = "guardians"; action = true; }
      else if (!bonus && h.L >= 3 && !h.sw && (bossFight || many) && h.slots.slice(1).some(n => n > 0) && spend()) h.sw = takeSlot(h, 2);
      if (h.sw && !bonus) { const m = weakest(alive()); weapon(h, m, h.pb + h.P, [{ n: 1 + Math.floor((h.sw - 2) / 2), s: 8 }, { k: h.P }], "force"); }
      if (!action) { const m = weakest(alive().filter(m => apart(h, m) <= 12)); if (m) { const a = roll(R, [{ n: tierOf(h.L), s: 8 }]); if (!monsterSave(m, "dex", 8 + h.pb + h.P, false)) hurt(m, a, "radiant"); } }
    } else if (h.cls === "Wizard") {
      const cold = foesNow.every(x => resists(x, "fire")), slot = n => h.slots.slice(n - 1).some(x => x > 0), m = weakest(foesNow);
      if (many) {
        const ball = h.L >= 5 && !cold && slot(3) ? caught(h, 30, 4) : [], clap = h.L >= 3 && slot(2) ? caught(h, 12, 2) : [], hands = !cold && slot(1) ? caught(h, 2, 2).slice(0, 2) : [];
        if (h.L >= 17 && h.slots[8] > 0 && bossFight) { h.slots[8]--; const list = caught(h, 200, 8); burst(h, list, [{ n: 20, s: 6 }], "dex", "fire"); burst(h, list, [{ n: 20, s: 6 }], "dex", "bludgeoning"); return; }
        if (ball.length >= 2 && spend()) { burst(h, ball, [{ n: 8 + takeSlot(h, 3, bossFight) - 3, s: 6 }], "dex", "fire"); return; }
        if (ball.length < 2 && clap.length >= 2 && spend()) { burst(h, clap, [{ n: 3 + takeSlot(h, 2, bossFight) - 2, s: 8 }], "con", "thunder"); return; }
        if (h.L < 3 && hands.length >= 2 && spend()) { burst(h, hands, [{ n: 3 + takeSlot(h, 1) - 1, s: 6 }], "dex", "fire"); return; }
      } else if (bossFight || m.hp > 30) {
        if (h.L >= 3 && !resists(m, "fire") && slot(2) && spend()) { const sl = takeSlot(h, 2, bossFight); for (let i = 0; i < sl + 1 && m.hp > 0; i++) weapon(h, m, h.pb + h.P, dice(2, 6, h.L >= 10 && i === 0 ? h.P : 0), "fire", { ranged: true }); return; }
        if (slot(1) && spend()) { const sl = takeSlot(h, 1, bossFight); for (let i = 0; i < sl + 2; i++) hurt(m, d(R, 4) + 1 + (h.L >= 10 && i === 0 ? h.P : 0), "force"); return; }
      }
      const ray = resists(m, "fire") && !resists(m, "cold");
      weapon(h, m, h.pb + h.P, [{ n: tierOf(h.L), s: ray ? 8 : 10 }, { k: h.L >= 10 ? h.P : 0 }], ray ? "cold" : "fire", { ranged: true });
    }
  }
  // what wears off at the end of a hero's turn: after its rounds, or with a new save
  function turnEnds(h) {
    if (h.down || h.dead) return;
    for (const [name, x] of [...h.conds]) if (--x.rounds <= 0 || saveHero(h, x.abil, x.dc)) h.conds.delete(name);
  }

  // ---- 3. turns, round after round
  let outcome = "unresolved";
  const over = () => (!alive().length ? "win" : !up().length ? "defeat" : null); // every hero down at once is a defeat of the party
  while (round < maxRounds && outcome === "unresolved") {
    round++;
    for (const c of order) {
      if (c.foe ? c.hp <= 0 : c.dead) continue;
      if (c.surprised) { c.surprised = false; c.react = true; continue; }
      if (c.foe) { c.react = true; monsterTurn(c); } else { heroTurn(c); turnEnds(c); }
      const end = over(); if (end) { outcome = end; break; }
      // legendary actions, at the end of another creature's turn
      if (book && !c.foe) for (const m of alive()) if (m.legend) {
        m.spent = m.spentRound === round ? m.spent + 1 : 1; m.spentRound = round; if (m.spent > m.legend.times) continue;
        const a = m.attacks.find(x => !x.ranged) || m.attacks[0], h = up().sort((x, y) => apart(m, x) - apart(m, y))[0];
        if (h && apart(m, h) - a.reach <= m.speed >> 1) { approach(m, h, a.reach, m.speed >> 1, true); monsterStrike(m, h, { ...a, terms: m.legend.terms }); }
      }
      const late = over(); if (late) { outcome = late; break; }
    }
  }
  // after a fight the dying are looked after by their friends; what lasts for a fight ends
  for (const h of party) { if (h.down && !h.dead && outcome !== "defeat") h.stable = true; h.conc = null; h.sg = h.sw = h.hm = 0; h.more = false; h.shield = 0; h.conds.clear(); }
  return { outcome, rounds: round, dealt, taken, hpLost: startHp - party.reduce((t, h) => t + (h.dead ? 0 : h.hp), 0) };
}

// ---------- rests ----------
function partyState(party) {
  const lv = party.filter(h => !h.dead);
  const hp = lv.reduce((t, h) => t + h.hp, 0) / Math.max(1, lv.reduce((t, h) => t + h.max, 0));
  const sMax = lv.reduce((t, h) => t + slotLevelsMax(h), 0), sNow = lv.reduce((t, h) => t + slotLevels(h), 0);
  return { hp, slots: sMax ? sNow / sMax : 1, slotLevels: sNow, slotMax: sMax, hpNow: lv.reduce((t, h) => t + h.hp, 0), hpMax: lv.reduce((t, h) => t + h.max, 0) };
}
function shortRest(party, R) {
  for (const h of party) {
    if (h.dead) continue;
    if (h.down) { h.down = false; h.stable = false; h.hp = Math.max(h.hp, 1); }
    while (h.hd > 0 && h.hp < h.max * 0.85) { h.hd--; h.hp = Math.min(h.max, h.hp + d(R, h.die) + 2); }
    if (h.cls === "Fighter") { h.surge = h.L >= 2 ? (h.L >= 17 ? 2 : 1) : 0; h.wind = 1; }
    if (h.cls === "Wizard" && h.recovery > 0) { h.recovery = 0; let budget = Math.ceil(h.L / 2); for (let i = Math.min(5, h.slots.length) - 1; i >= 0 && budget > 0; i--) while (h.slots[i] < h.slotsMax[i] && budget >= i + 1) { h.slots[i]++; budget -= i + 1; } }
  }
}
// play "app": the tabletop gives every Hit Die back; "rules": half of them (SRD 5.1)
function longRest(party, play = "app") {
  for (const h of party) {
    if (h.dead) continue;
    h.down = false; h.stable = false; h.hp = h.max; h.hd = play === "rules" ? Math.min(h.L, h.hd + Math.max(1, Math.floor(h.L / 2))) : h.L; h.slots = [...h.slotsMax];
    if (h.cls === "Fighter") { h.surge = h.L >= 2 ? (h.L >= 17 ? 2 : 1) : 0; h.wind = 1; }
    if (h.cls === "Wizard") h.recovery = 1;
  }
}
function levelUp(party, L) {
  return party.map(h => {
    if (h.dead || h.L === L) return h;
    const n = hero(h.cls, L), lostHp = h.max - h.hp;
    n.hp = Math.max(h.down ? 0 : 1, n.max - lostHp); n.down = h.down; n.stable = h.stable; n.hd = Math.min(L, h.hd + (L - h.L));
    n.slots = n.slotsMax.map((m, i) => Math.max(0, m - ((h.slotsMax[i] || 0) - (h.slots[i] || 0))));
    n.surge = h.surge; n.wind = h.wind; n.recovery = h.recovery; n.potions = h.potions; return n;
  });
}
// ---------- many fights ----------
function newStats() { return { drops: 0, deaths: [], heals: 0, shields: 0, lrUsed: 0, rescues: 0, potions: 0, opportunity: 0, powers: 0, dashes: 0 }; }
const quant = (arr, q) => { if (!arr.length) return 0; const s = [...arr].sort((a, b) => a - b); return s[Math.min(s.length - 1, Math.floor(q * (s.length - 1) + 0.5))]; };
const sum = (list, f) => list.reduce((t, x) => t + f(x), 0);
// One fight's numbers, for measure and series.
function play(heroes, foes, R, opts = {}) {
  const stats = newStats(), max = sum(heroes, h => h.max), slotsMax = sum(heroes, slotLevelsMax), slots = sum(heroes, slotLevels), r = fight(heroes, foes, { R, stats, ...opts });
  return { outcome: r.outcome, rounds: r.rounds, foes: foes.length, knockouts: stats.drops, downAtEnd: heroes.filter(h => h.down || h.dead).length, deaths: stats.deaths.length, hpLost: r.hpLost / max,
    slots: slotsMax ? (slots - sum(heroes, slotLevels)) / slotsMax : 0, potions: stats.potions, taken: r.taken / r.rounds, dealt: r.dealt / r.rounds };
}
function summary(list) {
  const n = list.length, avg = k => sum(list, x => x[k]) / n, share = o => 100 * list.filter(x => x.outcome === o).length / n, counts = {};
  for (const x of list) counts[x.foes] = (counts[x.foes] || 0) + 1;
  return { fights: n, win: share("win"), defeat: share("defeat"), unresolved: share("unresolved"), knockouts: avg("knockouts"), downAtEnd: avg("downAtEnd"), deaths: avg("deaths"), rounds: avg("rounds"), rounds95: quant(list.map(x => x.rounds), 0.95),
    hpLost: 100 * avg("hpLost"), slots: 100 * avg("slots"), potions: avg("potions"), foes: avg("foes"), counts: Object.fromEntries(Object.entries(counts).map(([k, v]) => [k, 100 * v / n])), damageToHeroes: avg("taken"), damageToFoes: avg("dealt") };
}
// party: () => heroes, or the options of party() with size and level; foes: R => creatures. seed: any text.
function measure({ party: who, foes, fights = 1000, seed = "", ...opts }) {
  const R = rng(hashSeed(String(seed))), make = typeof who === "function" ? who : () => party(who.size, who.level, who), list = [];
  for (let i = 0; i < fights; i++) { const heroes = make(); list.push(play(heroes, foes(R), R, opts)); }
  return summary(list);
}

// Fights one after another by one party. fights: [{ foes: R => creatures, level, major, rest }]; rests: how the party recovers.
//   none    nothing, but whoever is down wakes with 1 hit point
//   short   a short rest after every fight that hurt them (Hit Dice run out)
//   major   as short, and a long rest before a fight that is marked major
//   places  only where the way there has a place for it: a fight's rest says what can be had before it, "short" or "long"
//   needed  a long rest below half their hit points or a third of their spell slots, else a short rest below 70%
const RESTS = ["none", "short", "major", "needed", "places"];
function series({ party: who, fights, rests = "short", runs = 500, seed = "", ...opts }) {
  if (!RESTS.includes(rests)) throw new Error("No such way to rest: " + rests);
  const R = rng(hashSeed(String(seed))), each = fights.map(() => ({ met: 0, won: 0 })), log = fights.map(() => []), rested = { short: 0, long: 0 };
  let through = 0, whole = 0, deaths = 0, potions = 0;
  for (let i = 0; i < runs; i++) {
    let heroes = typeof who === "function" ? who() : party(who.size, fights[0].level || who.level, who), lost = 0, over = false;
    const long = () => { longRest(heroes, opts.play); rested.long++; }, short = () => { shortRest(heroes, R); rested.short++; };
    for (const [k, f] of fights.entries()) {
      if (f.level) heroes = levelUp(heroes, f.level);
      if (k) {
        const s = partyState(heroes);
        if (rests === "places") {
          const hurt = s.hp < 0.95 || heroes.some(h => h.down);
          if (f.rest === "long" && (hurt || s.slots < 0.8)) long(); else if (f.rest === "short" && hurt) short();
        } else if (rests === "major" && f.major) long();
        else if (rests === "needed" && (s.hp < 0.5 || s.slots < 1 / 3)) long();
        else if (rests !== "none" && (s.hp < (rests === "needed" ? 0.7 : 0.95) || heroes.some(h => h.down))) short();
        for (const h of heroes) if (h.down) { h.down = false; h.stable = false; h.hp = 1; }
      }
      each[k].met++;
      const standing = heroes.filter(h => !h.dead), r = play(standing, f.foes(R), R, opts); log[k].push(r); lost += r.deaths; potions += r.potions;
      if (r.outcome !== "win") { over = true; break; }
      each[k].won++;
    }
    deaths += lost; if (!over) { through++; if (!lost) whole++; }
  }
  return { runs, through: 100 * through / runs, whole: 100 * whole / runs, deaths: deaths / runs, potions: potions / runs, shortRests: rested.short / runs, longRests: rested.long / runs,
    after: each.map(x => 100 * x.won / runs), fights: log.map(l => l.length ? summary(l) : null) };
}

module.exports = Object.freeze({ BASE_SEED, STATES, MIXES, SPAWN, RESTS, CLASSES, rng, hashSeed, parseExpr, roll, d, hero, party, slotLevels, slotLevelsMax, fromProfile, fromStatblock, fromScaling, lairGroup, eased, creature, fresh,
  population, groupOf, fight, newStats, measure, series, partyState, shortRest, longRest, levelUp });
