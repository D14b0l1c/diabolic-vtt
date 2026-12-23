// Run from repository root: node --test app/tests/sheet-open-after-reset.test.js
// After "Start the campaign over" with the heroes kept, every sheet must still open. The reset leaves sheets whole, sheets saved
// incomplete are repaired when the state is loaded, the browser draws a sheet that lacks optional parts, and a sheet that cannot
// be drawn never leaves another sheet's form on screen to be typed into.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const crypto = require("node:crypto");
const read = rel => fs.readFileSync(path.join(__dirname, "..", rel), "utf8").replace(/\r/g, "");
const server = read("server.js");
const Roles = require("../client/sheet-roles.js");
const plain = v => JSON.parse(JSON.stringify(v));
const sheets = server.slice(server.indexOf("const num ="), server.indexOf("const CONDS ="));
const appRequire = p => require(path.resolve(__dirname, "..", p));
const PARTS = ["abil", "saves", "skills", "attacks", "death"];

// the server's sheet and action code, run against a small game
function game() {
  const state = { map: "/hall", sheets: [], tokens: [], init: {}, visits: {}, grid: {}, campaign: {}, expedition: null, chat: [] };
  const ctx = vm.createContext({
    state, crypto, require: appRequire, save() {}, broadcastState() {}, broadcast() {}, chat() {},
    fs: { writeFileSync() {} }, path, DATA: "/test", GAME_DIR: "/test",
    catalog: () => ({ maps: [{ url: "/hall", name: "Hall" }, { url: "/lair", name: "Lair" }], monsters: [], doors: [] }),
    validMap: url => url === "/hall" || url === "/lair",
    heroUrl: sh => sh.token || "/letter/" + sh.name[0] + ".svg",
    putSheetToken(sh, map) {
      let t = state.tokens.find(t => t.sheetId === sh.id);
      if (!t) state.tokens.push(t = { id: "tok-" + sh.id, sheetId: sh.id, kind: "player", hidden: false });
      t.map = map;
    },
  });
  const { act, cleanSheet } = vm.runInContext(sheets + "\n" + server.slice(server.indexOf("function act(a)"), server.indexOf("// ---------- http ----------")) + "\n({ act, cleanSheet })", ctx);
  return { state, cleanSheet, dm: a => act({ ...a, role: "dm", who: "DM" }) };
}

test("a campaign reset that keeps the heroes leaves every sheet whole, with the death saves back at zero", () => {
  const g = game();
  g.dm({ type: "sheet", sheet: { id: "hero-001", name: "Hero", hp: 3, hpMax: 20, temp: 4, death: { s: 2, f: 1 } }, owner: "Player one" });
  g.dm({ type: "sheet", sheet: { id: "npc-0001", name: "Guide", role: "npc", hp: 1, hpMax: 9, death: { s: 0, f: 2 } } });
  g.dm({ type: "sheet", sheet: { id: "mon-0001", name: "Brute", role: "monster", hp: 0, hpMax: 30, death: { s: 1, f: 3 } } });
  assert.deepEqual(plain(g.state.sheets.map(s => s.death)), [{ s: 2, f: 1 }, { s: 0, f: 2 }, { s: 1, f: 3 }]);
  g.dm({ type: "campaignReset", heroes: "keep" });
  assert.equal(g.state.sheets.length, 3);
  for (const s of g.state.sheets) {
    assert.deepEqual(plain(s.death), { s: 0, f: 0 }, s.name + " keeps its death saves, at zero");
    assert.equal(s.hp, s.hpMax);
    assert.equal(s.temp, 0);
    // the same shape a save of this sheet would produce
    const again = g.cleanSheet(plain(s));
    for (const k of PARTS) assert.deepEqual(plain(s[k]), plain(again[k]), s.name + ": " + k);
  }
});

test("sheets loaded from a saved state are repaired: missing parts come back, nothing else changes", () => {
  const whole = { id: "hero-001", name: "Whole", owner: "Player one", room: "/hall", level: 4, hp: 7, hpMax: 20,
    abil: { str: 15, dex: 14, con: 13, int: 12, wis: 10, cha: 8 }, saves: { str: true, dex: false, con: true, int: false, wis: false, cha: false },
    skills: { Athletics: 2 }, attacks: [{ name: "Axe", hit: 5, dmg: "1d8+3" }], death: { s: 1, f: 2 }, notes: "kept" };
  const noDeath = { ...plain(whole), id: "hero-002", name: "No death saves" }; delete noDeath.death;
  const bare = { id: "mon-0001", name: "Bare", role: "monster", owner: "DM", room: "/hall", level: 2, hp: 5, hpMax: 5 };
  const state = { sheets: [plain(whole), noDeath, bare], campaign: {} };
  // everything the server runs between the sheet code and the dice tables, including the repair of the loaded sheets
  const source = server.slice(server.indexOf("const num ="), server.indexOf("// lair note ->"));
  const { cleanSheet } = vm.runInNewContext(source + "\n({ cleanSheet })", { crypto, state, require: appRequire });
  assert.deepEqual(plain(state.sheets[0]), whole, "a whole sheet is left exactly as it was");
  assert.deepEqual(plain(state.sheets[1]), { ...whole, id: "hero-002", name: "No death saves", death: { s: 0, f: 0 } });
  const fresh = cleanSheet({});
  for (const k of PARTS) assert.deepEqual(plain(state.sheets[2][k]), plain(fresh[k]), k + " has the shape a new sheet has");
  assert.deepEqual([bare.role, bare.owner, bare.room, bare.level, bare.hp], ["monster", "DM", "/hall", 2, 5]);
});

// ----- the browser's sheet code, run against a stand-in page -----
function page(sheetList) {
  const element = () => ({ hidden: true, innerHTML: "", value: "", textContent: "", className: "", dataset: {}, style: {}, handlers: {},
    addEventListener(type, fn) { (this.handlers[type] = this.handlers[type] || []).push(fn); },
    querySelectorAll: () => [], querySelector: () => element(), appendChild() {}, contains: () => false });
  const elements = {}, timers = [], sent = [], toasts = [];
  const ctx = vm.createContext({
    $: sel => elements[sel] || (elements[sel] = element()),
    document: { querySelectorAll: () => [], querySelector: () => null, createElement: element, activeElement: null },
    state: { map: "/hall", sheets: sheetList, tokens: [] }, catalog: { maps: [{ url: "/hall", name: "Hall" }] },
    me: { name: "DM", role: "dm" }, users: [], SheetRoles: Roles, SheetSync: require("../client/sheet-sync.js"), failDraw: false,
    isDM() { if (ctx.failDraw) throw new Error("this sheet cannot be drawn"); return true; },
    esc: v => String(v ?? "").replace(/[&<>"]/g, c => "&#" + c.charCodeAt(0) + ";"),
    playing: () => null, localStorage: { getItem: () => null, setItem() {} },
    send: a => { sent.push(plain(a)); return Promise.resolve({ ok: true }); },
    toast: text => toasts.push(text), alertLog: text => toasts.push(text),
    structuredClone, console: { error() {} },
    setTimeout: fn => timers.push(fn), clearTimeout: id => { if (id) timers[id - 1] = null; },
  });
  vm.runInContext(read("client/standard-sheet.js"), ctx); // the drawing of the sheet
  vm.runInContext(read("client/sheet.js"), ctx);
  const body = ctx.$("#sheetBody"), overlay = ctx.$("#sheet");
  return {
    ctx, body, overlay, sent, toasts,
    open: id => vm.runInContext("openSheet", ctx)(id),
    cur: () => vm.runInContext("cur", ctx),
    type: (k, value) => body.handlers.input.forEach(fn => fn({ target: { dataset: { k }, type: "text", value } })),
    click: target => Promise.all(body.handlers.click.map(fn => fn({ target: { dataset: {}, ...target } }))),
    runTimers: () => { for (const fn of timers.splice(0)) if (fn) fn(); },
  };
}
const hero = (id, name, extra) => ({ id, name, owner: "Player one", level: 1, hp: 10, hpMax: 10, ac: 10, speed: 30,
  abil: { str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10 }, saves: {}, skills: {}, attacks: [], death: { s: 1, f: 2 }, ...extra });
const without = (s, ...keys) => { const c = plain(s); for (const k of keys) delete c[k]; return c; };

test("a sheet with no death saves opens and shows them at zero", () => {
  const p = page([without(hero("hero-001", "Aldric"), "death")]);
  p.open("hero-001");
  assert.equal(p.overlay.hidden, false);
  assert.equal(p.body.dataset.sheet, "hero-001");
  assert.match(p.body.innerHTML, /value="Aldric"/);
  // three bubbles for each, none of them filled
  for (const kind of ["s", "f"]) for (const n of [1, 2, 3]) assert.match(p.body.innerHTML, new RegExp(`class="ss-bubble" data-death-set="${kind}:${n}" aria-pressed="false"`));
  // a whole sheet still shows its own death saves
  const q = page([hero("hero-002", "Brenna")]);
  q.open("hero-002");
  const filled = kind => [...q.body.innerHTML.matchAll(new RegExp(`class="ss-bubble on" data-death-set="${kind}:\\d"`, "g"))].length;
  assert.deepEqual([filled("s"), filled("f")], [1, 2]);
});

test("a sheet missing any part an older save may lack still opens and still lists", () => {
  for (const part of PARTS) {
    const p = page([without(hero("hero-001", "Aldric"), part)]);
    p.open("hero-001");
    assert.equal(p.overlay.hidden, false, "without " + part);
    assert.match(p.body.innerHTML, /value="Aldric"/, "without " + part);
    vm.runInContext("renderSheets()", p.ctx);
  }
  const p = page([{ id: "hero-001", name: "Aldric", level: 1, hp: 10, hpMax: 10 }]);
  p.open("hero-001");
  assert.equal(p.overlay.hidden, false);
  assert.match(p.body.innerHTML, /value="Aldric"/);
  vm.runInContext("renderSheets()", p.ctx);
});

test("a sheet that cannot be drawn closes the overlay instead of leaving the previous sheet's form on screen", () => {
  const p = page([hero("hero-001", "Aldric"), hero("hero-002", "Brenna")]);
  p.open("hero-001");
  assert.match(p.body.innerHTML, /value="Aldric"/);
  p.ctx.failDraw = true;
  assert.doesNotThrow(() => p.open("hero-002"));
  assert.equal(p.overlay.hidden, true, "the overlay is closed");
  assert.doesNotMatch(p.body.innerHTML, /Aldric/, "the previous sheet's form is gone");
  assert.equal(p.cur(), null, "no sheet is open");
  assert.equal(p.toasts.length, 1, "the person is told");
  // and the next sheet opens normally
  p.ctx.failDraw = false;
  p.open("hero-002");
  assert.equal(p.overlay.hidden, false);
  assert.match(p.body.innerHTML, /value="Brenna"/);
  assert.equal(p.body.dataset.sheet, "hero-002");
});

test("typing or clicking in a form left over from another sheet is never saved into the sheet picked after it", async () => {
  const p = page([hero("hero-001", "Aldric"), hero("hero-002", "Brenna")]);
  p.open("hero-001");
  p.ctx.failDraw = true;
  try { p.open("hero-002"); } catch {}
  p.ctx.failDraw = false;
  p.type("name", "Typed into the wrong form");
  p.ctx.confirm = () => true;
  await p.click({ id: "delSheet" });
  p.runTimers();
  assert.deepEqual(p.sent, [], "nothing is sent for either sheet");
  // even with a sheet open, a form that is not that sheet's own is ignored
  p.open("hero-002");
  p.body.dataset.sheet = "hero-001";
  p.type("name", "Typed into the wrong form");
  await p.click({ id: "delSheet" });
  p.runTimers();
  assert.deepEqual(p.sent, []);
  assert.equal(p.cur().name, "Brenna");
});

test("an edit still waiting to be saved goes to the sheet it was typed on when another sheet is opened", () => {
  const p = page([hero("hero-001", "Aldric"), hero("hero-002", "Brenna")]);
  p.open("hero-001");
  p.type("name", "Aldric the Bold");
  p.open("hero-002");
  p.runTimers();
  // what was typed is sent as a patch for that sheet: the one field, not the whole sheet
  assert.deepEqual(p.sent, [{ type: "sheetPatch", id: "hero-001", patch: { name: "Aldric the Bold" } }]);
  assert.match(p.body.innerHTML, /value="Brenna"/);
  // edits on the newly opened sheet are saved to it
  p.type("name", "Brenna the Wise");
  p.runTimers();
  assert.deepEqual(p.sent.map(a => [a.id, a.patch]), [["hero-001", { name: "Aldric the Bold" }], ["hero-002", { name: "Brenna the Wise" }]]);
});
