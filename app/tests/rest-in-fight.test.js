// Run from repository root: node --test app/tests/rest-in-fight.test.js
// A player's hero cannot take a long rest in the middle of a fight: the server refuses it and the screens do not offer it.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { HALL, fixture, sheet } = require("./darkness-kit");
const { actionHeaders, fetchTimed } = require("./server-test-kit");

test("a long rest is refused while the hero's map has a fight, and given once the fight is over", async t => {
  const f = await fixture(t, { configuration: null });
  await f.dm({ type: "sheet", owner: "Player One", sheet: sheet("hero-00a", "Hero A", { cls: "Fighter 3", level: 3, hp: 9, hpMax: 28 }) });
  const one = await f.screen("player", "Player One", "hero-00a");
  const rest = async () => { const r = await fetchTimed(f.base + "/api/action", { method: "POST", headers: await actionHeaders(f.base, "player", "Player One"), body: JSON.stringify({ who: "Player One", role: "player", connection: one.id, type: "sheetRest", id: "hero-00a" }) }); const out = r.status === 200 ? await r.json() : {}; await f.sync(f.watcher, one); return out; };
  const hp = () => f.watcher.state().sheets.find(s => s.id === "hero-00a").hp;
  await f.dm({ type: "autoFight", on: false });
  await f.dm({ type: "add", map: HALL, url: "", name: "Grumble", kind: "monster", x: 0.275, y: 0.525, hpMax: 50 }); await f.sync(f.watcher, one);
  await f.dm({ type: "initRoll", map: HALL }); await f.sync(f.watcher, one);
  assert.ok(f.watcher.state().init[HALL]);
  assert.equal((await rest()).message, "You can rest when the fight is over."); assert.equal(hp(), 9);
  await f.dm({ type: "initEnd", map: HALL }); await f.sync(f.watcher, one);
  assert.equal(f.watcher.state().init[HALL], undefined);
  assert.equal((await rest()).message, undefined); assert.equal(hp(), 28);
});

test("the player's screens say so before changing anything", () => {
  const read = n => fs.readFileSync(path.join(__dirname, "..", "client", n), "utf8");
  assert.match(read("player.js"), /if \(\(state\.tokens \|\| \[\]\)\.some\(t => t\.sheetId === s\.id && \(state\.init \|\| \{\}\)\[t\.map\]\)\) return toast\("You can rest when the fight is over\.", "bad"\);\s+if \(!confirm\("Take a long rest\?/);
  assert.match(read("builder.js"), /toast\("You can rest when the fight is over\.", "bad"\); return; \}\s+if \(typeof flush === "function"\) flush\(\);\s+SheetSync\.longRest\(s\)/);
});
