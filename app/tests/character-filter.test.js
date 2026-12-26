// Run from repository root: node --test app/tests/character-filter.test.js
// The DM's Characters tab with Players / NPCs / Monsters (client/character-filter.js) and the way from it to the Groups in the
// Scene panel (client/ui-navigation.js). The page files run in a context with stand-in page pieces. No browser.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const SheetRoles = require("../client/sheet-roles");

const client = path.join(__dirname, "..", "client");
const read = name => fs.readFileSync(path.join(client, name), "utf8");
const html = read("index.html"), css = read("style.css");
const partyTab = () => html.slice(html.indexOf('<div class="tab" data-tab="party">'), html.indexOf('<div class="tab dm-only" data-tab="map">'));

test("the DM's tab is called Characters, players keep My hero, and the three buttons are the DM's only", () => {
  assert.match(html, /<button data-tab="party"><span class="dm-only">Characters<\/span><span class="player-only">My hero<\/span><\/button>/);
  const tab = partyTab();
  assert.match(tab, /<div id="charFilter" class="dm-only" role="group" aria-label="Show which characters">\s*<button class="mini" type="button" data-filter="hero" aria-pressed="true"[^>]*>Players<\/button>\s*<button class="mini" type="button" data-filter="npc" aria-pressed="false"[^>]*>NPCs<\/button>\s*<button class="mini" type="button" data-filter="monster" aria-pressed="false"[^>]*>Monsters<\/button>/);
  assert.match(css, /body:not\(\.dm\) \.dm-only \{ display: none !important; \}/, "players see none of it, whatever the filter's own display rule says");
});

test("the Monsters list moved from the Map tab to the Characters tab unchanged, under Monsters", () => {
  assert.equal(html.split('id="monsters"').length, 2, "one Monsters list");
  assert.match(partyTab(), /<section class="dm-only" data-kind="monster">\s*<h3>Monsters<\/h3>\s*<select id="monsters" aria-label="Monster stats"><\/select>\s*<\/section>/);
  const map = html.slice(html.indexOf('<div class="tab dm-only" data-tab="map">'), html.indexOf('<div class="tab chat"'));
  assert.equal(map.includes('id="monsters"'), false);
  // the same handlers: picking opens the card, Open stats on a token card picks it
  assert.match(read("monsters.js"), /\$\("#monsters"\)\.onchange = async e => \{/);
  assert.match(read("app.js"), /if \(a === "stats"\) \{ const mon = cardMonster\(t\); if \(mon\) \{ \$\("#monsters"\)\.value = mon\.name; \$\("#monsters"\)\.onchange\(\{ target: \$\("#monsters"\) \}\); \} \}/);
});

test("Online, the party level and the Groups link are under Players; style.css hides every other kind", () => {
  const tab = partyTab();
  assert.match(tab, /<details class="dm-only" data-kind="hero"><summary><b>Players — Groups<\/b><\/summary>[^\n]*<button id="openPlayerGroups" type="button" class="mini" data-scene="lairGroups">Open Groups<\/button><\/details>/);
  assert.match(tab, /<div class="dm-only party" data-kind="hero"><span id="partyInfo"><\/span> <button id="restAll"[^\n]*<button id="restOffer"[^\n]*<button id="levelUp"/);
  assert.match(tab, /<section class="dm-only" data-kind="hero">\s*<h3>Online<\/h3>\s*<div id="online"><\/div>/);
  for (const k of ["hero", "npc", "monster"]) assert.ok(css.includes(`body.dm .tab[data-filter="${k}"] [data-kind]:not([data-kind="${k}"])`), k);
  assert.match(css, /body\.dm \.tab\[data-filter\] \.char-group \{ display: none !important; \}/);
  // each row of the list carries its kind: a companion is an NPC, a hand-built monster a monster, no role a hero
  assert.match(read("sheet.js"), /d\.dataset\.kind = SheetRoles\.role\(s\);/);
  assert.deepEqual([{}, { role: "npc", companionOf: "h1" }, { role: "npc" }, { role: "monster" }].map(SheetRoles.role), ["hero", "npc", "npc", "monster"]);
  assert.match(read("sheet.js"), /if \(typeof CharacterFilter === "object" && CharacterFilter\) CharacterFilter\.refresh\(\);/);
});

// character-filter.js with a stand-in tab, the three buttons and a list of rows of the given kinds
function page({ storage = new Map(), rows = [] } = {}) {
  const tab = { dataset: {} }, note = { textContent: "", hidden: true };
  const buttons = ["hero", "npc", "monster"].map(filter => { const classes = new Set(), attrs = {}, listeners = {};
    return { dataset: { filter }, classes, attrs, listeners, classList: { toggle(c, on) { if (on) classes.add(c); else classes.delete(c); } },
      setAttribute(k, v) { attrs[k] = String(v); }, addEventListener(t, fn) { listeners[t] = fn; } }; });
  const list = { querySelectorAll: () => rows.map(kind => ({ dataset: { kind } })) };
  const ctx = vm.createContext({
    document: { querySelector: s => (s === '.tab[data-tab="party"]' ? tab : null), querySelectorAll: s => (s === "#charFilter button" ? buttons : []),
      getElementById: id => ({ charList: list, charFilterEmpty: note })[id] || null },
    localStorage: { getItem: k => (storage.has(k) ? storage.get(k) : null), setItem: (k, v) => storage.set(k, String(v)) },
  });
  vm.runInContext(read("character-filter.js"), ctx);
  return { tab, note, buttons, storage, click: k => buttons.find(b => b.dataset.filter === k).listeners.click() };
}

test("Players is the default; a button shows only its kind, is remembered, and a strange stored value means Players", () => {
  const p = page({ rows: ["hero", "npc"] });
  assert.equal(p.tab.dataset.filter, "hero");
  assert.equal(p.buttons[0].attrs["aria-pressed"], "true");
  p.click("npc");
  assert.equal(p.tab.dataset.filter, "npc");
  assert.deepEqual(p.buttons.map(b => b.attrs["aria-pressed"]), ["false", "true", "false"]);
  assert.ok(p.buttons[1].classes.has("on") && !p.buttons[0].classes.has("on"));
  assert.equal(p.storage.get("dvtt-charfilter"), "npc");
  assert.equal(page({ storage: p.storage }).tab.dataset.filter, "npc", "after a reload");
  assert.equal(page({ storage: new Map([["dvtt-charfilter", "villains"]]) }).tab.dataset.filter, "hero");
});

test("a kind with no sheets says so in one line; Monsters needs no line, the list of monsters is there", () => {
  const p = page({ rows: ["hero", "hero"] });
  assert.equal(p.note.hidden, true);
  p.click("npc");
  assert.equal(p.note.hidden, false);
  assert.equal(p.note.textContent, "No NPCs yet. Build a character to add one.");
  p.click("monster");
  assert.equal(p.note.hidden, true);
  const none = page({ rows: [] }); none.click("npc");
  assert.equal(none.note.hidden, true, "with no sheets at all the list's own line is enough");
});

// ui-navigation.js: Open Groups opens the Scene panel at the Groups, for the DM only
function nav({ dm = true } = {}) {
  const calls = [], fold = { open: false }, place = { tagName: "SECTION", querySelector: () => fold, scrollIntoView: o => calls.push(["scroll", o]) };
  const button = { dataset: { scene: "lairGroups" }, listeners: {}, addEventListener(t, fn) { this.listeners[t] = fn; } };
  const ctx = vm.createContext({ isDM: () => dm, sceneOpen: open => calls.push(["scene", open]),
    document: { addEventListener() {}, getElementById: id => (id === "lairGroups" ? place : null), querySelectorAll: s => (s === "button[data-scene]" ? [button] : []) } });
  vm.runInContext(read("ui-navigation.js"), ctx);
  return { calls, fold, click: () => button.listeners.click(), api: ctx.UiNav };
}

test("Open Groups opens the Scene panel and scrolls to the Groups; a player's page does nothing", () => {
  const dm = nav();
  dm.click();
  assert.deepEqual(JSON.parse(JSON.stringify(dm.calls)), [["scene", true], ["scroll", { block: "start" }]]);
  const player = nav({ dm: false });
  player.click();
  assert.deepEqual(player.calls, []);
  assert.equal(player.api.openScene("lairGroups"), false);
  const at = s => html.indexOf(`<script src="${s}"></script>`);
  assert.ok(at("app.js") < at("ui-navigation.js") && at("ui-navigation.js") < at("character-filter.js") && at("character-filter.js") < at("sheet.js"));
});
