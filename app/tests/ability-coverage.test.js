// Run from repository root: node --test app/tests/ability-coverage.test.js
// Every ability the builder can give a hero is in one of three lists (engine/ability-coverage.js): worked out by itself,
// offered as a button, or left to the table with its reason. One in none of them fails here; docs/ability-coverage.md says which.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const Coverage = require("../engine/ability-coverage.js");
const { deriveSheet } = require("../engine/derive-sheet.js");
const Build = require("../engine/build-sheet.js");
const Options = require("../engine/class-options-2014.js");
const Races = require("../engine/races-2014.js");
const Classes = require("../engine/classes-2014.js");

const srd = {};
for (const f of ["weapons", "armor", "gear", "tools", "packs", "mounts-vehicles", "magic-items", "spells", "feats", "conditions"]) srd[f] = require("../catalogs/srd-5.1/" + f + ".json");
const catalogs = Build.catalogsFor(srd, []);
const scores = { str: 14, dex: 14, con: 14, int: 14, wis: 14, cha: 14 };
const hero = (race, advancement, subclasses = {}) => deriveSheet({ version: 1, ruleset: "5e-2014", race, backgroundId: "acolyte", background: {}, baseAbilities: scores, advancement, subclasses }, catalogs);

function everyFeature() {
  const out = new Map();
  const note = d => { for (const f of d.features) out.set(f.source + "|" + f.id, f); };
  for (const c of Classes.listClasses()) {
    const id = c.id || c;
    note(hero({ id: "human", choices: {} }, Array.from({ length: 20 }, (_, i) => ({ classId: id, level: i + 1 })), { [id]: Options.srdSubclasses[id] }));
  }
  for (const r of Races.listRaces()) for (const s of [null, ...r.subraces.map(x => x.id)]) note(hero({ id: r.id, ...(s ? { subraceId: s } : {}), choices: {} }, [{ classId: "fighter", level: 1 }]));
  return [...out.values()];
}

test("every class, subclass, people and background feature is in one of the three lists", () => {
  const features = everyFeature();
  assert.ok(features.length > 150);
  assert.deepEqual(features.filter(f => !Coverage.listed(f)).map(f => f.source + " " + f.id), []);
});

test("every feat in the rules catalog is listed, and one nobody listed is still shown to the player", () => {
  for (const f of catalogs.feats) assert.ok(Coverage.listed({ id: f.id, name: f.name, source: "feat" }), f.id);
  const own = { id: "star-step", name: "Star Step", source: "campaign" };
  assert.equal(Coverage.listed(own), null);
  assert.equal(Coverage.statusOf(own), "story");
  assert.equal(Coverage.spellStatus("shield", "reaction"), "button");
  assert.equal(Coverage.spellStatus("counterspell", "reaction"), "button");
});

test("docs/ability-coverage.md is the lists as they are", () => {
  const words = { auto: "automatic", button: "button", story: "not worked" };
  const all = [...everyFeature(), ...catalogs.feats.map(f => ({ id: f.id, name: f.name, source: "feat" }))];
  const rows = all.map(f => `| ${f.source} | ${f.name} | ${words[Coverage.listed(f)]} | ${Coverage.reason(f)} |`);
  const count = w => all.filter(f => words[Coverage.listed(f)] === w).length;
  assert.deepEqual(all.filter(f => Coverage.listed(f) === "story" && !Coverage.reason(f) && !/fighting-style/.test(f.id)).map(f => f.id), [], "everything left out says why");
  const spells = catalogs.spells.map(s => [s, String(s.castingTime || "")]);
  const left = spells.filter(([s, t]) => /reaction/i.test(t) && Coverage.spellStatus(s.id, "reaction") === "story");
  assert.deepEqual(left.map(([s]) => s.id), []);
  const text = ["# What the game works of a hero's abilities with no DM", "",
    "Made by `app/tests/ability-coverage.test.js` from `app/engine/ability-coverage.js` (run it with `WRITE_COVERAGE=1` to write it again).", "",
    "- automatic: the sheet or the rules code works it out without a press.", "- button: the hero's card, or a question that pops up, offers it when it can be used.",
    "- not worked: left to the table, with the reason.", "",
    `Features: ${count("automatic")} automatic, ${count("button")} button, ${count("not worked")} not worked (${rows.length} in all).`, "",
    `Spells: all ${spells.length} in the catalog can be cast from the hero's card; the four reaction spells are offered when their moment comes. A spell without a damage or healing roll has a simple outcome of its own (\`app/engine/spell-outcomes.js\`): a condition, a helping bonus, a helper creature or a sentence of story. These are simplifications of the written spells.`, "",
    "House rule: a falling hero may try to tumble (Acrobatics, 15 or more) to halve the damage.", "",
    "| From | Ability | How | Why, or how it is simpler here |", "| --- | --- | --- | --- |", ...rows, ""].join("\n");
  const file = path.join(__dirname, "..", "..", "docs", "ability-coverage.md");
  if (process.env.WRITE_COVERAGE) fs.writeFileSync(file, text);
  assert.equal(fs.readFileSync(file, "utf8").replace(/\r\n/g, "\n"), text);
});
