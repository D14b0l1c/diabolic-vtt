// Run from repository root: node --test --test-concurrency=1 app/tests/security/*.test.js
// A long session: 1 500 actions of a busy evening, with screens dropping out and coming back, and through all of it what is
// private stays private. No player's screen is ever sent the DM's secret rolls, a hidden token, a whisper to somebody else,
// a line to the DM from another player or a group chat it is not in. Afterwards the game is whole, the chat is bounded and
// every connection that left is gone. With DM_PASSPHRASE set, no number of wrong guesses makes a screen the DM, and after the
// guess limit even the right passphrase waits until the limit's window has passed.
// ENDURANCE_ACTIONS (a multiple of 100, default 1 500) makes the session longer: the scheduled endurance job runs 15 000.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { assuranceServer, mapUrl, sheet, until, baseline, performance } = require("../performance/assurance-kit.js");

const HALL = mapUrl("00 Start");

const ACTIONS = (n => Number.isSafeInteger(n) && n >= 100 && n % 100 === 0 ? n : 1500)(Number(process.env.ENDURANCE_ACTIONS));
test("long session: " + ACTIONS + " actions with screens coming and going, and nothing private reaches the wrong screen", { timeout: Math.max(180000, ACTIONS * 120) }, async t => {
  const s = await assuranceServer(t);
  const dm = await s.screen("dm", "Test DM");
  await s.dm({ type: "grid", url: HALL, cols: 20 });
  for (let i = 1; i <= 4; i++) await s.dm({ type: "sheet", owner: "Player " + i, sheet: sheet("hero-00" + i, "Hero " + i) });
  await s.dm({ type: "add", name: "Lurker Unseen", kind: "monster", map: HALL, x: 0.9, y: 0.9, hpMax: 10, url: "", hidden: true });
  const screens = {};
  for (let i = 1; i <= 4; i++) { screens[i] = await s.screen("player", "Player " + i); await screens[i].play("hero-00" + i); }
  // Players 1 and 2 have a group chat
  const [status] = await s.action({ type: "group", name: "Pair", members: ["Player 2"] }, "Player 1", "player");
  assert.equal(status, 204);
  await s.sync(dm, ...Object.values(screens));
  const pair = dm.state().groups.find(g => g.name === "Pair") || screens[1].state().groups.find(g => g.name === "Pair");
  assert.ok(pair, "the group exists");
  const lurker = dm.state().tokens.find(k => k.name === "Lurker Unseen"), hero1 = dm.state().tokens.find(k => k.name === "Hero 1");
  const ended = [];
  const start = performance.now();
  for (let n = 0; n < ACTIONS; n += 10) {
    await Promise.all(Array.from({ length: 10 }, (_, j) => {
      const i = n + j;
      switch (i % 10) {
        case 0: return s.dm({ type: "roll", expr: "1d20", label: "SECRET-ROLL " + i, secret: true });
        case 1: return s.dm({ type: "move", id: lurker.id, x: 0.5 + (i % 9) * 0.05, y: 0.9 });
        case 2: return s.dm({ type: "chat", text: "WHISPER-P1 " + i, channel: "to:Player 1" });
        case 3: return s.action({ type: "chat", text: "GROUP-PAIR " + i, channel: "group:" + pair.id }, "Player 2", "player");
        case 4: return s.action({ type: "chat", text: "TO-DM-P3 " + i, channel: "dm" }, "Player 3", "player");
        case 5: return s.action({ type: "move", id: hero1.id, x: 0.025 + (i % 20) * 0.05, y: 0.1 }, "Player 1", "player");
        case 6: return s.action({ type: "roll", expr: "1d20+2", label: "open roll " + i }, "Player 4", "player");
        default: return s.dm({ type: "chat", text: "table " + i });
      }
    }));
    // every 100 actions Player 4's screen drops out; it comes back (as a reloaded page does) and plays its hero again
    if (n % 100 === 90) {
      ended.push(screens[4]); screens[4].close();
      screens[4] = await s.screen("player", "Player 4"); await screens[4].play("hero-004");
    }
  }
  const ms = performance.now() - start;
  await s.sync(dm, ...Object.values(screens));
  // what each player's screens were ever sent
  const seen = i => [...(i === 4 ? ended : []), screens[i]].map(c => c.messages.map(m => JSON.stringify(m)).join("\n")).join("\n");
  const forbidden = { 1: ["SECRET-ROLL", "Lurker Unseen", "TO-DM-P3"], 2: ["SECRET-ROLL", "Lurker Unseen", "WHISPER-P1", "TO-DM-P3"],
    3: ["SECRET-ROLL", "Lurker Unseen", "WHISPER-P1", "GROUP-PAIR"], 4: ["SECRET-ROLL", "Lurker Unseen", "WHISPER-P1", "GROUP-PAIR", "TO-DM-P3"] };
  const leaks = [];
  for (const [i, words] of Object.entries(forbidden)) { const text = seen(Number(i)); for (const w of words) if (text.includes(w)) leaks.push("Player " + i + " was sent " + w); }
  assert.deepEqual(leaks, [], "nothing private reached the wrong screen");
  // and what each was meant to have, it had
  const all = dm.messages.map(m => JSON.stringify(m)).join("\n");
  for (const w of ["SECRET-ROLL", "Lurker Unseen", "TO-DM-P3"]) assert.ok(all.includes(w), "the DM was sent " + w);
  assert.ok(seen(1).includes("WHISPER-P1") && seen(1).includes("GROUP-PAIR") && seen(3).includes("TO-DM-P3"));
  // the game afterwards: whole, chat bounded, every dropped screen gone
  const game = await (await fetch(s.base + "/api/v1/game/state", { headers: { "x-connection": dm.id } })).json();
  assert.ok(game.chat.length <= 300, "chat bounded: " + game.chat.length);
  const h = await until("dropped screens are gone", async () => { const h = await s.health(); return h.clients === 6 && h; });
  assert.equal(h.ok, true);
  assert.equal(h.lastSaveOk, true);
  baseline(t, "long-session", { actions: ACTIONS, reconnects: ended.length, ms: Math.round(ms), actionsPerSecond: Math.round(ACTIONS / (ms / 1000)), chatKept: game.chat.length, clients: h.clients });
});

// The guess limit (security finding S4, server.js dmKeyGuesses): after 20 wrong passphrases from one address in 15 minutes,
// that address is connected as a player, without checking, until the window passes. The server runs on the test clock
// (probe.js), so the window is passed by moving the clock on, not by waiting 15 minutes. The limit itself is not changed.
const LIMIT = 20, WINDOW_MS = 15 * 60e3;
test("long session: with DM_PASSPHRASE set, the right key works, no wrong guess makes a DM and the guess limit holds for its window", { timeout: 60000 }, async t => {
  const KEY = "correct horse battery";
  const s = await assuranceServer(t, { env: { DM_PASSPHRASE: KEY }, clock: true });
  const asDm = async (name, key) => { const c = await s.screen("dm", name, key === undefined ? "" : "&key=" + encodeURIComponent(key)); c.close(); return c.hello.you; };
  // before any guess the right key makes the DM
  let you = await asDm("Real DM", KEY);
  assert.equal(you.dm, true, "the right key works before any limit");
  assert.equal(you.dmKeyWait, undefined);
  // 300 wrong guesses, 30 at a time: none makes a DM; after the first 20 the address is held as a player without checking
  const guesses = ["", "correct", "correct horse battery ", "CORRECT HORSE BATTERY", "correct%20horse%20battery", "null", "undefined", "[object Object]"];
  let made = 0, held = 0, counted = 0;
  for (let n = 0; n < 300; n += 30) {
    const batch = await Promise.all(Array.from({ length: 30 }, (_, j) => {
      const g = guesses[(n + j) % guesses.length] + ((n + j) >= guesses.length ? String(n + j) : "");
      if (g) counted++; // no key at all is not a guess
      return s.screen("dm", "Guesser " + (n + j), "&key=" + encodeURIComponent(g));
    }));
    for (const c of batch) { if (c.hello.you.dm) made++; if (c.hello.you.dmKeyWait) held++; c.close(); }
  }
  assert.equal(made, 0, "no wrong passphrase made a DM");
  assert.equal(held, counted - LIMIT, "every guess after the first " + LIMIT + " is held without checking");
  // a guesser's actions are a player's
  const guesser = await s.screen("dm", "Guesser");
  assert.equal(guesser.hello.you.dm, false);
  const r = await fetch(s.base + "/api/action", { method: "POST", headers: { "x-connection": guesser.id }, body: JSON.stringify({ type: "campaignReset", role: "dm", who: "Guesser" }) });
  assert.equal(r.status, 403);
  guesser.close();
  // inside the window the right key is refused too, and the screen is told how long to wait
  you = await asDm("Real DM", KEY);
  assert.equal(you.dm, false, "the right key is refused inside the limit window");
  assert.ok(you.dmKeyWait > 0 && you.dmKeyWait <= WINDOW_MS / 1000, "wait " + you.dmKeyWait);
  await s.advanceClock(WINDOW_MS - 60e3);
  you = await asDm("Real DM", KEY);
  assert.equal(you.dm, false, "a minute before the window passes it is still refused");
  assert.ok(you.dmKeyWait > 0 && you.dmKeyWait <= 60, "under a minute left: " + you.dmKeyWait);
  // once the window has passed, the right key works again
  await s.advanceClock(2 * 60e3);
  you = await asDm("Real DM", KEY);
  assert.equal(you.dm, true, "the right key works after the window");
  assert.equal(you.dmKeyWait, undefined);
  baseline(t, "dm-passphrase-limit", { guesses: 300, counted, held, limit: LIMIT, windowMinutes: WINDOW_MS / 60e3 });
});
