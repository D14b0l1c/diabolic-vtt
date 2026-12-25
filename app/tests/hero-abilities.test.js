// Run from repository root: node --test app/tests/hero-abilities.test.js
// What a sheet filled in by hand has, the fight card offers: the other hand's weapon, every spell the sheet lists, a beast
// form's own attacks, a shielding spell when a hit lands, each class's own hit die, and plain words when something runs out.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const HeroOptions = require("../engine/hero-options.js");
const { HALL, fixture, sheet, until } = require("./darkness-kit");
const { actionHeaders, fetchTimed } = require("./server-test-kit");

// a table with one hand-filled hero at a screen; the DM keeps the fight in hand unless env says otherwise
async function table(t, hero, env) {
  const f = await fixture(t, { configuration: null, env });
  await f.dm({ type: "sheet", owner: "Player One", sheet: sheet("hero-00a", "Hero A", hero) });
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
  f.hero = id => f.watcher.state().sheets.find(s => s.id === (id || "hero-00a"));
  f.patch = async (id, patch) => { await f.dm({ type: "sheetPatch", id, patch }); await f.sync2(); };
  f.said = () => f.watcher.messages.filter(m => m.type === "chat").map(m => m.entry.text || m.entry.label || "");
  f.monster = async (x = 0.275, y = 0.525, more = {}) => {
    await f.dm({ type: "add", map: HALL, url: "", name: "Grumble", kind: "monster", x, y, hpMax: 900, ...more });
    await f.sync2();
    return f.token("Grumble");
  };
  // a fight the DM starts and steps to the hero's turn
  f.fight = async () => {
    await f.dm({ type: "autoFight", on: false });
    await f.dm({ type: "initRoll", map: HALL }); await f.sync2();
    if (f.watcher.state().init[HALL].waiting) await f.send({ type: "initMine", sheetId: "hero-00a" });
    await f.myTurn();
  };
  f.it = () => f.watcher.state().init[HALL];
  f.myTurn = async () => {
    const mine = f.token("Hero A").id;
    for (let i = 0; i < 12 && f.it().order[f.it().turn].tokenId !== mine; i++) { await f.dm({ type: "initNext", map: HALL }); await f.sync2(); }
  };
  f.nextTurn = async () => { await f.dm({ type: "initNext", map: HALL }); await f.sync2(); await f.myTurn(); };
  await f.sync2();
  return f;
}
const labels = card => card.choices.map(c => c.label);
const find = (card, label) => card.choices.find(c => (label instanceof RegExp ? label.test(c.label) : c.label === label));
const BASE = { level: 5, hp: 40, hpMax: 40, ac: 30 };

// ----- two-weapon fighting -----
test("the other hand: a row marked for it, a second light weapon, or any one-handed weapon with Dual Wielder", () => {
  const row = (i, name, light) => ({ i, name, melee: true, light: !!light, oneHanded: !/Greatsword/.test(name) });
  const rapier = row(0, "Rapier"), marked = row(1, "Dagger (off-hand)", true), short = row(2, "Shortsword", true), axe = row(3, "Handaxe", true), great = row(4, "Greatsword");
  assert.deepEqual(HeroOptions.offHand([rapier, marked], 0), { i: 1, keep: true }, "the marked row, with the damage it was given");
  assert.deepEqual(HeroOptions.offHand([short, axe], 2), { i: 3, keep: false }, "two light weapons: no modifier");
  assert.deepEqual(HeroOptions.offHand([short, axe], 2, { style: true }), { i: 3, keep: true });
  assert.equal(HeroOptions.offHand([rapier, short], 0), null, "a rapier is not light");
  assert.deepEqual(HeroOptions.offHand([rapier, short], 0, { dualWielder: true }), { i: 2, keep: false });
  assert.equal(HeroOptions.offHand([great, short], 4, { dualWielder: true }), null);
  assert.equal(HeroOptions.offHand([short], 2), null);
  assert.ok(HeroOptions.feats({ features: "Dual Wielder. Second Wind." }, null).has("dual-wielder"));
  assert.ok(!HeroOptions.feats({ features: "Lucky. Brave." }, null).has("lucky"));
  assert.ok(!HeroOptions.feats({ features: "Dual Wielder", build: {} }, null).has("dual-wielder"), "a built hero's feats come from its build");
});

test("after a swing with a one-handed weapon the other hand is offered as the quick extra, once", async t => {
  const f = await table(t, { ...BASE, cls: "Fighter", abil: { str: 16, dex: 14 }, features: "Second Wind. Dual Wielder (+1 AC with two weapons).",
    attacks: [{ name: "Longsword", hit: 30, dmg: "1d8+3 slashing" }, { name: "Battleaxe", hit: 30, dmg: "1d8+3 slashing" }, { name: "Greatsword", hit: 30, dmg: "2d6+3 slashing" }] });
  const m = await f.monster();
  await f.fight();
  let card = await f.card(m.id);
  assert.ok(!find(card, /^Other hand/), "nothing before the first swing: " + labels(card).join(" | "));
  await f.do(find(card, "Attack with Greatsword").key, m.id);
  assert.ok(!find(await f.card(m.id), /^Other hand/), "a two-handed swing leaves no hand free");
  await f.nextTurn();
  await f.do(find(await f.card(m.id), "Attack with Longsword").key, m.id);
  card = await f.card(m.id);
  const other = find(card, "Other hand: Battleaxe");
  assert.ok(other && !other.off, labels(card).join(" | "));
  const out = await f.do(other.key, m.id);
  assert.match(out.message, /Battleaxe/);
  const dealt = /with Battleaxe for (\d+) damage/.exec(out.message);
  if (dealt && !/huge hit/.test(out.message)) assert.ok(Number(dealt[1]) <= 8, "1d8 without the modifier: " + out.message);
  assert.match((await f.do(other.key, m.id)).message, /quick extra/, "one a turn");
});
