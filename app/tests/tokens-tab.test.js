// Run from repository root: node --test app/tests/tokens-tab.test.js
// The Tokens tab for the DM and for players, and how the side panel picks a tab (showTab in client/app.js). The page's own
// showTab runs in a context with the tab buttons of index.html as stand-ins. No browser.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const client = path.join(__dirname, "..", "client");
const read = name => fs.readFileSync(path.join(client, name), "utf8");
const html = read("index.html"), app = read("app.js");
const tabOf = name => { const start = html.indexOf(`data-tab="${name}"`, html.indexOf("</nav>")), from = html.lastIndexOf("<div", start);
  const next = html.indexOf('<div class="tab', start); return html.slice(from, next > 0 ? next : html.indexOf("</aside>", start)); };

test("a Tokens tab for both roles holds both palettes and both ways to make a token from a picture", () => {
  const nav = html.slice(html.indexOf('<nav id="tabs">'), html.indexOf("</nav>"));
  assert.match(nav, /<button data-tab="map" class="dm-only">Map<\/button>\s*<button data-tab="tokens">Tokens<\/button>/);
  const tokens = tabOf("tokens");
  assert.match(tokens, /^<div class="tab" data-tab="tokens" hidden>/);
  assert.match(tokens, /<section class="player-only">\s*<h3>Tokens <small>\(click to place\)<\/small><\/h3>\s*<div id="palettePlayer"><\/div>\s*<label class="upload">Make a token from a picture\s*<input type="file" id="uploadPlayer" accept="image\/png,image\/jpeg,image\/webp,image\/gif"><\/label>/);
  assert.match(tokens, /<section class="dm-only">\s*<h3>Tokens <small>\(click to place\)<\/small><\/h3>\s*<div id="palette"><\/div>\s*<label class="upload">Make a token from a picture\s*<input type="file" id="upload" accept="image\/png,image\/jpeg,image\/webp,image\/gif"><\/label>/);
  for (const id of ["palette", "palettePlayer", "upload", "uploadPlayer"]) assert.equal(html.split(`id="${id}"`).length, 2, id + " once");
  for (const other of ["party", "map"]) assert.equal(/id="(palette|palettePlayer|upload|uploadPlayer)"/.test(tabOf(other)), false, "no palette left in " + other);
  // placing and making work as before: the same handlers on the same ids
  assert.match(app, /const pal = \$\(isDM\(\) \? "#palette" : "#palettePlayer"\); pal\.innerHTML = "";/);
  assert.match(app, /\$\("#uploadPlayer"\)\.onchange = e => \$\("#upload"\)\.onchange\(e\);/);
});

// showTab with the buttons of index.html; dm-only ones carry their class as in the page
function panel(dm, storage = new Map()) {
  const nav = html.slice(html.indexOf('<nav id="tabs">'), html.indexOf("</nav>"));
  const buttons = [...nav.matchAll(/<button data-tab="([a-z]+)"( class="([^"]*)")?/g)].map(m => { const classes = new Set((m[3] || "").split(" ").filter(Boolean)), attrs = {};
    return { dataset: { tab: m[1] }, classes, attrs, classList: { contains: c => classes.has(c), toggle(c, on) { if (on) classes.add(c); else classes.delete(c); } }, setAttribute(k, v) { attrs[k] = String(v); } }; });
  const tabs = buttons.map(b => ({ dataset: { tab: b.dataset.tab }, hidden: false }));
  const el = () => ({ hidden: true, textContent: "", scrollTop: 0 });
  const els = { "#unread": el(), "#unread2": el(), "#log": el() };
  const code = app.slice(app.indexOf("// A tab this screen does not have"), app.indexOf('document.querySelectorAll("#tabs button").forEach(b => b.onclick'));
  const ctx = vm.createContext({ $: s => els[s], isDM: () => dm,
    document: { querySelectorAll: s => (s === "#tabs button" ? buttons : s === "aside .tab" ? tabs : []) },
    localStorage: { getItem: k => storage.get(k) ?? null, setItem: (k, v) => storage.set(k, String(v)) } });
  vm.runInContext(code, ctx);
  const shown = () => tabs.filter(t => !t.hidden).map(t => t.dataset.tab);
  return { show: n => vm.runInContext(`showTab(${JSON.stringify(n)})`, ctx), shown, storage, buttons };
}

test("showTab: a stored tab that no longer exists, or one this role does not have, falls back to the role's first tab", () => {
  const dm = panel(true);
  dm.show("tokens");
  assert.deepEqual(dm.shown(), ["tokens"]);
  assert.equal(dm.storage.get("dvtt-tab"), "tokens");
  assert.deepEqual(dm.buttons.map(b => b.attrs["aria-selected"]), dm.buttons.map(b => String(b.dataset.tab === "tokens")));
  assert.deepEqual(dm.buttons.map(b => b.tabIndex), dm.buttons.map(b => (b.dataset.tab === "tokens" ? 0 : -1)), "the open tab is the bar's one Tab stop");
  dm.show("scene"); // a name an older or newer layout may have left behind
  assert.deepEqual(dm.shown(), ["map"]);
  const player = panel(false);
  player.show("tokens");
  assert.deepEqual(player.shown(), ["tokens"], "players have the Tokens tab too");
  for (const stale of ["map", "scene", "", null]) { player.show(stale); assert.deepEqual(player.shown(), ["party"], String(stale)); }
  assert.equal(player.storage.get("dvtt-tab"), "party");
  assert.match(app, /showTab\(localStorage\.getItem\("dvtt-tab"\) \|\| \(isDM\(\) \? "map" : "party"\)\);/, "the stored tab is what is asked for on joining");
});
