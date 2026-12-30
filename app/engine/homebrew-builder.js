"use strict";
// The Homebrew Builder (docs/homebrew-builder.md): what the page homebrew.html needs from the server beside the library its things are kept in
// (builder-library.js). It checks things that are in no file, copies the originals of the free rules, makes a homebrew file of what is in the
// library, and works out what a game or a campaign is given. Nothing here is kept, and nothing knows a game or a request.
// A thing is { kind, id, name, dmOnly, data, origin }: an entry of a homebrew file (content-contract.js), and whose it was if it was brought in:
// { source, author, license, url, attribution, redistribution }, words only, as the license of its file said.
const Contract = require("./content-contract.js");
const Csv = require("./homebrew-csv.js");
const Fields = require("./homebrew-fields.js");
const Kinds = require("./homebrew-kinds.js");
const Preview = require("./homebrew-preview.js");
const ImprovisedActions = require("./improvised-actions.js");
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

const said = l => l ? Object.fromEntries([["license", l.id], ["url", l.url], ["attribution", l.attribution], ["redistribution", l.redistribution]].filter(([, v]) => typeof v === "string" && v)) : {};
// What comes in gets ids of its own, and what refers to each other goes on doing so. source: the collection they were in.
function arrive(entries, { source = null, license = null, author = "" } = {}, newId) {
  const from = source && Contract.namespaceOf(source.id) || NAMESPACE, ids = new Map(entries.map(e => [from + ":" + placeOf(e), newId(e.name)]));
  const who = source && source.id !== SOURCE.id ? { source: source.id, ...(source.author || author ? { author: source.author || author } : {}), ...said(license) } : null;
  return entries.map(e => {
    const data = copy(e.data), id = ids.get(from + ":" + placeOf(e));
    for (const { ref, path } of Kinds.refsOf(e.kind, data)) if (ids.has(ref)) { const steps = path.split("/").slice(2), last = steps.pop(); steps.reduce((o, k) => o[k], data)[last] = `${NAMESPACE}:${ref.split(":")[1]}:${ids.get(ref)}`; }
    return { ...entryOf({ ...e, id, data }), ...(who ? { origin: who } : {}) };
  });
}

// The data of a thing of the library with what it refers to written anew. ids: "kind:id" of a thing of the library -> its new id.
function rekeyed(kind, was, ids) {
  const data = copy(was);
  for (const { ref, path } of Kinds.refsOf(kind, data)) {
    const at = Contract.parseKey(ref); if (!at || at.namespace !== NAMESPACE || !ids.has(at.kind + ":" + at.id)) continue;
    const steps = path.split("/").slice(2), last = steps.pop(); steps.reduce((o, k) => o[k], data)[last] = `${NAMESPACE}:${at.kind}:${ids.get(at.kind + ":" + at.id)}`;
  }
  return data;
}

// The things of the library ("kind:id") that a thing with this data points at.
const pointsAt = (kind, data) => Kinds.refsOf(kind, data).map(r => Contract.parseKey(r.ref)).filter(at => at && at.namespace === NAMESPACE).map(at => at.kind + ":" + at.id);

// ---------- the originals of the free rules ----------
// Only ever copied. Gear, spells and feats are taken as the rules lists have them (files: the tables of catalogs/srd-5.1); races, classes, their
// paths and the background, which are in no list, from pack, the collection as storage/built-in.js reads it.
function originals(pack, files) {
  const { knownLimits } = require("./spellcasting-2014.js"), lists = require("./rules-catalog.js").createRulesCatalog({ srd: files });
  const origin = { source: SRD, author: pack.source.author, ...said(pack.license) }, listed = new Set(["spell", "item", "magic-item", "weapon", "armor", "feat"]);
  const steps = read => { const out = []; for (let level = 1; level <= 20; level++) { const count = read(level); if (count && (!out.length || out.at(-1).count !== count)) out.push({ level, count }); } return out; };
  const some = o => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== null && v !== undefined && v !== "" && !(Array.isArray(v) && !v.length)));
  const made = [...listed].flatMap(kind => lists.list(kind, { role: "dm" }).map(o => { const { id, kind: _k, name, source: _s, references: _r, ...data } = lists.get(o.id, { role: "dm" }); return { kind, id: id.split(":")[2], name, data: some(copy(data)), origin }; }))
    .concat(pack.entries.filter(e => KINDS.includes(e.kind) && !listed.has(e.kind) && e.kind !== "condition").map(e => {
      const { subclassLevels, ...data } = some(copy(e.data)); // (a class of one's own says at which level its own paths begin)
      if (e.kind === "class" && data.casting) {
        const cantrips = steps(l => knownLimits(e.id, l).cantrips), known = steps(l => knownLimits(e.id, l).spellsKnown);
        data.casting = { ...data.casting, ...(cantrips.length ? { cantrips } : {}), ...(data.casting.mode === "known" ? { known } : {}), lists: [e.id] };
      }
      return { kind: e.kind, id: e.id, name: e.name, data, origin };
    }));
  // (the game has the conditions of the rules itself, and one of your own may not be called the same)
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
  const others = [...new Map(things.filter(t => t.origin).map(t => [JSON.stringify(t.origin), t.origin])).values()], held = others.find(o => !Contract.mayRedistribute(o));
  const own = things.some(t => !t.origin), credit = [...new Set(others.map(o => o.attribution || (o.author ? `${o.source}, by ${o.author}` : "")).filter(Boolean))].join("\n\n").slice(0, Contract.LIMITS.attribution);
  if (others.length === 1 && !own) { const o = others[0]; return { ...(o.license ? { id: o.license } : {}), ...(o.url ? { url: o.url } : {}), ...(o.attribution ? { attribution: o.attribution } : {}), redistribution: o.redistribution || "unknown" }; }
  return { redistribution: held || own && !share ? "unknown" : credit ? "with-attribution" : "allowed", ...(credit ? { attribution: credit } : {}) };
}
// A homebrew file of them, with a name of its own. Its keys are its own as well: what refers to each other in it is written anew.
function file(things, { title = "", author = "", share = false, version = "1.0.0" } = {}) {
  const name = String(title).replace(/\s+/g, " ").trim().slice(0, 80) || "My homebrew", by = String(author).replace(/\s+/g, " ").trim().slice(0, 80);
  let id = Fields.slug(name).slice(0, 60).replace(/-+$/, "") || "my-homebrew"; if (!Contract.namespaceOf(id) || Contract.BUILT_IN.includes(id)) id = "my-" + id;
  const to = Contract.namespaceOf(id), text = JSON.stringify(things.map(entryOf)), entries = JSON.parse(text.split(`"${NAMESPACE}:`).join(`"${to}:`));
  const { pack, findings } = Contract.checkPack(packOf(entries, { source: { id, name, ...(by ? { author: by } : {}) }, packVersion: version, license: licenseOf(things, share) }), { validators: Kinds.validators });
  if (!pack) { const f = findings.find(x => x.severity === "error"), e = things[f.index]; refuse(422, "NOT_USABLE", (e ? `"${e.name}": ` : "") + f.message); }
  // ask: whose work is in it without a word that it may be passed on
  return { name: id + ".json", pack, ask: [...new Set(things.filter(t => t.origin && !Contract.mayRedistribute(t.origin)).map(t => t.origin.author || t.origin.source))] };
}

// A thing as a game keeps it, in its saved game (state.builderEntries), and how the rules lists have it there.
// { option } for the rules lists, { preset } for the DM's effects, { condition }, { person } (npc.js personOf reads it with the monsters there are) or
// { block }, a monster whose numbers an NPC uses.
function inGame(t) {
  const key = keyOf(t); // (it is of no installed collection, so nothing here names one)
  if (t.kind === "effect") return { preset: Kinds.presetOf(t, key) };
  if (t.kind === "condition") return { condition: { key, ...Kinds.conditionOf(t) } };
  if (t.kind === "npc") return { person: { entry: entryOf(t), key } };
  if (t.kind === "monster") return { block: { key, data: { ...t.data, name: t.name } } };
  // a campaign rule may hold a ruling for an improvised action (improvised-play.js offers it)
  const ruling = t.kind === "mechanic" && t.data.ruling ? ImprovisedActions.readAction({ ...t.data.ruling, id: "hb-" + t.id.slice(0, 50), name: t.name, ...(t.data.ruling.say || !t.data.text ? {} : { say: t.data.text }) }, { ...ImprovisedActions.DEFAULTS, autoSuccess: true }).action : null;
  return { option: { ...Kinds.optionOf(t) }, ...(ruling ? { ruling: { ...ruling, ...(t.dmOnly ? { dmOnly: true } : {}) } } : {}) };
}
// Things put into a list of them, all or none: the new list. The one that was asked for comes first, then what it cannot do without. where: "game" or
// "campaign", for the words. One that is there in another state, or whose name is taken, is refused unless replace says that it goes in its place
// or another that it comes in as a copy.
const same = (a, b) => JSON.stringify([a.kind, a.id, a.name, !!a.dmOnly, a.data]) === JSON.stringify([b.kind, b.id, b.name, !!b.dmOnly, b.data]);
function placed(list, things, { where = "game", replace = false, another = false } = {}) {
  const next = [...list];
  things.forEach((t, i) => {
    const e = entryOf(t), at = next.findIndex(o => o && o.kind === e.kind && o.id === e.id), called = n => next.some((o, k) => k !== at && o && o.kind === e.kind && String(o.name).toLowerCase() === n.toLowerCase());
    if (at >= 0 && same(next[at], e)) return;
    if (at >= 0 && !replace && !another) refuse(409, "NAME_TAKEN", (next[at].name === e.name ? `The ${where} has another state of ${e.name}` : `The ${where} has ${e.name} as ${next[at].name}`) + (i ? ", which this needs" : "") + ". Put this one in its place?");
    if (at < 0 && !i && called(e.name)) {
      if (!replace && !another) refuse(409, "NAME_TAKEN", `${e.name} is in this ${where} already. Put this one in its place?`);
      // heroes know the one that is there by its id, so the new one takes that over
      if (replace) { const k = next.findIndex(o => o && o.kind === e.kind && String(o.name).toLowerCase() === e.name.toLowerCase()); next[k] = { ...e, id: next[k].id }; return; }
      const base = e.name.slice(0, 70) + " copy"; e.name = base; for (let n = 2; called(e.name); n++) e.name = base + " " + n;
    }
    if (at >= 0) next[at] = e; else next.push(e);
  });
  return next;
}

// ---------- a campaign's own homebrew file (content/homebrew.json) ----------
// What a campaign's rules options (content/rules-catalog.json) have no place for: whole classes, effects, conditions, NPCs, and things that hold
// others of the library. It is an ordinary homebrew file, and a game of the campaign uses it as what was added to the game itself.
const RULE_LIKE = ["class", "effect", "condition", "npc"], ownRefs = e => Kinds.refsOf(e.kind, e.data).map(r => r.ref).filter(r => r.startsWith(NAMESPACE + ":"));
const keptWhole = t => RULE_LIKE.includes(t.kind) || !!(t.data && t.data.ruling) || ownRefs(t).length > 0;
// The file read: { entries, credit, problems }. What cannot be used is left out and named in problems; so is what needs something left out.
function readCampaign(text) {
  const none = why => ({ entries: [], credit: "", problems: why ? [why] : [] }); if (!text || !text.trim()) return none();
  let v; try { v = JSON.parse(text); } catch { return none("it is not JSON"); }
  const from = isObject(v) && isObject(v.source) && Contract.namespaceOf(v.source.id); if (!from || !Array.isArray(v.entries)) return none("it is not a homebrew file");
  if (from !== NAMESPACE) v = JSON.parse(JSON.stringify(v).split(`"${from}:`).join(`"${NAMESPACE}:`)); // one that somebody saved elsewhere and put there
  v = { ...v, source: { ...SOURCE } };
  const problems = [], credit = isObject(v.license) && typeof v.license.attribution === "string" ? v.license.attribution : ""; let list = v.entries;
  for (;;) {
    if (!list.length) return { entries: [], credit, problems };
    const { pack, findings } = Contract.checkPack({ ...v, entries: list }, { validators: Kinds.validators });
    if (pack) { list = pack.entries; break; }
    const errors = findings.filter(f => f.severity === "error"), bad = new Map(errors.filter(f => Number.isInteger(f.index)).map(f => [f.index, f.message]));
    if (!bad.size) return none(errors[0] ? errors[0].message : "it cannot be read");
    for (const [i, why] of bad) problems.push(`"${String(isObject(list[i]) && list[i].name || "entry " + (i + 1)).slice(0, 80)}": ${why}`);
    list = list.filter((_, i) => !bad.has(i));
  }
  for (;;) {
    const there = new Set(list.map(keyOf)), lost = list.filter(e => ownRefs(e).some(r => !there.has(r))); if (!lost.length) return { entries: list.map(entryOf), credit, problems };
    for (const e of lost) problems.push(`"${e.name}" needs something that is not in the file`);
    list = list.filter(e => !lost.includes(e));
  }
}
// The file to write. credit: who is to be thanked already; things: what comes in, with whose it was.
function campaignFile(entries, { credit = "", things = [] } = {}) {
  const thanks = [...new Set([credit, ...things.filter(t => t.origin).map(t => licenseOf([t]).attribution || (t.origin.author ? `${t.origin.source}, by ${t.origin.author}` : ""))].filter(Boolean))];
  const all = thanks.filter((c, i) => !(i && credit.includes(c))).join("\n\n").slice(0, Contract.LIMITS.attribution);
  const { pack, findings } = Contract.checkPack(packOf(entries, { license: { redistribution: "unknown", ...(all ? { attribution: all } : {}) } }), { validators: Kinds.validators });
  if (!pack) { const f = findings.find(x => x.severity === "error"), e = entries[f.index]; refuse(422, "NOT_USABLE", (e ? `"${e.name}": ` : "") + f.message); }
  return pack;
}
// Who of these cannot do without the thing with this key
const needing = (entries, key) => entries.filter(e => ownRefs(e).includes(key));
// What this one cannot do without, of these: straight away or through another
function needs(t, entries) {
  const out = [], seen = new Set([keyOf(t)]);
  add(t);
  function add(e) { for (const r of ownRefs(e)) { const o = !seen.has(r) && entries.find(x => keyOf(x) === r); if (o) { seen.add(r); out.push(o); add(o); } } }
  return out;
}

// How a campaign keeps anything else, among its rules options (content/rules-catalog.json).
function forCampaign(t) {
  const { manual, collection, id, ...option } = Kinds.optionOf(entryOf(t));
  // A campaign keeps no field for what a thing does, nor for how a trap, a poison and the like work: that is said in its text.
  const told = Fields.of(t.kind).filter(f => f.key !== "text" && f.key !== "page" && t.data[f.key] != null && (f.key === "effects" || option.kind !== t.kind && t.kind !== "subclass")).map(f => `${f.label}: ${Fields.show(t.kind, f.key, t.data[f.key]).replace(/\n/g, "; ")}`);
  return told.length ? { ...option, text: [option.text, told.join("\n")].filter(Boolean).join("\n\n") } : option;
}

module.exports = { SOURCE, NAMESPACE, KINDS, LIMITS, BuilderError, check, open, table, arrive, pointsAt, originals, whole, rekeyed, licenseOf, file, inGame, placed, keptWhole, readCampaign, campaignFile, needing, needs, forCampaign, entryOf, keyOf };
