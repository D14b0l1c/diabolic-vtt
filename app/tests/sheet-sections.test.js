// Run from repository root: node --test app/tests/sheet-sections.test.js
// The character sheet in pages, in the standard sheet layout: Sheet, Story and, for a hero that casts spells, Spells. Only the
// chosen page shows, every field and button is still on the page, switching never draws the form again (so typing survives),
// and the last page is remembered for each sheet.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const Sections = require("../client/sheet-sections.js");
const Sync = require("../client/sheet-sync.js");
const Roles = require("../client/sheet-roles.js");

const app = path.join(__dirname, "..");
const read = f => fs.readFileSync(path.join(app, f), "utf8").replace(/\r/g, "");
const memory = (start = {}) => { const m = new Map(Object.entries(start)); return { getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), map: m }; };
const hero = (id, extra = {}) => ({ id, name: "Hero " + id, owner: "Player one", level: 3, hp: 9, hpMax: 20, ac: 15, speed: 30,
  abil: { str: 14, dex: 12, con: 13, int: 10, wis: 11, cha: 8 }, saves: { str: true }, skills: { Athletics: 1 },
  attacks: [{ name: "Longsword", hit: 5, dmg: "1d8+2 slashing" }], death: { s: 0, f: 0 }, inventory: "rope, 3 candy", notes: "", spells: "", features: "", ...extra });

test("the three pages, in order, with Sheet first", () => {
  assert.deepEqual(Sections.LIST.map(s => s.label), ["Sheet", "Story", "Spells"]);
  assert.equal(Sections.pick(memory(), "c1"), "sheet");
  assert.equal(Sections.pick(null, "c1"), "sheet");
});

test("the last page is remembered per sheet, unknown values are ignored and the list stays small", () => {
  const store = memory();
  assert.equal(Sections.remember(store, "c1", "spells"), "spells");
  Sections.remember(store, "c2", "story");
  assert.deepEqual([Sections.pick(store, "c1"), Sections.pick(store, "c2"), Sections.pick(store, "c3")], ["spells", "story", "sheet"]);
  assert.equal(Sections.remember(store, "c1", "nonsense"), "spells", "an unknown page changes nothing");
  assert.equal(Sections.pick(memory({ [Sections.KEY]: "{broken" }), "c1"), "sheet");
  assert.equal(Sections.pick(memory({ [Sections.KEY]: JSON.stringify({ c1: "toString" }) }), "c1"), "sheet");
  assert.equal(Sections.pick(memory({ [Sections.KEY]: JSON.stringify({ c1: "equipment" }) }), "c1"), "sheet", "a section remembered by the older sheet opens the first page");
  for (let i = 0; i < 260; i++) Sections.remember(store, "s" + i, "story");
  const kept = JSON.parse(store.getItem(Sections.KEY));
  assert.ok(Object.keys(kept).length <= 200);
  assert.equal(kept.s259, "story", "the newest choice is kept");
});

test("show hides every block of another page and marks the chosen button", () => {
  const block = sec => ({ dataset: { sec }, hidden: false });
  const button = id => { const b = { dataset: { secPick: id }, on: false, attrs: {} }; b.classList = { toggle: (_, on) => { b.on = on; } }; b.setAttribute = (k, v) => { b.attrs[k] = v; }; return b; };
  const blocks = Sections.LIST.map(s => block(s.id)), buttons = Sections.LIST.map(s => button(s.id));
  const body = { dataset: {}, querySelectorAll: sel => (sel === "[data-sec]" ? blocks : sel === "[data-sec-pick]" ? buttons : []) };
  Sections.show(body, "story");
  assert.deepEqual(blocks.filter(b => !b.hidden).map(b => b.dataset.sec), ["story"]);
  assert.deepEqual(buttons.filter(b => b.on).map(b => b.dataset.secPick), ["story"]);
  assert.equal(buttons.find(b => b.on).attrs["aria-pressed"], "true");
  Sections.show(body, "bogus");
  assert.deepEqual(blocks.filter(b => !b.hidden).map(b => b.dataset.sec), ["sheet"]);
});

// ---------- the sheet screen, run against a stand-in page ----------
function page(sheets, store) {
  const element = () => ({ hidden: true, value: "", textContent: "", className: "", dataset: {}, style: {}, handlers: {},
    addEventListener(type, fn) { (this.handlers[type] = this.handlers[type] || []).push(fn); },
    querySelectorAll: () => [], querySelector: () => element(), appendChild() {}, contains: () => false });
  const elements = {}, sent = [], shown = [];
  const body = element(); let draws = 0, html = "";
  Object.defineProperty(body, "innerHTML", { get: () => html, set(v) { html = v; draws++; } });
  elements["#sheetBody"] = body;
  const ctx = vm.createContext({
    $: sel => elements[sel] || (elements[sel] = element()),
    document: { querySelectorAll: () => [], querySelector: () => null, createElement: element, activeElement: null },
    state: { map: "/hall", sheets, tokens: [] }, catalog: { maps: [{ url: "/hall", name: "Hall" }] },
    me: { name: "Player one", role: "player" }, users: [], SheetRoles: Roles, SheetSync: Sync, isDM: () => false,
    SheetSections: { ...Sections, show: (b, sec) => { shown.push(sec); Sections.show(b, sec); } },
    esc: v => String(v ?? "").replace(/[&<>"]/g, c => "&#" + c.charCodeAt(0) + ";"),
    playing: () => null, localStorage: store,
    send: a => { sent.push(a); return Promise.resolve({ ok: true, status: 204 }); },
    toast() {}, alertLog() {}, structuredClone, console: { error() {} }, Promise, setTimeout: () => 0, clearTimeout() {},
  });
  vm.runInContext(read("client/standard-sheet.js"), ctx); // the drawing of the sheet
  vm.runInContext(read("client/sheet.js"), ctx);
  return { ctx, body, sent, shown, html: () => html, draws: () => draws,
    open: id => vm.runInContext("openSheet", ctx)(id), cur: () => vm.runInContext("cur", ctx),
    click: target => Promise.all(body.handlers.click.map(fn => fn({ target: { dataset: {}, classList: { toggle() {} }, setAttribute() {}, ...target } }))),
    type(k, value) { body.handlers.input.forEach(fn => fn({ target: { dataset: { k }, type: "text", value } })); } };
}

test("every field and button of the sheet is still on the page, each on its page and in its box", () => {
  const p = page([hero("hero-001", { spellAbil: "wis" })], memory());
  p.open("hero-001");
  const html = p.html();
  for (const id of ["sheet", "story", "spells"]) assert.match(html, new RegExp(`data-sec-pick="${id}"`));
  const pages = [...html.matchAll(/<div class="ss-page[^"]*" data-sec="(\w+)"/g)].map(m => m[1]);
  assert.deepEqual(pages, ["sheet", "story", "spells"]);
  // where a thing is: the page it is on (or the header band above the pages) and the box of the standard layout it is in
  const where = needle => { const i = html.indexOf(needle); assert.ok(i > 0, needle); const before = html.slice(0, i);
    const sec = [...before.matchAll(/class="ss-page[^"]*" data-sec="(\w+)"/g)].at(-1), box = sec && [...before.slice(sec.index).matchAll(/class="ss-(?:box|area) ss-(?:a-)?([\w]+)"/g)].at(-1);
    return (sec ? sec[1] : "head") + (sec && box ? "/" + box[1] : ""); };
  const expect = {
    head: ['data-k="name"', 'id="editClasses"', 'data-k="cls"', 'data-k="level"', 'data-k="background"', 'data-k="race"', 'data-k="alignment"', 'data-c="xp"', 'id="adv"', 'id="sheetToken"', 'id="placeTok"', 'id="sheetWide"', 'id="delSheet"', 'id="closeSheet"'],
    "sheet/combat": ['data-k="ac"', 'data-roll="init"', 'data-k="speed"'],
    "sheet/hp": ['data-k="hp"', 'data-k="hpMax"', 'data-k="temp"', 'data-c="hpbar"', 'id="hpAmt"', 'id="hurt"', 'id="heal"', 'data-k="conditions"'],
    "sheet/hd": ['data-k="hitDice"'],
    "sheet/death": ['data-death-set="s:1"', 'data-death-set="s:3"', 'data-death-set="f:3"', 'data-roll="death"'],
    "sheet/scores": ['data-roll="abil:str"', 'data-k="abil.cha"', 'data-k="insp"', 'data-c="prof"', 'data-k="saves.wis"', 'data-roll="save:dex"', 'data-skill="Stealth"', 'data-roll="skill:Perception"'],
    "sheet/passive": ['data-c="pp"'],
    "sheet/profs": ['data-k="profs"'],
    "sheet/attacks": ['id="addAtk"', 'data-k="attacks.0.name"', 'data-k="attacks.0.hit"', 'data-k="attacks.0.dmg"', 'data-roll="atk:0"', 'data-roll="dmg:0"', 'data-del="0"'],
    "sheet/equipment": ['class="ss-coins"', 'data-k="inventory"'],
    "sheet/features": ['id="shTrack"', 'data-k="features"'],
    "sheet/traits": ['data-k="traits"'], "sheet/ideals": ['data-k="ideals"'], "sheet/bonds": ['data-k="bonds"'], "sheet/flaws": ['data-k="flaws"'],
    "story": ['data-c="name"', 'data-k="age"', 'data-k="height"', 'data-k="weight"', 'data-k="eyes"', 'data-k="skin"', 'data-k="hair"'],
    "story/appearance": ['class="ss-portrait"'], "story/allies": ['data-k="allies"'], "story/backstory": ['data-k="backstory"'],
    "story/features2": ['data-k="features2"'], "story/treasure": ['data-k="treasure"'], "story/notes": ['data-k="notes"'],
    "spells": ['data-c="castClass"', 'data-k="spellAbil"', 'data-c="dc"', 'data-roll="spell"', 'id="shSpellBook"'],
    "spells/spellnotes": ['data-k="spells"'],
  };
  for (const [at, needles] of Object.entries(expect)) for (const n of needles) assert.equal(where(n), at, n);
  // each field is on the page once
  for (const k of ["name", "hp", "inventory", "features", "notes", "spells", "traits", "backstory"]) assert.equal(html.split(`data-k="${k}"`).length, 2, k);
  assert.match(html, /candy, bottled Essences/, "the inventory is where candy and bottled Essences go");
  // the narrow panel reads top to bottom: combat and hit points, abilities, attacks and equipment, features, personality
  const order = ["ss-a-combat", "ss-a-abil", "ss-a-attacks", "ss-a-features", "ss-a-traits"].map(c => html.indexOf(c));
  assert.deepEqual(order, [...order].sort((x, y) => x - y)); assert.ok(order[0] > 0);
});

test("a hero that casts no spells has no Spells page until it is asked for; a remembered Spells page falls back to Sheet", async () => {
  const store = memory(), p = page([hero("hero-001")], store);
  Sections.remember(store, "hero-001", "spells");
  p.open("hero-001");
  assert.doesNotMatch(p.html(), /data-sec-pick="spells"/);
  assert.doesNotMatch(p.html(), /data-sec="spells"/);
  assert.deepEqual(p.shown, ["sheet"]);
  assert.match(p.html(), /id="addCasting"/);
  await p.click({ id: "addCasting" });
  assert.match(p.html(), /data-sec-pick="spells"/);
  assert.match(p.html(), /data-k="spellAbil"/);
  assert.equal(p.shown.at(-1), "spells");
});

test("a death save bubble counts up to the one tapped and takes the last one back", async () => {
  const p = page([hero("hero-001")], memory());
  p.open("hero-001");
  await p.click({ dataset: { deathSet: "f:2" } });
  assert.deepEqual({ ...p.cur().death }, { s: 0, f: 2 });
  await p.click({ dataset: { deathSet: "f:2" } });
  assert.deepEqual({ ...p.cur().death }, { s: 0, f: 1 });
  await p.click({ dataset: { deathSet: "s:3" } });
  assert.deepEqual({ ...p.cur().death }, { s: 3, f: 1 });
});

test("switching pages never draws the form again: what was typed stays and is still sent", async () => {
  const store = memory(), p = page([hero("hero-001", { spellAbil: "int" })], store);
  p.open("hero-001");
  assert.deepEqual(p.shown, ["sheet"]);
  const drawn = p.draws();
  p.type("inventory", "rope, 3 candy, Essence of Fear");
  p.type("bonds", "My little brother");
  await p.click({ dataset: { secPick: "story" } });
  await p.click({ dataset: { secPick: "spells" } });
  assert.equal(p.draws(), drawn, "the form was not drawn again");
  assert.deepEqual(p.shown.slice(1), ["story", "spells"]);
  assert.equal(p.cur().inventory, "rope, 3 candy, Essence of Fear");
  assert.equal(p.cur().bonds, "My little brother");
  assert.equal(Sections.pick(store, "hero-001"), "spells");
  // reopened later (or after a redraw): the same page
  const again = page([hero("hero-001", { spellAbil: "int" })], store);
  again.open("hero-001");
  assert.deepEqual(again.shown, ["spells"]);
  assert.match(again.html(), /class="on" data-sec-pick="spells" aria-pressed="true"/);
});

test("the page loads the pages and the drawing before the sheet", () => {
  const html = read("client/index.html");
  assert.ok(html.indexOf('<script src="standard-sheet.js"></script>') > 0 && html.indexOf("standard-sheet.js") < html.indexOf('<script src="sheet.js">'));
  assert.ok(html.indexOf("sheet-sync.js") < html.indexOf("standard-sheet.js"));
  assert.ok(html.indexOf('<script src="sheet-sections.js"></script>') > 0);
  assert.ok(html.indexOf("sheet-sections.js") < html.indexOf('<script src="sheet.js">'));
});
