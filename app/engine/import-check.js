"use strict";
// The whole look at one file: what it is (import-inspect.js), and for homebrew what is in it and what it would add. Pure; run by import-worker.js.
//   inspected      it cannot be used; the findings say why
//   needs_mapping  a CSV table whose columns nobody has explained yet: `table` has them, with a proposal
//   opened         a ZIP of several such files (homebrew-bundle.js): `parts` names them
//   ready          `preview` says what it would add; usable or not
const { inspect } = require("./import-inspect.js");
const Table = require("./homebrew-csv.js");
const { preview, LIMITS } = require("./homebrew-preview.js");

function look(bytes, { mapping = null, known = [], installed = [], matched = null } = {}) {
  const { family, findings } = inspect(bytes);
  if (findings.some(f => f.severity === "error")) return done("inspected", family, findings);
  const bundle = family === "zip" && require("./homebrew-bundle.js").look(bytes);
  if (bundle) return { ...done(bundle.parts.length ? "opened" : "inspected", "bundle-zip", bundle.findings), ...(bundle.parts.length ? { parts: bundle.parts } : {}) };
  if (family === "zip") { const r = require("./homebrew-rooms.js").look(bytes, (mapping && mapping.select) || "all"); return r.preview ? withPreview("rooms-zip", { findings: r.findings, ...r.preview }) : done("inspected", family, r.findings); }
  const text = new TextDecoder("utf-8").decode(bytes), options = { known: new Set(known), installed, matched, select: (mapping && mapping.select) || "all" };
  if (family === "homebrew-json") return withPreview(family, preview(JSON.parse(text), options));
  const read = Table.read(text); if (!read.headers) return done("inspected", family, read.findings);
  const table = { headers: read.headers, rows: read.rows.length, fingerprint: read.fingerprint, proposal: Table.propose(read), choices: Table.choices() };
  if (!mapping || !mapping.columns) return { ...done("needs_mapping", family, []), table };
  const made = Table.toPack(read, mapping), general = made.findings.filter(f => f.index === undefined);
  if (made.unitMissing) return { ...done("needs_mapping", family, made.findings), table };
  const p = preview(made.value, { ...options, already: made.findings.filter(f => f.index !== undefined), table: true, nameOf: i => "Row " + made.places[i] });
  p.entries.forEach(e => { e.row = made.places[e.index]; });
  p.findings = [...general, ...p.findings.map(f => {
    if (f.index === undefined || f.row !== undefined) return f;
    const column = Table.columnOf(mapping, f.path); return { ...f, row: made.places[f.index], ...(column ? { column } : {}) };
  })];
  return { ...withPreview(family, p), table };
}
// errors first, then in the order of the file
const order = list => list.map((f, i) => [f, i]).sort(([a, i], [b, j]) => (a.severity === "error" ? 0 : 1) - (b.severity === "error" ? 0 : 1) || (a.index ?? -1) - (b.index ?? -1) || i - j).map(([f]) => f);
const done = (state, family, all) => { const f = order(all); return { state, family, findings: f.slice(0, LIMITS.findings), findingCount: f.length }; };
const withPreview = (family, { findings, ...p }) => ({ ...done("ready", family, findings), preview: p });

module.exports = { look };
