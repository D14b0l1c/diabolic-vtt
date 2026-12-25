// Run from repository root: node --test app/tests/hand-healer.test.js
// A hero whose sheet is filled in by hand heals from its card, keeps count of its spell slots, throws its spells no further
// than they reach, and cannot move or act while knocked out or paralyzed.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const HandSpells = require("../engine/hand-spells.js");
const { HALL, fixture, sheet, until } = require("./darkness-kit");
const { actionHeaders, fetchTimed, forgetDM } = require("./server-test-kit");
const fs = require("node:fs");

test("spell slots are read from the sheet's words, else from its class and level", () => {
  const catalogs = { spells: require("../catalogs/srd-5.1/spells.json") };
  assert.deepEqual(HandSpells.slotsFromText("Spell slots: four level 1, three level 2. Cantrips: Light"), { 1: 4, 2: 3 });
  assert.deepEqual(HandSpells.slotsFromText("Spell slots: 1st 4, 2nd 2."), { 1: 4, 2: 2 });
  assert.deepEqual(HandSpells.slotsFromText("Slots: level 1: 3; level 2: 1"), { 1: 3, 2: 1 });
  assert.deepEqual(HandSpells.slotsFromText("slots 4 1st-level and 2 3rd-level"), { 1: 4, 3: 2 });
  assert.equal(HandSpells.slotsFromText("Cure Wounds, Light"), null);
  assert.deepEqual(HandSpells.slotsOf({ cls: "Cleric", level: 3, spells: "Cure Wounds" }, catalogs), { 1: 4, 2: 2 });
});

const CASTER = { cls: "Cleric", level: 3, hp: 24, hpMax: 24, ac: 30, abil: { wis: 16 },
  spells: "Spell slots: two level 1, one level 2. Cure Wounds, Healing Word, Spare the Dying, Thunderwave.",
  attacks: [{ name: "Mace", hit: 4, dmg: "1d6+2" }, { name: "Cure Wounds (heal)", dmg: "1d8+7" }, { name: "Healing Word (heal)", dmg: "1d4+3" }, { name: "Thunderwave", dmg: "2d8 thunder", save: { dc: 13, abil: "con" } }] };

async function table(t, env) {
  const f = await fixture(t, { configuration: null, env });
  await f.dm({ type: "sheet", owner: "Player One", sheet: sheet("hero-00a", "Hero A", CASTER) });
  f.one = await f.screen("player", "Player One", "hero-00a");
  f.sync2 = () => f.sync(f.watcher, f.one);
  f.send = async a => {
    const r = await fetchTimed(f.base + "/api/action", { method: "POST", headers: await actionHeaders(f.base, "player", "Player One"), body: JSON.stringify({ who: "Player One", role: "player", connection: f.one.id, ...a }) });
    const out = r.status === 200 ? await r.json() : {};
    await f.sync2();
    return out;
  };
  f.card = async targetId => (await f.send({ type: "fightCard", targetId })).card;
  f.do = (key, targetId) => f.send({ type: "fightDo", key, targetId });
  f.hero = id => f.watcher.state().sheets.find(s => s.id === id);
  f.patch = async (id, patch) => { await f.dm({ type: "sheetPatch", id, patch }); await f.sync2(); };
  f.monster = async (x, y) => {
    await f.dm({ type: "add", map: HALL, url: "", name: "Grumble", kind: "monster", x, y, hpMax: 300 });
    await f.sync2();
    return f.token("Grumble");
  };
  await f.sync2();
  return f;
}
const labels = card => card.choices.map(c => c.label);
const find = (card, label) => card.choices.find(c => c.label === label);

test("outside a fight a hand-filled caster heals a friend and itself, spends slots and gets them back by resting", async t => {
  const f = await table(t), friend = f.token("Hero B").id;
  await f.patch("hero-00b", { hp: 0, "death.f": 2 });
  // across the hall: Healing Word reaches, a touch does not
  let card = await f.card(friend);
  assert.ok(find(card, "Heal with Healing Word") && !find(card, "Heal with Healing Word").off, labels(card).join(" | "));
  assert.match(find(card, "Heal with Cure Wounds").off, /Too far/);
  assert.match(find(card, "Cast Spare the Dying").off, /Too far/);
  await f.move("Hero B", 0.275, 0.525); await f.sync2();
  card = await f.card(friend);
  assert.equal(find(card, "Heal with Cure Wounds").sub, "2 left");
  const out = await f.do(find(card, "Heal with Cure Wounds").key, friend);
  assert.match(out.message, /heals Hero B with Cure Wounds/i);
  assert.ok(f.hero("hero-00b").hp >= 8, "1d8+7: " + f.hero("hero-00b").hp);
  assert.deepEqual(f.hero("hero-00b").death, { s: 0, f: 0 });
  await f.patch("hero-00b", { hp: 1 });
  card = await f.card(friend);
  assert.equal(find(card, "Heal with Cure Wounds").sub, "1 left");
  await f.do(find(card, "Heal with Cure Wounds").key, friend);
  // the level 1 slots are gone: the level 2 slot is offered, then nothing
  card = await f.card(friend);
  if (find(card, "Heal with Cure Wounds")) {
    assert.equal(find(card, "Heal with Cure Wounds").sub, "Uses a level 2 slot (1 left)");
    await f.patch("hero-00b", { hp: 1 });
    await f.do(find(card, "Heal with Cure Wounds").key, friend);
  }
  await f.patch("hero-00a", { hp: 1 });
  assert.equal(find(await f.card(), "Heal with Cure Wounds").off, "None left until you rest.", "no slot left: the button stays, greyed, and says why");
  await f.do("rest:long");
  await f.patch("hero-00a", { hp: 1 });
  card = await f.card();
  assert.equal(find(card, "Heal with Cure Wounds").sub, "2 left");
  await f.do(find(card, "Heal with Cure Wounds").key);
  assert.ok(f.hero("hero-00a").hp > 1);
  // the dead are not healed; Spare the Dying steadies one who is down
  await f.patch("hero-00b", { hp: 0, "death.f": 3 });
  assert.ok(!labels(await f.card(friend)).some(l => /Heal with|Spare/.test(l)));
  await f.patch("hero-00b", { "death.f": 1 });
  card = await f.card(friend);
  await f.do(find(card, "Cast Spare the Dying").key, friend);
  assert.deepEqual(f.hero("hero-00b").death, { s: 3, f: 0 });
});

test("in a fight a healing row is no swing, one quick spell a turn holds, and a cube of 15 feet stays short", async t => {
  const f = await table(t);
  await f.dm({ type: "autoFight", on: false });
  const m = await f.monster(0.125, 0.875);
  let card = await f.card(m.id);
  assert.ok(!labels(card).some(l => /Cure Wounds|Healing Word/.test(l)), labels(card).join(" | "));
  assert.match(find(card, "Cast Thunderwave").off, /Too far/);
  await f.dm({ type: "move", id: m.id, x: 0.275, y: 0.525 }); await f.sync2();
  card = await f.card(m.id);
  assert.ok(!find(card, "Cast Thunderwave").off);
  await f.dm({ type: "initRoll", map: HALL }); await f.sync2();
  if (f.watcher.state().init[HALL].waiting) await f.send({ type: "initMine", sheetId: "hero-00a" });
  const it = () => f.watcher.state().init[HALL], mine = f.token("Hero A").id;
  for (let i = 0; i < 8 && it().order[it().turn].tokenId !== mine; i++) { await f.dm({ type: "initNext", map: HALL }); await f.sync2(); }
  await f.patch("hero-00a", { hp: 5 });
  await f.do(find(await f.card(), "Heal with Healing Word").key);
  assert.ok(f.hero("hero-00a").hp > 5);
  card = await f.card(m.id);
  assert.ok(!find(card, "Cast Thunderwave"), "a levelled spell after a quick one is not offered");
  assert.ok(find(card, "Attack with Mace"));
});

test("a knocked out or paralyzed hero can neither move nor act", async t => {
  const f = await table(t), id = f.token("Hero A").id, spot = () => [f.token("Hero A").x, f.token("Hero A").y];
  const m = await f.monster(0.275, 0.525), before = spot();
  await f.patch("hero-00a", { hp: 0 });
  assert.match((await f.send({ type: "move", id, x: 0.125, y: 0.525 })).message, /knocked out/);
  assert.deepEqual(spot(), before);
  assert.deepEqual((await f.card(m.id)).choices.filter(c => c.key !== "death"), []);
  await f.patch("hero-00a", { hp: 10 });
  await f.dm({ type: "update", id, conds: ["paralyzed"] }); await f.sync2();
  assert.match((await f.send({ type: "move", id, x: 0.125, y: 0.525 })).message, /speed 0/);
  const card = await f.card(m.id);
  assert.deepEqual(card.choices, []);
  assert.match(card.note, /paralyzed/);
  assert.match((await f.do("atk:0", m.id)).message, /cannot/);
  assert.deepEqual(spot(), before);
});

test("with no DM a downed hero's turn is the death save and passes by itself", async t => {
  const f = await fixture(t, { configuration: null, env: { AUTO_STEP_MS: "100", AUTO_GONE_MS: "300", AUTO_ANSWER_MS: "1200", AUTO_TURN_MS: "60000" } });
  await f.dm({ type: "add", map: HALL, url: "", name: "Grumble", kind: "monster", x: 0.875, y: 0.875, hpMax: 300 });
  await f.dm({ type: "initRoll", map: HALL });
  await f.dm({ type: "sheetPatch", id: "hero-00a", patch: { hp: 0 } });
  const saved = await f.saved();
  await f.stop();
  const it = saved.init[HALL];
  delete it.waiting;
  for (const o of it.order) { delete o.pending; delete o.surprised; }
  it.turn = it.order.findIndex(o => o.tokenId === saved.tokens.find(k => k.sheetId === "hero-00a").id);
  fs.writeFileSync(f.file, JSON.stringify(saved));
  forgetDM(f.base);
  await f.start();
  const one = await f.screen("player", "Player One", "hero-00a");
  const turn = () => one.state().init[HALL] && one.state().init[HALL].order[one.state().init[HALL].turn].name;
  await until("the downed hero's turn passes", () => turn() && turn() !== "Hero A");
  const d = one.state().sheets.find(s => s.id === "hero-00a");
  assert.ok(d.hp > 0 || d.death.s + d.death.f >= 1, "it rolled its death save");
});
