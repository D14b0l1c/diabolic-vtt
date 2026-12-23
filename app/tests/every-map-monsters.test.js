"use strict";
// Winter Wonderland: the first time a group comes into a map with a creature of its own, that creature is there, one or two
// for each hero going (1d4 halved), at least one. The Sanctum of the First Star and the maps no creature is assigned to get none.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const Encounters = require("../engine/encounters.js");

const pack = path.join(__dirname, "..", "..", "campaigns", "winter-wonderland");
const skip = !fs.existsSync(path.join(pack, "content", "encounters.json")) && "no Winter Wonderland pack";
const NONE = ["00 Sanctum of the First Star", "01 Winter Wonderland Village", "08 Eldrivar's Study", "15 Underground Passage", "Archives of Eternal Winter"];

test("every map of the pack has a creature of its own, but for the ones the notes give none", { skip }, () => {
  const names = fs.readdirSync(path.join(pack, "Lairs", "images")).filter(f => / map\.\w+$/.test(f)).map(f => f.replace(/ map\.\w+$/, ""));
  const data = Encounters.normalize(JSON.parse(fs.readFileSync(path.join(pack, "content", "encounters.json"), "utf8")), n => names.includes(n) ? n : "", m => assert.fail(m));
  assert.deepEqual(names.filter(n => !Encounters.tableFor(data, n)).sort(), [...NONE].sort());
  for (const t of data.tables) {
    assert.ok(fs.existsSync(path.join(pack, decodeURIComponent(t.token.replace(/^\/content\//, "")))), t.creature + ": its token picture");
    assert.ok(fs.existsSync(path.join(pack, "content", "monster-profiles", t.creature + ".json")), t.creature + ": its profile");
    for (const [name, m] of Object.entries(t.maps)) for (let d = 1; d <= t.dice.encounter; d++) {
      const rolled = Encounters.generate(t, name, { heroes: 1 }, n => Math.min(n, d));
      assert.ok(rolled.count >= 1 && rolled.squares.length === rolled.count, name + ": at least one");
      if (m.once) assert.equal(rolled.group === "ambush", false, name + ": a room's creatures are not lying in ambush");
    }
  }
});
