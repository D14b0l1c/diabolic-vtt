// Run from repository root: node --test app/tests/ruler-panel.test.js
// The Measure button and the line it draws. The page's own files (ruler-core.js, ruler.js, and the grid alignment files it
// has to stay out of the way of) are loaded into a context with stand-in page pieces. No browser: what a real browser does
// with a stopped event, a captured pointer or the drawn line is not run here.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const MapGrid = require("../engine/map-grid");

const client = path.join(__dirname, "..", "client");
const read = name => fs.readFileSync(path.join(client, name), "utf8");
const html = read("index.html");
const IDS = ["gridSquarePx", "gridOffsetX", "gridOffsetY", "gridAlignmentSave", "gridAlignmentReset", "gridAlignmentStatus", "gridClickSquares", "gridClickStart", "gridClickCancel",
  "stage", "board", "map", "tokens", "rulerBtn", "mapEditorOpen", "sheet"];

// A 1000 x 800 picture, 20 squares across (50 pixel squares) unless the room has a saved alignment. box: where the picture
// is on screen; the stage's own box starts at 0,0.
function page({ calibration, box = { left: 0, top: 0, width: 1000, height: 800 } } = {}) {
  const p = { box, sent: [], fetched: [], toasts: [], keys: [], captured: [], active: { tagName: "BODY" } };
  const element = id => {
    let value = "";
    const attrs = {}, classes = new Set();
    const el = { id, tagName: "DIV", textContent: "", hidden: false, disabled: false, style: {}, children: [], listeners: [], attrs,
      get value() { return value; }, set value(v) { value = String(v); },
      focus() {}, setAttribute(k, v) { attrs[k] = String(v); },
      classList: { toggle(c, on) { if (on) classes.add(c); else classes.delete(c); }, contains: c => classes.has(c) },
      addEventListener(type, fn, capture) { el.listeners.push({ type, fn, capture }); },
      appendChild(child) { el.children.push(child); child.remove = () => { el.children = el.children.filter(c => c !== child); }; },
      setPointerCapture(pointerId) { p.captured.push(pointerId); },
      getBoundingClientRect: () => id === "stage" ? { left: 0, top: 0, width: 1200, height: 900 } : { ...p.box, right: p.box.left + p.box.width, bottom: p.box.top + p.box.height } };
    return el;
  };
  p.el = Object.fromEntries(IDS.map(id => [id, element(id)]));
  p.el.gridClickSquares.value = 1; p.el.sheet.hidden = true;
  p.catalog = { maps: [{ url: "/m", ...(calibration ? { calibration } : {}) }] };
  const ctx = p.ctx = vm.createContext({
    MapGrid, catalog: p.catalog, me: { role: "dm", name: "Test DM" }, console,
    $: sel => p.el[sel.slice(1)], isDM: () => true, viewMap: () => "/m", W: () => 1000, Hh: () => 800, cols: () => 20,
    drawGrid: () => { ctx.paintGridAlignment(true); }, renderTokens: () => {}, toast: text => { p.toasts.push(text); },
    send: a => { p.sent.push(a); }, fetch: async (url, options) => { p.fetched.push({ url, options }); return { ok: true, json: async () => ({}), text: async () => "" }; },
    document: { get activeElement() { return p.active; }, createElement: tag => element(tag), createElementNS: (ns, tag) => element(tag),
      addEventListener: (type, fn, capture) => p.keys.push({ type, fn, capture }) },
  });
  for (const file of ["grid-click-align.js", "grid-alignment.js", "ruler-core.js", "ruler.js"]) vm.runInContext(read(file), ctx);
  ctx.refreshGridAlignment("/m");
  const event = (type, more) => { const e = { type, stopped: false, prevented: false, target: { closest: () => null }, preventDefault() { e.prevented = true; }, stopImmediatePropagation() { e.stopped = true; }, stopPropagation() { e.stopped = true; }, ...more }; return e; };
  // an event on the stage at a place on screen, given to every listener registered there, as long as none stops it
  p.pointer = (type, clientX, clientY, more) => {
    const e = event(type, { clientX, clientY, pointerType: "mouse", button: 0, pointerId: 1, ...more });
    for (const l of p.el.stage.listeners.filter(l => l.type === type)) { if (e.stopped) break; l.fn(e); }
    return e;
  };
  p.key = (key, more) => { const e = event("keydown", { key, ...more }); for (const l of p.keys.filter(l => l.type === "keydown")) { if (e.stopped) break; l.fn(e); } return e; };
  p.click = id => { if (p.el[id].onclick) p.el[id].onclick(); for (const l of p.el[id].listeners.filter(l => l.type === "click")) l.fn({}); };
  p.on = () => ctx.Ruler.isOn();
  p.overlay = () => p.el.stage.children.find(c => c.attrs.id === "rulerOverlay");
  p.label = () => p.el.stage.children.find(c => c.attrs.id === "rulerLabel");
  p.shown = () => !!p.overlay() && p.overlay().style.display !== "none" && p.label().style.display !== "none";
  p.line = () => { const a = p.overlay().children[0].attrs; return [a.x1, a.y1, a.x2, a.y2].map(Number); };
  return p;
}

test("index.html has the Measure button for everyone, and loads the arithmetic before the page file", () => {
  assert.match(html, /<button id="rulerBtn" class="mini" type="button" aria-pressed="false" title="[^"]+">Measure<\/button>/);
  assert.equal(html.split('id="rulerBtn"').length, 2, "once");
  const dock = html.slice(html.indexOf('<div id="dock">'), html.indexOf('<div id="stage">'));
  assert.ok(dock.includes('id="rulerBtn"'), "above the map, where the DM and the players both have it");
  assert.doesNotMatch(dock.replace(/<div id="dmMode" class="dm-only"[\s\S]*?<\/div>/, ""), /dm-only/, "only the DM's mode switch (dm-modes.js) is the DM's");
  const core = html.indexOf('<script src="ruler-core.js"></script>'), file = html.indexOf('<script src="ruler.js"></script>');
  assert.ok(core > 0 && file > core, "ruler-core.js comes before ruler.js");
  for (const earlier of ["app.js", "grid-alignment.js", "map-editor.js", "/engine/map-grid.js"]) assert.ok(html.indexOf(`<script src="${earlier}"></script>`) < file, earlier + " is loaded first");
  const css = read("style.css");
  assert.match(css, /#rulerOverlay \{[^}]*pointer-events: none;[^}]*\}/, "the line never takes a press itself");
  assert.match(css, /#rulerLabel \{[^}]*pointer-events: none;[^}]*\}/);
});

test("with Measure off, the ruler leaves every press and key alone", () => {
  const p = page();
  assert.equal(p.on(), false); assert.equal(p.el.rulerBtn.attrs["aria-pressed"], undefined);
  const down = p.pointer("pointerdown", 130, 95);
  assert.ok(!down.stopped && !down.prevented, "the press goes on to the map and the tokens");
  p.pointer("pointermove", 400, 95); p.pointer("pointerup", 400, 95);
  assert.equal(p.overlay(), undefined, "nothing was drawn");
  const esc = p.key("Escape");
  assert.ok(!esc.stopped && !esc.prevented, "Escape still lets go of a token");
  assert.deepEqual(p.captured, []);
});

test("press and drag draws a line between square centres with its length, and letting go clears it", () => {
  const p = page();
  p.click("rulerBtn");
  assert.equal(p.on(), true); assert.equal(p.el.rulerBtn.attrs["aria-pressed"], "true");
  assert.ok(p.el.rulerBtn.classList.contains("on") && p.el.stage.classList.contains("measuring"));
  assert.equal(p.el.stage.listeners.filter(l => l.type === "pointerdown" && l.capture === true).length, 2, "heard before the map's and the tokens' own handlers, after the alignment's");
  const down = p.pointer("pointerdown", 60, 70);
  assert.ok(down.stopped && down.prevented, "no token is picked up and the map is not dragged");
  assert.deepEqual(p.captured, [1]);
  assert.ok(p.shown()); assert.equal(p.label().textContent, "0 ft (0 squares)");
  p.pointer("pointermove", 370, 80);
  assert.equal(p.label().textContent, "30 ft (6 squares)");
  assert.deepEqual(p.line(), [75, 75, 375, 75]);
  p.pointer("pointermove", 370, 230);
  assert.equal(p.label().textContent, "30 ft (6 squares)", "6 across and 3 down");
  assert.deepEqual(p.line(), [75, 75, 375, 225]);
  p.pointer("pointermove", 99999, 99999);
  assert.deepEqual(p.line(), [75, 75, 975, 775], "outside the picture: the nearest square");
  p.pointer("pointermove", 500, 500, { pointerId: 2 });
  assert.deepEqual(p.line(), [75, 75, 975, 775], "another pointer does not move the line");
  const second = p.pointer("pointerdown", 500, 500, { pointerId: 2 });
  assert.ok(second.stopped, "a second finger starts nothing");
  assert.deepEqual(p.captured, [1]);
  p.pointer("pointerup", 500, 500, { pointerId: 2 });
  assert.ok(p.shown(), "and lifting it does not end the line");
  p.pointer("pointerup", 370, 230);
  assert.ok(!p.shown(), "cleared");
  assert.equal(p.on(), true, "still measuring: the next press starts a new line");
  p.pointer("pointerdown", 25, 25); p.pointer("pointermove", 225, 225);
  assert.equal(p.label().textContent, "20 ft (4 squares)");
  p.pointer("pointercancel", 225, 225);
  assert.ok(!p.shown());
  assert.deepEqual(p.sent, [], "nothing is sent");
  assert.deepEqual(p.fetched, []);
});

test("the line follows the picture when it is zoomed and moved, and uses the room's saved alignment", () => {
  const p = page({ calibration: { squareSizePx: 40, offsetXPx: 10, offsetYPx: 15 }, box: { left: 120, top: 40, width: 500, height: 400 } });
  p.click("rulerBtn");
  // picture points (12, 17) and (205, 100), shown at half size
  p.pointer("pointerdown", 126, 48.5, { pointerType: "touch" });
  p.pointer("pointermove", 222.5, 90, { pointerType: "touch" });
  assert.equal(p.label().textContent, "20 ft (4 squares)");
  assert.deepEqual(p.line(), [135, 57.5, 215, 97.5], "square centres (30, 35) and (190, 115) on screen");
  // zoomed in the middle of a measurement: the start stays on its square
  p.box = { left: 0, top: 0, width: 1000, height: 800 };
  for (const l of p.el.stage.listeners.filter(l => l.type === "wheel")) l.fn({});
  assert.deepEqual(p.line().slice(0, 2), [30, 35]);
});

test("a press on the panels over the map, a door marker or another mouse button is not taken", () => {
  const p = page();
  p.click("rulerBtn");
  for (const part of ["#initBar", "#tokCard", "#roomJump", "#drawerBtn", "#heroPreviewBanner", ".door-marker"]) {
    const e = p.pointer("pointerdown", 100, 100, { target: { closest: list => list.split(",").includes(part) ? {} : null } });
    assert.ok(!e.stopped && !e.prevented, part);
  }
  const right = p.pointer("pointerdown", 100, 100, { button: 2 });
  assert.ok(!right.stopped && !right.prevented, "the token menu still opens");
  assert.equal(p.overlay(), undefined);
});

test("M switches measuring on and off and Esc leaves it, but not while typing", () => {
  const p = page();
  const m = p.key("m");
  assert.ok(m.prevented); assert.equal(p.on(), true);
  p.key("M"); assert.equal(p.on(), false);
  p.active = { tagName: "INPUT" };
  const typed = p.key("m");
  assert.ok(!typed.prevented); assert.equal(p.on(), false, "an m typed in a field is a letter");
  for (const tagName of ["TEXTAREA", "SELECT"]) { p.active = { tagName }; p.key("m"); assert.equal(p.on(), false); }
  p.active = { tagName: "DIV", isContentEditable: true }; p.key("m"); assert.equal(p.on(), false);
  p.active = { tagName: "BODY" };
  p.key("m", { ctrlKey: true }); assert.equal(p.on(), false, "Ctrl+M is the browser's");
  p.el.sheet.hidden = false; p.key("m"); assert.equal(p.on(), false, "not with a character sheet open");
  p.el.sheet.hidden = true;
  p.key("m"); assert.equal(p.on(), true);
  p.pointer("pointerdown", 25, 25); p.pointer("pointermove", 225, 25);
  const esc = p.key("Escape");
  assert.ok(esc.stopped && esc.prevented, "this Escape only leaves measuring");
  assert.equal(p.on(), false); assert.ok(!p.shown());
  assert.equal(p.el.rulerBtn.attrs["aria-pressed"], "false"); assert.ok(!p.el.stage.classList.contains("measuring"));
  const after = p.pointer("pointerdown", 25, 25);
  assert.ok(!after.stopped, "presses belong to the map again");
});

test("measuring is off while the two-click alignment is open", () => {
  const p = page();
  p.click("rulerBtn"); assert.equal(p.on(), true);
  p.click("gridClickStart");
  assert.equal(p.on(), false, "starting the alignment ends measuring");
  assert.equal(vm.runInContext("clickAlign !== null", p.ctx), true);
  p.click("rulerBtn");
  assert.equal(p.on(), false, "and it cannot be switched on meanwhile");
  assert.deepEqual(p.toasts, ["Close the wall editor or finish lining up the grid first."]);
  p.key("m"); assert.equal(p.on(), false);
  p.pointer("pointerdown", 100, 100);
  assert.equal(p.el.gridAlignmentStatus.textContent, "Now click the second crossing.", "the click went to the alignment");
  assert.equal(p.overlay(), undefined);
  p.click("gridClickCancel");
  p.click("rulerBtn"); assert.equal(p.on(), true, "available again afterwards");
});

test("measuring is off while the wall editor is open", () => {
  const p = page();
  p.click("rulerBtn");
  p.click("mapEditorOpen");
  assert.equal(p.on(), false, "pressing Edit walls and lights ends measuring");
  p.ctx.MapEditorPanel = { session: {} };
  p.click("rulerBtn"); p.key("m");
  assert.equal(p.on(), false);
  // the editor opened some other way while measuring: the next press ends measuring and goes to the editor
  p.ctx.MapEditorPanel.session = null;
  p.click("rulerBtn"); assert.equal(p.on(), true);
  p.ctx.MapEditorPanel.session = {};
  const e = p.pointer("pointerdown", 100, 100);
  assert.ok(!e.stopped && !e.prevented);
  assert.equal(p.on(), false); assert.equal(p.overlay(), undefined);
});
