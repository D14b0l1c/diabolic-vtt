"use strict";
// What a hero without a build record (a hand-filled or quick-made sheet) has chosen as it grew: sheet.growth. The numbers of
// such a sheet stay the ones written on it; this is only what the rules engine cannot read from a class list:
//   subclasses   { classId: subclassId }                 the path, domain, circle... of each class
//   custom       [{ id, classId, name }]                 a subclass typed by name, because the game does not list it
//   options      { classId: { kind: [id] } }             fighting style, expertise, metamagic, invocations...
//   feats        [id | { name, note, uses, added }]      feats taken, from the catalog or written by hand
//   features     [{ id, name, note, uses, added }]       features added by hand from a rulebook
//   spells       [{ id | name, level, ..., added }]      spells that belong to no class of the hero (a feat's, an item's)
// build parts of the same names carry the same things for a hero made with the guided builder, so both kinds are seen by the
// derived-sheet engine in one way (hero-spells.js buildOf). A hero whose sheet only names its subclass in its text is read
// from that text, so its subclass features work before anybody chose anything. Pure: no I/O, no clock, no randomness.
const { createCatalog, subclassUnlocks, unlockOf } = require("./subclasses-2014");
const { EXTRA_SUBCLASSES } = require("./feature-notes-2014");
const { CLASSES } = require("./character-build");
const Options = require("./class-options-2014");

const isObj = v => !!v && typeof v === "object" && !Array.isArray(v);
const slug = s => String(s || "").toLowerCase().replace(/['’]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const SLUG = /^[a-z0-9][a-z0-9-]{0,79}$/;
const text = (v, max) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, max) : "");
const RECHARGE = ["long-rest", "short-or-long-rest"];
const KINDS = Object.freeze(["feature", "feat", "spell", "skill", "proficiency", "language", "other"]);
const LIMITS = Object.freeze({ name: 80, note: 400, added: 40, uses: 20 });

function uses(v) {
  if (!isObj(v) || !Number.isInteger(v.max) || v.max < 1 || v.max > LIMITS.uses) return null;
  return { max: v.max, recharge: RECHARGE.includes(v.recharge) ? v.recharge : "long-rest" };
}
// One thing written by hand: a feature or a feat. id: its own, or made from the name.
function entry(v) {
  if (typeof v === "string") return SLUG.test(v) || /^[A-Za-z0-9][A-Za-z0-9:_-]{0,119}$/.test(v) ? v : null;
  if (!isObj(v)) return null;
  const name = text(v.name, LIMITS.name), id = typeof v.id === "string" && /^[A-Za-z0-9][A-Za-z0-9:_-]{0,119}$/.test(v.id) ? v.id : slug(name).slice(0, 60);
  if (!name || !id) return null;
  const u = uses(v.uses), note = text(v.note, LIMITS.note), g = isObj(v.grant) && ["skill", "expertise", "language", "proficiency", "other"].includes(v.grant.kind) && text(v.grant.value, 60) ? { kind: v.grant.kind, value: text(v.grant.value, 60), ...(Number.isInteger(v.grant.was) && v.grant.was >= 0 && v.grant.was <= 2 ? { was: v.grant.was } : {}) } : null;
  return { id, name, ...(note ? { note } : {}), ...(u ? { uses: u } : {}), ...(v.added === true ? { added: true } : {}), ...(Number.isInteger(v.level) && v.level >= 1 && v.level <= 20 ? { level: v.level } : {}), ...(g ? { grant: g } : {}) };
}
function spell(v) {
  if (!isObj(v)) return null;
  const name = text(v.name, LIMITS.name), id = typeof v.id === "string" && /^[A-Za-z0-9][A-Za-z0-9:_-]{0,119}$/.test(v.id) ? v.id : slug(name).slice(0, 60);
  if (!id) return null;
  const u = uses(v.uses), note = text(v.note, LIMITS.note), level = Number.isInteger(v.level) && v.level >= 0 && v.level <= 9 ? v.level : undefined;
  return { id, ...(name ? { name } : {}), ...(level !== undefined ? { level } : {}), ...(note ? { note } : {}), ...(u ? { uses: u } : {}), ...(v.added === true ? { added: true } : {}),
    ...(["int", "wis", "cha"].includes(v.ability) ? { ability: v.ability } : {}), ...(["1 action", "1 bonus action", "1 reaction"].includes(v.castingTime) ? { castingTime: v.castingTime } : {}), ...(note && name ? { description: [note] } : {}) };
}
// What a client or a stored sheet holds as growth, made safe. null when nothing is left.
function clean(raw) {
  if (!isObj(raw)) return null;
  const out = {};
  const subclasses = {}, options = {};
  for (const id of CLASSES) {
    const s = isObj(raw.subclasses) ? raw.subclasses[id] : null;
    if (typeof s === "string" && SLUG.test(s)) subclasses[id] = s;
    const o = isObj(raw.options) ? raw.options[id] : null;
    if (isObj(o)) {
      const kinds = {};
      for (const [k, list] of Object.entries(o).slice(0, 30)) if (/^[A-Za-z][A-Za-z0-9-]{0,39}$/.test(k) && Array.isArray(list)) { const got = [...new Set(list.map(x => text(x, 60)).filter(Boolean))].slice(0, 30); if (got.length) kinds[k] = got; }
      if (Object.keys(kinds).length) options[id] = kinds;
    }
  }
  const custom = (Array.isArray(raw.custom) ? raw.custom : []).map(c => (isObj(c) && CLASSES.includes(c.classId) && typeof c.id === "string" && SLUG.test(c.id) && text(c.name, 100) ? { id: c.id, classId: c.classId, name: text(c.name, 100) } : null)).filter(Boolean).slice(0, 12);
  const feats = (Array.isArray(raw.feats) ? raw.feats : []).map(entry).filter(Boolean).slice(0, LIMITS.added);
  const features = (Array.isArray(raw.features) ? raw.features : []).map(entry).filter(x => x && typeof x === "object").slice(0, LIMITS.added);
  const spells = (Array.isArray(raw.spells) ? raw.spells : []).map(spell).filter(Boolean).slice(0, LIMITS.added);
  if (Object.keys(subclasses).length) out.subclasses = subclasses;
  if (Object.keys(options).length) out.options = options;
  if (custom.length) out.custom = custom;
  if (feats.length) out.feats = feats;
  if (features.length) out.features = features;
  if (spells.length) out.spells = spells;
  return out; // an empty record still says: this hero's features are counted on its sheet
}

// ---- subclasses
// Every subclass the game can name for a class: the built-in ones, the extra ones and those typed for this hero.
function subclassList(classId, custom) {
  const typed = (Array.isArray(custom) ? custom : []).filter(c => c && c.classId === classId).map(customDefinition);
  try { return createCatalog([...EXTRA_SUBCLASSES, ...typed]).list(classId); } catch { return createCatalog(EXTRA_SUBCLASSES).list(classId); }
}
// a subclass known only by its name: it is listed on the sheet, and its features are added from the rulebook by hand
const customDefinition = c => ({ id: c.id, classId: c.classId, name: c.name, features: { [unlockOf(c.classId)]: [c.name] } });
// The subclass a sheet's own words name, for a hero nobody chose one for: the subclass's name, or the features it starts with.
function guessSubclass(sheet, classId) {
  const words = " " + [sheet && sheet.features, sheet && sheet.cls, sheet && sheet.features2].filter(v => typeof v === "string").join("\n").toLowerCase().replace(/['’]/g, "") + " ";
  const list = subclassList(classId);
  const named = list.find(s => words.includes(s.name.toLowerCase().replace(/['’]/g, "")));
  if (named) return named.id;
  // a feature only that subclass has (names every subclass of the class starts with, such as "Bonus Proficiencies", tell nothing)
  const first = s => (s.features[s.unlock] || []).map(n => n.toLowerCase().replace(/['’]/g, ""));
  const told = list.filter(s => first(s).some(n => words.includes(n) && list.filter(o => first(o).includes(n)).length === 1));
  return told.length === 1 ? told[0].id : null;
}
// classId -> subclassId for the classes of the sheet that have reached the level a subclass is chosen at
function subclassesOf(sheet) {
  const growth = isObj(sheet && sheet.growth) ? sheet.growth : {}, out = {};
  for (const c of Array.isArray(sheet && sheet.classes) ? sheet.classes : []) {
    if (!c || !Object.hasOwn(subclassUnlocks, c.classId) || !(c.level >= subclassUnlocks[c.classId])) continue;
    const id = (isObj(growth.subclasses) && growth.subclasses[c.classId]) || guessSubclass(sheet, c.classId);
    if (id && subclassList(c.classId, growth.custom).some(s => s.id === id)) out[c.classId] = id;
  }
  return out;
}
// The parts of a build record a hand-filled hero's growth stands for (hero-spells.js buildOf adds classes and scores).
function buildParts(sheet) {
  const growth = isObj(sheet && sheet.growth) ? sheet.growth : {}, out = {};
  const subclasses = subclassesOf(sheet);
  if (Object.keys(subclasses).length) out.subclasses = subclasses;
  // the options of each class: the ones chosen, and for a kind nobody chose yet the ones the sheet's own words name
  const options = isObj(growth.options) ? JSON.parse(JSON.stringify(growth.options)) : {}, words = " " + String((sheet && sheet.features) || "").toLowerCase().replace(/['’]/g, "") + " ";
  for (const c of Array.isArray(sheet && sheet.classes) ? sheet.classes : []) {
    if (!c || !CLASSES.includes(c.classId) || !Number.isInteger(c.level)) continue;
    const due = {};
    for (let l = 1; l <= Math.min(20, c.level); l++) for (const o of Options.optionsDueAt(c.classId, l, subclasses[c.classId] || null)) due[o.kind] = (due[o.kind] || 0) + o.count;
    for (const [kind, count] of Object.entries(due)) {
      if (!Options.optionKinds.includes(kind) || ((options[c.classId] || {})[kind] || []).length) continue;
      const named = Options.optionList(kind, kind === "fighting-style" ? { classId: c.classId } : {}).filter(o => new RegExp("[^a-z]" + o.name.toLowerCase().replace(/['’]/g, "").replace(/[^a-z0-9]+/g, "[^a-z0-9]+") + "[^a-z]").test(words)).slice(0, count).map(o => o.id);
      if (named.length) options[c.classId] = { ...(options[c.classId] || {}), [kind]: named };
    }
  }
  if (Object.keys(options).length) out.choices = { options };
  if (Array.isArray(growth.feats) && growth.feats.length) out.feats = growth.feats.map(f => (typeof f === "string" ? f : { ...f }));
  if (Array.isArray(growth.features) && growth.features.length) out.features = growth.features.map(f => ({ ...f, source: "added" }));
  const typed = (Array.isArray(growth.custom) ? growth.custom : []).filter(c => subclasses[c.classId] === c.id).map(customDefinition);
  if (typed.length) out.custom = { subclasses: typed };
  out.spells = (Array.isArray(growth.spells) ? growth.spells : []).map(s => ({ ...s, source: "added" }));
  return out;
}

module.exports = Object.freeze({ KINDS, LIMITS, RECHARGE, slug, clean, entry, spell, uses, subclassList, customDefinition, guessSubclass, subclassesOf, buildParts });
