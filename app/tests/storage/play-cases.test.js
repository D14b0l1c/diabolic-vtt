// Run from repository root: node --test app/tests/storage/play-cases.test.js
// The live game, the room setups and the games' records as they are kept while a server plays from the database (storage/working.js and the
// operation "game.commit"): the same tables of cases that today's files pass. Every call of the interface is one commit here.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { DatabaseSync } = require("node:sqlite");
const { installed } = require("./storage-kit.js");
const { perform } = require("../../storage/sqlite/operations.js");
const { keepRuleset, rulesetOf } = require("../../storage/sqlite/content.js");
const Rulesets = require("../../engine/rulesets.js");
const Working = require("../../storage/working.js");
const { setupKey } = require("../../storage/compat/documents.js");
const TABLES = { states: require("./game-state-cases.js"), records: require("./game-records-cases.js"), setups: require("./room-setups-cases.js") };

const GAMES = ["main", "g-0123456789"], TABLE_NAMES = ["games", "snapshots", "map_configs", "game_maps", "custom_entries", "hero_library", "installation"];
const failure = () => Object.assign(new Error("test failure"), { code: "ETEST" });
const FAILS = { "the change begins": "UPDATE ON games", "its last row is written": "INSERT ON receipts", "it is committed": null };
// What cannot be in such a database, so that there is nothing to do about it: the import refuses it, and so do the tables.
const NOT_HERE = {
  "states: what cannot be read as a game is set aside": "no text is there that is not a game",
  "states: a look at a game gives what was saved, and never moves": "the same",
  "states: a game is copied to another as it stands, readable or not": "the same; a copy is tried below",
  "states: what can be neither read nor set aside": "the same",
  "records: what cannot be read is an error": "no record is there that is not one",
  "setups: a setup larger than one may be": "blanks are no setup; a large one is tried below",
  "setups: the list has every setup": "no setup is there that is not JSON; a list is tried below",
  "setups: when one of several cannot be saved": "the same; tried below",
  "setups: what could not be put back is named": "a commit is made or not: nothing has to be put back",
  "setups: when what is there cannot be read first": "all of a game was read before",
  "setups: names that cannot be read": "no names are there that are not names"
};

async function kit(t, part) {
  const { file } = await installed(t), db = new DatabaseSync(file);
  t.after(() => db.close());
  db.exec("PRAGMA foreign_keys = ON");
  const ruleset = keepRuleset(db, rulesetOf(Rulesets.DEFAULT));
  for (const id of GAMES) db.prepare("INSERT INTO games (game_id, ruleset_id, layout, metadata) VALUES (?, ?, ?, '{}')").run(id, ruleset, id === "main" ? "root" : "folder");
  const rows = GAMES.map(gameId => ({ gameId, epoch: 1, rev: 0, record: "{}", savedAt: null })), w = Working.create({ games: rows, active: { gameId: null, note: null }, heroes: [] });
  for (const id of GAMES) w.put(id, { text: null, setups: [], names: [] });
  let commits = 0, failing = null;
  const commit = () => {
    if (!w.hasChanges()) return;
    const plan = { ...w.take("main"), receipt: { gameId: "main", principal: "system:commit", command: "commit-" + ++commits, digest: "sha256:" + "0".repeat(64), result: "{}" } };
    try {
      if (failing !== null && FAILS[failing]) db.exec("CREATE TEMP TRIGGER no BEFORE " + FAILS[failing] + " BEGIN SELECT RAISE(ABORT, 'test failure'); END");
      const real = db.exec;
      if (failing !== null && !FAILS[failing]) db.exec = sql => { if (sql === "COMMIT") throw failure(); return real.call(db, sql); };
      try { w.settle(plan, perform(db, "game.commit", plan).games); } finally { delete db.exec; db.exec("DROP TRIGGER IF EXISTS temp.no"); }
    } catch (e) { w.drop(); throw failing !== null ? failure() : e; }
  };
  const store = new Proxy(w[part], { get: (o, name) => (...a) => { let out; try { out = o[name](...a); } catch (e) { w.drop(); throw e; } commit(); return out; } });
  return {
    w, db, store, saveFails: Object.keys(FAILS),
    saved: id => db.prepare("SELECT payload FROM snapshots WHERE game_id = ?").get(id)?.payload ?? null,
    everything: () => TABLE_NAMES.map(n => [n, db.prepare("SELECT * FROM " + n + " ORDER BY 1, 2").all().map(r => ({ ...r }))]),
    async failing(when, fn) { failing = when; try { return await fn(); } finally { failing = null; } }
  };
}

for (const [part, cases] of Object.entries(TABLES)) for (const { name, run } of cases) {
  const why = Object.entries(NOT_HERE).find(([n]) => (part + ": " + name).startsWith(n));
  test("database: " + part + ": " + name, { skip: why ? why[1] : false }, async t => run(await kit(t, part)));
}

test("each reason for leaving a case out belongs to a case", () => {
  const all = Object.entries(TABLES).flatMap(([part, cases]) => cases.map(c => part + ": " + c.name));
  for (const n of Object.keys(NOT_HERE)) assert.ok(all.some(a => a.startsWith(n)), n);
});

test("the tables refuse what is no game, no setup and no record, and nothing of such a change stays", async t => {
  const f = await kit(t, "states"), before = f.everything();
  for (const text of ["", "[]", "null", "{\"half\":", "7"]) {
    assert.throws(() => f.store.save("main", text), undefined, text);
    f.w.setups.save("main", "/content/x.png", text);
    const plan = { ...f.w.take("main"), receipt: { gameId: "main", principal: "p", command: "c", digest: "sha256:" + "0".repeat(64), result: "{}" } };
    assert.throws(() => perform(f.db, "game.commit", plan), undefined, text);
    f.w.drop();
  }
  assert.deepEqual(f.everything(), before);
});

test("what the left-out cases try, with setups and games that can be there", async t => {
  const f = await kit(t, "setups"), { store } = f, [A, B, C] = ["a", "b", "c"].map(n => "/content/" + n + ".png"), text = note => JSON.stringify({ version: 1, note });
  const { MAX_BYTES } = require("../../engine/map-configuration.js");
  store.save("main", A, text("x".repeat(MAX_BYTES)));
  assert.throws(() => store.load("main", A), /exceeds size limit/);
  assert.equal(store.exists("main", A), true);
  store.save("main", A, text("one")); store.save("main", B, text("two")); store.save(GAMES[1], C, text("elsewhere"));
  const list = store.list("main");
  assert.deepEqual([list.length, list.find(s => s.isOf(A)).load(), list.find(s => s.isOf(B)).load(), list.some(s => s.isOf(C))], [2, text("one"), text("two"), false]);
  assert.deepEqual(list.map(s => s.name), [A, B].map(m => setupKey(m) + ".json").sort());
  store.remove("main", A);
  assert.equal(list.find(s => s.isOf(A)).load(), null);
  const before = f.everything(), all = save => { for (const m of [A, B, C]) save(m, text("new")); }, no = new Error("no");
  for (const when of f.saveFails) { await f.failing(when, () => assert.rejects(async () => store.together("main", [A, B, C], all), { code: "ETEST" })); assert.deepEqual(f.everything(), before, when); }
  assert.throws(() => store.together("main", [A, B, C], save => { all(save); throw no; }), e => e === no && e.notPutBack.length === 0);
  assert.deepEqual(f.everything(), before);
  const g = await kit(t, "states");
  assert.equal(g.store.copy("main", GAMES[1]), false);
  g.store.save("main", text("a game"));
  assert.equal(g.store.copy("main", GAMES[1]), true);
  g.store.save("main", "{}");
  assert.deepEqual([g.saved("main"), g.saved(GAMES[1])], ["{}", text("a game")]);
});
