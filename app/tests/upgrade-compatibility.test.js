// Run from repository root: node --test app/tests/upgrade-compatibility.test.js
// Games saved by earlier versions load on today's server with the shipped Halloween campaign, and nothing in them is lost.
// The saves in fixtures/saves/ were written by the real server of each version, playing a short night (generic heroes):
//   v0.4.0.json                    0.4.0 (79a2066): the party in the Vampire Lair, a Devil's Die roll, an encounter and its
//                                  tracker, story progress, a grid, the tracker's bottled Essences and a clue
//   before-die-rename.json         main before the lairs took their Devil's Die numbers (8ce1604): heroes in three lairs, the
//                                  Journal's rooms, a door embarked through and the group sent, groups, a tracker with a
//                                  room-clocked Bless, pins, a sketch, a hidden area, grid and grid style, lair counterplay
//                                  ticks, the Essence ledger, candy applied at once (a Treat, a Trick, a Treat lost at a death)
//   before-die-rename-finale.json  the same night after the Fifth Toll with three final rounds of the dawn countdown done
//   before-held-candy.json         after the renumbering, before candy was held (54ad483)
//   before-discovered.json         before the rooms revealed to players were kept (5affd40): held candy, one Treat eaten
//   v0.5.0.json                    0.5.0 (the tag v0.5.0, bfb9751): two heroes sent through one Devil's Die door, the lair's
//                                  encounter and its tracker a turn on, a wounded hero, held candy (a Treat and a Trick), the
//                                  Essence ledger (two bottled, one absorbed), a grid and the rooms revealed to the players
//   v0.6.0.json, v0.6.0-game.json  0.6.0 (the tag v0.6.0): a game started from the DM dashboard (its record, with a test DM
//                                  key's hash) and its save: two heroes sent through one Devil's Die door, the lair's encounter
//                                  and its tracker, a wounded hero concentrating, an effect on a monster, held candy, the Essence
//                                  ledger, a carried torch, a pin, a sketch, a table item, a grid and its style
//   v0.7.0.json, v0.7.0-game.json  0.7.0 (the tag v0.7.0), a Winter Wonderland game: checked in upgrade-0.7.0.test.js
// What each proves is in its test. The campaign renumbered its lairs in 564c944 ("01 Vampire Lair" is "02 Vampire Lair"); the
// table below is that commit's renames, the oracle the tests build what each old save should have become from.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { serve, until } = require("./darkness-kit.js");
const { fetchTimed: fetch } = require("./server-test-kit.js");
const MapConfiguration = require("../engine/map-configuration.js");
const CampaignLedger = require("../engine/campaign-ledger.js");
const { CAMPAIGN } = require("./halloween-lairs.js");

const SAVES = path.join(__dirname, "fixtures", "saves");
const fixture = name => JSON.parse(fs.readFileSync(path.join(SAVES, name + ".json"), "utf8"));
// git show 564c944 --name-status: the lair notes renamed (old name, new name)
const RENAMED = [["12 Banshee Phantom Courtyard", "01 Banshee Phantom Courtyard"], ["01 Vampire Lair", "02 Vampire Lair"],
  ["02 Werewolf Hunting Grounds", "03 Werewolf Hunting Grounds"], ["06 Mummy Cursed Tomb", "04 Mummy Cursed Tomb"], ["04 Zombie Graveyard", "05 Zombie Graveyard"],
  ["03 Ghost Haunting Chamber", "06 Ghost Haunting Chamber"], ["05 Witch Ritual Chamber", "07 Witch Ritual Chamber"], ["18 Grim Reaper Crossroad", "08 Grim Reaper Crossroad"],
  ["19 Haunted Doll House", "09 Haunted Doll House"], ["11 Headless Horseman Haunted Stable", "10 Headless Horseman Haunted Stable"], ["09 Demon Inferno Pit", "11 Demon Inferno Pit"],
  ["07 Skeleton Bone Crypt", "12 Skeleton Bone Crypt"], ["10 Frankenstein Lab", "13 Frankenstein Lab"], ["13 Ghoul Cold Storage", "14 Ghoul Cold Storage"],
  ["08 Goblin Barracks", "15 Goblin Barracks"], ["15 Scarecrow Field", "16 Scarecrow Field"], ["16 Sinister Clown Tent", "17 Sinister Clown Tent"],
  ["17 Black Cat Library", "18 Black Cat Library"], ["20 Pumpkin-Headed Monster Patch", "19 Pumpkin-Headed Monster Patch"], ["14 Troll Cave", "20 Troll Cave"]];
const IMAGES = path.join(CAMPAIGN, "Lairs", "images");
const pictureOf = name => { const f = fs.readdirSync(IMAGES).find(f => f.startsWith(name + " map.")); assert.ok(f, "no picture for " + name); return f.slice(name.length); };
const mapUrl = (name, ext = pictureOf(name)) => "/content/" + encodeURI("Lairs/images/" + name + ext);
const noteUrl = name => "/content/" + encodeURI("Lairs/" + name + ".md");
const clockId = url => "room-" + crypto.createHash("sha256").update(url).digest("hex").slice(0, 24);
const configFile = (data, url) => path.join(data, "map-configs", crypto.createHash("sha256").update(url).digest("hex") + ".json");
// every old name and address of the renamed lairs -> what it is now (the picture keeps its kind)
const ORACLE = new Map(RENAMED.flatMap(([from, to]) => { const ext = pictureOf(to);
  return [[from, to], [mapUrl(from, ext), mapUrl(to, ext)], [noteUrl(from), noteUrl(to)], [clockId(mapUrl(from, ext)), clockId(mapUrl(to, ext))]]; }));
// a saved game as it should be after the upgrade: every exact old name and address, as a value or a key, is the new one
function upgraded(v) {
  if (typeof v === "string") return ORACLE.get(v) ?? v;
  if (Array.isArray(v)) return v.map(upgraded);
  if (v && typeof v === "object") return Object.fromEntries(Object.entries(v).map(([k, x]) => [ORACLE.get(k) ?? k, upgraded(x)]));
  return v;
}
// Nothing lost: every value of the expected game is in the game saved after loading, at the same place. The server may add
// (a sheet's revision, a visit's open flag, a tracker's encounter number, a chat line); it may not drop or change.
// skip: places (a.b.c, * for any key) the server is known to change, each with its reason in the test.
function assertKept(want, got, at = "", skip = []) {
  if (skip.some(p => new RegExp("^" + p.replace(/[.[\]]/g, "\\$&").replace(/\*/g, "[^.]+") + "(\\.|$)").test(at.slice(1)))) return;
  if (want && typeof want === "object") {
    assert.ok(got && typeof got === "object" && Array.isArray(got) === Array.isArray(want), "lost or changed: " + at);
    for (const k of Object.keys(want)) assertKept(want[k], got[k], at + "." + k, skip);
    return;
  }
  assert.deepEqual(got, want, "lost or changed: " + at);
}
const lairs = maps => maps.filter(m => /^\d\d /.test(m.name) && !m.name.startsWith("00 ")).map(m => m.name).sort();
// the old names and addresses still in a saved game, chat lines aside (they keep their words)
const oldLeft = g => { const text = JSON.stringify({ ...g, chat: [] }); return [...ORACLE.keys()].filter(old => text.includes(JSON.stringify(old))); };

// A server of its own on the shipped campaign with the saved game in its data folder (and any room setup files).
async function upgrade(t, save, { configs = {}, state } = {}) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "vtt-upgrade-")), data = path.join(root, "data");
  fs.mkdirSync(path.join(data, "map-configs"), { recursive: true });
  // (the table is told not to play fights by itself: these tests read what a load keeps, and a table left to itself ends a
  // saved fight that has nothing left to see and fight, as it should)
  if (save || state) fs.writeFileSync(path.join(data, "state.json"), JSON.stringify({ ...(state || JSON.parse(fs.readFileSync(path.join(SAVES, save + ".json"), "utf8"))), autoFight: false }));
  for (const [url, config] of Object.entries(configs)) fs.writeFileSync(configFile(data, url), JSON.stringify(config));
  const s = await serve(t, { root, data, content: CAMPAIGN });
  s.data = data; s.file = path.join(data, "state.json");
  s.dmScreen = await s.screen("dm", "Test DM");
  s.cat = s.dmScreen.hello.catalog;
  s.known = new Set(s.cat.maps.map(m => m.url));
  // the game written to disk now (a chat line makes the server save)
  s.saved = async () => {
    const mark = "saved " + crypto.randomBytes(3).toString("hex");
    await s.dm({ type: "chat", text: mark });
    return until("the game is saved", () => { try { const g = JSON.parse(fs.readFileSync(s.file, "utf8")); return g.chat.some(e => e.text === mark) && g; } catch { return null; } });
  };
  return s;
}
// every room the saved game names is one the campaign has
function assertRoomsResolve(s, g) {
  const rooms = [g.map, ...g.tokens.map(t => t.map), ...g.sheets.map(h => h.room), ...Object.keys(g.init), ...Object.keys(g.progress || {}), ...Object.keys(g.grid || {}),
    ...Object.keys(g.gridStyle || {}), ...Object.keys(g.fought || {}), ...(g.sent || []).map(x => x.map), ...Object.values(g.visited || {}).flat(),
    ...((g.expedition && g.expedition.dest) || []).map(x => x.map), ...Object.keys(g.pins || {}), ...Object.keys(g.drawings || {}), ...Object.keys(g.revealAreas || {}),
    ...Object.values((g.effects && g.effects.clocks) || {}).map(c => c.map), ...((g.discovered && g.discovered.rooms) || [])];
  for (const url of rooms) assert.ok(s.known.has(url), "a room the campaign does not have: " + url);
  const names = new Set(s.cat.maps.map(m => m.name));
  for (const name of [...Object.keys(g.visits || {}), ...Object.keys(g.counterplay || {}), ...((g.expedition && g.expedition.dest) || []).map(x => x.lair), ...(g.sent || []).map(x => x.lair)])
    assert.ok(names.has(name), "a room name the campaign does not have: " + name);
  // every Devil's Die door still leads where it did: the door number's lair today
  for (const x of (g.expedition && g.expedition.dest) || []) assert.equal(x.lair, s.cat.doors.find(d => d.n === x.n).lair, "door " + x.n);
}

test("the renumbering rule finds exactly the 20 lair renames of the campaign, and changes nothing else", () => {
  const maps = fs.readdirSync(IMAGES).filter(f => / map\./.test(f)).map(f => { const name = f.replace(/ map\.\w+$/, ""); return { name, url: mapUrl(name), note: noteUrl(name) }; });
  const saved = RENAMED.flatMap(([from, to]) => [from, mapUrl(from, pictureOf(to)), noteUrl(from)]);
  const plan = MapConfiguration.renumberedRooms(maps, saved);
  assert.equal(plan.size, 60);
  for (const s of saved) assert.equal(plan.get(s), ORACLE.get(s), s);
  // a game already up to date, the hall, uploaded maps, other words and a second run: nothing
  const now = maps.flatMap(m => [m.name, m.url, m.note]);
  assert.equal(MapConfiguration.renumberedRooms(maps, [...now, "/map-uploads/abc-01%20Vampire%20Lair.png", "01 Vampire", "Vampire Lair", "3 rounds left"]).size, 0);
  assert.equal(MapConfiguration.renumberedRooms(maps, [...plan.values()]).size, 0);
  // a pack that has two rooms of one title, or none of it: left alone
  const twice = [...maps, { name: "21 Vampire Lair", url: mapUrl("21 Vampire Lair", " map.png") }];
  assert.equal(MapConfiguration.renumberedRooms(twice, ["01 Vampire Lair"]).size, 0);
  assert.equal(MapConfiguration.renumberedRooms([{ name: "00 Start", url: mapUrl("00 Start", " map.png") }], saved).size, 0);
  // an uploaded map named like a lair is never a target
  assert.equal(MapConfiguration.renumberedRooms([{ name: "02 Vampire Lair", url: "/map-uploads/0123456789abcdef01234567-02%20Vampire%20Lair.png" }], ["01 Vampire Lair"]).size, 0);
});

test("0.4.0: the party stays in the Vampire Lair, the tracker, visits, Devil's Die and Essences carry over, nothing is lost", async t => {
  const old = fixture("v0.4.0"), s = await upgrade(t, "v0.4.0");
  const dm = s.dmScreen.hello.state, VAMP = mapUrl("02 Vampire Lair");
  assert.equal(dm.map, VAMP, "the party's room is the Vampire Lair under its new number");
  assert.deepEqual(Object.keys(dm.init), [VAMP]);
  assert.deepEqual(dm.init[VAMP].order.map(o => o.name), old.init[Object.keys(old.init)[0]].order.map(o => o.name), "the tracker's order");
  assert.equal(dm.init[VAMP].round, old.init[Object.keys(old.init)[0]].round);
  assert.deepEqual(dm.visits["02 Vampire Lair"].twists, old.visits["01 Vampire Lair"].twists, "the lair visit and its twists");
  assert.equal(dm.visits["01 Vampire Lair"], undefined);
  assert.deepEqual(dm.campaign.essences, old.campaign.essences, "the bottled Essences");
  assert.deepEqual(dm.campaign.clues, old.campaign.clues);
  assert.equal(dm.tokens.find(t => t.kind === "monster").map, VAMP, "the encounter's monster is in the lair");
  const g = await s.saved();
  assertRoomsResolve(s, g);
  assertKept(upgraded(old), g);
  assert.deepEqual(oldLeft(g), [], "no old room name or address is left outside chat");
  // the 0.4.0 Essences are the ledger's bottles now: the summoning count is the same
  assert.deepEqual(CampaignLedger.bottledTypes(g.campaign), [...old.campaign.essences].sort());
  // the game plays on: the tracker turns, the DM moves the party back to the hall
  await s.dm({ type: "initNext", map: VAMP });
  await s.dm({ type: "map", url: s.cat.maps[0].url });
  // a player: the lair the party was in and the doors rolled are revealed; a lair nobody went near is not
  const one = await s.screen("player", "Player One", "hero-ash01");
  const shown = new Set(one.hello.catalog.maps.map(m => m.url));
  assert.ok(shown.has(VAMP), "the player's room list has the Vampire Lair");
  for (const x of dm.expedition.dest) assert.ok(shown.has(x.map), "a door the die rolled: " + x.lair);
  const untouched = s.cat.doors.map(d => d.map).filter(u => u !== VAMP && !dm.expedition.dest.some(x => x.map === u));
  assert.ok(untouched.length && untouched.every(u => !shown.has(u)), "a lair nobody went near stays hidden from the player");
});

test("before the die numbers: every room, visit, Journal room, door, pin, sketch, effect clock and counterplay tick follows its lair", async t => {
  const old = fixture("before-die-rename"), OLD_VAMP = "/content/Lairs/images/01%20Vampire%20Lair%20map.webp", VAMP = mapUrl("02 Vampire Lair");
  // the DM's own room setup for the Vampire Lair, saved under its old address: a wall and the grid
  const grid = { squareSizePx: 40, offsetXPx: 0, offsetYPx: 0 };
  const setup = { version: 1, map: OLD_VAMP, vision: { ambient: "bright", walls: [{ a: { x: 0.5, y: 0 }, b: { x: 0.5, y: 1 } }], doors: [], windows: [], lights: [] }, doorIds: [], lightIds: [], grid };
  const s = await upgrade(t, "before-die-rename", { configs: { [OLD_VAMP]: setup } });
  assert.match(s.output, /Saved game: rooms the campaign renumbered were brought up to date \(01 Vampire Lair is 02 Vampire Lair/);
  // the room setup moved to the new address, with only the address inside changed
  assert.ok(!fs.existsSync(configFile(s.data, OLD_VAMP)), "the old setup file is gone");
  assert.deepEqual(JSON.parse(fs.readFileSync(configFile(s.data, VAMP), "utf8")), { ...setup, map: VAMP });
  assert.deepEqual(s.cat.maps.find(m => m.url === VAMP).calibration, grid, "the catalog reads the moved setup");
  const dm = s.dmScreen.hello.state, SKEL = mapUrl("12 Skeleton Bone Crypt");
  // counterplay ticks of the Skeleton Bone Crypt (keyed by the lair's name)
  assert.equal(dm.counterplay[SKEL].count, 2, "two of the three nameplates are still matched");
  assert.deepEqual(dm.counterplay[SKEL].steps.filter(x => x.done).map(x => x.id), ["guardian", "keeper"]);
  assert.equal(dm.pins[VAMP][0].title, "Coffin");
  assert.equal(dm.drawings[VAMP][0].text, "Mist");
  assert.equal(dm.revealAreas[VAMP].length, 1);
  assert.deepEqual(dm.gridStyle[VAMP], old.gridStyle[OLD_VAMP]);
  assert.deepEqual(dm.sent.map(x => x.lair), old.sent.map(x => ORACLE.get(x.lair)), "the group sent through the door is still out there");
  assert.deepEqual(dm.fought, { [VAMP]: true });
  const g = await s.saved();
  assertRoomsResolve(s, g);
  assertKept(upgraded(old), g);
  assert.deepEqual(oldLeft(g), []);
  assert.equal(g.effects.ledger.effects[0].clock, clockId(VAMP), "Bless counts on the Vampire Lair's clock");
  assert.ok(g.effects.clocks[clockId(VAMP)] && !g.effects.clocks[clockId(OLD_VAMP)]);
  // the candy applied at once is used candy now: the Treat is its roller's, the Trick on every encounter, the lost Treat gone
  assert.deepEqual(CampaignLedger.treatTotals(g.campaign, "hero-ash01"), { str: 1 });
  assert.deepEqual(CampaignLedger.treatTotals(g.campaign, "hero-cora03"), {}, "the fallen hero's Treat stays lost");
  assert.deepEqual(CampaignLedger.trickTotals(g.campaign, 0), { con: -1 });
  for (const h of ["hero-ash01", "hero-bram02", "hero-cora03"]) assert.deepEqual(CampaignLedger.inventory(g.campaign, h), [], "nothing is held twice");
  assert.deepEqual(CampaignLedger.bottledTypes(g.campaign), old.campaign.essences, "the Essence ledger");
  // play goes on in the lair: the tracker turns and Bless still runs on it
  const before = g.init[VAMP].turn;
  await s.dm({ type: "initNext", map: VAMP });
  await until("the tracker turned", () => s.dmScreen.state().init[VAMP].turn !== before || s.dmScreen.state().init[VAMP].round > g.init[VAMP].round);
  assert.ok(s.dmScreen.state().effects.active.some(e => e.name === "Bless" && e.map === VAMP), "Bless is still on, in the lair");
  await s.dm({ type: "counterplay", map: SKEL, step: "wanderer", on: true });
  await until("the counterplay is complete", () => s.dmScreen.state().counterplay[SKEL].complete);
  // the players: the hero in the Skeleton Bone Crypt sees its room; the Journal shows the pin of the lair another hero visited
  const two = await s.screen("player", "Player Two", "hero-cora03"), shown = new Set(two.hello.catalog.maps.map(m => m.url));
  for (const url of Object.values(g.visited).flat()) assert.ok(shown.has(url), "a room a hero has been in: " + url);
  assert.ok(!shown.has(mapUrl("05 Zombie Graveyard")), "a lair nobody has been in stays hidden");
  assert.equal(two.hello.state.counterplay, undefined, "counterplay stays the DM's");
  assert.equal(two.hello.state.tokens.filter(t => t.kind === "monster").length, 0, "hidden monsters stay hidden");
});

test("before the die numbers, after the Fifth Toll: the dawn countdown and the summoning carry over and keep counting", async t => {
  const old = fixture("before-die-rename-finale"), s = await upgrade(t, "before-die-rename-finale");
  const camp = s.dmScreen.hello.state.campaign;
  assert.equal(camp.finale.stage, "summoned");
  assert.equal(camp.finale.dawn, 3);
  assert.deepEqual(camp.finale.signals, [2]);
  assert.deepEqual(camp.finale.types, old.campaign.finale.types);
  const g = await s.saved();
  assertRoomsResolve(s, g);
  assertKept(upgraded(old), g);
  await s.dm({ type: "dawnStep", by: 1 });
  await until("the countdown moved on", () => s.dmScreen.state().campaign.finale.dawn === 4);
  assert.deepEqual(s.dmScreen.state().campaign.finale.signals, [2, 4], "a signal is told once, the new one too");
  const one = await s.screen("player", "Player One", "hero-ash01");
  assert.equal(one.hello.state.campaign.essenceCount, 5);
  assert.equal(one.hello.state.campaign.finale.dawn.done, 4, "the players see the countdown where it is");
});

test("before held candy: candy applied at once is used, never used twice; new candy is held; the game is not renamed", async t => {
  const old = fixture("before-held-candy"), s = await upgrade(t, "before-held-candy");
  assert.doesNotMatch(s.output, /renumbered/, "a game saved after the renumbering is left as it is");
  const g = await s.saved();
  assertRoomsResolve(s, g);
  assertKept(old, g);
  const ash = g.campaign.candyLog.find(r => r.heroId === "hero-ash01"), trick = g.campaign.candyLog.find(r => r.kind === "trick");
  assert.equal(ash.state, "used"); assert.equal(ash.eater, "hero-ash01");
  assert.equal(trick.state, "used"); assert.equal(trick.crushedIn, -1, "a Trick from before is on every encounter, as it was");
  const [status, body] = await s.action({ type: "candyUse", id: ash.id, heroId: "hero-ash01" });
  assert.equal(status, 400, body); assert.match(body, /already been eaten/);
  await s.dm({ type: "candy", heroId: "hero-ash01", d4: 2, d20: 3 });
  const held = await until("the new candy is held", () => s.dmScreen.state().campaign.candyLog.find(r => r.state === "held"));
  assert.equal(held.holder, "hero-ash01");
  const one = await s.screen("player", "Player One", "hero-ash01");
  assert.equal(one.hello.state.campaign.heroes["hero-ash01"].held.length, 1, "the player sees the new candy in the hero's inventory");
});

test("before the revealed rooms were kept: every room a hero has been in, rolled or sent to is revealed; held candy stays held", async t => {
  const old = fixture("before-discovered"), s = await upgrade(t, "before-discovered");
  const one = await s.screen("player", "Player One", "hero-ash01");
  const g = await s.saved();
  assertRoomsResolve(s, g);
  assertKept(old, g);
  const expected = new Set([g.map, ...g.sheets.filter(h => !h.role).map(h => h.room), ...Object.values(old.visited).flat(), ...old.expedition.dest.map(x => x.map), ...old.sent.map(x => x.map)]);
  assert.deepEqual(new Set(g.discovered.rooms), expected, "the rooms revealed are the ones the saved game knew of");
  const lairUrls = new Set(s.cat.doors.map(d => d.map)), shown = new Set(one.hello.catalog.maps.map(m => m.url));
  for (const url of lairUrls) assert.equal(shown.has(url), expected.has(url), "the player's room list: " + url);
  assert.deepEqual(CampaignLedger.inventory(g.campaign, "hero-bram02").map(r => r.name), ["Trick of Frailty"]);
  assert.deepEqual(CampaignLedger.inventory(g.campaign, "hero-cora03").map(r => r.name), ["Candy of Dexterity"], "a fallen hero's held candy stays with the hero");
  assert.deepEqual(CampaignLedger.treatTotals(g.campaign, "hero-ash01"), { str: 1 });
});

test("0.5.0: a night saved by the 0.5.0 release loads as it was saved, plays on, and nothing is lost", async t => {
  const old = fixture("v0.5.0"), s = await upgrade(t, "v0.5.0");
  const dm = s.dmScreen.hello.state, lair = old.map;
  // nothing in a 0.5.0 game carries an old name: the upgrade has nothing to rename
  assert.deepEqual(upgraded(old), old);
  assert.deepEqual(oldLeft(old), []);
  assert.ok(/^\/content\/Lairs\/images\/\d\d%20/.test(lair) && !lair.includes("00%20Start"), "the party was saved in a lair");
  assert.equal(dm.map, lair, "the party's room");
  assert.deepEqual(dm.sheets.map(h => [h.id, h.room, h.hp, h.hpMax]), old.sheets.map(h => [h.id, h.room, h.hp, h.hpMax]), "the heroes, their room and their wounds");
  assert.deepEqual(Object.keys(dm.init), [lair]);
  assert.deepEqual([dm.init[lair].round, dm.init[lair].turn, dm.init[lair].order.map(o => o.name)], [old.init[lair].round, old.init[lair].turn, old.init[lair].order.map(o => o.name)], "the tracker");
  assert.deepEqual(dm.tokens.map(k => [k.id, k.map, k.x, k.y]), old.tokens.map(k => [k.id, k.map, k.x, k.y]), "every token where it stood");
  assert.deepEqual(dm.expedition.dest.map(x => [x.n, x.lair, x.map]), old.expedition.dest.map(x => [x.n, x.lair, x.map]), "the Devil's Die door");
  assert.deepEqual(dm.campaign.candyLog, old.campaign.candyLog, "held candy stays held");
  assert.equal(old.campaign.candyLog.filter(c => c.state === "held").length, 2);
  assert.deepEqual(dm.campaign.essenceLedger, old.campaign.essenceLedger, "the Essence ledger");
  assert.deepEqual(old.campaign.essenceLedger.map(e => e.status).sort(), ["absorbed", "bottled", "bottled"]);
  // the rooms revealed to the players (kept in the saved game, checked below): a player is shown the party's lair and no other
  assert.deepEqual(old.discovered.rooms.filter(u => u !== mapUrl("00 Start")), [lair]);
  const one = await s.screen("player", "Player One", "hero-a");
  assert.deepEqual(lairs(one.hello.catalog.maps).map(name => mapUrl(name)), [lair]);
  // the game plays on: the tracker moves, held candy can be eaten once
  await s.dm({ type: "initNext", map: lair });
  await until("the next turn", () => s.dmScreen.state().init[lair].turn !== old.init[lair].turn || s.dmScreen.state().init[lair].round !== old.init[lair].round);
  const treat = old.campaign.candyLog.find(c => c.kind === "treat");
  await s.dm({ type: "candyUse", heroId: treat.holder, id: treat.id });
  await until("the Treat is eaten", () => s.dmScreen.state().campaign.candyLog.find(c => c.id === treat.id).state !== "held");
  const [status] = await s.action({ type: "candyUse", heroId: treat.holder, id: treat.id });
  assert.ok(status >= 400, "never eaten twice");
  const g = await s.saved();
  assertRoomsResolve(s, g);
  // what playing on changed: the tracker's turn, the eaten Treat and what eating it did to its hero
  assertKept(old, g, "", ["init", "campaign.candyLog", "sheets", "movementLedger"]);
  assertKept(old.init[lair].order, g.init[lair].order, ".init.order");
  assert.deepEqual(g.campaign.candyLog.map(c => c.id), old.campaign.candyLog.map(c => c.id));
  assert.deepEqual(g.discovered, old.discovered);
  assert.deepEqual(g.sheets.map(h => [h.id, h.room, h.hpMax]), old.sheets.map(h => [h.id, h.room, h.hpMax]));
});

// what a 0.6.0 save holds, on the DM's screen of the server that has it open
function assertSixtyState(dm, old) {
  const lair = old.map;
  assert.equal(dm.map, lair);
  assert.deepEqual(dm.sheets.map(h => [h.id, h.name, h.owner, h.room, h.hp, h.hpMax]), old.sheets.map(h => [h.id, h.name, h.owner, h.room, h.hp, h.hpMax]), "the heroes and their wounds");
  assert.deepEqual(old.sheets.map(h => h.hp), [20, 13]);
  assert.deepEqual(dm.tokens.map(k => [k.id, k.map, k.x, k.y]), old.tokens.map(k => [k.id, k.map, k.x, k.y]));
  assert.deepEqual([dm.init[lair].round, dm.init[lair].turn, dm.init[lair].order.map(o => o.name)], [old.init[lair].round, old.init[lair].turn, old.init[lair].order.map(o => o.name)]);
  assert.deepEqual(dm.campaign.candyLog, old.campaign.candyLog);
  assert.deepEqual(dm.campaign.essenceLedger, old.campaign.essenceLedger);
  assert.deepEqual(dm.pins[lair].map(p => [p.title, p.note, p.shown]), [["Loose board", "A key is under it.", true]]);
  assert.equal(dm.drawings[lair][0].text, "Fog");
  assert.deepEqual(dm.gridStyle, old.gridStyle);
  assert.ok(dm.effects.active.some(e => e.name === "Bane" && e.map === lair), "the effect is still on");
}

test("0.6.0: a night saved by the 0.6.0 release loads as it was saved, plays on, and nothing is lost", async t => {
  const old = fixture("v0.6.0"), s = await upgrade(t, "v0.6.0"), lair = old.map;
  assert.deepEqual(oldLeft(old), []);
  assertSixtyState(s.dmScreen.hello.state, old);
  const g = await s.saved();
  assertRoomsResolve(s, g);
  assertKept({ ...old, chat: [] }, { ...g, chat: [] });
  for (const line of old.chat) assert.ok(g.chat.some(e => e.text === line.text && e.t === line.t), "a chat line is kept: " + line.text);
  await s.dm({ type: "initNext", map: lair });
  await until("the next turn", () => s.dmScreen.state().init[lair].turn !== old.init[lair].turn || s.dmScreen.state().init[lair].round !== old.init[lair].round);
  const one = await s.screen("player", "Player One", "hero-a");
  assert.deepEqual(lairs(one.hello.catalog.maps).map(name => mapUrl(name)), [lair], "a player is shown the party's lair and no other");
});

// 0.5.0 had one game, at the root of the data folder; 0.6.0 also has games of its own. Today's dashboard lists both, renames
// them and duplicates them, and the copy opens with everything in it.
for (const [version, inFolder] of [["v0.5.0", false], ["v0.6.0", true]]) test(version.slice(1) + ": the saved game is listed, opened, renamed and duplicated, and its copy is the same game", { timeout: 170000 }, async t => {
  const old = fixture(version), root = fs.mkdtempSync(path.join(os.tmpdir(), "vtt-upgrade-")), data = path.join(root, "data"), KEY = "the test table key";
  const record = inFolder ? fixture("v0.6.0-game") : null, id = inFolder ? record.id : "main", dir = inFolder ? path.join(data, "games", id) : data;
  fs.mkdirSync(dir, { recursive: true });
  fs.copyFileSync(path.join(SAVES, version + ".json"), path.join(dir, "state.json"));
  if (inFolder) { fs.writeFileSync(path.join(dir, "game.json"), JSON.stringify(record)); fs.cpSync(CAMPAIGN, path.join(dir, "campaign"), { recursive: true }); }
  const { server } = require("./server-test-kit.js"), s = server(t, { root, data, content: CAMPAIGN }), LONG = 120000;
  await s.start();
  const ask = async (p, body) => { const r = await fetch(s.base + p, { method: body ? "POST" : "GET", timeoutMs: LONG, headers: { "x-game-key": KEY }, ...(body ? { body: JSON.stringify(body) } : {}) }); const out = await r.json(); assert.ok(r.ok, p + ": " + JSON.stringify(out)); return out; };
  const list = await ask("/api/games"), listed = list.games.find(g => g.id === id);
  assert.ok(listed, "the old game is in the list");
  if (inFolder) assert.deepEqual([listed.name, listed.joinCode, listed.createdAt], [record.name, record.joinCode, record.createdAt]);
  assert.deepEqual((await ask("/api/games/" + id)).heroes, old.sheets.map(h => h.name), "what it holds is told before anything is deleted");
  assert.equal((await ask("/api/games/" + id + "/rename", { name: "Old friends" })).game.name, "Old friends");
  const copy = await ask("/api/games/" + id + "/duplicate", {});
  assert.equal(copy.game.name, "Copy of Old friends"); assert.notEqual(copy.game.id, id); assert.notEqual(copy.game.joinCode, listed.joinCode);
  const file = path.join(data, "games", copy.game.id, "state.json");
  if (inFolder) assert.deepEqual(JSON.parse(fs.readFileSync(file, "utf8")), old, "the copy's save is the same, byte for byte in content");
  else assertKept(old, JSON.parse(fs.readFileSync(file, "utf8")));
  for (const [game, key] of [[id, KEY], [copy.game.id, copy.dmKey]]) {
    const r = await fetch(s.base + "/api/games/" + game + "/resume", { method: "POST", timeoutMs: LONG, headers: { "x-game-key": KEY + "," + copy.dmKey } });
    assert.equal(r.status, 200, await r.clone().text());
    const hello = await s.connect(s.base + "/api/events?role=dm&name=DM&gamekey=" + encodeURIComponent(key), (res, done) => { let rest = ""; res.setEncoding("utf8"); res.on("data", d => { rest += d; const i = rest.indexOf("\n\n"); if (i >= 0) done(JSON.parse(rest.slice(6, i))); }); });
    assert.equal(hello.type, "hello"); assert.equal(hello.game.id, game);
    if (inFolder) assertSixtyState(hello.state, old);
    else assert.deepEqual([hello.state.map, hello.state.sheets.map(h => [h.id, h.hp]), hello.state.campaign.candyLog], [old.map, old.sheets.map(h => [h.id, h.hp]), old.campaign.candyLog]);
  }
});

test("a backup of a 0.4.0 game: imported, restored and played, renumbered rooms and all; the screens get it at once", async t => {
  const old = fixture("v0.4.0"), s = await upgrade(t, null);
  const player = await s.screen("player", "Player One");
  const dm = { "x-connection": s.dmScreen.id };
  const imported = await fetch(s.base + "/api/v1/game/backups/import", { method: "POST", headers: dm, body: JSON.stringify(old) });
  assert.equal(imported.status, 201, await imported.clone().text());
  const made = await imported.json();
  assert.ok(made.warnings.some(w => /01 Vampire Lair is 02 Vampire Lair/.test(w)), "the import says what it will renumber");
  const restored = await fetch(s.base + "/api/v1/game/backups/" + made.id + "/restore", { method: "POST", headers: dm });
  assert.equal(restored.status, 200, await restored.clone().text());
  assert.ok((await restored.json()).warnings.some(w => /renumbered/.test(w)));
  const VAMP = mapUrl("02 Vampire Lair");
  const dmHello = await until("the DM is sent the restored game", () => s.dmScreen.messages.filter(m => m.type === "hello").at(-1).state.map === VAMP && s.dmScreen.messages.filter(m => m.type === "hello").at(-1));
  assert.deepEqual(Object.keys(dmHello.state.init), [VAMP]);
  const playerHello = await until("the player is sent the restored game", () => player.messages.filter(m => m.type === "hello").length > 1 && player.messages.filter(m => m.type === "hello").at(-1));
  assert.ok(playerHello.catalog.maps.some(m => m.url === VAMP), "the player's room list has the lair the party is in, at once");
  assertKept(upgraded(old), await s.saved());
});
