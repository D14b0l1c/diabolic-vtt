"use strict";
// The DM's Homebrew panel: a file is sent, its problems and what it would add are shown, and what was shown is installed; below it,
// which version of each collection this game uses, and what can be passed on as a ZIP (docs/workshop.md; /api/v1/workshop, DM connection only). It fills
// <details id="workshop">, which stays hidden while the server's Workshop is off. controller(host) is the part without a page, for tests.
(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else {
    root.WorkshopPanel = api;
    const doc = root.document;
    if (doc && typeof doc.addEventListener === "function") { if (doc.readyState === "loading") doc.addEventListener("DOMContentLoaded", () => api.mount(doc)); else api.mount(doc); }
  }
})(typeof globalThis === "object" ? globalThis : this, function () {
  const BASE = "/api/v1/workshop", PAGE = 100, WAITS = 150;
  const refusal = async r => {
    let e = null; try { e = (await r.json()).error; } catch {}
    return Object.assign(Error(e && e.message ? e.message : "The server answered " + r.status + "."), { status: r.status, code: e && e.code, detail: e && e.detail });
  };

  // host: fetch, headers(), confirm(text), wait(ms), newKey(), render(), save(blob, name)
  // host.library, on the Homebrew Builder page (homebrew-page.js): what is brought in goes to the library there and to no game, and no Workshop is asked.
  // { check(pack), open(value), table(text, answers), bring(entries, head) }: the server's /api/homebrew-builder/
  function controller(host) {
    const c = { able: null, busy: "", message: "", bad: false, file: null, tag: "", entries: [], total: 0, sources: null, game: null, picked: {}, clash: null, bundle: null, draft: null, done: [], rooms: null, collections: null, people: null, key: null, peopleOpen: false, library: !!host.library, builder: false, asks: null, browse: null, find: "", cards: {} };
    const can = op => !!c.able && c.able.operations.includes(op);
    const run = async (doing, work) => {
      if (c.busy) return false;
      Object.assign(c, { busy: doing, message: "", bad: false }); host.render();
      try { await work(); return true; } catch (e) { c.message = e.message || String(e); c.bad = true; return false; } finally { c.busy = ""; host.render(); }
    };
    const call = async (path, options = {}) => {
      const r = await host.fetch(BASE + path, { cache: "no-store", ...options, headers: { ...(options.headers || {}), ...host.headers() } });
      if (!r.ok) throw await refusal(r); return r;
    };
    const send = (method, path, body, headers = {}) => call(path, { method, headers: { "Content-Type": "application/json", ...headers }, body: JSON.stringify(body) });
    // A change that may have been made although its answer was lost is asked for again with the same key, so it is made once.
    const keys = new Map(), once = async (method, path, body, match) => {
      const what = JSON.stringify([method, path, body, match]); if (!keys.has(what)) keys.set(what, host.newKey());
      const r = await send(method, path, body, { "If-Match": match, "Idempotency-Key": keys.get(what) }); keys.delete(what); return r.json();
    };

    const readPeople = async () => { if (can("creators")) c.people = await (await call("/creators")).json(); };
    async function readGame() {
      await readPeople(); if (!can("sources")) return;
      c.cards = {}; if (c.browse) c.browse = (await (await call("/browse")).json()).creators;
      const [all, r] = [(await (await call("/sources")).json()).sources, await call("/games/" + encodeURIComponent(c.able.game) + "/sources")];
      c.sources = all; c.game = { ...(await r.json()), tag: r.headers.get("etag") }; c.clash = null;
      c.picked = Object.fromEntries(all.map(s => [s.sourceKey, s.inGame || ""]));
    }
    // What the page asks at the start and when the panel is opened: whether there is a Workshop here, and what is installed.
    c.look = async () => { c.builder = !!host.builder && host.builder(); if (host.library) { c.able = { operations: ["imports", "install"], game: "" }; host.render(); return true; } const r = await host.fetch(BASE + "/capabilities", { cache: "no-store", headers: host.headers() }).catch(() => null); const was = JSON.stringify(c.able); c.able = r && r.ok ? await r.json() : null; if (JSON.stringify(c.able) !== was) host.render(); return can("imports"); };
    c.refresh = () => host.library ? c.look() : run("Reading...", async () => { if (await c.look()) await readGame(); });

    // Waits until the server has looked at the file, then reads what it would add.
    async function settled() {
      for (let i = 0; ; i++) {
        const r = await call("/imports/" + c.file.id); c.file = { ...await r.json(), part: c.file.part }; c.tag = r.headers.get("etag");
        if (["needs_mapping", "ready", "opened", "inspected", "failed"].includes(c.file.state)) break;
        if (i >= WAITS) throw Error("The server is still checking the file. Press Check again in a moment."); await host.wait(i < 10 ? 200 : 1000);
      }
      c.entries = []; c.total = 0; if (c.file.state === "ready") await more();
    }
    async function more() { const p = await (await call(`/imports/${c.file.id}/entries?from=${c.entries.length}&limit=${PAGE}`)).json(); c.entries = [...c.entries, ...p.entries]; c.total = p.total; }
    const drop = async () => { const old = c.file; Object.assign(c, { file: null, tag: "", entries: [], total: 0 }); if (old) await call("/imports/" + old.id, { method: "DELETE" }).catch(() => {}); };
    const dropBundle = async () => { const old = c.bundle; Object.assign(c, { bundle: null, done: [] }); if (old) await call("/imports/" + old.id, { method: "DELETE" }).catch(() => {}); };
    // ----- the Check step (homebrew-draft.js): a PDF, pasted text, or a file with errors a person can put right here -----
    const say = text => { c.busy = text; host.render(); }, titleOf = name => name.replace(/\.[a-z0-9]{1,5}$/i, "").replace(/[_-]+/g, " ").replace(/\s+/g, " ").trim().slice(0, 60);
    let pdf = null; // the opened PDF, so that other pages can be read. It never leaves this browser.
    const upload = async (blob, name) => {
      await drop(); c.file = await (await send("POST", "/imports", { purpose: "content", fileName: name, declaredBytes: blob.size }, { "Idempotency-Key": host.newKey() })).json();
      try { await call(`/imports/${c.file.id}/file`, { method: "PUT", body: blob }); await settled(); } catch (e) { await drop(); throw e; }
    };
    // Asks the server what it makes of the draft. ticked: only what is to be added, which then waits as the file to install.
    async function ask(ticked) {
      const { Draft } = await host.tools(), d = c.draft; if (!d.entries.length) return; say("Checking...");
      if (host.library) { if (!ticked) Draft.told(d, await host.library.check(Draft.pack(d))); return; }
      await upload(new Blob([JSON.stringify(Draft.pack(d, ticked))], { type: "application/json" }), (titleOf(d.name) || "homebrew") + ".json");
      if (c.file.state !== "ready") { const f = (c.file.findings || [])[0], m = f ? f.message : (c.file.error || {}).message; await drop(); throw Error(m || "The server could not read this."); }
      while (c.entries.length < c.total) await more();
      if (!ticked) { Draft.told(d, c.entries); await drop(); }
    }
    async function begin(d) {
      const { Draft } = await host.tools(); c.drawDraft = Draft.html; c.draft = Draft.create({ install: can("install"), ...(host.library ? { goal: "your homebrew" } : {}), ...d }); await ask(); c.draft.open = Draft.next(c.draft, -1);
      const mine = (c.sources || []).filter(s => s.sourceId === Draft.pack(c.draft).source.id); if (mine.length && !c.draft.head) c.draft.title = freeTitle(c.draft.title);
    }
    // a collection of its own for everything that is read, so that nothing installed is replaced by it
    const freeTitle = title => { const taken = new Set((c.sources || []).map(s => s.sourceId)), slug = t => t.toLowerCase().replace(/['\u2019]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, ""); let t = title, n = 2; while (taken.has(slug(t))) t = title.slice(0, 55) + " " + n++; return t; };
    async function readPages(from, to) {
      const { Pdf, Reader } = await host.tools(true), pages = []; let lost = 0, letters = 0, pictures = 0; to = Math.min(to, pdf.doc.count);
      for (let n = from; n <= to; n++) { const p = await pdf.doc.page(n); pages.push({ ...p, n }); lost += p.lost; pictures += p.pictures; letters += p.lines.reduce((s, l) => s + l.text.length, 0); if (n % 20 === 0) { say(`Reading page ${n} of ${to}...`); await host.wait(0); } }
      if (letters < 40 && pictures && host.map) c.mapFile = pdf.file;
      if (letters < 40) throw Error(pictures ? "This PDF holds pictures of pages and no text, so there is nothing to read. If it is a map, bring it in as one. Otherwise use a PDF whose text you can mark and copy, or type the text of one thing below." : "There is no text on these pages.");
      const found = Reader.find(Pdf.tidy(pages).flatMap(p => p.lines.map(l => ({ ...l, page: p.n })))); if (lost > letters * 0.02) found.notes.unshift(`${lost} letters of this PDF do not say what they are, so look closely at the texts.`);
      await begin({ ...found, how: "pdf", name: pdf.name, title: (c.draft && c.draft.name === pdf.name && c.draft.title) || titleOf(pdf.doc.title.length > 3 && !/^(microsoft word|untitled)|\.(docx?|indd|pages)\b/i.test(pdf.doc.title) ? pdf.doc.title : pdf.name) || "My homebrew", author: pdf.doc.author, pages: pdf.doc.count, from, to });
    }
    const act = (doing, work) => run(doing, async () => { const { Draft } = await host.tools(); await work(Draft, c.draft); });
    c.dropDraft = () => { c.draft = null; pdf = null; c.message = ""; host.render(); };
    c.readPages = (from, to) => { from = Math.round(Number(from)); to = Math.round(Number(to)); return run("Reading the PDF...", async () => { if (!(from >= 1 && to >= from && from <= pdf.doc.count)) throw Error(`Say pages from 1 to ${pdf.doc.count}, the smaller number first.`); await readPages(from, to); }); };
    // A sheet somebody filled in (docs/import-formats.md) is read here, not by the server. Any other text file is a table.
    async function readSheet(file) {
      if (/\.(docx?|odt|rtf|pages)$/i.test(file.name)) throw Error("This is a document of a writing program. Save it there as a PDF or as plain text, and choose that file.");
      if (!host.tools || !/\.txt$/i.test(file.name) || file.size > 5e6) return false;
      const text = await file.text(); if (!/^\s*kind\s*(\[[^\]]*\])?\s*:/im.test(text)) return false;
      const { Reader, Formats } = await host.tools(), lines = Reader.linesOf(text); if (!Formats.has(lines)) return false;
      const found = Reader.find(lines); if (!found.entries.length) throw Error("This sheet is still empty. Write behind the colons, save it, and choose it again.");
      await begin({ ...found, how: "text", name: file.name, title: titleOf(file.name) || "My homebrew" }); return true;
    }
    c.asMap = () => { const f = c.mapFile; c.mapFile = null; c.bad = false; c.message = "Check the map below."; host.render(); host.map(f); };
    c.sheet = kind => run("Making the sheet...", async () => { const { Formats } = await host.tools(); host.save(new Blob([Formats.sheet(kind)], { type: "text/plain" }), kind + "-sheet.txt"); c.message = "Saved. Fill it in with any writing program, keep it as text or save it as a PDF, and choose it here."; });
    c.paste = (text, kind) => run("Reading the text...", async () => {
      const { Reader } = await host.tools(); if (!String(text).trim()) throw Error("Paste the text first."); const found = Reader.find(Reader.linesOf(text), { as: kind || "" });
      if (!found.entries.length) throw Error("Nothing in this text looks like something the game knows. Say below what it is, with its name in the first line, and read it again."); c.pasted = null; await drop(); await dropBundle(); pdf = null; await begin({ ...found, how: "text", name: "Pasted text", title: "My homebrew" });
    });
    c.answers = (i, answers) => act("Checking...", async (Draft, d) => { if (Draft.answer(d, i, answers)) { await ask(); } d.open = Draft.openIn(d.entries[i]).some(g => g.why) ? i : Draft.next(d, i); });
    c.skip = i => act("Checking...", async (Draft, d) => { Draft.skip(d, i); await ask(); d.open = Draft.next(d, i); });
    c.skipAll = () => act("Checking...", async (Draft, d) => { Draft.skipAll(d); await ask(); d.open = null; });
    c.answerAll = (kind, path, text) => act("Checking...", async (Draft, d) => { const wrong = Draft.answerAll(d, kind, path, text); d.allWrong = wrong ? [kind + path, wrong, text] : null; if (!wrong) { await ask(); d.open = Draft.next(d, -1); } });
    c.reread = (i, text, kind) => act("Reading the text...", async (Draft, d) => { if (!Draft.reread(d, i, text, kind)) throw Error("This text could not be read as that. The name comes first, in a line of its own."); await ask(); d.open = i; });
    c.addText = (text, kind) => act("Reading the text...", async (Draft, d) => { const n = d.entries.length; if (!Draft.add(d, text, kind)) throw Error("Nothing was found in this text. Say what it is, and put its name in the first line."); await ask(); d.open = n; });
    c.saveDraft = () => act("Making the file...", async (Draft, d) => { host.save(new Blob([JSON.stringify(Draft.pack(d, true), null, 2)], { type: "application/json" }), (Draft.pack(d).source.id || "homebrew") + ".json"); c.message = "Saved. The file can be sent here again, or to another DM if it is yours to give."; });
    // The last step: what is ticked is installed as it was checked, and this game uses it.
    c.addDraft = () => act("Adding...", async (Draft, d) => {
      const n = Draft.ticked(d).length;
      if (host.library) { say("Adding..."); const { entries, ...head } = Draft.pack(d, true); const { things, there } = await host.library.bring(entries, head); c.draft = null; pdf = null; c.message = (things.length ? `${count(things.length, "thing is", "things are")} in your homebrew now.` : "") + (there.length ? `${things.length ? " " : ""}${count(there.length, "thing was", "things were")} there already, just the same, and ${there.length === 1 ? "was" : "were"} not added again.` : ""); return; }
      await ask(true); const part = d.part;
      if (!c.file.preview.usable) { const m = (c.file.findings.find(f => f.severity === "error") || {}).message || (c.file.preview.needs[0] ? `"${c.file.preview.needs[0].neededBy}" needs "${c.file.preview.needs[0].entry}", which is not ticked.` : ""); await drop(); throw Error("This cannot be added yet. " + m); }
      if (c.file.preview.absent.length || c.file.preview.summary.changed) { c.draft = null; c.message = "A version of this collection is installed already. Below is what would change. Install it if that is right."; return; }
      say("Adding..."); const before = c.changed(), done = await once("POST", `/imports/${c.file.id}/install`, { digest: c.file.preview.digest }, c.tag); await drop(); c.draft = null; pdf = null; if (part !== undefined) c.done.push(part); const picked = c.picked; await readGame(); Object.assign(c.picked, picked);
      const mine = c.sources.find(s => s.releases.some(r => r.releaseId === done.releaseId)); if (mine) c.picked[mine.sourceKey] = done.releaseId;
      if (before) { c.message = `${count(n, "thing is", "things are")} installed. Press "Use these in this game" to play with ${n === 1 ? "it" : "them"}.`; return; } // (a choice somebody had not finished is theirs to finish)
      c.added = n;
    }).then(async ok => { const n = c.added; delete c.added; if (!ok || !n) return ok; const used = await c.use(); if (used && !c.changed()) { c.message = `${count(n, "thing is", "things are")} in this game now.`; host.render(); } return used; });
    // A file with errors opens the same step, if what is wrong is in its entries. original: the entries as the file has them, where the page knows.
    async function mend() {
      const p = c.file && c.file.state === "ready" && c.file.preview; if (!host.tools || !p || p.rooms || !p.source || c.file.from || // (what an invited creator sent is answered, not changed)
         !c.entries.some(e => e.status === "blocked" && (e.problems || []).length && (e.selected || p.summary.notChosen === 0))) return; while (c.entries.length < c.total) await more();
      const { Draft } = await host.tools(); c.drawDraft = Draft.html; const notes = (c.file.findings || []).filter(f => f.index === undefined || f.severity === "warning").slice(0, 100).map(f => where(f, c.entries) + ": " + f.message);
      const d = Draft.create({ install: can("install"), how: c.file.table ? "table" : "file", name: c.file.fileName, notes, part: c.file.part, from: c.file.from, head: { source: p.source, packVersion: p.packVersion, ruleset: p.ruleset, ...(p.license ? { license: p.license } : {}), ...(p.dependencies && p.dependencies.length ? { dependencies: p.dependencies } : {}) }, entries: c.entries.map(e => ({ ...e, data: e.data || e.given, off: !e.selected })) });
      Draft.told(d, c.entries); d.open = Draft.next(d, -1); if (d.entries.some(e => Draft.stateOf(e) === "open")) c.draft = d;
    }
    // On the Homebrew Builder page the browser opens the file, and the server only says what is in it.
    const titled = (d, name) => ({ name, title: titleOf(name) || "My homebrew", ...d });
    async function openHere(file) {
      if (/\.zip$/i.test(file.name)) throw Error("A ZIP holds rooms, a campaign or several collections, and those go into a game. Choose the homebrew file (JSON) out of it.");
      if (/^image\//.test(file.type) || /\.(dd2vtt|uvtt|df2vtt)$/i.test(file.name)) throw Error("This is a picture or a map. Here you can bring in items, spells, monsters and the like.");
      if (file.size > 10e6) throw Error("This file is larger than 10 MB."); const text = await file.text();
      if (/\.json$/i.test(file.name) || /^\s*\{/.test(text)) { let value; try { value = JSON.parse(text.replace(/^\ufeff/, "")); } catch { throw Error("This file is damaged, or it is not a homebrew file."); } const d = await host.library.open(value); return begin(titled({ ...d, how: "file" }, file.name)); }
      await openTable({ name: file.name, text });
    }
    async function openTable(t, answers = {}) { const d = await host.library.table(t.text, answers); c.asks = d.asks ? { ...t, ...d, answers } : null; if (!d.asks) await begin(titled({ entries: d.entries, notes: d.notes, how: "table" }, t.name)); }
    c.answerTable = answers => run("Reading the table...", () => openTable(c.asks, { ...c.asks.answers, ...answers }));
    c.closeTable = () => { c.asks = null; host.render(); };
    c.send = file => run("Checking the file...", async () => {
      await drop(); await dropBundle(); c.draft = null; pdf = null; c.pasted = null; c.mapFile = null; c.asks = null;
      if (/\.pdf$/i.test(file.name) || file.type === "application/pdf") { say("Reading the PDF..."); const { Pdf } = await host.tools(true); pdf = { name: file.name, file, doc: await Pdf.open(new Uint8Array(await file.arrayBuffer())) }; return readPages(1, pdf.doc.count); }
      if (host.map && host.isMap(file)) { c.message = "This is a map. Check it below."; host.map(file); return; }
      if (await readSheet(file)) return;
      if (host.library) return openHere(file);
      c.file = await (await send("POST", "/imports", { purpose: /\.zip$/i.test(file.name) ? "rooms" : "content", fileName: file.name, declaredBytes: file.size }, { "Idempotency-Key": host.newKey() })).json();
      try { await call(`/imports/${c.file.id}/file`, { method: "PUT", body: file }); } catch (e) { await drop(); throw e; }
      await opened();
    });
    // A file with several in it stays, and each of them becomes the file that is looked at.
    async function opened() { await settled(); await mend(); if (c.file.state === "opened") Object.assign(c, { bundle: c.file, file: null, tag: "", done: [] }); }
    c.part = n => run("Checking the file...", async () => { await drop(); c.file = { ...await (await send("POST", `/imports/${c.bundle.id}/parts`, { part: n }, { "Idempotency-Key": host.newKey() })).json(), part: n }; await settled(); await mend(); });
    c.closeBundle = () => run("Closing...", async () => { await drop(); await dropBundle(); });
    c.again = () => run("Checking the file...", opened);
    c.more = () => run("Reading...", more);
    c.close = () => run("Closing...", async () => { c.draft = null; await drop(); });
    // mapping: a table's columns, as docs/workshop.md writes them; select: "all", "valid" or a list of "kind:id"
    c.map = mapping => run("Checking the table...", async () => { await send("PUT", `/imports/${c.file.id}/mapping`, mapping, { "If-Match": c.tag }); await settled(); if (mapping.columns && !mapping.select) await mend(); });
    c.choose = select => c.map({ ...(c.file.mapping || {}), select });
    c.install = () => run("Installing...", async () => {
      const part = c.file.part, finished = async () => { await drop(); if (part !== undefined) c.done.push(part); };
      if (c.file.preview.rooms) {
        const done = await once("POST", `/imports/${c.file.id}/install`, { digest: c.file.preview.digest }, c.tag), some = as => done.rooms.filter(r => r.as === as).map(r => r.name).join(", ");
        await finished(); await readPeople(); c.message = (done.status === "unchanged" ? "This game has them already. " : "") + [some("map") && "On the Map tab, in the list of maps: " + some("map") + ".", some("drawing") && "On the drawing page, to look at and put in the game: " + some("drawing") + "."].filter(Boolean).join(" ") + " Players see none of it yet."; return;
      }
      const name = c.file.preview.source.id + " " + c.file.preview.packVersion;
      const done = await once("POST", `/imports/${c.file.id}/install`, { digest: c.file.preview.digest }, c.tag);
      const picked = c.picked; await finished(); await readGame(); Object.assign(c.picked, picked); // (what was chosen and not used yet stays chosen)
      const mine = c.sources.find(s => s.releases.some(r => r.releaseId === done.releaseId)); if (mine) c.picked[mine.sourceKey] = done.releaseId;
      c.message = `${name} is installed. ` + (mine && mine.inGame === done.releaseId ? "Every game has it now." : `Press "Use these in this game" to play with it.`);
    });
    c.redraw = () => host.render();
    // ----- browsing by creator, read only -----
    c.readBrowse = () => run("Reading...", async () => { c.browse = (await (await call("/browse")).json()).creators; c.cards = {}; });
    // one entry's card, asked for once and kept beside the list
    c.card = async (release, key) => {
      const at = release + " " + key;
      if (!c.cards[at]) c.cards[at] = await (await call("/browse/entry?release=" + encodeURIComponent(release) + "&key=" + encodeURIComponent(key))).json();
      return c.cards[at];
    };
    c.pick = (sourceKey, releaseId) => { c.picked[sourceKey] = releaseId; c.clash = null; host.render(); };
    c.changed = () => !!c.sources && c.sources.some(s => (s.inGame || "") !== (c.picked[s.sourceKey] || ""));
    // Whether the other DMs of this server may find and use a collection this DM keeps
    c.share = (sourceKey, shared) => run(shared ? "Sharing..." : "Taking it back...", async () => {
      await send("PUT", "/sources/" + encodeURIComponent(sourceKey) + "/sharing", { sharing: shared ? "shared" : "private" });
      const s = c.sources.find(s => s.sourceKey === sourceKey); s.sharing = shared ? "shared" : "private";
      c.message = shared ? "The other DMs of this server can use " + s.sourceId + " now. Only you can change it." : s.sourceId + " is private again. A game that uses it already keeps it.";
    });
    // favour: the version whose entries count where two collections have the same ones
    c.use = favour => run("Changing the game...", async () => {
      const releases = Object.values(c.picked).filter(Boolean), path = "/games/" + encodeURIComponent(c.able.game) + "/sources";
      const body = { releases, choose: favour && c.clash ? Object.fromEntries(c.clash.keys.map(k => [k, favour])) : {}, evenIfUsed: false };
      try {
        try { await once("PUT", path, body, c.game.tag); }
        catch (e) {
          if (e.code !== "IN_USE") throw e;
          const lost = (e.detail || []).slice(0, 8).map(x => "- " + x.name + ": " + x.heroes.join(", ")).join("\n");
          if (!host.confirm("Heroes of this game have things it would no longer have:\n\n" + lost + "\n\nChange it anyway? They keep them on their sheets, but these stop counting until the collection is back.")) { c.message = "Nothing was changed."; return; }
          await once("PUT", path, { ...body, evenIfUsed: true }, c.game.tag);
        }
      } catch (e) {
        const both = (e.detail || []).filter(f => f.code === "KEY_CONFLICT").map(f => f.entry);
        if (e.code === "USE_REFUSED" && both.length) { c.clash = { keys: both }; throw Error("Two of these collections have the same entries. Say below which one counts."); }
        if (e.code === "USE_REFUSED") throw Error([e.message, ...(e.detail || []).map(f => f.message)].join(" "));
        if (e.code === "REVISION_CHANGED") { await readGame(); throw Error("Somebody changed this meanwhile. This is how it is now; choose again."); }
        throw e;
      }
      await readGame(); c.message = releases.length ? "The game uses these now." : "The game uses no homebrew now.";
    });
    // ----- invited creators: who may send files here, and what they sent -----
    c.invite = ({ name, source, days }) => run("Inviting...", async () => { const { invitation, key } = await (await send("POST", "/creators", { name, ...(source ? { source } : {}), days })).json(); c.key = { name: invitation.name, key }; await readPeople(); });
    c.revoke = id => run("Taking it back...", async () => { await call("/creators/" + id, { method: "DELETE" }); c.key = null; await readPeople(); c.message = "That key opens nothing any more. What was sent with it stays until you decide."; });
    c.take = id => run("Checking the file...", async () => { await drop(); await dropBundle(); c.file = await (await send("POST", `/submissions/${id}/import`, {}, { "Idempotency-Key": host.newKey() })).json(); await opened(); });
    // state: "returned", for a better file, or "declined"
    c.answer = (id, state, text) => run("Answering...", async () => { await send("POST", `/submissions/${id}/answer`, { state, text }); if (c.file && c.file.from === id) await drop(); if (c.bundle && c.bundle.from === id) await dropBundle(); await readPeople(); c.message = state === "returned" ? "Your answer is there for them to read." : "It was declined."; });

    // What can be passed on: installed collections, and the game's own rooms and drawings.
    c.readOwn = () => run("Reading...", async () => { const list = async path => (await call(path)).json(), { rooms } = await list("/rooms"), { collections } = await list("/export"); Object.assign(c, { rooms, collections }); });
    // ticked: { collections, maps, drawings }, lists of ids. Rooms of one kind alone are a ZIP of rooms; anything else is one file with several in it.
    c.save = ({ collections = [], maps = [], drawings = [] }) => run("Making the ZIP...", async () => {
      const n = collections.length + maps.length + drawings.length, alone = !collections.length && !(maps.length && drawings.length); if (!n) throw Error("Tick what you want first.");
      const r = await (alone ? send("POST", "/rooms/export", { as: maps.length ? "map" : "drawing", rooms: [...maps, ...drawings] }) : send("POST", "/export", { collections, maps, drawings })), name = alone ? "rooms.zip" : "homebrew.zip"; host.save(await r.blob(), name);
      c.message = [collections.length && count(collections.length, "collection"), maps.length + drawings.length && count(maps.length + drawings.length, "room")].filter(Boolean).join(" and ") + " saved as " + name + "."
        + (maps.length + drawings.length ? " Exits, creatures, pins, notes and what has happened there stay in this game. Pass on only pictures you may." : "") + (collections.length ? " Everything written in a collection goes along, also what only a DM sees." : "");
    });
    return c;
  }

  // ---------- the page ----------
  const esc = v => String(v ?? "").replace(/[&<>"']/g, x => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[x]);
  const words = f => f.replace(/([A-Z])/g, " $1").replace(/-/g, " ").toLowerCase(), count = (n, one, many = one + "s") => n + " " + (n === 1 ? one : many);
  const option = (value, text, now) => `<option value="${esc(value)}"${value === now ? " selected" : ""}>${esc(text)}</option>`;
  const STATUS = { new: "new", changed: "changed", unchanged: "the same as installed", blocked: "has an error", unchecked: "not checked yet" };
  const statusOf = (e, p) => p.rooms && e.status === "unchanged" ? "in this game already" : STATUS[e.status] || e.status;
  const value = v => { const s = v === undefined || v === null ? "nothing" : typeof v === "string" ? v : JSON.stringify(v); return s.length > 80 ? s.slice(0, 77) + "..." : s; };

  // where a problem is: the row and column of a table, else the entry and its field
  function where(f, entries) {
    if (f.row !== undefined) return "Row " + f.row + (f.column ? ", " + f.column : "");
    if (f.index === undefined) return "The file";
    const e = entries.find(e => e.index === f.index), field = (f.path || "").replace(/^\/data\//, "").replace(/^\//, "").replace(/\//g, " ");
    return ((e && e.name) || "Entry " + (f.index + 1)) + (field ? ", " + words(field) : "");
  }
  function problems(c) {
    const all = c.file.findings || [], list = (kind, title) => { const some = all.filter(f => (f.severity === "error") === (kind === "error")); return !some.length ? "" :
      `<details class="ws-${kind}"${kind === "error" ? " open" : ""}><summary>${esc(title(some.length))}</summary><ul>${some.map(f => `<li><b>${esc(where(f, c.entries))}:</b> ${esc(f.message)}</li>`).join("")}</ul></details>`; };
    return list("error", n => count(n, "error") + " to put right in the file") + list("warning", n => count(n, "thing") + " to know") +
      (c.file.findingCount > all.length ? `<p class="hint">These are the first ${all.length} of ${c.file.findingCount}.</p>` : "");
  }
  function table(c) {
    const t = c.file.table, was = c.file.mapping || {}, guess = t.proposal, kinds = t.choices.kinds, columns = was.columns || guess.columns, unit = (was.units || guess.units || {}).weight || "", kind = was.kind || guess.kind || "", pass = ((was.license || guess.license || {}).redistribution || "").replace("unknown", "");
    const field = i => { const at = columns.find(x => x.column === t.headers[i]); return (at && at.field) || ""; };
    const fields = [...new Set([...t.choices.common, ...Object.values(kinds).flat()])];
    return `<form data-w="table"><p>${count(t.rows, "row")}. Say what the table is and what its columns mean.</p>
      <label>Collection id <input name="id" required maxlength="60" pattern="[a-z0-9]+(-[a-z0-9]+)*" title="Small letters, digits and hyphens" value="${esc((was.source || guess.source || {}).id || "")}" placeholder="my-items"></label>
      <label>Who made it <input name="author" maxlength="80" value="${esc((was.source || guess.source || {}).author || "")}"></label>
      <label>Version <input name="packVersion" required maxlength="40" value="${esc(was.packVersion || "")}" placeholder="1.0.0"></label>
      <label>Each row is <select name="kind">${option("", "said by a column", kind)}${Object.keys(kinds).map(k => option(k, words(k), kind)).join("")}</select></label>
      <label>Weights are in <select name="unit">${option("", "not said", unit)}${option("lb", "pounds", unit)}${option("kg", "kilograms", unit)}</select></label>
      <label>May others have it? <select name="pass">${option("", "I don't know", pass)}${option("allowed", "yes", pass)}${option("with-attribution", "yes, with its maker's name", pass)}${option("not-allowed", "no", pass)}</select></label>
      <table><thead><tr><th>Column</th><th>First value</th><th>Means</th></tr></thead><tbody>${t.headers.map((h, i) => `<tr><td>${esc(h)}</td><td>${esc((guess.samples || [])[i] || "")}</td>
        <td><select name="column" aria-label="${esc("What " + h + " means")}">${option("", "leave it out", field(i))}${fields.map(f => option(f, words(f), field(i))).join("")}</select></td></tr>`).join("")}</tbody></table>
      <button class="mini" type="submit">Check the table</button></form>`;
  }
  function preview(c) {
    const p = c.file.preview, s = p.summary, said = ["new", "changed", "unchanged", "blocked"].filter(k => s[k]).map(k => s[k] + " " + statusOf({ status: k }, p)).join(", ");
    return `<p><b>${esc(p.source ? p.source.id : "This file")}</b>${p.packVersion ? " " + esc(p.packVersion) : ""}${p.source && p.source.author ? ", by " + esc(p.source.author) : ""}<br>${esc(said || "Nothing is chosen.")}${s.notChosen ? "; " + s.notChosen + " left out" : ""}</p>
      ${(p.needs || []).length ? `<p class="bad">Also needed: ${p.needs.map(n => esc(n.entry + " (for " + n.neededBy + ")")).join(", ")}</p>` : ""}
      ${(p.absent || []).length ? `<p class="hint">In the installed version and not in this file: ${esc(p.absent.slice(0, 12).join(", "))}${p.absent.length > 12 ? " and " + (p.absent.length - 12) + " more" : ""}.</p>` : ""}
      <ul class="ws-entries">${c.entries.map(e => `<li><label><input type="checkbox" data-w="entry" value="${esc(e.kind + ":" + e.id)}"${e.selected ? " checked" : ""}${e.kind && e.id ? "" : " disabled"}> <b>${esc(e.name || "No name")}</b> <small>${esc(words(e.kind || ""))} · <span class="ws-${esc(e.status)}">${esc(statusOf(e, p))}</span>${e.about ? " · " + esc(e.about) : ""}</small></label>
        ${e.changes ? `<details><summary>${count(e.changeCount, "change")}</summary><ul>${e.changes.map(x => `<li>${esc(words(String(x.path || x.field || "").replace(/^\/data\//, "").replace(/^\//, "")))}: ${esc(value(x.before))} → ${esc(value(x.after))}</li>`).join("")}</ul></details>` : ""}</li>`).join("")}</ul>
      ${c.entries.length < c.total ? `<button type="button" class="mini" data-w="more">Show more (${c.total - c.entries.length} left)</button>` : ""}
      <p class="ws-row">${c.entries.length < c.total ? "" : `<button type="button" class="mini" data-w="choose">Take only the ticked ones</button>`}${s.blocked ? `<button type="button" class="mini" data-w="valid">Take only those without errors</button>` : ""}${s.notChosen ? `<button type="button" class="mini" data-w="all">Take all</button>` : ""}</p>
      ${p.rooms || c.able.operations.includes("install") ? `<button type="button" data-w="install"${p.usable ? "" : " disabled"}>${p.rooms ? "Add" : "Install"} ${p.rooms ? count(s.new + s.unchanged, "room") + " to this game" : count(s.new + s.changed + s.unchanged, "entry", "entries")}</button>${p.usable ? "" : `<p class="hint">It can be installed once nothing chosen has an error.</p>`}` : `<p class="hint">This server can check files and not install them (WORKSHOP_STORE is off).</p>`}`;
  }
  // whose a collection is, and for one's own whether other DMs may use it: only where DMs sign in and can be told apart
  function sharing(c, s) {
    if (s.mine === false) return ` <small>kept by ${esc(s.keeper)}. You can use it and not change it.</small>`;
    if (!c.able.operations.includes("share")) return "";
    const on = s.sharing === "shared";
    return ` <small>${on ? "shared with the other DMs" : "private"}</small> <button type="button" class="mini" data-w="${on ? "unshare" : "share"}" data-source="${esc(s.sourceKey)}" aria-label="${on ? "Stop sharing" : "Share"} ${esc(s.sourceId)}">${on ? "Stop sharing" : "Share"}</button>`;
  }
  function installed(c) {
    if (!c.sources) return "";
    const using = c.sources.filter(s => c.picked[s.sourceKey]), named = id => { const s = c.sources.find(s => s.releases.some(r => r.releaseId === id)); return s.sourceId + (s.creator ? ", by " + s.creator : ""); };
    return `<h4>Installed collections</h4>${!c.sources.length ? `<p class="hint">None yet.</p>` : `<p class="hint">Every installed collection is in every game. To switch one off here, choose "not in this game".</p><ul class="ws-sources">${c.sources.map(s => `<li><label><b>${esc(s.sourceId)}</b>${s.creator ? " <small>by " + esc(s.creator) + "</small>" : ""}
        <select data-w="pick" data-source="${esc(s.sourceKey)}">${option("", "not in this game", c.picked[s.sourceKey] || "")}${s.releases.map(r => option(r.releaseId, "version " + r.version, c.picked[s.sourceKey])).join("")}</select></label>${sharing(c, s)}</li>`).join("")}</ul>
      ${c.clash ? `<label class="bad">${count(c.clash.keys.length, "entry is", "entries are")} in two collections. Take them from <select data-w="favour">${using.map(s => option(c.picked[s.sourceKey], named(c.picked[s.sourceKey]), "")).join("")}</select></label>` : ""}
      <button type="button" data-w="use"${c.changed() ? "" : " disabled"}>Use these in this game</button>`}`;
  }
  function passOn(c) {
    const list = (as, some, title, hint) => !some.length ? "" : `<h4>${esc(title)}</h4><p class="hint">${esc(hint)}</p>
      <ul class="ws-entries">${some.map(r => `<li><label><input type="checkbox" data-w="own" data-as="${as}" value="${esc(r.value)}"${r.held ? " disabled" : ""}> <b>${esc(r.name)}</b></label>${r.held ? ` <small class="bad">${esc(r.held)}</small>` : r.about ? ` <small>${esc(r.about)}</small>` : ""}</li>`).join("")}</ul>`;
    const rooms = as => c.rooms.filter(r => r.as === as).map(r => ({ value: r.id, name: r.name, held: r.held, about: r.stays.length ? "stays here: " + r.stays.join(", ") : "" }));
    const some = c.rooms && [list("collections", (c.collections || []).map(s => ({ value: s.releaseId, name: s.id + " " + s.version, held: s.held, about: [count(s.entries, "entry", "entries"), s.dmOnly && s.dmOnly + " for the DM only", s.needs.length && "brings " + s.needs.join(", ")].filter(Boolean).join(", ") })), "Collections", "Exactly as they are installed here, with the homebrew they need."),
      list("maps", rooms("map"), "Finished rooms", "With their picture, walls, doors, lights and areas, ready to play."), list("drawings", rooms("drawing"), "Drawings", "To go on drawing them. The other server needs the map builder.")].join("");
    return `<details data-w="mine"${c.rooms ? " open" : ""}><summary>Pass homebrew on to another game</summary>${!c.rooms ? "" : some ? some + `<button type="button" class="mini" data-w="save">Save the ticked as a ZIP</button>` : `<p class="hint">There is nothing to pass on: no installed collection, and no room of this game's own. A campaign's rooms go with the campaign.</p>`}</details>`;
  }
  // what the DM may want to say of a file: its errors, one in a line, to be changed before it is sent
  const saidOf = c => c.file ? (c.file.findings || []).filter(f => f.severity === "error").slice(0, 20).map(f => where(f, c.entries) + ": " + f.message).join("\n") : "";
  const STATE = { sent: "waits for you", returned: "you answered", accepted: "installed", declined: "declined", withdrawn: "taken back", replaced: "a newer one came" };
  function people(c) {
    if (!c.people) return "";
    const { invitations, submissions, log } = c.people, waiting = submissions.filter(s => ["sent", "returned"].includes(s.state)), over = submissions.filter(s => !waiting.includes(s)), at = s => s.slice(0, 16).replace("T", " ") + " UTC", open = c.file && c.file.from || c.bundle && c.bundle.from;
    const one = s => `<li><b>${esc(s.fileName)}</b> <small>from ${esc(s.name)}, ${esc(at(s.sentAt))} · ${esc(STATE[s.state] || s.state)}${s.replaces ? " · a better version" : ""}</small>${s.note ? `<div class="ws-note">${esc(s.note)}</div>` : ""}${s.answers.filter(a => a.text).map(a => `<div class="ws-note"><small>${esc(a.by)}:</small> ${esc(a.text)}</div>`).join("")}`;
    return `<details data-w="people"${c.key || c.peopleOpen || submissions.some(s => s.state === "sent") ? " open" : ""}><summary>Invited creators${submissions.some(s => s.state === "sent") ? " (" + submissions.filter(s => s.state === "sent").length + " to look at)" : ""}</summary>
      ${c.key ? `<div class="ws-file"><p>The key for <b>${esc(c.key.name)}</b>. It is shown only now. Give it to them privately, with this server's address and <b>/send-homebrew.html</b>.</p><input data-w="key" readonly aria-label="The key" value="${esc(c.key.key)}"> <button type="button" class="mini" data-w="hideKey">I have it</button></div>` : ""}
      ${waiting.length ? `<ul class="ws-entries">${waiting.map(s => one(s) + (open === s.id ? `<label>Your answer <textarea data-w="said" rows="4" maxlength="4000">${esc(saidOf(c))}</textarea></label><button type="button" class="mini" data-w="returned" data-id="${esc(s.id)}">Send the answer</button> <button type="button" class="mini" data-w="declined" data-id="${esc(s.id)}">Decline it</button>` : `<button type="button" class="mini" data-w="take" data-id="${esc(s.id)}">Look at it</button>`) + "</li>").join("")}</ul>` : `<p class="hint">Nothing waits for you.</p>`}
      ${over.length ? `<details><summary>Decided before</summary><ul class="ws-entries">${over.slice(0, 50).map(s => one(s) + "</li>").join("")}</ul></details>` : ""}
      ${invitations.length ? `<h4>Invitations</h4><ul class="ws-entries">${invitations.map(i => `<li><b>${esc(i.name)}</b> <small>${esc([i.source && "only " + i.source, i.open ? "until " + i.expiresAt.slice(0, 10) : i.revokedAt ? "taken back" : "over", i.lastUsedAt && "last here " + at(i.lastUsedAt)].filter(Boolean).join(" · "))}</small>${i.open ? ` <button type="button" class="mini" data-w="revoke" data-id="${esc(i.id)}">Take back</button>` : ""}</li>`).join("")}</ul>` : ""}
      <form data-w="invite"><h4>Invite somebody</h4><label>Name <input name="name" required maxlength="30"></label><label>Only for the collection <input name="source" maxlength="60" pattern="[a-z0-9]+(-[a-z0-9]+)*" title="Small letters, digits and hyphens" placeholder="any"></label>
        <label>For <select name="days">${option("7", "a week", "30")}${option("30", "30 days", "30")}${option("180", "half a year", "30")}${option("365", "a year", "30")}</select></label><button type="submit" class="mini">Make a key</button></form>
      ${log.length ? `<details><summary>What happened</summary><ul>${log.map(e => `<li><small>${esc(at(e.at))}</small> ${esc(e.who)} ${esc(e.what)}${e.name && e.name !== e.who ? " " + esc(e.name) : ""}</li>`).join("")}</ul></details>` : ""}</details>`;
  }
  // ---------- by creator ----------
  const GROUPS = [["Items", ["item", "magic-item", "weapon", "armor"]], ["Spells", ["spell"]], ["Creatures", ["monster", "npc"]], ["Species", ["race"]], ["Subclasses", ["subclass"]], ["Other", null]];
  const groupOf = kind => (GROUPS.find(([, kinds]) => !kinds || kinds.includes(kind)) || [])[0];
  const found = (find, ...texts) => { const q = String(find).trim().toLowerCase(); return !q || texts.some(t => String(t).toLowerCase().includes(q)); };
  // md, ownCard and HomebrewPictures are the page's own (notes.js, lookup.js, homebrew-pictures.js); without them the words stand as they are
  function cardHtml(e) {
    if (!e) return `<p class="hint">Reading...</p>`;
    const o = e.option && { ...e.option, text: shown(e.option.text || "") }, text = shown(e.page || "");
    const words = o ? (typeof ownCard === "function" ? ownCard(o) : `<p>${esc(o.text)}</p>`) : typeof md === "function" ? md(text) : `<p>${esc(text)}</p>`;
    return `<p class="hint">By ${esc(e.creator)}</p>${words}${e.credit && !String(e.credit).includes(e.creator) ? `<p class="hint">${esc(shown(e.credit))}</p>` : ""}${e.key && typeof HomebrewPictures === "object" ? HomebrewPictures.html({ id: e.key }) : ""}`;
  }
  // A creator is named once, by the card; no address outside the server is shown (as in client/homebrew-list.js). What is kept is not changed.
  const shown = t => String(t ?? "").replace(/\s*(?:(?:Created|Made|Written) by [^\n]{1,120}?[.!]?\s*)?Original post:\s*\S+\s*$/i, "").replace(/[ \t]*(?:(?:Created|Made|Written) by [^\n]{1,120}?[.!]?\s*)?Original post:\s*(?:https?:\/\/|www\.)\S+/gi, "").replace(/[ \t]?(?:https?:\/\/|www\.)[^\s<>"')\]]+/gi, "").replace(/\n{3,}/g, "\n\n").trimEnd();
  function browse(c) {
    if (!c.sources) return "";
    const list = !c.browse ? "" : !c.browse.length ? `<p class="hint">Nothing is installed yet.</p>` : `<label>Search <input data-w="find" type="search" value="${esc(c.find)}" placeholder="A name, a kind or a creator"></label>` + c.browse.map(maker => {
      const entries = maker.collections.flatMap(s => s.entries.map(e => ({ ...e, release: s.release })));
      return `<details data-w="creator" data-name="${esc(maker.creator)}"${c.open === maker.creator ? " open" : ""}><summary><b>${esc(maker.creator)}</b> <small>${count(entries.length, "entry", "entries")}${maker.collections.some(s => s.inGame) ? "" : " · not in this game"}</small></summary>
        ${GROUPS.map(([title]) => {
          const some = entries.filter(e => groupOf(e.kind) === title).sort((a, b) => a.name.localeCompare(b.name));
          return !some.length ? "" : `<section data-w="kind"><h4>${title} <small>${some.length}</small></h4>${some.map(e => `<details data-w="card" data-release="${esc(e.release)}" data-key="${esc(e.key)}" data-find="${esc([e.name, title, words(e.kind), maker.creator].join(" ").toLowerCase())}"${found(c.find, e.name, title, words(e.kind), maker.creator) ? "" : " hidden"}><summary>${esc(e.name)}${e.dmOnly ? " <small>DM only</small>" : ""}</summary><div class="note-body">${c.cards[e.release + " " + e.key] ? cardHtml(c.cards[e.release + " " + e.key]) : ""}</div></details>`).join("")}</section>`;
        }).join("")}</details>`;
    }).join("");
    return `<details data-w="browse"${c.browse ? " open" : ""}><summary>Browse by creator</summary>${list}</details>`;
  }
  // a file with several in it: each is looked at and installed by itself, in this order
  function bundle(c) {
    const here = p => c.done.includes(p.n) || (p.digest && (c.sources || []).some(s => s.releases.some(r => r.digest === p.digest)));
    const TITLE = { maps: "Finished rooms", drawings: "Drawings" };
    return `<section class="ws-file"><h4>${esc(c.bundle.fileName)} <button type="button" class="mini" data-w="closeBundle">Put it away</button></h4>
      <p>${count(c.bundle.parts.length, "part")}. Look at each and install it, from the top down.</p>${(c.bundle.findings || []).length ? `<ul>${c.bundle.findings.map(f => `<li${f.severity === "error" ? ` class="bad"` : ""}>${esc(f.message)}</li>`).join("")}</ul>` : ""}
      <ol class="ws-entries">${c.bundle.parts.map(p => `<li><b>${esc(TITLE[p.as] || (p.name || "Unknown") + (p.version ? " " + p.version : ""))}</b> <small>${esc([p.author && "by " + p.author, (p.rooms || []).join(", "), here(p) && (p.digest ? "installed" : "done")].filter(Boolean).join(" · "))}</small>
        ${p.fault ? "" : `<button type="button" class="mini" data-w="part" data-n="${p.n}">Look at it</button>`}</li>`).join("")}</ol></section>`;
  }
  // what a table does not say itself, on the Homebrew Builder page
  const asks = c => `<form data-w="asks" class="ws-file"><h4>${esc(c.asks.name)} <button type="button" class="mini" data-w="closeTable">Put it away</button></h4>
    ${c.asks.asks.includes("kind") ? `<label>Each row is <select name="kind" required>${option("", "Choose...", "")}${[...PASTE, ["effect", "an effect"]].filter(([k]) => c.asks.kinds.includes(k)).map(([k, t]) => option(k, t, "")).join("")}</select></label>` : ""}
    ${c.asks.asks.includes("weight") ? `<label>Weights are in <select name="weight" required>${option("", "Choose...", "")}${option("lb", "pounds", "")}${option("kg", "kilograms", "")}</select></label>` : ""}
    <button type="submit" class="mini">Read the table</button></form>`;
  const HTML = c => `<p class="hint">Bring in your own spells, monsters, items, classes and more. Choose a file, check what was found, add it. Nothing is added before you have seen it.${!c.builder ? "" : ` To make something yourself, or to keep it for several games, use the <a href="homebrew.html" target="_blank">Homebrew Builder</a>.`}</p>
    ${c.draft ? "" : `<h4>1. Choose</h4><label class="upload">Choose a file: a PDF, a filled-in sheet, a homebrew file (JSON), a table (CSV)${c.library ? "" : ", a map or rooms (ZIP)"} <input type="file" data-w="file" accept="${c.library ? "" : "image/*,.dd2vtt,.uvtt,.df2vtt,.zip,application/zip,"}.pdf,.txt,.json,.csv,.tsv,application/pdf,application/json,text/csv"></label>
    <details data-w="paste"${c.pasted ? " open" : ""}><summary>Or paste the text</summary><form data-w="paste"><label>From a web page or a document, the name first <textarea name="text" rows="6"></textarea></label><label>It is <select name="kind">${option("", "see for yourself", "")}${PASTE.map(([k, t]) => option(k, t, "")).join("")}</select></label><button type="submit" class="mini">Read it</button></form></details>
    <details data-w="sheets"><summary>Or fill in a blank sheet</summary><form data-w="sheet"><label>A sheet for <select name="kind">${[...PASTE, ["effect", "an effect"]].map(([k, t]) => option(k, t, "")).join("")}</select></label><button type="submit" class="mini">Save the blank sheet</button><p class="hint">It asks for the standard fields of that kind. Fill it in with any writing program, then choose it above.</p></form></details>`}
    <p data-w="message" role="status" class="${c.bad ? "bad" : "hint"}">${esc(c.busy || c.message)}</p>${c.mapFile && !c.busy ? `<button type="button" class="mini" data-w="asMap">This is a map</button>` : ""}${c.asks && !c.busy ? asks(c) : ""}
    ${c.bundle && !c.busy ? bundle(c) : ""}${c.draft && c.drawDraft ? c.drawDraft(c.draft, esc) : ""}${c.file && !c.busy && !c.draft ? `<section class="ws-file"><h4>${esc(c.file.fileName)} <button type="button" class="mini" data-w="close">Put it away</button></h4>${c.file.error ? `<p class="bad">${esc(c.file.error.message)}</p>` : ""}${problems(c)}${
      c.file.state === "needs_mapping" ? table(c) : ""}${c.file.state === "ready" ? preview(c) + (c.file.table ? `<details><summary>Change the columns</summary>${table(c)}</details>` : "") : ""}${["queued", "checking"].includes(c.file.state) ? `<button type="button" class="mini" data-w="again">Check again</button>` : ""}</section>` : ""}
    ${c.library ? "" : people(c) + installed(c) + browse(c) + passOn(c)}`;
  const PASTE = [["spell", "a spell"], ["magic-item", "a magic item"], ["item", "an item"], ["weapon", "a weapon"], ["armor", "armor"], ["monster", "a monster"], ["feat", "a feat"], ["background", "a background"], ["race", "a race"], ["subclass", "a path of a class"], ["class", "a class"], ["ability", "a rule or feature"], ["npc", "an NPC"], ["condition", "a condition"]];
  // a table's form as the mapping the server takes
  function mappingOf(form, headers) {
    const v = new FormData(form), text = k => String(v.get(k) || "").trim(), fields = v.getAll("column");
    const pass = text("pass"), credit = text("id") + (text("author") ? " by " + text("author") : "");
    return { source: { id: text("id"), ...(text("author") ? { author: text("author") } : {}) }, packVersion: text("packVersion"), ...(text("kind") ? { kind: text("kind") } : {}), ...(text("unit") ? { units: { weight: text("unit") } } : {}), ...(pass ? { license: { redistribution: pass, ...(pass === "with-attribution" ? { attribution: credit } : {}) } } : {}),
      columns: headers.map((column, i) => ({ column, field: fields[i] || null })) };
  }

  // library: see controller. Without it the panel belongs to the game that is open.
  // The panel may be drawn again while the person is still looking for the file: the field that was pressed is then no longer on the page, but
  // it is the one that hears of the choice. So each field listens for itself, and a choice made while the lists are being read waits for them.
  function listenForFile(body, c, later = setTimeout) {
    const field = body.querySelector('[data-w="file"]'), go = f => (c.busy ? later(() => go(f), 100) : c.send(f));
    if (field) field.addEventListener("change", () => { if (field.files && field.files[0]) go(field.files[0]); });
  }
  function mount(doc, { library = null, title = "Homebrew" } = {}) {
    const box = typeof doc.getElementById === "function" ? doc.getElementById("workshop") : null; if (!box || box.dataset.ready || (box.dataset.of === "library" && !library)) return null;
    box.dataset.ready = "1"; box.innerHTML = `<summary><b>${esc(title)}</b></summary><div data-w="body"></div><div data-w="map"></div>`;
    let drawn = "", typed = null, lastOpen; const loaded = new Set();
    const body = box.querySelector('[data-w="body"]');
    const c = controller({
      ...(library ? { library } : {}),
      fetch: (u, o) => fetch(u, o), headers: () => ({ "X-Connection": typeof connection === "string" ? connection : "" }), confirm: t => window.confirm(t), wait: ms => new Promise(r => setTimeout(r, ms)),
      save: (blob, name) => { const a = doc.createElement("a"); a.href = URL.createObjectURL(blob); a.download = name; doc.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); },
      // the readers are fetched when they are first needed: most screens never need them
      async tools(withPdf) {
        const files = ["/engine/homebrew-fields.js", "/engine/import-formats.js", "/engine/homebrew-text.js", "homebrew-draft.js", ...(withPdf ? ["pdf-form.js", "pdf-text.js"] : [])];
        for (const f of files) if (!loaded.has(f)) { await new Promise((yes, no) => { const s = doc.createElement("script"); s.src = ContentKey.src(f); s.onload = yes; s.onerror = () => { s.remove(); no(Error("A part of this page could not be loaded. Try again.")); }; doc.head.appendChild(s); }); loaded.add(f); }
        return { Draft: window.HomebrewDraft, Reader: window.HomebrewText, Formats: window.ImportFormats, Pdf: window.PdfText };
      },
      ...(library ? {} : { builder: () => { const a = doc.getElementById("toHomebrew"); return !!a && !a.hidden; }, isMap: file => typeof MapImport === "object" && !!MapImport.panel && MapImport.fits(file), map: file => MapImport.panel.bring(file, box.querySelector('[data-w="map"]')) }),
      newKey: () => "ws-" + (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2, 14)),
      render() {
        box.hidden = !c.able || !c.able.operations.includes("imports"); if (box.hidden) return;
        // what is being filled in, or ticked, stays while the panel is drawn again for the same file
        const fields = () => [...body.querySelectorAll('form[data-w="table"] [name], [data-w="entry"]')], of = c.file ? c.file.id + " " + c.file.revision : "", old = !typed ? fields().map(f => [f.value, f.checked]) : typed;
        const answer = body.querySelector('[data-w="said"]'), wrote = answer && answer.value !== answer.defaultValue ? answer.value : null, same = drawn === of; body.innerHTML = HTML(c); const now = fields(); typed = null;
        if (same && old.length) { if (now.length) now.forEach((f, i) => { if (!old[i]) return; if (f.type === "checkbox") f.checked = old[i][1]; else f.value = old[i][0]; }); else typed = old; } // (not drawn while the server is asked)
        const word = body.querySelector('[data-w="said"]'); if (word && wrote !== null) word.value = wrote; drawn = of;
        listenForFile(body, c);
        const first = c.draft && !c.busy && lastOpen !== c.draft.open && body.querySelector('form[data-d="answers"]'); if (first && lastOpen !== undefined && first.scrollIntoView) first.closest("li").scrollIntoView({ block: "nearest" }); if (!c.busy) lastOpen = c.draft ? c.draft.open : undefined;
        for (const x of body.querySelectorAll("button, input, select, textarea")) if (c.busy) x.disabled = true;
        search(); // the groups with nothing that was looked for stay out of the way
      }
    });
    // what was looked for is shown, without drawing the panel again: the cursor stays in the box
    function search() {
      const q = c.find.trim().toLowerCase();
      for (const x of body.querySelectorAll('[data-w="card"]')) x.hidden = !!q && !x.dataset.find.includes(q);
      for (const x of body.querySelectorAll('[data-w="kind"]')) x.hidden = !x.querySelector('[data-w="card"]:not([hidden])');
      for (const x of body.querySelectorAll('[data-w="creator"]')) { x.hidden = !x.querySelector('[data-w="card"]:not([hidden])'); if (q && !x.hidden) x.open = true; }
    }
    box.addEventListener("input", e => { if (e.target.dataset && e.target.dataset.w === "find") { c.find = e.target.value; search(); } });
    box.addEventListener("toggle", e => {
      const d = e.target.dataset || {};
      if (d.w === "browse" && e.target.open && !c.browse && !c.busy) c.readBrowse(); if (d.w === "browse" && !e.target.open && !c.busy) c.browse = null; // (read again each time it is opened)
      if (d.w === "creator" && e.target.open) c.open = d.name;
      if (d.w !== "card" || !e.target.open) return;
      const out = e.target.querySelector(".note-body"); if (out.innerHTML) return;
      out.innerHTML = cardHtml(null);
      c.card(d.release, d.key).then(card => { out.innerHTML = cardHtml(card); }, x => { out.innerHTML = `<p class="bad">${esc(x.message)}</p>`; });
    }, true);
    box.addEventListener("toggle", e => { if (e.target.dataset && e.target.dataset.w === "people") c.peopleOpen = e.target.open; if (e.target === box && box.open && !c.busy) c.refresh();
      const list = e.target.dataset && e.target.dataset.w === "mine"; if (list && e.target.open && !c.rooms && !c.busy) c.readOwn(); if (list && !e.target.open && !c.busy) c.rooms = null; }, true); // (read again each time it is opened)
    box.addEventListener("click", e => {
      const k = e.target.dataset && e.target.dataset.w;
      if (["again", "more", "close", "closeBundle", "install", "asMap", "closeTable"].includes(k)) c[k]();
      if (k === "all" || k === "valid") c.choose(k);
      if (k === "choose") c.choose([...body.querySelectorAll('[data-w="entry"]:checked')].map(i => i.value));
      if (k === "take") c.take(e.target.dataset.id); if (k === "revoke" && confirmed("Take this invitation back? Its key stops working at once.")) c.revoke(e.target.dataset.id); if (k === "hideKey") { c.key = null; e.target.parentElement.remove(); }
      if (k === "returned" || k === "declined") c.answer(e.target.dataset.id, k, body.querySelector('[data-w="said"]').value);
      if (k === "part") c.part(Number(e.target.dataset.n));
      if (k === "save") c.save(Object.fromEntries(["collections", "maps", "drawings"].map(as => [as, [...body.querySelectorAll(`[data-w="own"][data-as="${as}"]:checked`)].map(i => i.value)])));
      if (k === "share" || k === "unshare") c.share(e.target.dataset.source, k === "share");
      if (k === "use") { const f = body.querySelector('[data-w="favour"]'); c.use(f && f.value); }
    });
    // ----- the Check step -----
    const near = (e, k) => e.target.closest ? e.target.closest(`[data-d="${k}"]`) : null, answersIn = form => ImportGaps.read(form);
    // what is typed in the open row and not saved yet stays while something else is pressed
    const hold = () => { const f = body.querySelector('form[data-d="answers"]'); if (f && c.draft) { const x = c.draft.entries[Number(f.dataset.i)]; if (x) x.typed = { ...x.typed, ...Object.fromEntries([...f.querySelectorAll("[data-gap]")].filter(el => el.value !== (el.tagName === "SELECT" ? ([...el.options].find(o => o.defaultSelected) || { value: "" }).value : el.defaultValue)).map(el => [el.dataset.gap, el.value])) }; } };
    box.addEventListener("click", e => {
      const el = e.target.closest && e.target.closest("button[data-d]"); if (!el || !c.draft || c.busy) return; const k = el.dataset.d, i = Number(el.dataset.i), d = c.draft;
      if (k === "close") return c.dropDraft(); if (k === "open") { hold(); d.open = d.open === i ? null : i; return c.redraw(); }
      if (k === "skip") return c.skip(i); if (k === "skipAll") return c.skipAll(); if (k === "allSkip") return c.answerAll(el.dataset.of, el.dataset.path, "");
      if (k === "tickAll" || k === "tickNone") { hold(); for (const x of d.entries) if (x.raw.kind === el.dataset.of) x.off = k === "tickNone"; return c.redraw(); }
      if (k === "reread") { const f = el.closest("form"); return c.reread(i, f.querySelector('[data-d="text"]').value, f.querySelector('[data-d="kind"]').value); }
      if (k === "file") return c.saveDraft(); if (k === "add") return c.addDraft();
    });
    box.addEventListener("toggle", e => { const g = e.target.dataset && e.target.dataset.d === "group" && c.draft; if (g && !c.busy) { const k = e.target.dataset.of, was = !!e.target.querySelector(".hd-row"); g.folded[k] = !e.target.open; if (e.target.open && !was) { hold(); c.redraw(); } } }, true);
    box.addEventListener("change", e => {
      const k = e.target.dataset && e.target.dataset.d, x = c.draft && c.draft.entries[Number(e.target.dataset && e.target.dataset.i)];
      if (k === "tick" && x) { x.off = !e.target.checked; hold(); c.redraw(); } if (k === "secret" && x) { if (e.target.checked) x.raw.dmOnly = true; else delete x.raw.dmOnly; }
      const about = near(e, "about"); if (about && c.draft) { c.draft.title = about.elements.title.value; c.draft.author = about.elements.author.value; }
    });
    box.addEventListener("submit", e => {
      const f = e.target, k = f.dataset.d || (["paste", "sheet", "asks"].includes(f.dataset.w) ? f.dataset.w : ""); if (!k) return; e.preventDefault(); if (c.busy) return; const v = new FormData(f);
      if (k === "paste") { c.pasted = true; const text = String(v.get("text")), kind = String(v.get("kind")); c.paste(text, kind).then(ok => { const again = !ok && body.querySelector('form[data-w="paste"]'); if (again) { again.elements.text.value = text; again.elements.kind.value = kind; } }); }
      if (k === "asks") c.answerTable(Object.fromEntries(v)); if (k === "sheet") c.sheet(String(v.get("kind"))); if (k === "answers") c.answers(Number(f.dataset.i), answersIn(f)); if (k === "all") c.answerAll(f.dataset.of, f.dataset.path, String(answersIn(f)[f.dataset.path] || "").trim());
      if (k === "pages") c.readPages(v.get("from"), v.get("to")); if (k === "add") c.addText(String(v.get("text")), String(v.get("kind")));
    });
    box.addEventListener("change", e => {
      const k = e.target.dataset && e.target.dataset.w;
      if (k === "pick") c.pick(e.target.dataset.source, e.target.value);
    });
    const confirmed = t => window.confirm(t);
    box.addEventListener("submit", e => { if (e.target.dataset.w === "invite") { e.preventDefault(); const v = new FormData(e.target); return void c.invite({ name: String(v.get("name")).trim(), source: String(v.get("source")).trim(), days: Number(v.get("days")) }); }
      if (e.target.dataset.w !== "table") return; e.preventDefault(); c.map(mappingOf(e.target, c.file.table.headers)); });
    if (library) c.look();
    return (api.panel = c);
  }
  const api = { controller, mount, HTML, cardHtml, listenForFile, panel: null };
  // the DM's screen joined, or joined again: is there a Workshop here?
  api.joined = () => { if (api.panel) api.panel.look(); };
  return api;
});
