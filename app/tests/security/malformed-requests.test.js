// Run from repository root: node --test --test-concurrency=1 app/tests/security/*.test.js
// Malformed requests: nothing a screen or a program can send may stop the server, corrupt the game or be answered with a
// server error. Every action type the server knows is sent with missing, wrong-typed, out-of-range and hostile fields, as a
// player and as the DM; bodies that are not JSON, too deep, or over the route's size limit (413, on every route that reads a body); addresses that try to leave their folders; headers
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
  // a refusal is a sentence, not a JavaScript error (finding S5, fixed: dawnStep without "by" before the Fifth Toll was one)
  const s5 = line => / dawnStep: /.test(line);
  assert.deepEqual([...new Set(internal.filter(line => !s5(line)))], [], "no other refusal is a JavaScript error");
  await t.test("finding S5: dawnStep's refusals are sentences", () =>
    assert.deepEqual([...new Set(internal.filter(s5))], []));
  // the game is still whole and still saved
  await s.sync(dm);
  assert.equal((await s.health()).ok, true);
  assert.ok(Array.isArray(dm.state().tokens));
  // and nothing reached Object.prototype
  assert.equal(({}).dm, undefined);
});

test("malformed requests: a dawnStep without a step of one round, or before the Fifth Toll, is refused in words and changes nothing", { timeout: 60000 }, async t => {
  const s = await assuranceServer(t);
  const dm = await s.screen("dm", "Test DM");
  const chat = () => dm.messages.filter(m => m.type === "chat").map(m => m.entry.text);
  const heard = async text => { for (let i = 0; i < 100 && !chat().includes(text); i++) await new Promise(r => setTimeout(r, 50)); assert.ok(chat().includes(text), text); };
  await s.dm({ type: "chat", text: "before the steps" });
  await heard("before the steps");
  const saved = () => JSON.parse(fs.readFileSync(s.stateFile, "utf8")).campaign;
  await new Promise(r => setTimeout(r, 600));
  const before = JSON.stringify(saved()), lines = chat().length;
  for (const fields of [{}, { by: 0 }, { by: 2 }, { by: "x" }, { by: null }, { by: 1 }, { by: -1 }]) {
    const [status, text] = await s.action({ type: "dawnStep", ...fields });
    assert.equal(status, 400, JSON.stringify(fields) + " -> " + status + " " + text);
    assert.ok(!INTERNAL.test(text) && /Fifth Toll/.test(text), JSON.stringify(fields) + " is refused in words: " + text);
  }
  await s.dm({ type: "chat", text: "after the steps" });
  await heard("after the steps");
  await new Promise(r => setTimeout(r, 600));
  assert.equal(JSON.stringify(saved()), before, "the campaign is unchanged");
  assert.deepEqual(chat().slice(lines), ["after the steps"], "no chat line was posted");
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
  // a body over the action limit (100 kB) is answered 413 in words; the server does not run out of memory or stop
  const big = await post("{\"type\":\"chat\",\"text\":\"" + "x".repeat(2e6) + "\"}");
  assert.equal(big.status, 413);
  assert.equal(JSON.parse(big.body).error.code, "TOO_LARGE");
  assert.ok(s.alive(), s.output);
  assert.equal((await s.health()).ok, true);
  t.diagnostic("baseline oversize-action " + JSON.stringify({ answer: big.status, error: big.error || null }));
});

// A request written on a socket by hand: the head, then as much of the body as given (chunked: in chunks, with no length).
// Resolves with the status and body of the answer as soon as the answer is complete, or with the error if the socket fails.
function rawRequest(port, head, { body = null, chunked = false, chunk = 65536 } = {}) {
  return new Promise(resolve => {
    const c = net.connect(port, "127.0.0.1"); let got = Buffer.alloc(0), done = false;
    const finish = out => { if (done) return; done = true; c.destroy(); resolve(out); };
    c.on("data", d => {
      got = Buffer.concat([got, d]);
      const text = got.toString("latin1"), end = text.indexOf("\r\n\r\n"); if (end < 0) return;
      const head = text.slice(0, end), status = Number(text.slice(9, 12));
      if (/\r\ntransfer-encoding: *chunked/i.test(head)) {
        let rest = got.subarray(end + 4), out = [];
        for (;;) {
          const line = rest.indexOf("\r\n"); if (line < 0) return;
          const size = parseInt(rest.subarray(0, line).toString("latin1"), 16);
          if (rest.length < line + 2 + size + 2) return;
          if (size === 0) return finish({ status, head, body: Buffer.concat(out).toString("utf8") });
          out.push(rest.subarray(line + 2, line + 2 + size)); rest = rest.subarray(line + 2 + size + 2);
        }
      }
      const len = Number((/\r\ncontent-length: *(\d+)/i.exec(head) || [])[1] || 0);
      if (got.length >= end + 4 + len) finish({ status, head, body: got.subarray(end + 4, end + 4 + len).toString("utf8") });
    });
    c.on("error", e => finish({ status: e.code }));
    c.on("close", () => finish({ status: "closed" }));
    c.on("connect", async () => {
      c.write(head);
      if (!body) return;
      for (let i = 0; i < body.length && !done; i += chunk) {
        const part = body.subarray(i, i + chunk);
        const ok = c.write(chunked ? Buffer.concat([Buffer.from(part.length.toString(16) + "\r\n"), part, Buffer.from("\r\n")]) : part);
        if (!ok) await new Promise(r => c.once("drain", r));
      }
      if (chunked && !done) c.write("0\r\n\r\n");
    });
  });
}

test("malformed requests: every route that reads a body answers 413 to one over its limit, before reading it all", { timeout: 120000 }, async t => {
  const s = await assuranceServer(t);
  const dm = await s.screen("dm", "Test DM");
  const DM = "x-connection: " + dm.id + "\r\n";
  // [address, limit in bytes, DM-only, the 413's form: json (the API's TOO_LARGE), ai (the local AI form) or text]
  const routes = [
    ["/api/action", 1e5, false, "json"], ["/api/v1/action", 1e5, false, "json"],
    ["/api/local-ai/test", 1e4, true, "ai"], ["/api/games", 1e4, false, "json"], ["/api/library/campaigns", 1e4, false, "json"],
    ["/api/library/campaigns/rename", 1e4, true, "json"], ["/api/library/campaigns/duplicate", 1e4, true, "json"], ["/api/library/campaigns/delete", 1e4, true, "json"],
    ["/api/games/main/rename", 1e4, true, "json"], ["/api/games/main/duplicate", 1e4, true, "json"], ["/api/games/main/delete", 1e4, true, "json"],
    ["/api/v1/game/backups/import", 10e6, true, "json"],
    ["/api/darkness-door", 4096, true, "text"], ["/api/exit-seal", 4096, true, "text"], ["/api/room-light-state", 16384, true, "text"],
    ["/api/map-configuration", 128 * 1024, true, "text"], ["/api/map-setups/import?step=check", 5 * 1048576, true, "text"], ["/api/map-manage", 10000, true, "text"],
    ["/api/map-upload", 20e6, true, "text"], ["/api/upload", 5e6, false, "text"],
  ];
  const check = (route, r, how) => {
    const [p, , , form] = route;
    assert.equal(r.status, 413, p + " " + how + ": " + JSON.stringify(r).slice(0, 200));
    if (form === "json") assert.equal(JSON.parse(r.body).error.code, "TOO_LARGE", p);
    else if (form === "ai") assert.equal(JSON.parse(r.body).code, "too-large", p);
    else assert.match(r.head, /content-type: text\/plain/i, p);
    assert.ok(r.body.length > 10, p + ": the answer says what went wrong");
  };
  const sizes = {};
  for (const route of routes) {
    const [p, limit, dmOnly] = route, head = "POST " + p + " HTTP/1.1\r\nHost: x\r\n" + (dmOnly ? DM : "") + "Content-Type: application/json\r\n";
    // declared too large: refused from its Content-Length, with not a byte of the body sent
    const started = performance.now();
    check(route, await rawRequest(s.port, head + "Content-Length: " + (limit + 1) + "\r\n\r\n"), "declared");
    // declared far larger than could ever be read: refused at once, and the connection is closed rather than read to its end
    check(route, await rawRequest(s.port, head + "Content-Length: 5000000000\r\n\r\n"), "declared 5 GB");
    // sent in chunks with no length: refused the moment it passes the limit, and the rest is not kept
    check(route, await rawRequest(s.port, head + "Transfer-Encoding: chunked\r\n\r\n", { body: Buffer.alloc(limit + 1, 32), chunked: true }), "chunked");
    sizes[p] = Math.round(performance.now() - started);
    assert.ok(s.alive(), s.output);
  }
  // exactly at the limit is not too large (the action route: read, then refused as an action, not as a size)
  const atLimit = await rawRequest(s.port, "POST /api/action HTTP/1.1\r\nHost: x\r\nContent-Length: 100000\r\n\r\n", { body: Buffer.alloc(1e5, 32) });
  assert.equal(atLimit.status, 400);
  // what an ordinary fetch sees: the answer, not a broken connection
  const fetched = await fetch(s.base + "/api/action", { method: "POST", body: "x".repeat(1e5 + 1) });
  assert.equal(fetched.status, 413);
  assert.equal((await fetched.json()).error.code, "TOO_LARGE");
  // a sender that asks before sending ("Expect: 100-continue"): too large is refused at once, never told to go on; within the
  // limit it is told to go on
  const ask = "POST /api/action HTTP/1.1\r\nHost: x\r\nExpect: 100-continue\r\nContent-Length: ";
  assert.equal((await rawRequest(s.port, ask + (1e5 + 1) + "\r\n\r\n")).status, 413);
  assert.equal((await rawRequest(s.port, ask + "20\r\n\r\n")).status, 100);
  // an oversized action changes nothing in the game: the chat line in it is never said
  await s.action({ type: "chat", text: "too-large-marker " + "x".repeat(2e5) });
  await s.sync(dm);
  assert.ok(!dm.messages.some(m => JSON.stringify(m).includes("too-large-marker")), "the refused action did nothing");
  // a sender that goes on sending slowly after its 413 is not read for ever: the connection is closed after the drain time
  const slow = await new Promise(resolve => {
    const c = net.connect(s.port, "127.0.0.1"), began = performance.now(); let status = null;
    c.on("data", d => { status = status || Number(d.toString("latin1").slice(9, 12)); });
    c.on("error", () => {}); c.on("close", () => { clearInterval(drip); resolve({ status, ms: performance.now() - began }); });
    c.write("POST /api/action HTTP/1.1\r\nHost: x\r\nTransfer-Encoding: chunked\r\n\r\n");
    c.write((1e5 + 1).toString(16) + "\r\n" + "x".repeat(1e5 + 1) + "\r\n");
    const drip = setInterval(() => { if (!c.destroyed) c.write("1\r\nx\r\n"); }, 200);
    setTimeout(() => c.destroy(), 30000);
  });
  assert.equal(slow.status, 413);
  assert.ok(slow.ms < 15000, "closed after " + Math.round(slow.ms) + " ms");
  // the server kept none of it and is still well
  const memory = await s.memory();
  assert.ok(memory.heapUsed < 200 * 1048576, "heap " + Math.round(memory.heapUsed / 1048576) + " MB");
  assert.equal((await s.health()).ok, true);
  t.diagnostic("baseline body-limits " + JSON.stringify({ routes: routes.length, ms: sizes, slowSenderClosedMs: Math.round(slow.ms) }));
});

test("malformed requests: the sign-in routes answer 413 too (protected mode)", { timeout: 60000 }, async t => {
  const s = await assuranceServer(t, { env: { AUTH_MODE: "protected", DM_PASSPHRASE: "a-long-test-passphrase" } });
  for (const p of ["/api/auth/login", "/api/auth/players", "/api/auth/sessions"]) {
    const r = await rawRequest(s.port, "POST " + p + " HTTP/1.1\r\nHost: x\r\nContent-Type: application/json\r\nTransfer-Encoding: chunked\r\n\r\n", { body: Buffer.alloc(4097, 32), chunked: true });
    // the DM-only ones may refuse first, before any body is read; the sign-in itself reads the body and refuses its size
    if (p === "/api/auth/login") { assert.equal(r.status, 413, p); assert.equal(JSON.parse(r.body).error.code, "TOO_LARGE"); }
    else assert.ok([401, 403, 413].includes(r.status), p + " -> " + r.status);
  }
  const login = await fetch(s.base + "/api/auth/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ role: "dm", secret: "x".repeat(5000) }) });
  assert.equal(login.status, 413);
  assert.ok(s.alive(), s.output);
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
