// Run from repository root: node --test app/tests/global-search-scope.test.js
// Find covers only what the screen may see (docs/ui-design-system.md, Global search). The DM: every sheet, map, token on the
// map on screen and the campaign's guides. A player: their own sheets and tokens and their own journal; never a map, a
// monster, a guide, another player's sheet or a hidden token, even though the page holds the catalog's maps, monsters and
// guide names for other reasons. The click checks again. Stand-in page, no browser.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const Index = require("../client/lookup-index.js");
const read = f => fs.readFileSync(path.join(__dirname, "..", "client", f), "utf8").replace(/\r/g, "");

const sheets = [
  { id: "h1", name: "Raven Ashfall", owner: "Ann", cls: "Rogue 3" },
  { id: "c1", name: "Raven's Owl", owner: "Ann", role: "npc" },
  { id: "h2", name: "Ravel the Bold", owner: "Bea", cls: "Fighter 3" },
  { id: "n1", name: "Raventhorn Cook", role: "npc", limited: true },
];
const maps = [{ url: "/lairs/raven.png", name: "Raven Tower" }, { url: "/lairs/hall.png", name: "Great Hall" }];
const tokens = [
  { id: "t1", name: "Raven Ashfall", sheetId: "h1", map: "/lairs/hall.png", kind: "player" },
  { id: "t2", name: "Ravel the Bold", sheetId: "h2", map: "/lairs/hall.png", kind: "player" },
  { id: "t3", name: "Raven Ghost", map: "/lairs/hall.png", kind: "monster", hidden: true },
];
const notes = [{ group: "Guides", name: "Raven Lore", url: "/notes/raven-lore.md" }, { group: "Guides", name: "Raven Search Index", url: "/notes/index.md", hidden: true }];
const pins = [{ map: "/lairs/hall.png", title: "Raven feather by the door" }, { map: "/lairs/raven.png", title: "Locked chest" }];
const clues = [{ n: 1, title: "The raven sees the clock" }];
const ids = rows => rows.map(r => r.kind + ":" + r.id);

test("the DM finds sheets, maps with their room notes, tokens on screen and the shown guides, but no player journal", () => {
  const rows = Index.matches("rav", { dm: true, me: "DM", sheets, maps, tokens, viewMap: "/lairs/hall.png", notes, pins, clues });
  assert.deepEqual(ids(rows), ["sheet:h1", "sheet:c1", "sheet:h2", "map:/lairs/raven.png", "token:t1", "token:t2", "token:t3", "guide:/notes/raven-lore.md"]);
  assert.match(rows.find(r => r.kind === "map").detail, /room notes/);
  assert.equal(rows.find(r => r.kind === "guide").detail, "Guide · Guides");
  assert.equal(rows.some(r => r.id === "/notes/index.md"), false, "housekeeping guides stay out, as in the reference menu");
});

test("a player finds their own heroes, companions, tokens and journal, and nothing else, whatever the page holds", () => {
  const all = { dm: false, me: "Ann", sheets, maps, tokens, viewMap: "/lairs/hall.png", notes, pins, clues };
  const rows = Index.matches("rav", all);
  assert.deepEqual(ids(rows), ["sheet:h1", "sheet:c1", "token:t1", "pin:0", "clue:1"]);
  assert.deepEqual(rows.filter(r => r.kind === "pin" || r.kind === "clue").map(r => r.detail), ["Journal note", "Clue"]);
  for (const q of ["tower", "great hall", "lore", "ghost", "ravel", "cook"]) assert.deepEqual(ids(Index.matches(q, all)), [], q);
  assert.deepEqual(ids(Index.matches("chest", all)), ["pin:1"], "a pin of a room visited before");
  assert.deepEqual(ids(Index.matches("rav", { ...all, me: "" })).filter(x => !/^(pin|clue)/.test(x)), [], "a screen without a name owns no sheet");
  assert.deepEqual(ids(Index.matches("rav", { ...all, pins: "x", clues: null, notes: 5 })), ["sheet:h1", "sheet:c1", "token:t1"], "anything else given is ignored");
});

// ---------- the Find box, run against a stand-in page ----------
function page(who, extra = {}) {
  const handlers = {}, calls = [];
  const out = { innerHTML: "", addEventListener: (t, fn) => { handlers["out:" + t] = fn; } };
  const q = { value: "", placeholder: "", addEventListener: (t, fn) => { handlers["q:" + t] = fn; } };
  const pick = { value: "", options: [{ value: "/notes/raven-lore.md" }] }, fold = { open: false, scrollIntoView: () => calls.push("journal") };
  const ctx = vm.createContext({
    $: s => ({ "#lookupOut": out, "#lookupQ": q, "#refPick": pick, "#scene": { hidden: true }, "#refNotes": { scrollIntoView() {} } })[s] || null,
    document: { querySelector: s => (s === "#playerJournal details" ? fold : null) },
    fetch: () => Promise.resolve({ json: () => Promise.resolve([]) }),
    esc: v => String(v ?? "").replace(/[&<>"]/g, c => "&#" + c.charCodeAt(0) + ";"),
    isDM: () => who === "DM", me: { name: who },
    // the page holds the catalog's maps, monsters and guide names for a player too (server catalogFor)
    state: { sheets, tokens, pins: { "/lairs/hall.png": [pins[0]] }, journal: { pins: [pins[1]] }, campaign: { revealedClues: clues } },
    catalog: { maps, monsters: [], notes }, viewMap: () => "/lairs/hall.png",
    openSheet: id => calls.push("sheet " + id), jumpTo: url => calls.push("map " + url), renderTokens() {}, phone: () => false, drawer() {},
    openRefNote: url => { calls.push("guide " + url); return Promise.resolve(); }, sceneOpen: o => calls.push("scene " + o), showTab: t => calls.push("tab " + t),
    LookupIndex: Index, Promise, ...extra,
  });
  vm.runInContext("let sel = null;\n" + read("lookup.js"), ctx);
  const click = (kind, id) => handlers["out:click"]({ target: { closest: () => ({ dataset: { lkKind: kind, lkId: id } }) } });
  return { out, calls, click, fold, pick, type(v) { q.value = v; handlers["q:input"](); } };
}

test("a player's Find box lists only their own things, and a forged or stale row does nothing", () => {
  const p = page("Ann");
  for (const v of ["tower", "lore", "great"]) { p.type(v); assert.doesNotMatch(p.out.innerHTML, /data-lk-kind=/, v); }
  p.type("rav");
  assert.match(p.out.innerHTML, /data-lk-kind="pin" data-lk-id="0"/);
  assert.match(p.out.innerHTML, /data-lk-kind="clue" data-lk-id="1"/);
  p.click("map", "/lairs/raven.png"); p.click("guide", "/notes/raven-lore.md"); p.click("sheet", "h2"); p.click("token", "t3");
  assert.deepEqual(p.calls, [], "nothing that was not found for this screen opens");
  p.click("clue", "1");
  assert.deepEqual([p.calls, p.fold.open], [["tab party", "journal"], true], "a journal row opens the Journal under My hero");
});

test("the DM's Find box opens a guide under Reference in the Scene panel", async () => {
  const p = page("DM");
  p.type("lore");
  assert.match(p.out.innerHTML, /data-lk-kind="guide" data-lk-id="\/notes\/raven-lore\.md"/);
  p.click("guide", "/notes/raven-lore.md");
  await new Promise(r => setImmediate(r));
  assert.deepEqual([p.pick.value, p.calls], ["/notes/raven-lore.md", ["guide /notes/raven-lore.md", "scene true"]]);
});
