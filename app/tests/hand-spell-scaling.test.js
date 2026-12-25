// Run from repository root: node --test app/tests/hand-spell-scaling.test.js
// The spells in the rows of a hand-filled sheet are cast as the rules count them: three darts of Magic Missile and one more
// for each slot level above the first, the rays of Scorching Ray, the beams of Eldritch Blast and the dice of a cantrip by
// the hero's level, and the dice a higher slot adds. The row's own dice are kept where it has grown them already.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const HandSpells = require("../engine/hand-spells.js");
const { HALL, fixture, sheet } = require("./darkness-kit");
const { actionHeaders, fetchTimed } = require("./server-test-kit");

const spells = require("../catalogs/srd-5.1/spells.json"), of = id => spells.find(s => s.id === id);
const cast = (id, expr, slot, level) => HandSpells.castRoll(expr, of(id), slot, level);

test("Magic Missile: three darts with a level 1 slot, one more for each level above, whether the row holds one dart or all", () => {
  assert.deepEqual(cast("magic-missile", "1d4+1", 1, 1), { times: 3, each: "1d4+1", expr: "3d4+3" });
  assert.deepEqual(cast("magic-missile", "1d4+1", 2, 3), { times: 4, each: "1d4+1", expr: "4d4+4" });
  assert.deepEqual(cast("magic-missile", "1d4+1", 5, 9), { times: 7, each: "1d4+1", expr: "7d4+7" });
  assert.deepEqual(cast("magic-missile", "3d4+3", 1, 1), { times: 3, each: "1d4+1", expr: "3d4+3" }, "a row that holds the three darts is not tripled");
  assert.deepEqual(cast("magic-missile", "3d4+3", 3, 5), { times: 5, each: "1d4+1", expr: "5d4+5" });
});

test("Scorching Ray and Eldritch Blast: every ray and beam is its own hit", () => {
  assert.deepEqual(cast("scorching-ray", "2d6", 2, 3), { times: 3, each: "2d6", expr: "6d6" });
  assert.deepEqual(cast("scorching-ray", "2d6", 4, 7), { times: 5, each: "2d6", expr: "10d6" });
  assert.deepEqual(cast("scorching-ray", "6d6", 2, 3), { times: 3, each: "2d6", expr: "6d6" });
  assert.deepEqual([1, 4, 5, 10, 11, 16, 17, 20].map(level => cast("eldritch-blast", "1d10", 0, level).times), [1, 1, 2, 2, 3, 3, 4, 4]);
  assert.deepEqual(cast("eldritch-blast", "1d10+4", 0, 5), { times: 2, each: "1d10+4", expr: "2d10+8" }, "what the row adds to a beam is added to each");
  assert.deepEqual(cast("eldritch-blast", "2d10+8", 0, 5), { times: 2, each: "1d10+4", expr: "2d10+8" }, "a row that holds both beams");
});

test("a cantrip's dice follow the hero's level, and a higher slot adds its dice; a row that has them already is left", () => {
  assert.deepEqual([1, 4, 5, 11, 17].map(level => cast("fire-bolt", "1d10", 0, level).expr), ["1d10", "1d10", "2d10", "3d10", "4d10"]);
  assert.deepEqual(cast("fire-bolt", "2d10", 0, 5), { times: 1, expr: "2d10", each: "2d10" });
  assert.equal(cast("fire-bolt", "3d10", 0, 5).expr, "2d10", "a row with another level's dice: the hero's level decides");
  assert.equal(cast("sacred-flame", "2d8", 0, 4).expr, "1d8", "one die until level 5"); assert.equal(cast("produce-flame", "2d8", 0, 4).expr, "1d8");
  assert.equal(cast("fire-bolt", "2d10+3", 0, 4).expr, "1d10+3"); assert.equal(cast("fire-bolt", "5d10", 0, 4).expr, "5d10", "dice no level gives are the player's own");
  assert.equal(cast("sacred-flame", "1d8", 0, 11).expr, "3d8");
  for (const [id, die] of [["acid-splash", "1d6"], ["chill-touch", "1d8"], ["poison-spray", "1d12"], ["produce-flame", "1d8"], ["ray-of-frost", "1d8"], ["shocking-grasp", "1d8"], ["vicious-mockery", "1d4"]]) assert.equal(cast(id, die, 0, 5).expr, "2" + die.slice(1), id);
  assert.equal(cast("burning-hands", "3d6", 1, 1).expr, "3d6");
  assert.equal(cast("burning-hands", "3d6", 3, 5).expr, "5d6");
  assert.equal(cast("fireball", "8d6", 3, 5).expr, "8d6"); assert.equal(cast("fireball", "8d6", 5, 9).expr, "10d6");
  assert.equal(cast("guiding-bolt", "4d6", 2, 3).expr, "5d6"); assert.equal(cast("inflict-wounds", "3d10", 3, 5).expr, "5d10"); assert.equal(cast("thunderwave", "2d8", 2, 3).expr, "3d8");
  assert.equal(cast("guiding-bolt", "4d6+3", 2, 3).expr, "5d6+3", "what the row adds stays");
  // dice the rules do not know are rolled as written
  assert.equal(cast("fire-bolt", "1d8+2", 0, 17).expr, "1d8+2"); assert.equal(cast("burning-hands", "2d6+1d4", 3, 5).expr, "2d6+1d4");
  assert.deepEqual(HandSpells.castRoll("1d6", null, 1, 5), { times: 1, expr: "1d6", each: "1d6" });
});

test("on the card: a level 1 Magic Missile is three darts, a level 2 slot gives four, Scorching Ray is three rays and Fire Bolt has a level 5 hero's dice", async t => {
  const f = await fixture(t, { configuration: null });
  await f.dm({ type: "sheet", owner: "Player One", sheet: sheet("hero-00a", "Hero A", { cls: "Wizard", level: 5, hp: 400, hpMax: 400, ac: 30, abil: { int: 18 }, spells: "Spell slots: one level 1, three level 2. Magic Missile, Scorching Ray, Fire Bolt.",
    attacks: [{ name: "Magic Missile", hit: 0, dmg: "1d4+1 force" }, { name: "Scorching Ray", hit: 30, dmg: "2d6 fire" }, { name: "Fire Bolt", hit: 30, dmg: "1d10 fire" }] }) });
  const one = await f.screen("player", "Player One", "hero-00a");
  const send = async a => { const r = await fetchTimed(f.base + "/api/action", { method: "POST", headers: await actionHeaders(f.base, "player", "Player One"), body: JSON.stringify({ who: "Player One", role: "player", connection: one.id, ...a }) }); const out = r.status === 200 ? await r.json() : {}; await f.sync(f.watcher, one); return out; };
  await f.dm({ type: "autoFight", on: false });
  await f.dm({ type: "add", map: HALL, url: "", name: "Grumble", kind: "monster", x: 0.275, y: 0.525, hpMax: 5000 }); await f.sync(f.watcher, one);
  const m = f.token("Grumble"), mine = f.token("Hero A").id;
  await f.dm({ type: "initRoll", map: HALL }); await f.sync(f.watcher, one);
  if (f.watcher.state().init[HALL].waiting) await send({ type: "initMine", sheetId: "hero-00a" });
  const it = () => f.watcher.state().init[HALL];
  const myTurn = async () => { for (let i = 0; i < 8 && (it().order[it().turn].tokenId !== mine); i++) { await f.dm({ type: "initNext", map: HALL }); await f.sync(f.watcher, one); } };
  const rolls = () => one.messages.filter(x => x.type === "chat" && x.entry.roll).map(x => ({ label: x.entry.label, ...x.entry.roll }));
  const castIt = async label => {
    await myTurn();
    const before = rolls().length, card = (await send({ type: "fightCard", targetId: m.id })).card, c = card.choices.find(x => x.label === label);
    assert.ok(c && !c.off, label + ": " + JSON.stringify(c) + card.choices.map(x => x.label).join(" | "));
    const out = await send({ type: "fightDo", key: c.key, targetId: m.id });
    await f.dm({ type: "initNext", map: HALL }); await f.sync(f.watcher, one);
    return { text: out.message || out.text || JSON.stringify(out), rolls: rolls().slice(before) };
  };
  let got = await castIt("Cast Magic Missile");
  assert.match(got.text, /Hero A's 3 magic darts hit .* for (\d+) damage!/);
  let amount = Number(/for (\d+) damage/.exec(got.text)[1]);
  assert.ok(amount >= 6 && amount <= 15, "three darts of 1d4+1: " + got.text);
  assert.equal(got.rolls.length, 1, "the darts never miss: no attack roll");
  assert.match(got.rolls[0].label, /Magic Missile damage \(3 darts\)/);
  got = await castIt("Cast Magic Missile"); // the level 1 slot is spent: a level 2 slot
  assert.match(got.text, /Hero A's 4 magic darts hit/);
  amount = Number(/for (\d+) damage/.exec(got.text)[1]);
  assert.ok(amount >= 8, got.text);
  got = await castIt("Cast Scorching Ray");
  assert.equal((got.text.match(/with Scorching Ray/g) || []).length, 3, "three rays: " + got.text);
  assert.equal(got.rolls.filter(r => /Scorching Ray to hit/.test(r.label)).length, 3, "each ray has its own roll to hit");
  for (const hit of got.text.matchAll(/for (\d+) damage/g)) assert.ok(Number(hit[1]) >= 2 && Number(hit[1]) <= 24, "a ray is 2d6 (twice the dice on a critical hit): " + got.text);
  got = await castIt("Cast Fire Bolt");
  for (let i = 0; i < 30 && !/for \d+ damage/.test(got.text); i++) got = await castIt("Cast Fire Bolt"); // a miss rolls no damage: cast until one hits
  amount = Number(/for (\d+) damage/.exec(got.text)[1]);
  assert.equal((got.text.match(/with Fire Bolt/g) || []).length, 1);
  assert.ok(amount >= 2 && amount <= 40, "two dice at level 5 (their count is checked above; twice on a critical hit): " + got.text);
});

test("a builder's hero casts every ray of Scorching Ray too: the count the spell list gives is the number of hits", () => {
  const Spells = require("../engine/hero-spells.js"), d = Spells.diceOf(of("scorching-ray"), 0);
  assert.deepEqual(d.per, ["ray", 3]);
  const source = require("node:fs").readFileSync(require("node:path").join(__dirname, "..", "server.js"), "utf8");
  assert.match(source, /times = s\.id === "eldritch-blast" \? HeroOptions\.beams\(level\) : parseInt\(dice\.each, 10\) \|\| 1/);
});
