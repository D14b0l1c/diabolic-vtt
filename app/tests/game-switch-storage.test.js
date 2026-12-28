// Run from repository root: node --test app/tests/game-switch-storage.test.js
// What a switch from game A to game B leaves behind when one of its last writes fails (useGame in server.js: A is saved, B is
// loaded, then games/active.json and B's game.json are written, then the screens are told). These tests record what the server
// does today. The ones named "today:" pin behaviour that is NOT the desired one (finding G1 in docs/system-acceptance-plan.md):
// a switch that is answered with an error should leave A running. A repair changes their assertions on purpose.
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
// that target is refused as Windows refuses a file another program has open (EPERM); every other call is the real one. It
// needs no file permissions, so it is the same for root and on Windows, and the old file stays there to be compared. Every
// rename made while the fault is on is written down, to show that only the one target was refused.
function renameFault(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "vtt-fault-")), at = path.join(dir, "target"), log = path.join(dir, "log"), preload = path.join(dir, "fault.js");
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  fs.writeFileSync(preload, `"use strict";
const fs = require("node:fs"), path = require("node:path"), real = fs.renameSync;
fs.renameSync = function (from, to, ...rest) {
  let target = ""; try { target = fs.readFileSync(${JSON.stringify(at)}, "utf8"); } catch {}
  if (!target) return real.call(fs, from, to, ...rest);
  const refused = path.resolve(String(to)) === target;
  fs.appendFileSync(${JSON.stringify(log)}, JSON.stringify({ to: path.resolve(String(to)), refused }) + "\\n");
  if (refused) throw Object.assign(new Error("EPERM: test fault, rename '" + to + "'"), { code: "EPERM", syscall: "rename" });
  return real.call(fs, from, to, ...rest);
};
`);
  return {
    // NODE_OPTIONS reads backslashes as escapes
    env: { NODE_OPTIONS: [process.env.NODE_OPTIONS, `--require "${preload.replace(/\\/g, "/")}"`].filter(Boolean).join(" ") },
    on(file) { fs.writeFileSync(log, ""); fs.writeFileSync(at, path.resolve(file)); },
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
  s.resume = g => f.post("/api/games/" + g.id + "/resume", undefined, { "x-game-key": Object.values(keys).join(",") });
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

// Desired: the resume fails and A is still the running game, on the disk and in memory, for every screen.
test("today: when games/active.json cannot be written the resume fails but B runs, A's screens act in B, and a restart goes back to A", { timeout: START_GAME_MS }, async t => {
  const s = await twoGames(t), before = read(s.active);
  assert.equal(JSON.parse(before).id, s.A.id);
  s.fault.on(s.active);
  const r = await s.resume(s.B);
  assert.equal(r.status, 500);
  assert.deepEqual((await r.json()).error, { code: "SERVER", message: "The server could not do that." });
  // one try and its 20 retries, and nothing else was refused
  assert.deepEqual(s.fault.refused(), Array(21).fill(path.resolve(s.active)));
  s.fault.off();
  assert.equal(read(s.active), before, "active.json is byte for byte as it was: it names A");
  assert.deepEqual(fs.readdirSync(path.dirname(s.active)).filter(n => n.endsWith(".tmp")), [], "no second file is left");
  assert.equal(await running(s.f), s.B.id, "not desired: the failed switch is in force in memory");

  // not desired: a screen of A is still connected, was told nothing, and what it does lands in B
  const late = await act(s.f, s.dm, { type: "chat", text: "said from A's screen" });
  assert.equal(late.status, 204, await late.clone().text());
  await until("the line is saved in B", () => kept(s.B).said.includes("said from A's screen"));
  // not desired: with the next change of the board A's player, who never gave B's code, is sent B's game
  assert.equal(s.player.last("state"), undefined, "nothing of B is sent by the failed switch itself");
  assert.equal((await act(s.f, s.dm, { type: "add", name: "Late Marker", kind: "monster", map: s.A.room, x: 0.2, y: 0.2, hpMax: 5, url: "" })).status, 204);
  const sent = await until("A's player is sent a state", () => s.player.last("state"));
  assert.deepEqual(sent.state.sheets.map(x => x.name), ["Hero B"]);
  for (const screen of [s.dm, s.player]) { assert.equal(screen.last("gameChanged"), undefined); assert.equal(screen.res.complete, false, "still connected"); }

  assert.equal(await s.restart(), s.A.id, "the restart follows active.json, so the table silently changes game again");
  assert.deepEqual(kept(s.A), own(s.A, "A"), "A lost nothing, but the line its DM said is not in it");
  const b = own(s.B, "B", "said from A's screen"); b.markers.push(["Late Marker", s.A.room]);
  assert.deepEqual(kept(s.B), b, "B lost nothing, but holds a line and a marker from A's table");
});

// Desired: with the fault gone the same request makes the whole switch.
test("today: a clean retry after that failure answers 200 but repairs nothing; only a switch from another game does", { timeout: START_GAME_MS }, async t => {
  const s = await twoGames(t), before = read(s.active);
  s.fault.on(s.active);
  assert.equal((await s.resume(s.B)).status, 500);
  s.fault.off();
  const again = await s.resume(s.B);
  assert.equal(again.status, 200, await again.clone().text());
  assert.equal(await running(s.f), s.B.id);
  // not desired: B already counts as running, so the retry only dates B's record
  assert.equal(read(s.active), before, "active.json still names A");
  const said = await act(s.f, s.dm, { type: "chat", text: "said after the retry" });
  assert.equal(said.status, 204, "A's screens are still taken as B's");
  await until("a message after the retry reaches A's screen", () => s.dm.messages.some(m => JSON.stringify(m).includes("said after the retry")));
  assert.equal(s.dm.last("gameChanged"), undefined);
  assert.equal(await s.restart(), s.A.id, "a restart leaves B again, although the retry was answered 200");

  // from A the switch is whole
  assert.equal((await s.resume(s.B)).status, 200);
  assert.equal(JSON.parse(read(s.active)).id, s.B.id);
  assert.equal(await s.restart(), s.B.id);
  assert.deepEqual(kept(s.A), own(s.A, "A"));
  assert.deepEqual(kept(s.B), own(s.B, "B", "said after the retry"));
});

// Desired: the date a game was last played is not worth a failed switch: B runs and the screens are told, or A still runs.
test("today: when only B's game.json cannot be written the resume fails, yet B runs and is remembered, and A's screens are never told", { timeout: START_GAME_MS }, async t => {
  const s = await twoGames(t), record = read(s.B.record);
  s.fault.on(s.B.record);
  const r = await s.resume(s.B);
  assert.equal(r.status, 500);
  assert.equal((await r.json()).error.code, "SERVER");
  assert.deepEqual(s.fault.refused(), Array(21).fill(path.resolve(s.B.record)));
  s.fault.off();
  assert.equal(read(s.B.record), record, "B's record is as it was");
  assert.equal(await running(s.f), s.B.id);
  assert.equal(JSON.parse(read(s.active)).id, s.B.id);
  assert.equal((await s.resume(s.B)).status, 200, "a clean retry dates the record");
  assert.notEqual(read(s.B.record), record);
  // not desired: also after the retry, A's screens act in B and were told nothing
  assert.equal((await act(s.f, s.dm, { type: "chat", text: "said from A's screen" })).status, 204);
  await until("the line is saved in B", () => kept(s.B).said.includes("said from A's screen"));
  assert.equal(s.dm.last("gameChanged"), undefined);
  assert.equal(await s.restart(), s.B.id);
  assert.deepEqual(kept(s.A), own(s.A, "A"));
  assert.deepEqual(kept(s.B), own(s.B, "B", "said from A's screen"));
});
