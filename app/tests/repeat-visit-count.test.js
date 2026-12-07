const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const crypto = require("node:crypto");
const source = fs.readFileSync(path.join(__dirname, "../server.js"), "utf8");

function fixture() {
  const map = "/lair", hall = "/hall", lair = "Test lair";
  const monster = { name: "Creature", lair: "/content/Test%20lair.md" };
  const hero = { id: "hero-1", name: "Hero", room: map };
  const state = { sheets: [hero], tokens: [], grid: {}, init: {}, visits: {}, campaign: {}, expedition: null, map };
  const messages = [];
  const start = source.indexOf('case "embark":');
  const end = source.indexOf("// ----- initiative -----", start);
  const run = vm.runInNewContext("(function(a, dm = true) { switch(a.type) {" + source.slice(start, end) + "} })", {
    state, crypto, who: "DM", catalog: () => ({
      maps: [{ url: map, name: lair, note: monster.lair, cols: 20 }, { url: hall }],
      monsters: [monster]
    }),
    validMap: url => url === map || url === hall, monsterL: () => 1,
    num: () => 1, d: () => 1, profileOf: () => ({}),
    Scaling: { build: () => ({ hp: 10, ac: 12, atk: 2, attacks: 1, dmg: "1d6", dc: 10 }) },
    lairTwists: () => [{ lo: 1, hi: 2, text: "First twist" }, { lo: 3, hi: 4, text: "Second twist" }, { lo: 5, hi: 6, text: "Third twist" }],
    putSheetToken() {}, chat: entry => messages.push(entry.text)
  });
  const build = () => run({ type: "encounter", map, monster: monster.name });
  const open = () => run({ type: "lairGroupOpen", map, monster: monster.name, members: [hero.id], manual: true });
  return { state, hero, map, hall, lair, monster, run, build, open, messages };
}

test("first build counts one, rebuilding inside does not increment, and group re-entry counts two", () => {
  const f = fixture();
  f.build();
  assert.equal(f.state.visits[f.lair].count, 1);
  assert.deepEqual(Array.from(f.state.visits[f.lair].twists), [0]);
  f.build();
  assert.equal(f.state.visits[f.lair].count, 1);
  assert.deepEqual(Array.from(f.state.visits[f.lair].twists), [0]);
  assert.doesNotMatch(f.messages.at(-1), /Repeat visit/);
  // Simulate cleanup and the hero returning to the hall before opening the lair again.
  f.state.tokens = [];
  f.hero.room = f.hall;
  f.open();
  assert.equal(f.hero.room, f.map);
  assert.equal(f.state.visits[f.lair].count, 2);
  assert.deepEqual(Array.from(f.state.visits[f.lair].twists), [1]);
  assert.match(f.messages.at(-1), /Repeat visit #2/);
  f.build();
  assert.equal(f.state.visits[f.lair].count, 2);
  assert.deepEqual(Array.from(f.state.visits[f.lair].twists), [0]);
  assert.doesNotMatch(f.messages.at(-1), /Repeat visit #3/);
});

test("separate Devil's Die embark records entry for exactly one encounter build", () => {
  const f = fixture();
  f.build();
  f.state.tokens = [];
  f.hero.room = f.hall;
  const dest = { n: 1, map: f.map, monster: f.monster.name, built: false,
    groups: [{ heroes: [f.hero.id], d4: 1, d6: 1 }] };
  f.state.expedition = { dest: [dest] };
  f.run({ type: "embark", n: 1 });
  assert.equal(f.hero.room, f.map);
  assert.equal(f.state.visits[f.lair].count, 1);
  f.build();
  assert.equal(f.state.visits[f.lair].count, 2);
  assert.deepEqual(Array.from(f.state.visits[f.lair].twists), [1]);
  assert.equal(dest.built, true);
  assert.equal(dest.enteredForBuild, undefined);
  f.build();
  assert.equal(f.state.visits[f.lair].count, 2);
});

test("campaign reset still clears counted visits", () => {
  const start = source.indexOf('case "campaignReset":');
  const end = source.indexOf('case "campaign":', start);
  const run = vm.runInNewContext("(function(a, dm, state) { switch(a.type) {" + source.slice(start, end) + "} })", {
    fs: { writeFileSync() {} }, path, DATA: "/test",
    catalog: () => ({ maps: [{ url: "/hall" }] }),
    putSheetToken() {}, broadcast() {}, chat() {}
  });
  for (const heroes of ["keep", "delete"]) {
    const state = { visits: { "Test lair": { count: 2, twists: [1] } }, sheets: [], tokens: [] };
    run({ type: "campaignReset", heroes }, true, state);
    assert.equal(Object.keys(state.visits).length, 0);
  }
});
