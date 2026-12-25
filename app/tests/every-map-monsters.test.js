"use strict";
// Winter Wonderland: the first time a group comes into a map with a creature of its own, that creature is there, one or two
// for each hero going (1d4 halved), at least one. The Sanctum of the First Star and the maps no creature is assigned to get none.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const Encounters = require("../engine/encounters.js");

const pack = path.join(__dirname, "..", "..", "campaigns", "winter-wonderland");
const skip = !fs.existsSync(path.join(pack, "content", "encounters.json")) && "no Winter Wonderland pack";
const NONE = ["00 Sanctum of the First Star", "01 Winter Wonderland Village", "08 Eldrivar's Study", "15 Underground Passage", "Archives of Eternal Winter"];

test("every map of the pack has a creature of its own, but for the ones the notes give none", { skip }, () => {
  const names = fs.readdirSync(path.join(pack, "Lairs", "images")).filter(f => / map\.\w+$/.test(f)).map(f => f.replace(/ map\.\w+$/, ""));
  const data = Encounters.normalize(JSON.parse(fs.readFileSync(path.join(pack, "content", "encounters.json"), "utf8")), n => names.includes(n) ? n : "", m => assert.fail(m));
  assert.deepEqual(names.filter(n => !Encounters.tableFor(data, n)).sort(), [...NONE].sort());
  for (const t of data.tables) {
    assert.ok(fs.existsSync(path.join(pack, decodeURIComponent(t.token.replace(/^\/content\//, "")))), t.creature + ": its token picture");
    assert.ok(fs.existsSync(path.join(pack, "content", "monster-profiles", t.creature + ".json")), t.creature + ": its profile");
    for (const [name, m] of Object.entries(t.maps)) for (let d = 1; d <= t.dice.encounter; d++) {
      const rolled = Encounters.generate(t, name, { heroes: 1 }, n => Math.min(n, d));
      assert.ok(rolled.count >= 1 && rolled.squares.length === rolled.count, name + ": at least one");
      if (m.once) assert.equal(rolled.group === "ambush", false, name + ": a room's creatures are not lying in ambush");
    }
  }
});

// Several creatures on one map (each table's "number" dice decide the mix), and the ones that keep to a chamber ("area").
const raw = skip ? { tables: [] } : JSON.parse(fs.readFileSync(path.join(pack, "content", "encounters.json"), "utf8"));
const mixed = raw.tables.some(t => t.number) ? false : "this pack's tables have no creature mix";
const load = () => {
  const names = fs.readdirSync(path.join(pack, "Lairs", "images")).filter(f => / map\.\w+$/.test(f)).map(f => f.replace(/ map\.\w+$/, ""));
  return { names, data: Encounters.normalize(raw, n => names.includes(n) ? n : "", m => assert.fail(m)) };
};
const dice = n => 1 + Math.floor(Math.random() * n);

test("whatever the mix, one hero meets one or two on every map and four heroes four to eight; the mix adds up to the total", { skip }, () => {
  const { names, data } = load();
  for (const name of names) {
    const tables = Encounters.tablesFor(data, name), roam = tables.filter(t => !t.maps[name].area);
    if (!roam.length) continue;
    for (let i = 0; i < 60; i++) for (const heroes of [1, 4]) {
      const parts = Encounters.generateAll(tables, name, { heroes, grid: roam[0].maps[name].grid }, dice).filter(p => !p.rolled.area);
      const total = parts.reduce((sum, p) => sum + p.rolled.count, 0), lone = Encounters.generate(roam[0], name, { heroes }, () => 4).count;
      if (roam[0].maps[name].one) assert.equal(total, 1); else assert.ok(heroes === 1 ? total >= 1 && total <= 2 : total >= 4 && total <= 8, `${name}, ${heroes} heroes: ${total}`);
      assert.ok(total <= lone, name + ": never more than its first table alone would bring");
      assert.ok(parts.every(p => p.rolled.count >= 1 && p.rolled.squares.length === p.rolled.count && (parts.length === 1 || p.rolled.total === total)), name + ": the mix adds up");
    }
  }
});

test("every creature of a map with several can come, also for a hero alone", { skip: skip || mixed }, () => {
  const { names, data } = load();
  for (const name of names) {
    const tables = Encounters.tablesFor(data, name), roam = tables.filter(t => !t.maps[name].area);
    if (roam.length < 2) continue;
    const met = new Set();
    for (let i = 0; i < 3000; i++) for (const p of Encounters.generateAll(tables, name, { heroes: 1, grid: roam[0].maps[name].grid }, dice)) met.add(p.table.creature);
    assert.deepEqual([...met].sort(), tables.map(t => t.creature).sort(), name);
  }
});

test("a creature that keeps to a chamber stands inside it, one of it below five heroes, and waits", { skip: skip || mixed }, () => {
  const { names, data } = load();
  let chambers = 0;
  for (const name of names) for (const t of Encounters.tablesFor(data, name)) {
    const at = t.maps[name]; if (!at.area) continue;
    chambers++;
    assert.equal(at.passive, true, `${t.creature} on ${name}: it waits until provoked`);
    const [c1, r1, c2, r2] = at.area, [cols, rows] = at.grid;
    assert.ok(c2 <= cols && r2 <= rows, `${t.creature} on ${name}: its area is on the map`);
    for (const heroes of [1, 4, 5]) for (let i = 0; i < 40; i++) {
      const own = Encounters.generateAll([t], name, { heroes, grid: at.grid }, dice);
      assert.equal(own.length, 1);
      assert.ok(heroes < 5 ? own[0].rolled.count === 1 : own[0].rolled.count >= 1 && own[0].rolled.count <= 2);
      assert.ok(own[0].rolled.squares.length === own[0].rolled.count && own[0].rolled.squares.every(p => p.x * cols > c1 - 1 && p.x * cols < c2 && p.y * rows > r1 - 1 && p.y * rows < r2), `${t.creature} on ${name}: inside its chamber`);
    }
  }
  assert.ok(chambers > 0);
});

test("every monster profile of the campaign is in some table, or is a guardian, a boss or a creature of the finale", { skip: skip || mixed }, () => {
  const { data } = load(), read = f => JSON.parse(fs.readFileSync(path.join(pack, "content", f), "utf8"));
  const inTables = new Set(data.tables.map(t => t.creature));
  const guardians = new Set((read("map-things.json").guardians || []).flatMap(g => g.names));
  const placed = read("game-start.json").tokens.filter(t => t.kind === "villain" || (t.kind === "monster" && t.hidden === false)).map(t => t.name);
  const left = [];
  for (const f of fs.readdirSync(path.join(pack, "content", "monster-profiles")).filter(f => f.endsWith(".json"))) {
    const p = read("monster-profiles/" + f), all = [p.name, ...(p.tokenNames || [])];
    if (!all.some(n => inTables.has(n) || guardians.has(n) || placed.includes(n))) left.push(p.name);
  }
  assert.deepEqual(left, [], "these creatures never come into play");
  for (const t of data.tables) assert.ok(fs.existsSync(path.join(pack, decodeURIComponent(t.token.replace(/^\/content\//, "")))), t.creature + ": its token picture");
});
