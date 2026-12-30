"use strict";
// What every way of keeping a game's room setups and map names must do, as a table of cases: { name, run(kit) }. Not a test file
// itself. app/tests/room-setups-storage.test.js runs it against the files of today; a new way is run through the same table.
// Everything is awaited, so an implementation may answer at once or by a promise.
//
// kit, made anew for each case:
//   store                      as described in app/storage/legacy/room-setups.js, prepared for the games "main" and
//                              "g-0123456789" and holding nothing yet
//   put(gameId, map, text)     leaves this text as the setup of a map, past the interface
//   putNames(gameId, text)     leaves this text as the names, past the interface
//   everything()               all that is stored, for a comparison
//   saveFails: [name, ...]     the moments at which a save can fail
//   failing(name, fn, skip)    runs fn with saves failing at that moment, but for the first skip of them; the error has the
//                              code "ETEST"
//   nothingWorks(fn)           runs fn with the third save and all after it failing, whatever they do
//   unreadable(map, fn)        runs fn while the setup of this map in "main" cannot be read (code "ETEST")
const assert = require("node:assert/strict");
const { MAX_BYTES } = require("../../engine/map-configuration.js");

const ONE = "main", TWO = "g-0123456789";
const A = "/content/Lairs/images/00%20Start%20map.png", B = "/content/Lairs/images/01%20Hall%20map.png", C = "/map-uploads/0123456789abcdef01234567-K%C3%BCche.png";
const text = (map, note) => JSON.stringify({ version: 1, map, note: note + " é 🐉" });
const code = expected => e => { assert.equal(e.code, expected, e.stack); return true; };

module.exports = [
  { name: "a map without a setup has none, and looking makes nothing", async run({ store, everything }) {
    const before = everything();
    assert.equal(await store.load(ONE, A), null);
    assert.equal(await store.exists(ONE, A), false);
    assert.equal(typeof await store.stamp(ONE, A), "string");
    assert.deepEqual([...await store.list(ONE)], []);
    await assert.rejects(async () => store.remove(ONE, A), code("ENOENT"));
    assert.deepEqual(everything(), before);
  } },
  { name: "making ready again changes nothing", async run({ store, everything }) {
    await store.save(ONE, A, text(A, "one"));
    const before = everything();
    await store.prepare(ONE);
    assert.deepEqual(everything(), before);
  } },
  { name: "a setup comes back as the very text, for its game and its map only", async run({ store }) {
    await store.save(ONE, A, text(A, "one")); await store.save(ONE, C, text(C, "upload")); await store.save(TWO, A, text(A, "two"));
    assert.deepEqual([await store.load(ONE, A), await store.load(ONE, C), await store.load(TWO, A)], [text(A, "one"), text(C, "upload"), text(A, "two")]);
    assert.equal(await store.load(ONE, B), null);
    assert.equal(await store.exists(TWO, C), false);
    await store.save(ONE, A, "{}");
    assert.equal(await store.load(ONE, A), "{}", "the last one counts");
    await store.remove(ONE, A);
    assert.deepEqual([await store.load(ONE, A), await store.exists(ONE, A), await store.load(TWO, A)], [null, false, text(A, "two")]);
  } },
  { name: "the stamp is another one after a setup was made, changed or removed, and else the same", async run({ store }) {
    const seen = [await store.stamp(ONE, A)];
    await store.save(ONE, A, text(A, "one")); seen.push(await store.stamp(ONE, A));
    assert.equal(await store.stamp(ONE, A), seen[1]);
    await store.save(ONE, B, text(B, "another room"));
    assert.equal(await store.stamp(ONE, A), seen[1]);
    await store.save(ONE, A, text(A, "longer than before")); seen.push(await store.stamp(ONE, A));
    assert.equal(new Set(seen).size, 3);
    await store.remove(ONE, A);
    assert.equal(await store.stamp(ONE, A), seen[0]);
  } },
  { name: "a setup larger than one may be is refused", async run({ store, put }) {
    put(ONE, B, " ".repeat(MAX_BYTES));
    assert.equal((await store.load(ONE, B)).length, MAX_BYTES);
    put(ONE, A, " ".repeat(MAX_BYTES + 1));
    await assert.rejects(async () => store.load(ONE, A), /exceeds size limit/);
    assert.equal(await store.exists(ONE, A), true);
  } },
  { name: "the list has every setup, each knows its map and is read when asked", async run({ store, put }) {
    await store.save(ONE, A, text(A, "one")); put(ONE, B, "{cut short"); await store.save(TWO, C, text(C, "elsewhere"));
    const list = [...await store.list(ONE)];
    assert.equal(list.length, 2);
    assert.ok(list.every(s => typeof s.name === "string" && s.name && !s.isOf(C)));
    assert.equal(await list.find(s => s.isOf(A)).load(), text(A, "one"));
    assert.equal(await list.find(s => s.isOf(B)).load(), "{cut short");
    await store.remove(ONE, A);
    assert.equal(await list.find(s => s.isOf(A)).load(), null, "gone since");
  } },
  { name: "a setup moves to another map with its new text; one that is there already is kept, and so is the old one", async run({ store, everything }) {
    await store.save(ONE, A, text(A, "one"));
    assert.equal(await store.move(ONE, A, B, text(B, "one")), true);
    assert.deepEqual([await store.load(ONE, A), await store.load(ONE, B)], [null, text(B, "one")]);
    await store.save(ONE, A, text(A, "again"));
    const before = everything();
    assert.equal(await store.move(ONE, A, B, text(B, "again")), false);
    assert.deepEqual(everything(), before);
  } },
  { name: "a move that cannot be written leaves the setup where it was", async run({ store, everything, saveFails, failing }) {
    await store.save(ONE, A, text(A, "one"));
    const before = everything();
    for (const when of saveFails) {
      await failing(when, () => assert.rejects(async () => store.move(ONE, A, B, text(B, "one")), code("ETEST"), when));
      assert.deepEqual(everything(), before, when);
    }
  } },
  { name: "a save that fails says so, keeps what was saved before and leaves nothing behind", async run({ store, everything, saveFails, failing }) {
    await store.save(ONE, A, text(A, "one")); await store.saveNames(ONE, { "a.png": "Cellar" });
    const before = everything();
    assert.ok(saveFails.length);
    for (const when of saveFails) {
      for (const save of [() => store.save(ONE, A, text(A, "two")), () => store.save(ONE, B, text(B, "first")), () => store.saveNames(ONE, {})])
        await failing(when, () => assert.rejects(async () => save(), code("ETEST"), when));
      assert.deepEqual(everything(), before, when);
    }
  } },
  { name: "several saved together are all there", async run({ store }) {
    await store.save(ONE, B, text(B, "before"));
    assert.equal(await store.together(ONE, [A, B], save => { save(A, text(A, "new")); save(B, text(B, "new")); return "done"; }), "done");
    assert.deepEqual([await store.load(ONE, A), await store.load(ONE, B)], [text(A, "new"), text(B, "new")]);
  } },
  { name: "when one of several cannot be saved, or the caller gives up, all are as they were, unreadable ones too", async run({ store, put, everything, saveFails, failing }) {
    put(ONE, B, "{cut short");
    const before = everything(), all = save => { for (const map of [A, B, C]) save(map, text(map, "new")); };
    for (const when of saveFails) {
      await failing(when, () => assert.rejects(async () => store.together(ONE, [A, B, C], all), e => { assert.deepEqual(e.notPutBack, []); return code("ETEST")(e); }), 2);
      assert.deepEqual(everything(), before, when);
    }
    const no = new Error("no");
    await assert.rejects(async () => store.together(ONE, [A, B, C], save => { all(save); throw no; }), e => e === no && e.notPutBack.length === 0);
    assert.deepEqual(everything(), before);
  } },
  { name: "what could not be put back is named", async run({ store, nothingWorks }) {
    await store.save(ONE, A, text(A, "before")); await store.save(ONE, B, text(B, "before"));
    await nothingWorks(() => assert.rejects(async () => store.together(ONE, [A, B, C], save => { for (const map of [A, B, C]) save(map, text(map, "new")); }), e => {
      assert.deepEqual(e.notPutBack.map(x => [x.map, x.error.code]), [[B, "ETEST"], [A, "ETEST"]]);
      return code("ETEST")(e);
    }));
  } },
  { name: "when what is there cannot be read first, nothing is begun", async run({ store, everything, unreadable }) {
    await store.save(ONE, B, text(B, "before"));
    const before = everything(); let begun = false;
    await unreadable(B, () => assert.rejects(async () => store.together(ONE, [A, B], () => { begun = true; }), e => { assert.equal(e.notPutBack, undefined); return code("ETEST")(e); }));
    assert.equal(begun, false);
    assert.deepEqual(everything(), before);
  } },
  { name: "the names come back as they were saved, for their game only; none are an empty table", async run({ store, everything }) {
    const before = everything();
    assert.deepEqual(await store.loadNames(ONE), {});
    assert.deepEqual(everything(), before);
    await store.saveNames(ONE, { "b.png": "Küche", "a.png": "Cellar" });
    assert.equal(JSON.stringify(await store.loadNames(ONE)), '{"b.png":"Küche","a.png":"Cellar"}');
    assert.deepEqual(await store.loadNames(TWO), {});
    await store.saveNames(ONE, {});
    assert.deepEqual(await store.loadNames(ONE), {});
  } },
  { name: "names that cannot be read are an error and stay as they are; other JSON is handed on unchecked", async run({ store, putNames, everything }) {
    putNames(ONE, '{"a.png":'); putNames(TWO, "null");
    const before = everything();
    await assert.rejects(async () => store.loadNames(ONE), SyntaxError);
    assert.equal(await store.loadNames(TWO), null);
    assert.deepEqual(everything(), before);
  } },
];
