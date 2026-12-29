// Run from repository root: node --test app/tests/dice-button.test.js
// The Dice button above the map (client/ui-navigation.js): it opens Chat at the dice row. The page file runs with stand-in
// page pieces. No browser.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const client = path.join(__dirname, "..", "client");
const read = name => fs.readFileSync(path.join(client, name), "utf8");
const html = read("index.html"), app = read("app.js");

test("Dice sits beside Measure above the map, for everyone", () => {
  const dock = html.slice(html.indexOf('<div id="dock">'), html.indexOf('<div id="stage">'));
  assert.match(dock, /Measure<\/button>\s*<button id="diceBtn" class="mini" type="button" title="Open Chat at the dice">Dice<\/button>/);
  assert.doesNotMatch(dock.replace(/<div id="dmMode" class="dm-only"[\s\S]*?<\/div>/, ""), /dm-only/, "only the DM's mode switch (dm-modes.js) is the DM's");
  assert.equal(html.split('id="diceBtn"').length, 2, "once");
  assert.match(read("style.css"), /#diceBtn \{ margin: 4px 8px 4px 0; \}/);
});

test("the rolls and the DM's Secret box are Chat's, unchanged", () => {
  const chat = html.slice(html.indexOf('<div class="tab chat" data-tab="chat">'));
  assert.match(chat, /^<div class="tab chat" data-tab="chat">\s*<div class="qty"><label>Quantity <input type="number" id="qty" value="1" min="1" max="50" title="[^"]+"><\/label><label>Modifier <input type="number" id="dmod" value="0" title="[^"]+"><\/label><label class="dm-only"><input type="checkbox" id="secretRoll"> Secret \(DM only\)<\/label><\/div>\s*<div class="dice">/);
  assert.match(app, /const secret = \(\) => isDM\(\) && \$\("#secretRoll"\)\.checked;\nfunction roll\(expr, label, adv\) \{ send\(\{ type: "roll", expr, label, adv, secret: secret\(\) \}\); \}/);
  assert.match(app, /document\.querySelectorAll\("\.dice button"\)\.forEach\(b => b\.onclick = \(\) => \{/);
});

// two fields with one id: the page answers with the first, and the other one does nothing
test("no page of the app gives an id to two things", () => {
  const dir = path.join(__dirname, "..", "client"), pages = fs.readdirSync(dir).filter(f => f.endsWith(".html"));
  assert.ok(pages.includes("index.html"));
  for (const f of pages) {
    const ids = [...fs.readFileSync(path.join(dir, f), "utf8").replace(/<!--[\s\S]*?-->/g, "").matchAll(/\sid="([^"]+)"/g)].map(m => m[1]);
    assert.deepEqual(ids.filter((id, i) => ids.indexOf(id) !== i), [], f);
  }
});

function page({ narrow = false, menuClosed = false } = {}) {
  const calls = [], row = { scrollIntoView: o => calls.push(["scroll", o.block]) }, button = { addEventListener(t, fn) { this.click = fn; } };
  const ctx = vm.createContext({
    isDM: () => false, showTab: n => calls.push(["tab", n]), phone: () => narrow, drawer: o => calls.push(["drawer", o]), menuOpen: o => calls.push(["menu", o]),
    document: { addEventListener() {}, body: { classList: { contains: c => c === "menu-closed" && menuClosed } }, querySelectorAll: () => [],
      querySelector: s => (s === ".tab.chat .qty" ? row : null), getElementById: id => (id === "diceBtn" ? button : null) },
  });
  vm.runInContext(read("ui-navigation.js"), ctx);
  button.click();
  return calls;
}

test("Dice opens Chat and brings the dice row into view, showing a hidden menu or the phone's drawer first", () => {
  assert.deepEqual(page(), [["tab", "chat"], ["scroll", "nearest"]]);
  assert.deepEqual(page({ menuClosed: true }), [["menu", true], ["tab", "chat"], ["scroll", "nearest"]]);
  assert.deepEqual(page({ narrow: true }), [["drawer", true], ["tab", "chat"], ["scroll", "nearest"]]);
});
