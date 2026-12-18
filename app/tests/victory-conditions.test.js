// Run from repository root: node --test app/tests/victory-conditions.test.js
// What counts as winning a fight that does not end with every monster down: an event's "victory" (content/area-events.json)
// and a lair note's front matter "victory". The DM's "Run this encounter" shows it while the fight runs and in step 1 of
// "After the fight"; the Events panel shows it with the event; the Creator writes it. A player is sent none of it.
"use strict";
const test = require("node:test"), assert = require("node:assert/strict"), fs = require("node:fs"), path = require("node:path"), vm = require("node:vm"), os = require("node:os");
const FightGuide = require("../client/fight-guide.js"), Expedition = require("../client/expedition.js"), CampaignFeatures = require("../client/campaign-features.js");
const AreaEvents = require("../engine/area-events.js");
const app = path.join(__dirname, ".."), read = f => fs.readFileSync(path.join(app, f), "utf8");
const plain = v => JSON.parse(JSON.stringify(v));
const OFF = { dynamicLighting: true, splitParty: true, interactiveDoors: true, campaignClock: false, devilsDie: false, tricksOrTreats: false, essence: false, finalProgression: false };

const EVENTS = AreaEvents.normalize({ version: 1, areas: [{ id: "old-mill", title: "Old Mill", events: [
  { id: "rats", title: "Rats in the Cellar", victory: "The rats are down, or the last one <flees> down the drain.", reward: "The miller's key.",
    encounters: [{ name: "The Nest", room: "Cellar", groups: { "3 heroes": [{ creature: "Giant Rat", count: 2 }] } }] },
  { id: "ghost", title: "The Miller", encounters: [{ name: "The Miller", groups: { "3 heroes": [{ creature: "Ghost", count: 1 }] } }] }] }] });
const CATALOG = { features: OFF, areaEvents: EVENTS, monsters: [{ name: "Giant Rat", note: null, lair: null }, { name: "Ghost", note: null, lair: null }],
  maps: [{ url: "/cellar", name: "02 Cellar", note: "/cellar.md" }] };
const hero = (id, room, hp = 10) => ({ id, name: "Hero " + id, room, hp, hpMax: 10 });
const foe = (map, name, extra) => ({ id: name + Math.random(), map, name, kind: "monster", hp: 5, ...extra });
const game = extra => ({ map: "/cellar", sheets: [], tokens: [], init: {}, fought: {}, campaign: { round: 0, essences: [] }, areaEvents: { status: {} }, ...extra });

function page(state, catalog, at) {
  const els = {}, sent = [];
  const el = sel => ({ sel, hidden: false, checked: false, disabled: false, textContent: "", innerHTML: "", style: {}, handlers: {}, addEventListener(t, f) { this.handlers[t] = f; }, scrollIntoView() {}, parentElement: { scrollIntoView() {} } });
  const $ = sel => els[sel] || (els[sel] = el(sel)), store = {};
  const ctx = vm.createContext({ $, state, catalog, at, Expedition, FightGuide, CampaignFeatures, isDM: () => true, viewMap: () => ctx.at, confirm: () => true,
    esc: s => String(s ?? "").replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;"),
    sessionStorage: { getItem: k => store[k] ?? null, setItem(k, v) { store[k] = v; } }, jumpTo() {}, showTab() {}, phone: () => false, drawer() {},
    send: a => { sent.push(plain(a)); return Promise.resolve({ ok: true }); }, endCombatAction: map => ({ type: "initEnd", map }), AreaEventsPanel: { open() {} }, UiNav: { openScene() {} } });
  vm.runInContext(read("client/lair-combat-guide.js"), ctx);
  return { $, draw: () => vm.runInContext("renderLairCombatGuide()", ctx) };
}

test("an event's victory is read, capped and kept as words", () => {
  const ev = EVENTS.areas[0].events[0];
  assert.equal(ev.victory, "The rats are down, or the last one <flees> down the drain.");
  const warnings = [], long = AreaEvents.normalize({ version: 1, areas: [{ id: "a", title: "A", events: [{ id: "e", title: "E", victory: "x".repeat(2001) }] }] }, m => warnings.push(m));
  assert.equal(long.areas[0].events[0].victory, undefined);
  assert.match(warnings[0], /its victory is not a text of at most 2000 characters/);
  assert.equal(FightGuide.room(CATALOG, game({ tokens: [foe("/cellar", "Giant Rat")] }), "/cellar").here[0].victory, ev.victory);
});

test("a room's fight: 'Won when' while it runs and in step 1 after it, one line per event that has one", () => {
  const state = game({ sheets: [hero("a", "/cellar")], tokens: [foe("/cellar", "Giant Rat")], fought: { "/cellar": true },
    init: { "/cellar": { round: 1, turn: 0, order: [{ name: "Hero a" }, { name: "Giant Rat" }] } } });
  const p = page(state, CATALOG, "/cellar"); p.draw();
  assert.match(p.$("#lcFight").innerHTML, /<b>Won when:<\/b> The rats are down, or the last one &lt;flees&gt; down the drain\./);
  state.tokens = []; delete state.init["/cellar"]; p.draw();
  const after = p.$("#afterFight").innerHTML;
  assert.match(after, /<b>1\. End the fight<\/b><br><p class="lc-line af-won"><b>Won when:<\/b> The rats are down/);
  // two events fought together: each one's condition under its title; one without a condition says nothing
  state.tokens = [foe("/cellar", "Giant Rat"), foe("/cellar", "Ghost")]; state.init["/cellar"] = { encounter: 2, round: 1, turn: 0, order: [{ name: "Hero a" }] }; p.draw();
  const html = p.$("#lcFight").innerHTML;
  assert.match(html, /<b>Rats in the Cellar, won when:<\/b>/);
  assert.doesNotMatch(html, /The Miller, won when/);
});

test("a lair's victory from its note: while the fight runs and in step 1 of the lair checklist", () => {
  const lair = { features: { ...OFF, campaignClock: true }, maps: [{ url: "/hall", name: "Hall", note: "h" }, { url: "/lair", name: "Lair", note: "l" }],
    monsters: [{ name: "X", lair: "l", victory: "Every X is at 0 hit points; one that is turned still counts." }] };
  const state = game({ map: "/hall", sheets: [hero("a", "/lair")], fought: { "/lair": true }, tokens: [foe("/lair", "X")],
    init: { "/lair": { round: 1, turn: 0, order: [{ name: "Hero a" }, { name: "X" }] } } });
  const p = page(state, lair, "/lair"); p.draw();
  assert.match(p.$("#lcFight").innerHTML, /<b>Won when:<\/b> Every X is at 0 hit points; one that is turned still counts\./);
  assert.equal(p.$("#lcFight").hidden, false);
  delete state.init["/lair"]; p.draw();
  assert.match(p.$("#afterFight").innerHTML, /<b>1\. End the fight<\/b><br><p class="lc-line af-won"><b>Won when:<\/b> Every X/);
  assert.equal(p.$("#lcFight").innerHTML, "", "the running-fight line goes with the fight");
  assert.equal(Expedition.afterFight(state, lair, "/lair").here.victory, lair.monsters[0].victory);
  // a lair without one: no line
  delete lair.monsters[0].victory; p.draw();
  assert.doesNotMatch(p.$("#afterFight").innerHTML, /Won when/);
});

test("the server reads a lair note's front matter victory for the DM's catalog only", () => {
  const src = read("server.js"), start = src.indexOf("function lairVictory("), end = src.indexOf("\n}\n", start) + 3;
  const lairVictory = vm.runInNewContext("(" + src.slice(start, end).trim() + ")", {});
  assert.equal(lairVictory('---\ntype: "lair"\nvictory: "Every Banshee is \\"cleared\\": at 0 hit points."\n---\n# Lair'), 'Every Banshee is "cleared": at 0 hit points.');
  assert.equal(lairVictory('---\r\ntype: "lair"\r\nvictory: "Windows line ends."\r\n---\r\n'), "Windows line ends.");
  assert.equal(lairVictory('---\ntype: "lair"\n---\nvictory: "in the body, not the front matter"\n'), null);
  assert.equal(lairVictory(""), null);
  assert.equal(lairVictory('---\nvictory: "' + "x".repeat(2001) + '"\n---\n'), null);
  // a player's catalog has no monsters at all, so nothing of a lair's victory reaches a player
  assert.match(src, /monsters: \[\], tokens: \(rest\.tokens \|\| \[\]\)\.filter/);
});

test("the Events panel and the Creator know the field", () => {
  assert.match(read("client/area-events-panel.js"), /para\("Won when", e\.victory\)/);
  const Creator = require("../engine/campaign-creator.js");
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "victory-"));
  try {
    fs.mkdirSync(path.join(dir, "content"));
    Creator.putEvent(dir, { area: "Old Mill", title: "Rats", victory: "The last rat flees.", reward: "A key." });
    const listed = Creator.listEvents(dir)[0].events[0];
    assert.deepEqual([listed.victory, listed.reward], ["The last rat flees.", "A key."]);
    Creator.putEvent(dir, { area: "Old Mill", id: listed.id, title: "Rats", victory: "" });
    assert.equal(Creator.listEvents(dir)[0].events[0].victory, "");
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});
