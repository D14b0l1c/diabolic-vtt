"use strict";
// Spell slots and spells of a hero, for the buttons under My hero and for the castSpell action.
//   casting      what a quick-made hero (no build record) keeps about its magic: { spells: [{ id, classId, prepared? }] }
//   buildOf      such a hero seen as a build record, so that the builder's own engine (derive-sheet.js, spellcasting-2014.js)
//                works out its slots, its limits and its save DC. Nothing of it is stored.
//   starter      a ready set of spells for a class and level, for a hero whose player has not chosen any
//   list / cast  the spells a hero can cast now with the slots it has left, and the casting of one
// A sheet without a build and without casting (every quick-made hero from before this existed) has none of it: derivedOf is null.
// The spell texts and lists are those of the SRD 5.1 (CC BY 4.0, see LICENSE-SRD.md). Pure: no I/O, no clock, no randomness.
const { deriveSheet } = require("./derive-sheet");
const { VERSION, RULESET, CLASSES, ABILITIES } = require("./character-build");
const BuildSheet = require("./build-sheet");
const Growth = require("./hero-growth");

const CASTERS = Object.freeze(["bard", "cleric", "druid", "paladin", "ranger", "sorcerer", "warlock", "wizard"]);
const isObj = v => !!v && typeof v === "object" && !Array.isArray(v);
const score = v => Math.min(30, Math.max(1, Math.round(Number(v)) || 10));
const modifier = n => Math.floor((n - 10) / 2);
const ordinal = n => n + (["th", "st", "nd", "rd"][n] || "th");

// Good first spells of each class, the most useful first: a beginner's hero is ready to play with these and can swap any of
// them. Every id is on that class's own SRD list (a test checks it). Levels above the ones named here are left to choose.
const STARTER = Object.freeze({
  bard: ["vicious-mockery", "mage-hand", "light", "minor-illusion", "healing-word", "cure-wounds", "thunderwave", "sleep", "faerie-fire", "hideous-laughter", "heroism",
    "shatter", "invisibility", "lesser-restoration", "hold-person", "hypnotic-pattern", "dispel-magic"],
  cleric: ["sacred-flame", "guidance", "light", "thaumaturgy", "spare-the-dying", "cure-wounds", "healing-word", "bless", "guiding-bolt", "shield-of-faith", "command", "inflict-wounds",
    "spiritual-weapon", "lesser-restoration", "aid", "hold-person", "spirit-guardians", "mass-healing-word", "revivify", "dispel-magic"],
  druid: ["produce-flame", "guidance", "druidcraft", "shillelagh", "cure-wounds", "healing-word", "entangle", "thunderwave", "faerie-fire", "goodberry", "speak-with-animals",
    "moonbeam", "lesser-restoration", "flaming-sphere", "pass-without-trace", "call-lightning", "dispel-magic", "conjure-animals"],
  paladin: ["cure-wounds", "bless", "shield-of-faith", "divine-favor", "command", "heroism", "aid", "lesser-restoration", "branding-smite", "dispel-magic", "revivify"],
  ranger: ["hunters-mark", "cure-wounds", "goodberry", "speak-with-animals", "fog-cloud", "pass-without-trace", "lesser-restoration", "spike-growth", "conjure-animals"],
  sorcerer: ["fire-bolt", "ray-of-frost", "light", "mage-hand", "shocking-grasp", "prestidigitation", "magic-missile", "shield", "burning-hands", "mage-armor", "sleep",
    "scorching-ray", "misty-step", "mirror-image", "fireball", "haste", "counterspell"],
  warlock: ["eldritch-blast", "chill-touch", "minor-illusion", "mage-hand", "hellish-rebuke", "charm-person", "protection-from-evil-and-good", "expeditious-retreat",
    "misty-step", "hold-person", "invisibility", "mirror-image", "counterspell", "hypnotic-pattern", "fly"],
  wizard: ["fire-bolt", "mage-hand", "light", "ray-of-frost", "prestidigitation", "magic-missile", "shield", "mage-armor", "sleep", "burning-hands", "detect-magic", "thunderwave", "feather-fall",
    "misty-step", "scorching-ray", "mirror-image", "invisibility", "fireball", "counterspell", "fly", "dispel-magic"],
});

const casterRows = sheet => (Array.isArray(sheet && sheet.classes) ? sheet.classes : []).filter(c => c && CASTERS.includes(c.classId) && Number.isInteger(c.level) && c.level >= 1);
const canCast = sheet => casterRows(sheet).length > 0;

// A quick-made hero as a build record: its classes and levels, its ability scores as they stand, no race bonuses.
// What the hero chose as it grew (sheet.growth, engine/hero-growth.js) goes in as the build parts of the same meaning: its
// subclasses, options, feats and what was added by hand. null: a sheet with neither casting nor growth, or without a class list.
function buildOf(sheet) {
  if (!isObj(sheet) || sheet.build || (!isObj(sheet.casting) && !isObj(sheet.growth))) return null;
  const rows = (Array.isArray(sheet.classes) ? sheet.classes : []).filter(c => c && CLASSES.includes(c.classId) && Number.isInteger(c.level) && c.level >= 1);
  const advancement = rows.flatMap(c => Array.from({ length: c.level }, () => ({ classId: c.classId }))).slice(0, 20);
  if (!advancement.length) return null;
  const abil = isObj(sheet.abil) ? sheet.abil : {}, over = {};
  const baseAbilities = Object.fromEntries(ABILITIES.map(k => { const n = score(abil[k]); if (n > 20) over["abilities." + k] = n; return [k, Math.min(20, n)]; }));
  const { spells: added, ...grown } = Growth.buildParts(sheet), own = isObj(sheet.casting) && Array.isArray(sheet.casting.spells) ? sheet.casting.spells : [];
  return { version: VERSION, ruleset: RULESET, race: { id: "quick-hero", custom: { name: "Hero" } }, baseAbilities, advancement, ...grown,
    spells: [...own, ...added], ...(Object.keys(over).length ? { overrides: over } : {}) };
}
// The derived sheet a hero's magic and counters are read from. A quick-made hero's numbers stay the ones on its sheet; its
// class features are kept here for the ones that run out (rages, second wind...), which the sheet counts like spell slots.
function derivedOf(sheet, catalogs) {
  if (isObj(sheet) && sheet.build) return deriveSheet(sheet.build, catalogs);
  const build = buildOf(sheet);
  return build ? deriveSheet(build, catalogs) : null;
}

// The picks still open for each class, filled from the starter list. A wizard writes its spellbook and prepares from it.
// spells: the picks already made, which are kept. At most two thirds of the levelled picks go to the lower spell levels, so a
// hero made at a higher level also starts with spells of its highest level.
function starter(sheet, catalogs, spells = []) {
  const catalog = new Map((Array.isArray(catalogs && catalogs.spells) ? catalogs.spells : []).map(s => [s.id, s]));
  const out = spells.map(s => ({ ...s })), derived = derivedOf({ ...sheet, build: undefined, casting: { spells: out } }, catalogs);
  if (!derived) return out;
  for (const [classId, c] of Object.entries(derived.spellcasting.classes)) {
    const mine = () => out.filter(s => s.classId === classId), level = s => (catalog.get(s.id) || {}).level || 0, has = id => mine().some(s => s.id === id);
    const wanted = (STARTER[classId] || []).map(id => catalog.get(id)).filter(s => s && s.level <= c.maxSpellLevel);
    for (const s of wanted) if (s.level === 0 && !has(s.id) && mine().filter(x => level(x) === 0).length < c.cantripsKnown) out.push({ id: s.id, classId });
    const leveled = () => mine().filter(s => level(s) > 0), book = c.mode === "spellbook", room = book ? c.spellbook : c.mode === "known" ? c.spellsKnown : c.prepared;
    const at = [...new Set(wanted.map(s => s.level))].filter(n => n > 0);
    // one spell of each level in turn, the lowest level first
    const queues = at.map(n => wanted.filter(s => s.level === n));
    while (leveled().length < room && queues.some(q => q.length)) for (const q of queues) {
      while (q.length && has(q[0].id)) q.shift();
      if (q.length && leveled().length < room) out.push({ id: q.shift().id, classId, ...(c.mode === "prepared" ? { prepared: true } : {}) });
    }
    if (book) for (const s of leveled()) if (!s.prepared && leveled().filter(x => x.prepared).length < c.prepared) s.prepared = true;
  }
  return out;
}

// What a client sent as casting, made safe: the same rules a build's spells are held to. auto: true asks for the starter
// spells (for the picks still open). Answers { casting, play }.
function clean(sheet, catalogs) {
  const raw = isObj(sheet.casting) ? sheet.casting : {}, of = spells => ({ ...sheet, build: undefined, casting: { spells } }), bare = spells => ({ ...of(spells), growth: undefined });
  let spells = [];
  const build = buildOf(bare(Array.isArray(raw.spells) ? raw.spells : [])); // the class spells alone: what was added by hand is kept in growth
  if (build) {
    try { spells = BuildSheet.cleanBuild(build).spells || []; } catch { spells = []; }
    if (raw.auto === true) spells = starter(of(spells), catalogs, spells);
  } else if (Array.isArray(raw.spells)) spells = raw.spells.filter(s => isObj(s) && typeof s.id === "string" && typeof s.classId === "string").slice(0, 400).map(s => ({ id: s.id.slice(0, 120), classId: s.classId.slice(0, 20), ...(s.prepared === true ? { prepared: true } : {}) }));
  const derived = derivedOf(of(spells), catalogs);
  return { casting: { spells }, play: derived ? BuildSheet.cleanPlay(sheet.play, derived) : { used: {} } };
}

// ---- casting
// What a casting time takes out of a turn: "action", "bonus", "reaction", or "long" (a minute or more: not in a fight).
function timeOf(castingTime) {
  const t = String(castingTime || "");
  return /^1 bonus action/i.test(t) ? "bonus" : /^1 reaction/i.test(t) ? "reaction" : /^1 action/i.test(t) ? "action" : "long";
}
const TIME_WORDS = Object.freeze({ action: "Action", bonus: "Bonus action", reaction: "Reaction" });
// Spells whose text names dice for something else than what casting them does (a mishap, a price, one of several forms), and
// those whose one roll the text words in its own way. per: one roll for each of these ("dart"), so many at the spell's own
// level and one more for each level above it.
const NO_DICE = new Set(["arcane-hand", "bestow-curse", "contact-other-plane", "control-water", "dimension-door", "dream", "earthquake", "geas", "meld-into-stone", "symbol", "teleport", "web", "wish"]);
const OWN_DICE = Object.freeze({ "spiritual-weapon": { dice: "1d8", mod: true, type: "force" }, "spirit-guardians": { dice: "3d8", type: "radiant", upcast: "1d8" }, "sleep": { dice: "5d8", type: "hit points put to sleep", upcast: "2d8" },
  "thunderwave": { dice: "2d8", type: "thunder", upcast: "1d8" }, "heat-metal": { dice: "2d8", type: "fire", upcast: "1d8" }, "hunters-mark": { dice: "1d6", type: "extra weapon damage" },
  "magic-missile": { dice: "1d4", plus: 1, type: "force", per: ["dart", 3] }, "scorching-ray": { dice: "2d6", type: "fire", per: ["ray", 3] } });
// The dice of a spell, when it has one roll of damage or healing: { dice: "3d6", type: "fire", heal } or null. upcast: the
// dice one spell level more adds. Read from the spell's own text, with the exceptions above.
function diceOf(def, castMod) {
  const id = def && def.id, own = Object.hasOwn(OWN_DICE, id) ? OWN_DICE[id] : null;
  if (own) return { dice: own.dice, plus: own.mod ? castMod : own.plus || 0, type: own.type, heal: false, upcast: own.upcast || null, ...(own.per ? { per: own.per } : {}) };
  if (NO_DICE.has(id)) return null;
  const text = (Array.isArray(def && def.description) ? def.description : []).join(" ");
  const heal = /regains? (?:a number of )?hit points equal to (\d+d\d+)( \+ your spellcasting ability modifier)?/i.exec(text);
  const found = heal ? [] : [...text.matchAll(/(\d+d\d+)(?: \+ (\d+|your spellcasting ability modifier))? ([a-z]+) damage/gi)];
  const different = new Set(found.map(m => m[1] + m[3]));
  const m = heal ? [heal[0], heal[1], heal[2] ? "mod" : "", "healing"] : different.size === 1 ? found[0] : null;
  if (!m) return null;
  const plus = !m[2] ? 0 : /^\d+$/.test(m[2]) ? Number(m[2]) : castMod, more = /(?:increases?|additional)[^.]*? by (\d+d\d+) for each slot level above/i.exec(String(def.higherLevels || ""));
  return { dice: m[1], plus, type: m[3].toLowerCase(), heal: !!heal, upcast: more ? more[1] : null };
}
// the dice with `steps` spell levels more: "3d6" and 2 steps of "1d6" give "5d6"
function scaled(d, steps) {
  const a = /^(\d+)d(\d+)$/.exec(d.dice), b = d.upcast && /^(\d+)d(\d+)$/.exec(d.upcast);
  const dice = a && b && a[2] === b[2] && steps > 0 ? Number(a[1]) + steps * Number(b[1]) + "d" + a[2] : d.dice;
  return dice + (d.plus ? (d.plus > 0 ? "+" : "") + d.plus : "");
}
// The spells a hero can cast, lowest level first: { id, name, level, classId, time, timeText, concentration, duration, range, ways, attack, save, dice, note }.
// ways: what the casting can be paid with: { way, label, left, dice } with way "free" (a cantrip), "slot:1".., "pact",
// "once" (a spell with its own uses) or "ritual". A wizard's spell that is not prepared is listed only when it is a ritual.
function list(derived, play, catalogs) {
  if (!derived) return [];
  const defs = new Map((Array.isArray(catalogs && catalogs.spells) ? catalogs.spells : []).map(s => [s.id, s]));
  const trackers = BuildSheet.trackers(derived), used = BuildSheet.cleanPlay(play, derived).used, left = t => t.max - (used[t.key] || 0);
  const out = [];
  for (const s of derived.spells) {
    // a spell added from the rulebooks without a casting class is cast with the ability the hero named; one written by hand
    // is read from the line the player wrote (its dice, "spell attack", "... saving throw")
    const ownAbility = s.source === "added" && !s.classId && derived.abilities && derived.abilities[s.ability] ? derived.abilities[s.ability].mod : null;
    const own0 = ownAbility === null ? null : { mod: ownAbility, saveDc: 8 + derived.proficiencyBonus + ownAbility, attackBonus: derived.proficiencyBonus + ownAbility };
    const c = derived.spellcasting.classes[s.classId] || (s.source === "race" ? derived.spellcasting.racial : null) || own0 || null, written = !defs.has(s.id) && !!s.note;
    const def = defs.get(s.id) || (written ? { id: s.id, description: [s.note] } : {});
    const numbers = s.level === 0 ? (derived.attacks || []).find(a => a.spellId === s.id) : null, d = s.level > 0 && c ? diceOf(def, c.mod) : null;
    const text = (Array.isArray(def.description) ? def.description : []).join(" "), ways = [];
    const rolled = n => (d ? { dice: scaled(d, n - s.level), type: d.type, heal: d.heal, ...(d.per ? { each: d.per[1] + n - s.level + " " + d.per[0] + "s" } : {}) } : numbers && numbers.damage ? { dice: numbers.damage, type: numbers.damageType || "", heal: false } : null);
    const way = (w, label, n, at) => ways.push({ way: w, label, left: n, ...(rolled(at) ? { roll: rolled(at) } : {}) });
    const own = s.uses && trackers.find(t => t.key === ("s:" + s.id).slice(0, 80));
    if (s.level === 0) way("free", "No slot needed", null, 0);
    else if (own) way("once", "Once per rest", left(own), s.castAtLevel || s.level);
    else {
      if (s.prepared) for (const t of trackers) if ((t.group === "slot" || t.group === "pact") && t.level >= s.level) way(t.group === "pact" ? "pact" : t.key, (t.group === "pact" ? "Pact slot, level " : "Level ") + t.level + (t.group === "pact" ? "" : " slot"), left(t), t.level);
      if (s.ritual && c && c.ritual && (c.ritual === "spellbook" || s.prepared)) way("ritual", "As a ritual: no slot, 10 minutes longer", null, s.level);
    }
    if (!ways.length) continue;
    const save0 = /(Strength|Dexterity|Constitution|Intelligence|Wisdom|Charisma) saving throw/.exec(text);
    const attack = s.level === 0 && !written ? !!numbers && numbers.toHit != null : /(ranged|melee) spell attack/i.test(text) || (written && !!d && !d.heal && !save0), save = /(Strength|Dexterity|Constitution|Intelligence|Wisdom|Charisma) saving throw/.exec(text);
    out.push({ id: s.id, name: s.name, ...(def.by ? { by: def.by } : {}), level: s.level, classId: s.classId || "", time: timeOf(s.castingTime), timeText: TIME_WORDS[timeOf(s.castingTime)] || s.castingTime || "", concentration: s.concentration, range: s.range || "", duration: s.duration || "",
      // held by the caster and thrown (range "Self", a ranged spell attack at a creature within so many feet): it reaches that far
      ...(/^self$/i.test(String(s.range || "").trim()) && /ranged spell attack/i.test(text) && /within (\d+) feet/i.test(text) ? { reach: Number(/within (\d+) feet/i.exec(text)[1]) } : {}),
      ways, ...(attack && c ? { attack: c.attackBonus } : {}), ...(!attack && save && c && (s.level > 0 || numbers) ? { save: { dc: c.saveDc, abil: save[1].slice(0, 3).toLowerCase() } } : {}) });
  }
  return out;
}
// One casting: pays for it. { play, spell, how } with play the counters afterwards, or { error } in words for the player.
function cast(derived, play, catalogs, ask) {
  const spell = list(derived, play, catalogs).find(s => s.id === ask.spell && (!ask.classId || s.classId === ask.classId));
  if (!spell) return { error: "That spell is not ready on this hero. Choose spells on the hero sheet." };
  const way = spell.ways.find(w => w.way === ask.way);
  if (!way) return { error: `${spell.name} cannot be cast that way.` };
  if (way.left !== null && way.left <= 0) return { error: `${spell.name}: nothing left to cast it with (${way.label.toLowerCase()}). ${way.way === "pact" ? "A short rest brings pact slots back." : "A long rest brings spell slots back."}` };
  const used = { ...BuildSheet.cleanPlay(play, derived).used }, key = way.way === "once" ? ("s:" + spell.id).slice(0, 80) : way.way;
  if (way.left !== null) used[key] = (used[key] || 0) + 1;
  return { play: { used }, spell, way, how: way.way === "free" ? "" : way.way === "ritual" ? "as a ritual" : way.way === "once" ? "its one use until a long rest" : way.label[0].toLowerCase() + way.label.slice(1) };
}

module.exports = { CASTERS, STARTER, TIME_WORDS, canCast, buildOf, derivedOf, starter, clean, timeOf, diceOf, scaled, list, cast, ordinal, modifier };
