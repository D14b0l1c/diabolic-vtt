// Run from repository root: node --test app/tests/sheet-sections.test.js
// The character sheet in sections: Overview, Abilities & Skills, Actions, Spells, Equipment and Notes. Only the chosen one
// shows, every field and button is still on the page, switching never draws the form again (so typing survives), and the
// last section is remembered for each sheet.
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

test("the six sections, in order, with Overview first", () => {
  assert.deepEqual(Sections.LIST.map(s => s.label), ["Overview", "Abilities & Skills", "Actions", "Spells", "Equipment", "Notes"]);
  assert.equal(Sections.pick(memory(), "c1"), "overview");
  assert.equal(Sections.pick(null, "c1"), "overview");
});

test("the last section is remembered per sheet, unknown values are ignored and the list stays small", () => {
  const store = memory();
  assert.equal(Sections.remember(store, "c1", "spells"), "spells");
  Sections.remember(store, "c2", "notes");
  assert.deepEqual([Sections.pick(store, "c1"), Sections.pick(store, "c2"), Sections.pick(store, "c3")], ["spells", "notes", "overview"]);
  assert.equal(Sections.remember(store, "c1", "nonsense"), "spells", "an unknown section changes nothing");
  assert.equal(Sections.pick(memory({ [Sections.KEY]: "{broken" }), "c1"), "overview");
  assert.equal(Sections.pick(memory({ [Sections.KEY]: JSON.stringify({ c1: "toString" }) }), "c1"), "overview");
  for (let i = 0; i < 260; i++) Sections.remember(store, "s" + i, "actions");
  const kept = JSON.parse(store.getItem(Sections.KEY));
  assert.ok(Object.keys(kept).length <= 200);
  assert.equal(kept.s259, "actions", "the newest choice is kept");
});

test("show hides every block of another section and marks the chosen button", () => {
  const block = sec => ({ dataset: { sec }, hidden: false });
  const button = id => { const b = { dataset: { secPick: id }, on: false, attrs: {} }; b.classList = { toggle: (_, on) => { b.on = on; } }; b.setAttribute = (k, v) => { b.attrs[k] = v; }; return b; };
  const blocks = Sections.LIST.map(s => block(s.id)), buttons = Sections.LIST.map(s => button(s.id));
  const body = { dataset: {}, querySelectorAll: sel => (sel === "[data-sec]" ? blocks : sel === "[data-sec-pick]" ? buttons : []) };
  Sections.show(body, "equipment");
  assert.deepEqual(blocks.filter(b => !b.hidden).map(b => b.dataset.sec), ["equipment"]);
  assert.deepEqual(buttons.filter(b => b.on).map(b => b.dataset.secPick), ["equipment"]);
  assert.equal(buttons.find(b => b.on).attrs["aria-pressed"], "true");
  Sections.show(body, "bogus");
  assert.deepEqual(blocks.filter(b => !b.hidden).map(b => b.dataset.sec), ["overview"]);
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
  vm.runInContext(read("client/sheet.js"), ctx);
  return { ctx, body, sent, shown, html: () => html, draws: () => draws,
    open: id => vm.runInContext("openSheet", ctx)(id), cur: () => vm.runInContext("cur", ctx),
    click: target => Promise.all(body.handlers.click.map(fn => fn({ target: { dataset: {}, ...target } }))),
    type(k, value) { body.handlers.input.forEach(fn => fn({ target: { dataset: { k }, type: "text", value } })); } };
}

test("every field and button of the sheet is still on the page, each in one section", () => {
  const p = page([hero("hero-001")], memory());
  p.open("hero-001");
  const html = p.html();
  // the buttons, then one block per section
  for (const s of Sections.LIST) assert.match(html, new RegExp(`data-sec-pick="${s.id}"`));
  const blocks = [...html.matchAll(/<div class="sh-sec[^"]*" data-sec="(\w+)">/g)].map(m => m[1]);
  assert.deepEqual(blocks, Sections.LIST.map(s => s.id));
  const where = needle => { const i = html.indexOf(needle); assert.ok(i > 0, needle); const before = [...html.slice(0, i).matchAll(/data-sec="(\w+)"/g)]; return before.length ? before.at(-1)[1] : "head"; };
  const expect = {
    head: ['data-k="name"', 'data-k="race"', 'id="adv"', 'id="sheetToken"', 'id="placeTok"', 'id="delSheet"', 'id="closeSheet"'],
    overview: ['data-k="ac"', 'data-k="speed"', 'data-roll="init"', 'data-c="prof"', 'data-c="pp"', 'data-k="hp"', 'data-k="hpMax"', 'data-k="temp"',
      'data-c="hpbar"', 'id="hpAmt"', 'id="hurt"', 'id="heal"', 'data-k="hitDice"', 'data-k="insp"', 'data-k="death.s"', 'data-k="death.f"', 'data-roll="death"', 'data-k="conditions"'],
    abilities: ['data-roll="abil:str"', 'data-k="abil.cha"', 'data-k="saves.wis"', 'data-roll="save:dex"', 'data-skill="Stealth"', 'data-roll="skill:Perception"'],
    actions: ['id="addAtk"', 'data-k="attacks.0.name"', 'data-k="attacks.0.hit"', 'data-roll="atk:0"', 'data-roll="dmg:0"', 'data-del="0"'],
    spells: ['data-k="spellAbil"', 'data-c="dc"', 'data-roll="spell"', 'data-k="spells"'],
    equipment: ['data-k="inventory"'],
    notes: ['data-k="features"', 'data-k="notes"'],
  };
  for (const [sec, needles] of Object.entries(expect)) for (const n of needles) assert.equal(where(n), sec, n);
  assert.match(html, /candy, bottled Essences/, "the inventory is where candy and bottled Essences go");
});

test("switching sections never draws the form again: what was typed stays and is still sent", async () => {
  const store = memory(), p = page([hero("hero-001")], store);
  p.open("hero-001");
  assert.deepEqual(p.shown, ["overview"]);
  const drawn = p.draws();
  p.type("inventory", "rope, 3 candy, Essence of Fear");
  await p.click({ dataset: { secPick: "notes" } });
  await p.click({ dataset: { secPick: "equipment" } });
  assert.equal(p.draws(), drawn, "the form was not drawn again");
  assert.deepEqual(p.shown.slice(1), ["notes", "equipment"]);
  assert.equal(p.cur().inventory, "rope, 3 candy, Essence of Fear");
  assert.equal(Sections.pick(store, "hero-001"), "equipment");
  // reopened later (or after a redraw): the same section
  const again = page([hero("hero-001")], store);
  again.open("hero-001");
  assert.deepEqual(again.shown, ["equipment"]);
  assert.match(again.html(), /data-sec-pick="equipment" aria-pressed="true"/);
});

test("the page loads the sections before the sheet", () => {
  const html = read("client/index.html");
  assert.ok(html.indexOf('<script src="sheet-sections.js"></script>') > 0);
  assert.ok(html.indexOf("sheet-sections.js") < html.indexOf('<script src="sheet.js">'));
});
