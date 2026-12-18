// Run from repository root: node --test app/tests/elevation-ruler.test.js
// Phase 16C, the 3D ruler: the arithmetic (flat, height, rules and geometric distance), the ruler on the DM's and a player's
// screen (token heights, the DM's ground under empty squares, nothing leaked to a player), the server's ground answer for the
// DM's ruler, and the within-5-feet test and the door and light-switch reach with height. Rules distance (owner approved,
// 2026-12-17): the longer of the flat grid distance and the height difference; the geometric distance is shown alongside.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const RulerCore = require("../client/ruler-core");

const client = path.join(__dirname, "..", "client");
const server = fs.readFileSync(path.join(__dirname, "..", "server.js"), "utf8").replace(/\r/g, "");
// 1000 x 1000 picture, 50 pixel squares: 20 squares of 5 feet across
const plain = { width: 1000, height: 1000, squareSizePx: 50, offsetXPx: 0, offsetYPx: 0 };
const at = (col, row) => ({ x: col * 50 + 25, y: row * 50 + 25 });

// ---------- the arithmetic ----------
test("the rules distance is the longer of flat and height; the geometric one is the straight line", () => {
  assert.equal(RulerCore.rulesFeet(40, 30), 40);
  assert.equal(RulerCore.rulesFeet(40, -30), 40, "down counts as up");
  assert.equal(RulerCore.rulesFeet(10, 35), 35, "straight up a cliff: the height");
  assert.equal(RulerCore.geometricFeet(40, 0, 30), 50);
  assert.equal(RulerCore.geometricFeet(30, 40, 0), 50);
  assert.equal(Math.round(RulerCore.geometricFeet(20, 20, 20)), 35);
});

test("a ledge 30 ft up and 40 ft away: 40 flat, 30 down, 40 rules, 50 geometric", () => {
  const m = RulerCore.measure3d(plain, at(10, 10), at(2, 10), { fromFt: 30, toFt: 0 });
  assert.equal(m.flatFeet, 40); assert.equal(m.heightFeet, -30); assert.equal(m.rulesFeet, 40); assert.equal(m.geometricFeet, 50);
  assert.equal(m.label, "40 ft flat (8 squares) · 30 ft down · 40 ft rules · 50 ft geometric");
  const up = RulerCore.measure3d(plain, at(2, 10), at(10, 10), { fromFt: 0, toFt: 30 });
  assert.equal(up.label, "40 ft flat (8 squares) · 30 ft up · 40 ft rules · 50 ft geometric");
  // a diagonal: 4 squares across and 4 down is 20 ft by the grid, about 28 ft in a straight line, and 20 ft up on top of that
  const diagonal = RulerCore.measure3d(plain, at(0, 0), at(4, 4), { fromFt: 0, toFt: 20 });
  assert.equal(diagonal.label, "20 ft flat (4 squares) · 20 ft up · 20 ft rules · 35 ft geometric");
  // straight up: no flat distance at all
  assert.equal(RulerCore.measure3d(plain, at(3, 3), at(3, 3), { fromFt: 0, toFt: 25 }).label, "0 ft flat (0 squares) · 25 ft up · 25 ft rules · 25 ft geometric");
  assert.equal(RulerCore.measure3d(plain, at(3, 3), at(4, 3), { fromFt: 0, toFt: 10 }).label, "5 ft flat (1 square) · 10 ft up · 10 ft rules · 11 ft geometric");
});

test("with no height, or both ends level, the line is exactly today's", () => {
  for (const heights of [undefined, {}, { fromFt: 0, toFt: 0 }, { fromFt: 30, toFt: 30 }, { fromFt: 0, toFt: undefined }, { fromFt: undefined, toFt: undefined },
    { fromFt: 0, toFt: null }, { fromFt: null, toFt: null }, { fromFt: null, toFt: 0 }]) {
    const flat = RulerCore.measure(plain, at(1, 1), at(7, 3)), m = RulerCore.measure3d(plain, at(1, 1), at(7, 3), heights);
    assert.equal(m.label, flat.label, JSON.stringify(heights)); assert.equal(m.label, "30 ft (6 squares)");
    assert.equal(m.rulesFeet, 30); assert.equal(m.feet, 30); assert.deepEqual([m.from, m.to], [flat.from, flat.to]);
  }
  assert.equal(RulerCore.measure3d(null, at(1, 1), at(2, 2), { fromFt: 0, toFt: 10 }), null);
});

test("an end whose height this screen may not know says so only when the other end is known to be off the ground", () => {
  assert.equal(RulerCore.measure3d(plain, at(10, 10), at(2, 10), { fromFt: 30, toFt: null }).label, "40 ft (8 squares) · height unknown");
  assert.equal(RulerCore.measure3d(plain, at(10, 10), at(2, 10), { fromFt: null, toFt: 15 }).label, "40 ft (8 squares) · height unknown");
  assert.equal(RulerCore.measure3d(plain, at(10, 10), at(2, 10), { fromFt: 30, toFt: undefined }).label, "40 ft (8 squares)", "still being asked: flat for now");
  assert.equal(RulerCore.measure3d(plain, at(10, 10), at(2, 10), { fromFt: 0, toFt: null }).label, "40 ft (8 squares)", "a flat map looks as before");
});

// ---------- the ruler on a screen ----------
// A page with stand-ins: tokens in state, the DM's ground answer from fetchGround(points) (an array of feet, or null).
function page({ dm = true, tokens = [], owner = "Player One", fetchGround = () => null } = {}) {
  const p = { fetched: [] };
  const element = id => {
    const attrs = {}, el = { id, style: {}, children: [], listeners: [], attrs, textContent: "",
      setAttribute(k, v) { attrs[k] = String(v); }, classList: { toggle() {}, contains: () => false },
      addEventListener(type, fn, capture) { el.listeners.push({ type, fn, capture }); },
      appendChild(child) { el.children.push(child); }, setPointerCapture() {},
      getBoundingClientRect: () => ({ left: 0, top: 0, width: 1000, height: 1000, right: 1000, bottom: 1000 }) };
    return el;
  };
  p.el = Object.fromEntries(["stage", "map", "rulerBtn", "mapEditorOpen", "gridClickStart", "sheet"].map(id => [id, element(id)]));
  p.el.sheet.hidden = true;
  const ctx = vm.createContext({
    console, Promise, setTimeout: undefined,
    $: sel => p.el[sel.slice(1)], W: () => 1000, Hh: () => 1000, viewMap: () => "/m", isDM: () => dm,
    me: { role: dm ? "dm" : "player", name: dm ? "Test DM" : owner }, connection: "c-1",
    state: { tokens }, flyOwner: t => t.owner === owner,
    currentMapGrid: () => ({ squareSizePx: 50, offsetXPx: 0, offsetYPx: 0 }),
    fetch: async url => {
      p.fetched.push(url);
      const points = decodeURIComponent(url.split("points=")[1]).split(";");
      return { ok: true, json: async () => ({ map: "/m", feet: fetchGround(points) }) };
    },
    document: { createElement: tag => element(tag), createElementNS: (ns, tag) => element(tag), addEventListener() {} },
  });
  for (const file of ["ruler-core.js", "ruler.js"]) vm.runInContext(fs.readFileSync(path.join(client, file), "utf8"), ctx);
  const fire = (type, x, y) => {
    const e = { type, clientX: x, clientY: y, pointerType: "mouse", button: 0, pointerId: 1, target: { closest: () => null }, preventDefault() {}, stopImmediatePropagation() { e.stopped = true; } };
    for (const l of p.el.stage.listeners.filter(l => l.type === type)) { if (e.stopped) break; l.fn(e); }
  };
  p.measure = async (from, to) => {
    if (!ctx.Ruler.isOn()) p.el.rulerBtn.onclick();
    fire("pointerdown", from.x, from.y); fire("pointermove", to.x, to.y);
    for (let i = 0; i < 5; i++) await new Promise(r => setImmediate(r)); // the DM's ground answer comes back
    const label = p.el.stage.children.find(c => c.attrs.id === "rulerLabel").textContent;
    fire("pointerup", to.x, to.y);
    return label.split("\n").join(" · ");
  };
  return p;
}
// a token whose centre is on square col,row of the 1000 pixel picture
const token = (id, col, row, more) => ({ id, name: id, map: "/m", x: (col * 50 + 25) / 1000, y: (row * 50 + 25) / 1000, size: 1, ...more });

test("the DM measures from a token on a 30 ft ledge to one on the floor 40 ft away: 40 / 30 / 50", async () => {
  const p = page({ tokens: [token("Ledge", 10, 10, { ground: 30 }), token("Floor", 2, 10)] });
  assert.equal(await p.measure(at(10, 10), at(2, 10)), "40 ft flat (8 squares) · 30 ft down · 40 ft rules · 50 ft geometric");
  assert.deepEqual(p.fetched, [], "two tokens: their heights are on the tokens, nothing is asked");
});

test("a flying token's height is its flying height, for the DM and for a player", async () => {
  const tokens = [token("Bat", 4, 4, { fly: 20 }), token("Mine", 0, 4, { owner: "Player One", ground: 0 })];
  for (const dm of [true, false]) {
    const p = page({ dm, tokens });
    assert.equal(await p.measure(at(0, 4), at(4, 4)), "20 ft flat (4 squares) · 20 ft up · 20 ft rules · 28 ft geometric", dm ? "DM" : "player");
    assert.deepEqual(p.fetched, []);
  }
  // a token flying above a ledge 10 ft high: the flying height counts, not the ground under it
  const q = page({ tokens: [token("Bat", 4, 4, { fly: 40, ground: 10 }), token("Floor", 0, 4)] });
  assert.match(await q.measure(at(0, 4), at(4, 4)), / · 40 ft up · /);
});

test("the DM's ruler asks for the ground under an empty square, and a map with no heights looks as before", async () => {
  const p = page({ tokens: [token("Floor", 2, 10)], fetchGround: points => points.map(pt => Number(pt.split(",")[0]) > .5 ? 30 : 0) });
  assert.equal(await p.measure(at(2, 10), at(10, 10)), "40 ft flat (8 squares) · 30 ft up · 40 ft rules · 50 ft geometric");
  assert.equal(p.fetched.length, 1);
  assert.match(p.fetched[0], /^\/api\/elevation-ground\?map=%2Fm&points=0\.52500%2C0\.52500$/, "only the empty end, as picture fractions");
  assert.equal(await p.measure(at(2, 10), at(10, 10)), "40 ft flat (8 squares) · 30 ft up · 40 ft rules · 50 ft geometric");
  assert.equal(p.fetched.length, 1, "kept while measuring stays on");
  const flat = page({ tokens: [token("Floor", 2, 10)], fetchGround: () => null });
  assert.equal(await flat.measure(at(2, 10), at(10, 10)), "40 ft (8 squares)");
  assert.equal(await flat.measure(at(1, 1), at(7, 3)), "30 ft (6 squares)");
  assert.equal(flat.fetched.length, 1, "a map with no heights is asked about once");
});

test("a player's ruler never asks for ground and never shows a height it was not sent", async () => {
  // Player One's own hero on a 30 ft ledge (its ground was sent), a goblin standing somewhere (no ground was sent)
  const tokens = [token("Mine", 10, 10, { owner: "Player One", ground: 30 }), token("Goblin", 2, 10)];
  const p = page({ dm: false, tokens });
  assert.equal(await p.measure(at(10, 10), at(2, 10)), "40 ft (8 squares) · height unknown");
  assert.equal(await p.measure(at(10, 10), at(2, 14)), "40 ft (8 squares) · height unknown", "to an empty square");
  assert.equal(await p.measure(at(2, 10), at(2, 14)), "20 ft (4 squares)", "neither end known: as today");
  assert.deepEqual(p.fetched, [], "a player's screen asks the server for nothing");
  // another player's hero: its ground is not this player's to know even if it were on the token
  const other = page({ dm: false, owner: "Player Two", tokens });
  assert.equal(await other.measure(at(10, 10), at(2, 10)), "40 ft (8 squares)");
  // on the ground at 0 ft (no ground sent at 0), a flat map looks exactly as before
  const flat = page({ dm: false, tokens: [token("Mine", 10, 10, { owner: "Player One" }), token("Goblin", 2, 10)] });
  assert.equal(await flat.measure(at(10, 10), at(2, 10)), "40 ft (8 squares)");
});

// ---------- the server: within 5 feet and reach with height ----------
const between = (a, b) => { const i = server.indexOf(a), j = server.indexOf(b, i + a.length); assert.ok(i >= 0 && j > i, a); return server.slice(i, j); };
const Elevation = require("../engine/elevation");
const box = (x, y, w, h) => [{ x, y }, { x: x + w, y }, { x: x + w, y: y + h }, { x, y: y + h }];
const LEDGE = { points: box(.5, .3, .2, .5), difficultTerrain: false, obscured: false, hazard: false, elevation: 30 };
function serverPart(areas) {
  const within = (v, lo, hi, d) => Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d;
  const elevationAreas = () => areas;
  const tokenGround = t => areas.length ? Math.round(Elevation.groundAt(areas, { x: t.x, y: t.y })) : 0;
  const room = { url: "/m", width: 1000, height: 1000 };
  const placementGrid = () => ({ width: 1000, height: 1000, squareSizePx: 50 });
  return new Function("Elevation", "within", "elevationAreas", "tokenGround", "validMap", "catalog", "placementGrid", "state",
    between("// ---------- the 3D ruler and reach with height", "// ---------- end of the 3D ruler block") +
    between("// Whether two tokens are within 5 feet", "// a d20 roll under") + "\nreturn {withinFive,heightGap,reachHeightGap,heightReach,elevationGround};")(
    Elevation, within, elevationAreas, tokenGround, url => url === "/m", () => ({ maps: [room] }), placementGrid, { grid: {} });
}

test("within 5 feet counts height: a token on a ledge is not next to one below it; with no heights nothing changes", () => {
  const flat = serverPart([]), ledge = serverPart([LEDGE]);
  const below = { map: "/m", x: .475, y: .525, size: 1 }, onLedge = { map: "/m", x: .525, y: .525, size: 1 };
  assert.equal(flat.withinFive(below, onLedge), true, "side by side on a flat map");
  assert.equal(ledge.withinFive(below, onLedge), false, "30 ft apart in height");
  assert.equal(ledge.withinFive({ ...below, fly: 25 }, onLedge), true, "flying up to the ledge's edge: 5 ft below it");
  assert.equal(ledge.withinFive({ ...below, fly: 24 }, onLedge), false);
  assert.equal(flat.withinFive(below, { ...below, x: .575 }), false, "two squares apart on the flat, as before");
  assert.equal(flat.withinFive(below, { ...below, fly: 5 }), true, "a creature flying 5 ft over another");
  assert.equal(flat.withinFive(below, { ...below, fly: 10 }), false);
  assert.equal(flat.withinFive(below, { ...below, map: "/other" }), null, "another map: cannot be told, as before");
});

test("a door or a light switch is in reach only within 5 ft of the ground at it", () => {
  const flat = serverPart([]), ledge = serverPart([LEDGE]);
  const door = [{ x: .45, y: .45 }, { x: .45, y: .55 }], hero = { map: "/m", x: .475, y: .5, size: 1 };
  assert.equal(flat.reachHeightGap(hero, "/m", door), 0);
  assert.equal(flat.heightReach({ ...hero, fly: 5 }, "/m", door), true);
  assert.equal(flat.heightReach({ ...hero, fly: 6 }, "/m", door), false);
  const up = { ...hero, x: .525 }; // on the ledge, 30 ft
  assert.equal(ledge.reachHeightGap(up, "/m", door), 30);
  assert.equal(ledge.heightReach(up, "/m", door), false);
  // a door in the ledge's edge: its ends are on the ledge's border (30 ft) and its middle too; one end down on the floor gives a
  // span from 0 to 30, and anything standing in that span reaches it
  const edge = [{ x: .5, y: .2 }, { x: .5, y: .4 }];
  assert.equal(ledge.reachHeightGap(hero, "/m", edge), 0);
  assert.equal(ledge.reachHeightGap(up, "/m", edge), 0);
  assert.equal(ledge.reachHeightGap({ ...up, fly: 40 }, "/m", edge), 10);
});

test("the ground answer for the DM's ruler: whole feet, null for a map with no elevation, points checked", () => {
  const ledge = serverPart([LEDGE]), flat = serverPart([]);
  assert.deepEqual(ledge.elevationGround("/m", "0.6,0.5;0.2,0.5"), { map: "/m", feet: [30, 0] });
  assert.deepEqual(flat.elevationGround("/m", "0.6,0.5"), { map: "/m", feet: null });
  for (const bad of ["", "2,0.5", "0.5", "a,b", "0.5,0.5,0.5", Array(65).fill("0.5,0.5").join(";")]) assert.throws(() => ledge.elevationGround("/m", bad), Error, JSON.stringify(bad).slice(0, 30));
  assert.throws(() => ledge.elevationGround("/nope", "0.5,0.5"), /Unknown map/);
});

// ---------- the server, running ----------
test("in play: only the DM is told the ground under points; a hero on a ledge cannot work the door below it", async t => {
  const { DM, HALL, room, fixture, until } = require("./darkness-kit");
  const { fetchTimed: fetch } = require("./server-test-kit");
  // the hall's door is at x .5 from y .4 to .6; a 30 ft ledge beside it on the left, from y .3 to .5, short of the door
  const ledge = { ...LEDGE, points: box(.3, .3, .19, .2), label: "Secret balcony" };
  const f = await fixture(t, { configuration: { ...room("closed"), terrain: [ledge] } });
  const ask = (headers, points = "0.4,0.4;0.1,0.5") => fetch(f.base + "/api/elevation-ground?map=" + encodeURIComponent(HALL) + "&points=" + points, { headers });
  let r = await ask(DM);
  assert.equal(r.status, 200); assert.deepEqual(await r.json(), { map: HALL, feet: [30, 0] });
  r = await ask({ "X-Role": "player", "X-Name": "Player One" });
  assert.equal(r.status, 403, "a player is never told the ground away from their own tokens");
  assert.equal((await ask(DM, "5,5")).status, 400);
  const { one } = await f.players();
  const marker = () => ((one.messages.map(m => m.playerDoors || (m.state && m.state.playerDoors)).filter(Boolean).at(-1) || { markers: [] }).markers[0] || {});
  const id = f.token("Hero A").id;
  // beside the door, up on the ledge: out of reach, and opening it is refused quietly
  await f.move("Hero A", .475, .425);
  await f.sync(one, f.watcher);
  assert.equal(f.token("Hero A").ground, 30);
  await until("the door is out of reach from the ledge", () => marker().handle && marker().tokenId === undefined);
  await f.action({ type: "playerDoor", connection: one.id, map: HALL, handle: marker().handle, tokenId: id, state: "open" }, "Player One", "player");
  await f.sync(one, f.watcher);
  assert.equal(marker().state, "closed");
  // beside the door on the floor: in reach, and it opens
  await f.move("Hero A", .475, .575);
  await f.sync(one, f.watcher);
  assert.ok(!("ground" in f.token("Hero A")));
  await until("the door is in reach from the floor", () => marker().tokenId === id);
  await f.action({ type: "playerDoor", connection: one.id, map: HALL, handle: marker().handle, tokenId: id, state: "open" }, "Player One", "player");
  await until("the door opens", () => marker().state === "open");
  assert.doesNotMatch(one.raw, /Secret balcony|"elevation"|"terrain"/, "no area data reached the player");
});
