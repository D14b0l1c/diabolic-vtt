"use strict";
// Building tools belong to a Create session: a game being played shows none of them on the DM's screen.
const test = require("node:test"), assert = require("node:assert/strict"), fs = require("node:fs"), path = require("node:path"), vm = require("node:vm");
const read = f => fs.readFileSync(path.join(__dirname, "..", "client", f), "utf8");

test("the page starts without building tools and the style hides every one of them", () => {
  assert.match(read("index.html"), /<body class="no-build ui-new">/);
  const rule = read("style.css").split("\n").find(l => l.startsWith("body.no-build"));
  const ids = rule.match(/#[A-Za-z]+/g);
  for (const id of ["dmModeBuild", "mapMode", "mapManage", "gridRowSquares", "gridRowLines", "gridAlignment", "mapEditor", "mapSetups", "mapUploadBox", "formRegionTools", "mapMaterials"])
    assert.ok(ids.includes("#" + id), id);
  for (const id of ["maps", "allHere", "showExits", "mapPinTools", "sketchTools", "areaTools", "roomLightPanel"]) assert.ok(!ids.includes("#" + id), id + " stays in play");
  assert.match(read("app.js"), /DmModes\.building\(!save\.hidden\)/);
});

test("Build can be chosen only in a Create session", () => {
  const classes = new Set(["no-build"]), store = {};
  const classList = { contains: c => classes.has(c), toggle: (c, on) => (on ? classes.add(c) : classes.delete(c)) };
  const tab = { dataset: {} };
  const ctx = { document: { body: { classList }, getElementById: () => null, querySelector: () => tab }, localStorage: { getItem: k => store[k] ?? null, setItem: (k, v) => { store[k] = v; } } };
  vm.createContext(ctx);
  vm.runInContext(read("map-tab-mode.js"), ctx); vm.runInContext(read("dm-modes.js"), ctx);
  assert.equal(ctx.DmModes.set("build", "click"), "play");
  ctx.MapTabMode.editorShown();
  assert.equal(tab.dataset.mode, "play");
  ctx.DmModes.building(true);
  assert.equal(ctx.DmModes.set("build", "click"), "build");
  assert.equal(tab.dataset.mode, "build");
  ctx.DmModes.building(false);
  assert.equal(ctx.DmModes.current(), "play");
  assert.equal(tab.dataset.mode, "play");
});

test("the DM can change the room of a game being played, until going back to playing", () => {
  const classes = new Set(["no-build"]), store = {}, button = { textContent: "", attr: {}, setAttribute(k, v) { this.attr[k] = v; }, addEventListener(_, f) { this.press = f; } };
  const classList = { contains: c => classes.has(c), toggle: (c, on) => (on ? classes.add(c) : classes.delete(c)) }, tab = { dataset: {} };
  const ctx = { document: { body: { classList }, getElementById: id => (id === "mapChange" ? button : null), querySelector: () => tab }, localStorage: { getItem: k => store[k] ?? null, setItem: (k, v) => { store[k] = v; } } };
  vm.createContext(ctx); vm.runInContext(read("map-tab-mode.js"), ctx); vm.runInContext(read("dm-modes.js"), ctx);
  ctx.DmModes.building(false); assert.equal(button.textContent, "Change this room");
  button.press(); assert.deepEqual([ctx.DmModes.current(), tab.dataset.mode, button.textContent, button.attr["aria-pressed"]], ["build", "build", "Back to playing", "true"]);
  ctx.DmModes.building(false); assert.equal(ctx.DmModes.current(), "build", "the next news of the game does not take it away");
  button.press(); assert.deepEqual([ctx.DmModes.current(), tab.dataset.mode, classes.has("no-build"), button.textContent], ["play", "play", true, "Change this room"]);
  const html = read("index.html"); assert.match(html, /id="mapChangeRow"[^>]*hidden/); assert.ok(html.indexOf('data-tab="map"') < html.indexOf('id="mapChangeRow"'));
});
