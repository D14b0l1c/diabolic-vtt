// Run from repository root: node --test app/tests/region-maps.test.js
// The region map (engine/atlas.js) and going from one drawn room to another (engine/atlas-travel.js; docs/region-maps.md): what is
// refused, who arrives where, what players are told, and a journey from a pier to a reef and back with no DM.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const zlib = require("node:zlib");
const Atlas = require("../engine/atlas.js");
const Travel = require("../engine/atlas-travel.js");
const Geometry = require("../engine/scene-geometry.js");
const { apiFixture, until } = require("./api-test-kit.js");

const T = Geometry.TICKS, GRID = new Map([["pier", { columns: 10, rows: 10 }], ["reef", { columns: 10, rows: 10 }]]);
const COAST = (pier = "pier", reef = "reef", more = {}) => ({ schemaVersion: 1,
  places: [{ id: "coast", kind: "region", name: "The Coast", discovery: "known" }, { id: "harbor", parentId: "coast", kind: "building", name: "Old Pier", discovery: "visit", boardId: pier },
    { id: "deep", parentId: "coast", kind: "ocean", name: "Coral Reef", discovery: "visit", boardId: reef }],
  regions: [{ id: "r1", overviewId: "coast", placeId: "harbor", points: [[100, 100], [300, 100], [300, 300]] }, { id: "r2", overviewId: "coast", placeId: "deep", points: [[500, 500], [900, 500], [900, 900], [500, 900]] }],
  anchors: [{ id: "ladder", boardId: pier, name: "Ladder", at: [8, 4], size: [1, 2] }, { id: "upper-water", boardId: reef, name: "Upper water", at: [1, 1], size: [2, 1] }],
  links: [{ id: "dive", from: "ladder", to: "upper-water", name: "Dive to the reef", minutes: 1, party: "one", secret: true }, { id: "climb", from: "upper-water", to: "ladder", name: "Climb the ladder", minutes: 90, party: "together" }],
  start: "ladder", ...more });
const code = make => { try { make(); } catch (e) { return e.code; } return null; };

test("a region map that does not hold together is refused", () => {
  const good = COAST(), check = change => { const a = structuredClone(good); change(a); return code(() => Atlas.validate(a, GRID)); };
  assert.deepEqual(Atlas.validate(good, GRID), good); assert.equal(code(() => Atlas.validate(Atlas.EMPTY, new Map())), null);
  for (const [want, change] of [["BAD_VERSION", a => { a.schemaVersion = 2; }], ["BAD_INSIDE", a => { a.places[0].parentId = "deep"; }], ["NO_PLACE", a => { a.places[1].parentId = "nowhere"; }], ["TWICE", a => { a.places[2].boardId = "pier"; }],
    ["BAD_ID", a => { a.links[0].id = "deep"; }], ["NO_BOARD", a => { a.anchors[0].boardId = "moon"; }], ["OFF_BOARD", a => { a.anchors[0].at = [9, 9]; }], ["NO_ANCHOR", a => { a.links[0].to = "gone"; }], ["BAD_ATLAS", a => { a.links[0].to = "ladder"; }],
    ["BAD_ATLAS", a => { a.places[0].name = "<b>"; }], ["BAD_ATLAS", a => { a.regions[0].points = [[1, 1], [2, 2], [3, 3]]; }], ["BAD_ATLAS", a => { a.links[0].script = "x"; }], ["BAD_ATLAS", a => { a.links[0].needs = [{ kind: "code", value: "1" }]; }], ["NO_ANCHOR", a => { a.start = "gone"; }]]) assert.equal(check(change), want);
});

test("the DM is told of rooms nobody can come to, or back from", () => {
  const of = change => { const a = COAST(); change(a); return Atlas.findings(a, id => id, new Set(["iron"])).map(f => [f.severity, f.code, f.ids[0]]); };
  assert.deepEqual(of(() => {}), []); assert.deepEqual(of(a => { a.links = []; a.start = null; }).map(f => f[1]), ["NO_WAYS", "NO_START"]);
  assert.deepEqual(of(a => { a.links.pop(); }), [["warning", "NO_WAY_BACK", "reef"]]); assert.deepEqual(of(a => { a.links.shift(); }), [["warning", "UNREACHABLE", "reef"]]);
  assert.deepEqual(of(a => { a.links[0].needs = [{ kind: "doorOpen", doorId: "iron" }]; }), [["warning", "BEHIND_A_LOCK", "reef"]]);
  // a way that needs the place it leads to opens for nobody
  assert.deepEqual(of(a => { a.links[0].needs = [{ kind: "beenTo", placeId: "deep" }]; }), [["warning", "UNREACHABLE", "reef"]]);
});

test("players know only what they have found, and nothing says that there is more", () => {
  const known = (...found) => Atlas.known(COAST(), new Set(found), new Set(found.slice(-1)));
  assert.deepEqual(known(), { places: [{ id: 0, name: "The Coast", kind: "region" }], outlines: [] });
  const one = known("harbor"); assert.deepEqual(one.places.map(p => [p.name, !!p.here]), [["The Coast", false], ["Old Pier", true]]); assert.equal(one.outlines.length, 1); assert.ok(!/Reef|deep|r2|500/.test(JSON.stringify(one)));
  const deep = COAST(); deep.places[0].discovery = "visit"; assert.deepEqual(Atlas.known(deep, new Set(["harbor"])), { places: [{ id: 0, name: "Old Pier", kind: "building" }], outlines: [] });
});

test("everybody arrives on a square of their own, never through a wall, or nobody goes", () => {
  const g = { columns: 10, rows: 10, x0: 0, y0: 0, dx: 0.1, dy: 0.1 }, spot = [0.1, 0.1, 0.3, 0.2], open = () => false, wall = (a, b) => (a.x < 0.3) !== (b.x < 0.3), at = (c, r) => ({ x: (c + 0.5) / 10, y: (r + 0.5) / 10 });
  const cells = m => m && [...m.values()].map(p => [Math.floor(p.x * 10 + 1e-9), Math.floor(p.y * 10 + 1e-9)].join()), who = n => Array.from({ length: n }, (_, i) => ({ id: "h" + i }));
  assert.deepEqual(cells(Travel.arrivals(g, spot, who(3), [], open)), ["1,1", "2,1", "1,0"]); assert.deepEqual(cells(Travel.arrivals(g, spot, who(1), [at(1, 1)], open)), ["2,1"]);
  const all = Travel.arrivals(g, spot, who(12), [], wall); assert.equal(new Set(cells(all)).size, 12); assert.ok(cells(all).every(c => Number(c[0]) < 3)); assert.equal(Travel.arrivals(g, spot, who(13), [], wall), null);
  const big = Travel.arrivals(g, spot, [{ id: "ogre", size: 2 }, { id: "hero" }], [], open); assert.ok(Math.abs(big.get("ogre").x - 0.2) < 1e-9); assert.ok(!["1,1", "2,1", "1,2", "2,2"].includes(cells(new Map([["hero", big.get("hero")]]))[0]));
  assert.equal(Travel.standsAt(g, spot, at(3, 2), open), true); assert.equal(Travel.standsAt(g, spot, at(3, 1), wall), false); assert.equal(Travel.standsAt(g, spot, at(5, 1), open), false);
});

function png(size) {
  const table = Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; });
  const crc = b => { let c = 0xffffffff; for (const x of b) c = table[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
  const chunk = (type, data) => { const head = Buffer.alloc(4), end = Buffer.alloc(4), body = Buffer.concat([Buffer.from(type), data]); head.writeUInt32BE(data.length); end.writeUInt32BE(crc(body)); return Buffer.concat([head, body, end]); };
  const head = Buffer.alloc(13); head.writeUInt32BE(size, 0); head.writeUInt32BE(size, 4); head[8] = 8; const row = Buffer.alloc(size + 1, 90); row[0] = 0;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", head), chunk("IDAT", zlib.deflateSync(Buffer.concat(Array(size).fill(row)))), chunk("IEND", Buffer.alloc(0))]);
}

test("from the pier to the reef and back with no DM, through a restart", { timeout: 120000 }, async t => {
  const f = await apiFixture(t, { env: { MAP_BUILDER: "1" } }), P = "/api/map-projects", as = s => ({ "x-connection": s.id, "content-type": "application/json" }); let dm = await f.screen("dm", "Test DM");
  const call = async (p, b, s = dm) => { const r = b === undefined ? await f.get(p, as(s)) : await f.post(p, b, as(s)); return { status: r.status, body: r.status === 204 ? {} : await r.json() }; };
  const project = (await call(P, { operationId: "p", name: "Expedition" })).body.id, boards = {}, urls = {}, base = P + "/" + project;
  for (const name of ["Pier", "Reef"]) boards[name] = (await call(base + "/boards", { operationId: name, name, grid: { columns: 10, rows: 10, feetPerSquare: 5, pixelsPerSquare: 20 } })).body.id;
  const put = async (name, revision, operationId = "put-" + name) => { const r = await fetch(f.base + base + "/publish?" + new URLSearchParams({ operationId, boardId: boards[name], expectedRevision: revision }), { method: "POST", body: png(200), headers: { "x-connection": dm.id } }), b = await r.json(); assert.equal(r.status, 200, JSON.stringify(b)); return b.url; };
  // a gate on the pier stands before the ladder
  const wall = { id: "rail", kind: "wall", layerId: "structure", a: [7 * T, 0], b: [7 * T, 10 * T] }, gate = { id: "gate", kind: "opening", layerId: "structure", parentId: "rail", offsetTicks: 4 * T, widthTicks: T, type: "door", initialState: "closed" };
  assert.equal((await call(base + "/commands", { operationId: "c", expectedRevision: 0, boardId: boards.Pier, commands: [wall, gate].map(entity => ({ type: "addEntity", entity })) })).status, 200);

  // the region map: saved as a whole, by revision; players cannot ask for it
  const atlas = COAST(boards.Pier, boards.Reef); atlas.links[0].needs = [{ kind: "doorOpen", doorId: "gate" }];
  const first = await call(base + "/atlas", { operationId: "a1", expectedRevision: 0, atlas }); assert.equal(first.status, 200, JSON.stringify(first.body)); assert.deepEqual([first.body.revision, first.body.inGame, first.body.findings.map(x => x.code)], [1, null, ["NOT_IN_GAME", "NOT_IN_GAME"]]);
  assert.deepEqual((await call(base + "/atlas", { operationId: "a1", expectedRevision: 0, atlas })).body, first.body); assert.equal((await call(base + "/atlas", { operationId: "a1", expectedRevision: 0, atlas: Atlas.EMPTY })).body.error.code, "OPERATION_REUSED");
  assert.equal((await call(base + "/atlas", { operationId: "a2", expectedRevision: 0, atlas })).body.error.code, "STALE_REVISION"); assert.equal((await call(base + "/atlas/publish", { operationId: "x", expectedRevision: 1 })).body.error.code, "NOT_PLAYABLE");
  urls.Pier = await put("Pier", 1); urls.Reef = await put("Reef", 0);
  const live = await call(base + "/atlas/publish", { operationId: "go", expectedRevision: 1 }); assert.deepEqual([live.status, live.body.inGame, live.body.findings], [200, { current: true }, []], JSON.stringify(live.body));

  // two heroes on the pier, then the DM leaves
  const players = {}, hero = {}, act = async (who, a) => { const r = await call("/api/action", { ...a, connection: players[who].id }, players[who]); return r; };
  const join = async who => { players[who] = await f.screen("player", who); if (hero[who]) assert.ok((await act(who, { type: "playing", id: hero[who] })).status < 300); };
  for (const who of ["Ada", "Brin"]) {
    await join(who); hero[who] = "hero-" + who.toLowerCase(); assert.ok((await act(who, { type: "sheet", sheet: { id: hero[who], name: who + " the Brave", owner: who, hp: 10, hpMax: 10 } })).status < 300); await act(who, { type: "playing", id: hero[who] });
  }
  assert.equal((await call(base + "/atlas", undefined, players.Ada)).status, 403);
  await f.action({ type: "map", url: urls.Pier });
  const saved = () => JSON.parse(fs.readFileSync(f.stateFile, "utf8")), token = who => saved().tokens.find(x => x.sheetId === hero[who]), square = who => { const k = token(who); return [Math.floor(k.x * 10), Math.floor(k.y * 10)]; };
  const stand = async (who, c, r) => { const k = await until("a token", () => token(who)); await f.action({ type: "move", id: k.id, x: (c + 0.5) / 10, y: (r + 0.5) / 10 }); await until("saved", () => square(who).join() === [c, r].join()); };
  const view = who => { const m = players[who].messages.filter(x => x.state || x.type === "playerDoorMarkers").map(x => x.state || x).at(-1); return m.playerExits ? m.playerExits.exits : []; };
  await stand("Ada", 8, 4); await stand("Brin", 2, 2);
  const way = await until("Ada sees the ladder", () => view("Ada").find(x => x.name === "Dive to the reef")); assert.deepEqual([way.to, way.travel.here, way.shut], ["an unknown place", true, "The door here is closed. Open it first."]);
  const travel = (who, id, requestId, more = {}) => act(who, { type: "atlasTravel", heroId: hero[who], id, requestId, ...more });
  assert.equal((await travel("Ada", way.travel.id, "early")).body.message, way.shut);
  // the gate stands open now; the way is the same one
  const config = (await call("/api/map-configuration?map=" + encodeURIComponent(urls.Pier))).body; const c = structuredClone(config.configuration); c.vision.doors[0].state = "open";
  const opened = await fetch(f.base + "/api/map-configuration", { method: "POST", headers: as(dm), body: JSON.stringify({ type: "save", url: urls.Pier, configuration: c, revision: config.revision }) }); assert.ok(opened.status < 300, await opened.text());
  await until("the way is open", () => view("Ada").some(x => x.travel && !x.shut));
  const mine = JSON.stringify(players.Ada.messages.filter(m => m.type === "state").at(-1)); for (const word of ["Coral Reef", "upper-water", boards.Reef, "ladder"]) assert.ok(!mine.includes(word), word + " is told");
  assert.ok(!view("Brin").some(x => x.travel), "a secret way is shown to nobody who does not stand at it"); assert.equal((await travel("Brin", way.travel.id, "far")).body.message, "Walk closer first.");
  assert.equal((await act("Brin", { type: "atlasTravel", heroId: hero.Ada, id: way.travel.id, requestId: "not-mine" })).status, 403); assert.match((await travel("Ada", "made-up", "m")).body.message, /not open/);
  const map = async who => (await call("/api/play/atlas", undefined, players[who])).body.maps; assert.deepEqual((await map("Ada"))[0].places.map(p => p.name), ["The Coast", "Old Pier"]);
  dm.res.destroy();

  // the disk fails: nobody has moved. Then the dive, and the same request again. (With the database there is no such file to be in the way:
  // storage/play-workshop.test.js lets the commit fail.)
  const before = square("Ada"), blocked = f.stateFile; await until("saved", () => saved().atlas); await new Promise(r => setTimeout(r, 1300));
  if (!process.env.ON_DATABASE_STARTS) {
    const kept = fs.readFileSync(blocked); fs.rmSync(blocked); fs.mkdirSync(blocked); fs.writeFileSync(path.join(blocked, "x"), "");
    const lost = await travel("Ada", way.travel.id, "dive-0"); assert.deepEqual([lost.status, lost.body.error && lost.body.error.code], [507, "SAVE_FAILED"], JSON.stringify(lost.body)); fs.rmSync(blocked, { recursive: true }); fs.writeFileSync(blocked, kept);
  }
  assert.ok(view("Ada").some(x => x.name === "Dive to the reef")); assert.deepEqual(square("Ada"), before);
  const went = await travel("Ada", way.travel.id, "dive-1"); assert.deepEqual(went.body, { went: hero.Ada }); assert.deepEqual([token("Ada").map, square("Ada")], [urls.Reef, [1, 1]], "on the disk when it is answered");
  assert.deepEqual((await travel("Ada", way.travel.id, "dive-1")).body, { went: hero.Ada, repeated: true }); assert.equal((await travel("Ada", "another", "dive-1")).body.error.code, "OPERATION_REUSED");
  assert.equal(token("Brin").map, urls.Pier, "the party is split");

  // the server starts again: each is where it was
  await f.s.stop(); await f.s.start(); await join("Ada"); await join("Brin");
  assert.deepEqual([token("Ada").map, token("Brin").map], [urls.Reef, urls.Pier]); assert.deepEqual((await travel("Ada", way.travel.id, "dive-1")).body, { went: hero.Ada, repeated: true });
  assert.deepEqual((await map("Ada"))[0].places.map(p => [p.name, !!p.here]), [["The Coast", true], ["Old Pier", false], ["Coral Reef", true]]);

  // Brin follows; back they go together, once both have said yes
  dm = await f.screen("dm", "Test DM"); await stand("Brin", 9, 5); dm.res.destroy();
  const same = await until("Brin sees the ladder", () => view("Brin").find(x => x.travel)); assert.deepEqual([same.to, (await travel("Brin", same.travel.id, "b")).body], ["Coral Reef", { went: hero.Brin }]); assert.deepEqual(square("Brin"), [2, 1]);
  const up = await until("the way back", () => view("Ada").find(x => x.name === "Climb the ladder")); assert.deepEqual([up.to, up.travel.together, up.travel.ready], ["Old Pier", true, []]);
  // with no DM the next step does not name the ways: they come and go with what the hero sees, and its words open as a card at every change
  const words = await until("the next step", () => players.Ada.messages.filter(m => m.type === "state").map(m => m.state.storyNow).filter(Boolean).at(-1)); assert.equal(words, "Look around. Tap anything on the map to see what it is.");
  assert.deepEqual((await travel("Ada", up.travel.id, "u1")).body, { waiting: true, message: "Waiting for Brin the Brave." });
  await until("Brin is told", () => view("Brin").some(x => x.travel && x.travel.ready.includes("Ada the Brave"))); assert.equal((await travel("Ada", up.travel.id, "u2", { key: "stay" })).body.message, "You stay here.");
  await travel("Ada", up.travel.id, "u3"); assert.deepEqual((await travel("Brin", up.travel.id, "u4")).body, { went: hero.Brin });
  assert.deepEqual([token("Ada").map, token("Brin").map, square("Ada"), square("Brin")], [urls.Pier, urls.Pier, [8, 4], [8, 5]]);
  await until("told once", () => saved().chat.filter(e => /go to .*It takes 1 hour and 30 minutes/.test(e.text || "")).length === 1);
  assert.equal(saved().atlas.receipts.length, 4);
});
