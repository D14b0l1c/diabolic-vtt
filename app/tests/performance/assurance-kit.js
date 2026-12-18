"use strict";
// Shared by the system-assurance suites (app/tests/performance and app/tests/security). Not a test file itself.
// A server of its own on a free port from 30900-30999 (never the game's port) with a temporary data and content folder,
// removed when the test ends. The server is started with probe.js loaded first, so a test can ask it for its own memory use;
// server.js itself is not changed. Every number a test measures is printed as a test diagnostic ("baseline ...").
const fs = require("node:fs");
const os = require("node:os");
const net = require("node:net");
const http = require("node:http");
const path = require("node:path");
const assert = require("node:assert/strict");
const { spawn } = require("node:child_process");
const { once } = require("node:events");
const { performance } = require("node:perf_hooks");
const { actionHeaders, forgetDM } = require("../server-test-kit.js");

const APP = path.join(__dirname, "..", "..");
const PROBE = path.join(__dirname, "probe.js");
const PORTS = [30900, 30999];
const START_MS = 20000;

// Only the start of a PNG is read for a campaign map's size: enough of a file to say width x height.
function picture(width = 1000, height = 1000) {
  const b = Buffer.alloc(33);
  Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]).copy(b); b.writeUInt32BE(13, 8); b.write("IHDR", 12, "ascii"); b.writeUInt32BE(width, 16); b.writeUInt32BE(height, 20);
  return b;
}
// A whole, valid 1 x 1 PNG.
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAFgwJ/l7sRKQAAAABJRU5ErkJggg==", "base64");
const mapUrl = name => "/content/Lairs/images/" + encodeURIComponent(name + " map.png");

// A port in the range nobody is listening on now. Suites run side by side, so the server may still lose the race for it:
// start() then simply tries the next one.
function portFree(port) {
  return new Promise(resolve => {
    const s = net.createServer().once("error", () => resolve(false)).once("listening", () => s.close(() => resolve(true)));
    s.listen(port);
  });
}
async function freePort(skip = new Set()) {
  const span = PORTS[1] - PORTS[0] + 1, first = Math.floor(Math.random() * span);
  for (let i = 0; i < span; i++) {
    const port = PORTS[0] + (first + i) % span;
    if (!skip.has(port) && await portFree(port)) return port;
  }
  throw Error("No free port in " + PORTS.join("-"));
}

const until = async (what, check, ms = 10000) => {
  const end = Date.now() + ms;
  for (;;) { const v = await check(); if (v) return v; if (Date.now() > end) assert.fail("did not happen: " + what); await new Promise(r => setTimeout(r, 5)); }
};

function stats(samples) {
  const v = [...samples].sort((a, b) => a - b), at = q => v[Math.min(v.length - 1, Math.ceil(q * v.length) - 1)];
  const r = x => Math.round(x * 100) / 100;
  return { n: v.length, mean: r(v.reduce((s, x) => s + x, 0) / v.length), p50: r(at(0.5)), p95: r(at(0.95)), max: r(v[v.length - 1]) };
}
// One line a reader can find in the test output: "baseline <name> {...}".
function baseline(t, name, values) { t.diagnostic("baseline " + name + " " + JSON.stringify(values)); }
const mb = bytes => Math.round(bytes / 1048576 * 10) / 10;

// rooms: the campaign rooms (each a 1000 x 1000 map); campaign: instead, a campaign folder of the repository (read only);
// env: more environment for the server; clock: start the server on the test clock (probe.js), moved on by s.advanceClock(ms).
async function assuranceServer(t, { rooms = ["00 Start"], campaign = null, env = {}, clock = false } = {}) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "vtt-assure-")), data = path.join(root, "data");
  const content = campaign ? path.join(APP, "..", "campaigns", campaign) : path.join(root, "content");
  fs.mkdirSync(data);
  if (!campaign) {
    fs.mkdirSync(path.join(content, "Lairs", "images"), { recursive: true });
    for (const r of rooms) fs.writeFileSync(path.join(content, "Lairs", "images", r + " map.png"), picture());
  }
  const s = { root, data, content, stateFile: path.join(data, "state.json"), streams: [], child: null, output: "", port: 0 };
  const tried = new Set();
  s.start = async () => {
    for (let attempt = 0; ; attempt++) {
      const port = s.port && attempt === 0 ? s.port : await freePort(tried);
      tried.add(port);
      try { await launch(port); s.port = port; return; }
      catch (e) { if (attempt >= 5 || !/EADDRINUSE/.test(String(e.message))) throw e; }
    }
  };
  async function launch(port) {
    s.output = "";
    const child = s.child = spawn(process.execPath, ["--expose-gc", "--require", PROBE, path.join(APP, "server.js")], {
      env: { ...process.env, ...env, VTT_TEST_CLOCK: clock ? "1" : "", PORT: String(port), DATA_DIR: data, CONTENT_DIR: content, BOOKS_DIR: path.join(root, "books") },
      stdio: ["ignore", "pipe", "pipe", "ipc"] });
    await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(Error("Server startup timeout: " + s.output)), START_MS);
      const append = b => { s.output = (s.output + b).slice(-16000); };
      child.stderr.on("data", append);
      child.stdout.on("data", b => { append(b); if (/ on :(\d+) \(content /.test(s.output)) { clearTimeout(timer); s.base = "http://127.0.0.1:" + port; resolve(); } });
      child.once("error", e => { clearTimeout(timer); reject(e); });
      child.once("exit", () => { clearTimeout(timer); reject(Error("Server exited: " + s.output)); });
    });
  }
  s.alive = () => !!s.child && s.child.exitCode === null && s.child.signalCode === null;
  s.stop = async (signal = "SIGTERM") => {
    if (s.base) forgetDM(s.base); // a restart on the same port must open a DM connection of its own
    for (const r of s.streams.splice(0)) r.destroy();
    const child = s.child; s.child = null;
    if (child && child.exitCode === null && child.signalCode === null) { const done = once(child, "exit"); child.kill(signal); await done; }
  };
  t.after(async () => { await s.stop(); fs.rmSync(root, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 }); });
  // The server's own memory, after a full garbage collection (probe.js).
  s.memory = () => new Promise((resolve, reject) => {
    const child = s.child, timer = setTimeout(() => { child.off("message", got); reject(Error("no memory answer")); }, 5000);
    const got = m => { if (m && m.type === "memory") { clearTimeout(timer); child.off("message", got); resolve(m.usage); } };
    child.on("message", got); child.send({ type: "memory" });
  });
  // Move the server's clock (Date.now) on by ms, without waiting; only for a server started with clock: true.
  s.advanceClock = ms => new Promise((resolve, reject) => {
    if (!clock) return reject(Error("the server was not started on the test clock"));
    const child = s.child, timer = setTimeout(() => { child.off("message", got); reject(Error("no clock answer")); }, 5000);
    const got = m => { if (m && m.type === "clock") { clearTimeout(timer); child.off("message", got); resolve(m.offset); } };
    child.on("message", got); child.send({ type: "clock", advance: ms });
  });
  s.action = async (a, who = "Test DM", role = "dm") => {
    const r = await fetch(s.base + "/api/action", { method: "POST", headers: await actionHeaders(s.base, role, who), body: JSON.stringify({ who, role, ...a }) });
    return [r.status, await r.text()];
  };
  s.dm = async a => { const [status, text] = await s.action(a); assert.ok(status === 204 || status === 200, a.type + ": " + status + " " + text); return text; };
  // A request sent exactly as written (fetch would tidy the address or the headers first).
  s.raw = (pathText, { method = "GET", headers = {}, body } = {}) => new Promise((resolve, reject) => {
    const req = http.request({ host: "127.0.0.1", port: s.port, path: pathText, method, headers }, res => {
      const parts = []; res.on("data", b => parts.push(b)); res.on("end", () => resolve({ status: res.statusCode, headers: res.headers, body: Buffer.concat(parts).toString("utf8") }));
    });
    req.on("error", reject); req.end(body);
  });
  // A screen that stays connected and keeps every message with the time it arrived and its size.
  s.screen = (role, name, query = "") => new Promise((resolve, reject) => {
    const c = { name, messages: [], bytes: 0, waiters: new Set() };
    // the next message (from now on) that passes test; it carries .at, the moment it arrived
    c.next = (test, ms = 10000) => new Promise((done, fail) => {
      const w = { test, done: m => { clearTimeout(timer); done(m); } }, timer = setTimeout(() => { c.waiters.delete(w); fail(Error(name + ": the message did not arrive")); }, ms);
      c.waiters.add(w);
    });
    let rest = "";
    const req = http.get(s.base + "/api/events?role=" + role + "&name=" + encodeURIComponent(name) + query, res => {
      res.setEncoding("utf8");
      res.on("data", chunk => {
        rest += chunk; c.bytes += Buffer.byteLength(chunk);
        for (let i; (i = rest.indexOf("\n\n")) >= 0; rest = rest.slice(i + 2)) {
          const line = rest.slice(0, i); if (!line.startsWith("data: ")) continue;
          const m = JSON.parse(line.slice(6)); if (m.type === "ping") continue;
          m.at = performance.now(); m.size = line.length; c.messages.push(m);
          for (const w of [...c.waiters]) if (w.test(m)) { c.waiters.delete(w); w.done(m); }
          if (m.type === "hello") { c.hello = m; c.id = m.you.connection; resolve(c); }
        }
      });
      res.on("error", () => {});
    });
    req.on("error", reject); s.streams.push(req);
    c.close = () => { s.streams = s.streams.filter(r => r !== req); req.destroy(); };
    c.state = () => c.messages.filter(m => m.type === "state" || m.type === "hello").at(-1).state;
    c.play = async id => { const [status, text] = await s.action({ type: "playing", id, connection: c.id }, name, "player"); assert.equal(status, 204, text); };
  });
  let marks = 0;
  // Everything sent so far has arrived at these screens: a DM chat line every screen gets comes after it.
  s.sync = async (...screens) => {
    const text = "sync " + (++marks);
    await s.dm({ type: "chat", text });
    for (const c of screens) await until(c.name + " is up to date", () => c.messages.some(m => m.type === "chat" && m.entry && m.entry.text === text));
  };
  s.health = async () => (await fetch(s.base + "/api/health")).json();
  await s.start();
  return s;
}
const sheet = (id, name, extra) => ({ id, name, cls: "Fighter", level: 3, hp: 20, hpMax: 20, ac: 14, ...extra });

module.exports = { assuranceServer, freePort, picture, PNG, mapUrl, until, stats, baseline, mb, sheet, performance };
