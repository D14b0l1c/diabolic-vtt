"use strict";
// "Add from the rulebooks": a player adds a feature, a feat, a spell, a skill, a language or another proficiency to their own
// hero, from the game's rules catalog or written by hand from a book they own, and can take back what was added this way.
//   options(sheet, catalogs)        everything the catalog can offer this hero, as one list to search, and what was added
//   add(sheet, catalogs, entry)     the sheet with the thing added (to be cleaned by the caller, like any saved sheet)
//   remove(sheet, catalogs, key)    the sheet without something added before
// A hero of the guided builder keeps these in its build record (features, feats, spells), where the derived sheet reads
// them; a hand-filled hero keeps them in sheet.growth (engine/hero-growth.js) and gets a line in the box they belong to.
// With uses, a feature gets a counter; a spell is cast with the hero's slots, or with uses of its own when it has no slots.
// Nothing here holds rulebook text: by hand, the player writes the line they want to remember. Pure: no I/O.
const Growth = require("./hero-growth");
const Notes = require("./feature-notes-2014");
const Classes = require("./classes-2014");
const HeroSpells = require("./hero-spells");

const SKILLS = Classes.listClasses().find(c => c.id === "bard").skills;
const LANGUAGES = ["Common", "Dwarvish", "Elvish", "Giant", "Gnomish", "Goblin", "Halfling", "Orc", "Abyssal", "Celestial", "Draconic", "Deep Speech", "Infernal", "Primordial", "Sylvan", "Undercommon"];
const Spellcasting = require("./spellcasting-2014");
const knowsSpells = id => Spellcasting.knownLimits(id, 1).mode === "known";
const isObj = v => !!v && typeof v === "object" && !Array.isArray(v);
const clone = v => JSON.parse(JSON.stringify(v));
const lower = s => String(s || "").toLowerCase();
const text = (v, max) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, max) : "");
const usesText = u => (u ? " (" + u.max + " / " + String(u.recharge).replace(/-/g, " ") + ")" : "");
const casts = id => !!Classes.getClass(id).spellAbility;
const classRows = sheet => (Array.isArray(sheet && sheet.classes) ? sheet.classes : []).filter(c => c && Classes.isClass(c.classId) && Number.isInteger(c.level));

// What was added by hand or from the catalog with this tool, each with the key remove() takes.
function added(sheet, catalogs) {
  const known = id => (Array.isArray(catalogs && catalogs.spells) ? catalogs.spells : []).find(x => x.id === id);
  const from = sheet.build ? { features: sheet.build.features, feats: sheet.build.feats, spells: sheet.build.spells } : { ...(isObj(sheet.growth) ? sheet.growth : {}), spells: [...((isObj(sheet.growth) && sheet.growth.spells) || []), ...((isObj(sheet.casting) && sheet.casting.spells) || [])] };
  const out = [];
  for (const [part, kind] of [["features", "feature"], ["feats", "feat"], ["spells", "spell"]]) for (const x of Array.isArray(from[part]) ? from[part] : [])
    if (isObj(x) && x.added === true) out.push({ key: kind + ":" + x.id, kind, name: x.name || (kind === "spell" && known(x.id) ? known(x.id).name : Growth.slug(x.id).replace(/-/g, " ")), ...(x.note ? { note: x.note } : {}), ...(x.uses ? { uses: x.uses } : {}) });
  return out;
}
// The pick list: { list: [{ ref, kind, name, note, level? }], added, classes, casts }.
function options(sheet, catalogs) {
  const rows = classRows(sheet), list = [], seen = new Set();
  const push = o => { if (!seen.has(o.ref)) { seen.add(o.ref); list.push(o); } };
  // the features of the hero's own classes and subclasses, at every level
  const subs = sheet.build ? (sheet.build.subclasses || {}) : Growth.subclassesOf(sheet);
  for (const r of rows) {
    const def = Classes.getClass(r.classId);
    for (const step of Classes.classProgress(r.classId, 20).progression) for (const name of step.features) if (!/ improvements?$/.test(name))
      push({ ref: "feature:" + r.classId + ":" + Growth.slug(name), kind: "feature", name, note: Notes.note(Growth.slug(name), r.classId), level: step.level, from: def.name + " " + step.level });
    for (const s of Growth.subclassList(r.classId, isObj(sheet.growth) ? sheet.growth.custom : [])) for (const [level, names] of Object.entries(s.features)) for (const name of names)
      push({ ref: "feature:" + r.classId + ":" + s.id + ":" + Growth.slug(name), kind: "feature", name, note: Notes.note(Growth.slug(name), r.classId), level: Number(level), from: s.name + " " + level, ...(subs[r.classId] === s.id ? {} : { other: true }) });
  }
  for (const f of Array.isArray(catalogs && catalogs.feats) ? catalogs.feats : []) push({ ref: "feat:" + f.id, kind: "feat", name: f.name, note: text(f.prerequisite ? "Needs: " + f.prerequisite : f.note || "", 200) });
  for (const s of Array.isArray(catalogs && catalogs.spells) ? catalogs.spells : []) push({ ref: "spell:" + s.id, kind: "spell", name: s.name, level: s.level, note: (s.level ? "Level " + s.level : "Cantrip") + " · " + (s.classes || []).join(", "), mine: rows.some(r => Spellcasting.onList(s, r.classId)) });
  for (const n of SKILLS) push({ ref: "skill:" + n, kind: "skill", name: n, note: "Skill" });
  for (const n of LANGUAGES) push({ ref: "language:" + n, kind: "language", name: n, note: "Language" });
  return { list, added: added(sheet, catalogs), classes: rows.map(r => ({ classId: r.classId, name: Classes.getClass(r.classId).name, level: r.level })), casts: rows.some(r => casts(r.classId)) };
}

// entry: { ref } for something of the list, or by hand { kind, name, note?, uses?: { max, recharge }, level? (a spell's),
// expertise? (a skill) }. Answers { sheet, name, where } or throws an Error in words for the player.
function add(sheet, catalogs, entry) {
  if (!isObj(sheet) || sheet.role) throw new Error("Only a hero can add from the rulebooks.");
  if (!isObj(entry)) throw new Error("Say what to add.");
  const next = clone(sheet), built = !!sheet.build, growth = built ? null : clone(isObj(sheet.growth) ? sheet.growth : {});
  const ref = typeof entry.ref === "string" ? entry.ref : "", colon = ref.indexOf(":"), refKind = colon > 0 ? ref.slice(0, colon) : "", refId = colon > 0 ? ref.slice(colon + 1) : "";
  const kind = refKind || (Growth.KINDS.includes(entry.kind) ? entry.kind : "");
  if (!kind) throw new Error("Choose what kind of thing it is.");
  const uses = Growth.uses(entry.uses), note = text(entry.note, Growth.LIMITS.note);
  let name = text(entry.name, Growth.LIMITS.name);
  const have = added(sheet, catalogs);
  if (have.length >= Growth.LIMITS.added) throw new Error("This hero already has " + Growth.LIMITS.added + " added things. Remove one first.");
  const line = (field, words, max = 6000) => { next[field] = (String(next[field] || "").trimEnd() + "\n" + words).trim().slice(0, max); };
  const unique = (id, list) => { let out = id, n = 2; while (list.some(x => (isObj(x) ? x.id : x) === out)) out = id + "-" + n++; return out; };
  const feature = extra => {
    if (!name) throw new Error("Give it a name.");
    const part = built ? (next.build.features = [...(next.build.features || [])]) : (growth.features = [...(growth.features || [])]);
    const item = { id: unique(Growth.slug(name).slice(0, 50) || "feature", part), name, ...(note ? { note } : {}), ...(uses ? { uses } : {}), added: true, ...(built ? { source: "added" } : {}), ...extra };
    part.push(item);
    return item;
  };

  if (kind === "feature" || kind === "other") {
    if (refId) { // a class or subclass feature of the list: its name and its one line
      const found = options(sheet, catalogs).list.find(o => o.ref === ref);
      if (!found) throw new Error("That feature is not in the list.");
      name = found.name;
      const item = feature(found.note && !note ? { note: found.note } : {});
      if (!built) line("features", item.name + usesText(item.uses) + (item.note ? ": " + item.note : ""));
    } else {
      const item = feature({});
      if (!built) line("features", item.name + usesText(item.uses) + (item.note ? ": " + item.note : ""));
    }
    return finish(have, next, growth, name, "Features & Traits");
  }
  if (kind === "feat") {
    const def = refId ? (Array.isArray(catalogs && catalogs.feats) ? catalogs.feats : []).find(f => f.id === refId) : null;
    if (refId && !def) throw new Error("That feat is not in the list.");
    if (!def && !name) throw new Error("Give the feat a name.");
    const part = built ? (next.build.feats = [...(next.build.feats || [])]) : (growth.feats = [...(growth.feats || [])]);
    if (def && part.some(x => (isObj(x) ? x.id : x) === def.id)) throw new Error(def.name + " is already on this hero.");
    const item = def ? { id: def.id, name: def.name, ...(note ? { note } : {}), added: true } : { id: unique(Growth.slug(name).slice(0, 50) || "feat", part), name, ...(note ? { note } : {}), ...(uses ? { uses } : {}), added: true };
    part.push(item);
    if (!built) line("features", "Feat: " + item.name + usesText(item.uses) + (item.note ? ": " + item.note : ""));
    return finish(have, next, growth, item.name, "Features & Traits");
  }
  if (kind === "spell") {
    const def = refId ? (Array.isArray(catalogs && catalogs.spells) ? catalogs.spells : []).find(s => s.id === refId) : null;
    if (refId && !def) throw new Error("That spell is not in the list.");
    if (!def && !name) throw new Error("Give the spell a name.");
    const level = def ? def.level : Number.isInteger(entry.level) && entry.level >= 0 && entry.level <= 9 ? entry.level : 0;
    const rows = classRows(sheet).filter(r => casts(r.classId));
    const caster = rows.find(r => r.classId === entry.classId) || (def && rows.find(r => (def.classes || []).includes(r.classId))) || rows[0] || null;
    const id = def ? def.id : Growth.slug(name).slice(0, 50) || "spell", mine = built ? (next.build.spells || []) : [...((isObj(next.casting) && next.casting.spells) || []), ...(growth.spells || [])];
    if (mine.some(s => (isObj(s) ? s.id : s) === id)) throw new Error((def ? def.name : name) + " is already on this hero.");
    const hand = def ? {} : { name, level, castingTime: "1 action", ...(note ? { note, description: [note] } : {}) };
    let item;
    if (caster) item = { id, classId: caster.classId, ...hand, ...(level > 0 && !knowsSpells(caster.classId) ? { prepared: true } : {}), ...(!def || !(def.classes || []).includes(caster.classId) ? { anyList: true } : {}), ...(uses ? { uses } : {}), added: true };
    // a hero with no spell slots casts it a number of times a day: once, when nothing else was said
    else item = { id, ...hand, ability: ["int", "wis", "cha"].includes(sheet.spellAbil) ? sheet.spellAbil : "int", ...(level > 0 ? { uses: uses || { max: 1, recharge: "long-rest" } } : {}), added: true, ...(built ? { source: "added" } : {}) };
    if (built) next.build.spells = [...(next.build.spells || []), item];
    else if (caster) next.casting = { spells: [...((isObj(next.casting) && next.casting.spells) || []), item] };
    else growth.spells = [...(growth.spells || []), item];
    if (!built) line("spells", "Added: " + (def ? def.name : name) + (level ? " (level " + level + ")" : " (cantrip)") + usesText(item.uses && !caster ? item.uses : null) + (note ? ": " + note : ""));
    return finish(have, next, growth, def ? def.name : name, "Spells");
  }
  // a skill, a language or another proficiency
  const value = refId || name;
  if (!value) throw new Error("Give it a name.");
  const skill = kind === "skill" ? SKILLS.find(n => lower(n) === lower(value)) : null;
  if (kind === "skill" && !skill) throw new Error("That is not one of the skills on the sheet.");
  const expert = kind === "skill" && entry.expertise === true, label = kind === "skill" ? "Skill" : kind === "language" ? "Language" : "Proficiency";
  name = label + ": " + (skill || text(value, 40)) + (expert ? " (expertise)" : "");
  if (have.some(x => x.name === name)) throw new Error(name + " is already added.");
  if (built) {
    const bag = kind === "skill" ? (expert ? { expertise: [skill], proficiencies: { skills: [skill] } } : { proficiencies: { skills: [skill] } }) : kind === "language" ? { proficiencies: { languages: [text(value, 40)] } } : { proficiencies: { tools: [text(value, 60)] } };
    feature(bag);
  } else {
    const was = kind === "skill" ? Number((sheet.skills || {})[skill]) || 0 : 0;
    feature({ grant: { kind: expert ? "expertise" : kind, value: skill || text(value, 40), ...(kind === "skill" ? { was } : {}) } });
    if (kind === "skill") next.skills = { ...(next.skills || {}), [skill]: Math.max(was, expert ? 2 : 1) };
    else next.profs = addWord(next.profs, kind === "language" ? "Languages" : "Other", text(value, 40));
  }
  return finish(have, next, growth, name, kind === "skill" ? "Skills" : "Other Proficiencies & Languages");
}
function finish(have, next, growth, name, where) {
  if (growth) next.growth = Growth.clean(growth);
  // one of a name: the line it wrote on the sheet is found again by that name when it is removed
  if (have.some(x => lower(x.name) === lower(name))) throw new Error(name + " is already on this hero.");
  return { sheet: next, name, where };
}
function addWord(box, label, word) {
  const lines = String(box || "").split("\n").filter(l => l.trim()), i = lines.findIndex(l => lower(l).startsWith(lower(label) + ":"));
  if (i >= 0) lines[i] = lines[i].replace(/\s*$/, "") + ", " + word; else lines.push(label + ": " + word);
  return lines.join("\n").slice(0, 1500);
}
function dropWord(box, word) {
  return String(box || "").split("\n").map(l => { const at = l.indexOf(":"); if (at < 0) return l; const rest = l.slice(at + 1).split(",").map(x => x.trim()).filter(x => x && lower(x) !== lower(word)); return rest.length ? l.slice(0, at + 1) + " " + rest.join(", ") : ""; }).filter(l => l.trim()).join("\n");
}
// the line add() wrote in a text box of a hand-filled sheet goes with the thing
const dropLine = (box, starts) => String(box || "").split("\n").filter(l => !starts.some(s => lower(l).startsWith(lower(s)))).join("\n");

function remove(sheet, catalogs, key) {
  const found = added(sheet, catalogs).find(x => x.key === key);
  if (!found) throw new Error("That is not something added from the rulebooks.");
  const next = clone(sheet), id = key.slice(key.indexOf(":") + 1), part = found.kind === "feature" ? "features" : found.kind === "feat" ? "feats" : "spells";
  const without = list => (Array.isArray(list) ? list : []).filter(x => !(isObj(x) && x.added === true && x.id === id));
  if (sheet.build) { next.build[part] = without(next.build[part]); return { sheet: next, name: found.name }; }
  const growth = clone(isObj(sheet.growth) ? sheet.growth : {}), item = (growth[part] || []).find(x => isObj(x) && x.added === true && x.id === id);
  growth[part] = without(growth[part]);
  if (part === "spells" && isObj(next.casting)) next.casting = { spells: without(next.casting.spells) };
  if (item && item.grant) {
    if (item.grant.kind === "skill" || item.grant.kind === "expertise") next.skills = { ...(next.skills || {}), [item.grant.value]: Number(item.grant.was) || 0 };
    else next.profs = dropWord(next.profs, item.grant.value);
  }
  if (part === "spells") next.spells = dropLine(next.spells, ["Added: " + found.name + " ("]);
  else next.features = dropLine(next.features, [found.name + ":", found.name + " (", "Feat: " + found.name + ":", "Feat: " + found.name + " ("]).split("\n").filter(l => lower(l.trim()) !== lower(found.name) && lower(l.trim()) !== lower("Feat: " + found.name)).join("\n");
  next.growth = Growth.clean(growth);
  return { sheet: next, name: found.name };
}

// the class of a hero may be one made at home, which its build carries
const own = fn => (sheet, ...rest) => Classes.within(isObj(sheet) ? sheet.build : null, () => fn(sheet, ...rest));
module.exports = Object.freeze({ SKILLS, LANGUAGES, options: own(options), added, add: own(add), remove: own(remove) });
