"use strict";
// What the Workshop knows about each kind of homebrew it can check: the fields of an entry's `data`, and the entries it refers to. The
// fields are the rules catalog's own (rules-catalog.js), so what passes here is what the game already reads. Pure.
const crypto = require("node:crypto");
const RulesCatalog = require("./rules-catalog.js");
const Rulesets = require("./rulesets.js");
const Classes = require("./classes-2014.js");
const HomebrewClass = require("./homebrew-class.js");
const Effects = require("./effects.js");
const Live = require("./effects-live.js");
const Statblock = require("./monster-statblock.js");
const ImprovisedActions = require("./improvised-actions.js");
const record = v => !!v && typeof v === "object" && !Array.isArray(v);

const ItemEffects = require("./item-effects.js");
const F = RulesCatalog.FIELDS, TEXT = RulesCatalog.LIMITS.packText, NAME = RulesCatalog.LIMITS.name;
const Fields = require("./homebrew-fields.js"), { SCHOOLS, DAMAGE, CLASSES, SKILLS, PROPERTIES, DOES, slug } = Fields;
const Npc = require("./npc.js");
const Conditions = require("./conditions-2014.js");
const ContentEffects = require("./content-effects.js");
const SIDES = [4, 6, 8, 10, 12, 20, 100];

// A plain number of charges is the most the item holds.
const charges = (v, strict, key) => typeof v === "number" ? F["magic-item"].charges({ max: v }, strict, key) : F["magic-item"].charges(v, strict, key);
// A path's features, each with a text of its own if it has one. The rules catalog has their names only.
const plainFeatures = v => v.map(f => { if (!f || typeof f !== "object" || Array.isArray(f)) return f; const { text, ...rest } = f; return rest; });
const features = (v, strict, key) => {
  if (strict && Array.isArray(v)) for (const f of v) if (f && f.text !== undefined && (typeof f.text !== "string" || f.text.length > 4000)) throw new TypeError("Invalid " + key);
  return F.class.featuresByLevel(Array.isArray(v) ? plainFeatures(v) : v, strict, key);
};
// An effect's fields are the effects engine's; it looks at them together (effectOf), so each alone is taken as it is.
const asIs = v => v;
const EFFECT = Object.freeze(Object.fromEntries(["stack", "group", "duration", "removeOn", "operations", "resource"].map(k => [k, asIs])));
const effectOf = (id, name, { text, ...d }) => Effects.normalizeDefinition({ ...Object.fromEntries(Object.entries(d).filter(([k, v]) => Object.hasOwn(EFFECT, k) && v !== null)), id, name });
// what a poison, a disease, a trap, a madness, a campaign's own rule or a story text says beside its effects
const told = v => typeof v === "string" && v.trim() && v.length <= 300;
const taking = ok => (v, strict, key) => { if (ok(v)) return v; if (strict) throw new TypeError("Invalid " + key); return undefined; };
const HAZARD = { type: taking(told), starts: taking(told), lasts: taking(told), detect: taking(told), disarm: taking(told), cost: F.item.cost, save: F.spell.save, dc: taking(v => Number.isInteger(v) ? v >= 1 && v <= 40 : told(v)), page: F.item.page };
const only = (...keys) => Object.freeze({ fields: Object.freeze({ ...Object.fromEntries(keys.map(k => [k, HAZARD[k]])), effects: asIs, page: HAZARD.page }), required: [] });
const EFFECTS = { effects: asIs }; // read by content-effects.js
const NOTES = ["poison", "disease", "trap", "madness", "mechanic", "lore"];
const KINDS = Object.freeze({
  // an item may have the fields of a magic item too, so nobody has to know which of the two lists a thing belongs in
  item: Object.freeze({ fields: Object.freeze({ ...F["magic-item"], ...F.item, charges, ...EFFECTS }), required: [] }),
  spell: Object.freeze({ fields: F.spell, required: ["level"] }),
  weapon: Object.freeze({ fields: F.weapon, required: ["category", "weaponKind", "damage", "damageType"] }),
  armor: Object.freeze({ fields: F.armor, required: ["category", "baseAc"] }),
  "magic-item": Object.freeze({ fields: Object.freeze({ ...F["magic-item"], charges, ...EFFECTS }), required: [] }),
  feat: Object.freeze({ fields: Object.freeze({ ...F.feat, ...EFFECTS }), required: [] }),
  background: Object.freeze({ fields: F.background, required: ["skills"] }),
  race: Object.freeze({ fields: F.race, required: [] }),
  ability: Object.freeze({ fields: Object.freeze({ ...F.ability, ...EFFECTS }), required: [] }),
  // a path of one of the game's own classes. The rules catalog lists it as a "class" with subclassOf
  subclass: Object.freeze({ fields: Object.freeze({ subclassOf: F.class.subclassOf, featuresByLevel: features }), required: ["subclassOf", "featuresByLevel"] }),
  // a whole class with its own paths: homebrew-class.js reads it, field by field
  class: Object.freeze({ fields: Object.freeze(Object.fromEntries(HomebrewClass.FIELDS.map(k => [k, asIs]))), required: [] }),
  effect: Object.freeze({ fields: EFFECT, required: ["operations"] }),
  // a label for a creature, or what the game does because of it, from a fixed list
  condition: Object.freeze({ fields: Object.freeze({ does: (v, strict, key) => { if (Array.isArray(v) && v.length <= 40 && v.every(x => typeof x === "string" && Object.hasOwn(DOES, x))) return [...new Set(v)]; if (strict) throw new TypeError("Invalid " + key); return undefined; } }), required: [] }),
  npc: Object.freeze({ fields: Object.freeze({}), required: [] }), // somebody with a name of their own: read whole by npc.js
  monster: Object.freeze({ fields: Object.freeze({}), required: [] }), // read whole by monster-statblock.js (docs/monster-builder.md)
  poison: only("type", "cost", "save", "dc"), disease: only("starts", "lasts", "save", "dc"), trap: only("type", "starts", "detect", "disarm", "save", "dc"), madness: only("type", "lasts", "save", "dc"),
  // ruling: one for an improvised action, offered to every hero (improvised-actions.js)
  mechanic: Object.freeze({ fields: Object.freeze({ group: F.item.group, ruling: (v, strict, key) => { const r = record(v) ? ImprovisedActions.readAction({ ...v, name: "Ruling" }, { ...ImprovisedActions.DEFAULTS, autoSuccess: true }).action : null; if (r) return v; if (strict) throw new TypeError("Invalid " + key); return undefined; }, page: F.item.page, ...EFFECTS }), required: [] }), lore: Object.freeze({ fields: Object.freeze({ group: F.item.group, page: F.item.page }), required: [] }),
});
const HINTS = { weightLb: 'Write "weight", in pounds.', description: 'Write "text".', damageDice: 'Write "damage".', dc: 'Write "save", with the ability.' };
const EXPECTED = {
  ruling: 'a ruling with its roll and what a success does, such as {"kind":"check","skill":"Athletics","dc":15,"success":[{"do":"push","feet":5}]}',
  level: "a whole number from 0 (a cantrip) to 9", weight: "a number of pounds from 0 to 100000", cost: 'an amount and a coin, such as {"amount":5,"unit":"gp"} (cp, sp, ep, gp or pp)',
  damage: "dice such as 2d6 or 1d8+2", save: "str, dex, con, int, wis or cha", attack: "ranged or melee", components: 'a list such as ["V","S","M"]', charges: 'a whole number, or {"max":3,"recharge":"dawn"}',
  does: "a list of what the game can do, such as " + JSON.stringify(["attack-disadvantage", "speed-zero"]) + ". Any other effect belongs in the text",
  subclassOf: "one of the game's classes: " + CLASSES.join(", "), featuresByLevel: 'a list such as [{"level":3,"name":"Shadow Step","text":"..."}]',
  rarity: 'a list such as ["Uncommon"]', size: "small, medium or large", speed: "a whole number of feet from 0 to 120", darkvision: "a whole number of feet from 0 to 300", weaponKind: "melee or ranged",
  "weapon.category": "simple or martial", "armor.category": "light, medium, heavy or shield", baseAc: "a whole number from 0 to 30", dex: "full, max2 or none", "race.abilityBonus": 'abilities with whole numbers from -4 to 4, such as {"dex":2,"wis":1}',
  "feat.abilityBonus": 'abilities with whole numbers from 0 to 2, such as {"dex":1}', "feat.speedBonus": "a whole number of feet from -60 to 60",
  "item.speed": 'an amount and a unit, such as {"amount":4,"unit":"mph"}', contents: 'a list such as [{"id":"srd-5-1:item:rope","quantity":1}]', ...Object.fromEntries(["ritual", "concentration", "attunement", "consumable", "tool", "pack", "mountOrVehicle"].map(k => [k, "true or false"])),
};
const expected = (kind, k) => [kind + "." + k, k].map(x => Object.hasOwn(EXPECTED, x) && EXPECTED[x]).find(Boolean) || "a value the game knows for it";
const called = kind => (/^[aeiou]/.test(kind) && kind !== "armor" ? "an " : kind === "armor" ? "" : "a ") + kind.replace("-", " ");
// Fields that are kept and shown, and that no screen works out: whoever runs the table does.
const MANUAL = { background: ["tools"], "magic-item": ["charges", "effects"], item: ["charges", "effects"], feat: ["effects"], weapon: ["effects"], armor: ["effects"], ability: ["effects"], ...Object.fromEntries(NOTES.map(k => [k, Object.keys(KINDS[k].fields)])) };
const pointer = parts => parts.map(p => "/" + p.replace(/~/g, "~0").replace(/\//g, "~1")).join("");

// What the game calls a condition already: its own names, and the two it sets by itself.
const TAKEN = new Set([...Object.keys(Conditions.RULES), "concentrating", "concentration", "bloodied", "dead", "down", "hidden"]);
const taken = id => TAKEN.has(id) || /^exhaustion(-|$)/.test(id);
function check(kind, { id, name, data }) {
  if (kind === "monster") return Statblock.validate({ name, data });
  if (kind === "npc") return Npc.check({ name, data });
  const { fields, required } = KINDS[kind], out = [];
  const say = (severity, code, path, message) => out.push({ severity, code, path, message });
  if (name.length > NAME) say("error", "TOO_LARGE", "/name", `The name has ${name.length} characters; ${NAME} is the most.`);
  for (const [k, v] of Object.entries(data)) {
    if (v === null) continue;
    const at = pointer(["data", k]);
    if (k === "text") { if (typeof v !== "string" || v.length > TEXT) say("error", "BAD_VALUE", at, `"text" must be text of at most ${TEXT} characters.`); continue; }
    if (["partOf", "replaces", "from"].includes(k)) continue; // (links between entries, and the file that says it)
    if (!Object.hasOwn(fields, k)) { say("warning", "UNKNOWN_FIELD", at, `The game does not use the field "${k.slice(0, 40)}" of ${called(kind)}. ${Object.hasOwn(HINTS, k) ? HINTS[k] : "It is kept as it is."}`); continue; }
    try { fields[k](v, true, k); }
    catch (e) {
      const inner = /^Invalid ([\w.-]+)$/.exec(e.message);
      say("error", "BAD_VALUE", pointer(["data", ...(inner ? inner[1].split(".") : [k])]), `"${k}" must be ${expected(kind, k)}.`);
      continue;
    }
    if (k === "damage") for (const [, count, sides] of v.matchAll(/(\d+)d(\d+)/g))
      if (!SIDES.includes(Number(sides)) || Number(count) < 1) { say("error", "BAD_VALUE", at, `There is no die for "${v}": use d${SIDES.join(", d")}.`); break; }
    if (k === "damageType" && !DAMAGE.includes(v)) say("warning", "UNKNOWN_VALUE", at, `"${v}" is not one of the damage types, so nothing resists it.`);
    if (kind === "spell" && k === "school" && !SCHOOLS.includes(v)) say("warning", "UNKNOWN_VALUE", at, `"${v}" is not one of the eight schools of magic.`);
    if (kind === "spell" && k === "classes") v.forEach((c, i) => { if (!CLASSES.includes(c)) say("warning", "UNKNOWN_VALUE", at + "/" + i, `"${c}" is not one of the game's twelve classes. The spell is offered to a homebrew class only if that is its id.`); });
  }
  for (const f of ContentEffects.check(data)) say("error", "BAD_VALUE", f.path, f.message);
  const each = (k, allowed, say2) => Array.isArray(data[k]) && data[k].forEach((v, i) => { if (!allowed.includes(v)) say("warning", "UNKNOWN_VALUE", `/data/${k}/${i}`, say2(v)); });
  if (kind === "weapon") each("properties", PROPERTIES, v => `"${v}" is not a weapon property the game knows, so it changes nothing.`);
  if (kind === "race") { each("skills", SKILLS, v => `"${v}" is not one of the skills, so nobody is trained in it.`); each("resistances", DAMAGE, v => `"${v}" is not one of the damage types, so nothing is resisted.`); }
  if (kind === "subclass" && !out.some(f => f.severity === "error") && data.subclassOf && data.featuresByLevel) {
    const c = Classes.getClass(data.subclassOf), first = c.subclassLevels[0], seen = new Set();
    data.featuresByLevel.forEach((f, i) => {
      const at = `/data/featuresByLevel/${i}`, same = f.level + " " + String(f.name).toLowerCase();
      if (!Number.isInteger(f.level) || !f.name) say("error", "FIELD_MISSING", at, "A feature needs its level and its name.");
      else if (f.level < first) say("error", "BAD_VALUE", at + "/level", `A ${data.subclassOf} chooses a path at level ${first}, so nothing can come at level ${f.level}.`);
      else if (seen.has(same)) say("error", "BAD_VALUE", at + "/name", `"${f.name}" is there twice at level ${f.level}.`);
      else if (!c.subclassLevels.includes(f.level)) say("warning", "UNUSUAL_LEVEL", at + "/level", `Other ${data.subclassOf} paths give features at levels ${c.subclassLevels.join(", ")}, not at ${f.level}. It is given all the same.`);
      seen.add(same);
    });
    if (!data.featuresByLevel.some(f => f.level === first)) say("error", "BAD_VALUE", "/data/featuresByLevel", `There is nothing at level ${first}, when a ${data.subclassOf} chooses this path.`);
  }
  if (kind === "class") {
    if (data.subclassOf !== undefined && data.subclassOf !== null) say("error", "BAD_VALUE", "/data/subclassOf", 'A path of a class the game has is an entry of the kind "subclass". The paths of a new class go in its "paths".');
    HomebrewClass.read(data, (at, words) => say("error", / is missing\.$/.test(words) ? "FIELD_MISSING" : "BAD_VALUE", "/data" + at, words));
  }
  if (kind === "effect" && data.operations) {
    // which operation it is, when one of them is the trouble
    const wrong = (Array.isArray(data.operations) ? data.operations : []).findIndex(o => { try { effectOf("x", "x", { operations: [o], resource: o && o.kind === "bonus-die" ? { max: 1, recovery: "never" } : null }); return false; } catch { return true; } });
    if (name.length > 60) say("error", "TOO_LARGE", "/name", `The name of an effect has at most 60 characters; this has ${name.length}.`);
    else try { const off = Live.notLive(effectOf("x", name, data)); if (off) say("warning", "MANUAL", "/data/operations", off + " The effect is listed, and cannot be put on a creature."); }
    catch (e) { say("error", "BAD_VALUE", wrong < 0 ? "/data" : "/data/operations/" + wrong, "This is not an effect the game can read: " + e.message + "."); }
  }
  if (kind === "background") {
    // the hero builder offers only a background it can carry out: two skills, and two tools or languages to choose
    if (Array.isArray(data.skills) && (new Set(data.skills).size !== 2 || data.skills.some(s => !SKILLS.includes(s)))) say("error", "BAD_VALUE", "/data/skills", `A background gives two different skills, from: ${SKILLS.join(", ")}.`);
    const n = k => Number.isInteger(data[k]) ? data[k] : null, t = n("toolChoices"), l = n("languageChoices");
    if (t !== null && l !== null && t + l !== 2) say("error", "BAD_VALUE", "/data/languageChoices", "toolChoices and languageChoices must add up to two.");
    if (data.tools !== undefined && data.tools !== null) say("warning", "MANUAL", "/data/tools", "The hero builder lets the player choose tools. The ones named here are shown, not given.");
  }
  if (kind === "condition") {
    if (name.length > 40) say("error", "TOO_LARGE", "/name", `The name of a condition has at most 40 characters; this has ${name.length}.`);
    if (taken(slug(name))) say("error", "RESERVED_ID", "/name", `The game has a condition called "${name.slice(0, 40)}" already. Give yours a name of its own.`);
    else if (taken(id)) say("error", "RESERVED_ID", "/id", `"${id}" is the id of a condition of the game. Give yours another id.`);
    if (!data.does || Array.isArray(data.does) && !data.does.length) say("warning", "MANUAL", "/data/does", "It says nothing the game can do, so it is a label: whoever runs the table goes by its text.");
  }
  for (const k of required) if (data[k] === undefined || data[k] === null) say("error", "FIELD_MISSING", "/data/" + k, `"${k}" is missing.`);
  if (typeof data.text !== "string" || !data.text.trim()) say("warning", "TEXT_MISSING", "/data/text", "There is no description, so players see only the numbers.");
  return out;
}

// The entries an entry cannot do without: [{ ref, path }]. Only asked of an entry that passed its check.
const refsOf = (kind, data) => [...entriesOf(kind, data), ...ContentEffects.links(data).map(({ ref, path }) => ({ ref, path }))];
const entriesOf = (kind, data) => kind === "item" && data.contents ? data.contents.map((c, i) => ({ ref: c.id, path: `/data/contents/${i}/id` }))
  : kind === "npc" ? Npc.references({ data }).map(({ ref, path }) => ({ ref, path }))
  : kind === "class" ? [...(data.gear || []).map((g, i) => ({ ref: g.id, path: `/data/gear/${i}/id` })), ...((data.casting && data.casting.spells) || []).map((ref, i) => ({ ref, path: `/data/casting/spells/${i}` }))] : [];

// The same for the database, which keeps them as links between entries. What the app's own rules hold is not in there: those are left out.
const CORE = Rulesets.list().map(r => r.coreNamespace + ":");
const RELATION = { item: "contains", class: "offers", npc: "stat-block" };
const linked = kind => e => [...entriesOf(kind, e.data).map(r => ({ ...r, relation: RELATION[kind] })), ...ContentEffects.links(e.data)].filter(r => !CORE.some(c => r.ref.startsWith(c)));
const references = Object.freeze(Object.fromEntries(Object.keys(KINDS).map(k => [k, linked(k)])));
// An installed entry as the rules catalog lists it, or null for a kind it does not have here. What the game does not work out is
// listed in `manual`, in words, so that somebody at the table can.
function optionOf({ kind, id, name, dmOnly, data }) {
  if (!Object.hasOwn(KINDS, kind) || ["effect", "monster", "npc", "condition"].includes(kind)) return null; // these are in no rules list (presetOf, creatureOf, personOf, conditionOf)
  const out = { kind, id, name: name.replace(/[<>]/g, "").trim().slice(0, NAME) || id, text: typeof data.text === "string" ? data.text : "" };
  if (dmOnly) out.dmOnly = true;
  for (const [k, read] of Object.entries(KINDS[kind].fields)) { if (data[k] == null) continue; const v = read(data[k], false, k); if (v !== undefined) out[k] = v; }
  const words = (v, k) => k === "effects" ? Fields.show("ability", k, v).replace(/\n/g, "; ") : k === "charges" ? [typeof v === "number" ? v : v.max ?? v.roll, v.recharge && "back at " + v.recharge].filter(x => x !== undefined && x !== "").join(", ") : typeof v === "string" ? v : typeof v === "number" || typeof v === "boolean" ? String(v) : Array.isArray(v) && v.every(x => ["string", "number"].includes(typeof x)) ? v.join(", ") : JSON.stringify(v);
  // what holds by itself the sheet carries out (item-effects.js); only the rest is named
  const byHand = Array.isArray(out.effects) && kind !== "ability" && !NOTES.includes(kind) ? ItemEffects.read({ ...out, id }, { level: 20, weapon: kind === "weapon", feat: kind === "feat" }).left : out.effects;
  if (out.effects && byHand) data = { ...data, effects: byHand.length ? byHand : null };
  const manual = Object.entries(data).filter(([k, v]) => v !== null && !["text", "partOf", "replaces", "from"].includes(k) && (!Object.hasOwn(KINDS[kind].fields, k) || (Object.hasOwn(MANUAL, kind) && MANUAL[kind].includes(k)))).slice(0, 20).map(([k, v]) => (k + ": " + words(v, k)).slice(0, 200));
  if (kind === "class") {
    const made = HomebrewClass.read(data); if (!made) return null;
    const told = (list, of = "") => list.filter(f => f.text).map(f => `${of}Level ${f.level}, ${f.name}. ${f.text}`);
    for (const k of HomebrewClass.FIELDS) delete out[k];
    Object.assign(out, made); manual.unshift("what its features do");
    out.text = [out.text, ...told(data.featuresByLevel), ...(data.paths || []).flatMap(p => told(p.featuresByLevel, p.name + ". "))].filter(Boolean).join("\n\n").slice(0, TEXT);
  }
  if (NOTES.includes(kind)) { out.kind = "ability"; for (const k of Object.keys(KINDS[kind].fields)) delete out[k]; } // the rules catalog lists them as rules to look up
  if (kind === "subclass") {
    manual.unshift("what its features do");
    out.kind = "class";
    out.text = [out.text, ...data.featuresByLevel.filter(f => f.text).map(f => `Level ${f.level}, ${f.name}. ${f.text}`)].filter(Boolean).join("\n\n").slice(0, TEXT);
  }
  if (manual.length) out.manual = manual;
  return out;
}
// An installed effect as the DM's list has it: the definition, with what it is in `hint`. Its id is its whole key where that fits.
function presetOf({ id, name, data }, key) {
  const d = effectOf(key.length <= 120 ? key : id, name, data);
  return { ...d, hint: [typeof data.text === "string" ? data.text.slice(0, 600) : "", Live.notLive(d)].filter(Boolean).join(" ") };
}
// An installed monster as the table plays it: its profile (engine/creature-profiles.js), its page, and what stays with the DM.
// The id is a digest of what it plays, so a creature on the map can keep it when the game takes another version.
function creatureOf({ name, data }) {
  const read = Statblock.check({ ...data, name }); if (!read.data) return null;
  const { profile: made, byHand } = Statblock.compile(read.data), { token, tokenNames, powersNote, note: _file, ...profile } = made; // these name files of a campaign
  const note = [read.data.form === "levels" ? "" : Statblock.markdown(read.data), byHand.length ? "## The DM's part\n\n" + byHand.map(x => "- " + x).join("\n") : ""].filter(Boolean).join("\n\n");
  profile.name = read.data.name;
  return { id: crypto.createHash("sha256").update(JSON.stringify([profile, note])).digest("hex").slice(0, 32), name: read.data.name, profile, note };
}
// An installed condition as a game keeps it: { name, text, does, dmOnly }. Also what a saved game says it is, read again: that may come from anywhere.
const conditionOf = ({ name, dmOnly, data }) => ({ name: String(name).replace(/\s+/g, " ").trim().slice(0, 40) || "Condition", text: typeof data.text === "string" ? data.text.slice(0, 4000) : "", does: KINDS.condition.fields.does((Array.isArray(data.does) ? data.does : []).filter(x => typeof x === "string" && Object.hasOwn(DOES, x)).slice(0, 40), false), ...(dmOnly ? { dmOnly: true } : {}) });
const validators = Object.freeze(Object.fromEntries(Object.keys(KINDS).map(k => [k, entry => check(k, entry)])));
module.exports = { KINDS: Object.freeze(Object.keys(KINDS)), validators, refsOf, references, optionOf, presetOf, creatureOf, conditionOf, personOf: Npc.personOf, fieldsOf: kind => kind === "npc" ? Fields.of(kind).map(f => f.key).filter(k => k !== "text") : Object.keys(KINDS[kind].fields) };
