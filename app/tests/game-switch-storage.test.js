// Run from repository root: node --test app/tests/game-switch-storage.test.js
// What a switch from game A to game B leaves behind when one of its writes fails (useGame in server.js: A is saved, B is loaded,
// games/active.json is written, and then B's game.json is dated and the screens are told). A switch that is answered with an
// error leaves A running, on the disk and in memory, for every screen, and the same request made again makes the whole switch.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { apiFixture, until } = require("./api-test-kit.js");
const { START_GAME_MS } = require("./server-test-kit.js");

const read = file => fs.readFileSync(file, "utf8");
const running = async f => (await (await f.get("/api/games/running")).json()).id;

// The fault: a file loaded into the server process before server.js. While the switch file names a target, a rename onto exactly
// that target is refused as Windows refuses a file another program has open (EPERM); every other call is the real one. The
// target "new state" is the first state.json of a game that has none; with done, the rename is made and then reported as failed
// (with an error that is not tried again). It needs no file permissions, so it is the same for root and on Windows, and the old
// file stays there to be compared. Every rename made while the fault is on is written down, to show that only the one target
// was refused.
function renameFault(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "vtt-fault-")), at = path.join(dir, "target"), log = path.join(dir, "log"), preload = path.join(dir, "fault.js");
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  fs.writeFileSync(preload, `"use strict";
const fs = require("node:fs"), path = require("node:path"), real = fs.renameSync;
fs.renameSync = function (from, to, ...rest) {
  let fault = null; try { fault = JSON.parse(fs.readFileSync(${JSON.stringify(at)}, "utf8")); } catch {}
  if (!fault) return real.call(fs, from, to, ...rest);
  const file = path.resolve(String(to)), refused = fault.target === "new state" ? path.basename(file) === "state.json" && !fs.existsSync(file) : file === fault.target;
  fs.appendFileSync(${JSON.stringify(log)}, JSON.stringify({ to: file, refused }) + "\\n");
  if (refused && fault.done) real.call(fs, from, to, ...rest);
  if (refused) throw Object.assign(new Error("test fault, rename '" + to + "'"), { code: fault.done ? "EIO" : "EPERM", syscall: "rename" });
  return real.call(fs, from, to, ...rest);
};
`);
  return {
    // NODE_OPTIONS reads backslashes as escapes
    env: { NODE_OPTIONS: [process.env.NODE_OPTIONS, `--require "${preload.replace(/\\/g, "/")}"`].filter(Boolean).join(" ") },
    on(file, { done = false } = {}) { fs.writeFileSync(log, ""); fs.writeFileSync(at, JSON.stringify({ target: file === "new state" ? file : path.resolve(file), done })); },
    off() { fs.rmSync(at, { force: true }); },
    refused: () => read(log).split("\n").filter(Boolean).map(l => JSON.parse(l)).filter(l => l.refused).map(l => l.to),
  };
}

// Two games started from the dashboard, each with a hero, a marker in a room of its own and a chat line. A is running, with its
// DM and a player connected.
async function twoGames(t) {
  const fault = renameFault(t), f = await apiFixture(t, { env: fault.env, rooms: ["00 Start", "01 Hall"] });
  const [campaign] = await (await f.get("/api/library/campaigns")).json();
  const maps = (await (await f.get("/api/catalog")).json()).maps, url = name => maps.find(m => m.name === name).url;
  const games = {}, keys = {};
  for (const [label, room] of [["A", "00 Start"], ["B", "01 Hall"]]) {
    const r = await f.post("/api/games", { campaign: campaign.ref, name: "Table " + label }, { "x-game-key": Object.values(keys).join(",") });
    assert.equal(r.status, 201, await r.clone().text());
    const { game, dmKey } = await r.json(), dir = path.join(f.data, "games", game.id);
    keys[label] = dmKey;
    games[label] = { id: game.id, code: game.joinCode, dmKey, room: url(room), stateFile: path.join(dir, "state.json"), record: path.join(dir, "game.json") };
    const dm = await f.screen("dm", "DM " + label, "&gamekey=" + encodeURIComponent(dmKey));
    for (const a of [{ type: "sheet", sheet: { id: "hero-" + label.toLowerCase() + "0001", name: "Hero " + label, cls: "Fighter", level: 2, hp: 12, hpMax: 12, ac: 15 } },
      { type: "add", name: "Marker " + label, kind: "monster", map: url(room), x: 0.4, y: 0.6, hpMax: 9, url: "" }, { type: "chat", text: "said in " + label }])
      assert.ok((await act(f, dm, a)).status < 300, a.type);
  }
  const s = { f, fault, A: games.A, B: games.B, active: path.join(f.data, "games", "active.json") };
  s.post = (p, body) => f.post(p, body, { "x-game-key": Object.values(keys).join(",") });
  s.resume = g => s.post("/api/games/" + g.id + "/resume");
  s.start = () => s.post("/api/games", { campaign: campaign.ref, name: "Table C" });
  s.restart = async () => { await f.s.stop(); await f.s.start(); return running(f); };
  const back = await s.resume(s.A);
  assert.equal(back.status, 200, await back.clone().text());
  s.dm = await f.screen("dm", "DM A", "&gamekey=" + encodeURIComponent(s.A.dmKey));
  s.player = await f.screen("player", "Player A", "&code=" + s.A.code);
  assert.deepEqual(s.player.hello.state.sheets.map(x => x.name), ["Hero A"]);
  return s;
}
const act = (f, screen, a) => f.post("/api/action", a, { "content-type": "application/json", "x-connection": screen.id });
// a game's own data as it is on the disk (chat: only the lines these tests say)
function kept(g) {
  const s = JSON.parse(read(g.stateFile));
  return { heroes: s.sheets.map(x => x.name), markers: s.tokens.map(x => [x.name, x.map]), said: s.chat.filter(e => /^said /.test(e.text)).map(e => e.text) };
}
const own = (g, label, ...more) => ({ heroes: ["Hero " + label], markers: [["Marker " + label, g.room]], said: ["said in " + label, ...more] });

test("control: a switch whose writes succeed is remembered, tells the old screens, and both games keep their own data", { timeout: START_GAME_MS }, async t => {
  const s = await twoGames(t);
  const r = await s.resume(s.B);
  assert.equal(r.status, 200, await r.clone().text());
  assert.equal((await r.json()).game.id, s.B.id);
  assert.equal(await running(s.f), s.B.id);
  assert.equal(JSON.parse(read(s.active)).id, s.B.id);
  for (const screen of [s.dm, s.player]) assert.equal((await until("the old screen is told", () => screen.last("gameChanged"))).game.id, s.B.id);
  const late = await act(s.f, s.dm, { type: "chat", text: "said late" });
  assert.equal(late.status, 409);
  assert.equal((await late.json()).error.code, "STALE_CONNECTION");
  assert.equal(await s.restart(), s.B.id);
  assert.deepEqual(kept(s.A), own(s.A, "A"));
  assert.deepEqual(kept(s.B), own(s.B, "B"));
});

const REFUSED = { code: "SAVE_FAILED", message: "The other game could not be opened because the server could not write to its disk (EPERM), so the running game was not left." };
const folders = s => fs.readdirSync(path.join(s.f.data, "games")).sort();
// A runs for its screens as if nothing had been asked: they are connected and told nothing, what they do lands in A and is sent to
// A's screens, and it is on the disk after a restart. B is as it was.
async function stillA(s) {
  assert.equal(await running(s.f), s.A.id);
  assert.equal(JSON.parse(read(s.active)).id, s.A.id);
  for (const screen of [s.dm, s.player]) { assert.equal(screen.last("gameChanged"), undefined); assert.equal(screen.res.complete, false, "still connected"); }
  const said = await act(s.f, s.dm, { type: "chat", text: "said after the refusal" });
  assert.equal(said.status, 204, await said.clone().text());
  assert.equal((await act(s.f, s.dm, { type: "add", name: "Late Marker", kind: "npc", map: s.A.room, x: 0.2, y: 0.2, hpMax: 5, url: "", hidden: false })).status, 204);
  assert.deepEqual((await until("A's player is sent a state", () => s.player.last("state"))).state.sheets.map(x => x.name), ["Hero A"]);
  const a = own(s.A, "A", "said after the refusal"); a.markers.push(["Late Marker", s.A.room]);
  await until("the marker is saved in A", () => kept(s.A).markers.length > 1);
  assert.deepEqual(kept(s.A), a);
  assert.deepEqual(kept(s.B), own(s.B, "B"));
  return a;
}
// B runs, on the disk and in memory, and A's screens were told and sent away.
async function wholeSwitch(s) {
  assert.equal(await running(s.f), s.B.id);
  assert.equal(JSON.parse(read(s.active)).id, s.B.id);
  for (const screen of [s.dm, s.player]) assert.equal((await until("the old screen is told", () => screen.last("gameChanged"))).game.id, s.B.id);
  assert.equal((await act(s.f, s.dm, { type: "chat", text: "said late" })).status, 409);
}

test("when games/active.json cannot be written the switch is refused and A runs on, in memory, on the disk and for its screens", { timeout: START_GAME_MS }, async t => {
  const s = await twoGames(t), before = read(s.active), b = read(s.B.stateFile), key = s.dm.hello.you.contentKey;
  s.fault.on(s.active);
  const r = await s.resume(s.B);
  assert.equal(r.status, 507);
  assert.deepEqual((await r.json()).error, REFUSED);
  // one try and its 20 retries, and nothing else was refused
  assert.deepEqual(s.fault.refused(), Array(21).fill(path.resolve(s.active)));
  const joined = await s.post("/api/join", { code: s.B.code }); // the other way to open a saved game
  assert.equal(joined.status, 507);
  assert.deepEqual((await joined.json()).error, REFUSED);
  s.fault.off();
  assert.equal(read(s.active), before, "active.json is byte for byte as it was: it names A");
  assert.deepEqual(folders(s).filter(n => n.endsWith(".tmp")), [], "no second file is left");
  const a = await stillA(s);
  assert.equal(read(s.B.stateFile), b, "B is byte for byte as it was");
  assert.equal((await s.f.screen("dm", "DM A", "&gamekey=" + encodeURIComponent(s.A.dmKey))).hello.you.contentKey, key, "the key A's DM screen reads the campaign with still holds");
  assert.equal(await s.restart(), s.A.id);
  assert.deepEqual(kept(s.A), a);
});

test("a clean retry after that refusal makes the whole switch", { timeout: START_GAME_MS }, async t => {
  const s = await twoGames(t);
  s.fault.on(s.active);
  assert.equal((await s.resume(s.B)).status, 507);
  s.fault.off();
  const again = await s.resume(s.B);
  assert.equal(again.status, 200, await again.clone().text());
  await wholeSwitch(s);
  assert.equal(await s.restart(), s.B.id);
  assert.deepEqual(kept(s.A), own(s.A, "A"));
  assert.deepEqual(kept(s.B), own(s.B, "B"));
});

test("a write of games/active.json that reports a failure although the file names B now is a whole switch", { timeout: START_GAME_MS }, async t => {
  const s = await twoGames(t);
  s.fault.on(s.active, { done: true });
  const r = await s.resume(s.B);
  assert.equal(r.status, 200, await r.clone().text());
  assert.deepEqual(s.fault.refused(), [path.resolve(s.active)]);
  s.fault.off();
  await wholeSwitch(s);
  assert.equal(await s.restart(), s.B.id);
});

test("when only B's game.json cannot be written the switch is made and the screens are told; the last-played date is logged as not saved", { timeout: START_GAME_MS }, async t => {
  const s = await twoGames(t), record = read(s.B.record);
  s.fault.on(s.B.record);
  const r = await s.resume(s.B);
  assert.equal(r.status, 200, await r.clone().text());
  assert.deepEqual(s.fault.refused(), Array(21).fill(path.resolve(s.B.record)));
  assert.equal((await s.resume(s.B)).status, 200, "nor does the date fail resuming the game that runs");
  s.fault.off();
  assert.equal(read(s.B.record), record, "B's record is as it was");
  await wholeSwitch(s);
  assert.equal((await s.resume(s.B)).status, 200);
  assert.notEqual(read(s.B.record), record, "a later resume dates it");
  assert.equal(await s.restart(), s.B.id);
  assert.deepEqual(kept(s.A), own(s.A, "A"));
  assert.deepEqual(kept(s.B), own(s.B, "B"));
});

test("a game that cannot be bound or loaded leaves A running", { timeout: START_GAME_MS }, async t => {
  const s = await twoGames(t), uploads = path.join(path.dirname(s.B.stateFile), "uploads");
  fs.rmSync(uploads, { recursive: true }); fs.writeFileSync(uploads, "a file where the folder belongs");
  const r = await s.resume(s.B);
  assert.equal(r.status, 500);
  assert.equal((await r.json()).error.code, "SERVER");
  await stillA(s);
  fs.rmSync(uploads);
  assert.equal((await s.resume(s.B)).status, 200);
  await wholeSwitch(s);
});

test("a new game that cannot be started is not kept, A runs on, and starting again makes one game", { timeout: START_GAME_MS }, async t => {
  const s = await twoGames(t), before = folders(s);
  for (const target of [s.active, "new state"]) { // the pointer, and the new game's first save
    s.fault.on(target);
    const r = await s.start();
    assert.equal(r.status, 507);
    assert.deepEqual((await r.json()).error, { ...REFUSED, message: REFUSED.message + " The new game was not started." });
    assert.equal(s.fault.refused().length, 21);
    s.fault.off();
    assert.deepEqual(folders(s), before, "nothing is left of the new game");
    assert.equal((await s.f.get("/api/health")).status, 200, "the running game's last save went well");
  }
  await stillA(s);
  const r = await s.start();
  assert.equal(r.status, 201, await r.clone().text());
  const { game, dmKey } = await r.json();
  assert.ok(dmKey);
  assert.equal(await running(s.f), game.id);
  assert.deepEqual(folders(s), [...before, game.id].sort());
  assert.equal((await until("A's screen is told", () => s.player.last("gameChanged"))).game.id, game.id);
  assert.equal(await s.restart(), game.id);
});

test("when A itself cannot be saved it is not left, no new game is kept, and what was waiting is saved once the disk takes it", { timeout: START_GAME_MS }, async t => {
  const s = await twoGames(t), before = folders(s);
  s.fault.on(s.A.stateFile);
  assert.equal((await act(s.f, s.dm, { type: "chat", text: "said unsaved" })).status, 204);
  for (const go of [() => s.resume(s.B), s.start]) {
    const r = await go();
    assert.equal(r.status, 507);
    const { code, message } = (await r.json()).error;
    assert.equal(code, "SAVE_FAILED");
    assert.match(message, /^The running game could not be saved \(.+\), so it was not left\./);
  }
  assert.deepEqual(folders(s), before);
  assert.equal(await running(s.f), s.A.id);
  s.fault.off();
  await until("the waiting line is saved without another action", () => kept(s.A).said.includes("said unsaved"));
  assert.equal(s.dm.last("gameChanged"), undefined);
});

test("closing and deleting the open game: when the switch to the first game fails nothing is deleted and the game runs on", { timeout: START_GAME_MS }, async t => {
  const s = await twoGames(t), del = () => s.post("/api/games/" + s.A.id + "/delete", { close: true });
  s.player.res.destroy();
  await until("the player is gone", async () => (await (await s.f.get("/api/health")).json()).clients === 1);
  s.fault.on(s.active);
  const r = await del();
  assert.equal(r.status, 507, await r.clone().text());
  assert.deepEqual((await r.json()).error, { ...REFUSED, message: REFUSED.message + " Nothing was deleted." });
  s.fault.off();
  assert.equal(await running(s.f), s.A.id);
  assert.equal((await act(s.f, s.dm, { type: "chat", text: "said after the refusal" })).status, 204);
  await until("the line is saved in A", () => kept(s.A).said.includes("said after the refusal"));
  assert.equal((await del()).status, 200);
  assert.equal(await running(s.f), "main");
  assert.equal(fs.existsSync(path.dirname(s.A.stateFile)), false);
});

test("a hero waits for B and B cannot be saved right after the switch: A's screens are still told and sent away, and the hero is in B once the disk writes again", { timeout: START_GAME_MS }, async t => {
  const s = await twoGames(t);
  const heroes = path.join(s.f.data, "saved-heroes");
  await until("A's hero is a saved hero", () => fs.existsSync(heroes) && fs.readdirSync(heroes).some(n => n.endsWith(".json") && read(path.join(heroes, n)).includes("hero-a0001")));
  const later = await s.f.post("/api/saved-heroes/hero-a0001/add", { game: s.B.id, player: "Player A" }, { "content-type": "application/json", "x-connection": s.dm.id });
  assert.equal(later.status, 200, await later.clone().text());
  assert.equal((await later.json()).state, "later");
  s.fault.on(s.B.stateFile);
  const r = await s.resume(s.B);
  assert.equal(r.status, 200, await r.clone().text());
  await wholeSwitch(s); // without the repair the answer is an error, A's screens stay, and what they do lands in B
  assert.deepEqual(kept(s.B), own(s.B, "B"), "B's file is as it was while the disk refuses");
  s.fault.off();
  await until("the hero that waited is saved in B", () => kept(s.B).heroes.includes("Hero A"));
  assert.deepEqual(kept(s.B).said, ["said in B"]);
  assert.deepEqual(kept(s.A), own(s.A, "A"));
  assert.equal(await s.restart(), s.B.id);
  assert.deepEqual(kept(s.B).heroes, ["Hero B", "Hero A"]);
});
