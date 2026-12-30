// Run from repository root: node --test app/tests/vertical-movement.test.js
// Up and down in one drawn room (engine/vertical-movement.js; docs/swimming-and-drifting.md): swimmers, those who drift in empty space and
// flyers at heights of their own, what stops them, and who sees and reaches whom.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const Vertical = require("../engine/vertical-movement.js");
const Environment = require("../engine/environment.js");
const Atlas = require("../engine/atlas.js");
const Travel = require("../engine/atlas-travel.js");
const { apiFixture, until } = require("./api-test-kit.js");
const box = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
const AIR = { medium: "air", support: "solid" }, WATER = { medium: "water", support: "none" }, SPACE = { medium: "vacuum", support: "none" };
const sea = h => h < 0 ? WATER : AIR, space = () => SPACE;

test("up and down goes foot by foot: to the surface, under a bridge, onto it, to the floor", () => {
  const rise = (from, to, more = {}) => Object.values(Vertical.rise({ from, to, around: sea, ground: -30, ...more }));
  assert.deepEqual(rise(-20, -5), [-5, "swim", ""]); assert.deepEqual(rise(-20, 15), [0, "swim", "top"]); assert.deepEqual(rise(-20, -90), [-30, null, "ground"]); assert.deepEqual(rise(-30, -29), [-29, "swim", ""]);
  const ice = { slabs: [{ underFt: -2, ft: 0 }], tall: 5 }; assert.deepEqual(rise(-20, 0, ice), [-7, "swim", "solid"], "under the ice"); assert.deepEqual(rise(-20, 0, { ...ice, tall: 10 }), [-12, "swim", "solid"]);
  const beam = { around: space, slabs: [{ underFt: 10, ft: 12 }], tall: 5, ground: 0 }; assert.deepEqual(rise(20, 0, beam), [12, null, "ground"], "on top of it"); assert.deepEqual(rise(5, 40, beam), [5, "drift", "solid"]); assert.deepEqual(rise(0, 500, { around: space, ground: 0 }), [500, "drift", ""]);
  assert.equal(Vertical.holds(AIR, 0), null); assert.equal(Vertical.holds({ medium: "air", support: "water", level: 0 }, 0), "swim"); assert.equal(Vertical.holds({ medium: "air", support: "water", level: 0 }, 1), null); assert.equal(Vertical.holds(null, 0), null);
});

test("whoever comes to a spot stays at its height where something holds it, else goes down to what does", () => {
  const settle = (height, ground, around = sea) => Object.values(Vertical.settle({ height, ground, around }));
  assert.deepEqual(settle(-20, -30), [-20, "swim", 0]); assert.deepEqual(settle(0, -30), [0, "swim", 0], "from the shore onto the water"); assert.deepEqual(settle(20, -30), [0, "swim", 20], "off a pier");
  assert.deepEqual(settle(-3, 0), [0, null, 0], "out of the water onto the shore"); assert.deepEqual(settle(10, 0), [0, null, 10]); assert.deepEqual(settle(0, 0), [0, null, 0], "zero is a height like any other"); assert.deepEqual(settle(-20, -30, () => AIR), [-30, null, 10], "out of the side of the water");
  assert.deepEqual(Vertical.floor(-30, [{ underFt: -2, ft: 0 }], 4, 5), { ground: 0, blocked: false }); assert.deepEqual(Vertical.floor(-30, [{ underFt: -2, ft: 0 }], -4, 5), { ground: -30, blocked: true });
});

test("a room below the sea has the surface as far up as it lies deep", () => {
  const room = { environment: "reef", frame: { datumId: "sea", originElevationFt: -30, axisSign: 1 } }, around = h => Environment.at(room, [.5, .5], h);
  assert.deepEqual([0, 29, 30].map(h => around(h).medium), ["water", "water", "air"]); assert.deepEqual(Vertical.rise({ from: 0, to: 90, ground: 0, around }), { at: 30, pose: "swim", stop: "top" }); assert.equal(Environment.at({ environment: "reef" }, [0, 0], 900).medium, "water");
});

test("a spot of the region map may have a height, and only a whole one", () => {
  const boards = new Map([["a", { columns: 10, rows: 10 }], ["b", { columns: 10, rows: 10 }]]), spot = (id, more) => ({ id, boardId: id, name: id, at: [0, 0], size: [1, 1], ...more });
  const map = { schemaVersion: 1, places: [], regions: [], anchors: [spot("a", { heightFt: 0 }), spot("b", { heightFt: -20 })], links: [{ id: "w", from: "a", to: "b", name: "Down", minutes: 0, party: "one" }], start: "a" };
  assert.deepEqual(Atlas.validate(map, boards), map); for (const heightFt of ["5", 1.5, 900]) { const bad = structuredClone(map); bad.anchors[0].heightFt = heightFt; assert.throws(() => Atlas.validate(bad, boards)); }
});

// The sea: 30 squares across, 600 pixels. Left of .6 the ground lies at -30 with water up to 0; right of it is the shore at 0. A sheet of ice
// lies over the top rows, a low wall 10 ft high and a whole one stand on the ground further down.
function png(size) { const b = Buffer.alloc(33); Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]).copy(b); b.writeUInt32BE(13, 8); b.write("IHDR", 12, "ascii"); b.writeUInt32BE(size, 16); b.writeUInt32BE(size, 20); return b; }
const pts = p => p.map(([x, y]) => ({ x, y })), flat = { difficultTerrain: false, obscured: false, hazard: false };
async function sea2(t, rules) {
  const names = ["01 Sea", "02 Space"], f = await apiFixture(t, { rooms: names, setup: content => { for (const n of names) fs.writeFileSync(path.join(content, "Lairs", "images", n + " map.png"), png(600)); } });
  const dm = await f.screen("dm", "Test DM"), screens = {}, [sea, space] = ["Sea", "Space"].map(n => dm.hello.catalog.maps.find(m => m.url.includes(n)).url), saved = () => JSON.parse(fs.readFileSync(f.stateFile, "utf8"));
  const head = s => ({ "x-connection": s.id, "content-type": "application/json" });
  for (const [url, vision, terrain] of [[sea, { walls: [{ a: { x: .3, y: .5 }, b: { x: .3, y: .7 }, height: 10 }, { a: { x: .3, y: .7 }, b: { x: .3, y: 1 } }] }, [{ points: pts(box(0, 0, .6, 1)), ...flat, elevation: -30 }, { points: pts(box(0, 0, .6, .2)), ...flat, elevation: 0, underFt: -2, levelId: "ice" }]], [space, { walls: [{ a: { x: .5, y: 0 }, b: { x: .5, y: 1 } }] }, []]]) {
    const had = await (await f.get("/api/map-configuration?map=" + encodeURIComponent(url), head(dm))).json();
    const configuration = { ...(had.configuration || {}), version: 1, map: url, vision: { ambient: "bright", walls: [], doors: [], windows: [], lights: [], ...vision }, doorIds: [], lightIds: [], ...(terrain.length ? { terrain } : {}) };
    const r = await f.post("/api/map-configuration", { type: "save", url, configuration, revision: had.revision }, head(dm)); assert.ok(r.status < 300, await r.text());
  }
  const atlas = { schemaVersion: 1, places: [], regions: [], anchors: [{ id: "a", boardId: "sea", name: "Down there", at: [6, 12], size: [2, 2], heightFt: -20 }, { id: "b", boardId: "space", name: "Outside", at: [2, 2], size: [1, 1], heightFt: 15 }], links: [{ id: "w", from: "a", to: "b", name: "Through the gate", minutes: 0, party: "one" }], start: "a", ...(rules ? { rules } : {}) };
  fs.writeFileSync(f.data + "/map-atlas.json", Travel.write([{ id: "p", releaseId: "atl_" + "0".repeat(32), name: "Deep", atlas, maps: { sea, space }, areas: { a: [.2, .4, .2667, .4667], b: [.0667, .0667, .1, .1] }, doors: {},
    around: { sea: { frame: { datumId: "sea", originElevationFt: 0, axisSign: 1 }, zones: [{ id: "deep", place: "water", priority: 0, points: box(0, 0, .6, 1), toFt: 0 }] }, space: { environment: "open-space", frame: { datumId: "sky", originElevationFt: 0, axisSign: 1 } } } }]));
  const act = async (who, a) => { const r = await f.post("/api/action", { ...a, connection: screens[who].id }, head(screens[who])); if (r.status === 204) return {}; const b = await r.json(); return b.error || b; }, token = who => saved().tokens.find(x => x.sheetId === "hero-" + who.toLowerCase());
  await f.action({ type: "map", url: sea });
  for (const who of ["Ada", "Brin"]) { screens[who] = await f.screen("player", who); await act(who, { type: "sheet", sheet: { id: "hero-" + who.toLowerCase(), name: who, owner: who, hp: 30, hpMax: 30, speed: 30, abil: { con: 10 } } }); await act(who, { type: "playing", id: "hero-" + who.toLowerCase() }); await until("a token", () => fs.existsSync(f.stateFile) && token(who)); }
  const put = async (who, x, y) => { await f.action({ type: "move", id: token(who).id, x, y, drag: true }); await until("put", () => Math.abs(token(who).x - x) < .01 && Math.abs(token(who).y - y) < .01); };
  const go = (who, x, y) => act(who, { type: "move", id: token(who).id, x, y }), up = (who, feet, more) => act(who, { type: "tokenFly", id: token(who).id, feet, ...more });
  const stands = async (who, want) => { let got; await until(who + " " + JSON.stringify(want), () => { const k = token(who); got = [k.fly, k.afloat]; return JSON.stringify(got) === JSON.stringify(want); }).catch(e => { throw Error(e.message + ", is " + JSON.stringify(got)); }); };
  const seen = who => (screens[who].messages.filter(m => m.state && m.state.tokens).at(-1).state.tokens);
  return { f, sea, space, saved, act, token, put, go, up, stands, seen, screens };
}

test("in the sea: off the shore onto the water, down, under the ice, over a low wall and out again", { timeout: 90000 }, async t => {
  const { put, go, up, stands, token, saved, seen } = await sea2(t);
  await put("Ada", .65, .55); assert.match((await up("Ada", 10)).message, /no flying speed/); await go("Ada", .55, .55); await stands("Ada", [0, "swim"]); assert.equal(saved().chat.filter(e => e.fall).length, 0, "no fall of 30 feet into the water");
  assert.match((await up("Ada", 15)).message, /That is the surface/); assert.match((await up("Ada", -20)).message, /swims at -20 ft/); await stands("Ada", [-20, "swim"]);
  assert.equal(seen("Ada").find(k => k.id === token("Ada").id).floats, "swim"); assert.equal(seen("Brin").find(k => k.id === token("Ada").id).floats, undefined);
  // the low wall reaches from -30 to -20: a tie at its top is over it, a foot lower is not; the whole one stops everybody
  await go("Ada", .35, .55); await go("Ada", .25, .55); await until("over the wall", () => token("Ada").x < .28); await up("Ada", -21); const before = token("Ada").x; await go("Ada", .35, .55); assert.equal(token("Ada").x, before, "the wall stands in the way"); await up("Ada", -5); await put("Ada", .25, .85); await go("Ada", .35, .85); assert.ok(token("Ada").x < .28);
  // under the ice, not through it nor into it
  await put("Ada", .25, .3); await up("Ada", -20); await go("Ada", .25, .15); await until("under the ice", () => token("Ada").y < .2); assert.match((await up("Ada", 0)).message, /Something solid/); await until("below it", () => token("Ada").fly <= -6 && token("Ada").fly >= -8);
  await go("Ada", .25, .3); await up("Ada", -3); assert.match((await go("Ada", .25, .15)).message, /Something solid/); await until("still beside the ice", () => token("Ada").y > .2);
  // the shore stands in the way of whoever swims deep, and near the surface one walks out
  await put("Ada", .55, .55); await up("Ada", -20); assert.match((await go("Ada", .65, .55)).message, /Solid ground/); await up("Ada", -3); await go("Ada", .65, .55); await stands("Ada", [undefined, undefined]); assert.ok(token("Ada").x > .6);
});

test("a diver is not shown to those above the water, nor the reverse", { timeout: 90000 }, async t => {
  const { f, put, go, up, stands, token, seen, sea, saved, screens } = await sea2(t);
  await put("Ada", .65, .4); await go("Ada", .55, .4); await stands("Ada", [0, "swim"]); await put("Brin", .7, .4);
  await f.action({ type: "add", name: "Shark", kind: "monster", x: .5, y: .4, map: sea, hp: 20, hpMax: 20 }); const shark = await until("a shark", () => saved().tokens.find(k => k.name === "Shark"));
  await f.action({ type: "tokenFly", id: shark.id, feet: -20 }); await until("deep", () => saved().tokens.find(k => k.id === shark.id).fly === -20);
  const shows = who => seen(who).some(k => k.id === shark.id); await until("hidden", () => !shows("Ada") && !shows("Brin")); assert.ok(seen("Ada").some(k => k.id === token("Brin").id), "the party sees one another");
  const n = screens.Brin.messages.length; await f.action({ type: "update", id: shark.id, name: "Old Shark" }); await new Promise(r => setTimeout(r, 200)); assert.ok(!JSON.stringify(screens.Brin.messages.slice(n)).includes("Old Shark"), "nor is its name sent"); assert.ok(!(saved().init || {})[sea], "and no fight starts with what nobody sees");
  await up("Ada", -15); await until("Ada sees it below", () => shows("Ada")); assert.ok(!shows("Brin")); assert.ok(seen("Ada").some(k => k.id === token("Brin").id));
  await f.action({ type: "tokenFly", id: shark.id, feet: 0 }); await until("at the surface", () => shows("Brin"));
});

test("in empty space one drifts to any height, stops at the hull, and arrives where the way leads", { timeout: 90000 }, async t => {
  const { put, go, up, stands, token, act, space, screens, saved } = await sea2(t, "apply");
  await put("Ada", .55, .43); await go("Ada", .55, .45);
  await put("Ada", .234, .434); await up("Ada", 0); const ways = () => ((screens.Ada.messages.filter(m => m.state).at(-1).state.playerExits || {}).exits || []).filter(x => x.travel);
  await until("too far below", () => token("Ada").fly === 0); await new Promise(r => setTimeout(r, 150)); const low = ways()[0]; assert.ok(!low || !low.near);
  await up("Ada", -20); await stands("Ada", [-20, "swim"]); const way = await until("the way", () => ways()[0]); assert.deepEqual(await act("Ada", { type: "atlasTravel", heroId: "hero-ada", id: way.travel.id, requestId: "r1" }), { went: "hero-ada" });
  await until("there", () => token("Ada").map === space); await stands("Ada", [15, "drift"]); assert.match((await up("Ada", 100)).message, /drifts at 100 ft/); await stands("Ada", [100, "drift"]);
  await go("Ada", .4, .1); await until("moved", () => token("Ada").x > .35); await stands("Ada", [100, "drift"]); await go("Ada", .6, .1); assert.ok(token("Ada").x < .5, "the hull has no top"); assert.equal(saved().chat.filter(e => e.fall).length, 0);
  assert.match((await up("Ada", null)).message, /on the ground/); await stands("Ada", [undefined, undefined]);
});

test("in a fight going down costs movement, twice as much for those who cannot swim, and depth counts for reach", { timeout: 90000 }, async t => {
  const { f, put, go, up, stands, token, sea, saved } = await sea2(t, "apply");
  await put("Ada", .65, .4); await go("Ada", .55, .4); await stands("Ada", [0, "swim"]);
  await f.action({ type: "add", name: "Shark", kind: "monster", x: .5167, y: .4, map: sea, hp: 20, hpMax: 20 }); await f.action({ type: "tokenFly", id: (await until("a shark", () => saved().tokens.find(k => k.name === "Shark"))).id, feet: 0 });
  await f.action({ type: "initRoll", map: sea });
  const turnOf = async id => { for (let i = 0; i < 6; i++) { const it = await until("the order", () => (saved().init || {})[sea]); if (it.order[it.turn].tokenId === id) return; const was = JSON.stringify([it.turn, it.round]); await f.action({ type: "initNext", map: sea }); await until("next", () => { const n = saved().init[sea]; return JSON.stringify([n.turn, n.round]) !== was; }); } };
  await turnOf(token("Ada").id); assert.match((await up("Ada", -20)).message, /only go 15 feet/); assert.match((await up("Ada", -15)).message, /swims at -15 ft/); await stands("Ada", [-15, "swim"]); assert.match((await up("Ada", -20)).message, /only go 0 feet/);
  // a creature at the surface right beside her dives before it can bite
  const shark = saved().tokens.find(k => k.name === "Shark"); assert.equal(shark.fly, 0); await turnOf(shark.id); await f.action({ type: "monsterGo", map: sea }); await until("it dived", () => saved().tokens.find(k => k.id === shark.id).fly === -15);
});
