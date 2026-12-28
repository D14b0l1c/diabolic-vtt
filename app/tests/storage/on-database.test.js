// Run from repository root: node --test app/tests/storage/on-database.test.js
// The way the ordinary tests are run on the database (app/tests/on-database/): what such a test reads and writes in the data folder, and
// that nothing which fails, or which showed nothing, is passed over.
"use strict";
require("../on-database/hook.js");
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { apiFixture, until } = require("../api-test-kit.js");
const { choose, judge, parseArgs, LISTED, TESTS } = require("../on-database/run.js");
const Folder = require("../on-database/folder.js");
const { raw } = require("./storage-kit.js");

test("a test sees and changes the files of a game that is in the database", { timeout: 120000 }, async t => {
  const f = await apiFixture(t), dm = await f.screen("dm", "Test DM"), read = () => JSON.parse(fs.readFileSync(f.stateFile, "utf8"));
  assert.equal((await f.post("/api/action", { type: "chat", text: "one" }, { "x-connection": dm.id })).status, 204);
  assert.deepEqual([read().chat.at(-1).text, Folder.real.existsSync(f.stateFile), fs.existsSync(f.stateFile)], ["one", false, true]);
  assert.ok(fs.readdirSync(f.data).includes("state.json") && !fs.readdirSync(f.data).includes("db"));
  assert.throws(() => fs.writeFileSync(f.stateFile, "{}"), /ON THE DATABASE.*under a running server/);
  fs.rmSync(f.stateFile);
  assert.equal(fs.existsSync(f.stateFile), false);
  await until("it is there again", () => fs.existsSync(f.stateFile));
  // while no server runs the game becomes a file again, and the next start takes the changed one
  await f.s.stop();
  const saved = read(); saved.chat.at(-1).text = "changed";
  fs.writeFileSync(f.stateFile, JSON.stringify(saved));
  assert.deepEqual([Folder.real.existsSync(f.stateFile), fs.existsSync(path.join(f.data, "db"))], [true, false]);
  await f.s.start();
  assert.deepEqual([read().chat.at(-1).text, Folder.real.existsSync(f.stateFile)], ["changed", false]);
  assert.equal((await (await f.get("/api/health")).json()).database.experimental, true);
  // what a stopped server must not leave is found
  await f.s.stop();
  assert.deepEqual(Folder.faults(f.data), []);
  Folder.real.writeFileSync(path.join(f.data, "state.json"), "{}");
  raw(Folder.databaseOf(f.data), db => db.exec("INSERT INTO custom_entries (game_id, public_id, position, kind, name, body) VALUES ('main', 'custom:gear:rope', 0, 'gear', 'Rope', '{}')"));
  assert.deepEqual(Folder.faults(f.data).map(x => x.replace(/:.*| of game.*/, "")), ["A file that belongs in the database", "The rules entries"]);
});

test("whatever fails, passes against the list or showed nothing is told", () => {
  const listed = { failing: [{ file: "a.test.js", test: "one", why: "w" }] }, ran = more => ({ results: [{ name: "one", ok: false, error: "no" }, { name: "two", ok: true }], ended: { code: 1 }, servers: 1, faults: [], ...more });
  const wrong = (more, file = "a.test.js", list = listed) => judge(file, ran(more), list).wrong.join("\n");
  assert.deepEqual(judge("a.test.js", ran(), listed), { passed: 1, listed: 1, wrong: [] });
  assert.match(wrong({}, "b.test.js"), /^one: no$/);
  assert.match(wrong({ results: [{ name: "one", ok: true }] }), /passes now/);
  assert.match(wrong({ results: [{ name: "two", ok: true }] }), /no such test/);
  assert.match(wrong({ results: [] }, "b.test.js"), /No test was run/);
  assert.match(wrong({ results: [{ name: "two", ok: true }], ended: { code: 1 } }, "b.test.js"), /ended with code 1/);
  assert.match(wrong({ ended: { code: null, late: true } }), /was stopped after/);
  assert.match(wrong({ servers: 0 }), /No server was started/);
  assert.match(wrong({ faults: ["A turn failed: x"] }), /^A server: A turn failed: x$/);
});

test("the list has a reason for each entry, and the parts together are every file", () => {
  const listed = JSON.parse(fs.readFileSync(LISTED, "utf8")), files = choose(listed);
  for (const l of [...listed.leftOut, ...listed.failing]) { assert.ok(l.why.length > 40, JSON.stringify(l)); assert.ok(fs.existsSync(path.join(TESTS, l.files || l.file)), l.files || l.file); }
  for (const l of listed.failing) assert.ok(files.includes(l.file), l.file);
  assert.ok(files.length > 150 && new Set(files).size === files.length);
  assert.deepEqual([parseArgs(["--part", "2/3"]).part, parseArgs(["family-play-fight.test.js"]).files], [2, ["family-play-fight.test.js"]]);
  for (const bad of [["--part", "4/3"], ["--part"], ["--at-once", "0"], ["--no"]]) assert.throws(() => parseArgs(bad));
});
