"use strict";
// The Homebrew Builder (docs/homebrew-builder.md): what the page homebrew.html needs from the server beside the library its things are kept in
// (builder-library.js). It checks things that are in no file, copies the originals of the free rules, makes a homebrew file of what is in the
// library, and works out what a game or a campaign is given. Nothing here is kept, and nothing knows a game or a request.
// A thing is { kind, id, name, dmOnly, data, origin }: an entry of a homebrew file (content-contract.js), and whose it was if it was brought in.
const Contract = require("./content-contract.js");
const Csv = require("./homebrew-csv.js");
const Fields = require("./homebrew-fields.js");
const Kinds = require("./homebrew-kinds.js");
const Packs = require("./built-in-packs.js");
const Preview = require("./homebrew-preview.js");
const Rulesets = require("./rulesets.js");

// In a game everything from the library is in one collection by this name. A thing keeps its key there, whatever game it goes to, so a hero
// who takes it along still has it.
const SOURCE = Object.freeze({ id: "homebrew-builder", author: "Homebrew Builder", name: "Homebrew Builder" }), NAMESPACE = Contract.namespaceOf(SOURCE.id);
// a monster has a builder of its own
const KINDS = Object.freeze(Kinds.KINDS.filter(k => k !== "monster"));
const LIMITS = Object.freeze({ entries: 2000, table: 5e6 });
const SRD = Rulesets.get(Rulesets.DEFAULT).coreNamespace;

class BuilderError extends Error { constructor(status, code, message, detail) { super(message); this.status = status; this.code = code; if (detail) this.detail = detail; } }
const refuse = (...a) => { throw new BuilderError(...a); };
const isObject = v => !!v && typeof v === "object" && !Array.isArray(v), copy = v => structuredClone(v);
const entryOf = ({ kind, id, name, dmOnly, data }) => ({ kind, id, name, ...(dmOnly ? { dmOnly: true } : {}), data });
const placeOf = e => e.kind + ":" + e.id, keyOf = e => NAMESPACE + ":" + placeOf(e);
const packOf = (entries, more = {}) => ({ format: Contract.FORMAT, schemaVersion: Contract.SCHEMA_VERSION, source: { ...SOURCE }, packVersion: "1", ruleset: Rulesets.DEFAULT, entries: entries.map(entryOf), ...more });

// ---------- checking ----------
// What is wrong with each of these, in their order, as homebrew-draft.js takes it: [{ status, problems, data }]. known: the keys there are
// beside them. source: the collection a file said it is, so that what refers to each other in it is found.
function check(entries, { known = new Set(), source = SOURCE } = {}) {
  if (!Array.isArray(entries) || !entries.length || entries.length > LIMITS.entries || !entries.every(isObject)) refuse(400, "BAD_REQUEST", `Send { entries: [...] }, at most ${LIMITS.entries}.`);
  const seen = Preview.preview(packOf(entries, { source }), { known }), about = seen.findings.find(f => f.severity === "error" && f.index === undefined);
  if (about) refuse(422, "NOT_USABLE", about.message);
  return seen.entries.map(e => ({ kind: e.kind, id: e.id, name: e.name, status: e.status, problems: e.problems || [], ...(e.data ? { data: e.data } : {}),
    notes: seen.findings.filter(f => f.index === e.index && f.severity === "warning").map(f => ({ path: f.path, message: f.message })) }));
}

// ---------- files ----------
// A homebrew file, or a campaign's collection, opened: { entries, notes, head }. head says whose it is.
function open(value) {
  if (!isObject(value) || value.format !== Contract.FORMAT || !Array.isArray(value.entries)) refuse(422, "NOT_HOMEBREW", "This is not a homebrew file.");
  const { findings } = Contract.checkPack({ ...value, entries: [] }), wrong = findings.find(f => f.severity === "error" && f.index === undefined);
  if (wrong) refuse(422, "NOT_USABLE", wrong.message);
  if (!value.entries.length) refuse(422, "EMPTY", "This file holds nothing.");
  if (value.entries.length > LIMITS.entries) refuse(413, "TOO_MANY", `This file holds ${value.entries.length} things; ${LIMITS.entries} is the most.`);
  return { entries: value.entries.map(e => isObject(e) ? e : {}), notes: [], head: { source: value.source, ...(isObject(value.license) ? { license: value.license } : {}) } };
}
// A table. What the rows are and what a weight is in are asked for when nothing says it: { asks: ["kind", "weight"], kinds }.
function table(text, { kind, weight } = {}) {
  if (typeof text !== "string" || text.length > LIMITS.table) refuse(400, "BAD_REQUEST", "The table must be text of at most 5 MB.");
  const t = Csv.read(text); if (t.findings) refuse(422, t.findings[0].code, t.findings[0].message);
  const { samples, ...said } = Csv.propose(t), mapping = { ...said, source: { ...SOURCE }, packVersion: "1" };
  if (!mapping.columns.some(c => c.field === "name")) refuse(422, "NO_NAME", "No column of this table is called Name. Call the column with the names so, and choose the table again.");
  if (kind) { mapping.kind = kind; mapping.columns = mapping.columns.map(c => c.field === "kind" ? { ...c, field: null } : c); }
  if (weight) mapping.units = { weight };
  const asks = mapping.kind || mapping.columns.some(c => c.field === "kind") ? [] : ["kind"];
  let made = null;
  if (!asks.length) { try { made = Csv.toPack(t, Csv.checkMapping(mapping, t.headers)); } catch (e) { if (e instanceof Csv.MappingError) refuse(422, "BAD_TABLE", e.message); throw e; } if (made.unitMissing) asks.push("weight"); }
  if (asks.length) return { asks, kinds: Object.keys(Csv.choices().kinds) };
  const cell = f => f.index === undefined ? f.message : `Row ${f.row}${f.column ? ", " + f.column : ""}: ${f.message}`;
  // a cell that could not be read left its field empty, so its box is there to be filled in
  return { entries: made.value.entries.map(({ id, ...e }) => e), notes: made.findings.filter(f => !["ID_MADE", "ID_CHANGED"].includes(f.code)).slice(0, 200).map(cell), head: null };
}

// What comes in gets ids of its own, and what refers to each other goes on doing so. source: the collection they were in.
function arrive(entries, { source = null, license = null, author = "" } = {}, newId) {
  const from = source && Contract.namespaceOf(source.id) || NAMESPACE, ids = new Map(entries.map(e => [from + ":" + placeOf(e), newId(e.name)]));
  const who = source && source.id !== SOURCE.id ? { source: source.id, ...(source.author || author ? { author: source.author || author } : {}), ...(license ? { license } : {}) } : null;
  return entries.map(e => {
    const data = copy(e.data), id = ids.get(from + ":" + placeOf(e));
    for (const { ref, path } of Kinds.refsOf(e.kind, data)) if (ids.has(ref)) { const steps = path.split("/").slice(2), last = steps.pop(); steps.reduce((o, k) => o[k], data)[last] = `${NAMESPACE}:${ref.split(":")[1]}:${ids.get(ref)}`; }
    return { ...entryOf({ ...e, id, data }), ...(who ? { origin: who } : {}) };
  });
}

// ---------- the originals of the free rules ----------
// Only ever copied. pack: the collection as storage/built-in.js reads it. knownAt(class id, level): how many spells such a class knows.
function originals(pack, { knownAt = require("./spellcasting-2014.js").knownLimits } = {}) {
  const origin = { source: SRD, author: pack.source.author, license: pack.license }, gear = new Map(pack.entries.filter(e => e.kind === "item").map(e => [e.id, e]));
  const steps = read => { const out = []; for (let level = 1; level <= 20; level++) { const count = read(level); if (count && (!out.length || out.at(-1).count !== count)) out.push({ level, count }); } return out; };
  const made = pack.entries.filter(e => KINDS.includes(e.kind)).map(e => {
    const data = Object.fromEntries(Object.entries(copy(e.data)).filter(([, v]) => v !== null));
    if (typeof data.weight === "string") { const m = /^(\d*) ?(?:(\d)\/(\d)|([\u00bc\u00bd\u00be]))?(?: ?lbs?\.?)?$/.exec(data.weight), part = m && (m[4] ? { "\u00bc": 0.25, "\u00bd": 0.5, "\u00be": 0.75 }[m[4]] : m[2] ? m[2] / m[3] : 0); if (m) data.weight = Number(m[1] || 0) + part; else delete data.weight; }
    if (Array.isArray(data.contents)) data.contents = data.contents.filter(c => gear.has(c.id)).map(c => ({ id: `${SRD}:item:${c.id}`, quantity: c.quantity }));
    if (e.kind === "class") {
      if (data.casting) {
        const cantrips = steps(l => knownAt(e.id, l).cantrips), known = steps(l => knownAt(e.id, l).spellsKnown);
        data.casting = { ...data.casting, ...(cantrips.length ? { cantrips } : {}), ...(data.casting.mode === "known" ? { known } : {}), lists: [e.id] };
      }
      delete data.subclassLevels; // (the levels of its paths are the paths' own here)
    }
    return { kind: e.kind, id: e.id, name: e.name, data, origin };
  });
  const at = new Map(made.map(e => [placeOf(e), e]));
  return Object.freeze({ list: kind => made.filter(e => e.kind === kind).map(({ id, name }) => ({ id, name })).sort((a, b) => a.name.localeCompare(b.name)), get: (kind, id) => { const e = at.get(kind + ":" + id); return e ? copy(e) : null; } });
}

// ---------- what goes out ----------
// The things chosen, and those of the library they cannot do without. get(kind, id): a thing of the library, or null.
async function whole(chosen, get) {
  const out = new Map(chosen.map(e => [placeOf(e), e])), todo = [...chosen], added = [];
  while (todo.length) {
    const e = todo.shift();
    for (const { ref } of Kinds.refsOf(e.kind, e.data)) {
      const at = Contract.parseKey(ref); if (!at || at.namespace !== NAMESPACE || out.has(at.kind + ":" + at.id)) continue;
      const need = await get(at.kind, at.id); if (!need) refuse(409, "MISSING_PART", `"${e.name}" needs a thing that is no longer in your library. Open it and take that out, or bring the thing in again.`);
      out.set(placeOf(need), need); todo.push(need); added.push(need.name);
    }
  }
  return { things: [...out.values()], added };
}
// Who is to be thanked for them, and whether they may be passed on: only when everybody whose work is in it says so. share: whoever made the rest does.
function licenseOf(things, share = false) {
  const others = [...new Map(things.filter(t => t.origin).map(t => [JSON.stringify(t.origin), t.origin])).values()], held = others.find(o => !Contract.mayRedistribute(o.license));
  const own = things.some(t => !t.origin), credit = [...new Set(others.map(o => (o.license && o.license.attribution) || (o.author ? `${o.source}, by ${o.author}` : "")).filter(Boolean))].join("\n\n").slice(0, Contract.LIMITS.attribution);
  const one = others.length === 1 && !own && others[0].license;
  return one ? copy(one) : { redistribution: held || own && !share ? "unknown" : credit ? "with-attribution" : "allowed", ...(credit ? { attribution: credit } : {}) };
}
// A homebrew file of them, with a name of its own. Its keys are its own as well: what refers to each other in it is written anew.
function file(things, { title = "", author = "", share = false, version = "1.0.0" } = {}) {
  const name = String(title).replace(/\s+/g, " ").trim().slice(0, 80) || "My homebrew", by = String(author).replace(/\s+/g, " ").trim().slice(0, 80);
  let id = Fields.slug(name).slice(0, 60).replace(/-+$/, "") || "my-homebrew"; if (!Contract.namespaceOf(id) || Contract.BUILT_IN.includes(id)) id = "my-" + id;
  const to = Contract.namespaceOf(id), text = JSON.stringify(things.map(entryOf)), entries = JSON.parse(text.split(`"${NAMESPACE}:`).join(`"${to}:`));
  const { pack, findings } = Contract.checkPack(packOf(entries, { source: { id, name, ...(by ? { author: by } : {}) }, packVersion: version, license: licenseOf(things, share) }), { validators: Kinds.validators });
  if (!pack) { const f = findings.find(x => x.severity === "error"), e = things[f.index]; refuse(422, "NOT_USABLE", (e ? `"${e.name}": ` : "") + f.message); }
  return { name: id + ".json", pack };
}

// What a game's collection is when these are added: { pack, added, updated }, or null when it has them as they are. had: what it holds now.
// version: a label nobody has used. An older state of the same thing is put in its place only when replace says so.
function forGame(things, had, { version, replace = false }) {
  const now = new Map(had.map(e => [placeOf(e), e])), same = (a, b) => Contract.canonicalJson(entryOf(a)) === Contract.canonicalJson(entryOf(b)), added = [], updated = [];
  for (const t of things) { const old = now.get(placeOf(t)); if (old && same(old, t)) continue; (old ? updated : added).push(t.name); now.set(placeOf(t), entryOf(t)); }
  if (!added.length && !updated.length) return null;
  if (updated.length && !replace) refuse(409, "CHANGED_SINCE", "The game has an earlier state of: " + updated.join(", ") + ". Bring it up to date?", updated);
  return { pack: packOf([...now.values()], { packVersion: version, license: licenseOf(things) }), added, updated };
}
// The label after the newest: "1", "2", ...
const nextVersion = releases => String(1 + Math.max(0, ...releases.map(r => /^\d{1,9}$/.test(r.version) ? Number(r.version) : 0)));

// How a campaign keeps a thing (content/rules-catalog.json): the entry, or why it cannot. A campaign's folder has no place for whole classes and effects.
function forCampaign(t) {
  if (t.kind === "class" || t.kind === "effect") refuse(422, "NOT_IN_CAMPAIGN", `"${t.name}" is ${t.kind === "class" ? "a class" : "an effect"}. A campaign cannot carry these yet. Add it to a game.`);
  const own = Kinds.refsOf(t.kind, t.data).some(r => r.ref.startsWith(NAMESPACE + ":")); if (own) refuse(422, "NOT_IN_CAMPAIGN", `"${t.name}" holds other things of your library. A campaign cannot carry that yet. Add it to a game.`);
  const { manual, collection, id, ...option } = Kinds.optionOf(entryOf(t)); return option;
}

module.exports = { SOURCE, NAMESPACE, KINDS, LIMITS, BuilderError, check, open, table, arrive, originals, whole, licenseOf, file, forGame, forCampaign, nextVersion, entryOf, keyOf };
