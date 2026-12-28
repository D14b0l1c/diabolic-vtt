// Run from repository root: node --test app/tests/map-tab-mode.test.js
// The DM's Map tab in Play or Build (client/map-tab-mode.js). The page file is run in a context with stand-in page pieces;
// what is hidden is checked against style.css and index.html. No browser: real layout is not run here.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const client = path.join(__dirname, "..", "client");
const read = name => fs.readFileSync(path.join(client, name), "utf8");
const html = read("index.html"), css = read("style.css"), source = read("map-tab-mode.js");
const PLAY = ["allHere", "mapVisionStatus", "mapVisionSwitch", "mapVisionCheck", "exitSealControls", "roomLightPanel", "mapForgetRow", "areaTools", "heroPreview", "mapPinTools", "sketchTools"];
const BUILD = ["mapManage", "gridRowSquares", "gridRowLines", "gridAlignment", "mapEditor", "mapSetups", "mapDraw", "mapUploadBox"];

// where the element with this id starts and ends in index.html (its own closing tag, nested ones of its kind counted)
function span(id) {
  const at = html.indexOf(`id="${id}"`); assert.ok(at > 0, id);
  const start = html.lastIndexOf("<", at), tag = html.slice(start + 1).match(/^[a-z]+/)[0];
  if (["button", "small", "select", "input"].includes(tag)) return [start, html.indexOf(">", at) + 1];
  const re = new RegExp(`<${tag}[\\s>]|</${tag}>`, "g"); re.lastIndex = start + 1; let depth = 1, m;
  while ((m = re.exec(html))) { depth += m[0][1] === "/" ? -1 : 1; if (!depth) return [start, re.lastIndex]; }
  throw Error("unclosed " + id);
}
const mapTab = () => [html.indexOf('<div class="tab dm-only" data-tab="map">'), html.indexOf('<div class="tab chat"')];
const inside = (pos, [a, b]) => pos > a && pos < b;

test("the Play | Build toggle opens the DM's Map tab, and each mode's parts are in that tab", () => {
  const [a, b] = mapTab();
  assert.match(html.slice(a), /^<div class="tab dm-only" data-tab="map">\s*<!--[^>]*-->\s*<div id="mapMode" role="group" aria-label="What the Map tab shows">\s*<button id="mapModePlay" class="mini" type="button" aria-pressed="true"[^>]*>Play<\/button>\s*<button id="mapModeBuild" class="mini" type="button" aria-pressed="false"[^>]*>Build<\/button>/);
  for (const id of [...PLAY, ...BUILD]) { assert.equal(html.split(`id="${id}"`).length, 2, id + " once"); assert.ok(inside(html.indexOf(`id="${id}"`), [a, b]), id + " in the Map tab"); }
  const i = html.indexOf('<script src="map-tab-mode.js"></script>');
  assert.ok(i > html.indexOf('<script src="app.js"></script>') && i < html.indexOf('<script src="map-editor.js"></script>'));
  assert.equal(html.split('src="map-tab-mode.js"').length, 2, "loaded once");
});

test("style.css hides Build's parts in Play and Play's parts in Build, by id", () => {
  const rule = css.match(/\.tab\[data-mode="play"\] :is\(([^)]*)\),\s*\.tab\[data-mode="build"\] :is\(([^)]*)\) \{ display: none !important; \}/);
  assert.ok(rule, "one rule for both modes");
  const ids = s => s.split(",").map(x => x.trim().replace(/^#/, ""));
  assert.deepEqual(ids(rule[1]), BUILD);
  assert.deepEqual(ids(rule[2]), PLAY);
  assert.match(css, /#mapMode button \{ flex: 1; min-width: 0; \}/, "the two buttons share a narrow panel");
});

test("in Play no editor, grid alignment or upload control shows: each sits inside a part hidden in Play", () => {
  const hidden = BUILD.map(span);
  for (const id of ["gridOn", "gridCols", "gridColour", "gridStrength", "gridClickStart", "gridAlignmentSave", "mapEditorOpen", "mapEditorNextRoom", "mapEditorPanel", "mapEditorSave", "mapEditorCancel",
    "mapSetupsSave", "mapSetupsFile", "mapSetupsCheck", "mapUploadForm", "mapUploadFile", "mapUploadSubmit", "mapRename", "mapDelete"])
    assert.ok(hidden.some(s => inside(html.indexOf(`id="${id}"`), s)), id + " is hidden in Play");
  const shown = PLAY.map(span);
  for (const id of ["mapVisionToggle", "mapForgetExplored", "areaReveal", "heroPreviewPick", "mapPinAdd", "sketchLine", "roomLightList"])
    assert.ok(shown.some(s => inside(html.indexOf(`id="${id}"`), s)), id + " is hidden in Build");
  const maps = html.indexOf('id="maps"');
  assert.ok(![...hidden, ...shown].some(s => inside(maps, s)), "the map picker shows in both modes");
});

// map-tab-mode.js with a stand-in Map tab, two buttons and a localStorage that outlives a reload
function page(storage = new Map()) {
  const button = id => { const classes = new Set(), attrs = {}, listeners = {};
    return { id, attrs, classes, listeners, classList: { toggle(c, on) { if (on) classes.add(c); else classes.delete(c); } },
      setAttribute(k, v) { attrs[k] = String(v); }, addEventListener(t, fn) { listeners[t] = fn; } }; };
  const tab = { dataset: {} }, els = { mapModePlay: button("mapModePlay"), mapModeBuild: button("mapModeBuild") };
  const ctx = vm.createContext({
    document: { querySelector: s => (s === '.tab[data-tab="map"]' ? tab : null), getElementById: id => els[id] || null },
    localStorage: { getItem: k => (storage.has(k) ? storage.get(k) : null), setItem: (k, v) => storage.set(k, String(v)) },
  });
  vm.runInContext(source, ctx);
  return { tab, els, storage, api: ctx.MapTabMode, click: id => els[id].listeners.click() };
}

test("Play is the default, the choice is stored and comes back after a reload, and a strange stored value means Play", () => {
  const first = page();
  assert.equal(first.tab.dataset.mode, "play");
  assert.equal(first.els.mapModePlay.attrs["aria-pressed"], "true");
  assert.equal(first.els.mapModeBuild.attrs["aria-pressed"], "false");
  first.click("mapModeBuild");
  assert.equal(first.tab.dataset.mode, "build");
  assert.equal(first.storage.get("dvtt-maptab-mode"), "build");
  assert.ok(first.els.mapModeBuild.classes.has("on") && !first.els.mapModePlay.classes.has("on"));
  const reloaded = page(first.storage);
  assert.equal(reloaded.tab.dataset.mode, "build", "a reload restores Build");
  assert.equal(reloaded.els.mapModeBuild.attrs["aria-pressed"], "true");
  assert.equal(page(new Map([["dvtt-maptab-mode", "walls"]])).tab.dataset.mode, "play");
});

test("opening the editor turns the tab to Build; switching back to Play leaves the editor alone", () => {
  const p = page();
  p.api.editorShown();
  assert.equal(p.tab.dataset.mode, "build");
  assert.equal(p.storage.get("dvtt-maptab-mode"), "build");
  p.click("mapModePlay");
  assert.equal(p.tab.dataset.mode, "play", "the DM may still choose Play while the editor is open");
  assert.equal(/session|MapEditorPanel|cancel|close/i.test(source.replace(/\/\/.*$/gm, "")), false, "the mode never touches the editor");
  const editor = read("map-editor.js");
  assert.match(editor, /const opened=!!s&&part\("Panel"\)\.hidden;\s*part\("Panel"\)\.hidden=!s;[^\n]*\n\s*if\(opened&&typeof MapTabMode==="object"&&MapTabMode\)MapTabMode\.editorShown\(\);/,
    "only when the panel goes from closed to open, whichever way it was opened");
});
