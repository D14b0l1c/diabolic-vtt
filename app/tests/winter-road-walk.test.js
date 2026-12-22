"use strict";
// The DM guide's walk from the Sanctum to the Archives can be done through exits, up either side of the star.
const test = require("node:test"), assert = require("node:assert/strict"), fs = require("node:fs"), path = require("node:path");
const exits = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "..", "campaigns", "winter-wonderland", "content", "map-exits.json"), "utf8")).exits;
const step = (from, to) => assert.ok(exits.some(e => e.map.startsWith(from) && e.to.startsWith(to)), `map ${from} leads to map ${to}`);
const walk = maps => maps.slice(1).forEach((to, i) => step(maps[i], to));

test("the right side and the left side of the star both reach the Entrance Courtyard", () => {
  walk(["00", "29", "26", "24", "02"]);
  walk(["00", "29", "26", "28", "25", "02"]);
});

test("no arrival is inside an exit of the map it is on", () => {
  for (const e of exits.filter(e => e.arrive)) for (const x of e.arrive.x) for (const y of e.arrive.y)
    for (const o of exits.filter(o => o.map === e.to)) assert.ok(!(x >= o.area[0] && x <= o.area[2] && y >= o.area[1] && y <= o.area[3]), `${e.map}: ${e.name} arrives in ${o.name}`);
});

test("every one of the ten road ends of the crossroads leads to a star road, and each of the five leads back", () => {
  const out = exits.filter(e => e.map.startsWith("29 ") && !e.to.startsWith("00"));
  assert.equal(out.length, 10);
  for (const road of ["24", "25", "26", "27", "28"]) {
    assert.equal(out.filter(e => e.to.startsWith(road)).length, 2, `both ends of the road of map ${road}`);
    step(road, "29");
  }
});
