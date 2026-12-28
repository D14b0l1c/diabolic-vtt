// Run from repository root: node --test --test-concurrency=1 app/tests/performance/*.test.js
// Homebrew while people play (docs/engineering/homebrew-acceptance.md): one DM and five players move and talk while the DM's Workshop
// takes in the largest files it allows, one after another. Half of all moves must keep the time ordinary play has in 95 of 100 cases
// (docs/system-acceptance-plan.md), and none may take longer than the longest allowed there: a few wait for an install, about a quarter of a second.
// Then the server is killed the moment an install was answered: everyone comes back, nothing is lost and nothing is there twice.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const zlib = require("node:zlib");
const { assuranceServer, mapUrl, stats, baseline, until, sheet, mb, performance } = require("./assurance-kit.js");
const Package = require("../../engine/campaign-package.js");
const Rooms = require("../../engine/homebrew-rooms.js");

const HALL = mapUrl("00 Start"), W = "/api/v1/workshop", PLAYERS = 5, ENTRIES = 2000, FILE = 10 * 1048576; // a collection, and a file: docs/workshop.md
const TARGET = { p50: 150, max: 1000 }; // docs/system-acceptance-plan.md
const text = "A lamp that has seen better days, and the days before those. ";
// as many entries as a collection may have, in a file as large as one may be
function largest(version) {
  const make = words => Buffer.from(JSON.stringify({ format: "diabolic-vtt-homebrew", schemaVersion: 1, source: { id: "big-shelf", author: "Harbor Lab" }, packVersion: version, ruleset: "5e-2014", license: { id: "CC0-1.0", redistribution: "allowed" },
    entries: Array.from({ length: ENTRIES }, (_, i) => ({ kind: "item", id: "lamp-" + i, name: "Lamp " + i, data: { text: version + " " + text.repeat(words), weight: 1 } })) }));
  return make(Math.floor((9.5 * 1048576 - make(0).length) / ENTRIES / text.length));
}
// a real picture of pure noise, 10 MB: 3200 x 3200 points of grey
function noise(side = 3200) {
  const chunk = (type, data) => { const head = Buffer.alloc(4), end = Buffer.alloc(4), body = Buffer.concat([Buffer.from(type), data]); head.writeUInt32BE(data.length); end.writeUInt32BE(Package.crc32(body)); return Buffer.concat([head, body, end]); };
  const size = Buffer.alloc(13); size.writeUInt32BE(side, 0); size.writeUInt32BE(side, 4); size[8] = 8;
  const rows = crypto.randomBytes((side + 1) * side); for (let y = 0; y < side; y++) rows[y * (side + 1)] = 0;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", size), chunk("IDAT", zlib.deflateSync(rows, { level: 1 })), chunk("IEND", Buffer.alloc(0))]);
}
// five rooms with pictures that cannot be packed smaller, 50 MB together
const rooms = () => Rooms.packMaps(Array.from({ length: 5 }, (_, i) => ({ name: "Hall " + i, ext: "png", picture: noise(), configuration: null })));

test("homebrew: five people play on while the largest files are checked and installed, and after a crash right behind an install", { timeout: 300000 }, async t => {
  const s = await assuranceServer(t, { env: { WORKSHOP: "1", WORKSHOP_STORE: "1" } }); let dm, players;
  const seat = async () => { dm = await s.screen("dm", "Test DM"); players = []; for (let i = 1; i <= PLAYERS; i++) players.push(await s.screen("player", "Player " + i)); };
  await seat(); await s.dm({ type: "grid", url: HALL, cols: 20 });
  for (let i = 1; i <= PLAYERS; i++) { await s.dm({ type: "sheet", owner: "Player " + i, sheet: sheet("hero-00" + i, "Hero " + i) }); await players[i - 1].play("hero-00" + i); }
  await s.sync(dm, ...players); const heroes = players.map((_, i) => dm.state().tokens.find(k => k.name === "Hero " + (i + 1))); assert.ok(heroes.every(Boolean));
  const ask = async (method, at, { body, json, ...headers } = {}) => {
    const r = await fetch(s.base + W + at, { method, headers: { "x-connection": dm.id, ...(json ? { "content-type": "application/json" } : {}), ...headers }, body: json ? JSON.stringify(json) : body });
    const out = await r.text(); assert.ok(r.ok, `${method} ${at}: ${r.status} ${out.slice(0, 300)}`); return { data: out ? JSON.parse(out) : null, tag: r.headers.get("etag") };
  };
  const checked = async (bytes, purpose, fileName, states) => {
    const { data: { id } } = await ask("POST", "/imports", { json: { purpose, fileName, declaredBytes: bytes.length }, "idempotency-key": crypto.randomUUID() }); await ask("PUT", `/imports/${id}/file`, { body: bytes });
    for (let i = 0; i < 600; i++) { const j = await ask("GET", "/imports/" + id); if (states.includes(j.data.state)) return { id, ...j }; await new Promise(r => setTimeout(r, 50)); } assert.fail("the check did not end");
  };
  const installing = j => ({ at: `/imports/${j.id}/install`, how: { json: { digest: j.data.preview.digest }, "if-match": j.tag, "idempotency-key": crypto.randomUUID() } });

  // play goes round the table, until told to stop; how long each move and line took to reach all six screens
  const times = () => { const all = []; let go = true, n = 0; const done = (async () => { while (go) {
    const i = n % PLAYERS, x = 0.025 + (n * 3 + i) % 18 * 0.05, line = "line " + crypto.randomUUID(), screens = [dm, ...players], shows = n % 2 ? m => m.type === "chat" && m.entry && m.entry.text === line : m => m.type === "state" && m.state.tokens.some(k => k.id === heroes[i].id && Math.abs(k.x - x) < 1e-9);
    const got = screens.map(c => c.next(shows)), from = performance.now(), who = "Player " + (i + 1);
    const [status, why] = await s.action(n % 2 ? { type: "chat", text: line } : { type: "move", id: heroes[i].id, x, y: 0.125 + i * 0.05 }, who, "player"); assert.equal(status, 204, why);
    all.push(Math.max(...(await Promise.all(got)).map(m => m.at)) - from); n++; await new Promise(r => setTimeout(r, 15));
  } })(); return { stop: async () => { go = false; await done; return stats(all); } }; };
  const quiet = times(); await new Promise(r => setTimeout(r, 2000)); const alone = await quiet.stop();
  const one = largest("1.0.0"), two = largest("2.0.0"), zip = rooms(), took = {}, timed = async (name, fn) => { const from = performance.now(), v = await fn(); took[name] = Math.round(performance.now() - from); return v; };
  assert.ok(one.length > 9e6 && one.length <= FILE, one.length + " bytes");
  const busy = times();
  const first = await timed("checkMs", () => checked(one, "content", "one.json", ["ready"])); assert.equal(first.data.preview.summary.new, ENTRIES);
  const ask1 = installing(first), done = await timed("installMs", () => ask("POST", ask1.at, ask1.how));
  const own = "/games/" + (await ask("GET", "/capabilities")).data.game + "/sources", { tag } = await ask("GET", own); await timed("useMs", () => ask("PUT", own, { json: { releases: [done.data.releaseId] }, "if-match": tag, "idempotency-key": crypto.randomUUID() }));
  const halls = installing(await timed("roomsMs", () => checked(zip, "rooms", "rooms.zip", ["ready"]))); assert.equal((await timed("addRoomsMs", () => ask("POST", halls.at, halls.how))).data.rooms.length, 5);
  const second = await timed("secondCheckMs", () => checked(two, "content", "two.json", ["ready"])); assert.equal(second.data.preview.summary.changed, ENTRIES);
  const during = await busy.stop();
  await s.sync(dm, ...players);
  await until("the game is saved", async () => { const kept = JSON.parse(require("node:fs").readFileSync(s.stateFile, "utf8")); return dm.state().tokens.every(k => kept.tokens.some(x => x.id === k.id && x.x === k.x)); });

  // the answer to an install, and the end of the server; the same request again after it is up
  const before = dm.state().tokens.map(k => [k.id, k.x, k.y]), ask2 = installing(second), answer = await ask("POST", ask2.at, ask2.how); await s.stop("SIGKILL"); await timed("startMs", () => s.start()); await seat();
  assert.deepEqual((await ask("POST", ask2.at, ask2.how)).data, answer.data);
  const [shelf, ...more] = (await ask("GET", "/sources")).data.sources; assert.deepEqual([more.length, shelf.releases.map(r => r.version), shelf.inGame], [0, ["2.0.0", "1.0.0"], done.data.releaseId]);
  for (const c of [dm, ...players]) assert.deepEqual(c.state().tokens.map(k => [k.id, k.x, k.y]), before, c.name);

  baseline(t, "homebrew-imports", { screens: PLAYERS + 1, fileMB: mb(one.length), roomsMB: mb(zip.length), aloneMs: alone, duringMs: during, ...took });
  assert.ok(during.p50 <= TARGET.p50, `half of all moves took more than ${during.p50} ms; the target is ${TARGET.p50} ms`); assert.ok(during.max <= TARGET.max, `slowest ${during.max} ms is over the ${TARGET.max} ms target`);
});
