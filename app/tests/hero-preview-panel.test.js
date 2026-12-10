// Run from repository root: node --test app/tests/hero-preview-panel.test.js
// "See the map as" on the DM's Map tab (client/hero-preview-panel.js) in a stand-in page: no browser, so nothing here looks
// at pixels. The stand-in server answers with the real engine/hero-preview.js; the page has the real renderTokens of app.js,
// the real darkness-overlay.js and a DarknessDraw that writes down what it is given.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const HeroPreview = require("../engine/hero-preview.js");
const Exploration = require("../engine/exploration.js");
const Store = require("../engine/exploration-store.js");
const UI = require("../client/hero-preview-panel.js");

const app = path.join(__dirname, ".."), read = f => fs.readFileSync(path.join(app, f), "utf8").replace(/\r/g, "");
const server = read("server.js"), client = read("client/app.js");
const between = (text, from, to) => { const i = text.indexOf(from), j = text.indexOf(to, i); assert.ok(i >= 0 && j > i, "marker: " + from); return text.slice(i, j); };
const browserExploration = () => vm.runInNewContext(between(server, "let explorationScript = null;", "// ---------- what each screen may see") + "\nexplorationForBrowser()", { fs, path, __dirname: app, Buffer }).toString("utf8");
const plain = v => JSON.parse(JSON.stringify(v));

const HALL = "/content/hall.png", OTHER = "/content/other.png", GRID = { squaresAcross: 20, width: 1000, height: 1000 };
const wall = { a: { x: 0.5, y: 0 }, b: { x: 0.5, y: 1 } };
const tok = (id, name, x, y, extra = {}) => ({ id, name, x, y, map: HALL, size: 1, url: "", ...extra });
// Hero 1 and a ghoul left of the wall, Hero 2 and a ghoul right of it, a hero in another room and an NPC of the DM's
function world() {
  let store = Store.record(Store.create(), { map: HALL, heroId: "hero-1", grid: GRID, squares: [0, 1, 21] });
  store = Store.record(store, { map: HALL, heroId: "hero-2", grid: GRID, squares: [19, 39] });
  return {
    enabled: true, store, config: { ambient: "bright", walls: [wall], doors: [], windows: [], lights: [] },
    sheets: [{ id: "hero-1", name: "Hero 1" }, { id: "hero-2", name: "Hero 2" }, { id: "hero-3", name: "Hero 3" }, { id: "npc-1", name: "Guide", role: "npc" }],
    tokens: [tok("t1", "Hero 1", 0.25, 0.5, { sheetId: "hero-1" }), tok("t2", "Hero 2", 0.75, 0.5, { sheetId: "hero-2" }), tok("g1", "Ghoul Left", 0.2, 0.3), tok("g2", "Ghoul Right", 0.8, 0.3),
      tok("t3", "Hero 3", 0.5, 0.5, { sheetId: "hero-3", map: OTHER }), tok("n1", "Guide", 0.3, 0.7, { sheetId: "npc-1" })],
  };
}
// The stand-in server: what the real one answers, from the same module. held: answers wait until released (for ordering).
function standIn(w) {
  const s = { requests: [], held: null, fail: null };
  const answer = url => {
    const q = new URL(url, "http://x").searchParams, map = q.get("map"), heroId = q.get("hero") || "";
    const heroes = w.sheets.filter(h => !h.role).map(h => ({ heroId: h.id, name: h.name, darkvisionFeet: 0, companionIds: [] }));
    const r = HeroPreview.preview({ config: w.config, grid: GRID, tokens: w.tokens, heroes, heroId, enabled: w.enabled, store: w.store, map });
    return { ...r, explored: r.ok ? Exploration.encode(r.explored) : null, map, choices: HeroPreview.choices({ tokens: w.tokens, heroes, map }) };
  };
  s.fetch = (url, o = {}) => {
    s.requests.push({ url, headers: o.headers, method: o.method || "GET" });
    const made = s.fail ? { ok: false, text: async () => s.fail, json: async () => { throw new Error("no"); } } : (v => ({ ok: true, text: async () => JSON.stringify(v), json: async () => plain(v) }))(answer(url));
    if (!s.held) return Promise.resolve(made);
    return new Promise(resolve => s.held.push(() => resolve(made)));
  };
  return s;
}
const settle = async () => { for (let i = 0; i < 6; i++) await new Promise(r => setImmediate(r)); };

// A stand-in element (as in darkness-overlay.test.js): children in order and a canvas context that writes down every call.
class El {
  constructor(tag) { this.tag = tag; this.tagName = String(tag).toUpperCase(); this.children = []; this.style = {}; this.attrs = {}; this.hidden = false; this.disabled = false; this.value = ""; this.textContent = ""; this.className = ""; this.parentNode = null; this.ops = []; this._w = 300; this._h = 150; this.focused = 0; }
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
  focus() { this.focused++; }
  getContext() { const ops = () => this.ops, ctx = { set fillStyle(v) { ops().push(["fillStyle", v]); } }; for (const name of ["save", "restore", "beginPath", "rect", "moveTo", "lineTo", "closePath", "clip", "fillRect", "clearRect", "setTransform"]) ctx[name] = (...args) => { ops().push([name, ...args]); }; return ctx; }
}

// The page: the scripts of index.html that the preview touches, in its order.
function page(w, srv, { role = "dm", state = {} } = {}) {
  const elements = { "#tokens": new El("div"), "#heroPreviewPick": new El("select") }, timers = [], calls = [], keys = [];
  const $ = k => elements[k] || (elements[k] = new El("div"));
  $("#sheet").hidden = true;
  const ctx = vm.createContext({
    assert, atob, btoa, console: { error() {} }, $,
    document: { createElement: tag => new El(tag), addEventListener(type, fn) { if (type === "keydown") keys.push(fn); } },
    me: { role, name: role === "dm" ? "Test DM" : "Player One" }, connection: "test-connection", isDM: () => ctx.me.role === "dm", viewMap: () => ctx.shown, shown: HALL,
    catalog: { maps: [{ url: HALL, name: "Hall", cols: 20, width: 1000, height: 1000 }, { url: OTHER, name: "Other", cols: 20, width: 1000, height: 1000 }] },
    state: { map: HALL, sheets: w.sheets, grid: {}, init: {}, tokens: w.tokens, ...state },
    mapSize: () => ({ w: 1000, h: 1000 }), cols: () => 20, cell: () => 50, fetch: srv.fetch, setTimeout: (fn, ms) => { timers.push({ fn, ms }); return timers.length; },
    drawGrid() {}, renderTokCard() {}, tokenBadges: () => [], dragToken() {}, tokenMenu() {}, openSheet() {}, canMove: () => true, HeroCues: { isDown: () => false }, sel: null,
    record: a => calls.push(a),
  });
  vm.runInContext("const W = () => mapSize().w, Hh = () => mapSize().h;", ctx);
  for (const f of ["engine/vision.js", "engine/map-grid.js"]) vm.runInContext(read(f), ctx);
  vm.runInContext(browserExploration(), ctx);
  vm.runInContext("var DarknessDraw = { draw(ctx, a) { record(a); } };", ctx);
  vm.runInContext(read("client/darkness-overlay.js"), ctx);
  vm.runInContext(between(client, "function renderTokens() {", "const ownToken ="), ctx);
  vm.runInContext(read("client/hero-preview-panel.js"), ctx, { filename: "hero-preview-panel.js" });
  const p = { ctx, $, calls, timers, keys, panel: ctx.HeroPreviewPanel, pick: $("#heroPreviewPick"), status: $("#heroPreviewStatus"), banner: $("#heroPreviewBanner"), text: $("#heroPreviewText"), back: $("#heroPreviewBack"), box: $("#tokens") };
  // what refreshMapConfiguration does for every screen each time the map is drawn
  p.shown = force => { if (p.panel) p.panel.roomShown(ctx.shown, force); vm.runInContext("renderTokens()", ctx); };
  p.tick = async () => { for (const k of timers.splice(0)) k.fn(); await settle(); };
  p.open = async () => { p.shown(); await p.tick(); };
  p.choose = async id => { p.pick.value = id; p.pick.onchange(); await settle(); };
  p.options = () => p.pick.children.map(o => [o.value, o.textContent]);
  p.tokens = () => p.box.children.filter(c => c.tag === "div");
  p.unseen = () => p.tokens().filter(c => / unseen\b/.test(c.className)).map(c => c.children[1].textContent);
  p.canvas = () => p.box.children.find(c => c.tag === "canvas");
  p.key = k => { for (const fn of keys) fn({ key: k, preventDefault() {} }); };
  return p;
}

test("the list holds the DM's own view and only the heroes with a token in the room shown", async () => {
  const w = world(), srv = standIn(w), p = page(w, srv);
  assert.deepEqual(p.options(), [["", "Everyone (DM view)"]], "before the server answered");
  await p.open();
  assert.deepEqual(p.timers.length + srv.requests.length, 1);
  assert.deepEqual(plain(srv.requests[0]), { url: "/api/hero-preview?map=" + encodeURIComponent(HALL), headers: { "X-Role": "dm", "X-Name": "Test DM", "X-Connection": "test-connection" }, method: "GET" });
  assert.deepEqual(p.options(), [["", "Everyone (DM view)"], ["hero-1", "Hero 1"], ["hero-2", "Hero 2"]], "not the hero in the other room, not the NPC");
  assert.equal(p.pick.value, ""); assert.equal(p.pick.disabled, false);
  assert.equal(p.banner.hidden, true); assert.equal(p.calls.length, 0); assert.equal(p.canvas(), undefined);
  assert.deepEqual(p.unseen(), []);
  // drawn again with nobody new in the room: the list is not asked for again
  p.shown(); p.shown();
  assert.equal(p.timers.length, 0);
  // a hero's token is hidden, another walks in: asked once more, a moment later, however often the map is drawn meanwhile
  w.tokens.find(k => k.id === "t2").hidden = true; w.tokens.find(k => k.id === "t3").map = HALL;
  p.shown(); p.shown(); p.shown();
  assert.equal(p.timers.length, 1); assert.equal(p.timers[0].ms, 150); assert.equal(srv.requests.length, 1);
  await p.tick();
  assert.equal(srv.requests.length, 2);
  assert.deepEqual(p.options(), [["", "Everyone (DM view)"], ["hero-1", "Hero 1"], ["hero-3", "Hero 3"]]);
});

test("choosing a hero draws that hero's darkness on the DM's map and dims, never removes, what it cannot see", async () => {
  const w = world(), srv = standIn(w), p = page(w, srv);
  await p.open();
  const all = p.tokens().length;
  assert.equal(all, 5);
  await p.choose("hero-1");
  assert.equal(srv.requests.at(-1).url, "/api/hero-preview?map=" + encodeURIComponent(HALL) + "&hero=hero-1");
  const expected = HeroPreview.preview({ config: w.config, grid: GRID, tokens: w.tokens, heroes: [{ heroId: "hero-1", name: "Hero 1" }], heroId: "hero-1", enabled: true, store: w.store, map: HALL });
  assert.equal(p.calls.length, 1, "drawn through DarknessDraw, once");
  const a = plain(p.calls[0]);
  assert.deepEqual(a.shape, { map: HALL, ...expected.sight }, "the shape the server returned");
  assert.deepEqual(a.explored.exploredNotVisible, [0, 1, 21], "and that hero's explored squares");
  assert.deepEqual([a.width, a.height, a.grid], [1000, 1000, GRID]);
  assert.deepEqual(p.box.children.map(c => c.tag), ["canvas", "div", "div", "div", "div", "div"], "the players' canvas, under every token");
  assert.equal(p.canvas().id, "darkness");
  // every token is still there, and can still be pressed; the ones the hero cannot see carry the dimming class
  assert.equal(p.tokens().length, all);
  assert.deepEqual(p.unseen(), ["Hero 2", "Ghoul Right"]);
  for (const el of p.tokens()) assert.equal(typeof el.onpointerdown, "function");
  assert.match(read("client/style.css"), /\n\.token\.unseen \{ opacity: \.35; \}\n/);
  assert.equal(p.pick.value, "hero-1");
  // the bar on the map
  assert.equal(p.banner.hidden, false);
  assert.equal(p.text.textContent, "Preview: what Hero 1 sees. Players are not affected.");
  assert.equal(p.status.textContent, "");
  // the other hero: the other half
  await p.choose("hero-2");
  assert.deepEqual(p.unseen(), ["Hero 1", "Ghoul Left", "Guide"]);
  assert.equal(p.text.textContent, "Preview: what Hero 2 sees. Players are not affected.");
  assert.deepEqual(plain(p.calls.at(-1)).explored.exploredNotVisible, [19, 39]);
  assert.ok(Math.min(...plain(p.calls.at(-1)).shape.see[0].map(q => q.x)) >= 0.5);
  // every request was a read, and the stand-in world is as it was
  assert.deepEqual([...new Set(srv.requests.map(r => r.method))], ["GET"]);
  assert.deepEqual(plain(w.tokens), plain(world().tokens));
});

test("Back to DM view, Escape and the list's first entry all leave the preview", async () => {
  const w = world(), srv = standIn(w), p = page(w, srv);
  await p.open();
  for (const leave of [() => p.back.onclick(), () => p.key("Escape"), () => p.choose("")]) {
    await p.choose("hero-1");
    assert.equal(p.banner.hidden, false); assert.ok(p.canvas()); assert.equal(p.unseen().length, 2);
    const asked = srv.requests.length;
    await leave();
    assert.equal(p.banner.hidden, true); assert.equal(p.text.textContent, "");
    assert.equal(p.canvas(), undefined, "the darkness is gone");
    assert.deepEqual(p.unseen(), []); assert.equal(p.tokens().length, 5);
    assert.equal(p.pick.value, ""); assert.equal(p.panel.heroId, "");
    assert.equal(srv.requests.length, asked, "leaving asks the server nothing");
  }
  assert.equal(p.pick.focused, 1, "after Back the keyboard is on the list again");
  // Escape with nothing previewed, or with a character sheet open, does nothing here
  p.key("Escape");
  await p.choose("hero-1");
  p.$("#sheet").hidden = false; p.key("Escape");
  assert.equal(p.panel.heroId, "hero-1");
  p.key("a");
  assert.equal(p.panel.heroId, "hero-1");
});

test("the preview follows the game: asked again a moment after a change, and an older answer never replaces a newer one", async () => {
  const w = world(), srv = standIn(w), p = page(w, srv);
  await p.open(); await p.choose("hero-1");
  const asked = srv.requests.length;
  // a token moves (a state update draws the map), then a door or the setup changes (forced): one request for both
  w.tokens.find(k => k.id === "g2").x = 0.3;
  p.shown(); p.shown(true); p.shown();
  assert.equal(srv.requests.length, asked, "not at once");
  assert.equal(p.timers.length, 1);
  await p.tick();
  assert.equal(srv.requests.length, asked + 1);
  assert.deepEqual(p.unseen(), ["Hero 2"], "the ghoul that walked round the wall is seen now");
  // with a hero chosen every update asks again, also one that moved nobody
  p.shown(); await p.tick();
  assert.equal(srv.requests.length, asked + 2);
  // vision is switched off: the reason, and nothing drawn
  w.enabled = false; p.shown(true); await p.tick();
  assert.equal(p.status.textContent, "Vision is off for this room.");
  assert.equal(p.canvas(), undefined); assert.deepEqual(p.unseen(), []); assert.equal(p.banner.hidden, true);
  assert.equal(p.pick.value, "hero-1", "the hero stays chosen: switched on again, the preview is back");
  w.enabled = true; p.shown(true); await p.tick();
  assert.equal(p.status.textContent, ""); assert.equal(p.banner.hidden, false); assert.deepEqual(p.unseen(), ["Hero 2"]);
  // two answers on their way: the first asked arrives last and is dropped
  srv.held = [];
  w.tokens.find(k => k.id === "g2").x = 0.8; p.shown(); await p.tick(); // asked while the ghoul is back on the right
  w.tokens.find(k => k.id === "g2").x = 0.3; p.shown(); await p.tick(); // asked again: it is on the left
  assert.equal(srv.held.length, 2);
  const draws = p.calls.length;
  srv.held[1](); await settle();
  assert.deepEqual(p.unseen(), ["Hero 2"]);
  srv.held[0](); await settle();
  assert.deepEqual(p.unseen(), ["Hero 2"], "the older answer (ghoul unseen) did not come back");
  assert.equal(p.calls.length, draws, "the same view is not drawn anew");
  // an answer for a hero that is no longer the one chosen is dropped too
  srv.held = [];
  p.choose("hero-2"); p.choose("hero-1"); await settle();
  assert.equal(srv.held.length, 2);
  srv.held[1](); await settle(); srv.held[0](); await settle();
  assert.equal(p.text.textContent, "Preview: what Hero 1 sees. Players are not affected.");
  assert.deepEqual(p.unseen(), ["Hero 2"]);
  // and one that arrives after the DM went back
  srv.held = [];
  p.shown(); await p.tick(); p.back.onclick();
  srv.held[0](); await settle();
  assert.equal(p.banner.hidden, true); assert.equal(p.canvas(), undefined);
});

test("an answer that is not ok shows its reason in the panel and draws nothing", async () => {
  for (const [change, reason] of [[w => { w.enabled = false; }, "Vision is off for this room."], [w => { w.config = null; }, "This room has no vision setup."],
    [w => { w.config = { ambient: "bright", walls: [{ a: { x: 2, y: 0 }, b: { x: 0.5, y: 1 } }], doors: [], windows: [], lights: [] }; }, "This room's vision could not be previewed. Check its setup and grid."]]) {
    const w = world(), srv = standIn(w), p = page(w, srv);
    change(w);
    await p.open(); await p.choose("hero-1");
    assert.equal(p.status.textContent, reason);
    assert.equal(p.calls.length, 0); assert.equal(p.canvas(), undefined);
    assert.deepEqual(p.unseen(), []); assert.equal(p.tokens().length, 5);
    assert.equal(p.banner.hidden, true, "no bar: nothing is being previewed");
  }
  // the server cannot be reached or refuses: said in the panel, and what was drawn is taken away
  const w = world(), srv = standIn(w), p = page(w, srv);
  await p.open(); await p.choose("hero-1");
  assert.ok(p.canvas());
  srv.fail = "DM connection required"; p.shown(true); await p.tick();
  assert.equal(p.status.textContent, "The preview could not be read. DM connection required");
  assert.equal(p.canvas(), undefined); assert.deepEqual(p.unseen(), []);
});

test("another room, the wall editor and the hero's token leaving the room each end the preview", async () => {
  const w = world(), srv = standIn(w), p = page(w, srv);
  await p.open(); await p.choose("hero-1");
  // the DM looks at another room
  p.ctx.shown = OTHER; p.shown();
  assert.equal(p.panel.heroId, ""); assert.equal(p.banner.hidden, true); assert.equal(p.canvas(), undefined);
  assert.deepEqual(p.options(), [["", "Everyone (DM view)"]], "the old room's heroes are not offered for the new one");
  await p.tick();
  assert.deepEqual(p.options(), [["", "Everyone (DM view)"], ["hero-3", "Hero 3"]]);
  p.ctx.shown = HALL; await p.open();
  assert.equal(p.panel.heroId, "", "coming back does not bring the preview back");
  // the wall editor opens (map-editor.js tells the panel)
  await p.choose("hero-2");
  assert.equal(p.banner.hidden, false);
  p.panel.editing(true);
  assert.equal(p.panel.heroId, ""); assert.equal(p.banner.hidden, true); assert.equal(p.canvas(), undefined); assert.deepEqual(p.unseen(), []);
  assert.equal(p.pick.disabled, true);
  assert.equal(p.status.textContent, "Close the wall editor to look at the map as a hero.");
  const asked = srv.requests.length;
  await p.choose("hero-2");
  assert.equal(p.panel.heroId, "", "not while editing"); assert.equal(srv.requests.length, asked);
  p.panel.editing(false);
  assert.equal(p.pick.disabled, false); assert.equal(p.status.textContent, "");
  assert.match(read("client/map-editor.js"), /opened\(on\)\{[^}]*\n\s*\$\("#board"\)\.classList\.toggle\("map-editing",on\);\n\s*if\(typeof HeroPreviewPanel==="object"\)HeroPreviewPanel\.editing\(on\);/, "the editor's page tells the panel when it opens and closes");
  // the hero's token leaves the room
  await p.choose("hero-2");
  w.tokens.find(k => k.id === "t2").map = OTHER;
  p.shown(); await p.tick();
  assert.equal(p.panel.heroId, ""); assert.equal(p.banner.hidden, true); assert.equal(p.canvas(), undefined); assert.deepEqual(p.unseen(), []);
  assert.equal(p.status.textContent, "Hero 2 is no longer in this room. You are back in the DM view.");
  assert.deepEqual(p.options(), [["", "Everyone (DM view)"], ["hero-1", "Hero 1"]]);
  // a hero that is not in the list cannot be chosen
  await p.choose("hero-3");
  assert.equal(p.panel.heroId, "");
});

test("a player's page never asks for a preview, and its own darkness is what the server sent it", async () => {
  const sight = { map: HALL, ambient: "bright", see: [[{ x: 0, y: 0 }, { x: 0.5, y: 0 }, { x: 0.5, y: 1 }, { x: 0, y: 1 }]] };
  const w = world(), srv = standIn(w), p = page(w, srv, { role: "player", state: { sight } });
  await p.open();
  p.shown(true); await p.tick();
  await p.choose("hero-1");
  p.back.onclick(); p.key("Escape"); p.panel.editing(true); p.panel.editing(false);
  p.ctx.shown = OTHER; p.shown(); await p.tick(); p.ctx.shown = HALL; p.shown(true); await p.tick();
  assert.equal(srv.requests.length, 0);
  assert.equal(p.timers.length, 0);
  assert.equal(p.pick.disabled, true); assert.deepEqual(p.options(), [["", "Everyone (DM view)"]]);
  assert.equal(p.banner.hidden, true); assert.deepEqual(p.unseen(), []);
  // a preview handed to a player's overlay is not looked at: the screen draws the sight of its own state
  vm.runInContext("DarknessOverlay.preview({ sight: { map: shown, ambient: 'dark', see: [] }, explored: 'x' })", p.ctx);
  p.shown();
  assert.deepEqual(plain(p.calls.at(-1).shape), sight);
  assert.equal(p.calls.at(-1).explored, undefined);
  // a DM who stops being one loses the preview without a request
  const d = page(w, srv);
  await d.open(); await d.choose("hero-1");
  const asked = srv.requests.length;
  d.ctx.me.role = "player"; d.shown(true); await d.tick();
  assert.equal(srv.requests.length, asked);
  assert.equal(d.panel.heroId, ""); assert.equal(d.banner.hidden, true); assert.equal(d.canvas(), undefined); assert.deepEqual(d.unseen(), []);
  // the endpoint is named in one client file only
  const users = fs.readdirSync(path.join(app, "client")).filter(f => f.endsWith(".js") && read("client/" + f).includes("/api/hero-preview"));
  assert.deepEqual(users, ["hero-preview-panel.js"]);
});

test("the controller alone: nothing is asked or shown unless the host says it is the DM", async () => {
  const w = world(), srv = standIn(w);
  const host = { dm: false, url: HALL, renders: 0, soon: [] };
  const c = UI.controller({ isDM: () => host.dm, viewMap: () => host.url, headers: () => ({}), fetch: srv.fetch, render: () => { host.renders++; }, soon: fn => host.soon.push(fn), listKey: () => "k" });
  c.roomShown(HALL, true); await c.choose("hero-1");
  assert.equal(host.soon.length + srv.requests.length, 0);
  assert.equal(c.view(), null); assert.equal(c.unseen("t2"), false); assert.equal(c.banner(), "");
  host.dm = true;
  c.roomShown(HALL); host.soon.shift()(); await settle();
  await c.choose("hero-1");
  assert.equal(c.banner(), UI.bannerText("Hero 1")); assert.equal(c.unseen("t2"), true); assert.equal(c.unseen("t1"), false);
  host.dm = false;
  assert.equal(c.view(), null, "at once, before anything else is called"); assert.equal(c.unseen("t2"), false); assert.equal(c.banner(), "");
  assert.deepEqual(UI.options([{ id: "a", name: "Hero 1" }]), [{ value: "", label: "Everyone (DM view)" }, { value: "a", label: "Hero 1" }]);
});

test("the markup: a labelled list near the vision switch, a bar with a button, flat styles, loaded after the overlay", () => {
  const html = read("client/index.html"), tab = html.slice(html.indexOf('<div class="tab dm-only" data-tab="map">'), html.indexOf('<div class="tab chat"'));
  assert.match(tab, /<label>See the map as: <select id="heroPreviewPick"><option value="">Everyone \(DM view\)<\/option><\/select><\/label>/);
  assert.match(tab, /<small id="heroPreviewStatus" role="status"><\/small>/);
  assert.ok(tab.indexOf('id="mapVisionToggle"') < tab.indexOf('id="heroPreviewPick"') && tab.indexOf('id="heroPreviewPick"') < tab.indexOf('id="mapEditor"'), "between the vision switch and the wall editor");
  const stage = html.slice(html.indexOf('<div id="stage">'), html.indexOf('<aside id="sidePanel"', html.indexOf('<div id="stage">')));
  assert.match(stage, /<div id="heroPreviewBanner" role="status" hidden><span id="heroPreviewText"><\/span> <button id="heroPreviewBack" class="mini" type="button">Back to DM view<\/button><\/div>/, "on the map, outside the board: it does not zoom or pan away");
  const order = ['<script src="app.js">', '<script src="map-configuration.js">', '<script src="map-editor.js">', '<script src="darkness-overlay.js">', '<script src="hero-preview-panel.js">'].map(s => { const i = html.indexOf(s); assert.ok(i > 0, s); return i; });
  assert.deepEqual(order, [...order].sort((a, b) => a - b));
  const css = read("client/style.css"), mine = css.slice(css.indexOf("/* the DM's preview of one hero"));
  assert.ok(mine.length > 50 && mine.length < 1500);
  assert.doesNotMatch(mine, /gradient|shadow|blur|animation|transition|url\(|@import|filter/);
  assert.match(mine, /#heroPreviewBanner \{[^}]*position: absolute/);
  assert.match(mine, /:focus-visible/);
  assert.doesNotMatch(mine, /pointer-events/, "a dimmed token can still be pressed and moved");
  const source = read("client/hero-preview-panel.js");
  assert.doesNotMatch(source, /method:|POST|sendTold|send\(/, "the page only reads");
  assert.doesNotMatch(source, /https?:|Gradient|shadow|\.filter\s*=|requestAnimationFrame|setInterval/);
});
