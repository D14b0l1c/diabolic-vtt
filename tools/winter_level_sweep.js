"use strict";
// Winter Wonderland, how hard the groups that wait on arrival are at each level, rerunnable from the repository root:
//   node tools/winter_level_sweep.js                      levels 7 to 13, two to six heroes, Markdown on standard output
//   node tools/winter_level_sweep.js --compare DIR        the same fights with the creature profiles in DIR beside them
//   node tools/winter_level_sweep.js --damage 10=1d10+2   the same fights with other basic attack dice at one level
//   --place NAME          one place only ("Village roads", "Grand Workshop", "Hall of Silent Bells")
//   --fights N (1000)   --json FILE
// The fights, heroes and policies are those of winter_attrition.js (its MODEL notes apply). The groups are the tabletop's own:
// each hero rolls 1d4, halved, one or two creatures (engine/encounters.js), at most one Corrupted Elf for each hero.
const fs = require("node:fs");
const path = require("node:path");
const W = require("./winter_attrition.js");
const Profiles = require("../app/engine/creature-profiles.js");
const { mix } = require("../app/engine/encounters.js");

const HERE = path.join(__dirname, "..", "campaigns", "winter-wonderland", "content", "monster-profiles");
const PARTIES = { 2: ["Fighter", "Cleric"], 3: W.PARTY[3], 4: W.PARTY[4], 5: W.PARTY[5], 6: [...W.PARTY[5], "Fighter"] };
// the creatures whose levels 8 to 12 were smoothed on 2026-12-28 (Planning note Monster Validation); --damage changes these
const SMOOTHED = ["Corrupted Elf", "Gift Mimic", "Corrupted Nutcracker", "Avarice Golem", "Screaming Caroller", "Frostwind Specter", "Weeping Harpy"];
const FORMS = ["spirit", "air", "fire", "earth", "water"];
// who shares a map, with the dice that say how much of the group each one is (content/encounters.json)
const PLACES = [
  { name: "Village roads", who: [["Corrupted Elf", 4]], perHero: 1 },
  { name: "Grand Workshop", who: [["Gift Mimic", 4], ["Corrupted Nutcracker", 3], ["Avarice Golem", 2]] },
  { name: "Hall of Silent Bells", who: [["Screaming Caroller", 4], ["Frostwind Specter", 3], ["Weeping Harpy", 3]] }
];
// fresh: a full rest. tired: 60% of their hit points and no spell slots, Action Surge or Second Wind left.
const STATES = ["fresh", "tired"];

function load(dir, damage = {}) {
  const out = new Map();
  for (const f of fs.readdirSync(dir).filter(f => f.endsWith(".json")).sort()) {
    const raw = JSON.parse(fs.readFileSync(path.join(dir, f), "utf8"));
    if (SMOOTHED.includes(raw.name))
      for (const [L, dice] of Object.entries(damage)) raw.statLines.push({ levels: L, damage: { [raw.attacks[0].damage]: dice } });
    out.set(raw.name, Profiles.check(raw, m => { throw new Error(m); }));
  }
  return out;
}
function group(place, heroes, R) {
  const roll = n => 1 + Math.floor(R() * n);
  let total = 0; for (let i = 0; i < heroes; i++) total += Math.max(1, Math.round(roll(4) / 2));
  if (place.perHero) total = Math.min(total, place.perHero * heroes);
  const shares = place.who.length > 1 ? mix(Math.min(12, total), place.who.map(([, die]) => roll(die)), roll) : [total];
  return place.who.flatMap(([name], i) => Array.from({ length: shares[i] }, () => name));
}
function run(from, place, L, heroes, state, n) {
  const R = W.rng(W.hashSeed([place.name, L, heroes, state].join("|")));
  let win = 0, down = 0, dead = 0, rounds = 0, lost = 0, count = 0;
  for (let i = 0; i < n; i++) {
    const party = PARTIES[heroes].map(c => W.hero(c, L)), max = party.reduce((t, h) => t + h.max, 0);
    if (state === "tired") for (const h of party) { h.hp = Math.ceil(h.max * 0.6); h.slots = h.slots.map(() => 0); h.surge = h.wind = h.recovery = 0; }
    const foes = group(place, heroes, R).map(name => W.makeMonster(name, L, heroes, { from, form: name === "Corrupted Elf" ? FORMS[Math.floor(R() * 5)] : undefined }));
    const stats = W.newStats(), r = W.fight(party, foes, { R, stats });
    if (r.outcome === "win") win++;
    down += party.filter(h => h.down || h.dead).length; dead += stats.deaths.length; rounds += r.rounds; lost += r.hpLost / max; count += foes.length;
  }
  return { place: place.name, L, heroes, state, foes: count / n, win: 100 * win / n, down: down / n, dead: dead / n, rounds: rounds / n, lost: 100 * lost / n };
}
function sweep(sets, { levels = [7, 8, 9, 10, 11, 12, 13], n = 1000, places = PLACES } = {}) {
  const rows = [];
  for (const place of places) for (const state of STATES) for (const heroes of [2, 3, 4, 5, 6]) for (const L of levels)
    rows.push(Object.fromEntries(Object.entries(sets).map(([k, from]) => [k, run(from, place, L, heroes, state, n)])));
  return rows;
}
function main() {
  const args = process.argv.slice(2), after = k => { const i = args.indexOf(k); return i < 0 ? null : args[i + 1]; };
  const sets = {}, compare = after("--compare"), damage = after("--damage"), n = Number(after("--fights")) || 1000;
  if (compare) sets.compared = load(compare);
  sets.now = load(HERE);
  if (damage) sets["with " + damage] = load(HERE, Object.fromEntries([damage.split("=")]));
  const only = after("--place"), places = PLACES.filter(p => !only || p.name === only);
  if (!places.length) throw new Error("No place " + only);
  const rows = sweep(sets, { n, places }), names = Object.keys(sets);
  const cell = r => `${r.win.toFixed(0)}% / ${r.down.toFixed(1)} / ${r.lost.toFixed(0)}%`;
  console.log(`Each cell: fights won / heroes down at the end / hit points lost. ${n} fights a cell.\n`);
  console.log(`| Place | Heroes are | Heroes | Creatures | Level | ${names.join(" | ")} |\n|---|---|---:|---:|---:|${names.map(() => "---|").join("")}`);
  for (const r of rows) { const a = r[names[0]]; console.log(`| ${a.place} | ${a.state} | ${a.heroes} | ${a.foes.toFixed(1)} | ${a.L} | ${names.map(k => cell(r[k])).join(" | ")} |`); }
  if (after("--json")) fs.writeFileSync(after("--json"), JSON.stringify(rows, null, 1));
}
module.exports = { load, group, run, sweep, PLACES, HERE };
if (require.main === module) main();
