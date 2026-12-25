// Run from repository root: node --test app/tests/halloween-elevation-play-through.test.js
// The Halloween rooms with raised and sunken ground (Phase 16G): stairs, daises, a loft, a ballroom, a lodge, a stage and an
// open grave, and three low walls. First the shipped room setups themselves: each still loads and passes the room check
// within its sight budget, every stair starts on the floor (no sheer step at its foot), and no hero arrival square, villain
// spot or place where an encounter's monsters are put down is a ledge a creature would fall from on its first move. Then a
// server of its own with the shipped campaign as its content: in every room with heights a hero walks from the floor up the
// stairs onto the raised ground and back, the player is told the ground under their own hero only, nobody falls, players
// are never sent an area's height or label, and a hero sees over a low wall that used to hide the room beyond it.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { serve, sheet } = require("./darkness-kit.js");
const { fetchTimed: fetch, actionHeaders } = require("./server-test-kit.js");
const Configuration = require("../engine/map-configuration.js");
const Elevation = require("../engine/elevation.js");
const Vision = require("../engine/vision.js");
const VisionCheck = require("../engine/vision-check.js");
const VisionRuntime = require("../engine/vision-runtime.js");

const content = path.join(__dirname, "..", "..", "campaigns", "halloween-haunted-mansion");
const json = rel => JSON.parse(fs.readFileSync(path.join(content, rel), "utf8"));
const configs = path.join(content, "content", "map-configs");
const files = fs.readdirSync(configs).filter(f => f.endsWith(".json")).sort();
const notes = fs.readdirSync(path.join(content, "Lairs")).filter(f => /^\d\d .*\.md$/.test(f)).sort();
const scenes = json("content/room-scenes.json").rooms;
const p = (x, y) => ({ x, y });
// each room setup by its file name, with its note's name and grid (the note's "Size: N x N squares"; every picture is square)
const ROOM = {};
files.forEach(f => {
  const note = notes.find(n => n.slice(0, 2) === f.slice(0, 2));
  const n = Number(fs.readFileSync(path.join(content, "Lairs", note), "utf8").match(/^Size:\s*(\d+)\s*x\s*\d+/m)[1]);
  ROOM[f] = { name: note.slice(0, -3), n, grid: { squaresAcross: n, width: n * 100, height: n * 100 }, setup: Configuration.validateEnvelope(json("content/map-configs/" + f)) };
});
const shaped = f => (ROOM[f].setup.terrain || []).filter(Elevation.shaped);
const groundAt = (f, q) => Elevation.groundAt(shaped(f), q);

// Where a hero walks in each room with heights: the first point is on the floor, then up the stairs or ramp (or straight up
// a low dais), the last point is on the raised ground. top: the ground there in whole feet, as the player is told it.
// climb: the walk has a short sheer step (a dais climbed, or the top of a diagonal stair meeting its platform).
const WALKS = [
  { file: "00-start.json", what: "west staircase", walk: [p(.16, .49), p(.16, .45), p(.16, .27)], top: 9 },
  { file: "01-banshee-phantom-courtyard.json", what: "stepped pedestal", walk: [p(.43, .36), p(.43, .30)], top: 5, climb: true },
  { file: "02-vampire-lair.json", what: "ballroom up its steps", walk: [p(.49, .38), p(.50, .36), p(.50, .31), p(.50, .20)], top: 5 },
  { file: "03-werewolf-hunting-grounds.json", what: "lodge up its steps", walk: [p(.39, .46), p(.39, .425), p(.39, .38), p(.39, .30)], top: 5 },
  { file: "04-mummy-cursed-tomb.json", what: "north stair", walk: [p(.50, .25), p(.50, .20), p(.50, .12)], top: 4 },
  { file: "05-zombie-graveyard.json", what: "raised tomb up its stair", walk: [p(.41, .42), p(.40, .37), p(.33, .285), p(.33, .20)], top: 5, climb: true },
  { file: "05-zombie-graveyard.json", what: "down the steps into the open grave", walk: [p(.58, .362), p(.62, .362), p(.655, .362), p(.69, .352)], top: -10 },
  { file: "07-witch-ritual-chamber.json", what: "north steps", walk: [p(.49, .25), p(.49, .20), p(.49, .12)], top: 5 },
  { file: "07-witch-ritual-chamber.json", what: "altar dais", walk: [p(.49, .27), p(.49, .40)], top: 3, climb: true },
  { file: "09-haunted-doll-house.json", what: "staircase landing", walk: [p(.36, .32), p(.32, .31), p(.24, .27), p(.15, .25)], top: 10 },
  { file: "12-skeleton-bone-crypt.json", what: "altar dais up its steps", walk: [p(.50, .45), p(.50, .395), p(.42, .36), p(.42, .30)], top: 5 },
  { file: "15-goblin-barracks.json", what: "loft stairs", walk: [p(.75, .52), p(.75, .47), p(.75, .32)], top: 9 },
  { file: "17-sinister-clown-tent.json", what: "stage up its stairs", walk: [p(.77, .42), p(.77, .375), p(.77, .28), p(.85, .22)], top: 5 },
  { file: "19-pumpkin-headed-monster-patch.json", what: "platform up its stair", walk: [p(.745, .40), p(.745, .355), p(.745, .275), p(.76, .20)], top: 5 },
  { file: "20-troll-cave.json", what: "wooden ramp", walk: [p(.83, .38), p(.83, .33), p(.83, .13)], top: 9 },
  { file: "20-troll-cave.json", what: "west stone steps", walk: [p(.25, .60), p(.20, .60), p(.12, .60)], top: 4 },
];
// The rooms with no raised or sunken ground: a fence crosses the Ghost Haunting Chamber's drawn steps, the courts of the
// crossroad stay level behind their low walls, the lava of the pit keeps its own rule, and the rest are level floors.
const LEVEL = ["10", "11", "13", "14", "16"];
// Low walls with a height: the Frankenstein Lab's central console, the clown tent's prop trunk, the patch's two barrels.
const LOW_WALLS = { "13-frankenstein-lab.json": [8, 9], "17-sinister-clown-tent.json": [29, 30, 31], "19-pumpkin-headed-monster-patch.json": [36, 37, 38, 39, 40, 41, 42] };

// The hero arrival squares (room-scenes.json, every x with every y) and the villain's spot in the hall.
function seeded(f) {
  const s = scenes[ROOM[f].name];
  if (!s) return [];
  const out = s.arrival ? s.arrival.y.flatMap(y => s.arrival.x.map(x => p(x, y))) : [];
  if (s.villain) out.push(p(s.villain.x, s.villain.y));
  return out;
}
// Where an encounter puts its monsters down (server.js lairGroupOpen): one at the middle of the picture, two to eight on a
// ring of 3 squares round it (4 squares for five or more), each nudged to a free square nearby.
function monsterSpots(f) {
  const cell = 1 / ROOM[f].n, out = [p(.5, .5)];
  for (const qty of [2, 3, 4, 5, 6, 7, 8]) {
    const r = qty <= 4 ? 3 : 4;
    for (let i = 0; i < qty; i++) { const a = 2 * Math.PI * i / qty; out.push(p(.5 + Math.cos(a) * cell * r, .5 + Math.sin(a) * cell * r)); }
  }
  return out;
}

test("the shipped room setups: heights load, rooms pass the room check within budget, level rooms stay level", () => {
  for (const f of files) {
    const { setup, grid, name } = ROOM[f];
    const terrain = setup.terrain || [];
    Configuration.validatePlay(setup);
    const s = scenes[name], arrival = seeded(f);
    const r = VisionCheck.check({ config: setup.vision, grid, arrival: s ? arrival.slice(0, s.arrival.x.length * s.arrival.y.length) : [], terrain });
    assert.equal(r.ok, true, f + ": " + JSON.stringify(r.findings.filter(x => x.level === "problem")));
    assert.ok(r.budget.rayTests <= Vision.LIMITS.rayTests * .8, f + ": the room keeps a fifth of its sight budget (" + r.budget.rayTests + ")");
    assert.ok(r.budget.remainingLights > 0, f + ": a light can still be added");
    // every area with a height is named, as the Map Builder shows it to the DM
    for (const a of terrain.filter(Elevation.shaped)) assert.ok(a.label && a.label.length <= 60, f + ": an area with a height has a label");
  }
  for (const n of LEVEL) {
    const f = files.find(x => x.startsWith(n));
    assert.equal(shaped(f).length, 0, f + " has no raised or sunken ground");
  }
  for (const w of WALKS) assert.ok(shaped(w.file).length > 0, w.file + " has heights");
  for (const [f, ids] of Object.entries(LOW_WALLS)) {
    const walls = ROOM[f].setup.vision.walls;
    assert.deepEqual(walls.map((w, i) => Object.hasOwn(w, "height") ? i : -1).filter(i => i >= 0), ids, f + ": the low walls");
    for (const i of ids) assert.equal(walls[i].height, 4, f + " wall " + i + " is 4 ft high");
  }
  // no other room has a wall with a height
  for (const f of files.filter(f => !LOW_WALLS[f])) assert.ok(!ROOM[f].setup.vision.walls.some(w => Object.hasOwn(w, "height")), f);
});

test("every stair and ramp starts on the floor: no sheer step at its low end", () => {
  for (const f of files) for (const a of shaped(f).filter(a => a.slope)) {
    const xs = a.points.map(q => q.x), ys = a.points.map(q => q.y);
    const box = { minX: Math.min(...xs), maxX: Math.max(...xs), minY: Math.min(...ys), maxY: Math.max(...ys) };
    const { toward, fromFt, toFt } = a.slope;
    assert.ok(toFt !== fromFt, f + " " + a.label + " rises");
    // the low end sits on the ground beside it, so stepping onto it from there is walked, not climbed or dropped
    const mid = { x: (box.minX + box.maxX) / 2, y: (box.minY + box.maxY) / 2 };
    const end = toward === "up" ? p(mid.x, box.maxY + .01) : toward === "down" ? p(mid.x, box.minY - .01) : toward === "left" ? p(box.maxX + .01, mid.y) : p(box.minX - .01, mid.y);
    const inside = toward === "up" ? p(mid.x, box.maxY - .005) : toward === "down" ? p(mid.x, box.minY + .005) : toward === "left" ? p(box.maxX - .005, mid.y) : p(box.minX + .005, mid.y);
    const w = Elevation.walk({ areas: shaped(f), from: end, to: inside });
    assert.deepEqual([w.climbFeet, w.drops], [0, []], f + " " + a.label + ": stepping onto its low end");
  }
});

test("no hero arrival, villain spot or monster's starting place is a ledge that a first move falls from", () => {
  for (const f of files) {
    const areas = shaped(f);
    if (!areas.length) continue;
    const heroes = seeded(f), spots = [...heroes, ...monsterSpots(f)];
    const centre = heroes.length ? p(heroes.reduce((n, q) => n + q.x, 0) / heroes.length, heroes.reduce((n, q) => n + q.y, 0) / heroes.length) : p(.5, .5);
    for (const at of spots) {
      const g = Elevation.groundAt(areas, at);
      assert.ok(Math.abs(g) < 10, f + ": a starting place at " + JSON.stringify(at) + " is " + g + " ft");
      // a straight move from there to where the heroes arrive, or from the heroes to it, asks the DM about no fall
      for (const [from, to] of [[at, centre], [centre, at]]) {
        const w = Elevation.walk({ areas, from, to });
        assert.equal(Elevation.fallDice(w.drops), 0, f + ": a move from " + JSON.stringify(from) + " to " + JSON.stringify(to));
      }
    }
  }
});

test("the walks on the room setups: heights as drawn, ramps walked, eyes above the raised ground", () => {
  for (const w of WALKS) {
    const areas = shaped(w.file), last = w.walk.at(-1);
    assert.equal(Math.round(groundAt(w.file, w.walk[0])), 0, w.file + " " + w.what + ": starts on the floor");
    assert.equal(Math.round(groundAt(w.file, last)), w.top, w.file + " " + w.what + ": the top");
    let climbed = 0;
    for (let i = 1; i < w.walk.length; i++) {
      const step = Elevation.walk({ areas, from: w.walk[i - 1], to: w.walk[i] });
      assert.deepEqual(step.drops, [], w.file + " " + w.what + ": no drop on the way");
      climbed += step.climbFeet;
    }
    if (w.climb) assert.ok(climbed > 0 && climbed <= 5, w.file + " " + w.what + ": a short climb (" + climbed + " ft)");
    else assert.equal(climbed, 0, w.file + " " + w.what + ": walked all the way");
    const { setup, grid } = ROOM[w.file];
    const e = VisionRuntime.prepare({ ...setup.vision, ambient: "bright" }, grid, [], setup.terrain || []);
    assert.equal(e.tokenEye({ ...last, size: 1 }), groundAt(w.file, last) + 5, w.file + ": a Medium hero's eyes on the raised ground");
  }
});

test("the Goblin Barracks loft door is in reach from the top of the stairs and from inside the loft", () => {
  const f = "15-goblin-barracks.json", { setup } = ROOM[f];
  const door = setup.vision.doors.find(d => Math.abs(d.a.y - .30) < .02 && Math.abs(d.b.y - .30) < .02 && Math.min(d.a.x, d.b.x) >= .68);
  assert.ok(door, "the loft door at the top of the stairs");
  // as the server judges a 5 ft reach (server.js reachHeightGap): the hero's height against the lowest and highest ground at the door
  const ground = [door.a, door.b].map(q => groundAt(f, q)), lo = Math.min(...ground), hi = Math.max(...ground);
  const gap = h => h < lo ? lo - h : h > hi ? h - hi : 0;
  const mid = (door.a.x + door.b.x) / 2;
  for (const at of [p(mid, .32), p(mid, .28)]) assert.ok(gap(groundAt(f, at)) <= 5, "reach from " + JSON.stringify(at) + ": " + gap(groundAt(f, at)) + " ft");
  // and from the foot of the stairs it is out of reach
  assert.ok(gap(groundAt(f, p(mid, .47))) > 5, "not from the foot of the stairs");
});

test("sight over the low walls: a hero sees past the lab console and the patch's barrel, a full wall would hide it", () => {
  const sight = (f, a, b, strip) => {
    const { setup, grid } = ROOM[f];
    const vision = strip ? { ...setup.vision, walls: setup.vision.walls.map(({ height, ...w }) => w) } : setup.vision;
    return VisionRuntime.prepare({ ...vision, ambient: "bright" }, grid, [], setup.terrain || []).lineOfSight(a, b);
  };
  for (const [f, a, b] of [["13-frankenstein-lab.json", p(.5, .37), p(.5, .54)], ["19-pumpkin-headed-monster-patch.json", p(.80, .568), p(.92, .568)]]) {
    assert.equal(sight(f, a, b, false), true, f + ": seen over the 4 ft wall");
    assert.equal(sight(f, a, b, true), false, f + ": a full-height wall hides it");
  }
});

async function table(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "vtt-hw-elev-")), data = path.join(root, "data");
  fs.mkdirSync(data);
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const s = await serve(t, { root, data, content });
  const dm = await s.screen("dm", "Test DM");
  return { s, dm, cat: dm.hello.catalog };
}

test("in play: a hero climbs the stairs of every room with heights, the player alone is told the ground, nobody falls", async t => {
  const { s, dm, cat } = await table(t);
  const A = "hero-00a", B = "hero-00b";
  await s.dm({ type: "sheet", owner: "Player One", sheet: sheet(A, "Test Hero A", { level: 3 }) });
  await s.dm({ type: "sheet", owner: "Player Two", sheet: sheet(B, "Test Hero B", { level: 3 }) });
  await s.sync(dm);
  const one = await s.screen("player", "Player One", A), two = await s.screen("player", "Player Two", B), tbl = await s.screen("player", "Table");
  const screens = [one, two, tbl];
  await s.sync(dm, ...screens);
  const tok = (screen, id) => screen.state().tokens.find(k => k.sheetId === id);
  const labels = new Set(files.flatMap(f => shaped(f).map(a => a.label)));
  const urlOf = f => cat.maps.find(m => m.name === ROOM[f].name).url;
  for (const w of WALKS) {
    const url = urlOf(w.file);
    await s.dm({ type: "room", id: A, url });
    await s.dm({ type: "room", id: B, url });
    await s.sync(dm, ...screens);
    const id = tok(dm, A).id;
    await s.dm({ type: "move", id, ...w.walk[0] });
    await s.sync(dm, ...screens);
    assert.equal(tok(dm, A).ground || 0, 0, w.file + ": on the floor");
    // up, as the player, one leg at a time: the player is told the ground under their hero
    for (let i = 1; i < w.walk.length; i++) {
      const q = w.walk[i], want = Math.round(groundAt(w.file, q));
      const [status, body] = await s.action({ type: "move", id, ...q }, "Player One", "player");
      assert.ok(status === 200 || status === 204, w.file + " " + w.what + " leg " + i + ": " + status + " " + body);
      const said = status === 200 ? JSON.parse(body).message : "";
      assert.doesNotMatch(said, /wall|blocked|cannot/i, w.file + " " + w.what + " leg " + i + ": " + said);
      // a leg that changes the ground (in whole feet) is reported; a leg on ground of the same height may be quiet
      if (want !== Math.round(groundAt(w.file, w.walk[i - 1])) || said) assert.match(said, new RegExp(want < 0 ? "you are " + -want + " ft below the main floor" : "the ground here is " + want + " ft"), w.file + " " + w.what + " leg " + i + ": " + said);
      if (!w.climb) assert.doesNotMatch(said, /climb/, w.file + " " + w.what + ": the stairs are walked");
      assert.doesNotMatch(said, /dropped/, w.file + " " + w.what + ": nothing dropped");
    }
    await s.sync(dm, ...screens);
    assert.equal(tok(one, A).ground, w.top, w.file + " " + w.what + ": Player One is told the ground under their own hero");
    assert.equal(tok(dm, A).ground, w.top, w.file + ": the DM sees it");
    for (const screen of [two, tbl]) { const k = tok(screen, A); assert.ok(!k || !("ground" in k), screen.name + " is not told another hero's ground"); }
    // the DM's ruler asks the server for the ground; a player may not
    const pts = [w.walk[0], w.walk.at(-1)].map(q => q.x + "," + q.y).join(";");
    const r = await fetch(s.base + "/api/elevation-ground?map=" + encodeURIComponent(url) + "&points=" + pts, { headers: await actionHeaders(s.base, "dm") });
    assert.equal(r.status, 200);
    assert.deepEqual((await r.json()).feet, [0, w.top], w.file + ": the DM's ruler");
    const pr = await fetch(s.base + "/api/elevation-ground?map=" + encodeURIComponent(url) + "&points=" + pts, { headers: await actionHeaders(s.base, "player", "Player One") });
    assert.ok(pr.status >= 400, "a player is not given the ground of a map: " + pr.status);
    // and back down the same way: walked, never a fall
    for (let i = w.walk.length - 2; i >= 0; i--) {
      const [status, body] = await s.action({ type: "move", id, ...w.walk[i] }, "Player One", "player");
      assert.ok(status === 200 || status === 204, w.file + " down " + i + ": " + status + " " + body);
      if (status === 200) assert.doesNotMatch(JSON.parse(body).message, /DM decides the fall/, w.file + " down");
    }
  }
  await s.sync(dm, ...screens);
  // nobody fell, and no player was sent an area's height, slope or name
  assert.equal(dm.messages.filter(m => m.type === "chat" && m.entry.fall).length, 0, "no fall request for the DM");
  for (const screen of screens) {
    assert.doesNotMatch(screen.raw, /"elevation"|"slope"|"fromFt"|"toFt"|"fall":/, screen.name + " is sent no area height");
    // (a way out of the room is a named travel point on the player's map: a stair that is also a way out keeps that name there)
    const told = screen.messages.map(m => JSON.stringify(m, (k, v) => k === "playerExits" ? undefined : v)).join("\n");
    for (const label of labels) assert.ok(!told.includes(label), screen.name + " is not sent the area name " + label);
  }
});

test("in play: with the lab's vision on, a hero sees the other hero over the 4 ft console", async t => {
  const { s, dm, cat } = await table(t);
  const A = "hero-00a", B = "hero-00b", f = "13-frankenstein-lab.json";
  await s.dm({ type: "sheet", owner: "Player One", sheet: sheet(A, "Test Hero A", { level: 3 }) });
  await s.dm({ type: "sheet", owner: "Player Two", sheet: sheet(B, "Test Hero B", { level: 3 }) });
  await s.sync(dm);
  const url = cat.maps.find(m => m.name === ROOM[f].name).url;
  await s.dm({ type: "room", id: A, url });
  await s.dm({ type: "room", id: B, url });
  await s.sync(dm);
  const tok = (screen, id) => screen.state().tokens.find(k => k.sheetId === id);
  await s.dm({ type: "move", id: tok(dm, A).id, x: .5, y: .37 });
  await s.dm({ type: "move", id: tok(dm, B).id, x: .5, y: .54 });
  const r = await fetch(s.base + "/api/map-configuration", { method: "POST", headers: { ...await actionHeaders(s.base, "dm"), "Content-Type": "application/json" }, body: JSON.stringify({ type: "toggle", url, enabled: true }) });
  assert.equal(r.status, 200, await r.text());
  const one = await s.screen("player", "Player One", A);
  await s.sync(dm, one);
  assert.ok(tok(one, B), "Player One is sent Hero B across the console");
  assert.doesNotMatch(one.raw, /"walls"|"height":4[,}]/, "a player is not sent the walls or a wall height");
});
