// Run from repository root: node --test app/tests/tab-keys.test.js
// Alt+number keys for the side panel's tabs, the line that names the opened tab, and the list of keys
// (client/ui-navigation.js). The page file runs with the tab buttons of index.html as stand-ins. No browser.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const client = path.join(__dirname, "..", "client");
const read = name => fs.readFileSync(path.join(client, name), "utf8");
const html = read("index.html");
const nav = html.slice(html.indexOf('<nav id="tabs">'), html.indexOf("</nav>"));

// the buttons of the nav, each with its role spans and the text before them, as a browser would give them
function buttons() {
  return [...nav.matchAll(/<button data-tab="([a-z]+)"( class="([^"]*)")?>(.*?)<\/button>/g)].map(m => {
    const classes = new Set((m[3] || "").split(" ").filter(Boolean)), inner = m[4];
    const span = cls => { const s = inner.match(new RegExp(`<span class="${cls}">([^<]*)</span>`)); return s ? { textContent: s[1] } : null; };
    return { dataset: { tab: m[1] }, classList: { contains: c => classes.has(c) }, querySelector: s => span(s.slice(1)), firstChild: { textContent: inner.replace(/<[^>]*>[^<]*<\/[^>]*>/g, "").replace(/<[^>]*>/g, "") } };
  });
}
function page({ dm = true, active = { tagName: "BODY" }, menuClosed = false, narrow = false, find = null } = {}) {
  const shown = [], line = { textContent: "" }, calls = [];
  let keydown = null;
  const ctx = vm.createContext({
    isDM: () => dm, showTab: n => shown.push(n), phone: () => narrow, drawer: o => calls.push(["drawer", o]), menuOpen: o => calls.push(["menu", o]),
    document: { activeElement: active, body: { classList: { contains: c => c === "menu-closed" && menuClosed } },
      addEventListener: (t, fn) => { if (t === "keydown") keydown = fn; },
      querySelectorAll: s => (s === "#tabs button" ? buttons() : []), getElementById: id => (id === "tabAnnounce" ? line : null),
      querySelector: s => (s === "#lookupQ" ? find : null) },
  });
  vm.runInContext(read("ui-navigation.js"), ctx);
  const press = (code, mods = { altKey: true }) => { const e = { code, key: code.replace(/^(Digit|Key)/, ""), ...mods, defaultPrevented: false, preventDefault() { this.defaultPrevented = true; } }; keydown(e); return e; };
  return { shown, line, calls, press, keydown: e => keydown(e), api: ctx.UiNav };
}

test("Alt+1 to Alt+5 open the tabs in the order of their buttons on the DM's screen", () => {
  assert.deepEqual(buttons().map(b => b.dataset.tab), ["party", "map", "tokens", "combat", "chat"]);
  const p = page();
  for (let n = 1; n <= 5; n++) assert.equal(p.press("Digit" + n).defaultPrevented, true);
  assert.deepEqual(p.shown, ["party", "map", "tokens", "combat", "chat"]);
  p.press("Digit6"); p.press("Digit0");
  assert.equal(p.shown.length, 5, "no tab six, nothing for 0");
});

test("a player's keys for the DM's tabs do nothing, and their own work", () => {
  const p = page({ dm: false });
  const map = p.press("Digit2"), combat = p.press("Digit4");
  assert.equal(map.defaultPrevented || combat.defaultPrevented, false, "the key is left to the browser");
  p.press("Digit1"); p.press("Digit3"); p.press("Digit5");
  assert.deepEqual(p.shown, ["party", "tokens", "chat"]);
});

test("no key while typing in a field, without Alt, with other modifiers, held down, or for a letter", () => {
  for (const tagName of ["INPUT", "TEXTAREA", "SELECT"]) { const p = page({ active: { tagName } }); p.press("Digit1"); assert.deepEqual(p.shown, [], tagName); }
  const editable = page({ active: { tagName: "DIV", isContentEditable: true } }); editable.press("Digit1"); assert.deepEqual(editable.shown, []);
  const p = page();
  p.press("Digit1", {}); p.press("Digit1", { altKey: true, ctrlKey: true }); p.press("Digit1", { altKey: true, metaKey: true }); p.press("Digit1", { altKey: true, shiftKey: true });
  p.press("Digit1", { altKey: true, repeat: true });
  // the map editor's tool letters and the ruler's M, with or without Alt, are not tab keys
  for (const k of "VWRDNLAXOM") { p.press("Key" + k); p.press("Key" + k, {}); }
  assert.deepEqual(p.shown, []);
});

test("a key opens a hidden menu first: the side panel on a wide screen, the drawer on a phone", () => {
  const wide = page({ menuClosed: true }); wide.press("Digit5");
  assert.deepEqual(wide.calls, [["menu", true]]);
  const phone = page({ narrow: true }); phone.press("Digit5");
  assert.deepEqual(phone.calls, [["drawer", true]]);
  const open = page(); open.press("Digit5");
  assert.deepEqual(open.calls, []);
});

test("the opened tab is named in a polite status line, by the name this role sees", () => {
  assert.match(html, /<\/nav>\s*<p id="tabAnnounce" class="visually-hidden" role="status" aria-live="polite"><\/p>/);
  assert.match(read("style.css"), /\.visually-hidden \{ position: absolute; width: 1px; height: 1px; overflow: hidden;/);
  assert.match(read("app.js"), /localStorage\.setItem\("dvtt-tab", name\);\s*if \(typeof UiNav === "object" && UiNav\) UiNav\.announce\(name\);/);
  const dm = page();
  dm.api.announce("party"); assert.equal(dm.line.textContent, "Characters tab open");
  dm.api.announce("chat"); assert.equal(dm.line.textContent, "Chat tab open", "the unread count is not read out");
  const player = page({ dm: false });
  player.api.announce("party"); assert.equal(player.line.textContent, "My hero tab open");
  player.api.announce("nothing"); assert.equal(player.line.textContent, "My hero tab open", "an unknown tab changes nothing");
});

test("the list of keys follows the buttons: same order and names, and the DM's tabs are listed for the DM only", () => {
  const help = html.slice(html.indexOf('<details id="tabKeysHelp">'), html.indexOf("</details>", html.indexOf('<details id="tabKeysHelp">')));
  assert.match(help, /<summary>Keys for these tabs<\/summary>/);
  const items = [...help.matchAll(/<li( class="([^"]*)")?><b>Alt\+(\d)<\/b> — (.*?)<\/li>/g)];
  const names = { party: "<span class=\"dm-only\">Characters</span><span class=\"player-only\">My hero</span>", map: "Map", tokens: "Tokens", combat: "Combat", chat: "Chat" };
  assert.deepEqual(items.map(m => [Number(m[3]), m[4], m[2] || ""]), buttons().map((b, i) => [i + 1, names[b.dataset.tab], b.classList.contains("dm-only") ? "dm-only" : ""]));
  assert.match(help, /On a Mac, use Option\. The keys do nothing while typing in a field\./);
});

test("the tab bar is a set of tabs: Left, Right, Home and End move between this screen's tabs and open them", () => {
  const { arrowTab } = page().api;
  const dm = ["party", "map", "tokens", "combat", "chat"], player = ["party", "tokens", "chat"];
  assert.deepEqual(["ArrowRight", "ArrowLeft", "Home", "End"].map(k => arrowTab(dm, "map", k)), ["tokens", "party", "party", "chat"]);
  assert.equal(arrowTab(dm, "chat", "ArrowRight"), "party", "Right wraps round");
  assert.equal(arrowTab(dm, "party", "ArrowLeft"), "chat", "Left wraps round");
  assert.equal(arrowTab(player, "party", "ArrowRight"), "tokens", "a player's screen skips the DM's tabs");
  assert.equal(arrowTab(dm, "map", "ArrowUp"), null);
  // in the page: an arrow on a focused tab button opens the next tab
  const p = page({ dm: false });
  const on = { dataset: { tab: "tokens" } }, e = { key: "ArrowRight", target: { closest: s => (s === "#tabs button" ? on : null) }, preventDefault() { this.stopped = true; } };
  p.keydown(e);
  assert.deepEqual([p.shown, e.stopped], [["chat"], true]);
  // showTab keeps the selection and the single Tab stop (app.js)
  const app = read("app.js");
  assert.match(app, /b\.setAttribute\("aria-selected", String\(on\)\); b\.tabIndex = on \? 0 : -1;/);
});

test("/ puts the cursor in Find, from anywhere but a field; Find sits above the tabs, with a Find button above the map", () => {
  const focused = [], box = { focus: () => focused.push("find"), select() {} };
  const p = page({ menuClosed: true, find: box });
  const e = p.press("Slash", { key: "/" });
  assert.deepEqual([e.defaultPrevented, focused, p.calls], [true, ["find"], [["menu", true]]], "a tucked-away menu is shown first");
  for (const tagName of ["INPUT", "TEXTAREA", "SELECT"]) { const q = page({ active: { tagName }, find: box }); const k = q.press("Slash", { key: "/" }); assert.equal(k.defaultPrevented, false, tagName); }
  const withCtrl = page({ find: box }).press("Slash", { key: "/", ctrlKey: true }); assert.equal(withCtrl.defaultPrevented, false);
  const menu = html.slice(html.indexOf('<aside id="sidePanel"'));
  assert.ok(menu.indexOf('<section id="lookupBox" role="search" aria-label="Find">') < menu.indexOf('<nav id="tabs">'), "Find is above the tabs, so it is in every tab");
  assert.match(menu, /<label class="find-row"><span>Find<\/span> <input id="lookupQ" type="search"/);
  const dock = html.slice(html.indexOf('<div id="dock">'), html.indexOf('<div id="stage">'));
  assert.match(dock, /<button id="findBtn" class="mini" type="button" title="Find a spell, a rule or a character\. Key \/">Find<\/button>/);
});

// A browser is what lays the panel out; this pins the rules that keep a short screen's tab from running under the list of keys.
test("on a short screen no tab is squeezed under the list of keys, and the chat log keeps to the room left over", () => {
  const css = read("style.css");
  assert.match(css, /^aside \.tab \{ flex-shrink: 0; \}/m);
  assert.match(css, /^aside \.tab\.chat \{ flex: 1 0 auto; \}/m);
  assert.match(css, /^aside \.tab\.chat #log \{ contain: size; \}/m);
  // the later rules win over the earlier "flex: 1", which let the chat tab shrink to nothing
  assert.ok(css.indexOf("aside .tab.chat { flex: 1 0 auto; }") > css.indexOf("aside .tab.chat { flex: 1; }"));
});
