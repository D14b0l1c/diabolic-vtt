// Diabolic VTT - the magic of a hero whose sheet is filled in by hand (no build record): its spells are read from the
// attack rows and from the free text of the sheet, its spell slots from that text ("Spell slots: four level 1, three level 2")
// or, when the text does not say, from its class and level. Pure: no I/O, no clock, no randomness.
"use strict";
const HeroSpells = require("./hero-spells.js");
const BuildSheet = require("./build-sheet.js");
const { CLASSES } = require("./character-build.js");

const WORDS = Object.freeze({ one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9 });
const COUNT = "(\\d|one|two|three|four|five|six|seven|eight|nine)";
const num = t => (t === undefined ? 0 : Object.hasOwn(WORDS, t) ? WORDS[t] : Number(t));
// a spell that goes on after its casting: its row is used again without another slot, so it is left as the sheet has it
const PERSISTS = new Set(["spiritual-weapon", "flaming-sphere", "moonbeam", "call-lightning", "heat-metal", "vampiric-touch", "witch-bolt", "spirit-guardians", "flame-blade"]);

// { 1: 4, 2: 3 } from the words after "slots", or null when the text does not say
function slotsFromText(text) {
  const found = /\bslots?\b\s*[:\-]?([^\n.]*)/i.exec(String(text || ""));
  if (!found) return null;
  const out = {};
  for (const part of found[1].toLowerCase().split(/[,;/|]|\band\b/)) {
    const p = part.trim();
    let m, level = 0, count = 0;
    if ((m = new RegExp("^level[\\s-]*([1-9])\\s*[:=x\\s-]\\s*" + COUNT + "\\b").exec(p))) [level, count] = [Number(m[1]), num(m[2])];
    else if ((m = /^([1-9])(?:st|nd|rd|th)(?:[\s-]*level)?\s*[:=x\s-]\s*(\d)\b/.exec(p))) [level, count] = [Number(m[1]), Number(m[2])];
    else if ((m = new RegExp("\\b" + COUNT + "\\s*(?:x\\s*)?(?:of\\s+)?(?:level[\\s-]*([1-9])|([1-9])(?:st|nd|rd|th))").exec(p))) [level, count] = [Number(m[2] || m[3]), num(m[1])];
    if (level && count) out[level] = count;
  }
  return Object.keys(out).length ? out : null;
}

// the classes of the sheet: its class list, else the class names in its class line
function classesOf(sheet) {
  if (Array.isArray(sheet.classes) && sheet.classes.length) return sheet.classes;
  const names = CLASSES.filter(c => new RegExp("\\b" + c + "\\b", "i").test(String(sheet.cls || "")));
  return names.length ? [{ classId: names[0], level: Number(sheet.level) || 1 }] : [];
}
// { level: how many } for a hand-filled sheet. A sheet that names spells but says neither slots nor a casting class gets a
// cleric's of its level.
function slotsOf(sheet, catalogs) {
  const said = slotsFromText(sheet.spells);
  if (said) return said;
  const of = classes => {
    try {
      const derived = HeroSpells.derivedOf({ ...sheet, build: undefined, classes, casting: { spells: [] } }, catalogs);
      return Object.fromEntries((derived ? BuildSheet.trackers(derived) : []).filter(t => t.group === "slot" || t.group === "pact").map(t => [t.level, t.max]));
    } catch { return {}; }
  };
  const own = of(classesOf(sheet));
  return Object.keys(own).length ? own : of([{ classId: "cleric", level: Number(sheet.level) || 1 }]);
}
// the ability a spell of this sheet adds
function castMod(sheet) {
  const first = (classesOf(sheet)[0] || {}).classId;
  const abil = sheet.spellAbil || (first === "bard" || first === "sorcerer" || first === "warlock" || first === "paladin" ? "cha" : first === "wizard" ? "int" : "wis");
  return HeroSpells.modifier(Number((sheet.abil || {})[abil]) || 10);
}

const plain = name => String(name || "").replace(/\s*\([^)]*\)\s*$/, "").trim().toLowerCase();
const spellOfRow = (row, catalogs) => (catalogs.spells || []).find(s => s.name.toLowerCase() === plain(row && row.name)) || null;
const textOf = def => [].concat((def && def.description) || []).join(" ");
const rowOfText = (sheet, def) => (sheet.attacks || []).find(r => r && plain(r.name) === def.name.toLowerCase()) || null;
const heals = def => !!(HeroSpells.diceOf(def, 0) || {}).heal;
// a row that heals: marked so, or named after a healing spell. It is never a swing at a monster.
const healRow = (row, catalogs) => /\(heals?\b[^)]*\)/i.test(String((row && row.name) || "")) || (!!spellOfRow(row, catalogs) && heals(spellOfRow(row, catalogs)));
// a row that is a spell thrown at a creature: its casting is what the catalog says (range, time, slot)
function combatSpell(row, catalogs) {
  const def = spellOfRow(row, catalogs);
  if (!def || PERSISTS.has(def.id) || heals(def)) return null;
  const text = textOf(def);
  return def.id === "magic-missile" || /(ranged|melee) spell attack/i.test(text) || /saving throw/i.test(text) ? def : null;
}
// what the sheet knows for a friend: the healing spells and Spare the Dying, named in a row or in the text
function helpers(sheet, catalogs) {
  const text = String(sheet.spells || "");
  return (catalogs.spells || []).filter(def => {
    if (def.id !== "spare-the-dying" && !heals(def)) return false;
    if (rowOfText(sheet, def)) return true;
    const name = def.name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    return new RegExp((/^mass /i.test(def.name) ? "" : "(?<!mass )") + "\\b" + name + "\\b", "i").test(text);
  });
}
// the healing roll of a spell cast with a slot of this level: the row's own numbers, else the spell's with the hero's ability
function healDice(sheet, def, level) {
  const d = HeroSpells.diceOf(def, castMod(sheet)), row = rowOfText(sheet, def);
  const own = row && /^\s*(\d+d\d+)\s*(?:([+-])\s*(\d+))?/.exec(String(row.dmg || ""));
  return HeroSpells.scaled(own ? { ...d, dice: own[1], plus: own[3] ? Number(own[2] + own[3]) : 0 } : d, level - def.level);
}

module.exports = Object.freeze({ slotsFromText, slotsOf, castMod, spellOfRow, healRow, combatSpell, helpers, healDice });
