// Run from repository root: node --test app/tests/improvised-actions-builders.test.js
// "Try Something Cool" with what the builders make (docs/improvised-actions.md): things drawn in a room, and rulings of the Homebrew Builder.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { deflateSync, crc32 } = require("node:zlib");
const Geometry = require("../engine/scene-geometry.js");
const { apiFixture, until } = require("./api-test-kit.js");
const T = Geometry.TICKS, J = { "content-type": "application/json" };
function png(w, h) {
  const chunk = (type, data) => { const head = Buffer.alloc(4), end = Buffer.alloc(4), body = Buffer.concat([Buffer.from(type), data]); head.writeUInt32BE(data.length); end.writeUInt32BE(crc32(body)); return Buffer.concat([head, body, end]); };
  const size = Buffer.alloc(13); size.writeUInt32BE(w, 0); size.writeUInt32BE(h, 4); size[8] = 8;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", size), chunk("IDAT", deflateSync(Buffer.alloc((w + 1) * h))), chunk("IEND", Buffer.alloc(0))]);
}
const hero = { id: "hero-00a", name: "Hero A", cls: "Fighter", level: 3, hp: 30, hpMax: 30, ac: 14, speed: 30, abil: { str: 16, dex: 14, con: 12, int: 10, wis: 10, cha: 10 }, skills: {} };

test("a barrel drawn in a room can be used without the DM placing it, taken away, and put back", { timeout: 60000 }, async t => {
  const f = await apiFixture(t, { env: { MAP_BUILDER: "1" } }), dm = await f.screen("dm", "Test DM"), as = s => ({ "x-connection": s.id });
  const post = async (p, b) => { const r = await f.post("/api/map-projects" + p, b, as(dm)), body = await r.json(); assert.ok(r.ok, JSON.stringify(body)); return body; };
  const project = (await post("", { operationId: "p", name: "Harbor" })).id, board = (await post("/" + project + "/boards", { operationId: "b", name: "Cellar", grid: { columns: 10, rows: 10, feetPerSquare: 5, pixelsPerSquare: 20 } })).id;
  const prop = (id, asset, x, y) => ({ type: "addEntity", entity: { id, kind: "prop", layerId: "structure", asset: "harbor-kit/" + asset, at: [(x + .5) * T, (y + .5) * T] } });
  await post("/" + project + "/commands", { operationId: "c1", expectedRevision: 0, boardId: board, commands: [{ type: "setPacks", packRefs: [{ id: "harbor-kit", version: "1.0.0" }] }, prop("b-near", "barrel", 4, 4), prop("b-far", "barrel", 9, 9), prop("t1", "torch", 3, 5), prop("ch", "chair", 5, 5)] });
  const made = await fetch(f.base + "/api/map-projects/" + project + "/publish?" + new URLSearchParams({ boardId: board, operationId: "one", expectedRevision: 1, sight: "off" }), { method: "POST", body: png(200, 200), headers: as(dm) }), room = await made.json(); assert.equal(made.status, 200, JSON.stringify(room));
  const act = async (a, s = dm, role = "dm", who = "Test DM") => { const r = await fetch(f.base + "/api/action", { method: "POST", headers: { ...J, ...as(s) }, body: JSON.stringify({ who, role, connection: s.id, ...a }) }), text = await r.text(); assert.ok(r.ok, text); return text ? JSON.parse(text) : {}; };
  await act({ type: "map", url: room.url }); await act({ type: "sheet", owner: "Brin", sheet: hero });
  const player = await f.screen("player", "Brin", "&hero=hero-00a"), view = async () => (await f.get("/api/improvised?map=" + encodeURIComponent(room.url), as(dm))).json();
  let v = await view(); assert.deepEqual(v.things.map(x => [x.name, x.kind, x.from]), [["Barrel", "slippery", "room"], ["Barrel", "slippery", "room"], ["Wall torch", "fire", "room"]]);
  await act({ type: "add", map: room.url, name: "Hero A", kind: "hero", x: .45, y: .55, sheetId: "hero-00a", owner: "Brin" });
  const look = async () => (await act({ type: "improvLook" }, player, "player", "Brin")).improv; let seen = await look(); assert.ok(seen, "the hero stands in the room");
  assert.deepEqual(seen.things.map(x => x.id).sort(), ["drawn-b-near", "drawn-t1"], "of two barrels the nearest one, and no chair");
  assert.ok(seen.choices.some(c => c.name === "Make them slip on the barrel")); assert.ok(!JSON.stringify(player.messages).includes("b-far"));
  await act({ type: "improvSet", map: room.url, removeThing: "drawn-b-near" }); v = await view(); assert.deepEqual(v.taken, [{ id: "drawn-b-near", name: "Barrel" }]); assert.deepEqual((await look()).things.map(x => x.id).sort(), ["drawn-b-far", "drawn-t1"]);
  await act({ type: "improvSet", map: room.url, restoreThing: "drawn-b-near" }); assert.equal((await view()).things.length, 3); assert.deepEqual((await view()).taken, []);
  // changed by the DM: theirs counts; switched off: nothing drawn is offered
  await act({ type: "improvSet", map: room.url, thing: { ...v.things.find(x => x.id === "drawn-t1"), name: "Magic torch", dc: 18 } }); assert.equal((await view()).things.find(x => x.id === "drawn-t1").from, "game");
  await act({ type: "improvSet", settings: { drawn: false } }); assert.deepEqual((await look()).things.map(x => x.name), ["Magic torch"]);
  // the walls of the room changed at the table: what is drawn in it stays usable
  await act({ type: "improvSet", settings: null });
  const config = (await (await f.get("/api/map-configuration?map=" + encodeURIComponent(room.url), as(dm))).json()).configuration, { usable, ...rest } = config; assert.equal(usable.length, 3);
  assert.ok((await f.post("/api/map-configuration", { type: "save", url: room.url, configuration: rest }, as(dm))).ok); assert.equal((await view()).things.length, 3);
});

test("a ruling of the Homebrew Builder is offered in the game it was added to, and in every game of a campaign", { timeout: 60000 }, async t => {
  const f = await apiFixture(t, { env: { BUILDERS: "1" } }); let n = 0;
  const ask = async (method, p, body, more = {}) => { const r = await fetch(f.base + p, { method, headers: { ...J, ...more }, body: body && JSON.stringify(body) }), out = await r.json().catch(() => ({})); return [r.status, out]; };
  const data = { ruling: { kind: "check", skill: "Athletics", dc: 15, cost: "action", target: "object", success: [{ do: "tell", text: "The table flips." }], repeat: "once" }, text: "Dinner is over." };
  const [bad, why] = await ask("POST", "/api/builder/mechanic", { name: "Broken", data: { ruling: { kind: "check", skill: "Juggling" } } }); assert.equal(bad, 400); assert.match(why.error.message, /ruling/);
  const [status, thing] = await ask("POST", "/api/builder/mechanic", { name: "Flip the table", data }); assert.equal(status, 201, JSON.stringify(thing));
  const [, camp] = await ask("POST", "/api/library/campaigns", { title: "Mine" }), add = to => ask("POST", `/api/builder/mechanic/${thing.id}/add`, { operationId: "operation-" + n++, ...to.body }, to.key ? { "x-game-key": to.key } : {});
  const play = async (campaign, keys, mode) => { const [s, g] = await ask("POST", "/api/games", { campaign, ...(mode ? { mode } : {}) }, keys ? { "x-game-key": keys } : {}); assert.equal(s, 201, JSON.stringify(g)); const dm = await f.screen("dm", "DM", "&gamekey=" + encodeURIComponent(g.dmKey)); return { key: g.dmKey, id: g.game.id, dm, rulings: async () => (await (await f.get("/api/improvised", { "x-connection": dm.id })).json()).actions.filter(a => a.from === "homebrew").map(a => [a.name, a.say]) }; };
  const one = await play("mounted/diabolic-vtt"); assert.deepEqual(await one.rulings(), []);
  assert.equal((await add({ body: { game: one.id }, key: one.key }))[0], 200); await until("it is offered", async () => (await one.rulings()).length === 1); assert.deepEqual(await one.rulings(), [["Flip the table", "Dinner is over."]]);
  const [a, said] = await add({ body: { campaign: camp.ref }, key: one.key }); assert.equal(a, 200, JSON.stringify(said));
  const two = await play(camp.ref, one.key, "authoring"); assert.deepEqual(await two.rulings(), [["Flip the table", "Dinner is over."]], "with the campaign");
});
