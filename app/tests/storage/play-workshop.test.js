// Run from repository root: node --test app/tests/storage/play-workshop.test.js
// The Workshop, invited creators and the map builder together with playing from the database: everything they wrote is taken over and
// comes back, their switches work in every combination on one database with one lock, and what cannot be saved leaves nothing behind.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { W, ALL, sample, key, png, host, region, imported, files, until, tool, Contract } = require("./play-workshop-kit.js");

const TIME = { timeout: 300000 }, DB = { ...ALL, EXPERIMENTAL_DATABASE: "1" }, B = "/api/v1/game/backups";
const lamps = (version = "1.0.0", hp) => { const p = JSON.parse(sample("lamp-keepers.json")); p.packVersion = version; if (hp) p.entries.find(e => e.kind === "monster").data.hp = hp; return p; };
const releaseIn = async (h, version) => (await h.good(W + "/sources")).sources.flatMap(s => s.releases).find(r => r.version === version).releaseId;
const crab = h => h.dm.messages.filter(m => m.catalog).at(-1).catalog.homebrew.find(m => m.name === "Wick Crab");
const MOVED = ["atlas", "workshop-imports", "workshop-creators", "map-atlas.json", "map-releases.json", "map-uploads", "backups"];

// An installation that uses all of it. Answers what every server on it must answer the same.
async function filled(t, protect) {
  const h = await host(t, { protect, env: { ...ALL, ...(protect ? { WORKSHOP_CREATORS: "1" } : {}) } });
  await h.install(lamps()); await h.install(lamps("2.0.0", 40));
  const first = await releaseIn(h, "1.0.0"), second = await releaseIn(h, "2.0.0"); assert.equal((await h.use([first])).status, 200);
  await h.install(sample("lamp-room.zip"), "a.zip");
  const p = await h.project("Coast"); await h.board(p, "Pier"); await h.board(p, "Reef"); await h.wall(p, "Pier", 2);
  for (const b of ["Pier", "Reef"]) { const r = await h.publish(p, b); assert.equal(r.status, 200, JSON.stringify(r.body)); }
  await h.good(p.base + "/atlas", { operationId: "a1", expectedRevision: 0, atlas: region(p) }); await h.good(p.base + "/atlas/publish", { operationId: "g1", expectedRevision: 1 });
  const { game: copy, dmKey } = await h.good("/api/games/main/duplicate", { name: "The other game" });
  const backup = await h.good(B, {}); assert.deepEqual(backup.parts, ["collections", "drawings", "region-maps"]);
  assert.equal((await h.use([second])).status, 200);
  const waiting = await h.check(Buffer.from(JSON.stringify(lamps("3.0.0"))), "c.json");
  if (protect) h.ann = (await h.good(W + "/creators", { name: "Ann", days: 5 })).key;
  await until("saved", () => fs.existsSync(path.join(h.data, "state.json")));
  Object.assign(h, { p, copy, copyKey: dmKey, backup, waiting, first, second }); return h;
}
async function same(h, had) {
  assert.deepEqual(await h.using("main"), had.using); assert.deepEqual(await h.maps(), had.maps); assert.equal(await h.walls(had.maps.find(u => u.includes("Pier"))), had.walls);
  assert.deepEqual((await h.projects()).map(p => [p.id, p.boards.length]), had.projects); assert.equal((await h.ask(W + "/imports/" + h.waiting.id)).body.preview.digest, h.waiting.digest);
  assert.equal(crab(h).hpMax ?? (await h.good(W + "/creatures/" + crab(h).brew)).profile.hp, had.crab);
}
const has = async h => { const maps = await h.maps(); return { using: await h.using("main"), maps, walls: await h.walls(maps.find(u => u.includes("Pier"))), projects: (await h.projects()).map(p => [p.id, p.boards.length]), crab: crab(h).hpMax ?? (await h.good(W + "/creatures/" + crab(h).brew)).profile.hp }; };

test("collections, each game's choice, drawings, region maps, waiting files, invited creators and whole backups go to the database and back", TIME, async t => {
  const h = await filled(t, true), had = await has(h), folder = h.data, other = "games/" + h.copy.id; await h.stop();
  assert.equal(had.using[0][1], "2.0.0"); assert.equal(had.maps.length, 3);
  const before = files(folder, ...MOVED, other + "/map-atlas.json", other + "/map-releases.json"), source = files(folder, "db"), { target, said } = imported(h);
  assert.match(said, /2 versions of 1 homebrew collections, used by 2 games/); assert.deepEqual(files(folder, "db"), source, "the source is only read");
  const on = { WORKSHOP_CREATORS: "1" }; await h.start({ data: target, env: { ...DB, ...on } }); await same(h, had);
  assert.deepEqual(files(target, ...Object.keys(before)), before, "every file is in its place");
  assert.equal((await h.good(B)).find(b => b.id === h.backup.id).parts.length, 3); assert.equal((await h.ask(W + "/inbox", undefined, { as: null, headers: { cookie: "", authorization: "Bearer " + h.ann } })).status, 200);
  // it goes on: the same author's next version joins the same collection, a drawing goes on, and the backup brings back what the game used then
  await h.install(lamps("4.0.0")); assert.equal((await h.good(W + "/sources")).sources.length, 1, "no second collection");
  await h.wall(h.p, "Pier", 4); assert.equal((await h.publish(h.p, "Pier")).status, 200);
  const back = await h.good(B + "/" + h.backup.id + "/restore?drawings=yes", {}); assert.deepEqual([back.drawings, back.warnings], [2, []]); assert.equal((await h.using("main"))[0][1], "1.0.0"); const now = await has(h);
  // and back to files
  await h.stop(); const out = path.join(h.root, "as-files"); assert.match(tool("--target", target, "--export", out), /3 versions of 1 homebrew collections, used by 2 games/);
  await h.start({ data: out, env: { ...ALL, ...on } }); await same(h, now); assert.equal((await h.good(W + "/sources")).sources[0].releases.length, 3);
  await h.good("/api/games/" + h.copy.id + "/resume", {}); await h.join(); assert.equal((await h.using(h.copy.id))[0][1], "1.0.0", "the other game kept its own");
});

test("every combination of the switches works on one database, and none loses what another one made", TIME, async t => {
  const h = await filled(t), had = await has(h); await h.stop(); const { target } = imported(h); fs.cpSync(target, target + "-kept", { recursive: true });
  for (const EXPERIMENTAL_DATABASE of ["", "1"]) for (const [WORKSHOP, WORKSHOP_STORE] of [["", ""], ["1", ""], ["1", "1"], ["", "1"]]) {
    const what = JSON.stringify([EXPERIMENTAL_DATABASE, WORKSHOP, WORKSHOP_STORE]); await h.start({ data: EXPERIMENTAL_DATABASE ? target : path.join(h.root, "data"), env: { WORKSHOP, WORKSHOP_STORE, MAP_BUILDER: "1", ...(EXPERIMENTAL_DATABASE && { EXPERIMENTAL_DATABASE }) } });
    const store = WORKSHOP && WORKSHOP_STORE; assert.equal((await h.ask(W + "/capabilities")).status, WORKSHOP ? 200 : 404, what); assert.equal((await h.ask(W + "/sources")).status, store ? 200 : 404, what);
    if (store) await same(h, had); else assert.deepEqual(await h.maps(), had.maps, what);
    if (WORKSHOP && !store) { const job = await h.check(Buffer.from(JSON.stringify(lamps("9.0.0"))), "x.json"); assert.equal((await h.put(job)).status, 404, "nothing is installed without the store"); }
    await h.act({ type: "chat", text: "hello " + what }); await h.stop(); assert.doesNotMatch(h.output || "", /cannot be used|could not be opened/);
  }
  // a second server or command does not get at it while one plays
  await h.start({ data: target, env: DB }); const second = await host(t, { data: target, env: DB }).then(() => null, e => e); assert.match(String(second), /INSTALLATION_LOCKED/); await same(h, had);
});

test("what cannot be saved leaves nothing of a published room, a region map, a room from a file, a copied or a restored game; asked again it is done whole", TIME, async t => {
  const h = await filled(t); await h.stop(); await h.start({ data: imported(h).target, env: DB }); const { p } = h;
  await h.board(p, "Cave"); await h.wall(p, "Cave", 3); await h.wall(p, "Cave", 5);
  const all = () => files(h.data, "map-uploads", "map-releases.json", "map-atlas.json", "atlas", "games"), told = async () => [await h.maps(), await h.projects(), await h.using("main"), (await h.good(p.base + "/atlas")).inGame, (await h.good("/api/games")).games.length];
  // act: asked while nothing can be written, and again
  const fails = async (what, act, after) => {
    const had = all(), was = await told(); h.next("full"); const no = await act(); assert.deepEqual([no.status, no.code], [503, "SAVE_FAILED"], what + ": " + JSON.stringify(no.body)); h.well();
    assert.deepEqual(all(), had, what + " left something"); assert.deepEqual(await told(), was, what);
    await until("it saves again", async () => (await h.ask("/api/action", { type: "chat", text: "." })).status < 300);
    const yes = await act(); assert.ok(yes.status < 300, what + ": " + JSON.stringify(yes.body)); await after(yes.body); assert.ok(!fs.readdirSync(path.join(h.data, "games")).some(n => n.startsWith(".")), what);
  };
  await fails("publish", () => h.publish(p, "Cave", "put-cave"), async b => { assert.equal(await h.walls(b.url), 2); });
  await h.good(p.base + "/atlas", { operationId: "a2", expectedRevision: 1, atlas: { ...region(p), links: [{ ...region(p).links[0], name: "Jump in" }] } });
  await fails("region map", () => h.ask(p.base + "/atlas/publish", { operationId: "g2", expectedRevision: 2 }), async () => assert.deepEqual((await h.good(p.base + "/atlas")).inGame, { current: true }));
  // rooms of another table, as they were drawn and as they are played
  const x = await host(t), q = await x.project("Elsewhere"), send = async as => (await x.ask(W + "/rooms/export", { as, rooms: [(await x.good(W + "/rooms")).rooms.find(r => r.as === as).id] }, { raw: true })).bytes;
  await x.board(q, "Attic"); await x.wall(q, "Attic", 4); assert.equal((await x.publish(q, "Attic")).status, 200); const rooms = { drawing: await send("drawing"), map: await send("map") }; await x.stop();
  for (const as of ["drawing", "map"]) { const job = await h.check(rooms[as], as + ".zip"); await fails("a room, as " + as, () => h.put(job), async b => { assert.equal(b.status, "added"); await h.forget(job); const again = await h.check(rooms[as], as + ".zip"); assert.equal((await h.put(again)).body.status, "unchanged"); await h.forget(again); }); }
  assert.equal(await h.walls((await h.maps()).find(u => u.includes("Attic"))), 1); assert.ok((await h.projects()).some(p => p.name === "Elsewhere"));
  const { game: copy, dmKey } = await (async () => { let made; await fails("copy", async () => made = await h.ask("/api/games/main/duplicate", { name: "Again" }), async () => {}); return made.body; })();
  const at = path.join(h.data, "games", copy.id); assert.ok(fs.existsSync(path.join(at, "map-releases.json")) && fs.existsSync(path.join(at, "map-atlas.json")), "a copy keeps its rooms' drawings and its region maps");
  await fails("restore", () => h.ask(B + "/" + h.backup.id + "/restore?drawings=yes", {}), async b => { assert.deepEqual([b.drawings, b.warnings], [2, []]); assert.equal((await h.using("main"))[0][1], "1.0.0"); });
  assert.equal((await h.use([h.second])).status, 200, "a restored game can still be given another version");
  // the copy, whose collections came with it, opened at once and after a restart
  h.key = dmKey; await h.good("/api/games/" + copy.id + "/resume", {}); await h.join(); assert.equal((await h.using(copy.id))[0][1], "2.0.0"); assert.ok(crab(h)); assert.equal((await h.projects()).find(x => x.name !== "Elsewhere").boards.length, 3);
  await h.start(); assert.equal((await h.using(copy.id))[0][1], "2.0.0"); assert.ok(crab(h));
});

for (const [when, made] of [["kill-before", false], ["kill-after", true]]) test("a published room and a copied game are there whole or not at all when the server is stopped at the commit: " + when, TIME, async t => {
  const h = await filled(t); await h.stop(); await h.start({ data: imported(h).target, env: DB }); const { p } = h;
  await h.board(p, "Cave"); await h.wall(p, "Cave", 3);
  const places = ["map-uploads", "map-releases.json", "map-atlas.json", "atlas"], cave = async () => (await h.projects()).flatMap(x => x.boards).find(b => b.name === "Cave");
  const had = files(h.data, ...places); h.next(when); await h.publish(p, "Cave", "put-cave").catch(() => {}); await h.start();
  const url = (await h.maps()).find(u => u.includes("Cave")); assert.equal(!!url, made); if (made) assert.equal(await h.walls(url), 1); else assert.deepEqual(files(h.data, ...places), had);
  assert.ok(await cave()); const again = await h.publish(p, "Cave", "put-cave"); assert.equal(again.status, 200, JSON.stringify(again.body)); assert.equal(await h.walls(again.body.url), 1);
  const [games, list] = [(await h.good("/api/games")).games.length, files(h.data, "atlas")]; h.next(when); await h.ask("/api/games/main/duplicate", { name: "Again" }).catch(() => {}); await h.start();
  assert.equal((await h.good("/api/games")).games.length, games + Number(made)); if (!made) assert.deepEqual(Object.keys(files(h.data, "atlas")).filter(f => f.endsWith("project.json")), Object.keys(list).filter(f => f.endsWith("project.json")));
});
