"use strict";
// Dragging a token while the game sends updates. The DM's own drag sends the token's place several times a second, and each is
// answered by a state update that draws the tokens again: the dragged one must stay in the hand until it is let go.
const test = require("node:test"), assert = require("node:assert/strict"), fs = require("node:fs"), path = require("node:path"), vm = require("node:vm");
const client = fs.readFileSync(path.join(__dirname, "../client/app.js"), "utf8");
const part = client.slice(client.indexOf("let dragged = null;"), client.indexOf("function tokenMenu("));
class El {
  constructor() { this.children = []; this.style = {}; this.textContent = ""; }
  append(...c) { this.children.push(...c); } appendChild(c) { this.children.push(c); } setPointerCapture() {}
  set innerHTML(v) { this.children = []; } getBoundingClientRect() { return { left: 0, top: 0, width: 1000, height: 1000 }; }
}
function page(dm) {
  const box = new El(), map = new El(), sent = [];
  const ctx = vm.createContext({ sent, box, Object, Math, Date, setTimeout, clearTimeout, HeroCues: { isDown: () => false }, sel: null, shown: "hall",
    $: s => (s === "#tokens" ? box : s === "#map" ? map : new El()), document: { createElement: () => new El() }, isDM: () => dm, viewMap: () => ctx.shown,
    state: { sheets: [], init: {}, tokens: [{ id: "t1", kind: "player", map: "hall", name: "Hero A", x: 0.2, y: 0.2, size: 1, url: "" }] },
    catalog: { maps: [] }, drawGrid() {}, renderTokCard() {}, tokenBadges: () => [], tokenMenu() {}, openSheet() {}, cell: () => 50, W: () => 1000, Hh: () => 1000,
    send: a => { sent.push(a); }, placeAt: (t, x, y) => { t.x = x / 1000; t.y = y / 1000; sent.push({ type: "move", id: t.id, x: t.x, y: t.y }); vm.runInContext("renderTokens()", ctx); } });
  vm.runInContext(part, ctx);
  const run = js => vm.runInContext(js, ctx);
  run("renderTokens()");
  // the server's answer: a whole new state, drawn again
  const update = (x, y) => run(`state = { ...state, tokens: state.tokens.map(t => ({ ...t, x: ${x}, y: ${y} })) }; renderTokens()`);
  return { ctx, sent, run, update, token: () => box.children.find(c => c.onpointerdown) };
}
const ev = (x, y) => ({ pointerType: "mouse", button: 0, pointerId: 1, clientX: x, clientY: y, stopPropagation() {} });

for (const dm of [true, false]) test(`${dm ? "the DM" : "a player"} drags a token to where it is let go, whatever updates arrive on the way`, () => {
  const p = page(dm), el = p.token();
  el.onpointerdown(ev(200, 200)); el.onpointermove(ev(300, 300));
  p.update(0.3, 0.3);
  assert.equal(p.token(), el, "the dragged token is not replaced by an update");
  el.onpointermove(ev(700, 800)); el.onpointerup();
  assert.deepEqual(JSON.parse(JSON.stringify(p.sent.at(-1))), { type: "move", id: "t1", x: 0.7, y: 0.8 });
  assert.notEqual(p.token(), el, "let go: drawn again");
  assert.equal(p.run("state.tokens[0].x"), 0.7, "the game's own token is the one that moved");
});

test("a drag ends with the token or the room, and a cancelled one draws the tokens again", () => {
  const start = () => { const p = page(true), el = p.token(); el.onpointerdown(ev(200, 200)); el.onpointermove(ev(300, 300)); return { p, el }; };
  const gone = start(); gone.p.run("state = { ...state, tokens: [] }; renderTokens()"); assert.equal(gone.p.token(), undefined, "removed meanwhile");
  const n = gone.p.sent.length; gone.el.onpointerup(); assert.equal(gone.p.sent.length, n, "nothing is sent for it");
  const away = start(); away.p.run("shown = 'cellar'; renderTokens()"); assert.equal(away.p.token(), undefined, "another room is shown");
  const cancelled = start(); cancelled.el.onpointercancel(); cancelled.p.update(0.4, 0.4); assert.notEqual(cancelled.p.token(), cancelled.el);
});
