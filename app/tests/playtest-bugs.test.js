"use strict";
// Fixes from a playtest with no DM: quest counts, spells that never miss, cantrips at higher levels, objects in a story.
const test = require("node:test"), assert = require("node:assert/strict");
const PartyLedger = require("../engine/party-ledger.js");
const HeroCues = require("../client/hero-cues.js");
const Legacy = require("../engine/legacy-level.js");
const MapThings = require("../engine/map-things.js");

test("a quest counts what the heroes carry as well as the party's list", () => {
  const events = { areas: [{ events: [{ id: "q", type: "Goal", title: "Find three", counts: ["Red Stone", "Blue Stone", "Green Stone"] }] }] };
  const party = { goals: ["q"], items: [{ id: "a", name: "Red Stone", qty: 1, shown: true }] };
  const of = held => PartyLedger.view(party, { dm: false, events, held }).party.goals[0];
  assert.equal(of([]).have, 1);
  assert.equal(of(["Blue Stone", "green stone", "Red Stone"]).have, 3);
});

test("a spell that always hits has no attack roll", () => {
  assert.equal(HeroCues.attackInfo({ name: "Magic Missile (always hits)", hit: 0, dmg: "3d4+3 force" }).sure, true);
  assert.equal(HeroCues.attackInfo({ name: "Mace", hit: 3, dmg: "1d6+1" }).sure, undefined);
});

test("a level gained on a hand-filled sheet gives cantrips their dice", () => {
  const at = (from, to, dmg, name = "Sacred Flame") => {
    const sheet = { level: from, cls: "Cleric " + from, abil: {}, hp: 10, hpMax: 10, attacks: [{ name, hit: 0, dmg }] };
    const after = JSON.parse(JSON.stringify(sheet)); after.level = to;
    Legacy.relevel(sheet, after);
    return after.attacks[0].dmg;
  };
  assert.equal(at(4, 5, "1d8 radiant"), "2d8 radiant");
  assert.equal(at(5, 6, "1d8 radiant"), "2d8 radiant", "a row left behind earlier catches up");
  assert.equal(at(10, 11, "DC 13 2d8 radiant"), "DC 13 3d8 radiant");
  assert.equal(at(16, 17, "1d10 fire", "Fire Bolt (spell)"), "4d10 fire");
  assert.equal(at(4, 5, "5d8 radiant"), "5d8 radiant", "typed by hand");
  assert.equal(at(4, 5, "1d8+3", "Mace"), "1d8+3");
});

test("an object in the story has no social skills; a person keeps them", () => {
  const pack = MapThings.normalize({ version: 1, npcs: {
    "Old Panel": { about: "Two old panels.", choices: [{ key: "work", label: "Work it", tell: "It turns." }] },
    "Old Elf": { languages: ["Elvish"], choices: [{ key: "greet", label: "Greet" }] },
    "Butler": { about: "A butler." } } });
  const hero = { skills: { Deception: 1 }, languages: ["Elvish"], spells: "Charm Person" };
  assert.equal(pack.npcs.get("old panel").object, true);
  assert.deepEqual(MapThings.options(hero, pack.npcs.get("old panel")), []);
  for (const who of ["old elf", "butler"]) assert.ok(MapThings.options(hero, pack.npcs.get(who)).some(o => o.skill === "Deception"), who);
});

test("a hero who is down rolls no saving throw when a turn ends", () => {
  const Powers = require("../engine/play-powers.js");
  const hero = { id: "h", name: "Hero A", hp: 0, abil: {} }, token = { id: "t", map: "m", sheetId: "h", conds: ["restrained"] };
  const state = { tokens: [token], sheets: [hero], timed: [{ tokenId: "t", cond: "restrained", abil: "str", dc: 10, rounds: 3 }] };
  const said = [];
  const api = { state: () => state, heroSheetOf: () => hero, say: text => said.push(text), holds: () => true,
    derived: () => { throw Error("a save was rolled"); } };
  Powers.create(api).turnEnd("m", { tokenId: "t" });
  assert.deepEqual(said, []);
  assert.equal(state.timed[0].rounds, 2, "the condition still runs out in time");
});
