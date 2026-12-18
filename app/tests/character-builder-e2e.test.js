// Run from repository root: node --test app/tests/character-builder-e2e.test.js
// One hero built from start to finish the way the guided builder does it: the lists come from the running server, every
// choice goes through the builder's helpers, "Add your own" goes through customAdd, and the build is saved with the sheet
// action. The numbers on the saved sheet are then checked by hand, and play state is followed through a save and a level up.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawn } = require("node:child_process");
const BuildSheet = require("../engine/build-sheet.js");
const C = require("../client/builder-core.js");
const S = require("../client/builder-spells.js");
const Q = require("../client/builder-equipment.js");
const { actionHeaders, said } = require("./server-test-kit.js"); // actions carry the sender's connection, as the page sends them

const app = path.join(__dirname, "..");
const SRD_FILES = ["weapons", "armor", "gear", "tools", "packs", "magic-items", "spells", "feats", "conditions"];
const LIST_KINDS = ["weapon", "armor", "item", "magic-item", "spell", "feat", "race", "class", "background"];
// The server takes a free port itself (PORT=0) and says which; a port found free beforehand could be taken by another test
// file before the server opened it. It is given twenty seconds to start, as the suite runs many servers at once.
async function start() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "builder-e2e-"));
  fs.mkdirSync(path.join(root, "content")); fs.mkdirSync(path.join(root, "data"));
  const child = spawn(process.execPath, [path.join(app, "server.js")], { env: { ...process.env, PORT: "0", CONTENT_DIR: path.join(root, "content"), DATA_DIR: path.join(root, "data"), BOOKS_DIR: path.join(root, "no-books") } });
  const out = { text: "" };
  child.stdout.on("data", d => { out.text += d; }); child.stderr.on("data", d => { out.text += d; });
  let base;
  for (const end = Date.now() + 20000; Date.now() < end && !/ on :\d+/.test(out.text);) await new Promise(r => setTimeout(r, 50));
  base = "http://127.0.0.1:" + (out.text.match(/ on :(\d+)/) || [])[1];
  const stop = async () => { await new Promise(r => { if (child.exitCode !== null) return r(); child.once("exit", r); child.kill(); }); fs.rmSync(root, { recursive: true, force: true }); };
  if (!/ on :\d+/.test(out.text)) { await stop(); throw new Error("the server did not start: " + out.text); }
  const json = async url => { const r = await fetch(base + url); assert.equal(r.status, 200, url); return r.json(); };
  const state = async () => {
    const ac = new AbortController(), r = await fetch(base + "/api/events?role=dm&name=Tester", { signal: ac.signal });
    const reader = r.body.getReader(); let text = "";
    while (!text.includes("\n\n")) { const { value, done } = await reader.read(); if (done) break; text += Buffer.from(value).toString("utf8"); }
    ac.abort();
    return JSON.parse(text.slice(text.indexOf("data: ") + 6, text.indexOf("\n\n"))).state;
  };
  // what builder.js loads: the SRD files and one option list per kind, as a player sees them
  const context = async () => {
    const srd = Object.fromEntries(await Promise.all(SRD_FILES.map(async f => [f, await json("/srd/" + f + ".json")])));
    const options = Object.fromEntries(await Promise.all(LIST_KINDS.map(async k => [k, (await json("/api/rules-catalog?kind=" + k)).options])));
    const extras = BuildSheet.EXTRA_KINDS.flatMap(k => options[k].filter(o => o.source !== "srd"));
    return { catalogs: BuildSheet.catalogsFor(srd, extras), lists: options, options };
  };
  return { stop, context, state, json,
    post: async a => { const r = await fetch(base + "/api/action", { method: "POST", headers: await actionHeaders(base, a.role, a.who), body: JSON.stringify(a) }); return [r.status, said(await r.text())]; },
    sheet: async id => (await state()).sheets.find(s => s.id === id) };
}

let server;
test.before(async () => { server = await start(); });
test.after(async () => { await server.stop(); });

test("a level 5 hill dwarf Life cleric, built choice by choice and saved: every number on the sheet follows from the choices", async () => {
  let ctx = await server.context();
  const derived = b => { const r = C.derive(b, ctx.catalogs); assert.equal(r.error, undefined); return r.derived; };
  const choose = (b, key, values) => C.setChoice(b, key, values, ctx);
  const todo = b => { const d = derived(b), sp = S.status(b, d, ctx); return C.steps(b, d, ctx, { spells: sp.todo, showSpells: sp.show }).find(s => s.id === "review").todo; };

  // race, class and level, subclass, background
  let b = C.newBuild("cleric");
  b = choose(choose(b, "race", ["dwarf"]), "race.tool", ["smiths-tools"]);
  for (let i = 0; i < 4; i++) b = C.addLevel(b, "cleric");
  b = choose(b, "subclass:cleric", ["life"]);
  b = choose(choose(b, "background", ["acolyte"]), "background.languages", ["Celestial", "Elvish"]);
  // abilities: the standard set as placed for a cleric; skills; the improvement at level 4; one rolled hit die
  assert.deepEqual([b.abilityMethod, b.baseAbilities], ["standard", { str: 13, dex: 10, con: 14, int: 8, wis: 15, cha: 12 }]);
  b = choose(b, "skills:cleric", ["History", "Medicine"]);
  b = C.setImprovement(b, 3, { asi: { wis: 2 } });
  b = C.setHpRoll(b, 4, 8);
  // equipment: armor, shield and a mace from the lists; a weapon of the table's own through "Add your own"
  const option = (kind, id) => ctx.options[kind].find(o => C.refOf(o) === id);
  for (const [kind, id] of [["armor", "chain-mail"], ["armor", "shield"], ["weapon", "mace"], ["item", "holy-symbol-amulet"]]) b = Q.addItem(b, option(kind, id), ctx);
  const entry = C.customEntry("weapon", { name: "Grave Lantern", category: "simple", weaponKind: "melee", damage: "1d8", damageType: "radiant", properties: "", attackBonus: "1", damageBonus: "" });
  assert.deepEqual(await server.post({ type: "customAdd", who: "Ann", entry }), [204, ""]);
  ctx = await server.context(); // the screen fetches the list again and selects the new entry
  const lantern = ctx.options.weapon.find(o => o.source === "custom" && o.name === "Grave Lantern");
  assert.match(lantern.id, /^custom:weapon:grave-lantern-/);
  b = Q.addItem(b, lantern, ctx);
  // two hands: the shield and the mace fill them, so the lantern starts carried
  assert.deepEqual(b.equipment.at(-1), { id: lantern.id, equipped: false });
  // spells: four cantrips, nine prepared (level 5 + Wisdom 18); the domain's six are there without being picked
  const view = S.casting(b, derived(b), ctx)[0];
  assert.deepEqual([view.cantrips.max, view.spells.max, view.maxSpellLevel, view.always.length], [4, 9, 3, 6]);
  const picks = ["sacred-flame", "guidance", "light", "thaumaturgy", "guiding-bolt", "healing-word", "shield-of-faith", "sanctuary", "aid", "hold-person", "prayer-of-healing", "dispel-magic", "spirit-guardians"];
  for (const id of picks) { const r = S.toggleSpell(b, derived(b), ctx, "cleric", id); assert.equal(r.error, undefined, id); b = r.build; }
  assert.match(S.toggleSpell(b, derived(b), ctx, "cleric", "command").error, /^You have 9 spells prepared/);
  assert.equal(todo(b), 0, "nothing is left to choose");
  assert.deepEqual(derived(b).warnings.map(w => w.code), ["armor-stealth"]);

  // the server refuses a hero that holds more than two hands can: the same build with the lantern taken in hand as well
  const tooMuch = { ...b, equipment: b.equipment.map(e => (e.id === lantern.id ? { id: e.id } : e)) };
  assert.deepEqual(await server.post({ type: "sheet", who: "Ann", sheet: { id: "e2e-hero-1", name: "Sister Brenna", level: 1, hp: 999, hpMax: 10, ac: 10, build: tooMuch } }),
    [400, "Character build not saved: a hero has two hands. Untick In hand on Grave Lantern (or on something else held) first."]);
  // save, as the screen does for a new hero: full hit points are asked for and the server clamps them
  assert.deepEqual(await server.post({ type: "sheet", who: "Ann", sheet: { id: "e2e-hero-1", name: "Sister Brenna", level: 1, hp: 999, hpMax: 10, ac: 10, build: b } }), [204, ""]);
  let s = await server.sheet("e2e-hero-1");
  assert.deepEqual([s.owner, s.cls, s.race, s.level, s.classes], ["Ann", "Cleric 5", "Hill Dwarf", 5, [{ classId: "cleric", level: 5 }]]);
  // Constitution 14 + 2 (dwarf), Wisdom 15 + 1 (hill dwarf) + 2 (improvement)
  assert.deepEqual(s.abil, { str: 13, dex: 10, con: 16, int: 8, wis: 18, cha: 12 });
  // 8 at level 1, 5 + 5 + 5 on average, 8 rolled, +3 Constitution and +1 Dwarven Toughness for each of five levels
  assert.deepEqual([s.hp, s.hpMax, s.hitDice], [8 + 5 + 5 + 5 + 8 + 5 * 3 + 5, 51, "5d8"]);
  assert.deepEqual([s.ac, s.speed], [16 + 2, 25]); // chain mail and shield; a dwarf is not slowed by heavy armor
  assert.deepEqual(s.saves, { str: false, dex: false, con: false, int: false, wis: true, cha: true });
  assert.deepEqual(Object.keys(s.skills).filter(k => s.skills[k]).sort(), ["History", "Insight", "Medicine", "Religion"]);
  // proficiency +3: mace with Strength +1; the lantern is carried, so it is not an attack until it is taken in hand
  assert.deepEqual(s.attacks.filter(a => /Mace|Lantern/.test(a.name)).map(a => [a.name, a.hit, a.dmg]), [["Mace", 4, "1d6+1 bludgeoning"]]);
  assert.deepEqual(s.attacks.find(a => a.name === "Sacred Flame"), { name: "Sacred Flame", hit: 0, dmg: "2d8 radiant", save: { dc: 15, abil: "dex" } }); // a saving throw, two dice at level 5
  assert.match(s.spells, /save DC 15/); assert.match(s.spells, /attack \+7/); // 8 + 3 + 4
  for (const name of ["Bless", "Cure Wounds", "Spiritual Weapon", "Revivify", "Spirit Guardians", "Sacred Flame"]) assert.ok(s.spells.includes(name), name);
  for (const name of ["Channel Divinity", "Disciple of Life", "Destroy Undead", "Dwarven Resilience", "Shelter of the Faithful"]) assert.ok(s.features.includes(name), name);
  assert.match(s.inventory, /Chain mail/); assert.match(s.inventory, /Grave Lantern \(carried\)/);
  // the counters come from the same derived sheet
  const d = derived(s.build);
  assert.deepEqual(BuildSheet.trackers(d).map(t => [t.key, t.max]), [["slot:1", 4], ["slot:2", 3], ["slot:3", 2], ["f:class:cleric:channel-divinity", 1]]);
  assert.deepEqual([d.spellcasting.classes.cleric.saveDc, d.spellcasting.classes.cleric.attackBonus, d.passive.perception, d.languages], [15, 7, 14, ["Common", "Dwarvish", "Celestial", "Elvish"]]);
  assert.deepEqual(s.play, { used: {} });

  // play: damage taken, two slots and Channel Divinity used; the next save keeps all of it
  let play = S.useCounter(S.useCounter(S.useCounter(s.play, d, "slot:1", 1), d, "slot:3", 1), d, "f:class:cleric:channel-divinity", 1);
  assert.deepEqual(await server.post({ type: "sheet", who: "Ann", sheet: { ...s, hp: 20, temp: 5, play } }), [204, ""]);
  s = await server.sheet("e2e-hero-1");
  assert.deepEqual([s.hp, s.temp, s.play], [20, 5, { used: { "slot:1": 1, "slot:3": 1, "f:class:cleric:channel-divinity": 1 } }]);
  // a choice changed in the builder later (armor taken off) changes the numbers and nothing else
  const off = Q.setItem(s.build, 0, { equipped: false }, ctx).build;
  await server.post({ type: "sheet", who: "Ann", sheet: { ...s, build: off } });
  s = await server.sheet("e2e-hero-1");
  assert.deepEqual([s.ac, s.hp, s.play.used["slot:3"]], [10 + 0 + 2, 20, 1]);
  await server.post({ type: "sheet", who: "Ann", sheet: { ...s, build: Q.setItem(s.build, 0, { equipped: true }, ctx).build } });
  // the DM's party level up: one more cleric level, more hit points to have, none handed out, counters kept
  await server.post({ type: "levelUp", who: "DM", role: "dm" });
  s = await server.sheet("e2e-hero-1");
  assert.deepEqual([s.level, s.cls, s.ac, s.hp, s.hpMax, s.play.used], [6, "Cleric 6", 18, 20, 51 + 5 + 3 + 1, { "slot:1": 1, "slot:3": 1, "f:class:cleric:channel-divinity": 1 }]);
  assert.deepEqual(BuildSheet.trackers(derived(s.build)).map(t => [t.key, t.max]), [["slot:1", 4], ["slot:2", 3], ["slot:3", 3], ["f:class:cleric:channel-divinity", 2]]);
  // a long rest, as the page sends it
  await server.post({ type: "sheet", who: "Ann", sheet: { ...s, hp: s.hpMax, temp: 0, play: S.rest(s.play, derived(s.build), "long") } });
  s = await server.sheet("e2e-hero-1");
  assert.deepEqual([s.hp, s.play], [60, { used: {} }]);
});
