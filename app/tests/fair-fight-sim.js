"use strict";
// Diabolic VTT - a lair fight of the fair-fight ruling played out with dice and nothing else, for the tests: the group's
// numbers (client/scaling.js), its one power (engine/monster-moves.js through Scaling.fit), one attack on each hero in a
// round, the lair's trap in round 3. The heroes are plain ones of four classes with no healing; a Cleric and a Wizard cast a
// spell from a slot in each of the first three rounds and a cantrip after, so the result leans to the hard side. Pure: no server, no clock; the dice come from the seed.
const Scaling = require("../client/scaling.js");
const Moves = require("../engine/monster-moves.js");

function dice(seed) { // mulberry32
  let a = seed >>> 0;
  const next = () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const d = n => 1 + Math.floor(next() * n);
  const roll = expr => { const m = /^(\d+)d(\d+)([+-]\d+)?$/.exec(expr); if (!m) return Number(expr) || 0; let s = Number(m[3]) || 0; for (let i = 0; i < Number(m[1]); i++) s += d(Number(m[2])); return Math.max(0, s); };
  return { d, roll, pick: list => list[Math.floor(next() * list.length)] };
}
const CLASSES = ["Fighter", "Cleric", "Rogue", "Wizard"];
// a plain hero of a class at a level: what it has to be hit, to hit and to save with
function hero(cls, L) {
  const prof = 2 + Math.floor((L - 1) / 4), mod = L < 4 ? 3 : L < 8 ? 4 : 5, cantrip = L < 5 ? 1 : L < 11 ? 2 : 3;
  const base = { Fighter: { hd: 10, con: 2, ac: 18, saves: ["str", "con"], swings: L < 5 ? 1 : L < 11 ? 2 : 3, dmg: `1d8+${mod + 2}` },
    Cleric: { hd: 8, con: 2, ac: 18, saves: ["wis", "cha"], swings: 1, dmg: `${cantrip}d8${L >= 8 ? "+" + mod : ""}`, spell: `${3 + Math.ceil(L / 4)}d6` },
    Rogue: { hd: 8, con: 1, ac: 12 + mod, saves: ["dex", "int"], swings: 1, dmg: `${1 + Math.ceil(L / 2)}d6+${mod}` },
    Wizard: { hd: 6, con: 1, ac: 13 + Math.min(mod, 3), saves: ["int", "wis"], swings: 1, dmg: `${cantrip}d10`, spell: `${2 + Math.ceil(L / 3)}d8` } }[cls];
  const hp = base.hd + (L - 1) * (base.hd / 2 + 1) + base.con * L;
  return { cls, L, hp, max: hp, ac: base.ac, atk: prof + mod, swings: base.swings, dmg: base.dmg, spell: base.spell || "", save: abil => (base.saves.includes(abil) ? prof + 2 : 1), conds: [] };
}
// the moves of a creature profile at a level, as the fight would use them
function movesOf(profile, g) {
  return Scaling.fit((profile.abilities || []).map(a => Moves.fromDescription(a, g.L, g.dc)).filter(Boolean), g);
}
const STOPS = ["paralyzed", "stunned", "incapacitated"], HINDERS = ["frightened", "poisoned", "blinded", "restrained", "prone"];
// One fight: { rounds, downs, lost, stuck }. party: class names; profile: a creature profile; trap: the lair has a hard trap.
function fight({ profile, N, L, party, seed, trap = true, limit = 40 }) {
  const D = dice(seed), g = Scaling.group(L, party.length, N), heroes = party.map(c => hero(c, L)), foes = Array.from({ length: g.N }, () => ({ hp: g.hp }));
  const moves = movesOf(profile, g), up = () => heroes.filter(h => h.hp > 0), alive = () => foes.filter(f => f.hp > 0);
  const d20 = edge => { const a = D.d(20), b = D.d(20); return edge > 0 ? Math.max(a, b) : edge < 0 ? Math.min(a, b) : a; };
  let downs = 0, power = moves.length > 0, round = 0;
  let guard = heroes.length === 1; // a hero alone has the companion's guard once: 1d6 + proficiency bonus off the blow that would drop them
  const hurt = (h, n) => { if (n <= 0 || h.hp <= 0) return; if (guard && n >= h.hp) { guard = false; n = Math.max(0, n - D.d(6) - 2 - Math.floor((h.L - 1) / 4)); } h.hp -= n; if (h.hp <= 0) { h.hp = 0; downs++; } };
  const suffer = (h, move, amount) => {
    const made = d20(0) + h.save(move.abil) >= move.dc;
    hurt(h, made ? (move.half ? Math.floor(amount / 2) : 0) : amount);
    if (!made && move.cond && h.hp > 0) h.conds.push(move.cond);
  };
  while (round < limit) {
    round++;
    for (const h of up()) { // the heroes' turns
      const held = h.conds.some(c => STOPS.includes(c)) || (h.conds.includes("charmed") && alive().length < 2), edge = h.conds.some(c => HINDERS.includes(c)) ? -1 : 0;
      h.conds = [];
      if (held) continue;
      for (let i = 0; i < h.swings; i++) {
        const f = alive()[0]; if (!f) break;
        const r = d20(edge);
        if (r !== 1 && (r === 20 || r + h.atk >= g.ac)) { const dmg = h.spell && round <= 3 ? h.spell : h.dmg; f.hp -= D.roll(dmg) + (r === 20 ? D.roll(dmg.replace(/[+-]\d+$/, "")) : 0); }
      }
    }
    if (!alive().length) return { rounds: round, downs, lost: false, stuck: false };
    // the lair's own part: its hard trap, once, on one hero
    if (trap && round === 3 && up().length) suffer(D.pick(up()), { abil: "dex", dc: g.trap, half: false, cond: "" }, D.roll(g.dmg));
    // the creatures' turns: one power for the whole group in the fight, and no hero struck twice in a round
    const struck = [], standing = alive();
    standing.forEach((f, i) => {
      if (power && round === 1 && i === 0) {
        power = false;
        const move = D.pick(moves), amount = move.dice ? D.roll(move.dice) : 0, at = up();
        for (const h of move.area ? at.slice(0, move.targets) : at.length ? [D.pick(at)] : []) suffer(h, move, amount);
        return;
      }
      for (let k = Scaling.share(g.P, standing.length, i, round); k > 0; k--) {
        const free = Scaling.unstruck(heroes.map((h, n) => n).filter(n => heroes[n].hp > 0), struck); if (!free.length) break;
        const n = D.pick(free), h = heroes[n]; struck.push(n);
        const r = d20(h.conds.some(c => STOPS.includes(c) || c === "restrained" || c === "blinded" || c === "prone") ? 1 : 0);
        if (r !== 1 && (r === 20 || r + g.atk >= h.ac)) hurt(h, D.roll(g.dmg) + (r === 20 ? D.roll(g.dmg.replace(/[+-]\d+$/, "")) : 0));
      }
    });
    if (!up().length) return { rounds: round, downs, lost: true, stuck: false };
  }
  return { rounds: round, downs, lost: true, stuck: true };
}
// Many fights of one configuration: the party is P heroes, the classes taking turns from fight to fight.
function many({ profile, N, L, P, fights, seed = 1 }) {
  let rounds = 0, downs = 0, lost = 0, long = 0, stuck = 0;
  for (let i = 0; i < fights; i++) {
    const party = Array.from({ length: P }, (x, k) => CLASSES[(i + k) % CLASSES.length]);
    const r = fight({ profile, N, L, party, seed: seed * 7919 + i * 104729 + N * 31 + L * 131 + P * 17 });
    rounds += r.rounds; downs += r.downs; if (r.lost) lost++; if (r.rounds > 10) long++; if (r.stuck) stuck++;
  }
  return { fights, rounds: rounds / fights, downs: downs / fights, lost: lost / fights, long: long / fights, stuck };
}
module.exports = { fight, many, hero, movesOf, CLASSES };
