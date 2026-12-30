// Run from repository root: node --test app/tests/storage/play.test.js
// Every change one after another, each one commit, and nobody told before it is made (storage/turns.js, outbox.js, play.js), without the
// server: a table with one number on it stands for the game. What goes wrong at a commit goes wrong in the real worker (faulty-worker.js).
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");
const { folder, raw } = require("./storage-kit.js");
const { small, installation, PNG, idOf } = require("./saved-games-kit.js");
const { importFiles } = require("../../storage/compat/import.js");
const Generations = require("../../storage/sqlite/generations.js");
const Play = require("../../storage/play.js");
const Turns = require("../../storage/turns.js");
const { readLive } = require("../../storage/sqlite/game-rows.js");
const Outbox = require("../../storage/outbox.js");

const FAULTY = path.join(__dirname, "faulty-worker.js"), quiet = t => t.mock.method(console, "error", () => {});
const sha = v => "sha256:" + crypto.createHash("sha256").update(JSON.stringify(v)).digest("hex");
const pause = ms => new Promise(r => setTimeout(r, ms));

class Answer { // what the program uses of an HTTP answer
  sent = []; destroyed = false; begun = false;
  get headersSent() { return this.begun; }
  writeHead(status, headers = {}) { this.begun = true; this.status = status; this.sent.push("head " + status + " " + (headers["X-Again"] ? "again" : "")); return this; }
  write(text) { this.sent.push(text); return true; }
  end(text) { if (text) this.sent.push(text); this.over = true; return this; }
  destroy() { this.destroyed = true; }
  get text() { return this.sent.filter(s => !s.startsWith("head")).join("|"); }
}

async function made(t, fill = small) {
  const root = folder(t), source = path.join(root, "source"), dir = path.join(root, "data");
  fs.mkdirSync(source); fill(source);
  const game = path.join(source, "state.json"); fs.writeFileSync(game, JSON.stringify(JSON.parse(fs.readFileSync(game, "utf8")))); // as the table below writes it, so that a start changes nothing
  await importFiles(source, dir, { activate: true });
  return dir;
}
// The game with one number. fault: at the first commit of a turn
async function table(t, dir, { fault } = {}) {
  await (await Play.open(dir)).close(); // the first start puts the files in their places, with commits of its own
  if (fault) process.env.STORAGE_FAULT = fault;
  let play; try { play = await Play.open(dir, fault ? { workerFile: FAULTY } : {}); } finally { delete process.env.STORAGE_FAULT; }
  t.after(() => play.close());
  const f = { play, screens: [], state: null, undone: 0 }, load = () => { f.state = JSON.parse(play.textNow("main")); };
  load();
  await play.start({ running: () => "main", mark: () => null, write: () => play.states.save("main", JSON.stringify(f.state)), undo: (m, { tell }) => { f.undone++; load(); if (tell) f.tell(); } });
  f.tell = () => { for (const s of f.screens) s.write("n=" + (f.state.n ?? 0)); };
  f.screen = async () => { const s = new Answer(); await play.turn({ res: s, work: () => { s.writeHead(200, { "Content-Type": "text/event-stream" }); f.screens.push(s); s.write("n=" + (f.state.n ?? 0)); } }); return s; };
  // adds by, and answers the new number. named: { id, by, epoch, revision, digest }
  f.add = async (by, { named, status = 200, then } = {}) => {
    const res = new Answer(), r = await play.turn({
      res, work() { f.state.n = (f.state.n ?? 0) + by; f.tell(); play.changed(); then?.(); res.writeHead(status); res.end("n is " + f.state.n); },
      refuse(e) { res.writeHead(503); res.end(e.code); },
      ...(named && { command: () => ({ principal: "player:One", epoch: play.at().epoch, seen: play.at().rev, digest: sha(by), ...named }), repeat(result) { const a = JSON.parse(result); res.writeHead(a.status, { "X-Again": "1" }); res.end(a.body); } })
    });
    return { ...r, res, text: res.text, code: r.error?.code };
  };
  f.saved = () => raw(Generations.databaseFile(dir, Generations.inspect(dir).generation), db => ({ n: JSON.parse(readLive(db, "main").text).n ?? 0, rev: db.prepare("SELECT rev FROM games WHERE game_id = 'main'").get().rev }));
  return f;
}

test("the answer and what the screens are shown are sent when the change is committed, not before", async t => {
  const f = await table(t, await made(t), { fault: "slow" }), s = await f.screen();
  assert.equal(s.text, "n=0");
  const adding = f.add(2), res = new Answer();
  const other = f.play.turn({ res, work: () => { res.writeHead(200); res.end("I see " + f.state.n); } });
  await pause(60);
  assert.deepEqual([s.text, res.text, f.saved().n], ["n=0", "", 0], "nobody has heard of it, and the next request waits");
  const a = await adding; await other;
  assert.deepEqual([a.ok, a.text, s.text, res.text, f.saved()], [true, "n is 2", "n=0|n=2", "I see 2", { n: 2, rev: 1 }]);
});

// what the database is when the worker is lost or the disk refuses at the first change of a turn
const MATRIX = [
  { fault: "exit-before-commit", made: false }, { fault: "exit-after-commit", made: true }, { fault: "flush-refused", made: true }, { fault: "no-room", made: false },
  { fault: "exit-at:INSERT INTO receipts", made: false }, { fault: "exit-at:UPDATE games SET rev", made: false }
];
for (const { fault, made: committed } of MATRIX) test("a commit that goes wrong is made once or not at all, and the same command again does not do it twice: " + fault, async t => {
  quiet(t);
  const f = await table(t, await made(t), { fault }), s = await f.screen(), named = { id: "command-0001" };
  const a = await f.add(3, { named });
  // the receipt says which of the two it was, and the sender is told that
  assert.deepEqual([a.ok, a.text, f.state.n ?? 0, f.saved()], committed ? [true, "n is 3", 3, { n: 3, rev: 1 }] : [false, "SAVE_FAILED", 0, { n: 0, rev: 0 }]);
  assert.equal(s.text, committed ? "n=0|n=3" : "n=0|n=0", "the screens are shown what is saved and nothing else");
  const again = await f.add(3, { named });
  assert.deepEqual([again.ok, again.text, f.state.n, f.saved()], [true, "n is 3", 3, { n: 3, rev: 1 }]);
  assert.equal(again.res.sent[0], committed ? "head 200 again" : "head 200 ");
  assert.equal((await f.add(1)).text, "n is 4");
  assert.deepEqual([f.play.health().state, f.saved()], ["open", { n: 4, rev: 2 }]);
});

test("a command: once under its id, never with other contents, only in its game and, if it says so, at its revision; also after a restart", async t => {
  const dir = await made(t), f = await table(t, dir), s = await f.screen();
  assert.equal((await f.add(1, { named: { id: "command-a", revision: 0 } })).text, "n is 1");
  assert.equal((await f.add(1, { named: { id: "command-a" } })).res.sent[0], "head 200 again");
  assert.equal((await f.add(5, { named: { id: "command-a" } })).code, "REQUEST_REUSED");
  assert.equal((await f.add(5, { named: { id: "command-a", principal: "player:Two" } })).text, "n is 6", "another player's ids are its own");
  assert.equal((await f.add(1, { named: { id: "command-b", revision: 1 } })).code, "STALE_REVISION");
  assert.equal((await f.add(1, { named: { id: "command-b", epoch: 2 } })).code, "GAME_CHANGED");
  assert.deepEqual([f.state.n, f.saved(), s.text], [6, { n: 6, rev: 2 }, "n=0|n=1|n=6"]);
  await f.play.close();
  const g = await table(t, dir);
  assert.equal(g.state.n, 6);
  assert.equal((await g.add(1, { named: { id: "command-a" } })).text, "n is 1", "what it was answered then");
  assert.deepEqual(g.saved(), { n: 6, rev: 2 });
});

test("what was answered to a passing command is kept for a day, to any other for the game's life; one that may have been thrown away is refused, never done", async t => {
  const dir = await made(t), open_ = async () => { const f = await table(t, dir); return f; }, file = Generations.databaseFile(dir, Generations.inspect(dir).generation);
  const older = hours => raw(file, db => { const rule = db.prepare("SELECT sql FROM sqlite_schema WHERE name = 'receipts_update'").get().sql; db.exec("DROP TRIGGER receipts_update"); db.prepare("UPDATE receipts SET created_at = ? WHERE principal LIKE 'player:%'").run(new Date(Date.now() - hours * 3600000).toISOString()); db.exec(rule); });
  const list = () => raw(file, db => db.prepare("SELECT command_id AS id, committed_rev AS rev FROM receipts ORDER BY committed_rev").all().map(r => r.id.replace(/^commit-.*/, "own") + " " + r.rev));
  let f = await open_();
  await f.add(1, { named: { id: "a-step-1", passing: true } }); await f.add(10, { named: { id: "a-reward-1" } }); await f.add(1, { named: { id: "a-step-2", passing: true } });
  await f.play.close(); older(23); f = await open_();
  await f.add(1); // a commit looks for what is too old
  assert.equal((await f.add(1, { named: { id: "a-step-1", seen: 0, passing: true } })).res.sent[0], "head 200 again", "a day is not over");
  await f.play.close(); older(25); f = await open_();
  await f.add(1);
  assert.deepEqual([f.state.n, list()], [14, ["a-reward-1 2", "system:forgotten 3", "own 5"]]);
  for (const [id, seen] of [["a-step-1", 0], ["a-step-2", 2], ["a-new-one", 2]]) assert.equal((await f.add(1, { named: { id, seen, passing: true } })).code, "COMMAND_EXPIRED", id);
  assert.equal((await f.add(10, { named: { id: "a-reward-1", seen: 0 } })).text, "n is 11", "a reward is answered again as long as the game lives");
  assert.equal((await f.add(10, { named: { id: "a-reward-2", seen: 0 } })).text, "n is 24", "and one that has no receipt was never given");
  assert.equal((await f.add(1, { named: { id: "a-step-3", seen: 3, passing: true } })).text, "n is 25", "named after all that was thrown away");
  await f.play.close(); older(25); f = await open_(); await f.add(1);
  assert.deepEqual([f.state.n, list()], [26, ["a-reward-1 2", "a-reward-2 6", "system:forgotten 7", "own 8"]]);
  assert.equal((await f.add(1, { named: { id: "a-step-3", seen: 3, passing: true } })).code, "COMMAND_EXPIRED");
});

test("two changes at once are made one after the other, and the same command sent twice at once is done once", async t => {
  const f = await table(t, await made(t)), s = await f.screen();
  const all = await Promise.all([...Array.from({ length: 20 }, () => f.add(1)), f.add(100, { named: { id: "command-c" } }), f.add(100, { named: { id: "command-c" } })]);
  assert.deepEqual(all.map(a => a.text), [...Array.from({ length: 20 }, (_, i) => "n is " + (i + 1)), "n is 120", "n is 120"]);
  assert.deepEqual([f.saved(), s.sent.length], [{ n: 120, rev: 21 }, 23]);
});

test("a refused change, and one that fails halfway, leave nothing in memory, in the database or on a screen", async t => {
  quiet(t);
  const f = await table(t, await made(t)), s = await f.screen(), gone = [];
  const files = () => { f.play.ifDropped(() => gone.push("dropped")); f.play.afterwards(() => gone.push("after")); f.play.setups.save("main", "/content/x.png", "{}"); };
  const no = await f.add(4, { status: 400, then: files });
  assert.deepEqual([no.text, f.state.n ?? 0, s.text], ["n is 4", 0, "n=0"], "the refusal itself is sent");
  const bad = await f.add(4, { then: () => { files(); throw new Error("a mistake in the program"); } });
  assert.deepEqual([bad.code, bad.text, f.state.n ?? 0, s.text, gone], ["SAVE_FAILED", "SAVE_FAILED", 0, "n=0", ["dropped", "dropped"]]);
  assert.notEqual(f.play.setups.load("main", "/content/x.png"), "{}");
  await f.add(1, { then: files });
  assert.deepEqual([gone.at(-1), f.play.setups.load("main", "/content/x.png"), f.saved()], ["after", "{}", { n: 1, rev: 1 }]);
});

test("a game changed by something else is not written over: the change is refused and the saved game is read again", async t => {
  quiet(t);
  const dir = await made(t), f = await table(t, dir);
  raw(Generations.databaseFile(dir, Generations.inspect(dir).generation), db => { db.exec("UPDATE games SET rev = 7 WHERE game_id = 'main'"); db.exec("UPDATE snapshots SET payload = json_set(payload, '$.n', 70) WHERE game_id = 'main'"); });
  assert.equal((await f.add(1)).code, "SAVE_FAILED");
  assert.deepEqual([f.state.n, f.saved()], [70, { n: 70, rev: 7 }]);
  assert.equal((await f.add(1)).text, "n is 71");
});

// A database that answers as it is told, for what cannot be made to happen with a real one.
function acted(t, { commit, find, lateMs = 100 }) {
  const log = [], res = () => new Answer(), outbox = Outbox.create();
  const turns = Turns.create({ outbox, log: () => {}, againMs: 5, lateMs, waiting: 3, hooks: { mark: () => null, gather: ({ receipt }) => ({ receipt }), commit, find, settle: () => log.push("settled"), undo: (m, { tell }) => log.push("undone" + (tell ? " and told" : "")), reload: async () => {}, look: async () => ({ receipt: null, forgotten: 0 }), now: () => ({ epoch: 1, rev: 0 }) } });
  const go = name => { const r = res(); return turns.run({ res: r, work: () => { log.push(name); turns.changed(); r.writeHead(200); r.end(name); }, refuse: e => { r.writeHead(503); r.end(e.code); } }).then(() => r.text); };
  return { turns, log, go };
}
test("a screen that has gone is taken off the table also after a pause and behind a full line; only a stop leaves it", async t => {
  let asked = 0; const waits = [];
  const f = acted(t, { commit: () => (asked ? new Promise(r => waits.push(() => r({ games: [] }))) : uncertain()), find: async () => { if (++asked < 3) throw new Error("the disk is away"); return null; } });
  const gone = name => f.turns.run({ must: true, work: () => f.log.push(name + " gone") });
  const one = f.go("one"), before = gone("a"); await one;
  const during = gone("b");
  assert.equal(f.turns.health().state, "paused");
  assert.deepEqual([(await before).ok, (await during).ok], [true, true]);
  const busy = [f.go("two"), f.go("three"), f.go("four"), f.go("five")], behind = gone("c");
  assert.equal(await f.go("six"), "TOO_BUSY");
  while (!f.log.includes("c gone")) { waits.shift()?.(); await pause(1); }
  assert.deepEqual([await Promise.all(busy), (await behind).ok, f.log.filter(x => / gone/.test(x))], [["two", "three", "four", "five"], true, ["a gone", "b gone", "c gone"]]);
  await f.turns.close();
  assert.equal((await gone("d")).ok, false);
});

test("a timer has its turn also at a table that is never idle, once, and not before it was passed over for a while", async t => {
  const f = acted(t, { find: async () => null, commit: () => pause(3).then(() => ({ games: [] })) });
  let on = true, ticks = 0; const began = Date.now(), at = [], tick = () => { ticks++; at.push(Date.now() - began); };
  const busy = Array.from({ length: 3 }, async () => { while (on) await f.go("x"); });
  const timer = setInterval(() => f.turns.runNow(tick), 5);
  await pause(400);
  on = false; clearInterval(timer); await Promise.all(busy);
  assert.ok(ticks >= 2 && ticks <= 5 && at[0] >= 90, JSON.stringify(at));
});

const uncertain = () => Promise.reject(Object.assign(new Error("?"), { code: "COMMIT_UNCERTAIN", outcome: "uncertain" }));

for (const [what, answer, after] of [["it was made", { games: [] }, ["one", "settled", "undone and told"]], ["it was not", null, ["one", "undone and told"]]])
  test("while nobody can say whether a commit was made the game is paused, and goes on without doing it again: " + what, async t => {
    let asked = 0, commits = 0;
    const f = acted(t, { commit: () => (++commits === 1 ? uncertain() : Promise.resolve({ games: [] })), find: async () => { if (++asked < 4) throw new Error("the disk is away"); return answer; } });
    const one = f.go("one"), two = f.go("two");
    assert.deepEqual([await one, await two, f.turns.health().state], ["SAVE_UNCERTAIN", "GAME_PAUSED", "paused"]);
    assert.equal(await f.go("three"), "GAME_PAUSED");
    while (f.turns.health().state === "paused") await pause(5);
    assert.deepEqual([f.log, commits], [after, 1]);
    assert.equal(await f.go("four"), "four");
    assert.deepEqual([commits, asked, f.turns.health().state], [2, 4, "open"]);
  });

test("a busy database is asked once more with the same plan; too many requests, and those at a stop, are refused; a timer never waits", async t => {
  const plans = []; let open;
  const f = acted(t, { find: async () => null, commit: plan => { plans.push(plan); return plans.length === 1 ? Promise.reject(Object.assign(new Error("busy"), { code: "DATABASE_BUSY", outcome: "not-applied" })) : new Promise(r => { open = () => r({ games: [] }); }); } });
  const first = f.go("one"); await pause(5);
  assert.equal(plans.length, 2); assert.equal(plans[0], plans[1]);
  const waiting = [f.go("two"), f.go("three"), f.go("four")];
  assert.equal(await f.go("five"), "TOO_BUSY");
  assert.equal(f.turns.runNow(() => f.log.push("a timer")), null);
  const closing = f.turns.close();
  assert.deepEqual(await Promise.all(waiting), ["STOPPING", "STOPPING", "STOPPING"]);
  open(); assert.equal(await first, "one"); await closing;
  assert.equal(await f.go("six"), "STOPPING");
  assert.deepEqual(f.log, ["one", "settled"]);
});

test("an answer that is still being sent goes on beside the next turn, and one whose reader left harms nobody", async t => {
  const f = await table(t, await made(t), { fault: "slow" }), s = await f.screen(), picture = new Answer(), lost = await f.screen();
  await f.play.turn({ res: picture, still: true, work: () => { picture.writeHead(200); picture.write("half"); } });
  const adding = f.add(1); await pause(30);
  picture.write("the rest"); picture.end();
  assert.deepEqual([picture.text, s.text], ["half|the rest", "n=0"]);
  lost.destroyed = true; lost.write = () => { throw new Error("gone"); };
  await adding;
  assert.equal(s.text, "n=0|n=1");
});

test("the first start puts every kept file in its place once; a stopped one goes on, and a changed or foreign one is refused", async t => {
  const dir = await made(t, installation), at = (...p) => path.join(dir, ...p);
  fs.writeFileSync(at("stranger.txt"), "x");
  await assert.rejects(Play.open(dir), { code: "PRIOR_DATA" });
  fs.unlinkSync(at("stranger.txt"));
  const real = fs.renameSync; let n = 0;
  t.mock.method(fs, "renameSync", (a, b) => { if (String(a).endsWith(".placing.tmp") && ++n === 5) throw new Error("stopped"); return real(a, b); });
  await assert.rejects(Play.open(dir), /stopped/);
  t.mock.restoreAll();
  const play = await Play.open(dir);
  assert.ok(play.placed > 20);
  assert.deepEqual([fs.readFileSync(at("map-uploads", "0123-My cave.png")).equals(PNG), fs.statSync(at("uploads", "empty.png")).size, fs.existsSync(at("state.json")), fs.existsSync(at("games", idOf(1), "campaign", "Lairs", "00 Hall.md"))], [true, 0, false, true]);
  if (process.platform !== "win32") assert.equal(fs.statSync(at("auth.json")).mode & 0o777, 0o600);
  await play.close();
  fs.unlinkSync(at("uploads", "empty.png"));
  const again = await Play.open(dir); t.after(() => again.close());
  assert.deepEqual([again.placed, fs.existsSync(at("uploads", "empty.png"))], [0, false], "what the game removed since stays removed");
});

test("only a whole, verified import is played from", async t => {
  const dir = folder(t);
  await assert.rejects(Play.open(dir));
  await Generations.initialise(dir);
  await assert.rejects(Play.open(dir), { code: "NOT_IMPORTED" });
  const other = await made(t), file = Generations.databaseFile(other, Generations.inspect(other).generation);
  const columns = raw(file, db => db.prepare("SELECT name FROM sqlite_schema WHERE type = 'table' AND name LIKE 'import%'").all().map(r => r.name));
  assert.ok(columns.includes("import_runs"));
  raw(file, db => db.exec("UPDATE import_runs SET state = 'running', finished_at = NULL"));
  await assert.rejects(Play.open(other), { code: "IMPORT_BLOCKED" });
});
