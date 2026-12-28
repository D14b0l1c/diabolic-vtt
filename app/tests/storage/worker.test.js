// Run from repository root: node --test app/tests/storage/worker.test.js
// The worker that owns the database: its settings, named requests only, the queue, health, a crash before and after a commit,
// and a disk that refuses a write.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const sqlite = require("node:sqlite");
const Connection = require("../../storage/sqlite/connection.js");
const Contract = require("../../storage/contract.js");
const { HANDLERS } = require("../../storage/sqlite/operations.js");
const { folder, installed, opened, raw, child, refusal } = require("./storage-kit.js");

const job = id => ["job.start", { id, job: "test" }];
const jobs = file => raw(file, db => db.prepare("SELECT job_id FROM storage_jobs ORDER BY job_id").all().map(r => r.job_id));

test("a connection has every safe setting, read back, and one that does not is refused", t => {
  const db = Connection.openDatabase(sqlite, path.join(folder(t), "x.sqlite"), { create: true });
  t.after(() => db.close());
  Connection.configure(db);
  assert.deepEqual(["journal_mode", "foreign_keys", "synchronous", "busy_timeout", "wal_autocheckpoint"].map(p => Connection.pragma(db, p)), ["wal", 1, 2, 2500, 1000]);
  assert.throws(() => db.prepare("SELECT load_extension('x')").get(), /not authorized/);
  const memory = new sqlite.DatabaseSync(":memory:", { allowExtension: true }); // cannot keep a write-ahead log, and may load extensions
  t.after(() => memory.close());
  assert.throws(() => Connection.configure(memory), e => refusal("CONNECTION_UNSAFE")(e) && /journal_mode, extension loading/.test(e.detail));
});

test("requests are named and checked: no SQL, no unknown values", async t => {
  const { dir } = await installed(t), s = await opened(t, dir);
  assert.deepEqual(Object.keys(HANDLERS).sort(), Object.keys(Contract.OPERATIONS).sort());
  for (const op of ["SELECT 1", "exec", "constructor", "__proto__", "", null, undefined]) await assert.rejects(s.call(op), refusal("UNKNOWN_OPERATION"), String(op));
  for (const args of [null, [], "x", {}, { id: "a" }, { id: "a", job: "DROP TABLE" }, { id: "../a", job: "x" }, { id: 1, job: "x" }, { id: "a", job: "x", sql: "SELECT 1" }, { id: "a".repeat(81), job: "x" }])
    await assert.rejects(s.call("job.start", args), refusal("INVALID_ARGUMENT"), JSON.stringify(args));
  await assert.rejects(s.call("job.list", { limit: 1000 }), refusal("INVALID_ARGUMENT"));
  assert.deepEqual(await s.call("job.list"), []);
});

test("changes are saved, a refused one changes nothing, and health tells how it is", async t => {
  const { dir, file, generation } = await installed(t), s = await opened(t, dir);
  assert.equal(s.health().lastCommitAt, null);
  await s.call(...job("a"));
  await assert.rejects(s.call(...job("a")), refusal("CONSTRAINT"));
  await assert.rejects(s.call("job.finish", { id: "none", outcome: "done" }), refusal("CONSTRAINT"));
  await s.call("job.finish", { id: "a", outcome: "failed", reason: "STORAGE_FULL" });
  assert.deepEqual((await s.call("job.list", { state: "failed" })).map(j => [j.id, j.reason]), [["a", "STORAGE_FULL"]]);
  assert.deepEqual(await s.call("database.check"), { ok: true, problems: [], orphans: 0 });
  const h = s.health();
  assert.deepEqual([h.state, h.generation, h.queueDepth, h.oldestAgeMs, h.restarts, h.lastError.code], ["open", generation, 0, 0, 0, "CONSTRAINT"]);
  assert.ok(h.walBytes > 0 && Date.parse(h.lastCommitAt) > 0);
  assert.equal((await s.call("database.checkpoint")).waited, false);
  await s.close();
  await s.close();
  assert.equal(s.health().state, "closed");
  await assert.rejects(s.call("job.list"), refusal("NOT_OPEN"));
  assert.ok(!fs.existsSync(file + "-wal"), "a clean end leaves everything in the database file");
  assert.deepEqual(jobs(file), ["a"]);
});

test("the queue is bounded, shows its age, keeps its order, and a close finishes it first", async t => {
  const { dir, file } = await installed(t), s = await opened(t, dir, { fault: "slow", queueLimit: 3 }), order = [];
  const asked = ["a", "b", "c"].map(id => s.call(...job(id)).then(() => order.push(id)));
  await assert.rejects(s.call(...job("d")), refusal("QUEUE_FULL"));
  await new Promise(r => setTimeout(r, 60));
  assert.equal(s.health().queueDepth, 3);
  assert.ok(s.health().oldestAgeMs >= 40);
  const closing = s.close();
  await assert.rejects(s.call(...job("e")), refusal("NOT_OPEN"));
  await Promise.all([...asked, closing]);
  assert.deepEqual(order, ["a", "b", "c"]);
  assert.deepEqual(jobs(file), ["a", "b", "c"]);
});

for (const [when, kept] of [["before", []], ["after", ["doubtful"]]]) test("a worker that dies " + when + " the commit: that request is uncertain, the next was not run, and neither is sent again", async t => {
  const { dir, file } = await installed(t), s = await opened(t, dir, { fault: "exit-" + when + "-commit" });
  const doubtful = assert.rejects(s.call(...job("doubtful")), refusal("COMMIT_UNCERTAIN", "uncertain"));
  const waiting = assert.rejects(s.call(...job("waiting")), refusal("WORKER_CRASHED"));
  await Promise.all([doubtful, waiting]);
  assert.equal(s.health().state, "crashed");
  assert.equal(s.health().lastError.code, "WORKER_CRASHED");
  await assert.rejects(s.call("job.list"), refusal("WORKER_CRASHED"));
  const other = child(t, ["hold", dir]);
  assert.equal((await other.next()).code, "INSTALLATION_LOCKED", "a crashed worker does not let another server in");
  await s.reopen();
  assert.deepEqual([s.health().state, s.health().restarts, s.health().writerEpoch], ["open", 1, 2]);
  assert.deepEqual((await s.call("job.list")).map(j => j.id), kept);
  await s.call(...job("later"));
  await s.close();
  assert.deepEqual(jobs(file), [...kept, "later"]);
});

for (const [when, kept] of [["before", ["first"]], ["after", ["first", "second"]]]) test("a server killed " + when + " a commit keeps the state before it or the state after it, whole", async t => {
  const { dir } = await installed(t);
  await opened(t, dir).then(async s => { await s.call(...job("first")); await s.close(); });
  const c = child(t, ["hold", dir], { env: { STORAGE_FAULT: "kill-" + when + "-commit" } });
  assert.deepEqual(await c.next(), { open: true });
  c.say("write second");
  await c.ended;
  const s = await opened(t, dir);
  assert.equal(s.health().previousOwner.pid, c.pid);
  assert.deepEqual((await s.call("job.list")).map(j => j.id).sort(), kept);
  assert.equal((await s.call("database.check")).ok, true);
});

test("no room left: the change is refused and undone, saving stops, reading goes on, and it saves again once opened with room", async t => {
  const { dir } = await installed(t), s = await opened(t, dir, { fault: "no-room" });
  let saved = 0, error = null;
  while (!error && saved < 2000) await s.call(...job("job-" + String(saved).padStart(4, "0"))).then(() => saved++, e => { error = e; });
  assert.ok(refusal("STORAGE_FULL")(error));
  assert.equal(s.health().state, "blocked");
  await assert.rejects(s.call(...job("next")), refusal("WRITES_BLOCKED"));
  assert.equal((await s.call("job.list", { limit: 1 }))[0].id, "job-" + String(saved - 1).padStart(4, "0"), "the last one saved is the last one confirmed");
  await s.reopen();
  await s.call(...job("next"));
  assert.equal((await s.call("database.check")).ok, true);
});

test("a disk that fails at the commit leaves the change uncertain and stops saving", async t => {
  const { dir } = await installed(t), s = await opened(t, dir, { fault: "flush-refused" });
  await assert.rejects(s.call(...job("a")), refusal("COMMIT_UNCERTAIN", "uncertain"));
  await assert.rejects(s.call(...job("b")), refusal("WRITES_BLOCKED"));
  await s.reopen();
  assert.deepEqual((await s.call("job.list")).map(j => j.id), ["a"], "here it had been saved, which is why it is not sent again");
});

test("the operating system refusing to write: no false success, and every confirmed change is there afterwards", async t => {
  if (process.platform === "win32") return t.diagnostic("needs a POSIX shell's file size limit");
  const { dir, file } = await installed(t), c = child(t, ["fill", dir], { shell: "ulimit -f 200" }), r = await c.next();
  assert.ok(["COMMIT_UNCERTAIN", "STORAGE_IO", "STORAGE_FULL"].includes(r.code), JSON.stringify(r));
  assert.ok(r.saved > 0);
  assert.deepEqual([r.state, r.next.code, r.read], ["blocked", "WRITES_BLOCKED", 1]);
  await c.ended;
  const s = await opened(t, dir);
  assert.equal((await s.call("database.check")).ok, true);
  await s.close();
  const kept = jobs(file).length;
  assert.ok(kept === r.saved || (r.outcome === "uncertain" && kept === r.saved + 1), kept + " kept, " + r.saved + " confirmed");
});

test("every error code is explained in the guide", () => {
  const guide = fs.readFileSync(path.join(__dirname, "../../../docs/engineering/sqlite-foundation.md"), "utf8");
  for (const code of Object.keys(Contract.CODES)) assert.ok(guide.includes("`" + code + "`"), code);
});
