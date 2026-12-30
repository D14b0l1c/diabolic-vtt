"use strict";
// What a homebrew pack would add, worked out without adding it: every entry checked, compared with what is installed, and its references
// followed. One bad entry does not hide the others: the good ones can be chosen by themselves. Pure. See docs/workshop.md.
const Contract = require("./content-contract.js");
const Kinds = require("./homebrew-kinds.js");

const LIMITS = Object.freeze({ findings: 1000, changes: 50, shown: 300, given: 60000 });
const isObject = v => !!v && typeof v === "object" && !Array.isArray(v);
const own = (o, k) => isObject(o) && Object.hasOwn(o, k) ? o[k] : undefined;
const placeOf = e => own(e, "kind") + ":" + own(e, "id");

// The fields that differ, each with its value before and after. A list is one value. Long texts are cut for showing.
function changesBetween(before, after) {
  const out = [], cut = v => { const s = typeof v === "string" ? v : v === undefined ? undefined : JSON.stringify(v); return s !== undefined && s.length > LIMITS.shown ? s.slice(0, LIMITS.shown) + "…" : v; };
  const walk = (a, b, path) => {
    if (a !== undefined && b !== undefined && Contract.canonicalJson(a) === Contract.canonicalJson(b)) return;
    if (isObject(a) && isObject(b)) { for (const k of [...new Set([...Object.keys(a), ...Object.keys(b)])].sort()) walk(own(a, k), own(b, k), path + "/" + k.replace(/~/g, "~0").replace(/\//g, "~1")); return; }
    out.push({ path, ...(a === undefined ? {} : { before: cut(a) }), ...(b === undefined ? {} : { after: cut(b) }) });
  };
  walk(before, after, "");
  return out;
}

// value: a parsed pack. known: Set of the keys that come with the application. matched: the collections it needs that are installed in a
// version it accepts, by id; null when nobody has looked. installed: the entries of this collection that are there now,
// in the contract's normal form. select: "all", "valid" (whatever has no error) or a list of "<kind>:<id>".
// already: findings made before, each with the index of its entry (a table's bad cells). nameOf(index): how to call an entry's place.
function preview(value, { known = new Set(), matched = null, installed = [], select = "all", already = [], table = false, nameOf = i => `Entry ${i + 1}` } = {}) {
  const findings = [], told = new Set(), blocked = new Set();
  const note = f => {
    const mark = JSON.stringify([f.index, f.path, f.code, f.message]); if (told.has(mark)) return;
    told.add(mark); findings.push(f);
    if (f.severity === "error" && f.index !== undefined) blocked.add(f.index);
  };
  const about = (index, severity, code, path, message) => note({ severity, code, path, message, index });
  const input = Array.isArray(own(value, "entries")) && value.entries.length <= Contract.LIMITS.list ? value.entries : [];

  for (const f of already) note(f);
  const cells = new Set(already.filter(f => f.severity === "error").map(f => f.index + f.path));
  const places = new Map();
  input.forEach((e, i) => { if (typeof own(e, "id") === "string" && typeof own(e, "kind") === "string") places.set(placeOf(e), [...(places.get(placeOf(e)) || []), i]); });
  for (const [, at] of places) if (at.length > 1) for (const i of at) { const other = at.find(x => x !== i); about(i, "error", "DUPLICATE_ENTRY", "/id", `${nameOf(other)} has the same kind and id. Give one of them another id.`); }
  // the rules lists have classes and paths under one name, so these two share their ids
  for (const [place, at] of places) if (place.startsWith("class:") && places.has("sub" + place)) for (const i of [...at, ...places.get("sub" + place)]) about(i, "error", "DUPLICATE_ENTRY", "/id", `A class and a subclass of this file are both called "${place.slice(6, 90)}". Give one of them another id.`);
  input.forEach((e, i) => { const kind = own(e, "kind"); if (Contract.KINDS.includes(kind) && !Kinds.KINDS.includes(kind)) about(i, "error", "KIND_UNSUPPORTED", "/kind", `This server cannot check a ${kind} yet. It reads: ${Kinds.KINDS.join(", ")}.`); });

  // a stat block, an effect and a class have parts of their own, which a row of cells cannot hold
  if (table) input.forEach((e, i) => { const kind = own(e, "kind"); if (["monster", "creature", "effect", "class"].includes(kind)) about(i, "error", "KIND_UNSUPPORTED", "/kind", `A table cannot hold ${kind === "effect" ? "an effect" : kind === "class" ? "a whole class" : "a monster"}. Send it in a JSON file.`); });

  // The contract gives no pack while anything is wrong, so the entries with errors are taken out until the rest passes.
  const aside = new Set([...blocked].filter(i => findings.some(f => f.index === i && ["DUPLICATE_ENTRY", "KIND_UNSUPPORTED"].includes(f.code))));
  let pack = null, packErrors = false;
  for (;;) {
    const kept = input.map((_, i) => i).filter(i => !aside.has(i)), before = aside.size;
    const said = Contract.checkPack(input.length ? { ...value, entries: kept.map(i => input[i]) } : value, { validators: Kinds.validators });
    pack = said.pack;
    for (const { index, entry, ...f } of said.findings) {
      if (index === undefined) { if (f.code !== "MORE_FINDINGS") { note(f); if (f.severity === "error") packErrors = true; } continue; }
      const i = kept[index];
      if (f.severity === "error") aside.add(i);
      if (!cells.has(i + f.path)) note({ ...f, index: i }); // a cell that could not be read has been spoken of
    }
    if (pack || packErrors || aside.size === before) break;
  }
  const indexOf = new Map(input.map((e, i) => [placeOf(e), i]));
  const good = new Map((pack ? pack.entries : []).map(e => [placeOf(e), e]).filter(([k]) => !blocked.has(indexOf.get(k))));

  // ----- references -----
  const namespace = pack && Contract.namespaceOf(pack.source.id), links = new Map();
  for (const [place, e] of good) links.set(place, Kinds.refsOf(e.kind, e.data).map(r => { const at = Contract.parseKey(r.ref); return { ...r, at, place: at && at.namespace === namespace ? at.kind + ":" + at.id : null }; }));
  const drop = (place, code, path, message) => { about(indexOf.get(place), "error", code, path, message); good.delete(place); };
  for (const [place, refs] of links) for (const r of refs) if (!r.place && !known.has(r.ref)) {
    const builtIn = r.at && Contract.BUILT_IN.includes(r.at.namespace);
    drop(place, "UNRESOLVED_REFERENCE", r.path, builtIn || !r.at || !r.at.namespace.startsWith("hb-") ? `There is no "${r.ref}".` : `"${r.ref}" belongs to another collection, which is not installed.`);
  }
  const looped = loops(links);
  for (const [place, way] of looped) if (good.has(place)) drop(place, "REFERENCE_CYCLE", links.get(place).find(r => way.includes(r.place)).path, "This holds itself: " + way.join(" > ") + ".");
  for (let again = true; again;) {
    again = false;
    for (const [place, refs] of links) for (const r of refs) if (good.has(place) && r.place && !good.has(r.place)) {
      again = true;
      drop(place, "UNRESOLVED_REFERENCE", r.path, indexOf.has(r.place) ? `"${r.ref}" is in the file but has errors of its own.` : `There is no "${r.ref}" in the file.`);
    }
  }
  (Array.isArray(own(value, "dependencies")) ? value.dependencies : []).forEach((d, i) => {
    const id = own(d, "source"); if (!pack || (matched ? matched.includes(id) : [...known].some(k => k.startsWith(Contract.namespaceOf(id) + ":")))) return;
    const need = own(d, "required") !== false; if (need) packErrors = true;
    note({ severity: need ? "error" : "warning", code: "DEPENDENCY_MISSING", path: `/dependencies/${i}/source`, message: `The collection "${id}" is not installed in a version this one accepts.` + (need ? "" : " The pack works without it.") });
  });

  // ----- what is chosen, and what that needs -----
  const wanted = place => select === "all" || (select === "valid" ? good.has(place) : select.includes(place));
  if (Array.isArray(select)) for (const s of select) if (!indexOf.has(s)) { packErrors = true; note({ severity: "error", code: "NOT_IN_FILE", path: "", message: `"${s.slice(0, 90)}" was chosen and is not in the file.` }); }
  const needs = [];
  for (const place of good.keys()) if (wanted(place)) for (const r of links.get(place)) if (r.place && !wanted(r.place) && !needs.some(n => n.entry === r.place && n.neededBy === place)) needs.push({ entry: r.place, neededBy: place });

  // ----- compared with what is there -----
  const there = new Map(installed.map(e => [placeOf(e), e])), summary = { new: 0, changed: 0, unchanged: 0, blocked: 0, unchecked: 0, notChosen: 0 };
  // ("unchecked": the pack itself has an error, which is to be put right first)
  const wrong = new Map(); for (const f of findings) if (f.severity === "error" && f.index !== undefined) wrong.set(f.index, [...(wrong.get(f.index) || []), f]);
  const entries = input.map((e, index) => {
    const place = placeOf(e), g = blocked.has(index) ? null : good.get(place), selected = select === "all" || wanted(place);
    const changes = g && there.has(place) ? changesBetween(there.get(place), g) : null;
    const status = !g ? (blocked.has(index) ? "blocked" : "unchecked") : !changes ? "new" : changes.length ? "changed" : "unchanged", word = v => typeof v === "string" ? v.slice(0, 120) : null;
    if (!selected) summary.notChosen++; else summary[status]++;
    return { index, kind: word(own(e, "kind")), id: word(own(e, "id")), name: g ? g.name : word(own(e, "name")), status, selected, ...(g ? { ...(g.dmOnly ? { dmOnly: true } : {}), data: g.data } : blocked.has(index) ? asGiven(e, wrong.get(index) || []) : {}),
      ...(changes && changes.length ? { changes: changes.slice(0, LIMITS.changes), changeCount: changes.length } : {}) };
  });
  const chosen = pack ? pack.entries.filter(e => good.has(placeOf(e)) && wanted(placeOf(e))) : [];
  const usable = !!pack && !packErrors && !needs.length && chosen.length > 0 && !entries.some(e => e.selected && e.status === "blocked");
  return { usable, summary, needs, entries, findings, ...(pack ? { source: pack.source, packVersion: pack.packVersion, ruleset: pack.ruleset, license: pack.license, dependencies: pack.dependencies.map(d => ({ source: d.source, versions: d.versions })) } : {}),
    // an entry the file no longer has stays installed until somebody takes it out
    absent: pack ? [...there.keys()].filter(k => !indexOf.has(k)).sort() : [],
    // what would be installed, word for word, and the name of exactly that
    ...(usable ? { digest: Contract.packDigest({ ...pack, entries: chosen }), pack: Contract.canonicalJson({ ...pack, entries: chosen }) } : {}) };
}

// An entry with errors, as the file has it, with what is wrong: the page asks for just that (client/homebrew-draft.js).
function asGiven(e, errors) {
  const data = own(e, "data"), fits = isObject(data) && JSON.stringify(data).length <= LIMITS.given;
  return { ...(own(e, "dmOnly") === true ? { dmOnly: true } : {}), ...(fits ? { given: data } : {}), problems: errors.slice(0, 30).map(({ code, path, message }) => ({ code, path, message })) };
}

// The entries that come back to themselves: place -> the way round.
function loops(links) {
  const out = new Map(), state = new Map();
  for (const start of links.keys()) {
    if (state.has(start)) continue;
    const way = [start], left = [[...links.get(start)]]; state.set(start, 1);
    while (way.length) {
      const next = left.at(-1).pop();
      if (!next) { state.set(way.pop(), 2); left.pop(); continue; }
      const to = next.place; if (!to || !links.has(to)) continue;
      if (state.get(to) === 1) { const ring = [...way.slice(way.indexOf(to)), to]; for (const p of ring) if (!out.has(p)) out.set(p, ring); }
      else if (!state.has(to)) { state.set(to, 1); way.push(to); left.push([...links.get(to)]); }
    }
  }
  return out;
}

module.exports = { preview, changesBetween, LIMITS };
