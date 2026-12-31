// Run from repository root: node --test app/tests/new-interface-parts.test.js
// The shared parts of the new interface (client/shell/parts.js; docs/ui-design-system.md, Parts of the new screens): what they
// decide without a page, and the rules their styles keep. How they look and act is on the sample page, /shell/parts.html.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const Parts = require("../client/shell/parts.js");
const read = f => fs.readFileSync(path.join(__dirname, "..", "client", f), "utf8").replace(/\r/g, "");

test("arrow keys go round a row of tabs or a menu; Home and End go to its ends; other keys are not taken", () => {
  assert.deepEqual([[0, "ArrowRight"], [2, "ArrowRight"], [0, "ArrowLeft"], [2, "ArrowUp"], [1, "ArrowDown"], [1, "Home"], [1, "End"]].map(([at, k]) => Parts.step(at, 3, k)), [1, 0, 2, 1, 2, 0, 2]);
  assert.equal(Parts.step(-1, 3, "ArrowRight"), 0); assert.equal(Parts.step(1, 3, "a"), null); assert.equal(Parts.step(0, 0, "End"), null);
});

test("a panel comes back as it was left; what is kept from an older version or damaged does no harm", () => {
  const tabs = ["scene", "party", "chat"], first = { open: true, tab: "scene", second: "" };
  for (const text of [null, undefined, "", "{", "null", "7", "[]", "{}"]) assert.deepEqual(Parts.panelState(text, tabs), first, String(text));
  assert.equal(Parts.panelState(null, tabs, false).open, false, "a narrow screen begins with it closed"); assert.equal(Parts.panelState('{"open":true}', tabs, false).open, true, "unless it was opened there");
  const left = { open: false, tab: "chat", second: "party" };
  assert.deepEqual(Parts.panelState(JSON.stringify(left), tabs), left);
  assert.deepEqual(Parts.panelState('{"open":"no","tab":"fight","second":"scene"}', tabs), first, "a tab this screen has not, and never one tab in both halves");
});

test("a tab is in one half at a time: choosing the other half's tab changes the two", () => {
  const tabs = ["scene", "party", "chat"], whole = { open: true, tab: "scene", second: "" }, two = Parts.splitPanel(whole, tabs);
  assert.deepEqual(two, { open: true, tab: "scene", second: "party" });
  assert.deepEqual(Parts.chooseTab(two, "tab", "party"), { open: true, tab: "party", second: "scene" });
  assert.deepEqual(Parts.chooseTab(two, "second", "scene"), { open: true, tab: "party", second: "scene" });
  assert.deepEqual(Parts.chooseTab(two, "second", "chat"), { open: true, tab: "scene", second: "chat" });
  assert.deepEqual(Parts.splitPanel(two, tabs), whole); assert.equal(Parts.splitPanel(whole, ["scene"]).second, "", "one tab is not split");
});

test("a list is searched by every word, in any order, together with its filters", () => {
  const items = [{ name: "Frost Lance", note: "cold", tags: { kind: "Spell", from: "Own" } }, { name: "Lance", tags: { kind: "Weapon", from: "Own" } }, { name: "Plain" }];
  const names = (typed, chosen = {}) => Parts.matching(items, typed, chosen).map(i => i.name);
  assert.deepEqual(names(""), ["Frost Lance", "Lance", "Plain"]); assert.deepEqual(names("  LANCE  frost "), ["Frost Lance"]); assert.deepEqual(names("lance weapon"), ["Lance"]);
  assert.deepEqual(names("", { kind: "Spell", from: "" }), ["Frost Lance"]); assert.deepEqual(names("lance", { kind: "Spell" }), ["Frost Lance"]); assert.deepEqual(names("dragon"), []);
});

test("what can be done with a thing has one order and one wording", () => {
  assert.deepEqual(Parts.ACTIONS.map(a => a[1]), ["Open", "Rename", "Copy", "Save as file", "Add to a campaign or game", "Delete"]);
});

test("the styles use the tokens only: no colour, text size or focus ring of their own", () => {
  const css = read("shell/shell.css").replace(/\/\*[\s\S]*?\*\//g, ""), root = read("style.css");
  assert.deepEqual(css.match(/#[0-9a-f]{3,8}\b|\brgba?\(|\bhsla?\(/gi) || [], []);
  for (const m of css.matchAll(/font(?:-size)?:([^;}]*)/g)) assert.doesNotMatch(m[1], /\d(px|rem|em)/, m[0]);
  for (const m of css.matchAll(/var\(--([a-z-]+)/g)) assert.ok(m[1] === "focus" || root.includes("--" + m[1] + ":") || css.includes("--" + m[1] + ": calc("), "--" + m[1] + " is a token, or a measure the shell works out from tokens");
  for (const m of css.matchAll(/([^{}]+)\{[^}]*outline: ?none/g)) assert.match(m[1], /\.ui-main:focus $/, "only the page itself, which has a line of its own");
  assert.match(css, /\.ui-main:focus-visible \{ box-shadow: [^}]*var\(--focus/);
});

test("the sample page takes its words and styles as the other pages do: nothing inline", () => {
  const html = read("shell/parts.html");
  assert.doesNotMatch(html, /<style|style=|\son[a-z]+=|<script>/); assert.match(html, /<html lang="en">/);
  for (const m of html.matchAll(/(?:src|href)="([^"]+\.(?:js|css))"/g)) assert.ok(fs.existsSync(path.join(__dirname, "../client/shell", m[1])), m[1]);
});
