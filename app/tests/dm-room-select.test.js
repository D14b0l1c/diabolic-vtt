// Run from repository root: node --test app/tests/dm-room-select.test.js
// The DM's Room select on the Characters tab: when the server refuses the move (a lair's exit seal, an error), the DM is told
// and the select shows the room the hero is really in. A move the server makes is not announced twice.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const read = rel => fs.readFileSync(path.join(__dirname, "..", rel), "utf8").replace(/\r/g, "");
const Roles = require("../client/sheet-roles.js");

// An answer like fetch's: status, ok, json() and text()
const answer = (status, body) => ({ status, ok: status >= 200 && status < 300,
  json: async () => JSON.parse(body), text: async () => (body === undefined ? "" : body) });

// sheet.js and the shared sendTold of app.js, against a stand-in page. Every element keeps the elements it was asked for,
// so the Room select drawn by renderSheets is the one the test changes.
function page(reply) {
  const element = () => {
    const kids = {};
    return { hidden: true, innerHTML: "", value: "", textContent: "", className: "", dataset: {}, style: {}, handlers: {}, children: [],
      addEventListener(type, fn) { (this.handlers[type] = this.handlers[type] || []).push(fn); },
      querySelectorAll: () => [], querySelector(sel) { return kids[sel] || (kids[sel] = element()); },
      appendChild(c) { this.children.push(c); }, contains: () => false };
  };
  const elements = {}, sent = [], toasts = [], logged = [];
  const sheets = [{ id: "hero-001", name: "Aldric", owner: "Player one", room: "/lair", level: 1, hp: 10, hpMax: 10, ac: 12,
    abil: { str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10 }, saves: {}, skills: {}, attacks: [], death: { s: 0, f: 0 } }];
  const ctx = vm.createContext({
    $: sel => elements[sel] || (elements[sel] = element()),
    document: { querySelectorAll: () => [], querySelector: () => null, createElement: element, activeElement: null },
    state: { map: "/hall", sheets, tokens: [] }, catalog: { maps: [{ url: "/hall", name: "Hall" }, { url: "/lair", name: "Lair" }] },
    me: { name: "DM", role: "dm" }, users: [], SheetRoles: Roles, SheetSync: require("../client/sheet-sync.js"),
    isDM: () => true, esc: v => String(v ?? ""), playing: () => null, localStorage: { getItem: () => null, setItem() {} },
    send: a => { sent.push(JSON.parse(JSON.stringify(a))); return typeof reply === "function" ? reply(a) : Promise.resolve(reply); },
    toast: (text, kind) => toasts.push([text, kind]), alertLog: text => logged.push(text),
    structuredClone, console: { error() {} }, setTimeout: () => 0, clearTimeout() {},
  });
  // the real sendTold and refusalText of app.js, so the test covers the same error path the page uses
  const app = read("client/app.js");
  vm.runInContext(app.slice(app.indexOf("const sendTold ="), app.indexOf("const isDM =")), ctx);
  vm.runInContext(read("client/standard-sheet.js"), ctx); // the drawing of the sheet
  vm.runInContext(read("client/sheet.js"), ctx);
  vm.runInContext("renderSheets()", ctx);
  const row = ctx.$("#charList").children.find(d => d.dataset.kind === "hero");
  const select = row.querySelector("select");
  return {
    ctx, sent, toasts, logged, select,
    // the DM picks another room; resolves once the answer has been handled
    pick: async url => { select.value = url; await select.onchange({ target: select, stopPropagation() {} }); },
  };
}

test("the Room select starts on the room the hero is in", () => {
  const p = page(answer(204));
  assert.equal(p.select.value, "/lair");
});

test("a move refused by the exit seal is shown to the DM and the select goes back to the hero's room", async () => {
  const seal = "You must defeat the monsters before you can leave";
  const p = page(answer(200, JSON.stringify({ message: seal })));
  await p.pick("/hall");
  assert.deepEqual(p.sent, [{ type: "room", id: "hero-001", url: "/hall" }]);
  assert.deepEqual(p.toasts, [[seal, "bad"]], "a pop-up");
  assert.deepEqual(p.logged, [seal], "and a line in the DM's own log");
  assert.equal(p.select.value, "/lair", "the select shows the real room");
});

test("a move refused with an error answer is shown once and the select goes back", async () => {
  const p = page(answer(400, JSON.stringify({ error: { code: "BAD_REQUEST", message: "That room is not in this campaign." } })));
  await p.pick("/hall");
  assert.deepEqual(p.toasts, [["That room is not in this campaign.", "bad"]]);
  assert.deepEqual(p.logged, ["That room is not in this campaign."]);
  assert.equal(p.select.value, "/lair");
});

test("a lost connection is said and the select goes back", async () => {
  const p = page(() => Promise.reject(new TypeError("Failed to fetch")));
  await p.pick("/hall");
  assert.equal(p.toasts.length, 1);
  assert.match(p.toasts[0][0], /could not be moved/);
  assert.equal(p.select.value, "/lair");
});

test("a move the server makes says nothing extra: the chat line and the new state come from the server", async () => {
  const p = page(answer(204));
  await p.pick("/hall");
  assert.deepEqual(p.sent, [{ type: "room", id: "hero-001", url: "/hall" }]);
  assert.deepEqual(p.toasts, []);
  assert.deepEqual(p.logged, []);
  assert.equal(p.select.value, "/hall", "left on the room picked until the server's update redraws the list");
});

test("the server answers a sealed room move with the seal's words, without moving the hero", () => {
  const server = read("server.js");
  const line = server.split("\n").find(l => l.includes('case "room":'));
  assert.match(line, /sealedDepartures\(\[sh\],a\.url\)\)\{reply=\{message:LairExitSeal\.MESSAGE\};break;\}/);
  assert.ok(line.indexOf("reply={message:LairExitSeal.MESSAGE}") < line.indexOf("moveHero(sh, a.url)"));
});
