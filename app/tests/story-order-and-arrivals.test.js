// Run from repository root: node --test app/tests/story-order-and-arrivals.test.js
// Found in play: a later part of the story asked for first, a road that brought more creatures than the campaign allows, the
// DM not told that a room has monsters waiting, heroes who are not in the game still counted, and a turn lost to a closed tab.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const vm = require("node:vm");
const Encounters = require("../engine/encounters.js");
const SheetRoles = require("../client/sheet-roles.js");
const { HALL, OTHER, fixture, serve, sheet, until } = require("./darkness-kit.js");
const { actionHeaders, fetchTimed } = require("./server-test-kit.js");
const pack = path.join(__dirname, "..", "..", "campaigns", "winter-wonderland");
const skip = fs.existsSync(path.join(pack, "content", "map-things.json")) ? false : "the Winter Wonderland pack is not here";
const player = f => async (screen, a) => {
  const r = await fetchTimed(f.base + "/api/action", { method: "POST", headers: await actionHeaders(f.base, "player", screen.name), body: JSON.stringify({ who: screen.name, role: "player", connection: screen.id, ...a }) });
  return r.status === 200 ? r.json() : { status: r.status };
};

test("asked about Santa before the greeting, Eldrivar tells both parts in order, and the next step never says to leave by a door that is shut", { skip }, async t => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "vtt-order-")), data = path.join(root, "data"); fs.mkdirSync(data);
  const f = await serve(t, { root, data, content: pack }), dm = await f.screen("dm", "Test DM"), hub = dm.state().map, ask = player(f);
  await f.dm({ type: "add", map: hub, url: "", name: "Eldrivar", kind: "npc", x: 0.482143, y: 0.375 });
  for (const [i, id] of ["hero-a", "hero-b"].entries()) await f.dm({ type: "sheet", owner: "Player " + (i + 1), sheet: sheet(id, "Hero " + "AB"[i], { room: hub }) });
  await f.sync(dm);
  const at = dm.state().tokens.find(k => k.sheetId === "hero-a"), elder = dm.state().tokens.find(k => k.name === "Eldrivar");
  await f.dm({ type: "move", id: at.id, x: elder.x, y: elder.y + 1 / 28 });
  const one = await f.screen("player", "Player 1", "hero-a"), two = await f.screen("player", "Player 2", "hero-b");
  const out = await ask(one, { type: "npcDo", npcId: elder.id, key: "story:santa" });
  assert.ok(out.open, JSON.stringify(out) + f.output);
  await f.sync(two);
  const told = screen => (screen.state().granted || []).filter(g => g.kind === "story").sort((a, b) => a.at - b.at);
  await until("both parts are on both screens", () => told(one).length === 2 && told(two).length === 2);
  assert.equal(told(one)[0].id, out.open, "the greeting opens first");
  await until("it opens for the other player too", () => two.messages.some(m => m.type === "openGiven"));
  assert.equal(two.messages.find(m => m.type === "openGiven").id, told(two)[0].id);
  const card = (await ask(one, { type: "npcCard", npcId: elder.id })).npc;
  assert.ok(!card.options.some(o => /^Greet him/.test(o.label)), "nothing the story waits for is left behind");
});

test("a game where the greeting was already passed over: the banner says what the door waits for", { skip }, async t => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "vtt-order-")), data = path.join(root, "data"); fs.mkdirSync(data);
  const f = await serve(t, { root, data, content: pack }), dm = await f.screen("dm", "Test DM");
  await f.sync(dm);
  const file = path.join(data, "state.json"), change = async heard => {
    await f.dm({ type: "grid", url: dm.state().map, cols: 28 }); // something to save
    await until("saved", () => fs.existsSync(file));
    await f.stop();
    const saved = JSON.parse(fs.readFileSync(file, "utf8"));
    Object.assign(saved, { npcHeard: heard, storyAt: "questions" }); delete saved.areaEvents;
    fs.writeFileSync(file, JSON.stringify(saved));
    await f.start();
    return (await f.screen("player", "Player 1")).state().storyNow;
  };
  assert.equal(await change(["the-last-christmas-wish", "five-relics-one-hope", "eldrivar-questions"]), "Talk to Eldrivar.");
});

test("a table's perHero holds the dice down to that many for each hero", () => {
  const table = { perHero: 1, dice: { encounter: 20, count: 4, behaviour: 2 }, outcomes: [{ from: 1, to: 20, kind: "patrol" }], behaviours: [{ text: "Wandering", group: "moving" }], maps: { road: { once: true, grid: [20, 20] } } };
  const high = n => (n === 1 ? 1 : n === 20 ? 5 : n === 4 ? 4 : 1);
  assert.deepEqual([1, 4].map(heroes => { const r = Encounters.generate(table, "road", { heroes }, high); return [r.count, r.squares.length, r.capped]; }), [[1, 1, true], [4, 4, true]]);
  assert.equal(Encounters.generate({ ...table, perHero: undefined }, "road", { heroes: 4 }, high).count, 8);
  assert.match(Encounters.words([{ creature: "Corrupted Elf", count: 4 }], { rolls: [4, 4, 3, 1], die: 4, capped: true }), /= 4 in all, the most for this many heroes\./);
  const said = [], raw = { version: 1, tables: [{ ...table, name: "Imps", creature: "Imp", token: "/x.png", perHero: 0 }] };
  assert.equal(Encounters.normalize(raw, n => n, m => said.push(m)).tables[0].perHero, undefined);
  assert.match(said[0], /perHero/);
});

test("a table's most holds a low level down to so many together, those that stand there counted", () => {
  const table = { perHero: 1, most: { toLevel: 2, count: 2 }, dice: { encounter: 20, count: 4, behaviour: 2 }, outcomes: [{ from: 1, to: 20, kind: "patrol" }], behaviours: [{ text: "Wandering", group: "moving" }], maps: { road: { once: true, grid: [20, 20] } } };
  const high = n => (n === 1 ? 1 : n === 20 ? 5 : n === 4 ? 4 : 1), count = opts => Encounters.generate(table, "road", opts, high).count;
  assert.deepEqual([[1, 1], [2, 2], [3, 1], [3, 2], [3, 3], [5, 3]].map(([heroes, level]) => count({ heroes, level })), [1, 2, 2, 2, 3, 5]);
  assert.deepEqual([0, 1, 2, 3].map(there => count({ heroes: 1, level: 1, there })), [1, 1, 0, 0]);
  assert.equal(count({ heroes: 1, level: 3, there: 4 }), 1, "from the next level on only the heroes are counted");
  assert.match(Encounters.words([{ creature: "Corrupted Elf", count: 2 }], { rolls: [4, 4, 3], die: 4, capped: "level" }), /= 2 in all, the most at this level\./);
  const said = [], raw = { version: 1, tables: [{ ...table, name: "Imps", creature: "Imp", token: "/x.png", most: 2 }] };
  assert.equal(Encounters.normalize(raw, n => n, m => said.push(m)).tables[0].most, undefined); assert.match(said[0], /its most is not/);
});

test("Winter Wonderland: never more Corrupted Elves than heroes, and two at most up to level 2", { skip }, () => {
  const data = Encounters.normalize(JSON.parse(fs.readFileSync(path.join(pack, "content", "encounters.json"), "utf8")), n => n, m => assert.fail(m));
  const road = Encounters.tableFor(data, "29 Central Convergence");
  for (const heroes of [1, 2, 3, 4, 6]) for (let i = 0; i < 40; i++) assert.ok(Encounters.generate(road, "29 Central Convergence", { heroes }, n => 1 + Math.floor(Math.random() * n)).count <= heroes);
  for (const level of [1, 2]) for (let i = 0; i < 60; i++) assert.ok(Encounters.generate(road, "29 Central Convergence", { heroes: 5, level }, n => 1 + Math.floor(Math.random() * n)).count <= 2);
});

test("two came and one is down: a hero who comes later still brings none past the most", async t => {
  const f = await fixture(t, { configuration: null }), dir = path.join(path.dirname(f.data), "content", "content"); fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, "encounters.json"), JSON.stringify({ ...imps, tables: [{ ...imps.tables[0], most: { toLevel: 3, count: 2 } }] }));
  const dm = await f.screen("dm", "Test DM"), imp = () => dm.state().tokens.filter(k => k.name.startsWith("Road Imp"));
  await f.dm({ type: "sheet", owner: "Player Three", sheet: sheet("hero-00c", "Hero C") });
  await f.dm({ type: "room", id: "hero-00a", url: OTHER }); await f.dm({ type: "room", id: "hero-00b", url: OTHER }); await f.sync(dm); assert.equal(imp().length, 2);
  await f.dm({ type: "update", id: imp()[0].id, hpMax: 9, hp: 0 }); await f.sync(dm); assert.equal(imp().filter(k => k.hp === 0).length, 1);
  await f.dm({ type: "room", id: "hero-00c", url: OTHER }); await f.sync(dm); assert.equal(imp().length, 2);
});

test("a hero who comes later brings one more creature, but none past the most that may stand together", async t => {
  for (const [toLevel, after] of [[2, 2], [3, 1]]) { // (the heroes are of level 3)
    const f = await fixture(t, { configuration: null }), dir = path.join(path.dirname(f.data), "content", "content"); fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, "encounters.json"), JSON.stringify({ ...imps, tables: [{ ...imps.tables[0], most: { toLevel, count: 1 } }] }));
    const dm = await f.screen("dm", "Test DM"), there = () => dm.state().tokens.filter(k => /^Road Imp( \d+)?$/.test(k.name)).length;
    await f.dm({ type: "room", id: "hero-00a", url: OTHER }); await f.sync(dm); assert.equal(there(), 1);
    await f.dm({ type: "room", id: "hero-00b", url: OTHER }); await f.sync(dm); assert.equal(there(), after, "up to level " + toLevel);
    if (after === 2) assert.deepEqual(dm.state().tokens.filter(k => /^Road Imp/.test(k.name)).map(k => k.name).sort(), ["Road Imp", "Road Imp 2"], "the one that came later is told apart");
  }
});

const imps = { version: 1, tables: [{ name: "Imps", creature: "Road Imp", token: "/content/Lairs/images/00%20Start%20map.png", dice: { encounter: 20, count: 4, behaviour: 2 }, outcomes: [{ from: 1, to: 20, kind: "patrol" }],
  behaviours: [{ text: "Wandering", group: "moving" }], perHero: 1, maps: { "01 Other": { once: true, grid: [20, 20] } } }] };
const withImps = f => { const dir = path.join(path.dirname(f.data), "content", "content"); fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(path.join(dir, "encounters.json"), JSON.stringify(imps)); };

test("the DM's screen knows where monsters would appear, a player's does not, and a hidden hero brings none", async t => {
  const f = await fixture(t, { configuration: null });
  withImps(f);
  const dm = await f.screen("dm", "Test DM"), one = await f.screen("player", "Player One", "hero-00a");
  await f.dm({ type: "grid", url: HALL, cols: 20 }); await f.sync(dm); await f.sync(one);
  assert.deepEqual(dm.state().meets, [OTHER]);
  assert.equal(one.state().meets, undefined);
  assert.ok(!one.raw.includes('"meets"'));
  await f.dm({ type: "update", id: dm.state().tokens.find(k => k.sheetId === "hero-00b").id, hidden: true }); await f.sync(dm);
  assert.equal(dm.state().tokens.find(k => k.sheetId === "hero-00b").hidden, true);
  await f.dm({ type: "map", url: OTHER }); await f.sync(dm);
  assert.equal(dm.state().tokens.filter(k => /^Road Imp( \d+)?$/.test(k.name)).length, 1, "one hero in sight, one imp");
  assert.equal(dm.state().meets, undefined, "that room is done");
});

test("the button that sends heroes asks first, once, and only when someone would arrive", () => {
  const src = fs.readFileSync(path.join(__dirname, "..", "client", "app.js"), "utf8"), code = /function mayMeet[\s\S]*?\n}\n/.exec(src)[0];
  const asked = [], run = (state, awayHeroes, ...args) => vm.runInNewContext(code + "mayMeet(...args)", { state, awayHeroes, args, catalog: { maps: [{ url: "b", name: "Bell Hall" }] }, SheetRoles: { present: s => SheetRoles.present(s, awayHeroes) }, confirm: w => { asked.push(w); return false; } });
  const sheets = [{ id: "x", room: "a" }, { id: "y", room: "b" }];
  assert.equal(run({ sheets, meets: [] }, [], "b"), true);
  assert.equal(run({ sheets, meets: ["b"] }, [], "b"), false);
  assert.match(asked[0], /Monsters will appear in Bell Hall/);
  assert.equal(run({ sheets, meets: ["b"] }, [], "b", ["y"]), true, "already there");
  assert.equal(run({ sheets, meets: ["b"] }, ["x"], "b"), true, "the only one who would go is out of the game");
  assert.equal(asked.length, 1);
});

test("a player whose tab closes on their turn keeps it for a while, and the table is told", async t => {
  const f = await fixture(t, { configuration: null, env: { AUTO_STEP_MS: "100", AUTO_GONE_MS: "300", AUTO_GONE_TURN_MS: "4000", AUTO_ANSWER_MS: "60000", AUTO_TURN_MS: "600000", AUTO_AWAY_MS: "600000", AUTO_DM_IDLE_MS: "300" } });
  const one = await f.screen("player", "Player One", "hero-00a"), two = await f.screen("player", "Player Two", "hero-00b"), ask = player(f);
  await f.dm({ type: "add", map: HALL, url: "", name: "Grumble", kind: "monster", x: 0.275, y: 0.525, hpMax: 400 });
  await until("a fight waits for the rolls", () => two.state().init[HALL], 20000);
  for (const [c, id] of [[one, "hero-00a"], [two, "hero-00b"]]) await ask(c, { type: "initMine", sheetId: id });
  const token = one.state().tokens.find(k => k.sheetId === "hero-00a").id, fight = () => two.state().init[HALL];
  const turn = () => { const it = fight(); return it && !it.waiting && it.order[it.turn] && it.order[it.turn].tokenId; };
  // the other hero's turns are ended until it is Hero A's
  await until("Hero A's turn", async () => { if (turn() === token) return true; if (turn() && turn() !== token) await ask(two, { type: "initDone", map: HALL, sheetId: "hero-00b" }); return false; }, 30000);
  one.res.destroy();
  const said = re => two.messages.some(m => m.type === "chat" && re.test(m.entry.text || ""));
  await until("the table is told", () => said(/Hero A's screen is closed\. Hero A's turn waits a little/), 15000);
  assert.equal(turn(), token, "the turn is still theirs");
  await until("then it passes", () => said(/Hero A waits this turn out/), 20000);
});
