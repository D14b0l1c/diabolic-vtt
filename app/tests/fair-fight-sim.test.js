// Run from repository root: node --test app/tests/fair-fight-sim.test.js
// Every lair creature against every party the night can send: 1 to 4 creatures, levels 3 to 12, 1 to 4 heroes, each
// configuration fought many times with dice (tests/fair-fight-sim.js). No configuration may be an outlier: the bands are the
// acceptance thresholds of the balance ruling of 2026-12-23, each configuration judged by itself.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const Sim = require("./fair-fight-sim.js");
const Scaling = require("../client/scaling.js");

const DIR = path.join(__dirname, "..", "monster-profiles");
const PROFILES = fs.readdirSync(DIR).filter(f => f.endsWith(".json")).map(f => JSON.parse(fs.readFileSync(path.join(DIR, f), "utf8")));
// The ruling asks for 1,000 fights of each configuration. FIGHTS=1000 runs that (about two minutes); the suite's own run
// fights each 250 times. A share is allowed a small margin for what the dice alone do (one point in a hundred at 1,000 fights,
// two at fewer), an average three tenths of a round.
const FIGHTS = Math.max(50, Number(process.env.FIGHTS) || 250), SLACK = FIGHTS >= 1000 ? 0.01 : 0.02;
// a hero alone at level 3 or 4 against 3 or 4 creatures is slow, never deadly: the ruling gives that corner a wider band
const corner = (N, L, P) => P === 1 && L <= 4 && N >= 3;

test("every lair creature at every count, level and party size is a fight of the same kind", () => {
  assert.equal(PROFILES.length, 20, "all twenty creatures");
  const out = [], all = { fights: 0, lost: 0 };
  let longest = { rounds: 0 }, shortest = { rounds: 99 };
  for (const profile of PROFILES) for (let N = 1; N <= 4; N++) for (let L = 3; L <= 12; L++) for (let P = 1; P <= 4; P++) {
    const r = Sim.many({ profile, N, L, P, fights: FIGHTS }), wide = corner(N, L, P), at = `${profile.name}, ${N} creatures, level ${L}, ${P} heroes`;
    all.fights += r.fights; all.lost += r.lost * r.fights;
    if (r.rounds > longest.rounds) longest = { ...r, at }; if (r.rounds < shortest.rounds) shortest = { ...r, at };
    const told = `${at}: ${r.rounds.toFixed(1)} rounds, ${(r.long * 100).toFixed(1)}% over ten, ${r.downs.toFixed(2)} dropped, ${(r.lost * 100).toFixed(1)}% lost`;
    if (r.stuck) out.push("never ends - " + told);
    else if (r.rounds < 3 - 0.3 || r.rounds > (wide ? 8 : 6) + 0.3) out.push("rounds - " + told);
    else if (r.long > (wide ? 0.15 : 0.05) + SLACK) out.push("too many long fights - " + told);
    else if (r.downs > 0.25) out.push("heroes dropped - " + told);
    else if (r.lost > 0.05 + SLACK) out.push("lost - " + told);
  }
  assert.deepEqual(out, [], `${out.length} of 3200 configurations outside the band`);
  assert.ok(all.lost / all.fights <= 0.02, `fights lost overall: ${(all.lost / all.fights * 100).toFixed(2)}%`);
  console.log(`# ${all.fights} fights (${FIGHTS} each of 3200 configurations): ${(all.lost / all.fights * 100).toFixed(2)}% lost; shortest ${shortest.rounds.toFixed(1)} rounds (${shortest.at}); longest ${longest.rounds.toFixed(1)} rounds (${longest.at})`);
});

test("the simulated fight plays the ruling: one attack on a hero in a round, one power in a fight, a lone hero's lighter fight", () => {
  const vampire = PROFILES.find(p => p.name === "Vampire"), g = Scaling.group(11, 4, 3);
  assert.ok(Sim.movesOf(vampire, g).every(m => m.dc === g.dc && m.rounds === 1 && (!m.dice || m.dice === (m.area ? g.area : g.dmg))), "its powers at the group's numbers");
  // the outlier this was written for: three Vampires at level 11 against four heroes
  const r = Sim.many({ profile: vampire, N: 3, L: 11, P: 4, fights: 400 });
  assert.ok(r.rounds >= 3 && r.rounds <= 6 && r.lost === 0 && r.downs <= 0.25, JSON.stringify(r));
  // the same dice give the same fight
  const a = Sim.fight({ profile: vampire, N: 2, L: 6, party: ["Fighter", "Wizard"], seed: 7 }), b = Sim.fight({ profile: vampire, N: 2, L: 6, party: ["Fighter", "Wizard"], seed: 7 });
  assert.deepEqual(a, b);
  assert.ok(Scaling.group(6, 1, 4).total < Scaling.group(6, 1, 1).total);
});
