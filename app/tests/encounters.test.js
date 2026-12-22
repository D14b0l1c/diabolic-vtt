// Run from repository root: node --test app/tests/encounters.test.js
// Encounters the table rolls by itself (engine/encounters.js, content/encounters.json): rolled when a group sets out for a
// road, put down as it arrives, at the level of the highest hero in the game; nobody is told anything before that.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const Encounters = require("../engine/encounters.js");
const { serve, sheet } = require("./darkness-kit.js");

const names = ["00 Hall", "02 Road"];
const url = name => "/content/Lairs/images/" + encodeURIComponent(name + " map.png");
const [HALL, ROAD] = names.map(url);
const png = () => { const b = Buffer.alloc(33); Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]).copy(b); b.writeUInt32BE(13, 8); b.write("IHDR", 12, "ascii"); b.writeUInt32BE(1000, 16); b.writeUInt32BE(1000, 20); return b; };
const TABLE = (from, kind) => ({ version: 1, level: "campaign", tables: [{ name: "Road imps", creature: "Road Imp", token: "/content/Lairs/images/00%20Hall%20map.png",
  dice: { encounter: 20, count: 4, behaviour: 6 }, outcomes: [{ from, to: 20, kind }],
  counts: [{ from: 1, to: 2, by: [1], cap: 2 }, { from: 3, to: 20, by: [4], cap: "heroes" }], behaviours: [{ text: "Guarding the road", group: "guarding" }],
  maps: { "02 Road": { grid: [20, 20], guarding: [[10, 10]], moving: [[4, 4], [16, 16]], ambush: [[2, 2]] } } }] });
const PROFILE = { version: 1, name: "Road Imp", attacks: [{ name: "Bite", kind: "melee", damage: "Bite" }], statLines: [{ levels: "1-4", hp: 9, ac: 11, damage: { Bite: "1d4" } }, { levels: "5-20", hp: 40, ac: 15, damage: { Bite: "2d4" } }] };
const EXITS = { version: 1, exits: [{ map: "00 Hall", name: "Out", area: [0.9, 0, 1, 1], to: "02 Road", stop: "fork", arrive: { x: [0.2], y: [0.5, 0.5] } }] };
const PATHS = { version: 1, size: [100, 100], stops: [{ id: "hall", name: "the Hall", x: 50, y: 50, building: true, map: "00 Hall" }, { id: "fork", name: "the fork", x: 50, y: 80, map: "02 Road" }],
  paths: [{ ends: ["hall", "fork"], map: "02 Road", road: "the hall road" }] };

test("the dice: the outcome, the number capped by level and heroes, the side a moving group stands", () => {
  const data = Encounters.normalize(TABLE(13, "patrol"), name => url(name), () => {}), table = Encounters.tableFor(data, ROAD);
  const dice = (...list) => () => list.shift();
  assert.equal(Encounters.generate(table, ROAD, { level: 5, heroes: 3 }, dice(12)).count, 0, "below the table's rows nothing comes");
  assert.equal(Encounters.generate(table, ROAD, { level: 5, heroes: 3 }, dice(13, 1, 1)).count, 3);
  assert.equal(Encounters.generate(table, ROAD, { level: 1, heroes: 3 }, dice(13, 1, 1)).count, 1);
  const moving = { ...table, behaviours: [{ text: "Walking", group: "moving" }] };
  assert.equal(Encounters.generate(moving, ROAD, { level: 1, heroes: 1, side: "right" }, dice(13, 1, 1)).squares[0].x, 15.5 / 20);
  assert.equal(Encounters.tableFor(data, HALL), null);
});

async function game(t, table, auto = false) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "vtt-enc-")), data = path.join(root, "data"), content = path.join(root, "content");
  fs.mkdirSync(data); fs.mkdirSync(path.join(content, "Lairs", "images"), { recursive: true }); fs.mkdirSync(path.join(content, "content", "monster-profiles"), { recursive: true });
  for (const name of names) fs.writeFileSync(path.join(content, "Lairs", "images", name + " map.png"), png());
  for (const [f, v] of [["map-exits", EXITS], ["village-paths", PATHS], ["encounters", table], ["monster-profiles/Road Imp", PROFILE]]) fs.writeFileSync(path.join(content, "content", f + ".json"), JSON.stringify(v));
  const f = await serve(t, { root, data, content });
  f.watcher = await f.screen("dm", "Test DM");
  if (!auto) await f.dm({ type: "autoFight", on: false }); // most of these tests are about the dice alone: nothing comes or starts by itself
  for (const map of names.map(url)) await f.dm({ type: "grid", url: map, cols: 20 });
  await f.dm({ type: "map", url: HALL });
  await f.dm({ type: "sheet", owner: "Player One", sheet: sheet("hero-00a", "Hero A", { room: HALL }) });
  await f.dm({ type: "sheet", owner: "Player Two", sheet: sheet("hero-00b", "Hero B", { level: 9, room: HALL }) });
  await f.dm({ type: "team", id: "hero-00b", group: 2 });
  await f.sync(f.watcher);
  f.imps = async () => { await f.sync(f.watcher); return f.watcher.state().tokens.filter(k => k.name === "Road Imp"); };
  f.walk = async () => {
    const id = (await (async () => { await f.sync(f.watcher); return f.watcher.state().tokens.find(k => k.sheetId === "hero-00a"); })()).id;
    await f.dm({ type: "move", id, x: 0.85, y: 0.5 });
    return f.action({ type: "move", id, x: 0.95, y: 0.5 }, "Player One", "player");
  };
  return f;
}

test("nothing is said or placed before the heroes reach the road; on arrival the imps stand at the campaign's highest level", async t => {
  const f = await game(t, TABLE(1, "patrol"));
  assert.deepEqual(await f.imps(), []);
  assert.ok(!f.watcher.messages.some(m => m.type === "chat" && /Road Imp/.test(m.entry.text)), "the DM is told nothing of it");
  await f.walk();
  const imps = await f.imps();
  assert.equal(imps.length, 1, "one hero in the group, so the cap is one");
  assert.deepEqual([imps[0].hpMax, imps[0].ac, imps[0].stat.L, imps[0].hidden, imps[0].map], [40, 15, 9, false, ROAD], "level 9 of the hero who stayed behind sets the numbers");
  assert.deepEqual([imps[0].x, imps[0].y], [0.475, 0.475]);
  assert.ok(f.watcher.messages.some(m => m.type === "chat" && m.entry.secret && /1 Road Imp, guarding the road, level 9\./.test(m.entry.text)));
  await f.dm({ type: "remove", id: imps[0].id });
  assert.deepEqual(await f.imps(), [], "the DM may take it off again");
});

test("an ambush is put down hidden, and no roll means no token", async t => {
  const hidden = await game(t, TABLE(1, "ambush"));
  await hidden.walk();
  assert.equal((await hidden.imps())[0].hidden, true);
  const none = await game(t, TABLE(1, "none"));
  await none.walk();
  assert.deepEqual(await none.imps(), []);
});

test("a party's first walked road always has monsters, a few squares from the hero; after that the dice decide", async t => {
  const f = await game(t, TABLE(1, "none"), true);
  await f.walk();
  const [imp, ...more] = await f.imps(), hero = f.watcher.state().tokens.find(k => k.sheetId === "hero-00a");
  assert.equal(more.length, 0);
  assert.equal(imp.hidden, false);
  assert.ok(Math.hypot(imp.x - hero.x, imp.y - hero.y) <= 0.31, "close enough to be seen: " + [imp.x, imp.y, hero.x, hero.y]);
  await f.dm({ type: "remove", id: imp.id });
  await f.dm({ type: "room", id: "hero-00a", url: HALL });
  await f.walk();
  assert.deepEqual(await f.imps(), [], "the second road rolls as the table says");
});

test("heroes the DM sends to a road meet what its table rolls", async t => {
  const f = await game(t, TABLE(1, "patrol"), true);
  await f.dm({ type: "room", id: "hero-00a", url: ROAD });
  assert.equal((await f.imps()).length, 1);
});
