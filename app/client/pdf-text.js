// Diabolic VTT - the words on the pages of a PDF, line by line in the order a person reads them (docs/homebrew-pdf.md).
//   open(data)   answers { count, title, author, page(n), pictures(n) }; page(n) answers { lines: [{ text, cells, size, bold, x, y }], lost, pictures }
//                pictures(n) answers [{ width, height, read() -> { type, bytes } as a PNG or JPEG file, or null }], the largest first
//   tidy(pages)  takes out what every page repeats: headers, footers and page numbers
// lost counts the letters whose font does not say what they are. Only drawn text is read: no script, link, form or attachment, and no
// words in pictures, so a scan without a text layer has no lines. The file stays in the browser. Reads the parts of the file with pdf-form.js.
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory(require("./pdf-form.js"));
  else root.PdfText = factory(root.PdfForm);
})(typeof globalThis === "object" ? globalThis : this, function (Pdf) {
  const { Name, Text, Word, PdfError, parser, latin } = Pdf;
  const LIMITS = { file: 250e6, stream: 30e6, pages: 2000, glyphs: 60000, steps: 1500000, depth: 8, pixels: 64e6 };
  const nameOf = v => v instanceof Name ? v.name : "", num = v => typeof v === "number" ? v : 0;
  const bytesOf = s => Uint8Array.from(s, c => c.charCodeAt(0));

  // ---------- unpacking a stream ----------
  function hex(s) { const h = s.split(">")[0].replace(/[^0-9a-fA-F]/g, ""); let out = ""; for (let i = 0; i < h.length; i += 2) out += String.fromCharCode(parseInt((h.slice(i, i + 2) + "0").slice(0, 2), 16)); return out; }
  function ascii85(s) {
    let out = "", group = [];
    const flush = () => { if (group.length < 2) return; const n = group.length; while (group.length < 5) group.push(84); let v = group.reduce((a, d) => a * 85 + d, 0); const b = []; for (let i = 0; i < 4; i++) { b.unshift(v % 256); v = Math.floor(v / 256); } out += String.fromCharCode(...b.slice(0, n - 1)); group = []; };
    for (const c of s.replace(/^\s*<~/, "")) { if (c === "~") break; if (c === "z" && !group.length) { out += "\0\0\0\0"; continue; } const d = c.charCodeAt(0) - 33; if (d < 0 || d > 84) continue; group.push(d); if (group.length === 5) flush(); }
    flush(); return out;
  }
  function lzw(b, early) {
    const out = []; let table = [], size = 9, bits = 0, held = 0, last = null, total = 0;
    const reset = () => { table = Array.from({ length: 258 }, (_, i) => i < 256 ? [i] : null); size = 9; last = null; }; reset();
    for (const x of b) {
      held = (held << 8 | x) & 0xffffff; bits += 8; if (bits < size) continue;
      const code = held >> (bits - size) & (1 << size) - 1; bits -= size;
      if (code === 256) { reset(); continue; } if (code === 257) break;
      const now = table[code] || (last ? [...last, last[0]] : null); if (!now) break;
      if (last) table.push([...last, now[0]]); last = now; for (const y of now) out.push(y); if ((total += now.length) > LIMITS.stream) break;
      if (table.length + early >= 1 << size && size < 12) size++;
    }
    return Uint8Array.from(out);
  }
  // rows of a table were kept as differences to the row above (PNG) or to the value on the left
  function undo(b, p) {
    const kind = num(p.get("Predictor")), n = Math.max(1, Math.ceil(num(p.get("Colors") ?? 1) * num(p.get("BitsPerComponent") ?? 8) / 8)), row = Math.max(1, Math.ceil(num(p.get("Colors") ?? 1) * num(p.get("BitsPerComponent") ?? 8) * num(p.get("Columns") ?? 1) / 8));
    if (kind < 10) { if (kind === 2) for (let i = 0; i < b.length; i++) if (i % row >= n) b[i] += b[i - n]; return b; }
    const rows = Math.floor(b.length / (row + 1)), out = new Uint8Array(rows * row);
    for (let r = 0; r < rows; r++) for (let i = 0; i < row; i++) {
      const how = b[r * (row + 1)], at = r * row + i, left = i >= n ? out[at - n] : 0, up = r ? out[at - row] : 0, corner = r && i >= n ? out[at - row - n] : 0; let add = 0;
      if (how === 1) add = left; else if (how === 2) add = up; else if (how === 3) add = left + up >> 1; else if (how === 4) { const g = left + up - corner, a = Math.abs(g - left), c = Math.abs(g - up), d = Math.abs(g - corner); add = a <= c && a <= d ? left : c <= d ? up : corner; }
      out[at] = b[r * (row + 1) + 1 + i] + add;
    }
    return out;
  }

  // ---------- what a letter's number stands for ----------
  const SIGNS = { space: " ", exclam: "!", quotedbl: '"', numbersign: "#", dollar: "$", percent: "%", ampersand: "&", quotesingle: "'", parenleft: "(", parenright: ")", asterisk: "*", plus: "+", comma: ",", hyphen: "-", period: ".", slash: "/", zero: "0", one: "1", two: "2", three: "3", four: "4", five: "5", six: "6", seven: "7", eight: "8", nine: "9",
    colon: ":", semicolon: ";", less: "<", equal: "=", greater: ">", question: "?", at: "@", bracketleft: "[", backslash: "\\", bracketright: "]", asciicircum: "^", underscore: "_", grave: "`", braceleft: "{", bar: "|", braceright: "}", asciitilde: "~", quoteleft: "\u2018", quoteright: "\u2019", quotedblleft: "\u201c", quotedblright: "\u201d", quotesinglbase: "\u201a", quotedblbase: "\u201e",
    endash: "\u2013", emdash: "\u2014", minus: "\u2212", bullet: "\u2022", periodcentered: "\u00b7", ellipsis: "\u2026", multiply: "\u00d7", divide: "\u00f7", degree: "\u00b0", copyright: "\u00a9", registered: "\u00ae", trademark: "\u2122", dagger: "\u2020", daggerdbl: "\u2021", section: "\u00a7", fraction: "\u2044", onehalf: "\u00bd", onequarter: "\u00bc", threequarters: "\u00be",
    fi: "fi", fl: "fl", ff: "ff", ffi: "ffi", ffl: "ffl", ae: "\u00e6", AE: "\u00c6", oe: "\u0153", OE: "\u0152", oslash: "\u00f8", Oslash: "\u00d8", germandbls: "\u00df", dotlessi: "\u0131", lslash: "\u0142", Lslash: "\u0141", eth: "\u00f0", thorn: "\u00fe", nbspace: " ", sfthyphen: "\u00ad" };
  const MARKS = { grave: "\u0300", acute: "\u0301", circumflex: "\u0302", tilde: "\u0303", dieresis: "\u0308", ring: "\u030a", cedilla: "\u0327", caron: "\u030c", macron: "\u0304", breve: "\u0306" };
  function glyph(name) {
    if (Object.hasOwn(SIGNS, name)) return SIGNS[name]; if (/^[A-Za-z]$/.test(name)) return name;
    let m = /^(?:uni|u)([0-9A-Fa-f]{4,6})$/.exec(name); if (m) { const c = parseInt(m[1].length % 4 ? m[1] : m[1].slice(0, 4), 16); return c <= 0x10ffff ? String.fromCodePoint(c) : ""; }
    if ((m = /^([A-Za-z])(grave|acute|circumflex|tilde|dieresis|ring|cedilla|caron|macron|breve)$/.exec(name))) return (m[1] + MARKS[m[2]]).normalize("NFC");
    if ((m = /^(.+?)(?:\.[\w.]+|(?:small|oldstyle|superior|inferior))$/.exec(name)) && m[1] !== name) return glyph(m[1]); // A.sc, oneoldstyle
    if (name.includes("_")) return name.split("_").map(glyph).join(""); // f_f_i
    return "";
  }
  const PAGE = { WinAnsiEncoding: "windows-1252", MacRomanEncoding: "macintosh" }, pages = {};
  const plainTable = kind => pages[kind] || (pages[kind] = [...new TextDecoder(PAGE[kind] || "windows-1252").decode(Uint8Array.from({ length: 256 }, (_, i) => i))]);
  // a font's own table (ToUnicode): { size: bytes of a code, codes: code -> text }
  function toUnicode(s) {
    const p = parser(s, 0), codes = new Map(); let list = [], size = 0;
    const words = t => { let out = ""; for (let i = 0; i + 1 < t.bytes.length; i += 2) out += String.fromCharCode(t.bytes.charCodeAt(i) << 8 | t.bytes.charCodeAt(i + 1)); return t.bytes.length === 1 ? t.bytes : out; };
    const code = t => { let n = 0; for (const c of t.bytes) n = n * 256 + c.charCodeAt(0); return n; };
    for (let i = 0; i < 400000; i++) {
      const v = p.value(); if (!(v instanceof Word)) { list.push(v); continue; } if (!v.word) break;
      if (v.word === "endcodespacerange") size = Math.max(0, ...list.filter(x => x instanceof Text).map(x => x.bytes.length));
      if (v.word === "endbfchar") for (let k = 0; k + 1 < list.length; k += 2) if (list[k] instanceof Text && list[k + 1] instanceof Text) codes.set(code(list[k]), words(list[k + 1]));
      if (v.word === "endbfrange") for (let k = 0; k + 2 < list.length; k += 3) {
        const [a, b, to] = [list[k], list[k + 1], list[k + 2]]; if (!(a instanceof Text) || !(b instanceof Text)) continue; const from = code(a), end = Math.min(code(b), from + 65535);
        if (Array.isArray(to)) to.forEach((x, n) => { if (x instanceof Text && from + n <= end) codes.set(from + n, words(x)); });
        else if (to instanceof Text) { const w = words(to); for (let n = from; n <= end; n++) codes.set(n, w.slice(0, -1) + String.fromCharCode(w.charCodeAt(w.length - 1) + n - from)); }
      }
      list = [];
    }
    return { size: size || 0, codes };
  }
  // how wide the letters of the fonts are that a PDF need not describe (Helvetica and Times, from the space on, in thousandths)
  const W = { sans: "278 278 355 556 556 889 667 191 333 333 389 584 278 333 278 278 556 556 556 556 556 556 556 556 556 556 278 278 584 584 584 556 1015 667 667 722 722 667 611 778 722 278 500 667 556 833 722 778 667 778 722 667 611 722 667 944 667 667 611 278 278 278 469 556 333 556 556 500 556 556 278 556 556 222 222 500 222 833 556 556 556 556 333 500 278 556 500 722 500 500 500 334 260 334 584",
    serif: "250 333 408 500 500 833 778 180 333 333 500 564 250 333 250 278 500 500 500 500 500 500 500 500 500 500 278 278 564 564 564 444 921 722 667 667 722 611 556 722 722 333 389 722 611 889 722 722 556 722 667 556 611 722 722 944 722 722 611 333 278 333 469 500 333 444 500 444 500 444 333 500 500 278 278 500 278 778 500 500 500 500 333 389 278 500 500 722 500 500 444 480 200 480 541" };
  for (const k of Object.keys(W)) W[k] = W[k].split(" ").map(Number);

  async function open(data, { most = LIMITS.file } = {}) {
    const { bytes, at, map, list, root, trailers } = await Pdf.open(data, { most, large: "This PDF is too large to read here: " + Math.round(most / 1e6) + " MB is the most." });
    const pageList = [], seen = new Set();
    (function walk(ref, from, depth) {
      const p = map(ref); if (!p || seen.has(p) || depth > 40 || pageList.length >= LIMITS.pages) return; seen.add(p);
      const own = { ...from }; for (const k of ["Resources", "MediaBox", "CropBox", "Rotate"]) if (p.has(k)) own[k] = p.get(k);
      const kids = list(p.get("Kids")); if (kids.length) { for (const k of kids) walk(k, own, depth + 1); return; }
      if (nameOf(at(p.get("Type"))) !== "Pages") pageList.push({ page: p, ...own });
    })(root && root.get("Pages"), {}, 0);
    if (!pageList.length) throw new PdfError("BAD_PDF", "This PDF has no pages that can be read.");
    const info = trailers.map(t => map(t.get("Info"))).filter(Boolean).at(-1), said = k => { const v = info && at(info.get(k)); return v instanceof Text ? Pdf.decode(v.bytes).replace(/\s+/g, " ").trim().slice(0, 200) : ""; };

    async function unpack(m) {
      if (!m || !m.stream) return ""; let b = bytes.subarray(...m.stream);
      const filters = [at(m.get("Filter"))].flat().map(at).map(nameOf).filter(Boolean), parms = [at(m.get("DecodeParms"))].flat().map(map);
      for (let i = 0; i < filters.length; i++) {
        const f = filters[i], p = parms[i];
        if (f === "FlateDecode" || f === "Fl") b = await Pdf.inflate(b, LIMITS.stream); else if (f === "ASCII85Decode" || f === "A85") b = bytesOf(ascii85(latin(b))); else if (f === "ASCIIHexDecode" || f === "AHx") b = bytesOf(hex(latin(b)));
        else if (f === "LZWDecode" || f === "LZW") b = lzw(b, p && at(p.get("EarlyChange")) === 0 ? 0 : 1); else return "";
        if (p && num(at(p.get("Predictor"))) > 1) b = undo(b, new Map([...p].map(([k, v]) => [k, at(v)])));
      }
      return latin(b);
    }

    const fonts = new Map(), usual = {}; // usual.x: where the strip between two columns was on the pages before
    async function font(ref) {
      const f = map(ref); if (!f) return null; if (fonts.has(f)) return fonts.get(f);
      const type = nameOf(at(f.get("Subtype"))), base = nameOf(at(f.get("BaseFont"))).replace(/^[A-Z]{6}\+/, ""), wide = type === "Type0", kid = wide ? map(list(f.get("DescendantFonts"))[0]) : f, about = kid && map(kid.get("FontDescriptor"));
      const own = map(f.get("ToUnicode")), table = own ? toUnicode(await unpack(own)) : null, widths = new Map(); let rest = 0, unit = 0.001, chars = null;
      if (wide) {
        rest = kid && kid.has("DW") ? num(at(kid.get("DW"))) : 1000; const w = list(kid && kid.get("W")).map(at);
        for (let i = 0; i < w.length;) { if (Array.isArray(w[i + 1])) { w[i + 1].forEach((x, n) => widths.set(w[i] + n, num(at(x)))); i += 2; } else { for (let n = w[i]; n <= Math.min(w[i + 1], w[i] + 65535); n++) widths.set(n, num(w[i + 2])); i += 3; } }
      } else {
        const coding = at(f.get("Encoding")), diff = coding instanceof Map ? list(coding.get("Differences")).map(at) : []; let n = 0;
        chars = [...plainTable(nameOf(coding) || (coding instanceof Map ? nameOf(at(coding.get("BaseEncoding"))) : ""))]; if (!nameOf(coding) && !(coding instanceof Map && coding.has("BaseEncoding"))) { chars[0x27] = "\u2019"; chars[0x60] = "\u2018"; }
        for (const d of diff) if (typeof d === "number") n = d; else if (d instanceof Name) chars[n++] = glyph(d.name);
        const first = num(at(f.get("FirstChar"))), given = list(f.get("Widths")); given.forEach((x, i) => widths.set(first + i, num(at(x)))); rest = about ? num(at(about.get("MissingWidth"))) : 0;
        if (!given.length) { const like = /cour|mono/i.test(base) ? null : /times|serif|roman|garamond|georgia/i.test(base) && !/sans/i.test(base) ? W.serif : W.sans; for (let c = 32; c < 256; c++) widths.set(c, like ? like[c - 32] || 556 : 600); }
        if (type === "Type3") { const m = list(f.get("FontMatrix")).map(at); unit = Math.abs(num(m[0])) || 0.001; }
      }
      const size = wide ? 2 : 1, made = { size, bold: /bold|black|heavy|semibold|demi/i.test(base) || !!about && num(at(about.get("StemV"))) > 120, tall: type === "Type3" ? unit * 1000 : 1,
        read(s) {
          const out = [];
          for (let i = 0; i + size <= s.length; i += size) {
            const c = wide ? s.charCodeAt(i) << 8 | s.charCodeAt(i + 1) : s.charCodeAt(i), u = table ? table.codes.get(c) : undefined;
            out.push({ t: u !== undefined ? u : wide ? null : chars[c], w: (widths.has(c) ? widths.get(c) : rest) * unit, space: !wide && c === 32 });
          }
          return out;
        } };
      fonts.set(f, made); return made;
    }

    // ---------- the drawing of a page: every letter with its place ----------
    const times = (a, b) => [a[0] * b[0] + a[1] * b[2], a[0] * b[1] + a[1] * b[3], a[2] * b[0] + a[3] * b[2], a[2] * b[1] + a[3] * b[3], a[4] * b[0] + a[5] * b[2] + b[4], a[4] * b[1] + a[5] * b[3] + b[5]];
    async function draw(code, resources, ctm, out, depth) {
      const res = map(resources), of = (kind, name) => { const m = res && map(res.get(kind)); return m && m.get(name); };
      let p = parser(code, 0), args = [], g = { ctm, font: null, size: 1, gap: 0, word: 0, scale: 1, lead: 0, rise: 0 }, tm = [1, 0, 0, 1, 0, 0], line = tm; const kept = [];
      const next = (x, y) => { line = times([1, 0, 0, 1, x, y], line); tm = line; };
      const show = s => {
        if (!g.font || !(s instanceof Text)) return;
        for (const c of g.font.read(s.bytes)) {
          const wide = (c.w * g.size + g.gap + (c.space ? g.word : 0)) * g.scale, m = times([g.size * g.scale, 0, 0, g.size, 0, g.rise], times(tm, g.ctm)), ink = times([1, 0, 0, 1, c.w * g.size * g.scale, 0], times(tm, g.ctm));
          tm = times([1, 0, 0, 1, wide, 0], tm);
          if (out.glyphs.length >= LIMITS.glyphs) return;
          if (c.t === null || c.t === undefined || c.t === "" || /^[\ue000-\uf8ff\ufffd]+$/.test(c.t)) { if (c.w) out.lost++; continue; }
          const tall = Math.hypot(m[2], m[3]) * g.font.tall; if (Math.abs(m[1]) > Math.abs(m[0]) * 0.2 || m[0] < 0 || tall < 0.5) { if (/\S/.test(c.t)) out.turned.push({ m, ink, t: c.t, tall, bold: g.font.bold }); continue; } // (turned text: see page())
          out.glyphs.push({ t: c.t, x: m[4], to: ink[4], y: m[5], h: tall, b: g.font.bold });
        }
      };
      for (; out.steps < LIMITS.steps; out.steps++) {
        const v = p.value(); if (!(v instanceof Word)) { if (args.length < 4000) args.push(v); continue; }
        const op = v.word, a = args, n = i => num(a[i]); if (!op) break; args = [];
        if (op === "q") { if (kept.length < 200) kept.push({ ...g }); } else if (op === "Q") { if (kept.length) g = kept.pop(); }
        else if (op === "cm" && a.length >= 6) g.ctm = times(a.slice(-6).map(num), g.ctm);
        else if (op === "BT") tm = line = [1, 0, 0, 1, 0, 0];
        else if (op === "Tf") { g.font = await font(of("Font", nameOf(a[0]))); g.size = n(1); }
        else if (op === "Tc") g.gap = n(0); else if (op === "Tw") g.word = n(0); else if (op === "Tz") g.scale = n(0) / 100; else if (op === "TL") g.lead = n(0); else if (op === "Ts") g.rise = n(0);
        else if (op === "Td") next(n(0), n(1)); else if (op === "TD") { g.lead = -n(1); next(n(0), n(1)); } else if (op === "T*") next(0, -g.lead);
        else if (op === "Tm" && a.length >= 6) tm = line = a.slice(-6).map(num);
        else if (op === "Tj") show(a[0]); else if (op === "'") { next(0, -g.lead); show(a[0]); } else if (op === '"') { g.word = n(0); g.gap = n(1); next(0, -g.lead); show(a[2]); }
        else if (op === "TJ") { for (const x of Array.isArray(a[0]) ? a[0] : []) if (typeof x === "number") tm = times([1, 0, 0, 1, -x / 1000 * g.size * g.scale, 0], tm); else show(x); }
        else if (op === "gs") { const s = map(of("ExtGState", nameOf(a[0]))), f = s && list(s.get("Font")); if (f && f.length) { g.font = await font(f[0]); g.size = num(at(f[1])); } }
        else if (op === "ID") { const end = /[\0\t\n\f\r ]EI(?=[\0\t\n\f\r ]|$)/g; end.lastIndex = p.at; const e = end.exec(code); if (!e) break; p = parser(code, end.lastIndex); out.pictures++; }
        else if (op === "Do") {
          const x = map(of("XObject", nameOf(a[0]))), kind = x && nameOf(at(x.get("Subtype"))); if (kind === "Image") out.pictures++;
          if (kind === "Form" && depth < LIMITS.depth) { const m = list(x.get("Matrix")).map(at).map(num); await draw(await unpack(x), x.get("Resources") || resources, m.length === 6 ? times(m, g.ctm) : g.ctm, out, depth + 1); }
        }
      }
    }
    async function page(n) {
      const p = pageList[n - 1]; if (!p) throw new PdfError("BAD_PAGE", "There is no page " + n + ".");
      const box = (list(p.CropBox).length === 4 ? list(p.CropBox) : list(p.MediaBox)).map(at).map(num), turn = ((num(at(p.Rotate)) % 360) + 360) % 360, content = at(p.page.get("Contents")), parts = Array.isArray(content) ? content : [content];
      const out = { glyphs: [], turned: [], lost: 0, pictures: 0, steps: 0 }, start = turn === 90 ? [0, -1, 1, 0, 0, 0] : turn === 180 ? [-1, 0, 0, -1, 0, 0] : turn === 270 ? [0, 1, -1, 0, 0, 0] : [1, 0, 0, 1, 0, 0];
      let code = ""; for (const x of parts) code += await unpack(map(x)) + "\n";
      await draw(code, p.Resources, start, out, 0);
      const inside = g => box.length !== 4 || turn || g.x > Math.min(box[0], box[2]) - 2 && g.x < Math.max(box[0], box[2]) + 2 && g.y > Math.min(box[1], box[3]) - 2 && g.y < Math.max(box[1], box[3]) + 2;
      return { lines: lines(out.glyphs.filter(inside), usual), lost: out.lost, pictures: out.pictures };
    }
    // ---------- the pictures on a page, largest first: { width, height, read() -> { type, bytes } as a picture file, or null } ----------
    function pictures(n) {
      const out = [], done = new Set(); if (!pageList[n - 1]) throw new PdfError("BAD_PAGE", "There is no page " + n + ".");
      (function look(resources, depth) {
        const res = map(resources), all = res && map(res.get("XObject")); if (!all || depth > LIMITS.depth) return;
        for (const ref of all.values()) {
          const x = map(ref); if (!x || done.has(x)) continue; done.add(x); const kind = nameOf(at(x.get("Subtype")));
          if (kind === "Form") look(x.get("Resources"), depth + 1);
          if (kind === "Image" && x.stream) { const width = num(at(x.get("Width"))), height = num(at(x.get("Height"))); if (width > 0 && height > 0 && width * height <= LIMITS.pixels) out.push({ width, height, read: () => picture(x, width, height) }); }
        }
      })(pageList[n - 1].Resources, 0);
      return out.sort((a, b) => b.width * b.height - a.width * a.height);
    }
    async function picture(x, width, height) {
      let b = bytes.subarray(...x.stream); const filters = [at(x.get("Filter"))].flat().map(at).map(nameOf).filter(Boolean), parms = [at(x.get("DecodeParms"))].flat().map(map), most = width * height * 8 + height + 1000;
      for (let i = 0; i < filters.length; i++) {
        const f = filters[i], p = parms[i];
        if (f === "DCTDecode" || f === "DCT") return { type: "image/jpeg", bytes: b };
        if (f === "FlateDecode" || f === "Fl") b = await Pdf.inflate(b, most); else if (f === "ASCII85Decode" || f === "A85") b = bytesOf(ascii85(latin(b))); else if (f === "ASCIIHexDecode" || f === "AHx") b = bytesOf(hex(latin(b)));
        else if (f === "LZWDecode" || f === "LZW") b = lzw(b, p && at(p.get("EarlyChange")) === 0 ? 0 : 1); else return null;
        if (p && num(at(p.get("Predictor"))) > 1) b = undo(b, new Map([...p].map(([k, v]) => [k, at(v)])));
      }
      const space = at(x.get("ColorSpace")), parts = Array.isArray(space) ? space.map(at) : [space], bits = num(at(x.get("BitsPerComponent"))) || 8, kinds = { DeviceGray: 1, CalGray: 1, G: 1, DeviceRGB: 3, CalRGB: 3, RGB: 3, DeviceCMYK: 4, CMYK: 4 };
      const depthOf = s => { s = at(s); const l = Array.isArray(s) ? s.map(at) : [s], k = nameOf(l[0]); return k === "ICCBased" ? num(at((map(l[1]) || new Map()).get("N"))) : kinds[k] || 0; };
      let table = null, n = depthOf(space), base = n;
      if (nameOf(parts[0]) === "Indexed" || nameOf(parts[0]) === "I") { base = depthOf(parts[1]); const t = parts[3]; table = t instanceof Text ? bytesOf(t.bytes) : bytesOf(await unpack(map(t))); n = 1; }
      if (![1, 3, 4].includes(base) || ![1, 2, 4, 8].includes(bits) || bits < 8 && n !== 1) return null;
      const row = Math.ceil(width * n * bits / 8), rgb = new Uint8Array(width * height * 3); if (b.length < row * height) return null;
      const dot = (from, i, o) => { if (base === 1) rgb[o] = rgb[o + 1] = rgb[o + 2] = from[i]; else if (base === 3) { rgb[o] = from[i]; rgb[o + 1] = from[i + 1]; rgb[o + 2] = from[i + 2]; } else for (let k = 0; k < 3; k++) rgb[o + k] = (255 - from[i + k]) * (255 - from[i + 3]) / 255; };
      const one = new Uint8Array(1), full = (1 << bits) - 1;
      for (let y = 0, o = 0; y < height; y++) for (let k = 0; k < width; k++, o += 3) {
        if (bits === 8 && !table) { dot(b, y * row + k * n, o); continue; }
        const v = b[y * row + (k * bits >> 3)] >> 8 - bits - (k * bits & 7) & full; if (table) dot(table, v * base, o); else { one[0] = v * 255 / full; dot(one, 0, o); }
      }
      return { type: "image/png", bytes: await png(rgb, width, height) };
    }
    return { count: pageList.length, title: said("Title"), author: said("Author"), page, pictures };
  }

  // three bytes for each point, as a PNG file
  async function png(rgb, width, height) {
    const rows = new Uint8Array(height * (width * 3 + 1)); for (let y = 0; y < height; y++) rows.set(rgb.subarray(y * width * 3, (y + 1) * width * 3), y * (width * 3 + 1) + 1);
    const packed = new Uint8Array(await new Response(new Blob([rows]).stream().pipeThrough(new CompressionStream("deflate"))).arrayBuffer()), table = Uint32Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ n >>> 1 : n >>> 1; return n; });
    const four = n => [n >>> 24, n >>> 16 & 255, n >>> 8 & 255, n & 255], part = (kind, data) => { const all = new Uint8Array(data.length + 4); all.set(bytesOf(kind)); all.set(data, 4); let c = 0xffffffff; for (const v of all) c = table[(c ^ v) & 255] ^ c >>> 8; return [Uint8Array.from(four(data.length)), all, Uint8Array.from(four((c ^ 0xffffffff) >>> 0))]; };
    return new Uint8Array(await new Blob([Uint8Array.from([137, 80, 78, 71, 13, 10, 26, 10]), ...part("IHDR", Uint8Array.from([...four(width), ...four(height), 8, 2, 0, 0, 0])), ...part("IDAT", packed), ...part("IEND", new Uint8Array(0))]).arrayBuffer());
  }

  // "S p e l l s" set wide is one word, and so is "W izard" with a little room after its first letter.
  function mended(words) {
    const short = words.filter(([w]) => /^\p{L}{1,2}$/u.test(w)).length, gaps = words.slice(1).map(w => w[1]), wide = words.length > 3 && short >= words.length * 0.6 ? middle(gaps) * 1.7 : 0;
    return words.map(([w, gap], i) => {
      if (!i) return w; const last = words[i - 1][0];
      if (wide) return (gap > wide ? " " : "") + w;
      return (/^(?![aAIO])\p{L}$/u.test(last) && /^\p{Ll}/u.test(w) && gap < 0.32 && !/^(and|or|to|for|the|is|of|by)$/.test(w) ? "" : " ") + w;
    }).join("");
  }

  // ---------- letters to pieces of a line, pieces to columns, columns to lines ----------
  function pieces(glyphs) {
    const out = []; let now = null;
    // Some programs write a line in several goes, or a bold word twice: so by the line, then from the left.
    const rows = []; for (const g of glyphs) { let r = null; for (let i = rows.length - 1; i >= 0 && i > rows.length - 40; i--) if (Math.abs(rows[i].y - g.y) < Math.min(rows[i].h, g.h) * 0.3) { r = rows[i]; break; } if (!r) rows.push(r = { y: g.y, h: g.h, all: [] }); r.all.push(g); if (/\S/.test(g.t)) r.h = Math.max(r.h, g.h); }
    for (const r of rows) {
      const all = r.all.map((g, i) => [g, i]).sort(([a, i], [b, j]) => a.x - b.x || i - j).map(([g]) => g); now = null; let before = null;
      for (const g of all) {
        const blank = !/\S/.test(g.t); if (before && !blank && before.t === g.t && Math.abs(before.x - g.x) < g.h * 0.08) continue; // the same letter once more, to look bold
        const gap = now ? g.x - now.to : 0, h = now ? Math.max(now.size, g.h) : g.h;
        if (blank) { if (now && gap < h) { now.space = true; } continue; }
        if (now && gap < h * (now.space ? 1.35 : 1.1)) { if ((now.space && gap > -h * 0.1) || gap > h * 0.17) now.words.push([g.t, gap / h]); else now.words.at(-1)[0] += g.t; now.to = Math.max(now.to, g.to); }
        else out.push(now = { words: [[g.t, 0]], x: g.x, to: g.to, y: g.y, sizes: new Map(), bold: 0, n: 0, size: g.h });
        now.space = false; now.n++; now.bold += g.b ? 1 : 0; const s = Math.round(g.h * 2) / 2; now.sizes.set(s, (now.sizes.get(s) || 0) + 1); before = g;
      }
    }
    for (const p of out) { p.text = mended(p.words); p.size = [...p.sizes].sort((a, b) => b[1] - a[1] || b[0] - a[0])[0][0]; p.bold = p.bold > p.n * 0.7; p.text = p.text.normalize("NFKC").replace(/[-\u00ad\u2010\u2011]*[-\u2010\u2011][-\u00ad\u2010\u2011]*/g, "-"); }
    return out;
  }
  const middle = list => list.length ? [...list].sort((a, b) => a - b)[list.length >> 1] : 0;
  // Where a page has an empty strip between two columns of running text, or null. In a table the pieces beside such a strip are short.
  function strip(some, usual) {
    if (some.length < 12) return null; const x0 = Math.min(...some.map(p => p.x)), x1 = Math.max(...some.map(p => p.to)), wide = x1 - x0; let best = null, from = null;
    for (let x = x0 + wide * 0.25; x <= x0 + wide * 0.75; x += 1.5) {
      const cross = some.filter(p => p.x < x - 0.5 && p.to > x + 0.5).length;
      if (!best || cross < best.cross) { best = { cross, x, end: x }; from = x; } else if (cross === best.cross && x - best.end < 1.6) best.end = x;
    }
    if (usual && usual.x) { const over = some.filter(p => p.x < usual.x - 1 && p.to > usual.x + 1).length, l = some.filter(p => p.to <= usual.x + 1).length; if (over <= some.length * 0.08 && l > 4 && some.length - over - l > 4) return usual.x; } // lists and tables are short; the pages before say where the strip is
    const x = (from + best.end) / 2, left = some.filter(p => p.to <= x + 0.5), right = some.filter(p => p.x >= x - 0.5), full = (list, w) => list.filter(p => p.to - p.x > w * 0.6).length;
    if (best.cross > some.length * 0.2 || left.length < 5 || right.length < 5) return null;
    const long = (list, w) => list.filter(p => p.to - p.x > w * 0.6 && p.text.length > 26).length, a = long(left, x - x0), b = long(right, x1 - x); // (names in the first column of a table are shorter than that)
    const enough = Math.min(a, b) > 2 && a + b > 9 || full(left, x - x0) >= Math.min(8, left.length * 0.3) && full(right, x1 - x) >= Math.min(8, right.length * 0.3) || middle(left.map(p => p.text.length)) > 24 && middle(right.map(p => p.text.length)) > 24;
    if (enough && usual) usual.x = x; return enough ? x : null;
  }
  // A table as wide as the page has several cells left of the strip and short ones right of it, in three rows or more.
  function wideTables(some, x) {
    const right = Math.max(...some.map(p => p.to)) - x, rows = [], bands = [];
    for (const p of [...some].sort((a, b) => b.y - a.y)) { const r = rows.at(-1); if (r && Math.abs(r[0].y - p.y) < p.size * 0.45) r.push(p); else rows.push([p]); }
    const across = rows.map(r => { const l = r.filter(p => p.to <= x + 0.5), o = r.filter(p => p.x >= x - 0.5); const like = h => h.map(p => /\d/.test(p.text) ? "n" : /\p{L}/u.test(p.text) ? "t" : "-").join(""), price = /\d ?[csegp]p\b/, two = l.length > 1 && like(l) === like(o) || [l, o].every(h => h.some(p => price.test(p.text))); // (two tables side by side have the same columns)
      return !two && l.length > 1 && o.length > 0 && o.every(p => p.to - p.x < right * 0.6) || !two && r.length > 2 && l.length + o.length < r.length; });
    for (let i = 0; i < rows.length; i++) {
      if (!across[i]) continue; let end = i, n = 1;
      for (let k = i + 1; k < rows.length && k - end < 4; k++) if (across[k]) { end = k; n++; } else if (rows[k].reduce((w, p) => w + p.to - p.x, 0) > right * 0.9) break;
      if (n > 2) bands.push(rows.slice(i, end + 1).flat()); i = end;
    }
    return bands;
  }
  function ordered(some, usual, depth = 0) {
    const x = depth < 3 ? strip(some, depth ? null : usual) : null; if (x === null) return [some];
    const tables = wideTables(some, x), first = tables.length && Math.max(...tables[0].map(p => p.y));
    if (tables.length) { const part = f => some.filter(p => !tables[0].includes(p) && f(p)); return [part(p => p.y > first), tables[0], part(p => p.y <= first)].filter(b => b.length).flatMap(b => b === tables[0] ? [b] : ordered(b, usual, depth)); }
    const over = some.filter(p => p.x < x - 0.5 && p.to > x + 0.5).sort((a, b) => b.y - a.y), out = []; let top = Infinity;
    for (const end of [...over, null]) { // what runs across both columns parts the page into an upper and a lower half
      const y = end ? end.y : -Infinity, band = some.filter(p => !over.includes(p) && p.y < top && p.y >= y), left = band.filter(p => p.to <= x + 0.5), right = band.filter(p => p.x >= x - 0.5);
      if (left.length) out.push(...ordered(left, null, depth + 1)); if (right.length) out.push(...ordered(right, null, depth + 1)); if (end) { out.push([end]); top = y; }
    }
    return out;
  }
  function lines(glyphs, usual) {
    const out = [];
    for (const column of ordered(pieces(glyphs), usual)) {
      const rows = []; for (const p of [...column].sort((a, b) => b.y - a.y || a.x - b.x)) { const r = rows.at(-1); if (r && Math.abs(r[0].y - p.y) < Math.min(r[0].size, p.size) * 0.45) r.push(p); else rows.push([p]); }
      for (const r of rows) { r.sort((a, b) => a.x - b.x); const main = [...r].sort((a, b) => b.n - a.n)[0]; out.push({ cells: r.map(p => p.text.replace(/\s+/g, " ").trim()).filter(Boolean), text: r.map(p => p.text).join(" ").replace(/\s+/g, " ").trim(), size: main.size, bold: r.every(p => p.bold), x: Math.round(r[0].x * 10) / 10, y: Math.round(r[0].y * 10) / 10 }); }
    }
    return out.filter(l => l.text);
  }
  // pages: [{ lines }]; what stands apart at the upper or lower edge of several pages goes, whatever number is in it, and so do page numbers
  function tidy(pages) {
    const plain = l => l.text.toLowerCase().replace(/\d+/g, "#").replace(/\s+/g, " "), seen = new Map(), sizes = new Map();
    for (const p of pages) for (const l of p.lines) sizes.set(l.size, (sizes.get(l.size) || 0) + l.text.length);
    const body = [...sizes].sort((a, b) => b[1] - a[1]).map(x => x[0])[0];
    const edge = p => { // the outermost row at each end, if there is room between it and the next, or it is set in another size
      const ys = [...new Set(p.lines.map(l => l.y))].sort((a, b) => b - a), out = [];
      for (const [end, near] of [[ys[0], ys.find(y => ys[0] - y > 2)], [ys.at(-1), ys.findLast(y => y - ys.at(-1) > 2)]]) for (const l of p.lines) if (Math.abs(l.y - end) <= 2 && (near === undefined || Math.abs(end - near) > l.size * 1.8 || Math.abs(l.size - body) > 0.4)) out.push(l);
      return out;
    };
    const edges = pages.map(edge); for (const e of edges) for (const k of new Set(e.map(plain))) seen.set(k, (seen.get(k) || 0) + 1);
    return pages.map((p, i) => ({ ...p, lines: p.lines.filter(l => !edges[i].includes(l) || !(/^#$|^page #$|^# of #$/.test(plain(l)) || seen.get(plain(l)) > 2 || l.size < body - 0.9 && l.text.length < 80 && l.y < p.lines[0].y && !p.lines.some(o => o.y < l.y - 2))) }));
  }
  return { open, tidy, lines, PdfError, LIMITS };
});
