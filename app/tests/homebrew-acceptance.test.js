// Run from repository root: node --test app/tests/homebrew-acceptance.test.js
// The Workshop as a whole (docs/engineering/homebrew-acceptance.md): the sample files of docs/homebrew-samples go from one server to an
// empty one and are played there; a whole server with homebrew comes back from its backup on an empty data folder; and a game of the 0.7.0
// release goes through switching the Workshop on, using it, and switching it off again.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const Kinds = require("../engine/homebrew-kinds.js");
const UI = require("../client/workshop.js");
const { game, until } = require("./auth-kit.js");
const { folder, tree } = require("./storage/storage-kit.js");
const { server, fetchTimed: fetch, START_GAME_MS } = require("./server-test-kit.js");

const ROOT = path.join(__dirname, "../.."), SAMPLES = path.join(ROOT, "docs/homebrew-samples"), W = "/api/v1/workshop", ON = { WORKSHOP: "1", WORKSHOP_STORE: "1" };
const sample = name => fs.readFileSync(path.join(SAMPLES, name));
const newKey = () => crypto.randomUUID();
const tool = (...args) => { const r = spawnSync(process.execPath, [path.join(ROOT, "tools/installation_backup.js"), ...args], { encoding: "utf8" }); assert.equal(r.status, 0, r.stderr); return r.stdout; };

// the Homebrew panel of a screen: how() gives the headers of the moment, since a restart makes another connection
function panel(base, how) {
  const saved = [], c = UI.controller({ fetch: (u, o = {}) => fetch(base() + u, { ...o, headers: { ...o.headers, ...how() } }), headers: () => ({}), confirm: () => true, wait: ms => new Promise(r => setTimeout(r, ms)), newKey, save: (blob, name) => saved.push({ blob, name }), render() {} });
  const did = async p => assert.equal(await p, true, c.message), send = (bytes, name) => did(c.send(Object.assign(new Blob([bytes]), { name })));
  return { c, did, send, saved, usable: () => assert.deepEqual([c.file.preview && c.file.preview.usable, c.file.findings], [true, []]) };
}
// a server where everybody signs in, with the DM's screen and panel; join() again after a restart
async function host(t, env = ON) {
  const s = await game(t, { env }), h = { s };
  h.join = async () => { h.cookie = await s.dmLogin(); h.dm = await s.screen(h.cookie, "role=dm&name=DM"); await h.did(h.c.refresh()); };
  h.act = async a => { const [status, why] = await s.act(h.cookie, a, h.dm.id); assert.ok(status < 300, a.type + ": " + JSON.stringify(why)); };
  h.ask = (at, more = {}) => s.req(at, { cookie: h.cookie, ...more, headers: { "x-connection": h.dm.id, ...more.headers } });
  Object.assign(h, panel(() => s.base, () => ({ cookie: h.cookie, "x-connection": h.dm.id })));
  h.uses = () => h.c.sources.map(x => [x.sourceId, x.releases.map(r => r.digest), x.releases.findIndex(r => r.releaseId === x.inGame)]);
  h.monsters = () => h.dm.messages.filter(m => m.catalog).at(-1).catalog.homebrew || [];
  h.crabs = () => h.dm.state().tokens.filter(x => x.name === "Wick Crab").map(x => [x.hp, x.hpMax, x.brew]);
  await h.join(); return h;
}
const table = c => c.map({ source: { id: "lamp-room", author: "Diabolic VTT samples" }, packVersion: "1.0.0", license: { id: "CC0-1.0", redistribution: "allowed" }, columns: c.file.table.proposal.columns, units: c.file.table.proposal.units });

test("the samples hold every kind there is, and the guide names each of them", () => {
  const pack = JSON.parse(sample("lamp-keepers.json")), guide = fs.readFileSync(path.join(ROOT, "docs/homebrew-guide.md"), "utf8");
  assert.deepEqual([...new Set(pack.entries.map(e => e.kind))].sort(), [...Kinds.KINDS].sort());
  for (const name of fs.readdirSync(SAMPLES)) assert.ok(guide.includes("(homebrew-samples/" + name + ")"), name);
  for (const kind of Kinds.KINDS) assert.match(guide, new RegExp("`" + kind + "`"), kind);
});

test("the samples go to an empty server in one file, without a finding, and are played there after a crash", { timeout: 300000 }, async t => {
  const a = await host(t);
  await a.send(sample("lamp-keepers.json"), "lamp-keepers.json"); a.usable(); await a.did(a.c.install());
  await a.send(sample("lamp-room-gear.csv"), "lamp-room-gear.csv"); assert.equal(a.c.file.state, "needs_mapping"); await a.did(table(a.c)); a.usable(); assert.equal(a.c.total, 5); await a.did(a.c.install());
  await a.send(sample("lamp-room.zip"), "lamp-room.zip"); a.usable(); await a.did(a.c.install());
  await a.did(a.c.readOwn()); await a.did(a.c.save({ collections: a.c.collections.map(x => x.releaseId), maps: a.c.rooms.map(r => r.id) }));

  const b = await host(t); await b.send(Buffer.from(await a.saved[0].blob.arrayBuffer()), "homebrew.zip");
  for (let n = 0; n < b.c.bundle.parts.length; n++) { await b.did(b.c.part(n)); b.usable(); await b.did(b.c.install()); }
  await b.did(b.c.use()); assert.deepEqual(b.uses().map(x => [x[0], x[1]]), a.uses().map(x => [x[0], x[1]]));
  b.s.child.kill("SIGKILL"); await b.s.stop(); await b.s.start(); await b.join();

  // a round: the new room, a hero with the attuned wick, a crab that is hit
  const map = b.dm.messages.filter(m => m.catalog).at(-1).catalog.maps.find(m => /Lamp%20room/.test(m.url)), [crab] = await until("the crab is listed", () => b.monsters().length && b.monsters());
  assert.ok(map); await b.act({ type: "map", url: map.url });
  const wick = (await b.ask("/api/rules-catalog?text=1&kind=magic-item&role=dm"))[1].options.find(o => o.name === "Everlit Wick"); assert.equal(wick.saveBonus, 1);
  assert.ok((await b.ask("/api/rules-catalog?text=1&kind=class&role=dm"))[1].options.some(o => o.name === "Lamplighter"));
  await b.act({ type: "add", brew: crab.brew, name: "x", kind: "monster", map: map.url, x: 0.3, y: 0.3, url: "", hpMax: 1 }); await until("it stands there", () => b.crabs().length === 1);
  const id = b.dm.state().tokens.find(x => x.name === "Wick Crab").id; await b.act({ type: "update", id, hp: 9 }); await until("it is hit", () => b.crabs()[0][0] === 9);
  assert.deepEqual([b.crabs()[0][1], b.dm.state().map], [22, map.url]);
});

test("a whole server with homebrew comes back on an empty folder: versions, creatures, rooms and invited people; one game alone too", { timeout: 300000 }, async t => {
  const a = await host(t, { ...ON, WORKSHOP_CREATORS: "1" }), sets = folder(t);
  await a.send(sample("lamp-keepers.json"), "a.json"); await a.did(a.c.install()); await a.did(a.c.use());
  await a.send(sample("lamp-room.zip"), "a.zip"); await a.did(a.c.install());
  const [crab] = await until("listed", () => a.monsters().length && a.monsters()), map = a.dm.state().map;
  await a.act({ type: "add", brew: crab.brew, name: "x", kind: "monster", map, x: 0.3, y: 0.3, url: "", hpMax: 1 }); await until("placed", () => a.crabs().length === 1);
  await a.act({ type: "update", id: a.dm.state().tokens.find(x => x.name === "Wick Crab").id, hp: 9 });
  const [made, copy] = await a.ask("/api/games/main/duplicate", { method: "POST", body: { name: "The other game" } }); assert.equal(made, 201, JSON.stringify(copy));
  const [kept, backup] = await a.ask("/api/v1/game/backups", { method: "POST" }); assert.ok(kept < 300, JSON.stringify(backup));
  await a.did(a.c.invite({ name: "Ann", days: 5 })); const ann = a.c.key.key; await a.did(a.c.invite({ name: "Ben", days: 5 })); const ben = a.c.key.key; await a.did(a.c.revoke(a.c.people.invitations.find(p => p.name === "Ben").id));
  // the running game has moved on to a second version since that backup; the other game stays with the first
  const next = JSON.parse(sample("lamp-keepers.json")); next.packVersion = "2.0.0"; next.entries.find(e => e.kind === "monster").data.hp = 40;
  await a.send(Buffer.from(JSON.stringify(next)), "b.json"); await a.did(a.c.install()); await a.did(a.c.use());
  await until("saved", () => fs.readFileSync(a.s.stateFile, "utf8").includes(crab.brew) && !fs.readdirSync(a.s.data).some(n => n.endsWith(".tmp")));
  const was = [a.uses(), a.crabs()], game = async h => (await h.ask(W + "/sources"))[1].sources[0].inGame;

  // the backup is made while it runs
  assert.match(tool("backup", "--data", a.s.data, "--to", sets), process.env.ON_DATABASE_STARTS ? /in the database/ : /with the database/); const set = path.join(sets, fs.readdirSync(sets)[0]); tool("verify", "--set", set); assert.match(tool("drill", "--set", set), /DONE/);
  const files = JSON.parse(fs.readFileSync(path.join(set, "manifest.json"), "utf8")).files; assert.deepEqual(files.filter(f => f.kind === "unknown").map(f => f.path), [], "the tool knows what each file is");
  const b = await host(t, { ...ON, WORKSHOP_CREATORS: "1" }); await b.s.stop(); fs.rmSync(b.s.data, { recursive: true }); tool("restore", "--set", set, "--to", b.s.data); await b.s.start(); await b.join();
  assert.deepEqual([b.uses(), b.crabs()], was);
  const picture = b.dm.messages.filter(m => m.catalog).at(-1).catalog.maps.find(m => /Lamp%20room/.test(m.url)); assert.equal((await b.ask(picture.url))[0], 200);
  const inbox = async key => (await b.s.req(W + "/inbox", { headers: { authorization: "Bearer " + key } }))[0]; assert.deepEqual([await inbox(ann), await inbox(ben)], [200, 401]);

  // then one game goes back by itself, and the other one does not move
  const others = () => tree(path.join(b.s.data, "games", copy.game.id)), before = others(), second = await game(b);
  assert.equal((await b.ask("/api/v1/game/backups/" + backup.id + "/restore", { method: "POST" }))[0], 200);
  assert.notEqual(await game(b), second); assert.deepEqual([b.crabs().map(x => x[0]), others()], [[9], before]);
});

const SAVES = path.join(__dirname, "fixtures/saves"), WINTER = path.join(ROOT, "campaigns/winter-wonderland");
test("a game of the 0.7.0 release: switching the Workshop on changes nothing, homebrew is used in it, and it plays on with the Workshop off", { skip: !fs.existsSync(WINTER) && "no Winter Wonderland pack", timeout: 400000 }, async t => {
  const old = JSON.parse(fs.readFileSync(path.join(SAVES, "v0.7.0.json"), "utf8")), record = JSON.parse(fs.readFileSync(path.join(SAVES, "v0.7.0-game.json"), "utf8")), KEY = "the test table key";
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "vtt-accept-")), data = path.join(root, "data"), dir = path.join(data, "games", record.id);
  fs.mkdirSync(dir, { recursive: true }); fs.copyFileSync(path.join(SAVES, "v0.7.0.json"), path.join(dir, "state.json")); fs.writeFileSync(path.join(dir, "game.json"), JSON.stringify(record)); fs.cpSync(WINTER, path.join(dir, "campaign"), { recursive: true });
  const env = { CONTENT_PACKS_DIR: path.join(ROOT, "campaigns") }, s = server(t, { root, data, content: path.join(root, "no-content"), env, lifeMs: 380000 }); let dm;
  // the server again, with other switches
  const start = async more => {
    await s.stop(); for (const k of ["WORKSHOP", "WORKSHOP_STORE"]) delete env[k]; Object.assign(env, more); await s.start();
    assert.equal((await fetch(s.base + "/api/games/" + record.id + "/resume", { method: "POST", timeoutMs: START_GAME_MS, headers: { "x-game-key": KEY, "content-type": "application/json" }, body: "{}" })).status, 200);
    dm = await s.connect(s.base + "/api/events?role=dm&name=DM&gamekey=" + encodeURIComponent(KEY), (res, done) => { let rest = ""; res.setEncoding("utf8"); res.on("data", d => { rest += d; for (const line of rest.split("\n\n")) if (line.startsWith("data: ")) try { const m = JSON.parse(line.slice(6)); if (m.type === "hello") done({ id: m.you.connection, state: m.state, catalog: m.catalog }); } catch {} }); });
    const list = async kind => (await (await fetch(s.base + "/api/rules-catalog?text=1&role=dm&kind=" + kind, { headers: { "x-connection": dm.id } })).json()).options;
    return { heroes: dm.state.sheets.map(h => [h.id, h.name, h.hp, h.hpMax, h.xp]), tokens: dm.state.tokens.map(k => [k.id, k.map, k.x, k.y, k.hp]), items: await list("item"), classes: await list("class"), workshop: (await fetch(s.base + W + "/capabilities", { headers: { "x-connection": dm.id } })).status };
  };
  const plain = await start({}); assert.equal(plain.workshop, 404); assert.deepEqual(plain.heroes.map(h => h[0]), old.sheets.map(h => h.id)); if (!process.env.ON_DATABASE_STARTS) assert.equal(fs.existsSync(path.join(data, "db")), false);
  const on = await start(ON); assert.deepEqual({ ...on, workshop: 404 }, plain, "switched on, and nothing else is different"); assert.equal(on.workshop, 200);
  const p = panel(() => s.base, () => ({ "x-connection": dm.id })); await p.did(p.c.refresh()); await p.send(sample("lamp-keepers.json"), "a.json"); p.usable(); await p.did(p.c.install()); await p.did(p.c.use());
  const using = await start(ON), brewed = x => x.items.filter(o => o.source === "homebrew").map(o => o.name).sort(); assert.deepEqual(brewed(using), ["Keeper's Satchel", "Signal Lens"]);
  assert.deepEqual([using.heroes, using.tokens, using.items.filter(o => o.source !== "homebrew")], [plain.heroes, plain.tokens, plain.items]);
  assert.deepEqual(await start({}), plain, "switched off, it is as it was"); assert.ok(fs.existsSync(path.join(data, "db")), "and what was installed waits");
  assert.deepEqual(brewed(await start(ON)), brewed(using));
  // a creature that stands on the map stays there without the Workshop, with its numbers and wounds
  const act = async a => { const r = await fetch(s.base + "/api/action", { method: "POST", headers: { "content-type": "application/json", "x-connection": dm.id }, body: JSON.stringify(a) }); assert.ok(r.status < 300, a.type + ": " + await r.text()); };
  const brew = dm.catalog.homebrew[0].brew; await act({ type: "add", brew, name: "x", kind: "monster", map: old.map, x: 0.5, y: 0.5, url: "", hpMax: 1 });
  const crab = await until("it is saved", () => JSON.parse(fs.readFileSync(path.join(dir, "state.json"), "utf8")).tokens.find(k => k.brew === brew)); await act({ type: "update", id: crab.id, hp: 9 });
  await start({}); const left = dm.state.tokens.find(k => k.id === crab.id); assert.deepEqual([left.name, left.hp, left.hpMax], ["Wick Crab", 9, 22]);
});
