// Run from repository root: node --test app/tests/play-powers-calls.test.js
// The server calls the powers engine (engine/play-powers.js) by name: every name it calls is a function the engine has.
// Repelling Blast once called a push the engine never had, and every Eldritch Blast of that warlock was answered with an error.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const server = fs.readFileSync(path.join(__dirname, "..", "server.js"), "utf8");
const called = (source, name) => [...new Set([...source.matchAll(new RegExp("(?<![A-Za-z_$.])" + name + "\\.([A-Za-z_$]+)\\(", "g"))].map(m => m[1]))].sort();

test("every function the server calls on the powers engine exists", () => {
  const PlayPowers = require("../engine/play-powers.js"), engine = PlayPowers.create({});
  const onEngine = called(server, "Powers"), onModule = called(server, "PlayPowers");
  assert.ok(onEngine.length > 20, "the calls are found: " + onEngine.join(", "));
  assert.deepEqual(onEngine.filter(n => typeof engine[n] !== "function"), [], "called on the engine the server made");
  assert.deepEqual(onModule.filter(n => typeof PlayPowers[n] !== "function"), [], "called on the module");
  for (const [name, file] of [["HandSpells", "hand-spells.js"], ["EncounterPlay", "encounter-play.js"], ["HeroOptions", "hero-options.js"], ["HeroSpells", "hero-spells.js"]]) {
    const mod = require("../engine/" + file);
    assert.deepEqual(called(server, name).filter(n => typeof mod[n] !== "function"), [], name + " (engine/" + file + ")");
  }
});

test("Repelling Blast pushes with the server's own push, the one the powers engine is given", () => {
  assert.match(server, /includes\("repelling-blast"\)\) pushAway\(token, target, 10\);/);
  assert.match(server, /^function pushAway\(from, m, feet\) \{/m);
  assert.match(server, /push: pushAway,/);
});
