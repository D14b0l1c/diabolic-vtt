// Run from repository root: node --test app/tests/storage/builders.test.js
"use strict";
// The builders' library with games in files: a database is made only with the switch, and one that cannot be opened stops no game.
const { test } = require("node:test"), assert = require("node:assert/strict"), fs = require("node:fs"), path = require("node:path");
const { apiFixture, until } = require("../api-test-kit.js");

test("without BUILDERS=1 no database is made", async t => {
  const f = await apiFixture(t); assert.equal((await f.get("/api/builder")).status, 404); await f.s.stop(); assert.ok(!fs.existsSync(path.join(f.data, "db")));
});

test("with a database that cannot be opened the builders say so, and the game is played and saved", async t => {
  const f = await apiFixture(t, { env: { BUILDERS: "1" } }); await until("the database is made", () => fs.existsSync(path.join(f.data, "db", "current.json")) || fs.existsSync(path.join(f.data, "db")));
  assert.equal((await f.get("/api/builder")).status, 200); await f.s.stop();
  fs.rmSync(path.join(f.data, "db"), { recursive: true }); fs.writeFileSync(path.join(f.data, "db"), "not a folder");
  await f.s.start(); const r = await f.get("/api/builder"); assert.equal(r.status, 503); assert.equal((await r.json()).error.code, "STORAGE_UNAVAILABLE");
  await f.action({ type: "chat", text: "still here" }); await until("saved", () => fs.existsSync(f.stateFile) && fs.readFileSync(f.stateFile, "utf8").includes("still here"));
  assert.ok(!(await f.get("/api/builder")).ok);
});
