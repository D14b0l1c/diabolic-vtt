// Run from repository root: node --test app/tests/lookup-index.test.js
// "Look it up" also finds character sheets, maps and the tokens on the map on screen. The DM finds all of them; a player
// finds only their own sheets (and their tokens) besides the free rules.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const Index = require("../client/lookup-index.js");
const read = f => fs.readFileSync(path.join(__dirname, "..", f), "utf8").replace(/\r/g, "");

const sheets = [
  { id: "h1", name: "Selina Nightshade", owner: "Ann", cls: "Rogue 3" },
  { id: "h2", name: "Sir Selwyn", owner: "Bea", cls: "Paladin 3" },
  { id: "n1", name: "Selma the Cook", owner: "DM", role: "npc" },
  { id: "m1", name: "Seltzer Imp", owner: "DM", role: "monster", limited: true },
];
const maps = [{ url: "/lairs/cellar.png", name: "Wine Cellar" }, { url: "/lairs/hall.png", name: "Great Hall" }, { url: "/lairs/sel.png", name: "Selkie Pool" }];
const tokens = [
  { id: "t1", name: "Selina Nightshade", sheetId: "h1", map: "/lairs/hall.png", kind: "player" },
  { id: "t2", name: "Sir Selwyn", sheetId: "h2", map: "/lairs/hall.png", kind: "player" },
  { id: "t3", name: "Selfish Ghost", map: "/lairs/hall.png", kind: "monster", hidden: true },
  { id: "t4", name: "Selfish Ghost 2", map: "/lairs/cellar.png", kind: "monster" },
  { id: "t5", name: "Selfless Lamp", map: "/lairs/hall.png", kind: "npc" },
];
const at = who => ({ dm: who === "DM", me: who, sheets, maps, tokens, viewMap: "/lairs/hall.png" });
const ids = rows => rows.map(r => r.kind + ":" + r.id);

test("the DM finds every sheet, every map and every token on the map on screen", () => {
  assert.deepEqual(ids(Index.matches("sel", at("DM"))), ["sheet:h1", "sheet:n1", "sheet:h2", "map:/lairs/sel.png", "token:t1", "token:t3", "token:t5", "token:t2"]);
  assert.deepEqual(ids(Index.matches("hall", at("DM"))), ["map:/lairs/hall.png"]);
  assert.match(Index.matches("great", at("DM"))[0].detail, /on screen/);
  assert.match(Index.matches("ghost", at("DM"))[0].detail, /hidden/);
  assert.deepEqual(ids(Index.matches("ghost 2", at("DM"))), [], "a token on another map is not on screen");
});

test("names that start with what was typed come first", () => {
  assert.deepEqual(ids(Index.matches("s", at("DM"))), [], "two letters at least");
  assert.deepEqual(ids(Index.matches("  SIR ", at("DM"))).slice(0, 1), ["sheet:h2"]);
  const many = Array.from({ length: 20 }, (_, i) => ({ id: "x" + i, name: (i % 2 ? "Old " : "") + "Bat " + i, owner: "DM" }));
  const rows = Index.matches("bat", { ...at("DM"), sheets: many });
  assert.equal(rows.length, Index.PER_KIND);
  assert.ok(rows.every(r => r.name.startsWith("Bat")));
});

test("a player finds only their own sheets and their own tokens: no other hero, NPC, monster, map or hidden token", () => {
  assert.deepEqual(ids(Index.matches("sel", at("Ann"))), ["sheet:h1", "token:t1"]);
  assert.deepEqual(ids(Index.matches("sel", at("Bea"))), ["sheet:h2", "token:t2"]);
  assert.deepEqual(ids(Index.matches("cellar", at("Ann"))), []);
  assert.deepEqual(ids(Index.matches("sel", at(""))), [], "a screen without a name owns nothing");
  assert.deepEqual(ids(Index.matches("sel", { ...at("Ann"), sheets: null, tokens: undefined, maps: 3 })), []);
});

// ---------- the box itself, run against a stand-in page ----------
function page(who) {
  const handlers = {}, opened = [], jumped = [], drawn = [];
  const out = { innerHTML: "", addEventListener: (t, fn) => { handlers["out:" + t] = fn; } };
  const q = { value: "", placeholder: "", addEventListener: (t, fn) => { handlers["q:" + t] = fn; } };
  const ctx = vm.createContext({
    $: s => (s === "#lookupOut" ? out : s === "#lookupQ" ? q : null),
    fetch: () => Promise.resolve({ json: () => Promise.resolve([]) }),
    esc: v => String(v ?? "").replace(/[&<>"]/g, c => "&#" + c.charCodeAt(0) + ";"),
    isDM: () => who === "DM", me: { name: who }, state: { sheets, tokens }, catalog: { maps, monsters: [] }, viewMap: () => "/lairs/hall.png",
    openSheet: id => opened.push(id), jumpTo: url => jumped.push(url), renderTokens: () => drawn.push(1), phone: () => false, drawer() {},
    LookupIndex: Index, Promise,
  });
  vm.runInContext("let sel = null;\n" + read("client/lookup.js"), ctx);
  const click = (kind, id) => handlers["out:click"]({ target: { closest: () => ({ dataset: { lkKind: kind, lkId: id } }) } });
  return { ctx, out, q, opened, jumped, drawn, click, clickOn: e => handlers["out:click"](e), type(v) { q.value = v; handlers["q:input"](); }, sel: () => vm.runInContext("sel", ctx) };
}

test("the box lists the matches as buttons and each opens, switches or selects", async () => {
  const dm = page("DM");
  dm.type("sel");
  assert.match(dm.out.innerHTML, /data-lk-kind="sheet" data-lk-id="h1"/);
  assert.match(dm.out.innerHTML, /data-lk-kind="map" data-lk-id="\/lairs\/sel.png"/);
  dm.click("sheet", "n1"); dm.click("map", "/lairs/sel.png"); dm.click("token", "t3");
  assert.deepEqual([dm.opened, dm.jumped, dm.sel(), dm.drawn.length], [["n1"], ["/lairs/sel.png"], "t3", 1]);
});

test("a player's screen opens nothing it could not have found, even from a made-up button", () => {
  const p = page("Ann");
  p.type("sel");
  assert.doesNotMatch(p.out.innerHTML, /data-lk-id="h2"|data-lk-id="n1"|data-lk-kind="map"|data-lk-id="t3"/);
  p.click("sheet", "h2"); p.click("map", "/lairs/sel.png"); p.click("token", "t3");
  assert.deepEqual([p.opened, p.jumped, p.sel()], [[], [], null]);
  p.click("sheet", "h1");
  assert.deepEqual(p.opened, ["h1"]);
});

test("the page loads the index before the box", () => {
  const html = read("client/index.html");
  assert.ok(html.indexOf('<script src="lookup-index.js"></script>') > 0 && html.indexOf("lookup-index.js") < html.indexOf('<script src="lookup.js">'));
});

test("the DM puts a free-rules monster on the map from its card; a player's screen has no such button and sends nothing", () => {
  const goblin = { ...require("../catalogs/srd-5.1/monsters.json").find(m => m.id === "goblin"), _k: "Monster" };
  for (const who of ["DM", "Ann"]) {
    const p = page(who), sent = []; p.ctx.sendTold = a => sent.push(a); p.ctx.goblin = goblin;
    const card = vm.runInContext("srdCard(goblin)", p.ctx);
    assert.equal(/data-srd-place="goblin"/.test(card), who === "DM");
    const button = { dataset: { srdPlace: "goblin" }, parentElement: { querySelector: () => ({ value: "3" }) } };
    p.ctx.press = { target: { closest: s => (s === "[data-srd-place]" ? button : null) } };
    p.clickOn(p.ctx.press);
    assert.deepEqual(JSON.parse(JSON.stringify(sent)), who === "DM" ? [{ type: "encounter", brew: "srd-5-1:monster:goblin", count: 3, map: "/lairs/hall.png" }] : []);
  }
});
