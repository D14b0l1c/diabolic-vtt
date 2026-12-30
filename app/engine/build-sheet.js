"use strict";
// A sheet may carry an optional build record (see docs/derive-sheet.md). This module is the one place that connects such a
// sheet to the derived-sheet engine, for the server (on every save) and for the browser (through /engine/bundle.js):
//   cleanBuild   what a client sent, made safe and size-limited, or an error
//   repairStored a sheet stored before a rule of cleanBuild existed: its build cleaned and its numbers worked out again
//   catalogsFor  the catalogs deriveSheet reads: the SRD 5.1 files plus campaign and custom entries of the rules catalog
//   applyBuild   derive and write the flat sheet fields the rest of the tabletop uses; play state is only clamped
//   trackers / cleanPlay / restPlay   spell slots and limited-use features as counters of what has been used
//   overHands    the weapons and shields a build marks as held that two hands cannot hold
// Pure: no I/O, no clock, no randomness.
const { deriveSheet, toLegacySheet, heldHands, cleanOverrides, cleanRaceCustom, cleanUses, CONDITIONS } = require("./derive-sheet");
const { normalizeBuild, ABILITIES } = require("./character-build");
const Classes = require("./classes-2014");
const Homebrew = require("./homebrew-class");
const { normalizeDefinition } = require("./effects");
const { EXTRA_SUBCLASSES } = require("./feature-notes-2014");
const Origins = require("./content-origins");

const ABILITY_NAMES = { str: "Strength", dex: "Dexterity", con: "Constitution", int: "Intelligence", wis: "Wisdom", cha: "Charisma" };
const BUILD_LIMIT = 30000; // characters of JSON
const KEYS = ["version", "ruleset", "race", "backgroundId", "background", "baseAbilities", "abilityMethod", "advancement", "subclasses", "choices",
  "equipment", "spells", "feats", "features", "effects", "conditions", "custom", "origins", "overrides", "inventoryNotes"];
const EXTRA_KINDS = Object.freeze(["weapon", "armor", "item", "magic-item", "spell", "feat"]);
const UNSAFE = new Set(["__proto__", "constructor", "prototype"]);

// A deep copy of plain JSON data and nothing else. Over-long text is cut; anything that is not data is an error.
function plain(v, depth = 0) {
  if (v === null || typeof v === "boolean") return v;
  if (typeof v === "number") { if (!Number.isFinite(v)) throw new TypeError("Invalid number in build"); return v; }
  if (typeof v === "string") return v.slice(0, 2000);
  if (typeof v !== "object" || depth > 8) throw new TypeError("Invalid value in build");
  if (Array.isArray(v)) { if (v.length > 400) throw new RangeError("A list in the build is too long"); return v.map(x => plain(x === undefined ? null : x, depth + 1)); }
  const out = {}, keys = Object.keys(v);
  if (keys.length > 200) throw new RangeError("An object in the build is too large");
  for (const k of keys) {
    if (UNSAFE.has(k) || k.length > 80) throw new TypeError("Invalid key in build");
    if (v[k] !== undefined) out[k] = plain(v[k], depth + 1);
  }
  return out;
}

// ---- What each part of a build may hold. A check returns the value to keep, or undefined: a field that is not on these lists,
// or whose value is of the wrong kind or out of range, is left out. Every number is a whole number with a range, every text and
// list has a length, so nothing a client sends reaches the derived sheet unchecked. The ranges are those the rules catalog
// gives the same fields (rules-catalog.js FIELDS).
const ENTRY_ID = /^[A-Za-z0-9][A-Za-z0-9:_-]{0,159}$/; // the longest is an installed entry's: 80 for its collection, its kind and 60 of its own
const isObj = v => !!v && typeof v === "object" && !Array.isArray(v);
const int = (lo, hi) => v => (Number.isInteger(v) && v >= lo && v <= hi ? v : undefined);
const bool = v => (typeof v === "boolean" ? v : undefined);
const str = max => v => (typeof v === "string" && v.trim() ? v.slice(0, max) : undefined);
const id = v => (typeof v === "string" && ENTRY_ID.test(v) ? v : undefined);
const oneOf = (...options) => v => (options.includes(v) ? v : undefined);
const any = (...checks) => v => { for (const check of checks) { const x = check(v); if (x !== undefined) return x; } return undefined; };
const list = (count, check) => v => (Array.isArray(v) ? v.map(check).filter(x => x !== undefined).slice(0, count) : undefined);
const names = (count, max) => list(count, str(max));
const shape = parts => v => {
  if (!isObj(v)) return undefined;
  const out = {};
  for (const [k, check] of Object.entries(parts)) { if (v[k] == null) continue; const x = check(v[k]); if (x !== undefined) out[k] = x; }
  return out;
};
// an object with free keys: every key passes keyOk, every value its check
const table = (keyOk, check, max) => v => {
  if (!isObj(v)) return undefined;
  const out = {};
  for (const [k, x] of Object.entries(v)) { if (Object.keys(out).length >= max || !keyOk(k)) continue; const y = check(x); if (y !== undefined) out[k] = y; }
  return out;
};
const dice = any(v => (typeof v === "string" && /^(\d{1,2}d\d{1,3}|\d{1,3})$/.test(v) ? v : undefined), int(0, 999));
const bonus = int(-10, 10), ability = oneOf(...ABILITIES), classKey = k => Classes.isClass(k), word = max => k => new RegExp("^[A-Za-z][A-Za-z0-9-]{0," + (max - 1) + "}$").test(k);
const abilityMap = (lo, hi) => shape(Object.fromEntries(ABILITIES.map(k => [k, int(lo, hi)])));
const uses = v => cleanUses(v) || undefined;
// the numbers an item, a feat or a feature may add (docs/derive-sheet.md, "Inline and campaign entries")
// (and what its effects list says: item-effects.js)
const effects = list(60, v => (isObj(v) && !ContentEffects.check({ effects: [v] }).length ? plain(v) : undefined));
const BAG = { effects, acBonus: bonus, acBonusUnarmoredOnly: bool, attackBonus: bonus, damageBonus: bonus, damageBonusWeapons: list(20, id), saveBonus: bonus, abilityCheckBonus: bonus,
  initiativeBonus: bonus, speedBonus: int(-60, 60), hpMaxBonus: int(0, 100), hpPerLevel: int(0, 5), spellAttackBonus: bonus, spellDcBonus: bonus,
  abilityBonus: abilityMap(-4, 4), abilitySet: abilityMap(1, 30), resistances: names(20, 20), immunities: names(20, 20), vulnerabilities: names(20, 20), expertise: names(20, 30),
  spells: list(20, id), proficiencies: shape({ armor: names(20, 60), weapons: names(20, 60), tools: names(20, 60), skills: names(20, 30), saves: list(6, ability), languages: names(20, 40) }),
  senses: table(word(30), int(0, 1000), 8), speeds: table(word(30), int(0, 1000), 8), unarmoredAc: shape({ base: int(0, 30), abilities: list(3, ability), allowShield: bool }) };
const ITEM = { id, name: str(80), note: str(200), equipped: bool, attuned: bool, quantity: int(1, 9999), bonus, baseItemId: id, offHand: bool, proficient: bool,
  kind: oneOf("weapon", "armor", "shield", "melee", "ranged"), category: oneOf("simple", "martial", "light", "medium", "heavy", "shield"), damage: dice, damageType: str(20), properties: names(10, 30),
  range: v => (Array.isArray(v) && v.length === 2 && v.every(x => int(0, 5000)(x) !== undefined) ? [v[0], v[1]] : undefined), versatile: dice, baseAc: int(0, 30),
  dex: any(oneOf("full", "none", "max2", false), v => (typeof v === "string" && /^max\d$/.test(v) ? v : undefined), int(0, 10)), strength: int(0, 30), stealthDisadvantage: bool,
  attunement: bool, attunementBy: shape({ kind: oneOf("class", "race", "alignment", "spellcaster"), values: names(12, 30) }), charges: shape({ max: int(0, 999), roll: str(20), recharge: str(80) }),
  consumable: bool, ...BAG };
const FEAT = { id, name: str(80), prerequisite: str(200), uses, note: str(400), added: bool, ...BAG };
const FEATURE = { id, name: str(80), source: str(60), level: int(1, 20), uses, note: str(400), added: bool, values: table(word(30), any(int(-100000, 100000), str(60)), 12), ...BAG };
const SPELL = { id, name: str(80), classId: v => (Classes.isClass(v) ? v : undefined), source: v => (typeof v === "string" && /^[a-z][a-z0-9-]{0,39}$/.test(v) ? v : undefined), prepared: bool, arcanum: bool, anyList: bool,
  ability, level: int(0, 9), school: str(30), ritual: bool, concentration: bool, castingTime: str(160), range: str(80), components: names(3, 2), duration: str(80), classes: names(12, 30),
  description: names(10, 600), damage: dice, damageType: str(20), attack: oneOf("ranged", "melee"), save: ability, beams: bool, uses, note: str(400), added: bool };
// one inline entry: an object with at least an id or a name
const entry = parts => v => { const out = shape(parts)(v); return out && (out.id !== undefined || out.name !== undefined) ? out : undefined; };
const ref = parts => any(id, entry(parts)); // named by id, or given inline
const condition = any(oneOf("exhaustion", ...CONDITIONS), v => (isObj(v) && v.id === "exhaustion" ? { id: "exhaustion", ...(int(1, 6)(v.level) ? { level: v.level } : {}) } : isObj(v) && CONDITIONS.includes(v.id) ? { id: v.id } : undefined));
const ContentEffects = require("./content-effects");
const effect = v => { try { return normalizeDefinition(v); } catch { return undefined; } };
// one improvement: whole points on known abilities, two in all (one while the second is still to be chosen)
function cleanAsi(v) {
  if (!isObj(v)) return undefined;
  const out = {}; let total = 0;
  for (const k of ABILITIES) if (int(1, 2)(v[k]) !== undefined) { out[k] = v[k]; total += v[k]; }
  return total === 1 || total === 2 ? out : undefined;
}
const PARTS = {
  choices: shape({ skills: table(classKey, names(20, 30), 12), tools: table(classKey, names(20, 200), 12), languages: names(40, 40), options: table(classKey, table(word(40), names(30, 60), 30), 12) }),
  background: shape({ skillReplacements: names(4, 30), toolReplacements: names(4, 200), tools: names(4, 200), languages: names(4, 40) }),
  equipment: list(400, ref(ITEM)), spells: list(400, ref(SPELL)), feats: list(40, ref(FEAT)), features: list(40, ref(FEATURE)), conditions: list(20, condition), effects: list(32, effect),
  // campaign entries looked up before the catalogs. Subclasses and backgrounds are checked in full by the engine's own
  // catalogs (subclasses-2014.js, backgrounds-2014.js) each time the sheet is derived; here they are only counted.
  // A class made at home is one, whole (homebrew-class.js).
  custom: shape({ classes: list(1, v => Homebrew.clean(v) || undefined), weapons: list(40, entry(ITEM)), armor: list(40, entry(ITEM)), items: list(40, entry(ITEM)), spells: list(40, entry(SPELL)), feats: list(40, entry(FEAT)),
    features: list(40, entry(FEATURE)), subclasses: list(20, v => (isObj(v) ? v : undefined)), backgrounds: list(20, v => (isObj(v) ? v : undefined)) }),
};
function cleanBuild(raw) { return Classes.within(raw, () => cleaned(raw)); }
function cleaned(raw) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) throw new TypeError("Invalid build");
  const b = {};
  for (const k of KEYS) if (raw[k] !== undefined && raw[k] !== null) b[k] = plain(raw[k]);
  for (const k of ["equipment", "spells", "feats", "features", "conditions"]) if (b[k] !== undefined && !Array.isArray(b[k])) throw new TypeError("Invalid " + k);
  for (const k of ["choices", "custom", "background", "overrides"]) if (b[k] !== undefined && (typeof b[k] !== "object" || Array.isArray(b[k]))) throw new TypeError("Invalid " + k);
  for (const [k, check] of Object.entries(PARTS)) if (b[k] !== undefined) { const v = check(b[k]); if (v === undefined) delete b[k]; else b[k] = v; }
  if (b.origins !== undefined) { b.origins = Origins.clean(b.origins); if (!b.origins.length) delete b.origins; }
  // a class made at home stays only while the hero has a level in it
  if (b.custom && b.custom.classes && Array.isArray(b.advancement) && !b.custom.classes.some(c => b.advancement.some(e => isObj(e) && e.classId === c.id))) delete b.custom.classes;
  // Overrides: only the numbers the sheet and the builder offer to change, each a whole number in its range (OVERRIDES in
  // derive-sheet.js). Any other key or number is left out, so a sheet stored before this rule still saves.
  if (b.overrides) {
    if (Object.values(b.overrides).some(v => typeof v !== "number")) throw new TypeError("Invalid overrides");
    b.overrides = cleanOverrides(b.overrides);
    if (!Object.keys(b.overrides).length) delete b.overrides;
  }
  if (isObj(b.race)) {
    const r = b.race, race = { id: r.id };
    if (r.subraceId !== undefined) race.subraceId = r.subraceId;
    const picks = table(word(20), names(10, 60), 8)(r.choices), from = id(r.ref);
    if (picks) race.choices = picks;
    if (from !== undefined) race.ref = from;
    if (isObj(r.custom)) race.custom = cleanRaceCustom(r.custom);
    b.race = race;
  }
  if (isObj(b.baseAbilities)) b.baseAbilities = Object.fromEntries(ABILITIES.map(k => [k, b.baseAbilities[k]]));
  if (Array.isArray(b.advancement)) b.advancement = b.advancement.map(e => {
    if (!isObj(e)) return e; // normalizeBuild refuses it below
    const out = { classId: e.classId }, asi = cleanAsi(e.asi), feat = ref(FEAT)(e.feat);
    if (e.hpRoll != null) out.hpRoll = e.hpRoll;
    if (asi) out.asi = asi;
    if (feat !== undefined) out.feat = feat;
    return out;
  });
  if (b.abilityMethod !== undefined && !["standard", "point-buy", "manual"].includes(b.abilityMethod)) delete b.abilityMethod;
  if (b.inventoryNotes !== undefined && typeof b.inventoryNotes !== "string") delete b.inventoryNotes;
  normalizeBuild(b); // version, ruleset, race, classes, levels, base scores: throws on anything it does not accept
  if (JSON.stringify(b).length > BUILD_LIMIT) throw new RangeError("Character build is too large");
  return b;
}

// A spell from anywhere but the free rules, as those have theirs: the sheet, the fight and the "What does it do?" read a spell's `description`.
// The numbers filled in beside the text are put in the words of the free rules, each only when the text does not say it.
const SAVE_NAMES = { str: "Strength", dex: "Dexterity", con: "Constitution", int: "Intelligence", wis: "Wisdom", cha: "Charisma" };
function spellOf(spell, text) {
  const description = String(text || "").split(/\n\s*\n/).map(p => p.trim()).filter(Boolean), said = description.join(" ");
  const numbers = [spell.attack && `${spell.attack} spell attack`, SAVE_NAMES[spell.save] && `${SAVE_NAMES[spell.save]} saving throw`, spell.damage && spell.damageType && `${String(spell.damage).replace(/\s*([+-])\s*/, " $1 ")} ${spell.damageType} damage`]
    .filter(x => x && !said.includes(x));
  if (numbers.length) description.push("In numbers: " + numbers.join(", ") + ".");
  return description.length ? { ...spell, description } : spell;
}
// srd: the parsed files of app/catalogs/srd-5.1 by file name. extras: rules-catalog options (the shape GET /api/rules-catalog
// lists) from a campaign pack or added at the table; SRD options in it are skipped, the files are the source for those.
// A campaign or custom entry keeps its full id ("custom:weapon:moon-blade-k3x9q1"), so it can never shadow an SRD id.
function catalogsFor(srd, extras) {
  const f = n => (Array.isArray(srd && srd[n]) ? srd[n] : []);
  const out = { weapons: [...f("weapons")], armor: [...f("armor")], gear: [...f("gear")], tools: [...f("tools")], packs: [...f("packs")],
    magicItems: [...f("magic-items")], spells: [...f("spells")], feats: [...f("feats")], conditions: f("conditions"), subclasses: EXTRA_SUBCLASSES.map(x => ({ ...x })) };
  for (const o of Array.isArray(extras) ? extras : []) {
    if (!o || typeof o !== "object" || o.source === "srd" || typeof o.id !== "string") continue;
    const { kind, source, creator, collection, dmOnly, text, weaponKind, ...rest } = o;
    if (kind === "weapon") out.weapons.push({ ...rest, kind: weaponKind === "ranged" ? "ranged" : "melee" });
    else if (kind === "armor") out.armor.push(rest);
    // a plain campaign item goes with the magic items: that is where the engine reads an item's numbers from
    else if (kind === "item") { out.magicItems.push(rest); if (rest.tool) out.tools.push(rest); }
    else if (kind === "magic-item") out.magicItems.push(rest);
    else if (kind === "spell") out.spells.push(spellOf(rest, text));
    else if (kind === "feat") out.feats.push(rest);
  }
  return out;
}

// ---- Play state: what has been used. Derivation gives the maximum; the count used is kept and only brought into range.
// One entry per thing that runs out: {key, name, max, recharge, unit, group} with group "slot", "pact", "feature" or "spell".
function trackers(derived) {
  const out = [], seen = new Set(), sc = derived.spellcasting || {};
  const add = t => { if (!seen.has(t.key) && Number.isInteger(t.max) && t.max > 0) { seen.add(t.key); out.push(t); } };
  (sc.slots || []).forEach((n, i) => add({ key: "slot:" + (i + 1), name: "Level " + (i + 1) + " spell slots", max: n, recharge: "long-rest", unit: "", group: "slot", level: i + 1 }));
  if (sc.pact) add({ key: "pact", name: "Pact slots (level " + sc.pact.slotLevel + ")", max: sc.pact.count, recharge: sc.pact.recovery || "short-or-long-rest", unit: "", group: "pact", level: sc.pact.slotLevel });
  for (const x of derived.features || []) {
    if (!x.uses || (x.source === "class:warlock" && x.id === "pact-magic")) continue; // pact slots are tracked above
    add({ key: ("f:" + x.source + ":" + x.id).slice(0, 80), name: x.name, max: x.uses.max, recharge: x.uses.recharge || "long-rest", unit: x.uses.unit || "", group: "feature" });
  }
  for (const s of derived.spells || []) if (s.uses) add({ key: ("s:" + s.id).slice(0, 80), name: s.name, max: s.uses.max, recharge: s.uses.recharge || "long-rest", unit: "", group: "spell" });
  return out;
}
// play: {used: {key: count}}. Unknown keys are dropped, counts are clamped to 0..max, zero counts are not stored.
function cleanPlay(raw, derived) {
  const used = {}, given = raw && typeof raw === "object" && raw.used && typeof raw.used === "object" ? raw.used : {};
  for (const t of trackers(derived)) {
    const n = Math.round(Number(given[t.key]));
    if (Number.isFinite(n) && n > 0) used[t.key] = Math.min(n, t.max);
  }
  return { used };
}
// kind "long" clears everything; "short" clears what comes back on a short rest.
function restPlay(play, derived, kind) {
  const used = { ...cleanPlay(play, derived).used };
  for (const t of trackers(derived)) if (kind === "long" || t.recharge === "short-or-long-rest") delete used[t.key];
  return { used };
}

// Derive and write the flat fields the existing sheet stores. `sheet.build` must already be clean. Current hit points, temporary
// hit points, death saves and everything else that is play state stay as they are: hit points are only kept at or below the
// new maximum. Returns the derived sheet.
function applyBuild(sheet, catalogs) {
  const derived = deriveSheet(sheet.build, catalogs);
  Object.assign(sheet, toLegacySheet(derived, sheet.build));
  sheet.classes = derived.classes.map(c => ({ classId: c.id, level: c.level }));
  sheet.hp = Number.isFinite(sheet.hp) ? Math.min(sheet.hp, sheet.hpMax) : sheet.hpMax;
  sheet.play = cleanPlay(sheet.play, derived);
  return derived;
}
// A sheet as it was stored, perhaps before a rule of cleanBuild existed: its build is cleaned and, when that changed it or a
// stored number is not usable, the sheet is derived again. Throws when the build cannot be read at all; true when the sheet
// was changed. catalogs: a function giving the catalogs, called only when they are needed.
function repairStored(sheet, catalogs) {
  if (!sheet || typeof sheet !== "object" || sheet.build == null) return false;
  const build = cleanBuild(sheet.build);
  const sound = Number.isInteger(sheet.level) && sheet.level >= 1 && sheet.level <= 20 && Number.isFinite(sheet.hpMax) && Number.isFinite(sheet.hp) && Number.isFinite(sheet.ac) && !!sheet.rolls;
  // A sheet saved before the two-hands rule may hold more than two hands: it is worked out again, so its attacks are those of
  // what it can hold and the rest is listed as carried. The build itself is kept as saved; nothing is removed.
  if (sound && sameData(build, sheet.build) && !overHands(build, catalogs()).length) return false;
  sheet.build = build;
  applyBuild(sheet, catalogs());
  return true;
}
// The names of the weapons and shields a build marks as held (or worn) that do not fit in two hands, in the order the derived
// sheet puts them away (derive-sheet.js, fitHands). An empty list when everything fits.
function overHands(build, catalogs) {
  const b = build && typeof build === "object" ? build : {};
  return heldHands(b.equipment, catalogs, b.custom).entries.filter(x => x.over).map(x => x.name);
}
function sameData(a, b) {
  if (a === b) return true;
  if (!a || !b || typeof a !== "object" || typeof b !== "object" || Array.isArray(a) !== Array.isArray(b)) return false;
  const keys = Object.keys(a);
  return keys.length === Object.keys(b).length && keys.every(k => Object.hasOwn(b, k) && sameData(a[k], b[k]));
}
// One more level in the starting class (the party-wide "+1 level"); the player can move it to another class in the builder.
function levelUp(build) {
  if (build.advancement.length >= 20) return build;
  return { ...build, advancement: [...build.advancement, { classId: build.advancement[0].classId }] };
}
// The build with its class levels set to `rows` ([{ classId, level }]): the class editor of a sheet that has a build. Levels a
// class keeps stay as they are, with their hit point rolls and improvements; the last levels gained go first, new ones are added
// at the end. What belonged to a class that is gone (subclass, class picks, class spells) goes with it.
function setClassLevels(build, rows) {
  if (!Array.isArray(rows) || !rows.length) throw new TypeError("Invalid classes");
  const want = new Map();
  for (const r of rows) {
    if (!r || typeof r.classId !== "string" || !Number.isInteger(r.level) || r.level < 1 || want.has(r.classId)) throw new RangeError("Invalid class level");
    want.set(r.classId, r.level);
  }
  if ([...want.values()].reduce((n, v) => n + v, 0) > 20) throw new RangeError("Total class level cannot exceed 20");
  const b = plain(build), have = new Map(), first = b.advancement[0], kept = [];
  for (const e of b.advancement) { const n = have.get(e.classId) || 0; if (n < (want.get(e.classId) || 0)) { kept.push(e); have.set(e.classId, n + 1); } }
  for (const [classId, level] of want) for (let n = have.get(classId) || 0; n < level; n++) kept.push({ classId });
  if (kept[0] !== first) delete kept[0].hpRoll; // level 1 always takes the full die
  b.advancement = kept;
  const gone = id => !want.has(id);
  if (b.subclasses && typeof b.subclasses === "object") for (const id of Object.keys(b.subclasses)) if (gone(id)) delete b.subclasses[id];
  for (const part of ["skills", "tools", "options"]) if (b.choices && b.choices[part] && typeof b.choices[part] === "object") for (const id of Object.keys(b.choices[part])) if (gone(id)) delete b.choices[part][id];
  if (Array.isArray(b.spells)) b.spells = b.spells.filter(s => !(s && typeof s === "object" && s.classId && gone(s.classId)));
  return b;
}

// What is another number on the sheet `now` than on the sheet `was`, in words: ["Armor Class 15 → 17", ...]. Two sheets worked out from the
// same build differ only when what the rules, the campaign or a homebrew collection say is another. The names of the attacks both have are compared too.
function numbersChanged(was, now) {
  const out = [], o = v => (v && typeof v === "object" ? v : {}), put = (what, a, b) => { if (a !== b && (Number.isFinite(b) || typeof b === "string") && (Number.isFinite(a) || typeof a === "string")) out.push(`${what} ${a} \u2192 ${b}`); };
  put("Armor Class", was.ac, now.ac); put("hit point maximum", was.hpMax, now.hpMax); put("speed", was.speed, now.speed);
  for (const k of Object.keys(ABILITY_NAMES)) put(ABILITY_NAMES[k], o(was.abil)[k], o(now.abil)[k]);
  const a = o(was.rolls), b = o(now.rolls); put("initiative", a.init, b.init); put("spell attack", a.spell, b.spell);
  for (const k of Object.keys(ABILITY_NAMES)) put(ABILITY_NAMES[k] + " save", o(a.saves)[k], o(b.saves)[k]);
  for (const k of Object.keys(o(b.skills))) put(k, o(a.skills)[k], b.skills[k]);
  const rows = s => (Array.isArray(s.attacks) ? s.attacks : []), before = new Map(rows(was).map(r => [r.name, r])), after = new Map(rows(now).map(r => [r.name, r]));
  for (const [name, r] of after) { const x = before.get(name); if (!x) { out.push(name + " is a new attack"); continue; } put(name + " to hit", x.hit, r.hit); put(name + " damage", x.dmg, r.dmg); }
  for (const name of before.keys()) if (!after.has(name)) out.push(name + " is no attack any more");
  return out;
}

module.exports = { numbersChanged, BUILD_LIMIT, EXTRA_KINDS, cleanBuild, repairStored, overHands, catalogsFor, applyBuild, trackers, cleanPlay, restPlay, levelUp, setClassLevels };
