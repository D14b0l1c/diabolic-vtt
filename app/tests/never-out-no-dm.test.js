// Run from repository root: node --test app/tests/never-out-no-dm.test.js
// With no DM a hero is never out for good: one who has fallen (three failed death saves) or lies knocked out wakes with 1 hit
// point when the fight where they lie is over, and is asked to rest; a friend beside them can help them up during the fight;
// a group beaten while the others are elsewhere is carried home.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const { HALL, OTHER, fixture, until } = require("./darkness-kit");
const { actionHeaders, fetchTimed, forgetDM } = require("./server-test-kit");

const FAST = { AUTO_STEP_MS: "100", AUTO_GONE_MS: "300", AUTO_ANSWER_MS: "1200", AUTO_TURN_MS: "1500", AUTO_DM_IDLE_MS: "200", AUTO_WIPE_MS: "400" };
const WOKE = "You wake up! You have 1 HP. Rest to feel better.";
const foe = (map, x, y) => ({ id: "foe-1", url: "/minion.svg", name: "Goblin", kind: "monster", owner: "", map, x, y, size: 1, hidden: false, conds: [], hp: 500, hpMax: 500 });

// the game as a DM left it, changed, with only the two players' screens connected
async function table(t, change) {
  const f = await fixture(t, { configuration: null, env: FAST });
  const saved = await f.saved();
  await f.stop();
  change(saved);
  fs.writeFileSync(f.file, JSON.stringify(saved));
  forgetDM(f.base);
  await f.start();
  f.one = await f.screen("player", "Player One", "hero-00a");
  f.two = await f.screen("player", "Player Two", "hero-00b");
  await new Promise(r => setTimeout(r, 400)); // the DM's last press is long enough ago
  f.send = async (a, screen) => {
    const r = await fetchTimed(f.base + "/api/action", { method: "POST", headers: await actionHeaders(f.base, "player", screen.name), body: JSON.stringify({ who: screen.name, role: "player", connection: screen.id, ...a }) });
    return r.status === 200 ? r.json() : { status: r.status };
  };
  f.hero = (screen, id) => screen.state().sheets.find(s => s.id === id);
  f.mine = (screen, id) => screen.state().tokens.find(k => k.sheetId === id);
  f.kick = () => f.send({ type: "move", id: f.mine(f.two, "hero-00b").id, x: f.mine(f.two, "hero-00b").x, y: f.mine(f.two, "hero-00b").y }, f.two);
  return f;
}
const fallen = s => { const a = s.sheets.find(x => x.id === "hero-00a"); a.hp = 0; a.death = { s: 0, f: 3 }; return a; };

test("no fight where they lie: a fallen hero wakes with 1 hit point, the death saves are cleared, and their player is asked to rest", async t => {
  const f = await table(t, s => { fallen(s); });
  await f.kick();
  await until("the fallen hero wakes", () => f.hero(f.one, "hero-00a").hp === 1);
  assert.deepEqual(f.hero(f.one, "hero-00a").death, { s: 0, f: 0 });
  const ask = await until("the pop-up", () => (f.one.state().fightAsk || {}).exit);
  assert.equal(ask.text, WOKE);
  assert.deepEqual(ask.options.map(o => o.label), ["Rest", "Not now"]);
  assert.equal((f.two.state().fightAsk || {}).exit, undefined, "only the hero who woke is asked");
  assert.deepEqual(await f.send({ type: "exitAnswer", id: ask.id, key: "rest" }, f.one), { message: "Fully rested!" });
  await until("rested", () => f.hero(f.one, "hero-00a").hp === f.hero(f.one, "hero-00a").hpMax);
  await until("the pop-up is gone", () => !(f.one.state().fightAsk || {}).exit);
});

test("during the fight a friend can help a fallen hero up, and the fallen hero's own card says so", async t => {
  const f = await table(t, s => {
    fallen(s); const b = s.sheets.find(x => x.id === "hero-00b"); b.hp = b.hpMax = 400;
    const k = s.tokens.find(k => k.sheetId === "hero-00b"); s.tokens.push(foe(HALL, Math.min(0.95, k.x + 0.1), k.y));
  });
  await f.kick();
  await until("a fight is on", () => f.two.state().init[HALL]);
  const down = f.mine(f.two, "hero-00a");
  await f.send({ type: "initMine", sheetId: "hero-00b" }, f.two);
  // offered on the helper's own turn (from across the room it says to move next to them first)
  let card;
  for (const end = Date.now() + 30000; Date.now() < end; await new Promise(r => setTimeout(r, 60))) {
    card = (await f.send({ type: "fightCard", targetId: down.id }, f.two)).card;
    if (card && card.choices.some(c => c.label === "Help them up")) break;
  }
  assert.ok(card.choices.some(c => c.label === "Help them up"), JSON.stringify(card.choices.map(c => c.label)));
  assert.equal(card.choices.some(c => c.label === "Stop the bleeding"), false);
  const own = (await f.send({ type: "fightCard", targetId: f.mine(f.one, "hero-00a").id }, f.one)).card;
  assert.match(own.note, /A friend next to you can help you up, and you wake up when the fight is over\./);
  await new Promise(r => setTimeout(r, 800));
  assert.equal(f.hero(f.one, "hero-00a").hp, 0, "nobody wakes while the fight goes on");
});

test("beaten and alone among what beat them, with the others elsewhere: help carries the fallen home, rested", async t => {
  const f = await table(t, s => {
    const a = fallen(s); a.room = OTHER;
    const k = s.tokens.find(k => k.sheetId === "hero-00a"); k.map = OTHER; s.tokens.push(foe(OTHER, Math.min(0.95, k.x + 0.1), k.y));
    // the hero who plays on elsewhere is being asked something of their own
    s.pendingHit = { id: "ask-b", at: Date.now(), kind: "fall", map: HALL, sheetId: "hero-00b", text: "Hero B is falling.", options: [{ key: "take", label: "Fall" }] };
    s.fall = { map: HALL, sheetId: "hero-00b" };
  });
  await f.kick();
  await until("the hero is home and healthy", () => { const a = f.hero(f.one, "hero-00a"); return a.room === HALL && a.hp === a.hpMax; });
  assert.equal(f.hero(f.two, "hero-00b").room || HALL, HALL, "the hero who was elsewhere is not moved");
  assert.equal((f.one.state().fightAsk || {}).rescue.text.startsWith("Help came!"), true);
  // the others play on: they are not told, and what they were being asked is still asked
  assert.ok(!(f.two.state().fightAsk || {}).rescue, "no rescue pop-up on the other player's screen");
  assert.ok(!f.two.messages.some(m => m.type === "chat" && /Help came!/.test(m.entry.text || "")), "and no line of it");
  const saved = JSON.parse(fs.readFileSync(f.file, "utf8"));
  assert.equal((saved.pendingHit || {}).id, "ask-b", "the other hero's question stands");
  assert.ok(saved.fall);
});

test("starting the campaign over forgets what the dice brought, which guardians called for help and who was asked to rest", async t => {
  const f = await table(t, s => { s.appeared = { [HALL]: { list: [], text: "2 Goblins appear!" } }; s.bossHelped = [HALL]; s.wakeAsks = { "hero-00a": { id: "w", at: Date.now() } }; });
  await f.dm({ type: "campaignReset" });
  const saved = await f.saved();
  assert.deepEqual([saved.appeared, saved.bossHelped, saved.wakeAsks], [undefined, undefined, undefined]);
});
