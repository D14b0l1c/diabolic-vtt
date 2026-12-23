// Run from repository root: node --test app/tests/winter-monster-freeze.test.js
// Winter Wonderland's creature statistics are frozen (design review, 2026-12-18; evidence in
// docs/winter-monster-validation-2026-12-18.md and the campaign's Planning note Monster Validation):
//   1 the 22 validated profiles carry statsFrozen "2026-12-18", or "2026-12-23" where
//     the balance ruling of that day changed them; the Corrupted Elf (road encounters, not validated) does not
//   2 every number the tabletop computes from them, levels 1-20 for three, four and five heroes, matches the pinned digest:
//     a change to any statistic fails here and needs a documented balance issue and a new approval
//   3 Astravex counts his legendary actions and Legendary Resistance like the other guardians
//   4 the attrition script (tools/winter_attrition.js) covers the 23 fight events and is reproducible from its seed
// Skipped when the pack is not in this checkout.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const Profiles = require("../engine/creature-profiles.js");

const dir = path.join(__dirname, "..", "..", "campaigns", "winter-wonderland", "content", "monster-profiles");
const skip = !fs.existsSync(dir) && "the Winter Wonderland creature profiles are not in this checkout";
const raw = skip ? {} : Object.fromEntries(fs.readdirSync(dir).filter(f => f.endsWith(".json")).sort()
  .map(f => [f.replace(/\.json$/, ""), JSON.parse(fs.readFileSync(path.join(dir, f), "utf8"))]));
const FROZEN = "2026-12-18";

// The statistics only: wording of notes and descriptions may still be corrected without touching the freeze.
function statDigest(r) {
  const p = Profiles.check(r, m => { throw new Error(m); });
  const rows = [];
  for (const heroes of [3, 4, 5]) for (let L = 1; L <= 20; L++) {
    const s = Profiles.stats(p, L, { heroes });
    rows.push([L, heroes, s.pb, s.hp, s.ac, s.atk, s.dc, s.attacks, s.init, s.saves, s.legendaryActions, s.legendaryResistance, s.values,
      s.attackList.map(a => [a.name, a.kind, a.reach, a.range, a.bonus, a.expr, a.damageType, !!a.multiattack]),
      s.powers.map(w => [w.name, w.level, w.kind, w.uses, w.per, w.save, w.onSave, w.dc, w.expr, w.range]),
      s.pools, s.abilities, s.speed, s.defenses]);
  }
  return crypto.createHash("sha256").update(JSON.stringify(rows)).digest("hex").slice(0, 16);
}
const PINNED = {
  "Astravex, the Hope Eater": "43c0413a947e3caf",
  "Avarice Golem": "0400d06b1e60dc5d",
  "Corrupted Nutcracker": "781cd4b1ed68d58b",
  "Crysalith, the Heartless": "5e2528ced47d5f00",
  "Ember Imp": "e3c92a94f09cf40f",
  "Fallen Star Sentinel": "acfa45c1c92ec8ae",
  "Frostbound Nymph": "11f31a1de398e29c",
  "Frostwind Specter": "1ec6ba5313b6a692",
  "Frozen Heart Elemental": "3d1e94834f83d421",
  "Gift Mimic": "c9fa697778a5df82",
  "Gildrath, the Hoarder": "357dd5f6956a6be3",
  "Hollow Spirit": "392ec030e5bdf9d7",
  "Ice Revenant": "564bc9fa6fb1bbaa",
  "Ignarok, the Black Hearth": "e4092d1b39a17e47",
  "Molten Toy Soldier": "7622b11510f0e80f",
  "Morvanna": "8c1d12e71301e97a",
  "Screaming Caroller": "8147a6fff5ba444e",
  "The Forsaken Claus": "7def3afac1a27122",
  "Vaeloria, the Silent Song": "8136c8c5f13a4e29",
  "Weeping Harpy": "3487e82df8a98af7",
  "Wraith of Despair": "54a2b3ae5a54f465",
  "Wrath Elemental": "5972d764ea0ead53"
};
// what the balance ruling of 2026-12-23 changed (Planning note Monster Validation); a profile says which it is by its date
const RULED = {
  "Avarice Golem": "d194d0e6c017a5a3",
  "Corrupted Nutcracker": "52861264b4064db5",
  "Ember Imp": "661fc2758cc72002",
  "Fallen Star Sentinel": "1e39561e978aaf4a",
  "Frostbound Nymph": "d7590252b49d6a7e",
  "Frostwind Specter": "e71ad4fcf6575fb0",
  "Frozen Heart Elemental": "c28465070cc81a99",
  "Gift Mimic": "b8ecaa8a65e983ef",
  "Hollow Spirit": "c0571525a769d7e2",
  "Ice Revenant": "451ff698db087720",
  "Molten Toy Soldier": "7cef67d2987635cd",
  "Screaming Caroller": "544ddfae6517922e",
  "The Forsaken Claus": "ad9f50e4792209f2",
  "Weeping Harpy": "89c837e70a635918",
  "Wraith of Despair": "fc4311bf67769356",
  "Wrath Elemental": "db88d611847a4d49"
};
const pinned = name => (raw[name].statsFrozen === "2026-12-23" && RULED[name]) || PINNED[name];

test("the 22 validated Winter profiles are marked statistics-frozen; the Corrupted Elf is not", { skip }, () => {
  const frozen = Object.keys(raw).filter(n => raw[n].statsFrozen !== undefined).sort();
  assert.deepEqual(frozen, Object.keys(PINNED).sort());
  assert.equal(frozen.length, 22);
  for (const n of frozen) assert.ok(raw[n].statsFrozen === FROZEN || (raw[n].statsFrozen === "2026-12-23" && RULED[n]), n);
  assert.equal(raw["Corrupted Elf"].statsFrozen, undefined);
});

test("every frozen statistic, levels 1 to 20 for three, four and five heroes, is the pinned one", { skip }, () => {
  for (const name of Object.keys(PINNED)) assert.equal(statDigest(raw[name]), pinned(name), name + ": its statistics changed after the freeze");
});

test("Astravex counts legendary actions and Legendary Resistance as the other guardians do", { skip }, () => {
  const p = Profiles.check(raw["Astravex, the Hope Eater"], m => { throw new Error(m); });
  const want = { 3: [0, 0, 1, 1], 4: [0, 1, 1, 2], 5: [0, 1, 2, 2] }, bands = [1, 5, 11, 17];
  for (const heroes of [3, 4, 5]) for (const [i, L] of bands.entries()) {
    const s = Profiles.stats(p, L, { heroes });
    assert.equal(s.legendaryActions, want[heroes][i], `legendary actions at level ${L} for ${heroes} heroes`);
    assert.equal(s.legendaryResistance, L >= 17 ? 2 : L >= 11 ? 1 : 0, `Legendary Resistance at level ${L}`);
    assert.deepEqual(Object.keys(s.values || {}).filter(k => /legendary/i.test(k)), [], "no legendary count left as a plain value");
  }
  const vaeloria = Profiles.check(raw["Vaeloria, the Silent Song"], m => { throw new Error(m); });
  for (const heroes of [3, 4, 5]) for (const L of bands) assert.deepEqual(
    [Profiles.stats(p, L, { heroes }).legendaryActions, Profiles.stats(p, L, { heroes }).legendaryResistance],
    [Profiles.stats(vaeloria, L, { heroes }).legendaryActions, Profiles.stats(vaeloria, L, { heroes }).legendaryResistance], `the guardian pattern at level ${L} for ${heroes} heroes`);
});

test("the attrition script covers the 23 fight events and is reproducible from its seed", { skip }, () => {
  const W = require("../../tools/winter_attrition.js");
  assert.equal(W.events().length, 23);
  const comps = W.compositions();
  for (const e of W.events()) assert.ok(comps.some(c => c.event.id === e.id), e.title);
  for (const route of Object.keys(W.ROUTES)) for (const start of W.PRESETS) for (const f of W.route(route, start)) {
    assert.ok(f.L >= 1 && f.L <= 20); for (const heroes of [3, 4, 5]) assert.ok(W.foesOf(f.comp, f.L, heroes).length >= 1);
  }
  const claus = comps.find(c => c.enc.name === "The Forsaken Claus");
  const a = W.runScenario(claus, 6, 3, 40), b = W.runScenario(claus, 6, 3, 40);
  assert.deepEqual(a, b, "the same seed gives the same fights");
  assert.deepEqual(W.runCampaign("Standard", 1, 3, "Rules-aligned", 7), W.runCampaign("Standard", 1, 3, "Rules-aligned", 7));
  assert.ok(a.win > 90, "a fresh party at the Claus's first preset level wins");
});
