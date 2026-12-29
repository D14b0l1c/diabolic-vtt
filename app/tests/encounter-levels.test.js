// Run from repository root: node --test app/tests/encounter-levels.test.js
// How many creatures come at which level, as a campaign says in content/encounters.json ("spawn").
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const Encounters = require("../engine/encounters.js");

const rule = (levels, maximum) => ({ levels, schemaVersion: 1, spawn: { mode: "dice", dice: { count: 1, sides: 4 }, rollPer: "hero", divisor: 2, rounding: "floor", minimum: 1, maximum } });
const each = (count, levels) => ({ type: "perHero", count, ...(levels ? { levels } : {}) });
const table = (name, more) => ({ name, creature: name, token: "/g.png", dice: { encounter: 20, count: 4, behaviour: 2 }, outcomes: [{ from: 1, to: 20, kind: "patrol" }], behaviours: [{ text: "Waiting", group: "guarding" }], maps: { room: { once: true } }, ...more });
const file = (tables, spawn) => ({ version: 1, level: "campaign", ...(spawn ? { spawn } : {}), tables });
const read = (raw, warn = assert.fail) => Encounters.normalize(raw, n => n, warn);
const count = (data, opts, roll) => Encounters.generateAll(Encounters.tablesFor(data, "room"), "room", { heroes: 4, grid: [20, 20], ...opts }, roll).reduce((n, p) => n + p.rolled.count, 0);
const high = n => n, low = () => 1;

test("a level the campaign names has its rule, every other keeps the table's dice", () => {
  const data = read(file([table("Imp")], [rule("1-3", each(1.5, { 1: 0.5, 2: 1, 3: 1.5 })), rule("11-20", each(1.5))]));
  assert.deepEqual([1, 2, 3, 4, 10, 11, 20].map(level => count(data, { level }, high)), [2, 4, 6, 8, 8, 6, 6]);
  assert.deepEqual([1, 3, 4, 11].map(level => count(data, { level }, low)), [2, 2, 4, 2]);
  assert.equal(count(data, { level: 1, heroes: 1 }, high), 1);
  const [{ rolled }] = Encounters.generateAll(data.tables, "room", { heroes: 4, level: 3, grid: [20, 20] }, high);
  assert.equal(rolled.rule, "1d4 per hero, halved (rounded down), at least 1, at most 6");
});
test("a table's own rule goes before the file's, and its limit per hero holds as well", () => {
  const own = read(file([table("Star", { spawn: [rule("5", each(0.5))] })], [rule("1-20", each(1.5))]));
  assert.deepEqual([count(own, { level: 5 }, high), count(own, { level: 6 }, high)], [2, 8], "a level its own list leaves out has the table's dice");
  assert.equal(count(read(file([table("Elf", { perHero: 1 })], [rule("1-20", each(1.5))])), { level: 5 }, high), 4);
});
test("what the DM sets goes first; a difficulty changes the campaign's rule", () => {
  const data = read(file([table("Imp")], [rule("1-20", each(1.5))])), fixed = { spawn: { mode: "fixed", count: 9, minimum: 0, maximum: { type: "none" } } };
  assert.equal(count(data, { level: 5, spawn: () => ({ rule: fixed, times: 1, level: 5 }) }, high), 9);
  assert.equal(count(data, { level: 5, spawn: () => ({ rule: null, times: 0.75, most: 1, level: 5 }) }, high), 4);
});
test("heroes who come one after another meet no more than the rule lets come for all of them", () => {
  const data = read(file([table("Imp"), table("Ogre")], [rule("1-20", each(0.5))])); let standing = 0; const seen = [];
  for (let counted = 1; counted <= 6; counted++) { standing += count(data, { level: 5, heroes: 1, joins: counted > 1 ? { counted, standing } : undefined }, high); seen.push(standing); }
  assert.deepEqual(seen, [1, 1, 2, 2, 3, 3]);
});
test("a lone guardian and a creature in its chamber follow no rule", () => {
  const some = [rule("1-20", { type: "none" })];
  assert.equal(count(read(file([table("Boss", { maps: { room: { once: true, one: true } } })], some)), { level: 5 }, high), 1);
  assert.equal(count(read(file([table("Golem", { maps: { room: { once: true, grid: [20, 20], area: [3, 3, 8, 8] } } })], some)), { level: 5 }, high), 1);
});
test("a rule that cannot be read is said and left out", () => {
  const said = [], data = read(file([table("Imp")], [rule("0-3", each(1)), rule("4", each(0)), rule("5-6", each(1)), rule("6-9", each(1))]), m => said.push(m));
  assert.equal(said.length, 3); assert.deepEqual(data.tables[0].spawn.map(b => [b.from, b.to]), [[5, 6]]);
  assert.equal(read(file([table("Imp")], "many"), () => {}).tables[0].spawn, undefined);
});

const winter = path.join(__dirname, "../../campaigns/winter-wonderland/content/encounters.json");
test("Winter Wonderland: smaller groups at levels 1 to 3 and 11 to 20, as before in between", { skip: !fs.existsSync(winter) && "no Winter Wonderland pack" }, () => {
  const data = read(JSON.parse(fs.readFileSync(winter, "utf8"))), most = (map, level, heroes) => Encounters.generateAll(Encounters.tablesFor(data, map).filter(t => !t.maps[map].area), map, { heroes, level, grid: [40, 40] }, high).reduce((n, p) => n + p.rolled.count, 0);
  const by = (map, heroes) => [1, 2, 3, 4, 8, 9, 10, 11, 16, 17, 20].map(level => most(map, level, heroes));
  assert.deepEqual(by("13 Grand Workshop", 4), [2, 4, 6, 8, 8, 8, 8, 6, 6, 5, 5]);
  assert.deepEqual(by("13 Grand Workshop", 1), [1, 1, 2, 2, 2, 2, 2, 2, 2, 2, 2]);
  assert.deepEqual(by("18 Throne of the First Winter", 4), [2, 2, 4, 6, 8, 6, 6, 4, 4, 4, 4]);
  assert.deepEqual(by("29 Central Convergence", 4), [2, 2, 4, 4, 4, 4, 4, 4, 4, 4, 4]);
  for (const map of ["09 Restricted Archives", "14 Starlit Reindeer Barn", "16 Crown of Eternal Frost - Entrance"]) for (let L = 1; L <= 20; L++) for (let h = 1; h <= 6; h++) assert.ok(most(map, L, h) >= 1);
});
