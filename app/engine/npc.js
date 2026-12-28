"use strict";
// People: the kind "npc" of a content pack (docs/engineering/content-contract.md, People). A hero or an NPC has a name of their own and a race,
// and may have a class with a level; a monster has only what it is. The name is the entry's; `data` has
//   race, class, level, subclass      the class by its id ("warlock"), or the key of a homebrew class; a level needs a class
//   role                              what they are in the story, in a few words
//   size, type, alignment             as in a stat block
//   text                              what is told of them
// and at most one of these for their numbers:
//   statBlock                         the fields of a monster's stat block (monster-statblock.js)
//   sheet                             a sheet as a game keeps it (a campaign's game-start.json), carried as it is
//   monster                           the key of the monster that has their numbers
// What the notes do not say is left out, never guessed. Whoever players may not know of is an entry with dmOnly. Pure.
const Contract = require("./content-contract.js");
const Statblock = require("./monster-statblock.js");
const { CLASSES } = require("./homebrew-fields.js");

const LINES = Object.freeze({ race: 60, class: 200, subclass: 60, role: 120, size: 20, type: 60, alignment: 80 });
const NUMBERS = Object.freeze(["statBlock", "sheet", "monster"]);
const FIELDS = Object.freeze([...Object.keys(LINES), "level", "text", ...NUMBERS]);
const record = v => v !== null && typeof v === "object" && !Array.isArray(v);

// The findings for one entry, as a validator of content-contract.js answers them.
function validate({ name, data }) {
  const out = [], say = (severity, code, field, message) => out.push({ severity, code, path: field ? "/data/" + field : "", message }), wrong = (field, message) => say("error", "BAD_VALUE", field, message);
  for (const [k, max] of Object.entries(LINES)) if (data[k] != null && (typeof data[k] !== "string" || !data[k].trim() || data[k].length > max)) wrong(k, `This is a line of at most ${max} characters.`);
  if (data.size != null && !Statblock.SIZES.includes(data.size)) wrong("size", "The size is one of " + Statblock.SIZES.join(", ") + ".");
  if (data.level != null && !(Number.isInteger(data.level) && data.level >= 1 && data.level <= 20)) wrong("level", "The level is a whole number from 1 to 20.");
  if (data.level != null && data.class == null) say("error", "FIELD_MISSING", "class", "A level needs the class it is of.");
  if (data.text != null && typeof data.text !== "string") wrong("text", "This is not a text.");
  const has = NUMBERS.filter(k => data[k] != null);
  if (has.length > 1) wrong(has[1], "Give one of statBlock, sheet and monster.");
  if (data.monster != null && Contract.parseKey(data.monster)?.kind !== "monster") wrong("monster", "This is the key of a monster, such as srd-5-1:monster:mage.");
  if (data.sheet != null && !record(data.sheet)) wrong("sheet", "This is not a sheet.");
  if (data.statBlock != null) for (const f of Statblock.check(record(data.statBlock) ? { ...data.statBlock, name } : null).findings) out.push({ ...f, path: f.path.replace(/^\/data/, "/data/statBlock") });
  const extra = Object.keys(data).filter(k => !FIELDS.includes(k));
  for (const k of extra.slice(0, 12)) say("warning", "UNKNOWN_FIELD", k.replace(/~/g, "~0").replace(/\//g, "~1"), "People have no such field. It is kept.");
  return out;
}
const references = ({ data }) => data.monster ? [{ ref: data.monster, relation: "stat-block", path: "/data/monster" }] : [];

// A person from the sheet a new game starts with. Its class box holds free text: only one of the game's classes, alone or with its
// path in brackets, is a class. Anything else ("Familiar of ...") says what they are, and the level beside it means nothing.
function fromSheet(sheet) {
  const m = /^([A-Za-z]+)(?:\s*\(([^()]+)\))?$/.exec(String(sheet.cls || "").trim()), id = m && m[1].toLowerCase(), known = CLASSES.includes(id);
  return { ...(sheet.race && { race: sheet.race }), ...(known ? { class: id, ...(m[2] && { subclass: m[2] }), ...(Number.isInteger(sheet.level) && { level: sheet.level }) } : sheet.cls ? { role: sheet.cls } : {}), sheet };
}

module.exports = { FIELDS, validate, references, fromSheet };
