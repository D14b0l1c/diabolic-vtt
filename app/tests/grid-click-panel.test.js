// Run from repository root: node --test app/tests/grid-click-panel.test.js
// The DM's "Click two crossings" mode and the small-step buttons of the grid alignment panel. The page's own files
// (grid-click-align.js, grid-alignment.js) are loaded into a context with stand-in page pieces: fields with a value, buttons
// with an onclick, a map picture with a box on screen. No browser: what a real browser does with a stopped event is not run here.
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
  "gridNudgeLeft", "gridNudgeRight", "gridNudgeUp", "gridNudgeDown", "gridNudgeSmaller", "gridNudgeBigger", "stage", "board", "map", "tokens"];
const near = (got, want, what) => assert.ok(Math.abs(Number(got) - want) < 1e-9, (what || "value") + ": " + got + " is not " + want);

// A 1000 x 800 picture, 20 squares across (50 pixel squares, no offset) and nothing saved for it. box: where the picture is on
// screen, as getBoundingClientRect gives it (zoom and pan are in it).
function page({ role = "dm", box = { left: 0, top: 0, width: 1000, height: 800 } } = {}) {
  const p = { role, box, sent: [], fetched: [], focused: null, draws: 0, keys: [] };
  const element = id => {
    let value = "";
    const el = { id, textContent: "", hidden: false, disabled: false, style: {}, children: [], listeners: [],
      get value() { return value; }, set value(v) { value = String(v); }, // a field holds text, whatever is put in it
      focus() { p.focused = id; },
      addEventListener(type, fn, capture) { el.listeners.push({ type, fn, capture }); },
      appendChild(child) { el.children.push(child); child.remove = () => { el.children = el.children.filter(c => c !== child); }; },
      getBoundingClientRect: () => ({ ...p.box, right: p.box.left + p.box.width, bottom: p.box.top + p.box.height }) };
    return el;
  };
  p.el = Object.fromEntries(IDS.map(id => [id, element(id)]));
  p.el.gridClickSquares.value = 1; p.el.gridClickCancel.hidden = true; // as in index.html
  p.el.gridAlignmentStatus.textContent = "Preview changes are only visible to you until saved.";
  p.catalog = { maps: [{ url: "/m" }, { url: "/other" }] };
  p.view = "/m";
  const ctx = p.ctx = vm.createContext({
    MapGrid, catalog: p.catalog, me: { role, name: "Test DM" }, connection: "test-connection", console,
    $: sel => p.el[sel.slice(1)], isDM: () => p.role === "dm", viewMap: () => p.view, W: () => 1000, Hh: () => 800, cols: () => 20,
    drawGrid: () => { p.draws++; ctx.paintGridAlignment(true); }, renderTokens: () => {},
    send: a => { p.sent.push(a); }, fetch: async (url, options = {}) => {
      p.fetched.push({ url, options });
      const body = options.method === "POST" ? { configuration: JSON.parse(options.body).configuration } : { configuration: null };
      return { ok: true, json: async () => body, text: async () => "" };
    },
    document: { createElement: tag => ({ tag, className: "", style: {} }), addEventListener: (type, fn, capture) => p.keys.push({ type, fn, capture }) },
  });
  vm.runInContext(read("grid-click-align.js"), ctx);
  vm.runInContext(read("grid-alignment.js"), ctx);
  ctx.refreshGridAlignment("/m");
  p.fields = () => [p.el.gridSquarePx.value, p.el.gridOffsetX.value, p.el.gridOffsetY.value];
  p.status = () => p.el.gridAlignmentStatus.textContent;
  p.type = (id, v) => { p.el[id].value = v; p.el[id].oninput(); };
  p.draft = () => vm.runInContext("alignmentDraft", ctx);
  p.choosing = () => vm.runInContext("clickAlign !== null", ctx);
  // an event with what the page's code reads of it, and a note of what was stopped
  const event = (type, more) => { const e = { type, stopped: false, prevented: false, target: { closest: () => null }, preventDefault() { e.prevented = true; }, stopImmediatePropagation() { e.stopped = true; }, stopPropagation() { e.stopped = true; }, ...more }; return e; };
  // a press on the stage at a place on screen, given to the listeners the file registered there
  p.press = (clientX, clientY, more) => {
    const e = event("pointerdown", { clientX, clientY, pointerType: "mouse", button: 0, ...more });
    for (const l of p.el.stage.listeners.filter(l => l.type === e.type)) l.fn(e);
    return e;
  };
  p.key = key => { const e = event("keydown", { key }); for (const l of p.keys.filter(l => l.type === "keydown")) l.fn(e); return e; };
  // where a place of the picture (in picture pixels) is on screen in the current view
  p.screen = (x, y) => [p.box.left + x / 1000 * p.box.width, p.box.top + y / 800 * p.box.height];
  p.marks = () => p.el.board.children;
  return p;
}

test("index.html loads the helper before the panel's file, and the panel has its new controls", () => {
  const helper = html.indexOf('<script src="grid-click-align.js"></script>'), panel = html.indexOf('<script src="grid-alignment.js"></script>'), core = html.indexOf('<script src="app.js"></script>');
  assert.ok(helper > 0 && panel > helper, "grid-click-align.js comes before grid-alignment.js");
  assert.ok(core > 0 && core < panel, "and app.js before both uses of it");
  assert.equal(html.split('src="grid-click-align.js"').length, 2, "loaded once");
  const from = html.indexOf('<details id="gridAlignment">'), details = html.slice(from, html.indexOf("</details>", from));
  for (const id of IDS.slice(0, 15)) assert.equal(details.split(`id="${id}"`).length, 2, id + " is in the alignment panel, once");
  assert.match(details, /<label>Squares between the two clicks <input id="gridClickSquares" type="number" min="1" step="1" value="1"><\/label>/);
  assert.match(details, /<button id="gridClickStart" class="mini" type="button">Click two crossings<\/button>/);
  assert.match(details, /<button id="gridClickCancel" class="mini" type="button" hidden>Cancel<\/button>/);
  // every new control is a real button with a name, so it can be reached and read without a mouse
  for (const id of ["gridNudgeLeft", "gridNudgeRight", "gridNudgeUp", "gridNudgeDown"]) assert.match(details, new RegExp(`<button id="${id}" class="mini" type="button" aria-label="Move the grid [a-z]+" title="[^"]+">`));
  for (const id of ["gridNudgeSmaller", "gridNudgeBigger"]) assert.match(details, new RegExp(`<button id="${id}" class="mini" type="button" title="[^"]+">(Smaller|Bigger)</button>`));
  const tab = html.lastIndexOf('<div class="tab', from);
  assert.match(html.slice(tab, from), /^<div class="tab dm-only" data-tab="map">/, "the panel is in the DM's map tab");
  assert.match(read("style.css"), /\.grid-click-mark \{[^}]*pointer-events: none;[^}]*\}/, "a marker never takes a click itself");
});

test("two clicks on crossings fill the three fields and the preview, with the picture shown at its own size", () => {
  const p = page();
  assert.deepEqual(p.fields(), ["50", "0", "0"]);
  assert.equal(p.el.stage.listeners.filter(l => l.type === "pointerdown" && l.capture === true).length, 1, "heard before the map's and the tokens' own handlers");
  p.el.gridClickSquares.value = 3;
  p.el.gridClickStart.onclick();
  assert.equal(p.choosing(), true);
  assert.equal(p.el.gridClickCancel.hidden, false); assert.equal(p.el.gridClickStart.disabled, true);
  assert.equal(p.focused, "gridClickCancel", "the way out has the focus");
  assert.equal(p.el.stage.style.cursor, "crosshair");
  assert.equal(p.status(), "Click the first crossing on the map. Esc cancels.");
  const first = p.press(130, 95);
  assert.ok(first.stopped && first.prevented, "the press goes no further");
  assert.equal(p.status(), "Now click the second crossing.");
  assert.deepEqual(p.fields(), ["50", "0", "0"], "nothing yet");
  assert.equal(p.marks().length, 1);
  const second = p.press(250, 95);
  assert.ok(second.stopped && second.prevented);
  assert.deepEqual(p.fields(), ["40", "10", "15"], "120 pixels for 3 squares; the first click is a crossing");
  assert.equal(p.choosing(), false, "the mode ends by itself");
  assert.equal(p.el.gridClickCancel.hidden, true); assert.equal(p.el.gridClickStart.disabled, false);
  assert.equal(p.focused, "gridClickStart"); assert.equal(p.el.stage.style.cursor, "");
  assert.equal(p.status(), "Grid set from your two clicks. Check the blue lines, then Save alignment to share with players.");
  // the existing preview, exactly as after typing the same three values
  const d = p.draft();
  assert.deepEqual([d.squareSizePx, d.offsetXPx, d.offsetYPx], [40, 10, 15]);
  assert.equal(p.el.tokens.style.backgroundSize, "40px 40px"); assert.equal(p.el.tokens.style.backgroundPosition, "10px 15px");
  const typed = page(); typed.type("gridSquarePx", 40); typed.type("gridOffsetX", 10); typed.type("gridOffsetY", 15);
  assert.deepEqual(p.fields(), typed.fields());
  assert.deepEqual(JSON.parse(JSON.stringify(p.el.tokens.style)), JSON.parse(JSON.stringify(typed.el.tokens.style)));
  // two small markers on the picture, at the clicked picture pixels, and they stay to be looked at
  assert.deepEqual(p.marks().map(m => [m.className, m.style.left, m.style.top, m.style.transform]),
    [["grid-click-mark", "130px", "95px", "translate(-50%,-50%) scale(1)"], ["grid-click-mark", "250px", "95px", "translate(-50%,-50%) scale(1)"]]);
  // none of it left this screen
  assert.deepEqual(p.sent, []); assert.deepEqual(p.fetched, []);
  // a press after the mode has ended is the map's again
  const later = p.press(400, 400);
  assert.ok(!later.stopped && !later.prevented);
  assert.deepEqual(p.fields(), ["40", "10", "15"]);
});

test("the clicks are read in picture pixels whatever the zoom and pan", () => {
  for (const [what, box] of [
    ["zoomed in 2.5 times and dragged", { left: -410, top: -333, width: 2500, height: 2000 }],
    ["zoomed out to fit, with bars at the sides", { left: 212.5, top: 0, width: 375, height: 300 }],
    ["zoomed in 8 times", { left: -700.25, top: -420.75, width: 8000, height: 6400 }]]) {
    const p = page({ box });
    p.el.gridClickSquares.value = 3;
    p.el.gridClickStart.onclick();
    p.press(...p.screen(130, 95)); p.press(...p.screen(250, 95));
    const [size, x, y] = p.fields();
    near(size, 40, what + ", square size"); near(x, 10, what + ", horizontal offset"); near(y, 15, what + ", vertical offset");
    const zoom = box.width / 1000;
    assert.equal(p.marks().length, 2);
    near(parseFloat(p.marks()[0].style.left), 130, what + ", marker"); near(parseFloat(p.marks()[1].style.left), 250, what + ", marker");
    assert.equal(p.marks()[0].style.transform, "translate(-50%,-50%) scale(" + 1 / zoom + ")", "drawn the same size on screen at any zoom");
    assert.equal(p.status(), "Grid set from your two clicks. Check the blue lines, then Save alignment to share with players.");
  }
  // the view may move between the two clicks: each is read with the view of its own moment
  const p = page({ box: { left: 0, top: 0, width: 1000, height: 800 } });
  p.el.gridClickStart.onclick();
  p.press(...p.screen(100, 200));
  p.box = { left: -300, top: 50, width: 3000, height: 2400 };
  p.press(...p.screen(100, 264));
  const [size, x, y] = p.fields();
  near(size, 64); near(x, 36); near(y, 8);
});

test("the number of squares between the clicks is honoured", () => {
  const sizes = {};
  for (const n of [1, 2, 3, 6]) {
    const p = page();
    if (n > 1) p.el.gridClickSquares.value = n; // 1 is what the field starts with
    p.el.gridClickStart.onclick();
    p.press(130, 95); p.press(250, 95);
    sizes[n] = p.fields();
  }
  assert.deepEqual(sizes, { 1: ["120", "10", "95"], 2: ["60", "10", "35"], 3: ["40", "10", "15"], 6: ["20", "10", "15"] });
  // the longer direction counts: 2 squares down
  const p = page();
  p.el.gridClickSquares.value = 2;
  p.el.gridClickStart.onclick();
  p.press(300, 100); p.press(304, 260);
  assert.deepEqual(p.fields(), ["80", "60", "20"]);
});

test("what the helper refuses is said in the panel's message line, and nothing changes", () => {
  const cases = [
    ["0", [[130, 95], [250, 95]], "Squares between must be a positive integer"],
    ["", [[130, 95], [250, 95]], "Squares between must be a positive integer"],
    ["1.5", [[130, 95], [250, 95]], "Squares between must be a positive integer"],
    ["1", [[130, 95], [132, 96]], "Grid crossings are too close: use at least 4 pixels along the dominant axis"],
    ["1", [[100, 100], [700, 100]], "Alignment must have between 5 and 120 squares across the picture"],
    ["30", [[100, 100], [220, 100]], "Alignment must have between 5 and 120 squares across the picture"],
  ];
  for (const [squares, clicks, message] of cases) {
    const p = page();
    p.type("gridSquarePx", 32); p.type("gridOffsetX", 4); p.type("gridOffsetY", 6);
    const before = { fields: p.fields(), draft: p.draft(), style: JSON.stringify(p.el.tokens.style) };
    p.el.gridClickSquares.value = squares;
    p.el.gridClickStart.onclick();
    for (const c of clicks) p.press(...c);
    assert.equal(p.status(), message + ". Nothing was changed. Click the first crossing again, or Cancel.");
    assert.deepEqual(p.fields(), before.fields);
    assert.equal(p.draft(), before.draft, "the same preview as before");
    assert.equal(JSON.stringify(p.el.tokens.style), before.style);
    assert.equal(p.marks().length, 0, "the two markers are taken away");
    assert.equal(p.choosing(), true, "still choosing: two good clicks now work");
    p.el.gridClickSquares.value = 3;
    p.press(130, 95); p.press(250, 95);
    assert.deepEqual(p.fields(), ["40", "10", "15"]);
    assert.deepEqual(p.sent, []); assert.deepEqual(p.fetched, []);
  }
  // a press beside the picture is not a crossing: it is said, not counted, and still goes no further
  const p = page({ box: { left: 200, top: 100, width: 500, height: 400 } });
  p.el.gridClickStart.onclick();
  for (const [x, y] of [[199, 300], [701, 300], [400, 99], [400, 501]]) {
    const e = p.press(x, y);
    assert.ok(e.stopped && e.prevented);
    assert.equal(p.status(), "That click was outside the map picture. Click on the picture.");
  }
  assert.equal(p.marks().length, 0);
  assert.deepEqual(p.fields(), ["50", "0", "0"]);
  // another mouse button is no click either, and moves nothing
  const right = p.press(300, 200, { button: 2 });
  assert.ok(right.stopped); assert.equal(p.marks().length, 0);
  // the buttons drawn over the map keep working while choosing
  const over = p.press(300, 200, { target: { closest: sel => (sel === "#initBar,#tokCard,#roomJump,#drawerBtn" ? {} : null) } });
  assert.ok(!over.stopped && !over.prevented); assert.equal(p.marks().length, 0);
  // the edge of the picture itself is inside
  p.press(200, 100); p.press(300, 100);
  assert.deepEqual(p.fields(), ["200", "0", "0"]);
});

test("Cancel and Esc leave the mode with everything as it was", () => {
  for (const leave of ["Cancel", "Escape"]) {
    const p = page();
    p.type("gridSquarePx", 32); p.type("gridOffsetX", 4); p.type("gridOffsetY", 6);
    const before = { fields: p.fields(), draft: p.draft(), status: p.status(), style: JSON.stringify(p.el.tokens.style) };
    assert.equal(before.status, "Preview only — Save alignment to share with players.");
    p.el.gridClickStart.onclick();
    p.press(130, 95);
    assert.equal(p.marks().length, 1);
    // whatever was changed while choosing goes too
    p.el.gridNudgeRight.onclick({}); p.type("gridOffsetY", 9);
    assert.deepEqual(p.fields(), ["32", "5", "9"]);
    if (leave === "Cancel") p.el.gridClickCancel.onclick();
    else { const e = p.key("Escape"); assert.ok(e.prevented && e.stopped, "Esc is used up: it does not also let go of a token"); }
    assert.equal(p.choosing(), false);
    assert.deepEqual(p.fields(), before.fields);
    assert.equal(p.draft(), before.draft);
    assert.equal(p.status(), before.status);
    assert.equal(JSON.stringify(p.el.tokens.style), before.style);
    assert.equal(p.marks().length, 0);
    assert.equal(p.el.gridClickCancel.hidden, true); assert.equal(p.el.gridClickStart.disabled, false);
    assert.equal(p.focused, "gridClickStart"); assert.equal(p.el.stage.style.cursor, "");
    const e = p.press(250, 95);
    assert.ok(!e.stopped && !e.prevented, "the map has its presses back");
    assert.deepEqual(p.fields(), before.fields);
    assert.deepEqual(p.sent, []); assert.deepEqual(p.fetched, []);
  }
  // with nothing typed before: back to the saved grid and no preview
  const p = page();
  p.el.gridClickStart.onclick(); p.press(130, 95); p.key("Escape");
  assert.deepEqual(p.fields(), ["50", "0", "0"]); assert.equal(p.draft(), null);
  assert.equal(p.status(), "Preview changes are only visible to you until saved.");
  // other keys, and Esc when not choosing, are left alone
  for (const e of [p.key("Escape"), (p.el.gridClickStart.onclick(), p.key("Enter"))]) assert.ok(!e.prevented && !e.stopped);
  assert.equal(p.choosing(), true);
  // looking at another map ends the mode; that map's own values are shown
  p.press(130, 95);
  p.view = "/other"; p.ctx.refreshGridAlignment("/other");
  assert.equal(p.choosing(), false); assert.equal(p.marks().length, 0);
  assert.deepEqual(p.fields(), ["50", "0", "0"]);
});

test("the small-step buttons move the preview and keep the offsets inside one square", () => {
  const p = page();
  p.type("gridSquarePx", 40); p.type("gridOffsetX", 10); p.type("gridOffsetY", 15);
  const click = (id, shiftKey = false) => p.el[id].onclick({ shiftKey });
  click("gridNudgeRight"); assert.deepEqual(p.fields(), ["40", "11", "15"]);
  click("gridNudgeDown"); assert.deepEqual(p.fields(), ["40", "11", "16"]);
  click("gridNudgeLeft", true); assert.deepEqual(p.fields(), ["40", "10.75", "16"]);
  click("gridNudgeUp", true); assert.deepEqual(p.fields(), ["40", "10.75", "15.75"]);
  assert.equal(p.status(), "Preview only — Save alignment to share with players.");
  assert.deepEqual([p.draft().squareSizePx, p.draft().offsetXPx, p.draft().offsetYPx], [40, 10.75, 15.75], "the preview follows");
  assert.equal(p.el.tokens.style.backgroundPosition, "10.75px 15.75px");
  // past either end of a square the offset comes round again
  p.type("gridOffsetX", 0); p.type("gridOffsetY", 39.5);
  click("gridNudgeLeft"); assert.deepEqual(p.fields(), ["40", "39", "39.5"]);
  click("gridNudgeRight"); assert.deepEqual(p.fields(), ["40", "0", "39.5"]);
  click("gridNudgeDown"); assert.deepEqual(p.fields(), ["40", "0", "0.5"]);
  click("gridNudgeUp"); assert.deepEqual(p.fields(), ["40", "0", "39.5"]);
  click("gridNudgeLeft", true); assert.deepEqual(p.fields(), ["40", "39.75", "39.5"]);
  // the square size goes by a quarter pixel, and the offsets stay inside the new square
  p.el.gridNudgeSmaller.onclick({}); assert.deepEqual(p.fields(), ["39.75", "0", "39.5"]);
  p.el.gridNudgeSmaller.onclick({ shiftKey: true }); assert.deepEqual(p.fields(), ["39.5", "0", "0"]);
  p.el.gridNudgeBigger.onclick({}); p.el.gridNudgeBigger.onclick({});
  assert.deepEqual(p.fields(), ["40", "0", "0"]);
  for (let i = 0; i < 200; i++) { click(i % 2 ? "gridNudgeLeft" : "gridNudgeUp", i % 3 === 0); const [s, x, y] = p.fields().map(Number); assert.ok(x >= 0 && x < s && y >= 0 && y < s, p.fields().join()); }
  // values the helper cannot step from: its message, and nothing changes
  p.type("gridSquarePx", 40); p.type("gridOffsetX", 50); p.type("gridOffsetY", 0);
  const draft = p.draft();
  click("gridNudgeRight");
  assert.equal(p.status(), "offsetXPx must be inside one square");
  assert.deepEqual(p.fields(), ["40", "50", "0"]); assert.equal(p.draft(), draft);
  p.type("gridOffsetX", "");
  click("gridNudgeRight");
  assert.equal(p.status(), "Enter all three grid values."); assert.deepEqual(p.fields(), ["40", "", "0"]);
  p.type("gridOffsetX", 0); p.type("gridSquarePx", 1);
  p.el.gridNudgeSmaller.onclick({});
  assert.equal(p.status(), "Square size must be between 1 and 100000 pixels"); assert.deepEqual(p.fields(), ["1", "0", "0"]);
  assert.deepEqual(p.sent, []); assert.deepEqual(p.fetched, [], "a step is a preview: nothing is saved by it");
});

test("the existing Save button saves what the clicks and steps set", async () => {
  const p = page();
  p.el.gridClickSquares.value = 3;
  p.el.gridClickStart.onclick(); p.press(130, 95); p.press(250, 95);
  p.el.gridNudgeRight.onclick({ shiftKey: true });
  assert.deepEqual(p.fetched, []);
  await p.el.gridAlignmentSave.onclick();
  const post = p.fetched.find(f => f.options.method === "POST"), body = JSON.parse(post.options.body);
  assert.equal(post.url, "/api/map-configuration");
  assert.deepEqual([body.type, body.url, body.configuration.grid], ["save", "/m", { squareSizePx: 40, offsetXPx: 10.25, offsetYPx: 15 }]);
  assert.deepEqual(p.catalog.maps[0].calibration, { squareSizePx: 40, offsetXPx: 10.25, offsetYPx: 15 });
  assert.equal(p.status(), "Alignment saved.");
  assert.equal(p.marks().length, 0, "the markers go once it is saved");
  assert.deepEqual(p.sent, []);
});

test("a player cannot enter the mode or step the grid", () => {
  const p = page();
  p.role = "player"; // the same page pieces, not the DM
  const before = { fields: p.fields(), status: p.status() };
  p.el.gridClickStart.onclick();
  assert.equal(p.choosing(), false);
  assert.equal(p.el.gridClickCancel.hidden, true); assert.equal(p.el.gridClickStart.disabled, false);
  assert.equal(p.focused, null); assert.equal(p.el.stage.style.cursor, undefined);
  for (const [x, y] of [[130, 95], [250, 95]]) { const e = p.press(x, y); assert.ok(!e.stopped && !e.prevented, "a player's press is the map's, as ever"); }
  for (const id of ["gridNudgeLeft", "gridNudgeRight", "gridNudgeUp", "gridNudgeDown", "gridNudgeSmaller", "gridNudgeBigger"]) p.el[id].onclick({});
  const esc = p.key("Escape");
  assert.ok(!esc.stopped && !esc.prevented);
  assert.deepEqual({ fields: p.fields(), status: p.status() }, before);
  assert.equal(p.marks().length, 0); assert.equal(p.draft(), null);
  assert.deepEqual(p.sent, []); assert.deepEqual(p.fetched, []);
  // and a page without the panel's new pieces (or without the helper) loads the file and draws its grid as before
  const ctx = vm.createContext({ MapGrid, catalog: { maps: [] }, viewMap: () => "/m", W: () => 1000, Hh: () => 800, cols: () => 20, isDM: () => true, $: () => null });
  vm.runInContext(read("grid-alignment.js"), ctx);
  assert.equal(vm.runInContext("currentMapGrid().squareSizePx", ctx), 50);
  vm.runInContext("startClickAlign(); nudgeAlignment({dx:1}); endClickAlign(true)", ctx);
});

test("fractional clicks and nudges display two decimals without changing the preview or saved precision",async()=>{
 const p=page(),G=require("../client/grid-click-align");
 const a={x:130.123456,y:95.654321},b={x:182.47012023818732,y:a.y};
 p.el.gridClickSquares.value=3;p.el.gridClickStart.onclick();p.press(a.x,a.y);p.press(b.x,b.y);
 const exact=G.fromTwoPoints({a,b,squaresBetween:3,width:1000,height:800});
 const fields=g=>[g.squareSizePx,g.offsetXPx,g.offsetYPx];
 const check=g=>{
   assert.deepEqual(p.fields(),fields(g).map(G.formatField));
   assert.deepEqual(fields(p.draft()),fields(g));
   assert.equal(p.el.tokens.style.backgroundSize,g.squareSizePx+"px "+g.squareSizePx+"px");
   assert.equal(p.el.tokens.style.backgroundPosition,g.offsetXPx+"px "+g.offsetYPx+"px");
 };
 check(exact);
 p.el.gridNudgeRight.onclick({shiftKey:true});
 const nudged=G.nudge(exact,{dx:.25});check(nudged);
 p.el.gridNudgeSmaller.onclick({});
 const smaller=G.nudge(nudged,{dSize:-.25});check(smaller);
 // Editing one displayed number, even to the same displayed text,
 // makes that one number authoritative, not the rounded neighbours.
 p.type("gridOffsetX",p.fields()[1]);
 const typed={...smaller,offsetXPx:Number(G.formatField(smaller.offsetXPx))};
 assert.deepEqual(fields(p.draft()),fields(typed));
 p.el.gridNudgeDown.onclick({});
 const final=G.nudge(typed,{dy:1});check(final);
 await p.el.gridAlignmentSave.onclick();
 const post=p.fetched.find(f=>f.options.method==="POST");
 assert.deepEqual(JSON.parse(post.options.body).configuration.grid,final);
 assert.deepEqual(p.catalog.maps[0].calibration,final);
 assert.deepEqual(p.fields(),fields(final).map(G.formatField));
 // Saving again without typing must not round the committed values.
 await p.el.gridAlignmentSave.onclick();
 const posts=p.fetched.filter(f=>f.options.method==="POST");
 assert.deepEqual(JSON.parse(posts[1].options.body).configuration.grid,final);
});

test("cancel restores precise field sources as well as the displayed text",async()=>{
 const p=page(),G=require("../client/grid-click-align");
 const a={x:130.123456,y:95.654321},b={x:182.47012023818732,y:a.y};
 p.el.gridClickSquares.value=3;p.el.gridClickStart.onclick();p.press(a.x,a.y);p.press(b.x,b.y);
 const exact=G.fromTwoPoints({a,b,squaresBetween:3,width:1000,height:800}),before=p.fields();
 p.el.gridClickStart.onclick();p.press(200,200);
 p.type("gridOffsetX","0");p.el.gridNudgeDown.onclick({});
 p.key("Escape");
 assert.deepEqual(p.fields(),before);
 p.el.gridNudgeRight.onclick({});
 const final=G.nudge(exact,{dx:1});
 await p.el.gridAlignmentSave.onclick();
 assert.deepEqual(JSON.parse(p.fetched.find(f=>f.options.method==="POST").options.body).configuration.grid,final);
});

test("rounded offset that looks equal to square size remains valid until typed",async()=>{
 const p=page(),G=require("../client/grid-click-align");
 const exact={squareSizePx:40.004,offsetXPx:40.003,offsetYPx:0.004};
 p.catalog.maps[0].calibration=exact;p.ctx.refreshGridAlignment("/m");
 assert.deepEqual(p.fields(),["40","40","0"]);
 await p.el.gridAlignmentSave.onclick();
 assert.deepEqual(JSON.parse(p.fetched.find(f=>f.options.method==="POST").options.body).configuration.grid,exact);
 p.type("gridOffsetX","40.004");
 assert.equal(p.draft(),null);
});
