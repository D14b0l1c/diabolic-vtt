// Run from repository root: node --test app/tests/save-cadence.test.js
// The game on disk keeps up with steady play: a save waits for a quiet moment but never long, so state.json is at most two
// seconds behind, a burst of actions is still written only a few times, and a server killed in the middle of play loses at
// most the last couple of seconds. Each test runs a real server on a port of its own choosing and its own temporary data folder.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawn } = require("node:child_process");
const { once } = require("node:events");
const { actionHeaders } = require("./server-test-kit.js");

const LIMIT_MS = 2000; // the decided limit: the file on disk is never more than this far behind
const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAFgwJ/l7sRKQAAAABJRU5ErkJggg==", "base64");
const sleep = ms => new Promise(r => setTimeout(r, ms));

// The server takes a free port itself (PORT=0) and says which: a fixed port fails when another run of the suite holds it.
async function fixture(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "vtt-save-cadence-")), data = path.join(root, "data"), content = path.join(root, "content");
  fs.mkdirSync(data); fs.mkdirSync(path.join(content, "Lairs", "images"), { recursive: true });
  fs.writeFileSync(path.join(content, "Lairs", "images", "00 Start map.png"), png);
  const f = { stateFile: path.join(data, "state.json"), output: "" };
  const child = f.child = spawn(process.execPath, [path.join(__dirname, "..", "server.js")], {
    env: { ...process.env, PORT: "0", DATA_DIR: data, CONTENT_DIR: content, BOOKS_DIR: path.join(root, "books") }, stdio: ["ignore", "pipe", "pipe"] });
  t.after(async () => {
    if (child.exitCode === null && child.signalCode === null) { const done = once(child, "exit"); child.kill("SIGKILL"); await done; }
    fs.rmSync(root, { recursive: true, force: true });
  });
  await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(Error("Server startup timeout: " + f.output)), 20000);
    child.stderr.on("data", b => { f.output += b; });
    child.stdout.on("data", b => { f.output += b; const m = f.output.match(/ on :(\d+) \(content /); if (m) { clearTimeout(timer); f.base = "http://127.0.0.1:" + m[1]; resolve(); } });
    child.once("error", e => { clearTimeout(timer); reject(e); });
    child.once("exit", () => { clearTimeout(timer); reject(Error("Server exited: " + f.output)); });
  });
  const headers = await actionHeaders(f.base, "dm");
  f.chat = async text => {
    const r = await fetch(f.base + "/api/action", { method: "POST", headers, body: JSON.stringify({ who: "Test DM", role: "dm", type: "chat", text }) });
    assert.ok(r.status === 200 || r.status === 204, "chat: " + r.status + " " + await r.text());
  };
  // the numbered test messages in the saved game; a file that is not whole JSON fails the test
  f.onDisk = () => {
    let text;
    try { text = fs.readFileSync(f.stateFile, "utf8"); } catch (e) { if (e.code === "ENOENT") return { text: null, seen: new Set() }; throw e; }
    const state = JSON.parse(text);
    return { text, seen: new Set((state.chat || []).map(c => /^cadence (\d+)$/.exec(c.text)).filter(Boolean).map(m => +m[1])) };
  };
  return f;
}

// sends one numbered message about every `every` ms; acked[n] is when message n was answered. stop(n) ends play early.
async function play(f, acked, { count, every, stop = () => false }) {
  const start = Date.now();
  for (let n = 0; n < count && !stop(n); n++) {
    const due = start + n * every;
    if (due > Date.now()) await sleep(due - Date.now());
    await f.chat("cadence " + n);
    acked[n] = Date.now();
  }
}

test("steady play: state.json is never more than two seconds behind, and writes are coalesced", async t => {
  const f = await fixture(t);
  const acked = [], snapshots = new Set();
  let playing = true, worst = 0;
  const watcher = (async () => {
    while (playing) {
      const { text, seen } = f.onDisk();
      if (text !== null) snapshots.add(text);
      const now = Date.now();
      // how long the oldest answered action that is still missing from disk has been waiting
      for (let n = 0; n < acked.length; n++) if (acked[n] && !seen.has(n)) { worst = Math.max(worst, now - acked[n]); break; }
      await sleep(15);
    }
  })();
  await play(f, acked, { count: 90, every: 50 }); // 4.5 s of play, an action every 50 ms
  playing = false; await watcher;
  assert.equal(acked.length, 90);
  assert.ok(worst <= LIMIT_MS, "state.json fell " + worst + " ms behind (limit " + LIMIT_MS + " ms)");
  // the file is read every 15 ms, so a write per action (every 50 ms) would show as about 90 versions
  assert.ok(snapshots.size >= 3, "the game was saved during play, not only at the end (" + snapshots.size + " versions seen)");
  assert.ok(snapshots.size <= 20, "90 actions were coalesced into few writes, not one per action (" + snapshots.size + " versions seen)");
  // a moment after play stops, everything is on disk
  await sleep(1500);
  assert.equal(f.onDisk().seen.size, 90);
});

test("a server killed in the middle of a 200-action burst loses at most the last two seconds", async t => {
  const f = await fixture(t);
  const acked = [];
  // kill after 150 of 200 actions (about 3.75 s into the burst): no clean shutdown, no last save
  await play(f, acked, { count: 200, every: 25, stop: n => n === 150 });
  const killedAt = Date.now();
  const done = once(f.child, "exit"); f.child.kill("SIGKILL"); await done;
  assert.equal(acked.length, 150);
  const { text, seen } = f.onDisk(); // whole JSON, or this throws
  assert.ok(text !== null, "the game was saved during the burst");
  const lost = acked.map((at, n) => ({ at, n })).filter(a => !seen.has(a.n));
  const oldestLost = lost.length ? killedAt - lost[0].at : 0;
  assert.ok(oldestLost <= LIMIT_MS, "an action answered " + oldestLost + " ms before the kill was lost (limit " + LIMIT_MS + " ms)");
  assert.ok(seen.size >= 100, "most of the burst survived the kill (" + seen.size + " of 150 on disk)");
  // what is on disk is a prefix of what was played: nothing in the middle went missing
  for (const n of seen) for (let m = 0; m < n; m++) assert.ok(seen.has(m), "message " + m + " is on disk before " + n);
});
