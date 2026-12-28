// Run from repository root: node --test app/tests/map-brushes.test.js
// Free shapes, paths, roofs, layers, several things at once, templates, and the DM's own pictures as art (client/map-builder-core.js,
// engine/map-drafts.js; docs/map-builder-draw.md). The page itself was tried in a browser.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const zlib = require("node:zlib");
const Core = require("../client/map-builder-core.js");
const Kits = require("../engine/map-kits.js");
const Scene = require("../engine/scene-model.js");
const { apply, MAX_COMMANDS } = require("../engine/scene-commands.js");
const { compile } = require("../engine/scene-compile.js");
const { apiFixture } = require("./api-test-kit.js");
const T = 1024, kit = { id: "harbor-kit", version: "1.0.0", assets: [{ id: "barrel", squares: [1, 1] }, { id: "boat", squares: [2, 4] }] }, squaresOf = n => (kit.assets.find(a => a.id === n.split("/")[1]) || {}).squares;
const blank = (columns = 20, rows = 10) => Scene.validateScene({ schemaVersion: 1, boardId: "b", role: "tactical", grid: { columns, rows, feetPerSquare: 5, pixelsPerSquare: 32 }, frame: { datumId: "ground", originElevationFt: 0, axisSign: 1 }, packRefs: [{ id: "harbor-kit", version: "1.0.0" }],
  layers: [{ id: "ground", order: 0 }, { id: "furniture", order: 10 }, { id: "structure", order: 20 }], entities: [] });
const run = (scene, commands) => apply(scene, commands).scene, last = s => s.entities.at(-1), pt = (...p) => p.map(v => v * T);
const seeded = (n = 7) => () => { n = (n * 16807) % 2147483647; return n / 2147483647; };
// a house: four walls, a door in the lower one, a floor, a barrel, a slope and a roof
function house(s = blank()) {
  s = run(s, Core.drawRoom(s, [pt(1, 1), pt(5, 1), pt(5, 4), pt(1, 4)], { kit, wall: "stone-wall", floor: "planks" }));
  s = run(s, Core.placeOpening(s, Core.openingPlace(s, pt(2.5, 4)), "door", kit, "oak-door"));
  s = run(s, Core.placeProp(s, kit, kit.assets[0], pt(2.5, 2.5), 90)); s = run(s, Core.placeArea(s, [pt(3, 1), pt(4, 1), pt(4, 3), pt(3, 3)], { slope: { toward: "up", fromFt: 0, toFt: 10 } }));
  return run(s, Core.drawShape(s, kit, "tiles", "roof", [pt(1, 1), pt(5, 1), pt(5, 4), pt(1, 4)]));
}

test("shapes, paths and roofs are for the picture only, may have many corners, and older drawings read as before", () => {
  let s = blank(); s = run(s, Core.drawShape(s, kit, "grass", "floor", [pt(1, 1), pt(4, 1.5), pt(3, 5), pt(1, 1)], { smooth: true })); assert.deepEqual([last(s).points.length, last(s).smooth], [3, true], "closed on its first corner");
  s = run(s, Core.drawShape(s, kit, "sand", "path", [pt(0, 5), pt(4, 6), pt(9, 5)], { widthTicks: 2 * T })); assert.equal(last(s).kind, "path");
  assert.equal(Core.drawShape(s, kit, "sand", "path", [pt(1, 1), pt(1, 1)]), null); assert.equal(Core.drawShape(s, kit, "sand", "floor", [pt(1, 1), pt(2, 1)]), null);
  s = run(s, Core.drawShape(s, kit, "tiles", "roof", [pt(1, 1), pt(5, 1), pt(5, 4)])); assert.deepEqual([last(s).layerId, s.layers.at(-1)], ["roofs", { id: "roofs", order: 30, locked: false, name: "Roofs" }]);
  assert.equal(run(s, Core.drawShape(s, kit, "tiles", "roof", [pt(6, 1), pt(9, 1), pt(9, 4)])).layers.length, 4, "one layer for all roofs"); assert.deepEqual(compile(s, { map: "/map-uploads/a.png" }), compile(blank(), { map: "/map-uploads/a.png" }));
  const wrong = (change, code) => { const c = structuredClone(s); change(c.entities); assert.throws(() => Scene.validateScene(c), { code }); };
  wrong(e => { e[0].points = Array(201).fill(pt(1, 1)); }, "BAD_SHAPE"); wrong(e => { e[1].widthTicks = 3; }, "BAD_NUMBER"); wrong(e => { e[2].smooth = "yes"; }, "BAD_CHOICE"); wrong(e => { e[1].material = "other/sand"; }, "MISSING_PACK");
  const named = structuredClone(s); named.layers[3].name = "<b>"; assert.throws(() => Scene.validateScene(named), { code: "BAD_TEXT" });
  // found where it is painted, and through a layer that is out of sight
  assert.equal(Core.thingAt(s, pt(4, 6.8), squaresOf).kind, "path"); assert.equal(Core.thingAt(s, pt(4, 7.6), squaresOf), null); assert.equal(Core.thingAt(s, pt(3, 1.8), squaresOf).kind, "roof"); assert.equal(Core.thingAt(s, pt(3, 1.8), squaresOf, 100, new Set(["roofs"])).kind, "floor");
});

test("a line drawn by hand keeps its shape with few points, and strewn things repeat with the same chance", () => {
  const wave = Array.from({ length: 600 }, (_, i) => [i * 20, Math.round(4 * T + Math.sin(i / 40) * T)]), thin = Core.simplify(wave); assert.ok(thin.length < 80 && thin.length > 8); assert.deepEqual([thin[0], thin.at(-1)], [wave[0], wave.at(-1)]);
  for (const p of wave) assert.ok(thin.some((a, i) => i && Math.abs(p[0] - a[0]) + Math.abs(p[1] - a[1]) < 3 * T)); assert.ok(Core.simplify(Array.from({ length: 5000 }, (_, i) => [i, i % 2 ? 0 : 900]), 1).length <= 200);
  assert.deepEqual(Core.along([pt(0, 0), pt(3, 0)], T), [pt(0, 0), pt(1, 0), pt(2, 0), pt(3, 0)]);
  const strew = () => Core.scatter(blank(), kit, kit.assets[0], [pt(1, 1), pt(9, 1)], seeded()), s = run(blank(), strew()); assert.deepEqual(strew(), strew()); assert.ok(s.entities.length > 8); assert.ok(new Set(s.entities.map(e => e.turn)).size > 3);
});

test("a thing turns by 15 degrees, is mirrored and sized, and is found where it then lies; corners are moved, added and dropped", () => {
  let s = run(blank(), Core.placeProp(blank(), kit, kit.assets[1], pt(6, 5), 0)); const boat = () => last(s), at = (x, y) => !!Core.thingAt(s, pt(x, y), squaresOf);
  assert.ok(at(6, 6.8) && !at(7.8, 5)); s = run(s, Core.turn(boat(), 90)); assert.ok(!at(6, 6.8) && at(7.8, 5)); s = run(s, Core.turn(boat(), 45)); assert.equal(boat().turn, 135); assert.ok(at(7.2, 6.2) || at(4.8, 6.2));
  s = run(s, Core.change(boat(), { percent: 50, mirror: true, turn: 0 })); assert.ok(!at(6, 6.8) && at(6, 5.9)); assert.throws(() => run(s, Core.change(boat(), { turn: 10 })), { code: "BAD_NUMBER" }); assert.throws(() => run(s, Core.change(boat(), { percent: 5 })), { code: "BAD_NUMBER" });
  s = run(s, Core.drawShape(s, kit, "grass", "floor", [pt(1, 1), pt(4, 1), pt(4, 4)])); s = run(s, Core.moveCorner(s, last(s), 1, pt(99, 1))); assert.deepEqual(last(s).points[1], pt(20, 1), "never off the board");
  s = run(s, Core.addCorner(s, last(s), 2, pt(1, 4))); assert.equal(last(s).points.length, 4); s = run(s, Core.dropCorner(last(s), 0)); assert.equal(last(s).points.length, 3); assert.equal(Core.dropCorner(last(s), 0), null);
  s = run(s, Core.drawWall(s, pt(1, 8), pt(5, 8), { kit, wall: "stone-wall" })); s = run(s, Core.moveCorner(s, last(s), 1, pt(5, 6))); assert.deepEqual([last(s).a, last(s).b], [pt(1, 8), pt(5, 6)]); assert.equal(Core.addCorner(s, last(s), 0, pt(3, 8)), null);
});

test("several things move, turn and are mirrored as one, with the doors of their walls, and stay playable", () => {
  let s = house(); const all = s.entities.map(e => e.id), kinds = e => e.kind, door = x => x.entities.find(e => e.kind === "opening"), setup = x => compile(x, { map: "/map-uploads/a.png" }).configuration;
  assert.deepEqual(Core.inBox(s, pt(.5, .5), pt(5.5, 4.5), squaresOf).length, all.length - 1, "all but the door, which goes with its wall"); assert.equal(Core.inBox(s, pt(.5, .5), pt(3, 4.5), squaresOf).length, 2, "the left wall and the barrel");
  const moved = run(s, Core.moveAll(s, all, pt(-9, 2))); assert.deepEqual(Core.drawRoom(moved, [pt(0, 3), pt(4, 3), pt(4, 6), pt(0, 6)], { kit, wall: "stone-wall" }), null, "against the edge, as one piece");
  let turned = s; for (let i = 0; i < 4; i++) { turned = run(turned, Core.alterAll(turned, all, "turn")); if (!i) { const w = turned.entities.find(e => e.id === door(turned).parentId); assert.equal(w.a[0], w.b[0], "the door is in an upright wall now"); assert.equal(turned.entities.find(e => e.slope).slope.toward, "right"); setup(turned); } }
  assert.deepEqual(setup(turned), setup(s), "four quarters are a whole turn"); const twice = run(run(s, Core.alterAll(s, all, "mirror")), Core.alterAll(run(s, Core.alterAll(s, all, "mirror")), all, "mirror")); assert.deepEqual(setup(twice), setup(s)); assert.deepEqual(twice.entities.map(kinds), s.entities.map(kinds));
  assert.equal(Core.alterAll(run(blank(), Core.fillFloor(blank(), kit, "grass", [pt(0, 0), pt(20, 0), pt(20, 10), pt(0, 10)])), [run(blank(), Core.fillFloor(blank(), kit, "grass", [pt(0, 0), pt(20, 0), pt(20, 10), pt(0, 10)], seeded())).entities[0].id], "turn"), null, "there is no room to turn it");
  const two = run(s, Core.duplicate(s, all)); assert.equal(two.entities.length, 2 * all.length); assert.equal(new Set(two.entities.map(e => e.id)).size, 2 * all.length); assert.equal(two.layers.length, s.layers.length);
  const undone = apply(two, apply(s, Core.duplicate(s, all, seeded())).inverse.length ? Core.removeAll(two, two.entities.slice(all.length).map(e => e.id)) : []).scene; assert.deepEqual(undone.entities, s.entities, "removed with its door");
});

test("a template is put down in another room with new ids and links of its own, or refused", () => {
  const s = house(), t = Core.template(s, s.entities.map(e => e.id)); assert.deepEqual([t.columns, t.rows, t.packRefs], [4, 3, [{ id: "harbor-kit", version: "1.0.0" }]]); assert.ok(t.entities.every(e => !e.a || Math.min(...e.a) >= 0));
  let other = { ...blank(30, 30), packRefs: [] }; other = run(other, Core.placeTemplate(other, t, pt(10, 10))); other = run(other, Core.placeTemplate(other, t, pt(28, 28))); assert.equal(other.entities.length, 2 * s.entities.length); compile(other, { map: "/map-uploads/a.png" });
  const ids = new Set(other.entities.map(e => e.id)); assert.equal(ids.size, other.entities.length); assert.ok(other.entities.filter(e => e.parentId).every(e => ids.has(e.parentId)));
  assert.throws(() => Core.placeTemplate({ ...blank(), packRefs: [{ id: "harbor-kit", version: "2.0.0" }] }, t, [0, 0]), /another version/); const small = Scene.validateScene({ ...blank(), grid: { columns: 5, rows: 5, feetPerSquare: 5, pixelsPerSquare: 32 } }); assert.throws(() => Core.placeTemplate(small, { ...t, columns: 9, entities: t.entities.map(e => e.b ? { ...e, b: pt(9, 0) } : e) }, [0, 0]), /larger than this room/);
  assert.equal(Core.template(s, []), null); assert.equal(MAX_COMMANDS, 2500);
});

test("reordering layers changes the picture and nothing in play", () => {
  const s = house(), up = run(s, [{ type: "changeLayer", id: "ground", set: { order: 99 } }, { type: "addLayer", layer: { id: "layer-1", order: 5, name: "Canopy" } }]); assert.deepEqual(compile(up, { map: "/map-uploads/a.png" }), compile(s, { map: "/map-uploads/a.png" }));
});

function png(size) {
  const table = Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; }), crc = b => { let c = 0xffffffff; for (const x of b) c = table[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
  const chunk = (type, data) => { const head = Buffer.alloc(4), end = Buffer.alloc(4), body = Buffer.concat([Buffer.from(type), data]); head.writeUInt32BE(data.length); end.writeUInt32BE(crc(body)); return Buffer.concat([head, body, end]); };
  const head = Buffer.alloc(13); head.writeUInt32BE(size, 0); head.writeUInt32BE(size, 4); head[8] = 8; const row = Buffer.alloc(size + 1, 90); row[0] = 0;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", head), chunk("IDAT", zlib.deflateSync(Buffer.concat(Array(size).fill(row)))), chunk("IEND", Buffer.alloc(0))]);
}

test("a picture of the DM's own becomes art, stays as it is while a room uses it, and templates are kept, backed up and private", { timeout: 60000 }, async t => {
  const f = await apiFixture(t, { env: { MAP_BUILDER: "1" } }), dm = await f.screen("dm", "Test DM"), ada = await f.screen("player", "Ada"), as = s => ({ "x-connection": s.id }), B = "/api/v1/game/backups";
  const call = async (p, b, s = dm) => { const r = b === undefined ? await f.get(p, as(s)) : await f.post(p, b, as(s)); return { status: r.status, body: await r.json() }; }, code = r => [r.status, (r.body.error || {}).code];
  const P = "/api/map-projects", project = (await call(P, { operationId: "p", name: "Vale" })).body.id, at = P + "/" + project, board = (await call(at + "/boards", { operationId: "b", name: "Village", grid: { columns: 12, rows: 12, feetPerSquare: 5, pixelsPerSquare: 40 } })).body.id;
  const send = async (bytes, name) => (await fetch(f.base + at + "/assets?" + new URLSearchParams({ name, redistribution: "allowed" }), { method: "POST", body: bytes, headers: as(dm) })).json();
  const pic = await send(png(64), "Banner"), about = b => call(at + "/assets/" + pic.digest.slice(7), b);
  for (const art of [{ kind: "script", squares: [1, 1] }, { kind: "prop", squares: [0, 1] }, { kind: "prop", squares: [1] }, { kind: "prop", squares: [1, 1], url: "http://x" }, "prop"]) assert.deepEqual(code(await about({ art })), [400, "BAD_ART"]); assert.deepEqual(code(await about({})), [400, "BAD_REQUEST"]); assert.deepEqual(code(await about({ creator: "Me" })), [400, "BAD_REQUEST"]);
  const banner = { type: "addEntity", entity: { id: "flag", kind: "prop", layerId: "furniture", at: [2 * T, 2 * T], asset: "my-pictures/" + Kits.artId(pic) } }, packs = { type: "setPacks", packRefs: [{ id: "my-pictures", version: "1.0.0" }] }; let revision = 0;
  const edit = async commands => { const r = await call(at + "/commands", { operationId: "e" + Math.random().toString(36).slice(2), expectedRevision: revision, boardId: board, commands }); if (r.status === 200) revision = r.body.revision; return r; };
  assert.deepEqual(code(await edit([packs, banner])), [422, "NO_SUCH_ART"], "nobody said it is art yet"); const art = { kind: "prop", squares: [2, 2] }, made = await about({ art, name: "Red banner" }); assert.deepEqual([made.status, made.body.art, made.body.name, made.body.license.redistribution], [200, art, "Red banner", "allowed"]);
  assert.equal((await edit([packs, banner])).status, 200); assert.deepEqual(code(await about({ art: null })), [409, "ART_IN_USE"]); assert.deepEqual(code(await about({ art: { kind: "wall", squares: [2, 2] } })), [409, "ART_IN_USE"]); assert.equal((await about({ art, name: "Banner" })).status, 200);

  const template = { columns: 2, rows: 2, packRefs: packs.packRefs, entities: [{ ...banner.entity, at: [T, T] }] }, keep = (body, s) => call(at + "/templates", body, s);
  const kept = await keep({ operationId: "t", name: "Flag", template }); assert.deepEqual([kept.status, kept.body.things], [201, 1]); assert.deepEqual((await keep({ operationId: "t", name: "Flag", template })).body, kept.body, "asked twice, kept once"); assert.deepEqual(code(await keep({ operationId: "t", name: "Other", template })), [409, "OPERATION_REUSED"]);
  const wrong = async (change, want) => { const x = structuredClone(template); change(x); assert.deepEqual(code(await keep({ operationId: "w", name: "Wrong", template: x })), want); };
  await wrong(x => { x.entities[0].asset = "my-pictures/other"; }, [422, "NO_SUCH_ART"]); await wrong(x => { x.entities = []; }, [400, "BAD_REQUEST"]); await wrong(x => { x.entities = [{ id: "d", kind: "opening", layerId: "structure", parentId: "gone", offsetTicks: 0, widthTicks: T }]; }, [422, "MISSING_LINK"]); await wrong(x => { x.entities = Array.from({ length: 901 }, (_, i) => ({ ...banner.entity, id: "e" + i })); }, [413, "TOO_MANY"]);
  assert.equal((await edit([{ type: "removeEntity", id: "flag" }])).status, 200); assert.deepEqual(code(await about({ art: null })), [409, "ART_IN_USE"], "the template uses it still");
  assert.equal((await keep({ operationId: "x", name: "No", template }, ada)).status, 403); assert.equal((await call(at + "/templates/" + kept.body.id, undefined, ada)).status, 403); assert.deepEqual((await call(at + "/templates/" + kept.body.id)).body.entities[0].at, [T, T]);

  // a backup of the game brings back a template that was removed since, and what the picture is used as
  const backup = (await call(B, {})).body, id = (backup.backup || backup).id || (await call(B)).body.backups[0].id; assert.deepEqual((await call(at + "/templates/" + kept.body.id, { remove: true })).body, { removed: kept.body.id }); assert.deepEqual(code(await call(at + "/templates/" + kept.body.id)), [404, "NO_TEMPLATE"]); assert.equal((await about({ art: null })).body.art, undefined);
  const back = await call(B + "/" + id + "/restore?drawings=yes", {}); assert.equal(back.status, 200, JSON.stringify(back.body)); const again = await f.screen("dm", "Test DM"), now = (await call(P, undefined, again)).body.projects[0]; assert.deepEqual([now.templates.map(x => x.name), now.assets[0].art], [["Flag"], art]);
});
