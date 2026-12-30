// Run from repository root: node --test app/tests/party-wipe.test.js
// Everybody down with no DM: after a short pause the party wakes at the campaign's start, so the game goes on.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const Fight = require("../client/fight.js");
const { HALL, OTHER, serve, fixture, sheet, until } = require("./darkness-kit");
const { actionHeaders, fetchTimed, forgetDM } = require("./server-test-kit");
const { diceEnv } = require("./seeded-dice.js");

const FAST = { AUTO_STEP_MS: "100", AUTO_GONE_MS: "300", AUTO_ANSWER_MS: "1200", AUTO_TURN_MS: "1500", AUTO_WIPE_MS: "800" };
const A = "hero-00a", B = "hero-00b";
const sleep = ms => new Promise(r => setTimeout(r, ms));
const down = (f = 0, s = 0) => ({ hp: 0, death: { s, f } });

// Both heroes are on the second map ("the road") with a monster; change() sets the scene in the save while nobody is connected.
async function road(t, change, env) {
  const f = await fixture(t, { configuration: null, env: { ...FAST, ...env } });
  await f.dm({ type: "grid", url: OTHER, cols: 20 });
  for (const id of [A, B]) await f.dm({ type: "room", id, url: OTHER });
  await f.dm({ type: "add", map: OTHER, url: "", name: "Grumble", kind: "monster", x: 0.525, y: 0.525, hpMax: 40 });
  const saved = await f.saved();
  await f.stop();
  change(saved, id => saved.sheets.find(s => s.id === id), saved.tokens.find(k => k.name === "Grumble"));
  fs.writeFileSync(f.file, JSON.stringify(saved));
  forgetDM(f.base);
  await f.start();
  f.play = async () => {
    f.one = await f.screen("player", "Player One", A);
    f.two = await f.screen("player", "Player Two", B);
    const own = f.one.state().tokens.find(k => k.sheetId === A); // the game looks round at the first thing a player does
    await fetchTimed(f.base + "/api/action", { method: "POST", headers: await actionHeaders(f.base, "player", "Player One"),
      body: JSON.stringify({ who: "Player One", role: "player", connection: f.one.id, type: "move", id: own.id, x: own.x, y: own.y }) });
  };
  f.hero = id => f.one.state().sheets.find(s => s.id === id);
  f.at = id => f.one.state().tokens.find(k => k.sheetId === id).map;
  f.chat = () => [...f.one.hello.state.chat, ...f.one.messages.filter(m => m.type === "chat").map(m => m.entry)].map(e => e.text || e.label || "");
  return f;
}
const rescued = f => until("help came", () => f.chat().some(x => /Help came!/.test(x)) && f.at(A) === HALL && f.at(B) === HALL, 20000);

test("everyone down or dead: both wake at the start, rested, and the monster waits with the damage they did to it", async t => {
  const f = await road(t, (saved, hero, monster) => {
    Object.assign(hero(A), down(3), { xp: 450 }); Object.assign(hero(B), down(0, 3));
    monster.hp = 7; monster.conds = ["prone"];
  });
  await f.play();
  await until("told that help is coming", () => f.two.state().fightAsk?.rescue);
  assert.match(f.two.state().fightAsk.rescue.text, /Everyone is down/);
  await rescued(f);
  for (const id of [A, B]) {
    const h = f.hero(id);
    assert.equal(h.hp, h.hpMax);
    assert.deepEqual(h.death, { s: 0, f: 0 });
    assert.equal(h.room, HALL);
  }
  assert.equal(f.hero(A).xp, 450, "experience is kept");
  for (const screen of [f.one, f.two]) await until("on the screen", () => /You keep everything you found\. The monsters that beat you/.test(screen.state().fightAsk?.rescue?.text || ""));
  const saved = await until("saved", () => { const s = JSON.parse(fs.readFileSync(f.file, "utf8")); return s.sheets.find(x => x.id === A).room === HALL && s; });
  const monster = saved.tokens.find(k => k.name === "Grumble");
  assert.equal(monster.map, OTHER);
  assert.equal(monster.hp, 7, "what the heroes did to it stays done, so whoever keeps trying gets there");
  assert.deepEqual(monster.conds, []);
  assert.ok(!(saved.init || {})[OTHER], "the fight is over");
  await sleep(1500);
  assert.equal(f.chat().filter(x => /Help came!/.test(x)).length, 1, "only once");
});

test("a road fight that beats everybody ends by itself and the party is carried home", async t => {
  const f = await road(t, (saved, hero) => { for (const id of [A, B]) Object.assign(hero(id), { hp: 1, ac: 1 }); });
  await f.play();
  await rescued(f);
  assert.equal(f.hero(A).hp, f.hero(A).hpMax);
});

test("death saves go on by themselves when everybody is down in a fight, until the fight is over", async t => {
  const f = await road(t, (saved, hero) => { for (const id of [A, B]) Object.assign(hero(id), { hp: 1, ac: 1 }); }, { AUTO_WIPE_MS: "600000",
    ...diceEnv(1, { 20: 15 }) }); // a 20 gets a hero up, and the monster beats them down again: a run of those lasts longer than the test
  await f.play();
  await until("both are safe or fallen", () => [A, B].every(id => { const h = f.hero(id), d = h.death || {}; return h.hp <= 0 && (d.s >= 3 || d.f >= 3); }) && f.chat().some(x => /The fight is over/.test(x)), 60000);
  assert.ok(f.chat().some(x => x === "Hero A: death save") && f.chat().some(x => x === "Hero B: death save"));
});

test("one hero down with a friend standing: nothing is carried anywhere", async t => {
  const f = await road(t, (saved, hero, monster) => { Object.assign(hero(A), down(0, 3)); Object.assign(hero(B), { hp: 200, hpMax: 200, ac: 30 }); saved.tokens.splice(saved.tokens.indexOf(monster), 1); },
    { AUTO_ANSWER_MS: "600000" });
  await f.play();
  await sleep(2500);
  assert.equal(f.at(A), OTHER);
  assert.equal(f.hero(A).hp, 1, "safe, and soon on their feet where they fell");
  assert.ok(!f.chat().some(x => /Everyone is down|Help came/.test(x)));
});

test("a table with a DM at work keeps today's behaviour", async t => {
  const f = await road(t, (saved, hero) => { Object.assign(hero(A), down(3)); Object.assign(hero(B), down(3)); }, { AUTO_WIPE_MS: "3000" });
  await f.screen("dm", "Test DM");
  await f.dm({ type: "chat", text: "I am here." });
  await f.play();
  await sleep(4500);
  assert.equal(f.at(A), OTHER);
  assert.equal(f.hero(A).hp, 0);
  assert.ok(!f.chat().some(x => /Everyone is down|Help came/.test(x)));
});

test("the screen's notice has an OK button, after anything that needs an answer", () => {
  const rescue = { id: "r1", text: "Help came!" };
  assert.deepEqual(Fight.askParts({ fightAsk: { rescue } }, false, HALL), [{ text: "Help came!", buttons: [{ does: "ok", id: "r1", key: "", label: "OK" }] }]);
  assert.equal(Fight.askParts({ fightAsk: { rescue, roll: { sheetId: A } } }, false, HALL)[0].buttons[0].does, "roll");
});

const pack = path.join(__dirname, "..", "..", "campaigns", "winter-wonderland");
test("Winter Wonderland: the party wakes in the Sanctum", async t => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "vtt-wipe-")), data = path.join(root, "data");
  fs.mkdirSync(data);
  const f = await serve(t, { root, data, content: pack, env: FAST });
  const map = name => "/content/" + encodeURI("Lairs/images/" + name + " map.webp");
  const road = map("19 Outer Route - Archives to Hall of Silent Bells"), sanctum = map("00 Sanctum of the First Star");
  const dm = await f.screen("dm", "Test DM");
  await f.dm({ type: "sheet", owner: "Player One", sheet: sheet(A, "Hero A", down(3)) });
  await f.dm({ type: "room", id: A, url: road });
  await until("saved", () => JSON.parse(fs.readFileSync(path.join(data, "state.json"), "utf8")).sheets.find(s => s.id === A)?.room === road);
  dm.res.destroy();
  forgetDM(f.base);
  await f.stop(); await f.start(); // the DM has left
  const one = await f.screen("player", "Player One", A);
  await until("awake in the Sanctum", () => one.state().sheets.find(s => s.id === A).hp === 20 && one.state().tokens.find(k => k.sheetId === A).map === sanctum, 20000);
  await until("told where", () => /in the Sanctum of the First Star/.test(one.state().fightAsk?.rescue?.text || ""));
});
