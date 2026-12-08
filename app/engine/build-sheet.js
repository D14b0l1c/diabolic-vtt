"use strict";
// A sheet may carry an optional build record (see docs/derive-sheet.md). This module is the one place that connects such a
// sheet to the derived-sheet engine, for the server (on every save) and for the browser (through /engine/bundle.js):
//   cleanBuild   what a client sent, made safe and size-limited, or an error
//   catalogsFor  the catalogs deriveSheet reads: the SRD 5.1 files plus campaign and custom entries of the rules catalog
//   applyBuild   derive and write the flat sheet fields the rest of the tabletop uses; play state is only clamped
//   trackers / cleanPlay / restPlay   spell slots and limited-use features as counters of what has been used
// Pure: no I/O, no clock, no randomness.
const { deriveSheet, toLegacySheet } = require("./derive-sheet");
const { normalizeBuild } = require("./character-build");

const BUILD_LIMIT = 30000; // characters of JSON
const KEYS = ["version", "ruleset", "race", "backgroundId", "background", "baseAbilities", "abilityMethod", "advancement", "subclasses", "choices",
  "equipment", "spells", "feats", "features", "effects", "conditions", "custom", "overrides", "inventoryNotes"];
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
function cleanBuild(raw) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) throw new TypeError("Invalid build");
  const b = {};
  for (const k of KEYS) if (raw[k] !== undefined && raw[k] !== null) b[k] = plain(raw[k]);
  for (const k of ["equipment", "spells", "feats", "features", "conditions"]) if (b[k] !== undefined && !Array.isArray(b[k])) throw new TypeError("Invalid " + k);
  for (const k of ["choices", "custom", "background", "overrides"]) if (b[k] !== undefined && (typeof b[k] !== "object" || Array.isArray(b[k]))) throw new TypeError("Invalid " + k);
  if (b.overrides) {
    const entries = Object.entries(b.overrides);
    if (entries.length > 40 || entries.some(([k, v]) => !/^[A-Za-z][\w .'-]{0,59}$/.test(k) || typeof v !== "number")) throw new TypeError("Invalid overrides");
  }
  if (b.abilityMethod !== undefined && !["standard", "point-buy", "manual"].includes(b.abilityMethod)) delete b.abilityMethod;
  if (b.inventoryNotes !== undefined && typeof b.inventoryNotes !== "string") delete b.inventoryNotes;
  normalizeBuild(b); // version, ruleset, race, classes, levels, base scores: throws on anything it does not accept
  if (JSON.stringify(b).length > BUILD_LIMIT) throw new RangeError("Character build is too large");
  return b;
}

// srd: the parsed files of app/catalogs/srd-5.1 by file name. extras: rules-catalog options (the shape GET /api/rules-catalog
// lists) from a campaign pack or added at the table; SRD options in it are skipped, the files are the source for those.
// A campaign or custom entry keeps its full id ("custom:weapon:moon-blade-k3x9q1"), so it can never shadow an SRD id.
function catalogsFor(srd, extras) {
  const f = n => (Array.isArray(srd && srd[n]) ? srd[n] : []);
  const out = { weapons: [...f("weapons")], armor: [...f("armor")], gear: [...f("gear")], tools: [...f("tools")], packs: [...f("packs")],
    magicItems: [...f("magic-items")], spells: [...f("spells")], feats: [...f("feats")], conditions: f("conditions") };
  for (const o of Array.isArray(extras) ? extras : []) {
    if (!o || typeof o !== "object" || o.source === "srd" || typeof o.id !== "string") continue;
    const { kind, source, creator, dmOnly, text, weaponKind, ...rest } = o;
    if (kind === "weapon") out.weapons.push({ ...rest, kind: weaponKind === "ranged" ? "ranged" : "melee" });
    else if (kind === "armor") out.armor.push(rest);
    // a plain campaign item goes with the magic items: that is where the engine reads an item's numbers from
    else if (kind === "item") { out.magicItems.push(rest); if (rest.tool) out.tools.push(rest); }
    else if (kind === "magic-item") out.magicItems.push(rest);
    else if (kind === "spell") out.spells.push(rest);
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
  if (Number.isFinite(sheet.hp)) sheet.hp = Math.min(sheet.hp, sheet.hpMax);
  sheet.play = cleanPlay(sheet.play, derived);
  return derived;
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

module.exports = { BUILD_LIMIT, EXTRA_KINDS, cleanBuild, catalogsFor, applyBuild, trackers, cleanPlay, restPlay, levelUp, setClassLevels };
