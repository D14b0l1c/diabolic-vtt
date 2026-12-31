"use strict";
// How hard a group of creatures is, played out many times with dice (docs/fight-simulator.md). From the repository root:
//   node tools/fight_simulator.js --monster srd:ogre --count 2 --level 4            ordinary monsters of the free rules, by their id
//   node tools/fight_simulator.js --monster my-monster.json --level 6               a homebrew file, a stat block or a profile
//   node tools/fight_simulator.js --campaign winter-wonderland --level 10           every place of a campaign's encounter tables
//   --heroes N (4, one to six; or "all")   --party balanced | martial | casters   --state fresh | tired | depleted   --potions N
//   --play app | rules      --no-dm         --surprise heroes | foes
//   --die 4 --divide each | total --round ceil | floor --per-hero 1.5 | --most 12    how many come (engine/encounter-spawn.js), or --count for a fixed number
//   --series N --rests none | short | major | needed      N such fights one after another
//   --profiles DIR          other creature profiles for the campaign    --fights N (1000)   --seed TEXT   --json
const fs = require("node:fs");
const path = require("node:path");
const S = require("../app/engine/fight-simulator.js");
const Spawn = require("../app/engine/encounter-spawn.js");
const Encounters = require("../app/engine/encounters.js");
const ROOT = path.resolve(__dirname, "..");

const read = file => JSON.parse(fs.readFileSync(file, "utf8"));
// the creatures a word or a file names
function sources(word) {
  if (word.startsWith("srd:")) {
    const m = read(path.join(ROOT, "app/catalogs/srd-5.1/monsters.json")).find(m => m.id === word.slice(4) || m.name.toLowerCase() === word.slice(4).toLowerCase());
    if (!m) throw new Error("The free rules have no monster " + word.slice(4)); return [m];
  }
  const data = read(word);
  return Array.isArray(data) ? data : Array.isArray(data.entries) ? data.entries.filter(e => e.kind === "monster" || e.kind === "creature") : [data];
}
const profilesOf = dir => new Map(fs.readdirSync(dir).filter(f => f.endsWith(".json")).map(f => read(path.join(dir, f))).map(p => [p.name, p]));
// The speed line in the campaign's note of a creature, for a profile that names no speed (app/monster-profiles); undefined: no such note.
function speedIn(name) {
  const all = path.join(ROOT, "campaigns");
  for (const c of fs.readdirSync(all).sort()) for (const dir of ["Monsters", "Villain"]) {
    const file = path.join(all, c, dir, name + ".md"), line = fs.existsSync(file) && /^speed:\s*"([^"\r\n]*)"/m.exec(fs.readFileSync(file, "utf8")); if (line) return line[1];
  }
}
// The places of a campaign's encounter tables (content/encounters.json): who waits there, with the die of each one's share.
// Places with the same creatures and the same limits are one row. one: a guardian or boss, exactly one of it.
function placesOf(campaign) {
  const maps = new Map(), out = new Map(), file = read(path.join(ROOT, "campaigns", campaign, "content/encounters.json")), bad = m => { throw new Error(m); };
  for (const t of file.tables) for (const [name, m] of Object.entries(t.maps)) {
    const key = m.area ? name + " / " + t.creature : name; if (!maps.has(key)) maps.set(key, []);
    maps.get(key).push({ creature: t.creature, die: Number(/d(\d+)/.exec(t.number || "1d4")[1]), ...(m.area ? { area: true } : {}), ...(m.one ? { one: true } : {}), ...(t.perHero ? { perHero: t.perHero } : {}), ...(t.most ? { most: t.most } : {}),
      ...(!m.area && !m.one && (t.spawn || file.spawn) ? { spawn: Encounters.bands(t.spawn || file.spawn, t.name, bad) } : {}) });
  }
  for (const [name, who] of maps) { const key = JSON.stringify(who); if (!out.has(key)) out.set(key, { name, who, maps: [] }); out.get(key).maps.push(name); }
  return [...out.values()];
}
const FORMS = ["spirit", "air", "fire", "earth", "water"]; // the forms of a creature that has them, one by the dice
// The group of a place: R => creatures. rule: a spawn rule, else the campaign's own.
function groupAt(place, profiles, level, heroes, { rule, noDM = false } = {}) {
  const make = w => { const p = profiles.get(w.creature), one = form => S.creature(p, level, { heroes, form, noDM }); if (!p) throw new Error("No profile for " + w.creature); return p.forms && p.forms.length ? FORMS.map(one) : [one()]; };
  const kinds = place.who.map(w => [make(w), w.die]), first = place.who[0];
  return R => {
    let n = first.one ? 1 : first.area ? (heroes >= 5 ? S.d(R, 2) : 1) : S.population(R, heroes, rule || Encounters.ruleAt(first.spawn, level) || S.SPAWN.now, { level });
    if (!first.one && first.perHero) n = Math.min(n, first.perHero * heroes);
    if (first.most && level <= first.most.toLevel) n = Math.min(n, first.most.count);
    return S.groupOf(R, n, kinds).map(list => (list.length > 1 ? list[S.d(R, list.length) - 1] : list[0]).make());
  };
}
function options(args) {
  const o = {}; for (let i = 0; i < args.length; i++) { if (!args[i].startsWith("--")) throw new Error("What is " + args[i] + "?"); const k = args[i].slice(2); if (k === "json" || k === "no-dm") o[k] = true; else o[k] = args[++i]; }
  return o;
}
// the campaign's own dice with what the command line changes of them, or null for none
function ruleOf(o) {
  if (!["die", "divide", "round", "per-hero", "most"].some(k => o[k])) return null;
  const raw = { schemaVersion: 1, spawn: { ...S.SPAWN.now.spawn, ...(o.die ? { dice: { count: 1, sides: Number(o.die) } } : {}), ...(o.divide ? { divide: o.divide } : {}), ...(o.round ? { rounding: o.round } : {}),
    ...(o["per-hero"] ? { maximum: { type: "perHero", count: Number(o["per-hero"]) } } : o.most ? { maximum: { type: "fixed", count: Number(o.most) } } : {}) } };
  const { spawn, findings } = Spawn.validate(raw); if (!spawn) throw new Error(findings.map(x => x.message).join(" ")); return spawn;
}
const f = (x, n = 0) => x.toFixed(n);
const HEAD = "| Fight | Heroes | Creatures | Won | All down | Knocked out | Down at the end | Deaths | Rounds | Rounds, 95th | Health lost | Spell slots | Potions | Damage a round, to heroes / to creatures |\n|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|";
const row = (name, heroes, r) => `| ${name} | ${heroes} | ${f(r.foes, 1)} | ${f(r.win, 1)}% | ${f(r.defeat, 1)}% | ${f(r.knockouts, 2)} | ${f(r.downAtEnd, 2)} | ${f(r.deaths, 2)} | ${f(r.rounds, 1)} | ${r.rounds95} | ${f(r.hpLost)}% | ${f(r.slots)}% | ${f(r.potions, 1)} | ${f(r.damageToHeroes)} / ${f(r.damageToFoes)} |`;
function main() {
  const o = options(process.argv.slice(2)), level = Number(o.level) || 1, sizes = o.heroes === "all" ? [1, 2, 3, 4, 5, 6] : [Number(o.heroes) || 4], fights = Number(o.fights) || 1000, noDM = !!o["no-dm"], out = [], notes = new Set();
  const rule = ruleOf(o);
  for (const heroes of sizes) {
    const list = [], count = o.count ? () => Number(o.count) : R => S.population(R, heroes, rule || S.SPAWN.now, { level });
    if (o.campaign) {
      const profiles = profilesOf(o.profiles || path.join(ROOT, "campaigns", o.campaign, "content/monster-profiles"));
      for (const p of placesOf(o.campaign)) list.push([p.name, groupAt(p, profiles, level, heroes, { rule, noDM })]);
    } else if (o.monster) for (const m of sources(o.monster)) {
      const c = S.creature(m, level, { heroes, noDM, speed: m.baseAttributes && speedIn(m.name) }); for (const n of c.notes) notes.add(c.name + ". " + n);
      list.push([c.name, R => Array.from({ length: count(R) }, () => c.make())]);
    } else throw new Error("Say --monster or --campaign (see the top of this file).");
    const who = { size: heroes, level, mix: o.party || "balanced", state: o.state || "fresh", potions: Number(o.potions) || 0 }, seed = o.seed || "", how = { play: o.play || "app", noDM, surprise: o.surprise || null };
    for (const [name, foes] of list) {
      if (o.series) out.push({ name, heroes, ...S.series({ party: who, fights: Array.from({ length: Number(o.series) }, () => ({ foes, level })), rests: o.rests || "short", runs: fights, seed: [seed, name, level, heroes].join("|"), ...how }) });
      else out.push({ name, heroes, ...S.measure({ party: who, foes, fights, seed: [seed, name, level, heroes].join("|"), ...how }) });
    }
  }
  if (o.json) { console.log(JSON.stringify({ level, rows: out, notes: [...notes] }, null, 1)); return; }
  if (o.series) { console.log("| Fights | Heroes | Through them all | Nobody lost | Deaths | Short rests | Long rests | Still going after each |\n|---|---:|---:|---:|---:|---:|---:|---|"); for (const r of out) console.log(`| ${r.name} | ${r.heroes} | ${f(r.through, 1)}% | ${f(r.whole, 1)}% | ${f(r.deaths, 2)} | ${f(r.shortRests, 1)} | ${f(r.longRests, 1)} | ${r.after.map(x => f(x) + "%").join(", ")} |`); }
  else { console.log(HEAD); for (const r of out) console.log(row(r.name, r.heroes, r)); }
  if (notes.size) console.log("\nNot in the numbers:\n" + [...notes].map(n => "- " + n.replace(/\.?$/, ".")).join("\n"));
}
module.exports = { ruleOf, sources, speedIn, profilesOf, placesOf, groupAt };
if (require.main === module) { try { main(); } catch (e) { console.error(e.message); process.exitCode = 1; } }
