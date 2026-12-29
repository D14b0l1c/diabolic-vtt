// Run from repository root: node --test app/tests/stop-keeps-play.test.js
// Whatever was answered is there again when the server is stopped the moment after: chat, the fight and its turn, tokens and hit
// points. Stopped as Docker does it, with Ctrl+C, by closing the window or the connection it runs in, and by a fault of its own.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { once } = require("node:events");
const { fixture, HALL } = require("./darkness-kit.js");

const LINES = 200;
// what a DM's screen is told on connecting
async function told(f) {
  const { state } = (await f.screen("dm", "Looking")).hello;
  return { lines: state.chat.map(c => c.text).filter(x => /^line \d+$/.test(x)), init: state.init, tokens: state.tokens.map(({ id, map, x, y }) => ({ id, map, x, y })), hp: state.sheets.map(s => [s.id, s.hp]) };
}

// A fault that nothing catches, on SIGUSR2
const folder = fs.mkdtempSync(path.join(os.tmpdir(), "vtt-fault-")), FAULT = path.join(folder, "fault.js");
fs.writeFileSync(FAULT, 'if (require("node:worker_threads").isMainThread) process.on("SIGUSR2", () => setImmediate(() => { throw new Error("a fault made for the test"); }));\n');
test.after(() => fs.rmSync(folder, { recursive: true, force: true }));

for (const [how, signal] of [["docker stop", "SIGTERM"], ["Ctrl+C", "SIGINT"], ["its window is closed", "SIGHUP"], ["a fault that nothing catches", "SIGUSR2"]])
  // Windows has no signals to send: there a test can only end a server outright
  test(`stopped right after play (${how}): nothing that was answered is lost`, { skip: process.platform === "win32" && "no signals on Windows" }, async t => {
    const f = await fixture(t, signal === "SIGUSR2" ? { env: { NODE_OPTIONS: `--require ${FAULT}` } } : {});
    await f.dm({ type: "initRoll", map: HALL });
    await new Promise(r => setTimeout(r, 1500)); // what was done up to here is saved: the rest is a burst of its own
    await Promise.all(Array.from({ length: LINES }, (_, i) => f.dm({ type: "chat", text: "line " + i })));
    await f.dm({ type: "initNext", map: HALL });
    const [token] = (await told(f)).tokens;
    await f.dm({ type: "move", id: token.id, x: token.x + 0.05, y: token.y });
    const before = await told(f), done = once(f.child, "exit");
    f.child.kill(signal); await done;
    if (signal === "SIGUSR2") assert.match(f.output, /a fault made for the test/);
    await f.stop(); await f.start();
    const after = await told(f);
    assert.equal(before.lines.length, LINES);
    assert.ok(Object.values(before.init).some(i => i.order.length >= 2), "a fight is going on");
    assert.deepEqual(after, before);
  });
