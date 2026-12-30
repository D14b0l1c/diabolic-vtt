// Diabolic VTT - reads whatever holds monsters for the Monster Builder and the Campaign Creator (docs/monster-builder.md): a monster file, pasted
// or saved text, a filled in sheet (docs/import-formats.md) and a PDF. It answers what MonsterStatblock.readFile answers,
// { monsters, skipped, findings }, so that the Check step is one and the same. Nothing is sent: a PDF is read in this browser.
//   read(file, { progress })   a File or Blob; answers { ...result, text }, text being what may stand in the box for pasted text
//   readText(text)             what was pasted
//   sheet()                    a blank sheet for a monster, as text
// The readers of PDFs and sheets are loaded when they are first needed.
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory(require("../engine/monster-statblock.js"), async () => ({ Reader: require("../engine/homebrew-text.js"), Formats: require("../engine/import-formats.js"), Pdf: require("./pdf-text.js") }));
  else root.MonsterFiles = factory(root.MonsterStatblock, () => load());
  let loading = null;
  const script = src => new Promise((done, failed) => { const s = document.createElement("script"); s.src = root.ContentKey ? root.ContentKey.src(src) : src; s.async = false; s.onload = done; s.onerror = () => failed(new Error("A part of this page did not load. Reload the page and try again.")); document.head.appendChild(s); });
  function load() {
    const parts = [["HomebrewFields", "/engine/homebrew-fields.js"], ["ImportFormats", "/engine/import-formats.js"], ["HomebrewText", "/engine/homebrew-text.js"], ["PdfForm", "pdf-form.js"], ["PdfText", "pdf-text.js"]];
    loading = loading || Promise.all(parts.filter(([name]) => !root[name]).map(([, src]) => script(src))).then(() => ({ Reader: root.HomebrewText, Formats: root.ImportFormats, Pdf: root.PdfText }));
    loading.catch(() => { loading = null; }); return loading;
  }
})(typeof globalThis === "object" ? globalThis : this, function (S, tools) {
  const LIMITS = Object.freeze({ file: 2e6, monsters: 500 }), MB = n => n / 1e6 + " MB";
  const stop = message => ({ monsters: [], skipped: [], findings: [{ severity: "error", code: "FORMAT_UNSUPPORTED", path: "", message }], text: "" });
  const starts = (bytes, ...what) => what.every((b, i) => bytes[i] === b);

  // what homebrew-text.js found, as the Check step wants it: the monsters, and the names of everything else
  function taken({ entries, notes }, findings, blank) {
    const all = entries.filter(e => e.kind === "monster"), monsters = all.slice(0, LIMITS.monsters).map((e, i) => {
      const raw = { ...e.data, name: e.name };
      return { name: S.clean(e.name).slice(0, 80) || "Monster " + (i + 1), raw, ...S.check(raw), ...(e.left ? { passed: e.left } : {}) }; // left: written down as "there is none", so not asked for
    });
    const say = (severity, code, message) => findings.push({ severity, code, path: "", message });
    if (all.length > LIMITS.monsters) say("warning", "TOO_MANY", "Only the first " + LIMITS.monsters + " of " + all.length + " monsters are here. Take the pages with the others out as a PDF of their own.");
    if (!all.length) say("error", "NO_MONSTER", blank && !entries.length ? "This sheet is not filled in yet. Write behind the colons, save it, and choose it again." : entries.length ? "No monster was found in it." : "No monster was found in it. A monster is known by its name, the line with its size and kind, and its Armor Class.");
    for (const n of all.length ? notes : []) if (/monster|creature|stat block/i.test(n)) say("warning", "NOTE", n);
    return { monsters, skipped: entries.filter(e => e.kind !== "monster").map(e => S.clean((e.name || "no name") + " (" + e.kind + ")").slice(0, 100)), findings };
  }
  async function readText(text) {
    if (/^\s*[[{\ufeff]/.test(text) && !/^\s*\{\{/.test(text)) return { ...S.readFile(text), text: "" };
    const { Reader, Formats } = await tools(), lines = Reader.linesOf(text); if (Formats.has(lines)) return { ...taken(Reader.find(lines), [], true), text };
    // stat blocks in the newer layout ("AC 15", "CR 3") are known to the reader of PDFs alone: whichever finds more is right
    const plain = S.readFile(text); if (plain.findings.some(f => f.code === "FORMAT_UNSUPPORTED")) return { ...plain, text };
    const other = taken(Reader.find(lines), []); return { ...(other.monsters.length > plain.monsters.length ? other : plain), text };
  }
  async function readPdf(bytes, progress) {
    const { Reader, Formats, Pdf } = await tools(), pages = []; if (bytes.length > Pdf.LIMITS.file) return stop("A PDF may be at most " + MB(Pdf.LIMITS.file) + ".");
    let doc, lost = 0, letters = 0, pictures = 0;
    try {
      doc = await Pdf.open(bytes);
      for (let n = 1; n <= doc.count; n++) {
        const p = await doc.page(n); pages.push({ ...p, n }); lost += p.lost; pictures += p.pictures; letters += p.lines.reduce((s, l) => s + l.text.length, 0);
        if (n % 20 === 0) { progress("Reading page " + n + " of " + doc.count + "..."); await new Promise(r => setTimeout(r, 0)); }
      }
    } catch (e) { if (e instanceof Pdf.PdfError) return stop(e.message); throw e; }
    if (letters < 40) return stop(pictures ? "This PDF holds pictures of pages and no text, so there is nothing to read. Use a PDF whose text you can mark and copy, or type the monster in yourself." : "There is no text in this PDF.");
    const findings = lost > letters * 0.02 ? [{ severity: "warning", code: "LETTERS_LOST", path: "", message: lost + " letters of this PDF do not say what they are, so look closely at the names and texts." }] : [];
    const lines = Pdf.tidy(pages).flatMap(p => p.lines.map(l => ({ ...l, page: p.n }))); return { ...taken(Reader.find(lines), findings, Formats.has(lines)), text: "" };
  }
  async function read(file, { progress = () => {} } = {}) {
    const head = new Uint8Array(await file.slice(0, 1024).arrayBuffer());
    if (String.fromCharCode(...head).includes("%PDF-")) return readPdf(new Uint8Array(await file.arrayBuffer()), progress);
    if (starts(head, 0x50, 0x4b) || starts(head, 0xd0, 0xcf, 0x11, 0xe0)) return stop("This is a word-processor document, a spreadsheet or a ZIP, which cannot be read here. Save it as a PDF or as plain text, and choose that.");
    if (head.includes(0)) return stop("This kind of file cannot be read here. Choose a monster file, a PDF or plain text.");
    if (file.size > LIMITS.file) return stop("A monster file or a text may be at most " + MB(LIMITS.file) + ".");
    return readText(await file.text());
  }
  const sheet = async () => (await tools()).Formats.sheet("monster");
  return Object.freeze({ read, readText, sheet, LIMITS });
});
