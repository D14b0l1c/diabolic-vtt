// Run from repository root: node --test app/tests/room-scene-player-line.test.js
// A room's player-facing line (content/room-scenes.json "player") reaches the players. The file is the DM's (it holds the DM's
// summary, the dice and where the villain stands) and a player's screen is refused it, so the player's catalog carries each
// shown room's line instead, and the player's page no longer asks for the file (found by the Phase 12 browser smoke check:
// every player screen logged a refused request for it, and no player ever saw a room's line).
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { serve, sheet } = require("./darkness-kit.js");
const { fetchTimed: fetch } = require("./server-test-kit.js");

const content = path.join(__dirname, "..", "..", "campaigns", "halloween-haunted-mansion");
const scenes = JSON.parse(fs.readFileSync(path.join(content, "content", "room-scenes.json"), "utf8")).rooms;

test("a player's catalog carries each shown room's player line and nothing else of the DM's room scenes", { timeout: 60000 }, async t => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "vtt-scene-")), data = path.join(root, "data");
  fs.mkdirSync(data);
  const s = await serve(t, { root, data, content });
  await s.dm({ type: "sheet", owner: "Player One", sheet: sheet("hero-00a", "Test Hero A") });
  const dm = await s.screen("dm", "Test DM"), one = await s.screen("player", "Player One", "hero-00a");
  const shown = one.hello.catalog.maps;
  assert.ok(shown.length >= 1, "the player is shown the hall at least");
  for (const m of shown) assert.equal(m.scene, scenes[m.name]?.player, m.name + ": its player line");
  // the DM's own catalog is as before (the DM's page reads the whole file)
  assert.ok(dm.hello.catalog.maps.every(m => !("scene" in m)));
  // nothing of the DM's part of a scene reaches the player
  for (const m of shown) { const dmText = scenes[m.name]?.dm; if (dmText) assert.ok(!one.raw.includes(JSON.stringify(dmText).slice(1, 60)), m.name + ": the DM's summary is not sent"); }
  // a lair the game has not shown is not in the catalog, nor its line
  const hidden = Object.keys(scenes).filter(name => !shown.some(m => m.name === name));
  assert.ok(hidden.length > 0, "some lairs are not shown yet");
  for (const name of hidden) assert.ok(!one.raw.includes(JSON.stringify(scenes[name].player).slice(1, 60)), name + ": an unshown room's line is not sent");
  // the file itself stays the DM's
  assert.equal((await fetch(s.base + "/content/content/room-scenes.json")).status, 404);
});

test("the player's page shows the line from its catalog and does not ask for the DM's file", () => {
  const src = fs.readFileSync(path.join(__dirname, "..", "client", "encounter-controls.js"), "utf8");
  const load = src.slice(src.indexOf("function loadRoomScenes"), src.indexOf("function roomScene()"));
  assert.match(load, /if\(roomSceneLoad!=="idle"\|\|!isDM\(\)\)return;/, "a player's screen never fetches room-scenes.json");
  const scene = src.slice(src.indexOf("function roomScene()"), src.indexOf("function renderRoomScene"));
  assert.match(scene, /if\(!isDM\(\)\)return m&&typeof m\.scene==="string"\?\{player:(?:forTable\()?m\.scene/, "a player's scene is the catalog's line");
});
