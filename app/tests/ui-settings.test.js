// Run from repository root: node --test app/tests/ui-settings.test.js
// Settings under the menu header: text size, reduce motion, the grid lines on this screen and, for the DM, a link to the
// Online list. Everything is kept in this browser, so a reload keeps it, and nothing is sent to the server.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const Settings = require("../client/ui-settings.js");
const GridStyle = require("../client/grid-style.js");
const read = f => fs.readFileSync(path.join(__dirname, "..", f), "utf8").replace(/\r/g, "");
const memory = (start = {}) => { const m = new Map(Object.entries(start)); return { getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k), map: m }; };

test("nothing stored: normal text, the system's motion choice, the grid shown with the ordinary lines", () => {
  assert.deepEqual(Settings.read(memory()), { textSize: "normal", reduceMotion: false, gridOn: true, gridDefault: null });
  assert.equal(Settings.read(memory(), { osReduce: true }).reduceMotion, true);
});

test("each setting is written to this browser and read back after a reload", () => {
  const store = memory();
  Settings.write(store, "textSize", "large");
  Settings.write(store, "reduceMotion", false);
  Settings.write(store, "gridOn", false);
  Settings.write(store, "gridDefault", { colour: "cyan", strength: "strong" }, GridStyle);
  // a new page on the same browser
  assert.deepEqual(Settings.read(store, { osReduce: true, gridStyle: GridStyle }), { textSize: "large", reduceMotion: false, gridOn: false, gridDefault: { colour: "cyan", strength: "strong" } });
  assert.equal(store.getItem("dvtt-grid"), "0", "the same value the map tab's Grid box keeps");
  Settings.write(store, "textSize", "normal"); Settings.write(store, "gridDefault", null);
  assert.deepEqual([store.getItem("dvtt-text"), store.getItem("dvtt-grid-default")], [null, null]);
  assert.throws(() => Settings.write(store, "gridDefault", { colour: "pink", strength: "strong" }, GridStyle));
  assert.equal(Settings.gridDefault(memory({ "dvtt-grid-default": '{"colour":"pink","strength":"faint"}' }), GridStyle), null, "a stored look that is no longer valid is ignored");
  assert.equal(Settings.gridDefault(memory({ "dvtt-grid-default": "{" }), GridStyle), null);
  assert.deepEqual(Settings.bodyClasses({ textSize: "large", reduceMotion: true }), { "text-large": true, "reduce-motion": true });
});

// ---------- in a stand-in page ----------
function page(store = memory(), { osReduce = false } = {}) {
  const els = {}, bodyClasses = new Set(), calls = [];
  const el = id => (els[id] = els[id] || { id: id.slice(1), value: "", checked: false, disabled: false, options: [], handlers: {}, open: false,
    addEventListener(t, fn) { this.handlers[t] = fn; }, add(o) { this.options.push(o); } });
  el("#gridColour").options = GridStyle.colours().map(c => ({ value: c.name, textContent: c.name }));
  el("#gridStrength").options = ["faint", "normal", "strong"].map(v => ({ value: v, textContent: v }));
  for (const id of ["#settingsBox", "#setTextSize", "#setReduceMotion", "#setGridOn", "#setGridCustom", "#setGridColour", "#setGridStrength", "#setOnline", "#gridOn"]) el(id);
  const doc = { querySelector: s => els[s] || null, body: { classList: { toggle: (c, on) => (on ? bodyClasses.add(c) : bodyClasses.delete(c)) } } };
  const win = { localStorage: store, matchMedia: () => ({ matches: osReduce }) };
  global.Option = function (text, value) { return { textContent: text, value }; };
  Settings.attach(doc, win, { gridStyle: GridStyle, redrawGrid: () => calls.push("grid"), openOnline: () => calls.push("online") });
  const change = (id, v) => { const e = els[id]; if (typeof v === "boolean") e.checked = v; else e.value = v; els["#settingsBox"].handlers.change({ target: e }); };
  return { els, bodyClasses, calls, change, store };
}

test("the settings box applies at once, fills the grid lists from the map tab's, and survives a reload", () => {
  const p = page();
  assert.deepEqual(p.els["#setGridColour"].options.map(o => o.value), GridStyle.colours().map(c => c.name));
  assert.deepEqual(p.els["#setGridStrength"].options.map(o => o.value), ["faint", "normal", "strong"]);
  assert.equal(p.els["#setGridColour"].disabled, true, "the colour waits until My own look is ticked");
  p.change("#setTextSize", "large");
  p.change("#setReduceMotion", true);
  assert.deepEqual([...p.bodyClasses].sort(), ["reduce-motion", "text-large"]);
  p.change("#setGridCustom", true); p.change("#setGridColour", "orange"); p.change("#setGridStrength", "faint");
  p.change("#setGridOn", false);
  assert.deepEqual(p.calls, ["grid", "grid", "grid", "grid"], "the grid is drawn again after each grid change");
  const again = page(p.store);
  assert.deepEqual([...again.bodyClasses].sort(), ["reduce-motion", "text-large"]);
  assert.deepEqual([again.els["#setTextSize"].value, again.els["#setReduceMotion"].checked, again.els["#setGridOn"].checked], ["large", true, false]);
  assert.deepEqual([again.els["#setGridCustom"].checked, again.els["#setGridColour"].value, again.els["#setGridStrength"].value, again.els["#setGridColour"].disabled], [true, "orange", "faint", false]);
  assert.deepEqual(Settings.gridDefault(again.store, GridStyle), { colour: "orange", strength: "faint" });
});

test("the DM's Online link opens the player list and closes the box", () => {
  const p = page();
  p.els["#settingsBox"].open = true;
  p.els["#setOnline"].handlers.click();
  assert.deepEqual([p.calls, p.els["#settingsBox"].open], [["online"], false]);
});

test("the markup: one Settings box under the menu header, the Online link for the DM only, the script after app.js; no server change", () => {
  const html = read("client/index.html"), app = read("client/app.js"), server = read("server.js");
  const header = html.indexOf('<header class="menu-head">'), box = html.indexOf('<details id="settingsBox">');
  assert.ok(header > 0 && box > header && box < html.indexOf('<nav id="tabs">'));
  assert.match(html, /<button id="setOnline" class="mini dm-only"/);
  assert.ok(html.indexOf('<script src="ui-settings.js"></script>') > html.indexOf('<script src="app.js"></script>'));
  assert.match(app, /UiSettings\.gridDefault\(localStorage, GridStyle\)/, "a map the DM has not styled uses this screen's default");
  assert.doesNotMatch(server, /dvtt-text|dvtt-motion|grid-default/);
  const css = read("client/style.css");
  assert.match(css, /body\.reduce-motion \*[^{]*\{ animation: none !important; transition: none !important;/);
  assert.match(css, /body\.text-large aside > \*/);
});

test("the layout this screen remembers sits beside the settings, in this browser only, and a reload restores it", () => {
  const Panels = require("../client/ui-panels.js");
  const store = memory();
  Settings.write(store, "textSize", "large");
  Panels.write(store, "monsterCombat/0", true);
  // a new page on the same browser: both come back, and neither overwrote the other
  assert.equal(Settings.read(store).textSize, "large");
  assert.deepEqual(Panels.read(store), { "monsterCombat/0": true });
  assert.equal(Object.values(Settings.KEYS).includes(Panels.KEY), false);
  assert.doesNotMatch(read("client/ui-panels.js"), /\bsend\(|fetch\(/, "nothing of the layout is sent");
});
