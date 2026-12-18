"use strict";
// Two campaign folders compared by what they mean, not how they are written: JSON files by their values (key order and
// formatting left aside, the order of a list kept), notes and text by their words (line endings left aside), pictures and
// anything else by their bytes. Used by the Creator round-trip tests (docs/campaign-creator.md, "Round trip").
// comparePacks(a, b, { ignore }) answers a list of { file, what, detail }: what is "missing" (in a only), "added" (in b only)
// or "changed". ignore(file, pathInFile) leaves out a value (pathInFile is null for the whole file).
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");

function walk(dir, rel = "", out = []) {
  let es = []; try { es = fs.readdirSync(path.join(dir, rel), { withFileTypes: true }); } catch { return out; }
  for (const e of es) { const r = rel ? rel + "/" + e.name : e.name; if (e.isDirectory()) walk(dir, r, out); else if (e.isFile()) out.push(r); }
  return out;
}
const TEXT = /\.(md|txt|csv)$/i;
const record = v => v !== null && typeof v === "object" && !Array.isArray(v);
// The places two values differ, as [path, a, b], at most `most` of them.
function jsonDiff(a, b, at = "", out = [], most = 20, skip = () => false) {
  if (out.length >= most || skip(at)) return out;
  if (Array.isArray(a) && Array.isArray(b)) {
    if (a.length !== b.length) out.push([at + ".length", a.length, b.length]);
    for (let i = 0; i < Math.min(a.length, b.length); i++) jsonDiff(a[i], b[i], at + "[" + i + "]", out, most, skip);
    return out;
  }
  if (record(a) && record(b)) {
    for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) {
      const p = at + "." + k; if (skip(p)) continue;
      if (!(k in a)) out.push([p, undefined, b[k]]); else if (!(k in b)) out.push([p, a[k], undefined]); else jsonDiff(a[k], b[k], p, out, most, skip);
    }
    return out;
  }
  if (a !== b && !(Number.isNaN(a) && Number.isNaN(b))) out.push([at || ".", a, b]);
  return out;
}
const short = v => { const s = v === undefined ? "(none)" : JSON.stringify(v); return s.length > 120 ? s.slice(0, 117) + "..." : s; };
function comparePacks(a, b, { ignore = () => false } = {}) {
  const fa = new Set(walk(a)), fb = new Set(walk(b)), out = [];
  for (const f of [...new Set([...fa, ...fb])].sort()) {
    if (ignore(f, null)) continue;
    if (!fb.has(f)) { out.push({ file: f, what: "missing", detail: "" }); continue; }
    if (!fa.has(f)) { out.push({ file: f, what: "added", detail: "" }); continue; }
    const x = fs.readFileSync(path.join(a, ...f.split("/"))), y = fs.readFileSync(path.join(b, ...f.split("/")));
    if (/\.json$/i.test(f)) {
      let va, vb; try { va = JSON.parse(x.toString("utf8")); vb = JSON.parse(y.toString("utf8")); } catch (e) { out.push({ file: f, what: "changed", detail: "not JSON: " + e.message }); continue; }
      const d = jsonDiff(va, vb, "", [], 20, p => ignore(f, p));
      if (d.length) out.push({ file: f, what: "changed", detail: d.map(([p, u, v]) => p + ": " + short(u) + " -> " + short(v)).join("; ") });
    } else if (TEXT.test(f)) {
      const n = s => s.toString("utf8").replace(/\r\n?/g, "\n");
      if (n(x) !== n(y)) out.push({ file: f, what: "changed", detail: "text differs" });
    } else if (crypto.createHash("sha256").update(x).digest("hex") !== crypto.createHash("sha256").update(y).digest("hex")) out.push({ file: f, what: "changed", detail: "bytes differ" });
  }
  return out;
}
// The files of b that are not written byte for byte as in a (whatever they mean): what a re-save reformatted.
function rewritten(a, b) {
  const out = [];
  for (const f of walk(b)) { let x; try { x = fs.readFileSync(path.join(a, ...f.split("/"))); } catch { continue; } if (!x.equals(fs.readFileSync(path.join(b, ...f.split("/"))))) out.push(f); }
  return out.sort();
}
module.exports = { comparePacks, jsonDiff, rewritten, walk };
