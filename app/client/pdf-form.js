// Diabolic VTT - what somebody typed into the form of a PDF (docs/sheet-pdf.md): { field name: text or true/false }. Only the
// form's fields are read; the page's drawing, scripts, links and attachments in the file are never looked at or run.
// Every object in the file is collected in the order it was written, and a later one replaces an earlier one, which is how a
// PDF that was filled in and saved again holds its changes. No table of contents (xref) is needed.
// Pure but for unpacking (DecompressionStream, which browsers and Node both have). Limits keep a hostile file from filling memory.
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.PdfForm = factory();
})(typeof globalThis === "object" ? globalThis : this, function () {
  const LIMITS = { file: 30e6, stream: 20e6, unpacked: 80e6, objects: 200000, depth: 60, fields: 5000, text: 20000 };
  class PdfError extends Error { constructor(code, message) { super(message); this.code = code; } }
  const refuse = (code, message) => { throw new PdfError(code, message); };
  const latin = bytes => { let s = ""; for (let i = 0; i < bytes.length; i += 8192) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 8192)); return s; };

  // ---------- the objects of a PDF: Map (dictionary), Array, Name, Ref, Text (its bytes), number, true, false, null ----------
  class Name { constructor(n) { this.name = n; } }
  class Ref { constructor(n) { this.n = n; } }
  class Text { constructor(s) { this.bytes = s; } }
  class Word { constructor(w) { this.word = w; } }
  const SPACE = /[\0\t\n\f\r ]/, END = /[\0\t\n\f\r ()<>[\]{}/%]/;
  function parser(s, at) {
    let i = at;
    const skip = () => { for (;;) { while (i < s.length && SPACE.test(s[i])) i++; if (s[i] !== "%") return; while (i < s.length && s[i] !== "\n" && s[i] !== "\r") i++; } };
    const word = () => { const from = i; while (i < s.length && !END.test(s[i])) i++; return s.slice(from, i); };
    function text() {
      let out = "", open = 1; i++;
      while (i < s.length) {
        const c = s[i++];
        if (c === "(") open++;
        else if (c === ")") { if (!--open) return new Text(out); }
        else if (c === "\\") {
          const e = s[i++], octal = /^[0-7]{1,3}/.exec(s.slice(i - 1, i + 2));
          if (octal) { out += String.fromCharCode(parseInt(octal[0], 8) & 255); i += octal[0].length - 1; }
          else if (e === "\r") { if (s[i] === "\n") i++; }
          else if (e !== "\n") out += { n: "\n", r: "\r", t: "\t", b: "\b", f: "\f" }[e] || e || "";
          continue;
        }
        out += c;
      }
      return new Text(out);
    }
    function value(depth = 0) {
      if (depth > LIMITS.depth) refuse("BAD_PDF", "This PDF could not be read.");
      skip();
      const c = s[i];
      if (c === undefined) return new Word("");
      if (c === "(") return text();
      if (c === "/") { i++; return new Name(word().replace(/#([0-9a-fA-F]{2})/g, (_, h) => String.fromCharCode(parseInt(h, 16)))); }
      if (c === "<" && s[i + 1] !== "<") {
        const to = s.indexOf(">", i), hex = s.slice(i + 1, to < 0 ? s.length : to).replace(/[^0-9a-fA-F]/g, ""); i = to < 0 ? s.length : to + 1;
        let out = ""; for (let k = 0; k < hex.length; k += 2) out += String.fromCharCode(parseInt((hex.slice(k, k + 2) + "0").slice(0, 2), 16));
        return new Text(out);
      }
      if (c === "<") {
        i += 2; const map = new Map();
        for (;;) { const k = value(depth + 1); if (!(k instanceof Name)) return map; const v = value(depth + 1); if (v instanceof Word) return map; map.set(k.name, v); }
      }
      if (c === "[") { i++; const list = []; for (;;) { const v = value(depth + 1); if (v instanceof Word) return list; list.push(v); } }
      if (c === ">" && s[i + 1] === ">") { i += 2; return new Word(">>"); }
      if (END.test(c)) { i++; return new Word(c); }
      const w = word();
      if (/^[+-]?(\d+\.?\d*|\.\d+)$/.test(w)) {
        const ref = /^\d+$/.test(w) ? /^[\0\t\n\f\r ]+\d+[\0\t\n\f\r ]+R(?![^\0\t\n\f\r ()<>[\]{}/%])/.exec(s.slice(i, i + 24)) : null;
        if (ref) { i += ref[0].length; return new Ref(Number(w)); }
        return Number(w);
      }
      return w === "true" ? true : w === "false" ? false : w === "null" ? null : new Word(w);
    }
    return { value, skip, get at() { return i; } };
  }

  async function inflate(bytes, room) {
    const out = [], reader = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("deflate")).getReader(); let size = 0;
    try {
      for (;;) { const { done, value } = await reader.read(); if (done) break; size += value.length; if (size > room) { reader.cancel().catch(() => {}); refuse("BAD_PDF", "This PDF is too large to read."); } out.push(value); }
    } catch (e) { if (e instanceof PdfError) throw e; /* bytes after the packed data end it with an error: what was read is whole */ }
    const all = new Uint8Array(size); let at = 0; for (const c of out) { all.set(c, at); at += c.length; }
    return all;
  }

  // every object: number -> value, and the trailers' dictionaries
  async function objects(bytes) {
    const s = latin(bytes), found = new Map(), trailers = [], re = /(\d+)[\0\t\n\f\r ]+\d+[\0\t\n\f\r ]+obj(?![A-Za-z])|\btrailer\b/g; let m, unpacked = 0;
    const put = (n, v) => { if (found.size >= LIMITS.objects) refuse("BAD_PDF", "This PDF is too large to read."); found.set(n, v); };
    while ((m = re.exec(s))) {
      const p = parser(s, re.lastIndex), v = p.value();
      if (m[1] === undefined) { if (v instanceof Map) trailers.push(v); re.lastIndex = Math.max(re.lastIndex, p.at); continue; }
      const n = Number(m[1]); re.lastIndex = Math.max(re.lastIndex, p.at);
      if (!(v instanceof Map)) { put(n, v); continue; }
      p.skip();
      if (s.startsWith("stream", p.at)) {
        let from = p.at + 6; if (s[from] === "\r") from++; if (s[from] === "\n") from++;
        const type = v.get("Type"), length = v.get("Length");
        let to = Number.isInteger(length) && length >= 0 && /^[\0\t\n\f\r ]*endstream/.test(s.slice(from + length, from + length + 20)) ? from + length : s.indexOf("endstream", from);
        if (to < 0) to = s.length;
        re.lastIndex = to;
        if (type instanceof Name && type.name === "XRef") { trailers.push(v); continue; }
        if (type instanceof Name && type.name === "ObjStm") {
          const f = [v.get("Filter")].flat(), packed = f[0] instanceof Name && f[0].name === "FlateDecode";
          if (f.length > 1 || (f[0] !== undefined && !packed) || v.has("DecodeParms") && [v.get("DecodeParms")].flat().some(d => d instanceof Map && Number(d.get("Predictor")) > 1)) refuse("BAD_PDF", "This PDF is packed in a way that cannot be read here. Open it, print it to a new PDF form, or fill the hero in by hand.");
          const raw = bytes.subarray(from, to), data = latin(packed ? await inflate(raw, Math.min(LIMITS.stream, LIMITS.unpacked - unpacked)) : raw); unpacked += data.length;
          const count = v.get("N"), first = v.get("First"), heads = parser(data, 0);
          if (!Number.isInteger(count) || !Number.isInteger(first)) continue;
          for (let k = 0; k < Math.min(count, LIMITS.objects); k++) { const num = heads.value(), offset = heads.value(); if (!Number.isInteger(num) || !Number.isInteger(offset)) break; put(num, parser(data, first + offset).value()); }
          continue;
        }
        v.stream = [from, to];
      }
      put(n, v);
    }
    return { found, trailers };
  }

  // text as PDFs write it: UTF-16 or UTF-8 when it says so, otherwise PDFDocEncoding (Latin-1 with some signs of its own)
  const DOC = { 0x80: "•", 0x81: "†", 0x82: "‡", 0x83: "…", 0x84: "—", 0x85: "–", 0x86: "ƒ", 0x87: "⁄", 0x88: "‹", 0x89: "›", 0x8a: "−", 0x8b: "‰", 0x8c: "„", 0x8d: "“", 0x8e: "”", 0x8f: "‘", 0x90: "’", 0x91: "‚", 0x92: "™", 0x93: "ﬁ", 0x94: "ﬂ", 0x95: "Ł", 0x96: "Œ", 0x97: "Š", 0x98: "Ÿ", 0x99: "Ž", 0x9a: "ı", 0x9b: "ł", 0x9c: "œ", 0x9d: "š", 0x9e: "ž", 0xa0: "€" };
  function decode(b) {
    const raw = () => Uint8Array.from(b, c => c.charCodeAt(0));
    let t = b.startsWith("\xfe\xff") ? new TextDecoder("utf-16be").decode(raw()) : b.startsWith("\xff\xfe") ? new TextDecoder("utf-16le").decode(raw()) : b.startsWith("\xef\xbb\xbf") ? new TextDecoder().decode(raw())
      : b.replace(/[\x80-\xa0]/g, c => DOC[c.charCodeAt(0)] || "");
    t = t.replace(/\x1b[^\x1b]{0,10}\x1b/g, "").replace(/\r\n?/g, "\n").replace(/[\0-\x08\x0b\x0c\x0e-\x1f]/g, "");
    return t.slice(0, LIMITS.text);
  }

  // The form of a PDF: { fields: { name: text | true | false } } in the order of the pages. A field in a group is named "group.name".
  // Throws a PdfError with words for the person when the file is no PDF, is locked or has no form.
  // The parts of a PDF for whoever reads something else of it (pdf-text.js): its objects, and what follows a reference.
  async function open(data, { most = LIMITS.file, large = "This PDF is too large. A character sheet is at most 30 MB." } = {}) {
    const bytes = data instanceof Uint8Array ? data : new Uint8Array(data);
    if (bytes.length > most) refuse("BAD_PDF", large);
    if (!latin(bytes.subarray(0, 1024)).includes("%PDF-")) refuse("BAD_PDF", "This is not a PDF.");
    const { found, trailers } = await objects(bytes);
    if (trailers.some(t => t.has("Encrypt") && t.get("Encrypt") !== null)) refuse("LOCKED_PDF", "This PDF is locked with a password or permissions. Save an unlocked copy and use that.");
    const at = v => { for (let i = 0; v instanceof Ref && i < 20; i++) v = found.get(v.n); return v instanceof Ref ? undefined : v; };
    const map = v => { v = at(v); return v instanceof Map ? v : null; }, list = v => { v = at(v); return Array.isArray(v) ? v : []; };
    const root = trailers.map(t => map(t.get("Root"))).filter(Boolean).at(-1) || [...found.values()].filter(v => v instanceof Map && (at(v.get("Type")) || {}).name === "Catalog").at(-1);
    return { bytes, at, map, list, root, trailers };
  }
  async function read(data) {
    const { bytes, at, map, list, root } = await open(data);
    const form = root && map(root.get("AcroForm")), out = new Map(), seen = new Set();
    const text = v => { v = at(v); return v instanceof Text ? decode(v.bytes) : v instanceof Map && v.stream && !v.has("Filter") ? decode(latin(bytes.subarray(...v.stream))) : v instanceof Name ? v.name : typeof v === "number" ? String(v) : ""; };
    function walk(ref, path, type, from, depth) {
      const f = map(ref); if (!f || seen.has(f) || depth > 20 || out.size >= LIMITS.fields) return; seen.add(f);
      const own = at(f.get("T")), name = own instanceof Text ? [path, decode(own.bytes)].filter(Boolean).join(".") : path;
      const kind = at(f.get("FT")) || type, value = f.has("V") ? f.get("V") : from, kids = list(f.get("Kids"));
      const inner = kids.filter(k => { const x = map(k); return x && x.has("T"); });
      if (inner.length) { for (const k of inner) walk(k, name, kind, value, depth + 1); return; }
      if (!name || !(kind instanceof Name)) return;
      if (kind.name === "Btn") {
        const on = v => { v = at(v); const n = v instanceof Name ? v.name : v instanceof Text ? v.bytes : ""; return !!n && n !== "Off"; };
        out.set(name, value !== undefined ? on(value) : [f, ...kids.map(map)].some(x => x && on(x.get("AS"))));
      } else if (kind.name === "Tx" || kind.name === "Ch") out.set(name, (Array.isArray(at(value)) ? at(value).map(text).join(", ") : text(value)).trim());
    }
    // the boxes as they lie on the pages, in that order, then any the form lists besides. Some programs write the boxes on the
    // pages and no form at all.
    const boxes = [], pages = new Set();
    (function page(ref, depth) {
      const p = map(ref); if (!p || pages.has(p) || depth > 30) return; pages.add(p);
      for (const k of list(p.get("Kids"))) page(k, depth + 1);
      for (const a of list(p.get("Annots"))) { let f = map(a); if (!f || (at(f.get("Subtype")) || {}).name !== "Widget") continue; for (let i = 0; i < 20 && map(f.get("Parent")); i++) f = map(f.get("Parent")); boxes.push(f); }
    })(root && root.get("Pages"), 0);
    for (const f of [...boxes, ...(form ? list(form.get("Fields")) : [])]) walk(f, "", null, undefined, 0);
    if (!out.size) refuse("NO_FORM", "This PDF has no boxes that were filled in on a computer. A scan, a photo or a printed copy cannot be read.");
    return { fields: Object.fromEntries(out) };
  }
  return { read, open, parser, inflate, latin, decode, Name, Text, Word, PdfError, LIMITS };
});
