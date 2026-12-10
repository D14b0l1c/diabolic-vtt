// Run from repository root: node --test --test-concurrency=1 app/tests/security/*.test.js
// Malformed requests: nothing a screen or a program can send may stop the server, corrupt the game or be answered with a
// server error. Every action type the server knows is sent with missing, wrong-typed, out-of-range and hostile fields, as a
// player and as the DM; bodies that are not JSON, too deep or too large; addresses that try to leave their folders; headers
// that are too large; and connections that never finish their request.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const net = require("node:net");
const path = require("node:path");
const { assuranceServer, mapUrl, sheet, performance } = require("../performance/assurance-kit.js");

const HALL = mapUrl("00 Start");
// every action type in server.js (case "name": in act); a new one is covered without changing this test
const TYPES = [...new Set([...fs.readFileSync(path.join(__dirname, "..", "..", "server.js"), "utf8").matchAll(/case "([a-zA-Z]+)":/g)].map(m => m[1]))];
// a refusal that is a JavaScript error rather than a sentence: the action reached code that did not expect its fields
const INTERNAL = /Cannot read|Cannot set|is not a function|is not iterable|is not defined|Maximum call stack|Invalid array length|undefined|\[object Object\]/;
const HOSTILE = [
  {}, { id: null, x: null, y: null, map: null, text: null },
  { id: 1, x: "a", y: [], map: 7, text: { a: 1 }, sheet: "no", owner: 5, name: [], expr: {}, url: 3, cols: "x", members: "x" },
  { id: "x".repeat(5000), text: "y".repeat(90000), name: "\u0000<script>alert(1)</script>", map: "/../../server.js", url: "javascript:alert(1)" },
  { x: 1e308, y: -1e308, cols: Number.MAX_SAFE_INTEGER, level: -5, hp: "NaN", amount: 1e9, count: -1 },
  { sheet: { id: "../../x", name: { toString: 1 }, hp: [], classes: "x", level: 1e9 }, map: HALL, tokenId: "", sheetId: [] },
  { members: Array.from({ length: 5000 }, (_, i) => "m" + i), list: Array(2000).fill({}), effects: [null, 1, "a"] },
];

test("malformed requests: every action type with hostile fields, as a player and as the DM, is never a server error", { timeout: 180000 }, async t => {
  const s = await assuranceServer(t);
  const dm = await s.screen("dm", "Test DM");
  await s.dm({ type: "grid", url: HALL, cols: 20 });
  await s.dm({ type: "sheet", owner: "Player One", sheet: sheet("hero-001", "Hero One") });
  await s.dm({ type: "add", name: "Ghoul", kind: "monster", map: HALL, x: 0.5, y: 0.5, hpMax: 10, url: "" });
  assert.ok(TYPES.length > 60, "the action types were found: " + TYPES.length);
  const errors = [], internal = [], statuses = {};
  // campaignReset, campaign and kick change the whole table; they are sent too, last, so the rest run on a full game
  const order = [...TYPES.filter(x => !["campaignReset", "campaign", "kick"].includes(x)), "campaign", "kick", "campaignReset"];
  for (const type of order) for (const fields of HOSTILE) for (const role of ["player", "dm"]) {
    const [status, text] = await s.action({ ...fields, type }, role === "dm" ? "Test DM" : "Player One", role);
    statuses[status] = (statuses[status] || 0) + 1;
    if (status === 400 && INTERNAL.test(text)) internal.push(`${role} ${type}: ${text.slice(0, 100)}`);
    if (status >= 500) errors.push(`${role} ${type} ${JSON.stringify(fields).slice(0, 80)} -> ${status} ${text.slice(0, 120)}`);
    if (!s.alive()) assert.fail("the server stopped on " + type + ": " + s.output);
  }
  t.diagnostic("baseline action-fuzz " + JSON.stringify({ types: TYPES.length, requests: order.length * HOSTILE.length * 2, statuses, internalErrorText: internal.length }));
  for (const line of [...new Set(internal)]) t.diagnostic("internal-error-text " + line);
  assert.deepEqual(errors, [], "no action is answered with a server error");
  // the game is still whole and still saved
  await s.sync(dm);
  assert.equal((await s.health()).ok, true);
  assert.ok(Array.isArray(dm.state().tokens));
  // and nothing reached Object.prototype
  assert.equal(({}).dm, undefined);
});

test("malformed requests: bodies that are not an action are refused and the server keeps running", { timeout: 60000 }, async t => {
  const s = await assuranceServer(t);
  const post = (body, headers = {}) => s.raw("/api/action", { method: "POST", body, headers });
  for (const body of ["", "{", "null", "[]", "1", "\"text\"", "true", "{\"type\":", "\u0000\u0001", "{\"type\":\"chat\",\"text\":\"\ud800\"}x"])
    assert.equal((await post(body)).status, 400, JSON.stringify(body));
  // nested 49 000 and 15 000 deep (still under the 100 kB action limit): refused, not a stack overflow
  assert.equal((await post("[".repeat(49000) + "]".repeat(49000))).status, 400);
  assert.equal((await post("{\"a\":".repeat(15000) + "1" + "}".repeat(15000))).status, 400);
  // an unknown type is refused in words
  const unknown = await post(JSON.stringify({ type: "noSuchAction" }));
  assert.ok(unknown.status >= 400 && unknown.status < 500, String(unknown.status));
  // an object that tries to reach Object.prototype through __proto__ and constructor changes nothing
  for (const body of ["{\"type\":\"chat\",\"text\":\"p\",\"__proto__\":{\"dm\":true,\"isDM\":true}}", "{\"type\":\"chat\",\"text\":\"c\",\"constructor\":{\"prototype\":{\"dm\":true}}}"])
    assert.ok([204, 400].includes((await post(body)).status));
  const [status] = await s.action({ type: "campaignReset" }, "Player One", "player");
  assert.equal(status, 403, "a player is still not the DM");
  // a body over the action limit (100 kB) ends that request; the server does not run out of memory or stop
  const big = await post("{\"type\":\"chat\",\"text\":\"" + "x".repeat(2e6) + "\"}").catch(e => ({ status: "reset", error: e.code }));
  assert.ok(big.status === "reset" || big.status === 413 || big.status === 400, "too large: " + JSON.stringify(big));
  assert.ok(s.alive(), s.output);
  assert.equal((await s.health()).ok, true);
  t.diagnostic("baseline oversize-action " + JSON.stringify({ answer: big.status, error: big.error || null }));
});

test("malformed requests: addresses that try to leave their folder are refused", { timeout: 60000 }, async t => {
  const s = await assuranceServer(t);
  fs.writeFileSync(path.join(s.root, "secret.txt"), "not for screens");
  fs.writeFileSync(path.join(s.data, "uploads-neighbour.txt"), "not for screens");
  await s.screen("dm", "Test DM");
  await s.dm({ type: "chat", text: "marker-in-the-game" }); // so state.json holds it
  await new Promise(r => setTimeout(r, 600));
  assert.match(fs.readFileSync(path.join(s.data, "state.json"), "utf8"), /marker-in-the-game/);
  const tries = [
    "/../secret.txt", "/..%2fsecret.txt", "/%2e%2e/%2e%2e/secret.txt", "/%2e%2e%2f%2e%2e%2fsecret.txt", "/..%5c..%5csecret.txt", "/..\\..\\secret.txt",
    "/content/../../secret.txt", "/content/..%2f..%2fsecret.txt", "/content/%2e%2e%5c%2e%2e%5csecret.txt", "/content/....//....//secret.txt",
    "/uploads/../state.json", "/uploads/..%2fstate.json", "/uploads/..%5cstate.json", "/map-uploads/..%2fstate.json", "/map-uploads/..%2f..%2fsecret.txt",
    "/books/..%2f..%2fsecret.txt", "/srd/..%2f..%2f..%2fserver.js", "/monster-profiles/..%2f..%2fserver.js", "/engine/..%2fserver.js",
    "/%252e%252e/secret.txt", "/content/%c0%ae%c0%ae/secret.txt", "/content/Lairs/images/..%2f..%2f..%2fdata%2fstate.json",
    "/content/content/map-configs/x.json", "/CONTENT/../secret.txt", "//secret.txt", "/content//..//..//secret.txt",
  ];
  const leaked = [];
  for (const p of tries) {
    const r = await s.raw(p);
    if (r.status === 200 && /not for screens|marker-in-the-game|http\.createServer\(/.test(r.body)) leaked.push(p);
    assert.ok([400, 403, 404].includes(r.status) || r.status === 200, p + " -> " + r.status);
  }
  assert.deepEqual(leaked, [], "nothing outside the served folders was sent");
  assert.ok(s.alive(), s.output);
});

test("malformed requests: oversized headers, bad methods and requests that never finish do not block the table", { timeout: 60000 }, async t => {
  const s = await assuranceServer(t);
  // a header larger than the server reads
  const huge = await s.raw("/api/health", { headers: { "x-filler": "a".repeat(20000) } }).catch(e => ({ status: "reset", error: e.code }));
  assert.ok(huge.status === 431 || huge.status === "reset", "oversized header: " + JSON.stringify(huge));
  for (const method of ["PUT", "DELETE", "PATCH", "OPTIONS", "TRACE"]) {
    const r = await s.raw("/api/action", { method });
    assert.ok(r.status < 500, method + " -> " + r.status);
  }
  // 60 connections that send half a request and then nothing: the table is still answered at once
  const stalled = [];
  for (let i = 0; i < 60; i++) stalled.push(await new Promise((resolve, reject) => {
    const c = net.connect(s.port, "127.0.0.1", () => { c.write("POST /api/action HTTP/1.1\r\nHost: x\r\nContent-Length: 100000\r\n\r\n{\"type\":"); resolve(c); });
    c.on("error", () => {}); c.once("error", reject);
  }));
  // and 20 that never finish their headers
  for (let i = 0; i < 20; i++) stalled.push(await new Promise(resolve => { const c = net.connect(s.port, "127.0.0.1", () => { c.write("GET / HTTP/1.1\r\nHost: x\r\nX-Slow: "); resolve(c); }); c.on("error", () => {}); }));
  const start = performance.now();
  const answers = await Promise.all(Array.from({ length: 10 }, () => fetch(s.base + "/api/health").then(r => r.status)));
  const ms = performance.now() - start;
  for (const c of stalled) c.destroy();
  assert.deepEqual(answers, Array(10).fill(200));
  assert.ok(ms < 2000, "answered in " + Math.round(ms) + " ms with 80 stalled connections");
  t.diagnostic("baseline stalled-connections " + JSON.stringify({ stalled: 80, healthAnsweredMs: Math.round(ms), oversizedHeader: huge.status }));
  // bytes that are not HTTP at all
  await new Promise(resolve => { const c = net.connect(s.port, "127.0.0.1", () => c.end("\u0016\u0003\u0001\u0002\u0000 not http\r\n\r\n")); c.on("close", resolve); c.on("error", resolve); });
  assert.ok(s.alive(), s.output);
});
