// Run from repository root: node --test app/tests/campaign-play-through.test.js
// One play-through of every shipped room of the Halloween campaign (00 Start and the 20 lairs), each on a server of its own
// with a fresh data folder and the campaign pack as its content, read only. The DM makes Test Hero A (with a placed
// companion) and Test Hero B (without one) and sends them into the room as the game does: a lair group opened by hand
// (lairGroupOpen, manual) for a lair, the whole party moving back for the hall. Then: where they stand, the monsters
// (count, level, hit points), the call for initiative, what each player is sent with the room's vision setup off and on,
// leaving and coming back with what was explored remembered, and the sealed exits holding until the monsters are down.
// The server's dice are seeded (seeded-dice.js), so every number is known in advance.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { serve, sheet, until } = require("./darkness-kit.js");
const { fetchTimed: fetch, actionHeaders } = require("./server-test-kit.js");
const { dice, diceEnv } = require("./seeded-dice.js");
const Configuration = require("../engine/map-configuration.js");
const MapGrid = require("../engine/map-grid.js");
const VisionRuntime = require("../engine/vision-runtime.js");
const DarknessDoors = require("../engine/darkness-doors.js");
const RoomLightState = require("../engine/room-light-state.js");
const Exploration = require("../engine/exploration.js");
const LairExitSeal = require("../engine/lair-exit-seal.js");
const Scaling = require("../client/scaling.js");

const app = path.join(__dirname, "..");
const content = path.join(app, "..", "campaigns", "halloween-haunted-mansion");
const setupsDir = path.join(content, "content", "map-configs");
const scenes = JSON.parse(fs.readFileSync(path.join(content, "content", "room-scenes.json"), "utf8")).rooms;
const profiles = {};
for (const f of fs.readdirSync(path.join(app, "monster-profiles")).filter(f => f.endsWith(".json"))) {
  const p = JSON.parse(fs.readFileSync(path.join(app, "monster-profiles", f), "utf8")); profiles[Scaling.key(p.name)] = p;
}
const A = "hero-00a", B = "hero-00b", PET = "pet-00a", LEVEL = 3;
const seen = level => level === "bright" || level === "dim";
const ids = list => list.map(t => t.id).sort();
const lines = c => [...c.hello.state.chat, ...c.messages.filter(m => m.type === "chat").map(m => m.entry)].map(e => e.text || "");

// The room as the server works it out (mapVision): its grid, and its setup with nothing changed at the table.
function roomVision(room, setup, cols) {
  const g = MapGrid.createGrid(room.width, room.height, cols, room.calibration);
  const grid = g.calibrated ? { width: g.width, height: g.height, squareSizePx: g.squareSizePx, offsetXPx: g.offsetXPx, offsetYPx: g.offsetYPx } : { squaresAcross: cols, width: g.width, height: g.height };
  const config = RoomLightState.effective(DarknessDoors.effective(setup, {}), {});
  const obscured = (setup.terrain || []).filter(a => a.obscured);
  return { g, grid, config, engine: VisionRuntime.prepare(config, grid, obscured) };
}

// A failure keeps its whole story (this test failed at random twice in a busy run, and the text was lost): which step of which
// room, how long the room and that step had taken, how long the server took to start, and the end of the server's own output.
// Each step is also written as a test diagnostic, so a passing run shows where the time goes.
async function playRoom(t, file, seed) {
  const run = { file, step: "starting the server", began: Date.now(), stepBegan: Date.now(), times: [] };
  const step = name => { const now = Date.now(); run.times.push(run.step + " " + (now - run.stepBegan) + " ms"); run.step = name; run.stepBegan = now; };
  try { await playSteps(t, file, seed, run, step); }
  catch (e) {
    const now = Date.now(), out = run.server ? run.server.output.trim().split("\n").slice(-15).join("\n") : "(no server)";
    const story = `\n--- ${file}: failed in step "${run.step}" after ${now - run.stepBegan} ms (room ${now - run.began} ms; steps before: ${run.times.join(", ") || "none"})` +
      `\n--- server output (last lines):\n${out}`;
    // the reporter prints the stack, which was written with the old message: the story goes in both
    if (typeof e.stack === "string") { const at = e.stack.indexOf("\n    at "); e.stack = at < 0 ? e.stack + story : e.stack.slice(0, at) + story + e.stack.slice(at); }
    e.message += story;
    throw e;
  }
  step("done");
  t.diagnostic(file + ": " + run.times.join(", "));
}

async function playSteps(t, file, seed, run, step) {
  const setup = Configuration.validateEnvelope(JSON.parse(fs.readFileSync(path.join(setupsDir, file), "utf8")));
  const url = setup.map, sealed = LairExitSeal.exits(setup.vision).length > 0;
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "vtt-play-")), data = path.join(root, "data");
  fs.mkdirSync(data);
  const s = run.server = await serve(t, { root, data, content, env: diceEnv(seed) });
  step("the DM's screen");
  const roll = dice(seed);
  const dm = await s.screen("dm", "Test DM");
  const maps = dm.hello.catalog.maps, room = maps.find(m => m.url === url), hall = maps.find(m => m.name === "00 Start");
  assert.ok(room && hall, "the room and the hall are in the catalog");
  const isHall = room === hall, other = maps.find(m => m.name.startsWith("01 "));
  const monster = dm.hello.catalog.monsters.find(m => !m.villain && m.lair && m.lair === room.note);
  assert.equal(!!monster, !isHall, "every lair has its monster, the hall none");
  const cols = room.cols || 30, v = roomVision(room, setup, cols);
  const mine = () => dm.state().tokens.filter(k => k.map === url);
  const token = id => dm.state().tokens.find(k => k.sheetId === id);
  const foes = () => mine().filter(k => k.kind === "monster" || k.kind === "villain");
  const heroRooms = () => dm.state().sheets.filter(sh => !sh.role).map(sh => sh.room);
  const config = async enabled => {
    const r = await fetch(s.base + "/api/map-configuration", { method: "POST", headers: { ...await actionHeaders(s.base, "dm"), "Content-Type": "application/json" }, body: JSON.stringify({ type: "toggle", url, enabled }) });
    assert.equal(r.status, 200, "vision " + enabled + ": " + await r.text());
  };

  step("the heroes and their screens");
  // the heroes, made by the DM for two players; they walk into the hall. Hero A's companion is placed beside A.
  await s.dm({ type: "sheet", owner: "Player One", sheet: sheet(A, "Test Hero A", { level: LEVEL }) });
  await s.dm({ type: "sheet", owner: "Player Two", sheet: sheet(B, "Test Hero B", { level: LEVEL }) });
  await s.dm({ type: "sheet", sheet: sheet(PET, "Test Hound", { role: "npc", companionOf: A, level: 1 }) });
  await s.sync(dm);
  await s.dm({ type: "add", map: hall.url, sheetId: PET, name: "Test Hound", kind: "npc", x: token(A).x, y: token(A).y });
  const one = await s.screen("player", "Player One", A), two = await s.screen("player", "Player Two", B);
  await s.sync(dm, one, two);
  assert.deepEqual(heroRooms(), [hall.url, hall.url]);
  assert.equal(token(PET).map, hall.url);

  step("into the room");
  // ----- into the room -----
  let qty = 0;
  const enter = async () => {
    if (isHall) { await s.dm({ type: "map", url: other.url }); await s.dm({ type: "map", url: hall.url }); }
    else await s.dm({ type: "lairGroupOpen", map: url, monster: monster.name, members: [A, B], manual: true });
    await s.sync(dm, one, two);
    assert.deepEqual(heroRooms(), [url, url], "both heroes are in " + room.name);
  };
  await enter();
  // where they stand: Hero A on the first arrival square, the companion beside A, Hero B on the next free one
  const arrival = scenes[room.name] && scenes[room.name].arrival;
  assert.ok(arrival, "the room has arrival squares");
  const squares = v.g.arrivalCandidates(arrival), near = (p, q) => Math.abs(p.x - q.x) < 1e-9 && Math.abs(p.y - q.y) < 1e-9;
  const arrived = () => {
    const a = token(A), b = token(B), pet = token(PET);
    assert.ok(near(a, squares[0]), "Test Hero A on the first arrival square");
    assert.equal(pet.map, url, "the companion came along");
    const sq = p => v.g.arrivalSquare(p);
    assert.ok(Math.max(Math.abs(sq(pet).col - sq(a).col), Math.abs(sq(pet).row - sq(a).row)) === 1, "the companion stands next to Test Hero A");
    assert.ok(near(b, squares.find(p => v.g.isFree(p, [a, pet]))), "Test Hero B on the next free arrival square");
  };
  arrived();

  step("the monsters");
  // the monsters: d4 of the lair's own, hidden, at the party's level
  if (isHall) assert.equal(foes().length, 0, "nobody to fight in the hall");
  else {
    qty = roll.int(1, 5); roll.int(1, 7); // d4 how many, d6 twist
    const stats = Scaling.build(profiles[Scaling.key(monster.name)], LEVEL), list = foes();
    assert.equal(list.length, qty, "d4 = " + qty + " monsters");
    assert.deepEqual(list.map(k => k.name), qty > 1 ? list.map((_, i) => monster.name + " " + (i + 1)) : [monster.name]);
    for (const k of list) { assert.equal(k.hidden, true); assert.equal(k.hpMax, stats.hp); assert.equal(k.hp, stats.hp); }
    const lair = decodeURI(monster.lair).replace(/^.*\/|\.md$/g, "");
    assert.ok(lines(dm).some(x => x.startsWith(`🔒 Encounter in ${lair} (L ${LEVEL}): d4 = ${qty} × ${monster.name}, each ${stats.hp} HP`)), "the DM's secret summary");
    for (const p of [one, two]) assert.ok(!p.state().tokens.some(k => k.kind === "monster"), "hidden monsters are not sent to " + p.name);
  }
  assert.equal(dm.state().campaign.L, LEVEL);

  step("the call for initiative");
  // ----- the call for initiative: the heroes wait for their players, everyone else is rolled -----
  await s.dm({ type: "initAsk", map: url });
  await s.sync(dm, one, two);
  const it = dm.state().init[url];
  assert.equal(it.waiting, true);
  assert.equal(it.order.length, qty + 3);
  const group = {}; // identical monsters ("Vampire 1", "Vampire 2") act together, on the first one's roll
  for (const k of mine()) {
    const o = it.order.find(o => o.tokenId === k.id);
    if (k.sheetId === A || k.sheetId === B) assert.deepEqual([o.pending, o.value], [true, null], k.name + " waits for its player");
    else {
      const die = roll.int(1, 21), kind = k.name.replace(/ \d+$/, "") + "|" + o.mod;
      assert.equal(o.die, foes().includes(k) ? group[kind] ??= die : die, k.name + " is rolled with the seeded dice");
    }
  }
  assert.ok(lines(dm).some(x => /^Roll initiative! Waiting for: /.test(x) && x.includes("Test Hero A") && x.includes("Test Hero B")));
  for (const p of [one, two]) {
    const order = p.state().init[url].order;
    assert.deepEqual(order.filter(o => o.pending).map(o => o.name).sort(), ["Test Hero A", "Test Hero B"], p.name + " is asked to roll");
    assert.ok(!order.some(o => foes().some(k => k.id === o.tokenId)), p.name + " is not told of hidden monsters");
  }

  step("vision");
  // ----- vision: a monster where neither hero can see it (the Lurker), and one of the room's own monsters revealed -----
  // In the hall every square is in sight of the arrival squares: there the Lurker stands on the first free square and is seen.
  const origins = [token(A), token(B)].map(k => ({ position: { x: k.x, y: k.y }, darkvisionFeet: 0 }));
  let dark, spot;
  for (let row = 0; row <= v.g.lastRow && !dark; row++) for (let col = 0; col <= v.g.lastCol && !dark; col++) {
    const p = v.g.arrivalSquareToPoint(col, row);
    if (!v.g.isFree(p, mine())) continue;
    spot = spot || p;
    if (!origins.some(o => seen(v.engine.classify(o, p)))) dark = p;
  }
  assert.ok(dark || isHall, "a square neither hero can see");
  if (!dark) t.diagnostic("every square of " + room.name + " is in sight of both heroes");
  await s.dm({ type: "add", map: url, name: "Lurker", kind: "monster", x: (dark || spot).x, y: (dark || spot).y, hpMax: 10, url: "" });
  if (!isHall) await s.dm({ type: "update", id: foes()[0].id, hidden: false });
  await s.sync(dm, one, two);
  const lurker = mine().find(k => k.name === "Lurker");
  const unrevealed = foes().filter(k => k.hidden).map(k => k.id); // never shown to the players, so never sent to them
  assert.equal(unrevealed.length, isHall ? 0 : qty - 1);
  const sent = p => p.state().tokens.filter(k => k.map === url);
  // off: every hero and companion, and no monster but one the group has in view (monsters-in-view.test.js); never a hidden one
  for (const p of [one, two]) {
    assert.equal("sight" in p.state(), false);
    const shown = mine().filter(k => !k.hidden), got = ids(sent(p));
    assert.ok(got.every(id => ids(shown).includes(id)), p.name + " with vision off: nothing hidden");
    assert.ok(ids(shown.filter(k => !foes().some(m => m.id === k.id))).every(id => got.includes(id)), p.name + " with vision off: everyone else");
  }
  // on: only what the hero sees, its own and its companion; never the Lurker, never a hidden token
  await config(true);
  await s.sync(dm, one, two);
  const viewers = { [one.name]: { heroId: A, darkvisionFeet: 0, companionIds: [PET] }, [two.name]: { heroId: B, darkvisionFeet: 0, companionIds: [] } };
  const expected = p => VisionRuntime.visibleTokensFor({ config: v.config, grid: v.grid, tokens: mine(), viewer: viewers[p.name], heroes: [], isDM: false, enabled: true, engine: v.engine });
  for (const p of [one, two]) {
    const list = sent(p);
    assert.ok(p.state().sight, p.name + " is sent its sight");
    assert.deepEqual(ids(list), ids(expected(p)), p.name + " with vision on");
    assert.equal(list.some(k => k.id === lurker.id), !dark, p.name + (dark ? " is not sent the Lurker" : " sees the Lurker"));
    assert.ok(!list.some(k => mine().find(m => m.id === k.id).hidden), p.name + " is not sent a hidden token");
    assert.ok(list.some(k => k.sheetId === viewers[p.name].heroId), p.name + " is sent its own hero");
  }
  assert.ok(sent(one).some(k => k.sheetId === PET), "Player One is sent the companion");
  const before = {};
  for (const p of [one, two]) {
    before[p.name] = Exploration.decode(p.state().explored, v.grid);
    assert.ok(Exploration.count(before[p.name]) > 0, p.name + " has explored part of the room");
  }

  step("leaving");
  // ----- leaving: sealed exits hold while a monster stands; a room without them can be left at any time -----
  const away = isHall ? other : hall;
  if (sealed) {
    const [status, text] = await s.action({ type: "map", url: away.url });
    assert.equal(status, 200); assert.equal(JSON.parse(text).message, LairExitSeal.MESSAGE);
    await s.sync(dm, one, two);
    assert.deepEqual(heroRooms(), [url, url], "the seal holds");
    assert.ok(lines(one).includes(LairExitSeal.MESSAGE), "Player One is told");
    for (const k of foes()) await s.dm({ type: "update", id: k.id, hp: 0 });
    await s.dm({ type: "initEnd", map: url, removeDefeated: true });
  } else {
    assert.ok(foes().some(k => k.hp > 0), "a monster still stands");
    await s.dm({ type: "initEnd", map: url });
  }
  assert.deepEqual(await s.action({ type: "map", url: away.url }), [204, ""], "leaving " + room.name);
  await s.sync(dm, one, two);
  assert.deepEqual(heroRooms(), [away.url, away.url]);
  assert.equal(token(PET).map, away.url);

  // the lair is cleared before the next group is opened there, as the game asks
  if (!sealed && !isHall) {
    for (const k of foes()) await s.dm({ type: "update", id: k.id, hp: 0 });
    await s.dm({ type: "removeDefeated", map: url });
  }

  step("coming back");
  // ----- and back: the room remembers what each hero explored -----
  await enter();
  arrived();
  if (!isHall) {
    const again = roll.int(1, 5);
    assert.equal(foes().length, again, "the second visit: d4 = " + again);
    assert.equal(dm.state().visits[decodeURI(monster.lair).replace(/^.*\/|\.md$/g, "")].count, 2, "a repeat visit");
    if (sealed) {
      const [status, text] = await s.action({ type: "map", url: hall.url });
      assert.equal(status, 200); assert.equal(JSON.parse(text).message, LairExitSeal.MESSAGE, "sealed again on the second visit");
    }
  }
  await s.sync(dm, one, two);
  for (const p of [one, two]) {
    await until(p.name + " is sent what was explored", () => p.state().explored);
    const now = Exploration.decode(p.state().explored, v.grid);
    assert.equal(Exploration.encode(Exploration.union(now, before[p.name])), Exploration.encode(now), p.name + " still has everything explored before");
    for (const id of unrevealed) assert.ok(!p.raw.includes(id), p.name + " was never sent a monster the DM kept hidden");
  }
}

const files = fs.readdirSync(setupsDir).filter(f => f.endsWith(".json")).sort();
test("the campaign ships 21 rooms", () => assert.equal(files.length, 21));
for (const [i, file] of files.entries()) test("play-through: " + file.replace(/\.json$/, ""), t => playRoom(t, file, 1000 + i));
