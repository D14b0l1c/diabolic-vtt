// Run from repository root: node --test app/tests/add-class.test.js
// A class added in the middle of a game: from the player's own level-up ("Add a new class") and from the sheet's class
// editor. Either way the hero gets the new class's level 1 features, its spells and slots, and their buttons on the fight card.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { fixture, sheet } = require("./darkness-kit");
const { actionHeaders, fetchTimed } = require("./server-test-kit");

const FIGHTER = { cls: "Fighter 3", classes: [{ classId: "fighter", level: 3 }], level: 3, hp: 28, hpMax: 28, hitDice: "3d10", ac: 18, abil: { str: 16, dex: 12, con: 14, int: 14, wis: 14, cha: 10 }, saves: { str: true, con: true },
  attacks: [{ name: "Longsword", hit: 5, dmg: "1d8+3 slashing" }], features: "Fighting Style: Defense\nSecond Wind\nAction Surge\nChampion", spells: "" };

async function table(t) {
  const f = await fixture(t, { configuration: null });
  await f.dm({ type: "sheet", owner: "Player One", sheet: sheet("hero-00a", "Hero A", FIGHTER) });
  await f.dm({ type: "sheet", owner: "Player Two", sheet: sheet("hero-00b", "Hero B", FIGHTER) });
  const one = await f.screen("player", "Player One", "hero-00a"), two = await f.screen("player", "Player Two", "hero-00b");
  f.send = async (c, a) => { const r = await fetchTimed(f.base + "/api/action", { method: "POST", headers: await actionHeaders(f.base, "player", c.name), body: JSON.stringify({ who: c.name, role: "player", connection: c.id, ...a }) }); const out = r.status === 200 ? await r.json() : {}; await f.sync(f.watcher, one, two); return out; };
  f.hero = id => f.watcher.state().sheets.find(s => s.id === id);
  f.labels = async c => (await f.send(c, { type: "fightCard" })).card.choices.map(x => x.label + (x.sub ? " [" + x.sub + "]" : ""));
  return Object.assign(f, { one, two });
}

test("Level up!, Add a new class: a fighter takes a first level of cleric and can heal from its card", async t => {
  const f = await table(t);
  await f.dm({ type: "levelUp" }); await f.sync(f.watcher, f.one, f.two);
  const own = (await f.send(f.one, { type: "levelMine", sheetId: "hero-00a", preview: true })).plan;
  assert.deepEqual([own.classId, own.classLevel, own.adds.length], ["fighter", 4, 11]);
  // a class its scores do not reach: marked with the reason, and asking for it anyway changes nothing
  assert.equal(own.adds.find(c => c.classId === "bard").off, "Not yet: a Bard needs Charisma 13. Your hero has Charisma 10.");
  assert.deepEqual(await f.send(f.one, { type: "levelMine", sheetId: "hero-00a", classId: "bard", add: true }), { message: "Not yet: a Bard needs Charisma 13. Your hero has Charisma 10. Nothing was changed." });
  assert.deepEqual([f.hero("hero-00a").cls, f.hero("hero-00a").level, f.hero("hero-00a").levelsOwed], ["Fighter 3", 3, 1]);
  const plan = (await f.send(f.one, { type: "levelMine", sheetId: "hero-00a", preview: true, classId: "cleric", add: true })).plan;
  assert.deepEqual([plan.classId, plan.classLevel, plan.adding, plan.to], ["cleric", 1, true, 4]);
  const before = await f.labels(f.one);
  assert.ok(!before.some(l => /Cure Wounds|Healing Word/.test(l)), before.join(" | "));
  const done = await f.send(f.one, { type: "levelMine", sheetId: "hero-00a", classId: "cleric", add: true });
  assert.equal(done.level, 4, JSON.stringify(done));
  const s = f.hero("hero-00a");
  assert.deepEqual([s.cls, s.hitDice, s.hpMax, s.spellAbil, s.levelsOwed], ["Fighter 3 / Cleric 1", "3d10 + 1d8", 28 + 5 + 2, "wis", undefined]);
  assert.match(s.features, /Cleric 1 \(level 4\):/);
  assert.ok(s.casting.spells.some(x => x.id === "cure-wounds") && s.casting.spells.some(x => x.id === "sacred-flame"));
  // a hurt hero heals itself with a slot of the new class
  await f.dm({ type: "sheetPatch", id: "hero-00a", patch: { hp: 5 } }); await f.sync(f.watcher, f.one, f.two);
  const after = await f.labels(f.one);
  assert.ok(after.some(l => /Cure Wounds/.test(l)) && after.some(l => /Healing Word/.test(l)) && after.some(l => /Cast Bless .2 left./.test(l)), "its spells are on the card, with its two slots: " + after.join(" | "));
  assert.ok(after.some(l => /Second Wind/.test(l)), "and the fighter's own powers still are: " + after.join(" | "));
  const card = (await f.send(f.one, { type: "fightCard" })).card, cure = card.choices.find(c => /Cure Wounds/.test(c.label) && !c.off);
  assert.ok(cure, JSON.stringify(card.choices.map(c => [c.label, c.off])));
  assert.match((await f.send(f.one, { type: "fightDo", key: cure.key })).message, /health back!/);
  assert.ok(f.hero("hero-00a").hp > 5);
  // the next level-up offers both classes
  await f.dm({ type: "levelUp" }); await f.sync(f.watcher, f.one, f.two);
  assert.deepEqual((await f.send(f.one, { type: "levelMine", sheetId: "hero-00a", preview: true })).plan.classes.map(c => [c.classId, c.level]), [["fighter", 3], ["cleric", 1]]);
});

test("the sheet's class editor: a class added there gets its level 1 features, spells and slots too, at whatever level it is set", async t => {
  const f = await table(t);
  await f.dm({ type: "sheetClasses", id: "hero-00b", classes: [{ classId: "fighter", level: 3 }, { classId: "wizard", level: 2 }] }); await f.sync(f.watcher, f.one, f.two);
  const s = f.hero("hero-00b");
  assert.deepEqual([s.cls, s.level, s.hitDice, s.spellAbil], ["Fighter 3 / Wizard 2", 5, "3d10 + 2d6", "int"]);
  assert.equal(s.hpMax, 28 + 2 * (4 + 2), "two wizard levels: the average of a d6 and Constitution +2 each");
  assert.equal(s.attacks[0].hit, 6, "level 5: proficiency +3");
  assert.match(s.features, /Wizard 1 \(level 4\):/); assert.match(s.features, /Arcane Recovery/);
  assert.ok(s.casting.spells.some(x => x.id === "fire-bolt") && s.casting.spells.some(x => x.id === "magic-missile"), JSON.stringify([s.casting, s.features]));
  const map = f.watcher.state().map, all = () => f.sync(f.watcher, f.one, f.two);
  await f.dm({ type: "autoFight", on: false });
  await f.dm({ type: "add", map, url: "", name: "Grumble", kind: "monster", x: 0.275, y: 0.525, hpMax: 500 }); await all();
  await f.dm({ type: "initRoll", map }); await all();
  for (const [c, id] of [[f.one, "hero-00a"], [f.two, "hero-00b"]]) if (f.watcher.state().init[map].waiting) await f.send(c, { type: "initMine", sheetId: id });
  const it = () => f.watcher.state().init[map], mine = f.token("Hero B").id;
  for (let i = 0; i < 8 && it().order[it().turn].tokenId !== mine; i++) { await f.dm({ type: "initNext", map }); await all(); }
  const card = (await f.send(f.two, { type: "fightCard", targetId: f.token("Grumble").id })).card, labels = card.choices.map(c => c.label + (c.sub ? " [" + c.sub + "]" : ""));
  assert.ok(labels.some(l => /Fire Bolt/.test(l)) && labels.some(l => /Magic Missile/.test(l)), "card: " + JSON.stringify(card).slice(0, 1500));
  assert.ok(labels.some(l => /Magic Missile.*\b3 left\b/.test(l)), "a wizard 2 has three level 1 slots: " + labels.join(" | "));
  // raising a class the hero has is as before: the level, hit points and proficiency
  await f.dm({ type: "sheetClasses", id: "hero-00b", classes: [{ classId: "fighter", level: 4 }, { classId: "wizard", level: 2 }] }); await f.sync(f.watcher, f.one, f.two);
  assert.deepEqual([f.hero("hero-00b").cls, f.hero("hero-00b").hpMax, f.hero("hero-00b").abil.str], ["Fighter 4 / Wizard 2", 28 + 12 + 8, 16]);
});
