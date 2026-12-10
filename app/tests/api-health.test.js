// Run from repository root: node --test app/tests/api-health.test.js
// GET /api/health and GET /api/version answer anybody (no DM screen needed). Health turns 503 while the game cannot be saved
// and back to 200 after the next good save; version says which build runs. The image asks /api/health in its HEALTHCHECK.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { apiFixture, until } = require("./api-test-kit.js");

test("health answers without a DM and reports screens and saves", async t => {
  const f = await apiFixture(t);
  let r = await f.get("/api/health");
  assert.equal(r.status, 200);
  assert.match(r.headers.get("content-type"), /application\/json/);
  let h = await r.json();
  assert.equal(h.ok, true);
  assert.equal(h.lastSaveOk, true);
  assert.ok(Number.isInteger(h.uptimeS) && h.uptimeS >= 0);
  assert.equal(h.clients, 0);
  assert.equal(h.dmConnected, false);
  assert.ok(h.lastSaveAt === null || !Number.isNaN(Date.parse(h.lastSaveAt)));

  await f.screen("player", "Player One");
  h = await (await f.get("/api/health")).json();
  assert.equal(h.clients, 1);
  assert.equal(h.dmConnected, false);
  await f.screen("dm", "Test DM");
  h = await (await f.get("/api/health")).json();
  assert.equal(h.clients, 2);
  assert.equal(h.dmConnected, true);

  await f.action({ type: "chat", text: "a saved line" }, "Player One", "player");
  h = await until("a good save is reported", async () => { const v = await (await f.get("/api/health")).json(); return v.lastSaveAt && v; });
  assert.equal(h.ok, true);
});

test("health is 503 while the game cannot be saved, and 200 again after a good save", async t => {
  const f = await apiFixture(t);
  // the save is written to state.json.tmp first: a folder in its place makes every save fail
  const blocker = f.stateFile + ".tmp";
  fs.mkdirSync(blocker);
  await f.action({ type: "chat", text: "this save fails" }, "Player One", "player");
  const bad = await until("health turns 503", async () => { const r = await f.get("/api/health"); return r.status === 503 && r; });
  const h = await bad.json();
  assert.equal(h.ok, false);
  assert.equal(h.lastSaveOk, false);
  fs.rmSync(blocker, { recursive: true, force: true });
  // the failed save is tried again on its own a moment later
  await until("health is 200 again", async () => (await f.get("/api/health")).status === 200);
  const good = await (await f.get("/api/health")).json();
  assert.equal(good.ok, true);
  assert.equal(good.lastSaveOk, true);
  assert.ok(JSON.parse(fs.readFileSync(f.stateFile, "utf8")).chat.some(e => e.text === "this save fails"));
});

const VERSION = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "package.json"), "utf8")).version;

test("version answers without a DM with app, version, build, api, node and campaign", async t => {
  const f = await apiFixture(t, { env: { APP_VERSION: VERSION + "+test", APP_BUILD: "", GAME_TITLE: "Test Campaign" } });
  const r = await f.get("/api/version");
  assert.equal(r.status, 200);
  assert.match(r.headers.get("content-type"), /application\/json/);
  assert.equal(r.headers.get("cache-control"), "no-store");
  assert.deepEqual(await r.json(), { app: "diabolic-vtt", version: VERSION, build: "test", api: "1", node: process.version, campaign: "Test Campaign" });
});

test("version without APP_VERSION is package.json's, with no build", async t => {
  const f = await apiFixture(t, { env: { APP_VERSION: "", APP_BUILD: "" } });
  const v = await (await f.get("/api/version")).json();
  assert.equal(v.version, VERSION);
  assert.equal(v.build, null);
  assert.equal(v.api, "1");
  assert.equal(typeof v.campaign, "string");
});

test("the image checks its health on /api/health and is told its version at build", () => {
  const docker = fs.readFileSync(path.join(__dirname, "..", "Dockerfile"), "utf8");
  assert.match(docker, /^HEALTHCHECK .*\\\n\s+CMD node -e ".*fetch\('http:\/\/127\.0\.0\.1:'\+\(process\.env\.PORT\|\|3000\)\+'\/api\/health'\)/m);
  assert.match(docker, /^ARG APP_VERSION=/m);
  assert.match(docker, /APP_VERSION=\$APP_VERSION/);
  assert.match(docker, /^COPY package\.json /m, "the version source is in the image");
});
