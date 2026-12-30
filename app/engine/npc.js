"use strict";
// People: the kind "npc" of a content pack (docs/engineering/content-contract.md, People). A hero or an NPC has a name of their own and a race,
// and may have a class with a level; a monster has only what it is. The name is the entry's; `data` has
//   race, class, level, subclass      the class by its id ("warlock"), or the key of a homebrew class; a level needs a class
//   role                              what they are in the story, in a few words
//   size, type, alignment             as in a stat block
//   text                              what is told of them
//   dmNotes                           what only the DM may know: it is never on their sheet, and no player is sent it
//   picture                           an address this table serves (picture-url.js)
// and at most one of these for their numbers:
//   statBlock                         the fields of a monster's stat block (monster-statblock.js)
//   sheet                             a sheet as a game keeps it (a campaign's game-start.json), carried as it is
//   monster                           the key of the monster that has their numbers
// What the notes do not say is left out, never guessed. Whoever players may not know of is an entry with dmOnly. Pure.
const Contract = require("./content-contract.js");
const Statblock = require("./monster-statblock.js");
const { CLASSES, SKILLS, plain } = require("./homebrew-fields.js");
const { pictureUrl } = require("./picture-url.js");

const LINES = Object.freeze({ race: 60, class: 200, subclass: 60, role: 120, size: 20, type: 60, alignment: 80 });
const NUMBERS = Object.freeze(["statBlock", "sheet", "monster"]);
const FIELDS = Object.freeze([...Object.keys(LINES), "level", "text", "dmNotes", "picture", ...NUMBERS]);
const MOST = Object.freeze({ name: 40, race: 40, notes: 6000 }); // what a sheet has room for
const record = v => v !== null && typeof v === "object" && !Array.isArray(v);

// The findings for one entry, as a validator of content-contract.js answers them.
function validate({ name, data }) {
  const out = [], say = (severity, code, field, message) => out.push({ severity, code, path: field ? "/data/" + field : "", message }), wrong = (field, message) => say("error", "BAD_VALUE", field, message);
  for (const [k, max] of Object.entries(LINES)) if (data[k] != null && (typeof data[k] !== "string" || !data[k].trim() || data[k].length > max)) wrong(k, `This is a line of at most ${max} characters.`);
  if (data.size != null && !Statblock.SIZES.includes(data.size)) wrong("size", "The size is one of " + Statblock.SIZES.join(", ") + ".");
  if (data.level != null && !(Number.isInteger(data.level) && data.level >= 1 && data.level <= 20)) wrong("level", "The level is a whole number from 1 to 20.");
  if (data.level != null && data.class == null) say("error", "FIELD_MISSING", "class", "A level needs the class it is of.");
  for (const k of ["text", "dmNotes", "picture"]) if (data[k] != null && typeof data[k] !== "string") wrong(k, "This is not a text.");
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

// ---------- somebody of a homebrew collection (docs/workshop.md) ----------
// Their numbers as a whole stat block: what theirs does not say is that of an ordinary person.
const abilities = v => Object.fromEntries(Statblock.ABIL.map(k => [k, record(v) && v[k] != null ? v[k] : 10]));
const blockOf = ({ name, data }) => { const b = record(data.statBlock) ? data.statBlock : {}; return { size: data.size ?? "Medium", type: data.type ?? "humanoid", ...(data.alignment != null && { alignment: data.alignment }), ac: 10, hp: 4, speed: "30 ft.", ...b, abilities: abilities(b.abilities), name }; };
// The findings for one of a homebrew file: a race is needed, the sheet of a game is not taken, and everything has a size.
function check({ name, data }) {
  const { statBlock, ...rest } = data, out = validate({ name, data: rest }), say = (severity, code, field, message) => out.push({ severity, code, path: field.startsWith("/") ? field : "/data/" + field, message });
  if (name.length > MOST.name) say("error", "TOO_LARGE", "/name", `The name has ${name.length} characters; ${MOST.name} is the most.`);
  if (typeof data.race !== "string" || !data.race.trim()) { if (data.race == null || data.race === "") say("error", "FIELD_MISSING", "race", "Somebody with a name of their own has a race too, such as Human."); }
  else if (data.race.length > MOST.race) say("error", "TOO_LARGE", "race", `The race has ${data.race.length} characters; ${MOST.race} is the most.`);
  for (const k of ["text", "dmNotes"]) if (typeof data[k] === "string" && data[k].length > MOST.notes) say("error", "TOO_LARGE", k, `This has ${data[k].length} characters; ${MOST.notes} is the most.`);
  if (data.picture != null && data.picture !== "" && !pictureUrl(data.picture)) say("error", "BAD_VALUE", "picture", "A picture is one that this table keeps, such as /uploads/lamp-keeper.png. Leave it out for a letter in a circle.");
  const hp = record(statBlock) ? Number(statBlock.hp) : 0; if (hp > 999 && hp <= 9999) say("error", "TOO_LARGE", "statBlock/hp", "Somebody with a sheet has at most 999 hit points.");
  if (data.sheet != null) say("error", "BAD_VALUE", "sheet", "A homebrew file has no sheets of a game. Write the numbers in statBlock, or name a monster.");
  if (typeof data.class === "string" && !CLASSES.includes(data.class) && Contract.parseKey(data.class)?.kind !== "class") say("warning", "UNKNOWN_VALUE", "class", `"${data.class.slice(0, 60)}" is not one of the game's classes. It is shown as it is written.`);
  const from = Contract.parseKey(data.monster); if (from && from.kind === "monster" && from.namespace !== "srd-5-1" && !from.namespace.startsWith("hb-")) say("error", "BAD_VALUE", "monster", "The numbers can be those of a monster of the free rules or of a homebrew collection.");
  if (statBlock != null && data.monster != null) say("error", "BAD_VALUE", "monster", "Give either a monster whose numbers they use, or numbers of their own.");
  if (statBlock != null && !record(statBlock)) say("error", "BAD_VALUE", "statBlock", "This is not a stat block.");
  else if (record(statBlock)) {
    if (statBlock.form !== undefined) say("error", "BAD_VALUE", "statBlock", "The numbers of an NPC do not grow with the party. Write a stat block.");
    else for (const f of Statblock.check(blockOf({ name, data })).findings) if (f.path !== "/name" && !["/data/size", "/data/type"].includes(f.path) && f.code !== "DEFAULT_USED") out.push({ ...f, path: f.path.replace(/^\/data/, "/data/statBlock") });
  } else if (data.monster == null) say("warning", "DEFAULT_USED", "statBlock", "There are no numbers: armor class 10, 4 hit points and every ability 10 are used.");
  return out;
}
const flat = v => { const m = /\d+/.exec(v || ""); return m ? Number(m[0]) : 30; };
// Somebody as the table puts them down: { key, name, dmOnly, picture, size, sheet, dmNotes }. sheet is what a character sheet is made of (the server's
// cleanSheet), with nothing on it that is the DM's alone. monster(key): the fields of the stat block of that monster, or null; without its numbers
// there is no sheet and why says so. What a sheet has no place for, traits and actions that are no attacks, is in its features.
function personOf({ name, dmOnly, data }, key, monster = () => null) {
  const out = { key, name, race: data.race, dmOnly: !!dmOnly, picture: pictureUrl(data.picture), dmNotes: data.dmNotes || "" };
  let block = data.monster ? monster(data.monster) : blockOf({ name, data });
  if (!block || block.form !== undefined) return { ...out, sheet: null, why: `${name} uses the numbers of a monster that ${block ? "grows with the party" : "this game does not have"} (${data.monster}).` };
  block = Statblock.check({ ...block, name: name.slice(0, 60) }).data; if (!block) return { ...out, sheet: null, why: `The numbers of ${name} cannot be read.` };
  const { profile } = Statblock.compile(block), line = profile.statLines[0], pb = line.pb, rows = [], told = [], parts = (k, title) => { if (block[k]) told.push(title + ": " + block[k]); };
  for (const a of profile.attacks) rows.push({ name: a.name, hit: line.attack + (a.bonus || 0), dmg: [a.fixedDamage + " " + a.damageType, a.extraFixed && a.extraFixed + " " + a.extraType].filter(Boolean).join(" + ") });
  for (const p of profile.powers || []) if (p.save && p.fixedDamage) rows.push({ name: p.name, hit: 0, dmg: p.fixedDamage + " " + p.damageType, save: { dc: p.dc, abil: p.save } });
  for (const [k, t] of [["skills", "Skills"], ["vulnerabilities", "Vulnerable to"], ["resistances", "Resists"], ["immunities", "Immune to damage"], ["conditionImmunities", "Immune to conditions"], ["senses", "Senses"], ["languages", "Languages"]]) parts(k, t);
  if (!/^\d+ ?(?:ft\.?|feet)?$/i.test(block.speed)) told.push("Speed: " + block.speed);
  for (const k of Statblock.SECTIONS) for (const e of block[k] || []) told.push(e.name + ". " + e.text);
  const bonus = k => Math.floor((block.abilities[k] - 10) / 2), of = data.class && Contract.parseKey(data.class), named = of ? (of.namespace === "hb-homebrew-builder" ? of.id.replace(/-[a-z0-9]{6}$/, "") : of.id).replace(/-/g, " ") : data.class, cls = named ? named[0].toUpperCase() + named.slice(1) : "";
  const skills = {}; for (const part of String(block.skills || "").split(",")) { const m = /^\s*(.+?)\s*[+-]\s?\d+\s*$/.exec(part), s = m && SKILLS.find(x => plain(x) === plain(m[1])); if (s) skills[s] = 1; }
  const level = data.level || Math.min(20, Math.max(1, Math.floor(Number(block.cr)) || 1)), saves = Statblock.savesOf(block.saves) || {};
  return { ...out, size: { Large: 2, Huge: 3, Gargantuan: 4 }[data.size || block.size] || 1, sheet: { name, race: data.race, cls: [cls + (cls && data.level ? " " + data.level : ""), data.subclass, data.role].filter(Boolean).join(", ").slice(0, 120), level, role: "npc",
    ac: block.ac, hp: block.hp, hpMax: block.hp, speed: flat(block.speed), hitDice: block.hitDice || "", abil: block.abilities, saves: Object.fromEntries(Statblock.ABIL.map(k => [k, Object.hasOwn(saves, k) && saves[k] >= bonus(k) + Math.min(2, pb)])),
    skills, attacks: rows.slice(0, 12), features: told.join("\n").slice(0, 6000), notes: [data.alignment, data.text].filter(Boolean).join("\n\n").slice(0, 6000), token: out.picture } };
}

module.exports = { blockOf, FIELDS, MOST, validate, references, fromSheet, check, personOf };
