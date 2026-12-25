// Run from repository root: node --test app/tests/initiative-sheet-bonus.test.js
// The initiative of a hand-filled hero: the value its own sheet gives, else Dexterity and what the sheet is known to add (the
// Alert feat, Jack of All Trades, Remarkable Athlete). The tracker, the player's own roll and the sheet show the same number.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const Cues = require("../client/hero-cues.js");
const { HALL, fixture, sheet } = require("./darkness-kit");
const { actionHeaders, fetchTimed } = require("./server-test-kit");

test("a hand-filled sheet: Alert adds 5, a written initiative is taken as it is, class features add their half proficiency", () => {
  const dex18 = { abil: { dex: 18 }, level: 8 };
  assert.equal(Cues.initMod({ ...dex18, features: "Feats: Alert, Lucky" }), 9);
  assert.deepEqual(Cues.initParts({ ...dex18, features: "Feats: Alert, Lucky" }), [["Dexterity", 4], ["Alert", 5]]);
  assert.equal(Cues.initMod({ ...dex18, notes: "Alert" }), 4, "a feat is read from the features boxes, not from the notes");
  assert.equal(Cues.initMod({ ...dex18, features2: "Alert" }), 9, "the second features box counts");
  assert.equal(Cues.initMod({ ...dex18, growth: { feats: ["alert"] } }), 9, "a feat chosen at a level-up");
  assert.equal(Cues.initMod({ ...dex18, growth: { feats: [{ name: "Alert" }] } }), 9, "a feat written by hand");
  assert.equal(Cues.initMod({ ...dex18, features: "Initiative +5 from Alert" }), 9);
  for (const features of ["Stay alert to danger.", "Alert to danger at night", "Advantage on initiative rolls", ""]) assert.equal(Cues.initMod({ ...dex18, features }), 4, features);
  // the sheet's own value wins over everything worked out
  assert.equal(Cues.initMod({ ...dex18, features: "Alert\nInitiative: +11" }), 11);
  assert.deepEqual(Cues.initParts({ ...dex18, notes: "initiative bonus = -1" }), [["Written on the sheet", -1]]);
  // class features that add to every Dexterity check
  assert.equal(Cues.initMod({ abil: { dex: 14 }, level: 5, cls: "Bard" }), 3);
  assert.equal(Cues.initMod({ abil: { dex: 14 }, level: 1, cls: "Bard" }), 2);
  assert.equal(Cues.initMod({ abil: { dex: 14 }, level: 9, classes: [{ classId: "bard", level: 2 }, { classId: "rogue", level: 7 }], cls: "Bard 2 / Rogue 7" }), 4, "half of +4");
  assert.equal(Cues.initMod({ abil: { dex: 14 }, level: 9, classes: [{ classId: "fighter", level: 9 }], features: "Champion" }), 4, "half of +4, rounded up");
  assert.equal(Cues.initMod({ abil: { dex: 14 }, level: 9, classes: [{ classId: "fighter", level: 9 }], growth: { subclasses: { fighter: "champion" } } }), 4);
  assert.equal(Cues.initMod({ abil: { dex: 14 }, level: 6, classes: [{ classId: "fighter", level: 6 }], features: "Champion" }), 2);
  assert.equal(Cues.initMod({ abil: { dex: 14 }, level: 9, classes: [{ classId: "fighter", level: 9 }], features: "Battle Master" }), 2);
  // nothing changes for a builder's hero or a creature of the DM
  assert.equal(Cues.initMod({ abil: { dex: 14 }, build: {}, features: "Alert" }), 2);
  assert.equal(Cues.initMod({ abil: { dex: 14 }, build: {}, rolls: { init: 8 }, features: "Initiative: +1" }), 8);
  assert.equal(Cues.initMod({ abil: { dex: 14 }, role: "npc", features: "Alert" }), 2);
  assert.deepEqual([{ abil: { dex: 8 } }, { abil: { dex: 20 } }, {}, null].map(Cues.initMod), [-1, 5, 0, 0]);
});

test("the sheet shows the same number: its Initiative button reads it from the one function", () => {
  const source = fs.readFileSync(path.join(__dirname, "..", "client", "sheet.js"), "utf8");
  assert.match(source, /if \(kind === "init"\) return typeof HeroCues !== "undefined" \? HeroCues\.initMod\(s\) : mod\(s\.abil\.dex\);/);
});

test("in the tracker: a hand-filled hero with Alert rolls d20+9, one without rolls d20+4", async t => {
  const f = await fixture(t, { configuration: null });
  const base = { cls: "Rogue 7", classes: [{ classId: "rogue", level: 7 }], level: 7, hp: 50, hpMax: 50, abil: { str: 10, dex: 18, con: 14, int: 12, wis: 12, cha: 10 } };
  await f.dm({ type: "sheet", owner: "Player One", sheet: sheet("hero-00a", "Hero A", { ...base, features: "Sneak Attack 4d6\nFeat: Alert" }) });
  await f.dm({ type: "sheet", owner: "Player One", sheet: sheet("hero-00b", "Hero B", { ...base, features: "Sneak Attack 4d6" }) });
  const one = await f.screen("player", "Player One", "hero-00a");
  const send = async a => { const r = await fetchTimed(f.base + "/api/action", { method: "POST", headers: await actionHeaders(f.base, "player", "Player One"), body: JSON.stringify({ who: "Player One", role: "player", connection: one.id, ...a }) }); const out = r.status === 200 ? await r.json() : {}; await f.sync(f.watcher, one); return out; };
  await f.dm({ type: "autoFight", on: false });
  await f.dm({ type: "add", map: HALL, url: "", name: "Grumble", kind: "monster", x: 0.275, y: 0.525, hpMax: 50 }); await f.sync(f.watcher, one);
  await f.dm({ type: "initAsk", map: HALL }); await f.sync(f.watcher, one);
  await send({ type: "initMine", sheetId: "hero-00a" }); await send({ type: "initMine", sheetId: "hero-00b" });
  const order = f.watcher.state().init[HALL].order, of = name => order.find(o => o.tokenId === f.token(name).id);
  assert.deepEqual([of("Hero A").pending, of("Hero B").pending].map(Boolean), [false, false], JSON.stringify(order));
  assert.deepEqual([of("Hero A").mod, of("Hero B").mod], [9, 4], JSON.stringify(order));
  assert.equal(of("Hero A").value - of("Hero A").mod >= 1 && of("Hero A").value - of("Hero A").mod <= 20, true);
});

test("a hand-filled hero of two classes: the level beside the class word counts, and the word Alert in a sentence is not the feat", () => {
  const Cues = require("../client/hero-cues.js"), hero = more => ({ abil: { dex: 14 }, level: 4, ...more }), total = s => Cues.initMod(s);
  // Jack of All Trades needs bard level 2: read beside the class word, not from the hero's whole level
  assert.equal(total(hero({ cls: "Fighter 3 / Bard 1" })), 2, "a bard of level 1 has no Jack of All Trades");
  assert.equal(total(hero({ cls: "Fighter 2 / Bard 2" })), 3);
  assert.equal(total(hero({ cls: "Bard 2 / Fighter 2" })), 3);
  assert.equal(total(hero({ cls: "Fighter 3, Bard" })), 2, "no number beside it in a line of several classes: not counted");
  assert.equal(total(hero({ cls: "Bard" })), 3, "one class and no number: the hero's whole level");
  assert.equal(total(hero({ cls: "Bard 1", level: 1 })), 2);
  assert.equal(total(hero({ cls: "Level 3 Bard", level: 3 })), 3);
  assert.equal(total(hero({ cls: "Fighter 3 / Bard 1", classes: [{ classId: "fighter", level: 3 }, { classId: "bard", level: 1 }] })), 2, "the class list decides when there is one");
  assert.equal(total(hero({ cls: "Fighter 8", level: 8, features: "Champion" })), 2 + 2, "Remarkable Athlete from fighter level 7");
  assert.equal(total(hero({ cls: "Bard 1 / Fighter 7", level: 8, features: "Champion" })), 2 + 2);
  assert.equal(total(hero({ cls: "Fighter 6 / Bard 2", level: 8, features: "Champion" })), 2 + 1, "fighter 6 is no Remarkable Athlete; bard 2 is Jack of All Trades");
  // Alert: an entry of the sheet, not a word in a sentence
  for (const notes of ["Stay Alert. Watch the door.", "Always Alert in the dark", "The guards are Alert tonight.", "Be Alert", "Sir Alert Brightblade is my rival"])
    assert.equal(total(hero({ cls: "Fighter 4", notes })), 2, notes);
  for (const features of ["Alert", "Second Wind\nAlert\nAction Surge", "- Alert", "* Alert: +5 to initiative", "Alert (feat)", "Alert. Cannot be surprised.", "Feats: Lucky, Alert", "Feat: Alert", "Feats - Tough and Alert", "feats: Alert, Mobile"])
    assert.equal(total(hero({ cls: "Fighter 4", features })), 7, JSON.stringify(features));
  assert.equal(total(hero({ cls: "Fighter 4", growth: { feats: ["alert"] } })), 7);
});

test("a feat named as its own sentence or list item in the features text is read; the word in prose is not", () => {
  const dex18 = { abil: { dex: 18 } };
  for (const features of ["Dual Wielder. Alert (+5 initiative, cannot be surprised).", "Sneak Attack 9d6, Dual Wielder, Alert", "Second Wind. Alert.", "Alert feat"])
    assert.deepEqual(Cues.initParts({ ...dex18, features }), [["Dexterity", 4], ["Alert", 5]], features);
  for (const features of ["He was calm. Alert the guards at once.", "Stay Alert. Watch the door.", "Keep watch, Alert to every sound", "Curious, Alert, Kind", "Quiet. Alert. Loyal.", "Lucky, Alert, Tough"])
    assert.equal(Cues.initMod({ ...dex18, features }), 4, features);
  assert.equal(Cues.featEntry("dual wielder (+1 AC with two weapons)", "Dual Wielder"), true);
  assert.equal(Cues.featEntry("I am no Dual Wielder of note", "Dual Wielder"), false);
  assert.equal(Cues.featEntry("Lucky. Brave. Nimble.", "Lucky", true), false, "a trait other sheets have under the same name");
  assert.equal(Cues.featEntry("Feats: Lucky", "Lucky", true), true);
});
