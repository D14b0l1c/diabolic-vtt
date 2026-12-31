// Run from repository root: node --test app/tests/storage/play-homebrew-all.test.js
// A server that plays from its database: installed homebrew is in every game, also one that is begun or copied, and what a DM switched off
// for a game stays off, also in its copy and after a restart (engine/workshop-library.js).
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { ALL, host, until } = require("./play-workshop-kit.js");
const W = "/api/v1/workshop";

const pack = (id, author) => ({ format: "diabolic-vtt-homebrew", schemaVersion: 1, source: { id, author }, packVersion: "1.0.0", ruleset: "5e-2014", license: { id: "CC0-1.0", redistribution: "allowed" }, entries: [{ kind: "item", id: "thing-" + id, name: "Thing of " + author, data: { text: "It hums." } }] });

test("played from the database: every game has the installed homebrew, and a switched off collection stays off", { timeout: 300000 }, async t => {
  const h = await host(t, { env: { ...ALL, GAME_STORAGE: "auto" } });
  const inGame = async () => (await h.good(W + "/sources")).sources.filter(c => c.inGame).map(c => c.creator).sort();
  const one = await h.install(pack("harbor", "Harbor Lab")), two = await h.install(pack("tide", "Tide Shop"));
  assert.deepEqual(await inGame(), ["Harbor Lab", "Tide Shop"]);
  assert.equal((await h.use([two.releaseId])).status, 200); assert.ok(one);
  await h.stop(); await h.start(); assert.deepEqual(await inGame(), ["Tide Shop"]);

  const copy = await h.good("/api/games/main/duplicate", { name: "Copy" });
  h.key = copy.dmKey; await h.good("/api/games/" + copy.game.id + "/resume", {}); await h.join();
  assert.deepEqual(await inGame(), ["Tide Shop"], "the copy");

  const [campaign] = await h.good("/api/library/campaigns"), made = await h.good("/api/games", { campaign: campaign.ref, name: "Fresh" });
  h.key = made.dmKey; await h.join();
  await until("the new game has them", async () => (await inGame()).length === 2);
  assert.deepEqual(await inGame(), ["Harbor Lab", "Tide Shop"]);
});
