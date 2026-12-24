"use strict";
// Diabolic VTT - what an absorbed Essence does for its hero in play. A campaign's Essence note gives each type a `Buff:`
// line (words for the card) and may give it a `Power:` line beside it: one JSON object, which the table applies by itself.
// Pure: no I/O, no dice. A type without a `Power:` line (or with one that cannot be read) keeps its words and does nothing.
//
//   Power: {"advantage":{"checks":["Intimidation"]}}
//
// What a power may hold (every part optional, at least one needed):
//   advantage   { checks: [...], saves: [...], deathSaves: true }
//               checks: skills ("Sleight of Hand") or abilities ("str": every check of that ability, its skills too)
//               saves:  conditions ("frightened"): saving throws against getting that condition
//   resist      damage types the hero takes half of            immune   conditions the hero cannot get
//   proficient  skills the hero becomes proficient in (written on its sheet while it has the power)
//   damage      { dice, type }: added to every attack of the hero that hits
//   critDice    how many more of the attack's own damage die a critical hit rolls (1 to 4)
//   button      one thing the hero's player chooses to do, on the hero's own moves. per: "day" (back after a long rest).
//       { kind: "reroll" }                          the next attack roll that misses is rolled once more
//       { kind: "spell", spell: "fear" }            casts that spell (the table's own outcome for it)
//       { kind: "stabilize", feet: 30 }             a dying hero within reach stops dying (a reaction)
//       { kind: "condition", cond, rounds, feet }   an enemy within reach has the condition for that many rounds
//       { kind: "damage", dice, type }              added to the next attack that hits
//       { kind: "regen", dice, rounds }             health back at the start of each of the hero's turns (a bonus action)
//       { kind: "learn", maxLevel: 1 }              the player picks one spell of that level or lower, once
//     label and hint (optional): the button's own words.
const FIELD = "Power";
const ABIL = ["str", "dex", "con", "int", "wis", "cha"];
const ABIL_NAMES = { str: "Strength", dex: "Dexterity", con: "Constitution", int: "Intelligence", wis: "Wisdom", cha: "Charisma" };
const SKILLS = { Acrobatics: "dex", "Animal Handling": "wis", Arcana: "int", Athletics: "str", Deception: "cha", History: "int", Insight: "wis", Intimidation: "cha", Investigation: "int",
  Medicine: "wis", Nature: "int", Perception: "wis", Performance: "cha", Persuasion: "cha", Religion: "int", "Sleight of Hand": "dex", Stealth: "dex", Survival: "wis" };
const CONDS = ["blinded", "charmed", "deafened", "frightened", "grappled", "incapacitated", "paralyzed", "poisoned", "prone", "restrained", "stunned"];
const TYPES = ["acid", "bludgeoning", "cold", "fire", "force", "lightning", "necrotic", "piercing", "poison", "psychic", "radiant", "slashing", "thunder"];
const KINDS = ["reroll", "spell", "stabilize", "condition", "damage", "regen", "learn"];
const DICE = /^[1-9]\d?d(4|6|8|10|12)$/;
const isObj = v => !!v && typeof v === "object" && !Array.isArray(v);
const words = (v, max) => (typeof v === "string" ? v.replace(/[\u0000-\u001f<>]/g, " ").replace(/\s+/g, " ").trim().slice(0, max) : "");
const skillNamed = v => Object.keys(SKILLS).find(k => k.toLowerCase() === String(v).trim().toLowerCase()) || null;
const bad = m => { throw new Error(m); };
// a list of known words, each once; anything else is an error in words
function listOf(v, what, pick) {
  if (v === undefined) return [];
  if (!Array.isArray(v) || !v.length || v.length > 12) bad(what + " must be a list of 1 to 12");
  return [...new Set(v.map(x => { const got = typeof x === "string" ? pick(x) : null; if (!got) bad(what + ": " + JSON.stringify(x) + " is not known"); return got; }))];
}
const lower = list => x => (list.includes(x.trim().toLowerCase()) ? x.trim().toLowerCase() : null);
const int = (v, min, max, what) => { if (!Number.isInteger(v) || v < min || v > max) bad(what + " must be a whole number from " + min + " to " + max); return v; };
function diceOf(o, what) {
  if (!isObj(o) || typeof o.dice !== "string" || !DICE.test(o.dice)) bad(what + " needs dice such as \"1d4\"");
  if (!TYPES.includes(o.type)) bad(what + " needs a damage type");
  return { dice: o.dice, type: o.type };
}

function button(b) {
  if (!isObj(b) || !KINDS.includes(b.kind)) bad("button.kind must be one of " + KINDS.join(", "));
  if (b.per !== undefined && b.per !== "day") bad("button.per can only be \"day\"");
  const out = { kind: b.kind, ...(b.kind === "learn" ? {} : { per: "day" }) };
  if (b.kind === "spell") { if (typeof b.spell !== "string" || !/^[a-z][a-z0-9-]{1,59}$/.test(b.spell)) bad("button.spell must be a spell's id, such as \"fear\""); out.spell = b.spell; }
  if (b.kind === "stabilize") out.feet = int(b.feet ?? 30, 5, 120, "button.feet");
  if (b.kind === "condition") { if (!CONDS.includes(b.cond)) bad("button.cond is not a known condition"); out.cond = b.cond; out.rounds = int(b.rounds ?? 10, 1, 100, "button.rounds"); out.feet = int(b.feet ?? 30, 5, 120, "button.feet"); }
  if (b.kind === "damage") Object.assign(out, diceOf(b, "button"));
  if (b.kind === "regen") { if (typeof b.dice !== "string" || !DICE.test(b.dice)) bad("button needs dice such as \"1d4\""); out.dice = b.dice; out.rounds = int(b.rounds ?? 10, 1, 100, "button.rounds"); }
  if (b.kind === "learn") out.maxLevel = int(b.maxLevel ?? 1, 0, 9, "button.maxLevel");
  if (words(b.label, 40)) out.label = words(b.label, 40);
  if (words(b.hint, 80)) out.hint = words(b.hint, 80);
  return out;
}
// The power as the table uses it, or an Error in words for the campaign's author.
function normalize(raw) {
  if (!isObj(raw)) bad("a power is one JSON object");
  const known = ["advantage", "resist", "immune", "proficient", "damage", "critDice", "button"];
  for (const k of Object.keys(raw)) if (!known.includes(k)) bad("\"" + k + "\" is not a part of a power");
  const out = {};
  if (raw.advantage !== undefined) {
    const a = raw.advantage; if (!isObj(a)) bad("advantage must be an object");
    for (const k of Object.keys(a)) if (!["checks", "saves", "deathSaves"].includes(k)) bad("advantage." + k + " is not known");
    const checks = listOf(a.checks, "advantage.checks", x => skillNamed(x) || lower(ABIL)(x)), saves = listOf(a.saves, "advantage.saves", lower(CONDS));
    if (a.deathSaves !== undefined && a.deathSaves !== true) bad("advantage.deathSaves can only be true");
    if (!checks.length && !saves.length && !a.deathSaves) bad("advantage names no roll");
    out.advantage = { ...(checks.length ? { checks } : {}), ...(saves.length ? { saves } : {}), ...(a.deathSaves ? { deathSaves: true } : {}) };
  }
  const resist = listOf(raw.resist, "resist", lower(TYPES)), immune = listOf(raw.immune, "immune", lower(CONDS)), proficient = listOf(raw.proficient, "proficient", skillNamed);
  if (resist.length) out.resist = resist;
  if (immune.length) out.immune = immune;
  if (proficient.length) out.proficient = proficient;
  if (raw.damage !== undefined) out.damage = diceOf(raw.damage, "damage");
  if (raw.critDice !== undefined) out.critDice = int(raw.critDice, 1, 4, "critDice");
  if (raw.button !== undefined) out.button = button(raw.button);
  if (!Object.keys(out).length) bad("the power gives nothing");
  return Object.freeze(out);
}
// The `Power:` line of a note (JSON, in a code span or not), or an object. Answers { power } or { error }; {} for no line.
function read(value) {
  if (value === undefined || value === null || value === "") return {};
  let raw = value;
  if (typeof value === "string") {
    const text = value.trim().replace(/^`+|`+$/g, "").trim();
    if (!text) return {};
    try { raw = JSON.parse(text); } catch { return { error: "it is not JSON" }; }
  }
  try { return { power: normalize(raw) }; } catch (e) { return { error: e.message }; }
}
const parse = value => read(value).power || null;

// What the hero has all the time, as one of the table's lasting helps (engine/play-powers.js boons), or null. name: the Essence.
function boon(name, power) {
  const p = power || {}, a = p.advantage || {};
  const out = { ...(a.checks ? { checkAdvOn: a.checks } : {}), ...(a.saves ? { saveAdvCond: a.saves } : {}), ...(a.deathSaves ? { deathAdv: true } : {}), ...(p.resist ? { resist: p.resist } : {}),
    ...(p.immune ? { immune: p.immune } : {}), ...(p.damage ? { strike: p.damage } : {}), ...(p.critDice ? { critDice: p.critDice } : {}) };
  return Object.keys(out).length ? { name, lasting: true, until: "always", ...out } : null;
}
// Whether these lasting helps give advantage on a check of this ability and skill.
function checkAdv(boons, ability, skill) {
  const own = skill && SKILLS[skill];
  return (boons || []).some(b => (b.checkAdvOn || []).some(x => (skill && x === skill) || (ability && x === ability) || (!ability && own && x === own)));
}
// The skill a roll's label names ("Mira: Sleight of Hand check"), or null.
function skillIn(label) {
  const text = String(label || "").toLowerCase();
  return Object.keys(SKILLS).sort((a, b) => b.length - a.length).find(k => text.includes(k.toLowerCase())) || null;
}

const short = name => String(name || "").replace(/^Essence of /i, "");
const key = name => "essence:" + String(name || "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60);
const spellName = id => String(id).split("-").filter(Boolean).map(w => w[0].toUpperCase() + w.slice(1)).join(" ");
// The button of a power as the hero's card shows it: { key, kind, label, hint, cost, ... } or null. cost: what it takes of a
// turn in a fight. A "learn" button is not a move: the player picks its spell on the Essence card.
function buttonOf(name, power) {
  const b = power && power.button;
  if (!b) return null;
  const of = short(name), made = {
    reroll: { label: "Roll my next miss again", hint: "Your next attack that misses is rolled once more", cost: "free" },
    spell: { label: "Cast " + spellName(b.spell || ""), hint: "A spell from your Essence", cost: "action" },
    stabilize: { label: "Keep them from slipping away", hint: `A dying hero within ${b.feet} feet is safe for now`, cost: "reaction" },
    condition: { label: `Make it ${b.cond}`, hint: `It is ${b.cond} for ${time(b.rounds)}`, cost: "action" },
    damage: { label: `Add ${b.dice} ${b.type} to my next hit`, hint: "Your next attack that hits does more damage", cost: "free" },
    regen: { label: "Mend every turn", hint: `${b.dice} health back at the start of each turn for ${time(b.rounds)}`, cost: "bonus" },
    learn: { label: "Learn a spell", hint: b.maxLevel > 0 ? `One spell of level ${b.maxLevel} or lower` : "One cantrip", cost: "free" }
  }[b.kind];
  return { ...b, key: key(name), source: String(name || ""), ...(b.kind === "spell" ? { name: spellName(b.spell) } : {}), label: (of ? of + ": " : "") + (b.label || made.label), hint: b.hint || made.hint, cost: made.cost };
}
const time = rounds => (rounds === 10 ? "1 minute" : rounds + (rounds === 1 ? " round" : " rounds"));
const join = list => (list.length < 2 ? list.join("") : list.slice(0, -1).join(", ") + " and " + list[list.length - 1]);
// The power in plain words for the hero's player: what is applied by itself, and what the button does.
function describe(name, power) {
  const p = power || {}, a = p.advantage || {}, auto = [];
  if (a.checks) { const skills = a.checks.filter(x => !ABIL.includes(x)); auto.push("Advantage on " + join([...(skills.length ? [join(skills) + " checks"] : []), ...a.checks.filter(x => ABIL.includes(x)).map(x => "every " + ABIL_NAMES[x] + " check")]) + "."); }
  if (a.saves) auto.push("Advantage on saving throws against being " + join(a.saves) + ".");
  if (a.deathSaves) auto.push("Advantage on death saves.");
  if (p.resist) auto.push("Takes half " + join(p.resist) + " damage.");
  if (p.immune) auto.push("Cannot be " + join(p.immune) + ".");
  if (p.proficient) auto.push("Proficient in " + join(p.proficient) + " (on your sheet).");
  if (p.damage) auto.push(`Every attack that hits does ${p.damage.dice} more ${p.damage.type} damage.`);
  if (p.critDice) auto.push(`A critical hit rolls ${p.critDice} more of its damage ${p.critDice === 1 ? "die" : "dice"}.`);
  const b = buttonOf(name, p);
  return { auto, ...(b ? { button: { kind: b.kind, label: b.label, hint: b.hint, where: b.kind === "learn" ? "card" : b.kind === "stabilize" ? "friend" : b.kind === "condition" ? "foe" : b.kind === "spell" ? "moves" : "self" } } : {}) };
}

module.exports = Object.freeze({ FIELD, SKILLS, CONDS, TYPES, KINDS, normalize, read, parse, boon, checkAdv, skillIn, buttonOf, describe, key, short });
