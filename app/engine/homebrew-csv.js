"use strict";
// Makes a homebrew pack of a CSV table of items, spells and other entries. A table does not say who made it or what its columns mean, so somebody says so
// once: the mapping. `propose` guesses one from the column names, `checkMapping` checks the one that is sent, `toPack` applies it and tells
// every cell it cannot read by row and column. Nothing is guessed about a unit. Pure. See docs/workshop.md.
const crypto = require("node:crypto");
const Csv = require("./csv.js");
const Rulesets = require("./rulesets.js");

const Fields = require("./homebrew-fields.js");

const { READ, plain, slug } = Fields;
const LB_PER_KG = 2.2046226218;
// field -> how its cell is read
const COMMON = { id: "id", name: "line", kind: "kind", text: "text", dmOnly: "bool" };
const KINDS = Object.fromEntries(Fields.KINDS.filter(k => k !== "class" && k !== "effect").map(k => [k, Object.fromEntries(Fields.of(k).filter(f => f.key !== "text").map(f => [f.key, f.how]))]));
// the same name may be read another way for another kind (a spell's range is words, a weapon's two numbers)
const FIELDS = Object.assign({}, ...Object.values(KINDS), KINDS.spell, KINDS.item, COMMON);
// Other names people give the columns, written as `plain` leaves them.
const ALIASES = { item: "name", spell: "name", title: "name", itemname: "name", spellname: "name", label: "name", sku: "id", externalid: "id", sourceexternalid: "id", itemid: "id", spellid: "id", description: "text", desc: "text", wt: "weight", weightlb: "weight", weightlbs: "weight", weightkg: "weight",
  price: "cost", value: "cost", requiresattunement: "attunement", spelllevel: "level", spellrank: "level", rank: "level", casttime: "castingTime", materials: "material", savingthrow: "save", class: "classes", hidden: "dmOnly", ac: "baseAc", armorclass: "baseAc", abilities: "abilityBonus", abilityscores: "abilityBonus", property: "properties", skill: "skills", parentclass: "subclassOf", features: "featuresByLevel", whatitdoes: "does", effects: "does" };
const BY_NAME = new Map([...Object.keys(FIELDS).map(k => [plain(k), k]), ...Object.entries(ALIASES)]);
// what the columns of a table of people mean: one with a column for the race
const PEOPLE = { class: "class", level: "level", size: "size", type: "type", ac: "statBlock/ac", armorclass: "statBlock/ac", baseac: "statBlock/ac", hp: "statBlock/hp", hitpoints: "statBlock/hp", hpmax: "statBlock/hp", hitdice: "statBlock/hitDice", speed: "statBlock/speed", abilities: "statBlock/abilities", abilityscores: "statBlock/abilities", stats: "statBlock/abilities",
  saves: "statBlock/saves", savingthrows: "statBlock/saves", skills: "statBlock/skills", skill: "statBlock/skills", senses: "statBlock/senses", languages: "statBlock/languages", cr: "statBlock/cr", traits: "statBlock/traits", actions: "statBlock/actions", reactions: "statBlock/reactions", resistances: "statBlock/resistances", vulnerabilities: "statBlock/vulnerabilities", immunities: "statBlock/immunities", conditionimmunities: "statBlock/conditionImmunities",
  notes: "dmNotes", dmnotes: "dmNotes", notesforthedm: "dmNotes", notesforthedmonly: "dmNotes", secret: "dmNotes", whattheplayersmayknow: "text", whatplayersmayknow: "text", whotheyare: "role", portrait: "picture", token: "picture", image: "picture", statblock: "monster", monster: "monster" };
const unitIn = header => /kg|kilo/i.test(header) ? "kg" : /\blbs?\b|lbs?$|pound/i.test(header) ? "lb" : null;
const isObject = v => !!v && typeof v === "object" && !Array.isArray(v);

const CALLED = { item: "An item", armor: "Armor", ability: "An ability" };

class MappingError extends Error {}

// { headers, rows, fingerprint } or { findings }. A column without a name is called by its place.
function read(text) {
  const wrong = (code, message, row) => ({ findings: [{ severity: "error", code, path: "", message, ...(row ? { row } : {}) }] });
  let table; try { table = Csv.parse(text); } catch (e) { if (e instanceof Csv.CsvError) return wrong(e.code, e.message, e.row); throw e; }
  const [head, ...rows] = table.rows; if (!head) return wrong("EMPTY_FILE", "The table is empty.");
  while (head.cells.length && !head.cells.at(-1).trim() && !rows.some(r => (r.cells[head.cells.length - 1] || "").trim())) head.cells.pop();
  const headers = head.cells.map((h, i) => h.trim().replace(/\s+/g, " ").slice(0, 120) || `Column ${i + 1}`), seen = new Map(), findings = [];
  headers.forEach((h, i) => {
    const k = plain(h) || h;
    if (seen.has(k)) findings.push({ severity: "error", code: "DUPLICATE_COLUMN", path: "", message: `The columns "${headers[seen.get(k)]}" and "${h}" have the same name. Rename one of them.`, row: head.row, column: h });
    else seen.set(k, i);
  });
  if (findings.length) return { findings };
  if (!rows.length) return wrong("EMPTY_FILE", "The table has a first row of column names and nothing under it.");
  return { headers, rows, headRow: head.row, fingerprint: "sha256:" + crypto.createHash("sha256").update(JSON.stringify(headers.map(plain))).digest("hex") };
}

// The columns as the server understands them, to be confirmed or changed: a mapping without its source and packVersion.
function propose({ headers, rows }) {
  const people = headers.some(h => plain(h) === "race"), meant = n => (people && Object.hasOwn(PEOPLE, n) ? PEOPLE[n] : null);
  const used = new Set(), columns = headers.map(column => {
    const name = plain(column), field = meant(name) || BY_NAME.get(name) || BY_NAME.get(plain(column.replace(/\(.*\)/, ""))) || null, take = field && !used.has(field) ? field : null;
    if (take) used.add(take); return { column, field: take };
  });
  const has = k => used.has(k), kind = has("kind") ? null : people ? "npc" : has("does") ? "condition" : has("subclassOf") ? "subclass" : has("level") || has("school") ? "spell" : has("weaponKind") || has("properties") ? "weapon" : has("baseAc") ? "armor" : has("skills") && has("feature") ? "background" : has("darkvision") ? "race" : has("prerequisite") ? "feat" : has("weight") || has("cost") || has("rarity") ? "item" : null;
  const weight = columns.find(c => c.field === "weight"), unit = weight && unitIn(weight.column);
  return { ruleset: Rulesets.DEFAULT, ...(kind ? { kind } : {}), columns, ...(unit ? { units: { weight: unit } } : {}),
    // the first cell of each column that is not empty, to recognise it by
    samples: headers.map((_, i) => ((rows.find(r => (r.cells[i] || "").trim()) || { cells: [] }).cells[i] || "").trim().slice(0, 80)) };
}

// The mapping in its normal form, or a MappingError that says what is wrong with it. What source, packVersion, ruleset and license hold is
// checked with the pack.
function checkMapping(input, headers) {
  const no = message => { throw new MappingError(message); };
  if (!isObject(input)) no("The mapping must be a JSON object.");
  for (const k of Object.keys(input)) if (!["source", "packVersion", "ruleset", "license", "kind", "columns", "units", "select"].includes(k)) no(`A mapping has no "${k.slice(0, 40)}".`);
  if (!isObject(input.source)) no("source must say who made this: { id, author }.");
  if (input.license !== undefined && !isObject(input.license)) no("license must be an object.");
  if (typeof input.packVersion !== "string") no("packVersion must be a label such as 1.0.0.");
  if (!Array.isArray(input.columns) || input.columns.length > Csv.LIMITS.columns) no("columns must be a list of { column, field }.");
  const columns = [], fields = new Set(), named = new Set();
  for (const c of input.columns) {
    if (!isObject(c) || !headers.includes(c.column)) no(`The table has no column "${String(isObject(c) ? c.column : c).slice(0, 80)}".`);
    if (named.has(c.column)) no(`The column "${c.column}" is there twice.`); named.add(c.column);
    if (c.field !== null) {
      if (typeof c.field !== "string" || !Object.hasOwn(FIELDS, c.field)) no(`There is no field "${String(c.field).slice(0, 40)}". The fields are: ${Object.keys(FIELDS).join(", ")}.`);
      if (fields.has(c.field)) no(`Two columns are both "${c.field}".`); fields.add(c.field);
    }
    columns.push({ column: c.column, field: c.field });
  }
  if (!fields.has("name")) no("One column must be the name.");
  if (input.kind !== undefined && !Object.hasOwn(KINDS, input.kind)) no(`kind must be ${Object.keys(KINDS).join(", ")}.`);
  if ((input.kind === undefined) === !fields.has("kind")) no("Say either which kind the whole table is, or which column holds the kind.");
  const units = input.units === undefined ? {} : input.units;
  if (!isObject(units) || Object.keys(units).some(k => k !== "weight") || ![undefined, "lb", "kg"].includes(units.weight)) no('units may say { "weight": "lb" } or { "weight": "kg" }.');
  return { source: input.source, packVersion: input.packVersion, ruleset: input.ruleset === undefined ? Rulesets.DEFAULT : input.ruleset, ...(input.license ? { license: input.license } : {}), ...(input.kind ? { kind: input.kind } : {}), columns, units };
}

// ----- reading one cell (homebrew-fields.js): the value, or an error that says what was expected -----
const decimal = READ.number, bad = message => { throw new Fields.FieldError(message); };
function weight(v, unit) {
  const m = /^(.*?)\s*(lbs?|pounds?|kg)\.?$/i.exec(v), n = decimal(m ? m[1] : v), given = m ? (/^kg$/i.test(m[2]) ? "kg" : "lb") : unit;
  return given === "kg" ? Math.round(n * LB_PER_KG * 100) / 100 : n;
}

// { value, places: [row per entry], findings } from a table and its checked mapping; every finding here has its row and column. A cell that
// cannot be read leaves its field out and blocks its entry; an empty cell means nobody said.
function toPack({ headers, rows, headRow }, mapping) {
  const at = headers.map(h => (mapping.columns.find(c => c.column === h) || {}).field), findings = [], entries = [];
  headers.forEach((column, i) => { if (at[i] === undefined) findings.push({ severity: "warning", code: "COLUMN_NOT_USED", path: "", message: `The column "${column}" is not brought in. Give it a field, or null to say so.`, row: headRow, column }); });
  const w = at.indexOf("weight"), known = v => /(lbs?|pounds?|kg)\.?$/i.test(v);
  const unitMissing = w >= 0 && !mapping.units.weight && rows.some(r => { const v = (r.cells[w] || "").trim(); return v && !/^[-\u2013\u2014]$/.test(v) && !known(v); });
  if (unitMissing) findings.push({ severity: "error", code: "UNKNOWN_UNIT", path: "", message: "Choose pounds or kilograms for this column.", row: headRow, column: headers[w] });
  rows.forEach(({ row, cells }, index) => {
    const say = (severity, code, path, message, i) => findings.push({ severity, code, path, message, index, row, ...(i === undefined ? {} : { column: headers[i] }) });
    const got = {}, data = {}, kindAt = at.indexOf("kind"), kind = mapping.kind || (kindAt >= 0 && (cells[kindAt] || "").trim() ? cells[kindAt].trim().toLowerCase().replace(/\s+/g, "-") : undefined);
    if (cells.slice(headers.length).some(c => c.trim())) say("error", "BAD_ROW", "", `This row has more cells than there are columns. A cell with a comma in it needs quotes around it.`);
    headers.forEach((_, i) => {
      const field = at[i], raw = (cells[i] || "").trim(); if (!field || !raw) return;
      const how = Object.hasOwn(KINDS, kind) && Object.hasOwn(KINDS[kind], field) ? KINDS[kind][field] : FIELDS[field], path = Object.hasOwn(COMMON, field) && field !== "text" ? "/" + field : "/data/" + field;
      if (/^=/.test(raw)) say("warning", "FORMULA_TEXT", path, "This looks like a spreadsheet formula. It is taken as the text it is.", i);
      if (/^[-\u2013\u2014]$/.test(raw) && !["line", "text"].includes(how)) return; // a dash in a table: nothing
      got[field] = { raw, how, path, i };
    });
    const e = { ...(kind === undefined ? {} : { kind }), data };
    for (const [field, { raw, how, path, i }] of Object.entries(got)) {
      if (field === "kind") continue;
      if (!Object.hasOwn(COMMON, field) && Object.hasOwn(KINDS, kind) && !Object.hasOwn(KINDS[kind], field)) { say("error", "NOT_FOR_KIND", path, `${CALLED[kind] || "A " + kind.replace("-", " ")} has no ${field}.`, i); continue; }
      try {
        if (how === "id") {
          e.id = slug(raw); if (!e.id) bad(`"${raw.slice(0, 60)}" has no letter or digit an id can be made of.`);
          if (e.id !== raw) say("warning", "ID_CHANGED", path, `"${raw.slice(0, 60)}" is kept as "${e.id.slice(0, 60)}": an id has lower-case letters, digits and hyphens.`, i);
        } else if (how === "weight") { if (!unitMissing || known(raw)) data.weight = weight(raw, mapping.units.weight); }
        else if (how === "components") { const c = READ.components(raw); data.components = c.letters; if (c.material && !got.material) data.material = c.material; }
        else if (path.startsWith("/data/")) Fields.put(data, field, READ[how](raw));
        else e[field] = READ[how](raw);
      } catch (x) { if (!(x instanceof Fields.FieldError)) throw x; say("error", "BAD_CELL", path, x.message, i); }
    }
    if (!got.id && e.name) { const id = slug(e.name).slice(0, 60).replace(/-+$/, ""); if (id) { e.id = id; say("warning", "ID_MADE", "/id", `No id is given, so "${id}" is made from the name. Keep it: an entry is known again by its id.`); } }
    entries.push(e);
  });
  const { source, packVersion, ruleset, license } = mapping;
  return { value: { format: "diabolic-vtt-homebrew", schemaVersion: 1, source, packVersion, ruleset, ...(license ? { license } : {}), entries }, places: rows.map(r => r.row), findings, unitMissing };
}

// The column a finding inside an entry came from.
function columnOf(mapping, path) {
  const m = /^\/(?:data\/)?([^/]+)(\/[^/]+)?/.exec(path), c = m && (mapping.columns.find(c => c.field === m[1] + m[2]) || mapping.columns.find(c => c.field === m[1]));
  return c ? c.column : undefined;
}

// What a column may mean: for every kind, and for each kind.
const choices = () => ({ common: Object.keys(COMMON), kinds: Object.fromEntries(Object.entries(KINDS).map(([k, v]) => [k, Object.keys(v)])) });
module.exports = { read, propose, choices, checkMapping, toPack, columnOf, MappingError };
