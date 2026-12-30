// Run from repository root: node --test app/tests/hero-preview-server.test.js
// GET /api/hero-preview: the DM is told what one hero's player has in a room (engine/hero-preview.js with the server's own
// configuration, grid, darkvision and switch). It only reads: nothing is recorded, saved or sent to anybody.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const Exploration = require("../engine/exploration.js");
const { DM, HALL, OTHER, envelope, room, until, fixture } = require("./darkness-kit.js");

const NAMES = ["Hero 1", "Hero 2"], ONE = "hero-00a", TWO = "hero-00b";
const GRID = { squaresAcross: 20, width: 1000, height: 1000 };
const CHOICES = [{ id: ONE, name: "Hero 1" }, { id: TWO, name: "Hero 2" }];
const address = (map, hero) => "/api/hero-preview?map=" + encodeURIComponent(map) + (hero === undefined ? "" : "&hero=" + encodeURIComponent(hero));
async function ask(f, map, hero, headers = DM) {
  const r = await fetch(f.base + address(map, hero), { headers });
  return { status: r.status, type: r.headers.get("content-type") || "", text: await r.text() };
}
async function preview(f, hero, map = HALL) {
  const r = await ask(f, map, hero);
  assert.equal(r.status, 200, r.text);
  assert.match(r.type, /^application\/json/);
  return JSON.parse(r.text);
}
const failed = (v, reason, hero) => {
  assert.deepEqual({ ...v, choices: null }, { ok: false, reason, heroId: hero, viewers: [], tokenIds: [], sight: null, explored: null, exploredCount: 0, map: v.map, choices: null });
};
const idsIn = (screen, map) => screen.state().tokens.filter(k => k.map === map).map(k => k.id);
// the frames a stream was sent after a point, as text, without the keep-alive line
const since = (screen, from) => screen.raw.slice(from).replaceAll('data: {"type":"ping"}\n\n', "");
const frames = list => list.map(m => "data: " + JSON.stringify(m) + "\n\n").join("");

async function hall(t, options = {}) {
  const f = await fixture(t, { names: NAMES, ...options });
  await f.dm({ type: "autoFight", on: false }); // the creatures in view would start a fight, which goes on by itself and changes the saved game between two looks at it
  await f.dm({ type: "add", name: "Ghoul Left", kind: "monster", map: HALL, x: 0.125, y: 0.225, hpMax: 10, url: "" });
  await f.dm({ type: "add", name: "Ghoul Right", kind: "monster", map: HALL, x: 0.875, y: 0.225, hpMax: 10, url: "" });
  await f.dm({ type: "add", name: "Lurker", kind: "monster", map: HALL, x: 0.175, y: 0.725, hidden: true, url: "" });
  await f.sync(f.watcher);
  return f;
}

test("the DM gets a hero's view and the room's list; a player and a request without a role are refused", async t => {
  const f = await hall(t);
  const v = await preview(f, ONE);
  assert.deepEqual(Object.keys(v).sort(), ["choices", "explored", "exploredCount", "heroId", "map", "ok", ...(Object.hasOwn(v, "playerDoors") ? ["playerDoors"] : []), "reason", "sight", "tokenIds", "viewers"]);
  assert.deepEqual([v.ok, v.reason, v.heroId, v.map], [true, null, ONE, HALL]);
  assert.deepEqual(v.choices, CHOICES);
  assert.deepEqual(v.viewers, [{ position: { x: 0.225, y: 0.525 }, darkvisionFeet: 0 }]);
  assert.deepEqual(Object.keys(v.sight).sort(), ["ambient", "see"]);
  assert.equal(typeof v.explored, "string");
  assert.equal(Exploration.count(Exploration.decode(v.explored, GRID)), v.exploredCount);
  assert.ok(v.exploredCount > 0);
  // the same refusal as the DM's map-configuration read, for every way of not being a connected DM
  const refusal = await fetch(f.base + "/api/map-configuration?map=" + encodeURIComponent(HALL), { headers: { "X-Role": "player", "X-Name": "Player One" } });
  const expected = [refusal.status, await refusal.text()];
  assert.deepEqual(expected, [403, JSON.stringify({ error: { code: "DM_REQUIRED", message: "DM connection required" } })]);
  const { one } = await f.players();
  assert.ok(one.state());
  for (const headers of [{}, { "X-Role": "player", "X-Name": "Player One" }, { "X-Role": "player", "X-Name": "Test DM" }, { "X-Role": "dm", "X-Name": "Player One" }, { "X-Role": "dm", "X-Name": "Nobody Here" }, { "X-Role": "dm" }]) {
    for (const hero of [ONE, undefined]) {
      const r = await ask(f, HALL, hero, headers);
      assert.deepEqual([r.status, r.text], expected, JSON.stringify(headers));
    }
  }
  // only GET, and only a room of the game
  assert.notEqual((await fetch(f.base + address(HALL, ONE), { method: "POST", headers: DM })).status, 200);
  for (const map of ["/content/nowhere.png", ""]) assert.deepEqual([(await ask(f, map, ONE)).status, JSON.parse((await ask(f, map, ONE)).text).error], [400, { code: "BAD_REQUEST", message: "Unknown map" }]);
});

test("two heroes either side of a wall get different tokens and sight, each the same as its own player's screen", async t => {
  const f = await hall(t);
  const { one, two } = await f.players();
  const id = name => f.token(name).id;
  const a = await preview(f, ONE), b = await preview(f, TWO);
  assert.deepEqual(a.tokenIds, [id("Hero 1"), id("Ghoul Left")]);
  assert.deepEqual(b.tokenIds, [id("Hero 2"), id("Ghoul Right")]);
  assert.notDeepEqual(a.sight, b.sight);
  assert.ok(Math.max(...a.sight.see[0].map(p => p.x)) <= 0.5 && Math.min(...b.sight.see[0].map(p => p.x)) >= 0.5);
  assert.notEqual(a.explored, b.explored);
  const same = (v, screen) => {
    assert.deepEqual(v.tokenIds, idsIn(screen, HALL), "the tokens");
    assert.deepEqual({ map: v.map, ...v.sight }, screen.state().sight, "the shape");
    assert.equal(v.explored, screen.state().explored, "the explored squares");
  };
  same(a, one); same(b, two);
  // after a move, an opened door and a dark room: still the same as the players' screens
  await f.move("Hero 1", 0.425, 0.525);
  await f.sync(one, two);
  same(await preview(f, ONE), one); same(await preview(f, TWO), two);
  await f.config({ type: "save", url: HALL, configuration: room("open") });
  await f.sync(one, two);
  const open = await preview(f, ONE);
  assert.ok(open.tokenIds.includes(id("Hero 2")), "through the open door");
  same(open, one); same(await preview(f, TWO), two);
  await f.config({ type: "save", url: HALL, configuration: room("closed", "dark") });
  await f.sync(one, two);
  const dark = await preview(f, TWO);
  assert.equal(dark.sight.ambient, "dark");
  same(await preview(f, ONE), one); same(dark, two);
  assert.equal((await preview(f, ONE)).tokenIds.includes(id("Lurker")), false, "a hidden token is never in it");
});

test("a plain reason when there is nothing to preview, and the list all the same", async t => {
  const f = await hall(t, { enabled: false });
  failed(await preview(f, ONE), "Vision is off for this room.", ONE);
  assert.deepEqual((await preview(f, ONE)).choices, CHOICES);
  await f.config({ type: "toggle", url: HALL, enabled: true });
  assert.equal((await preview(f, ONE)).ok, true);
  failed(await preview(f, "hero-none"), "This hero does not exist.", "hero-none");
  failed(await preview(f, undefined), "This hero does not exist.", "");
  assert.deepEqual((await preview(f, undefined)).choices, CHOICES, "without a hero: the list alone");
  // a hero in another room: not in this room's list, and no view of it
  await f.dm({ type: "room", id: TWO, url: OTHER });
  await f.sync(f.watcher);
  const away = await preview(f, TWO);
  failed(away, "This hero has no visible token in this room.", TWO);
  assert.deepEqual(away.choices, [CHOICES[0]]);
  failed(await preview(f, TWO, OTHER), "Vision is off for this room.", TWO);
  assert.deepEqual((await preview(f, TWO, OTHER)).choices, [CHOICES[1]]);
  // a hidden hero token is no place to look from
  await f.dm({ type: "update", id: f.token("Hero 1").id, hidden: true });
  await f.sync(f.watcher);
  failed(await preview(f, ONE), "This hero has no visible token in this room.", ONE);
  assert.deepEqual((await preview(f, ONE)).choices, []);
  await f.dm({ type: "update", id: f.token("Hero 1").id, hidden: false });
  // the setup is emptied while the switch stays on
  await f.config({ type: "save", url: HALL, configuration: envelope(HALL, {}) });
  failed(await preview(f, ONE), "This room has no vision setup.", ONE);
  // a stored setup that can no longer be read: players get their own tokens only, and the DM is told it cannot be previewed
  await f.config({ type: "save", url: HALL, configuration: room("closed") });
  assert.equal((await preview(f, ONE)).ok, true);
  fs.writeFileSync(f.configFile(HALL), "{ not a configuration");
  failed(await preview(f, ONE), "This room's vision could not be previewed. Check its setup and grid.", ONE);
});

test("20 previews record no exploration, leave the saved game byte for byte and send no screen anything", async t => {
  const f = await hall(t);
  const { one, two, table } = await f.players();
  const screens = [one, two, table, f.watcher];
  // Hero 1 walks, so there is exploration on file and more to see than was recorded for where it stands
  await f.move("Hero 1", 0.125, 0.125);
  await f.sync(...screens);
  const states = screen => screen.messages.filter(m => m.type === "state").length;
  const settled = async () => {
    const had = screens.map(states);
    await f.saved(); // the game as the server holds it, written anew (an action that changes nothing: every screen gets one state)
    await until("every screen has its state", () => screens.every((c, i) => states(c) > had[i]));
    return fs.readFileSync(f.file);
  };
  const before = await settled();
  assert.ok(JSON.parse(before).exploration.maps[HALL][ONE], "there is exploration to protect");
  const marks = screens.map(c => ({ raw: c.raw.length, count: c.messages.length, state: JSON.stringify(c.state()) }));
  const stamp = fs.statSync(f.file).mtimeMs, files = fs.readdirSync(f.data).sort();
  const answers = [];
  for (let i = 0; i < 20; i++) {
    const hero = [ONE, TWO, "hero-none", undefined][i % 4];
    const r = await ask(f, i % 5 === 4 ? OTHER : HALL, hero);
    assert.equal(r.status, 200);
    answers.push(r.text);
  }
  assert.equal(answers[0], answers[8], "asked again: the same answer");
  assert.equal(JSON.parse(answers[0]).exploredCount, Exploration.count(Exploration.decode(JSON.parse(before).exploration.maps[HALL][ONE], GRID)), "what is on file, no more");
  // nothing was written
  assert.ok(fs.readFileSync(f.file).equals(before));
  assert.equal(fs.statSync(f.file).mtimeMs, stamp);
  assert.deepEqual(fs.readdirSync(f.data).sort(), files);
  // and nothing was waiting to be written: the game the server holds is still that text
  const after = await settled();
  assert.ok(after.equals(before), "state.json is the same, byte for byte");
  // every screen: one state (from writing the game anew, the same view as before) and the line that marks the end. Nothing else.
  await f.sync(...screens);
  screens.forEach((c, i) => {
    const fresh = c.messages.slice(marks[i].count);
    assert.deepEqual(fresh.map(m => m.type), ["state", "chat"], c.name);
    assert.equal(JSON.stringify(fresh[0].state), marks[i].state, c.name + ": the view did not change");
    assert.match(fresh[1].entry.text, /^sync \d+$/);
    assert.equal(since(c, marks[i].raw), frames(fresh), c.name + ": the stream as it arrived");
    assert.equal(c.raw.includes("hero-preview") || c.raw.includes("exploredCount") || c.raw.includes("tokenIds"), false, c.name);
  });
});
