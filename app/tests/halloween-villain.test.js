// Run from repository root: node --test app/tests/halloween-villain.test.js
// The Halloween villain's battlefield: built in the hall, the villain is placed hidden where the campaign's room-scenes.json
// says (the altar on the central rug, as the hall's lair note stages him), on open floor and clear of the heroes. In a room
// without a villain spot he goes to the middle of the map, as before.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { serve, sheet, until } = require("./darkness-kit.js");
const Configuration = require("../engine/map-configuration.js");
const Movement = require("../engine/movement.js");

const app = path.join(__dirname, "..");
const content = path.join(app, "..", "campaigns", "halloween-haunted-mansion");
const scenes = JSON.parse(fs.readFileSync(path.join(content, "content", "room-scenes.json"), "utf8")).rooms;

test("the campaign says where its villain appears in the hall: on the central rug, at the altar", () => {
  const spot = scenes["00 Start"].villain;
  assert.ok(spot, "00 Start has a villain spot");
  // The hall is 30 squares across and 28 down (lair note); the altar token is at column 16, row 17 (counted from 1).
  // The villain is Large: his 2 by 2 squares stand just north of the altar, columns 16-17, rows 15-16.
  assert.ok(Math.abs(spot.x * 30 - 16) < 0.01 && Math.abs(spot.y * 28 - 15) < 0.01, JSON.stringify(spot));
  for (const [room, s] of Object.entries(scenes)) if (room !== "00 Start") assert.equal(s.villain, undefined, room + " has no villain spot");
});

test("built in the hall, the villain is placed hidden at the altar on open floor; elsewhere in the middle", async t => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "vtt-villain-")), data = path.join(root, "data");
  fs.mkdirSync(data);
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const s = await serve(t, { root, data, content });
  const dm = await s.screen("dm", "Test DM");
  const maps = dm.hello.catalog.maps, hall = maps.find(m => m.name === "00 Start"), other = maps.find(m => m.name.startsWith("02 "));
  const villain = dm.hello.catalog.monsters.find(m => m.villain);
  assert.ok(hall && other && villain, "the hall, a lair and the villain are in the catalog");
  await s.dm({ type: "sheet", owner: "Player One", sheet: sheet("hero-a", "Test Hero A") });
  await s.dm({ type: "sheet", owner: "Player Two", sheet: sheet("hero-b", "Test Hero B") });
  await s.dm({ type: "map", url: hall.url });
  await until("the heroes are in the hall", () => dm.state().tokens.filter(k => k.sheetId && k.map === hall.url).length === 2);

  await s.dm({ type: "encounter", monster: villain.name, map: hall.url });
  const boss = await until("the villain is placed", () => dm.state().tokens.find(k => k.kind === "villain" && k.map === hall.url));
  assert.equal(boss.hidden, true);
  assert.equal(boss.size, 2);
  assert.ok(Math.abs(boss.x * 30 - 16) < 0.01 && Math.abs(boss.y * 28 - 15) < 0.01, "at the altar: " + boss.x * 30 + ", " + boss.y * 28);
  // clear of the heroes, who stand at the south stairs
  for (const h of dm.state().tokens.filter(k => k.sheetId)) assert.ok(Math.abs(h.y * 28 - 15) > 2, "the villain does not stand on a hero");
  // his four squares are open floor: no wall of the hall setup crosses them
  const setup = Configuration.validateEnvelope(JSON.parse(fs.readFileSync(path.join(content, "content", "map-configs", "00-start.json"), "utf8")));
  const grid = { squaresAcross: 30, width: hall.width, height: hall.height };
  for (const [dx, dy] of [[-0.5, -0.5], [0.5, -0.5], [-0.5, 0.5], [0.5, 0.5]]) {
    const sq = { x: boss.x + dx / 30, y: boss.y + dy / 28 };
    assert.equal(Movement.blocked({ config: setup.vision, grid, from: { x: boss.x, y: boss.y }, to: sq }).blocked, false, "square " + JSON.stringify(sq));
  }

  await s.dm({ type: "encounter", monster: villain.name, map: other.url });
  const elsewhere = await until("the villain is placed in the lair", () => dm.state().tokens.find(k => k.kind === "villain" && k.map === other.url));
  // the middle of the map, snapped to that room's own painted grid
  assert.ok(Math.abs(elsewhere.x - 0.5) < 0.05 && Math.abs(elsewhere.y - 0.5) < 0.05, JSON.stringify([elsewhere.x, elsewhere.y]));
});
