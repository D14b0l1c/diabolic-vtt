// Run from repository root: node --test app/tests/library-picker.test.js
// campaign.json may give a campaign a Library ("library"): book covers the DM chooses from when the players' roll finds a book,
// each book's notes and the rolls they name in one DM panel, and a shelf of found books for the players. Only the DM can show,
// locate, share or hide a book (403 DM_REQUIRED); a player can fetch the cover of a shown book only, and the manuscript note only
// once shared, never the DM reference or the reward note. The shelf is saved with the game. A pack without the key (the
// Halloween pack has no campaign.json at all) has no Library anywhere.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const http = require("node:http");
const os = require("node:os");
const path = require("node:path");
const vm = require("node:vm");
const Manifest = require("../engine/campaign-manifest.js");
const Authz = require("../engine/authorization.js");
const { server, fetchTimed: fetch, actionHeaders } = require("./server-test-kit");

const client = f => fs.readFileSync(path.join(__dirname, "..", "client", f), "utf8");
const base = { version: 1, ruleset: "5e-2014", id: "test-pack", title: "Test pack", features: {} };
const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAFgwJ/l7sRKQAAAABJRU5ErkJggg==", "base64");
const urlOf = rel => "/content/" + encodeURI(rel);

// ---------- the manifest's shape checks (engine/campaign-manifest.js) ----------
test("library: books kept with their keys and notes; a bad book or note is left out with one warning each", () => {
  const warned = [];
  const m = Manifest.normalizeManifest({ ...base, library: { title: " The Archives ", rules: ["Rules/Roll.md", "rules/roll.md", "../x.md"], books: [
    { title: "Book One", cover: "Covers/One.png", discovery: 1, rarity: "Common", manuscript: "Library/One.md", reference: "DM Secrets/One - Reference.md", reward: "Feats/One.md", rules: ["Rules/Study.md"] },
    { title: "Gift Book", cover: "Covers/Gift.webp", source: "A gift", manuscript: "DM Secrets/Gift.md", reward: "Feats/gift.txt" },
    { title: "book one", cover: "Covers/Again.png" },
    { title: "Two", cover: "Covers/Two.png", discovery: 1 },
    { title: "Three", cover: "../Three.png" }, { title: "Four", cover: "Covers/Four.md" }, { title: "Five", cover: "DM Secrets/Five.png" },
    { title: "Six", cover: "Covers/Six.png", discovery: 2.5 }, { title: "", cover: "Covers/x.png" }, { title: "<b>", cover: "Covers/x.png" }, "Seven", null,
    { title: "Eight", id: "Book Eight", cover: "Covers/Eight.jpg", discovery: 8, rarity: 3 },
  ] } }, w => warned.push(w));
  assert.equal(m.library.title, "The Archives");
  assert.deepEqual(m.library.rules, ["Rules/Roll.md"], "a rule note listed twice (any case) once; one that climbs out left out");
  assert.deepEqual(m.library.books.map(b => [b.id, b.title, b.discovery, b.rarity, b.source]), [
    ["book one", "Book One", 1, "Common", null], ["gift book", "Gift Book", null, null, "A gift"], ["book eight", "Eight", 8, null, null]]);
  assert.deepEqual({ ...m.library.books[0], rules: [...m.library.books[0].rules] }, { id: "book one", title: "Book One", cover: "Covers/One.png", discovery: 1, rarity: "Common", source: null,
    manuscript: "Library/One.md", reference: "DM Secrets/One - Reference.md", reward: "Feats/One.md", rules: ["Rules/Study.md"] });
  assert.ok(!("manuscript" in m.library.books[1]), "a manuscript players may be given is never under DM Secrets");
  assert.ok(!("reward" in m.library.books[1]), "a note path that is not a .md note is left out");
  for (const [who, why] of [["book one", /same id/], ["Two", /discovery number 1/], ["Three", /climbs out/], ["Four", /picture/], ["Five", /DM Secrets/], ["Six", /whole number/]])
    assert.ok(warned.some(w => w.includes(`"${who}"`) && why.test(w)), who + ": " + warned.join("\n"));
  assert.ok(warned.some(w => /rarity is not a short plain label/.test(w)));
  assert.ok(warned.every(w => /^library/.test(w)), warned.join("\n"));
  assert.equal(Manifest.normalizeManifest(base).library, null, "no key: no Library");
  assert.equal(Manifest.normalizeManifest({ ...base, library: [] }, w => warned.push(w)).library, null);
  assert.match(warned.at(-1), /library is not an object with a list of books/);
  assert.deepEqual(Manifest.normalizeManifest({ ...base, library: "x" }, () => {}).features, Manifest.normalizeManifest(base).features, "a bad library never stops the manifest");
});

test("a Library cover is the DM's until its book is shown, then the players'; other pictures are unchanged", () => {
  const bookCovers = new Set(["covers/one.png", "covers/two.png"]), shownCovers = new Set(["covers/one.png"]);
  assert.equal(Authz.contentNeed("/content/Covers/One.png", { bookCovers, shownCovers }), "player");
  assert.equal(Authz.contentNeed("/content/COVERS/one.PNG", { bookCovers, shownCovers }), "player", "however the address is spelled");
  assert.equal(Authz.contentNeed("/content/Covers/Two.png", { bookCovers, shownCovers }), "dm");
  assert.equal(Authz.contentNeed("/content/covers/x/../Two.png", { bookCovers, shownCovers }), "dm");
  assert.equal(Authz.contentNeed("/content/Covers/Two.png", { bookCovers }), "dm", "nothing shown: the DM's");
  assert.equal(Authz.contentNeed("/content/Covers/Other.png", { bookCovers, shownCovers }), "player", "a picture no book has is everybody's, as before");
  assert.equal(Authz.contentNeed("/content/Covers/Two.png"), "player", "without a Library, as before");
  assert.equal(Authz.contentNeed("/content/Covers/One.png", { bookCovers, shownCovers, dmOnly: ["covers/"] }), "player", "a shown cover even where the DM-only list has its folder");
});

// ---------- the panel's pure parts (client/library-panel.js with notes.js) ----------
function panel() {
  const ctx = vm.createContext({ console, decodeURI, decodeURIComponent, encodeURIComponent });
  vm.runInContext(client("notes.js") + "\n" + client("library-panel.js") + "\nthis.LP = LibraryPanel;", ctx);
  return ctx.LP;
}
test("the rolls a note names: lines as written, a DC column per row, nothing invented", () => {
  const LP = panel();
  const note = ["---", "visibility: dm-only", "---", "# Book", "", "Plain words with no roll.", "", "## Discoverable knowledge", "", "| Skill | DC | Discovery |", "|---|---:|---|",
    "| Religion | 10 | Old **traditions** |", "| Arcana | 14 | [[Star marks\\|Linked marks]] |", "| History | — | Nothing written |", "", "## Stages", "",
    "| Stage | Requirement | Reward |", "|---|---|---|", "| III — Understood | Religion or Arcana (Intelligence) DC 12 | A proficiency |", "| II — Read | 30 minutes reading | Lore |", "",
    "## The roll", "", "Roll a **d20 and a d10** and add them.", "- Entrance ward. 10 minutes out of combat: DC 15 Intelligence (Arcana) or Intelligence (Religion); failure leaves it closed.", "No numbers here."].join("\n");
  const got = LP.rollEntries(note).map(r => [r.heading, r.text, r.dc, r.label]);
  assert.deepEqual(JSON.parse(JSON.stringify(got)), [
    ["Discoverable knowledge", "Religion DC 10 · Old traditions", 10, "Religion DC 10"],
    ["Discoverable knowledge", "Arcana DC 14 · Linked marks", 14, "Arcana DC 14"],
    ["Stages", "III — Understood · Religion or Arcana (Intelligence) DC 12 · A proficiency", 12, "Religion or Arcana (Intelligence) DC 12"],
    ["The roll", "Roll a d20 and a d10 and add them.", null, "Roll a d20 and a d10 and add them."],
    ["The roll", "Entrance ward. 10 minutes out of combat: DC 15 Intelligence (Arcana) or Intelligence (Religion); failure leaves it closed.", 15, "DC 15 Intelligence (Arcana) or Intelligence (Religion)"],
  ]);
  assert.equal(LP.rollEntries("# Note\n\nNothing to roll.\n").length, 0, "a note that names no roll gives none");
  assert.ok(LP.rollEntries("x DC 9 " + "y".repeat(200)).every(r => r.label.length <= 80));
});
test("the roll suggests the book with that discovery number, and the shelf is escaped text", () => {
  const LP = panel(), books = [{ id: "a", discovery: 1 }, { id: "b", discovery: 17 }, { id: "c", discovery: null, source: "A gift" }];
  assert.equal(LP.suggest(books, "17").id, "b");
  assert.equal(LP.suggest(books, 30), null); assert.equal(LP.suggest(books, ""), null); assert.equal(LP.suggest(books, "x"), null);
  assert.equal(LP.meta({ discovery: 17, rarity: "Common" }), "Roll 17 · Common");
  assert.equal(LP.meta({ source: "A gift", rarity: "Common" }), "A gift · Common");
  const html = LP.shelfHtml({ title: "<Archives>", books: [{ title: "<img src=x onerror=1>", cover: "/content/c.png", located: true }, { title: "Read me", cover: "/content/r.png", located: false, text: "/content/r.md" }] });
  assert.ok(!html.includes("<img src=x") && html.includes("&lt;img src=x onerror=1&gt;") && html.includes("&lt;Archives&gt;"));
  assert.match(html, /Located: it cannot be reached yet\./);
  assert.equal((html.match(/class="lib-read"/g) || []).length, 1, "only a shared book has its text to read");
});
test("the page wires the Library in: a hidden DM section in the Scene panel, a player shelf, the script after the Journal", () => {
  const page = client("index.html");
  assert.match(page, /<section id="libraryBox" class="dm-only" hidden>/);
  assert.match(page, /<section id="playerLibrary" class="player-only" hidden><\/section>/);
  assert.ok(page.indexOf('src="player-journal.js"') < page.indexOf('src="library-panel.js"'));
  assert.ok(page.indexOf('id="refNotes"') < page.indexOf('id="libraryBox"') && page.indexOf('id="libraryBox"') < page.indexOf("</aside>"), "in the Scene panel, under Reference");
});

// ---------- a running server with a pack that has a Library ----------
function hello(s, role, name) {
  return new Promise((resolve, reject) => {
    const req = http.get(s.base + `/api/events?role=${role}&name=${encodeURIComponent(name)}`, res => {
      let rest = ""; res.setEncoding("utf8");
      res.on("data", chunk => {
        rest += chunk;
        for (let i; (i = rest.indexOf("\n\n")) >= 0; rest = rest.slice(i + 2)) {
          const line = rest.slice(0, i); if (!line.startsWith("data: ")) continue;
          const m = JSON.parse(line.slice(6)); if (m.type === "hello") { resolve(m); req.destroy(); }
        }
      });
      res.on("error", () => {});
    });
    req.on("error", () => {}); setTimeout(() => reject(Error("no hello")), 15000).unref();
  });
}
async function pack(t, extra = {}) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "vtt-library-")), data = path.join(root, "data"), content = path.join(root, "content");
  const put = (rel, body) => { const f = path.join(content, ...rel.split("/")); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, body); };
  fs.mkdirSync(data);
  put("Lairs/images/01 Hall map.png", png); put("Lairs/01 Hall.md", "# Hall\n\nSize: 20 x 15 squares\n");
  put("Player Guide/Welcome.md", "---\nvisibility: player-open\n---\n# Welcome\n");
  put("Covers/One.png", png); put("Covers/Two.png", png); put("Covers/Gift.png", png);
  put("Library/One.md", "---\nvisibility: player-discoverable\n---\n# Book One\n\nThe lore of book one. Reward: [[One Feat]].\n");
  put("Library/Two.md", "# Book Two\n\nLore.\n"); put("Library/Gift.md", "# Gift\n\nLore.\n");
  put("DM Secrets/One - Reference.md", "# Reference\n\n| Skill | DC | Discovery |\n|---|---|---|\n| Arcana | 12 | A secret |\n");
  put("Feats/One Feat.md", "# One Feat\n\n| Stage | Requirement |\n|---|---|\n| III | Arcana DC 12 |\n");
  put("Rules/Roll.md", "# Roll\n\nRoll a d20 and a d10.\n");
  put("campaign.json", JSON.stringify({ ...base, library: { title: "The Archives", rules: ["Rules/Roll.md", "Rules/Missing.md"], books: [
    { title: "Book One", cover: "Covers/One.png", discovery: 1, rarity: "Common", manuscript: "Library/One.md", reference: "DM Secrets/One - Reference.md", reward: "Feats/One Feat.md" },
    { title: "Book Two", cover: "Covers/Two.png", discovery: 2, rarity: "Rare", manuscript: "Library/Two.md", reward: "Feats/Missing.md" },
    { title: "Gift", cover: "Covers/Gift.png", source: "A gift", manuscript: "Library/Gift.md" },
    { title: "No cover", cover: "Covers/Missing.png", discovery: 3 },
  ] }, ...extra }));
  const s = server(t, { root, data, content });
  await s.start();
  return { s, data };
}
const status = async (s, p) => { const r = await fetch(s.base + p); await r.arrayBuffer(); return r.status; };
async function act(s, role, body) {
  const r = await fetch(s.base + "/api/action", { method: "POST", headers: { "Content-Type": "application/json", ...(await actionHeaders(s.base, role)) }, body: JSON.stringify({ ...body, who: role === "dm" ? "Test DM" : "Pat", role }) });
  const text = await r.text(); let json = null; try { json = JSON.parse(text); } catch {}
  return { status: r.status, ok: r.status === 200 || r.status === 204, json };
}
const COVERS = { one: urlOf("Covers/One.png"), two: urlOf("Covers/Two.png"), gift: urlOf("Covers/Gift.png") };

test("the DM's catalog has the Library; a player's has none; bad files are left out with one log line", async t => {
  const { s } = await pack(t), dm = await hello(s, "dm", "DM"), lib = dm.catalog.library;
  assert.equal(lib.title, "The Archives");
  assert.deepEqual(lib.rules, [urlOf("Rules/Roll.md")]);
  assert.deepEqual(lib.books.map(b => [b.id, b.title, b.cover, b.discovery, b.rarity, b.source]), [
    ["book one", "Book One", COVERS.one, 1, "Common", null], ["book two", "Book Two", COVERS.two, 2, "Rare", null], ["gift", "Gift", COVERS.gift, null, null, "A gift"]]);
  assert.deepEqual([lib.books[0].manuscript, lib.books[0].reference, lib.books[0].reward], [urlOf("Library/One.md"), urlOf("DM Secrets/One - Reference.md"), urlOf("Feats/One Feat.md")]);
  assert.equal(lib.books[1].reward, null, "a missing note is left out, the book kept");
  assert.match(s.output, /library book "No cover" was left out: its cover: there is no such file/);
  assert.match(s.output, /library rule note "Rules\/Missing\.md" was left out/);
  assert.match(s.output, /"Book Two": its reward note "Feats\/Missing\.md" was left out/);
  // the Library's notes are in the DM's catalog (hidden from the menu) so a [[link]] to one opens; never a player's
  const libNotes = dm.catalog.notes.filter(n => n.group === "Library");
  assert.ok(libNotes.length >= 5 && libNotes.every(n => n.hidden === true && n.extra === true && !n.players));
  const ctx = vm.createContext({ catalog: dm.catalog, isDM: () => true, decodeURI, String }); vm.runInContext(client("notes.js"), ctx);
  assert.equal(ctx.noteLink("One Feat"), urlOf("Feats/One Feat.md"));
  const player = await (await fetch(s.base + "/api/catalog")).json();
  assert.ok(!("library" in player) && !player.notes.some(n => n.group === "Library"));
  const p = await hello(s, "player", "Pat");
  assert.ok(!("library" in p.catalog) && !("libraryShelf" in p.state) && !("library" in p.state));
  assert.deepEqual(dm.state.library, { found: [] });
});

test("only the DM can show, locate, share or hide a book: a player gets 403 DM_REQUIRED and nothing changes", async t => {
  const { s } = await pack(t);
  for (const op of ["show", "locate", "share", "unshare", "hide"]) {
    const r = await act(s, "player", { type: "libraryBook", book: "book one", op });
    assert.equal(r.status, 403, op); assert.equal(r.json.error.code, "DM_REQUIRED", op);
  }
  assert.equal(await status(s, COVERS.one), 404);
  assert.deepEqual((await hello(s, "dm", "DM")).state.library, { found: [] });
});

test("a player sees a book's cover once shown, its manuscript once shared, and never the DM's notes or other covers", async t => {
  const { s } = await pack(t), ck = "?ck=" + (await hello(s, "dm", "DM")).you.contentKey;
  const notes = { ms: urlOf("Library/One.md"), ref: urlOf("DM Secrets/One - Reference.md"), feat: urlOf("Feats/One Feat.md"), rule: urlOf("Rules/Roll.md"), ms2: urlOf("Library/Two.md") };
  const player = async () => ({ one: await status(s, COVERS.one), two: await status(s, COVERS.two), gift: await status(s, COVERS.gift), ms: await status(s, notes.ms), ref: await status(s, notes.ref), feat: await status(s, notes.feat), rule: await status(s, notes.rule), ms2: await status(s, notes.ms2) });
  assert.deepEqual(await player(), { one: 404, two: 404, gift: 404, ms: 404, ref: 404, feat: 404, rule: 404, ms2: 404 }, "before anything is shown");
  for (const u of [...Object.values(COVERS), ...Object.values(notes)]) assert.equal(await status(s, u + ck), 200, "the DM has every one: " + u);

  assert.ok((await act(s, "dm", { type: "libraryBook", book: "Book One", op: "show" })).ok);
  assert.deepEqual(await player(), { one: 200, two: 404, gift: 404, ms: 404, ref: 404, feat: 404, rule: 404, ms2: 404 }, "shown: the cover only");
  assert.deepEqual((await hello(s, "player", "Pat")).state.libraryShelf, { title: "The Archives", books: [{ title: "Book One", cover: COVERS.one, located: false }] });
  assert.match((await act(s, "dm", { type: "libraryBook", book: "book one", op: "show" })).json.message, /already on the players' shelf.*duplicate rule/, "a second find adds nothing");

  assert.ok((await act(s, "dm", { type: "libraryBook", book: "book one", op: "share" })).ok);
  assert.deepEqual(await player(), { one: 200, two: 404, gift: 404, ms: 200, ref: 404, feat: 404, rule: 404, ms2: 404 }, "shared: the manuscript, never the reference, reward or rules");
  assert.equal((await hello(s, "player", "Pat")).state.libraryShelf.books[0].text, notes.ms);

  // located: the cover and title, marked; its text cannot be shared until it is recovered
  assert.ok((await act(s, "dm", { type: "libraryBook", book: "book two", op: "locate" })).ok);
  assert.match((await act(s, "dm", { type: "libraryBook", book: "book two", op: "share" })).json.message, /only located/);
  assert.deepEqual(await player(), { one: 200, two: 200, gift: 404, ms: 200, ref: 404, feat: 404, rule: 404, ms2: 404 });
  assert.deepEqual((await hello(s, "player", "Pat")).state.libraryShelf.books[1], { title: "Book Two", cover: COVERS.two, located: true });
  assert.match((await act(s, "dm", { type: "libraryBook", book: "nothing", op: "show" })).json.message, /not in the campaign's Library/);
  assert.match((await act(s, "dm", { type: "libraryBook", book: "gift", op: "share" })).json.message, /first/);

  // hide again: both grants go
  assert.ok((await act(s, "dm", { type: "libraryBook", book: "book one", op: "hide" })).ok);
  assert.deepEqual(await player(), { one: 404, two: 200, gift: 404, ms: 404, ref: 404, feat: 404, rule: 404, ms2: 404 });
  const dm = await hello(s, "dm", "DM");
  assert.deepEqual(dm.state.library.found.map(e => [e.id, e.located, e.text]), [["book two", true, false]]);
  assert.ok(dm.state.chat.some(c => /A book is found: Book One/.test(c.text)) && dm.state.chat.some(c => /A book is located: Book Two/.test(c.text)));
});

test("the shelf is saved with the game, read back after a restart, and forgotten by a campaign reset", async t => {
  const { s, data } = await pack(t);
  await act(s, "dm", { type: "libraryBook", book: "gift", op: "show" });
  await act(s, "dm", { type: "libraryBook", book: "gift", op: "share" });
  const file = path.join(data, "state.json"), saved = () => { try { return JSON.parse(fs.readFileSync(file, "utf8")).library; } catch { return undefined; } };
  for (let i = 0; i < 100 && !(saved() && saved().found.length && saved().found[0].text); i++) await new Promise(r => setTimeout(r, 100));
  assert.deepEqual(saved().found.map(e => [e.id, e.located, e.text]), [["gift", false, true]]);
  await s.stop(); await s.start();
  assert.deepEqual((await hello(s, "player", "Pat")).state.libraryShelf.books, [{ title: "Gift", cover: COVERS.gift, located: false, text: urlOf("Library/Gift.md") }]);
  assert.equal(await status(s, COVERS.gift), 200); assert.equal(await status(s, urlOf("Library/Gift.md")), 200);
  assert.ok((await act(s, "dm", { type: "campaignReset" })).ok);
  assert.equal(await status(s, COVERS.gift), 404, "a new night: nothing found yet");
  assert.ok(!("libraryShelf" in (await hello(s, "player", "Pat")).state));
});

// ---------- a campaign without the key is unchanged ----------
test("a campaign.json without library: no Library in either catalog or view, covers open as before", async t => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "vtt-library-none-")), data = path.join(root, "data"), content = path.join(root, "content");
  fs.mkdirSync(data); fs.mkdirSync(path.join(content, "Covers"), { recursive: true }); fs.writeFileSync(path.join(content, "Covers", "One.png"), png);
  fs.writeFileSync(path.join(content, "campaign.json"), JSON.stringify(base));
  const s = server(t, { root, data, content }); await s.start();
  const dm = await hello(s, "dm", "DM");
  assert.ok(!("library" in dm.catalog) && !("library" in dm.state));
  assert.equal(await status(s, COVERS.one), 200);
  assert.match((await act(s, "dm", { type: "libraryBook", book: "one", op: "show" })).json.message, /not in the campaign's Library/);
  assert.ok(!/campaign\.json: library/.test(s.output), s.output);
});
test("the Halloween pack (no campaign.json) is unchanged: no Library, no shelf, the same catalog", async t => {
  const halloween = path.join(__dirname, "..", "..", "campaigns", "halloween-haunted-mansion");
  assert.ok(!fs.existsSync(path.join(halloween, "campaign.json")));
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "vtt-library-h-")), data = path.join(root, "data"); fs.mkdirSync(data);
  const s = server(t, { root, data, content: halloween }); await s.start();
  const dm = await hello(s, "dm", "DM"), p = await hello(s, "player", "Pat");
  assert.ok(!("library" in dm.catalog) && !("library" in dm.state) && !("libraryShelf" in p.state));
  assert.deepEqual([dm.catalog.notes.length, dm.catalog.maps.length], [29, 21]);
  assert.ok(!dm.catalog.notes.some(n => n.group === "Library"));
  assert.ok(!/campaign\.json: library/.test(s.output), s.output);
});
