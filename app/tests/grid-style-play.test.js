// Run from repository root: node --test app/tests/grid-style-play.test.js
// The colour and strength of a map's grid lines in play: the "gridStyle" action on a running server, what is saved, and how
// the page draws and offers it (client/grid-style.js holds the colours, the strengths and the drawing itself).
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const GridStyle = require("../client/grid-style.js");
const { HALL, OTHER, fixture } = require("./darkness-kit.js");

const client = name => fs.readFileSync(path.join(__dirname, "../client", name), "utf8");
const STRENGTHS = ["faint", "normal", "strong"];
// The grid as it was drawn before a map could have a style of its own.
const BEFORE = "linear-gradient(#0006 1px, transparent 1px), linear-gradient(90deg, #0006 1px, transparent 1px)";
// on the screen every line keeps at least its own width when the picture is shown small (app.js drawGrid, --unzoom)
const shown = image => image.replace(/([\d.]+)px/g, "calc($1px * max(1, var(--unzoom, 1)))");
const set = (f, style, who, role, url = HALL) => f.action({ type: "gridStyle", url, style }, who, role);

test("the DM may give a map each colour and strength; everyone on the table is told", async t => {
  const f = await fixture(t, { configuration: null });
  const { one } = await f.players();
  assert.deepEqual(one.state().gridStyle, {}, "nothing is chosen at first");
  for (const { name: colour } of GridStyle.colours()) for (const strength of STRENGTHS) {
    assert.equal((await set(f, { colour, strength }))[0], 204);
    await f.sync(one, f.watcher);
    assert.deepEqual(f.watcher.state().gridStyle, { [HALL]: { colour, strength } });
    assert.deepEqual(one.state().gridStyle, { [HALL]: { colour, strength } });
  }
  assert.equal(f.watcher.state().grid[HALL], 20, "Squares across is left alone");
  await set(f, { colour: "white", strength: "faint" }, undefined, undefined, OTHER);
  await f.sync(f.watcher);
  assert.deepEqual(f.watcher.state().gridStyle, { [HALL]: { colour: "green", strength: "strong" }, [OTHER]: { colour: "white", strength: "faint" } }, "each map has its own");
});

test("anything else is refused, and so is a player", async t => {
  const f = await fixture(t, { configuration: null });
  const kept = { colour: "orange", strength: "strong" };
  await set(f, kept);
  for (const style of [null, undefined, "black", 7, [], {}, { colour: "black" }, { strength: "normal" }, { colour: "#000", strength: "normal" },
    { colour: "Black", strength: "normal" }, { colour: "purple", strength: "normal" }, { colour: "black", strength: "bold" },
    { colour: "black", strength: "constructor" }, { colour: "black", strength: 1 }, { colour: "black", strength: "normal", thickness: 9 }])
    await set(f, style);
  await f.action({ type: "gridStyle", url: HALL, style: { colour: "blue", strength: "faint" } }, "Player One", "player");
  await set(f, { colour: "blue", strength: "faint" }, undefined, undefined, "/content/Lairs/images/no-such-map.png");
  await f.sync(f.watcher);
  assert.deepEqual(f.watcher.state().gridStyle, { [HALL]: kept });
  assert.deepEqual((await f.saved()).gridStyle, { [HALL]: kept });
});

test("the choice is saved with the game and comes back after a restart", async t => {
  const f = await fixture(t, { configuration: null });
  await set(f, { colour: "cyan", strength: "faint" });
  await f.restart();
  assert.deepEqual(f.watcher.state().gridStyle, { [HALL]: { colour: "cyan", strength: "faint" } });
  assert.equal(f.watcher.state().grid[HALL], 20);
});

test("a game saved before grid styles opens as it was: no style, the same grid", async t => {
  const f = await fixture(t, { configuration: null, state: { map: HALL, grid: { [HALL]: 24 } } });
  assert.deepEqual(f.watcher.state().gridStyle, {});
  assert.deepEqual(f.watcher.state().grid, { [HALL]: 24 });
  const saved = await f.saved();
  assert.deepEqual(saved.grid, { [HALL]: 24 });
  assert.deepEqual(saved.gridStyle, {});
});

// drawGrid() as the page has it, with the real alignment painter, on a page made of plain objects.
function page({ style, on = true, draft = null, offset = [3, 7] } = {}) {
  const app = client("app.js"), alignment = client("grid-alignment.js");
  const els = {}, $ = k => els[k] ??= { style: {} };
  const grid = { squareSizePx: 50, offsetXPx: offset[0], offsetYPx: offset[1] };
  const ctx = vm.createContext({ $, GridStyle, state: style === undefined ? {} : { gridStyle: { "/hall": style, "/other": { colour: "green", strength: "strong" } } },
    localStorage: { getItem: () => on ? null : "0" }, viewMap: () => "/hall", cell: () => 50, isDM: () => true, currentMapGrid: () => grid });
  vm.runInContext("let alignmentDraft=" + JSON.stringify(draft) + ", alignmentMap='/hall';\n" +
    alignment.slice(alignment.indexOf("function paintGridAlignment"), alignment.indexOf("function readAlignment")) +
    app.slice(app.indexOf("function drawGrid()"), app.indexOf("// ---------- tokens ----------")) + "\ndrawGrid();", ctx);
  return { tokens: els["#tokens"].style, colour: els["#gridColour"].value, strength: els["#gridStrength"].value, on: els["#gridOn"].checked };
}

test("a map with no style is drawn as before, with lines that stay wide enough to see", () => {
  for (const style of [undefined, null]) {
    const p = page({ style });
    assert.equal(p.tokens.backgroundImage, shown(BEFORE));
    assert.equal(p.tokens.backgroundSize, "50px 50px");
    assert.equal(p.tokens.backgroundPosition, "3px 7px");
    assert.deepEqual([p.colour, p.strength, p.on], ["black", "normal", true], "the selects show today's drawing");
  }
  assert.equal(GridStyle.css(GridStyle.defaults(), 50).backgroundImage, BEFORE);
  assert.equal(page({ style: GridStyle.defaults() }).tokens.backgroundImage, shown(BEFORE), "black and normal, chosen, is the same drawing");
  assert.equal(page({ style: GridStyle.defaults() }).tokens.backgroundPosition, "3px 7px");
  assert.equal(page({ on: false }).tokens.backgroundImage, "none");
});

test("a map's style is drawn with GridStyle.css, and a thinner or thicker line stays on the middle of the one-pixel line", () => {
  for (const { name: colour } of GridStyle.colours()) for (const strength of STRENGTHS) {
    const style = { colour, strength }, look = GridStyle.css(style, 50), p = page({ style });
    assert.equal(p.tokens.backgroundImage, shown(look.backgroundImage));
    assert.equal(p.tokens.backgroundSize, "50px 50px");
    // the line runs from the position to the position plus its thickness: its middle is where the one-pixel line's was
    const [x, y] = p.tokens.backgroundPosition.split(" ").map(parseFloat);
    assert.deepEqual([x + look.thickness / 2, y + look.thickness / 2], [3.5, 7.5], colour + " " + strength);
    assert.deepEqual([p.colour, p.strength], [colour, strength]);
  }
  assert.equal(page({ style: { colour: "white", strength: "strong" }, offset: [0, 0] }).tokens.backgroundPosition, "-0.5px -0.5px");
  assert.equal(page({ style: { colour: "white", strength: "faint" }, offset: [0, 0] }).tokens.backgroundPosition, "0.25px 0.25px");
  assert.equal(page({ style: { colour: "white", strength: "strong" }, on: false }).tokens.backgroundImage, "none");
  assert.equal(page({ style: { colour: "purple", strength: "strong" } }).tokens.backgroundImage, shown(BEFORE), "a style that cannot be drawn falls back to the ordinary grid");
});

test("the DM's unsaved alignment preview is still painted its own way over a styled map", () => {
  const draft = { squareSizePx: 40, offsetXPx: 11, offsetYPx: 13 };
  const p = page({ style: { colour: "orange", strength: "strong" }, draft });
  assert.equal(p.tokens.backgroundImage, "linear-gradient(#64dfff 1px, transparent 1px), linear-gradient(90deg, #64dfff 1px, transparent 1px)");
  assert.equal(p.tokens.backgroundSize, "40px 40px");
  assert.equal(p.tokens.backgroundPosition, "11px 13px");
});

test("the Map tab offers exactly the helper's colours and the three strengths, and the helper is loaded before app.js", () => {
  const html = client("index.html");
  const options = id => { const m = html.match(new RegExp('<select id="' + id + '"[^>]*>(.*?)</select>')); assert.ok(m, id); return [...m[1].matchAll(/<option value="([^"]+)">([^<]+)<\/option>/g)].map(o => [o[1], o[2]]); };
  const title = s => s[0].toUpperCase() + s.slice(1);
  assert.deepEqual(options("gridColour"), GridStyle.colours().map(c => [c.name, title(c.name)]));
  assert.deepEqual(options("gridStrength"), STRENGTHS.map(s => [s, title(s)]));
  for (const [colour] of options("gridColour")) for (const [strength] of options("gridStrength")) GridStyle.validate({ colour, strength });
  const start = html.indexOf('<div class="tab dm-only" data-tab="map">'), tab = html.slice(start, html.indexOf('<div class="tab', start + 1));
  assert.ok(start > 0 && tab.includes('id="gridColour"') && tab.includes('id="gridStrength"'), "in the DM's Map tab");
  assert.ok(tab.indexOf('id="gridCols"') < tab.indexOf("Grid lines") && tab.indexOf("Grid lines") < tab.indexOf('id="gridAlignment"'), "beside the Grid checkbox and Squares across");
  const scripts = [...html.matchAll(/<script src="([^"]+)"><\/script>/g)].map(m => m[1]);
  assert.equal(scripts.filter(s => s === "grid-style.js").length, 1);
  assert.ok(scripts.indexOf("grid-style.js") < scripts.indexOf("app.js"));
});

test("changing either select sends the whole style for the map being viewed", () => {
  const app = client("app.js"), line = app.match(/^\$\("#gridColour"\)\.onchange = .*$/m);
  assert.ok(line);
  const els = { "#gridColour": { value: "black" }, "#gridStrength": { value: "normal" } }, sent = [];
  vm.runInNewContext(line[0], { $: k => els[k], viewMap: () => "/hall", send: a => sent.push(JSON.parse(JSON.stringify(a))) });
  els["#gridColour"].value = "green"; els["#gridColour"].onchange();
  els["#gridStrength"].value = "faint"; els["#gridStrength"].onchange();
  assert.deepEqual(sent, [{ type: "gridStyle", url: "/hall", style: { colour: "green", strength: "normal" } }, { type: "gridStyle", url: "/hall", style: { colour: "green", strength: "faint" } }]);
  for (const a of sent) GridStyle.validate(a.style);
});
