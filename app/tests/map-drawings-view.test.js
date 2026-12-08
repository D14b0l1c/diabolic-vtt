// Run from repository root: node --test app/tests/map-drawings-view.test.js
// Sketches on the page: the layer everyone has them drawn in and the DM's "Sketch on the map" tools. The page's own file
// (map-drawings-view.js) is loaded into a context with stand-in page pieces, after grid-style.js and the module as the page
// loads them. No browser: what a real browser does with a stopped event, a captured pointer, the layout or the look of a
// stroke is not run here.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const client = path.join(__dirname, "..", "client");
const read = name => fs.readFileSync(path.join(client, name), "utf8");
const html = read("index.html"), source = read("map-drawings-view.js"), css = read("style.css");
const moduleSource = fs.readFileSync(path.join(__dirname, "..", "engine", "map-drawings.js"), "utf8");
const TOOLS = { line: "sketchLine", arrow: "sketchArrow", path: "sketchFreehand", rect: "sketchBox", circle: "sketchCircle", text: "sketchLabel" };
const IDS = ["stage", "board", "map", "tokens", "sheet", ...Object.values(TOOLS), "sketchColour", "sketchShown", "sketchUndo", "sketchClear", "sketchRemove", "sketchStatus",
  "sketchLabelForm", "sketchLabelText", "sketchLabelCancel", "mapEditorOpen", "gridClickStart", "rulerBtn", "areaReveal", "areaHide", "mapPinAdd"];
const HEX = { white: "#fff", black: "#000", cyan: "#64dfff", orange: "#ff7a1a", blue: "#6d8cff", green: "#4cff7a" };
const MARKUP = `<img src=x onerror="a(1)"> & <b>b</b>`;
const REFUSED = "Close the wall editor or finish lining up the grid first.";

// A 1000 x 800 picture shown at its own size with its corner at the stage's corner, squares of 50 pixels.
function page({ role = "dm", drawings } = {}) {
  const p = { sent: [], toasts: [], keys: [], markupSet: [], captured: [], confirmed: true, measuring: false, drawingArea: false, placingPin: false, refuse: false,
    rect: { left: 0, top: 0, width: 1000, height: 800 } };
  const element = (id, tagName = "DIV") => {
    const attrs = {}, classes = new Set();
    let text = "";
    const el = { id, tagName, hidden: false, disabled: false, value: "", checked: false, style: {}, children: [], listeners: [], attrs, parentNode: null,
      get textContent() { return text; }, set textContent(v) { text = String(v); },
      set innerHTML(v) { p.markupSet.push(v); }, set outerHTML(v) { p.markupSet.push(v); }, insertAdjacentHTML(where, v) { p.markupSet.push(v); },
      focus() { p.focused = el; }, setAttribute(k, v) { attrs[k] = String(v); },
      classList: { toggle(c, on) { if (on) classes.add(c); else classes.delete(c); }, contains: c => classes.has(c) },
      addEventListener(type, fn, capture) { el.listeners.push({ type, fn, capture }); },
      appendChild(child) { el.children.push(child); child.parentNode = el; },
      insertBefore(child, before) { el.children.splice(el.children.indexOf(before), 0, child); child.parentNode = el; },
      replaceChildren(...list) { for (const c of el.children) c.parentNode = null; el.children = list; for (const c of list) c.parentNode = el; },
      setPointerCapture(pointerId) { p.captured.push(pointerId); },
      getBoundingClientRect: () => ({ ...p.rect, right: p.rect.left + p.rect.width, bottom: p.rect.top + p.rect.height }),
      // an event given to this piece's own listeners, as long as none stops it at once
      fire(type, more) {
        const e = { type, stopped: false, halted: false, prevented: false, target: { closest: () => null }, pointerType: "mouse", button: 0, pointerId: 1,
          preventDefault() { e.prevented = true; }, stopPropagation() { e.stopped = true; }, stopImmediatePropagation() { e.stopped = e.halted = true; }, ...more };
        if (typeof el["on" + type] === "function") el["on" + type](e);
        for (const l of el.listeners.filter(l => l.type === type)) { if (e.halted) break; l.fn(e); }
        return e;
      } };
    return el;
  };
  p.el = Object.fromEntries(IDS.map(id => [id, element(id)]));
  p.el.board.appendChild(p.el.map); p.el.board.appendChild(p.el.tokens);
  p.el.sketchColour.value = "orange"; p.el.sketchShown.checked = true; p.el.sketchLabelForm.hidden = true; p.el.sheet.hidden = true; // as in index.html
  for (const id of ["sketchUndo", "sketchClear", "sketchRemove"]) p.el[id].disabled = true;
  const doc = { activeElement: null, addEventListener: (type, fn, capture) => p.keys.push({ type, fn, capture }),
    createElementNS: (ns, tag) => { const el = element(undefined, tag); el.ns = ns; return el; },
    createElement: () => { throw Error("an HTML element was made"); } };
  const ctx = p.ctx = vm.createContext({
    console, state: { drawings: drawings === undefined ? undefined : { "/m": drawings } }, document: doc,
    $: sel => p.el[sel.slice(1)], isDM: () => role === "dm", viewMap: () => p.map || "/m", cell: () => 50, W: () => 1000, Hh: () => 800,
    toast: text => { p.toasts.push(text); }, confirm: text => { p.asked = text; return p.confirmed; },
    sendTold: async a => { p.sent.push(JSON.parse(JSON.stringify(a))); return { ok: !p.refuse }; },
    Ruler: { isOn: () => p.measuring, set: on => { p.measuring = on; } },
    RevealAreasPanel: { cancel: () => { p.drawingArea = false; }, mode: () => p.drawingArea ? "hide" : null },
    MapPinsView: { isPlacing: () => p.placingPin, setPlacing: on => { p.placingPin = on; } },
  });
  for (const text of [read("grid-style.js"), moduleSource, source]) vm.runInContext(text, ctx);
  p.view = ctx.MapDrawingsView; p.doc = doc;
  p.set = list => { ctx.state = { drawings: list ? { "/m": list } : undefined }; p.view.render(); };
  p.layer = () => p.el.board.children.find(c => c.attrs.id === "mapSketches");
  p.shapes = () => p.layer().children;
  p.key = (key, more) => { const e = { key, prevented: false, halted: false, preventDefault() { e.prevented = true; }, stopImmediatePropagation() { e.halted = true; }, stopPropagation() {}, ...more }; for (const l of p.keys.filter(l => l.type === "keydown")) { if (e.halted) break; l.fn(e); } return e; };
  p.settle = () => new Promise(r => setImmediate(r)); // the answer to a sent action has been handled
  // the module as the page has it, asked with values of the page's own
  p.module = (call, ...args) => JSON.parse(vm.runInContext("JSON.stringify(MapDrawings." + call + "(..." + JSON.stringify(args) + "))", ctx));
  p.takes = drawing => p.module("validate", [{ ...drawing, id: "x" }]).length === 1;
  p.tool = kind => p.el[TOOLS[kind]].fire("click");
  // press, drag through the points and let go, in screen pixels
  p.stroke = (points, more) => {
    const at = ([clientX, clientY]) => ({ clientX, clientY, ...more });
    const down = p.el.stage.fire("pointerdown", at(points[0]));
    for (const q of points.slice(1)) p.el.stage.fire("pointermove", at(q));
    p.el.stage.fire("pointerup", at(points.at(-1)));
    return down;
  };
  p.click = (x, y, more) => { p.el.stage.fire("pointerdown", { clientX: x, clientY: y, ...more }); return p.el.stage.fire("click", { clientX: x, clientY: y, ...more }); };
  p.view.render();
  return p;
}
const pt = (x, y) => ({ x, y });
const all = () => [
  { id: "d-line", kind: "line", points: [pt(0.1, 0.1), pt(0.3, 0.1)], colour: "white", shown: true },
  { id: "d-arrow", kind: "arrow", points: [pt(0.1, 0.25), pt(0.3, 0.25)], colour: "black", shown: true },
  { id: "d-path", kind: "path", points: [pt(0.5, 0.1), pt(0.6, 0.2), pt(0.7, 0.1)], colour: "cyan", shown: true },
  { id: "d-rect", kind: "rect", points: [pt(0.9, 0.75), pt(0.7, 0.5)], colour: "orange", shown: true },
  { id: "d-circle", kind: "circle", centre: pt(0.3, 0.75), radius: 0.1, colour: "blue", shown: true },
  { id: "d-text", kind: "text", point: pt(0.5, 0.5), text: MARKUP, colour: "green", shown: true }];
const forPlayer = list => list.map(({ shown, ...d }) => d); // as the server sends them to a player

test("index.html has Sketch on the map in the DM's Map tab and loads the module and the file after the map tools", () => {
  const tab = html.slice(html.indexOf('<div class="tab dm-only" data-tab="map">'), html.indexOf('<div class="tab chat"'));
  const block = tab.slice(tab.indexOf('<div id="sketchTools">'), tab.indexOf('<div id="mapEditor">'));
  assert.ok(block.startsWith('<div id="sketchTools"><b>Sketch on the map</b>'), "in the Map tab, before the wall editor");
  for (const [id, name] of [["sketchLine", "Line"], ["sketchArrow", "Arrow"], ["sketchFreehand", "Freehand"], ["sketchBox", "Box"], ["sketchCircle", "Circle"], ["sketchLabel", "Label"]])
    assert.match(block, new RegExp(`<button id="${id}" class="mini" type="button" aria-pressed="false" title="[^"]+">${name}</button>`));
  assert.match(block, /<select id="sketchColour"[^>]*>(<option value="[a-z]+"( selected)?>[A-Z][a-z]+<\/option>){6}<\/select>/);
  assert.deepEqual([...block.matchAll(/<option value="([a-z]+)"/g)].map(m => m[1]), Object.keys(HEX), "the six colour names of grid-style.js");
  assert.deepEqual(require("../client/grid-style.js").colours().map(c => [c.name, c.hex]), Object.entries(HEX));
  for (const part of ['<input type="checkbox" id="sketchShown" checked> Show to players', '<form id="sketchLabelForm" hidden>', '<input id="sketchLabelText" maxlength="40"', '<button id="sketchLabelAdd" class="mini" type="submit">Add label</button>',
    '<button id="sketchUndo" class="mini" type="button" disabled>Remove last</button>', '<button id="sketchClear" class="mini" type="button" disabled>Clear all</button>', '<button id="sketchRemove" class="mini" type="button" disabled>Remove selected</button>'])
    assert.ok(block.includes(part), part);
  for (const id of IDS.filter(id => id.startsWith("sketch"))) assert.equal(html.split(`id="${id}"`).length, 2, id + ": once");
  const engine = html.indexOf('<script src="/engine/map-drawings.js"></script>'), file = html.indexOf('<script src="map-drawings-view.js"></script>');
  for (const earlier of ['"grid-style.js"', '"/engine/map-grid.js"', '"/engine/exploration.js"']) assert.ok(html.indexOf(`<script src=${earlier}></script>`) < engine && html.indexOf(`<script src=${earlier}></script>`) > 0, earlier + " is loaded before the module");
  assert.ok(engine < file);
  for (const earlier of ["app.js", "grid-alignment.js", "map-editor.js", "ruler.js", "reveal-areas.js", "map-pins-view.js", "player.js"]) assert.ok(html.indexOf(`<script src="${earlier}"></script>`) < file, earlier + " is loaded first");
  assert.match(read("app.js"), /if \(typeof MapDrawingsView === "object"\) MapDrawingsView\.render\(\);/, "drawn again whenever the tokens are");
  assert.match(css, /#mapSketches \{[^}]*pointer-events: none;[^}]*\}/, "the layer never takes a press");
  for (const rule of css.match(/[^{}\n]*(?:mapSketches|sketch)[^{}]*\{[^}]*\}/g)) assert.doesNotMatch(rule, /shadow|gradient|filter|animation|transition|blur/, "flat: " + rule);
  assert.doesNotMatch(source, /innerHTML|outerHTML|insertAdjacentHTML|document\.write|createContextualFragment|DOMParser/, "nothing is written into the page as HTML");
  assert.doesNotMatch(source, /prompt\(|alert\(/, "the label's text is asked for in the panel");
  assert.doesNotMatch(source, /[Gg]radient|shadow|animat|transition|<defs|feGaussian|"filter"|"mask"|"marker/, "flat lines only");
});

test("everyone has the sketches drawn in one SVG layer under the tokens, flat, in the named colours, a label as text only", () => {
  const p = page({ role: "player" });
  const layer = p.layer();
  assert.deepEqual([layer.tagName, layer.ns, layer.attrs.viewBox, layer.attrs.preserveAspectRatio], ["svg", "http://www.w3.org/2000/svg", "0 0 1000 800", "none"]);
  assert.deepEqual(p.el.board.children.map(c => c.id || c.attrs.id), ["map", "mapSketches", "tokens"], "over the picture, under the tokens' layer");
  assert.deepEqual(p.shapes(), [], "no sketches: an empty layer");
  p.set(forPlayer(all()));
  const [line, arrow, path, rect, circle, text] = p.shapes();
  assert.deepEqual(p.shapes().map(s => s.tagName), ["line", "path", "polyline", "rect", "circle", "text"]);
  for (const s of p.shapes()) assert.equal(s.ns, "http://www.w3.org/2000/svg");
  assert.deepEqual(p.shapes().map(s => s.tagName === "text" ? s.attrs.fill : s.attrs.stroke), Object.values(HEX), "GridStyle's own colour values");
  for (const s of [line, arrow, path, rect, circle]) {
    assert.deepEqual([s.attrs.fill, s.attrs["stroke-width"], s.attrs["vector-effect"], s.attrs["stroke-dasharray"]], ["none", "3", "non-scaling-stroke", undefined], s.tagName + ": as thick on screen at any zoom, not dashed");
    assert.deepEqual(Object.keys(s.attrs).filter(k => /filter|mask|marker|opacity|style|class/.test(k)), [], s.tagName);
  }
  const a = line.attrs, r = rect.attrs, c = circle.attrs;
  assert.deepEqual([a.x1, a.y1, a.x2, a.y2], ["100", "80", "300", "80"], "in picture pixels");
  assert.equal(path.attrs.points, "500,80 600,160 700,80");
  assert.deepEqual([r.x, r.y, r.width, r.height], ["700", "400", "200", "200"], "from either pair of opposite corners");
  assert.deepEqual([c.cx, c.cy, c.r], ["300", "600", "100"], "a radius in widths of the picture");
  // the arrow: its line and two flat lines back from the tip, 25 pixels (half a square) long
  const m = arrow.attrs.d.match(/^M 100 200 L 300 200 M ([\d.]+) ([\d.]+) L 300 200 L ([\d.]+) ([\d.]+)$/);
  assert.ok(m, arrow.attrs.d);
  const [x1, y1, x2, y2] = m.slice(1).map(Number);
  assert.ok(Math.abs(Math.hypot(300 - x1, 200 - y1) - 25) < 0.02 && x1 === x2 && Math.abs((y1 + y2) / 2 - 200) < 0.02 && y1 !== y2 && x1 < 300, arrow.attrs.d);
  // the label
  assert.equal(text.textContent, MARKUP);
  assert.deepEqual([text.attrs.x, text.attrs.y, text.attrs["font-size"], text.attrs.stroke, text.attrs["text-anchor"]], ["500", "400", "30", "none", "middle"]);
  assert.deepEqual(text.children, []);
  assert.deepEqual(p.markupSet, [], "nothing was written into the page as HTML");
  // drawn again, in another room, and with lists that are not lists
  p.view.render();
  assert.equal(p.layer(), layer, "one layer, kept"); assert.equal(p.shapes().length, 6);
  p.map = "/other"; p.view.render();
  assert.deepEqual(p.shapes(), [], "another room: its own sketches only");
  p.map = "/m";
  for (const bad of [undefined, null, "drawings", all(), { "/m": "drawings" }, { "/m": [null, 7, { id: 7, kind: "line", points: [pt(0, 0), pt(1, 1)], colour: "white" }, { id: "a", kind: "line", points: [pt(0, 0)], colour: "white" },
    { id: "b", kind: "line", points: [pt(0, 0), pt("1", 1)], colour: "white" }, { id: "c", kind: "line", points: [pt(0, 0), pt(1, 1)], colour: "red" }, { id: "d", kind: "blob", points: [pt(0, 0), pt(1, 1)], colour: "white" },
    { id: "e", kind: "circle", centre: pt(0.5, 0.5), radius: 0, colour: "white" }, { id: "f", kind: "text", point: pt(0.5, 0.5), text: 7, colour: "white" }] }]) {
    p.ctx.state = { drawings: bad }; p.view.render();
    assert.deepEqual(p.shapes(), [], "nothing is drawn of: " + String(JSON.stringify(bad)).slice(0, 60));
  }
  // the tools are the DM's
  p.set(forPlayer(all()));
  p.tool("line");
  assert.equal(p.view.tool(), null); assert.deepEqual(p.toasts, []);
  const press = p.stroke([[100, 100], [400, 400]]);
  assert.ok(!press.stopped && !press.prevented);
  p.click(200, 80);
  assert.equal(p.view.selected(), null, "and so is selecting");
  p.key("Delete"); p.el.sketchUndo.fire("click"); p.el.sketchClear.fire("click"); p.el.sketchRemove.fire("click");
  assert.deepEqual(p.sent, []);
  assert.deepEqual([p.el.sketchUndo.disabled, p.el.sketchClear.disabled, p.el.sketchRemove.disabled], [true, true, true]);
});

test("a sketch that is not shown to players is drawn dashed on the DM's screen", () => {
  const p = page({ drawings: [...all(), ...all().map(d => ({ ...d, id: d.id + "-hidden", shown: false }))] });
  const shapes = p.shapes();
  assert.equal(shapes.length, 12);
  assert.deepEqual(shapes.slice(0, 6).map(s => s.attrs["stroke-dasharray"]), Array(6).fill(undefined), "shown: whole lines");
  assert.deepEqual(shapes.slice(6, 11).map(s => s.attrs["stroke-dasharray"]), Array(5).fill("8 6"));
  const group = shapes[11];
  assert.equal(group.tagName, "g");
  assert.deepEqual(group.children.map(s => s.tagName), ["text", "line"]);
  const [text, line] = group.children;
  assert.deepEqual([line.attrs.stroke, line.attrs["stroke-dasharray"], line.attrs["vector-effect"], line.attrs.fill], [HEX.green, "8 6", "non-scaling-stroke", "none"]);
  assert.equal(line.attrs.y1, line.attrs.y2);
  assert.ok(Number(line.attrs.y1) > Number(text.attrs.y));
  assert.ok(Number(line.attrs.x1) < Number(text.attrs.x) && Number(line.attrs.x2) > Number(text.attrs.x));
  assert.deepEqual(p.markupSet, []);
});

test("private labels keep filled letters and geometric selection, with a separate dashed underline", () => {
  for (const [colour, ink] of Object.entries(HEX)) {
    const label = {...all()[5], colour, shown: false};
    const p = page({drawings: [label]});
    const [text, line] = p.shapes()[0].children;
    assert.deepEqual([text.attrs.fill, text.attrs.stroke, text.attrs["stroke-dasharray"], text.textContent], [ink, "none", undefined, MARKUP]);
    assert.equal(line.attrs.stroke, ink);
    assert.equal(text.attrs["text-decoration"], undefined);
    p.click(500, 400);
    assert.equal(p.view.selected(), label.id);
    const [chosen, underline] = p.shapes()[0].children;
    assert.equal(chosen.attrs["text-decoration"], "underline");
    assert.equal(chosen.attrs.fill, ink);
    assert.equal(chosen.attrs.stroke, "none");
    assert.equal(underline.attrs["stroke-dasharray"], "8 6");
    assert.deepEqual(p.markupSet, []);
    p.set([{...label, shown: true}]);
    assert.equal(p.shapes()[0].tagName, "text");
    assert.equal(p.shapes()[0].attrs["text-decoration"], "underline");
  }
});

test("Line, Arrow, Box and Circle: press, drag and let go makes one sketch in the chosen colour", async () => {
  const p = page({ drawings: [] });
  p.measuring = p.drawingArea = p.placingPin = true;
  p.tool("line");
  assert.equal(p.view.tool(), "line");
  assert.deepEqual([p.measuring, p.drawingArea, p.placingPin], [false, false, false], "measuring, an area by hand and a pin being placed end: all want the next press");
  assert.equal(p.el.sketchLine.attrs["aria-pressed"], "true"); assert.ok(p.el.sketchLine.classList.contains("on") && p.el.stage.classList.contains("sketching"));
  assert.equal(p.el.sketchStatus.textContent, "Line: press on the map, drag and let go. Esc stops.");
  assert.ok(p.el.stage.listeners.some(l => l.type === "pointerdown" && l.capture === true), "heard before the map's and the tokens' own handlers");
  for (const part of ["#initBar", "#tokCard", "#roomJump", "#drawerBtn", "#heroPreviewBanner", ".door-marker"]) {
    const e = p.el.stage.fire("pointerdown", { clientX: 100, clientY: 100, target: { closest: list => list.split(",").includes(part) ? {} : null } });
    assert.ok(!e.stopped && !e.prevented, part + " keeps its own presses");
  }
  assert.ok(!p.el.stage.fire("pointerdown", { clientX: 100, clientY: 100, button: 2 }).stopped);
  const outside = p.el.stage.fire("pointerdown", { clientX: 1100, clientY: 100 });
  assert.ok(outside.stopped); assert.equal(p.el.sketchStatus.textContent, "That press was outside the map picture. Start on the picture.");
  p.el.stage.fire("pointermove", { clientX: 500, clientY: 500 }); p.el.stage.fire("pointerup", { clientX: 500, clientY: 500 });
  assert.deepEqual(p.sent, []);
  // the line: the press is taken, the pointer is held, the sketch is drawn while it is dragged and sent once when it is let go
  const down = p.el.stage.fire("pointerdown", { clientX: 100, clientY: 200, pointerType: "touch" });
  assert.ok(down.prevented && down.halted, "no token is picked up and the map is not dragged");
  assert.deepEqual(p.captured, [1]);
  assert.ok(p.el.stage.fire("pointerdown", { clientX: 700, clientY: 700, pointerId: 2 }).halted, "a second finger does nothing");
  p.el.stage.fire("pointermove", { clientX: 900, clientY: 900, pointerId: 2 });
  p.el.stage.fire("pointermove", { clientX: 300, clientY: 400 });
  const [draft] = p.shapes();
  assert.deepEqual([draft.tagName, draft.attrs.x1, draft.attrs.y1, draft.attrs.x2, draft.attrs.y2, draft.attrs.stroke], ["line", "100", "200", "300", "400", HEX.orange]);
  p.el.stage.fire("pointerup", { clientX: 900, clientY: 900, pointerId: 2 });
  assert.deepEqual(p.sent, []);
  p.el.stage.fire("pointermove", { clientX: 5000, clientY: -40 });
  p.el.stage.fire("pointerup", { clientX: 5000, clientY: -40 });
  assert.deepEqual(p.sent, [{ type: "drawingAdd", map: "/m", drawing: { kind: "line", points: [pt(0.1, 0.25), pt(1, 0)], colour: "orange", shown: true } }], "kept on the picture");
  assert.deepEqual(p.shapes(), [], "the saved sketch comes back from the server");
  assert.equal(p.view.tool(), "line", "the tool stays chosen for the next one");
  // the other three, each in another colour; one tool at a time
  p.sent.length = 0;
  p.tool("arrow"); p.el.sketchColour.value = "cyan";
  assert.deepEqual([p.el.sketchLine.attrs["aria-pressed"], p.el.sketchArrow.attrs["aria-pressed"]], ["false", "true"]);
  p.stroke([[500, 400], [250, 200]]);
  p.tool("rect"); p.el.sketchColour.value = "black"; p.el.sketchShown.checked = false; p.el.sketchShown.fire("change");
  p.stroke([[200, 160], [400, 480], [600, 640]]);
  p.tool("circle"); p.el.sketchColour.value = "green";
  p.el.stage.fire("pointerdown", { clientX: 500, clientY: 400 }); p.el.stage.fire("pointermove", { clientX: 800, clientY: 800 });
  const ring = p.shapes()[0];
  assert.deepEqual([ring.tagName, ring.attrs.cx, ring.attrs.cy, ring.attrs.r, ring.attrs["stroke-dasharray"]], ["circle", "500", "400", "500", "8 6"], "drawn while dragged, dashed as it will not be shown");
  p.el.stage.fire("pointerup", { clientX: 800, clientY: 800 });
  assert.deepEqual(p.sent.map(a => a.drawing), [
    { kind: "arrow", points: [pt(0.5, 0.5), pt(0.25, 0.25)], colour: "cyan", shown: true },
    { kind: "rect", points: [pt(0.2, 0.2), pt(0.6, 0.8)], colour: "black", shown: false },
    { kind: "circle", centre: pt(0.5, 0.5), radius: 0.5, colour: "green", shown: false }]);
  for (const a of p.sent) assert.ok(p.takes(a.drawing), "one the module takes");
  // too short to be anything: a click, and a drag that ends where it began
  p.sent.length = 0;
  for (const kind of ["line", "arrow", "rect", "circle", "path"]) {
    p.tool(kind); p.stroke([[300, 300], [302, 301]]);
    assert.equal(p.el.sketchStatus.textContent, "That was too short to be a sketch. Press, drag and let go.", kind);
    if (kind !== "path") p.stroke([[300, 300], [600, 600], [300, 300]]);
  }
  assert.deepEqual(p.sent, []);
  // a picture that is zoomed and moved: the sketch is where the pointer was on the picture
  p.rect = { left: 100, top: 50, width: 2000, height: 1600 };
  p.tool("line"); p.stroke([[600, 450], [1100, 850]]);
  assert.deepEqual(p.sent.at(-1).drawing.points, [pt(0.25, 0.25), pt(0.5, 0.5)]);
  // a refusal is said by sendTold; a stroke the browser takes away is not sent; the button switches the tool off again
  p.sent.length = 0;
  p.el.stage.fire("pointerdown", { clientX: 600, clientY: 450 }); p.el.stage.fire("pointermove", { clientX: 900, clientY: 900 }); p.el.stage.fire("pointercancel", {});
  p.el.stage.fire("pointerup", { clientX: 900, clientY: 900 });
  assert.deepEqual([p.sent, p.shapes()], [[], []]);
  p.tool("line");
  assert.equal(p.view.tool(), null); assert.ok(!p.el.stage.classList.contains("sketching"));
  assert.ok(!p.el.stage.fire("pointerdown", { clientX: 600, clientY: 450 }).stopped, "presses belong to the map again");
  await p.settle();
  assert.deepEqual(p.markupSet, []);
});

test("Freehand: the stroke is thinned by the module's simplify before it is sent, to 64 points at most", () => {
  const p = page({ drawings: [] });
  p.tool("path");
  // a long wavy stroke of 1500 pointer positions
  const wavy = Array.from({ length: 1500 }, (_, i) => [50 + i * 0.6, 400 + 300 * Math.sin(i / 9)]);
  p.el.stage.fire("pointerdown", { clientX: wavy[0][0], clientY: wavy[0][1] });
  for (const [clientX, clientY] of wavy.slice(1, 700)) p.el.stage.fire("pointermove", { clientX, clientY });
  const drawn = p.shapes()[0];
  assert.equal(drawn.tagName, "polyline", "drawn as it is while the pointer moves");
  assert.ok(drawn.attrs.points.split(" ").length > 300);
  for (const [clientX, clientY] of wavy.slice(700)) p.el.stage.fire("pointermove", { clientX, clientY });
  p.el.stage.fire("pointerup", { clientX: wavy.at(-1)[0], clientY: wavy.at(-1)[1] });
  const { points, ...rest } = p.sent[0].drawing;
  assert.deepEqual(rest, { kind: "path", colour: "orange", shown: true });
  assert.equal(points.length, 64, "the most a stroke may have");
  assert.equal(p.ctx.MapDrawings.MAX_POINTS, 64);
  // positions closer than 2 pixels to the last one kept are not kept at all
  const kept = wavy.reduce((list, q) => !list.length || Math.hypot(q[0] - list.at(-1)[0], q[1] - list.at(-1)[1]) >= 2 ? [...list, q] : list, []);
  assert.ok(kept.length > 1000 && kept.length < 1500, String(kept.length));
  const fine = v => Math.round(v * 1e4) / 1e4; // a place is sent to a ten-thousandth of the picture
  const raw = kept.map(([x, y]) => pt(fine(x / 1000), fine(y / 800)));
  assert.ok(JSON.stringify(points).length < 64 * 26, "and so a point is some 25 characters");
  assert.deepEqual([points[0], points.at(-1)], [raw[0], raw.at(-1)], "from the press to where it was let go");
  assert.deepEqual(points, p.module("simplify", raw, 1.5 / 1000), "exactly what MapDrawings.simplify makes of it, within a pixel and a half on screen");
  assert.ok(p.takes(p.sent[0].drawing));
  // a gentle curve keeps only the points that matter; positions closer than 2 pixels to the last are not kept at all
  p.sent.length = 0;
  p.stroke([[100, 100], [100.5, 100.5], [101, 101], [200, 110], [300, 100], [400, 110], [500, 100]]);
  assert.deepEqual(p.sent[0].drawing.points, [pt(0.1, 0.125), pt(0.2, 0.1375), pt(0.3, 0.125), pt(0.4, 0.1375), pt(0.5, 0.125)]);
  // a straight stroke is left with its two ends: the middle is put back, as a stroke has three points at least
  p.stroke([[100, 400], [200, 400], [300, 400], [400, 400], [500, 400]]);
  assert.deepEqual(p.sent[1].drawing.points, [pt(0.1, 0.5), pt(0.3, 0.5), pt(0.5, 0.5)]);
  // out of the picture and back: kept on the picture
  p.stroke([[900, 400], [1200, 500], [900, 600]]);
  assert.deepEqual(p.sent[2].drawing.points, [pt(0.9, 0.5), pt(1, 0.625), pt(0.9, 0.75)]);
  for (const a of p.sent) assert.ok(p.takes(a.drawing));
});

test("Label: one click places it, the text is typed in the panel and put on the map as text", async () => {
  const p = page({ drawings: [] });
  p.tool("text");
  assert.equal(p.el.sketchStatus.textContent, "Label: click the map where the label goes. Esc stops.");
  assert.equal(p.el.sketchLabelForm.hidden, true);
  const down = p.el.stage.fire("pointerdown", { clientX: 400, clientY: 200 });
  assert.ok(down.prevented && down.halted);
  assert.deepEqual([p.el.sketchLabelForm.hidden, p.focused, p.sent.length, p.captured.length], [false, p.el.sketchLabelText, 0, 0], "the field in the panel is shown and ready");
  assert.equal(p.el.sketchStatus.textContent, "Type the label, then select Add label. Esc cancels.");
  assert.deepEqual([p.shapes().length, p.shapes()[0].tagName], [1, "path"], "a small cross where it will go");
  assert.match(p.shapes()[0].attrs.d, /^M 387\.5 200 L 412\.5 200 M 400 187\.5 L 400 212\.5$/);
  // nothing, too much, or more than one line is not sent
  for (const bad of ["", "    ", "x".repeat(41), "two\nlines"]) {
    p.el.sketchLabelText.value = bad;
    const sub = p.el.sketchLabelForm.fire("submit");
    assert.ok(sub.prevented, "the page is not reloaded");
    assert.equal(p.el.sketchStatus.textContent, "A label needs 1 to 40 characters.");
  }
  assert.deepEqual(p.sent, []);
  // refused by the server: said by sendTold, and the field stays
  p.el.sketchLabelText.value = "  " + MARKUP + " "; p.refuse = true;
  p.el.sketchLabelForm.fire("submit"); await p.settle();
  assert.deepEqual([p.el.sketchLabelForm.hidden, p.el.sketchLabelText.value], [false, "  " + MARKUP + " "]);
  p.refuse = false; p.sent.length = 0;
  p.el.sketchLabelForm.fire("submit"); await p.settle();
  assert.deepEqual(p.sent, [{ type: "drawingAdd", map: "/m", drawing: { kind: "text", point: pt(0.4, 0.25), text: MARKUP, colour: "orange", shown: true } }]);
  assert.deepEqual([p.el.sketchLabelForm.hidden, p.el.sketchLabelText.value, p.shapes().length, p.view.tool()], [true, "", 0, "text"]);
  // 40 characters, counted as characters; Cancel, another place, another tool and another room throw an untyped label away
  p.sent.length = 0;
  p.el.stage.fire("pointerdown", { clientX: 500, clientY: 400 }); p.el.sketchLabelText.value = "\u{1F5DD}".repeat(40);
  p.el.sketchLabelForm.fire("submit"); await p.settle();
  assert.equal([...p.sent[0].drawing.text].length, 40);
  p.sent.length = 0;
  p.el.stage.fire("pointerdown", { clientX: 500, clientY: 400 }); p.el.sketchLabelCancel.fire("click");
  assert.deepEqual([p.el.sketchLabelForm.hidden, p.shapes().length, p.view.tool()], [true, 0, "text"]);
  p.el.stage.fire("pointerdown", { clientX: 500, clientY: 400 }); p.el.stage.fire("pointerdown", { clientX: 100, clientY: 80 });
  assert.match(p.shapes()[0].attrs.d, /^M 87\.5 80 /, "placed again");
  p.tool("line");
  assert.deepEqual([p.el.sketchLabelForm.hidden, p.shapes().length], [true, 0]);
  p.tool("text"); p.el.stage.fire("pointerdown", { clientX: 500, clientY: 400 });
  p.map = "/other"; p.view.render();
  assert.deepEqual([p.el.sketchLabelForm.hidden, p.shapes().length], [true, 0]);
  p.el.sketchLabelText.value = "Late"; p.el.sketchLabelForm.fire("submit"); await p.settle();
  assert.deepEqual(p.sent, []); assert.deepEqual(p.markupSet, []);
});

test("Esc ends sketching: the tool, a stroke in the middle and a label not yet typed", () => {
  const p = page({ drawings: [] });
  p.tool("rect");
  let esc = p.key("Escape");
  assert.ok(esc.prevented && esc.halted, "the key is the tool's"); assert.equal(p.view.tool(), null);
  assert.equal(p.el.sketchBox.attrs["aria-pressed"], "false"); assert.equal(p.el.sketchStatus.textContent, "");
  p.tool("path");
  p.el.stage.fire("pointerdown", { clientX: 100, clientY: 100 }); p.el.stage.fire("pointermove", { clientX: 300, clientY: 300 }); p.el.stage.fire("pointermove", { clientX: 500, clientY: 100 });
  assert.equal(p.shapes().length, 1);
  p.key("Escape");
  assert.deepEqual([p.view.tool(), p.shapes().length], [null, 0]);
  p.el.stage.fire("pointermove", { clientX: 600, clientY: 100 }); p.el.stage.fire("pointerup", { clientX: 600, clientY: 100 });
  assert.deepEqual(p.sent, [], "letting go afterwards sends nothing");
  p.tool("text"); p.el.stage.fire("pointerdown", { clientX: 500, clientY: 400 }); p.el.sketchLabelText.value = "Half typed";
  p.key("Escape");
  assert.deepEqual([p.view.tool(), p.el.sketchLabelForm.hidden, p.el.sketchLabelText.value, p.shapes().length], [null, true, "", 0]);
  esc = p.key("Escape");
  assert.ok(!esc.prevented && !esc.halted, "with nothing to end, the key is left to the page");
  assert.deepEqual(p.sent, []);
});

test("sketching steps aside for the wall editor, the two-click alignment, Measure, an area drawn by hand and Add a pin", () => {
  const p = page({ drawings: [] });
  p.ctx.MapEditorPanel = { session: {} };
  p.tool("line");
  assert.equal(p.view.tool(), null); assert.deepEqual(p.toasts, [REFUSED]);
  p.ctx.MapEditorPanel.session = null; p.ctx.clickAlign = { points: [] };
  p.tool("path");
  assert.equal(p.view.tool(), null); assert.deepEqual(p.toasts, [REFUSED, REFUSED]);
  p.ctx.clickAlign = null;
  for (const id of ["mapEditorOpen", "gridClickStart", "rulerBtn", "areaReveal", "areaHide", "mapPinAdd"]) {
    p.tool("circle"); assert.equal(p.view.tool(), "circle");
    p.el[id].fire("click");
    assert.equal(p.view.tool(), null, id + " ends sketching");
  }
  // ending it leaves the tool that took over alone
  p.tool("line"); p.measuring = true; p.el.rulerBtn.fire("click");
  assert.equal(p.measuring, true);
  p.measuring = false;
  p.tool("line"); p.placingPin = true; p.el.mapPinAdd.fire("click");
  assert.equal(p.placingPin, true);
  p.placingPin = false;
  // M switched Measure on while sketching
  p.tool("line"); p.measuring = true; p.key("m");
  assert.equal(p.view.tool(), null); assert.equal(p.measuring, true);
  p.measuring = false;
  // the editor opened some other way while sketching: the next press ends sketching and goes to the editor
  p.tool("line"); p.ctx.MapEditorPanel.session = {};
  const e = p.el.stage.fire("pointerdown", { clientX: 100, clientY: 100 });
  assert.ok(!e.stopped && !e.prevented); assert.equal(p.view.tool(), null);
  p.el.stage.fire("pointermove", { clientX: 400, clientY: 400 }); p.el.stage.fire("pointerup", { clientX: 400, clientY: 400 });
  assert.deepEqual([p.shapes().length, p.sent.length], [0, 0]);
});

test("the DM selects a sketch with a click, removes it with Delete or Remove selected, and shows or stops showing it", async () => {
  const p = page({ drawings: all() });
  assert.deepEqual([p.el.sketchUndo.disabled, p.el.sketchClear.disabled, p.el.sketchRemove.disabled, p.el.sketchShown.checked], [false, false, true, true]);
  // a click within 8 pixels of the line: a press that is not stopped (the map and the tokens have it too), then the click
  const down = p.el.stage.fire("pointerdown", { clientX: 200, clientY: 86 });
  assert.ok(!down.stopped && !down.prevented);
  p.el.stage.fire("click", { clientX: 200, clientY: 86 });
  assert.equal(p.view.selected(), "d-line");
  assert.deepEqual(p.shapes().map(s => s.attrs["stroke-width"]), ["6", "3", "3", "3", "3", undefined], "drawn thicker");
  assert.equal(p.el.sketchStatus.textContent, "Selected: white line. Show to players and Remove selected now act on it.");
  assert.equal(p.el.sketchRemove.disabled, false);
  // each kind where its line is: the arrow, the stroke, the box's edge, the circle's rim, the label's letters
  for (const [x, y, id] of [[200, 200, "d-arrow"], [550, 124, "d-path"], [700, 500, "d-rect"], [870, 403, "d-rect"], [400, 600, "d-circle"], [300, 505, "d-circle"], [500, 400, "d-text"], [180, 410, "d-text"],
    [800, 500, null], [300, 600, null], [500, 300, null], [600, 80, null]]) {
    p.click(x, y);
    assert.equal(p.view.selected(), id, x + "," + y + (id ? "" : ": inside a box or a circle, or on nothing, selects nothing"));
  }
  p.click(500, 400);
  assert.equal(p.shapes()[5].attrs["text-decoration"], "underline", "a selected label is underlined");
  // the one drawn last lies on top
  p.set([...all(), { id: "d-over", kind: "line", points: [pt(0.1, 0.1), pt(0.3, 0.1)], colour: "green", shown: false }]);
  p.click(200, 80);
  assert.equal(p.view.selected(), "d-over");
  assert.equal(p.el.sketchStatus.textContent, "Selected: green line, not shown to players. Show to players and Remove selected now act on it.");
  // Show to players is the selected sketch's own box
  assert.equal(p.el.sketchShown.checked, false);
  p.el.sketchShown.checked = true; p.el.sketchShown.fire("change"); await p.settle();
  assert.deepEqual(p.sent, [{ type: "drawingUpdate", map: "/m", id: "d-over", changes: { shown: true } }]);
  p.click(500, 300);
  assert.deepEqual([p.view.selected(), p.el.sketchShown.checked], [null, true], "with nothing selected it is the box for new sketches again");
  // what does not select: a click that ends a drag of the map, one on a token, a pin or a door, with a token selected, while another tool has the map
  p.sent.length = 0;
  p.el.stage.fire("pointerdown", { clientX: 400, clientY: 300 }); p.el.stage.fire("click", { clientX: 200, clientY: 80 });
  for (const part of [".token", ".map-pin", ".door-marker", "#tokCard"]) p.click(200, 80, { target: { closest: list => list.split(",").includes(part) ? {} : null } });
  p.ctx.sel = "token-1"; p.click(200, 80); p.ctx.sel = null;
  p.measuring = true; p.click(200, 80); p.measuring = false;
  p.drawingArea = true; p.click(200, 80); p.drawingArea = false;
  p.placingPin = true; p.click(200, 80); p.placingPin = false;
  p.ctx.MapEditorPanel = { session: {} }; p.click(200, 80); p.ctx.MapEditorPanel = null;
  assert.equal(p.view.selected(), null);
  // Delete and Remove selected; not while typing, not with a sheet open
  p.click(200, 80);
  p.doc.activeElement = { tagName: "INPUT" }; p.key("Delete");
  p.doc.activeElement = null; p.el.sheet.hidden = false; p.key("Delete"); p.el.sheet.hidden = true;
  p.key("Backspace"); p.key("x");
  assert.deepEqual(p.sent, []);
  const del = p.key("Delete");
  assert.ok(del.prevented);
  p.el.sketchRemove.fire("click"); await p.settle();
  assert.deepEqual(p.sent, [{ type: "drawingRemove", map: "/m", id: "d-over" }, { type: "drawingRemove", map: "/m", id: "d-over" }]);
  // the server's answer: the sketch is gone, and the selection with it
  p.set(all());
  assert.deepEqual([p.view.selected(), p.el.sketchRemove.disabled, p.el.sketchStatus.textContent], [null, true, ""]);
  p.sent.length = 0; p.key("Delete"); p.el.sketchRemove.fire("click");
  assert.deepEqual(p.sent, [], "nothing selected: nothing removed");
  // Esc lets go of it without taking the key from the page; choosing a tool lets go of it too
  p.click(200, 80);
  const esc = p.key("Escape");
  assert.ok(!esc.halted); assert.equal(p.view.selected(), null);
  p.click(200, 80); p.tool("line");
  assert.equal(p.view.selected(), null);
  p.click(200, 80);
  assert.equal(p.view.selected(), null, "while a tool is chosen a click selects nothing");
  p.tool("line");
  // another room
  p.click(200, 80); p.map = "/other"; p.view.render();
  assert.deepEqual([p.view.selected(), p.el.sketchUndo.disabled, p.el.sketchClear.disabled], [null, true, true]);
  p.map = "/m"; p.view.render();
  // Remove last and Clear all
  p.sent.length = 0;
  p.el.sketchUndo.fire("click");
  assert.deepEqual(p.sent, [{ type: "drawingRemove", map: "/m", id: "d-text" }]);
  p.confirmed = false; p.el.sketchClear.fire("click");
  assert.equal(p.asked, "Clear all sketches on this map?"); assert.equal(p.sent.length, 1, "asked first, and not done when the answer is no");
  p.confirmed = true; p.el.sketchClear.fire("click"); await p.settle();
  assert.deepEqual(p.sent.at(-1), { type: "drawingsClear", map: "/m" });
  p.set([]); p.sent.length = 0; p.asked = undefined;
  p.el.sketchUndo.fire("click"); p.el.sketchClear.fire("click");
  assert.deepEqual([p.sent, p.asked, p.el.sketchUndo.disabled, p.el.sketchClear.disabled], [[], undefined, true, true], "nothing to remove: nothing asked, nothing sent");
  assert.deepEqual(p.markupSet, []);
});

test("choosing any sketch tool dismisses the monster card, turning it off does not", () => {
  const p = page();
  let calls = 0;
  p.ctx.dismissMonsterPanel = () => { calls++; };
  for (const kind of Object.keys(TOOLS)) {
    const before = calls;
    p.tool(kind);
    assert.equal(calls, before + 1, kind);
    p.tool(kind);
    assert.equal(calls, before + 1, kind + " off");
  }
});
