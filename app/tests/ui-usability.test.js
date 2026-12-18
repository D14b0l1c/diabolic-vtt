// Run from repository root: node --test app/tests/ui-usability.test.js
// The fixes from the beginner multiplayer usability test (docs/ui-acceptance-plan.md, Usability test): the join screen joins on
// Enter and keeps the code after a reload, a browser shared by two players does not hand the second one the first one's hero,
// a player's own token is on top and marked, a refused move is said on the map, the map works by keyboard (K7), and the
// controls the test found too small or broken are fixed. The page files run against stand-in page pieces. No browser.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const read = f => fs.readFileSync(path.join(__dirname, "..", "client", f), "utf8").replace(/\r/g, "");
const app = read("app.js"), player = read("player.js"), css = read("style.css"), html = read("index.html"), campaign = read("player-campaign.js");
const MapKeys = require("../client/map-keys.js");
const slice = (text, from, to) => { const i = text.indexOf(from), j = text.indexOf(to, i); assert.ok(i >= 0 && j > i, "marker: " + from); return text.slice(i, j); };

// ---------- the hero a shared browser remembers ----------
function heroPage(name, store) {
  const heroes = [{ id: "ha", name: "Hero A", owner: "Player one" }, { id: "hb", name: "Hero B", owner: "Player two" }, { id: "hx", name: "Hero X", owner: "Somebody" }];
  const ctx = vm.createContext({ me: { name, role: "player" }, state: { sheets: heroes },
    SheetRoles: { heroes: s => s }, localStorage: { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); } } });
  vm.runInContext(slice(app, "function playing()", "function viewMap()") + slice(app, "function rememberedHero()", "\n// ----------"), ctx);
  return () => (vm.runInContext("playing()", ctx) || {}).id || null;
}

test("a browser shared by two players starts each on their own hero, not on the hero the other one chose", () => {
  // the first player chose Hero X (not theirs, which the hero list allows); the second joins in the same browser
  assert.equal(heroPage("Player two", { "dvtt-play": "hx", "dvtt-play-by": "Player one" })(), "hb", "their own hero, not Hero X");
  assert.equal(heroPage("Player one", { "dvtt-play": "hx", "dvtt-play-by": "Player one" })(), "hx", "the first player keeps the choice");
  assert.equal(heroPage("Player one", { "dvtt-play": "hx" })(), "hx", "a choice stored before the name was kept stays as it was");
  assert.equal(heroPage("Newcomer", { "dvtt-play": "ha", "dvtt-play-by": "Player one" })(), null, "nobody's hero: the hero chooser");
  // the one switch stores the name with the choice; the connection asks for the same remembered hero
  assert.match(player, /localStorage\.setItem\("dvtt-play", id \|\| ""\); localStorage\.setItem\("dvtt-play-by", me\.name\);/);
  assert.match(app, /const hero = me\.role === "dm" \? "" : rememberedHero\(\);/);
  assert.equal(app.split('localStorage.getItem("dvtt-play")').length, 2, "read in one place only");
});

// ---------- the join screen ----------
function joinPage({ code = "", codeShown = true, secretShown = false } = {}) {
  const el = id => ({ id, value: "", hidden: false, handlers: {}, classList: { add() {} }, textContent: "", focused: 0,
    addEventListener(t, fn) { this.handlers[t] = fn; }, focus() { this.focused++; } });
  const els = { "#name": el("name"), "#joinCode": el("joinCode"), "#secret": el("secret"), "#joinMsg": el("joinMsg") };
  els["#name"].value = "Player two"; els["#joinCode"].value = code; els["#joinCode"].hidden = !codeShown; els["#secret"].hidden = !secretShown;
  const joined = [], session = {};
  const ctx = vm.createContext({ $: s => els[s], authMode: "trusted", localStorage: { getItem: () => null }, joined,
    sessionStorage: { setItem: (k, v) => { session[k] = v; }, getItem: k => session[k] ?? null }, document: { querySelectorAll: () => [] },
    joinAs: (name, role) => joined.push(role + ":" + name), fetch: () => Promise.resolve({ ok: false }), signIn() {} });
  vm.runInContext(slice(app, "function joinButton(", "// a link may carry"), ctx);
  const key = (id, k) => { let stopped = false; els[id].handlers.keydown({ key: k, isComposing: false, preventDefault() { stopped = true; } }); return stopped; };
  return { els, joined, session, key };
}

test("Enter in the name or join code field joins as a player, and an empty code is asked for before the server refuses it", () => {
  const p = joinPage({ code: "ABC234" });
  assert.equal(p.key("#joinCode", "Enter"), true); assert.deepEqual(p.joined, ["player:Player two"]); assert.equal(p.session["dvtt-join-code"], "ABC234");
  p.key("#name", "Enter"); assert.equal(p.joined.length, 2);
  assert.equal(p.key("#name", "a"), false); assert.equal(p.joined.length, 2, "only Enter");
  const empty = joinPage({ code: "" });
  empty.key("#name", "Enter");
  assert.deepEqual(empty.joined, [], "not joined"); assert.equal(empty.els["#joinMsg"].textContent, "Type the join code from your DM.");
  assert.equal(empty.els["#joinCode"].focused, 1, "the cursor goes to the code");
  assert.deepEqual((() => { const q = joinPage({ codeShown: false }); q.key("#name", "Enter"); return q.joined; })(), ["player:Player two"], "a game without a code");
  const prot = joinPage({ code: "ABC234", secretShown: true }); prot.key("#name", "Enter");
  assert.deepEqual(prot.joined, [], "a protected game's field is the DM's passphrase too: Enter does not join as a player there");
});

test("a reloaded page offers the join code typed before in this tab, and a refused or changed game forgets it", () => {
  assert.match(app, /code = q\.get\("code"\) \|\| sessionStorage\.getItem\("dvtt-join-code"\); if \(code\) \$\("#joinCode"\)\.value = code\.toUpperCase\(\)\.slice\(0, 8\);/);
  const refused = slice(app, 'if (m.type === "refused" || m.type === "gameChanged") {', "location.href");
  assert.match(refused, /sessionStorage\.removeItem\("dvtt-join-code"\)/);
});

// ---------- the map ----------
test("the hero this screen plays is drawn above the others and marked; a refused move is said on the map", () => {
  const draw = slice(app, "function renderTokens()", "el.onpointerdown");
  assert.match(draw, /const mine = !isDM\(\) && typeof playing === "function" \? \(playing\(\) \|\| \{\}\)\.id : null;/);
  assert.match(draw, /\(mine && t\.sheetId === mine \? " mine" : ""\)/);
  assert.match(css, /#tokens > \.token\.mine \{ z-index: 1; \} \.token\.mine span \{ font-weight: bold; color: var\(--accent\); \}/);
  // moves, doors and lights: the reason goes to the pop-up on the map and to Chat, not to Chat alone
  assert.equal((app.match(/refusedHere\(result\.message\)/g) || []).length, 3);
  assert.doesNotMatch(app, /alertLog\(result\.message\)/);
  const told = [];
  const ctx = vm.createContext({ toast: (t, c) => told.push("toast " + c + " " + t), alertLog: t => told.push("chat " + t) });
  vm.runInContext(slice(app, "function refusedHere(", "\n// who is connected"), ctx);
  ctx.refusedHere("A wall is in the way.");
  assert.deepEqual(told, ["toast bad A wall is in the way.", "chat A wall is in the way."]);
});

test("the map by keyboard: arrows look around, + and - zoom about the middle, 0 fits; nothing for other keys (K7)", () => {
  const v = { x: 100, y: 50, z: 1 };
  assert.deepEqual(MapKeys.next(v, "ArrowLeft", 800, 600), { x: 180, y: 50, z: 1 });
  assert.deepEqual(MapKeys.next(v, "ArrowRight", 800, 600), { x: 20, y: 50, z: 1 });
  assert.deepEqual(MapKeys.next(v, "ArrowUp", 800, 600), { x: 100, y: 130, z: 1 });
  assert.deepEqual(MapKeys.next(v, "ArrowDown", 800, 600), { x: 100, y: -30, z: 1 });
  const zin = MapKeys.next(v, "+", 800, 600), zout = MapKeys.next(v, "-", 800, 600);
  assert.equal(zin.z, 1.2); assert.ok(Math.abs(zout.z - 1 / 1.2) < 1e-9);
  // the point in the middle of the screen stays where it is
  const mid = w => ({ x: (400 - w.x) / w.z, y: (300 - w.y) / w.z });
  for (const w of [zin, zout, MapKeys.next(v, "=", 800, 600)]) { assert.ok(Math.abs(mid(w).x - 300) < 1e-9); assert.ok(Math.abs(mid(w).y - 250) < 1e-9); }
  assert.equal(MapKeys.next({ x: 0, y: 0, z: 8 }, "+", 10, 10).z, 8, "no closer than 8");
  assert.equal(MapKeys.next({ x: 0, y: 0, z: 0.05 }, "-", 10, 10).z, 0.05, "no further than 0.05");
  assert.equal(MapKeys.next(v, "0", 800, 600), "fit");
  for (const k of ["a", "Enter", " ", "Escape", "1"]) assert.equal(MapKeys.next(v, k, 800, 600), null, k);
  assert.equal(MapKeys.next({ x: 0, y: 0, z: 0 }, "+", 1, 1), null, "no view yet");
});

test("the map's keys act only with the focus on the map, never with a token to move, the editor open or a modifier held", () => {
  let handler = null, busy = false, fitted = 0, view = { x: 0, y: 0, z: 1 };
  const stage = { clientWidth: 400, clientHeight: 300, addEventListener: (t, fn) => { assert.equal(t, "keydown"); handler = fn; } };
  assert.equal(MapKeys.wire({ stage, busy: () => busy, view: () => view, set: v => { view = v; }, fit: () => { fitted++; } }), true);
  const press = (key, extra = {}) => { let prevented = false; handler({ key, target: stage, preventDefault() { prevented = true; }, ...extra }); return prevented; };
  assert.equal(press("ArrowLeft"), true); assert.equal(view.x, 80);
  assert.equal(press("0"), true); assert.equal(fitted, 1);
  assert.equal(press("ArrowLeft", { target: {} }), false, "a button inside the map keeps its keys");
  assert.equal(press("+", { ctrlKey: true }), false, "Ctrl and + is the browser's zoom");
  busy = true; assert.equal(press("ArrowLeft"), false, "a selected token moves instead (app.js)"); assert.equal(view.x, 80);
  assert.equal(MapKeys.wire(null), false);
  // in the page: the map is a named Tab stop, loaded after app.js, and the keys are listed with the tab keys
  const page = read("map-keys.js");
  assert.match(page, /st\.tabIndex = 0; st\.setAttribute\("role", "region"\); st\.setAttribute\("aria-label", "Map\. Arrow keys look around, plus and minus zoom, 0 shows the whole map\."\)/);
  assert.match(page, /if \(board && board\.classList\.contains\("map-editing"\)\) return true;/);
  assert.match(page, /return !!t && canMove\(t\);/);
  assert.ok(html.indexOf('<script src="app.js"></script>') < html.indexOf('<script src="map-keys.js"></script>'));
  assert.match(html, /On the map: <b>arrows<\/b> look around \(or move the token you picked\), <b>\+<\/b> and <b>−<\/b> zoom, <b>0<\/b> shows the whole map/);
  assert.match(css, /#stage:focus-visible \{ outline-offset: -3px; \}/);
});

// ---------- sizes and states the test found ----------
test("the hero panel's toggles say which is on, and Disadvantage fits its button", () => {
  for (const b of ['data-a="modeCheck" class="${mhSave ? "" : "on"}" aria-pressed="${!mhSave}"', 'data-a="modeSave" class="${mhSave ? "on" : ""}" aria-pressed="${mhSave}"',
    'data-adv="" class="${mhAdv === "" ? "on" : ""}" aria-pressed="${mhAdv === ""}"', 'data-adv="dis" class="${mhAdv === "dis" ? "on" : ""}" aria-pressed="${mhAdv === "dis"}"',
    'data-a="crit" class="${mhCrit ? "on" : ""}" aria-pressed="${mhCrit}"', 'data-cls="${c}" aria-pressed="false"'])
    assert.ok(player.includes(b), b);
  assert.match(player, /b\.classList\.toggle\("on", b === cb\); b\.setAttribute\("aria-pressed", String\(b === cb\)\);/, "the hero kind follows the tap");
  assert.match(player, /b\.classList\.toggle\("on", b === fb\); b\.setAttribute\("aria-pressed", String\(b === fb\)\);/);
  assert.match(player, /#wzLetter"\)\.setAttribute\("aria-pressed", String\(!blob\)\)/);
  assert.match(player, /<p class="hint" id="wzAbout" aria-live="polite">/, "\"Pick a kind of hero first\" is read out");
  // #myHero button sets 15px; the three-way toggle needs its own smaller size to fit "Disadvantage" in a third of the panel
  assert.match(css, /\.mh-toggle\.three \{ flex-wrap: wrap; \} \.mh-toggle\.three button, #myHero \.mh-toggle\.three button \{ flex: 1 1 auto; font-size: var\(--fs-compact\); padding: 4px 2px; \}/,
    "with Large text the longest choice wraps to its own row");
});

test("held candy is used with fingertip-size buttons; fold-outs are big enough to tap; the DM's ledger keeps whole words", () => {
  assert.match(campaign, /b\.className = "mini";/, "the candy buttons are .mini, made bigger on the hero panel only");
  assert.match(css, /#playerCampaign \.candy-held button, #playerCampaign \.candy-held select \{ min-height: 44px; min-width: 44px; font-size: var\(--fs-player\); \}/);
  assert.match(css, /^aside summary \{ padding-block: 4px; \}/m);
  const touch = slice(css, "@media (pointer: coarse), (max-width: 900px) {", "\n}");
  assert.match(touch, /aside summary \{ padding-block: 10px; \}/);
  assert.ok(css.indexOf("aside summary { padding-block: 4px; }") < css.indexOf("@media (pointer: coarse), (max-width: 900px) {"), "the touch size comes later, so it wins");
  assert.match(css, /#tracker \.trk table\.ledger th, #tracker \.trk table\.ledger button \{ overflow-wrap: normal; \}/);
});

test("the game's title in the menu takes its own line when the name, code and Leave do not fit beside it", () => {
  assert.match(css, /\.menu-head \{ align-items: flex-start; gap: 6px; flex-wrap: wrap; \} \.menu-head #gtitle \{ flex: 1 1 9em; min-width: 0; overflow-wrap: anywhere; \} \.menu-head \.who \{ white-space: nowrap; margin-left: auto; \}/);
});
