// Run from repository root: node --test app/tests/map-backups.test.js
// A saved-game backup with the DM's drawings and the region maps in play (engine/backup-parts.js; docs/game-backups.md): what comes
// back, what is left alone, what is refused, and that nothing drawn is lost on the way.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const zlib = require("node:zlib");
const Parts = require("../engine/backup-parts.js");
const { apiFixture } = require("./api-test-kit.js");

const DATABASE = process.env.BUILDER_STORE === "1"; // the maps are in the database (map-draft-server.test.js)

const T = 1024;
function png(size) {
  const chunk = (type, data) => { const head = Buffer.alloc(4), end = Buffer.alloc(4), body = Buffer.concat([Buffer.from(type), data]); head.writeUInt32BE(data.length); end.writeUInt32BE(zlib.crc32(body)); return Buffer.concat([head, body, end]); };
  const head = Buffer.alloc(13); head.writeUInt32BE(size, 0); head.writeUInt32BE(size, 4); head[8] = 8; const row = Buffer.alloc(size + 1, 90); row[0] = 0;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", head), chunk("IDAT", zlib.deflateSync(Buffer.concat(Array(size).fill(row)))), chunk("IEND", Buffer.alloc(0))]);
}

test("a backup's parts: written whole, read back checked, removed without touching anything else", t => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "vtt-parts-")), dir = path.join(root, "game-1"); t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  assert.deepEqual(Parts.write(dir, { drawings: null }), []); assert.ok(!fs.existsSync(dir)); assert.deepEqual(Parts.names(dir), []); assert.equal(Parts.read(dir, "drawings"), null);
  assert.deepEqual(Parts.write(dir, { "region-maps": { a: 1 }, drawings: { b: 2 }, other: undefined }), ["drawings", "region-maps"]); assert.deepEqual(Parts.read(dir, "drawings"), { b: 2 }); assert.throws(() => Parts.write(dir, { drawings: {} }), { code: "EEXIST" });
  assert.throws(() => Parts.read(dir, "../game-1/drawings")); assert.throws(() => Parts.write(path.join(root, "game-2"), { "../x": {} })); assert.ok(!fs.existsSync(path.join(root, "game-2")), "half a folder is not left");
  const file = path.join(dir, "drawings.json"), whole = fs.readFileSync(file, "utf8");
  for (const bad of [whole.slice(0, -5), "{}", "null", whole.replace('"part":"drawings"', '"part":"x"'), whole.replace('"schemaVersion":1', '"schemaVersion":2')]) { fs.writeFileSync(file, bad); assert.throws(() => Parts.read(dir, "drawings"), /^Error: its drawings/); }
  fs.writeFileSync(path.join(dir, "notes.txt"), "mine"); Parts.remove(dir); assert.deepEqual(fs.readdirSync(dir), ["notes.txt"]); fs.unlinkSync(path.join(dir, "notes.txt")); Parts.remove(dir); assert.ok(!fs.existsSync(dir));
});

test("drawings and region maps through a backup, more drawing, a restore and a restart", { timeout: 120000 }, async t => {
  const f = await apiFixture(t, { env: { MAP_BUILDER: "1" } }), P = "/api/map-projects", B = "/api/v1/game/backups"; let dm = await f.screen("dm", "Test DM");
  const call = async (p, b, method) => { const h = { "x-connection": dm.id, "x-role": "dm", "x-name": "Test DM", "content-type": "application/json" }, r = method === "POST" || b !== undefined ? await f.post(p, b, h) : await f.get(p, h); return { status: r.status, body: await r.json() }; };
  const good = async (...a) => { const r = await call(...a); assert.ok(r.status < 300, a[0] + " " + JSON.stringify(r.body)); return r.body; }, restore = (id, drawings) => call(B + "/" + id + "/restore" + (drawings ? "?drawings=yes" : ""), undefined, "POST");
  const none = await good(B, undefined, "POST"); assert.deepEqual([none.parts, none.warnings], [[], []]); assert.equal((await restore(none.id, true)).body.error.code, "NO_DRAWINGS");

  const base = P + "/" + (await good(P, { operationId: "p", name: "Coast" })).id, ids = {}, revision = {}; let n = 0;
  const board = async name => { ids[name] = (await good(base + "/boards", { operationId: "b" + name, name, grid: { columns: 10, rows: 10, feetPerSquare: 5, pixelsPerSquare: 20 } })).id; revision[name] = 0; };
  const wall = async (name, x) => { const r = await good(base + "/commands", { operationId: "w" + ++n, expectedRevision: revision[name], boardId: ids[name], commands: [{ type: "addEntity", entity: { id: "wall-" + x, kind: "wall", layerId: "structure", a: [x * T, 0], b: [x * T, 5 * T] } }] }); revision[name] = r.revision; };
  const put = async name => { const r = await fetch(f.base + base + "/publish?" + new URLSearchParams({ operationId: "put" + ++n, boardId: ids[name], expectedRevision: revision[name] }), { method: "POST", body: png(200), headers: { "x-connection": dm.id } }), b = await r.json(); assert.equal(r.status, 200, JSON.stringify(b)); return b.url; };
  const draft = async name => good(base + "/boards/" + ids[name] + "/draft"), walls = async name => (await draft(name)).scene.entities.map(e => e.id), region = () => JSON.parse(fs.readFileSync(path.join(f.data, "map-atlas.json"), "utf8")).atlases[0];
  await board("Pier"); await board("Reef"); await wall("Pier", 2); await put("Pier"); await put("Reef");
  const atlas = { schemaVersion: 1, places: [], regions: [], anchors: [{ id: "ladder", boardId: ids.Pier, name: "Ladder", at: [8, 4], size: [1, 1] }, { id: "water", boardId: ids.Reef, name: "Water", at: [1, 1], size: [1, 1] }], links: [{ id: "dive", from: "ladder", to: "water", name: "Dive", minutes: 1, party: "one" }, { id: "climb", from: "water", to: "ladder", name: "Climb", minutes: 1, party: "one" }], start: "ladder" };
  await good(base + "/atlas", { operationId: "a1", expectedRevision: 0, atlas }); await good(base + "/atlas/publish", { operationId: "g1", expectedRevision: 1 });
  const first = region(), kept = await good(B, undefined, "POST"); assert.deepEqual([kept.parts, kept.warnings], [["drawings", "region-maps"], []]); assert.deepEqual((await good(B)).find(b => b.id === kept.id).parts, kept.parts);

  // the DM goes on: another wall, a new board, a changed region map, all in the game
  await wall("Pier", 4); await board("Cave"); await wall("Cave", 3); await put("Pier");
  await good(base + "/atlas", { operationId: "a2", expectedRevision: 1, atlas: { ...atlas, links: [{ ...atlas.links[0], name: "Jump in" }, atlas.links[1]] } }); await good(base + "/atlas/publish", { operationId: "g2", expectedRevision: 2 }); const second = region(); assert.notDeepEqual(first, second);

  // the game alone: its region map comes back, no drawing is touched
  const plain = await restore(kept.id); assert.equal(plain.status, 200, JSON.stringify(plain.body)); assert.equal(plain.body.drawings, undefined); assert.deepEqual(region(), first); assert.deepEqual(await walls("Pier"), ["wall-2", "wall-4"]);
  assert.deepEqual((await good(B)).find(b => b.id === plain.body.before).parts, ["drawings", "region-maps"], "the copy made before a restore holds them too");

  // with the drawings: the pier is as it was, as a new revision; the cave, made since, is still there
  const back = await restore(kept.id, true); assert.deepEqual([back.status, back.body.drawings, back.body.warnings], [200, 2, []], JSON.stringify(back.body)); assert.deepEqual(await walls("Pier"), ["wall-2"]); assert.deepEqual(await walls("Cave"), ["wall-3"]);
  const pier = await draft("Pier"); assert.ok(pier.revision > revision.Pier); assert.equal(pier.published.revision, pier.revision, "the game has this drawing");
  const stale = await call(base + "/commands", { operationId: "late", expectedRevision: revision.Pier, boardId: ids.Pier, commands: [{ type: "removeEntity", id: "wall-2" }] }); assert.equal(stale.body.error.code, "STALE_REVISION", "a page that had it open is told");
  const map = await good(base + "/atlas"); assert.deepEqual([map.atlas.links[0].name, map.revision, map.inGame, map.findings], ["Dive", 3, { current: true }, []], JSON.stringify(map));
  assert.equal((await good(P)).projects[0].boards.length, 3); revision.Pier = pier.revision; await wall("Pier", 6);

  // and what was drawn before that restore is in the copy made of it
  await f.s.stop(); await f.s.start(); dm = await f.screen("dm", "Test DM"); assert.deepEqual(await walls("Pier"), ["wall-2", "wall-6"]);
  assert.equal((await restore(back.body.before, true)).status, 200); assert.deepEqual(await walls("Pier"), ["wall-2", "wall-4"]); assert.equal((await good(base + "/atlas")).atlas.links[0].name, "Jump in");

  // a part that is damaged or made up: refused before anything changes, and the game alone can still be restored
  const file = path.join(f.backups, kept.id, "drawings.json"), whole = fs.readFileSync(file, "utf8"), before = [fs.readFileSync(f.stateFile, "utf8"), region(), await walls("Pier"), (await good(B)).length];
  for (const change of [d => { d.projects[0].boards[0].scene.entities[0].a = "x"; }, d => { d.projects[0].id = "../../x"; }, d => { d.projects = 5; }, d => { d.projects[0].assets = [{ digest: "sha256:" + "0".repeat(64) }]; }, d => { d.projects[0].atlas.links[0].to = "gone"; }]) {
    const part = JSON.parse(whole); change(part.data); fs.writeFileSync(file, JSON.stringify(part)); const r = await restore(kept.id, true); assert.deepEqual([r.status, r.body.error.code], [409, "BAD_BACKUP"], JSON.stringify(r.body)); assert.match(r.body.error.message, /The game was not changed\.$/);
  }
  assert.deepEqual([fs.readFileSync(f.stateFile, "utf8"), region(), await walls("Pier"), (await good(B)).length], before); assert.equal((await restore(kept.id)).status, 200); fs.writeFileSync(file, whole);
  assert.equal((await call(B + "/" + kept.id + "/restore?drawings=maybe", undefined, "POST")).status, 400);

  // a drawing the server cannot read: the backup is made without it and says so, and a backup from before puts it right
  if (!DATABASE) {
  await f.s.stop(); const drafts = path.join(f.data, "atlas", base.split("/").at(-1), "drafts", ids.Pier); for (const name of fs.readdirSync(drafts)) fs.writeFileSync(path.join(drafts, name), "broken\n");
  await f.s.start(); dm = await f.screen("dm", "Test DM"); assert.equal((await call(base + "/boards/" + ids.Pier + "/draft")).body.error.code, "DRAFT_DAMAGED");
  const partly = await good(B, undefined, "POST"); assert.match(partly.warnings.join(), /“Pier” cannot be read/); assert.deepEqual(partly.parts, ["drawings", "region-maps"]);
  const healed = await restore(kept.id, true); assert.equal(healed.status, 200, JSON.stringify(healed.body)); assert.deepEqual(await walls("Pier"), ["wall-2"]);
  }

  // the oldest go, and their folders with them
  for (let i = 0; i < 20; i++) await good(B, undefined, "POST");
  assert.ok(!fs.existsSync(path.join(f.backups, kept.id))); assert.equal(fs.readdirSync(f.backups).filter(x => /^game-/.test(x) && !x.endsWith(".json")).length, 20);
});
