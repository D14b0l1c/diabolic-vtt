// Run from repository root: node --test app/tests/darkness-overlay.test.js
// The player's darkness canvas (client/darkness-overlay.js) in a stand-in page: no browser, so nothing here looks at pixels.
// It checks what is handed to DarknessDraw.draw, when, on which canvas and where that canvas sits among the tokens.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const Exploration = require("../engine/exploration.js");
const { fixture } = require("./darkness-kit.js");

const app = path.join(__dirname, ".."), read = f => fs.readFileSync(path.join(app, f), "utf8").replace(/\r/g, "");
const server = read("server.js"), client = read("client/app.js");
const between = (text, from, to) => { const i = text.indexOf(from), j = text.indexOf(to, i); assert.ok(i >= 0 && j > i, "marker: " + from); return text.slice(i, j); };
// the script the server sends for /engine/exploration.js, made by the server's own function
const browserExploration = () => vm.runInNewContext(between(server, "let explorationScript = null;", "// ---------- what each screen may see") + "\nexplorationForBrowser()", { fs, path, __dirname: app, Buffer }).toString("utf8");

const HALL = "/content/hall.png", GRID = { squaresAcross: 20, width: 1000, height: 1000 };
const squares = [0, 1, 2, 21, 150, 399];
const SIGHT = { map: HALL, ambient: "bright", see: [[{ x: 0, y: 0 }, { x: 0.5, y: 0 }, { x: 0.5, y: 1 }, { x: 0, y: 1 }]] };

// A stand-in element: children in order, the few properties the overlay and renderTokens touch, and for a canvas a context
// that writes down every call. It has no gradient, shadow, filter or image call: using one would fail the test.
class El {
  constructor(tag) { this.tag = tag; this.children = []; this.style = {}; this.attrs = {}; this.hidden = false; this.parentNode = null; this.ops = []; this._w = 300; this._h = 150; }
  get firstChild() { return this.children[0] || null; }
  removeChild(c) { this.children = this.children.filter(x => x !== c); c.parentNode = null; return c; }
  insertBefore(c, ref) { if (c.parentNode) c.parentNode.removeChild(c); const i = ref ? this.children.indexOf(ref) : this.children.length; this.children.splice(i < 0 ? this.children.length : i, 0, c); c.parentNode = this; return c; }
  appendChild(c) { return this.insertBefore(c, null); }
  append(...list) { for (const c of list) this.appendChild(c); }
  set innerHTML(v) { for (const c of this.children) c.parentNode = null; this.children = []; }
  get innerHTML() { return ""; }
  setAttribute(k, v) { this.attrs[k] = String(v); }
  set id(v) { this.attrs.id = v; } get id() { return this.attrs.id; }
  set width(v) { this._w = v; this.ops = []; } get width() { return this._w; }
  set height(v) { this._h = v; this.ops = []; } get height() { return this._h; }
  getContext(kind) {
    assert.equal(kind, "2d");
    const ops = () => this.ops, ctx = { set fillStyle(v) { ops().push(["fillStyle", v]); } };
    for (const name of ["save", "restore", "beginPath", "rect", "moveTo", "lineTo", "closePath", "clip", "fillRect", "clearRect", "setTransform"]) ctx[name] = (...args) => { ops().push([name, ...args]); };
    return ctx;
  }
}

// A page with the map of one room, the real renderTokens of app.js and the real overlay. draw: a stand-in for
// DarknessDraw.draw that writes down what it was given; without it the real darkness-draw.js is loaded.
function page({ dm = false, width = 1000, height = 1000, calibration, spy = true, state = {} } = {}) {
  const box = new El("div"), calls = [];
  const ctx = vm.createContext({
    assert, atob, btoa, console: { error() {} },
    document: { createElement: tag => new El(tag) },
    $: sel => sel === "#tokens" ? box : new El("div"),
    isDM: () => dm, viewMap: () => ctx.shown, shown: HALL,
    catalog: { maps: [{ url: HALL, name: "Hall", cols: 20, width, height, ...(calibration ? { calibration } : {}) }] },
    state: { map: HALL, sheets: [], grid: {}, init: {}, tokens: [{ id: "t1", map: HALL, name: "Hero A", x: 0.2, y: 0.5, size: 1, url: "/letter/A-1.svg" }, { id: "t2", map: HALL, name: "Ghoul", x: 0.3, y: 0.5, size: 1, url: "" }], ...state },
    mapSize: () => ({ w: width, h: height }), cols: () => 20, cell: () => width / 20,
    drawGrid() {}, renderTokCard() {}, tokenBadges: () => [], dragToken() {}, tokenMenu() {}, openSheet() {}, canMove: () => true,
    HeroCues: { isDown: () => false }, sel: null,
  });
  vm.runInContext("const W = () => mapSize().w, Hh = () => mapSize().h;", ctx);
  for (const f of ["engine/vision.js", "engine/map-grid.js"]) vm.runInContext(read(f), ctx);
  vm.runInContext(browserExploration(), ctx);
  if (spy) { ctx.record = a => calls.push(a); vm.runInContext("var DarknessDraw = { draw(ctx, a) { record(a); if (state.failDraw) throw new Error('no'); } };", ctx); }
  else vm.runInContext(read("client/darkness-draw.js"), ctx);
  vm.runInContext(read("client/darkness-overlay.js"), ctx);
  vm.runInContext(between(client, "function renderTokens() {", "const ownToken ="), ctx);
  const plain = v => JSON.parse(JSON.stringify(v));
  return { ctx, box, calls, plain, render: () => vm.runInContext("renderTokens()", ctx), canvas: () => box.children.find(c => c.tag === "canvas"),
    set: patch => vm.runInContext("Object.assign(state, " + JSON.stringify(patch) + ")", ctx), clear: key => vm.runInContext("delete state." + key, ctx) };
}
const encoded = (grid, list) => Exploration.encode(Exploration.add(Exploration.empty(grid), list));

test("a player's screen draws its sight and its decoded explored squares on a canvas that sits before the tokens", () => {
  const p = page({ state: { sight: SIGHT, explored: encoded(GRID, squares) } });
  p.render();
  assert.equal(p.calls.length, 1);
  const a = p.plain(p.calls[0]);
  assert.deepEqual(a.shape, SIGHT);
  assert.deepEqual([a.width, a.height], [1000, 1000], "in picture pixels");
  assert.deepEqual(a.explored.exploredNotVisible, squares, "the decoded set");
  assert.deepEqual(a.grid, GRID);
  assert.deepEqual(Object.keys(a).sort(), ["explored", "grid", "height", "shape", "width"], "no style of its own: the fills are darkness-draw.js's");
  // where it sits: the first thing in #tokens, every token after it
  assert.deepEqual(p.box.children.map(c => c.tag), ["canvas", "div", "div"]);
  const canvas = p.canvas();
  assert.equal(canvas.id, "darkness");
  assert.equal(canvas.hidden, false);
  assert.deepEqual([canvas.width, canvas.height], [1000, 1000]);
  assert.deepEqual(canvas.ops[0], ["setTransform", 1, 0, 0, 1, 0, 0]);
  assert.deepEqual(canvas.ops[1], ["clearRect", 0, 0, 1000, 1000]);
  // the same view drawn again (a token was selected): the canvas is put back first, nothing is drawn anew
  p.render();
  assert.equal(p.calls.length, 1);
  assert.deepEqual(p.box.children.map(c => c.tag), ["canvas", "div", "div"]);
  assert.equal(p.canvas(), canvas);
  // a new view is drawn
  p.set({ sight: { ...SIGHT, see: [] } });
  p.render();
  assert.equal(p.calls.length, 2);
  assert.deepEqual(p.plain(p.calls[1].shape.see), []);
  p.set({ explored: encoded(GRID, [...squares, 5]) });
  p.render();
  assert.deepEqual(p.plain(p.calls[2].explored.exploredNotVisible), [0, 1, 2, 5, 21, 150, 399]);
});

test("a room with an aligned grid is decoded with that grid", () => {
  const calibration = { squareSizePx: 40, offsetXPx: 10, offsetYPx: 0 }, grid = { width: 1000, height: 1000, ...calibration };
  const p = page({ calibration, state: { sight: SIGHT, explored: encoded(grid, [3, 30]) } });
  p.render();
  assert.deepEqual(p.plain(p.calls[0].grid), grid);
  assert.deepEqual(p.plain(p.calls[0].explored.exploredNotVisible), [3, 30]);
});

test("the DM's screen never draws it", () => {
  const p = page({ dm: true, state: { sight: SIGHT, explored: encoded(GRID, squares) } });
  p.render(); p.render();
  assert.equal(p.calls.length, 0);
  assert.deepEqual(p.box.children.map(c => c.tag), ["div", "div"], "tokens only, no canvas");
});

test("without sight the canvas is emptied and taken away; sight for another room is not drawn over this one", () => {
  const p = page({ state: { sight: SIGHT, explored: encoded(GRID, squares) } });
  p.render();
  const canvas = p.canvas();
  p.clear("sight"); p.clear("explored");
  p.render();
  assert.equal(p.calls.length, 1);
  assert.deepEqual(p.box.children.map(c => c.tag), ["div", "div"]);
  assert.deepEqual([canvas.hidden, canvas.width, canvas.height, canvas.parentNode], [true, 0, 0, null]);
  // sight comes back: drawn again, on the same canvas
  p.set({ sight: SIGHT });
  p.render();
  assert.equal(p.calls.length, 2);
  assert.equal(p.calls[1].explored, undefined);
  assert.equal(p.canvas(), canvas);
  assert.deepEqual([canvas.hidden, canvas.width], [false, 1000]);
  p.set({ sight: { ...SIGHT, map: "/content/other.png" } });
  p.render();
  assert.equal(p.calls.length, 2);
  assert.equal(p.canvas(), undefined);
});

test("a 12000-pixel picture gets a canvas of 4096 on its long side, drawn at that scale", () => {
  const p = page({ width: 12000, height: 9000, state: { sight: SIGHT } });
  p.render();
  const canvas = p.canvas();
  assert.deepEqual([canvas.width, canvas.height], [4096, 3072]);
  assert.deepEqual(canvas.ops[0], ["setTransform", 4096 / 12000, 0, 0, 3072 / 9000, 0, 0]);
  assert.deepEqual([p.calls[0].width, p.calls[0].height], [12000, 9000], "still drawn in picture pixels");
  assert.equal(vm.runInContext("DarknessOverlay.MAX_SIDE", p.ctx), 4096);
  const tall = page({ width: 3000, height: 9000, state: { sight: SIGHT } });
  tall.render();
  assert.deepEqual([tall.canvas().width, tall.canvas().height], [1365, 4096]);
});

test("explored squares that cannot be read are left out: all that is not seen is dark; a failed drawing covers the room", () => {
  const other = { squaresAcross: 25, width: 1000, height: 1000 };
  for (const explored of [encoded(other, [1]), "E1:20:20:nonsense", 7, null]) {
    const p = page({ state: { sight: SIGHT, explored } });
    p.render();
    assert.equal(p.calls.length, 1);
    assert.equal(p.calls[0].explored, undefined, String(explored));
  }
  const p = page({ state: { sight: SIGHT, failDraw: true } });
  p.render();
  assert.deepEqual(p.canvas().ops.slice(-2), [["fillStyle", "#111318"], ["fillRect", 0, 0, 1000, 1000]]);
});

test("squares the DM hid by hand come in the sight and are handed on; if they cannot be read the room is covered", () => {
  const p = page({ state: { sight: { ...SIGHT, hide: encoded(GRID, [5, 6]) } } });
  p.render();
  assert.deepEqual(p.plain(p.calls[0].hidden), [5, 6]);
  assert.deepEqual(p.plain(p.calls[0].grid), GRID, "the grid comes along without explored squares too");
  p.set({ explored: encoded(GRID, squares) });
  p.render();
  assert.deepEqual([p.plain(p.calls[1].hidden), p.plain(p.calls[1].explored.exploredNotVisible)], [[5, 6], squares]);
  for (const hide of [encoded({ squaresAcross: 25, width: 1000, height: 1000 }, [1]), "E1:20:20:nonsense", 7, null]) {
    const q = page({ state: { sight: { ...SIGHT, hide }, explored: encoded(GRID, squares) } });
    q.render();
    assert.equal(q.calls.length, 0, String(hide));
    assert.deepEqual(q.canvas().ops.slice(-2), [["fillStyle", "#111318"], ["fillRect", 0, 0, 1000, 1000]]);
  }
});

test("with the real darkness-draw.js: flat fills only, clipped to what is not seen", () => {
  const p = page({ spy: false, state: { sight: SIGHT, explored: encoded(GRID, squares) } });
  p.render();
  const ops = p.canvas().ops, names = new Set(ops.map(o => o[0]));
  assert.deepEqual([...names].sort(), ["beginPath", "clearRect", "clip", "closePath", "fillRect", "fillStyle", "lineTo", "moveTo", "rect", "restore", "save", "setTransform"]);
  assert.deepEqual([...new Set(ops.filter(o => o[0] === "fillStyle").map(o => o[1]))], ["#111318", "rgba(17,19,24,0.55)"], "dark, and the lighter shade over explored squares");
  assert.equal(ops.filter(o => o[0] === "save").length, ops.filter(o => o[0] === "restore").length);
  // a dark room's shape (line of sight cut with lit areas) is drawn too
  const lit = [{ x: 0.1, y: 0.1 }, { x: 0.3, y: 0.1 }, { x: 0.3, y: 0.3 }];
  const dark = page({ spy: false, state: { sight: { map: HALL, ambient: "dark", see: [{ los: SIGHT.see[0], lit: [lit] }] } } });
  dark.render();
  assert.ok(dark.canvas().ops.some(o => o[0] === "fillRect"));
});

test("the script for /engine/exploration.js works in a page: no require, no module, no Buffer", () => {
  const ctx = vm.createContext({ atob, btoa });
  vm.runInContext(read("engine/vision.js"), ctx);
  vm.runInContext(browserExploration(), ctx);
  assert.deepEqual(vm.runInContext("[typeof require, typeof module, typeof Buffer, typeof Vision, typeof Exploration].join()", ctx).split(","), ["undefined", "undefined", "undefined", "object", "object"]);
  assert.deepEqual(vm.runInContext("Object.keys(Exploration).join()", ctx), Object.keys(Exploration).join());
  const put = (name, value) => vm.runInContext("var " + name + " = " + JSON.stringify(value), ctx); // made in the page, as a page's own objects are
  put("GRID", GRID);
  for (const grid of [GRID, { squaresAcross: 120, width: 1200, height: 1200 }, { width: 1000, height: 700, squareSizePx: 32.5, offsetXPx: 12.5, offsetYPx: 8.25 }]) {
    const all = Exploration.empty(grid).cols * Exploration.empty(grid).rows, list = [0, 7, 8, all - 1, Math.floor(all / 2)];
    const text = encoded(grid, list);
    put("text", text); put("grid", grid); put("list", list);
    assert.equal(vm.runInContext("Exploration.encode(Exploration.decode(text, grid))", ctx), text);
    assert.equal(vm.runInContext("Exploration.encode(Exploration.add(Exploration.empty(grid), list))", ctx), text, "and it writes the same text");
    assert.deepEqual(vm.runInContext("Exploration.fogFor({ explored: Exploration.decode(text, grid), visibleNow: [], grid }).exploredNotVisible.join()", ctx).split(",").map(Number), [...list].sort((a, b) => a - b));
  }
  put("text", encoded(GRID, squares));
  for (const bad of ["text.slice(0, -4)", "text.slice(0, -2) + '!!'", "text + 'AAAA'", "text.replace('E1:', 'E2:')", "7"])
    assert.throws(() => vm.runInContext("Exploration.decode(" + bad + ", GRID)", ctx), undefined, bad);
});

test("the page loads the pieces in order, the server sends the script, and the Map tab has the new wording and button", async t => {
  const html = read("client/index.html"), at = s => { const i = html.indexOf(s); assert.ok(i > 0, s); return i; };
  const order = ['<script src="/engine/map-grid.js">', '<script src="app.js">', '<script src="/engine/vision.js">', '<script src="/engine/exploration.js">', '<script src="darkness-draw.js">', '<script src="darkness-overlay.js">'].map(at);
  assert.deepEqual(order, [...order].sort((a, b) => a - b));
  assert.match(html, /<input type="checkbox" id="mapVisionToggle" disabled> Switch vision on for this map<\/label>/);
  assert.match(html, /<button id="mapForgetExplored" class="mini">Forget what heroes explored here<\/button>/);
  for (const f of ["client/index.html", "client/map-configuration.js"]) assert.equal(read(f).includes("not active in play yet"), false, f);
  assert.match(html, /<div id="board"><img id="map" alt="map"><div id="tokens"><\/div><\/div>/, "the canvas goes into #tokens, over the picture");
  assert.match(read("client/style.css"), /#darkness \{ position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none; \}/);
  for (const f of ["client/darkness-overlay.js", "client/darkness-draw.js"]) assert.equal(/Gradient|shadow|filter|drawImage|requestAnimationFrame|setInterval|animation/i.test(read(f)), false, f + ": flat fills only");
  const f = await fixture(t, { configuration: null });
  const r = await fetch(f.base + "/engine/exploration.js");
  assert.equal(r.status, 200);
  assert.match(r.headers.get("content-type"), /^text\/javascript/);
  assert.equal(await r.text(), browserExploration());
  for (const p of ["/darkness-draw.js", "/darkness-overlay.js", "/engine/vision.js"]) assert.equal((await fetch(f.base + p)).status, 200, p);
  assert.equal((await fetch(f.base + "/engine/exploration-store.js")).status, 404, "the store itself is not sent");
  assert.equal((await fetch(f.base + "/engine/sight-shape.js")).status, 404);
});

test("the DM's button asks first and sends the action for the map being shown", () => {
  const source = read("client/map-configuration.js"), block = source.slice(source.indexOf('if ($("#mapForgetExplored"))'));
  const run = ({ dm = true, yes = true, url = HALL } = {}) => {
    const button = {}, sent = [], asked = [];
    vm.runInNewContext(block, { $: () => button, isDM: () => dm, viewMap: () => url, confirm: q => { asked.push(q); return yes; }, sendTold: a => sent.push(JSON.parse(JSON.stringify(a))) });
    button.onclick();
    return { sent, asked };
  };
  assert.deepEqual(run().sent, [{ type: "forgetExploration", map: HALL }]);
  assert.equal(run().asked.length, 1);
  assert.deepEqual(run({ yes: false }).sent, []);
  assert.deepEqual([run({ dm: false }).sent, run({ dm: false }).asked], [[], []]);
  assert.deepEqual(run({ url: null }).sent, []);
});
