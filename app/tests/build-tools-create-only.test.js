"use strict";
// Building tools belong to a Create session: a game being played shows none of them on the DM's screen.
const test = require("node:test"), assert = require("node:assert/strict"), fs = require("node:fs"), path = require("node:path"), vm = require("node:vm");
const read = f => fs.readFileSync(path.join(__dirname, "..", "client", f), "utf8");

test("the page starts without building tools and the style hides every one of them", () => {
  assert.match(read("index.html"), /<body class="no-build">/);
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
