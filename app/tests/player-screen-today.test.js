"use strict";
// A player's screen on a laptop and a phone, with no DM (checked in a real browser at about 1366 x 768): the map's squares
// and pins were too small to tap, the pop-up of a roll sat on the card being read, a fight's header took a third of the
// screen, "More choices" hid under "Done talking", a page loaded again went back to the join screen, two cards lay on
// each other, and the level-up screen opened in the middle of a fight. The pure parts are run; the rest is read in the source.
const test = require("node:test"), assert = require("node:assert/strict");
const fs = require("node:fs"), path = require("node:path");
const client = name => fs.readFileSync(path.join(__dirname, "../client", name), "utf8").replace(/\r/g, "");
const css = client("style.css"), app = client("app.js");
const line = (source, start) => { const at = source.indexOf(start); assert.ok(at >= 0, "the source has: " + start); return source.slice(at, source.indexOf("\n", at)); };
const rule = selector => { const at = css.indexOf(selector + " {"); assert.ok(at >= 0, "style.css has a rule for " + selector); return css.slice(at + selector.length + 2, css.indexOf("}", at)); };

test("a player's map square is 32 px or more on a laptop, 36 on a phone, and the DM keeps the whole map", () => {
  const leastSquare = new Function(line(app, "const leastSquare = ") + "\n return leastSquare;")();
  assert.equal(leastSquare(true, false), 36);
  assert.equal(leastSquare(true, true), 36);
  assert.equal(leastSquare(false, false), 32);
  assert.equal(leastSquare(false, true), 0);
  assert.match(app, /const least = leastSquare\(phone\(\), isDM\(\)\);\n  if \(least && img\.naturalWidth\)/);
});

test("a player's map pin and a thing to tap are 28 px on the screen at any zoom", () => {
  assert.match(rule("body:not(.dm) .map-pin"), /min-width: calc\(28px \* var\(--unzoom, 1\)\); min-height: calc\(28px \* var\(--unzoom, 1\)\)/);
  assert.match(rule("body:not(.dm) .thing-marker"), /min-width: calc\(28px \* var\(--unzoom, 1\)\); min-height: calc\(28px \* var\(--unzoom, 1\)\)/);
  assert.match(app, /setProperty\("--unzoom", String\(1 \/ \(view\.z \|\| 1\)\)\)/);
});

test("with no DM the pop-up sits low on a player's screen, and words an open card shows are not said again", () => {
  const low = rule("body.self-run:not(.dm) #toast");
  assert.match(low, /top: auto/); assert.match(low, /bottom: 96px/); assert.match(low, /position: fixed/);
  const player = client("player.js"), from = player.indexOf("const TOAST_CARDS"), to = player.indexOf("function toast(text, cls)");
  const cards = { "#npcCard": { hidden: false, textContent: "Eldrivar You find a silver bell. Done talking" }, "#tellCard": { hidden: true, textContent: "A hidden card says hello there" } };
  const make = (dm, selfRun) => new Function("$", "isDM", "state", player.slice(from, to) + " return toastInCard;")(id => cards[id] || null, () => dm, { selfRun });
  assert.equal(make(false, true)("You find a silver bell."), true);
  assert.equal(make(false, true)("hello there"), false, "a closed card says nothing");
  assert.equal(make(false, true)("It is your turn!"), false);
  assert.equal(make(true, true)("You find a silver bell."), false, "the DM's screen is as it was");
  assert.equal(make(false, false)("You find a silver bell."), false, "and so is a table with a DM");
  assert.equal(make(false, true)(""), false);
  assert.match(player.slice(to, to + 200), /if \(toastInCard\(text\)\) return;/);
});

test("a player's fight header is short: no Selected line, no room line, and initiative is asked once", () => {
  assert.match(rule("body:not(.dm) #selInfo"), /display: none/);
  assert.match(rule("html[data-init-visible] body:not(.dm) #whereNow"), /display: none/);
  assert.match(rule("body.asking-roll #turn .cue.ask:not(.other):has(button[data-roll]), body.asking-roll #fightBanner"), /display: none/);
  assert.match(client("fight.js"), /classList\.toggle\("asking-roll", !isDM\(\) && parts\.some\(p => p\.buttons\.some\(b => b\.does === "roll"\)\)\)/);
  const Fight = require("../client/fight");
  assert.ok(Fight.askParts({ fightAsk: { roll: { sheetId: "h1" } } }, false, "m")[0].buttons.some(b => b.does === "roll"));
});

test("More choices stays above Done talking in a talk card", () => {
  assert.match(css, /\n#npcCard \.npc-done \{ position: sticky; bottom: -14px; z-index: 1;/);
  assert.match(css, /\n#npcCard \.npc-page \{ position: sticky; bottom: 40px; z-index: 1; \}/); // 48 px of Done talking + 6 px apart - the card's 14 px of padding
});

test("a page loaded again goes back into the same running game only", () => {
  const rejoinNow = new Function(line(app, "const rejoinNow = ") + "\n return rejoinNow;")();
  const kept = { game: "g1", code: "ABC234", hero: "h1" };
  assert.equal(rejoinNow(kept, { id: "g1" }, false), true);
  assert.equal(rejoinNow(kept, { id: "g2" }, false), false, "another game is running");
  assert.equal(rejoinNow(kept, null, false), false);
  assert.equal(rejoinNow(kept, { id: "g1" }, true), false, "a sign-in table has its own way back");
  assert.equal(rejoinNow({ ...kept, hero: "" }, { id: "g1" }, false), false, "no hero chosen yet");
  assert.equal(rejoinNow({ ...kept, code: "" }, { id: "g1" }, false), false);
  assert.match(app, /function goHome\(\) \{ if \(window\.es\) window\.es\.close\(\); sessionStorage\.removeItem\("dvtt-in-game"\);/, "Leave forgets the game");
  assert.match(app, /me\.role !== "dm" && m\.game && m\.game\.id\) sessionStorage\.setItem\("dvtt-in-game", m\.game\.id\)/);
});

test("Join a game comes first and marked while a game with a code is running", () => {
  const from = app.indexOf("  function order() {"), to = app.indexOf("\n  }", from) + 4;
  const button = name => ({ name, cls: new Set(name === "join" ? ["ghost"] : []), classList: { toggle(c, on) { on ? button.all[name].cls.add(c) : button.all[name].cls.delete(c); } } });
  const run = running => {
    const row = { kids: ["start", "join"], insertBefore(a, b) { this.kids = this.kids.filter(k => k !== a.name); this.kids.splice(this.kids.indexOf(b.name), 0, a.name); } };
    button.all = { start: button("start"), join: button("join") };
    for (const b of Object.values(button.all)) b.parentNode = row;
    new Function("$", "Dashboard", app.slice(from, to) + " order();")(id => button.all[id === "#playStart" ? "start" : "join"], { running: () => running });
    return { order: row.kids, ghost: Object.keys(button.all).filter(k => button.all[k].cls.has("ghost")) };
  };
  assert.deepEqual(run({ id: "g1", needsCode: true }), { order: ["join", "start"], ghost: ["start"] });
  assert.deepEqual(run({ id: "root", needsCode: false }), { order: ["start", "join"], ghost: ["join"] });
  assert.deepEqual(run(null), { order: ["start", "join"], ghost: ["join"] });
});

test("a way out's card closes What to do next", () => {
  const interact = client("interact.js"), given = client("given.js");
  assert.match(given, /function closeNext\(\) \{ nextOpen = false; const el = \$\("#nextCard"\); if \(el\) el\.hidden = true; \}/);
  assert.match(given, /openNext, closeNext \};/);
  assert.equal((interact.match(/\n    onlyCard\(\);\n    el\.hidden = false;/g) || []).length, 2, "the exit card and the card of something left behind");
});

test("the level-up screen waits for the fight on the hero's map to end", () => {
  const View = require("../client/level-up.js");
  const state = { tokens: [{ sheetId: "h1", map: "a" }, { sheetId: "h2", map: "b" }], init: { a: { order: [] } } };
  assert.equal(View.inFight(state, "h1"), true);
  assert.equal(View.inFight(state, "h2"), false, "a fight on another map does not hold it");
  assert.equal(View.inFight({ tokens: state.tokens, init: {} }, "h1"), false);
  assert.equal(View.inFight({}, "h1"), false);
  const source = client("level-up.js");
  assert.ok(source.indexOf("inFight(state, sheet.id)) return;") < source.indexOf("told.add(key); open(sheet.id);"), "held before it counts as said");
});

test("the room's card shows its words whole and marks the first named roll; a long list of places fits a short screen", () => {
  assert.doesNotMatch(css, /#fightAsk\.soft section > p \{ max-height/);
  assert.match(rule("#fightAsk.soft .fc-list > .fc-do.fc-pick:first-child"), /background: var\(--accent\)/);
  const at = css.indexOf("@media (max-height: 800px) {"), block = css.slice(at, css.indexOf("\n}", at));
  assert.ok(at >= 0);
  assert.match(block, /#fightAsk\.for-player:not\(\.soft\) \{ top: 8px; max-height: calc\(100vh - 100px\)/);
  assert.match(block, /button:last-child:not\(:first-child\) \{ position: sticky/);
});
