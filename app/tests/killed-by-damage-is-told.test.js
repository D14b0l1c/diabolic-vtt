// Run from repository root: node --test app/tests/killed-by-damage-is-told.test.js
// What the table is told when damage takes a hero to 0 hit points or hurts one who lies there (SRD 5.1, "Dropping to 0 Hit
// Points"): knocked down while the hero can still be saved, fallen when the damage kills (as much left over as the hero's hit
// point maximum, or the third failed death save).
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { HALL, fixture, sheet } = require("./darkness-kit");
const { actionHeaders, fetchTimed } = require("./server-test-kit");
const { diceEnv } = require("./seeded-dice");

test("damage that kills a hero says so; damage that only drops one says knocked down", async t => {
  const f = await fixture(t, { configuration: null, env: diceEnv(1, { 20: 15, 6: 3 }) });
  const stats = { level: 3, ac: 12, speed: 30, abil: { str: 16, dex: 14, con: 12, int: 10, wis: 10, cha: 10 } };
  await f.dm({ type: "sheet", owner: "Player One", sheet: sheet("hero-00a", "Hero A", { ...stats, hp: 40, hpMax: 40 }) });
  await f.dm({ type: "sheet", owner: "Player Two", sheet: sheet("hero-00b", "Hero B", { ...stats, hp: 5, hpMax: 20 }) });           // 6 damage: down, alive
  await f.dm({ type: "sheet", owner: "Player Two", sheet: sheet("hero-00c", "Hero C", { ...stats, hp: 3, hpMax: 3 }) });            // 6 damage: 3 left over, all its health again
  await f.dm({ type: "sheet", owner: "Player Two", sheet: sheet("hero-00d", "Hero D", { ...stats, hp: 0, hpMax: 20, death: { s: 0, f: 2 } }) }); // 6 damage: the third failed death save
  await f.dm({ type: "autoFight", on: false });
  const one = await f.screen("player", "Player One", "hero-00a"), now = () => f.sync(f.watcher, one);
  await now();
  for (const [i, name] of ["Hero B", "Hero C", "Hero D"].entries()) await f.move(name, 0.275, 0.425 + i * 0.05);
  await f.dm({ type: "add", map: HALL, url: "", name: "Grumble", kind: "monster", x: 0.775, y: 0.525, hpMax: 100 });
  await now();
  const post = async a => { const r = await fetchTimed(f.base + "/api/action", { method: "POST", headers: await actionHeaders(f.base, "player", "Player One"), body: JSON.stringify({ who: "Player One", role: "player", connection: one.id, ...a }) }); const out = await r.json(); await now(); return out; };
  const hero = name => f.watcher.state().sheets.find(s => s.name === name), it = () => f.watcher.state().init[HALL];
  await f.dm({ type: "initRoll", map: HALL }); await now();
  if (it().waiting) { await f.dm({ type: "initFill", map: HALL }); await now(); }
  for (let i = 0; i < 12 && it().order[it().turn].tokenId !== f.token("Hero A").id; i++) { await f.dm({ type: "initNext", map: HALL }); await now(); }
  assert.equal(it().order[it().turn].tokenId, f.token("Hero A").id);
  // the DM rules that Hero A's clumsy trick hurts a friend: 2d6 is 6
  const spill = async (name, cost) => {
    await post({ type: "improvAsk", said: "I swing the chandelier at " + name, targetId: f.token(name).id });
    const ask = f.watcher.state().improv.asks.find(x => x.status === "open");
    await f.dm({ type: "improvRule", id: ask.id, answer: "yes", ruling: { name: "Swing the chandelier", kind: "check", skill: "Athletics", dc: 5, cost, target: "creature", range: 60, success: [{ do: "damage", dice: "2d6", type: "bludgeoning", to: "target" }] } });
    await now();
    return (await post({ type: "improvDo", askId: ask.id })).message;
  };
  const down = await spill("Hero B", "action");
  assert.match(down, /Hero B takes 6 bludgeoning damage\. Hero B is knocked down!$/);
  assert.deepEqual([hero("Hero B").hp, (hero("Hero B").death || {}).f || 0], [0, 0]);
  const outright = await spill("Hero C", "bonus");
  assert.match(outright, /Hero C takes 6 bludgeoning damage\. Hero C has fallen\.$/);
  assert.doesNotMatch(outright, /knocked down/);
  assert.deepEqual([hero("Hero C").hp, hero("Hero C").death.f], [0, 3]);
  const third = await spill("Hero D", "movement");
  assert.match(third, /Hero D takes 6 bludgeoning damage\. Hero D has fallen\.$/);
  assert.equal(hero("Hero D").death.f, 3);
});
