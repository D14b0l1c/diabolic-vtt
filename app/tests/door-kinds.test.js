// Run from repository root: node --test app/tests/door-kinds.test.js
// Door kinds: a door may be locked or secret. Both are optional, kept only when true, and change nothing in sight, light
// or movement. A setup without them is read, checked and written exactly as before. Players are sent no door of any kind.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const Vision = require("../engine/vision.js");
const Movement = require("../engine/movement.js");
const MapConfiguration = require("../engine/map-configuration.js");
const { check } = require("../engine/vision-check.js");
const Core = require("../client/map-editor-core.js");
const Editor = require("../client/map-editor.js");
const { HALL, seg, envelope, room, until, fixture } = require("./darkness-kit.js");

const plain = v => JSON.parse(JSON.stringify(v));
const grid = { width: 1000, height: 1000, squaresAcross: 20 };
const door = (extra = {}) => ({ ...seg(0.5, 0.4, 0.5, 0.6), state: "closed", ...extra });
const walls = [seg(0.5, 0, 0.5, 0.4), seg(0.5, 0.6, 0.5, 1)];
const config = doors => ({ ambient: "bright", walls, doors, windows: [], lights: [] });
// the hall of darkness-kit.js with its one door given a kind
const hall = extra => { const e = room("closed"); e.vision.doors[0] = { ...e.vision.doors[0], ...extra }; return e; };

test("the two fields are optional booleans, kept only when true; a setup without them is unchanged", () => {
  const old = config([door(), door({ ...seg(0.2, 0.2, 0.4, 0.2), state: "open" })]);
  assert.deepEqual(Vision.validateConfig(old), old);
  assert.equal(JSON.stringify(Vision.validateConfig(old)), JSON.stringify(old), "the same text, field for field");
  assert.deepEqual(Vision.validateConfig(config([door({ locked: true, secret: true })])).doors[0], door({ locked: true, secret: true }));
  assert.deepEqual(Vision.validateConfig(config([door({ locked: false, secret: false })])).doors[0], door(), "false is taken and dropped");
  for (const bad of [{ locked: "yes" }, { secret: 1 }, { locked: null }, { hidden: true }])
    assert.throws(() => Vision.validateConfig(config([door(bad)])), /must be true or false|unknown field/, JSON.stringify(bad));
  // a wall or a window takes neither
  assert.throws(() => Vision.validateConfig({ ...config([]), walls: [{ ...walls[0], secret: true }] }), /unknown field/);
  assert.throws(() => Vision.validateConfig({ ...config([]), windows: [{ ...walls[0], locked: true }] }), /unknown field/);
  // the stored envelope keeps them and an old envelope is written back as it was
  const e = hall({ locked: true, secret: true });
  assert.deepEqual(MapConfiguration.validateEnvelope(e, HALL), e);
  assert.equal(JSON.stringify(MapConfiguration.validateEnvelope(room("closed"), HALL)), JSON.stringify(room("closed")));
});

test("sight and light: a closed locked or secret door blocks like any closed door, an open one does not", () => {
  const a = { x: 0.3, y: 0.5 }, b = { x: 0.7, y: 0.5 };
  for (const extra of [{}, { locked: true }, { secret: true }, { locked: true, secret: true }]) {
    assert.equal(Vision.lineOfSight(config([door(extra)]), a, b), false, JSON.stringify(extra));
    assert.equal(Vision.lineOfSight(config([door({ ...extra, state: "open" })]), a, b), true, JSON.stringify(extra));
    assert.deepEqual(Vision.complexity(config([door(extra)])), Vision.complexity(config([door()])));
    const kind = Vision.createVision(config([door(extra)]), grid).visibility({ position: a, darkvisionFeet: 0 });
    const usual = Vision.createVision(config([door()]), grid).visibility({ position: a, darkvisionFeet: 0 });
    assert.deepEqual(kind.polygon, usual.polygon, "the same shape as an ordinary closed door");
  }
  // and that shape is the one a wall in the door's place gives
  const wall = { ...config([]), walls: [...walls, seg(0.5, 0.4, 0.5, 0.6)] };
  const seen = c => Vision.createVision(c, grid).visibility({ position: a, darkvisionFeet: 0 }).polygon;
  assert.ok(seen(config([door({ secret: true })])).every(p => p.x <= 0.5 + 1e-9));
  assert.ok(seen(wall).every(p => p.x <= 0.5 + 1e-9));
});

test("movement: closed locked and secret doors stop a token as closed doors do, open ones do not", () => {
  const from = { x: 0.325, y: 0.525 }, to = { x: 0.675, y: 0.525 };
  const usual = Movement.path({ config: config([door()]), grid, from, to, size: 1 });
  assert.equal(usual.blocked, true); assert.deepEqual(usual.by, { kind: "door", index: 0 });
  for (const extra of [{ locked: true }, { secret: true }, { locked: true, secret: true }]) {
    for (const f of [Movement.path, Movement.blocked]) {
      assert.deepEqual(f({ config: config([door(extra)]), grid, from, to, size: 1 }), f({ config: config([door()]), grid, from, to, size: 1 }), JSON.stringify(extra));
      assert.equal(f({ config: config([door({ ...extra, state: "open" })]), grid, from, to, size: 1 }).blocked, false);
    }
  }
});

test("the room check says the same about a locked or secret door as about an ordinary one", () => {
  const run = c => check({ config: c, grid, picture: { width: 1000, height: 1000 }, arrival: [{ x: 0.225, y: 0.525 }] });
  const usual = run(config([door()]));
  assert.deepEqual(usual.findings, [], "a clean room to start from");
  for (const extra of [{ locked: true }, { secret: true }, { locked: true, secret: true }]) assert.deepEqual(run(config([door(extra)])), usual, JSON.stringify(extra));
});

test("the editor's document: set and clear each kind, with undo and redo", () => {
  let d = Core.create(room("closed"));
  const at = () => d.current.vision.doors[0], valid = () => assert.deepEqual(MapConfiguration.validateEnvelope(Core.toEnvelope(d, HALL), HALL), Core.toEnvelope(d, HALL));
  d = Core.setDoorFlag(d, "hall-door", "locked", true); valid();
  assert.deepEqual(at(), door({ locked: true }));
  d = Core.setDoorFlag(d, 0, "secret", true); valid();
  assert.deepEqual(at(), door({ locked: true, secret: true }));
  d = Core.undo(d); assert.deepEqual(at(), door({ locked: true }));
  d = Core.undo(d); assert.deepEqual(at(), door());
  d = Core.redo(d); d = Core.redo(d); assert.deepEqual(at(), door({ locked: true, secret: true }));
  // moving, splitting and dragging an end keep the kind
  d = Core.moveEndpoint(d, { kind: "door", id: "hall-door" }, "b", { x: 0.5, y: 0.58 });
  assert.equal(at().locked, true); assert.equal(at().secret, true);
  d = Core.undo(d);
  const split = Core.splitSegment(d, { kind: "door", id: "hall-door" }, 0.5);
  assert.deepEqual(split.current.vision.doors.map(x => [x.locked, x.secret]), [[true, true], [true, true]]);
  // clearing leaves no field behind
  d = Core.setDoorFlag(d, "hall-door", "locked", false); valid();
  assert.deepEqual(at(), door({ secret: true })); assert.equal("locked" in at(), false);
  // opened: no longer secret, and still not secret when closed again; locked stays as the DM set it
  d = Core.setDoorFlag(d, "hall-door", "locked", true);
  d = Core.setDoorState(d, "hall-door", "open"); valid();
  assert.deepEqual(at(), door({ state: "open", locked: true }));
  assert.throws(() => Core.setDoorFlag(d, "hall-door", "secret", true), /Close this door before making it secret/);
  d = Core.setDoorState(d, "hall-door", "closed");
  assert.deepEqual(at(), door({ locked: true }));
  d = Core.undo(d); d = Core.undo(d);
  assert.deepEqual(at(), door({ locked: true, secret: true }), "undo brings the secret door back");
  assert.throws(() => Core.setDoorFlag(d, "hall-door", "hidden", true), /Unknown door setting/);
  assert.throws(() => Core.setDoorFlag(d, "hall-door", "locked", "yes"), /on or off/);
  assert.throws(() => Core.setDoorFlag(d, "no-such-door", "locked", true));
});

test("the editor: two boxes for a selected door, one undo step each, and a dotted line for a secret door", () => {
  const env = { grid: { width: 1000, height: 1000, squareSizePx: 50, offsetXPx: 0, offsetYPx: 0 }, rect: { left: 0, top: 0, width: 1000, height: 1000 } };
  const send = (S, ev) => Editor.step(S, ev, env);
  let S = Editor.start(room("closed"), HALL);
  assert.equal(Editor.panelModel(S).selection, null);
  S = send(S, { type: "doorFlag", flag: "locked", value: true });
  assert.deepEqual(S.doc.current.vision.doors[0], door(), "nothing selected: nothing changes");
  S = send(S, { type: "pick", kind: "door", index: 0 });
  assert.deepEqual(Editor.panelModel(S).selection.door, { state: "closed", label: "Open this door", locked: false, secret: false, canSecret: true, canDarkness: true });
  assert.equal(Editor.panelModel(S).selection.label, "Door selected (closed)");
  assert.equal(Editor.dirty(S), false);
  S = send(S, { type: "doorFlag", flag: "locked", value: true });
  S = send(S, { type: "doorFlag", flag: "secret", value: true });
  assert.equal(send(S, { type: "doorFlag", flag: "secret", value: true }), S, "already set: no new undo step");
  assert.equal(send(S, { type: "doorFlag", flag: "other", value: true }), S);
  assert.deepEqual(S.doc.current.vision.doors[0], door({ locked: true, secret: true }));
  assert.equal(Editor.panelModel(S).selection.label, "Door selected (closed, locked, secret)");
  assert.equal(Editor.dirty(S), true);
  const line = Editor.drawList(S, env).find(d => d.role === "door");
  assert.deepEqual([line.locked, line.secret, line.dash], [true, true, "2 7"]);
  assert.equal(S.doc.past.length, 2);
  S = send(S, { type: "undo" });
  assert.deepEqual(S.doc.current.vision.doors[0], door({ locked: true }));
  S = send(S, { type: "undo" });
  assert.deepEqual(S.doc.current.vision.doors[0], door());
  assert.equal(Editor.dirty(S), false);
  S = send(send(S, { type: "redo" }), { type: "redo" });
  assert.deepEqual(S.doc.current.vision.doors[0], door({ locked: true, secret: true }));
  // opening the selected door clears Secret, and the box cannot be ticked while it is open
  S = send(S, { type: "pick", kind: "door", index: 0 });
  S = send(S, { type: "door" });
  assert.deepEqual(Editor.panelModel(S).selection.door, { state: "open", label: "Close this door", locked: true, secret: false, canSecret: false });
  assert.equal(Editor.drawList(S, env).find(d => d.role === "door").dash, "10 7");
  const refused = send(S, { type: "doorFlag", flag: "secret", value: true });
  assert.equal(refused.doc, S.doc); assert.equal(refused.ui.message, "Close this door before making it secret");
  // a wall or a light has no door boxes
  S = send(S, { type: "pick", kind: "wall", index: 0 });
  assert.equal(Editor.panelModel(S).selection.door, null);
  assert.equal(send(S, { type: "doorFlag", flag: "locked", value: true }), S);
  // the page has the two boxes, each with its words
  const html = fs.readFileSync(require("node:path").join(__dirname, "../client/index.html"), "utf8");
  assert.match(html, /<label><input type="checkbox" id="mapEditorLocked"> Locked<\/label>/);
  assert.match(html, /<label><input type="checkbox" id="mapEditorSecret"> Secret \(players see a wall\)<\/label>/);
});

test("in play the DM's markers tell the kinds apart with the editor's own colours, and lock or unlock in one request", async () => {
  const env = { grid: { width: 1000, height: 1000, squareSizePx: 50, offsetXPx: 0, offsetYPx: 0 }, rect: { left: 0, top: 0, width: 1000, height: 1000 } };
  const stored = envelope(HALL, { walls, doors: [door(), door({ locked: true }), door({ secret: true }), door({ locked: true, secret: true }), door({ state: "open", locked: true }), door({ state: "open", secret: true })] },
    { doorIds: ["plain", "locked", "secret", "both", "open-locked", "open-secret"] });
  const markers = Editor.doorMarkers(stored, env).filter(d => d.role === "marker"), C = Editor.COLOURS, by = id => markers.find(m => m.id === id);
  assert.deepEqual([by("plain").fill, by("plain").stroke, by("plain").width], [C.door, C.under, 2], "an ordinary door is drawn as before");
  assert.deepEqual([by("locked").fill, by("locked").stroke, by("locked").width], [C.door, C.wall, 3]);
  assert.deepEqual([by("secret").fill, by("secret").stroke], [C.selected, C.under]);
  assert.deepEqual([by("both").fill, by("both").stroke], [C.selected, C.wall]);
  assert.deepEqual([by("open-locked").fill, by("open-locked").stroke], [C.under, C.wall]);
  assert.deepEqual([by("open-secret").fill, by("open-secret").stroke, by("open-secret").secret], [C.under, C.door, false], "an open door is not secret");
  assert.equal(new Set(markers.slice(0, 5).map(m => m.fill + m.stroke)).size, 5, "five different looks");
  for (const m of markers) for (const colour of [m.fill, m.stroke]) assert.ok(Object.values(C).includes(colour), colour);
  assert.equal(by("plain").label, "Door 1 is closed. Click to open it. Shift+click or press L to lock it.");
  assert.equal(by("locked").label, "Door 2 is closed and locked. Click to open it. Shift+click or press L to unlock it.");
  assert.equal(by("secret").label, "Door 3 is closed. It is secret: players see a wall. Click to open it. Opening it shows it to the players. Shift+click or press L to lock it.");
  assert.doesNotMatch(Editor.svgMarkup(Editor.doorMarkers(stored, env)), /filter|gradient|opacity|<animate|url\(/);

  // the controller: one save per click, through the DM's own endpoint
  const requests = [];
  let held = plain(hall({ secret: true }));
  const host = { isDM: () => true, viewMap: () => HALL, headers: () => ({ "X-Role": "dm", "X-Name": "Test DM" }), confirm: () => true, env: () => env, render() {}, refreshPanel() {}, opened() {},
    fetch: async (url, o = {}) => { const a = JSON.parse(o.body); requests.push(a); held = MapConfiguration.validateEnvelope(a.configuration, a.url);
      return { ok: true, text: async () => "", json: async () => ({ configuration: plain(held) }) }; } };
  const c = Editor.controller(host);
  c.roomShown(HALL); c.configurationLoaded(HALL, { configuration: plain(held) });
  assert.equal(await c.lockDoor("hall-door"), true);
  assert.equal(requests.length, 1); assert.equal(requests[0].type, "save");
  assert.deepEqual(held.vision.doors[0], door({ locked: true, secret: true }), "locked, and nothing else changed");
  assert.equal(c.playList(env).find(d => d.role === "marker").locked, true);
  assert.equal(await c.lockDoor("hall-door"), true);
  assert.deepEqual(held.vision.doors[0], door({ secret: true }));
  assert.equal(await c.lockDoor("no-such-door"), false);
  // the DM opens the secret door: from now on it is an ordinary door
  assert.equal(await c.toggleDoor("hall-door"), true);
  assert.deepEqual(held.vision.doors[0], door({ state: "open" }));
  assert.equal(await c.toggleDoor("hall-door"), true);
  assert.deepEqual(held.vision.doors[0], door());
  assert.equal(requests.length, 4);
  // not for a player
  const p = Editor.controller({ ...host, isDM: () => false });
  p.roomShown(HALL); p.configurationLoaded(HALL, { configuration: plain(held) });
  assert.equal(await p.lockDoor("hall-door"), false); assert.equal(await p.toggleDoor("hall-door"), false);
  assert.deepEqual(p.playList(env), []);
  assert.equal(requests.length, 4);
});

// ---------- the server ----------
// Everything a player's screen is sent, as text: no key of the configuration, no id of a door or light, and no word for a kind.
const LEAK = /"(walls|doors|windows|lights|doorIds|lightIds|brightFeet|dimFeet|vision|configuration|locked|secret)"|hall-door|hall-lamp/;
const asPlayer = name => ({ "X-Role": "player", "X-Name": name, "Content-Type": "application/json" });

test("server: a player's screen is sent nothing of a secret door, and sees exactly what a wall there would show", async t => {
  const f = await fixture(t, { configuration: hall({ secret: true, locked: true }) });
  const { one, two, table } = await f.players();
  const secret = plain(one.state().sight);
  assert.ok(Math.max(...secret.see[0].map(p => p.x)) <= 0.5, "Hero A sees no further than the secret door");
  assert.equal(one.state().tokens.some(k => k.name === "Hero B"), false, "nor the hero behind it");
  // the DM reads the door with its kinds; the stored file has them
  const read = await (await fetch(f.base + "/api/map-configuration?map=" + encodeURIComponent(HALL), { headers: { "X-Role": "dm", "X-Name": "Test DM" } })).json();
  assert.deepEqual(read.configuration.vision.doors[0], door({ locked: true, secret: true }));
  assert.deepEqual(JSON.parse(fs.readFileSync(f.configFile(HALL), "utf8")).vision.doors[0], door({ locked: true, secret: true }));
  // every way a player might ask
  for (const who of ["Player One", "Table", "Test DM"]) {
    const headers = asPlayer(who);
    const get = await fetch(f.base + "/api/map-configuration?map=" + encodeURIComponent(HALL), { headers });
    assert.equal(get.status, 403, who + " reading the setup as a player");
    assert.equal(LEAK.test(await get.text()), false);
    const cat = await fetch(f.base + "/api/catalog", { headers });
    assert.equal(cat.status, 200);
    assert.equal(LEAK.test(await cat.text()), false, "the catalog a player reads");
    const stored = await fetch(f.base + "/map-configs/" + f.configFile(HALL).split(/[\\/]/).pop(), { headers });
    assert.notEqual(stored.status, 200, "the stored file is not served");
  }
  // a wall in the door's place gives the same picture
  const wall = envelope(HALL, { walls: [...walls, seg(0.5, 0.4, 0.5, 0.6)], lights: room("closed").vision.lights }, { lightIds: ["hall-lamp"] });
  await f.config({ type: "save", url: HALL, configuration: wall });
  await f.move("Hero A", 0.275, 0.525); await f.sync(one, two, table);
  const walled = plain(one.state().sight);
  await f.config({ type: "save", url: HALL, configuration: hall({ secret: true }) });
  await f.sync(one, two, table);
  assert.deepEqual(one.state().sight, walled, "a secret door and a wall are sent as the same shape");
  assert.notDeepEqual(walled, secret, "the hero did move in between");
  // the DM opens it (the editor and the marker send it without the secret field): now sight goes through
  await f.config({ type: "save", url: HALL, configuration: room("open") });
  await until("the opened door", () => Math.max(...one.state().sight.see[0].map(p => p.x)) > 0.9);
  await f.sync(one, two, table);
  assert.equal(one.state().tokens.some(k => k.name === "Hero B"), true);
  for (const s of [one, two, table]) {
    assert.ok(s.raw.includes('"sight"'));
    assert.equal(LEAK.test(s.raw), false, s.name + " was sent part of the setup: " + (s.raw.match(LEAK) || [])[0]);
  }
});

test("server: a player cannot open, unlock or reveal a door; the DM can", async t => {
  const f = await fixture(t, { configuration: hall({ locked: true }) });
  const { one } = await f.players();
  const before = fs.readFileSync(f.configFile(HALL), "utf8");
  const post = (headers, body) => fetch(f.base + "/api/map-configuration", { method: "POST", headers, body: JSON.stringify(body) });
  for (const who of ["Player One", "Test DM", "Nobody"]) {
    for (const configuration of [room("open"), room("closed"), hall({ locked: true, state: "open" })]) {
      const r = await post(asPlayer(who), { type: "save", url: HALL, configuration });
      assert.equal(r.status, 403, who + " as a player");
    }
    assert.equal((await post(asPlayer(who), { type: "clear", url: HALL })).status, 403);
  }
  // a name that is not a connected DM does not pass as one
  assert.equal((await post({ "X-Role": "dm", "X-Name": "Player One", "Content-Type": "application/json" }, { type: "save", url: HALL, configuration: room("open") })).status, 403);
  // the game's own actions know no door: a player's try changes nothing
  for (const a of [{ type: "door", map: HALL, id: "hall-door" }, { type: "door", url: HALL, id: "hall-door", state: "open" }, { type: "mapConfiguration", url: HALL, configuration: room("open") }])
    await f.action(a, "Player One", "player");
  await f.sync(one);
  assert.equal(fs.readFileSync(f.configFile(HALL), "utf8"), before, "the locked door is as the DM left it");
  assert.ok(Math.max(...one.state().sight.see[0].map(p => p.x)) <= 0.5, "and still closed to the hero");
  // the DM opens the locked door, and unlocks it
  await f.config({ type: "save", url: HALL, configuration: hall({ locked: true, state: "open" }) });
  await until("the DM opened it", () => Math.max(...one.state().sight.see[0].map(p => p.x)) > 0.9);
  assert.deepEqual(JSON.parse(fs.readFileSync(f.configFile(HALL), "utf8")).vision.doors[0], door({ state: "open", locked: true }));
  const unlocked = await f.config({ type: "save", url: HALL, configuration: room("open") });
  assert.deepEqual(unlocked.configuration.vision.doors[0], door({ state: "open" }));
  // a kind that is not true or false is refused in plain words
  const bad = await post({ "X-Role": "dm", "X-Name": "Test DM", "Content-Type": "application/json" }, { type: "save", url: HALL, configuration: hall({ locked: "yes" }) });
  assert.equal(bad.status, 400); assert.match(await bad.text(), /locked must be true or false/);
});

test("server: a setup saved before door kinds is stored, read and played exactly as before", async t => {
  const old = room("closed"), text = JSON.stringify(old);
  const f = await fixture(t, { configuration: null });
  // the file an older version left behind, byte for byte
  fs.mkdirSync(require("node:path").dirname(f.configFile(HALL)), { recursive: true });
  fs.writeFileSync(f.configFile(HALL), text);
  const read = async () => (await fetch(f.base + "/api/map-configuration?map=" + encodeURIComponent(HALL), { headers: { "X-Role": "dm", "X-Name": "Test DM" } })).json();
  const first = await read();
  assert.deepEqual(first.configuration, old); assert.deepEqual(first.warnings, []); assert.equal(first.source, "override");
  await f.config({ type: "toggle", url: HALL, enabled: true });
  const { one, two } = await f.players();
  assert.ok(Math.max(...one.state().sight.see[0].map(p => p.x)) <= 0.5);
  assert.equal(one.state().tokens.some(k => k.name === "Hero B"), false);
  // saved again through the server: the same text
  await f.config({ type: "save", url: HALL, configuration: (await read()).configuration });
  assert.equal(fs.readFileSync(f.configFile(HALL), "utf8"), text);
  // the same room with the door locked: the players' pictures do not change at all
  const a = plain(one.state().sight), b = plain(two.state().sight);
  await f.config({ type: "save", url: HALL, configuration: hall({ locked: true }) });
  await f.sync(one, two);
  assert.deepEqual([one.state().sight, two.state().sight], [a, b]);
  await f.config({ type: "save", url: HALL, configuration: hall({ secret: true }) });
  await f.sync(one, two);
  assert.deepEqual([one.state().sight, two.state().sight], [a, b]);
  for (const s of [one, two]) assert.equal(LEAK.test(s.raw), false);
});

test("darkness-only door live toggle uses the DM endpoint and leaves the setup intact", async () => {
  const env = {grid:{width:1000,height:1000,squareSizePx:50,offsetXPx:0,offsetYPx:0},rect:{left:0,top:0,width:1000,height:1000}};
  const held = hall({darknessOnly:true}), before = JSON.stringify(held), requests = [], live = {};
  const c = Editor.controller({isDM:()=>true,viewMap:()=>HALL,headers:()=>({"X-Role":"dm","X-Name":"Test DM"}),env:()=>env,render(){},refreshPanel(){},opened(){},darknessState:()=>live,
    fetch:async (url,o)=>{const body=JSON.parse(o.body);requests.push({url,method:o.method,body});live[HALL]={doors:{"hall-door":{state:body.state}}};return {ok:true};}});
  c.roomShown(HALL);c.configurationLoaded(HALL,{configuration:held});
  assert.equal(await c.toggleDoor("hall-door"),true);
  assert.equal(c.playList(env).find(d=>d.role==="marker").open,true);
  assert.equal(await c.toggleDoor("hall-door"),true);
  assert.equal(c.playList(env).find(d=>d.role==="marker").open,false);
  assert.deepEqual(requests,["open","closed"].map(state=>({url:"/api/darkness-door",method:"POST",body:{map:HALL,id:"hall-door",state}})));
  assert.equal(JSON.stringify(held),before);
});

test("a darkness door opened by a player redraws the DM's marker with its new state; nothing is drawn before the editor has a size", () => {
  const env = {grid:{width:1000,height:1000,squareSizePx:50,offsetXPx:0,offsetYPx:0},rect:{left:0,top:0,width:1000,height:1000}};
  const live = {};let draws = 0;
  const c = Editor.controller({isDM:()=>true,viewMap:()=>HALL,headers:()=>({"X-Role":"dm","X-Name":"Test DM"}),env:()=>env,render(){draws++;},refreshPanel(){},opened(){},darknessState:()=>live,fetch:async()=>({ok:true})});
  c.roomShown(HALL);c.configurationLoaded(HALL,{configuration:hall({darknessOnly:true})});
  const label = () => c.drawList(env).find(d=>d.role==="marker").label;
  assert.match(label(),/shows only in darkness\) is closed/);
  c.stateChanged();const before = draws;
  assert.equal(c.stateChanged(),false,"the same live state draws nothing again");
  live[HALL] = {doors:{"hall-door":{state:"open"}}}; // a player opened it: only the game state changed, not the room setup
  assert.equal(c.stateChanged(),true);
  assert.equal(draws,before+1,"the overlay is drawn again");
  assert.match(label(),/^Door 1 is open\./);
  assert.equal(c.stateChanged(),false);
  // finding C1: the picture not laid out yet (no width) or no grid: no shape at all, so no radius of Infinity
  for (const empty of [{...env,rect:{...env.rect,width:0,height:0}},{...env,grid:{...env.grid,width:0,height:0}}]) {
    assert.deepEqual(c.drawList(empty),[]);
    assert.equal(Editor.svgMarkup(c.drawList(empty)).includes("Infinity"),false);
  }
});
