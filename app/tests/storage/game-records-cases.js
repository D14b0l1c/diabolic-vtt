"use strict";
// What every way of keeping the games' records and the note of which game runs must do, as a table of cases: { name, run(kit) }.
// Not a test file itself. app/tests/game-records-storage.test.js runs it against the files of today; a new way is run through
// the same table. Everything is awaited, so an implementation may answer at once or by a promise.
//
// kit, made anew for each case:
//   store                      { list, load, save, loadActive, saveActive }, as described in app/storage/legacy/game-records.js,
//                              holding nothing yet
//   put(gameId, text)          leaves this text as the game's record, past the interface
//   putActive(text)            leaves this text as the note of which game runs, past the interface
//   everything()               all that is stored, for a comparison
//   saveFails: [name, ...]     the moments at which a save can fail
//   failing(name, fn)          runs fn with saves failing at that moment; the error has the code "ETEST"
const assert = require("node:assert/strict");

const ONE = "main", TWO = "g-0123456789";
const RECORD = { version: 1, id: ONE, name: "Zoë's table 🐉", layout: "root", campaign: { ref: "mounted/pack", templateVersion: null }, joinCode: "ABC234", dmKeyHash: null, createdAt: "2026-01-02T03:04:05.678Z", lastPlayedAt: null };
const NEWER = { ...RECORD, name: "Renamed", openDm: true };
const same = (a, b, why) => assert.equal(JSON.stringify(a), JSON.stringify(b), why); // the order of the fields too
const failed = e => { assert.equal(e.code, "ETEST", e.stack); return true; };

module.exports = [
  { name: "with nothing saved there is no game, no record and no running game, and looking makes nothing", async run({ store, everything }) {
    const before = everything();
    assert.deepEqual([...await store.list()], []);
    assert.equal(await store.load(ONE), undefined);
    assert.equal(await store.loadActive(), undefined);
    assert.deepEqual(everything(), before);
  } },
  { name: "each game has its own record, which comes back as it was saved", async run({ store, everything }) {
    await store.save(ONE, RECORD);
    assert.equal(await store.load(TWO), undefined);
    await store.save(TWO, { ...NEWER, id: TWO });
    const before = everything();
    assert.deepEqual([...await store.list()].sort(), [TWO, ONE].sort());
    same(await store.load(ONE), RECORD);
    same(await store.load(TWO), { ...NEWER, id: TWO });
    assert.deepEqual(everything(), before);
  } },
  { name: "a record takes the whole place of the one before", async run({ store }) {
    await store.save(ONE, NEWER); await store.save(ONE, RECORD);
    same(await store.load(ONE), RECORD);
    assert.deepEqual([...await store.list()], [ONE]);
  } },
  { name: "what cannot be read is an error and stays as it is; other JSON is handed on unchecked", async run({ store, put, putActive, everything }) {
    put(ONE, '{"version":1'); put(TWO, "null"); putActive("{");
    let before = everything();
    await assert.rejects(async () => store.load(ONE), SyntaxError);
    await assert.rejects(async () => store.loadActive(), SyntaxError);
    assert.equal(await store.load(TWO), null, "there is something, so it is not undefined");
    assert.deepEqual([...await store.list()].sort(), [TWO, ONE].sort(), "both are listed");
    assert.deepEqual(everything(), before);
    put(ONE, JSON.stringify("x".repeat(65535))); before = everything();
    await assert.rejects(async () => store.load(ONE), RangeError);
    assert.deepEqual(everything(), before);
  } },
  { name: "which game runs comes back as it was said last, also when there is no such game", async run({ store }) {
    await store.saveActive({ id: ONE, at: "2026-01-02T03:04:05.678Z" });
    await store.saveActive({ id: TWO, at: "2026-01-03T03:04:05.678Z" });
    same(await store.loadActive(), { id: TWO, at: "2026-01-03T03:04:05.678Z" });
    assert.deepEqual([...await store.list()], [], "it makes no game");
  } },
  { name: "a save that fails says so, keeps what was saved before and leaves nothing behind", async run({ store, everything, saveFails, failing }) {
    await store.save(ONE, RECORD); await store.saveActive({ id: ONE, at: "then" });
    const before = everything();
    assert.ok(saveFails.length);
    for (const when of saveFails) {
      await failing(when, () => assert.rejects(async () => store.save(ONE, NEWER), failed, when));
      await failing(when, () => assert.rejects(async () => store.saveActive({ id: TWO, at: "now" }), failed, when));
      assert.deepEqual(everything(), before, when);
    }
    await store.save(ONE, NEWER); await store.saveActive({ id: TWO, at: "now" });
    same([await store.load(ONE), await store.loadActive()], [NEWER, { id: TWO, at: "now" }], "the next ones are saved");
  } },
];
