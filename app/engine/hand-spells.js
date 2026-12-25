// Diabolic VTT - the magic of a hero whose sheet is filled in by hand (no build record): its spells are read from the
// attack rows and from the free text of the sheet, its spell slots from that text ("Spell slots: four level 1, three level 2")
// or, when the text does not say, from its class and level. Pure: no I/O, no clock, no randomness.
"use strict";
const HeroSpells = require("./hero-spells.js");
const BuildSheet = require("./build-sheet.js");
const { CLASSES } = require("./character-build.js");
const Play = require("./encounter-play.js");

const WORDS = Object.freeze({ one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9 });
const COUNT = "(\\d|one|two|three|four|five|six|seven|eight|nine)";
const num = t => (t === undefined ? 0 : Object.hasOwn(WORDS, t) ? WORDS[t] : Number(t));
// a spell that goes on after its casting: its row is used again without another slot, so it is left as the sheet has it
// Spells whose attack is a melee spell attack though the spell reaches far (a conjured weapon strikes beside its target):
// an enemy next to the caster does not spoil the roll as it does a shot.
const MELEE_SPELLS = new Set(["spiritual-weapon", "flame-blade", "vampiric-touch", "shocking-grasp", "inflict-wounds", "thorn-whip", "arcane-sword"]);
const meleeSpell = id => MELEE_SPELLS.has(String(id || ""));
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
  // every class the class line names, in the order it names them, each with the level read for it (encounter-play.js)
  const line = String(sheet.cls || "").replace(/\([^)]*\)/g, " ");
  return CLASSES.map(c => ({ c, at: new RegExp("\\b" + c + "\\b", "i").exec(line) })).filter(x => x.at).sort((a, b) => a.at.index - b.at.index)
    .map(x => ({ classId: x.c, level: Play.classLevel(sheet, x.c) || 1 }));
}
// the ability each class casts with; a class that is not here does not cast by itself
const CAST_ABIL = { bard: "cha", sorcerer: "cha", warlock: "cha", paladin: "cha", wizard: "int", cleric: "wis", druid: "wis", ranger: "wis" };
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
  // the ability the sheet chose, else that of the first class in the class line that casts ("Fighter 2 / Wizard 3": Intelligence)
  const caster = classesOf(sheet).map(c => c.classId).find(id => CAST_ABIL[id]);
  const abil = sheet.spellAbil || CAST_ABIL[caster] || "wis";
  return HeroSpells.modifier(Number((sheet.abil || {})[abil]) || 10);
}

const plain = name => String(name || "").replace(/\s*\([^)]*\)\s*$/, "").trim().toLowerCase();
// A row named like a spell is that spell. A name that is also an everyday word or a thing a hero holds ("Shield", "Light")
// is the spell only when the row says so ("Shield (spell)") or the sheet's spells text names it.
const EVERYDAY = new Set(["shield", "light", "aid", "heal", "fly", "wish", "knock", "web", "sleep", "slow", "haste", "bane", "bless", "harm", "jump", "fear", "maze", "blur", "message", "guidance", "resistance", "command", "darkness", "silence", "mending", "identify", "sanctuary"]);
const spellOfRow = (row, catalogs, sheet) => {
  const name = plain(row && row.name), def = (catalogs.spells || []).find(s => s.name.toLowerCase() === name) || null;
  if (!def || !EVERYDAY.has(name) || /\(spell\)/i.test(String(row.name))) return def;
  return sheet && inText(sheet, def) ? def : null;
};
// the spells text names this spell as an item of a list: a whole name between the marks that part a list ("Fire bolt and
// shield", "Level 1 (4 slots): Bless, Cure Wounds"), never a word of a sentence ("Heal the sick", "Wish I could Fly")
const listRe = def => new RegExp("(?<=^|[,;:.\\n(•*]|\\band|\\bor|[–—-])[ \\t]*" + def.name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/['’]/g, "['’]?").replace(/ /g, "[ \\t]+") + "(?=[ \\t]*(?:$|[,;.\\n(:)–—+]|-[ \\t]|x[ \\t]*\\d|\\d|and\\b|or\\b))", "gim");
const inText = (sheet, def) => listRe(def).test(String((sheet && sheet.spells) || ""));
const textOf = def => [].concat((def && def.description) || []).join(" ");
const rowOfText = (sheet, def) => (sheet.attacks || []).find(r => r && plain(r.name) === def.name.toLowerCase()) || null;
const heals = def => !!(HeroSpells.diceOf(def, 0) || {}).heal;
// a row that heals: marked so, or named after a healing spell. It is never a swing at a monster.
const healRow = (row, catalogs, sheet) => /\(heals?\b[^)]*\)/i.test(String((row && row.name) || "")) || (!!spellOfRow(row, catalogs, sheet) && heals(spellOfRow(row, catalogs, sheet)));
// a row that is a spell thrown at a creature: its casting is what the catalog says (range, time, slot)
function combatSpell(row, catalogs, sheet) {
  const def = spellOfRow(row, catalogs, sheet);
  if (!def || PERSISTS.has(def.id) || heals(def)) return null;
  const text = textOf(def);
  return def.id === "magic-missile" || /(ranged|melee) spell attack/i.test(text) || /saving throw/i.test(text) ? def : null;
}
// Every spell of the rulebook list the sheet names: in its spells text or as an attack row. A longer name is read before a
// shorter one inside it ("Shield of Faith" is not also "Shield", "Mass Cure Wounds" not also "Cure Wounds"). The words that
// tell the slots are not spell names.
function listed(sheet, catalogs) {
  let text = String((sheet && sheet.spells) || ""); // every line is read whole: words about slots hide no spell beside them
  const out = new Set();
  for (const def of [...(catalogs.spells || [])].sort((a, b) => b.name.length - a.name.length)) {
    const re = listRe(def);
    if (re.test(text)) { out.add(def.id); text = text.replace(listRe(def), m => "\u0001".repeat(m.length)); }
    // a row named like a spell with more than an everyday word for a name is that spell too
    else { const row = rowOfText(sheet, def); if (row && spellOfRow(row, catalogs, sheet)) out.add(def.id); }
  }
  return (catalogs.spells || []).filter(def => out.has(def.id));
}
// What the sheet itself says about a spell it names: the words in brackets or after a colon or dash right behind the name
// ("Bless (three friends add 1d4)"), or "".
function ownWords(sheet, def) {
  const name = def.name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const m = new RegExp("(?<![\\w'’])" + name + "[ \\t]*(?:\\(([^)\\n]{3,160})\\)|[:–—-][ \\t]*([^.;\\n]{3,160}))", "i").exec(String((sheet && sheet.spells) || ""));
  return m ? (m[1] || m[2]).trim() : "";
}
// what the sheet knows for a friend: the healing spells and Spare the Dying, named in a row or in the text
function helpers(sheet, catalogs) {
  // the healing spells among those the sheet names as its spells (listed above: "Heal the sick" names none)
  return listed(sheet, catalogs).filter(def => def.id === "spare-the-dying" || heals(def));
}
// A healer whose spells of level 1 or more give 2 + the slot's level more (a Life cleric's Disciple of Life), as a hand-filled
// sheet tells it: in its class line or its features text.
const disciple = sheet => !!sheet && !sheet.build && (/\bdisciple of life\b/i.test(String(sheet.features ?? "")) || require("./hero-options.js").subclassWord(sheet, "life", ["cleric", "domain"]));
// the healing roll of a spell cast with a slot of this level: the row's own numbers, else the spell's with the hero's ability.
// The healer's bonus above follows the slot that is spent: a row typed with it for the spell's own level ("1d8+7": 4 and 2 + 1)
// gets one more for each level above; a row or a spell without it gets all of it.
function healDice(sheet, def, level) {
  const mod = castMod(sheet), d = HeroSpells.diceOf(def, mod), row = rowOfText(sheet, def);
  const own = row && /^\s*(\d+d\d+)\s*(?:([+-])\s*(\d+))?/.exec(String(row.dmg || ""));
  const plus = own ? (own[3] ? Number(own[2] + own[3]) : 0) : d.plus || 0, steps = Math.max(0, level - def.level);
  const more = !disciple(sheet) || def.level === 0 ? 0 : !own || plus === mod ? 2 + level : steps;
  return HeroSpells.scaled({ ...d, ...(own ? { dice: own[1] } : {}), plus: plus + more }, level - def.level);
}

// How the damage of a spell row is rolled when it is cast with a slot of this level by a hero of this level:
// { times, expr, each }. times: how many separate hits (rays, beams) each with its own attack roll; each: the dice of one;
// expr: the dice of all of them together (the darts of Magic Missile, which never miss, are rolled so).
// The row's own dice are kept; they grow only where the rules say so and the row has not grown them already: a dart or a ray
// more for each slot level above the spell's own, the beams of Eldritch Blast, the dice a higher slot adds. The dice of a
// cantrip are worked out from the hero's whole level (5, 11 and 17 add one), also when the row holds another level's. A row that already holds all the darts or rays ("3d4+3") is read as that many.
function castRoll(expr, def, slot, heroLevel) {
  const text = String(expr || "").replace(/\s/g, ""), m = /^(\d+)d(\d+)(?:([+-])(\d+))?$/.exec(text), plain = { times: 1, expr: text, each: text };
  const d = def && HeroSpells.diceOf(def, 0), cat = d && /^(\d+)d(\d+)$/.exec(d.dice);
  if (!m || !def) return plain;
  const steps = Math.max(0, (Number(slot) || 0) - def.level), level = Number(heroLevel) || 1, tier = level >= 17 ? 4 : level >= 11 ? 3 : level >= 5 ? 2 : 1;
  const write = (n, plus) => n + "d" + m[2] + (plus ? (plus > 0 ? "+" : "") + plus : "");
  let n = Number(m[1]), plus = m[4] ? Number(m[3] + m[4]) : 0;
  const same = !!cat && cat[2] === m[2], base = same ? Number(cat[1]) : n;
  const times = d && d.per ? d.per[1] + steps : def.id === "eldritch-blast" ? tier : 1;
  if (times > 1 || (d && d.per)) {
    // the row holds every dart, ray or beam at once: one of them is that share
    const k = same && n > base && n % base === 0 ? n / base : 1;
    if (k > 1) { n = base; plus = Math.trunc(plus / k); }
    return { times, each: write(n, plus), expr: write(n * times, plus * times) };
  }
  if (same) {
    const up = d.upcast && /^(\d+)d(\d+)$/.exec(d.upcast), grows = def.level === 0 && /5th level/i.test([].concat(def.description || [], def.higherLevels || []).join(" "));
    const want = def.level === 0 ? (grows ? base * tier : base) : up && up[2] === m[2] ? base + steps * Number(up[1]) : base;
    // a cantrip's dice are the hero's whole level's, whatever level the row was written at; a slot only ever adds
    if (def.level === 0 && grows ? [1, 2, 3, 4].some(t => n === base * t) : n < want) n = want;
  }
  return { times: 1, expr: write(n, plus), each: write(n, plus) };
}

module.exports = Object.freeze({ meleeSpell, slotsFromText, slotsOf, castMod, spellOfRow, healRow, combatSpell, listed, ownWords, rowOfText, helpers, healDice, castRoll });
