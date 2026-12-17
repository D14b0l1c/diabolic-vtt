// Run from repository root: node --test app/tests/fight-guide.test.js
// The DM's "Run this encounter" steps (client/lair-combat-guide.js) in a campaign whose creatures are linked to no lair group
// (client/fight-guide.js): before a fight, at its start, turn by turn and after it, put together from the monsters on the map
// and the campaign's events. The page's script runs here on stand-in elements; the shipped Winter Wonderland pack and the
// Starter Campaign are read as the server reads them. A campaign played by lairs keeps its own checklist.
"use strict";
const test = require("node:test"), assert = require("node:assert/strict"), fs = require("node:fs"), path = require("node:path"), vm = require("node:vm");
const FightGuide = require("../client/fight-guide.js"), Expedition = require("../client/expedition.js"), CampaignFeatures = require("../client/campaign-features.js");
const AreaEvents = require("../engine/area-events.js");
const app = path.join(__dirname, ".."), repo = path.join(app, ".."), read = f => fs.readFileSync(path.join(app, f), "utf8"), json = f => JSON.parse(fs.readFileSync(f, "utf8"));
const plain = v => JSON.parse(JSON.stringify(v));
const OFF = { dynamicLighting: true, splitParty: true, interactiveDoors: true, campaignClock: false, devilsDie: false, tricksOrTreats: false, essence: false, finalProgression: false };

// a small made-up campaign: an area "Old Mill" of two maps, one of its fights in a named room
const EVENTS = AreaEvents.normalize({ version: 1, areas: [{ id: "old-mill", title: "Old Mill", events: [
  { id: "the-door", title: "The Door" },
  { id: "rats", title: "Rats in the Cellar", trigger: "Somebody opens the cellar.", reward: "The miller's key.", record: "Who was bitten.", notes: ["Mill.md"],
    encounters: [{ name: "The Nest", room: "Cellar", groups: { "3 heroes": [{ creature: "Giant Rat", count: 2 }], "4–5 heroes": [{ creature: "Giant Rat", count: 3 }] } }] },
  { id: "ghost", title: "The Miller & Son", trigger: "Midnight.", encounters: [{ name: "The Miller", groups: { "3 heroes": [{ creature: "Ghost, the Miller", count: 1 }] } }] },
  { id: "dawn", title: "Dawn over the Mill" }] }] });
const CATALOG = { features: OFF, areaEvents: EVENTS, monsters: [{ name: "Giant Rat", note: "/content/Monsters/Rat.md", lair: null }, { name: "Ghost, the Miller", tokenName: "Pale Man", note: null, lair: null }, { name: "Shade", note: null, lair: null }],
  maps: [{ url: "/mill", name: "01 Old Mill", note: "/mill.md" }, { url: "/cellar", name: "02 Cellar", note: "/cellar.md" }, { url: "/road", name: "03 Road", note: null }, { url: "/world", name: "Old Mill - Overview", navigation: true, note: null }] };
const hero = (id, room, hp = 10) => ({ id, name: "Hero " + id, room, hp, hpMax: 10 });
const foe = (map, name, extra) => ({ id: name + Math.random(), map, name, kind: "monster", hp: 5, ...extra });
const game = extra => ({ map: "/mill", sheets: [], tokens: [], init: {}, fought: {}, campaign: { round: 0, essences: [] }, areaEvents: { status: {} }, ...extra });

// the DM's page with the guide: every element the script asks for is a stand-in that remembers what was put in it
function page(state, catalog, at) {
  const els = {}, sent = [], calls = [];
  const el = sel => ({ sel, hidden: false, checked: false, disabled: false, textContent: "", innerHTML: "", style: {}, handlers: {}, addEventListener(t, f) { this.handlers[t] = f; }, scrollIntoView() { calls.push("scroll " + sel); }, parentElement: { scrollIntoView() { calls.push("scroll to the parent of " + sel); } } });
  const $ = sel => els[sel] || (els[sel] = el(sel)), store = {};
  const ctx = vm.createContext({ $, state, catalog, at, Expedition, FightGuide, CampaignFeatures, isDM: () => true, viewMap: () => ctx.at, confirm: text => { calls.push(text); return true; },
    esc: s => String(s ?? "").replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;"),
    sessionStorage: { getItem: k => store[k] ?? null, setItem(k, v) { store[k] = v; } }, jumpTo: url => calls.push("jump " + url), showTab: t => calls.push("tab " + t), phone: () => false, drawer() {},
    send: a => { sent.push(plain(a)); return Promise.resolve({ ok: true }); }, endCombatAction: map => ({ type: "initEnd", map }), AreaEventsPanel: { open: id => calls.push("event " + id) }, UiNav: { openScene: id => calls.push("scene " + id) } });
  vm.runInContext(read("client/lair-combat-guide.js"), ctx);
  const draw = () => vm.runInContext("renderLairCombatGuide()", ctx);
  return { $, ctx, sent, calls, draw, store, tick() { for (const id of ["#lcSurprise", "#lcPosition", "#lcReady"]) { $(id).checked = true; $(id).onchange(); } },
    press: (box, dataset) => (box === "#afterFight" ? $(box).handlers.click : $(box).onclick)({ target: { dataset } }) };
}

test("which steps a room has: lairs and a clock keep the lair checklist, every other campaign gets the room's own", () => {
  const lair = { maps: [{ url: "/hall", name: "Hall", note: "h" }, { url: "/lair", name: "Lair", note: "l" }], monsters: [{ name: "X", lair: "l" }] }, st = game({ tokens: [foe("/hall", "X")] });
  assert.deepEqual(["/hall", "/lair"].map(u => FightGuide.mode(lair, st, u)), ["lair", "lair"], "no campaign.json and lairs: nothing changes, in any room");
  const on = { ...lair, features: { ...OFF, campaignClock: true, essence: true } };
  assert.deepEqual(["/hall", "/lair"].map(u => FightGuide.mode(on, st, u)), ["room", "lair"], "with switches, a fight outside the lairs is guided too");
  assert.equal(FightGuide.mode(on, game(), "/hall"), "lair", "and an empty hall sums the lairs up");
  assert.equal(FightGuide.mode({ ...lair, features: OFF }, st, "/lair"), "room", "no clock: no next round to strike");
  assert.equal(FightGuide.mode({ maps: lair.maps, monsters: [{ name: "X" }] }, st, "/lair"), "room", "no campaign.json and no lairs");
});

test("the fights of a room: the named room, the creatures on the map, then the rest of the area", () => {
  const at = (url, tokens = [], sheets = []) => { const r = FightGuide.room(CATALOG, game({ tokens, sheets }), url); return [r.setup, r.here.map(e => e.id), r.area.map(e => e.id), r.next.map(e => e.id)]; };
  assert.deepEqual(at("/cellar"), [true, ["rats"], ["ghost"], ["ghost", "dawn"]], "the event names this room");
  assert.deepEqual(at("/mill"), [true, [], ["ghost"], []], "the cellar's fight is not the mill's");
  assert.deepEqual(at("/mill", [foe("/mill", "Pale Man", { hidden: true })]), [true, ["ghost"], [], ["dawn"]], "a token under its other name");
  assert.deepEqual(at("/road"), [false, [], [], []], "an empty road has no steps");
  assert.deepEqual(at("/road", [foe("/road", "Pale Man")]), [true, ["ghost"], [], ["dawn"]], "a creature met elsewhere brings its event along");
  assert.deepEqual(at("/road", [foe("/road", "Shade")]), [true, [], [], []], "monsters without an event are enough for the steps");
  assert.deepEqual(at("/world"), [false, [], [], []], "nothing is fought on an overview");
  assert.deepEqual([["3 heroes", 3], ["3–4 heroes", 4], ["3-4 heroes", 5], ["Combined", 3], ["5 heroes", 0]].map(([s, n]) => FightGuide.sizeFits(s, n)), [true, true, false, false, false]);
  // a hero without a room of its own is in the game's current room
  const r = FightGuide.room(CATALOG, game({ map: "/cellar", sheets: [1, 2, 3, 4].map(i => hero("h" + i, null)), tokens: [foe("/cellar", "Giant Rat")] }), "/cellar");
  assert.deepEqual([r.heroes, r.here[0].encounters[0].sizes.map(z => z.fits)], [4, [false, true]]);
});

test("a whole fight on the DM's page: before, start, each turn's text, the end and after, with no word of a switched-off part", () => {
  const state = game({ sheets: [hero("a", "/cellar"), hero("b", "/cellar", 4), hero("c", "/cellar")], tokens: [{ id: "ta", map: "/cellar", sheetId: "a", kind: "player" }, foe("/cellar", "Giant Rat"), foe("/cellar", "Giant Rat", { hidden: true })] });
  const p = page(state, CATALOG, "/cellar"), words = [], see = () => { p.draw(); words.push(Object.entries({ plan: p.$("#lcPlan"), fight: p.$("#lcFight"), after: p.$("#afterFight") }).map(([, e]) => e.innerHTML).join(" "), ...["#lcTime", "#lcWhy", "#lcCurrent", "#dmStart", "#lairGroupContext"].map(s => p.$(s).textContent)); };
  see();
  assert.deepEqual([p.$("#lairCombatGuide").hidden, p.$("#lcSetup").hidden, p.$("#lcBattle").hidden, p.$("#lcStart").disabled], [false, false, true, true]);
  const plan = p.$("#lcPlan").innerHTML;
  assert.match(plan, /data-note="\/content\/Monsters\/Rat\.md">Giant Rat<\/a> × 2 <small>\(1 hidden\)<\/small>/);
  assert.match(plan, /It starts when:<\/b> Somebody opens the cellar\./);
  assert.match(plan, /<b>The Nest:<\/b> <b>3 heroes: 2 Giant Rat \(your party\)<\/b> · 4–5 heroes: 3 Giant Rat/);
  assert.match(plan, /The Miller &amp; Son/, "a title is words, never markup");
  assert.equal(p.$("#lairGroupCreate").hidden, true, "no lair to send a group into");
  assert.match(p.$("#dmStart").textContent, /follow 'Run this encounter'/);
  p.press("#lcPlan", { fgEvent: "rats" }); assert.equal(p.calls.at(-1), "event rats");
  p.tick(); assert.equal(p.$("#lcStart").disabled, false);
  p.$("#lcAsk").onclick(); p.$("#lcStart").onclick();
  assert.deepEqual(p.sent, [{ type: "initAsk", map: "/cellar" }, { type: "initRoll", map: "/cellar" }]);

  // the turn text: who is waited for, then round, place in the order and name, turn after turn and into the next round
  state.fought = { "/cellar": true };
  state.init["/cellar"] = { round: 1, turn: 0, waiting: true, order: [{ name: "Giant Rat" }, { name: "Hero a", pending: true }, { name: "Hero b", pending: true }] };
  see();
  assert.match(p.$("#lcCurrent").textContent, /^Waiting for initiative rolls: Hero a, Hero b\. Each player taps Roll initiative;/);
  assert.deepEqual([p.$("#lcNext").hidden, p.$("#lcSetup").hidden, p.$("#lcBattle").hidden], [true, true, false]);
  state.init["/cellar"] = { round: 1, turn: 0, order: [{ name: "Hero a" }, { name: "Giant Rat" }, { name: "Hero b" }] };
  const turns = [[1, 0], [1, 1], [1, 2], [2, 0]].map(([round, turn]) => { Object.assign(state.init["/cellar"], { round, turn }); see(); return p.$("#lcCurrent").textContent; });
  assert.deepEqual(turns, ["Round 1 · Turn 1/3 · Hero a", "Round 1 · Turn 2/3 · Giant Rat", "Round 1 · Turn 3/3 · Hero b", "Round 2 · Turn 1/3 · Hero a"]);
  assert.deepEqual([p.$("#lcNext").hidden, p.$("#lcTime").textContent], [false, "Completed rounds: 1 · Approximate elapsed combat time: 6 seconds."]);
  assert.match(p.$("#lcFight").innerHTML, /data-fg-event="rats">Open this event: Rats in the Cellar<.*Next in this area's events:.*data-fg-event="dawn"/s);

  // over: the defeated are off the map, and the checklist still knows which fight it was
  state.tokens = state.tokens.filter(t => t.kind !== "monster"); delete state.init["/cellar"]; see();
  let after = p.$("#afterFight").innerHTML;
  assert.equal(p.$("#lcSetup").hidden, true);
  assert.match(after, /✓ done<\/span> <b>1\. End the fight/);
  assert.match(after, /○ to do<\/span> <b>2\. Look after the heroes<\/b><br><small>Hero b \(4\/10\)\./);
  assert.match(after, /3\. The reward and what to write down.*Reward:<\/b> The miller's key\..*Write down:<\/b> Who was bitten\..*data-fg-done="rats"/s);
  assert.match(after, /4\. What comes next.*data-fg-event="ghost".*data-af="map"/s);
  p.press("#afterFight", { fgDone: "rats" }); assert.deepEqual(p.sent.at(-1), { type: "areaEvent", event: "rats", status: "resolved" });
  for (const [data, call] of [[{ af: "heal" }, "scene encounterHPBox"], [{ af: "map" }, "tab map"], [{ fg: "note" }, "scroll to the parent of #roomNotes"]]) { p.press("#afterFight", data); assert.equal(p.calls.at(-1), call); }
  assert.equal(p.$("#encounterHPTarget").value, "sheet:b", "the hurt hero is chosen, not the first of the list");
  state.areaEvents.status.rats = "resolved"; state.sheets[1].hp = 10; see();
  after = p.$("#afterFight").innerHTML;
  assert.equal((after.match(/✓ done/g) || []).length, 3);

  // a monster left standing: its next fight is prepared when the DM asks for it
  state.tokens.push(foe("/cellar", "Giant Rat")); see();
  assert.equal(p.$("#lcSetup").hidden, true);
  p.press("#afterFight", { fg: "again" }); assert.equal(p.$("#lcSetup").hidden, false);
  // the heroes have gone on: the room is clear
  state.tokens = []; for (const s of state.sheets) s.room = "/road"; see();
  assert.deepEqual([p.$("#lairCombatGuide").hidden, p.$("#lcPlan").innerHTML], [true, ""]);

  const all = words.join(" ");
  assert.doesNotMatch(all, /essence|candy|trick|treat|devil|clock|expedition|toll|lair (?!groups)/i);
  // nothing the server refuses with those parts off: no die, group, lair, trust or Essence action
  assert.deepEqual([...new Set(p.sent.map(a => a.type))].sort(), ["areaEvent", "initAsk", "initRoll"]);
});

test("ending the fight from the checklist asks without a word of the clock, and tells two fights in one room apart", () => {
  const state = game({ map: "/mill", sheets: [hero("a", "/mill")], tokens: [foe("/mill", "Pale Man")], fought: { "/mill": true }, init: { "/mill": { encounter: 1, round: 1, turn: 0, order: [{ name: "Hero a" }] } } });
  const p = page(state, CATALOG, "/mill"); p.draw();
  p.press("#afterFight", { af: "end" });
  assert.equal(p.calls.find(c => /^End the fight/.test(c)), "End the fight in this room? Rewards remain separate.");
  assert.deepEqual(p.sent, [{ type: "initEnd", map: "/mill" }]);
  assert.deepEqual(JSON.parse(p.store["dvtt-last-fights"])["/mill"].events, ["ghost"]);
  state.tokens = [foe("/mill", "Shade")]; state.init["/mill"].encounter = 2; p.draw();
  assert.deepEqual(JSON.parse(p.store["dvtt-last-fights"])["/mill"].events, [], "the next fight starts its own record");
});

test("a lair campaign that switches Essences off has the lair checklist without the Essence step", () => {
  const lair = { features: { ...OFF, campaignClock: true }, maps: [{ url: "/hall", name: "Hall", note: "h" }, { url: "/lair", name: "Lair", note: "l" }], monsters: [{ name: "X", lair: "l", essence: "Essence of X" }] };
  const state = game({ map: "/hall", sheets: [hero("a", "/lair")], fought: { "/lair": true } }), p = page(state, lair, "/lair");
  p.draw();
  const html = p.$("#afterFight").innerHTML;
  assert.match(html, /1\. End the fight.*2\. Send the group back to Hall.*3\. All groups back: next round/s);
  assert.doesNotMatch(html, /essence/i);
});

test("a lair fight cannot be started before its monsters are on the map", () => {
  const lair = { maps: [{ url: "/hall", name: "Hall", note: "h" }, { url: "/lair", name: "Lair", note: "l" }], monsters: [{ name: "X", lair: "l" }] };
  const state = game({ map: "/hall", sheets: [hero("a", "/lair")], tokens: [{ id: "ta", map: "/lair", sheetId: "a", kind: "player" }] }), p = page(state, lair, "/lair");
  p.draw(); p.tick();
  assert.equal(p.$("#lcStart").disabled && p.$("#lcAsk").disabled, true); assert.match(p.$("#lcWhy").textContent, /no monster is on this map yet\. Press Build the encounter/);
  state.tokens.push(foe("/lair", "X", { hidden: true })); p.draw();
  assert.deepEqual([p.$("#lcStart").disabled, p.$("#lcAsk").disabled, p.$("#lcWhy").textContent], [false, false, ""]);
});

// a shipped pack's catalog, as far as the steps use it
function packCatalog(root) {
  const maps = fs.readdirSync(path.join(root, "Lairs", "images")).filter(f => / map\./.test(f)).map(f => ({ name: f.replace(/ map\.\w+$/, ""), url: "/content/" + encodeURI("Lairs/images/" + f), note: "/content/Lairs/" + f })), manifest = json(path.join(root, "campaign.json"));
  for (const m of maps) if ((manifest.navigationMaps || []).includes(m.name)) m.navigation = true;
  const dir = path.join(root, "content", "monster-profiles"), monsters = fs.readdirSync(dir).map(f => json(path.join(dir, f))).map(p => ({ name: p.name, tokenName: (p.tokenNames || [])[0], note: null, lair: null }));
  return { maps, monsters, features: manifest.features, areaEvents: AreaEvents.load(root) };
}
test("Winter Wonderland: every map with a starting monster has the steps, and its bosses bring their own event", () => {
  const root = path.join(repo, "campaigns", "winter-wonderland"), cat = packCatalog(root), start = json(path.join(root, "content", "game-start.json"));
  const at = n => { const m = cat.maps.find(x => x.name.startsWith(n)); return FightGuide.room(cat, game({ map: m.url, tokens: start.tokens, sheets: [1, 2, 3, 4].map(i => hero("h" + i, m.url)) }), m.url); };
  const withFoes = cat.maps.filter(m => start.tokens.some(t => t.map === m.url && (t.kind === "monster" || t.kind === "villain")));
  assert.ok(withFoes.length >= 25);
  for (const m of withFoes) { const st = game({ tokens: start.tokens }); assert.equal(FightGuide.mode(cat, st, m.url), "room"); assert.equal(FightGuide.room(cat, st, m.url).setup, true, m.name); }
  const titles = n => at(n).here.map(e => e.title);
  assert.deepEqual(["00", "04", "10", "12", "18"].map(titles), [["The Forsaken Claus"], ["The Guardians of Forgotten Knowledge"], ["Astravex, the Hope Eater"], ["Ignarok, the Black Hearth"], ["Severance of the Primordial Ward Network"]]);
  assert.deepEqual(at("04").here[0].encounters.map(x => x.name), ["The Broken Celestial Oath"], "only this room's fight of the event");
  assert.ok(at("00").next.some(e => e.title === "The Fate of Saint Nicholas"), "the endings are one click from the last fight's steps");
});
test("the Starter Campaign's goblin is guided too", () => {
  const root = path.join(repo, "VTT Engine", "Starter Campaign"), cat = packCatalog(root), url = cat.maps[0].url;
  const r = FightGuide.room(cat, game({ map: url, sheets: [hero("a", url)], tokens: [foe(url, "Goblin Scout")] }), url);
  assert.deepEqual([FightGuide.mode(cat, game(), url), r.setup, r.foes[0].creature], ["room", true, "Goblin Scout"]);
});
test("the page loads the guide's parts in order and has their places", () => {
  const html = read("client/index.html");
  assert.ok(html.indexOf('src="area-events-panel.js"') < html.indexOf('src="fight-guide.js"') && html.indexOf('src="fight-guide.js"') < html.indexOf('src="lair-combat-guide.js"'));
  for (const id of ["lcPlan", "lcFight"]) assert.ok(html.includes(`<div id="${id}" hidden></div>`));
  for (const f of ["client/fight-guide.js", "client/lair-combat-guide.js"]) assert.doesNotMatch(read(f), /winter|halloween|santa|umbraeth/i);
});
