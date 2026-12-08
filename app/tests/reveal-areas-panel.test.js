// Run from repository root: node --test app/tests/reveal-areas-panel.test.js
// "Reveal an area" and "Hide an area" in the Map tab (client/reveal-areas.js). The arithmetic is checked against the engine;
// the page part is loaded, with the grid alignment files and the ruler it has to share the map with, into a context of
// stand-in page pieces. No browser: what a real browser does with a stopped event, a captured pointer or the outlines it
// draws is not run here.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const MapGrid = require("../engine/map-grid");
const Exploration = require("../engine/exploration");
const RevealAreas = require("../engine/reveal-areas");
const UI = require("../client/reveal-areas");

const client = path.join(__dirname, "..", "client");
const read = name => fs.readFileSync(path.join(client, name), "utf8");
const html = read("index.html");
const IDS = ["gridSquarePx", "gridOffsetX", "gridOffsetY", "gridAlignmentSave", "gridAlignmentReset", "gridAlignmentStatus", "gridClickSquares", "gridClickStart", "gridClickCancel",
  "stage", "board", "map", "tokens", "rulerBtn", "mapEditorOpen", "sheet", "areaReveal", "areaHide", "areaCount", "areaUndo", "areaClear", "areaStatus"];
const HIDE = { kind: "hide", rect: { x: 0.1, y: 0.125, w: 0.1, h: 0.125 } }, REVEAL = { kind: "reveal", rect: { x: 0.5, y: 0.5, w: 0.05, h: 0.0625 } };

// A 1000 x 800 picture, 20 squares across (50 pixel squares), shown at its own size with the stage's box starting at 0,0.
function page({ dm = true, areas } = {}) {
  const p = { sent: [], toasts: [], keys: [], captured: [], asked: [], yes: true, dm, active: { tagName: "BODY" } };
  const element = id => {
    const attrs = {}, classes = new Set();
    let text = "", value = "";
    const el = { id, tagName: "DIV", hidden: false, disabled: false, style: {}, children: [], listeners: [], attrs, className: "",
      get value() { return value; }, set value(v) { value = String(v); },
      get textContent() { return text; }, set textContent(v) { text = String(v); el.children = []; },
      focus() {}, setAttribute(k, v) { attrs[k] = String(v); },
      classList: { toggle(c, on) { if (on) classes.add(c); else classes.delete(c); }, contains: c => classes.has(c) },
      addEventListener(type, fn, capture) { el.listeners.push({ type, fn, capture }); },
      appendChild(child) { el.children.push(child); child.remove = () => { el.children = el.children.filter(c => c !== child); }; },
      setPointerCapture(pointerId) { p.captured.push(pointerId); },
      getBoundingClientRect: () => id === "stage" ? { left: 0, top: 0, width: 1200, height: 900 } : { left: 0, top: 0, width: 1000, height: 800, right: 1000, bottom: 800 } };
    return el;
  };
  p.el = Object.fromEntries(IDS.map(id => [id, element(id)]));
  p.el.gridClickSquares.value = 1; p.el.sheet.hidden = true;
  const ctx = p.ctx = vm.createContext({
    MapGrid, catalog: { maps: [{ url: "/m" }] }, me: { role: "dm", name: "Test DM" }, console, state: { revealAreas: areas ? { "/m": areas } : {} }, view: { z: 2 },
    $: sel => p.el[sel.slice(1)], isDM: () => p.dm, viewMap: () => "/m", W: () => 1000, Hh: () => 800, cols: () => 20,
    drawGrid: () => { ctx.paintGridAlignment(true); }, renderTokens: () => {}, toast: text => { p.toasts.push(text); },
    send: a => { p.sent.push(a); }, sendTold: a => { p.sent.push(a); }, confirm: text => { p.asked.push(text); return p.yes; }, setTimeout: fn => fn(),
    fetch: async () => ({ ok: true, json: async () => ({}), text: async () => "" }),
    document: { get activeElement() { return p.active; }, createElement: tag => element(tag), createElementNS: (ns, tag) => element(tag),
      addEventListener: (type, fn, capture) => p.keys.push({ type, fn, capture }) },
  });
  for (const file of ["grid-click-align.js", "grid-alignment.js", "ruler-core.js", "ruler.js", "reveal-areas.js"]) vm.runInContext(read(file), ctx);
  ctx.refreshGridAlignment("/m");
  const event = (type, more) => { const e = { type, stopped: false, prevented: false, target: { closest: () => null }, preventDefault() { e.prevented = true; }, stopImmediatePropagation() { e.stopped = true; }, stopPropagation() { e.stopped = true; }, ...more }; return e; };
  p.pointer = (type, clientX, clientY, more) => {
    const e = event(type, { clientX, clientY, pointerType: "mouse", button: 0, pointerId: 1, ...more });
    for (const l of p.el.stage.listeners.filter(l => l.type === type)) { if (e.stopped) break; l.fn(e); }
    return e;
  };
  p.key = key => { const e = event("keydown", { key }); for (const l of p.keys.filter(l => l.type === "keydown")) { if (e.stopped) break; l.fn(e); } return e; };
  p.click = id => { if (p.el[id].onclick) p.el[id].onclick(); for (const l of p.el[id].listeners.filter(l => l.type === "click")) l.fn({}); };
  p.mode = () => ctx.RevealAreasPanel.mode();
  p.marks = () => { const m = p.el.board.children.find(c => c.attrs.id === "areaMarks"); return m ? m.children.map(c => [c.className, c.children[0].textContent, c.style.left, c.style.top, c.style.width, c.style.height]) : null; };
  p.areas = list => { ctx.state.revealAreas = list ? { "/m": list } : {}; ctx.RevealAreasPanel.render(); };
  return p;
}

test("the Map tab has the buttons beside the forgetting one, and the page file comes after the ruler", () => {
  const at = html.indexOf('id="mapForgetExplored"'), tools = html.indexOf('<div id="areaTools">'), preview = html.indexOf('<div id="heroPreview">');
  assert.ok(at > 0 && tools > at && preview > tools);
  assert.match(html, /<button id="areaReveal" class="mini" type="button" aria-pressed="false" title="[^"]+">Reveal an area<\/button>/);
  assert.match(html, /<button id="areaHide" class="mini" type="button" aria-pressed="false" title="[^"]+">Hide an area<\/button>/);
  assert.match(html, /<span id="areaCount">Hand-made areas: 0<\/span> <button id="areaUndo" class="mini" type="button" disabled>Remove last<\/button> <button id="areaClear" class="mini" type="button" disabled>Clear all<\/button>/);
  const file = html.indexOf('<script src="reveal-areas.js"></script>');
  for (const earlier of ["app.js", "grid-alignment.js", "map-editor.js", "ruler.js"]) assert.ok(html.indexOf(`<script src="${earlier}"></script>`) < file, earlier + " is loaded first");
  assert.equal(html.split('src="reveal-areas.js"').length, 2, "once");
  const css = read("style.css");
  assert.match(css, /#areaMarks \{[^}]*pointer-events: none;[^}]*\}/, "the outlines never take a press");
  assert.match(css, /#areaMarks div \{[^}]*border: 2px dashed var\(--accent\);[^}]*\}/);
  for (const f of ["reveal-areas.js"]) assert.equal(/Gradient|shadow|filter|drawImage|requestAnimationFrame|setInterval|animation/i.test(read(f)), false, "flat outlines only");
});

test("a dragged rectangle is whole grid squares, and the engine hides exactly those", () => {
  const grid = { width: 1000, height: 800, squareSizePx: 50, offsetXPx: 0, offsetYPx: 0 };
  assert.deepEqual(UI.rectFor(grid, { x: 110, y: 120 }, { x: 190, y: 170 }), { x: 0.1, y: 0.125, w: 0.1, h: 0.125 });
  assert.deepEqual(UI.rectFor(grid, { x: 190, y: 170 }, { x: 110, y: 120 }), { x: 0.1, y: 0.125, w: 0.1, h: 0.125 }, "dragged the other way");
  assert.deepEqual(UI.rectFor(grid, { x: 520, y: 420 }, { x: 520, y: 420 }), { x: 0.5, y: 0.5, w: 0.05, h: 0.0625 }, "a press without a drag: one square");
  assert.deepEqual(UI.rectFor(grid, { x: -500, y: -500 }, { x: 99999, y: 99999 }), { x: 0, y: 0, w: 1, h: 1 }, "outside the picture: the nearest square");
  // an aligned grid with part squares at every edge: only whole squares, and never past the picture
  const cal = { width: 1000, height: 800, squareSizePx: 48.5, offsetXPx: 14.55, offsetYPx: 29.1 }, serverGrid = { width: 1000, height: 800, squareSizePx: 48.5, offsetXPx: 14.55, offsetYPx: 29.1 };
  const blank = Exploration.empty(serverGrid), every = Array.from({ length: blank.cols * blank.rows }, (_, i) => i);
  for (const [a, b, want] of [[{ x: 0, y: 0 }, { x: 70, y: 40 }, [0, 1]], [{ x: 990, y: 790 }, { x: 900, y: 700 }, [blank.cols * (blank.rows - 2) + blank.cols - 2, blank.cols * (blank.rows - 2) + blank.cols - 1, blank.cols * blank.rows - 2, blank.cols * blank.rows - 1]], [{ x: 0, y: 0 }, { x: 1000, y: 800 }, every]]) {
    const rect = UI.rectFor(cal, a, b), patches = RevealAreas.validate([{ kind: "hide", rect }]);
    const left = new Set(RevealAreas.apply({ patches, seen: every, explored: blank, grid: serverGrid }).seen);
    assert.deepEqual(every.filter(i => !left.has(i)), want);
  }
  for (const bad of [null, { ...grid, squareSizePx: 0 }, { ...grid, squareSizePx: 5000 }, { ...grid, width: NaN }]) assert.equal(UI.rectFor(bad, { x: 1, y: 1 }, { x: 2, y: 2 }), null);
  assert.equal(UI.countText(3), "Hand-made areas: 3");
});

test("Hide an area: the next drag makes one rectangle and sends it; the press is nobody else's; Esc and a lost pointer send nothing", () => {
  const p = page();
  const idle = p.pointer("pointerdown", 110, 120);
  assert.ok(!idle.stopped && !idle.prevented, "with neither button pressed the map is left alone");
  assert.ok(!p.key("Escape").stopped);
  p.click("areaHide");
  assert.equal(p.mode(), "hide");
  assert.equal(p.el.areaHide.attrs["aria-pressed"], "true"); assert.equal(p.el.areaReveal.attrs["aria-pressed"], "false");
  assert.ok(p.el.stage.classList.contains("area-drawing"));
  assert.equal(p.el.areaStatus.textContent, "Drag a rectangle on the map. Esc cancels.");
  const down = p.pointer("pointerdown", 110, 120);
  assert.ok(down.stopped && down.prevented, "no token is picked up and the map is not dragged");
  assert.deepEqual(p.captured, [1]);
  assert.deepEqual(p.marks(), [["hide draft", "Hidden", "100px", "100px", "50px", "50px"]]);
  p.pointer("pointermove", 190, 170);
  assert.deepEqual(p.marks(), [["hide draft", "Hidden", "100px", "100px", "100px", "100px"]]);
  p.pointer("pointermove", 500, 500, { pointerId: 2 });
  assert.ok(p.pointer("pointerdown", 500, 500, { pointerId: 2 }).stopped, "a second finger starts nothing");
  p.pointer("pointerup", 500, 500, { pointerId: 2 });
  assert.deepEqual(p.sent, []);
  p.pointer("pointerup", 190, 170);
  assert.deepEqual(JSON.parse(JSON.stringify(p.sent)), [{ type: "revealAreaAdd", map: "/m", patch: HIDE }]);
  assert.deepEqual(RevealAreas.validate([JSON.parse(JSON.stringify(p.sent[0].patch))]), [HIDE], "as it arrives at the server, the engine takes it");
  assert.equal(p.mode(), null, "one rectangle for one press of the button");
  assert.equal(p.el.areaHide.attrs["aria-pressed"], "false"); assert.ok(!p.el.stage.classList.contains("area-drawing"));
  assert.deepEqual(p.marks(), [], "the draft is gone; the saved one comes with the server's answer");
  assert.ok(!p.pointer("pointerdown", 110, 120).stopped);
  // Reveal, cancelled three ways
  p.click("areaReveal"); assert.equal(p.mode(), "reveal");
  p.click("areaReveal"); assert.equal(p.mode(), null, "the same button again");
  p.click("areaReveal");
  p.pointer("pointerdown", 520, 420);
  const esc = p.key("Escape");
  assert.ok(esc.stopped && esc.prevented);
  assert.equal(p.mode(), null);
  p.pointer("pointerup", 520, 420);
  p.click("areaReveal");
  p.pointer("pointerdown", 520, 420); p.pointer("pointercancel", 520, 420); p.pointer("pointerup", 520, 420);
  assert.equal(p.mode(), "reveal", "a lost pointer: the next drag still counts");
  p.pointer("pointerdown", 520, 420); p.pointer("pointerup", 520, 420);
  assert.deepEqual(JSON.parse(JSON.stringify(p.sent.slice(1))), [{ type: "revealAreaAdd", map: "/m", patch: REVEAL }]);
});

test("one way of dragging on the map at a time: Measure, the two-click alignment and the wall editor", () => {
  const p = page();
  p.click("rulerBtn");
  assert.equal(p.ctx.Ruler.isOn(), true);
  p.click("areaHide");
  assert.equal(p.ctx.Ruler.isOn(), false, "starting an area ends measuring");
  assert.equal(p.mode(), "hide");
  p.click("rulerBtn");
  assert.equal(p.mode(), null, "and measuring ends the area");
  assert.equal(p.ctx.Ruler.isOn(), true);
  const down = p.pointer("pointerdown", 110, 120);
  assert.ok(down.stopped);
  p.pointer("pointerup", 110, 120);
  assert.deepEqual(p.sent, [], "that drag was the ruler's");
  p.click("rulerBtn");
  // while two crossings are being clicked, neither button starts
  p.click("gridClickStart");
  p.click("areaReveal");
  assert.equal(p.mode(), null);
  assert.deepEqual(p.toasts, ["Close the wall editor or finish lining up the grid first."]);
  p.key("Escape");
  // an open wall editor refuses it too, and opening either ends it
  p.ctx.MapEditorPanel = { session: {}, roomShown() {}, configurationLoaded() {} };
  p.click("areaHide");
  assert.equal(p.mode(), null);
  p.ctx.MapEditorPanel.session = null;
  for (const id of ["mapEditorOpen", "gridClickStart"]) {
    p.click("areaHide");
    assert.equal(p.mode(), "hide");
    p.click(id);
    assert.equal(p.mode(), null, id);
    p.key("Escape");
  }
  assert.deepEqual(p.sent, []);
});

test("the list: a count, Remove last, Clear all, and a flat outline for each area on the DM's screen only", () => {
  const p = page({ areas: [HIDE, REVEAL] });
  assert.equal(p.el.areaCount.textContent, "Hand-made areas: 2");
  assert.deepEqual([p.el.areaUndo.disabled, p.el.areaClear.disabled], [false, false]);
  assert.deepEqual(p.marks(), [["hide", "Hidden", "100px", "100px", "100px", "100px"], ["reveal", "Revealed", "500px", "400px", "50px", "50px"]]);
  const mark = p.el.board.children.find(c => c.attrs.id === "areaMarks").children[0];
  assert.deepEqual([mark.style.borderWidth, mark.style.fontSize], ["1px", "6px"], "at twice the size the outline is drawn half as thick, so it looks the same");
  p.click("areaUndo");
  assert.deepEqual(JSON.parse(JSON.stringify(p.sent)), [{ type: "revealAreaRemove", map: "/m", index: 1 }]);
  p.yes = false; p.click("areaClear");
  assert.equal(p.sent.length, 1, "not without a yes");
  assert.match(p.asked[0], /^Clear all hand-made areas on this map\?/);
  p.yes = true; p.click("areaClear");
  assert.deepEqual(JSON.parse(JSON.stringify(p.sent[1])), { type: "revealAreasClear", map: "/m" });
  p.areas(null);
  assert.equal(p.el.areaCount.textContent, "Hand-made areas: 0");
  assert.deepEqual([p.el.areaUndo.disabled, p.el.areaClear.disabled], [true, true]);
  assert.deepEqual(p.marks(), []);
  p.click("areaUndo"); p.click("areaClear");
  assert.equal(p.sent.length, 2);
  // a player's page: nothing starts, nothing is drawn, nothing is sent
  const q = page({ dm: false, areas: [HIDE] });
  assert.equal(q.marks(), null);
  assert.equal(q.el.areaCount.textContent, "Hand-made areas: 0");
  q.click("areaHide");
  assert.equal(q.mode(), null);
  assert.ok(!q.pointer("pointerdown", 110, 120).stopped);
  q.click("areaUndo"); q.click("areaClear");
  assert.deepEqual(q.sent, []);
});

test("starting two-click alignment or either hand-made area dismisses the monster card", () => {
  const p = page();
  let calls = 0;
  p.ctx.dismissMonsterPanel = () => { calls++; };
  p.click("gridClickStart");
  assert.equal(calls, 1);
  p.click("gridClickCancel");
  assert.equal(calls, 1);
  for (const id of ["areaReveal", "areaHide"]) {
    const before = calls;
    p.click(id);
    assert.equal(calls, before + 1, id);
    p.click(id);
    assert.equal(calls, before + 1, id + " off");
  }
});
