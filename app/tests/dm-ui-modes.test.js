// Run from repository root: node --test app/tests/dm-ui-modes.test.js
// Phase 3 modes: the DM's Play | Build | Combat switch, Combat by itself, the encounter workspace that follows the room
// (client/dm-modes.js), and the DM's cards for a door, a light and a terrain area (client/map-cards.js). The page files run in
// a context with stand-in page pieces; the markup and styles are checked in index.html and style.css. No browser here: the
// browser checks are in docs/dm-ui-modes-acceptance-2026-12-18.md.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const client = path.join(__dirname, "..", "client");
const read = name => fs.readFileSync(path.join(client, name), "utf8");
const html = read("index.html"), css = read("style.css");
const modesSrc = read("dm-modes.js"), cardsSrc = read("map-cards.js"), mapTabSrc = read("map-tab-mode.js");
const MapCardsCore = require("../client/map-cards.js");

// ---------- a very small page ----------
function element(id, tag = "DIV") {
  const classes = new Set(), attrs = {}, listeners = {};
  const el = {
    id, tagName: tag, children: [], parentElement: null, dataset: {}, style: {}, attrs, listeners, hidden: false, textContent: "", value: "", disabled: false, checked: false, innerHTML: "",
    classList: { toggle(c, on) { if (on === undefined) on = !classes.has(c); if (on) classes.add(c); else classes.delete(c); return on; }, contains: c => classes.has(c), add: c => classes.add(c), remove: c => classes.delete(c) },
    classes, setAttribute(k, v) { attrs[k] = String(v); }, getAttribute: k => (k in attrs ? attrs[k] : null),
    addEventListener(t, fn) { (listeners[t] = listeners[t] || []).push(fn); },
    fire(t, e = {}) { for (const fn of listeners[t] || []) fn({ stopPropagation() {}, preventDefault() {}, ...e }); },
    append(...kids) { for (const k of kids) { if (k && typeof k === "object") { k.parentElement = el; el.children.push(k); } } },
    appendChild(k) { el.append(k); return k; },
    replaceChildren(...kids) { el.children = []; el.append(...kids); },
    insertBefore(k) { el.append(k); return k; },
    contains(x) { for (let u = x; u; u = u.parentElement) if (u === el) return true; return false; },
    querySelector() { return null; }, querySelectorAll() { return []; }, focus() {},
  };
  return el;
}
function storage(map = new Map()) {
  return { map, getItem: k => (map.has(k) ? map.get(k) : null), setItem: (k, v) => map.set(k, String(v)), removeItem: k => map.delete(k) };
}
const SCENE_KIDS = ["dmStart", "lairGroups", "tracker", "lairCombatGuide", "monsterCombat", "dmDiceGuide", "encounterControls", "roomBox", "referenceBox", "libraryBox", "areaEventsBox", "partyBox"];
const FIELDS = ["encounterLabel", "encounterTargetDC", "encounterSkill", "encounterAdv", "encounterKind", "encounterAbility", "encounterAmount", "dmDiceLabel", "roomCheckPick", "roomCheckDetail", "roomCheckUse",
  "encounterStatus", "roomCheckStatus", "mcStatus", "dmDiceStatus", "lcStatus", "sceneRoomLine", "sceneModeToggle", "setDmModeAuto"];

// dm-modes.js (and map-tab-mode.js before it) on a stand-in DM screen
function modesPage({ store = storage(), role = "dm", init = {}, room = "/maps/a.webp" } = {}) {
  const els = {};
  const add = (id, tag) => (els[id] = element(id, tag));
  for (const id of ["dmModePlay", "dmModeBuild", "dmModeCombat", "mapModePlay", "mapModeBuild", ...FIELDS]) add(id, "BUTTON");
  const scene = add("scene", "ASIDE"), header = element("", "HEADER"), divider = add("sceneModeDivider");
  scene.append(header, divider); for (const id of SCENE_KIDS) scene.append(add(id, "SECTION"));
  const mapTab = { dataset: {} };
  const calls = { showTab: [], sceneOpen: [], sent: 0 };
  const ctx = vm.createContext({
    document: { getElementById: id => els[id] || null, querySelector: s => (s === '.tab[data-tab="map"]' ? mapTab : null) },
    localStorage: store,
    isDM: () => ctx.role === "dm", role,
    state: { init },
    catalog: { maps: [{ url: "/maps/a.webp", name: "Hall", note: "/notes/hall.md" }, { url: "/maps/b.webp", name: "Crypt", note: "/notes/crypt.md" }] },
    lairMonster: url => (url === "/maps/b.webp" ? { name: "Ghoul" } : null),
    viewMap: () => ctx.room, room,
    showTab: name => calls.showTab.push(name), sceneOpen: on => calls.sceneOpen.push(on), phone: () => false,
    send: () => { calls.sent++; }, fetch: () => { calls.sent++; },
  });
  vm.runInContext(mapTabSrc, ctx);
  vm.runInContext(modesSrc, ctx);
  return { ctx, els, scene, mapTab, calls, store, api: ctx.DmModes, click: id => els[id].fire("click") };
}

test("the switch sits in the dock above the map, DM only, with three toggle buttons; its parts are in the page once", () => {
  const dock = html.slice(html.indexOf('<div id="dock">'), html.indexOf('<div id="stage">'));
  assert.match(dock, /<div id="dmMode" class="dm-only" role="group" aria-label="DM mode">\s*<button id="dmModePlay" class="mini" type="button" aria-pressed="true"[^>]*>Play<\/button>\s*<button id="dmModeBuild" class="mini" type="button" aria-pressed="false"[^>]*>Build<\/button>\s*<button id="dmModeCombat" class="mini" type="button" aria-pressed="false"[^>]*>Combat<\/button>/);
  for (const id of ["dmMode", "mapCard", "sceneModeDivider", "sceneModeToggle", "sceneRoomLine", "setDmModeAuto", "roomBox", "referenceBox"]) assert.equal(html.split(`id="${id}"`).length, 2, id + " once");
  assert.match(html, /<label class="dm-only"><input type="checkbox" id="setDmModeAuto" checked>/, "the setting is the DM's");
  assert.match(html, /<div id="mapCard" class="map-card dm-only"/);
  const at = s => html.indexOf(`<script src="${s}"></script>`);
  assert.ok(at("dm-modes.js") > at("map-tab-mode.js") && at("dm-modes.js") < at("ui-navigation.js"));
  assert.ok(at("map-cards.js") > at("room-light-controls.js") && at("map-cards.js") > at("map-editor.js"));
  // every section each mode brings up is a section of the Scene panel
  const scene = html.slice(html.indexOf('<aside id="scene"'), html.indexOf("</aside>"));
  const ctx = modesPage().api;
  for (const list of Object.values(ctx.SECTIONS)) for (const id of list) assert.ok(scene.includes(`id="${id}"`), id + " is in the Scene panel");
  assert.deepEqual([...ctx.MODES], ["play", "build", "combat"]);
});

test("styles: the switch's chosen button and fight marker, the fold, and the cards use the design tokens only", () => {
  assert.match(css, /#dmMode button\.on \{ background: var\(--accent\); color: var\(--accent-ink\); \}/);
  assert.match(css, /#scene\.others-folded > \.mode-other \{ display: none !important; \}/);
  assert.match(css, /#tokCard, #mapCard \{ position: absolute;/, "one card style for the token card and the map card");
  const mine = css.slice(css.indexOf("/* Phase 3 modes: the DM's card"), css.indexOf(".door-marker.picked")) + css.slice(css.indexOf("/* Phase 3 modes: the DM's Play"), css.indexOf("#rulerBtn {"));
  assert.ok(mine.length > 200);
  assert.doesNotMatch(mine, /#[0-9a-fA-F]{3,8}\b(?![-\w])(?=[^{]*;)/, "no hex colour of its own");
  assert.doesNotMatch(mine, /font-size:\s*\d/, "no pixel text size of its own");
});

test("Play is the default; a press chooses a mode, opens its tab, brings its sections to the top and is remembered", () => {
  const p = modesPage();
  assert.equal(p.api.current(), "play");
  assert.equal(p.scene.dataset.dmMode, "play");
  assert.equal(p.els.dmModePlay.attrs["aria-pressed"], "true");
  p.click("dmModeCombat");
  assert.equal(p.api.current(), "combat");
  assert.deepEqual(p.calls.showTab, ["combat"]);
  assert.equal(p.els.dmModeCombat.attrs["aria-pressed"], "true"); assert.ok(p.els.dmModeCombat.classes.has("on"));
  assert.equal(p.els.dmModePlay.attrs["aria-pressed"], "false");
  assert.equal(p.els.lairCombatGuide.style.order, "1"); assert.equal(p.els.monsterCombat.style.order, "2");
  assert.ok(!p.els.lairCombatGuide.classes.has("mode-other"));
  assert.ok(p.els.partyBox.classes.has("mode-other")); assert.equal(p.els.partyBox.style.order, "100");
  assert.equal(p.els.sceneModeDivider.style.order, "50", "the divider sits between the two");
  assert.equal(p.store.map.get("dvtt-dm-mode"), "combat");
  p.click("dmModeBuild");
  assert.deepEqual(p.calls.showTab, ["combat", "map"]);
  assert.equal(p.mapTab.dataset.mode, "build", "Build here is Build in the Map tab");
  p.click("dmModePlay");
  assert.equal(p.calls.showTab.at(-1), "chat"); assert.equal(p.mapTab.dataset.mode, "play");
  const again = modesPage({ store: storage(new Map([["dvtt-dm-mode", "build"]])) });
  assert.equal(again.api.current(), "build", "a reload keeps the mode");
  assert.deepEqual(again.calls.showTab, [], "a reload does not change the tab on its own");
  assert.equal(again.mapTab.dataset.mode, "build");
  assert.equal(modesPage({ store: storage(new Map([["dvtt-dm-mode", "walls"]])) }).api.current(), "play");
  assert.equal(p.calls.sent, 0, "switching modes sends nothing to the server");
});

test("the other sections fold below the divider and come back with one press, or when something in them is opened", () => {
  const p = modesPage();
  assert.ok(p.api.folded(), "folded at first");
  assert.ok(p.scene.classes.has("others-folded"));
  assert.equal(p.els.sceneModeToggle.attrs["aria-expanded"], "false");
  p.click("sceneModeToggle");
  assert.ok(!p.scene.classes.has("others-folded")); assert.equal(p.els.sceneModeToggle.attrs["aria-expanded"], "true");
  p.click("sceneModeToggle");
  const inner = element("x"); p.els.monsterCombat.append(inner); // in Play, Monster combat is below the divider
  assert.equal(p.api.reveal(inner), true, "a place inside a folded section unfolds them");
  assert.ok(!p.scene.classes.has("others-folded"));
  p.api.fold(true);
  assert.equal(p.api.reveal(p.els.tracker), false, "a section of this mode needs nothing");
  // every way into the Scene panel at a place asks for it
  assert.match(read("ui-navigation.js"), /DmModes\.reveal\(place\)/);
  assert.match(read("player-journal.js"), /DmModes\.reveal\(at\)/);
  assert.match(read("area-events-panel.js"), /DmModes\.reveal\(\$\("#areaEventsBox"\)\)/);
  for (const f of ["lookup.js", "story.js"]) assert.match(read(f), /DmModes\.reveal\(\$\("#refNotes"\)\); \$\("#refNotes"\)\.scrollIntoView/);
});

test("the Map tab's Play | Build and the switch follow each other", () => {
  const p = modesPage();
  p.click("mapModeBuild");
  assert.equal(p.api.current(), "build"); assert.deepEqual(p.calls.showTab, [], "the Map tab stays open");
  p.click("mapModePlay");
  assert.equal(p.api.current(), "play");
  p.click("dmModeCombat"); p.click("mapModePlay");
  assert.equal(p.api.current(), "combat", "Play in the Map tab leaves Combat alone");
  p.ctx.MapTabMode.editorShown();
  assert.equal(p.api.current(), "build", "opening the Map Builder is Build");
});

test("Combat by itself: initiative starting in the room on screen turns to Combat, and the end of the fight goes back", () => {
  const init = {}, p = modesPage({ init });
  p.click("dmModeBuild"); p.calls.showTab.length = 0;
  p.api.render();
  init["/maps/a.webp"] = { order: [{ tokenId: "t1", name: "Ghoul" }], turn: 0, round: 1 };
  p.api.render();
  assert.equal(p.api.current(), "combat"); assert.deepEqual(p.calls.showTab, ["combat"]);
  assert.ok(p.els.dmModeCombat.classes.has("fight"));
  p.api.render(); assert.equal(p.api.current(), "combat");
  delete init["/maps/a.webp"]; p.api.render();
  assert.equal(p.api.current(), "build", "back to the mode the DM had");
  assert.ok(!p.els.dmModeCombat.classes.has("fight"));
  // a fight already on in a room the DM goes to is not a start
  init["/maps/b.webp"] = { order: [{ tokenId: "t2", name: "Ghoul" }], turn: 0, round: 3 };
  p.ctx.room = "/maps/b.webp"; p.api.render();
  assert.equal(p.api.current(), "build");
});

test("Combat by itself respects the DM: a mode chosen during the fight stands, and the setting switches it off", () => {
  const init = {}, p = modesPage({ init });
  p.api.render();
  init["/maps/a.webp"] = { order: [{ tokenId: "t1" }], turn: 0, round: 1 };
  p.api.render(); assert.equal(p.api.current(), "combat");
  p.click("dmModeBuild");
  delete init["/maps/a.webp"]; p.api.render();
  assert.equal(p.api.current(), "build", "the DM's own choice is not undone when the fight ends");
  const off = modesPage({ init: {}, store: storage(new Map([["dvtt-dm-mode-auto", "0"]])) });
  assert.equal(off.els.setDmModeAuto.checked, false);
  off.api.render(); off.ctx.state.init["/maps/a.webp"] = { order: [{ tokenId: "t1" }], turn: 0, round: 1 }; off.api.render();
  assert.equal(off.api.current(), "play", "off: no switch");
  assert.ok(off.els.dmModeCombat.classes.has("fight"), "off: the Combat button is still marked");
  const box = modesPage(); box.els.setDmModeAuto.checked = false; box.els.setDmModeAuto.fire("change");
  assert.equal(box.store.map.get("dvtt-dm-mode-auto"), "0");
});

test("the encounter workspace follows the room: what was prepared and not sent is cleared when the room or its lair changes", () => {
  const p = modesPage();
  const fill = () => { p.els.encounterLabel.value = "Pit trap"; p.els.encounterTargetDC.value = "18"; p.els.encounterSkill.value = "Athletics"; p.els.encounterAdv.value = "adv";
    p.els.roomCheckPick.value = "2"; p.els.encounterStatus.textContent = "Request prepared."; p.els.mcStatus.textContent = "Hit"; p.els.roomCheckStatus.textContent = "3 checks"; };
  p.api.render(); fill();
  assert.equal(p.els.sceneRoomLine.textContent, "Room: Hall");
  p.api.render();
  assert.equal(p.els.encounterLabel.value, "Pit trap", "the same room keeps what was prepared");
  p.ctx.room = "/maps/b.webp"; p.api.render();
  assert.equal(p.els.sceneRoomLine.textContent, "Room: Crypt · Lair of Ghoul", "the room and its lair at the top");
  assert.equal(p.els.encounterLabel.value, ""); assert.equal(p.els.encounterTargetDC.value, "15"); assert.equal(p.els.encounterSkill.value, "");
  assert.equal(p.els.encounterAdv.value, ""); assert.equal(p.els.roomCheckPick.value, ""); assert.equal(p.els.roomCheckUse.disabled, true);
  assert.equal(p.els.encounterStatus.textContent, ""); assert.equal(p.els.mcStatus.textContent, "");
  assert.equal(p.els.roomCheckStatus.textContent, "3 checks", "the room check line is the new room's own, rewritten by its panel");
  fill(); p.ctx.lairMonster = () => ({ name: "Wight" }); p.api.render();
  assert.equal(p.els.encounterLabel.value, "", "a lair change in the same room also clears it");
  assert.equal(p.calls.sent, 0, "nothing sent: requests already sent, results and the fight are the server's");
  assert.match(read("app.js"), /function renderAll\(\) \{[^\n]*DmModes\.render\(\)/, "it runs on every update");
});

test("players never get DM controls: no mode, no Combat by itself, no workspace, no card and no area markers", () => {
  const init = {}, p = modesPage({ role: "player", init });
  p.api.render(); init["/maps/a.webp"] = { order: [{ tokenId: "t1" }], turn: 0, round: 1 }; p.api.render();
  assert.equal(p.api.current(), "play");
  assert.deepEqual(p.calls.showTab, [], "nothing switches a player's tab");
  assert.equal(p.els.sceneRoomLine.textContent, "", "no workspace line written");
  p.click("dmModeCombat");
  assert.deepEqual(p.calls.showTab, [], "even a press reaching the hidden button opens no DM tab");
  // every new control is marked for the DM and hidden from players by the page's rule
  assert.match(css, /body:not\(\.dm\) \.dm-only \{ display: none !important; \}/);
  for (const id of ["dmMode", "mapCard"]) assert.match(html, new RegExp(`id="${id}" class="[^"]*\\bdm-only\\b`));
  assert.ok(html.slice(html.indexOf('<aside id="scene" class="dm-only"'), html.indexOf("</aside>")).includes('id="sceneModeDivider"'), "the divider is inside the DM's Scene panel");
  assert.match(cardsSrc, /layer\.id = "areaMarkers"; layer\.className = "dm-only";/);
  const c = cardsPage({ role: "player" });
  assert.equal(c.api.open("door", "d1"), false); assert.equal(c.api.open("area", 0), false);
  c.api.render(); assert.equal(c.card.hidden, true);
  assert.equal(c.areaLayer().children.length, 0, "no area marker on a player's screen");
});

// ---------- the cards ----------
test("door, light and area words and actions", () => {
  const C = MapCardsCore;
  assert.equal(C.doorFacts({ open: false, locked: true, secret: true }), "Closed · locked · secret: players see a wall");
  assert.deepEqual(C.doorActions({ open: false, locked: true, secret: true }), [["door", "Open"], ["lock", "Unlock"], ["reveal", "Reveal secret door"]]);
  assert.deepEqual(C.doorActions({ open: true, locked: false, secret: false }), [["door", "Close"], ["lock", "Lock"]]);
  const pts = [{ x: 0.2, y: 0.2 }, { x: 0.4, y: 0.2 }, { x: 0.4, y: 0.4 }, { x: 0.2, y: 0.4 }];
  const hazard = C.areaFacts({ points: pts, label: "Fire pit", hazard: true }, 0);
  assert.equal(hazard.title, "Fire pit"); assert.deepEqual(hazard.kinds, ["Hazard"]);
  assert.deepEqual(hazard.asks.map(C.askText), ["Ask for a Dexterity save"]);
  const plain = C.areaFacts({ points: pts, difficultTerrain: true }, 2);
  assert.equal(plain.title, "Terrain area 3"); assert.equal(plain.asks.length, 0, "difficult ground alone asks for no roll");
  assert.deepEqual(C.areaFacts({ points: pts, obscured: true }, 0).asks.map(C.askText), ["Ask for a Wisdom (Perception) check"]);
  assert.deepEqual(C.areaFacts({ points: pts, elevation: 15 }, 0).asks.map(C.askText), ["Ask for a Strength (Athletics) check"]);
  assert.match(C.areaFacts({ points: pts, elevation: 15 }, 0).kinds[0], /Raised ground, 15 ft up/);
  assert.equal(C.areaFacts({ points: pts, elevation: 15, slope: { toward: "up", fromFt: 0, toFt: 15 } }, 0).asks.length, 0, "stairs are walked");
  const mid = C.centre(pts); assert.ok(Math.abs(mid.x - 0.3) < 1e-9 && Math.abs(mid.y - 0.3) < 1e-9);
});

// map-cards.js on a stand-in map with an editor, the room lighting panel and the roll request form
function cardsPage({ role = "dm" } = {}) {
  const els = {}, add = id => (els[id] = element(id));
  for (const id of ["mapCard", "board", "tokens", "encounterKind", "encounterAbility", "encounterSkill", "encounterLabel", "encounterAdv", "encounterStatus"]) add(id);
  const card = els.mapCard;
  card.querySelector = s => { const m = /\[data-mc="([^"]+)"\]/.exec(s); if (m && card.innerHTML.includes(`data-mc="${m[1]}"`)) return { dataset: { mc: m[1] }, focus() {} }; if (/button\[data-mc\]/.test(s)) return { focus() {} }; return null; };
  const calls = [], door = { id: "d1", number: 2, open: false, locked: false, secret: true, darknessOnly: false, exitSealed: false };
  const editor = {
    session: null, notice: "",
    doorInfo: id => (id === "d1" ? { ...door } : null),
    toggleDoor: async id => { calls.push(["toggleDoor", id]); door.open = !door.open; return true; },
    lockDoor: async id => { calls.push(["lockDoor", id]); door.locked = !door.locked; return true; },
    revealDoor: async id => { calls.push(["revealDoor", id]); door.secret = false; return true; },
    areas: () => [{ points: [{ x: 0.1, y: 0.1 }, { x: 0.3, y: 0.1 }, { x: 0.3, y: 0.3 }], label: "Lava", hazard: true }, { points: [{ x: 0.5, y: 0.5 }, { x: 0.6, y: 0.5 }, { x: 0.6, y: 0.6 }], difficultTerrain: true }],
    findFinding: async (url, kind, index) => { calls.push(["findFinding", url, kind, index]); return true; },
  };
  const lights = [{ id: "l1", number: 1, lit: true }];
  const ctx = vm.createContext({
    $: s => els[s.replace(/^#/, "")] || null,
    document: { activeElement: null, createElement: tag => element("", tag.toUpperCase()) },
    isDM: () => role === "dm", viewMap: () => "/maps/a.webp", sel: null,
    renderTokens: () => {}, MapCardsCore,
    MapEditorPanel: editor,
    RoomLightPanel: { rows: () => lights, toggle: async id => { calls.push(["light", id]); lights[0].lit = !lights[0].lit; return true; }, reset: async () => { calls.push(["reset"]); return true; } },
    confirm: () => ctx.okay, okay: true,
    encounterBonus: () => calls.push(["bonus"]),
    UiNav: { openScene: id => calls.push(["openScene", id]) },
    DmModes: { set: (m, how) => calls.push(["mode", m, how]) },
    send: () => calls.push(["send"]), fetch: () => calls.push(["fetch"]),
  });
  ctx.globalThis = ctx;
  vm.runInContext(cardsSrc, ctx);
  const press = async a => { for (const fn of card.listeners.click) fn({ target: { closest: () => ({ dataset: { mc: a } }) }, stopPropagation() {} }); await new Promise(r => setImmediate(r)); };
  return { ctx, els, card, calls, door, lights, api: ctx.MapCards, press, areaLayer: () => els.tokens.children.find(c => c.id === "areaMarkers") };
}

test("a door's card: opening it changes nothing; Open, Lock and Reveal use the editor's own door requests", async () => {
  const p = cardsPage();
  assert.equal(p.api.open("door", "d1"), true);
  assert.equal(p.card.hidden, false); assert.equal(p.calls.length, 0, "opening the card changes nothing");
  assert.match(p.card.innerHTML, /<b>Door 2<\/b>/); assert.match(p.card.innerHTML, /Closed · secret: players see a wall/);
  assert.match(p.card.innerHTML, /data-mc="door">Open</); assert.match(p.card.innerHTML, /data-mc="lock">Lock</); assert.match(p.card.innerHTML, /data-mc="reveal">Reveal secret door</);
  assert.match(p.card.innerHTML, /aria-label="Close the card"/);
  await p.press("door"); assert.deepEqual(p.calls.at(-1), ["toggleDoor", "d1"]); assert.match(p.card.innerHTML, /data-mc="door">Close</);
  await p.press("lock"); assert.deepEqual(p.calls.at(-1), ["lockDoor", "d1"]); assert.match(p.card.innerHTML, /Unlock/);
  await p.press("reveal"); assert.deepEqual(p.calls.at(-1), ["revealDoor", "d1"]); assert.doesNotMatch(p.card.innerHTML, /Reveal secret door/);
  // the marker: a click opens the card, Shift+click still locks, Enter still opens or closes
  const editorSrc = read("map-editor.js");
  assert.match(editorSrc, /if\(e\.shiftKey\)panel\.lockDoor\(m\.dataset\.door\);else if\(typeof MapCards==="object"&&MapCards\)MapCards\.open\("door",m\.dataset\.door\);/);
  assert.match(editorSrc, /if\(m&&\(e\.key==="Enter"\|\|e\.key===" "\)\)\{e\.preventDefault\(\);e\.stopPropagation\(\);panel\.toggleDoor\(m\.dataset\.door\);\}/);
  assert.match(editorSrc, /c\.revealDoor=id=>changeDoor\(id,doc=>Core\.setDoorFlag\(doc,id,"secret",false\)/);
  const marker = { dataset: { door: "d1" }, classList: { on: null, toggle(c, v) { this.on = v; } } };
  p.api.decorate({ querySelectorAll: () => [marker] }); assert.equal(marker.classList.on, true, "the chosen door is marked");
  await p.press("close"); assert.equal(p.card.hidden, true);
});

test("a light's card: Put out or Relight, and Reset room lighting asks first", async () => {
  const p = cardsPage();
  p.api.open("light", "l1");
  assert.match(p.card.innerHTML, /<b>Light 1<\/b>/); assert.match(p.card.innerHTML, /data-mc="light">Put out</);
  await p.press("light"); assert.deepEqual(p.calls.at(-1), ["light", "l1"]); assert.match(p.card.innerHTML, /Relight/);
  p.ctx.okay = false; await p.press("lightReset"); assert.ok(!p.calls.some(c => c[0] === "reset"), "no reset without a yes");
  p.ctx.okay = true; await p.press("lightReset"); assert.deepEqual(p.calls.at(-1), ["reset"]);
  const src = read("room-light-controls.js");
  assert.match(src, /marker\.onclick=e=>\{e\.stopPropagation\(\);if\(blocked\(\)\)return;if\(typeof MapCards==="object"&&MapCards\)MapCards\.open\("light",r\.id\);/);
});

test("an area's card: markers under the tokens, the rolls that apply fill in the request (nothing sent), Edit opens the Map Builder", async () => {
  const p = cardsPage();
  p.api.render();
  const layer = p.areaLayer();
  assert.equal(layer.children.length, 2, "one marker per saved area");
  assert.match(layer.children[0].title, /^Lava: Hazard\. Open its card$/);
  assert.equal(layer.children[0].style.left, 0.7 / 3 * 100 + "%");
  layer.children[0].onclick({ stopPropagation() {} });
  assert.match(p.card.innerHTML, /<b>Lava<\/b>/); assert.match(p.card.innerHTML, /data-mc="ask0">Ask for a Dexterity save</); assert.match(p.card.innerHTML, /data-mc="edit">Edit in the Map Builder</);
  await p.press("ask0");
  assert.equal(p.els.encounterKind.value, "save"); assert.equal(p.els.encounterAbility.value, "dex"); assert.equal(p.els.encounterLabel.value, "Lava: Dexterity saving throw");
  assert.ok(p.calls.some(c => c[0] === "openScene" && c[1] === "encounterControls"));
  assert.ok(!p.calls.some(c => c[0] === "send" || c[0] === "fetch"), "nothing is sent until the DM asks the player");
  p.api.open("area", 1); assert.doesNotMatch(p.card.innerHTML, /data-mc="ask/, "difficult ground: no roll offered");
  await p.press("edit");
  assert.deepEqual(p.calls.filter(c => c[0] === "mode" || c[0] === "findFinding"), [["mode", "build", "click"], ["findFinding", "/maps/a.webp", "area", 1]]);
  assert.equal(p.card.hidden, true);
  assert.match(cardsSrc, /tokens\.insertBefore\(layer, first \|\| null\)/, "the markers sit under the tokens: a token on one still takes the press");
});

test("one card at a time: choosing a token closes the map card, and a card closes when its room is left", () => {
  const p = cardsPage();
  p.api.open("door", "d1"); assert.equal(p.card.hidden, false);
  p.ctx.sel = "tok1"; p.api.render();
  assert.equal(p.card.hidden, true); assert.equal(p.api.current(), null);
  p.ctx.sel = null; p.api.open("door", "d1");
  p.ctx.viewMap = () => "/maps/b.webp"; p.api.render();
  assert.equal(p.card.hidden, true); assert.equal(p.api.current(), null);
  assert.match(read("app.js"), /renderTokCard\(\);\n  if \(typeof MapCards === "object"\) MapCards\.render\(\);/);
});
