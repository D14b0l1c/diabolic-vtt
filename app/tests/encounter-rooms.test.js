// Run from repository root: node --test app/tests/encounter-rooms.test.js
// A room of its own in content/encounters.json: rolled once, open squares only, a guardian exactly once.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const Encounters = require("../engine/encounters.js");

const RAW = { version: 1, level: "campaign", tables: [{ name: "Hall", creature: "Grumble", token: "/g.png", dice: { encounter: 20, count: 4, behaviour: 6 },
  outcomes: [{ from: 1, to: 20, kind: "none" }], behaviours: [{ text: "Waiting", group: "guarding" }], maps: { room: { once: true }, lair: { once: true, one: true } } }] };

test("a room always has its creatures, each hero's d4 halved, on squares that are open", () => {
  const table = Encounters.normalize(RAW, name => "/" + name, assert.fail).tables[0];
  const open = (col, row) => col > 10 && row > 0;
  const out = Encounters.generate(table, "/room", { heroes: 3, grid: [20, 20], open }, n => Math.min(n, 4));
  assert.equal(out.count, 6);
  assert.equal(out.squares.length, 6);
  assert.ok(out.squares.every(p => p.x * 20 > 10), "never behind the wall");
  assert.equal(new Set(out.squares.map(p => p.x + "," + p.y)).size, 6);
  assert.equal(Encounters.generate(table, "/lair", { heroes: 4, grid: [20, 20] }, () => 4).count, 1, "one guardian, on a square the dice pick");
});

// Several creatures on one map: each table has its own "number" dice, and a table may keep its creature to one part of a map.
const MIX = { version: 1, level: "campaign", tables: [
  { ...RAW.tables[0], name: "Grumbles", number: "1d4", maps: { room: { once: true }, cellar: { once: true } } },
  { ...RAW.tables[0], name: "Howlers", creature: "Howler", number: "1d3", maps: { room: { once: true } } },
  { ...RAW.tables[0], name: "Stompers", creature: "Stomper", number: "1d2", maps: { room: { once: true }, cellar: { once: true, area: [12, 3, 15, 6], passive: true } } }] };
const dice = n => 1 + Math.floor(Math.random() * n);

test("the same map in several tables: every table is found, and the first one still answers for the map", () => {
  const data = Encounters.normalize(MIX, name => "/" + name, assert.fail);
  assert.deepEqual(Encounters.tablesFor(data, "/room").map(t => t.creature), ["Grumble", "Howler", "Stomper"]);
  assert.equal(Encounters.tableFor(data, "/room").creature, "Grumble");
  assert.deepEqual(Encounters.tablesFor(data, "/nowhere"), []);
  assert.deepEqual(data.tables.map(t => t.number), [{ n: 1, die: 4 }, { n: 1, die: 3 }, { n: 1, die: 2 }]);
  assert.deepEqual(data.tables[2].maps["/cellar"].area, [12, 3, 15, 6]);
  assert.equal(data.tables[2].maps["/cellar"].passive, true);
  assert.equal(data.tables[0].maps["/cellar"].area, undefined);
  const said = [];
  const odd = Encounters.normalize({ ...MIX, tables: [{ ...MIX.tables[0], number: "lots" }] }, name => "/" + name, m => said.push(m));
  assert.equal(odd.tables[0].number, null, "dice that cannot be read are said and left out");
  assert.equal(said.length, 1);
});

test("the mix: handed out one at a time to the highest roll left, ties in listed order, the rest to the first", () => {
  assert.deepEqual(Encounters.mix(4, [3, 2]), [3, 1]);
  assert.deepEqual(Encounters.mix(1, [1, 1, 2]), [0, 0, 1], "with one creature it is whoever rolled highest");
  assert.deepEqual(Encounters.mix(1, [2, 2, 2]), [1, 0, 0], "a tie goes to the one listed first");
  assert.deepEqual(Encounters.mix(5, [1, 1]), [4, 1], "what no roll covers goes to the first listed");
  assert.deepEqual(Encounters.mix(0, [4, 4]), [0, 0]);
  for (let i = 0; i < 300; i++) {
    const total = dice(12), claims = [dice(4), dice(3), dice(2)], out = Encounters.mix(total, claims);
    assert.equal(out.reduce((a, b) => a + b, 0), total, "the mix sums to the total");
  }
});

test("the total is the one a single table gives: one hero meets one or two, four heroes four to eight, drawn from the mix", () => {
  const data = Encounters.normalize(MIX, name => "/" + name, assert.fail), tables = Encounters.tablesFor(data, "/room"), met = new Set();
  for (let i = 0; i < 400; i++) {
    const heroes = i % 2 ? 4 : 1, parts = Encounters.generateAll(tables, "/room", { heroes, grid: [20, 20] }, dice);
    const total = parts.reduce((sum, p) => sum + p.rolled.count, 0), spots = parts.flatMap(p => p.rolled.squares);
    assert.ok(heroes === 1 ? total >= 1 && total <= 2 : total >= 4 && total <= 8, `${heroes} heroes: ${total}`);
    assert.ok(parts.every(p => p.rolled.count >= 1 && p.rolled.squares.length === p.rolled.count && p.rolled.total === total));
    assert.equal(new Set(spots.map(p => p.x + "," + p.y)).size, total, "no two on one square");
    for (const p of parts) met.add(p.table.creature);
  }
  assert.deepEqual([...met].sort(), ["Grumble", "Howler", "Stomper"], "every creature of the map can come");
  // a map with one table is rolled exactly as before: the same dice in the same order
  const one = Encounters.tablesFor(data, "/nowhere").length, list = () => { const d = [7, 3, 1, 5, 9, 2, 2, 2]; return n => Math.min(n, d.shift() || 1); };
  assert.equal(one, 0);
  const lone = Encounters.normalize(RAW, name => "/" + name, assert.fail);
  assert.deepEqual(Encounters.generateAll(lone.tables, "/room", { heroes: 2, grid: [20, 20] }, list())[0].rolled, Encounters.generate(lone.tables[0], "/room", { heroes: 2, grid: [20, 20] }, list()));
});

test("a creature with an area of its own: one of it inside that area, two only from five heroes, and no part of the map's group", () => {
  const data = Encounters.normalize(MIX, name => "/" + name, assert.fail), tables = Encounters.tablesFor(data, "/cellar");
  let two = 0;
  for (let i = 0; i < 200; i++) {
    const heroes = i % 2 ? 5 : 1, parts = Encounters.generateAll(tables, "/cellar", { heroes, grid: [20, 20] }, dice);
    const roam = parts.filter(p => !p.rolled.area), own = parts.filter(p => p.rolled.area);
    assert.deepEqual([roam.length, roam[0].table.creature, own.length, own[0].table.creature], [1, "Grumble", 1, "Stomper"]);
    assert.ok(heroes === 1 ? roam[0].rolled.count <= 2 && own[0].rolled.count === 1 : own[0].rolled.count >= 1 && own[0].rolled.count <= 2);
    if (own[0].rolled.count === 2) two++;
    assert.equal(own[0].rolled.passive, true);
    assert.deepEqual(own[0].rolled.box, [11 / 20, 2 / 20, 15 / 20, 6 / 20]);
    assert.ok(own[0].rolled.squares.length === own[0].rolled.count && own[0].rolled.squares.every(p => p.x * 20 > 11 && p.x * 20 < 15 && p.y * 20 > 2 && p.y * 20 < 6), "inside its area");
    assert.equal(Encounters.generateAll(tables, "/cellar", { heroes, grid: [20, 20] }, dice, "roaming").some(p => p.rolled.area), false, "a hero who comes later brings none of it");
  }
  assert.ok(two > 0, "five heroes can meet two");
});

test("what the players are told: plain words, the dice, nothing of those in ambush", () => {
  const lead = { rolls: [3, 4], die: 4 };
  assert.equal(Encounters.words([{ creature: "Screaming Caroller", count: 3, number: 3, dice: "1d4" }, { creature: "Weeping Harpy", count: 1, number: 2, dice: "1d3" }], lead),
    "3 Screaming Carollers and 1 Weeping Harpy appear! Dice: a d4 for each hero, halved (3, 4) = 4 in all. Screaming Caroller 1d4 rolled 3, Weeping Harpy 1d3 rolled 2.");
  assert.equal(Encounters.words([{ creature: "Corrupted Elf", count: 1 }], { rolls: [2], die: 4 }, "Mira"), "Mira arrives: 1 Corrupted Elf appears! Dice: a d4 for each hero, halved (2) = 1 in all.");
  assert.equal(Encounters.words([{ creature: "Wraith of Despair", count: 2, hidden: true }], lead), "");
  assert.equal(Encounters.words([{ creature: "Headless Horseman", count: 3 }], { rolls: [1, 2], die: 4, whole: true }), "3 Headless Horsemen appear! Dice: a d4 for each group (1, 2) = 3 in all.", "a die counted in full for each group");
  assert.equal(Encounters.words([{ creature: "Werewolf", count: 2 }, { creature: "Witch", count: 2 }, { creature: "Mummy", count: 2 }], null), "2 Werewolves, 2 Witches and 2 Mummies appear!");
  assert.equal(Encounters.words([{ creature: "Wrath Elemental", count: 1, chamber: true }, { creature: "Avarice Golem", count: 2, chamber: true }], null), "Waiting in their chambers: 1 Wrath Elemental and 2 Avarice Golems.");
});

test("an area with no open square in it: its creature stands on the open square nearest to it, never in a wall", () => {
  const data = Encounters.normalize(MIX, name => "/" + name, assert.fail), tables = Encounters.tablesFor(data, "/cellar");
  const open = (c, r) => c <= 8; // the area (columns 12 to 15, rows 3 to 6) is solid wall; the west of the map is open
  for (let i = 0; i < 50; i++) {
    const own = Encounters.generateAll(tables, "/cellar", { heroes: i % 2 ? 5 : 1, grid: [20, 20], open }, dice).filter(p => p.rolled.area);
    assert.equal(own[0].rolled.squares.length, own[0].rolled.count);
    for (const p of own[0].rolled.squares) {
      const c = Math.round(p.x * 20 + 0.5), r = Math.round(p.y * 20 + 0.5);
      assert.ok(open(c, r), "on an open square: " + c + "," + r);
      assert.ok(c === 8 && r >= 3 && r <= 6, "the nearest there is: " + c + "," + r);
    }
  }
  // no open square on the whole map: as it is drawn
  const walled = Encounters.generateAll(tables, "/cellar", { heroes: 1, grid: [20, 20], open: () => false }, dice).filter(p => p.rolled.area);
  assert.equal(walled[0].rolled.squares.length, 1);
});
