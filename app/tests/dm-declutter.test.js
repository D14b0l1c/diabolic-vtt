// Run from repository root: node --test app/tests/dm-declutter.test.js
// The DM's screen at half a laptop screen: the Scene panel starts folded on a narrow window and keeps the DM's own choice
// (client/app.js), and the creature-form region outlines are drawn in Build only (client/creature-forms.js).
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const read = f => fs.readFileSync(path.join(__dirname, "..", "client", f), "utf8").replace(/\r/g, "");

test("the Scene panel: folded below 1280 px, open above, and the DM's choice is kept for each width", () => {
  const app = read("app.js"), from = app.indexOf("const sceneNarrow"), to = app.indexOf("// the window was made narrower or wider", from);
  assert.ok(from > 0 && to > from);
  const kept = new Map(), opened = [];
  let width = 940;
  const ctx = vm.createContext({ sceneOpen: on => opened.push(on), phone: () => width <= 900,
    matchMedia: q => ({ matches: width <= Number(/(\d+)px/.exec(q)[1]) }),
    localStorage: { getItem: k => (kept.has(k) ? kept.get(k) : null), setItem: (k, v) => kept.set(k, String(v)) } });
  vm.runInContext(app.slice(from, to), ctx);
  const wanted = () => vm.runInContext("sceneWanted()", ctx), choose = on => vm.runInContext(`sceneChoose(${on})`, ctx);
  assert.equal(wanted(), false, "narrow: folded at first");
  choose(true); assert.equal(wanted(), true);
  width = 1440; assert.equal(wanted(), true, "wide: open at first");
  choose(false); assert.equal(wanted(), false);
  width = 940; assert.equal(wanted(), true, "the narrow choice is its own");
  width = 1440; kept.clear(); kept.set("dvtt-scene", "0"); assert.equal(wanted(), false, "a panel hidden before this stays hidden");
  assert.match(app, /\$\("#sceneHide"\)\.onclick = \(\) => sceneChoose\(false\)/);
  assert.match(app, /\$\("#sceneShow"\)\.onclick = \(\) => sceneChoose\(true\)/);
});

test("the region outlines are drawn in Build only, and drawn again when the Map tab changes between Play and Build", () => {
  const forms = read("creature-forms.js");
  assert.match(forms, /const building=\(\)=>[^\n]*MapTabMode\.current\(\)==="build"/);
  assert.match(forms, /show=on&&shown\.checked&&building\(\)/);
  assert.match(read("map-tab-mode.js"), /FormRegionsPanel\.render\(\)/);
});
