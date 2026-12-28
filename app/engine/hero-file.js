"use strict";
// Diabolic VTT - the hero file (docs/hero-files.md): one hero as a file that another server can read.
//   { kind: "diabolic-vtt-hero", formatVersion: 1, ruleset, app, exportedAt, attribution,
//     hero: <the sheet as it travels>, picture?: { type, data } | { url }, content?: [{ id, name, source?, release?, license? }] }
// content: where each entry written into the build comes from and what its maker allows; an entry with no license has none on record.
// The table's own and campaign entries a build uses ("custom:weapon:moon-blade-k3x9q1") are known only to the game that has
// them, so their numbers go along inside the build (build.custom, which the rules engine looks in first). Their descriptions
// stay behind. An entry that is in neither place is named by missing(), never replaced by something of the same name.
// Pure: no I/O, no clock, no randomness.
const { RULESET } = require("./character-build");
const BuildSheet = require("./build-sheet");
const Rulesets = require("./rulesets.js");

const KIND = "diabolic-vtt-hero", VERSION = 1;
const MAX_BYTES = 8e6; // a 5 MB picture written as text, and the sheet
// Never in a file: what belongs to one game or one table. (What a saved hero leaves out of itself is SavedHeroes.LEFT_OUT.)
const PRIVATE = ["owner", "role", "companionOf", "room", "rev", "gearRev", "token", "hp", "temp", "conditions", "insp", "death", "play", "coins", "carried", "loot", "lore", "levelsOwed"];
const PICTURES = Object.freeze({ png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", webp: "image/webp", gif: "image/gif" });

// the database's spelling of the same rules is read as RULESET and never written
const rulesOf = r => (Rulesets.fromAnySpelling(r) || { id: r }).id;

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

// The sheet with the numbers of the table's own and campaign entries written into its build. A build with no room for them
// (its size limit) stays as it was: the reader is then told what is missing.
function carry(sheet, catalogs) {
  if (!isObj(sheet) || !isObj(sheet.build)) return sheet;
  const custom = clone(isObj(sheet.build.custom) ? sheet.build.custom : {}), used = uses(sheet);
  let added = false;
  for (const [kind, place] of Object.entries(PLACES)) for (const id of used[kind]) {
    if (!id.includes(":") || inCustom(sheet.build, place, id)) continue;
    const part = place.custom.find(k => has(catalogs[LIST_OF[k]], id));
    if (part) { (custom[part] = arr(custom[part])).push(clone(arr(catalogs[LIST_OF[part]]).find(x => x.id === id))); added = true; }
  }
  if (!added) return sheet;
  try { return { ...sheet, build: BuildSheet.cleanBuild({ ...sheet.build, custom }) }; } catch { return sheet; }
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

// The table's own and campaign entries written into a build: [{ id, name }]. No list says yet who made one or whether it may be
// passed on (source, release and license are left out until one does), so the person who saves the file is told.
function ownEntries(sheet) {
  const custom = isObj(sheet.build) && isObj(sheet.build.custom) ? sheet.build.custom : {};
  return Object.values(custom).flatMap(arr).filter(e => isObj(e) && typeof e.id === "string" && e.id.includes(":")).map(e => ({ id: e.id, name: String(e.name || e.id) }));
}

// ---------- the file ----------
function travelling(sheet) { const out = clone(sheet); for (const k of PRIVATE) delete out[k]; return out; }
// attribution: the credit for the SRD's names and short rules a sheet repeats (catalogs/srd-5.1/attribution.json).
// sheet: the hero. picture: { ext, base64 } (its token picture), { url } (one every server has) or null.
function write({ sheet, picture = null, catalogs, app = "", attribution = "", now = new Date() }) {
  const hero = travelling(carry(sheet, catalogs)), content = ownEntries(hero), type = picture && PICTURES[String(picture.ext).toLowerCase()];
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

module.exports = { KIND, VERSION, MAX_BYTES, HeroFileError, uses, carry, missing, without, travelling, write, read, fileName };
