// Run from repository root: node --test app/tests/lair-counterplay.test.js
// The DM's lair counterplay checklist (engine/lair-counterplay.js, client/counterplay-panel.js): steps from the campaign's
// content/counterplay.json, kept per lair visit, a step after others, a step for one round only, more than one way to
// complete it, and the campaign's own definitions when the campaign has them.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const C = require("../engine/lair-counterplay.js");
const Panel = require("../client/counterplay-panel.js");
const { apiFixture } = require("./api-test-kit.js");
const { fetchTimed, START_GAME_MS } = require("./server-test-kit.js");

const RAW = { version: 1, lairs: {
  "14 Stew Cave": { title: "Sour Stew", noun: "jars added", counted: ["a", "b", "c"], complete: [["a", "b", "c", "tip"]], done: "The Troll saves or takes acid.",
    steps: [{ id: "a", label: "Jar A" }, { id: "b", label: "Jar B" }, { id: "c", label: "Jar C" }, { id: "tip", label: "Pot tipped", after: ["a", "b", "c"] }] },
  "13 Larder": { title: "The Empty Feast", noun: "tins used", complete: [], steps: [{ id: "t1", label: "Tin 1" }, { id: "t2", label: "Tin 2" }, { id: "fed", label: "A Ghoul distracted", round: true }] },
  "19 Dolls": { title: "Cut the Strings", noun: "threads severed", complete: [["x", "y"], ["box"]], counted: ["x", "y"], steps: [{ id: "x", label: "X" }, { id: "y", label: "Y" }, { id: "box", label: "Music box" }] },
  "bad one": { title: "Broken", steps: [{ id: "q", label: "Q", after: ["nowhere"] }] },
  "dup": { steps: [{ id: "q", label: "Q" }, { id: "q", label: "Q again" }] } } };
const D = C.definitions(RAW);

test("the campaign's definitions: a lair that does not hold together is left out", () => {
  assert.deepEqual(Object.keys(D).sort(), ["13 Larder", "14 Stew Cave", "19 Dolls"]);
  assert.deepEqual(C.definitions(null), {});
  assert.deepEqual(C.definitions({ version: 2, lairs: RAW.lairs }), {});
  assert.deepEqual(D["13 Larder"].counted, ["t1", "t2"], "without counted: every step that is not a round step");
});

test("steps in order, kept for the visit, then a new visit starts fresh", () => {
  const def = D["14 Stew Cave"], ctx = { visit: 1 };
  let st = C.set(def, undefined, "a", true, ctx);
  assert.throws(() => C.set(def, st, "tip", true, ctx), /Jar B, Jar C first/);
  let v = C.view(def, st, ctx);
  assert.deepEqual([v.count, v.of, v.complete], [1, 3, false]);
  assert.equal(v.steps.find(s => s.id === "tip").locked, true);
  st = C.set(def, st, "b", true, ctx); st = C.set(def, st, "c", true, ctx);
  assert.equal(C.view(def, st, ctx).complete, false, "the pot is still to be tipped");
  st = C.set(def, st, "tip", true, ctx);
  v = C.view(def, st, ctx);
  assert.deepEqual([v.count, v.complete, v.done], [3, true, "The Troll saves or takes acid."]);
  st = C.set(def, st, "b", false, ctx);
  assert.equal(C.view(def, st, ctx).complete, false, "the DM can take a tick back");
  assert.deepEqual(C.view(def, st, { visit: 2 }).count, 0, "a repeat visit starts fresh");
  assert.throws(() => C.set(def, st, "nope", true, ctx), /not in this lair/);
});

test("a round step holds for its round only; more than one way to complete", () => {
  const larder = D["13 Larder"];
  assert.throws(() => C.set(larder, undefined, "fed", true, { visit: 1 }), /start the fight/);
  const st = C.set(larder, undefined, "fed", true, { visit: 1, round: 3 });
  assert.equal(C.view(larder, st, { visit: 1, round: 3 }).steps.find(s => s.id === "fed").done, true);
  assert.equal(C.view(larder, st, { visit: 1, round: 4 }).steps.find(s => s.id === "fed").done, false, "next round another Ghoul may be distracted");
  assert.equal(C.view(larder, C.set(larder, st, "t1", true, { visit: 1 }), { visit: 1 }).complete, false, "tins are counted, never complete");
  const dolls = D["19 Dolls"];
  assert.equal(C.view(dolls, C.set(dolls, undefined, "box", true, { visit: 1 }), { visit: 1 }).complete, true, "the music box instead of the threads");
});

test("the DM's box: tick boxes, the count, locked steps, the effect once complete; text never as HTML", () => {
  const def = C.definitions({ version: 1, lairs: { r: { title: "<b>T</b>", noun: "done", done: "<img src=x>", complete: [["a"]], steps: [{ id: "a", label: "A <i>" }, { id: "b", label: "B", after: ["a"] }] } } }).r;
  let h = Panel.html(C.view(def, undefined, { visit: 0 }));
  assert.match(h, /0 of 1 done/);
  assert.match(h, /data-cp="b"\s+disabled/);
  assert.ok(!h.includes("<b>T</b>") && !h.includes("<i>"));
  assert.ok(!h.includes("Complete."));
  h = Panel.html(C.view(def, { visit: 0, steps: { a: true } }, { visit: 0 }));
  assert.match(h, /✔ Complete\. &lt;img src=x&gt;/);
  assert.equal(Panel.html(undefined), "");
});

test("the campaign's own counterplay.json, when it has one: every lair is a room of the campaign and holds together", { skip: !fs.existsSync(path.join(__dirname, "..", "..", "campaigns", "halloween-haunted-mansion", "content", "counterplay.json")) }, () => {
  const dir = path.join(__dirname, "..", "..", "campaigns", "halloween-haunted-mansion");
  const raw = JSON.parse(fs.readFileSync(path.join(dir, "content", "counterplay.json"), "utf8")), defs = C.definitions(raw);
  assert.deepEqual(Object.keys(defs).sort(), Object.keys(raw.lairs).sort(), "no lair is left out");
  for (const room of Object.keys(defs)) assert.ok(fs.existsSync(path.join(dir, "Lairs", room + ".md")), room);
});

test("each game shows the counterplay of its own campaign, also when another game's file was written at the same moment", { timeout: START_GAME_MS + 60000 }, async t => {
  const plan = title => JSON.stringify({ version: 1, lairs: { "00 Start": { title, noun: "jars added", complete: [], steps: [{ id: "a", label: "Jar A" }] } } });
  const when = new Date("2026-12-01T10:00:00Z"), write = (file, title) => { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, plan(title)); fs.utimesSync(file, when, when); };
  const f = await apiFixture(t, { setup: content => write(path.join(content, "content", "counterplay.json"), "The first game's plan") });
  const titles = screen => Object.values(screen.hello.state.counterplay).map(c => c.title);
  const first = await f.screen("dm", "Test DM");
  assert.deepEqual(titles(first), ["The first game's plan"]);
  const [campaign] = await (await f.get("/api/library/campaigns")).json();
  const started = await fetchTimed(f.base + "/api/games", { method: "POST", headers: { "x-connection": first.id }, timeoutMs: START_GAME_MS, body: JSON.stringify({ campaign: campaign.ref, name: "Second night", mode: "play" }) });
  assert.equal(started.status, 201, await started.clone().text());
  const { game, dmKey } = await started.json(), keys = { "x-game-key": dmKey };
  assert.equal((await f.post("/api/games/main/resume", undefined, keys)).status, 200);
  assert.deepEqual(titles(await f.screen("dm", "Test DM")), ["The first game's plan"]);
  // the second game's own copy of the campaign gets another plan, with the very same file time
  write(path.join(f.data, "games", game.id, "campaign", "content", "counterplay.json"), "The second game's plan");
  assert.equal((await f.post("/api/games/" + game.id + "/resume", undefined, keys)).status, 200);
  assert.deepEqual(titles(await f.screen("dm", "Test DM", "&gamekey=" + encodeURIComponent(dmKey))), ["The second game's plan"]);
});
