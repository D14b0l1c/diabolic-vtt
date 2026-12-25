// Run from repository root: node --test app/tests/load-repair-once.test.js
// What a restart does to saved heroes: a hand-filled hero is exactly as it was typed, every time; a hero of the old quick
// maker (it still has that maker's "To finish your hero" line) is put right once, and after that its numbers are its player's.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { fixture, sheet } = require("./darkness-kit");

const TODO = "To finish your hero: pick 4 skills you are good at (tap the dot next to a skill).";
const base = { str: 10, dex: 14, con: 12, int: 10, wis: 14, cha: 10 };
const hand = (id, cls, level, ac, attacks, abil = {}) => sheet(id, "Hero " + id.slice(-1), { cls: cls + " " + level, classes: [{ classId: cls.toLowerCase(), level }], level, ac, abil: { ...base, ...abil }, skills: { Insight: 1 }, features: "Typed by hand", attacks });

test("six hand-filled heroes and their typed rows come back from two restarts unchanged; an old quick hero is repaired once", async t => {
  const f = await fixture(t, { configuration: null });
  const typed = [
    hand("hero-00a", "Cleric", 3, 15, [{ name: "Mace", hit: 4, dmg: "1d6+2 bludgeoning" }], { str: 14 }),
    hand("hero-00b", "Druid", 2, 13, [{ name: "Scimitar", hit: 4, dmg: "1d6+2 slashing" }]),
    hand("hero-00c", "Ranger", 4, 14, [{ name: "Longbow", hit: 4, dmg: "1d8+2 piercing" }]),
    hand("hero-00d", "Rogue", 2, 13, [{ name: "Rapier", hit: 5, dmg: "1d8+3 piercing" }, { name: "Dagger", hit: 5, dmg: "1d4 piercing" }], { dex: 16 }),
    hand("hero-00e", "Barbarian", 5, 14, [{ name: "Greataxe", hit: 6, dmg: "1d12+3 slashing" }], { str: 16, con: 14 }),
    hand("hero-00f", "Fighter", 4, 18, [{ name: "Longsword", hit: 5, dmg: "1d8+3 slashing" }], { str: 16 }),
    hand("hero-00g", "Wizard", 3, 12, [{ name: "Fire Bolt (both targets)", hit: 5, dmg: "2d10 fire" }], { int: 16 }),
  ];
  const old = sheet("hero-00q", "Hero Q", { cls: "Rogue 8", classes: [{ classId: "rogue", level: 8 }], level: 8, ac: 13, abil: { str: 9, dex: 20, con: 14, int: 13, wis: 11, cha: 15 }, skills: {},
    features: "Rogue: Sneaky and clever.\n" + TODO + "\nRogue 2:\nCunning Action", attacks: [{ name: "Rapier", hit: 8, dmg: "1d8+2 piercing" }] });
  for (const s of [...typed, old]) await f.dm({ type: "sheet", owner: "Player One", sheet: s });
  await f.sync(f.watcher);
  const get = id => f.watcher.state().sheets.find(s => s.id === id), view = s => [s.ac, s.attacks.map(a => [a.name, a.hit, a.dmg]), s.features, s.skills];
  const before = Object.fromEntries(typed.map(s => [s.id, view(get(s.id))]));
  assert.deepEqual(view(get("hero-00q"))[0], 13, "saving a sheet repairs nothing");
  await f.restart();
  for (const s of typed) assert.deepEqual(view(get(s.id)), before[s.id], s.cls + " after a restart");
  const q = get("hero-00q");
  assert.deepEqual([q.ac, q.attacks[0].dmg, q.repaired, Object.keys(q.skills).length > 0, /To finish your hero/.test(q.features)], [16, "1d8+5 piercing", 1, true, false], "the old quick hero: leather and Dexterity 20, damage +5, its kit's skills");
  // the player takes the armour off and types a smaller damage: the next restarts leave both
  await f.dm({ type: "sheetPatch", id: "hero-00q", patch: { ac: 15, attacks: [{ name: "Rapier", hit: 8, dmg: "1d8 piercing" }] } }); await f.sync(f.watcher);
  assert.deepEqual([get("hero-00q").ac, get("hero-00q").attacks[0].dmg], [15, "1d8 piercing"]);
  await f.restart();
  assert.deepEqual([get("hero-00q").ac, get("hero-00q").attacks[0].dmg, get("hero-00q").repaired], [15, "1d8 piercing", 1]);
  for (const s of typed) assert.deepEqual(view(get(s.id)), before[s.id], s.cls + " after a second restart");
  // a whole-sheet save from a screen that does not know the mark (and typed the old line back) does not open it again
  const { repaired, ...sent } = get("hero-00q");
  await f.dm({ type: "sheet", sheet: { ...sent, ac: 14, features: sent.features + "\n" + TODO } }); await f.sync(f.watcher);
  await f.restart();
  assert.deepEqual([get("hero-00q").ac, get("hero-00q").repaired], [14, 1]);
});
