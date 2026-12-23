// Run from repository root: node --test app/tests/token-quick-actions.test.js
// A player's quick actions on the token card of a hero of their own (client/token-quick-actions.js): the ready attacks and
// "Roll a check" post exactly the roll the hero sheet's own buttons post. The DM's card, somebody else's hero and the part of
// a DM's character the players are sent get none. The page's files are loaded into a context with stand-in page pieces.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const Cues = require("../client/hero-cues.js");
const Sync = require("../client/sheet-sync.js");
const Roles = require("../client/sheet-roles.js");

const client = path.join(__dirname, "..", "client");
const read = name => fs.readFileSync(path.join(client, name), "utf8").replace(/\r/g, "");
const plain = v => JSON.parse(JSON.stringify(v));
const esc = v => String(v ?? "").replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");

const element = () => ({ hidden: true, innerHTML: "", value: "", textContent: "", className: "", dataset: {}, style: {}, handlers: {}, children: [],
  addEventListener(type, fn) { (this.handlers[type] = this.handlers[type] || []).push(fn); },
  querySelectorAll: () => [], querySelector: () => element(), appendChild(c) { this.children.push(c); }, contains: () => false, scrollIntoView() {} });

const hero = (id, owner, extra) => ({ id, name: id === "h1" ? "Brom" : "Other", owner, room: "/hall", cls: "Fighter", level: 5, hp: 20, hpMax: 30, ac: 16, speed: 30,
  abil: { str: 16, dex: 14, con: 14, int: 10, wis: 12, cha: 8 }, saves: { str: true, con: true }, skills: { Athletics: 1, Perception: 1 },
  attacks: [{ name: "Longsword", hit: 6, dmg: "1d8+3 slashing" }, { name: "Sacred Flame", hit: 0, dmg: "2d8 radiant", save: { dc: 13, abil: "dex" } }, { name: "", hit: 0, dmg: "" }],
  death: { s: 0, f: 0 }, ...extra });

function page({ role = "player", name = "Ana", sheets } = {}) {
  const elements = {}, sent = [], toasts = [];
  const ctx = vm.createContext({
    $: sel => elements[sel] || (elements[sel] = element()),
    document: { querySelectorAll: () => [], querySelector: () => null, createElement: element, activeElement: null },
    state: { map: "/hall", sheets, tokens: [] }, catalog: { maps: [{ url: "/hall", name: "Hall" }] }, me: { name, role }, users: [],
    SheetRoles: Roles, SheetSync: Sync, HeroCues: Cues, esc, isDM: () => role === "dm", playing: () => null, screenName: () => "", mySheet: sh => !!sh && sh.owner === name, localStorage: { getItem: () => null, setItem() {} },
    send: a => { sent.push(plain(a)); return Promise.resolve({ ok: true, status: 204 }); }, toast: t => toasts.push(t), alertLog() {},
    structuredClone, console, Promise, setTimeout: () => 0, clearTimeout() {},
  });
  vm.runInContext(read("standard-sheet.js"), ctx); // the drawing of the sheet
  vm.runInContext(read("sheet.js") + "\n" + read("token-quick-actions.js"), ctx);
  const card = element(), Q = vm.runInContext("TokenQuickActions", ctx);
  const decorate = id => { card.children = []; const sh = ctx.state.sheets.find(s => s.id === id); Q.decorate(card, { id: "t-" + id, sheetId: id, kind: "player" }, sh); return card.children[0]; };
  const sheetClick = async (id, roll) => { vm.runInContext("openSheet", ctx)(id); await Promise.all(ctx.$("#sheetBody").handlers.click.map(fn => fn({ target: { dataset: { roll } } }))); return sent.pop(); };
  return { ctx, sent, toasts, decorate, sheetClick };
}
const click = (box, q) => box.handlers.click.forEach(fn => fn({ target: { dataset: { q } } }));
const pick = (box, value) => { const list = { dataset: { q: "check" }, value }; box.handlers.change.forEach(fn => fn({ target: list })); return list; };

test("a player's own hero: one row of ready attacks and Roll a check, posting what the sheet's buttons post", async () => {
  const p = page({ sheets: [hero("h1", "Ana")] }), box = p.decorate("h1");
  assert.ok(box, "the card has the quick actions");
  assert.ok(box.innerHTML.includes(`data-q="atk:0"`) && box.innerHTML.includes(">Longsword +6</button>") && box.innerHTML.includes(`data-q="dmg:0"`));
  // a spell with a saving throw: damage only, as on the sheet; an empty row is not ready
  assert.equal(box.innerHTML.includes(`data-q="atk:1"`), false);
  assert.ok(box.innerHTML.includes(`data-q="dmg:1"`));
  assert.equal(box.innerHTML.includes(`:2"`), false);
  assert.match(box.innerHTML, /<select data-q="check"[^>]*><option value="">Roll a check\.\.\.<\/option>/);
  for (const k of ["abil:str", "save:con", "skill:Athletics", "skill:Sleight of Hand"]) assert.ok(box.innerHTML.includes(`value="${k}"`), k);

  for (const q of ["atk:0", "dmg:0", "dmg:1"]) {
    click(box, q);
    const quick = p.sent.pop();
    assert.deepEqual(quick, await p.sheetClick("h1", q), q);
  }
  assert.deepEqual(p.sent.length, 0);
  for (const k of ["abil:str", "save:con", "skill:Athletics", "skill:Stealth"]) {
    const list = pick(box, k), quick = p.sent.pop();
    assert.equal(list.value, "", "the list goes back to its first line");
    assert.deepEqual(quick, await p.sheetClick("h1", k), k);
  }
  // exact payloads, as the chat shows them
  click(box, "atk:0"); assert.deepEqual(p.sent.pop(), { type: "roll", expr: "1d20+6", adv: "", label: "Brom: Longsword to hit" });
  pick(box, "skill:Athletics"); assert.deepEqual(p.sent.pop(), { type: "roll", expr: "1d20+6", adv: "", label: "Brom: Athletics" });
  click(box, "dmg:1"); assert.deepEqual(p.sent.pop(), { type: "roll", expr: "2d8", adv: "", label: "Brom: Sacred Flame damage (radiant; Dex save, DC 13)" });
  pick(box, ""); assert.equal(p.sent.length, 0, "the first line rolls nothing");
});

test("a companion of the player's own hero has the quick actions too", () => {
  const comp = { ...hero("c1", "Ana"), name: "Wolf", role: "npc", companionOf: "h1", owner: "DM" };
  const p = page({ sheets: [hero("h1", "Ana"), comp] }), box = p.decorate("c1");
  assert.ok(box);
  click(box, "atk:0");
  assert.equal(p.sent.pop().label, "Wolf: Longsword to hit");
});

test("no quick actions for somebody else's hero, a limited sheet or the DM, and none once the hero is no longer the player's", () => {
  const p = page({ sheets: [hero("h1", "Ana"), hero("h2", "Ben"), { id: "n1", name: "Guard", role: "npc", limited: true, hp: 5, hpMax: 5 }] });
  assert.equal(p.decorate("h2"), undefined);
  assert.equal(p.decorate("n1"), undefined);
  const dm = page({ role: "dm", name: "DM", sheets: [hero("h1", "DM")] });
  assert.equal(dm.decorate("h1"), undefined, "the DM's card is unchanged");
  // drawn while it was hers, given to another player before the click: nothing is rolled
  const box = p.decorate("h1");
  p.ctx.state.sheets = p.ctx.state.sheets.map(s => s.id === "h1" ? { ...s, owner: "Ben" } : s);
  click(box, "atk:0"); pick(box, "abil:str");
  assert.equal(p.sent.length, 0);
});

test("the token card draws the quick actions, and the page loads them after the sheet", () => {
  const app = read("app.js"), html = read("index.html");
  const card = app.slice(app.indexOf("function renderTokCard"), app.indexOf("function patchTokCard"));
  assert.match(card, /TokenQuickActions\.decorate\(card, t, sh\)/);
  assert.ok(html.indexOf(`<script src="token-quick-actions.js">`) > html.indexOf(`<script src="sheet.js">`));
  // one roll function for the sheet's buttons and the card's
  assert.match(read("sheet.js"), /const r = sheetRoll\(s, t\.dataset\.roll, adv\);/);
});
