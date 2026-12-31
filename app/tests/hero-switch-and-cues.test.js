// Run from repository root: node --test app/tests/hero-switch-and-cues.test.js
// A player with several heroes: switching hero redraws everything a state update redraws, whichever control is used; a death
// save is only rolled for the hero shown and at 0 health; a turn in any room is cued; the DM's token card follows the state.
// The browser's own code is run against a stand-in page.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const read = rel => fs.readFileSync(path.join(__dirname, "..", rel), "utf8").replace(/\r/g, "");
const app = read("client/app.js"), player = read("client/player.js"), sheetJs = read("client/sheet.js");
const Roles = require("../client/sheet-roles.js");
const Cues = require("../client/hero-cues.js");
const Expedition = require("../client/expedition.js");
const plain = v => JSON.parse(JSON.stringify(v));
const slice = (text, from, to) => { const i = text.indexOf(from), j = to ? text.indexOf(to, i) : text.length; assert.ok(i >= 0 && j > i, "marker: " + from); return text.slice(i, j); };
const esc = v => String(v ?? "").replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");

const MAPS = [{ url: "/hall", name: "00 Start" }, { url: "/l16", name: "16 Lair" }, { url: "/l19", name: "19 Den" }];
const hero = (id, name, owner, room, extra) => ({ id, name, owner, room, level: 1, hp: 10, hpMax: 10, ac: 10, cls: "Fighter",
  abil: { str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10 }, saves: {}, skills: {}, attacks: [], death: { s: 0, f: 0 }, ...extra });
// Player one owns Hero A (lair 19) and Hero B (lair 16); Player two owns Hero C
function world(extra = {}) {
  return {
    map: "/hall", grid: {}, groups: [], campaign: { round: 1 },
    sheets: [hero("ha", "Hero A", "Player one", "/l19"), hero("hb", "Hero B", "Player one", "/l16"), hero("hc", "Hero C", "Player two", "/l16"),
      { ...hero("pet", "Wolf", "DM", "/l19"), role: "npc", companionOf: "ha" }, { ...hero("mon", "Brute", "DM", "/l16"), role: "monster" }],
    tokens: [{ id: "ta", sheetId: "ha", map: "/l19", kind: "player", name: "Hero A" }, { id: "tb", sheetId: "hb", map: "/l16", kind: "player", name: "Hero B" },
      { id: "tc", sheetId: "hc", map: "/l16", kind: "player", name: "Hero C" }, { id: "tm", map: "/l19", kind: "monster", name: "Creature" }],
    init: {}, ...extra,
  };
}

// ----- a stand-in page: just enough of the document for the player's panel code -----
function element() {
  return { hidden: true, innerHTML: "", value: "", textContent: "", className: "", dataset: {}, style: {}, handlers: {}, scrolled: 0,
    addEventListener(type, fn) { (this.handlers[type] = this.handlers[type] || []).push(fn); },
    querySelectorAll: () => [], querySelector: () => element(), appendChild() {}, contains: () => false, scrollIntoView() { this.scrolled++; } };
}
// the player's hero code (panel, switch, turn banners) with every renderer of the page replaced by a counter
function playerPage(state, who = "Player one", playing = "hb") {
  const elements = {}, calls = [], sent = [], toasts = [], store = { "dvtt-play": playing };
  const ctx = vm.createContext({
    $: sel => elements[sel] || (elements[sel] = element()),
    document: { body: { classList: { toggle() {} } }, activeElement: null, querySelectorAll: () => [], createElement: element },
    state, catalog: { maps: MAPS, monsters: [] }, me: { name: who, role: "player" }, users: [], sel: "tb", authMode: "protected", // signed in: the player's own heroes by name too
    SheetRoles: Roles, HeroCues: Cues, Expedition, esc, structuredClone, console,
    endMyTurn: (map, sheetId) => { sent.push({ type: "initDone", map, sheetId }); },
    localStorage: { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); } },
    isDM: () => false, phone: () => false,
    send: a => { sent.push(plain(a)); return Promise.resolve({ ok: true }); },
    renderMap: newMap => calls.push("map:" + newMap), renderMonster: () => calls.push("monster"),
    renderInit: () => calls.push("init"), renderStory: () => calls.push("story"), renderTokCard: () => calls.push("tokCard"),
    renderClock: () => calls.push("clock"), renderRoomJump: () => calls.push("roomJump"), renderEncounterControls: () => calls.push("roomScene"),
    renderMonsterCombat: () => calls.push("monsterCombat"), renderLairGroups: () => calls.push("lairGroups"), renderLairCombatGuide: () => calls.push("combatGuide"),
    renderSheets: () => calls.push("sheets"), addLog: () => {}, openSheet() {}, heroWizard() {}, confirm: () => true,
    ABILS: [["str", "Strength"], ["dex", "Dexterity"]], mod: s => Math.floor((s - 10) / 2), prof: () => 2, sg: n => (n >= 0 ? "+" : "") + n,
    setTimeout: () => 0, clearTimeout() {}, toldPlaying: null, connection: "screen-1",
  });
  vm.runInContext([
    slice(app, "function playing()", "// ---------- join ----------"),
    slice(app, "function renderState(", "// DM only, and only when the party has split up"),
    slice(player, "let mhSave", "// three questions, then you are playing."),
    slice(player, "function toast(", "const renderSheetsBase"),
    // the page's own wrapper: drawing the character lists also draws the hero panel
    "const renderSheetsBase = renderSheets; renderSheets = function () { renderSheetsBase(); renderMyHero(); };",
  ].join("\n"), ctx);
  vm.runInContext("toast = (text, cls) => toasts.push(text)", Object.assign(ctx, { toasts }));
  const box = ctx.$("#myHero"), turn = ctx.$("#turn");
  const button = data => ({ dataset: data });
  return {
    ctx, calls, sent, toasts, store, box, turn,
    run: code => vm.runInContext(code, ctx),
    // a click on a button of the hero panel, or of the turn banners
    click: data => box.handlers.click.forEach(fn => fn({ target: { closest: () => button(data) }, currentTarget: box })),
    clickTurn: data => turn.handlers.click.forEach(fn => fn({ target: { closest: () => button(data) } })),
  };
}
// what a state update from the server draws
const FULL = ["sheets", "monster", "init", "story", "tokCard", "clock", "roomJump", "roomScene", "monsterCombat", "lairGroups", "combatGuide"];

test("a state update from the server and a hero switch go through the same full redraw", () => {
  const connect = slice(app, "function connect()", "function renderState(");
  assert.match(connect, /if \(m\.type === "state"\) \{ const changed = m\.state\.map !== state\.map; state = m\.state; renderState\(changed\); \}/);
  const p = playerPage(world());
  p.run("renderState(false)");
  assert.deepEqual(p.calls, ["map:false", ...FULL]);
  // the room's scene text for players is drawn by renderEncounterControls, the initiative strip and turn banners by renderInit
  assert.match(read("client/encounter-controls.js"), /function renderEncounterControls\(\)\{[\s\S]*?scene\.player/);
});

test("picking a hero in the chooser redraws the map, room text, initiative, turn banners and the hero panel", () => {
  const p = playerPage(world());
  p.run("renderMyHero()");
  assert.equal(p.box.dataset.hero, "hb");
  assert.match(p.box.innerHTML, /class="mh-name">Hero B</);
  p.calls.length = 0;
  p.click({ pick: "ha" });
  assert.equal(p.store["dvtt-play"], "ha");
  assert.deepEqual(p.calls, ["map:true", ...FULL], "the hero is in another lair: the map changes and everything else is redrawn");
  assert.equal(p.box.dataset.hero, "ha");
  assert.match(p.box.innerHTML, /class="mh-name">Hero A</);
  assert.equal(p.run("sel"), null, "the token selected in the previous room is let go");
  assert.deepEqual(p.sent, [], "the hero already has a token: nothing to place");
  assert.ok(p.box.scrolled > 0, "the panel is brought back into view");
});

test("the Playing as list, the My heroes strip and the turn banner all use the same switch", () => {
  // "Playing as": the handler in the sheet code
  const handler = sheetJs.match(/^\$\("#playAs"\)\.onchange = .*$/m)[0];
  assert.match(handler, /=> switchHero\(e\.target\.value\)/);
  assert.equal(sheetJs.includes('localStorage.setItem("dvtt-play"'), false, "no second way of storing the choice");
  assert.equal(player.split('localStorage.setItem("dvtt-play"').length, 2, "only switchHero stores it");
  assert.ok(player.includes("box.remove(); switchHero(s.id);"), "a newly made hero is played through the same switch");
  const p = playerPage(world());
  p.run("renderMyHero()");
  vm.runInContext(handler, p.ctx);
  p.calls.length = 0;
  p.ctx.$("#playAs").onchange({ target: { value: "ha" } });
  assert.deepEqual(p.calls, ["map:true", ...FULL]);
  assert.match(p.box.innerHTML, /class="mh-name">Hero A</, "the panel no longer shows the previous hero");
  // the strip: one tap on the other hero
  assert.match(p.box.innerHTML, /class="mh-strip"><b>My heroes<\/b>/);
  assert.match(p.box.innerHTML, /<button data-pick="hb" class=""[^>]*><span>Hero B<\/span><small>16 Lair · Health 10\/10<\/small>/);
  assert.match(p.box.innerHTML, /<button data-pick="ha" class="on"[^>]*><span>Hero A \(playing\)<\/span><small>19 Den · Health 10\/10<\/small>/);
  p.calls.length = 0;
  p.click({ pick: "hb" });
  assert.deepEqual([p.store["dvtt-play"], p.calls[0], p.calls.length], ["hb", "map:true", FULL.length + 1]);
  // the banner's "Switch to" button
  p.calls.length = 0;
  p.clickTurn({ switch: "ha" });
  assert.deepEqual([p.store["dvtt-play"], p.calls[0], p.calls.length], ["ha", "map:true", FULL.length + 1]);
  // switching to a hero in the same room keeps the map as it is; a hero with no token gets one
  const q = playerPage(world(), "Player two", "hc");
  q.ctx.state.tokens = q.ctx.state.tokens.filter(t => t.sheetId !== "hb");
  q.click({ pick: "hb" });
  assert.deepEqual([q.calls[0], q.calls.length], ["map:false", FULL.length + 1]);
  assert.deepEqual(q.sent, [{ type: "place", id: "hb" }]);
});

test("a player with one hero gets no strip; the chooser is one list of heroes, whoever owns them", () => {
  const solo = playerPage(world(), "Player two", "hc");
  solo.run("renderMyHero()");
  assert.equal(solo.box.innerHTML.includes("mh-strip"), false);
  const p = playerPage(world({ init: { "/l19": { round: 2, turn: 0, order: [{ id: "i1", tokenId: "ta", name: "Hero A", hero: true }] } } }));
  p.run("renderMyHero()");
  p.click({ a: "switch" });
  const html = p.box.innerHTML;
  assert.ok(p.box.scrolled > 0, "the chooser opens at the top of the panel: it is scrolled into view");
  assert.equal(Object.hasOwn(p.box.dataset, "hero"), false);
  assert.equal(/Your heroes|Not yours|other players/.test(html), false, "no split by player name");
  const at = id => html.indexOf(`data-pick="${id}"`);
  assert.ok(at("ha") > 0 && at("ha") < at("hb") && at("hb") < at("hc"));
  assert.equal(at("pet") + at("mon"), -2, "never an NPC or a monster");
  assert.match(html, /<b>Hero A <span class="mh-turn">Their turn!<\/span><\/b><small>Fighter · Level 1<\/small><small>19 Den · Health 10\/10<\/small>/);
  assert.match(html, /<b>Hero B<\/b><small>Fighter · Level 1<\/small><small>16 Lair · Health 10\/10<\/small>/);
  assert.match(html, /<b>Hero C<\/b><small>Fighter · Level 1<\/small><small>16 Lair · Health 10\/10<\/small>/);
  assert.match(html, /<button data-pick="hb" class="on">/, "the hero being played is marked");
  // Cancel goes back to the hero being played without switching
  assert.match(html, /<button class="mh-big" data-a="cancel">Cancel: keep playing Hero B<\/button>/);
  p.calls.length = 0;
  p.click({ a: "cancel" });
  assert.deepEqual([p.store["dvtt-play"], p.calls.length, p.box.dataset.hero], ["hb", 0, "hb"]);
  assert.match(p.box.innerHTML, /class="mh-name">Hero B</);
  // somebody with no hero yet has nothing to cancel back to
  const fresh = playerPage(world(), "Newcomer", "");
  fresh.run("renderMyHero()");
  assert.match(fresh.box.innerHTML, /Who is your hero\?/);
  assert.equal(fresh.box.innerHTML.includes('data-a="cancel"'), false);
  assert.equal(fresh.box.innerHTML.includes("Your heroes"), false);
});

test("a death save is rolled only for the hero shown, and only at 0 health", () => {
  const rolls = p => p.sent.filter(a => a.type === "roll");
  // Hero B is knocked out and shown; the player then plays healthy Hero A while the panel still shows B
  const p = playerPage(world());
  p.ctx.state.sheets[1].hp = 0;
  p.run("renderMyHero()");
  assert.match(p.box.innerHTML, /You are knocked out!/);
  p.store["dvtt-play"] = "ha"; // changed behind the panel's back
  p.click({ a: "death" });
  assert.deepEqual(rolls(p), [], "nothing is rolled for the hero the panel does not show");
  assert.equal(p.box.dataset.hero, "ha", "the panel is redrawn for the hero being played instead");
  assert.equal(p.box.innerHTML.includes("You are knocked out!"), false);
  // even a current panel never rolls a death save for a hero above 0
  p.click({ a: "death" });
  assert.deepEqual(rolls(p), []);
  assert.deepEqual(p.toasts, ["Death saves are only rolled at 0 health."]);
  // the knocked-out hero, shown and played: the save is rolled, under that hero's name
  p.click({ pick: "hb" });
  p.click({ a: "death" });
  assert.deepEqual(rolls(p), [{ type: "roll", expr: "1d20", label: "Hero B: Death save" }]);
  // every other button also acts on the hero being played at the moment of the click
  p.click({ die: "d20" }); p.click({ a: "init" });
  assert.deepEqual(rolls(p).slice(1).map(r => r.label), [undefined, "Hero B: Initiative"]);
  // stable or dead: nothing more to roll
  assert.deepEqual([{ hp: 0 }, { hp: -4 }, { hp: 1 }, { hp: 0, death: { s: 3, f: 0 } }, { hp: 0, death: { s: 0, f: 3 } }, null, { hp: undefined }].map(Cues.canDeathSave),
    [true, true, false, false, false, false, false]);
});

test("the count of a rolled death save is kept for the hero who rolled it", () => {
  const p = playerPage(world());
  p.ctx.state.sheets[0].hp = 0; // Hero A is down, Hero B is being played
  const log = m => p.run("addLog")(m);
  log({ who: "Player one", label: "Hero A: Death save", roll: { expr: "1d20", dice: [12], total: 12, nat: 12 } });
  assert.deepEqual(plain(p.ctx.state.sheets[0].death), { s: 1, f: 0 });
  // only the count is sent, never the whole sheet: nothing else on the hero can be undone by it
  assert.deepEqual(plain(p.sent), [{ type: "sheetPatch", id: "ha", patch: { "death.s": 1, "death.f": 0 } }]);
  // a roll labelled for a hero who is not down records nothing
  log({ who: "Player one", label: "Hero B: Death save", roll: { expr: "1d20", dice: [3], total: 3, nat: 3 } });
  assert.equal(p.sent.length, 1);
  assert.deepEqual(plain(p.ctx.state.sheets[1].death), { s: 0, f: 0 });
  // the DM's damage and healing notes pop up for the player
  log({ sys: true, to: ["Player one"], hpNote: "damage", text: "Hero B: you take 6 damage (2 HP left)." });
  assert.equal(p.toasts.at(-1), "Hero B: you take 6 damage (2 HP left).");
});

test("whose turn it is, in every room, for the heroes a player answers for", () => {
  const st = world({ init: {
    "/l19": { round: 2, turn: 1, order: [{ id: "i1", tokenId: "tm", name: "???", hidden: true }, { id: "i2", tokenId: "ta", name: "Hero A", hero: true }] },
    "/l16": { round: 1, turn: 0, order: [{ id: "i3", tokenId: "tc", name: "Hero C", hero: true }, { id: "i4", tokenId: "tb", name: "Hero B", hero: true }] },
  } });
  assert.deepEqual(Cues.turns(st).map(t => [t.map, t.sheetId]), [["/l19", "ha"], ["/l16", "hc"]]);
  const one = Cues.turnCues(st, "Player one", "hb");
  assert.deepEqual(one.map(c => [c.hero.name, c.map, c.key]), [["Hero A", "/l19", "/l19|2|1|ha"]], "Hero A is up in lair 19 while the player looks at lair 16");
  assert.deepEqual(Cues.turnCues(st, "Player two", "hc").map(c => c.hero.name), ["Hero C"]);
  assert.deepEqual(Cues.turnCues(st, "Watcher", null), [], "nobody else's turn is cued");
  assert.deepEqual(Cues.turnCues(st, "Watcher", "hc").map(c => c.hero.name), ["Hero C"], "a hero picked to play counts, whoever owns it");
  // a monster's turn, a hidden entry, an empty tracker and a companion's turn cue nobody
  st.init["/l19"].turn = 0; st.init["/l16"] = { round: 1, turn: 0, order: [] };
  st.tokens.push({ id: "tp", sheetId: "pet", map: "/hall", kind: "npc" }); st.init["/hall"] = { round: 1, turn: 0, order: [{ id: "i5", tokenId: "tp" }] };
  assert.deepEqual(Cues.turnCues(st, "Player one", "hb"), []);
  assert.deepEqual(Cues.turnCues({}, "Player one", null), []);
  // the words
  const cue = h => ({ hero: h });
  assert.equal(Cues.cueText(cue({ name: "Hero A", hp: 5 }), false, "19 Den"), "It is Hero A's turn in 19 Den.");
  assert.equal(Cues.cueText(cue({ name: "Hero B", hp: 5 }), true, "16 Lair"), "Your turn, Hero B! Move, then do one thing.");
  const down = Cues.cueText(cue({ name: "Hero B", hp: 0, death: { s: 1, f: 1 } }), true, "16 Lair");
  assert.equal(down, "Your turn, but Hero B is down. Roll a death save.");
  assert.equal(Cues.cueText(cue({ name: "Hero B", hp: 0 }), true, "16 Lair", true), "Your turn, but Hero B is down. You have rolled: press End my turn.");
  for (const h of [{ hp: 0 }, { hp: -2 }, { hp: 0, death: { s: 3, f: 0 } }, { hp: 0, death: { s: 0, f: 3 } }])
    assert.doesNotMatch(Cues.cueText(cue({ name: "Hero B", ...h }), true, "16 Lair"), /Move, then do one thing/);
});

test("the turn banners: one tap to the hero who is up elsewhere, no orders for a hero who is down, each can be dismissed", () => {
  const st = world({ init: {
    "/l19": { round: 2, turn: 0, order: [{ id: "i2", tokenId: "ta", name: "Hero A", hero: true }] },
    "/l16": { round: 1, turn: 0, order: [{ id: "i4", tokenId: "tb", name: "Hero B", hero: true }, { id: "i3", tokenId: "tc", name: "Hero C", hero: true }] },
  } });
  const p = playerPage(st);
  p.run("renderInit()");
  assert.equal(p.turn.hidden, false);
  const rows = p.turn.innerHTML.split('<div class="cue').slice(1);
  assert.equal(rows.length, 2);
  assert.match(rows[0], /^ other"><span>It is Hero A's turn in 19 Den\.<\/span><button data-end="ha" data-map="\/l19">End my turn<\/button><button data-switch="ha">Switch to Hero A<\/button><button class="cue-x" data-x="\/l19\|2\|0\|ha"/);
  assert.match(rows[1], /^"><span>Your turn, Hero B! Move, then do one thing\.<\/span><button data-end="hb" data-map="\/l16">End my turn<\/button><button class="cue-x"/);
  assert.deepEqual(p.toasts, ["Hero A's turn in 19 Den!"], "announced once");
  p.run("renderInit()");
  assert.equal(p.toasts.length, 1);
  // at 0 health the banner says so and is red
  st.sheets[1].hp = 0;
  p.run("renderInit()");
  assert.match(p.turn.innerHTML, /<div class="cue down"><span>Your turn, but Hero B is down\. Roll a death save\.<\/span>/);
  assert.equal(p.turn.innerHTML.includes("Move, then do one thing"), false);
  // its death save is on the banner too, once for this turn
  assert.match(p.turn.innerHTML, /<button data-death="\/l16\|1\|0\|hb">Roll a death save<\/button><button data-end="hb"/);
  p.clickTurn({ death: "/l16|1|0|hb" });
  assert.deepEqual(p.sent.at(-1), { type: "roll", expr: "1d20", label: "Hero B: Death save" });
  assert.equal(p.turn.innerHTML.includes("data-death"), false);
  // dismissed: gone until that hero's next turn
  p.clickTurn({ x: "/l19|2|0|ha" });
  assert.equal(p.turn.innerHTML.includes("Hero A"), false);
  p.clickTurn({ x: "/l16|1|0|hb" });
  assert.equal(p.turn.hidden, true);
  st.init["/l16"].turn = 1; p.run("renderInit()");
  st.init["/l16"].turn = 0; st.init["/l16"].round = 2; p.run("renderInit()");
  assert.equal(p.turn.hidden, false);
  assert.match(p.turn.innerHTML, /Hero B is down/);
  assert.match(p.turn.innerHTML, /data-death/, "the next turn has its own death save");
  assert.equal(p.turn.innerHTML.includes("Hero A"), false, "still the same turn in lair 19: stays dismissed");
  // the banners live in the dock above the map, not on top of it, and the selection hint with them
  const html = read("client/index.html");
  const dock = slice(html, '<div id="dock">', '<div id="stage">'), stage = slice(html, '<div id="stage">', '<aside id="sidePanel"');
  assert.ok(dock.includes('id="turn"') && dock.includes('id="selInfo"'));
  assert.ok(!stage.includes('id="turn"') && !stage.includes('id="selInfo"'));
  assert.equal(html.split('id="selInfo"').length, 2);
  const css = read("client/style.css");
  assert.doesNotMatch(css.match(/^#turn \{[^}]*\}/m)[0], /position:\s*(absolute|fixed)/);
  assert.match(css, /^#dock \{ flex: none;/m);
});

// ----- the DM's token card -----
function cardPage(state) {
  const parts = {}, sent = [], logged = [];
  const part = q => parts[q] || (parts[q] = { value: "", textContent: "", style: {}, open: true, dataset: {} });
  const card = { hidden: true, innerHTML: "", dataset: {}, scrollTop: 0, inside: new Set(), contains(e) { return this.inside.has(e); },
    querySelector(q) { return q === ".tc-fold" && !this.innerHTML ? null : part(q); } };
  const ctx = vm.createContext({
    $: sel => (sel === "#tokCard" ? card : part(sel)), document: { activeElement: null },
    state, sel: "m1", catalog: { monsters: [] }, isDM: () => true, viewMap: () => "/l16", phone: () => false,
    send: a => { sent.push(plain(a)); }, alertLog: t => logged.push(t), openSheet() {}, renderTokens() {},
  });
  vm.runInContext(slice(app, "const CONDS = ["), ctx);
  const focus = tag => { const e = { tagName: tag }; card.inside.add(e); ctx.document.activeElement = e; return e; };
  return { ctx, card, part, sent, logged, focus, render: () => vm.runInContext("renderTokCard()", ctx),
    click: data => card.onclick({ target: { dataset: data } }) };
}
const monsterState = t => ({ sheets: [], init: {}, tokens: [{ id: "m1", map: "/l16", kind: "monster", name: "Creature 1", hp: 15, hpMax: 15, hidden: true, conds: [], ...t }] });

test("the DM's token card is redrawn from the state after its own Reveal and Damage", () => {
  const p = cardPage(monsterState());
  p.render();
  assert.match(p.card.innerHTML, /data-a="hp" value="15"/);
  assert.match(p.card.innerHTML, />Reveal to players</);
  // "Reveal to players": the click leaves the focus on a button inside the card
  p.click({ a: "hide" });
  assert.deepEqual(p.sent.pop(), { type: "update", id: "m1", hidden: false });
  p.focus("BUTTON");
  p.ctx.state = monsterState({ hidden: false }); // the server's update replaces the whole state
  p.render();
  assert.match(p.card.innerHTML, />Hide</);
  assert.equal(p.card.innerHTML.includes("Reveal to players"), false);
  // type 15, Damage
  p.part('[data-a="amt"]').value = "15";
  p.click({ a: "dmg" });
  assert.deepEqual(p.sent.pop(), { type: "update", id: "m1", hp: 0, conds: ["bloodied"] });
  p.ctx.state = monsterState({ hidden: false, hp: 0, conds: ["bloodied"] });
  p.render();
  assert.match(p.card.innerHTML, /data-a="hp" value="0"/);
  assert.equal(p.part(".bar i").style.width, "0%"); // the bar is drawn through element.style (no style attribute: the Content-Security-Policy)
  // the buttons act on the token as it is now, not as it was when the card was first drawn
  p.part('[data-a="amt"]').value = "4";
  p.click({ a: "heal" });
  assert.deepEqual(p.sent.pop(), { type: "update", id: "m1", hp: 4, conds: ["bloodied"] });
  p.click({ a: "hide" });
  assert.deepEqual(p.sent.pop(), { type: "update", id: "m1", hidden: true });
});

test("while a number is typed in the token card its fields are kept and the rest is brought up to date", () => {
  const p = cardPage(monsterState());
  p.render();
  const drawn = p.card.innerHTML;
  p.focus("INPUT"); // typing an amount
  p.part('[data-a="amt"]').value = "7";
  p.ctx.state = monsterState({ hp: 9, hidden: false });
  p.render();
  assert.equal(p.card.innerHTML, drawn, "not rebuilt under the cursor");
  assert.equal(p.part('[data-a="amt"]').value, "7");
  assert.deepEqual([p.part('[data-a="hp"]').value, p.part(".bar i").style.width, p.part('[data-a="hide"]').textContent], [9, "60%", "Hide"]);
  // the field being typed in is never overwritten
  p.ctx.document.activeElement = p.part('[data-a="hp"]'); p.card.inside.add(p.part('[data-a="hp"]')); p.part('[data-a="hp"]').tagName = "INPUT";
  p.part('[data-a="hp"]').value = "1";
  p.ctx.state = monsterState({ hp: 3 });
  p.render();
  assert.equal(p.part('[data-a="hp"]').value, "1");
  // a card whose token is gone closes, and its buttons do nothing
  p.ctx.state = { sheets: [], init: {}, tokens: [] };
  p.render();
  assert.equal(p.card.hidden, true);
  p.click({ a: "hide" });
  assert.deepEqual(p.sent, []);
});

test("token badges: Down at 0 health, Bloodied written out, and who may move a companion", () => {
  const { tokenBadges, CSHORT } = vm.runInNewContext(slice(app, "const CSHORT =", "// The card is redrawn") + "\n({ tokenBadges, CSHORT })");
  assert.deepEqual(Array.from(tokenBadges(["bloodied"], false)), ["Bloodied"]);
  assert.deepEqual(Array.from(tokenBadges(["bloodied", "prone"], true)), ["Down", "Prone"]);
  assert.deepEqual(Array.from(tokenBadges(undefined, true)), ["Down"]);
  assert.deepEqual(Array.from(tokenBadges([], false)), []);
  assert.deepEqual(["poisoned", "exhaustion 2", "prone"].map(CSHORT), ["Pois", "Exh 2", "Prone"]);
  assert.match(app, /const sh = [^\n]*, down = HeroCues\.isDown\(t, sh\);[^\n]*\n[^\n]*\(down \? " down" : ""\)/, "the token itself is marked");
  assert.match(read("client/style.css"), /^\.token\.down img \{/m);
  // a hero at 0 (its sheet's health), a monster at 0 for the DM, a monster flagged down for players
  assert.deepEqual([[{}, { hp: 0, hpMax: 9 }], [{}, { hp: 3 }], [{ hp: 0, hpMax: 9 }], [{ hp: 2, hpMax: 9 }], [{ down: true }], [{}], [{ hp: 0 }]].map(a => Cues.isDown(...a)),
    [true, false, true, false, true, false, false]);
  // moving: players move player tokens, and the hero's player moves the companion's
  const st = world(); st.tokens.push({ id: "tp", sheetId: "pet", kind: "npc", map: "/l19" });
  const can = who => vm.runInNewContext(slice(app, "const ownToken =", "function dragToken(") + "\n({ canMove, ownToken })",
    { state: st, me: { name: who }, isDM: () => who === "DM", SheetRoles: Roles, mySheet: sh => !!sh && sh.owner === who });
  const pet = st.tokens.at(-1), mon = st.tokens[3], heroTok = st.tokens[1];
  assert.deepEqual([pet, mon, heroTok].map(can("Player one").canMove), [true, false, true]);
  assert.deepEqual([pet, mon, heroTok].map(can("Player two").canMove), [false, false, true]);
  assert.deepEqual([pet, mon].map(can("DM").canMove), [true, true]);
  assert.equal(can("Player one").ownToken(pet), false, "resize and remove stay with the DM");
});

test("the Roll button for death saves on an open sheet only rolls at 0 health, for that sheet", async () => {
  const elements = {}, sent = [], toasts = [];
  const sheets = [hero("ha", "Hero A", "Player one", "/l19"), hero("hb", "Hero B", "Player one", "/l16", { hp: 0 })];
  const ctx = vm.createContext({
    $: sel => elements[sel] || (elements[sel] = element()),
    document: { querySelectorAll: () => [], querySelector: () => null, createElement: element, activeElement: null },
    state: { map: "/hall", sheets, tokens: [] }, catalog: { maps: MAPS }, me: { name: "Player one", role: "player" }, users: [],
    SheetRoles: Roles, HeroCues: Cues, esc, isDM: () => false, playing: () => sheets[1], localStorage: { getItem: () => null, setItem() {} },
    send: a => { sent.push(plain(a)); return Promise.resolve({ ok: true }); }, toast: t => toasts.push(t), alertLog() {},
    structuredClone, console, setTimeout: () => 0, clearTimeout() {},
  });
  vm.runInContext(read("client/standard-sheet.js"), ctx); // the drawing of the sheet
  vm.runInContext(sheetJs, ctx);
  const click = () => Promise.all(ctx.$("#sheetBody").handlers.click.map(fn => fn({ target: { dataset: { roll: "death" } } })));
  vm.runInContext("openSheet", ctx)("ha");
  await click();
  assert.deepEqual([sent, toasts], [[], ["Death saves are only rolled at 0 HP."]]);
  vm.runInContext("openSheet", ctx)("hb");
  await click();
  assert.deepEqual(sent, [{ type: "roll", expr: "1d20", adv: "", label: "Hero B: Death save" }]);
});

// ----- groups, initiative and presence on the player's screen -----
test("the hero panel, the My heroes strip and the chooser show each hero's group and door", () => {
  // before the roll: Hero A alone in group 2, Hero B with Hero C in group 1
  const st = world({ teams: { ha: 2, hb: 1, hc: 1 }, expedition: null, campaign: { round: 2 } });
  const p = playerPage(st);
  p.run("renderMyHero()");
  assert.match(p.box.innerHTML, /<div class="mh-group"><b>Expedition round 3 of 10<\/b><span>Group 1 with Hero C · waiting for the Devil's Die<\/span><\/div>/);
  assert.match(p.box.innerHTML, /<span>Hero A<\/span><small>19 Den · Health 10\/10<\/small><small class="mh-grp">Group 2<\/small><\/button>/);
  // after the roll
  st.expedition = { round: 3, groups: [{ g: 1, heroes: ["hb", "hc"], door: 9, lair: "16 Lair" }, { g: 2, heroes: ["ha"], door: 4, lair: "19 Den" }] };
  p.run("renderMyHero()");
  assert.match(p.box.innerHTML, /<span>Group 1 with Hero C → Door 9: 16 Lair<\/span>/);
  assert.match(p.box.innerHTML, /<span>Hero A<\/span><small>19 Den · Health 10\/10<\/small><small class="mh-grp">Group 2 → Door 4<\/small>/);
  assert.match(p.box.innerHTML, /<span>Hero B \(playing\)<\/span><small>16 Lair · Health 10\/10<\/small><small class="mh-grp">Group 1 → Door 9<\/small>/);
  p.click({ a: "switch" });
  assert.match(p.box.innerHTML, /<small>19 Den · Health 10\/10<\/small><small class="mh-grp">Group 2 → Door 4<\/small><\/span><\/button>/);
  assert.match(p.box.innerHTML, /<small>16 Lair · Health 10\/10<\/small><small class="mh-grp">Group 1 → Door 9<\/small>/);
  p.click({ pick: "ha" });
  assert.match(p.box.innerHTML, /<span>Group 2 \(on their own\) → Door 4: 19 Den<\/span>/);
  // a screen that was told nothing about groups shows no group box
  const old = playerPage(world());
  old.run("renderMyHero()");
  assert.equal(/mh-group|mh-grp/.test(old.box.innerHTML), false);
});

test("Roll initiative feeds the tracker when the DM has one open, and the hero's player can end the turn from the panel", () => {
  const order = extra => ({ "/l16": { round: 1, turn: 0, order: [{ id: "i1", tokenId: "tc", name: "Hero C", hero: true, value: 15 }, { id: "i2", tokenId: "tb", name: "Hero B", hero: true, ...extra }], ...(extra.pending ? { waiting: true } : {}) } });
  const st = world({ init: order({ pending: true }) });
  const p = playerPage(st);
  p.run("renderMyHero()");
  assert.match(p.box.innerHTML, /<button class="mh-big go" data-a="init">Roll initiative <small>\(the fight is waiting for your roll\)<\/small><\/button>/);
  assert.equal(p.box.innerHTML.includes("End my turn"), false);
  p.click({ a: "init" });
  assert.deepEqual(p.sent, [{ type: "initMine", sheetId: "hb", connection: "screen-1" }], "no chat-only roll: the value goes into the tracker");
  // rolled: the value is shown and there is nothing more to roll
  st.init = order({ value: 12 });
  p.run("renderMyHero()");
  assert.match(p.box.innerHTML, /<p class="mh-init">Initiative: <b>12<\/b>/);
  assert.equal(p.box.innerHTML.includes('data-a="init"'), false);
  p.click({ a: "init" });
  assert.equal(p.sent.length, 1);
  // a fight is on without this hero: join it
  st.init = { "/l16": { round: 1, turn: 0, order: [{ id: "i1", tokenId: "tc", name: "Hero C", hero: true, value: 15 }] } };
  p.run("renderMyHero()");
  assert.match(p.box.innerHTML, /data-a="init">Roll initiative <small>\(join the fight\)<\/small>/);
  p.click({ a: "init" });
  assert.deepEqual(p.sent.at(-1), { type: "initMine", sheetId: "hb", connection: "screen-1" });
  // Hero B is up: End my turn, for exactly that hero in that room
  st.init = order({ value: 12 }); st.init["/l16"].turn = 1;
  p.run("renderMyHero()");
  assert.match(p.box.innerHTML, /<button class="mh-big go" data-a="endTurn">End my turn<\/button>/);
  p.click({ a: "endTurn" });
  assert.deepEqual(p.sent.at(-1), { type: "initDone", map: "/l16", sheetId: "hb" });
  // the banners end the turn too, also for a hero in another room
  st.init["/l19"] = { round: 3, turn: 0, order: [{ id: "i9", tokenId: "ta", name: "Hero A", hero: true, value: 9 }] };
  p.run("renderInit()");
  p.clickTurn({ end: "ha", map: "/l19" });
  assert.deepEqual(p.sent.at(-1), { type: "initDone", map: "/l19", sheetId: "ha" });
  // with no tracker in the room it is the plain roll in the chat, with the same modifier
  st.init = {}; st.sheets[1].abil.dex = 16;
  p.click({ a: "init" });
  assert.deepEqual(p.sent.at(-1), { type: "roll", expr: "1d20+3", adv: "", label: "Hero B: Initiative" });
  assert.match(player, /return d20\(s, HeroCues\.initMod\(s\), "Initiative"\);/);
  assert.equal(/mod\(s\.abil\.dex\)/.test(player), false, "one function for the initiative modifier");
});

test("a banner tells a player that another of their heroes was sent into a lair, with one tap to switch", () => {
  const st = world({ sent: [{ key: "k1", lair: "19 Den", heroes: ["ha"] }] });
  const p = playerPage(st); // playing Hero B
  p.run("renderInit()");
  assert.equal(p.turn.hidden, false);
  assert.equal(p.turn.innerHTML, `<div class="cue other sent"><span>Hero A's group was sent to 19 Den.</span><button data-switch="ha">Switch to Hero A</button><button class="cue-x" data-x="sent|k1|ha" title="Hide this banner" aria-label="Hide this banner">✕</button></div>`);
  assert.deepEqual(p.toasts, ["Hero A's group was sent to 19 Den."]);
  p.run("renderInit()");
  assert.equal(p.toasts.length, 1, "announced once");
  // one tap: now playing the hero who went in, and the banner is gone
  p.clickTurn({ switch: "ha" });
  assert.equal(p.store["dvtt-play"], "ha");
  p.run("renderInit()");
  assert.equal(p.turn.hidden, true);
  // back to Hero B: it shows again and can be dismissed; it does not come back for the same sending
  p.click({ pick: "hb" }); p.run("renderInit()");
  assert.equal(p.turn.hidden, false);
  p.clickTurn({ x: "sent|k1|ha" });
  assert.equal(p.turn.hidden, true);
  p.run("renderInit()");
  assert.equal(p.turn.hidden, true);
  // both heroes in the same group: nothing; the group is back in the hall: nothing
  st.sent = [{ key: "k2", lair: "16 Lair", heroes: ["ha", "hb", "hc"] }];
  p.run("renderInit()");
  assert.equal(p.turn.hidden, true);
  st.sent = [{ key: "k3", lair: "19 Den", heroes: ["ha"] }]; p.run("renderInit()");
  assert.equal(p.turn.hidden, false);
  st.sent = []; p.run("renderInit()");
  assert.equal(p.turn.hidden, true);
  // a player with one hero is never shown one
  const solo = playerPage(world({ sent: [{ key: "k1", lair: "19 Den", heroes: ["ha"] }] }), "Player two", "hc");
  solo.run("renderInit()");
  assert.equal(solo.turn.hidden, true);
});

test("the browser tells the server which hero it is playing: when it changes, and again after reconnecting", () => {
  const p = playerPage(world());
  p.run("tellPlaying()"); p.run("tellPlaying()");
  assert.deepEqual(p.sent, [{ type: "playing", id: "hb", connection: "screen-1", remembered: true }], "once, with this screen's connection id");
  p.store["dvtt-play"] = "ha";
  p.run("tellPlaying()");
  assert.deepEqual(p.sent.at(-1), { type: "playing", id: "ha", connection: "screen-1", remembered: true });
  p.run("toldPlaying = null; connection = 'screen-2'; tellPlaying()"); // what a new connection does: the remembered hero is sent again under the new id
  assert.equal(p.sent.length, 3);
  assert.deepEqual(p.sent.at(-1), { type: "playing", id: "ha", connection: "screen-2", remembered: true });
  assert.equal(p.store["dvtt-play"], "ha", "the browser stays the source of the choice");
  // the hero is deleted: the screen falls back to the player's other hero and says so
  p.ctx.state.sheets = p.ctx.state.sheets.filter(s => s.id !== "ha");
  p.run("tellPlaying()");
  assert.deepEqual(p.sent.at(-1), { type: "playing", id: "hb", connection: "screen-2", remembered: true });
  // somebody with no hero says so once
  const fresh = playerPage(world(), "Newcomer", "");
  fresh.run("tellPlaying()"); fresh.run("tellPlaying()");
  assert.deepEqual(fresh.sent, [{ type: "playing", id: "", connection: "screen-1", remembered: true }]);
  // before the server's hello there is no connection id, so nothing is sent yet
  const early = playerPage(world());
  early.run("connection = ''; tellPlaying()");
  assert.deepEqual(early.sent, []);
  early.run("connection = 'screen-3'; tellPlaying()");
  assert.deepEqual(early.sent, [{ type: "playing", id: "hb", connection: "screen-3", remembered: true }]);
  // it is sent whenever the sheets are drawn, which every state update and every hero switch does; a new connection asks again
  assert.match(player, /renderSheets = function \(\) \{ renderSheetsBase\(\); companionPlaceNote\(\); renderMyHero\(\); tellPlaying\(\); \};/);
  assert.match(app, /if \(m\.type === "hello"\) \{ toldPlaying = null; connection = \(m\.you && m\.you\.connection\) \|\| "";/);
  assert.match(player, /function tellPlaying\(\) \{\n  if \(isDM\(\) \|\| !connection\) return;/);
});

test("a banner asks for the initiative roll of each waiting hero of mine, in any room, with its own Roll button", () => {
  const st = world({ init: {
    "/l16": { round: 1, turn: 0, waiting: true, order: [{ id: "i1", tokenId: "tb", name: "Hero B", hero: true, pending: true }, { id: "i2", tokenId: "tc", name: "Hero C", hero: true, pending: true }] },
    "/l19": { round: 1, turn: 0, waiting: true, order: [{ id: "i3", tokenId: "tm", name: "???", hidden: true }, { id: "i4", tokenId: "ta", name: "Hero A", hero: true, pending: true }] } } });
  assert.deepEqual(Cues.askCues(st, "Player one", "hb").map(c => [c.hero.name, c.map, c.key]), [["Hero A", "/l19", "ask|/l19|ha"], ["Hero B", "/l16", "ask|/l16|hb"]]);
  assert.deepEqual(Cues.askCues(st, "Player two", "hc").map(c => c.hero.name), ["Hero C"]);
  const p = playerPage(st); // playing Hero B in lair 16
  p.run("renderInit()");
  const rows = p.turn.innerHTML.split('<div class="cue').slice(1);
  assert.equal(rows.length, 2, "no turn banner while rolls are awaited");
  assert.match(rows[0], /^ other ask"><span>The DM is waiting for Hero A's initiative roll\.<\/span><button data-roll="ha">Roll initiative<\/button>/);
  assert.match(rows[1], /^ ask"><span>Roll initiative, Hero B!<\/span><button data-roll="hb">Roll initiative<\/button>/);
  p.clickTurn({ roll: "ha" });
  assert.deepEqual(p.sent, [{ type: "initMine", sheetId: "ha", connection: "screen-1" }], "rolled without leaving the hero on screen");
  // once rolled the banner is gone
  Object.assign(st.init["/l19"].order[1], { pending: undefined, value: 14 }); delete st.init["/l19"].waiting;
  p.run("renderInit()");
  assert.equal(p.turn.innerHTML.includes('data-roll="ha"'), false);
});

test("the hero being played is never marked with Their turn; another hero of mine is; a roll outside a fight is a practice roll", () => {
  const st = world({ init: { "/l16": { round: 1, turn: 0, order: [{ id: "i1", tokenId: "tb", name: "Hero B", hero: true }] }, "/l19": { round: 1, turn: 0, order: [{ id: "i2", tokenId: "ta", name: "Hero A", hero: true }] } } });
  const p = playerPage(st); // Player one plays Hero B; Hero A and Hero B are both up, each in its own room
  p.run("renderMyHero()");
  assert.match(p.box.innerHTML, /<span>Hero B \(playing\)<\/span>/);
  assert.match(p.box.innerHTML, /<span>Hero A <span class="mh-turn">Their turn!<\/span><\/span>/);
  assert.match(p.box.innerHTML, /data-a="endTurn">End my turn</, "the hero on screen has its own button instead");
  p.click({ a: "switch" });
  assert.match(p.box.innerHTML, /<b>Hero B<\/b>/);
  assert.match(p.box.innerHTML, /<b>Hero A <span class="mh-turn">Their turn!<\/span><\/b>/);
  // no fight in the hero's room: the button says the roll does not count for anything yet
  const q = playerPage(world());
  q.run("renderMyHero()");
  assert.match(q.box.innerHTML, /<button class="mh-big" data-a="init">Roll initiative <small>\(practice roll: no fight yet\)<\/small><\/button>/);
});

test("in a fight a death save is rolled once, on the hero's own turn, whichever button rolls it", () => {
  const down = { id: "hb", name: "Hero B", hp: 0 }, at = (turn, extra = {}) => ({ sheets: [down], tokens: [{ id: "t", sheetId: "hb", map: "m" }, { id: "g", map: "m" }],
    init: { m: { round: 2, turn, order: [{ tokenId: "g" }, { tokenId: "t", ...extra }] } } });
  assert.equal(Cues.noDeathSave({ sheets: [down], tokens: [] }, down), "", "no fight: as before");
  assert.match(Cues.noDeathSave(at(0), down), /^Wait for Hero B's turn/);
  assert.equal(Cues.noDeathSave(at(1), down, new Set()), "");
  assert.match(Cues.noDeathSave(at(1), down, new Set(["m|2|1|hb"])), /^You have rolled/, "rolled on this screen");
  assert.match(Cues.noDeathSave(at(1, { deathRolled: true }), down), /^You have rolled/, "rolled elsewhere");
  assert.equal(Cues.noDeathSave(at(1), down, new Set(["m|1|1|hb"])), "", "an earlier round");
  assert.match(Cues.noDeathSave(at(1), { ...down, hp: 3 }), /only rolled at 0/);
});

test("a hero in the dark is told so, with a torch to light", () => {
  const Draw = require("../client/darkness-draw.js"), box = (x1, x2) => [{ x: x1, y: 0 }, { x: x2, y: 0 }, { x: x2, y: 1 }, { x: x1, y: 1 }];
  const sight = { ambient: "dark", see: [{ los: box(0, 1), lit: [box(0, .4)] }] };
  assert.equal(Draw.shows(sight, .2, .5), true);
  assert.equal(Draw.shows(sight, .6, .5), false);
  assert.equal(Draw.shows({ ambient: "dark", see: [] }, .6, .5), false);
  assert.equal(Draw.shows({ ambient: "bright", see: [box(0, 1)] }, .6, .5), true);
  const p = playerPage(world());
  p.ctx.DarknessDraw = Draw;
  const token = p.ctx.state.tokens.find(t => t.sheetId === "hb"), draw = lights => { Object.assign(p.ctx.state, { sight: { ...sight, map: token.map }, carriedLights: lights }); p.run("renderMyHero")(); return p.box.innerHTML; };
  Object.assign(token, { x: .6, y: .5 });
  const dark = /too dark for Hero B to see/;
  assert.match(draw({}), dark);
  assert.doesNotMatch(draw({ hb: "candle" }), dark, "it carries a light");
  p.click({ a: "torch" });
  assert.deepEqual(p.sent.filter(a => a.type === "carryLight"), [{ type: "carryLight", id: "hb", source: "torch" }]);
  token.x = .2;
  assert.doesNotMatch(draw({}), dark, "it stands in the light");
});
