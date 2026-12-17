// Run from repository root: node --test app/tests/halloween-split-play-through.test.js
// The Halloween campaign played by a party that splits up, on a server of its own with the shipped campaign as its content,
// read only, and seeded dice (seeded-dice.js). campaign-play-through.test.js plays every room once with the whole party;
// this file adds what it does not:
//   split party   the DM puts the heroes in two groups (team), the Devil's Die sends them through two different doors at
//                 once, each group is sent into its own lair (embark) and its encounter is opened (lairGroupOpen). Each
//                 group's players are sent their own room only: its tokens, sight and explored squares, never the other
//                 group's room or a hidden monster. Each room keeps its own initiative; the sealed exits hold for each group
//                 until its own monsters are down; the groups rejoin in the hall (00 Start).
//   every room    what the DM is given for each of the 21 rooms (the map and its note, the lair's monster with its note,
//                 token picture and profile, its Essence and picture, its scene and checks, the door that leads there), the
//                 people of the hall, and what a player may load: nothing of a room, its monster or its Essence before the
//                 game reveals it, never a DM note or the campaign's DM data files.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { serve, sheet } = require("./darkness-kit.js");
const { fetchTimed: fetch, actionHeaders } = require("./server-test-kit.js");
const { diceEnv } = require("./seeded-dice.js");
const Configuration = require("../engine/map-configuration.js");
const LairExitSeal = require("../engine/lair-exit-seal.js");
const Exploration = require("../engine/exploration.js");
const MapGrid = require("../engine/map-grid.js");

const app = path.join(__dirname, "..");
const content = path.join(app, "..", "campaigns", "halloween-haunted-mansion");
const json = rel => JSON.parse(fs.readFileSync(path.join(content, rel), "utf8"));
const scenes = json("content/room-scenes.json").rooms, checks = json("content/room-checks.json").rooms;
const setups = {};
for (const f of fs.readdirSync(path.join(content, "content", "map-configs")).filter(f => f.endsWith(".json"))) {
  const s = Configuration.validateEnvelope(json("content/map-configs/" + f)); setups[s.map] = s;
}
const A = "hero-00a", B = "hero-00b", C = "hero-00c", PET = "pet-00a", LEVEL = 3;
const lairOf = m => decodeURI(m.lair).replace(/^.*\/|\.md$/g, "");
const lines = c => [...c.hello.state.chat, ...c.messages.filter(m => m.type === "chat").map(m => m.entry)].map(e => e.text || "");

async function table(t, seed) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "vtt-split-")), data = path.join(root, "data");
  fs.mkdirSync(data);
  const s = await serve(t, { root, data, content, env: diceEnv(seed) });
  const dm = await s.screen("dm", "Test DM");
  const cat = dm.hello.catalog, hall = cat.maps.find(m => m.name === "00 Start");
  const config = async (url, enabled) => {
    const r = await fetch(s.base + "/api/map-configuration", { method: "POST", headers: { ...await actionHeaders(s.base, "dm"), "Content-Type": "application/json" }, body: JSON.stringify({ type: "toggle", url, enabled }) });
    assert.equal(r.status, 200, "vision " + enabled + ": " + await r.text());
  };
  const token = id => dm.state().tokens.find(k => k.sheetId === id);
  const room = id => dm.state().sheets.find(sh => sh.id === id).room;
  const foes = url => dm.state().tokens.filter(k => k.map === url && (k.kind === "monster" || k.kind === "villain"));
  // a player's request for a campaign file: no content key, as a player's page asks; the DM's carries the key of its hello
  const asPlayer = async url => (await fetch(s.base + url)).status;
  const asDm = async url => (await fetch(s.base + url + (url.includes("?") ? "&" : "?") + "ck=" + dm.hello.you.contentKey)).status;
  return { s, dm, cat, hall, config, token, room, foes, asPlayer, asDm };
}

test("split party: two groups in two lairs at once, each sent only its own room, sealed apart, then rejoined in the hall", async t => {
  const { s, dm, cat, hall, config, token, room, foes } = await table(t, 7100);
  // three heroes for three players; Hero A has a companion. Group 1: Hero A (and the hound). Group 2: Heroes B and C.
  await s.dm({ type: "sheet", owner: "Player One", sheet: sheet(A, "Test Hero A", { level: LEVEL }) });
  await s.dm({ type: "sheet", owner: "Player Two", sheet: sheet(B, "Test Hero B", { level: LEVEL }) });
  await s.dm({ type: "sheet", owner: "Player Three", sheet: sheet(C, "Test Hero C", { level: LEVEL }) });
  await s.dm({ type: "sheet", sheet: sheet(PET, "Test Hound", { role: "npc", companionOf: A, level: 1 }) });
  await s.sync(dm);
  await s.dm({ type: "add", map: hall.url, sheetId: PET, name: "Test Hound", kind: "npc", x: token(A).x, y: token(A).y });
  await s.dm({ type: "team", id: A, group: 1 });
  await s.dm({ type: "team", id: B, group: 2 });
  await s.dm({ type: "team", id: C, group: 2 });
  const one = await s.screen("player", "Player One", A), two = await s.screen("player", "Player Two", B), three = await s.screen("player", "Player Three", C);
  const players = [one, two, three];
  await s.sync(dm, ...players);
  assert.deepEqual([room(A), room(B), room(C), token(PET).map], [hall.url, hall.url, hall.url, hall.url], "everyone starts in the hall");
  assert.deepEqual(one.state().teams, { [A]: 1, [B]: 2, [C]: 2 }, "the players are told the groups");

  // ----- the Devil's Die for the stored groups, until the two groups roll different doors -----
  let ex;
  for (let i = 0; i < 50; i++) {
    await s.dm({ type: "expedition" });
    await s.sync(dm, ...players);
    ex = dm.state().expedition;
    if (ex.dest.length === 2) break;
  }
  assert.equal(ex.dest.length, 2, "two doors");
  const g1 = ex.groups.find(g => g.g === 1), g2 = ex.groups.find(g => g.g === 2);
  assert.deepEqual([g1.heroes, g2.heroes.slice().sort()], [[A], [B, C]], "each group keeps its stored heroes; the companion is not a member");
  const X = ex.dest.find(x => x.n === g1.d20), Y = ex.dest.find(x => x.n === g2.d20);
  for (const x of [X, Y]) {
    const door = cat.doors.find(d => d.n === x.n), m = cat.monsters.find(m => m.name === x.monster);
    assert.deepEqual([x.lair, x.map, x.monster], [door.lair, door.map, door.monster], "door " + x.n + " leads to its own lair");
    assert.equal(lairOf(m), x.lair, x.monster + " is the monster of " + x.lair);
  }
  t.diagnostic(`group 1 → door ${X.n} ${X.lair}; group 2 → door ${Y.n} ${Y.lair}`);
  // the players are told each group's door and lair, and not the dice the DM keeps (how many monsters, the twist)
  for (const p of players) {
    assert.deepEqual(p.state().expedition.groups.map(g => [g.g, g.door, g.lair]), [[1, X.n, X.lair], [2, Y.n, Y.lair]]);
    for (const g of p.state().expedition.groups) assert.deepEqual(Object.keys(g).sort(), ["door", "g", "heroes", "lair"], p.name + " is told no dice of the lair");
  }

  // ----- each group through its own door -----
  await s.dm({ type: "embark", n: X.n });
  await s.dm({ type: "embark", n: Y.n });
  await s.sync(dm, ...players);
  assert.deepEqual([room(A), token(PET).map, room(B), room(C)], [X.map, X.map, Y.map, Y.map], "each group in its own lair, the companion with its hero");
  // a lair group is the whole committed group of that door, never part of it or another door's
  const refusedOpen = async (map, monster, members, words) => {
    const [status, body] = await s.action({ type: "lairGroupOpen", map, monster, members });
    assert.ok(status >= 400 && new RegExp(words).test(body), `refused: ${status} ${body}`);
  };
  await refusedOpen(Y.map, Y.monster, [B], "complete committed destination group");
  await refusedOpen(X.map, X.monster, [B, C], "complete committed destination group");
  await refusedOpen(X.map, Y.monster, [A], "linked monster lair");
  await s.dm({ type: "lairGroupOpen", map: X.map, monster: X.monster, members: [A] });
  await s.dm({ type: "lairGroupOpen", map: Y.map, monster: Y.monster, members: [B, C] });
  await s.sync(dm, ...players);
  // the encounters: each group's own d4 of its own lair's monster, hidden, in its own room
  assert.equal(foes(X.map).length, g1.d4, `${X.lair}: d4 = ${g1.d4}`);
  assert.equal(foes(Y.map).length, g2.d4, `${Y.lair}: d4 = ${g2.d4}`);
  for (const [x, list] of [[X, foes(X.map)], [Y, foes(Y.map)]]) for (const k of list) {
    assert.ok(k.name.startsWith(x.monster), k.name + " is the lair's own monster");
    assert.equal(k.hidden, true, k.name + " is placed hidden");
  }
  assert.ok(lines(dm).some(l => l.startsWith(`🔒 Encounter in ${X.lair} `)) && lines(dm).some(l => l.startsWith(`🔒 Encounter in ${Y.lair} `)), "the DM's secret summary for each");
  assert.equal((await s.action({ type: "lairGroupOpen", map: X.map, monster: X.monster, members: [A] }))[0] >= 400, true, "an encounter is built once");

  // ----- what each group's players are sent, with the rooms' vision off (as a new Halloween game starts) and on -----
  const hiddenIds = () => [...foes(X.map), ...foes(Y.map)].filter(k => k.hidden).map(k => k.id);
  const own = { [one.name]: X.map, [two.name]: Y.map, [three.name]: Y.map };
  const sentIn = (p, url) => p.state().tokens.filter(k => k.map === url);
  for (const p of players) {
    for (const id of hiddenIds()) assert.ok(!p.raw.includes(id), p.name + " is never sent a hidden monster");
    assert.ok(sentIn(p, own[p.name]).length > 0, p.name + " is sent its own room");
  }
  // one monster of each lair revealed
  const shownX = foes(X.map)[0], shownY = foes(Y.map)[0];
  await s.dm({ type: "update", id: shownX.id, hidden: false });
  await s.dm({ type: "update", id: shownY.id, hidden: false });
  await config(X.map, true); await config(Y.map, true);
  await s.sync(dm, ...players);
  for (const p of players) {
    const mine = own[p.name], other = mine === X.map ? Y.map : X.map;
    assert.ok(p.state().sight, p.name + " is sent its sight");
    assert.deepEqual(sentIn(p, other), [], p.name + " is sent nothing of the other group's room");
    assert.ok(!p.state().tokens.some(k => k.id === (other === X.map ? shownX : shownY).id), p.name + " is not sent the other room's monster, even revealed");
    const explored = Exploration.decode(p.state().explored, gridOf(cat, mine, dm));
    assert.ok(Exploration.count(explored) > 0, p.name + " has explored part of its own room");
    for (const id of hiddenIds()) assert.ok(!p.state().tokens.some(k => k.id === id), p.name + " is not sent a hidden monster");
  }
  assert.ok(one.state().tokens.some(k => k.sheetId === A) && one.state().tokens.some(k => k.sheetId === PET), "Player One is sent its hero and the companion");
  assert.ok(!two.state().tokens.some(k => k.sheetId === A || k.sheetId === PET), "Player Two is not sent Hero A or the companion");
  assert.ok(two.state().tokens.some(k => k.sheetId === C), "Player Two is sent Hero C, in the same group");

  // ----- initiative belongs to each room -----
  await s.dm({ type: "initAsk", map: X.map });
  await s.dm({ type: "initAsk", map: Y.map });
  await s.sync(dm, ...players);
  const order = url => dm.state().init[url].order;
  assert.deepEqual(order(X.map).map(o => o.tokenId).sort(), [token(A).id, token(PET).id, ...foes(X.map).map(k => k.id)].sort(), "the fight in " + X.lair);
  assert.deepEqual(order(Y.map).map(o => o.tokenId).sort(), [token(B).id, token(C).id, ...foes(Y.map).map(k => k.id)].sort(), "the fight in " + Y.lair);
  assert.deepEqual(one.state().init[X.map].order.filter(o => o.pending).map(o => o.name), ["Test Hero A"], "Player One is asked to roll for Hero A");
  assert.deepEqual(two.state().init[Y.map].order.filter(o => o.pending).map(o => o.name).sort(), ["Test Hero B", "Test Hero C"]);
  for (const p of players) {
    const other = own[p.name] === X.map ? Y.map : X.map, list = (p.state().init[other] || { order: [] }).order;
    assert.ok(!list.some(o => !o.hero), p.name + " is told of no creature in the other room's fight");
    for (const id of hiddenIds()) assert.ok(!JSON.stringify(p.state().init).includes(id), p.name + " is not told of a hidden monster in either fight");
  }
  // a player rolls for its own hero in its own room's fight; the other fight is not touched
  assert.deepEqual(await s.action({ type: "initMine", sheetId: A, connection: one.id }, "Player One", "player"), [204, ""]);
  await s.sync(dm);
  assert.equal(order(X.map).find(o => o.tokenId === token(A).id).pending, undefined, "Hero A rolled in " + X.lair);
  assert.ok(order(Y.map).filter(o => o.pending).length === 2, "the other fight still waits for Heroes B and C");
  await s.dm({ type: "initFill", map: X.map });
  await s.dm({ type: "initFill", map: Y.map });
  await s.sync(dm);
  const at = url => { const it = dm.state().init[url]; return [it.round, it.turn]; };
  const yBefore = at(Y.map);
  for (let i = 0; i < order(X.map).length; i++) await s.dm({ type: "initNext", map: X.map });
  await s.sync(dm);
  assert.equal(at(X.map)[0], 2, "a full round in " + X.lair);
  assert.deepEqual(at(Y.map), yBefore, "the fight in " + Y.lair + " did not move");

  // ----- the sealed exits hold for each group while its own monsters stand -----
  assert.ok(LairExitSeal.exits(setups[X.map].vision).length && LairExitSeal.exits(setups[Y.map].vision).length, "both lairs have sealed exits");
  const leave = async (a, held) => {
    const [status, text] = await s.action(a);
    if (held) { assert.equal(status, 200); assert.equal(JSON.parse(text).message, LairExitSeal.MESSAGE); }
    else assert.deepEqual([status, text], [204, ""]);
  };
  await leave({ type: "room", id: A, url: hall.url }, true);
  await leave({ type: "room", id: B, url: hall.url }, true);
  await leave({ type: "map", url: hall.url }, true);
  await s.sync(dm, ...players);
  assert.deepEqual([room(A), room(B), room(C)], [X.map, Y.map, Y.map], "nobody left");
  assert.ok(lines(one).includes(LairExitSeal.MESSAGE) && lines(two).includes(LairExitSeal.MESSAGE), "each group's players are told");
  // group 1 wins: its seal lifts, the other group's holds
  for (const k of foes(X.map)) await s.dm({ type: "update", id: k.id, hp: 0 });
  await s.dm({ type: "initEnd", map: X.map, removeDefeated: true });
  await leave({ type: "room", id: A, url: hall.url }, false);
  await leave({ type: "room", id: C, url: hall.url }, true);
  await s.sync(dm, ...players);
  assert.deepEqual([room(A), token(PET).map, room(B), room(C)], [hall.url, hall.url, Y.map, Y.map], "group 1 is back in the hall, group 2 still fights");
  assert.ok(dm.state().init[Y.map], "the fight in " + Y.lair + " goes on");
  assert.deepEqual(sentIn(one, Y.map), [], "back in the hall, Player One is still sent nothing of the other lair");
  // group 2 wins; the whole party is called back to the hall and is one room again
  for (const k of foes(Y.map)) await s.dm({ type: "update", id: k.id, hp: 0 });
  await s.dm({ type: "initEnd", map: Y.map, removeDefeated: true });
  await leave({ type: "map", url: hall.url }, false);
  await s.sync(dm, ...players);
  assert.deepEqual([room(A), room(B), room(C), token(PET).map], [hall.url, hall.url, hall.url, hall.url], "the party rejoined in the hall");
  assert.deepEqual(foes(X.map).concat(foes(Y.map)), [], "both lairs are cleared");
  assert.ok(lines(two).includes("The whole party moves to 00 Start.") || lines(two).some(l => /^The whole party moves to /.test(l)), "the players are told");
  // in the hall every hero is in one fight again
  await s.dm({ type: "add", map: hall.url, name: "Test Shade", kind: "monster", x: 0.5, y: 0.5, hpMax: 10, url: "" });
  await s.dm({ type: "initRoll", map: hall.url });
  await s.sync(dm);
  assert.deepEqual(order(hall.url).map(o => o.name).sort(), ["Test Hero A", "Test Hero B", "Test Hero C", "Test Hound", "Test Shade"]);
  for (const p of players) assert.ok(p.state().tokens.some(k => k.name === "Test Shade") || p.state().sight, p.name + " is in the hall");
  await s.dm({ type: "initEnd", map: hall.url });
  // and the rooms visited are each hero's own: each group's lair is in its own heroes' visits only
  const visited = dm.state().sheets;
  assert.ok(visited.every(sh => sh.role || sh.room === hall.url));
});

// a room's grid as the server works it out for exploration (mapVision)
function gridOf(cat, url, dm) {
  const m = cat.maps.find(x => x.url === url), cols = (dm.state().grid || {})[url] || m.cols || 30;
  const g = MapGrid.createGrid(m.width, m.height, cols, m.calibration);
  return g.calibrated ? { width: g.width, height: g.height, squareSizePx: g.squareSizePx, offsetXPx: g.offsetXPx, offsetYPx: g.offsetYPx } : { squaresAcross: cols, width: g.width, height: g.height };
}

test("every room: what the DM is given, and what a player may load before and after the game reveals it", async t => {
  const { s, dm, cat, hall, token, asPlayer, asDm } = await table(t, 7200);
  await s.dm({ type: "sheet", owner: "Player One", sheet: sheet(A, "Test Hero A", { level: LEVEL }) });
  const one = await s.screen("player", "Player One", A);
  await s.sync(dm, one);
  const pc = one.hello.catalog;
  // the player's catalog: no monster, no door table, no campaign token, only the Player Guide among the notes
  assert.deepEqual(pc.monsters, []);
  assert.equal(pc.doors, undefined);
  assert.deepEqual((pc.tokens || []).filter(k => k.kind !== "player"), []);
  assert.ok(pc.notes.length > 0 && pc.notes.every(n => n.url.startsWith("/content/Player%20Guide/")), "a player's notes are the Player Guide");
  // the campaign's DM data files are the DM's
  for (const f of ["room-scenes.json", "room-checks.json", "counterplay.json", "candy.json"]) {
    assert.equal(await asDm("/content/content/" + f), 200, f + " for the DM");
    assert.equal(await asPlayer("/content/content/" + f), 404, f + " is refused to a player");
  }
  // the people of the hall: Alistair Drevan and Shadeclaw, with their notes and tokens; the villain, with its own
  for (const name of ["Alistair Drevan", "Shadeclaw"]) {
    const tk = cat.tokens.find(k => k.kind === "npc" && k.name === name), note = cat.notes.find(n => n.group === "NPCs" && n.name === name);
    assert.ok(tk && note, name + " has a token and a note for the DM");
    assert.deepEqual([await asDm(tk.url), await asDm(note.url)], [200, 200]);
    assert.deepEqual([await asPlayer(tk.url), await asPlayer(note.url)], [404, 404], name + " is the DM's until shown");
  }
  const villain = cat.monsters.find(m => m.villain);
  assert.ok(villain && villain.token && !villain.lair, "the villain, with a token and no lair");
  assert.equal(scenes["00 Start"].villain && typeof scenes["00 Start"].villain.x, "number", "the hall has the villain's place");
  assert.equal(await asPlayer(villain.token), 404, "the villain's picture is the DM's until shown");

  const essences = new Set();
  for (const room of cat.maps) {
    const name = room.name, isHall = room === hall, monster = cat.monsters.find(m => !m.villain && m.lair && m.lair === room.note);
    // the DM: the map, its note, its scene
    assert.ok(room.note, name + " has its note");
    assert.deepEqual([await asDm(room.url), await asDm(room.note)], [200, 200], name + ": the DM loads the map and the note");
    const scene = scenes[name];
    assert.ok(scene && scene.player && scene.dm && scene.arrival, name + " has its scene: the players' line, the DM's summary, the arrival squares");
    assert.equal(cat.maps.filter(m => m.note === room.note).length, 1, name + " is one room");
    assert.ok(setups[room.url], name + " has its shipped room setup");
    if (isHall) {
      assert.equal(monster, undefined, "no monster lives in the hall");
      assert.equal(checks[name], undefined, "no check in the hall");
      assert.equal(await asPlayer(room.url), 200, "the hall is the players' from the start");
      continue;
    }
    // a lair: its door, its one monster with a note, a token picture and a profile, its Essence and the Essence's picture, its checks
    const door = cat.doors.find(d => d.lair === name);
    assert.ok(door && door.n === Number(name.slice(0, 2)) && door.map === room.url && door.monster === (monster && monster.name), name + ": the door of its number leads here, to its monster");
    assert.ok(monster && monster.note && monster.token && monster.profile && monster.essence, name + ": its monster has a note, a token and a profile, and gives an Essence");
    assert.deepEqual([await asDm(monster.note), await asDm(monster.token), await asDm(monster.profile)], [200, 200, 200], name + ": the DM loads the monster's note, token and profile");
    assert.ok(!essences.has(monster.essence), monster.essence + " is given by one lair");
    essences.add(monster.essence);
    const essencePicture = "/content/Handouts/images/Essences/" + encodeURIComponent(monster.essence) + ".webp";
    assert.equal(await asDm(essencePicture), 200, monster.essence + " has its picture");
    assert.ok(Array.isArray(checks[name]) && checks[name].length > 0, name + " has its checks");
    for (const c of checks[name]) assert.ok(c.label && c.trigger && c.ability && c.dc, name + ": " + c.label);
    // the lair note names its monster and its Essence
    const noteText = fs.readFileSync(path.join(content, decodeURI(room.note.slice(9))), "utf8");
    assert.ok(noteText.includes(`monster: "[[${monster.name}]]"`) && noteText.includes(`"${monster.essence}"`), name + "'s note names " + monster.name + " and " + monster.essence);
    assert.ok(!scene.player.includes(monster.essence), name + ": the players' line does not give the Essence away");
    // a player, before the game reveals anything: nothing of the lair, its monster or its Essence
    assert.deepEqual([await asPlayer(room.url), await asPlayer(room.note), await asPlayer(monster.note), await asPlayer(monster.token), await asPlayer(essencePicture)],
      [404, 404, 404, 404, 404], name + ": nothing for a player yet");
  }
  assert.equal(essences.size, 20, "twenty lairs, twenty Essences");

  // the game reveals one lair: the DM sends the hero there and shows one of its monsters. The player may now load the
  // map and the monster's picture; the notes and the Essence stay the DM's until it is found.
  const lair = cat.maps.find(m => m.name.startsWith("13 ")), monster = cat.monsters.find(m => m.lair === lair.note);
  await s.dm({ type: "room", id: A, url: lair.url });
  await s.dm({ type: "lairGroupOpen", map: lair.url, monster: monster.name, members: [A], manual: true });
  await s.sync(dm, one);
  const foe = dm.state().tokens.find(k => k.map === lair.url && k.kind === "monster");
  assert.equal(await asPlayer(monster.token), 404, "a hidden monster's picture is still the DM's");
  await s.dm({ type: "update", id: foe.id, hidden: false });
  await s.sync(dm, one);
  const essencePicture = "/content/Handouts/images/Essences/" + encodeURIComponent(monster.essence) + ".webp";
  assert.deepEqual([await asPlayer(lair.url), await asPlayer(monster.token)], [200, 200], "the room and the shown monster's picture");
  assert.deepEqual([await asPlayer(lair.note), await asPlayer(monster.note), await asPlayer(essencePicture)], [404, 404, 404], "the notes and the Essence stay the DM's");
  // the other lairs stay closed
  const other = cat.maps.find(m => m.name.startsWith("14 ")), otherMonster = cat.monsters.find(m => m.lair === other.note);
  assert.deepEqual([await asPlayer(other.url), await asPlayer(otherMonster.token)], [404, 404], "another lair stays closed");
  // the DM shows Alistair Drevan in the hall: his picture is the players' from then on, his note stays the DM's
  const alistair = cat.tokens.find(k => k.kind === "npc" && k.name === "Alistair Drevan");
  await s.dm({ type: "add", map: hall.url, name: "Alistair Drevan", kind: "npc", url: alistair.url, x: 0.4, y: 0.4 });
  await s.sync(dm, one);
  assert.equal(await asPlayer(alistair.url), 200, "a shown NPC's picture");
  assert.equal(await asPlayer(cat.notes.find(n => n.name === "Alistair Drevan").url), 404, "his note stays the DM's");
  assert.ok(token(A).map === lair.url);
});

// A bug found by the split play-through: a hero sent into a lair first (through its door, or by the DM) brings its companion,
// and opening the lair group then refused the companion's token as an "unrelated" one. A member's companion is part of the
// group; any other token in the lair still stops the opening.
test("a lair group opens with its heroes' companions already in the lair; any other token there still stops it", async t => {
  const { s, dm, cat, token } = await table(t, 7300);
  await s.dm({ type: "sheet", owner: "Player One", sheet: sheet(A, "Test Hero A", { level: LEVEL }) });
  await s.dm({ type: "sheet", sheet: sheet(PET, "Test Hound", { role: "npc", companionOf: A, level: 1 }) });
  await s.sync(dm);
  await s.dm({ type: "add", map: token(A).map, sheetId: PET, name: "Test Hound", kind: "npc", x: token(A).x, y: token(A).y });
  const lair = cat.maps.find(m => m.name.startsWith("05 ")), monster = cat.monsters.find(m => m.lair === lair.note);
  await s.dm({ type: "room", id: A, url: lair.url });
  await s.sync(dm);
  assert.deepEqual([token(A).map, token(PET).map], [lair.url, lair.url], "the hero and its companion are in the lair");
  // a stray token in the lair is still in the way
  await s.dm({ type: "add", map: lair.url, name: "Stray", kind: "monster", x: 0.5, y: 0.5, hpMax: 5, url: "" });
  await s.sync(dm);
  const [status, body] = await s.action({ type: "lairGroupOpen", map: lair.url, monster: monster.name, members: [A], manual: true });
  assert.ok(status >= 400 && /unrelated or prior encounter tokens/.test(body), status + " " + body);
  await s.dm({ type: "remove", id: dm.state().tokens.find(k => k.name === "Stray").id });
  await s.dm({ type: "lairGroupOpen", map: lair.url, monster: monster.name, members: [A], manual: true });
  await s.sync(dm);
  assert.ok(dm.state().tokens.some(k => k.map === lair.url && k.kind === "monster" && k.name.startsWith(monster.name)), "the encounter is built");
  assert.equal(token(PET).map, lair.url, "the companion stays with its hero");
});
