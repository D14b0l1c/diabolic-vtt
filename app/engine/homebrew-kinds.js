"use strict";
// What the Workshop knows about each kind of homebrew it can check: the fields of an entry's `data`, and the entries it refers to. The
// fields are the rules catalog's own (rules-catalog.js), so what passes here is what the game already reads. Pure.
const RulesCatalog = require("./rules-catalog.js");
const Rulesets = require("./rulesets.js");

const F = RulesCatalog.FIELDS, TEXT = RulesCatalog.LIMITS.packText, NAME = RulesCatalog.LIMITS.name;
const SCHOOLS = ["abjuration", "conjuration", "divination", "enchantment", "evocation", "illusion", "necromancy", "transmutation"];
const DAMAGE = ["acid", "bludgeoning", "cold", "fire", "force", "lightning", "necrotic", "piercing", "poison", "psychic", "radiant", "slashing", "thunder"];
const CLASSES = ["barbarian", "bard", "cleric", "druid", "fighter", "monk", "paladin", "ranger", "rogue", "sorcerer", "warlock", "wizard"];
const SIDES = [4, 6, 8, 10, 12, 20, 100];

// A plain number of charges is the most the item holds.
const charges = (v, strict, key) => typeof v === "number" ? F["magic-item"].charges({ max: v }, strict, key) : F["magic-item"].charges(v, strict, key);
const KINDS = Object.freeze({
  // gear and magic items are one kind here; a pack may also say "magic-item", which is not read yet
  item: Object.freeze({ fields: Object.freeze({ ...F["magic-item"], ...F.item, charges }), required: [] }),
  spell: Object.freeze({ fields: F.spell, required: ["level"] }),
});
const HINTS = { weightLb: 'Write "weight", in pounds.', description: 'Write "text".', damageDice: 'Write "damage".', dc: 'Write "save", with the ability.' };
const EXPECTED = {
  level: "a whole number from 0 (a cantrip) to 9", weight: "a number of pounds from 0 to 100000", cost: 'an amount and a coin, such as {"amount":5,"unit":"gp"} (cp, sp, ep, gp or pp)',
  damage: "dice such as 2d6 or 1d8+2", save: "str, dex, con, int, wis or cha", attack: "ranged or melee", components: 'a list such as ["V","S","M"]', charges: 'a whole number, or {"max":3,"recharge":"dawn"}',
  contents: 'a list such as [{"id":"srd-5-1:item:rope","quantity":1}]', ...Object.fromEntries(["ritual", "concentration", "attunement", "consumable", "tool", "pack", "mountOrVehicle"].map(k => [k, "true or false"])),
};
const pointer = parts => parts.map(p => "/" + p.replace(/~/g, "~0").replace(/\//g, "~1")).join("");

function check(kind, { name, data }) {
  const { fields, required } = KINDS[kind], out = [];
  const say = (severity, code, path, message) => out.push({ severity, code, path, message });
  if (name.length > NAME) say("error", "TOO_LARGE", "/name", `The name has ${name.length} characters; ${NAME} is the most.`);
  for (const [k, v] of Object.entries(data)) {
    if (v === null) continue;
    const at = pointer(["data", k]);
    if (k === "text") { if (typeof v !== "string" || v.length > TEXT) say("error", "BAD_VALUE", at, `"text" must be text of at most ${TEXT} characters.`); continue; }
    if (!Object.hasOwn(fields, k)) { say("warning", "UNKNOWN_FIELD", at, `The game does not use the field "${k.slice(0, 40)}" of ${kind === "item" ? "an item" : "a " + kind}. ${Object.hasOwn(HINTS, k) ? HINTS[k] : "It is kept as it is."}`); continue; }
    try { fields[k](v, true, k); }
    catch (e) {
      const inner = /^Invalid ([\w.-]+)$/.exec(e.message);
      say("error", "BAD_VALUE", pointer(["data", ...(inner ? inner[1].split(".") : [k])]), `"${k}" must be ${Object.hasOwn(EXPECTED, k) ? EXPECTED[k] : "a value the game knows for it"}.`);
      continue;
    }
    if (k === "damage") for (const [, count, sides] of v.matchAll(/(\d+)d(\d+)/g))
      if (!SIDES.includes(Number(sides)) || Number(count) < 1) { say("error", "BAD_VALUE", at, `There is no die for "${v}": use d${SIDES.join(", d")}.`); break; }
    if (k === "damageType" && !DAMAGE.includes(v)) say("warning", "UNKNOWN_VALUE", at, `"${v}" is not one of the damage types, so nothing resists it.`);
    if (kind === "spell" && k === "school" && !SCHOOLS.includes(v)) say("warning", "UNKNOWN_VALUE", at, `"${v}" is not one of the eight schools of magic.`);
    if (kind === "spell" && k === "classes") v.forEach((c, i) => { if (!CLASSES.includes(c)) say("warning", "UNKNOWN_VALUE", at + "/" + i, `"${c}" is not a class the game has, so nobody is offered the spell for it.`); });
  }
  for (const k of required) if (data[k] === undefined || data[k] === null) say("error", "FIELD_MISSING", "/data/" + k, `"${k}" is missing.`);
  if (typeof data.text !== "string" || !data.text.trim()) say("warning", "TEXT_MISSING", "/data/text", "There is no description, so players see only the numbers.");
  return out;
}

// The entries an entry cannot do without: [{ ref, path }]. Only asked of an entry that passed its check.
const refsOf = (kind, data) => kind === "item" && data.contents ? data.contents.map((c, i) => ({ ref: c.id, path: `/data/contents/${i}/id` })) : [];

// The same for the database, which keeps them as links between entries. What the app's own rules hold is not in there: those are left out.
const CORE = Rulesets.list().map(r => r.coreNamespace + ":");
const references = Object.freeze({ item: e => refsOf("item", e.data).filter(r => !CORE.some(c => r.ref.startsWith(c))).map(r => ({ ...r, relation: "contains" })) });
// An installed entry as the rules catalog lists it, or null for a kind it does not have here. Fields the game does not use stay behind.
function optionOf({ kind, id, name, dmOnly, data }) {
  if (!Object.hasOwn(KINDS, kind)) return null;
  const out = { kind, id, name: name.replace(/[<>]/g, "").trim().slice(0, NAME) || id, text: typeof data.text === "string" ? data.text : "" };
  if (dmOnly) out.dmOnly = true;
  for (const [k, read] of Object.entries(KINDS[kind].fields)) { if (data[k] == null) continue; const v = read(data[k], false, k); if (v !== undefined) out[k] = v; }
  return out;
}
const validators = Object.freeze(Object.fromEntries(Object.keys(KINDS).map(k => [k, entry => check(k, entry)])));
module.exports = { KINDS: Object.freeze(Object.keys(KINDS)), validators, refsOf, references, optionOf, fieldsOf: kind => Object.keys(KINDS[kind].fields) };
