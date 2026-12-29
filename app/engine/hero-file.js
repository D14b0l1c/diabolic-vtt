"use strict";
// Diabolic VTT - the hero file (docs/hero-files.md): one hero as a file that another server can read.
//   { kind: "diabolic-vtt-hero", formatVersion: 1, ruleset, app, exportedAt, attribution,
//     hero: <the sheet as it travels>, picture?: { type, data } | { url }, content?: [{ id, name, pin?, source?, version?, license? }] }
// content: the entries in the build that are not the SRD's, for whoever reads the file. pin is a pinned reference (content-contract.js):
// the exact version of a collection, or the campaign or game an entry was made in. source, version and license are what the maker says;
// an entry with no license has none on record. The same is in the build itself (build.origins, content-origins.js), which is what is read.
// The table's own and campaign entries a build uses ("custom:weapon:moon-blade-k3x9q1") are known only to the game that has
// them, so their numbers go along inside the build (build.custom, which the rules engine looks in first). Their descriptions
// stay behind. An entry that is in neither place is named by missing(), never replaced by something of the same name.
// Pure: no I/O, no clock, no randomness.
const { RULESET } = require("./character-build");
const BuildSheet = require("./build-sheet");
const Contract = require("./content-contract");
const Origins = require("./content-origins");
const Rulesets = require("./rulesets");

const KIND = "diabolic-vtt-hero", VERSION = 1;
const MAX_BYTES = 8e6; // a 5 MB picture written as text, and the sheet
// Never in a file: what belongs to one game or one table. (What a saved hero leaves out of itself is SavedHeroes.LEFT_OUT.)
const PRIVATE = ["owner", "role", "companionOf", "room", "rev", "gearRev", "token", "hp", "temp", "conditions", "insp", "death", "play", "coins", "carried", "loot", "lore", "levelsOwed"];
const PICTURES = Object.freeze({ png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", webp: "image/webp", gif: "image/gif" });

const rulesOf = r => { const known = Rulesets.fromAnySpelling(r); return known ? known.id : r; }; // either spelling is read, one is written

const isObj = v => !!v && typeof v === "object" && !Array.isArray(v);
const arr = v => (Array.isArray(v) ? v : []);
const clone = v => JSON.parse(JSON.stringify(v));
const idOf = e => (typeof e === "string" ? e : isObj(e) && typeof e.id === "string" ? e.id : "");
class HeroFileError extends Error { constructor(code, message) { super(message); this.code = code; } }
const refuse = (code, message) => { throw new HeroFileError(code, message); };

// ---------- what a hero uses from the lists ----------
// Where a kind of thing is looked up: the parts of build.custom and of the catalogs (build-sheet.js catalogsFor).
const PLACES = {
  equipment: { custom: ["weapons", "armor", "items"], lists: ["weapons", "armor", "magicItems", "gear", "tools", "packs"], word: "item" },
  spells: { custom: ["spells"], lists: ["spells"], word: "spell" },
  feats: { custom: ["feats"], lists: ["feats"], word: "feat" },
};
const LIST_OF = { weapons: "weapons", armor: "armor", items: "magicItems", spells: "spells", feats: "feats" }; // a part of build.custom -> its catalog
// { equipment, spells, feats }: the ids a sheet names there. An entry written out on the sheet itself (it has a name) needs no list.
function uses(sheet) {
  const b = isObj(sheet.build) ? sheet.build : null, own = b || (isObj(sheet.growth) ? sheet.growth : {});
  const named = list => arr(list).filter(e => typeof e === "string" || (isObj(e) && !e.name)).map(idOf);
  const spells = [...arr(own.spells), ...(b ? [] : arr(isObj(sheet.casting) ? sheet.casting.spells : []))];
  const ids = { equipment: b ? [...named(b.equipment), ...arr(b.equipment).map(e => (isObj(e) && typeof e.baseItemId === "string" ? e.baseItemId : ""))] : [],
    spells: named(spells), feats: [...named(own.feats), ...(b ? named(arr(b.advancement).map(e => isObj(e) && e.feat)) : [])] };
  return Object.fromEntries(Object.entries(ids).map(([k, v]) => [k, [...new Set(v.filter(Boolean))]]));
}
const has = (list, id) => arr(list).some(x => x && x.id === id);
const inCustom = (build, place, id) => isObj(build) && isObj(build.custom) && place.custom.some(k => has(build.custom[k], id));

// The race, class, subclasses and background chosen from a list that is not the SRD's: [{ id, name }]. The builder copies those into the build
// when they are chosen (builder-core.js). A subclass of a collection is a "subclass" there and a "class" in the rules catalog.
function copied(build) {
  const custom = isObj(build.custom) ? build.custom : {}, race = isObj(build.race) && isObj(build.race.custom) ? [{ ref: build.race.ref, name: build.race.custom.name }] : [];
  const subclass = d => ({ ...d, ref: String(d.ref).replace(/^(hb-[^:]+):class:/, "$1:subclass:") });
  const classes = new Set(arr(build.advancement).map(e => isObj(e) && e.classId));
  return [...race, ...arr(custom.classes).filter(d => isObj(d) && classes.has(d.id)), ...arr(custom.subclasses).filter(d => isObj(d) && isObj(build.subclasses) && build.subclasses[d.classId] === d.id).map(subclass), ...arr(custom.backgrounds).filter(d => isObj(d) && d.id === build.backgroundId)]
    .filter(d => typeof d.ref === "string" && d.ref.includes(":")).map(d => ({ id: d.ref, name: String(d.name || d.ref) }));
}
// The sheet with the numbers of the table's own, campaign and homebrew entries written into its build, and where they come from.
// origin(id): what this game knows of an entry, { release, digest } or { game } or { campaign }, with { source, version, license }, or
// null. It is asked only for what the hero takes from this game now: an entry the build already holds keeps the origin it came with.
// A build with no room (its size limit) goes without the origins, or stays as it was: the reader is then told what is missing.
// before: the hero as it was saved earlier. What it carries of an entry that is not there now (its collection is switched off or gone) stays with it.
function carry(sheet, catalogs, origin = () => null, before = null) {
  if (!isObj(sheet) || !isObj(sheet.build)) return sheet;
  const custom = clone(isObj(sheet.build.custom) ? sheet.build.custom : {}), used = uses(sheet);
  let added = false, origins = arr(sheet.build.origins), known = false;
  const from = id => { const o = origin(id), next = o ? Origins.put(origins, id, o) : origins; if (next !== origins) { origins = next; known = true; } };
  for (const [kind, place] of Object.entries(PLACES)) for (const id of used[kind]) {
    if (!id.includes(":") || inCustom(sheet.build, place, id)) continue;
    const part = place.custom.find(k => has(catalogs[LIST_OF[k]], id));
    if (part) { (custom[part] = arr(custom[part])).push(clone(arr(catalogs[LIST_OF[part]]).find(x => x.id === id))); added = true; from(id); continue; }
    const kept = isObj(before) && isObj(before.build) && isObj(before.build.custom) ? before.build : null, had = kept && place.custom.find(k => has(kept.custom[k], id));
    if (had) { (custom[had] = arr(custom[had])).push(clone(arr(kept.custom[had]).find(x => x.id === id))); added = true; const o = Origins.find(kept.origins, id); if (o) { const { pin, ...said } = o, { ref, ...where } = isObj(pin) ? pin : {}; origins = Origins.put(origins, id, { ...said, ...where }); known = true; } }
  }
  for (const { id } of copied(sheet.build)) if (!Origins.find(origins, id)) from(id);
  if (!added && !known) return sheet;
  for (const more of [...(known ? [{ origins }] : []), {}]) try { return { ...sheet, build: BuildSheet.cleanBuild({ ...sheet.build, ...(added ? { custom } : {}), ...more }) }; } catch { /* too large, or a build that cannot be read */ }
  return sheet;
}
// What the sheet uses that neither it nor these catalogs have: [{ kind, id, name }]. The name is read off the id.
function missing(sheet, catalogs) {
  const out = [], used = uses(sheet);
  for (const [kind, place] of Object.entries(PLACES)) for (const id of used[kind])
    if (!inCustom(sheet.build, place, id) && !place.lists.some(k => has(catalogs[k], id)))
      out.push({ kind: place.word, id, name: id.split(":").pop().replace(/-[a-z0-9]{6}$/, m => (id.startsWith("custom:") ? "" : m)).replace(/-/g, " ").replace(/\b[a-z]/g, c => c.toUpperCase()) });
  return out;
}
// The sheet without those entries.
function without(sheet, gone) {
  const out = clone(sheet), is = word => { const ids = new Set(gone.filter(g => g.kind === word).map(g => g.id)); return e => ids.has(idOf(e)) && !(isObj(e) && e.name); };
  const spell = is("spell"), feat = is("feat"), item = is("item"), items = new Set(gone.filter(g => g.kind === "item").map(g => g.id));
  for (const at of [out.build, out.growth, out.casting]) if (isObj(at)) {
    if (Array.isArray(at.spells)) at.spells = at.spells.filter(e => !spell(e));
    if (Array.isArray(at.feats)) at.feats = at.feats.filter(e => !feat(e));
  }
  if (isObj(out.build)) {
    if (Array.isArray(out.build.equipment)) { out.build.equipment = out.build.equipment.filter(e => !item(e)); for (const e of out.build.equipment) if (isObj(e) && items.has(e.baseItemId)) delete e.baseItemId; }
    for (const e of arr(out.build.advancement)) if (isObj(e) && e.feat && feat(e.feat)) delete e.feat;
  }
  return out;
}

// The entries written into a build that are not the SRD's, with what is on record about each: [{ id, name, pin?, source?, version?, license? }].
function contentOf(sheet) {
  if (!isObj(sheet) || !isObj(sheet.build)) return [];
  const custom = isObj(sheet.build.custom) ? sheet.build.custom : {};
  const inline = Object.values(custom).flatMap(arr).filter(e => isObj(e) && typeof e.id === "string" && e.id.includes(":")).map(e => ({ id: e.id, name: String(e.name || e.id) }));
  return [...inline, ...copied(sheet.build)].map(e => ({ ...e, ...Origins.find(sheet.build.origins, e.id) }));
}
// Of a file's entries, those that may not go into something shared, as far as is known: { refused: [names], unknown: [names] }.
function notToShare(file) {
  const out = { refused: [], unknown: [] };
  for (const e of arr(file.content)) if (isObj(e) && !Contract.mayRedistribute(e.license)) out[isObj(e.license) && e.license.redistribution === "not-allowed" ? "refused" : "unknown"].push(String(e.name));
  return out;
}
// For the page that shows a file before it is taken in: one line for each collection the hero's entries come from, with its credit.
// origin(id): as for carry; where this game has another version, the line says whose numbers count.
function credits(sheet, origin = () => null) {
  const lines = new Map();
  for (const e of contentOf(sheet)) if (e.pin && e.pin.digest) {
    const s = e.source || {}, here = origin(e.id), key = e.pin.digest + (s.author || "");
    const line = lines.get(key) || { names: [], from: (s.name || s.id || e.id.split(":")[0]) + (e.version ? " " + e.version : "") + (s.author ? " by " + s.author : ""), license: e.license || {}, other: false };
    line.names.push(e.name); line.other = line.other || !!here && here.digest !== e.pin.digest; lines.set(key, line);
  }
  return [...lines.values()].map(l => `${l.names.join(", ")}: from ${l.from}${l.license.id ? ` (${l.license.id})` : ""}.${l.license.attribution ? " " + l.license.attribution.replace(/[.]?$/, ".") : ""}${l.other ? " This game has another version of it; the hero keeps the numbers it came with." : ""}`);
}

// ---------- the file ----------
function travelling(sheet) { const out = clone(sheet); for (const k of PRIVATE) delete out[k]; return out; }
// attribution: the credit for the SRD's names and short rules a sheet repeats (catalogs/srd-5.1/attribution.json).
// sheet: the hero. picture: { ext, base64 } (its token picture), { url } (one every server has) or null.
// origin: as for carry.
function write({ sheet, picture = null, catalogs, origin, app = "", attribution = "", now = new Date() }) {
  const hero = travelling(carry(sheet, catalogs, origin)), content = contentOf(hero), type = picture && PICTURES[String(picture.ext).toLowerCase()];
  return { kind: KIND, formatVersion: VERSION, ruleset: (isObj(hero.build) && hero.build.ruleset) || RULESET, app: String(app), exportedAt: now.toISOString(), attribution: String(attribution), hero, ...(content.length ? { content } : {}),
    ...(type && picture.base64 ? { picture: { type, data: picture.base64 } } : picture && picture.url ? { picture: { url: picture.url } } : {}) };
}
// The file's text, checked: { sheet, picture: { type, data } | { url } | null }. The sheet still has to go through the server's own checks.
function read(text) {
  let f; try { f = JSON.parse(String(text).replace(/^\uFEFF/, "")); } catch { refuse("BAD_HERO_FILE", "This is not a hero file: it could not be read."); }
  if (!isObj(f) || f.kind !== KIND) refuse("BAD_HERO_FILE", "This is not a hero file from Diabolic VTT.");
  if (!Number.isInteger(f.formatVersion) || f.formatVersion < 1) refuse("BAD_HERO_FILE", "This hero file does not say which version it is.");
  if (f.formatVersion > VERSION) refuse("NEWER_HERO_FILE", "This hero file was made by a newer Diabolic VTT. Update this server first.");
  if (!isObj(f.hero)) refuse("BAD_HERO_FILE", "There is no hero in this file.");
  f.ruleset = rulesOf(f.ruleset); if (isObj(f.hero.build)) f.hero.build.ruleset = rulesOf(f.hero.build.ruleset);
  const other = [f.ruleset, isObj(f.hero.build) ? f.hero.build.ruleset : RULESET].find(r => r !== RULESET);
  if (other !== undefined || !f.ruleset) refuse("OTHER_RULESET", `This hero is made for other rules (${String(other || "not named").slice(0, 40)}). This server plays ${RULESET}.`);
  if (typeof f.hero.name !== "string" || !f.hero.name.trim()) refuse("BAD_HERO_FILE", "The hero in this file has no name.");
  const p = f.picture;
  const picture = isObj(p) && typeof p.data === "string" && Object.values(PICTURES).includes(p.type) ? { type: p.type, data: p.data } : isObj(p) && typeof p.url === "string" ? { url: p.url } : null;
  return { sheet: travelling(f.hero), picture };
}
// "Test Hero.hero.json", safe on every system
const fileName = name => (String(name || "").normalize("NFKD").replace(/[^\w -]/g, "").trim().slice(0, 40) || "Hero") + ".hero.json";

module.exports = { KIND, VERSION, MAX_BYTES, HeroFileError, uses, carry, missing, without, contentOf, notToShare, credits, travelling, write, read, fileName };
