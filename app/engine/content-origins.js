"use strict";
// Diabolic VTT - where the entries inside a hero's build come from (docs/hero-files.md). A build may hold the numbers of entries that
// the SRD does not have; build.origins says which collection, campaign or game each is from, so that it stays known in every game and
// file the hero goes to:
//   [{ ids, release?, digest?, campaign?, game?, source?: { id, name, author }, version?, license?: { id, url, attribution, redistribution } }]
// One record for all the entries of one origin. ids are content keys; together with the record's release, digest, campaign and game each
// is a pinned reference of the content contract (content-contract.js parsePin). It is what a file or a collection says of itself, never
// proof, and no number is worked out from it.
// Pure: no I/O, no clock, no randomness.
const Contract = require("./content-contract.js");

const LIMITS = Object.freeze({ records: 40, ids: 400 });
const PIN = ["release", "digest", "campaign", "game"];
const isObj = v => !!v && typeof v === "object" && !Array.isArray(v);
const arr = v => (Array.isArray(v) ? v : []);
const texts = (v, parts) => {
  const out = {};
  for (const [k, max] of Object.entries(parts)) if (isObj(v) && typeof v[k] === "string" && v[k].trim()) out[k] = v[k].trim().slice(0, max);
  return Object.keys(out).length ? out : undefined;
};
const { line, url, attribution, name } = Contract.LIMITS;

// What a record says besides its ids, or null when there is nothing in it.
function about(v) {
  if (!isObj(v)) return null;
  const out = {}, source = texts(v.source, { id: 80, name, author: line }), version = texts(v, { version: 40 }), license = texts(v.license, { id: name, url, attribution });
  for (const k of PIN) if (typeof v[k] === "string") out[k] = v[k];
  if (source) out.source = source;
  if (version) out.version = version.version;
  const may = isObj(v.license) && Contract.REDISTRIBUTION.includes(v.license.redistribution) ? { redistribution: v.license.redistribution } : null;
  if (license || may) out.license = { ...license, ...may };
  return Object.keys(out).length ? out : null;
}
const pinOf = (id, record) => Contract.parsePin({ ref: id, ...Object.fromEntries(PIN.filter(k => record[k] !== undefined).map(k => [k, record[k]])) });

// origins with each id in one record: a record is left out when nothing in it can be read, an id when it is no pinned reference there.
function clean(origins) {
  const out = [], seen = new Set();
  for (const raw of arr(origins)) {
    const record = about(raw); if (!record || out.length >= LIMITS.records) continue;
    const ids = [];
    for (const id of arr(raw.ids)) if (typeof id === "string" && seen.size < LIMITS.ids && !seen.has(id) && pinOf(id, record)) { seen.add(id); ids.push(id); }
    if (ids.length) out.push({ ids, ...record });
  }
  return out;
}
// { pin, source?, version?, license? } of an entry, or null when nothing is on record
function find(origins, id) {
  const record = arr(origins).find(o => isObj(o) && arr(o.ids).includes(id)), said = about(record), pin = said && pinOf(id, said);
  if (!pin) return null;
  for (const k of PIN) delete said[k];
  return { pin, ...said };
}
// origins with one entry's origin written over what was there
function put(origins, id, origin) {
  const record = about(origin); if (!record || !pinOf(id, record)) return arr(origins);
  const others = arr(origins).map(o => ({ ...o, ids: arr(o.ids).filter(x => x !== id) })).filter(o => o.ids.length), text = Contract.canonicalJson(record);
  const at = others.findIndex(o => Contract.canonicalJson(about(o)) === text);
  return at < 0 ? [...others, { ids: [id], ...record }] : others.map((o, i) => (i === at ? { ...o, ids: [...o.ids, id] } : o));
}

module.exports = { LIMITS, clean, find, put };
