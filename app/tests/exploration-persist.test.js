// Run from repository root: node --test app/tests/exploration-persist.test.js
// What each hero has explored on a map with vision: it grows as the hero moves and never shrinks, each player's screen is
// sent its own hero's (state.explored), it is saved with the game and comes back after a restart, and it is forgotten when
// the map, the hero, the grid or the vision setup goes, or when the DM says so.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const Exploration = require("../engine/exploration.js");
const ExplorationStore = require("../engine/exploration-store.js");
const { DM, HALL, OTHER, envelope, room, sheet, until, fixture } = require("./darkness-kit.js");

const GRID = { squaresAcross: 20, width: 1000, height: 1000 };
const set = (screen, grid = GRID) => Exploration.decode(screen.state().explored, grid);
const count = (screen, grid) => Exploration.count(set(screen, grid));
const holds = (big, small) => Exploration.encode(Exploration.union(big, small)) === Exploration.encode(big);
const index = (col, row) => row * 20 + col;
const tiny = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAAFklEQVR4nGOsMDrBwMDAxMDAwMDAAAARMgF27jm9cAAAAABJRU5ErkJggg==", "base64"); // a whole 2 x 2 PNG

test("it grows as a hero moves and never shrinks; each hero has its own, the table has them all; the DM is sent none", async t => {
  const f = await fixture(t);
  const { one, two, table } = await f.players();
  const a1 = set(one), b1 = set(two);
  assert.equal(typeof one.state().explored, "string");
  assert.equal(Exploration.count(a1), 200, "Hero A: the 10 x 20 squares left of the wall");
  assert.equal(Exploration.count(b1), 200);
  assert.ok(Exploration.has(a1, index(0, 0)) && !Exploration.has(a1, index(19, 0)));
  assert.ok(Exploration.has(b1, index(19, 0)) && !Exploration.has(b1, index(0, 0)));
  assert.notEqual(one.state().explored, two.state().explored);
  assert.equal(table.state().explored, Exploration.encode(Exploration.union(a1, b1)), "no hero chosen: what the heroes have explored between them");
  assert.equal(count(table), 400);
  // the door opens: Hero A sees into the other half
  await f.config({ type: "save", url: HALL, configuration: room("open") });
  await until("more explored", () => count(one) > 200);
  const a2 = set(one);
  assert.ok(holds(a2, a1));
  // it closes again: the shape is the left half as before, what was seen through the door stays explored
  await f.config({ type: "save", url: HALL, configuration: room("closed") });
  await until("the closed door", () => Math.max(...one.state().sight.see[0].map(p => p.x)) <= 0.5);
  assert.equal(one.state().explored, Exploration.encode(a2), "never less");
  // and walking: each step adds, none takes away
  let last = a2;
  await f.config({ type: "save", url: HALL, configuration: room("open") });
  for (const [x, y] of [[0.475, 0.475], [0.525, 0.525], [0.775, 0.125]]) {
    await f.move("Hero A", x, y);
    await f.sync(one);
    assert.ok(holds(set(one), last), "at " + x + ", " + y);
    last = set(one);
  }
  assert.equal(Exploration.count(last), 400, "by now the whole hall");
  assert.ok(count(two) > 200, "Hero B saw part of the other half through the open door");
  assert.equal(f.watcher.raw.includes('"explored"'), false, "the DM is sent none of it");
  // in the saved game: one key, map url -> hero sheet id -> text
  const saved = await f.saved();
  assert.deepEqual(Object.keys(saved.exploration), ["version", "maps"]);
  assert.deepEqual(Object.keys(saved.exploration.maps), [HALL]);
  assert.deepEqual(Object.keys(saved.exploration.maps[HALL]).sort(), ["hero-00a", "hero-00b"]);
  assert.equal(saved.exploration.maps[HALL]["hero-00a"], Exploration.encode(last));
});

test("a room without vision, and vision switched off, send none and record nothing", async t => {
  const f = await fixture(t, { enabled: false });
  const { one } = await f.players();
  await f.move("Hero A", 0.125, 0.125);
  await f.sync(one);
  assert.equal(one.raw.includes('"explored"'), false);
  assert.equal("exploration" in await f.saved(), false, "nothing explored: the key is not written");
  await f.config({ type: "toggle", url: HALL, enabled: true });
  await until("explored", () => count(one) === 200);
  await f.dm({ type: "map", url: OTHER });
  await f.sync(one);
  assert.equal("explored" in one.state(), false);
  assert.deepEqual(Object.keys((await f.saved()).exploration.maps), [HALL]);
});

test("it survives a restart", async t => {
  const f = await fixture(t);
  let { one } = await f.players();
  await f.config({ type: "save", url: HALL, configuration: room("open") });
  await until("more explored", () => count(one) > 200);
  await f.config({ type: "save", url: HALL, configuration: room("closed") });
  await f.sync(one);
  const before = one.state().explored, file = (await f.saved()).exploration;
  await f.restart();
  one = await f.screen("player", "Player One", "hero-00a");
  assert.equal(one.state().explored, before, "the first view after the start");
  assert.ok(count(one) > 200);
  await f.move("Hero A", 0.225, 0.475);
  await f.sync(one);
  assert.ok(holds(set(one), Exploration.decode(before, GRID)));
  assert.deepEqual((await f.saved()).exploration, file, "nothing new was seen: saved as it was");
  assert.equal(/Saved exploration/.test(f.output), false, "and nothing to warn about");
});

test("the DM can have it forgotten for one map, one hero or everything; a player cannot", async t => {
  const f = await fixture(t);
  const { one, two, table } = await f.players();
  const widen = async () => {
    await f.config({ type: "save", url: HALL, configuration: room("open") });
    await until("more explored", () => count(one) > 200 && count(two) > 200);
    await f.config({ type: "save", url: HALL, configuration: room("closed") });
    await f.sync(one, two, table);
  };
  await widen();
  const wide = [one.state().explored, two.state().explored];
  // a player is refused the way a player is refused any of the DM's actions
  const refused = await f.action({ type: "forgetExploration" }, "Player One", "player");
  assert.deepEqual(refused, await f.action({ type: "initEnd", map: HALL }, "Player One", "player"));
  assert.deepEqual(await f.action({ type: "forgetExploration", map: HALL, heroId: "hero-00a" }, "Player One", "player"), refused);
  await f.sync(one, two);
  assert.deepEqual([one.state().explored, two.state().explored], wide, "nothing was forgotten");
  // one hero: what it sees now is all it has left; the other keeps its own
  await f.dm({ type: "forgetExploration", heroId: "hero-00a" });
  await f.sync(one, two, table);
  assert.equal(count(one), 200);
  assert.equal(two.state().explored, wide[1]);
  // one hero on one map
  await f.dm({ type: "forgetExploration", map: HALL, heroId: "hero-00b" });
  await f.sync(one, two);
  assert.deepEqual([count(one), count(two)], [200, 200]);
  // one map
  await widen();
  await f.dm({ type: "forgetExploration", map: OTHER });
  await f.sync(one, two);
  assert.ok(count(one) > 200, "another map: this one is kept");
  await f.dm({ type: "forgetExploration", map: HALL });
  await f.sync(one, two, table);
  assert.deepEqual([count(one), count(two), count(table)], [200, 200, 400]);
  // everything
  await widen();
  await f.dm({ type: "forgetExploration" });
  await f.sync(one, two);
  assert.deepEqual([count(one), count(two)], [200, 200]);
  // a map or a hero that does not exist: nothing happens
  await widen();
  const kept = one.state().explored;
  await f.dm({ type: "forgetExploration", map: "/content/Lairs/images/no%20such.png" });
  await f.dm({ type: "forgetExploration", heroId: "nobody-01" });
  await f.sync(one);
  assert.equal(one.state().explored, kept);
});

test("it is forgotten with a deleted hero, a changed grid, a cleared vision setup and a campaign reset", async t => {
  const f = await fixture(t);
  const { one, two } = await f.players();
  // the door opened and closed again, as the editor saves it: with the grid alignment the map has
  const widen = async grid => {
    await f.config({ type: "save", url: HALL, configuration: { ...room("open"), ...(grid ? { grid } : {}) } });
    await until("the open door", () => one.state().sight.see[0].some(p => p.x > 0.9));
    await f.config({ type: "save", url: HALL, configuration: { ...room("closed"), ...(grid ? { grid } : {}) } });
    await until("the closed door", () => one.state().sight.see[0].every(p => p.x <= 0.5));
  };
  // only what is seen now is left when the DM's forgetting changes nothing more
  const onlyNow = async (screen, grid, what) => {
    await f.sync(screen);
    const text = screen.state().explored;
    Exploration.decode(text, grid);
    await f.dm({ type: "forgetExploration", map: HALL });
    await f.sync(screen);
    assert.equal(screen.state().explored, text, what);
  };
  // a deleted hero
  await widen();
  assert.deepEqual(Object.keys((await f.saved()).exploration.maps[HALL]).sort(), ["hero-00a", "hero-00b"]);
  await f.dm({ type: "sheetDelete", id: "hero-00b" });
  await f.sync(one, two);
  assert.deepEqual(Object.keys((await f.saved()).exploration.maps[HALL]), ["hero-00a"]);
  assert.ok(count(one) > 200, "the other hero's is kept");
  // squares across changed: the squares are other squares now
  await f.dm({ type: "grid", url: HALL, cols: 25 });
  const g25 = { squaresAcross: 25, width: 1000, height: 1000 };
  await until("the new grid", () => count(one, g25) > 0);
  await onlyNow(one, g25, "squares across");
  // the same number again changes nothing
  await widen();
  const wide = one.state().explored;
  await f.dm({ type: "grid", url: HALL, cols: 25 });
  await f.sync(one);
  assert.equal(one.state().explored, wide);
  // the grid lined up with the art, and that alignment reset
  const alignment = { squareSizePx: 40, offsetXPx: 10, offsetYPx: 0 }, aligned = { width: 1000, height: 1000, ...alignment };
  await f.config({ type: "save", url: HALL, configuration: { ...room("closed"), grid: alignment } });
  await until("the aligned grid", () => count(one, aligned) > 0);
  await onlyNow(one, aligned, "aligned");
  const narrowAligned = count(one, aligned);
  await widen(alignment);
  assert.ok(count(one, aligned) > narrowAligned, "the door, saved with the same alignment: kept");
  await f.config({ type: "resetGrid", url: HALL });
  await until("the grid reset", () => count(one, g25) > 0);
  await onlyNow(one, g25, "alignment reset");
  // walls and doors saved again with the same grid: kept
  const narrow = count(one, g25);
  await widen();
  assert.ok(count(one, g25) > narrow);
  // the vision setup cleared: nothing is left of the map
  await f.config({ type: "clear", url: HALL });
  await f.sync(one);
  assert.equal("explored" in one.state(), false);
  assert.equal("exploration" in await f.saved(), false);
  // a campaign reset starts it over
  await f.config({ type: "save", url: HALL, configuration: room("closed") });
  await f.config({ type: "toggle", url: HALL, enabled: true });
  await widen();
  await f.dm({ type: "campaignReset" });
  await f.sync(one);
  await onlyNow(one, g25, "campaign reset");
});

test("the store starts a hero's set anew by itself when the grid no longer matches", () => {
  const other = { squaresAcross: 25, width: 1000, height: 1000 };
  let store = ExplorationStore.record(ExplorationStore.reset(), { map: HALL, heroId: "hero-00a", grid: GRID, squares: [1, 2, 3] });
  assert.equal(Exploration.count(ExplorationStore.get(store, { map: HALL, heroId: "hero-00a", grid: other })), 0, "read with another grid: nothing");
  store = ExplorationStore.record(store, { map: HALL, heroId: "hero-00a", grid: other, squares: [7] });
  assert.equal(store.replaced, true);
  assert.equal(Exploration.encode(ExplorationStore.get(store, { map: HALL, heroId: "hero-00a", grid: other })), Exploration.encode(Exploration.add(Exploration.empty(other), [7])));
});

test("it is forgotten with a deleted map", async t => {
  const f = await fixture(t);
  const one = await f.screen("player", "Player One", "hero-00a");
  const up = await fetch(f.base + "/api/map-upload", { method: "POST", headers: { ...DM, "X-Map-Name": "Cellar" }, body: tiny });
  assert.equal(up.status, 200, await up.clone().text());
  const cellar = (await up.json()).url;
  await f.config({ type: "save", url: cellar, configuration: envelope(cellar, { ambient: "dim" }) });
  await f.config({ type: "toggle", url: cellar, enabled: true });
  await f.dm({ type: "map", url: cellar });
  await until("the cellar is explored", () => one.state().sight.map === cellar && typeof one.state().explored === "string");
  assert.deepEqual(Object.keys((await f.saved()).exploration.maps).sort(), [HALL, cellar].sort());
  const r = await fetch(f.base + "/api/map-manage", { method: "POST", headers: { ...DM, "Content-Type": "application/json" }, body: JSON.stringify({ type: "delete", url: cellar }) });
  assert.equal(r.status, 204, await r.text());
  // the deletion saves at once: the file on disk no longer holds the map
  assert.deepEqual(Object.keys(JSON.parse(fs.readFileSync(f.file, "utf8")).exploration.maps), [HALL]);
  await until("back in the hall", () => one.state().sight.map === HALL && count(one) > 0);
});

test("saved exploration that cannot be read is left out with one warning and play goes on", async t => {
  const f = await fixture(t);
  let { one, two } = await f.players();
  const saved = await f.saved(), good = saved.exploration.maps[HALL];
  const start = async exploration => {
    await f.stop();
    fs.writeFileSync(f.file, JSON.stringify(exploration === undefined ? (({ exploration, ...rest }) => rest)(saved) : { ...saved, exploration }));
    await f.start();
    f.watcher = await f.screen("dm", "Test DM");
    one = await f.screen("player", "Player One", "hero-00a"); two = await f.screen("player", "Player Two", "hero-00b");
  };
  const warnings = () => (f.output.match(/Saved exploration/g) || []).length;
  // parts of it are wrong: a broken text, a hero and a map that do not exist. Hero B's good entry is kept.
  const wider = Exploration.encode(Exploration.add(Exploration.decode(good["hero-00b"], GRID), [0]));
  await start({ version: 1, maps: { [HALL]: { "hero-00a": "E1:20:20:not this", "hero-00b": wider, "ghost-001": good["hero-00a"] }, "/content/Lairs/images/gone.png": good, [OTHER]: "not a table" } });
  assert.equal(warnings(), 1, f.output);
  assert.match(f.output, /4 part\(s\)/);
  assert.equal(count(one), 200, "Hero A starts over from what it sees");
  assert.equal(two.state().explored, wider, "Hero B's was good and is used");
  await f.move("Hero A", 0.125, 0.125);
  await f.sync(one, two);
  assert.equal(count(one), 200);
  assert.deepEqual(Object.keys((await f.saved()).exploration.maps[HALL]).sort(), ["hero-00a", "hero-00b"], "saved again without the bad parts");
  // not a store at all, in several ways
  for (const bad of ["nonsense", 7, [], { version: 2, maps: {} }, { version: 1 }, { version: 1, maps: [] }]) {
    await start(bad);
    assert.equal(warnings(), 1, JSON.stringify(bad) + ": " + f.output);
    assert.deepEqual([count(one), count(two)], [200, 200]);
    await f.sync(one);
  }
  // a save from before exploration was kept has no such key
  await start(undefined);
  assert.equal(warnings(), 0, f.output);
  assert.deepEqual([count(one), count(two)], [200, 200]);
  assert.deepEqual(Object.keys((await f.saved()).exploration.maps[HALL]).sort(), ["hero-00a", "hero-00b"]);
});

test("when the store refuses, the game goes on: more squares than it holds, more heroes than it holds", async t => {
  const f = await fixture(t);
  const { one } = await f.players();
  // 250 squares a side: the store holds 120
  await f.config({ type: "save", url: HALL, configuration: { ...room("closed"), grid: { squareSizePx: 4, offsetXPx: 0, offsetYPx: 0 } } });
  await until("no explored", () => !("explored" in one.state()));
  assert.equal(one.state().sight.see.length, 1, "what is seen now is still sent");
  await f.move("Hero A", 0.126, 0.126);
  await f.move("Hero A", 0.226, 0.326);
  await f.sync(one);
  assert.equal((f.output.match(/Exploration is not recorded/g) || []).length, 1, "said once: " + f.output);
  assert.equal("exploration" in await f.saved(), false);
  await f.config({ type: "resetGrid", url: HALL });
  await until("explored again", () => count(one) === 200);
  // 41 heroes in one room: the store holds 40 for a map
  for (let i = 0; i < 39; i++) await f.dm({ type: "sheet", owner: "Player One", sheet: sheet("crowd-" + String(i).padStart(3, "0"), "Crowd " + i) });
  await f.sync(one, f.watcher);
  const heroes = f.watcher.state().sheets.filter(s => !s.role).length, placed = f.watcher.state().tokens.filter(k => k.map === HALL).length;
  assert.deepEqual([heroes, placed], [41, 41]);
  const kept = Object.keys((await f.saved()).exploration.maps[HALL]);
  assert.equal(kept.length, ExplorationStore.LIMITS.heroesPerMap);
  assert.equal((f.output.match(/Exploration is not recorded.*40 heroes per map/g) || []).length, 1, f.output);
  await f.move("Hero A", 0.125, 0.125);
  await f.sync(one);
  assert.equal(count(one), 200, "and the game goes on");
});
