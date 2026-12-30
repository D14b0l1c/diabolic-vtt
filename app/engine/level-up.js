"use strict";
// Gaining a level, for every kind of hero, with nobody but the player needed:
//   plan(sheet, catalogs, { classId })            what the next level gives and what the player chooses, each choice with a
//                                                 ready default ("Choose for me"), in plain data for the level-up screen
//   apply(sheet, catalogs, { classId, picks })    the sheet one level higher, with the choices (or their defaults) written in
//   walk(sheet, catalogs, to)                     level after level with the defaults (the tests and the tables use it)
// A hero made with the guided builder grows in its build record. A hand-filled or quick-made hero keeps the numbers written
// on its sheet: its class list, hit points, hit dice, skills and scores are moved, what it chose is kept in sheet.growth
// (engine/hero-growth.js) and the new features are written under the ones already on the sheet. A sheet whose class text
// cannot be read gets the level, the hit points when the hit dice tell them, and a list of what to look up.
// The numbers are those of the SRD 5.1 (CC BY 4.0, see LICENSE-SRD.md). Pure: no I/O, no clock, no randomness.
const { deriveSheet, deriveLevelUp } = require("./derive-sheet");
const BuildSheet = require("./build-sheet");
const HeroSpells = require("./hero-spells");
const Growth = require("./hero-growth");
const Notes = require("./feature-notes-2014");
const Options = require("./class-options-2014");
const Classes = require("./classes-2014");
const Legacy = require("./legacy-level");
const ClassText = require("../client/class-text.js");
const { unlockOf } = require("./subclasses-2014");
const Spellcasting = require("./spellcasting-2014");

const ABIL = ["str", "dex", "con", "int", "wis", "cha"];
const ABIL_NAMES = { str: "Strength", dex: "Dexterity", con: "Constitution", int: "Intelligence", wis: "Wisdom", cha: "Charisma" };
const LANGUAGES = ["Common", "Dwarvish", "Elvish", "Giant", "Gnomish", "Goblin", "Halfling", "Orc", "Abyssal", "Celestial", "Draconic", "Deep Speech", "Infernal", "Primordial", "Sylvan", "Undercommon"];
const knowsSpells = id => Classes.isClass(id) && Spellcasting.knownLimits(id, 1).mode === "known"; // they know their spells; the others prepare them
const SPELL_KINDS = ["cantrip", "spell", "prepared", "any-spell", "arcanum"];
// the scores a class leans on, the most useful first: where "Choose for me" puts an ability score improvement
const MAIN = { barbarian: ["str", "con", "dex"], bard: ["cha", "dex", "con"], cleric: ["wis", "con", "str"], druid: ["wis", "con", "dex"], fighter: ["str", "con", "dex"], monk: ["dex", "wis", "con"],
  paladin: ["str", "cha", "con"], ranger: ["dex", "wis", "con"], rogue: ["dex", "con", "wis"], sorcerer: ["cha", "con", "dex"], warlock: ["cha", "con", "dex"], wizard: ["int", "con", "dex"] };
// the defaults among the options of a kind, the most generally useful first; anything not named follows in list order
const PREFER = { "fighting-style": ["defense", "dueling", "archery", "great-weapon-fighting"], expertise: ["Stealth", "Perception", "Athletics", "Investigation", "Persuasion"],
  metamagic: ["twinned-spell", "quickened-spell"], "eldritch-invocation": ["agonizing-blast", "armor-of-shadows", "devils-sight"], "pact-boon": ["blade"] };
const KIND_WORDS = { "fighting-style": ["Fighting style", "A lasting bonus to the way you fight."], expertise: ["Expertise", "Your proficiency bonus counts double for these."],
  metamagic: ["Metamagic", "Ways to twist your spells with sorcery points."], "eldritch-invocation": ["Eldritch invocations", "Lasting tricks from your patron."], "pact-boon": ["Pact boon", "Your patron's gift."],
  land: ["Circle land", "The land that shaped your magic: it gives you extra spells."], "hunters-prey": ["Hunter's Prey", "A hunting technique."], "defensive-tactics": ["Defensive Tactics", "A way to defend yourself."],
  multiattack: ["Multiattack", "A way to attack several creatures."], "superior-hunters-defense": ["Superior Hunter's Defense", "A stronger defence."], "favored-enemy": ["Favored enemy", "A kind of creature you hunt."],
  "favored-terrain": ["Favored terrain", "A kind of land you know well."], "dragon-ancestor": ["Dragon ancestor", "The kind of dragon in your blood."], skill: ["New skill", "A skill you become proficient in."],
  language: ["New language", "A language you learn."] };

const isObj = v => !!v && typeof v === "object" && !Array.isArray(v);
const clone = v => JSON.parse(JSON.stringify(v));
const title = id => String(id).split("-").map(w => (w ? w[0].toUpperCase() + w.slice(1) : w)).join(" ");
const mod = score => Math.floor(((Number.isFinite(Number(score)) ? Number(score) : 10) - 10) / 2);
const proficiency = level => 2 + Math.floor((Math.min(20, Math.max(1, level)) - 1) / 4);
const ordinal = n => n + (n % 100 >= 11 && n % 100 <= 13 ? "th" : ["th", "st", "nd", "rd"][n % 10] || "th");
const lower = s => String(s || "").toLowerCase().replace(/['’]/g, "");
const signed = n => (n >= 0 ? "+" : "") + n;
// a quick-made hero saved with stale numbers is put right before it grows (legacy-level.js repair); the sheet given is not changed
const mended = sheet => { if (!isObj(sheet) || sheet.build || sheet.role) return sheet; const copy = clone(sheet); return Legacy.repair(copy).length ? copy : sheet; };
const usesText = u => (u ? " (" + u.max + (u.unit ? " " + u.unit : "") + " / " + String(u.recharge).replace(/-/g, " ") + ")" : "");

// ---- the hero as the engine sees it
// A sheet whose class text reads as classes ("Fighter 3") is given that list, so it grows like any other.
function withClasses(sheet) {
  if (!isObj(sheet) || sheet.build || (Array.isArray(sheet.classes) && sheet.classes.length)) return sheet;
  const rows = Legacy.rowsOf(sheet);
  return rows && rows.reduce((n, r) => n + r.level, 0) === (Number(sheet.level) || 1) ? { ...sheet, classes: rows } : sheet;
}
// The spells a hand-filled sheet names in its own words, as the picks of its spellcasting classes: every spell of the catalog
// whose name stands in the spells box or the attack list, given to the class the line names or the first that can cast it.
function adoptSpells(sheet, catalogs) {
  const casters = (Array.isArray(sheet.classes) ? sheet.classes : []).filter(c => c && HeroSpells.CASTERS.includes(c.classId)).map(c => c.classId);
  if (!casters.length) return [];
  const lines = [...String(sheet.spells || "").split("\n"), ...(Array.isArray(sheet.attacks) ? sheet.attacks : []).map(a => String((a && a.name) || "").replace(/\((?:heals?|always hits|spell)\b[^)]*\)/gi, " "))].map(lower); // a row's mark "(heal)" is not the spell Heal
  const spells = [...(Array.isArray(catalogs && catalogs.spells) ? catalogs.spells : [])].filter(s => s && typeof s.name === "string").sort((a, b) => b.name.length - a.name.length);
  const out = [];
  for (let line of lines) for (const s of spells) {
    const name = lower(s.name), at = line.indexOf(name);
    if (at < 0 || /[a-z]/.test(line[at - 1] || "") || /[a-z]/.test(line[at + name.length] || "")) continue;
    const able = casters.filter(c => (s.classes || []).includes(c)), classId = able.find(c => line.includes(c)) || able[0];
    line = line.slice(0, at) + " ".repeat(name.length) + line.slice(at + name.length); // "cure wounds" is not found again inside "mass cure wounds"
    if (!classId || out.some(x => x.id === s.id && x.classId === classId)) continue;
    out.push({ id: s.id, classId, ...(s.level > 0 && !knowsSpells(classId) ? { prepared: true } : {}) });
  }
  return out;
}
// The hero as a build record: its own, or the one its class list, scores and growth stand for. null: no class can be read.
function buildView(sheet, catalogs) {
  if (!isObj(sheet)) return null;
  if (sheet.build) return clone(sheet.build);
  const base = withClasses(sheet);
  const casting = isObj(base.casting) ? base.casting : { spells: adoptSpells(base, catalogs) };
  return HeroSpells.buildOf({ ...base, casting, growth: isObj(base.growth) ? base.growth : {} });
}
const classRows = build => { const by = new Map(); for (const e of build.advancement) by.set(e.classId, (by.get(e.classId) || 0) + 1); return [...by].map(([classId, level]) => ({ classId, level })); };

// ---- choices
const prefer = (kind, options) => { const first = PREFER[kind] || []; return [...options].sort((a, b) => (first.indexOf(a.id) + 1 || 99) - (first.indexOf(b.id) + 1 || 99)); };
const featureLine = (name, classId) => ({ id: Growth.slug(name), name, note: Notes.note(Growth.slug(name), classId) });
// the best spells still to learn: the class's starter list first, then the highest level the hero can cast
function spellDefaults(classId, pool, count) {
  const starter = HeroSpells.STARTER[classId] || [], rank = s => (starter.includes(s.id) ? starter.indexOf(s.id) : 100 + (9 - s.level) * 1000);
  return [...pool].sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name)).slice(0, count).map(s => s.id);
}
const spellOption = s => ({ id: s.id, name: s.name, note: s.level ? "Level " + s.level + (s.concentration ? ", concentration" : "") : "Cantrip", level: s.level });

// A hero of several classes: at least 13 in the key scores of every class it has and of the class it enters.
// Answers "" when the class may be added, else why not, in plain words. scores: the hero's ability scores.
function addBlock(classId, rows, scores) {
  const Multi = require("./multiclass-2014.js"), abil = Object.fromEntries(Object.keys(ABIL_NAMES).map(k => [k, Number((scores || {})[k]) || 10]));
  const needs = id => { // the scores a class asks for, as words: "Strength 13 or Dexterity 13", "Strength 13 and Charisma 13"
    const keys = Object.keys(ABIL_NAMES), q = on => Multi.qualifies(id, Object.fromEntries(keys.map(k => [k, on.includes(k) ? 13 : 1])));
    const one = keys.filter(k => q([k])), groups = one.length ? one.map(k => [k]) : keys.flatMap((a, i) => keys.slice(i + 1).filter(b => q([a, b])).map(b => [a, b]));
    return groups.map(g => g.map(k => ABIL_NAMES[k] + " 13").join(" and ")).join(" or ");
  };
  const have = id => [...new Set(needs(id).match(/[A-Z][a-z]+/g) || [])].map(n => n + " " + abil[Object.keys(ABIL_NAMES).find(k => ABIL_NAMES[k] === n)]).join(", ");
  const name = id => Classes.getClass(id).name, an = w => (/^[AEIOU]/.test(w) ? "an " : "a ") + w;
  if (!Multi.qualifies(classId, abil)) return "Not yet: " + an(name(classId)) + " needs " + needs(classId) + ". Your hero has " + have(classId) + ".";
  const short = rows.map(r => r.classId).find(id => !Multi.qualifies(id, abil));
  if (short) return "Not yet: to learn a second class, " + an(name(short)) + " needs " + needs(short) + ". Your hero has " + have(short) + ".";
  return "";
}
function plan(sheet, catalogs, ask = {}) {
  if (!isObj(sheet) || sheet.role || !((Number(sheet.level) || 1) < 20)) return null;
  sheet = mended(sheet);
  const from = Number(sheet.level) || 1, to = from + 1, build = buildView(sheet, catalogs);
  if (!build) return plainPlan(sheet, from, to);
  // the class that grows: one the hero has, or, when asked to add one (ask.add), a new class it takes its first level in
  // (ask.force: the sheet's class editor and the hero makers, where an adult decides, add a class whatever the scores)
  const ALL = require("./character-build.js").CLASSES, rows = classRows(build), homebrew = rows.some(r => !ALL.includes(r.classId)), blocked = id => (homebrew ? "A homebrew class cannot be combined with another class yet." : ask.force === true ? "" : addBlock(id, rows, sheet.abil));
  const adding = ask.add === true && ALL.includes(ask.classId) && !rows.some(r => r.classId === ask.classId) && !blocked(ask.classId);
  const classId = adding || rows.some(r => r.classId === ask.classId) ? ask.classId : rows[0].classId;
  const before = deriveSheet(build, catalogs), up = deriveLevelUp(build, classId, catalogs), classLevel = up.classLevel, def = Classes.getClass(classId);
  const hand = !sheet.build, growth = isObj(sheet.growth) ? sheet.growth : {};
  const subNow = (build.subclasses || {})[classId] || null, choices = [];
  const catalogSpells = Array.isArray(catalogs && catalogs.spells) ? catalogs.spells : [];
  // --- the subclass: when the level brings it, and for a hero past that level whose sheet never said which
  const subclasses = Growth.subclassList(classId, [...(growth.custom || []), ...((build.custom || {}).subclasses || [])]);
  if (!subNow && classLevel >= unlockOf(classId)) {
    const guess = hand ? Growth.guessSubclass(sheet, classId) : null, first = subclasses.find(s => s.id === guess) || subclasses.find(s => s.id === Options.srdSubclasses[classId]) || subclasses[0];
    choices.push({ key: "subclass", kind: "subclass", title: def.name + " path", hint: "The path your " + def.name.toLowerCase() + " follows. It gives features now and at later levels.", count: 1, free: true,
      options: subclasses.map(s => ({ id: s.id, name: s.name, features: Object.entries(s.features).filter(([n]) => Number(n) <= classLevel).flatMap(([, names]) => names.map(n => featureLine(n, classId))) })), picked: [first.id] });
  }
  const subAfter = subNow || (choices[0] ? choices[0].picked[0] : null);
  // --- an ability score improvement, or a feat
  if (up.choices.some(c => c.kind === "asi-or-feat")) {
    const scores = Object.fromEntries(ABIL.map(k => [k, hand ? Number((sheet.abil || {})[k]) || 10 : before.abilities[k].permanent ?? before.abilities[k].score]));
    const order = [...(MAIN[classId] || [def.spellAbility, ...def.saves].filter(Boolean)), ...ABIL], asi = {}; let left = 2;
    for (const k of order) { const room = Math.min(left, Math.max(0, 20 - scores[k] - (asi[k] || 0))); if (room > 0) { asi[k] = (asi[k] || 0) + room; left -= room; } if (!left) break; }
    const feats = [...new Map([...(((build.custom || {}).feats) || []), ...(Array.isArray(catalogs && catalogs.feats) ? catalogs.feats : [])].map(f => [f.id, f])).values()]
      .map(f => ({ id: f.id, name: f.name, note: String(f.prerequisite ? "Needs: " + f.prerequisite : f.note || "").slice(0, 200) }));
    choices.push({ key: "asi", kind: "asi", title: "Ability score improvement", hint: "Add 2 points to your ability scores (2 to one, or 1 to two; 20 is the most), or take a feat instead.",
      abilities: ABIL.map(k => ({ id: k, name: ABIL_NAMES[k], score: scores[k] })), feats, free: true, picked: { asi } });
  }
  // --- the options of the class and of the subclass
  const listFor = (kind, more) => {
    const have = (((build.choices || {}).options || {})[classId] || {})[kind] || [];
    if (kind === "expertise") {
      const known = hand ? Object.entries(sheet.skills || {}).filter(([, v]) => v === 1).map(([n]) => n) : Object.entries(before.proficiencies.skills).filter(([, s]) => s.proficient && !s.expertise).map(([n]) => n);
      return known.filter(n => !have.includes(n)).map(n => ({ id: n, name: n }));
    }
    if (kind === "skill") {
      const known = hand ? Object.entries(sheet.skills || {}).filter(([, v]) => v > 0).map(([n]) => n) : Object.entries(before.proficiencies.skills).filter(([, s]) => s.proficient).map(([n]) => n);
      return (Array.isArray(more.from) ? more.from : def.skills).filter(n => !known.includes(n)).map(n => ({ id: n, name: n }));
    }
    if (kind === "language") { const known = hand ? lower(sheet.profs) : before.languages.map(lower).join(" "); return LANGUAGES.filter(n => !known.includes(lower(n))).map(n => ({ id: n, name: n })); }
    if (!Options.optionKinds.includes(kind)) return null;
    const boon = ((((build.choices || {}).options || {})[classId] || {})["pact-boon"] || [])[0] || null, cantrips = (build.spells || []).map(x => (isObj(x) ? x.id : x));
    const open = o => !o.prerequisites || ((!o.prerequisites.pactBoon || o.prerequisites.pactBoon === boon) && (!o.prerequisites.cantrip || cantrips.includes(o.prerequisites.cantrip)));
    return Options.optionList(kind, kind === "fighting-style" ? { classId } : {}).filter(o => !have.includes(o.id) && !(o.level > classLevel) && open(o)).map(o => ({ id: o.id, name: o.name, ...(o.prerequisite ? { note: "Needs: " + o.prerequisite } : {}) }));
  };
  const optionChoice = (o, ifSubclass) => {
    const options = listFor(o.kind, o);
    if (!options || !options.length) return;
    const same = choices.filter(c => c.kind === o.kind).length, words = KIND_WORDS[o.kind] || [title(o.kind), ""], count = Math.min(o.count || 1, options.length);
    choices.push({ key: o.kind + (same ? ":" + (same + 1) : ""), kind: o.kind, title: words[0], hint: words[1], count, options, ...(o.kind === "language" ? { free: true } : {}),
      picked: prefer(o.kind, options).slice(0, count).map(x => x.id), ...(ifSubclass ? { ifSubclass } : {}) });
  };
  for (const o of up.choices) {
    if (["hp", "multiclass", "asi-or-feat", "subclass", "cantrip", "spell", "spell-swap", "prepared-spells", "tool"].includes(o.kind)) continue;
    optionChoice(o, o.ifSubclass);
  }
  // what fell due at an earlier level and was never chosen (a builder's hero made in a hurry, a sheet that never said)
  for (const o of before.pending) if (o.source === "class:" + classId && (Options.optionKinds.includes(o.kind) || (o.kind === "expertise" && !hand)) && !choices.some(c => c.kind === o.kind)) optionChoice(o);
  // a hero given its subclass late also chooses what that subclass asked for on the way
  if (!subNow && classLevel > unlockOf(classId)) for (const s of subclasses) for (let l = 1; l < classLevel; l++) {
    const base = Options.optionsDueAt(classId, l, null).length;
    for (const o of Options.optionsDueAt(classId, l, s.id).slice(base)) if (!["spell", "cantrip"].includes(o.kind)) optionChoice(o, s.id);
  }
  // --- spells
  if (def.spellAbility) {
    const c = before.spellcasting.classes[classId], max = (up.choices.find(o => o.maxSpellLevel !== undefined) || {}).maxSpellLevel ?? (c ? c.maxSpellLevel : 0);
    const mine = new Set((build.spells || []).filter(s => isObj(s) && s.classId === classId).map(s => s.id)), always = new Set(before.spells.filter(s => s.alwaysPrepared).map(s => s.id));
    // (a cantrip the hero has from another class is not offered again; a spell another class has ready is not the default)
    const any = new Set((build.spells || []).filter(isObj).map(s => s.id));
    const pool = level => catalogSpells.filter(s => Spellcasting.onList(s, classId) && !mine.has(s.id) && !always.has(s.id) && (level === 0 ? s.level === 0 && !any.has(s.id) : s.level >= 1 && s.level <= max));
    const fresh = list => (list.some(s => !any.has(s.id)) ? list.filter(s => !any.has(s.id)) : list);
    const cantrip = up.choices.find(o => o.kind === "cantrip"), found = up.choices.find(o => o.kind === "spell" && o.from), secrets = classId === "bard" && [10, 14, 18].includes(classLevel) ? 2 : 0;
    const learn = found && found.count - secrets > 0 ? { ...found, count: found.count - secrets } : null, prep = up.choices.find(o => o.kind === "prepared-spells");
    if (cantrip && pool(0).length) choices.push({ key: "cantrips", kind: "cantrip", title: "New cantrip" + (cantrip.count > 1 ? "s" : ""), hint: "Small spells you can cast as often as you like.", count: Math.min(cantrip.count, pool(0).length),
      options: pool(0).map(spellOption), picked: spellDefaults(classId, pool(0), cantrip.count) });
    if (learn && pool(1).length) choices.push({ key: "spells", kind: "spell", title: learn.into === "spellbook" ? "New spells for your spellbook" : "New spell" + (learn.count > 1 ? "s" : ""),
      hint: "Up to spell level " + max + "." + (learn.into === "spellbook" && prep ? " You can have " + prep.limit + " spells ready to cast at once: the new ones that fit are made ready for you, the others wait in your spellbook." : ""),
      count: Math.min(learn.count, pool(1).length), options: pool(1).map(spellOption), picked: spellDefaults(classId, pool(1), learn.count),
      ...(learn.into === "spellbook" && prep ? { ready: Math.max(0, prep.limit - (build.spells || []).filter(x => isObj(x) && x.classId === classId && x.prepared === true && !always.has(x.id) && (catalogSpells.find(y => y.id === x.id) || {}).level > 0).length) } : {}) });
    if (prep && !(learn && learn.into === "spellbook")) {
      // spells to have ready: the room the new level makes, filled from the class's list
      const ready = (build.spells || []).filter(s => isObj(s) && s.classId === classId && s.prepared === true && !always.has(s.id) && (catalogSpells.find(x => x.id === s.id) || {}).level > 0).length, room = Math.max(0, prep.limit - ready);
      if (room > 0 && pool(1).length) choices.push({ key: "prepared", kind: "prepared", title: "Spells to have ready", hint: "You can have " + prep.limit + " spells ready. You may change them after a long rest.", count: Math.min(room, pool(1).length),
        options: pool(1).map(spellOption), picked: spellDefaults(classId, fresh(pool(1)), room), optional: true });
    }
  }
  // spells of any list (a bard's Magical Secrets) and a warlock's one spell of a high level
  const extra = Options.optionsDueAt(classId, classLevel, subAfter).filter(o => o.kind === "spell");
  if (extra.length && classId === "bard") {
    const mine = new Set((build.spells || []).map(s => (isObj(s) ? s.id : s))), max = Math.min(9, Math.ceil(classLevel / 2)), pool = catalogSpells.filter(s => s.level >= 1 && s.level <= max && !mine.has(s.id));
    const count = extra.reduce((n, o) => n + o.count, 0), taken = new Set(choices.filter(c => SPELL_KINDS.includes(c.kind)).flatMap(c => c.picked));
    choices.push({ key: "secrets", kind: "any-spell", title: "Magical Secrets", hint: "Spells from any class's list.", count, options: pool.map(spellOption), picked: spellDefaults("wizard", pool.filter(s => s.level === max && !taken.has(s.id)), count) });
  }
  if (extra.length && classId === "warlock") {
    const level = classLevel >= 17 ? 9 : classLevel >= 15 ? 8 : classLevel >= 13 ? 7 : 6, pool = catalogSpells.filter(s => s.level === level && (s.classes || []).includes("warlock"));
    if (pool.length) choices.push({ key: "arcanum", kind: "arcanum", title: "Mystic Arcanum", hint: "One level " + level + " spell you can cast once per long rest.", count: 1, options: pool.map(spellOption), picked: [pool[0].id] });
  }
  // --- what the level gives without asking: worked out with the defaults
  const after = deriveSheet(grow(build, classId, choices, {}, catalogs).build, catalogs);
  const had = new Set(before.features.map(f => f.source + "|" + f.id));
  const gained = after.features.filter(f => !had.has(f.source + "|" + f.id) && !/^feat/.test(f.source) && (subNow || !/^subclass:/.test(f.source)));
  const features = gained.map(f => ({ id: f.id, name: f.name, note: Notes.note(f.id, classId), ...(f.uses ? { uses: f.uses } : {}) }));
  const scaling = [];
  if (classLevel > 1) {
    const a = Options.classResources(classId, classLevel - 1, subAfter), b = Options.classResources(classId, classLevel, subAfter);
    // (a druid of the Circle of the Moon takes beasts up to challenge 1, from level 6 a third of the level: engine/play-powers.js)
    if (classId === "druid" && subAfter === "moon") { const cr = l => (l >= 2 ? Math.max(1, Math.floor(l / 3)) : 0); a.wildShapeMaxCr = cr(classLevel - 1); b.wildShapeMaxCr = cr(classLevel); }
    for (const [key, label, words] of Notes.SCALING[classId] || []) if (b[key] !== undefined && b[key] !== 0 && JSON.stringify(a[key]) !== JSON.stringify(b[key])) scaling.push({ key, label, from: a[key] ? words(a[key]) : "", to: words(b[key]) });
  }
  if (Notes.cantripDice(to) !== Notes.cantripDice(from) && (after.spells.some(s => s.level === 0) || /\b(fire bolt|sacred flame|eldritch blast|produce flame|ray of frost|chill touch|vicious mockery)\b/i.test(String(sheet.spells) + JSON.stringify(sheet.attacks || []))))
    scaling.push({ key: "cantrips", label: "Damage cantrips roll", from: Notes.cantripDice(from) + " dice", to: Notes.cantripDice(to) + " dice" });
  const slotText = sc => [...sc.slots.map((n, i) => ordinal(i + 1) + " level: " + n), ...(sc.pact ? ["Pact slots: " + sc.pact.count + " of " + ordinal(sc.pact.slotLevel) + " level"] : [])];
  const slotsFrom = slotText(before.spellcasting), slotsTo = slotText(after.spellcasting);
  const hpGain = hpFor(sheet, build, classId, before, after);
  const reminders = [];
  if (adding) reminders.push("A new class gives its level 1 features and spells. It does not give the saving throws, armour, weapons or gear a hero starts with in its first class.");
  if (hand) reminders.push("The attack bonuses and Armor Class on this sheet were typed by hand: the ones that follow your proficiency bonus are moved for you, so check the others.");
  if (classId === "wizard" && classLevel === 18) reminders.push("Spell Mastery: choose a level 1 and a level 2 spell from your spellbook to cast at will.");
  if (classId === "wizard" && classLevel === 20) reminders.push("Signature Spells: choose two level 3 spells from your spellbook.");
  return { sheetId: sheet.id, name: sheet.name, kind: hand ? "hand" : "build", from, to, classId, className: def.name, classLevel, classes: rows.map(r => ({ classId: r.classId, name: Classes.getClass(r.classId).name, level: r.level })),
    // the classes the hero could take a first level in, and whether this plan is such a first level
    // (off: why this hero cannot add that class yet)
    adds: ALL.filter(id => !rows.some(r => r.classId === id)).map(id => { const off = blocked(id); return { classId: id, name: Classes.getClass(id).name, ...(off ? { off } : {}) }; }), ...(adding ? { adding: true } : {}),
    hp: { die: def.hitDie, gain: hpGain, from: Number(sheet.hpMax) || 0, to: (Number(sheet.hpMax) || 0) + hpGain }, proficiency: { from: proficiency(from), to: proficiency(to) },
    features, scaling, slots: JSON.stringify(slotsFrom) === JSON.stringify(slotsTo) ? null : { from: slotsFrom, to: slotsTo }, choices, reminders };
}
// the hit points one more level of the class gives this hero (the average of the die, and Constitution)
function hpFor(sheet, build, classId, before, after) {
  if (sheet.build) return after.hp.max - before.hp.max;
  const rows = classRows(build), con = Math.min(30, Math.max(1, Math.round(Number((sheet.abil || {}).con)) || 10));
  const grown = rows.some(r => r.classId === classId) ? rows.map(r => ({ ...r, level: r.level + (r.classId === classId ? 1 : 0) })) : [...rows, { classId, level: 1 }]; // a new class: its first level
  return Legacy.hpFor(grown, con) - Legacy.hpFor(rows, con);
}
// a sheet no class can be read from: the level, and what to look up
function plainPlan(sheet, from, to) {
  const m = /^\s*(\d{1,2})\s*d\s*(6|8|10|12)\s*$/i.exec(String(sheet.hitDice ?? "")), gain = m && Number(m[1]) === from ? Math.max(1, Number(m[2]) / 2 + 1 + mod((sheet.abil || {}).con)) : 0;
  return { sheetId: sheet.id, name: sheet.name, kind: "plain", from, to, classId: "", className: String(sheet.cls || "").trim() || "Hero", classLevel: to, classes: [],
    hp: { die: m ? Number(m[2]) : 0, gain, from: Number(sheet.hpMax) || 0, to: (Number(sheet.hpMax) || 0) + gain }, proficiency: { from: proficiency(from), to: proficiency(to) }, features: [], scaling: [], slots: null, choices: [],
    reminders: ["This sheet's class is written in its own words, so the game cannot tell what level " + to + " gives. Look it up in your rulebook and add it with \"Add from the rulebooks\".",
      ...(gain ? [] : ["Raise the hit point maximum by hand: your class's hit die average plus your Constitution modifier."]),
      "New class features, spell slots and spells: add them to the sheet.", "Tip: choose your class in the sheet's class list and the next level is worked out for you."] };
}

// ---- the picks: what the player sent where it is allowed, the default everywhere else
function resolve(choice, sent) {
  if (choice.kind === "asi") {
    if (isObj(sent) && sent.feat) {
      const f = sent.feat;
      if (typeof f === "string" && choice.feats.some(x => x.id === f)) return { feat: f };
      const typed = Growth.entry(isObj(f) ? { ...f, added: true } : null);
      if (typed && typeof typed === "object") return { feat: typed };
    }
    if (isObj(sent) && isObj(sent.asi)) {
      const asi = {}; let total = 0;
      for (const a of choice.abilities) { const n = sent.asi[a.id]; if (Number.isInteger(n) && n >= 1 && n <= 2 && a.score + n <= 20) { asi[a.id] = n; total += n; } }
      if (total === 2) return { asi };
    }
    return choice.picked;
  }
  if (choice.kind === "subclass") {
    if (isObj(sent) && typeof sent.other === "string" && sent.other.trim()) { const name = sent.other.replace(/\s+/g, " ").trim().slice(0, 60), id = Growth.slug(name).slice(0, 60); if (id) return choice.options.some(o => o.id === id) ? [id] : { other: { id, name } }; }
    const id = Array.isArray(sent) ? sent[0] : sent;
    return choice.options.some(o => o.id === id) ? [id] : choice.picked;
  }
  const ids = new Set(choice.options.map(o => o.id));
  const got = Array.isArray(sent) ? [...new Set(sent.filter(x => typeof x === "string").map(x => x.trim()).filter(x => ids.has(x) || (choice.free && x && x.length <= 40)))].slice(0, choice.count) : null;
  if (!got) return choice.picked;
  if (choice.optional) return got;
  for (const id of choice.picked) if (got.length < choice.count && !got.includes(id)) got.push(id); // fewer than asked: the rest by default, so nothing stays open
  for (const o of choice.options) if (got.length < choice.count && !got.includes(o.id)) got.push(o.id);
  return got;
}
// The build one level higher with the choices written in. Answers { build, chosen } with chosen what each choice became.
function grow(build, classId, choices, picks, catalogs) {
  const b = clone(build), chosen = {}, entry = { classId };
  const sub = choices.find(c => c.kind === "subclass"), subPick = sub ? resolve(sub, picks.subclass) : null;
  let subclassId = (b.subclasses || {})[classId] || null;
  if (subPick) {
    if (Array.isArray(subPick)) subclassId = subPick[0];
    else { subclassId = subPick.other.id; b.custom = { ...(b.custom || {}) }; b.custom.subclasses = [...(b.custom.subclasses || []), Growth.customDefinition({ ...subPick.other, classId })]; }
    b.subclasses = { ...(b.subclasses || {}), [classId]: subclassId };
    chosen.subclass = { id: subclassId, name: Array.isArray(subPick) ? sub.options.find(o => o.id === subclassId).name : subPick.other.name, ...(Array.isArray(subPick) ? {} : { custom: subPick.other }) };
  }
  for (const c of choices) {
    if (c.kind === "subclass" || (c.ifSubclass && c.ifSubclass !== subclassId)) continue;
    const got = resolve(c, picks[c.key]);
    chosen[c.key] = got;
    if (c.kind === "asi") { if (got.feat) entry.feat = got.feat; else entry.asi = got.asi; continue; }
    if (SPELL_KINDS.includes(c.kind)) {
      b.spells = [...(b.spells || [])];
      let room = c.ready === undefined ? Infinity : c.ready;
      for (const id of got) {
        if (b.spells.some(x => isObj(x) && x.id === id && x.classId === classId)) continue; // chosen twice in one go
        const def = (Array.isArray(catalogs && catalogs.spells) ? catalogs.spells : []).find(s => s.id === id) || { level: 1 }, prepared = def.level > 0 && !knowsSpells(classId) && room-- > 0;
        b.spells.push({ id, classId, ...(prepared ? { prepared: true } : {}), ...(c.kind === "any-spell" ? { anyList: true } : {}), ...(c.kind === "arcanum" ? { arcanum: true } : {}) });
      }
      continue;
    }
    b.choices = { ...(b.choices || {}) };
    if (c.kind === "skill") { b.choices.skills = { ...(b.choices.skills || {}), [classId]: [...((b.choices.skills || {})[classId] || []), ...got] }; continue; }
    if (c.kind === "language") { b.choices.languages = [...(b.choices.languages || []), ...got]; continue; }
    const mine = { ...((b.choices.options || {})[classId] || {}) };
    mine[c.kind] = [...(mine[c.kind] || []), ...got];
    b.choices.options = { ...(b.choices.options || {}), [classId]: mine };
  }
  b.advancement = [...b.advancement, entry];
  return { build: b, chosen };
}

// The spells a class that prepares has ready after the level, in the build given (it is changed): every place the new limit
// leaves open is filled, a wizard's from the spellbook (the highest level first), the others' from the class's list.
// Answers { limit, names, waiting } (waiting: spells in the spellbook that are not ready), or null for a class that prepares none.
function readySpells(build, classId, catalogs) {
  if (knowsSpells(classId) || !Classes.getClass(classId).spellAbility) return null;
  const derived = deriveSheet(build, catalogs), c = derived.spellcasting.classes[classId];
  if (!c || !(c.prepared > 0)) return null;
  const defs = new Map((Array.isArray(catalogs && catalogs.spells) ? catalogs.spells : []).map(x => [x.id, x])), always = new Set(derived.spells.filter(x => x.alwaysPrepared).map(x => x.id));
  const mine = () => (build.spells || []).filter(x => isObj(x) && x.classId === classId && !always.has(x.id) && (defs.get(x.id) || {}).level > 0), room = () => c.prepared - mine().filter(x => x.prepared === true).length;
  if (room() > 0 && c.mode === "spellbook") for (const x of mine().filter(x => !x.prepared).sort((a, b) => defs.get(b.id).level - defs.get(a.id).level).slice(0, room())) x.prepared = true;
  else if (room() > 0) {
    const have = new Set(mine().map(x => x.id)), pool = [...defs.values()].filter(x => Spellcasting.onList(x, classId) && x.level >= 1 && x.level <= c.maxSpellLevel && !have.has(x.id) && !always.has(x.id));
    build.spells = [...(build.spells || []), ...spellDefaults(classId, pool, room()).map(id => ({ id, classId, prepared: true }))];
  }
  const name = x => (defs.get(x.id) || { name: x.id }).name;
  return { limit: c.prepared, names: mine().filter(x => x.prepared === true).map(name), waiting: c.mode === "spellbook" ? mine().filter(x => !x.prepared).map(name) : [] };
}
// what the player is told about them, in plain words
function readyLines(r) {
  if (!r || !r.names.length) return [];
  return ["Ready to cast (" + r.names.length + " of " + r.limit + "): " + r.names.join(", "),
    ...(r.waiting.length ? ["Your spellbook also holds " + r.waiting.join(", ") + ": more than you can have ready at once. To swap one in, open your hero sheet, go to Spells and tap Choose spells"] : [])];
}

// ---- gaining the level
// Answers { sheet, plan, chosen, lines }: the sheet one level higher (a builder's hero still to be derived by the caller's
// cleanSheet; a hand-filled one complete), and lines, what the player is told.
function apply(sheet, catalogs, ask = {}) {
  const mendedLines = isObj(sheet) && !sheet.build && !sheet.role ? Legacy.repair(clone(sheet)) : [];
  sheet = mended(sheet);
  const p = plan(sheet, catalogs, ask);
  if (!p) throw new RangeError("This hero cannot gain a level.");
  if (ask.add === true && p.kind !== "plain" && !p.adding) { // asked to add a class and it was not added: say why, change nothing
    const off = (p.adds.find(c => c.classId === ask.classId) || {}).off;
    throw new RangeError(off || "That class cannot be added.");
  }
  const picks = isObj(ask.picks) ? ask.picks : {}, next = clone(sheet);
  if (p.kind === "plain") {
    next.level = p.to;
    Legacy.relevel(sheet, next);
    return { sheet: next, plan: { ...p, hp: { ...p.hp, to: next.hpMax } }, chosen: {}, lines: [] };
  }
  const view = buildView(sheet, catalogs), { build, chosen } = grow(view, p.classId, p.choices, picks, catalogs);
  const names = (c, ids) => ids.map(id => (c.options.find(o => o.id === id) || { name: id }).name).join(", ");
  const lines = [], ready = readyLines(readySpells(build, p.classId, catalogs));
  if (chosen.subclass) lines.push("Path: " + chosen.subclass.name);
  for (const c of p.choices) {
    const got = chosen[c.key];
    if (!got || c.kind === "subclass") continue;
    if (c.kind === "asi") lines.push(got.feat ? "Feat: " + (typeof got.feat === "string" ? (c.feats.find(f => f.id === got.feat) || { name: got.feat }).name : got.feat.name) : "Ability scores: " + Object.entries(got.asi).map(([k, n]) => ABIL_NAMES[k] + " +" + n).join(", "));
    else if (got.length) lines.push(c.title + ": " + names(c, got));
  }
  const picked = chosen.subclass ? p.choices.find(c => c.kind === "subclass").options.find(o => o.id === chosen.subclass.id) : null;
  const gained = [...p.features, ...(picked ? picked.features : chosen.subclass ? [{ id: chosen.subclass.id, name: chosen.subclass.name, note: "Add its features from your rulebook." }] : [])];
  const told = { ...p, features: gained };
  if (p.kind === "build") { next.build = BuildSheet.cleanBuild(build); return { sheet: next, plan: told, chosen, lines: [...lines, ...ready] }; }

  // --- a hand-filled hero: the sheet's own numbers and words follow
  const base = withClasses(sheet), rows = classRows(build), growth = clone(isObj(sheet.growth) ? sheet.growth : {});
  next.classes = rows; next.level = p.to;
  // the first spellcasting class of a hero that had none gives the sheet its spellcasting ability
  if (!sheet.spellAbil && Classes.getClass(p.classId).spellAbility) next.spellAbil = Classes.getClass(p.classId).spellAbility;
  next.cls = ClassText.label(rows, Legacy.NAMES);
  const dice = {}; for (const r of rows) { const d = Classes.getClass(r.classId).hitDie; dice[d] = (dice[d] || 0) + r.level; }
  next.hitDice = Object.entries(dice).sort((a, b) => Number(b[0]) - Number(a[0])).map(([d, n]) => n + "d" + d).join(" + ");
  if (isObj(sheet.casting) || rows.some(r => HeroSpells.CASTERS.includes(r.classId)))
    next.casting = { spells: (build.spells || []).filter(s => isObj(s) && s.classId && s.source !== "added").map(s => ({ id: s.id, classId: s.classId, ...(s.prepared ? { prepared: true } : {}), ...(s.anyList ? { anyList: true } : {}), ...(s.arcanum ? { arcanum: true } : {}) })) };
  if (build.subclasses) growth.subclasses = { ...build.subclasses };
  if (chosen.subclass && chosen.subclass.custom) growth.custom = [...(growth.custom || []), { ...chosen.subclass.custom, classId: p.classId }];
  if (build.choices && build.choices.options) growth.options = clone(build.choices.options);
  const asi = chosen.asi, moved = [];
  if (asi && asi.feat) growth.feats = [...(growth.feats || []), asi.feat];
  next.abil = { ...(sheet.abil || {}) };
  if (asi && asi.asi) for (const [k, n] of Object.entries(asi.asi)) next.abil[k] = Math.min(20, (Number(next.abil[k]) || 10) + n);
  next.skills = { ...(sheet.skills || {}) };
  for (const c of p.choices) {
    const got = chosen[c.key]; if (!Array.isArray(got)) continue;
    if (c.kind === "expertise") for (const n of got) next.skills[n] = 2;
    if (c.kind === "skill") for (const n of got) next.skills[n] = Math.max(1, next.skills[n] || 0);
    if (c.kind === "language") next.profs = addLine(next.profs, "Languages", got, 1500);
  }
  next.growth = Growth.clean(growth);
  // hit points: the new level with Constitution as it is now, and Constitution that grew counts for every level before it
  Legacy.relevel(base, next);
  const conUp = mod(next.abil.con) - mod((sheet.abil || {}).con);
  if (conUp > 0) { next.hpMax = Math.min(999, next.hpMax + conUp * p.from); if (next.hp > 0) next.hp += conUp * p.from; }
  // Draconic Resilience: one more hit point for each sorcerer level: the earlier levels too when the bloodline is first told now
  const draconic = b => isObj(b) && isObj(b.subclasses) && b.subclasses.sorcerer === "draconic-bloodline";
  // (the level gained now is counted with the level, in engine/legacy-level.js)
  if (p.classId === "sorcerer" && draconic(build) && !draconic(view) && p.classLevel > 1) { const more = p.classLevel - 1; next.hpMax = Math.min(999, next.hpMax + more); if (next.hp > 0) next.hp += more; }
  // attack lines and save DCs that were exactly what the old numbers gave follow the new ones: the attack bonus and the damage
  // modifier of the ability the weapon uses (its name tells which; a line whose name tells nothing is matched by its number)
  const profUp = p.proficiency.to - p.proficiency.from, was = k => mod((sheet.abil || {})[k]), now = k => mod(next.abil[k]);
  // (the styles the hero had: the ones chosen and the ones its own words name, as the build view reads them)
  const styleOf = b => Object.values((isObj(b.choices) && isObj(b.choices.options) ? b.choices.options : {})).flatMap(o => (isObj(o) && Array.isArray(o["fighting-style"]) ? o["fighting-style"] : []));
  const styleWas = styleOf(view), styleNew = styleOf(build).filter(x => !styleWas.includes(x));
  next.attacks = (Array.isArray(next.attacks) ? next.attacks : []).map((a, i) => {
    const row = { ...a, ...(a.save ? { save: { ...a.save } } : {}) };
    if (row.save) {
      const k = sheet.spellAbil, old = k ? 8 + p.proficiency.from + was(k) : null;
      if (k && row.save.dc === old) { row.save.dc = 8 + p.proficiency.to + now(k); if (row.save.dc !== old) moved.push(row.name + ": DC " + old + " → " + row.save.dc); }
      return row;
    }
    // a healing row ("Cure Wounds (heal)" 1d8+7) adds the casting ability: it follows the modifier
    if (/\(heals?\b[^)]*\)|^\s*(?:mass )?(?:cure wounds|healing word)\b|^\s*prayer of healing\b/i.test(String(row.name ?? "")) && sheet.spellAbil && now(sheet.spellAbil) !== was(sheet.spellAbil) && typeof row.dmg === "string") {
      const old = row.dmg, k = sheet.spellAbil;
      row.dmg = row.dmg.replace(/^(\s*\d+d\d+\s*)\+\s*(\d+)/, (all, d, n) => (Number(n) >= was(k) ? d + "+" + (Number(n) + now(k) - was(k)) : all));
      if (row.dmg !== old) moved.push(row.name + ": " + old + " → " + row.dmg);
      return row;
    }
    if (!Number.isFinite(Number(row.hit)) || !Number(row.hit)) return row;
    const named = Legacy.attackAbility(row, sheet), uses = named === "cast" ? sheet.spellAbil : named, ranged = Legacy.isRanged(row);
    const before = Array.isArray(sheet.attacks) && sheet.attacks[i] ? Number(sheet.attacks[i].hit) : Number(row.hit), releveled = Number(row.hit) !== before;
    const k = uses ? ([0, ...(ranged && styleWas.includes("archery") ? [2] : [])].some(o => before === p.proficiency.from + was(uses) + o) ? uses : null)
      : [sheet.spellAbil, "str", "dex"].filter(Boolean).find(key => Number(row.hit) === p.proficiency.from + was(key) && (profUp || now(key) !== was(key)));
    if (k) {
      const old = Number(row.hit);
      row.hit = before + profUp + now(k) - was(k);
      if (now(k) !== was(k) && named !== "cast" && typeof row.dmg === "string") row.dmg = Legacy.moveDamage(row.dmg, was(k), now(k), [0, ...(styleWas.includes("dueling") ? [2] : [])], !!named);
      if (row.hit !== before) moved.push(row.name + ": attack " + signed(before) + " → " + signed(row.hit));
    } else if (releveled) moved.push(row.name + ": attack " + signed(before) + " → " + signed(Number(row.hit)));
    // a fighting style chosen now is counted in the lines it is for
    if (styleNew.includes("archery") && ranged) { row.hit = Number(row.hit) + 2; moved.push(row.name + ": attack " + signed(row.hit) + " with Archery"); }
    // Dueling: a one-handed weapon with a shield in the other hand (the kits that carry a shield)
    if (styleNew.includes("dueling") && Legacy.oneHanded(row) && (Legacy.KIT_AC[(rows[0] || {}).classId] || [])[2] === 2 && typeof row.dmg === "string") {
      const m = now(Legacy.attackAbility(row, sheet)), dmg = Legacy.moveDamage(row.dmg, m, m + 2);
      if (dmg !== row.dmg) { row.dmg = dmg; moved.push(row.name + ": damage " + dmg + " with Dueling"); }
    }
    return row;
  });
  // Armor Class: the kit's armour follows Dexterity (and what else it counts), and the Defense style adds its 1
  const first = (rows[0] || {}).classId, acWas = Legacy.kitAc(first, sheet.abil), acNow = Legacy.kitAc(first, next.abil), acOld = Number(sheet.ac);
  if (acWas !== null && acNow !== acWas && [acWas, ...(styleWas.includes("defense") ? [acWas + 1] : [])].includes(acOld)) next.ac = acOld + acNow - acWas;
  // (the style counts only in armour: a hero whose Armor Class is what it has with no armour on keeps its number)
  if (styleNew.includes("defense") && Number.isFinite(acOld)) {
    const m = k => Math.floor(((Number((next.abil || {})[k]) || 10) - 10) / 2), has = id => rows.some(r => r.classId === id), ac = Number(next.ac);
    const bare = [10 + m("dex"), ...(has("monk") ? [10 + m("dex") + m("wis")] : []), ...(has("barbarian") ? [10 + m("dex") + m("con"), 12 + m("dex") + m("con")] : []), ...(has("sorcerer") ? [13 + m("dex")] : [])];
    if (bare.includes(ac)) moved.push("Defense adds 1 to Armor Class while your hero wears armour: it wears none now, so add it on the sheet when it does");
    else next.ac = ac + 1;
  }
  // Draconic Resilience: Armor Class 13 + Dexterity for a sorcerer who wears no armour (a sheet that still says 10 + Dexterity)
  if (draconic(build) && acOld === 10 + was("dex")) next.ac = 13 + now("dex");
  if (Number.isFinite(acOld) && Number(next.ac) !== acOld) moved.push("Armor Class " + acOld + " → " + next.ac);
  // speed: a barbarian's Fast Movement (level 5) and a monk's Unarmored Movement are added to the speed written on the sheet
  const fast = (id, l) => (id === "barbarian" ? (l >= 5 ? 10 : 0) : id === "monk" ? (l >= 18 ? 30 : l >= 14 ? 25 : l >= 10 ? 20 : l >= 6 ? 15 : l >= 2 ? 10 : 0) : 0);
  const faster = fast(p.classId, p.classLevel) - fast(p.classId, p.classLevel - 1), speedOld = Number(sheet.speed);
  if (faster > 0 && Number.isFinite(speedOld) && speedOld > 0) { next.speed = Math.min(200, speedOld + faster); moved.push("Speed " + speedOld + " → " + next.speed + " feet"); }
  // a monk's bare hands and monk weapons roll the Martial Arts die when it is the bigger one
  const arts = p.scaling.find(s => s.key === "martialArtsDie"), artsDie = arts ? Number(String(arts.to).replace(/\D/g, "")) : 0;
  if (artsDie) for (const row of next.attacks) if (["Unarmed strike", "Shortsword"].includes(row.name) && typeof row.dmg === "string") row.dmg = row.dmg.replace(/^1d(\d+)/, (all, n) => (Number(n) < artsDie ? "1d" + artsDie : all));
  // a sneak attack written as an attack line follows the dice
  const sneak = p.scaling.find(s => s.key === "sneakAttackDice");
  if (sneak) for (const row of next.attacks) if (/sneak attack/i.test(row.name) && row.dmg === sneak.from) row.dmg = sneak.to;
  // the features box: what the level gave, under what was already written
  const have = lower(sheet.features), fresh = gained.filter((f, i) => !have.includes(lower(f.name)) && gained.findIndex(g => g.name === f.name) === i);
  const block = [p.className + " " + p.classLevel + (rows.length > 1 ? " (level " + p.to + ")" : "") + ":", ...fresh.map(f => f.name + usesText(f.uses) + (f.note ? ": " + f.note : "")),
    ...lines.filter((l, i) => !(p.choices.filter(c => chosen[c.key] && c.kind !== "subclass" && SPELL_KINDS.includes(c.kind)).some(c => l.startsWith(c.title + ": ")))), ...p.scaling.map(s => s.label + ": " + s.to)];
  if (block.length > 1) next.features = (String(sheet.features || "").trimEnd() + "\n" + block.join("\n")).trim().slice(0, 6000);
  // the spells box: slots as they are now, and what was learned
  const learned = p.choices.filter(c => SPELL_KINDS.includes(c.kind) && (chosen[c.key] || []).length).map(c => c.title + ": " + names(c, chosen[c.key]));
  if (p.slots || learned.length) next.spells = (String(sheet.spells || "").trimEnd() + "\n" + ["Level " + p.to + ":", ...(p.slots ? ["Spell slots now: " + p.slots.to.join(", ")] : []), ...learned].join("\n")).trim().slice(0, 6000);
  return { sheet: next, plan: { ...told, hp: { ...p.hp, to: next.hpMax } }, chosen, lines: [...lines, ...moved, ...mendedLines, ...ready] };
}
function addLine(text, label, values, max) {
  const lines = String(text || "").split("\n").filter(l => l.trim()), i = lines.findIndex(l => lower(l).startsWith(lower(label) + ":"));
  if (i >= 0) lines[i] = lines[i].replace(/\s*$/, "") + ", " + values.join(", "); else lines.push(label + ": " + values.join(", "));
  return lines.join("\n").slice(0, max);
}

// "Hero is now level 7: HP 65 → 77, proficiency +3. New: Feral Instinct. Rage damage: +3."
function note(name, p, lines) {
  const parts = [`${name} is now level ${p.to}${p.classes.length > 1 ? ` (${p.className} ${p.classLevel})` : ""}: HP ${p.hp.from} → ${p.hp.to}, proficiency ${signed(p.proficiency.to)}`];
  if (p.features.length) parts.push("New: " + p.features.map(f => f.name).join(", "));
  for (const s of p.scaling) parts.push(s.label + ": " + s.to);
  if (p.slots) parts.push("Spell slots: " + p.slots.to.join(", "));
  return [...parts, ...(lines || [])].join(". ") + ".";
}

// Level after level with the defaults, for tests and tables. finish(sheet): what the caller's cleanSheet does (a builder's
// hero is derived). Answers the steps: [{ level, plan, chosen, sheet }].
function walk(sheet, catalogs, to = 20, finish = s => s, classId) {
  const steps = []; let now = sheet;
  while ((Number(now.level) || 1) < to) {
    const done = known.apply(now, catalogs, { classId });
    now = finish(done.sheet);
    steps.push({ level: now.level, plan: done.plan, chosen: done.chosen, sheet: now });
  }
  return steps;
}

// the class of a hero may be one made at home, which its build carries
const own = fn => (sheet, ...rest) => Classes.within(isObj(sheet) ? sheet.build : null, () => fn(sheet, ...rest));
const known = { plan: own(plan), apply: own(apply) };
module.exports = Object.freeze({ MAIN, ...known, walk, note, buildView, adoptSpells, withClasses, classRows, proficiency });
