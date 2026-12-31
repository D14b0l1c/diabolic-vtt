// Run from repository root: node --test app/tests/readied-against-self-played-monster.test.js
// The Ready action against a monster that plays its own turn (a game without a DM): when the monster's walk is what the hero
// was waiting for, its turn waits before its attacks until the hero answers or the question's wait runs out, and then goes on
// from where it stands. Before, it walked, struck and ended its turn in one step, and the hero was asked too late or never.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const { HALL, fixture, sheet, until } = require("./darkness-kit");
const { actionHeaders, fetchTimed, forgetDM } = require("./server-test-kit");
const { diceEnv } = require("./seeded-dice");
const { savedNow } = require("./no-dm-kit");

const HERO = { level: 3, hp: 90, hpMax: 90, ac: 14, speed: 30, abil: { str: 16, dex: 20, con: 14, int: 10, wis: 10, cha: 10 }, attacks: [{ name: "Longsword", hit: 20, dmg: "1d8+3 slashing" }] };
// Hero A at the left (0.225, 0.525), the monster five squares to the right, Hero B (when there) far at the right. The DM
// sets the scene and leaves; every d20 is a 12 and every d8 a 5, so the Longsword does 8. The order is Hero A, the monster, Hero B.
async function table(t, { two = false, monsterHp = 40 } = {}) {
  const f = await fixture(t, { configuration: null, env: { AUTO_STEP_MS: "100", AUTO_GONE_MS: "300", AUTO_ANSWER_MS: "1500", AUTO_TURN_MS: "60000", ...diceEnv(1, { 20: 12, 8: 5, 6: 3 }) } });
  await f.dm({ type: "sheet", owner: "Player One", sheet: sheet("hero-00a", "Hero A", HERO) });
  if (two) await f.dm({ type: "sheet", owner: "Player Two", sheet: sheet("hero-00b", "Hero B", { ...HERO, abil: { ...HERO.abil, dex: 8 } }) });
  else await f.dm({ type: "remove", id: f.token("Hero B").id });
  await f.dm({ type: "add", map: HALL, url: "", name: "Grumble", kind: "monster", x: 0.475, y: 0.525, hpMax: monsterHp });
  await f.saved(); await f.stop(); forgetDM(f.base); await f.start();
  f.screens = async () => { f.one = await f.screen("player", "Player One", "hero-00a"); if (two) f.two = await f.screen("player", "Player Two", "hero-00b"); };
  await f.screens();
  f.send = async (a, screen = f.one) => {
    const r = await fetchTimed(f.base + "/api/action", { method: "POST", headers: await actionHeaders(f.base, "player", screen.name), body: JSON.stringify({ who: screen.name, role: "player", connection: screen.id, ...a }) });
    return r.status === 200 ? r.json() : { status: r.status };
  };
  f.tok = name => f.one.state().tokens.find(k => k.name === name);
  f.up = () => { const it = f.one.state().init[HALL], o = it && !it.waiting && it.order[it.turn]; return o ? (f.one.state().tokens.find(k => k.id === o.tokenId) || {}).name : null; };
  f.lines = async () => (await savedNow(f.base, f.file)).chat.map(e => e.text || e.label || "");
  f.asked = () => until("the hero is asked", () => (f.one.state().fightAsk || {}).react);
  f.strike = react => f.send({ type: "fightReact", id: react.id, key: react.options.find(o => /Longsword/.test(o.label)).key });
  const own = f.tok("Hero A");
  await f.send({ type: "move", id: own.id, x: own.x, y: own.y }); // the game looks round at the first thing a player does
  await until("the fight is waiting for a roll", () => f.one.state().init[HALL]);
  await f.send({ type: "initMine", sheetId: "hero-00a" }); if (two) await f.send({ type: "initMine", sheetId: "hero-00b" }, f.two);
  await until("Hero A's turn", () => f.up() === "Hero A");
  // Hero A takes Ready and ends the turn
  const id = own.id, c = (await f.send({ type: "fightCard", targetId: id })).card.choices.find(c => c.label === "Ready: hit what comes close");
  assert.ok(c && !c.off, "Ready is offered");
  await f.send({ type: "fightDo", targetId: id, key: c.key });
  await f.send({ type: "initDone", map: HALL, sheetId: "hero-00a" });
  return f;
}
const at = (lines, re) => lines.findIndex(x => re.test(x));

test("one hero: the readied blow is offered while the monster's turn waits, and lands before its attack", async t => {
  const f = await table(t), react = await f.asked();
  assert.match(react.text, /^The Grumble moves\. You were waiting for this!/);
  assert.equal(f.up(), "Grumble", "its turn is not over");
  assert.equal(at(await f.lines(), /Grumble rolls to hit/), -1, "it has not struck yet");
  assert.match((await f.strike(react)).message, /Hero A hits the Grumble with Longsword for 8 damage/);
  await until("Hero A's next turn", () => f.up() === "Hero A");
  const lines = await f.lines(), blow = at(lines, /Hero A hits the Grumble with Longsword/), bite = at(lines, /Grumble rolls to hit Hero A/);
  assert.ok(blow >= 0 && bite > blow, "the hero's blow, then the monster's attack: " + blow + ", " + bite);
  assert.equal(lines.filter(x => /Grumble rolls to hit Hero A/.test(x)).length, 1, "it attacks once, from where it stands");
  assert.equal(f.tok("Grumble").hp, 32);
});

test("two heroes: the question comes in the monster's turn, not in the next hero's", async t => {
  const f = await table(t, { two: true }), react = await f.asked();
  assert.equal(f.up(), "Grumble");
  await f.strike(react);
  await until("Hero B's turn", () => f.up() === "Hero B");
  const lines = await f.lines();
  assert.ok(at(lines, /Grumble rolls to hit Hero A/) > at(lines, /Hero A hits the Grumble with Longsword/));
});

test("unanswered: after the question's wait the monster goes on and attacks", async t => {
  const f = await table(t); await f.asked();
  const began = Date.now();
  await until("Hero A's next turn", () => f.up() === "Hero A");
  assert.ok(Date.now() - began >= 1000, "it waited for the answer first");
  const lines = await f.lines();
  assert.equal(lines.filter(x => /Grumble rolls to hit Hero A/.test(x)).length, 1);
  assert.equal(at(lines, /Hero A hits the Grumble/), -1);
});

test("the readied blow drops the monster: its turn is over and it never attacks", async t => {
  const f = await table(t, { monsterHp: 5 }), react = await f.asked();
  assert.match((await f.strike(react)).message, /is down/);
  await until("the fight is over", () => !f.one.state().init[HALL]);
  assert.equal(at(await f.lines(), /Grumble rolls to hit/), -1);
  assert.equal(f.one.state().sheets.find(s => s.id === "hero-00a").hp, 90);
});

test("a restart while the question waits: it is asked again, and the monster does not walk a second time", async t => {
  const f = await table(t); await f.asked();
  const saved = await savedNow(f.base, f.file), was = saved.tokens.find(k => k.name === "Grumble");
  await f.stop(); fs.writeFileSync(f.file, JSON.stringify(saved)); forgetDM(f.base); await f.start(); await f.screens();
  const react = await f.asked();
  assert.equal(f.up(), "Grumble");
  await f.strike(react);
  await until("Hero A's next turn", () => f.up() === "Hero A");
  const lines = await f.lines();
  assert.ok(at(lines, /Grumble rolls to hit Hero A/) > at(lines, /Hero A hits the Grumble with Longsword/));
  assert.deepEqual([f.tok("Grumble").x, f.tok("Grumble").y], [was.x, was.y]);
});
