// Run from repository root: node --test app/tests/two-hands.test.js
// A hero has two hands (2014): a worn shield takes one, a weapon in hand one, a two-handed weapon (bows and crossbows included)
// both; a versatile weapon held takes one and is offered two-handed only while the other hand is empty. The derived sheet puts
// away what does not fit, a hero saved before the rule still loads with the extra weapons carried and said, and the server
// refuses a save that takes more in hand than two hands can hold.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { deriveSheet, toLegacySheet, heldHands } = require("../engine/derive-sheet.js");
const BuildSheet = require("../engine/build-sheet.js");
const { server, said } = require("./server-test-kit.js");

const SRD = path.join(__dirname, "..", "catalogs", "srd-5.1");
const srd = Object.fromEntries(["weapons", "armor", "gear", "tools", "packs", "magic-items", "spells", "feats", "conditions"].map(f => [f, JSON.parse(fs.readFileSync(path.join(SRD, f + ".json"), "utf8"))]));
const catalogs = BuildSheet.catalogsFor(srd, []);
const plain = v => JSON.parse(JSON.stringify(v));
// Human Fighter 1, Str 16 Dex 14: the hero of the Phase 1 acceptance run
const fighter = equipment => ({ version: 1, ruleset: "5e-2014", race: { id: "human", choices: { language: ["Elvish"] } }, backgroundId: "acolyte",
  background: { languages: ["Dwarvish", "Giant"] }, baseAbilities: { str: 15, dex: 13, con: 14, int: 8, wis: 12, cha: 10 }, advancement: [{ classId: "fighter" }],
  choices: { skills: { fighter: ["Athletics", "Perception"] }, options: { fighter: { "fighting-style": ["defense"] } } }, equipment });
const derive = equipment => deriveSheet(fighter(equipment), catalogs);
const weapons = d => d.attacks.filter(a => a.kind === "weapon" && a.name !== "Unarmed strike").map(a => a.name);
const handsWarning = d => d.warnings.filter(w => w.code === "hands-full").map(w => w.message);

test("what each thing in hand takes: shield one, weapon one, two-handed weapon two, versatile one", () => {
  const need = equipment => heldHands(equipment, catalogs).entries.map(x => x.need);
  assert.deepEqual(need(["shield", "battleaxe", "crossbow-light", "greatsword", "longbow", "dagger", { id: "javelin", quantity: 5 }, "chain-mail", "ammunition-crossbow-bolts-20", "rope-hempen-50-feet"]),
    [1, 1, 2, 2, 2, 1, 1, 0, 0, 0]);
  // a magic weapon counts as the weapon it is made from
  assert.deepEqual(need([{ id: "weapon-1-2-or-3", baseItemId: "greatsword", bonus: 1 }, { id: "weapon-1-2-or-3", baseItemId: "dagger", bonus: 1 }]), [2, 1]);
});

test("the Phase 1 case: battleaxe, light crossbow and shield all marked held; the shield and the battleaxe stay, the crossbow is carried", () => {
  const d = derive(["chain-mail", "battleaxe", "crossbow-light", "shield"]);
  assert.deepEqual(d.hands, { used: 2, max: 2 });
  assert.deepEqual(weapons(d), ["Battleaxe"], "one weapon in the attack list, and no two-handed battleaxe line beside a shield");
  assert.equal(d.ac.value, 16 + 2 + 1, "the shield is worn first, so Armor Class does not change");
  assert.deepEqual(d.equipment.map(e => [e.name, e.equipped, e.handsFull === true]),
    [["Chain mail", true, false], ["Battleaxe", true, false], ["Crossbow, light", false, true], ["Shield", true, false]]);
  assert.deepEqual(handsWarning(d), ["A hero has two hands: Crossbow, light is carried, not held (in hand: Shield, Battleaxe)"]);
  assert.match(toLegacySheet(d, fighter([])).inventory, /^Crossbow, light \(carried: no free hand\)$/m);
});

test("what fits stays held: weapon and shield, two light weapons, one two-handed weapon, a versatile weapon alone", () => {
  for (const [equipment, held, lines] of [
    [["longsword", "shield"], 2, ["Longsword"]],
    [["shortsword", { id: "dagger", offHand: true }], 2, ["Shortsword", "Dagger"]],
    [["greatsword"], 2, ["Greatsword"]],
    [["longbow", "ammunition-arrows-20"], 2, ["Longbow"]],
    [["battleaxe"], 1, ["Battleaxe", "Battleaxe (two-handed)"]],
    [["battleaxe", "dagger"], 2, ["Battleaxe", "Dagger"]], // the other hand is not empty: no two-handed line
  ]) {
    const d = derive(equipment);
    assert.deepEqual([d.hands.used, weapons(d), handsWarning(d)], [held, lines, []], JSON.stringify(equipment));
  }
});

test("too much in hand: shields first, then weapons in list order; nothing is removed from the list", () => {
  // a greatsword first, then a shield and a dagger: the shield keeps its hand, the dagger takes the other, the greatsword is carried
  let d = derive(["greatsword", "shield", "dagger"]);
  assert.deepEqual([weapons(d), d.ac.value, d.equipment.length], [["Dagger"], 10 + 1 + 2 + 1, 3]);
  // three one-handed weapons: the first two are held
  d = derive(["mace", "handaxe", "dagger"]);
  assert.deepEqual([weapons(d), handsWarning(d)], [["Mace", "Handaxe"], ["A hero has two hands: Dagger is carried, not held (in hand: Mace, Handaxe)"]]);
  // what is already marked carried is not counted
  d = derive(["greatsword", { id: "shield", equipped: false }, { id: "dagger", equipped: false }]);
  assert.deepEqual([weapons(d), handsWarning(d)], [["Greatsword"], []]);
});

test("a stored hero that holds too much is worked out again when loaded; its build is kept as saved", () => {
  const sheet = { id: "old-hero-1", name: "Old", level: 1, hp: 12, hpMax: 12, ac: 19, rolls: { init: 2, saves: {}, checks: {}, skills: {} },
    attacks: [{ name: "Battleaxe", hit: 5, dmg: "1d8+3 slashing" }, { name: "Crossbow, light", hit: 4, dmg: "1d8+2 piercing" }],
    build: BuildSheet.cleanBuild(fighter(["chain-mail", "battleaxe", "crossbow-light", "shield"])) };
  const build = plain(sheet.build);
  assert.deepEqual(BuildSheet.overHands(sheet.build, catalogs), ["Crossbow, light"]);
  assert.equal(BuildSheet.repairStored(sheet, () => catalogs), true);
  assert.deepEqual(sheet.attacks.map(a => a.name), ["Battleaxe", "Unarmed strike"]);
  assert.equal(sheet.ac, 19);
  assert.deepEqual(plain(sheet.build), build, "nothing is taken off the build");
  // a hero that fits is left alone
  const fits = { ...sheet, build: BuildSheet.cleanBuild(fighter(["chain-mail", "battleaxe", { id: "crossbow-light", equipped: false }, "shield"])) };
  BuildSheet.applyBuild(fits, catalogs);
  assert.deepEqual(BuildSheet.overHands(fits.build, catalogs), []);
  assert.equal(BuildSheet.repairStored(fits, () => catalogs), false);
});

test("the server: an old hero still loads and plays; a save that holds too much is refused, the same equipment sent back is kept", async t => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "two-hands-")), data = path.join(root, "data"), content = path.join(root, "content");
  fs.mkdirSync(data); fs.mkdirSync(content);
  const overFull = BuildSheet.cleanBuild(fighter(["chain-mail", "battleaxe", "crossbow-light", "shield"]));
  fs.writeFileSync(path.join(data, "state.json"), JSON.stringify({ sheets: [{ id: "old-hero-1", name: "Old", owner: "Ann", level: 1, hp: 12, hpMax: 12, ac: 19, rev: 3,
    rolls: { init: 2, saves: {}, checks: {}, skills: {} }, abil: { str: 16, dex: 14, con: 15, int: 9, wis: 13, cha: 11 }, saves: {}, skills: {}, death: { s: 0, f: 0 },
    attacks: [{ name: "Battleaxe", hit: 5, dmg: "1d8+3 slashing" }, { name: "Crossbow, light", hit: 4, dmg: "1d8+2 piercing" }], build: overFull }] }));
  const s = server(t, { root, data, content });
  await s.start();
  const post = async a => { const r = await fetch(s.base + "/api/action", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(a) }); return [r.status, said(await r.text())]; };
  const sheets = async (hero = "old-hero-1") => {
    const ac = new AbortController(), r = await fetch(s.base + "/api/events?role=player&name=Ann&hero=" + hero, { signal: ac.signal }), reader = r.body.getReader();
    let text = "";
    while (!text.includes("\n\n")) { const { value, done } = await reader.read(); if (done) break; text += Buffer.from(value).toString("utf8"); }
    ac.abort();
    return JSON.parse(text.slice(text.indexOf("data: ") + 6, text.indexOf("\n\n"))).state.sheets;
  };
  let old = (await sheets()).find(x => x.id === "old-hero-1");
  assert.deepEqual(old.attacks.map(a => a.name), ["Battleaxe", "Unarmed strike"], "loaded: the attack list is what two hands hold");
  assert.equal(old.ac, 19);
  assert.match(old.inventory, /Crossbow, light \(carried: no free hand\)/);
  assert.deepEqual(old.build.equipment, overFull.equipment, "the saved equipment is kept as it was");
  // play goes on: a hit point change saves
  assert.deepEqual(await post({ type: "sheetPatch", who: "Ann", id: "old-hero-1", patch: { hp: 7 } }), [204, ""]);
  // the same sheet sent back whole with the same equipment (a screen that has not reloaded) is kept
  old = (await sheets()).find(x => x.id === "old-hero-1");
  assert.deepEqual((await post({ type: "sheet", who: "Ann", sheet: { ...old, notes: "still here" } }))[0], 204);
  // a save that takes more in hand than before is refused, and says what to put away
  const greedy = { ...old.build, equipment: [...old.build.equipment, "dagger"] };
  assert.deepEqual(await post({ type: "sheet", who: "Ann", sheet: { ...old, build: greedy } }),
    [400, "Character build not saved: a hero has two hands. Untick In hand on Crossbow, light and Dagger (or on something else held) first."]);
  // a new hero that holds too much is refused; with the crossbow carried it is saved
  const fresh = { id: "new-hero-1", name: "New", level: 1, hp: 1, hpMax: 1, ac: 10 };
  assert.equal((await post({ type: "sheet", who: "Ann", sheet: { ...fresh, build: overFull } }))[0], 400);
  const settled = fighter(["chain-mail", "battleaxe", { id: "crossbow-light", equipped: false }, "shield"]);
  assert.deepEqual(await post({ type: "sheet", who: "Ann", sheet: { ...fresh, build: settled } }), [204, ""]);
  const made = (await sheets("new-hero-1")).find(x => x.id === "new-hero-1");
  assert.deepEqual(made.attacks.map(a => a.name), ["Battleaxe", "Unarmed strike"]);
  assert.equal((await sheets()).find(x => x.id === "old-hero-1").hp, 7);
});
