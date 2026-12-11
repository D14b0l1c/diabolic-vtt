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
  let twistRoll = 1;
  const start = source.indexOf("function act(a)"), end = source.indexOf("// ---------- http ----------", start);
  const act = vm.runInNewContext(source.slice(start, end) + "\nact", {
    state, crypto, clean: value => value || "", save() {}, broadcastState() {}, catalog: () => ({
      maps: [{ url: map, name: lair, note: monster.lair, cols: 20 }, { url: hall }],
      monsters: [monster]
    }),
    validMap: url => url === map || url === hall, monsterL: () => 1,
    num: () => 1, d: sides => sides === 6 ? twistRoll : 1, profileOf: () => ({}),
    Scaling: { build: () => ({ hp: 10, ac: 12, atk: 2, attacks: 1, dmg: "1d6", dc: 10 }) },
    lairTwists: () => [{ lo: 1, hi: 2, text: "First twist" }, { lo: 3, hi: 4, text: "Second twist" }, { lo: 5, hi: 6, text: "Third twist" }],
    putSheetToken() {}, chat: entry => messages.push(entry.text)
  });
  const run = a => act({ ...a, role: "dm", who: "DM" });
  const build = () => run({ type: "encounter", map, monster: monster.name });
  const open = () => run({ type: "lairGroupOpen", map, monster: monster.name, members: [hero.id], manual: true });
  const move = (id, url) => run({ type: "room", id, url });
  return { state, hero, map, hall, lair, monster, run, build, open, move, messages, setTwist: roll => { twistRoll = roll; } };
}

// the page's own reader of a refused request (app.js), which the dialog uses
const appSource = fs.readFileSync(path.join(__dirname, "../client/app.js"), "utf8");
const refusalText = vm.runInNewContext(appSource.slice(appSource.indexOf("async function refusalText(r)"), appSource.indexOf("\n}\n", appSource.indexOf("async function refusalText(r)")) + 3) + "refusalText", {});

test("first build counts one and rebuilding inside does not increment or advance twists", () => {
  const f = fixture();
  f.build();
  assert.equal(f.state.visits[f.lair].count, 1);
  assert.equal(f.state.visits[f.lair].open, true);
  assert.deepEqual(Array.from(f.state.visits[f.lair].twists), [0]);
  f.build();
  assert.equal(f.state.visits[f.lair].count, 1);
  assert.deepEqual(Array.from(f.state.visits[f.lair].twists), [0]);
  assert.doesNotMatch(f.messages.at(-1), /Repeat visit/);
});

test("plain room changes and a plain encounter build count a real repeat", () => {
  const f = fixture();
  f.build();
  f.move(f.hero.id, f.hall);
  assert.equal(f.state.visits[f.lair].open, false);
  f.move(f.hero.id, f.map);
  assert.equal(f.state.visits[f.lair].open, false);
  f.build();
  assert.equal(f.state.visits[f.lair].count, 2);
  assert.equal(f.state.visits[f.lair].open, true);
  assert.deepEqual(Array.from(f.state.visits[f.lair].twists), [1]);
  assert.match(f.messages.at(-1), /Repeat visit #2/);
  f.build();
  assert.equal(f.state.visits[f.lair].count, 2);
  assert.doesNotMatch(f.messages.at(-1), /Repeat visit #3/);
});

test("returning via lairGroupOpen counts a repeat and advances its twist", () => {
  const f = fixture();
  f.build();
  f.move(f.hero.id, f.hall);
  f.state.tokens = [];
  f.open();
  assert.equal(f.hero.room, f.map);
  assert.equal(f.state.visits[f.lair].count, 2);
  assert.equal(f.state.visits[f.lair].open, true);
  assert.deepEqual(Array.from(f.state.visits[f.lair].twists), [1]);
});

test("one departing hero does not close a visit, but the last departing hero does", () => {
  const f = fixture();
  f.state.sheets.push({ id: "hero-2", name: "Second", room: f.map });
  f.build();
  f.move(f.hero.id, f.hall);
  assert.equal(f.state.visits[f.lair].open, true);
  f.move("hero-2", f.hall);
  assert.equal(f.state.visits[f.lair].open, false);
  f.move(f.hero.id, f.map);
  f.build();
  assert.equal(f.state.visits[f.lair].count, 2);
});

test("whole-party room changes and hero deletion close a vacated lair", () => {
  const f = fixture();
  f.build();
  f.run({ type: "map", url: f.hall });
  assert.equal(f.state.visits[f.lair].open, false);
  f.run({ type: "map", url: f.map });
  f.build();
  assert.equal(f.state.visits[f.lair].count, 2);
  f.run({ type: "sheetDelete", id: f.hero.id });
  assert.equal(f.state.visits[f.lair].open, false);
});

test("separate Devil's Die embark and build count a real repeat exactly once", () => {
  const f = fixture();
  f.build();
  f.move(f.hero.id, f.hall);
  f.state.tokens = [];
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
  f.build();
  assert.equal(f.state.visits[f.lair].count, 2);
});

test("campaign reset still clears counted visits", () => {
  const start = source.indexOf('case "campaignReset":');
  const end = source.indexOf('case "campaign":', start);
  const run = vm.runInNewContext("(function(a, dm, state) { switch(a.type) {" + source.slice(start, end) + "} })", {
    fs: { writeFileSync() {} }, path, DATA: "/test", GAME_DIR: "/test",
    catalog: () => ({ maps: [{ url: "/hall" }] }),
    putSheetToken() {}, broadcast() {}, chat() {}
  });
  for (const heroes of ["keep", "delete"]) {
    const state = { visits: { "Test lair": { count: 2, twists: [1] } }, sheets: [], tokens: [] };
    run({ type: "campaignReset", heroes }, true, state);
    assert.equal(Object.keys(state.visits).length, 0);
  }
});


test("already built expedition group rejects instead of reporting success; dialog displays server reason", async () => {
  const f = fixture();
  const dest = { n: 1, map: f.map, monster: f.monster.name, built: false,
    groups: [{ heroes: [f.hero.id], d4: 1, d6: 1 }] };
  f.state.expedition = { dest: [dest] };
  const elements = {
    "#lairGroupMap": { value: f.map },
    "#lairGroupMembers": { querySelectorAll: () => [{ value: f.hero.id }] },
    "#lairGroupStatus": { textContent: "" },
    "#lairGroupOpen": { disabled: false },
    "#lairGroupCreate": { open: true }
  };
  const jumps = [], responses = [];
  const client = fs.readFileSync(path.join(__dirname, "../client/lair-groups.js"), "utf8");
  const message = "This expedition encounter has already been built. Open the existing lair group instead.";
  // Use the production action and the same HTTP status/text contract as /api/action.
  vm.runInNewContext(client, {
    $: selector => elements[selector], isDM: () => true, confirm: () => true, refusalText,
    catalog: { maps: [{ url: f.map, note: f.monster.lair }], monsters: [f.monster] },
    state: f.state, jumpTo: url => jumps.push(url),
    send: async action => {
      try { f.run(action); responses.push(204); return { ok: true }; }
      catch (e) { responses.push(400); return { ok: false, text: async () => e.message }; }
    }
  });
  await elements["#lairGroupOpen"].onclick();
  assert.equal(dest.built, true);
  assert.equal(elements["#lairGroupStatus"].textContent, "Group created. Their players now see this lair.");
  assert.equal(elements["#lairGroupCreate"].open, false);
  assert.equal(elements["#lairGroupOpen"].disabled, false);
  assert.deepEqual(jumps, [f.map]);
  const before = JSON.stringify(f.state);
  elements["#lairGroupCreate"].open = true;
  await elements["#lairGroupOpen"].onclick();
  assert.equal(elements["#lairGroupStatus"].textContent, message);
  assert.equal(elements["#lairGroupCreate"].open, true);
  assert.equal(elements["#lairGroupOpen"].disabled, false);
  assert.deepEqual(jumps, [f.map]);
  assert.deepEqual(responses, [204, 400]);
  assert.equal(JSON.stringify(f.state), before);
  f.move(f.hero.id, f.hall);
  assert.throws(() => f.open(), { message });
});

test("same open visit accumulates distinct twists in first-seen order", () => {
  const f = fixture();
  f.setTwist(3);
  f.build();
  f.setTwist(1);
  f.build();
  assert.deepEqual(Array.from(f.state.visits[f.lair].twists), [1, 0]);
  f.setTwist(3);
  f.build();
  assert.deepEqual(Array.from(f.state.visits[f.lair].twists), [1, 0]);
  assert.equal(f.state.visits[f.lair].count, 1);
  assert.match(f.messages.at(-1), /Twist: Second twist/);
  assert.doesNotMatch(f.messages.at(-1), /First twist/);
});

test("real repeat avoids every twist from the previous visit and starts fresh history", () => {
  for (const repeatedRoll of [1, 3]) {
    const f = fixture();
    f.build();
    f.setTwist(3);
    f.build();
    assert.deepEqual(Array.from(f.state.visits[f.lair].twists), [0, 1]);
    f.move(f.hero.id, f.hall);
    f.move(f.hero.id, f.map);
    f.setTwist(repeatedRoll);
    f.build();
    assert.equal(f.state.visits[f.lair].count, 2);
    assert.deepEqual(Array.from(f.state.visits[f.lair].twists), [2]);
    assert.match(f.messages.at(-1), /Twist: Third twist/);
    f.setTwist(1);
    f.build();
    assert.deepEqual(Array.from(f.state.visits[f.lair].twists), [2, 0]);
    assert.equal(f.state.visits[f.lair].count, 2);
    f.move(f.hero.id, f.hall);
    f.move(f.hero.id, f.map);
    f.build();
    assert.equal(f.state.visits[f.lair].count, 3);
    assert.deepEqual(Array.from(f.state.visits[f.lair].twists), [1]);
  }
});
