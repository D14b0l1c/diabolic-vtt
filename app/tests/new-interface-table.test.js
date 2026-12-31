// Run from repository root: node --test app/tests/new-interface-table.test.js
// The game's screen in the new interface (client/shell/table.js, docs/new-interface.md), one role at a time. So far the TV:
// a screen that only watches, with the whole map and nothing to press.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const Table = require("../client/shell/table.js");
const Sections = require("../client/shell/sections.js");

const file = n => fs.readFileSync(path.join(__dirname, "..", "client", n), "utf8");

test("the first screen's link opens the TV screen, and only that address is one", () => {
  const link = Sections.tvLink("/", "abc234");
  assert.equal(link, "/?join=player&name=TV&screen=tv&code=ABC234");
  assert.equal(Table.isTv(link.slice(1)), true);
  for (const not of ["", "?join=player&name=TV", "?screen=dm", "?screen=TV", "?name=tv", null, undefined]) assert.equal(Table.isTv(not), false, String(not));
});

test("the TV shows the map, whose turn it is and what the game says, and nothing to press", () => {
  const css = file("shell/shell.css"), html = file("index.html"), code = file("shell/table.js");
  const hidden = css.slice(css.indexOf("/* ---------- the TV"));
  // everything a hand would press or read alone is put away; what a room watches stays
  for (const s of ["#sidePanel", ".panel-grip", "#drawerBtn", "#menuShow", "#heroAsk", "#dock button", "#whereNow", "#roomJump"]) assert.ok(hidden.includes("body.ui-new.ui-tv " + s), s + " is put away");
  for (const s of ["#turn", "#initBar", "#toast", "#board"]) assert.doesNotMatch(hidden, new RegExp("ui-tv " + s + "(?:,[^{]*)? \\{ display: none"), s + " stays");
  for (const id of ["sidePanel", "drawerBtn", "menuShow", "heroAsk", "dock", "whereNow", "roomJump", "turn", "initBar", "toast", "board", "leave"]) assert.ok(html.includes(`id="${id}"`), id + " is in the page");
  assert.match(code, /!body\.classList\.contains\("dm"\)/, "the DM's screen is never a TV");
  assert.match(code, /button\[data-a="watch"\]/, "the question about a hero is answered by the page's own Just watch");
  assert.match(code, /\$\("#leave"\)/, "the one way out is the page's own Leave");
  assert.match(code, /out\.hidden = true; \}, 4000\)/, "the way out goes away again by itself");
  assert.match(file("player.js"), /data-a="watch"/);
  // a story card and the turn strip are for the room: shown, with nothing in them to press
  assert.doesNotMatch(hidden, /ui-tv #tellCard(?:,[^{]*)? \{ display: none/, "story cards stay");
  for (const s of ["#tellCard button", "#initBar button", "#initBar input"]) assert.ok(hidden.includes("body.ui-new.ui-tv " + s), s + " is put away");
  assert.match(code, /querySelector\("\.tell-ok"\)/, "a card is closed by its own OK");
});

test("a story card stays on the TV as long as reading it aloud takes: at least 10 seconds, at most 90", () => {
  assert.equal(Table.readTime(""), 10000); assert.equal(Table.readTime(null), 10000);
  assert.equal(Table.readTime("one two three"), 10000);
  const words = n => Array.from({ length: n }, () => "word").join(" ");
  assert.equal(Table.readTime(words(40)), 22000);
  assert.ok(Table.readTime(words(100)) > Table.readTime(words(40)));
  assert.equal(Table.readTime(words(5000)), 90000);
});

test("Play can ask for the open game's backups: a tab of the DM's and a panel that was moved into it, nothing else", () => {
  const code = file("shell/table.js"), sections = file("shell/sections.js");
  assert.equal(Table.open("settings", "#gameBackups"), true);
  assert.equal(Table.open("library", "#somethingElse"), true, "an unknown panel only opens the tab");
  for (const tab of ["map", "chat", "", null]) assert.equal(Table.open(tab, "#gameBackups"), false, String(tab));
  assert.ok(Table.moved().includes("#gameBackups"));
  assert.match(code, /!doc\.body\.classList\.contains\("dm"\) \|\| \$\("#app"\)\.hidden\) return;/, "only on the DM's screen, once the game is open");
  assert.match(sections, /goOn\(\{ tab: "settings", show: "#gameBackups" \}\)/, "Play's button goes into the game by Continue's own way");
  assert.match(sections, /backupsLine\.hidden = !mineId\(\)/, "shown only on the screen of the open game's DM");
});

test("a player's seat: two tabs of the player's own, and a bar that leads to parts the page has", () => {
  const html = file("index.html"), code = file("shell/table.js"), css = file("shell/shell.css"), player = file("player.js");
  assert.deepEqual(Table.SEAT.map(t => t.id), ["journal", "group"]);
  // on a small screen the drawn-up menu stands on the bar and does not cover it
  assert.match(css, /@media \(max-width: 900px\) \{\s*body\.ui-new\.ui-seat #uiActions \{ position: relative; z-index: 13; \}\s*body\.ui-new\.ui-seat \{ --ui-bar: calc\(var\(--target-player\) \+ 13px\); \}[^\n]*\s*body\.ui-new\.ui-seat aside#sidePanel \{ bottom: var\(--ui-bar\)/);
  assert.match(code, /setProperty\("--ui-bar", h \+ "px"\)/, "the bar tells how tall it is, scrollbar and all");
  const dm = new Set(Table.TABS.map(t => t.id)), present = new Set([...html.matchAll(/data-tab="([a-z]+)"/g)].map(m => m[1]));
  for (const t of Table.SEAT) {
    assert.ok(!dm.has(t.id) && !present.has(t.id), t.id + " is a new tab");
    for (const [selector] of t.panels) { assert.match(selector, /^#[A-Za-z]+$/); assert.ok(html.includes(`id="${selector.slice(1)}"`), selector + " is in the page"); }
  }
  // the rulebooks go to the DM's Library or to a player's Journal, never both: one screen is one or the other
  assert.match(code, /fill\(dm \? TABS : SEAT\)/);
  const tabs = new Set(["party", "chat", ...Table.SEAT.map(t => t.id)]), ids = Table.ACTIONS.map(a => a.id);
  assert.equal(new Set(ids).size, ids.length);
  for (const a of Table.ACTIONS) {
    assert.ok(tabs.has(a.tab), a.id + " opens a tab a player has");
    assert.ok(!!a.sec !== !!a.show, a.id + " names one part");
    if (a.show) assert.ok((html + player).includes(`id="${a.show.slice(1)}"`), a.show + " is in the page, or drawn by it");
  }
  // the folded parts of My hero are found by the heading the page gives them
  assert.match(player, /d\.className = "mh-sec"; d\.dataset\.sec = name;/);
  for (const sec of ["Roll a die", "Try something", "Fight"]) assert.ok(player.includes("<h3>" + sec), sec + " is a heading of My hero");
  assert.match(code, /nav\.className = "player-only"/, "the DM never sees the bar");
  assert.match(code, /!doc\.body\.classList\.contains\("ui-tv"\)/, "nor a TV");
  assert.match(css, /body\.ui-new #uiActions\[hidden\][^{]*\{ display: none !important; \}/);
});

test("the DM's table: Scene is the first tab of the one panel, the tools stand left of the map, and nothing asks for the Scene panel in vain", () => {
  const html = file("index.html"), code = file("shell/table.js"), css = file("shell/shell.css"), app = file("app.js");
  assert.deepEqual({ ...Table.DESK }, { id: "scene", label: "Scene", panel: "#scene" });
  assert.ok(html.includes('<aside id="scene"') && !html.includes('data-tab="scene"'), "the Scene panel is in the page, and Scene is a new tab");
  for (const id of ["dock", "dmMode", "rulerBtn", "diceBtn", "findBtn", "sceneHide", "sceneShow", "initBar", "tabs"]) assert.ok(html.includes(`id="${id}"`), id + " is in the page");
  // the page opens the panel through these two, which the table takes over; they are functions of the page itself
  assert.match(app, /^function sceneOpen\(open\) \{/m); assert.match(app, /^function showTab\(name\) \{/m);
  assert.match(code, /win\.sceneOpen = open => \{ if \(!open \|\| \(fresh && last === "combat"\)\) return; win\.showTab\(DESK\.id\); out\(\); \};/, "asked for, the Scene tab opens at once; Combat keeps its own tab");
  assert.match(code, /scene\.hidden = true;/, "the panel keeps saying it is hidden, so that every script asks");
  assert.match(css, /body\.ui-new\.ui-desk aside#scene \{ display: block !important;/, "and shows all the same, in its tab");
  // Tokens are in the Map tab, and whatever asks for the Tokens tab finds them there
  assert.ok(html.includes('data-tab="tokens"') && html.includes('data-tab="map"'));
  assert.match(code, /if \(name === "tokens" && fold\) \{ name = "map"; fold\.open = true; \}/);
  // Library and Settings are reached from the tools; their tabs, and the Tokens tab, leave the row
  for (const s of ["#tabs #tab-library", "#tabs #tab-settings", "#tabs button[data-tab=tokens]", "#sceneHide", "#sceneShow"]) assert.ok(css.includes("body.ui-new.ui-desk " + s), s + " is put away");
  assert.match(code, /b\.id = "uiRail-" \+ t\.id;/);
  assert.match(code, /if \(dm\) desk\(doc, win, pages, out\); else seat\(doc, win, out\);/, "only on the DM's screen");
  // the column of tools is for screens wider than a phone; a phone keeps the row above the map
  assert.match(css, /@media \(min-width: 901px\) \{\n  body\.ui-new\.ui-desk #stageCol \{ display: grid;/);
});
