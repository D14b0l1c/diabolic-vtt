// Run from repository root: node --test app/tests/vision-check-panel.test.js
// "Check this room" in the DM's wall editor, the one line next to the vision switch and the question before switching
// vision on: engine/vision-check.js and client/vision-check-view.js wired into client/map-editor.js. The page is a stand-in
// (no browser), with the script the server really sends for /engine/vision-check.js.
"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const Editor = require("../client/map-editor");
const Core = require("../client/map-editor-core");
const Vision = require("../engine/vision");
const VisionCheck = require("../engine/vision-check");
const View = require("../client/vision-check-view");
const MapGrid = require("../engine/map-grid");
const MapConfiguration = require("../engine/map-configuration");
const { fixture } = require("./darkness-kit.js");

const app = path.join(__dirname, ".."), read = f => fs.readFileSync(path.join(app, f), "utf8").replace(/\r/g, "");
const server = read("server.js");
const between = (text, from, to) => { const i = text.indexOf(from), j = text.indexOf(to, i); assert.ok(i >= 0 && j > i, "marker: " + from); return text.slice(i, j); };
// the script the server sends for /engine/vision-check.js, made by the server's own function
const browserCheck = () => vm.runInNewContext(between(server, "let visionCheckScript = null;", "// ---------- end of the room check script") + "\nvisionCheckForBrowser()", { fs, path, __dirname: app, Buffer }).toString("utf8");
const plain = v => JSON.parse(JSON.stringify(v));

const URL_START = "/content/Lairs/images/00%20Start%20map.jpg";
const GRID = { width: 1000, height: 1000, squareSizePx: 50, offsetXPx: 0, offsetYPx: 0 }, ENV = { grid: GRID, rect: { left: 0, top: 0, width: 1000, height: 1000 } };
const seg = (ax, ay, bx, by) => ({ a: { x: ax, y: ay }, b: { x: bx, y: by } });
const vision = extra => ({ ambient: "bright", walls: [], doors: [], windows: [], lights: [], ...extra });
const envelope = (v, ids = {}) => ({ version: 1, map: URL_START, vision: v, doorIds: v.doors.map((d, i) => "door-" + (i + 1)), lightIds: v.lights.map((l, i) => "light-" + (i + 1)), ...ids });
const lamp = (x, y, bright = 20, dim = 40) => ({ position: { x, y }, brightFeet: bright, dimFeet: dim });
// two things to fix: a door that joins no wall and a light on a wall
const FAULTY = vision({ walls: [seg(0.2, 0.2, 0.6, 0.2)], doors: [{ ...seg(0.7, 0.7, 0.8, 0.7), state: "closed" }], lights: [lamp(0.4, 0.2)] });
// nothing to fix, one piece of advice: a dark room without a light
const DARK = vision({ ambient: "dark", walls: [seg(0.2, 0.2, 0.6, 0.2)] });
const CLEAN = vision({ walls: [seg(0.2, 0.2, 0.6, 0.2)] });
const READY = "Ready to switch vision on, with 0 pieces of advice.";

// ---------- the pure additions to map-editor.js ----------
test("every finding the checker can make gets a row in the panel", () => {
  const source = read("engine/vision-check.js"), codes = new Set([...source.matchAll(/add\("(?:problem|advice)","([a-z-]+)"/g)].map(m => m[1]));
  assert.ok(codes.size >= 18, [...codes].join());
  const box = [seg(0.4, 0.4, 0.41, 0.4), seg(0.41, 0.4, 0.41, 0.41), seg(0.41, 0.41, 0.4, 0.41), seg(0.4, 0.41, 0.4, 0.4)]; // a closed space a fifth of a square wide
  const cell = [seg(0.6, 0.6, 0.8, 0.6), seg(0.8, 0.6, 0.8, 0.8), seg(0.8, 0.8, 0.6, 0.8), seg(0.6, 0.8, 0.6, 0.6)];
  const hatch = n => [...Array(n)].flatMap((_, i) => [seg(0.05, 0.1 + i * 0.06, 0.95, 0.1 + i * 0.06), seg(0.1 + i * 0.06, 0.05, 0.1 + i * 0.06, 0.95)]);
  const many = [...Array(300)].map((_, i) => seg(0.01 + (i % 30) * 0.03, 0.02 + Math.floor(i / 30) * 0.09, 0.03 + (i % 30) * 0.03, 0.02 + Math.floor(i / 30) * 0.09));
  const cases = [
    [vision(), GRID, []],                                                                     // empty
    [null, GRID, []],
    [CLEAN, { ...GRID, width: 0 }, []],                                                       // grid
    [{ ...CLEAN, walls: "none" }, GRID, []],                                                  // configuration
    [vision({ walls: [seg(0.2, 0.2, 1.2, 0.2), seg(0.3, 0.3, 0.305, 0.3)] }), GRID, []],       // outside, short
    [vision({ walls: [seg(0.2, 0.2, 0.6, 0.2), seg(0.2, 0.2, 0.6, 0.2), seg(0.61, 0.2, 0.9, 0.2)] }), GRID, []], // duplicate, gap
    [FAULTY, GRID, []],                                                                       // detached, light-on-wall
    [vision({ walls: box, lights: [lamp(0.405, 0.405), { position: { x: 1.5, y: 0.5 }, brightFeet: 5, dimFeet: 5 }] }), GRID, []], // light-small-room, light-outside
    [vision({ walls: [...cell, seg(0.5, 0, 0.5, 0.5)] }), GRID, [{ x: 0.7, y: 0.7 }, { x: 0.5, y: 0.3 }, { x: 1.4, y: 0.3 }, { x: 0.3, y: 0.3 }]], // arrival-trapped, -on-wall, -outside, -separated
    [vision({ walls: cell }), GRID, []],                                                     // room-no-door
    [vision({ walls: cell.slice(1), windows: [cell[0]] }), GRID, []],                         // room-windows-only
    [vision({ doors: [{ ...seg(0.2, 0.2, 0.3, 0.2), state: "closed", exitSealed: true }, { ...seg(0.6, 0.6, 0.7, 0.6), state: "closed", secret: true, exitSealed: true }] }), GRID, []], // sealed-exits-no-return
    [DARK, GRID, []],                                                                         // dark
    [vision({ walls: [seg(0.2, 0.2, 0.6, 0.6), seg(0.2, 0.6, 0.6, 0.2)] }), GRID, []],         // crossings (advice)
    [vision({ walls: hatch(13) }), GRID, []],                                                 // crossings (too many)
    [vision({ walls: many, lights: [...Array(12)].map((_, i) => lamp(0.02 + i * 0.03, 0.99, 5, 5)) }), GRID, []], // budget
  ];
  const seen = new Map();
  for (const [config, grid, arrival] of cases) {
    const k = Editor.roomCheck(config, grid, arrival);
    assert.ok(k, "checked");
    assert.equal(k.rows.reduce((n, r) => n + r.count, 0), k.result.findings.length, "no finding is lost");
    assert.deepEqual(plain(k.rows), plain(View.rows(k.result)));
    assert.equal(k.summary, View.summary(k.result));
    const markup = Editor.checkMarkup(k.rows);
    assert.equal((markup.match(/<li /g) || []).length, k.rows.length);
    k.rows.forEach((r, i) => {
      seen.set(r.level + ":" + r.code, r);
      assert.ok(markup.includes((r.level === "problem" ? "Fix: " : "Advice: ") + r.text.replace(/[&<>"']/g, c => "&#" + c.charCodeAt(0) + ";")), r.code);
      assert.equal(markup.includes('data-row="' + i + '"'), !!r.target, r.code + ": a button only where there is something to select");
    });
    // problems first
    const levels = k.rows.map(r => r.level);
    assert.deepEqual(levels, [...levels].sort((a, b) => (a === "problem" ? 0 : 1) - (b === "problem" ? 0 : 1)));
    assert.equal(k.problems, k.result.findings.filter(f => f.level === "problem").length);
  }
  // the one finding the panel cannot reach by itself (it never hands over another picture size) still makes a row
  const other = VisionCheck.check({ config: CLEAN, grid: GRID, picture: { width: 900, height: 1000 } });
  for (const r of View.rows(other)) { seen.set(r.level + ":" + r.code, r); assert.match(Editor.checkMarkup([r]), /^<li class="check-problem">Fix: The grid and picture sizes do not match\.<\/li>$/); }
  assert.deepEqual([...new Set([...seen.keys()].map(k => k.split(":")[1]))].sort(), [...codes].sort(), "every code in engine/vision-check.js");
  assert.ok(seen.has("problem:crossings") && seen.has("advice:crossings"));
  // a merged row says how often
  const merged = Editor.roomCheck(vision({ walls: [seg(0.5, 0, 0.5, 1)] }), GRID, [{ x: 0.5, y: 0.2 }, { x: 0.5, y: 0.4 }, { x: 0.5, y: 0.6 }]);
  assert.deepEqual(merged.rows.map(r => [r.level, r.code, r.count]), [["problem", "arrival-on-wall", 3], ["advice", "arrival-separated", 1]]);
  assert.equal(Editor.checkMarkup(merged.rows), '<li class="check-problem">Fix: A hero would arrive on a wall or closed door. (3 times)</li><li class="check-advice">Advice: Some heroes would arrive out of sight of each other.</li>');
  assert.equal(merged.problems, 3);
  // text is never markup
  assert.equal(Editor.checkMarkup([{ level: "advice", code: "x", text: "<b>&</b>", target: null, count: 1 }]), '<li class="check-advice">Advice: &#60;b&#62;&#38;&#60;/b&#62;</li>');
});

test("a row's event selects its target: one item, or the first of a pair; the tool becomes Select", () => {
  let S = Editor.start(envelope(vision({ walls: [seg(0.2, 0.2, 0.6, 0.2), seg(0.61, 0.2, 0.9, 0.2)], doors: [{ ...seg(0.7, 0.7, 0.8, 0.7), state: "closed" }], lights: [lamp(0.4, 0.2)] })), URL_START);
  S = Editor.step(S, { type: "tool", tool: "wall" }, ENV);
  S = Editor.step(S, { type: "down", clientX: 100, clientY: 900 }, ENV); // a wall is being drawn
  const k = Editor.roomCheck(S.doc.current.vision, GRID, []);
  const by = code => k.rows.find(r => r.code === code);
  assert.deepEqual(Editor.checkPick(by("detached")), { type: "pick", kind: "door", index: 0 });
  assert.deepEqual(Editor.checkPick(by("light-on-wall")), { type: "pick", kind: "light", index: 0 });
  assert.deepEqual(plain(by("gap").target), [{ kind: "wall", index: 0 }, { kind: "wall", index: 1 }]);
  assert.deepEqual(Editor.checkPick(by("gap")), { type: "pick", kind: "wall", index: 0 }, "for a pair the first");
  assert.equal(Editor.checkPick({ target: null }), null); assert.equal(Editor.checkPick(undefined), null);
  const before = S.doc;
  let T = Editor.step(S, Editor.checkPick(by("detached")), ENV);
  assert.deepEqual(T.ui.selection, { kind: "door", index: 0, id: "door-1" });
  assert.deepEqual([T.ui.tool, T.ui.chain, T.doc], ["select", null, before], "the half-drawn wall is dropped, the document is untouched");
  assert.equal(Editor.panelModel(T).selection.label, "Door selected (closed)");
  T = Editor.step(T, Editor.checkPick(by("light-on-wall")), ENV);
  assert.deepEqual(T.ui.selection, { kind: "light", index: 0, id: "light-1" });
  T = Editor.step(T, Editor.checkPick(by("gap")), ENV);
  assert.deepEqual(T.ui.selection, { kind: "wall", index: 0 });
  assert.ok(Editor.drawList(T, ENV).some(d => d.role === "wall" && d.index === 0 && d.selected), "and it is drawn as selected");
  // a row about something that is no longer there selects nothing
  for (const ev of [{ type: "pick", kind: "wall", index: 9 }, { type: "pick", kind: "arrival", index: 0 }, { type: "pick", kind: "door", index: -1 }]) assert.equal(Editor.step(T, ev, ENV), T);
});

// a stand-in server for the DM's map-configuration requests: read, save and the vision switch
function standIn(configuration = null, enabled = false) {
  const s = { configuration, enabled, requests: [] };
  const status = () => ({ configuration: s.configuration, source: s.configuration ? "override" : null, warnings: [], visionSetup: !!s.configuration && Editor.hasSetup(s.configuration.vision), enabled: s.enabled, runtimeActive: s.enabled });
  s.fetch = async (url, o = {}) => {
    const method = o.method || "GET", body = o.body === undefined ? undefined : JSON.parse(o.body);
    s.requests.push({ method, url, body });
    const answer = (ok, value) => ({ ok, text: async () => String(value), json: async () => plain(value) });
    if (method === "GET") return answer(true, status());
    if (body.type === "toggle") { s.enabled = body.enabled; return answer(true, status()); }
    try { s.configuration = MapConfiguration.validateEnvelope(body.configuration, body.url); } catch (e) { return answer(false, e.message); }
    return answer(true, status());
  };
  return s;
}
function hosted(srv, arrival = []) {
  const h = { dm: true, url: URL_START, renders: 0, arrival, open: null };
  h.panel = Editor.controller({ isDM: () => h.dm, viewMap: () => h.url, headers: () => ({ "X-Role": "dm", "X-Name": "Test DM" }), fetch: srv.fetch, confirm: () => true,
    env: () => ENV, render: () => { h.renders++; }, refreshPanel() {}, opened: on => { h.open = on; }, arrival: () => h.arrival });
  return h;
}
const marks = list => list.filter(d => /^vision-check-/.test(d.role));

test("the check's marks are appended to the editor's drawing, and only while the editor is open", async () => {
  const stored = envelope(FAULTY), srv = standIn(plain(stored)), h = hosted(srv);
  h.panel.roomShown(URL_START); h.panel.configurationLoaded(URL_START, { configuration: plain(stored) });
  // in play: the door and its marker, no marks
  const play = h.panel.drawList(ENV);
  assert.deepEqual(plain(play), plain(h.panel.playList(ENV)));
  assert.ok(play.some(d => d.role === "marker")); assert.deepEqual(marks(play), []);
  assert.equal(h.panel.check(ENV), null, "there is no unsaved document to check");
  assert.equal(h.panel.savedCheck(ENV).problems, 2);
  await h.panel.open();
  const S = h.panel.session.S, own = Editor.drawList(S, ENV), list = h.panel.drawList(ENV), k = h.panel.check(ENV);
  assert.deepEqual(plain(list.slice(0, own.length)), plain(own), "the editor's own drawing first, unchanged");
  assert.deepEqual(plain(list.slice(own.length)), plain(k.highlights), "then the marks");
  assert.deepEqual(plain(k.highlights), plain(View.highlights(k.result, { width: 1000, height: 1000, vision: S.doc.current.vision })));
  assert.ok(marks(list).length >= 3);
  // flat strokes only: a line or a ring, a colour, a width and a dash; no fill
  for (const d of marks(list)) {
    assert.ok(d.shape === "line" || d.shape === "circle");
    assert.deepEqual(Object.keys(d).sort(), d.shape === "line" ? ["dash", "role", "shape", "stroke", "width", "x1", "x2", "y1", "y2"] : ["cx", "cy", "dash", "fill", "r", "role", "shape", "stroke", "width"]);
    if (d.shape === "circle") assert.equal(d.fill, "none");
  }
  const markup = Editor.svgMarkup(list);
  assert.match(markup, /stroke="#ff4d4d" stroke-width="3" stroke-dasharray="5 3"/);
  assert.doesNotMatch(markup, /gradient|filter|animate|url\(|opacity/i);
  // it follows the unsaved document: the door is deleted, one thing is left to fix
  assert.equal(k.problems, 2);
  h.panel.dispatch(Editor.checkPick(k.rows.find(r => r.code === "detached")));
  assert.equal(h.panel.check(ENV), k, "selecting changes no line: not worked out again");
  h.panel.dispatch({ type: "delete" });
  const next = h.panel.check(ENV);
  assert.notEqual(next, k); assert.equal(next.problems, 1);
  assert.equal(h.panel.savedCheck(ENV).problems, 2, "the saved setup is still what it was");
  // while a line is dragged the last check stays; let go, it is worked out again
  h.panel.dispatch({ type: "tool", tool: "select" });
  h.panel.dispatch({ type: "down", clientX: 300, clientY: 200 }); h.panel.dispatch({ type: "move", clientX: 300, clientY: 300 }); h.panel.dispatch({ type: "move", clientX: 300, clientY: 400 });
  assert.ok(h.panel.session.S.ui.drag && h.panel.session.S.doc.current.vision.walls[0].a.y > 0.2);
  assert.equal(h.panel.check(ENV), next);
  h.panel.dispatch({ type: "up", clientX: 300, clientY: 400 });
  const moved = h.panel.check(ENV);
  assert.notEqual(moved, next); assert.equal(moved.problems, 0, "the wall was dragged away from under the light");
  // closed: marks gone
  h.panel.session.S = Editor.step(h.panel.session.S, { type: "undo" }, ENV);
  h.answers = [true]; assert.equal(h.panel.cancel(), true);
  assert.deepEqual(marks(h.panel.drawList(ENV)), []);
  assert.equal(h.panel.check(ENV), null);
  // a player is told nothing
  h.dm = false;
  assert.deepEqual(h.panel.drawList(ENV), []); assert.equal(h.panel.savedCheck(ENV), null); assert.equal(h.panel.savedProblems(), 0);
});

test("the room's arrival points are checked on its real grid, and a faulty setup can still be saved", async () => {
  // the campaign's own scene for 00 Start on the grid tokens snap to
  const scenes = JSON.parse(fs.readFileSync(path.join(app, "..", "campaigns", "halloween-haunted-mansion", "content", "room-scenes.json"), "utf8")).rooms;
  const scene = scenes["00 Start"], grid = MapGrid.createGrid(1000, 1000, 20);
  assert.ok(scene && scene.arrival);
  const points = Editor.arrivalFor(scene, grid);
  assert.ok(points.length > 0);
  assert.deepEqual(points, View.arrivalPoints(scene, grid));
  assert.deepEqual(points[0], plain(grid.arrivalCandidates(scene.arrival)[0]), "the first square the server would put a hero on");
  assert.deepEqual(Editor.arrivalFor(null, grid), []); assert.deepEqual(Editor.arrivalFor(scene, {}), []);
  // a wall through the first arrival square: found in the unsaved drawing
  const p = points[0], srv = standIn(null), h = hosted(srv, points);
  h.panel.roomShown(URL_START);
  await h.panel.open();
  assert.equal(h.panel.check(ENV).summary, "Nothing is set up for this room yet.", "an empty room: nothing to fix");
  h.panel.session.S = { doc: Core.addSegment(h.panel.session.S.doc, "wall", { x: Math.max(0, p.x - 0.1), y: p.y }, { x: Math.min(1, p.x + 0.1), y: p.y }), ui: h.panel.session.S.ui };
  const k = h.panel.check(ENV);
  assert.ok(k.rows.some(r => r.code === "arrival-on-wall"), k.summary);
  assert.ok(k.problems >= 1);
  // other arrival points: checked again without an edit
  h.arrival = [];
  assert.equal(h.panel.check(ENV).rows.some(r => r.code === "arrival-on-wall"), false);
  h.arrival = points;
  // saving is not held back
  assert.equal(await h.panel.save(), true);
  assert.equal(srv.requests.filter(r => r.method === "POST").length, 1);
  assert.equal(srv.configuration.vision.walls.length, 1);
});

// ---------- the page ----------
function element(tag = "DIV") {
  const classes = new Set();
  const e = { tagName: tag, hidden: false, disabled: false, checked: false, value: "", textContent: "", innerHTML: "", dataset: {}, style: {}, attributes: {}, children: [], kids: [], listeners: {}, captured: [],
    classList: { toggle(c, on) { on ? classes.add(c) : classes.delete(c); }, contains: c => classes.has(c) },
    setAttribute(k, v) { e.attributes[k] = String(v); }, getAttribute: k => e.attributes[k],
    addEventListener(type, fn) { (e.listeners[type] = e.listeners[type] || []).push(fn); },
    appendChild(c) { e.children.push(c); }, querySelectorAll: () => e.kids, querySelector: () => null, closest: () => null, focus() { e.focused = (e.focused || 0) + 1; },
    setPointerCapture(id) { e.captured.push(id); }, getBoundingClientRect: () => e.rect };
  return e;
}
function fire(el, type, ev = {}) {
  const event = { type, target: el, button: 0, pointerType: "mouse", pointerId: 1, altKey: false, ctrlKey: false, metaKey: false, shiftKey: false, stopPropagation() {}, preventDefault() {}, ...ev };
  for (const fn of el.listeners[type] || []) fn(event);
  if (typeof el["on" + type] === "function") el["on" + type](event);
}
const settle = async () => { for (let i = 0; i < 6; i++) await new Promise(r => setImmediate(r)); };
// index.html's own scripts for the DM's map tools, in its order, with the room check as the server sends it
function page(srv, { role = "dm", scene = null, answers = [] } = {}) {
  const elements = {}, asked = [];
  const $ = k => elements[k] || (elements[k] = element(/Bright|Dim|gridSquare|gridOffset|Toggle/.test(k) ? "INPUT" : /Snap|Ambient/.test(k) ? "SELECT" : "DIV"));
  $("#map").rect = { left: 0, top: 0, width: 1000, height: 1000 };
  $("#sheet").hidden = true;
  const button = data => Object.assign(element("BUTTON"), { dataset: data });
  $("#mapEditorTools").kids = ["select", "wall", "door", "window", "light", "delete"].map(tool => button({ tool }));
  $("#mapEditorSelection").kids = [["convert", "wall"], ["convert", "door"], ["convert", "window"], ["split"], ["door"], ["delete"]].map(([action, kind]) => button(kind ? { action, kind } : { action }));
  const svg = element("svg");
  const document = { activeElement: null, listeners: {}, createElementNS: () => svg, addEventListener(type, fn) { (document.listeners[type] = document.listeners[type] || []).push(fn); } };
  const map = { url: URL_START, name: "00 Start", cols: 20 };
  const ctx = vm.createContext({ $, document, window: { addEventListener() {} }, console, me: { role, name: "Test DM" }, connection: "test-connection", isDM: () => ctx.me.role === "dm", viewMap: () => map.url,
    catalog: { maps: [map] }, W: () => 1000, Hh: () => 1000, cols: () => 20,
    // an answer is read into objects of the page's own, as a browser does
    fetch: async (url, o) => { const r = await srv.fetch(url, o); return { ok: r.ok, text: r.text, json: async () => vm.runInContext("(" + JSON.stringify(await r.json()) + ")", ctx) }; }, confirm: text => { asked.push(text); return answers.length ? answers.shift() : true; },
    setTimeout: () => 0, sel: null, renderTokens() {}, drawGrid() {}, roomScene: () => scene });
  const html = read("client/index.html"), order = [...html.matchAll(/<script src="([^"]+)"><\/script>/g)].map(m => m[1]);
  const wanted = ["/engine/map-grid.js", "grid-alignment.js", "map-configuration.js", "/engine/vision.js", "/engine/vision-check.js", "vision-check-view.js", "map-editor-core.js", "map-editor-shapes.js", "map-editor.js"];
  assert.deepEqual(order.filter(s => wanted.includes(s)), wanted, "index.html loads the room check after the vision engine and before the editor");
  for (const src of wanted) vm.runInContext(src === "/engine/vision-check.js" ? browserCheck() : read(src.startsWith("/engine/") ? src.slice(1) : "client/" + src), ctx, { filename: src });
  const p = { ctx, $, svg, document, asked, part: k => $("#mapEditor" + k), panel: ctx.MapEditorPanel, toggle: $("#mapVisionToggle"), beside: $("#mapVisionCheck") };
  p.shown = async () => { await ctx.refreshMapConfiguration(URL_START, true); await settle(); };
  p.tick = async on => { p.toggle.checked = on; p.toggle.onchange(); await settle(); };
  p.row = i => fire(p.part("CheckRows"), "click", { target: { closest: s => s === "[data-row]" ? { dataset: { row: String(i) } } : null } });
  p.press = (x, y, extra = {}) => { fire(svg, "pointerdown", { clientX: x, clientY: y, ...extra }); fire(svg, "pointerup", { clientX: x, clientY: y, ...extra }); };
  return p;
}

test("the DM's page: the summary and the rows in the editor, a click on a row selects, the marks are on the map while editing", async () => {
  const srv = standIn(plain(envelope(FAULTY))), p = page(srv);
  await p.shown();
  assert.equal(p.beside.textContent, "Room check: 2 things to fix before switching vision on, with 0 pieces of advice.", "next to the vision switch, for the saved setup");
  assert.doesNotMatch(p.svg.innerHTML, /stroke-dasharray="5 3"/, "no marks in play");
  assert.match(p.svg.innerHTML, /class="door-marker"/);
  p.part("Open").onclick(); await settle();
  assert.equal(p.part("CheckSummary").textContent, "2 things to fix before switching vision on, with 0 pieces of advice.");
  assert.equal(p.part("CheckRows").hidden, false);
  assert.equal(p.part("CheckRows").innerHTML,
    '<li class="check-problem"><button class="mini" type="button" data-row="0">Fix: This door does not join a wall at either end.</button></li>' +
    '<li class="check-problem"><button class="mini" type="button" data-row="1">Fix: Move this light off the wall.</button></li>');
  assert.match(p.svg.innerHTML, /stroke="#ff4d4d" stroke-width="3" stroke-dasharray="5 3"/, "the marks, with the editor's own lines");
  assert.match(p.svg.innerHTML, /<circle cx="400" cy="200" r="8" fill="none" stroke="#ff4d4d"/, "a ring round the light on the wall");
  // a click on a row selects what it is about
  p.row(1);
  assert.deepEqual(plain(p.panel.session.S.ui.selection), { kind: "light", index: 0, id: "light-1" });
  assert.equal(p.part("Selected").textContent, "Light selected"); assert.equal(p.part("Selection").hidden, false);
  p.row(0);
  assert.equal(p.part("Selected").textContent, "Door selected (closed)");
  p.row(7); // a row that is not there
  assert.equal(p.part("Selected").textContent, "Door selected (closed)");
  // the drawing changes: the check follows at once. The selected door is deleted with the panel's own button.
  fire(p.part("Selection"), "click", { target: { closest: () => p.part("Selection").kids[5] } });
  assert.equal(p.part("CheckSummary").textContent, "1 thing to fix before switching vision on, with 0 pieces of advice.");
  assert.equal(p.part("CheckRows").innerHTML, '<li class="check-problem"><button class="mini" type="button" data-row="0">Fix: Move this light off the wall.</button></li>');
  assert.equal(p.beside.textContent, "Room check: 2 things to fix before switching vision on, with 0 pieces of advice.", "the saved setup has not changed yet");
  p.row(0);
  fire(p.part("Selection"), "click", { target: { closest: () => p.part("Selection").kids[5] } });
  assert.equal(p.part("CheckSummary").textContent, READY);
  assert.equal(p.part("CheckRows").innerHTML, ""); assert.equal(p.part("CheckRows").hidden, true);
  assert.doesNotMatch(p.svg.innerHTML, /stroke-dasharray="5 3"/);
  // darkness without a light is advice, and has nothing to select
  p.part("Ambient").onchange({ target: { value: "dark" } });
  assert.equal(p.part("CheckSummary").textContent, "Ready to switch vision on, with 1 piece of advice.");
  assert.equal(p.part("CheckRows").innerHTML, '<li class="check-advice">Advice: This room has no light. Only heroes with darkvision can see.</li>');
  // a new problem is drawn (a second wall almost meeting the first), then saved all the same
  fire(p.part("Tools"), "click", { target: { closest: () => p.part("Tools").kids[1] } });
  p.press(610, 200, { altKey: true }); p.press(900, 200); fire(p.svg, "dblclick", {}); // Alt: the first point does not snap onto the old wall's end
  assert.match(p.part("CheckSummary").textContent, /^1 thing to fix before switching vision on, with 1 piece of advice\.$/);
  assert.match(p.part("CheckRows").innerHTML, /^<li class="check-problem"><button class="mini" type="button" data-row="0">Fix: Two wall ends almost meet\. Sight and light can leak through the gap\.<\/button><\/li><li class="check-advice">/);
  p.part("Save").onclick(); await settle();
  assert.equal(p.part("Notice").textContent, "Walls and lights saved.", "the check does not block saving");
  assert.equal(p.panel.session, null);
  assert.equal(p.beside.textContent, "Room check: 1 thing to fix before switching vision on, with 1 piece of advice.", "and the line next to the switch is the saved setup's");
  assert.doesNotMatch(p.svg.innerHTML, /stroke-dasharray="5 3"/, "the marks went with the editor");
  assert.deepEqual(p.asked, []);
});

test("arrival points on the page come from the room's scene; a room without a setup has no line next to the switch", async () => {
  const scene = { arrival: { x: [0.225, 0.275], y: [0.525, 0.525] } };
  const through = vision({ walls: [seg(0.1, 0.525, 0.4, 0.525)] }); // a wall through both arrival squares
  const srv = standIn(plain(envelope(through))), p = page(srv, { scene });
  await p.shown();
  assert.equal(p.beside.textContent, "Room check: 2 things to fix before switching vision on, with 1 piece of advice.");
  p.part("Open").onclick(); await settle();
  assert.equal(p.part("CheckRows").innerHTML, '<li class="check-problem">Fix: A hero would arrive on a wall or closed door. (2 times)</li><li class="check-advice">Advice: Some heroes would arrive out of sight of each other.</li>', "merged, counted, and nothing to select");
  const none = page(standIn(null));
  await none.shown();
  assert.equal(none.beside.textContent, "");
  const bare = page(standIn(plain(envelope(vision()))));
  await bare.shown();
  assert.equal(bare.beside.textContent, "", "bright and empty is no setup");
});

test("ticking the vision switch asks once when the saved setup has things to fix, and never for advice alone", async () => {
  const posts = srv => srv.requests.filter(r => r.method === "POST").map(r => r.body);
  // two things to fix: asked; declined, nothing is sent and the box is unticked
  let srv = standIn(plain(envelope(FAULTY))), p = page(srv, { answers: [false, true] });
  await p.shown();
  await p.tick(true);
  assert.deepEqual(p.asked, ["This room has 2 things to fix. Switch vision on anyway?"]);
  assert.deepEqual(posts(srv), []); assert.equal(p.toggle.checked, false);
  // ticked again and accepted: asked once more, switched on with one request
  await p.tick(true);
  assert.equal(p.asked.length, 2);
  assert.deepEqual(posts(srv), [{ type: "toggle", url: URL_START, enabled: true }]);
  assert.equal(p.toggle.checked, true);
  // switching off never asks
  await p.tick(false);
  assert.equal(p.asked.length, 2);
  assert.deepEqual(posts(srv).at(-1), { type: "toggle", url: URL_START, enabled: false });
  // one thing
  srv = standIn(plain(envelope(vision({ walls: FAULTY.walls, lights: FAULTY.lights })))); p = page(srv);
  await p.shown(); await p.tick(true);
  assert.deepEqual(p.asked, ["This room has 1 thing to fix. Switch vision on anyway?"]);
  assert.equal(posts(srv).length, 1);
  // advice alone, and a clean room: no question
  for (const v of [DARK, CLEAN]) {
    srv = standIn(plain(envelope(v))); p = page(srv);
    await p.shown(); await p.tick(true);
    assert.deepEqual(p.asked, []);
    assert.deepEqual(posts(srv), [{ type: "toggle", url: URL_START, enabled: true }]);
  }
  assert.equal(Editor.fixQuestion(3), "This room has 3 things to fix. Switch vision on anyway?");
  // a player's page checks nothing and asks nothing
  srv = standIn(plain(envelope(FAULTY))); p = page(srv, { role: "player" });
  await p.shown(); await p.tick(true);
  assert.deepEqual([p.asked, srv.requests, p.beside.textContent], [[], [], ""]);
});

// ---------- the script the server sends ----------
test("/engine/vision-check.js works in a page (no require, no module) and agrees with the server's module", async t => {
  const script = browserCheck();
  new vm.Script(script, { filename: "vision-check.js" }); // it parses
  const ctx = vm.createContext({});
  vm.runInContext(read("engine/vision.js"), ctx);
  vm.runInContext(script, ctx);
  assert.deepEqual(vm.runInContext("[typeof require, typeof module, typeof Buffer, typeof process, typeof Vision, typeof VisionCheck, typeof VisionCheck.check].join()", ctx).split(","), ["undefined", "undefined", "undefined", "undefined", "object", "object", "function"]);
  assert.deepEqual(vm.runInContext("[typeof EPS, typeof cross, typeof sub, typeof copy, typeof inside, typeof check].join()", ctx).split(","), Array(6).fill("undefined"), "its own names stay inside");
  const fixtures = [
    { config: FAULTY, grid: GRID, arrival: [{ x: 0.3, y: 0.3 }, { x: 0.7, y: 0.75 }] },
    { config: vision({ ambient: "dark", walls: [seg(0.5, 0, 0.5, 0.4), seg(0.5, 0.6, 0.5, 1), seg(0.2, 0.2, 0.6, 0.6), seg(0.2, 0.6, 0.6, 0.2)], doors: [{ ...seg(0.5, 0.4, 0.5, 0.6), state: "closed" }], windows: [seg(0.1, 0.1, 0.2, 0.1)], lights: [lamp(0.225, 0.525, 15, 35)] }), grid: { squaresAcross: 20, width: 1000, height: 1000 }, arrival: [{ x: 0.225, y: 0.525 }, { x: 0.775, y: 0.525 }, { x: 0.5, y: 0.5 }] },
    { config: vision({ walls: [seg(0.2, 0.2, 1.2, 0.2), seg(0.3, 0.3, 0.305, 0.3), seg(0.6, 0.6, 0.8, 0.6), seg(0.8, 0.6, 0.8, 0.8), seg(0.8, 0.8, 0.6, 0.8), seg(0.6, 0.8, 0.6, 0.6)] }), grid: { width: 1200, height: 800, squareSizePx: 32.5, offsetXPx: 12.5, offsetYPx: 8.25 }, arrival: [{ x: 0.7, y: 0.7 }] },
  ];
  for (const f of fixtures) {
    const here = VisionCheck.check(plain(f));
    assert.ok(here.findings.length > 0);
    vm.runInContext("var input = " + JSON.stringify(f), ctx); // made in the page, as a page's own objects are
    assert.equal(vm.runInContext("JSON.stringify(VisionCheck.check(input))", ctx), JSON.stringify(here));
  }
  // and the server really sends that text, next to the view the page loads from the client folder
  const f = await fixture(t, { configuration: null });
  const r = await fetch(f.base + "/engine/vision-check.js");
  assert.equal(r.status, 200);
  assert.match(r.headers.get("content-type"), /^text\/javascript/);
  assert.equal((await r.text()).replace(/\r/g, ""), script.replace(/\r/g, ""));
  assert.equal((await fetch(f.base + "/engine/vision-check.js", { method: "HEAD" })).status, 200);
  const view = await fetch(f.base + "/vision-check-view.js");
  assert.equal(view.status, 200);
  assert.equal((await view.text()).replace(/\r/g, ""), read("client/vision-check-view.js"));
});

test("the markup: the check has a heading, a status line and a list inside the editor, and a line next to the switch", () => {
  const html = read("client/index.html"), start = html.indexOf('<div id="mapEditor">'), block = html.slice(start, html.indexOf("</section>", start));
  assert.match(block, /<div id="mapEditorCheck" role="group" aria-label="Check this room">\s*<b>Check this room<\/b>\s*<small id="mapEditorCheckSummary" role="status"><\/small>\s*<ul id="mapEditorCheckRows" aria-label="What the check found"><\/ul>/);
  assert.match(block, /You can save at any time\./);
  assert.ok(block.indexOf('id="mapEditorCheck"') > block.indexOf('id="mapEditorPanel"') && block.indexOf('id="mapEditorCheck"') < block.indexOf('id="mapEditorSave"'));
  const tab = html.slice(html.indexOf('<div class="tab dm-only" data-tab="map">'), html.indexOf('<div class="tab chat"'));
  assert.match(tab, /Switch vision on for this map<\/label> <button id="mapVisionClear" class="mini" disabled>Clear override<\/button><\/div>\s*<small id="mapVisionCheck" role="status"><\/small>/);
  const css = read("client/style.css"), mine = css.slice(css.indexOf("#mapEditorCheck {"), css.indexOf("/* the DM's preview of one hero"));
  assert.ok(mine.length > 100);
  assert.doesNotMatch(mine, /gradient|shadow|blur|animation|transition|url\(|@import|filter/);
  assert.match(css, /#mapEditor button:focus-visible/, "a row is a button of the editor: the same focus ring");
  // the rows are real buttons, so Tab reaches them and Enter or Space presses them
  assert.match(Editor.checkMarkup([{ level: "problem", code: "short", text: "x", target: { kind: "wall", index: 0 }, count: 1 }]), /^<li class="check-problem"><button class="mini" type="button" data-row="0">Fix: x<\/button><\/li>$/);
  assert.equal(Vision.LIMITS.lights, 64);
});
