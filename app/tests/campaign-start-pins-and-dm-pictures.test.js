// Run from repository root: node --test app/tests/campaign-start-pins-and-dm-pictures.test.js
// Two things a campaign pack can bring for its opening (docs/dm-dashboard.md, docs/security-model.md):
// - content/game-start.json "pins": notes pinned on its maps in a new game. A shown one reaches a player whose hero is in that
//   room; a hidden one is the DM's until the DM shows it; a hero in another room has neither on its map (a shown note of a
//   room its hero has visited is in its Journal, as for every pin).
// - content/dm-only-pictures.json: pictures kept for the DM, refused to a player's request by address until a token the
//   players are shown wears one.
// And the parts of the screens a campaign's switches turn off: the player's clock, Essences and clues, the wait for the
// Devil's Die, the DM's clue list and the wording that names them.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const Authz = require("../engine/authorization.js");
const Features = require("../client/campaign-features.js");
const Expedition = require("../client/expedition.js");
const { FEATURES } = require("../engine/campaign-manifest.js");
const { apiFixture, until } = require("./api-test-kit.js");

const read = f => fs.readFileSync(path.join(__dirname, "..", f), "utf8").replace(/\r/g, "");
const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAFgwJ/l7sRKQAAAABJRU5ErkJggg==", "base64");
const json = async r => { const text = await r.text(); try { return JSON.parse(text); } catch { return text; } };
const winterSwitches = Object.fromEntries(FEATURES.map(k => [k, !["campaignClock", "devilsDie", "tricksOrTreats", "essence", "finalProgression"].includes(k)]));

// ---------- the DM-only picture list (engine/authorization.js) ----------
test("dmOnlyPictures reads files and folders; anything else gives an empty list", () => {
  assert.deepEqual(Authz.dmOnlyPictures({ version: 1, paths: ["Artwork/Scenes/The End.png", "Artwork/Monsters/", "", 7, "../up.png"] }),
    ["artwork/scenes/the end.png", "artwork/monsters/"]);
  for (const bad of [null, [], "x", { version: 2, paths: ["a.png"] }, { version: 1 }, { version: 1, paths: "a.png" }])
    assert.deepEqual(Authz.dmOnlyPictures(bad), []);
});

test("a listed picture is the DM's until a shown token wears it; pictures not listed stay everybody's", () => {
  const dmOnly = Authz.dmOnlyPictures({ version: 1, paths: ["Artwork/Scenes/The End.png", "Artwork/Monsters/"] });
  const end = "/content/Artwork/Scenes/The%20End.png", beast = "/content/Artwork/Monsters/Beast.webp", open = "/content/Artwork/Scenes/Arrival.png";
  assert.equal(Authz.contentNeed(end), "player", "without a list nothing changes");
  assert.equal(Authz.contentNeed(end, { dmOnly }), "dm");
  assert.equal(Authz.contentNeed("/content/artwork/SCENES/the%20end.PNG", { dmOnly }), "dm", "however the address is spelled");
  assert.equal(Authz.contentNeed(beast, { dmOnly }), "dm", "a folder keeps everything in it");
  assert.equal(Authz.contentNeed(open, { dmOnly }), "player");
  assert.equal(Authz.contentNeed(beast, { dmOnly, shown: new Set(["artwork/monsters/beast.webp"]) }), "player");
  assert.equal(Authz.contentNeed(end, { dmOnly, shown: new Set(["artwork/monsters/beast.webp"]) }), "dm");
  assert.deepEqual(Authz.contentAccess({ mode: "trusted", path: end, facts: { dmOnly } }), { ok: false, status: 404, code: "NOT_FOUND", message: "not found", need: "dm" });
});

// ---------- a started game of a pack that brings pins and a DM-only list ----------
const ROOM = "/content/" + encodeURI("Lairs/images/00 Start map.png"), OTHER = "/content/" + encodeURI("Lairs/images/01 Cellar map.png");
async function started(t) {
  const f = await apiFixture(t, { rooms: ["00 Start", "01 Cellar"] });
  const put = (rel, body) => { const file = path.join(f.content, ...rel.split("/")); fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, body); };
  for (const rel of ["Artwork/Scenes/The End.png", "Artwork/Scenes/Arrival.png", "Artwork/Monsters/Beast.png"]) put(rel, png);
  put("content/dm-only-pictures.json", JSON.stringify({ version: 1, paths: ["Artwork/Scenes/The End.png", "Artwork/Monsters/"] }));
  put("content/game-start.json", JSON.stringify({ version: 1,
    sheets: [{ id: "beast-1", role: "monster", name: "Beast", hp: 5, hpMax: 5, ac: 10, room: ROOM }],
    tokens: [{ map: ROOM, url: "/content/Artwork/Monsters/Beast.png", name: "Beast", kind: "monster", x: 0.2, y: 0.2, sheetId: "beast-1" }],
    pins: [
      { map: ROOM, x: 0.5, y: 0.5, title: "The opening", note: "You arrive.", shown: true },
      { map: ROOM, x: 0.4, y: 0.4, title: "The mission", note: "Five things to find.", shown: false },
      { map: ROOM, x: 0.3, y: 0.3, title: "No flag given", note: "Stays with the DM." },
      { map: ROOM, x: 4, y: 0.5, title: "Off the picture", note: "", shown: true },
      { map: "/content/Lairs/images/99%20Nowhere%20map.png", x: 0.5, y: 0.5, title: "No such map", note: "", shown: true }] }));
  const [c] = await json(await f.get("/api/library/campaigns"));
  const r = await f.post("/api/games", { campaign: c.ref, name: "Opening night" }, { "content-type": "application/json" });
  assert.equal(r.status, 201, await r.clone().text());
  const game = await r.json();
  const dm = await f.screen("dm", "Table DM", "&gamekey=" + encodeURIComponent(game.dmKey));
  const act = async (a, sc, role, expect = [200, 204]) => {
    const res = await f.post("/api/action", { who: sc.name, role, ...a }, { "content-type": "application/json", "x-connection": sc.id });
    assert.ok(expect.includes(res.status), a.type + ": " + res.status + " " + await res.text());
  };
  return { f, game, dm, act, player: name => f.screen("player", name, "&code=" + game.game.joinCode) };
}
const pinsOf = (sc, map) => ((sc.last("state") || sc.hello).state.pins || {})[map] || [];
const titles = list => list.map(p => p.title).sort();

test("the campaign starts over with the creatures it brings on its maps again, and the DM's own are gone", async t => {
  const g = await started(t), beast = st => st.tokens.filter(k => k.name === "Beast").map(k => [k.kind, k.hidden, k.map, k.x, k.sheetId]), now = () => (g.dm.last("state") || g.dm.hello).state;
  const fresh = beast(now()); assert.deepEqual(fresh, [["monster", true, ROOM, 0.2, "beast-1"]]);
  const reset = heroes => g.act({ type: "campaignReset", heroes }, g.dm, "dm");
  await g.act({ type: "add", map: ROOM, url: "/content/Artwork/Monsters/Beast.png", name: "Wolf", kind: "monster", x: 0.6, y: 0.6 }, g.dm, "dm");
  await until("the wolf is there", () => now().tokens.some(k => k.name === "Wolf"));
  for (const id of now().tokens.filter(k => k.name === "Beast").map(k => k.id)) await g.act({ type: "remove", id }, g.dm, "dm");
  await until("the beast is gone", () => !beast(now()).length);
  for (const heroes of ["keep", "delete"]) {
    await reset(heroes);
    await until("the beast is back after " + heroes, () => beast(now()).length === 1 && !now().tokens.some(k => k.name === "Wolf"));
    assert.deepEqual(beast(now()), fresh, heroes); assert.equal(now().sheets.find(s => s.id === "beast-1").room, ROOM);
  }
  // a creature whose sheet the DM deleted is not brought back
  await g.act({ type: "sheetDelete", id: "beast-1" }, g.dm, "dm"); await reset("keep");
  await until("no sheet, no token", () => !now().sheets.some(s => s.id === "beast-1") && !beast(now()).length);
});

test("a new game starts with the pack's pins: the DM has them all, a player in the room the shown one, a hero elsewhere none", async t => {
  const g = await started(t);
  assert.deepEqual(titles(pinsOf(g.dm, ROOM)), ["No flag given", "The mission", "The opening"], "the pin off the picture and the one on no map are left out");
  assert.deepEqual(pinsOf(g.dm, ROOM).map(p => [p.title, p.shown]).sort(), [["No flag given", false], ["The mission", false], ["The opening", true]]);
  assert.match(g.f.s.output, /game-start\.json: a pin was left out/);

  const near = await g.player("Near"), far = await g.player("Far");
  await g.act({ type: "sheet", sheet: { id: "hero-near", name: "Near Hero", owner: "Near", cls: "Fighter", level: 1, hp: 10, hpMax: 10, ac: 12, room: ROOM } }, near, "player");
  await g.act({ type: "sheet", sheet: { id: "hero-far", name: "Far Hero", owner: "Far", cls: "Fighter", level: 1, hp: 10, hpMax: 10, ac: 12, room: OTHER } }, far, "player");
  await g.act({ type: "playing", id: "hero-near", connection: near.id }, near, "player");
  await g.act({ type: "playing", id: "hero-far", connection: far.id }, far, "player");
  await g.act({ type: "room", id: "hero-far", url: OTHER }, g.dm, "dm");
  await until("the far hero is in the other room", () => ((g.dm.last("state") || {}).state?.sheets || []).some(s => s.id === "hero-far" && s.room === OTHER));
  await until("the near player has the opening", () => titles(pinsOf(near, ROOM)).join() === "The opening");
  assert.deepEqual(pinsOf(near, ROOM).map(p => p.note), ["You arrive."]);
  assert.ok(!JSON.stringify(near.last("state")).includes("Five things to find"), "the hidden briefing is not sent");
  // a hero in another room has no pin of this one on its map; the hidden briefing is nowhere in what it is sent
  await until("the far player's map has no pins", () => far.last("state") && far.last("state").state.pins === undefined);
  assert.ok(!JSON.stringify(far.last("state")).includes("Five things to find"));

  // the DM shows the briefing: the player in the room has it, the hero elsewhere still has nothing
  const mission = pinsOf(g.dm, ROOM).find(p => p.title === "The mission");
  await g.act({ type: "pinUpdate", map: ROOM, id: mission.id, changes: { shown: true } }, g.dm, "dm");
  await until("the near player has the mission", () => titles(pinsOf(near, ROOM)).join() === "The mission,The opening");
  assert.equal(far.last("state").state.pins, undefined, "not on the map of the room it is in");
});

test("a listed picture is refused to a player's request and served to the DM; shown on a token it is the players' too", async t => {
  const g = await started(t), ck = "?ck=" + g.dm.hello.you.contentKey;
  const end = "/content/Artwork/Scenes/The%20End.png", beast = "/content/Artwork/Monsters/Beast.png";
  const status = async p => { const r = await g.f.get(p); await r.arrayBuffer(); return r.status; };
  assert.equal(await status(end), 404, "a player's request, by the address typed");
  assert.equal(await status(end + ck), 200, "the DM");
  assert.equal(await status(beast), 404, "the hidden monster's picture");
  assert.equal(await status(beast + ck), 200);
  assert.equal(await status("/content/Artwork/Scenes/Arrival.png"), 200, "a picture not listed");
  assert.equal(await status(ROOM), 200, "the room's map");
  const tok = g.dm.hello.state.tokens.find(x => x.name === "Beast");
  assert.equal(tok.hidden, true);
  await g.act({ type: "update", id: tok.id, hidden: false }, g.dm, "dm");
  await until("the monster is shown", async () => await status(beast) === 200);
  assert.equal(await status(end), 404, "showing one picture shows no other");
});

// ---------- the screens with the campaign's switches off ----------
function node(tag) {
  const el = { tag, tagName: String(tag).toUpperCase(), hidden: false, children: [], dataset: {}, textContent: "", html: "", parts: {}, marked: [],
    set innerHTML(v) {
      el.html = String(v); el.parts = {}; el.marked = [];
      el.children = [...el.html.matchAll(/<(h3|div|ol)\b([^>]*)>/g)].map(m => { const c = node(m[1]); const f = /data-feature="(\w+)"/.exec(m[2]); if (f) { c.dataset.feature = f[1]; el.marked.push(c); } return c; });
    }, get innerHTML() { return el.html; },
    appendChild(c) { el.children.push(c); return c; },
    querySelector(q) { return el.parts[q] || (el.parts[q] = node(q)); },
    querySelectorAll(q) { assert.equal(q, "[data-feature]"); return el.marked; } };
  return el;
}
function playerBlock(catalog) {
  const box = node("section");
  const ctx = vm.createContext({ $: q => (q === "#playerCampaign" ? box : null), document: { createElement: node }, catalog, CampaignFeatures: Features,
    state: { sheets: [{ id: "h1", name: "Hero" }], campaign: { round: 3, essenceCount: 2, revealedClues: [{ n: 2, title: "Diary page" }], heroes: { h1: { candy: 0 } } } }, isDM: () => false, Expedition, renderAll() {} });
  vm.runInContext(read("client/player-campaign.js"), ctx);
  vm.runInContext("renderAll()", ctx);
  return box;
}

test("the player's Campaign block: every line without switches; no clock, Essences or clues with them off, and then no block", () => {
  const all = playerBlock({});
  assert.equal(all.hidden, false);
  assert.equal(all.children.at(-1).textContent, "Hero: 0 Treats eaten");
  assert.deepEqual(all.marked.map(m => [m.dataset.feature, m.hidden]), [["campaignClock", false], ["essence", false], ["essence", false], ["essence", false]]);
  const clockOnly = playerBlock({ features: { ...winterSwitches, campaignClock: true } });
  assert.equal(clockOnly.hidden, false);
  assert.deepEqual(clockOnly.marked.map(m => m.hidden), [false, true, true, true]);
  const winter = playerBlock({ features: winterSwitches });
  assert.ok(winter.marked.every(m => m.hidden));
  assert.ok(!winter.children.some(c => /Treats/.test(c.textContent)), "no candy count in a campaign without candy or Essences");
  assert.equal(winter.hidden, true, "nothing is left to show");
});

test("a hero's group line waits for the Devil's Die only in a campaign that has one", () => {
  const state = { sheets: [{ id: "h1", name: "Hero", owner: "Ann" }], teams: { h1: 1 }, campaign: { round: 1 } };
  assert.equal(Expedition.groupLine(state, "h1"), "Group 1 (on their own) · waiting for the Devil's Die");
  assert.equal(Expedition.groupLine(state, "h1", { die: true }), "Group 1 (on their own) · waiting for the Devil's Die");
  assert.equal(Expedition.groupLine(state, "h1", { die: false }), "Group 1 (on their own)");
  const player = read("client/player.js");
  assert.match(player, /Expedition\.groupLine\(state, s\.id, \{ die: featureOn\("devilsDie"\) \}\)/);
  assert.match(player, /featureOn\("campaignClock"\) \? `<b>\$\{esc\(Expedition\.roundLabel\(/);
});

test("the DM's wording follows the switches: the reset hint, the clue list, the first steps and the candy modifiers", () => {
  const story = read("client/story.js"), groups = read("client/lair-groups.js"), html = read("client/index.html");
  const ctx = vm.createContext({ catalog: {}, CampaignFeatures: Features });
  vm.runInContext(story.slice(story.indexOf("function resetHint()"), story.indexOf("}", story.indexOf(".join(\", \");")) + 1), ctx);
  const hint = cat => { ctx.catalog = cat; return vm.runInContext("resetHint()", ctx); };
  assert.equal(hint({}), "Puts the clock back to 7:00 PM and clears the Devil's Die, Essences, trust, clues, repeat visits, ticked story steps, fights, monsters and the chat.");
  assert.equal(hint({ features: winterSwitches }), "Clears repeat visits, ticked story steps, fights, monsters and the chat.");
  assert.match(story, /<details data-feature="essence" data-k="trk-clue"/);
  assert.match(story, /for \(const id of \["#lairGroups", "#monsterCombat"\]\) CampaignFeatures\.apply\(\$\(id\), catalog\)/);
  assert.match(groups, /dieOn\?"No groups yet\. Roll the Devil's Die in the Expedition box below\.":splitOn\?"No groups yet\. Send a group in by hand below\.":"No hero is in a lair yet\."/);
  assert.match(groups, /\(splitOn\?"set groups and ":""\)\+\(dieOn\?"roll the Devil's Die\.":splitOn\?"send them in by hand\.":"move the party from room to room\."\)/);
  assert.match(html, /<p class="hint" data-feature="devilsDie">Normally use the Expedition box below\.<\/p>/);
  assert.match(html, /action economy, <span data-feature="tricksOrTreats">candy modifiers <\/span>and critical rules\./);
});
