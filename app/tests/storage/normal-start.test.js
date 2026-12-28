// Run from repository root: node --test app/tests/storage/normal-start.test.js
// The database is not connected to the game: a normal start loads none of it, makes no db folder and prints no warning.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { execFileSync } = require("node:child_process");
const { apiFixture } = require("../api-test-kit.js");
const { folder } = require("./storage-kit.js");

// Loaded before the program: writes down every request for node:sqlite, a worker thread or a file of the database (app/storage without legacy/, which keeps today's files).
const WATCH = `"use strict";
const fs = require("node:fs"), Module = require("node:module"), real = Module._load, get = process.getBuiltinModule;
const seen = id => { if (/^(node:)?sqlite$|worker_threads$|storage[\\\\/](?!legacy[\\\\/])/.test(id)) fs.appendFileSync(process.env.WATCH_FILE, id + "\\n"); };
Module._load = function (id, ...rest) { seen(String(id)); return real.call(this, id, ...rest); };
if (get) process.getBuiltinModule = id => { seen(String(id)); return get.call(process, id); };
fs.appendFileSync(process.env.WATCH_FILE, "watching\\n");
`;

test("a normal start makes no db folder and loads neither node:sqlite nor the database's modules, whatever the environment says", async t => {
  const dir = folder(t), watch = path.join(dir, "watch.js"), log = path.join(dir, "log");
  fs.writeFileSync(watch, WATCH);
  const env = { NODE_OPTIONS: "--require " + JSON.stringify(watch), WATCH_FILE: log, STORAGE: "sqlite", STORAGE_BACKEND: "sqlite", DATABASE: "sqlite", EXPERIMENTAL_DATABASE: "0" };
  execFileSync(process.execPath, ["-e", "require(" + JSON.stringify(path.join(__dirname, "../../storage/sqlite/probe.js")) + ").probe()"], { env: { ...process.env, ...env }, stdio: "ignore" });
  assert.match(fs.readFileSync(log, "utf8"), /node:sqlite/, "the watch sees it when it is loaded");
  fs.unlinkSync(log);
  const f = await apiFixture(t, { env });
  await f.screen("dm", "Test DM");
  await f.action({ type: "chat", text: "hello" });
  assert.equal((await f.get("/api/health")).status, 200);
  assert.equal(fs.readFileSync(log, "utf8"), "watching\n");
  assert.ok(!fs.existsSync(path.join(f.data, "db")));
  assert.doesNotMatch(f.s.output, /sqlite|ExperimentalWarning/i);
});
