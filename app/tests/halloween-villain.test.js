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

// The hall's grid comes from its lair note's size line; the villain spot from room-scenes.json. Nothing about the hall's
// picture is pinned here, so the hall can be redrawn and these rules still hold.
const hallNote = fs.readFileSync(path.join(content, "Lairs", "00 Start.md"), "utf8").match(/^Size:\s*(\d+)\s*x\s*(\d+)/m);
const [COLS, ROWS] = [Number(hallNote[1]), Number(hallNote[2])];

test("the campaign says where its villain appears in the hall: inside the room, on the grid for a Large token", () => {
  const spot = scenes["00 Start"].villain;
  assert.ok(spot, "00 Start has a villain spot");
  // The villain is Large: the middle of his 2 by 2 squares is a grid crossing, at least one square in from every edge.
  const c = spot.x * COLS, r = spot.y * ROWS;
  assert.ok(Math.abs(c - Math.round(c)) < 0.01 && Math.abs(r - Math.round(r)) < 0.01, "on a grid crossing: " + JSON.stringify(spot));
  assert.ok(c >= 1 && c <= COLS - 1 && r >= 1 && r <= ROWS - 1, "inside the room: " + JSON.stringify(spot));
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
  const spot = scenes["00 Start"].villain;
  assert.ok(Math.abs((boss.x - spot.x) * COLS) < 0.01 && Math.abs((boss.y - spot.y) * ROWS) < 0.01, "at the altar: " + boss.x * COLS + ", " + boss.y * ROWS);
  // clear of the heroes, who stand at the arrival squares
  for (const h of dm.state().tokens.filter(k => k.sheetId)) assert.ok(Math.abs(h.x - boss.x) * COLS >= 1.5 || Math.abs(h.y - boss.y) * ROWS >= 1.5, "the villain does not stand on a hero");
  // his four squares are open floor: no wall of the hall setup crosses them
  const setup = Configuration.validateEnvelope(JSON.parse(fs.readFileSync(path.join(content, "content", "map-configs", "00-start.json"), "utf8")));
  const grid = { squaresAcross: COLS, width: hall.width, height: hall.height };
  for (const [dx, dy] of [[-0.5, -0.5], [0.5, -0.5], [-0.5, 0.5], [0.5, 0.5]]) {
    const sq = { x: boss.x + dx / COLS, y: boss.y + dy / ROWS };
    assert.equal(Movement.blocked({ config: setup.vision, grid, from: { x: boss.x, y: boss.y }, to: sq }).blocked, false, "square " + JSON.stringify(sq));
  }

  await s.dm({ type: "encounter", monster: villain.name, map: other.url });
  const elsewhere = await until("the villain is placed in the lair", () => dm.state().tokens.find(k => k.kind === "villain" && k.map === other.url));
  // the middle of the map, snapped to that room's own painted grid
  assert.ok(Math.abs(elsewhere.x - 0.5) < 0.05 && Math.abs(elsewhere.y - 0.5) < 0.05, JSON.stringify([elsewhere.x, elsewhere.y]));
});
