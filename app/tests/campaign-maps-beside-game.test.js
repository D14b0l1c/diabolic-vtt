// Run from repository root: node --test app/tests/campaign-maps-beside-game.test.js
// The maps of a campaign made beside a game (docs/campaign-creator.md, Beside a game): a map of the Map Builder's own page and a plain
// picture go into a Create session that is not open, and come out again, while the open game hears nothing. The campaign that is saved
// has them, and a game of it plays on them.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");
const Geometry = require("../engine/scene-geometry.js");
const { apiFixture } = require("./api-test-kit.js");

const T = Geometry.TICKS, B = "/api/builder/map";
const PLAN = fs.readFileSync(path.join(__dirname, "..", "client", "map-kits", "harbor-kit", "1.0.0", "rug.png")), DIGEST = "sha256:" + crypto.createHash("sha256").update(PLAN).digest("hex"); // 192 x 288
const answer = async r => { const text = await r.text(); let body = text; try { body = JSON.parse(text); } catch {} return { status: r.status, body }; };

async function host(t, env = {}) {
  const f = await apiFixture(t, { env: { BUILDERS: "1", MAP_BUILDER: "1", ...env } });
  f.ask = async (method, p, body, headers = {}) => answer(await fetch(f.base + p, { method, headers: { "x-screen": "page-0001", ...(body && !Buffer.isBuffer(body) ? { "content-type": "application/json" } : {}), ...headers }, body: body && !Buffer.isBuffer(body) ? JSON.stringify(body) : body }));
  f.ok = async (...a) => { const r = await f.ask(...a); assert.ok(r.status < 300, a.slice(0, 2).join(" ") + ": " + JSON.stringify(r.body).slice(0, 400)); return r.body; };
  // a map of the library with one room over a picture of the maker's own, and a wall
  f.map = async name => {
    const { id } = await f.ok("POST", B, { operationId: "new", name }); await f.ok("POST", B + "/" + id + "/assets?name=Plan&creator=Ada&redistribution=with-attribution", PLAN);
    const board = (await f.ok("POST", B + "/" + id + "/boards", { operationId: "room", name: "Boathouse", background: { digest: DIGEST }, grid: { squareSizePx: 32, offsetXPx: 0, offsetYPx: 0 } })).id;
    await f.ok("POST", B + "/" + id + "/commands", { operationId: "draw", expectedRevision: 0, boardId: board, commands: [{ type: "addEntity", entity: { layerId: "structure", id: "w1", kind: "wall", a: [0, 2 * T], b: [3 * T, 2 * T] } }] }); return { id, board };
  };
  // a draft campaign and a Create session of it that is not opened
  f.beside = async title => {
    const c = await f.ok("POST", "/api/library/campaigns", { title }), made = await f.ok("POST", "/api/games", { campaign: c.ref, mode: "authoring", name: "Create session", open: false });
    return { ref: c.ref, id: made.game.id, key: { "x-game-key": made.dmKey }, q: "?session=" + made.game.id };
  };
  return f;
}

test("a map of the Map Builder's page and a picture go into a campaign beside a game, and the saved campaign is played on them", async t => {
  const f = await host(t), dm = await f.screen("dm", "Test DM"), player = await f.screen("player", "Ali");
  const { id, board } = await f.map("Harbor"), pictures = { [board]: PLAN.toString("base64") };
  const open = (await f.ok("GET", "/api/games")).running;
  await new Promise(r => setTimeout(r, 200)); const heard = [dm.messages.length, player.messages.length];
  const s = await f.beside("Frost Keep");

  // the drawn map: its room is a map of the campaign at once, with its setup
  const added = await f.ok("POST", "/api/creator/map" + s.q, { project: id, operationId: "add-1", pictures }, s.key);
  assert.deepEqual(added, { maps: ["Boathouse"] });
  assert.deepEqual(await f.ok("POST", "/api/creator/map" + s.q, { project: id, operationId: "add-1", pictures }, s.key), added, "asked again after a lost answer, it is the same map");
  // a plain picture: a map with no setup yet
  const plain = await f.ok("POST", "/api/creator/map/picture" + s.q + "&name=" + encodeURIComponent("Ice Cave"), PLAN, { ...s.key, "content-type": "image/png" });
  assert.equal(plain.name, "Ice Cave");
  let maps = (await f.ok("GET", "/api/creator" + s.q, undefined, s.key)).maps;
  assert.deepEqual(maps.map(m => [m.name, m.setup, m.uploaded]), [["Boathouse", true, false], ["Ice Cave", false, false]]);
  const file = await fetch(f.base + "/api/creator/file" + s.q + "&at=" + encodeURIComponent(plain.url), { headers: s.key });
  assert.equal(file.status, 200); assert.ok(Buffer.from(await file.arrayBuffer()).equals(PLAN));

  // refusals: the same name, something that is no picture, a map that is not there, nobody's session
  assert.deepEqual([(await f.ask("POST", "/api/creator/map/picture" + s.q + "&name=ice%20cave", PLAN, s.key)).body.error.code, (await f.ask("POST", "/api/creator/map/picture" + s.q + "&name=Text", Buffer.from("not a picture"), s.key)).body.error.code], ["NAME_TAKEN", "BAD_PICTURE"]);
  assert.equal((await f.ask("POST", "/api/creator/map" + s.q, { project: "map_nothing", operationId: "x", pictures: {} }, s.key)).body.error.code, "NO_PROJECT");
  assert.equal((await f.ask("POST", "/api/creator/map" + s.q, { project: id, operationId: "nopic", pictures: {} }, s.key)).body.error.code, "NO_PICTURE");
  assert.equal((await f.ask("POST", "/api/creator/map/remove" + s.q, { url: "/content/Lairs/images/None%20map.png" }, s.key)).body.error.code, "NO_MAP");
  assert.equal((await f.ask("POST", "/api/creator/map/picture" + s.q + "&name=Mine", PLAN, { "x-game-key": "wrong" })).status, 403);
  assert.equal((await f.ask("POST", "/api/creator/map/picture" + s.q + "&name=Mine", PLAN, { ...s.key, "x-connection": player.id })).status, 403, "never from a player's screen");

  // a second plain picture comes and goes; a second room of the drawing too
  const gone = await f.ok("POST", "/api/creator/map/picture" + s.q + "&name=Mistake", PLAN, s.key);
  assert.deepEqual(await f.ok("POST", "/api/creator/map/remove" + s.q, { url: gone.url }, s.key), { removed: true });
  const twice = await f.ok("POST", "/api/creator/map" + s.q, { project: id, operationId: "add-2", pictures }, s.key); assert.deepEqual(twice.maps, ["Boathouse 2"]);
  maps = (await f.ok("GET", "/api/creator" + s.q, undefined, s.key)).maps;
  assert.deepEqual(await f.ok("POST", "/api/creator/map/remove" + s.q, { url: maps.find(m => m.name === "Boathouse 2").url }, s.key), { removed: true });
  maps = (await f.ok("GET", "/api/creator" + s.q, undefined, s.key)).maps;
  assert.deepEqual(maps.map(m => m.name), ["Boathouse", "Ice Cave"]);

  // the campaign is checked and saved, still beside the game
  const check = await f.ok("GET", "/api/creator/validate" + s.q, undefined, s.key); assert.deepEqual(check.errors, []);
  const kept = await f.ok("POST", "/api/games/" + s.id + "/save-to-library", undefined, s.key); assert.equal(kept.templateVersion, 1);
  assert.equal((await f.ok("GET", "/api/games")).running, open, "the game that was open is still the open one");
  await new Promise(r => setTimeout(r, 200)); assert.deepEqual([dm.messages.length, player.messages.length], heard, "its screens heard nothing");

  // a game of the saved campaign has both maps, the drawn one with its wall
  const game = await f.ok("POST", "/api/games", { campaign: s.ref, name: "First night" }, { "x-connection": dm.id });
  const table = await f.screen("dm", "Table DM", "&gamekey=" + encodeURIComponent(game.dmKey)), hello = table.messages.find(m => m.catalog) || {};
  const played = (hello.catalog || { maps: [] }).maps.filter(m => ["Boathouse", "Ice Cave"].includes(m.name));
  assert.deepEqual(played.map(m => m.name).sort(), ["Boathouse", "Ice Cave"]);
  const setup = await f.ok("GET", "/api/map-configuration?map=" + encodeURIComponent(played.find(m => m.name === "Boathouse").url), undefined, { "x-connection": table.id });
  assert.ok(JSON.stringify(setup).includes("wall"), "the drawn room came with its wall");
});

test("a map the session's saved game stands on is taken away at the table only, and without the builders there is no such route", async t => {
  const f = await host(t), s = await f.beside("Ash Tower");
  const plain = await f.ok("POST", "/api/creator/map/picture" + s.q + "&name=Cellar", PLAN, s.key);
  // the session goes to the table once and comes back: its saved game knows the map
  await f.ok("POST", "/api/games/" + s.id + "/resume", undefined, s.key);
  const dm = await f.screen("dm", "Test DM", "&gamekey=" + encodeURIComponent(s.key["x-game-key"]));
  await f.ok("POST", "/api/action", { type: "chat", text: "At the table.", who: "Test DM", role: "dm" }, { "x-connection": dm.id, "x-role": "dm", "x-name": "Test DM" });
  await f.ok("POST", "/api/games/main/resume", undefined, s.key);
  const refused = await f.ask("POST", "/api/creator/map/remove" + s.q, { url: plain.url }, s.key);
  assert.deepEqual([refused.status, refused.body.error.code], [409, "MAP_IN_USE"]);

  const off = await host(t, { BUILDERS: "" });
  assert.equal((await off.ask("POST", "/api/creator/map/picture?session=g-0123456789&name=X", PLAN)).status, 404);
});

test("creatures are placed on a map of a session that was never at the table: the saved campaign starts a game with them there", async t => {
  const f = await host(t), s = await f.beside("Frost Keep"), dm = await f.screen("dm", "Test DM");
  const map = await f.ok("POST", "/api/creator/map/picture" + s.q + "&name=Cellar", PLAN, s.key);
  await f.ok("POST", "/api/creator/creature" + s.q, { role: "monster", name: "Snow Goblin", type: "small humanoid", ac: 13, hp: 9, attackBonus: 4, attacks: [{ name: "Icicle", kind: "melee", damage: "1d6+2", damageType: "cold" }], powers: [] }, s.key);
  assert.deepEqual((await f.ok("GET", "/api/creator" + s.q, undefined, s.key)).start, []);
  const place = body => f.ask("POST", "/api/creator/placed" + s.q, body, s.key);

  let r = await place({ add: { role: "monster", name: "Snow Goblin", map: map.url, count: 3, hidden: true } });
  assert.equal(r.status, 200, JSON.stringify(r.body)); assert.equal(r.body.placed.length, 3);
  assert.deepEqual(r.body.placed.map(p => [p.index, p.name, p.kind, p.map, p.hidden]), [0, 1, 2].map(i => [i, "Snow Goblin", "monster", map.url, true]));
  assert.equal(new Set(r.body.placed.map(p => p.x + "," + p.y)).size, 3, "each stands on a place of its own");
  assert.match(r.body.placed[0].url, /^\/letter\//, "no picture: a lettered token");
  // moved, and one taken away; a list that changed meanwhile is not guessed at
  r = await place({ move: { index: 1, name: "Snow Goblin", x: 0.75, y: 0.25 } }); assert.deepEqual([r.body.placed[1].x, r.body.placed[1].y], [0.75, 0.25]);
  r = await place({ remove: { index: 2, name: "Snow Goblin" } }); assert.equal(r.body.placed.length, 2);
  assert.deepEqual([(await place({ remove: { index: 2, name: "Snow Goblin" } })).body.error.code, (await place({ move: { index: 0, name: "Someone else", x: 0, y: 0 } })).body.error.code], ["PLACED_CHANGED", "PLACED_CHANGED"]);
  assert.deepEqual([(await place({ add: { role: "monster", name: "Nobody", map: map.url, count: 1 } })).body.error.code, (await place({ add: { role: "monster", name: "Snow Goblin", map: "/content/Lairs/images/None%20map.png", count: 1 } })).body.error.code,
    (await place({ add: { role: "monster", name: "Snow Goblin", map: map.url, count: 21 } })).body.error.code, (await place({ move: { index: 0, name: "Snow Goblin", x: "left", y: 0 } })).body.error.code, (await place({})).body.error.code], ["NO_CREATURE", "NO_MAP", "BAD_COUNT", "BAD_PLACE", "BAD_REQUEST"]);
  // a map something stands on at the start is not taken away
  assert.equal((await f.ask("POST", "/api/creator/map/remove" + s.q, { url: map.url }, s.key)).body.error.code, "MAP_IN_USE");

  // saved beside the game, and played: both goblins wait on the map, hidden, where they were put
  const kept = await f.ok("POST", "/api/games/" + s.id + "/save-to-library", undefined, s.key); assert.equal(kept.tokens, 2);
  const game = await f.ok("POST", "/api/games", { campaign: s.ref, name: "First night" }, { "x-connection": dm.id });
  const table = await f.screen("dm", "Table DM", "&gamekey=" + encodeURIComponent(game.dmKey)), hello = table.messages.find(m => m.state) || {};
  const there = ((hello.state || {}).tokens || []).filter(x => x.name === "Snow Goblin");
  assert.deepEqual(there.map(x => [x.kind, x.hidden, x.hpMax, x.x, x.y]).sort(), [["monster", true, 9, 0.2, 0.3], ["monster", true, 9, 0.75, 0.25]].sort());

  // once a session has been at the table, its tokens are in its saved game: placing is done there
  const other = await f.beside("Ash Tower");
  await f.ok("POST", "/api/games/" + other.id + "/resume", undefined, { ...other.key, "x-game-key": other.key["x-game-key"] + "," + game.dmKey });
  const at = await f.screen("dm", "Test DM", "&gamekey=" + encodeURIComponent(other.key["x-game-key"]));
  await f.ok("POST", "/api/action", { type: "chat", text: "At the table.", who: "Test DM", role: "dm" }, { "x-connection": at.id, "x-role": "dm", "x-name": "Test DM" });
  await f.ok("POST", "/api/games/main/resume", undefined, other.key);
  assert.equal((await f.ok("GET", "/api/creator" + other.q, undefined, other.key)).start, undefined);
  const no = await f.ask("POST", "/api/creator/placed" + other.q, { add: { role: "monster", name: "X", map: "m", count: 1 } }, other.key); assert.deepEqual([no.status, no.body.error.code], [409, "NEEDS_TABLE"]);
});
