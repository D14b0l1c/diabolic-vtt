"use strict";
// What every way of keeping the live game must do, as a table of cases: { name, run(kit) }. Not a test file itself.
// app/tests/game-state-storage.test.js runs it against the files of today; a new way is run through the same table.
// Everything is awaited, so an implementation may answer at once or by a promise.
//
// kit, made anew for each case:
//   store                      { load, save, exists, peek, copy, date }, as described in app/storage/legacy/game-state.js, holding nothing yet
//   put(gameId, text)          leaves this text as the saved game, past the interface: a game damaged by something else
//   saved(gameId)              the text saved for the game, read past the interface; null when there is none
//   kept(keptAs)               the text of what was set aside
//   everything()               all that is stored, for a comparison
//   saveFails: [name, ...]     the moments at which a save can fail
//   failing(name, fn)          runs fn with saves failing at that moment; the error has the code "ETEST"
//   notSetAside(fn)            runs fn while nothing can be set aside
const assert = require("node:assert/strict");

const ONE = "main", TWO = "g-0123456789";
const GAME = JSON.stringify({ map: null, sheets: [{ id: "hero-1", name: "Zoë 🐉", hp: 0 }], chat: [], "10": "ten", "9": "nine", on: false, x: -0.5, line: "a\u2028b\nc" });
const NEWER = '{"sheets":[]}';
const UNREADABLE = { "nothing": "", "a game cut short": GAME.slice(0, 40), "a list": "[]", "null": "null", "a word": '"game"', "a number": "7" };

const code = expected => e => { assert.equal(e.code, expected, e.stack); return true; };

module.exports = [
  { name: "a game never saved is not there, and looking makes nothing", async run({ store, everything }) {
    const before = everything();
    assert.deepEqual(await store.load(ONE), { found: "none" });
    assert.equal(await store.exists(ONE), false);
    assert.deepEqual(everything(), before);
  } },
  { name: "a game comes back as it was saved, and loading changes nothing", async run({ store, saved, everything }) {
    await store.save(ONE, GAME);
    const before = everything();
    assert.equal(saved(ONE), GAME, "the very text");
    for (let i = 0; i < 2; i++) {
      const r = await store.load(ONE);
      assert.equal(r.found, "game");
      assert.equal(JSON.stringify(r.state), GAME);
    }
    assert.equal(await store.exists(ONE), true);
    assert.deepEqual(everything(), before);
  } },
  { name: "a save takes the whole place of the one before", async run({ store, saved }) {
    await store.save(ONE, GAME); await store.save(ONE, NEWER);
    assert.equal(saved(ONE), NEWER);
    assert.deepEqual(await store.load(ONE), { found: "game", state: { sheets: [] } });
  } },
  { name: "each game has its own", async run({ store }) {
    await store.save(ONE, GAME);
    assert.equal(await store.exists(TWO), false);
    assert.deepEqual(await store.load(TWO), { found: "none" });
    await store.save(TWO, NEWER);
    assert.equal(JSON.stringify((await store.load(ONE)).state), GAME);
    assert.equal(JSON.stringify((await store.load(TWO)).state), NEWER);
  } },
  ...Object.entries(UNREADABLE).map(([what, text]) => ({ name: "what cannot be read as a game is set aside unchanged, and never written over: " + what, async run({ store, put, kept }) {
    await store.save(TWO, GAME);
    put(ONE, text);
    const r = await store.load(ONE);
    assert.deepEqual([r.found, typeof r.place, r.reason instanceof Error, Object.keys(r).sort()], ["unreadable", "string", true, ["found", "keptAs", "place", "reason"]]);
    assert.equal(kept(r.keptAs), text);
    assert.deepEqual(await store.load(ONE), { found: "none" }, "it is out of the way");
    await store.save(ONE, NEWER);
    assert.equal((await store.load(ONE)).found, "game");
    assert.equal(kept(r.keptAs), text);
    assert.equal(JSON.stringify((await store.load(TWO)).state), GAME, "the other game is not touched");
  } })),
  { name: "a look at a game gives what was saved, and never moves or changes what cannot be read", async run({ store, put, everything }) {
    assert.equal(await store.peek(ONE), null);
    await store.save(ONE, GAME);
    let before = everything();
    assert.equal(JSON.stringify(await store.peek(ONE)), GAME);
    assert.deepEqual(everything(), before);
    for (const text of ["", GAME.slice(0, 40), "null"]) {
      put(ONE, text); before = everything();
      assert.equal(await store.peek(ONE), null, text);
      assert.deepEqual(everything(), before, text);
    }
  } },
  { name: "a game is copied to another as it stands, readable or not, and the two are apart from then on", async run({ store, put, saved, everything }) {
    const nothing = everything();
    assert.equal(await store.copy(ONE, TWO), false);
    assert.deepEqual(everything(), nothing, "nothing saved, nothing copied");
    for (const text of [GAME, GAME.slice(0, 40)]) {
      put(ONE, text);
      assert.equal(await store.copy(ONE, TWO), true);
      assert.deepEqual([saved(ONE), saved(TWO)], [text, text]);
    }
    await store.save(ONE, NEWER);
    assert.equal(saved(TWO), GAME.slice(0, 40));
  } },
  { name: "the date of a game is an ISO time, and null when there is none", async run({ store }) {
    assert.equal(await store.date(ONE), null);
    await store.save(ONE, GAME);
    const date = await store.date(ONE);
    assert.equal(new Date(date).toISOString(), date);
  } },
  { name: "what can be neither read nor set aside is an error, and stays where it is", async run({ store, put, saved, notSetAside }) {
    put(ONE, "{");
    await notSetAside(() => assert.rejects(async () => store.load(ONE), e => {
      code("STATE_NOT_SET_ASIDE")(e);
      assert.equal(typeof e.place, "string");
      assert.ok(e.reason instanceof SyntaxError, "why it could not be read");
      assert.ok(e.message, "why it could not be set aside");
      return true;
    }));
    assert.equal(saved(ONE), "{");
  } },
  { name: "a save that fails says so, keeps the game saved before and leaves nothing behind", async run({ store, saved, everything, saveFails, failing }) {
    await store.save(ONE, GAME);
    const before = everything();
    assert.ok(saveFails.length);
    for (const when of saveFails) {
      await failing(when, () => assert.rejects(async () => store.save(ONE, NEWER), code("ETEST"), when));
      assert.equal(saved(ONE), GAME, when);
      assert.deepEqual(everything(), before, when);
    }
    await store.save(ONE, NEWER);
    assert.equal(saved(ONE), NEWER, "the next one is saved");
  } },
  { name: "a first save that fails leaves no game", async run({ store, everything, saveFails, failing }) {
    const before = everything();
    for (const when of saveFails) await failing(when, () => assert.rejects(async () => store.save(ONE, GAME), code("ETEST"), when));
    assert.deepEqual(await store.load(ONE), { found: "none" });
    assert.deepEqual(everything(), before);
  } },
];
