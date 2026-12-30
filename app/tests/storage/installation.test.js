// Run from repository root: node --test app/tests/storage/installation.test.js
// One server for one data folder, and which database is the real one: the lock, the first database, the marker that names the
// one in use, and what happens when any of it is missing, damaged or interrupted.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const sqlite = require("node:sqlite");
const Generations = require("../../storage/sqlite/generations.js");
const Lock = require("../../storage/sqlite/lock.js");
const { folder, installed, opened, raw, tree, child, refusal } = require("./storage-kit.js");

const marker = dir => path.join(dir, "db", "active.json"), lockFile = dir => path.join(dir, "db", "lock.sqlite"), ownerFile = dir => path.join(dir, "db", "owner.json");
const job = id => ["job.start", { id, job: "test" }];

test("a second server is refused while the first lives, whatever it asks for, and gets in when the first is killed", async t => {
  const { dir, generation } = await installed(t), first = child(t, ["hold", dir]);
  assert.deepEqual(await first.next(), { open: true });
  await assert.rejects(opened(t, dir), e => refusal("INSTALLATION_LOCKED")(e) && e.message.includes("process " + first.pid));
  await assert.rejects(Generations.initialise(dir), refusal("INSTALLATION_LOCKED"));
  await assert.rejects(Generations.recover(dir, generation), refusal("INSTALLATION_LOCKED"));
  first.say("write a");
  assert.deepEqual(await first.next(), { id: "a" }, "the first is not disturbed");
  await first.kill();
  const s = await opened(t, dir);
  assert.equal(s.health().previousOwner.pid, first.pid, "it says that the last server did not close the database");
  assert.deepEqual((await s.call("job.list")).map(j => j.id), ["a"]);
  await assert.rejects(opened(t, dir), refusal("INSTALLATION_LOCKED"), "also within one process");
  await s.close();
  const again = await opened(t, dir);
  assert.equal(again.health().previousOwner, null);
});

test("of several servers started at once exactly one gets in", async t => {
  const { dir } = await installed(t), all = [1, 2, 3, 4].map(() => child(t, ["hold", dir])), said = await Promise.all(all.map(c => c.next()));
  assert.equal(said.filter(m => m.open).length, 1, JSON.stringify(said));
  assert.equal(said.filter(m => m.code === "INSTALLATION_LOCKED").length, 3, JSON.stringify(said));
});

test("the note about the owner decides nothing: a live process number does not keep a server out, a dead one lets none in", async t => {
  const { dir } = await installed(t), note = o => fs.writeFileSync(ownerFile(dir), typeof o === "string" ? o : JSON.stringify(o));
  note({ pid: process.pid, host: "elsewhere", startedAt: "2026-01-01T00:00:00.000Z", token: "x" }); // left by a killed server, its number used again
  await (await opened(t, dir)).close();
  note("{ damaged");
  await (await opened(t, dir)).close();
  const first = child(t, ["hold", dir]);
  assert.deepEqual(await first.next(), { open: true });
  note({ pid: 999999999, host: "gone" });
  await assert.rejects(opened(t, dir), refusal("INSTALLATION_LOCKED"));
  fs.unlinkSync(ownerFile(dir));
  await assert.rejects(opened(t, dir), refusal("INSTALLATION_LOCKED"));
});

test("a lock file deleted under a running server: the newcomer becomes the only writer", async t => {
  const { dir } = await installed(t), first = child(t, ["hold", dir]);
  assert.deepEqual(await first.next(), { open: true });
  if (process.platform === "win32") return t.diagnostic("Windows does not delete a file in use");
  fs.unlinkSync(lockFile(dir));
  const s = await opened(t, dir);
  first.say("write a");
  assert.equal((await first.next()).code, "LOCK_LOST");
  await s.call(...job("b"));
  assert.deepEqual((await s.call("job.list")).map(j => j.id), ["b"]);
});

test("a writer that is no longer the last to open the database may not save", async t => {
  const { dir, file } = await installed(t), s = await opened(t, dir);
  await s.call(...job("a"));
  raw(file, db => db.exec("UPDATE installation SET writer_epoch = writer_epoch + 1")); // as another server would
  await assert.rejects(s.call(...job("b")), refusal("LOCK_LOST"));
  assert.equal(s.health().state, "blocked");
});

test("a lock file that is not the empty file it should be is refused", async t => {
  const { dir } = await installed(t);
  fs.writeFileSync(lockFile(dir), "something else entirely");
  await assert.rejects(opened(t, dir), refusal("LOCK_UNUSABLE"));
});

test("shared storage is refused before a folder is made", t => {
  const dir = folder(t);
  assert.throws(() => Lock.acquire(dir, { filesystem: () => ({ ok: false, verified: true, detail: "It is NFS storage." }) }), refusal("FILESYSTEM_UNSUPPORTED"));
  assert.deepEqual(fs.readdirSync(dir), []);
});

test("a new database is made only when asked, once, and not over saved games unseen", async t => {
  const dir = folder(t);
  await assert.rejects(opened(t, dir), refusal("NOT_INITIALISED"));
  assert.deepEqual(fs.readdirSync(dir), [], "opening makes nothing");
  await assert.rejects(Generations.initialise(path.join(dir, "not-mounted")), refusal("STORAGE_IO"));
  fs.writeFileSync(path.join(dir, "state.json"), "{}");
  await assert.rejects(Generations.initialise(dir), e => refusal("PRIOR_DATA")(e) && e.detail.includes("state.json"));
  const made = await Generations.initialise(dir, { besideSavedGames: true });
  assert.deepEqual(Generations.inspect(dir), { state: "ready", reason: "", ...made, generations: [made.generation], unfinished: [] });
  await assert.rejects(Generations.initialise(dir, { besideSavedGames: true }), refusal("ALREADY_INITIALISED"));
  assert.equal(fs.readFileSync(path.join(dir, "state.json"), "utf8"), "{}");
});

const BROKEN = {
  "no marker": ({ dir }) => fs.unlinkSync(marker(dir)),
  "a marker cut short": ({ dir }) => fs.truncateSync(marker(dir), 40),
  "an empty marker": ({ dir }) => fs.truncateSync(marker(dir), 0),
  "a marker with a changed name": ({ dir, generation }) => fs.writeFileSync(marker(dir), fs.readFileSync(marker(dir), "utf8").replace(generation, "20200101T000000Z-00000000")),
  "no database file": ({ file }) => fs.unlinkSync(file),
  "an empty database file": ({ file }) => fs.truncateSync(file, 0),
  "no generation": ({ dir }) => fs.rmSync(path.join(dir, "db", "generations"), { recursive: true }),
  "no description of the generation": ({ file }) => fs.unlinkSync(path.join(path.dirname(file), "generation.json"))
};
for (const [name, harm] of Object.entries(BROKEN)) test(name + ": recovery, never an empty database", async t => {
  const place = await installed(t);
  harm(place);
  const before = tree(place.dir);
  assert.equal(Generations.inspect(place.dir).state, "recovery");
  await assert.rejects(opened(t, place.dir), refusal("RECOVERY_NEEDED"));
  assert.deepEqual(tree(place.dir), before, "nothing is changed by trying");
  await assert.rejects(Generations.initialise(place.dir, { besideSavedGames: true }), refusal("RECOVERY_NEEDED"));
  assert.deepEqual(tree(place.dir), before);
});

test("after a person chooses the generation, a lost or damaged marker is mended and the damaged one is kept", async t => {
  const { dir, generation } = await installed(t);
  await assert.rejects(Generations.recover(dir, generation), refusal("INVALID_ARGUMENT"), "nothing to recover");
  fs.writeFileSync(marker(dir), "damaged");
  await assert.rejects(Generations.recover(dir, "../../elsewhere"), refusal("GENERATION_INVALID"));
  await Generations.recover(dir, generation);
  assert.equal((await opened(t, dir)).health().generation, generation);
  const kept = fs.readdirSync(path.join(dir, "db")).filter(n => n.startsWith("active.json.replaced-"));
  assert.equal(fs.readFileSync(path.join(dir, "db", kept[0]), "utf8"), "damaged");
});

test("a file that is not this installation's database is refused", async t => {
  const a = await installed(t), b = await installed(t), good = fs.readFileSync(a.file);
  fs.copyFileSync(b.file, a.file);
  await assert.rejects(opened(t, a.dir), refusal("GENERATION_INVALID"));
  fs.writeFileSync(a.file, "not a database at all, but long enough to be looked at ".repeat(20));
  await assert.rejects(opened(t, a.dir), refusal("DATABASE_DAMAGED"));
  fs.unlinkSync(a.file);
  raw(a.file, db => db.exec("CREATE TABLE other (n INTEGER)"));
  await assert.rejects(opened(t, a.dir), refusal("DATABASE_DAMAGED"));
  fs.writeFileSync(a.file, good);
  await (await opened(t, a.dir)).close();
});

test("a damaged database is not put in use", async t => {
  const { dir, installation, generation } = await installed(t), lock = Lock.acquire(dir);
  t.after(() => lock.release());
  const id = Generations.create(lock, installation, sqlite), file = Generations.databaseFile(dir, id), fd = fs.openSync(file, "r+");
  fs.writeSync(fd, Buffer.alloc(4096, 0xff), 0, 4096, 4096 * 2);
  fs.closeSync(fd);
  assert.throws(() => Generations.activate(lock, dir, id, sqlite), refusal("DATABASE_DAMAGED"));
  assert.equal(Generations.inspect(dir).generation, generation);
});

for (const when of ["before", "after"]) {
  test("killed " + when + " the marker is replaced: the " + (when === "before" ? "old" : "new") + " generation is in use, whole", async t => {
    const { dir, generation } = await installed(t), c = child(t, ["activate", dir, "active.json", when]), { id } = await c.next();
    assert.notEqual((await c.ended).code, 0);
    const place = Generations.inspect(dir);
    assert.deepEqual([place.state, place.generation, place.generations.length], ["ready", when === "before" ? generation : id, 2]);
    assert.equal((await opened(t, dir)).health().generation, place.generation);
  });
  test("a first start killed " + when + " the marker is written", async t => {
    const dir = folder(t);
    assert.notEqual((await child(t, ["initialise", dir, "active.json", when]).ended).code, 0);
    const place = Generations.inspect(dir);
    assert.equal(place.generations.length, 1);
    if (when === "before") { assert.equal(place.state, "recovery"); await Generations.recover(dir, place.generations[0]); }
    await (await opened(t, dir)).close();
  });
}

test("a first start killed before its database was complete can be done again", async t => {
  const dir = folder(t);
  assert.notEqual((await child(t, ["initialise", dir, "2", "before"]).ended).code, 0); // the generation's folder starts with the year
  assert.deepEqual([Generations.inspect(dir).state, Generations.inspect(dir).unfinished.length], ["uninitialised", 1]);
  await assert.rejects(opened(t, dir), refusal("NOT_INITIALISED"));
  await Generations.initialise(dir);
  assert.equal(Generations.inspect(dir).state, "ready");
});
