// The same table as performance/multiplayer-sync.test.js measures (eight screens), with the fight left on: until the rolls are
// in, a hero cannot be moved, and no screen is told of a move that was refused.
"use strict";
const test = require("node:test"), assert = require("node:assert/strict");
const { assuranceServer, mapUrl, sheet } = require("./performance/assurance-kit.js");
const HALL = mapUrl("00 Start");

test("with a fight waiting for initiative, a player's move is refused and all eight screens keep the hero where it was", { timeout: 60000 }, async t => {
  const s = await assuranceServer(t), dm = await s.screen("dm", "Test DM"), players = [];
  await s.dm({ type: "grid", url: HALL, cols: 20 });
  for (let i = 1; i <= 6; i++) await s.dm({ type: "sheet", owner: "Player " + i, sheet: sheet("hero-00" + i, "Hero " + i) });
  await s.dm({ type: "add", name: "Ghoul", kind: "monster", map: HALL, x: 0.525, y: 0.525, hpMax: 10, url: "" });
  for (let i = 1; i <= 6; i++) { const c = await s.screen("player", "Player " + i); await c.play("hero-00" + i); players.push(c); }
  const screens = [dm, ...players, await s.screen("player", "Table")]; assert.equal(screens.length, 8);
  await s.dm({ type: "initAsk", map: HALL }); await s.sync(...screens);
  assert.ok(Object.values(dm.state().init).some(it => it.waiting), "the rolls are awaited");
  const at = () => screens.map(c => { const k = c.state().tokens.find(k => k.sheetId === "hero-001" || k.name === "Hero 1"); return k && [k.x, k.y].join(); }), before = at(), hero = dm.state().tokens.find(k => k.name === "Hero 1");
  assert.ok(before.every(Boolean), "every screen shows the hero");
  const [status, text] = await s.action({ type: "move", id: hero.id, x: hero.x + 0.05, y: hero.y }, "Player 1", "player");
  assert.match(text, /Roll initiative first!/, status + " " + text);
  await s.sync(...screens); assert.deepEqual(at(), before);
});
