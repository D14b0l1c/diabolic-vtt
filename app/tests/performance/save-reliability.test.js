// Run from repository root: node --test --test-concurrency=1 app/tests/performance/*.test.js
// Save reliability baseline. The game is written a moment after an action (many arrive together) through a second file that
// then takes state.json's place. Measured here: how soon an action is on disk, that a reader looking at state.json during a
// burst of actions never finds a half-written game, that the server killed outright (no chance to save) starts again on a
// whole game that lost at most the last moment of play, and how long a large game takes to be written.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const { assuranceServer, stats, baseline, sheet, performance } = require("./assurance-kit.js");

const TARGET = { onDiskP95: 1000, onDiskMax: 2000, lostAfterQuietMs: 1000 };
const read = file => { try { return { state: JSON.parse(fs.readFileSync(file, "utf8")) }; } catch (e) { return { error: e }; } };
const said = (state, text) => !!state && Array.isArray(state.chat) && state.chat.some(e => e.text === text);

test("save reliability: every action is on disk within a second and state.json is never half-written", { timeout: 120000 }, async t => {
  const s = await assuranceServer(t);
  await s.screen("dm", "Test DM");
  // how soon one action is on disk
  const onDisk = [];
  for (let i = 0; i < 20; i++) {
    const text = "kept " + i, start = performance.now();
    await s.dm({ type: "chat", text });
    for (;;) { const r = read(s.stateFile); if (said(r.state, text)) break; if (performance.now() - start > 5000) assert.fail("not saved: " + text); await new Promise(r => setTimeout(r, 2)); }
    onDisk.push(performance.now() - start);
  }
  // a reader watching state.json during a burst of 600 actions
  let reading = true, reads = 0, busy = 0;
  const bad = [];
  const watcher = (async () => {
    while (reading) {
      let text;
      try { text = fs.readFileSync(s.stateFile, "utf8"); reads++; }
      catch (e) { if (["EBUSY", "EPERM", "ENOENT", "EACCES"].includes(e.code)) { busy++; } else throw e; }
      if (text !== undefined) try { JSON.parse(text); } catch (e) { bad.push(e.message); }
      await new Promise(r => setImmediate(r));
    }
  })();
  const burstStart = performance.now();
  for (let n = 0; n < 600; n += 20) await Promise.all(Array.from({ length: 20 }, (_, j) => s.dm({ type: "chat", text: "burst " + (n + j) })));
  const burstMs = performance.now() - burstStart;
  for (const start = performance.now(); !said(read(s.stateFile).state, "burst 599");) { if (performance.now() - start > 5000) assert.fail("the burst was not saved"); await new Promise(r => setTimeout(r, 5)); }
  reading = false; await watcher;
  assert.deepEqual(bad, [], "no reader ever found a half-written game");
  assert.ok(reads > 50, "the file was read many times during the burst: " + reads);
  assert.equal(fs.existsSync(s.stateFile + ".tmp"), false, "no second file is left behind");
  const health = await s.health();
  assert.equal(health.lastSaveOk, true, "every save went through, even with a reader on the file");
  const results = { onDiskMs: stats(onDisk), burstActions: 600, burstMs: Math.round(burstMs), readsDuringBurst: reads, readsRefusedByOS: busy };
  baseline(t, "save-latency", results);
  assert.ok(results.onDiskMs.p95 <= TARGET.onDiskP95, `p95 ${results.onDiskMs.p95} ms to disk is over ${TARGET.onDiskP95} ms`);
  assert.ok(results.onDiskMs.max <= TARGET.onDiskMax, `slowest ${results.onDiskMs.max} ms to disk is over ${TARGET.onDiskMax} ms`);
});

test("save reliability: a server killed outright starts again on a whole game; after a quiet second nothing is lost", { timeout: 120000 }, async t => {
  const s = await assuranceServer(t);
  await s.screen("dm", "Test DM");
  for (let i = 0; i < 50; i++) await s.dm({ type: "chat", text: "before " + i });
  await new Promise(r => setTimeout(r, TARGET.lostAfterQuietMs));
  await s.stop("SIGKILL"); // no chance to write a waiting save
  await s.start();
  let dm = await s.screen("dm", "Test DM");
  const chat = dm.hello.state.chat.map(e => e.text);
  for (let i = 0; i < 50; i++) assert.ok(chat.includes("before " + i), "kept: before " + i);
  // killed in the middle of a burst: the game on disk is whole, and what was lost is only the last moment
  const sent = [];
  for (let n = 0; n < 200; n += 20) await Promise.all(Array.from({ length: 20 }, (_, j) => { sent.push("cut " + (n + j)); return s.dm({ type: "chat", text: "cut " + (n + j) }); }));
  await s.stop("SIGKILL");
  const onDisk = read(s.stateFile);
  assert.equal(onDisk.error, undefined, "state.json is a whole game");
  assert.deepEqual(fs.readdirSync(s.data).filter(n => /corrupt/.test(n)), [], "nothing had to be set aside");
  await s.start();
  dm = await s.screen("dm", "Test DM");
  const kept = new Set(dm.hello.state.chat.map(e => e.text)), lost = sent.filter(x => !kept.has(x));
  // what was kept is a beginning of what was sent: nothing in the middle is missing
  assert.deepEqual(sent.filter(x => kept.has(x)), sent.slice(0, sent.length - lost.length), "only the newest lines can be missing");
  baseline(t, "save-crash", { sentBeforeKill: sent.length, lostOnKill: lost.length, quietMsBeforeKill: TARGET.lostAfterQuietMs, lostAfterQuiet: 0 });
  const h = await s.health();
  assert.equal(h.ok, true);
});

// Steady play (an action every 150 ms, a token being dragged) for four seconds: how far behind the disk falls. Each action
// moves the waiting save a moment later, so while actions keep coming nothing is written: finding P1 in
// docs/system-acceptance-plan.md. This test passes once a save is written at most about two seconds after the first unsaved action.
test("save reliability: during steady play the game on disk is never more than two seconds behind", { timeout: 60000, todo: "finding P1: steady play postpones every save" }, async t => {
  const s = await assuranceServer(t);
  await s.screen("dm", "Test DM");
  await s.dm({ type: "chat", text: "start" });
  for (const start = performance.now(); !said(read(s.stateFile).state, "start");) { if (performance.now() - start > 5000) assert.fail("not saved"); await new Promise(r => setTimeout(r, 5)); }
  let behind = 0, lastSaved = performance.now(), lastText = "";
  const sentAt = new Map();
  const begin = performance.now();
  for (let i = 0; performance.now() - begin < 4000; i++) {
    const text = "steady " + i; sentAt.set(text, performance.now());
    await s.dm({ type: "chat", text });
    const r = read(s.stateFile);
    const newest = r.state ? r.state.chat.map(e => e.text).filter(x => sentAt.has(x)).at(-1) : undefined;
    if (newest && newest !== lastText) { lastText = newest; lastSaved = performance.now(); }
    behind = Math.max(behind, performance.now() - lastSaved);
    await new Promise(r => setTimeout(r, 150));
  }
  baseline(t, "save-steady-play", { actionEveryMs: 150, playedMs: 4000, longestUnsavedMs: Math.round(behind) });
  assert.ok(behind <= 2000, `the game on disk fell ${Math.round(behind)} ms behind steady play`);
});

test("save reliability: a large game (200 sheets, 500 tokens) is written and read back", { timeout: 120000 }, async t => {
  const s = await assuranceServer(t);
  await s.screen("dm", "Test DM");
  const hall = "/content/Lairs/images/00%20Start%20map.png";
  for (let n = 0; n < 200; n += 20) await Promise.all(Array.from({ length: 20 }, (_, j) => s.dm({ type: "sheet", sheet: sheet("npc-" + String(n + j).padStart(4, "0"), "Keeper " + (n + j), { role: "npc", notes: "x".repeat(400) }) })));
  for (let n = 0; n < 500; n += 25) await Promise.all(Array.from({ length: 25 }, (_, j) => s.dm({ type: "add", name: "Bat " + (n + j), kind: "monster", map: hall, x: ((n + j) % 25) / 25, y: Math.floor((n + j) / 25) / 25, hpMax: 4, url: "" })));
  const start = performance.now();
  await s.dm({ type: "chat", text: "large game saved" });
  let size = 0;
  for (;;) { const r = read(s.stateFile); if (said(r.state, "large game saved")) { size = fs.statSync(s.stateFile).size; assert.equal(r.state.tokens.length, 500); assert.equal(r.state.sheets.length, 200); break; } if (performance.now() - start > 5000) assert.fail("not saved"); await new Promise(r => setTimeout(r, 2)); }
  const onDiskMs = performance.now() - start;
  // the token limit (500) holds
  const [status, text] = await s.action({ type: "add", name: "One too many", kind: "monster", map: hall, x: 0.5, y: 0.5, hpMax: 4, url: "" });
  assert.equal(status, 400); assert.match(text, /500 tokens at most/);
  await s.stop("SIGKILL"); const restart = performance.now(); await s.start(); const startMs = performance.now() - restart;
  const dm = await s.screen("dm", "Test DM");
  assert.equal(dm.hello.state.tokens.length, 500);
  baseline(t, "save-large-game", { stateKB: Math.round(size / 1024), onDiskMs: Math.round(onDiskMs), restartMs: Math.round(startMs), helloKB: Math.round(dm.hello.size / 1024) });
  assert.ok(onDiskMs <= TARGET.onDiskMax, `a large game took ${Math.round(onDiskMs)} ms to reach disk`);
});
