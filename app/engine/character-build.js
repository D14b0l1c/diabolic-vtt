"use strict";

// Versioned character build records. Live HP, conditions and manual sheet
// values stay outside this record until a dedicated rules engine is available.
const VERSION = 1;
const RULESET = require("./rulesets").DEFAULT;
const CLASSES = Object.freeze(["barbarian","bard","cleric","druid","fighter","monk","paladin","ranger","rogue","sorcerer","warlock","wizard"]);
const ABILITIES = Object.freeze(["str","dex","con","int","wis","cha"]);
const Classes = require("./classes-2014");
const identifier = /^[a-z0-9][a-z0-9-]{0,79}$/;
function id(value, field, optional = false) {
  if (optional && (value === null || value === undefined)) return null;
  if (typeof value !== "string" || !identifier.test(value)) throw new TypeError("Invalid " + field);
  return value;
}
function object(value, field) {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new TypeError("Invalid " + field);
  return value;
}
function integer(value, min, max, field) {
  if (!Number.isInteger(value) || value < min || value > max) throw new RangeError("Invalid " + field);
  return value;
}
function normalizeBuild(input) { return Classes.within(input, () => normalized(input)); }
function normalized(input) {
  const b = object(input, "build");
  if (b.version !== VERSION || b.ruleset !== RULESET) throw new RangeError("Unsupported character build version or ruleset");
  if (!Array.isArray(b.advancement) || b.advancement.length < 1 || b.advancement.length > 20) throw new RangeError("Invalid advancement history");
  const counts = new Map();
  const advancement = b.advancement.map((entry, index) => {
    const e = object(entry, "advancement entry");
    const classId = id(e.classId, "class");
    if (!Classes.isClass(classId)) throw new RangeError("Unknown core class");
    const classLevel = (counts.get(classId) || 0) + 1;
    counts.set(classId, classLevel);
    // HP rolls are optional until the advancement engine resolves them.
    return { characterLevel: index + 1, classId, classLevel,
      hpRoll: e.hpRoll == null ? null : integer(e.hpRoll, 1, 12, "HP roll") };
  });
  if (counts.size > 1 && [...counts.keys()].some(k => !CLASSES.includes(k))) throw new RangeError("A homebrew class cannot be combined with another class yet");
  const subclasses = {};
  for (const [key, value] of Object.entries(object(b.subclasses || {}, "subclasses"))) {
    if (!counts.has(key)) throw new RangeError("Subclass without matching class");
    subclasses[key] = id(value, "subclass");
  }
  const scores = object(b.baseAbilities, "base abilities");
  const baseAbilities = {};
  for (const key of ABILITIES) baseAbilities[key] = integer(scores[key], 1, 20, key);
  const race = object(b.race, "race");
  return {
    version: VERSION, ruleset: RULESET,
    race: { id: id(race.id, "race"), subraceId: id(race.subraceId, "subrace", true) },
    backgroundId: id(b.backgroundId, "background", true),
    baseAbilities, advancement, subclasses
  };
}
function summarizeBuild(input) {
  const b = normalizeBuild(input);
  const levels = new Map();
  for (const e of b.advancement) levels.set(e.classId, e.classLevel);
  return { totalLevel: b.advancement.length, startingClass: b.advancement[0].classId,
    classes: Array.from(levels, ([id, level]) => ({ id, level, subclassId: b.subclasses[id] || null })),
    proficiencyBonus: 2 + Math.floor((b.advancement.length - 1) / 4) };
}
// Never infer a build from free-text legacy fields. A player must explicitly
// confirm race, class history and ability scores during future migration.
function inspectSheet(sheet) {
  object(sheet, "sheet");
  if (sheet.build == null) return { mode: "manual", build: null };
  return { mode: "structured", build: normalizeBuild(sheet.build) };
}
module.exports = { VERSION, RULESET, CLASSES, ABILITIES, normalizeBuild, summarizeBuild, inspectSheet };
