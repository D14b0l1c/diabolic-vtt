"use strict";
// Diabolic VTT - what a hero and a monster can do in a fight, as plain rules (2014), for server.js "encounter play".
// Who has which feat, what a weapon needs, when somebody leaves a reach, how sneaky or watchful a creature is, and who is
// surprised. Pure: no I/O, no clock, no dice.
const slug = s => String(s || "").toLowerCase().replace(/['’]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const EPS = 0.25;

// The feats that change what a hero can do in a fight, as a hand-filled sheet may name them in its features text. A name
// of one word is read only where the text calls it a feat (a list that begins with "Feats", or "(feat)" after it): other
// traits share such names.
const TEXT_FEATS = ["Crossbow Expert", "Defensive Duelist", "Dual Wielder", "Great Weapon Master", "Heavy Armor Master", "Polearm Master", "Shield Master", "Sharpshooter",
  "Grappler", "Lucky", "Mobile", "Observant", "Sentinel"];
// Whether a hand-filled sheet's text names something as an entry of its own (client/hero-cues.js featEntry)
// Only the features boxes are read: notes, the backstory and the boxes about a hero's nature never give a feat or a trait.
const named = (sheet, name) => !!sheet && !sheet.build && !sheet.role && require("../client/hero-cues.js").featEntry([sheet.features, sheet.features2].map(x => String(x ?? "")).join("\n"), name);
// A hero's people, from the species line alone: the name it begins with, of at most three words ("Forest Gnome", "Half-Elf",
// "Elven", "Hill Dwarf"). Words after a comma or in a sentence ("Human, elf friend", "Human raised by a dwarf") are not it.
const peopleIs = (sheet, kind) => { const head = String((sheet && sheet.race) || "").split(/[,;(:]/)[0].trim().split(/[\s-]+/).filter(Boolean); return head.length > 0 && head.length <= 3 && head.some(w => kind.test(w)); };
// A subclass word in the class line counts beside its class or the word that names such a choice ("Life Cleric", "Cleric
// (Life Domain)", "Circle of the Moon"), not anywhere in a note ("Cleric (Wild life lover)").
function subclassWord(sheet, word, beside) {
  const w = String((sheet && sheet.cls) || "").toLowerCase().split(/[^a-z]+/).filter(x => x && !["of", "the", "a"].includes(x));
  return w.some((x, i) => x === word && (beside.includes(w[i - 1]) || beside.includes(w[i + 1])));
}
// The feats on a sheet, by name: from the builder's derived features and the build record; on a sheet filled in by hand also
// the ones its features text names. typed: the ones known from that text alone (numbers a player typed already hold them).
function feats(sheet, derived) {
  const out = new Set();
  out.typed = new Set();
  for (const f of (derived && derived.features) || []) if (/feat/i.test(String(f.source || ""))) out.add(slug(f.name));
  for (const f of (sheet && sheet.build && sheet.build.feats) || []) out.add(slug(typeof f === "string" ? f.split(":").pop() : f.name || f.id));
  for (const a of (sheet && sheet.build && sheet.build.advancement) || []) if (a && a.feat) out.add(slug(typeof a.feat === "string" ? a.feat.split(":").pop() : a.feat.name || a.feat.id));
  for (const name of TEXT_FEATS) if (!out.has(slug(name)) && named(sheet, name, !/\s/.test(name) && name !== "Sharpshooter")) { out.add(slug(name)); out.typed.add(slug(name)); }
  return out;
}
// The weapon for the other hand after a swing with a one-handed melee weapon, or null (two-weapon fighting, 2014).
// rows: the sheet's weapon rows as { i, name, melee, light, oneHanded }; used: the row that was swung. A row the sheet marks
// "(off-hand)" is that weapon; else a second light weapon after a light one; with Dual Wielder any other one-handed weapon.
// keep: its damage is rolled as the row has it (the row was written for the other hand, or the hero has the fighting style);
// otherwise the ability modifier is left out.
const OFF_HAND = /\(\s*off[- ]?hand\s*\)/i;
function offHand(rows, used, o = {}) {
  const first = (rows || []).find(x => x.i === used);
  if (!first || !first.melee || !first.oneHanded) return null;
  const base = x => String(x.name).replace(/\s*\([^)]*\)\s*$/, "").trim().toLowerCase();
  const rest = rows.filter(x => x.i !== used && x.melee && x.oneHanded && !/\(\s*two[- ]handed\s*\)/i.test(x.name));
  const marked = OFF_HAND.test(first.name) ? rest.find(x => base(x) === base(first) && !OFF_HAND.test(x.name)) || rest.find(x => !OFF_HAND.test(x.name)) : rest.find(x => OFF_HAND.test(x.name));
  if (marked) return { i: marked.i, keep: OFF_HAND.test(marked.name) || !!o.style };
  // another weapon, or a second one of the same: a second row with the very same name, or one row of which the sheet's
  // item list counts two or more ("Daggers x2"). "Dagger" beside "Dagger (thrown)" is one dagger written twice.
  const fits = x => o.dualWielder || (first.light && x.light);
  const other = rest.find(x => (base(x) !== base(first) || x.name === first.name) && fits(x));
  if (other) return { i: other.i, keep: !!o.style };
  return fits(first) && typeof o.count === "function" && o.count(base(first)) >= 2 ? { i: first.i, keep: !!o.style } : null;
}
// ----- traits a hand-filled sheet has from its people or its class -----
// Read from the people line (race) or a trait named as its own entry in the features text; the two class traits also come
// with the class level. The ids are the ones a built hero's features carry (engine/save-rules.js reads them).
const PEOPLE_TRAITS = [["gnome-cunning", /^(gnome|gnomish)$/i, "Gnome Cunning"], ["brave", /^halfling$/i, "Brave"], ["fey-ancestry", /^(elf|elven|drow)$/i, "Fey Ancestry"], ["dwarven-resilience", /^(dwarf|dwarven)$/i, "Dwarven Resilience"]];
function traits(sheet) {
  if (!sheet || sheet.build || sheet.role) return [];
  const level = id => require("./encounter-play.js").classLevel(sheet, id);
  const out = PEOPLE_TRAITS.filter(([, people, name]) => peopleIs(sheet, people) || named(sheet, name)).map(x => x[0]);
  if (level("barbarian") >= 2 || named(sheet, "Danger Sense")) out.push("danger-sense");
  if (level("rogue") >= 11 || named(sheet, "Reliable Talent")) out.push("reliable-talent");
  return out;
}
// Reliable Talent: on a check with a trained skill a die of 9 or lower counts as 10. Changes the roll's total and answers
// the words for the roll line ("" when nothing changed).
function reliableRoll(sheet, derived, skill, r) {
  if (!r || !Number.isFinite(r.nat) || r.nat >= 10) return "";
  const has = ((derived && derived.features) || []).some(f => f.id === "reliable-talent") || traits(sheet).includes("reliable-talent");
  const trained = !!(((derived && derived.skills) || {})[skill] || {}).proficient || (!!sheet && !sheet.build && Number((sheet.skills || {})[skill]) > 0);
  if (!has || !trained) return "";
  r.total += 10 - r.nat;
  return `Reliable Talent: the ${r.nat} counts as 10`;
}

// ----- words a child reads -----
// The third failed death save. wakes: nobody is out for good at this table (a friend helps them up, or the fight ends).
const fallenLine = (name, wakes) => (wakes ? `${name} is knocked out. A friend next to them can help them up, and they wake up when the fight is over.` : `${name} has fallen.`);
// What a spell button says it costs: the uses left, and the slot's level when it is a bigger slot than the spell needs.
const slotWords = (spellLevel, slotLevel, left) => (!slotLevel ? "As often as you like" : slotLevel > spellLevel ? `Uses a level ${slotLevel} slot` + (Number.isFinite(left) ? ` (${left} left)` : "") : Number.isFinite(left) ? left + " left" : "Level " + slotLevel + " slot");

// ----- talking a monster down -----
// Three ways to talk in a fight, each one action against one monster within 30 feet, a check of 12 or more, once for each
// monster in a fight whoever tries: calming (Persuasion) and soothing (Animal Handling) make it friendly until it is hurt or
// the fight ends; a trick (Deception) spoils its next attack. Who it cannot work on: a boss (calm, soothe), the undead
// (calm, soothe; a trick only on one with a mind), the mindless (all three), anything but an animal (soothe), and a
// creature that cannot be charmed.
const TALK = Object.freeze({ Persuasion: { key: "calm", charm: true }, Deception: { key: "trick", charm: false }, "Animal Handling": { key: "soothe", charm: true } });
const TALK_DC = 12, TALK_FEET = 30;
const NO_MIND = /zombie|skeleton|ooze|slime|jelly|pudding|golem|construct|animated|swarm|mold|fungus|scarecrow|snowman/i;
const UNDEAD_KIND = /zombie|skeleton|ghost|ghoul|wraith|wight|vampire|spirit|specter|banshee|reaper|undead|mummy|lich|horseman/i;
const ANIMAL = /\b(cat|wolf|wolves|bear|dog|hound|bat|rat|boar|horse|pony|eagle|hawk|owl|raven|crow|snake|serpent|lion|tiger|panther|ape|deer|stag|elk|reindeer|fox|goat|ram|spider|lizard|toad|frog|weasel|badger|beast|yeti|worg|warg|mastiff|mammoth|walrus|seal|penguin|hare|rabbit|squirrel|moose)s?\b/i;
// Why this way of talking cannot work on a creature ("" when it can). m: { name, boss, type, int, immune: [conditions] }.
function talkBlock(skill, m) {
  const rule = TALK[skill], name = String((m && m.name) || ""), type = String((m && m.type) || "").toLowerCase();
  if (!rule) return "It cannot be talked to that way.";
  const mindless = NO_MIND.test(name) || /ooze|construct|plant/.test(type) || (Number.isFinite(m.int) && m.int <= 2 && !/beast/.test(type) && !ANIMAL.test(name));
  const undead = /undead/.test(type) || UNDEAD_KIND.test(name), animal = /beast/.test(type) || ANIMAL.test(name);
  if (mindless) return "It cannot be talked to: it has no mind of its own.";
  if (rule.key === "soothe" && !animal) return "Only animals can be soothed.";
  if (rule.charm && m.boss) return "It cannot be calmed: it is too set on the fight.";
  if (rule.charm && undead) return "It cannot be calmed: the dead do not listen.";
  if (rule.charm && (m.immune || []).some(x => /charm/i.test(String(x)))) return "It cannot be calmed.";
  return "";
}
const AMMO = [[/crossbow/i, "bolt"], [/sling/i, "bullet"], [/blowgun/i, "needle"], [/bow/i, "arrow"]];
// What a weapon shoots ("arrow", "bolt"...), or "" when it needs no ammunition.
function ammoKind(name, line) {
  if (line && line.properties && !line.properties.includes("ammunition")) return "";
  const hit = AMMO.find(([re]) => re.test(String(name || "")));
  return hit ? hit[1] : "";
}
// A weapon that is thrown and then lies on the floor ("javelin", "dagger"...), or "".
const THROWN = ["light hammer", "javelin", "handaxe", "dagger", "trident", "spear", "dart"];
const thrownKind = name => THROWN.find(k => new RegExp("\\b" + k + "s?\\b", "i").test(String(name || ""))) || "";
// How many of a thing a hand-filled sheet's item text gives with a number ("Bolts x20", "20 crossbow bolts", "Javelins (4)",
// "javelins: 4"); null when the text does not count them. In doubt there is no count, and the game never says none are left:
// a number of containers ("1 quiver of arrows"), a price or weight ("10 gp dagger"), a range in brackets ("Dagger (20/60)")
// and a bonus ("+1 dagger") are not counts.
function countIn(text, word) {
  const w = String(word).replace(/\s+/g, "[ -]") + "s?", t = String(text ?? "");
  const NOT = "(?!(?:quivers?|cases?|pouch(?:es)?|bundles?|bags?|box(?:es)?|packs?|sheaths?|sets?|pairs?|of|gp|sp|cp|pp|ep|ft|feet|foot|lbs?|pounds?)\\b)";
  const after = new RegExp("\\b" + w + "\\b[ \\t]*(?:\\([ \\t]*(\\d{1,3})[ \\t]*\\)|(?:[x×:=][ \\t]*|\\bx[ \\t]*)(\\d{1,3})\\b(?![ \\t]*(?:/|gp|sp|cp|ft|lb)))", "i").exec(t);
  const before = after ? null : new RegExp("(?<![+\\-.\\d/(])\\b(\\d{1,3})[ \\t]*(?:x[ \\t]*)?(?:" + NOT + "[a-z]+[ \\t]+){0,2}" + NOT + w + "\\b", "i").exec(t);
  return after ? Number(after[1] || after[2]) : before ? Number(before[1]) : null;
}
// How many of them a hero carries: a builder's hero from its equipment, a hand-filled one from its item text; null: the sheet
// does not count them, so the game does not either.
function ammoCarried(sheet, kind) {
  const list = sheet && sheet.build && sheet.build.equipment;
  if (sheet && !sheet.build) return countIn(sheet.inventory, kind);
  if (!Array.isArray(list)) return null;
  let n = 0;
  for (const e of list) {
    const text = typeof e === "string" ? e : [e.id, e.name, e.baseItemId].filter(Boolean).join(" ");
    if (!new RegExp(kind, "i").test(text) || !/ammunition|arrows|bolts|bullets|needles/i.test(text)) continue;
    const each = /(\d+)(?!.*\d)/.exec(typeof e === "string" ? e : e.id || e.name || "");
    n += (each ? Number(each[1]) : 1) * ((typeof e === "object" && e.quantity) || 1);
  }
  return n;
}
// How far apart two tokens' centres are in squares, less their sizes (next to each other = 1).
function squaresApart(a, b, grid) {
  const sq = grid.squareSizePx ?? grid.width / grid.squaresAcross;
  return Math.max(Math.abs(a.x - b.x) * grid.width / sq, Math.abs(a.y - b.y) * grid.height / sq) - ((Number(a.size) || 1) - 1) / 2 - ((Number(b.size) || 1) - 1) / 2;
}
const within = (a, b, feet, grid) => squaresApart(a, b, grid) * 5 <= feet + EPS * 5;
// A move leaves the watcher's reach: in it before, out of it after. enters: the other way round (a polearm's reach).
const leaves = (from, to, watcher, reach, grid) => within(from, watcher, reach, grid) && !within(to, watcher, reach, grid);
const enters = (from, to, watcher, reach, grid) => !within(from, watcher, reach, grid) && within(to, watcher, reach, grid);
// The feet a straight move costs on a grid, diagonals counting as one square.
function moveFeet(from, to, grid) {
  const sq = grid.squareSizePx ?? grid.width / grid.squaresAcross;
  return Math.max(Math.abs(to.x - from.x) * grid.width / sq, Math.abs(to.y - from.y) * grid.height / sq) * 5;
}
// A monster's quiet feet and watchful eyes, from its abilities and skills when the profile has them.
function senses(profile) {
  const a = (profile && profile.abilities) || {}, skills = (profile && profile.skills) || {};
  const mod = v => (Number.isFinite(v) ? Math.floor((v - 10) / 2) : 0);
  const has = k => (Array.isArray(skills) ? skills.includes(k) : Object.hasOwn(skills, k));
  return { stealth: mod(a.dex) + (has("stealth") ? 2 : 0), passive: 10 + mod(a.wis) + (has("perception") ? 2 : 0) };
}
// Surprise: a creature that noticed none of the other side is surprised. quiet: the Stealth totals of the other side; a
// creature not sneaking is null and is always noticed.
const surprised = (passive, quiet) => quiet.length > 0 && quiet.every(total => Number.isFinite(total) && total > passive);
// The d8s of a paladin's smite from a slot of this level.
const smiteDice = level => Math.min(5, level + 1);
// Beams of a cantrip that fires more of them as the hero grows.
const beams = level => (level >= 17 ? 4 : level >= 11 ? 3 : level >= 5 ? 2 : 1);
// A damage expression without its added modifier (an off-hand attack); a penalty stays.
const noModifier = expr => String(expr).replace(/\+\d+$/, "");

module.exports = Object.freeze({ subclassWord, fallenLine, slotWords, traits, reliableRoll, TALK, TALK_DC, TALK_FEET, talkBlock, slug, feats, named, offHand, ammoKind, ammoCarried, thrownKind, countIn, squaresApart, within, leaves, enters, moveFeet, senses, surprised, smiteDice, beams, noModifier });
