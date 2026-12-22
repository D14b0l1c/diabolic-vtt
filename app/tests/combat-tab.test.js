// Run from repository root: node --test app/tests/combat-tab.test.js
// The DM's Combat tab and the players' read-only Combat block (client/combat-tab.js, with client/initiative.js). The page
// files run in a context with stand-in page pieces. No browser.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const client = path.join(__dirname, "..", "client");
const read = name => fs.readFileSync(path.join(client, name), "utf8");
const html = read("index.html"), css = read("style.css");
const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const tabOf = name => { const start = html.indexOf(`data-tab="${name}"`, html.indexOf("</nav>")), from = html.lastIndexOf("<div", start);
  const next = html.indexOf('<div class="tab', start); return html.slice(from, next > 0 ? next : html.indexOf("</aside>", start)); };

test("the DM's Combat tab has every initiative control and the two ways into the Scene panel", () => {
  assert.match(html, /<button data-tab="tokens">Tokens<\/button>\s*<button data-tab="combat" class="dm-only">Combat<\/button>/);
  const combat = tabOf("combat");
  assert.match(combat, /^<div class="tab dm-only" data-tab="combat" hidden>/);
  assert.match(combat, /<h3>Initiative <small>\(this room\)<\/small><\/h3>\s*<button id="initAsk" class="mini" title="[^"]+">Ask players to roll initiative<\/button>\s*<button id="initRoll" class="mini">Roll initiative for everyone here<\/button>\s*<button id="removeDefeated" class="mini" title="[^"]+">Remove defeated monsters<\/button>/);
  for (const id of ["initAsk", "initRoll", "removeDefeated"]) { assert.equal(html.split(`id="${id}"`).length, 2, id + " once"); assert.equal(tabOf("map").includes(`id="${id}"`), false, id + " left the Map tab"); }
  const scene = html.slice(html.indexOf('<aside id="scene"'), html.indexOf("</aside>"));
  for (const id of ["monsterCombat", "encounterControls"]) {
    assert.match(combat, new RegExp(`<button class="mini" type="button" data-scene="${id}"`));
    assert.match(scene, new RegExp(`<section id="${id}" class="dm-only"><details`), id + " is in the Scene panel, folded in a details");
  }
  const at = s => html.indexOf(`<script src="${s}"></script>`);
  assert.ok(at("initiative.js") < at("combat-tab.js") && at("ui-navigation.js") > 0);
});

test("players get a Combat block right under My hero, hidden until initiative runs; no new colours", () => {
  assert.match(tabOf("party"), /<section id="myHero" class="player-only"><\/section>\s*<!--[^>]*-->\s*<section id="playerCombat" class="player-only" aria-label="Combat" hidden><\/section>/);
  const mine = css.split("\n").filter(l => /\.fight|#playerCombat/.test(l)).join("\n");
  assert.ok(mine.includes("var(--accent)"));
  assert.match(css, /#tabs \{ flex-wrap: wrap; \} #tabs button \{ flex: 1 0 auto; \}/, "five tab buttons wrap on a narrow panel");
  assert.equal(/#[0-9a-f]{3,8}\b|rgb|hsl/i.test(mine.replace(/#playerCombat|#tabs/g, "")), false, "only the existing accent");
  assert.match(read("app.js"), /function renderAll\(\) \{[^\n]*if \(typeof renderCombatTab === "function"\) renderCombatTab\(\); \}/);
});

// initiative.js and combat-tab.js in one context: the tab button, the block, and what was sent
function page(state, { dm = false, who = "Ana", playing = null } = {}) {
  const els = {}, sent = [], logs = [];
  const style = { setProperty() {}, removeProperty() {} };
  const el = () => { const classes = new Set(); return { innerHTML: "", hidden: true, title: "", handlers: {}, style, clientTop: 0, classes,
    classList: { toggle(c, on) { if (on) classes.add(c); else classes.delete(c); } }, getBoundingClientRect: () => ({ top: 0, bottom: 0 }), contains: () => false,
    querySelector: () => ({ querySelector: () => null, getBoundingClientRect: () => ({}) }), addEventListener(t, fn) { this.handlers[t] = fn; } }; };
  const tabButton = el();
  const ctx = vm.createContext({ $: s => els[s] || (els[s] = el()), state, viewMap: () => "/lair", isDM: () => dm, esc, me: { name: who }, connection: "c1",
    playing: () => state.sheets.find(s => s.id === playing) || null, screenName: () => "", mySheet: sh => !!sh && sh.id === playing, HeroCues: { turns: () => [], turnCues: () => [], defeated: () => [] },
    send: a => sent.push(a), sendTold: async a => { sent.push(a); return { ok: true, status: 200, json: async () => ({ message: "You have 20 feet of movement left this turn." }) }; },
    alertLog: t => logs.push(t), confirm: () => true,
    document: { activeElement: null, documentElement: { style, setAttribute() {}, removeAttribute() {} }, querySelector: s => (s === '#tabs button[data-tab="combat"]' ? tabButton : null) },
    window: { addEventListener() {} } });
  vm.runInContext(read("initiative.js") + "\n" + read("combat-tab.js"), ctx);
  vm.runInContext("renderCombatTab()", ctx);
  const box = els["#playerCombat"];
  return { box, tabButton, sent, logs, click: data => box.handlers.click({ target: { dataset: data } }) };
}
const sheets = [{ id: "h1", name: "Ana's hero", owner: "Ana" }, { id: "h2", name: "Bo's hero", owner: "Bo" }];
const tokens = [{ id: "t1", sheetId: "h1", map: "/lair" }, { id: "t2", sheetId: "h2", map: "/lair" }, { id: "t3", map: "/lair" }];
const fight = (turn, extra = {}) => ({ sheets, tokens, init: { "/lair": { round: 2, turn, order: [{ id: "a", name: "Ana's hero", tokenId: "t1", value: 18 }, { id: "b", name: "Bo's hero", tokenId: "t2", value: 12 }, { id: "c", name: "Ghoul", tokenId: "t3", value: 7 }], ...extra } } });

test("with no initiative in the room the player's block is hidden and the DM's tab button is plain", () => {
  const player = page({ sheets, tokens, init: {} }, { playing: "h1" });
  assert.equal(player.box.hidden, true);
  assert.equal(player.box.innerHTML, "");
  const dm = page({ sheets, tokens, init: { "/hall": { round: 1, turn: 0, order: [{ name: "x" }] } } }, { dm: true });
  assert.equal(dm.tabButton.classes.has("fight"), false, "a fight in another room does not count");
});

test("while a fight is on: the DM's Combat button stands out, and the DM never gets the player's block", () => {
  const dm = page(fight(0), { dm: true });
  assert.equal(dm.tabButton.classes.has("fight"), true);
  assert.equal(dm.tabButton.title, "A fight is on in this room");
  assert.equal(dm.box.hidden, true);
});

test("the player's block lists the order and whose turn it is, and Movement left? asks as the strip does", async () => {
  const mine = page(fight(0), { playing: "h1" });
  assert.equal(mine.box.hidden, false);
  assert.match(mine.box.innerHTML, /<h3>Combat <small>round 2<\/small><\/h3><p class="combat-turn">Now: <b>Ana&#39;s hero<\/b><\/p>/);
  assert.match(mine.box.innerHTML, /<ol class="combat-order" aria-label="Initiative order"><li class="now" aria-current="true">Ana&#39;s hero <small>18<\/small><\/li><li>Bo&#39;s hero <small>12<\/small><\/li><li>Ghoul <small>7<\/small><\/li><\/ol>/);
  assert.match(mine.box.innerHTML, /<button class="mini" type="button" data-movement="t1">Movement left\?<\/button>$/);
  assert.equal(mine.tabButton.classes.has("fight"), false, "players have no Combat tab");
  mine.click({ movement: "t1" });
  await new Promise(r => setImmediate(r));
  assert.deepEqual(JSON.parse(JSON.stringify(mine.sent)), [{ type: "initMovementRemaining", map: "/lair", tokenId: "t1", connection: "c1" }]);
  assert.deepEqual(mine.logs, ["You have 20 feet of movement left this turn."]);
  // somebody else's turn, the order still waiting, or a hidden enemy acting: no Movement left?, nothing to change
  const other = page(fight(1), { playing: "h1" });
  assert.match(other.box.innerHTML, /Now: <b>Bo&#39;s hero<\/b>/);
  assert.equal(other.box.innerHTML.includes("data-movement"), false);
  const waiting = page(fight(0, { waiting: true, order: [{ id: "a", name: "Ana's hero", tokenId: "t1", pending: true }] }), { playing: "h1" });
  assert.match(waiting.box.innerHTML, /<h3>Combat <small><\/small><\/h3><p class="combat-turn">Waiting for initiative rolls\.<\/p>/);
  assert.match(waiting.box.innerHTML, /<li>Ana&#39;s hero <small>waiting<\/small><\/li>/);
  assert.equal(waiting.box.innerHTML.includes("data-movement"), false);
  assert.match(page(fight(0, { hiddenTurn: true }), { playing: "h1" }).box.innerHTML, /A hidden enemy acts\./);
  for (const p of [mine, other, waiting]) assert.equal(/<input|data-a=|data-end=|data-rm=/.test(p.box.innerHTML), false, "read only");
});

test("the two Scene buttons open the Scene panel at their section and unfold it, for the DM only", () => {
  const run = dm => {
    const calls = [], places = {};
    for (const id of ["monsterCombat", "encounterControls"]) { const fold = { open: false }; places[id] = { fold, tagName: "SECTION", querySelector: s => (s === ":scope > details" ? fold : null), scrollIntoView: o => calls.push([id, o.block]) }; }
    const buttons = [...tabOf("combat").matchAll(/data-scene="([a-zA-Z]+)"/g)].map(m => ({ dataset: { scene: m[1] }, addEventListener(t, fn) { this.click = fn; } }));
    const ctx = vm.createContext({ isDM: () => dm, sceneOpen: open => calls.push(["scene", open]),
      document: { addEventListener() {}, getElementById: id => (places[id] ? places[id] : null), querySelectorAll: s => (s === "button[data-scene]" ? buttons : []) } });
    vm.runInContext(read("ui-navigation.js"), ctx);
    for (const b of buttons) b.click();
    return { calls, places };
  };
  const dm = run(true);
  assert.deepEqual(dm.calls, [["scene", true], ["monsterCombat", "start"], ["scene", true], ["encounterControls", "start"]]);
  assert.ok(dm.places.monsterCombat.fold.open && dm.places.encounterControls.fold.open);
  const player = run(false);
  assert.deepEqual(player.calls, []);
  assert.equal(player.places.monsterCombat.fold.open, false);
});
