"use strict";
// A data folder made by the ordinary server with everything the Workshop, the invited creators and the map builder write, and a server on
// it with any of the switches: from the files, or from the database that tools/import_saved_games.js made of it.
const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const fs = require("node:fs");
const http = require("node:http");
const path = require("node:path");
const zlib = require("node:zlib");
const Contract = require("../../engine/content-contract.js");
const { until } = require("../storage-fixture-kit.js");
const { server, fetchTimed, START_GAME_MS } = require("../server-test-kit.js");
const { tool, PLAIN } = require("./play-server-kit.js");
const { folder, stocked } = require("./storage-kit.js");

const W = "/api/v1/workshop", ALL = { WORKSHOP: "1", WORKSHOP_STORE: "1", MAP_BUILDER: "1" }, OFF = { WORKSHOP: "", WORKSHOP_STORE: "", MAP_BUILDER: "", WORKSHOP_CREATORS: "" };
const PASS = "a long enough passphrase", T = 1024, SAMPLES = path.join(__dirname, "../../../docs/homebrew-samples"), sample = name => fs.readFileSync(path.join(SAMPLES, name)), key = () => crypto.randomUUID();
function png(size) {
  const chunk = (type, data) => { const head = Buffer.alloc(4), end = Buffer.alloc(4), body = Buffer.concat([Buffer.from(type), data]); head.writeUInt32BE(data.length); end.writeUInt32BE(zlib.crc32(body)); return Buffer.concat([head, body, end]); };
  const head = Buffer.alloc(13); head.writeUInt32BE(size, 0); head.writeUInt32BE(size, 4); head[8] = 8; const row = Buffer.alloc(size + 1, 90); row[0] = 0;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", head), chunk("IDAT", zlib.deflateSync(Buffer.concat(Array(size).fill(row)))), chunk("IEND", Buffer.alloc(0))]);
}

// One server after another on data folders of the same test. env: its switches, beside those that are off. h.data can be changed between them.
async function host(t, { data, content, packs = "", env = ALL, protect = false } = {}) {
  const root = folder(t), fault = path.join(root, "fault"), h = { root, data: data || path.join(root, "data"), content: content || path.join(root, "content"), env, fault };
  fs.mkdirSync(h.data, { recursive: true });
  if (!content) { fs.mkdirSync(path.join(h.content, "Lairs", "images"), { recursive: true }); fs.writeFileSync(path.join(h.content, "Lairs", "images", "01 Quay map.png"), png(200)); }
  h.stop = async () => { if (h.s) await h.s.stop(); h.s = null; };
  h.start = async (more = {}) => {
    await h.stop(); Object.assign(h, more);
    h.s = server(t, { root: path.join(root, "own"), data: h.data, content: h.content, lifeMs: 380000, env: { ...PLAIN, ...OFF, EXPERIMENTAL_DATABASE: "", CONTENT_PACKS_DIR: packs, ...(protect ? { AUTH_MODE: "protected", DM_PASSPHRASE: PASS } : {}), ...h.env,
      ...(h.env.EXPERIMENTAL_DATABASE ? { NODE_OPTIONS: "--require " + JSON.stringify(path.join(__dirname, "commit-faults.js")), FAULT_FILE: fault } : {}) } });
    if (h.env.EXPERIMENTAL_DATABASE === "") delete h.env.EXPERIMENTAL_DATABASE;
    await h.s.start(); if (h.env.EXPERIMENTAL_DATABASE) await stocked(h.data); if (protect) h.cookie = await login(h); await h.join(); return h;
  };
  h.next = what => fs.writeFileSync(fault, what); h.well = () => fs.rmSync(fault, { force: true });
  const gameKey = () => (h.key ? "&gamekey=" + encodeURIComponent(h.key) : "");
  h.join = async () => { h.dm = await screen(h, "role=dm&name=DM" + gameKey()); return h.dm; };
  h.player = async (name, code = "") => screen(h, "role=player&name=" + name + (code ? "&code=" + code : ""));
  h.ask = async (at, body, { method, as = h.dm, headers = {}, raw = false } = {}) => {
    const r = await fetchTimed(h.s.base + at, { method: method || (body === undefined ? "GET" : "POST"), timeoutMs: START_GAME_MS, headers: { ...(as ? { "x-connection": as.id } : {}), ...(h.key && !(as && as !== h.dm) ? { "x-game-key": h.key } : {}), ...(h.cookie ? { cookie: h.cookie } : {}), ...(Buffer.isBuffer(body) ? {} : { "content-type": "application/json" }), ...headers }, body: body === undefined ? undefined : Buffer.isBuffer(body) ? body : JSON.stringify(body) });
    const bytes = Buffer.from(await r.arrayBuffer()); if (raw) return { status: r.status, bytes };
    let out = null; try { out = JSON.parse(bytes.toString("utf8")); } catch { out = bytes.toString("utf8"); } return { status: r.status, body: out, etag: r.headers.get("etag"), code: out?.error?.code ?? out?.code };
  };
  h.good = async (...a) => { const r = await h.ask(...a); assert.ok(r.status < 300, a[0] + ": " + r.status + " " + JSON.stringify(r.body) + "\n" + h.s.output); return r.body; };
  h.act = (a, as) => h.good("/api/action", a, { as });
  h.state = async () => (await h.good("/api/v1/game/state?view=dm"));
  h.list = async (kind, as) => (await h.good("/api/rules-catalog?text=1&kind=" + kind + "&role=dm", undefined, { as })).options;
  // ----- the Workshop -----
  h.check = async (bytes, fileName) => {
    const zip = /\.zip$/.test(fileName), { id } = await h.good(W + "/imports", { purpose: zip ? "rooms" : "content", fileName, declaredBytes: bytes.length }, { headers: { "idempotency-key": key() } });
    await h.good(W + "/imports/" + id + "/file", bytes, { method: "PUT" });
    return until("checked", async () => { const r = await h.ask(W + "/imports/" + id); return r.body.state === "ready" && { id, tag: r.etag, digest: r.body.preview.digest, preview: r.body.preview }; });
  };
  h.put = job => h.ask(W + "/imports/" + job.id + "/install", { digest: job.digest }, { headers: { "if-match": job.tag, "idempotency-key": key() } });
  h.forget = job => h.good(W + "/imports/" + job.id, undefined, { method: "DELETE" });
  h.install = async (pack, name = "a.json") => { const r = await h.put(await h.check(Buffer.isBuffer(pack) ? pack : Buffer.from(JSON.stringify(pack)), name)); assert.ok(r.status < 300, JSON.stringify(r.body)); return r.body; };
  h.uses = async (game = "main") => h.ask(W + "/games/" + game + "/sources");
  h.use = async (releases, { game = "main", ...more } = {}) => { const { etag } = await h.uses(game); return h.ask(W + "/games/" + game + "/sources", { releases, ...more }, { method: "PUT", headers: { "if-match": etag, "idempotency-key": key() } }); };
  h.using = async game => (await h.uses(game)).body.releases.map(r => [r.sourceId, r.version, r.digest]).sort();
  // ----- the map builder -----
  const P = "/api/map-projects"; let n = 0;
  h.project = async name => { const p = { base: P + "/" + (await h.good(P, { operationId: "p" + key(), name })).id, boards: {}, revision: {} }; return p; };
  h.board = async (p, name) => { p.boards[name] = (await h.good(p.base + "/boards", { operationId: "b" + key(), name, grid: { columns: 10, rows: 10, feetPerSquare: 5, pixelsPerSquare: 20 } })).id; p.revision[name] = 0; };
  h.wall = async (p, name, x) => { p.revision[name] = (await h.good(p.base + "/commands", { operationId: "w" + ++n + key(), expectedRevision: p.revision[name], boardId: p.boards[name], commands: [{ type: "addEntity", entity: { id: "wall-" + x, kind: "wall", layerId: "structure", a: [x * T, 0], b: [x * T, 5 * T] } }] })).revision; };
  h.publish = (p, name, operationId = "put" + ++n + key()) => h.ask(p.base + "/publish?" + new URLSearchParams({ operationId, boardId: p.boards[name], expectedRevision: p.revision[name] }), png(200));
  h.projects = async () => (await h.good(P)).projects;
  h.maps = async () => (await h.good("/api/catalog")).maps.map(m => m.url).filter(u => u.startsWith("/map-uploads/")).sort();
  h.walls = async url => (await h.good("/api/map-configuration?map=" + encodeURIComponent(url))).configuration.vision.walls.length;
  await h.start(); return h;
}
// The first request to a server that has just started. On its first start the server makes the Workshop's database, and until that is
// done it answers nothing: 0.3 s here, 21 s where each step of the database takes 0.4 s, as on a slow Windows disk. So it is given as
// long as a start, like every other first request of this kit, and a failure says what the server printed.
async function login(h) {
  const r = await fetchTimed(h.s.base + "/api/auth/login", { method: "POST", timeoutMs: START_GAME_MS, headers: { "content-type": "application/json" }, body: JSON.stringify({ role: "dm", secret: PASS }) })
    .catch(e => { throw Error("The DM could not sign in (" + e.message + "). The server printed:\n" + h.s.output); });
  assert.equal(r.status, 200, await r.text());
  return r.headers.getSetCookie().map(c => c.split(";")[0]).join("; ");
}
const screen = (h, query) => new Promise((done, failed) => {
  const c = { messages: [] }; let rest = "";
  const req = http.get(h.s.base + "/api/events?" + query, { headers: h.cookie ? { cookie: h.cookie } : {} }, res => {
    res.setEncoding("utf8"); res.on("error", () => {});
    res.on("data", d => {
      rest += d;
      for (let i; (i = rest.indexOf("\n\n")) >= 0; rest = rest.slice(i + 2)) {
        const line = rest.slice(0, i); if (!line.startsWith("data: ")) continue;
        const m = JSON.parse(line.slice(6)); c.messages.push(m);
        if (m.type === "hello") { c.hello = m; c.id = m.you.connection; done(c); } else if (m.type === "refused") failed(new Error(m.code + ": " + m.message));
      }
    });
  });
  req.on("error", failed); h.s.streams.push(req);
  c.state = () => c.messages.filter(m => m.state).at(-1).state; c.close = () => req.destroy();
});
const region = p => { const [a, b] = Object.values(p.boards); return { schemaVersion: 1, places: [], regions: [], anchors: [{ id: "ladder", boardId: a, name: "Ladder", at: [8, 4], size: [1, 1] }, { id: "water", boardId: b, name: "Water", at: [1, 1], size: [1, 1] }], links: [{ id: "dive", from: "ladder", to: "water", name: "Dive", minutes: 1, party: "one" }], start: "ladder" }; };
const imported = (h, name = "from-database") => { const target = path.join(h.root, name); return { target, said: tool("--source", h.data, "--target", target, "--activate") }; };
// The files of a data folder below these places, each with its bytes
const files = (data, ...places) => { const out = {}; const walk = p => { const full = path.join(data, p); if (!fs.existsSync(full)) return; if (fs.statSync(full).isDirectory()) for (const n of fs.readdirSync(full).sort()) walk(p + "/" + n); else out[p] = crypto.createHash("sha256").update(fs.readFileSync(full)).digest("hex"); }; places.forEach(walk); return out; };

const B = "/api/v1/game/backups";
const lamps = (version = "1.0.0", hp) => { const p = JSON.parse(sample("lamp-keepers.json")); p.packVersion = version; if (hp) p.entries.find(e => e.kind === "monster").data.hp = hp; return p; };
const releaseIn = async (h, version) => (await h.good(W + "/sources")).sources.flatMap(s => s.releases).find(r => r.version === version).releaseId;
const crab = h => h.dm.messages.filter(m => m.catalog).at(-1).catalog.homebrew.find(m => m.name === "Wick Crab");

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

module.exports = { lamps, releaseIn, crab, filled, same, has, W, ALL, T, sample, key, png, host, region, imported, files, until, tool, folder, Contract };
