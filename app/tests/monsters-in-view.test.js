// Run from repository root: node --test app/tests/monsters-in-view.test.js
// Players are sent a monster only while their group can see it; an ambush or an invisible creature stays unsent until it is
// found. And a screen is never handed somebody else's hero just because its browser remembers it.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { HALL, OTHER, seg, envelope, fixture, sheet, until } = require("./darkness-kit");
const { actionHeaders, fetchTimed, said } = require("./server-test-kit");
const { diceEnv } = require("./seeded-dice");

// the hall is 100 feet across: 0.05 of it is 5 feet. Both heroes start at the left edge.
async function table(t, { configuration = null, enabled = false } = {}) {
  const f = await fixture(t, { configuration, enabled, env: { AUTO_STEP_MS: "60000", AUTO_GONE_MS: "60000" } });
  await f.move("Hero A", 0.075, 0.525);
  await f.move("Hero B", 0.075, 0.625);
  const { one, two, table: tv } = await f.players();
  Object.assign(f, { one, two, tv });
  f.add = async (x, y, extra = {}) => { await f.dm({ type: "add", map: HALL, url: "", name: "Grumble", kind: "monster", x, y, hpMax: 40, hidden: true }); await f.sync(f.watcher); const m = f.token("Grumble"); await f.dm({ type: "update", id: m.id, ...extra, ...(extra.ambush ? {} : { hidden: false }) }); return m; };
  f.sync2 = () => f.sync(f.one, f.two, f.tv, f.watcher);
  f.sees = (screen, id) => screen.state().tokens.some(k => k.id === id);
  f.step = async (name, x, y = 0.525) => { await f.move(name, x, y); await f.sync2(); };
  f.send = async (a, screen) => {
    const r = await fetchTimed(f.base + "/api/action", { method: "POST", headers: { ...await actionHeaders(f.base, "player", screen.name), "x-connection": screen.id }, body: JSON.stringify({ who: screen.name, role: "player", connection: screen.id, ...a }) });
    const text = await r.text(); return r.status === 200 ? said(text) && JSON.parse(text) : { status: r.status };
  };
  return f;
}
// nothing any player's screen was ever sent names it
const unnamed = f => { for (const s of [f.one, f.two, f.tv]) assert.doesNotMatch(s.raw, /grumble/i, s.name); };

test("a monster out of view is in no player's payload, and shows once a hero of the group is within sight of it", async t => {
  const f = await table(t);
  await f.dm({ type: "autoFight", on: false });
  const m = await f.add(0.925, 0.525); // 85 feet away
  await f.dm({ type: "initRoll", map: HALL });
  await f.sync2();
  for (const s of [f.one, f.two, f.tv]) {
    assert.ok(!f.sees(s, m.id), s.name);
    assert.ok(!s.state().init[HALL].order.some(o => o.tokenId === m.id), "not in the initiative order");
  }
  unnamed(f);
  await f.step("Hero B", 0.425, 0.625); // 50 feet: Hero B sees it, and so the whole group does
  for (const s of [f.one, f.two, f.tv]) assert.ok(f.sees(s, m.id), s.name);
  await f.step("Hero B", 0.075, 0.625);
  assert.ok(!f.sees(f.one, m.id) && !f.sees(f.two, m.id), "nobody can see it any more");
});

test("walls and closed doors block the view on a map with no fog of war", async t => {
  const wall = envelope(HALL, { walls: [seg(0.5, 0, 0.5, 0.4), seg(0.5, 0.6, 0.5, 1)], doors: [{ ...seg(0.5, 0.4, 0.5, 0.6), state: "closed" }] }, { doorIds: ["hall-door"] });
  const f = await table(t, { configuration: wall });
  await f.dm({ type: "autoFight", on: false });
  await f.step("Hero A", 0.375);
  const m = await f.add(0.625, 0.525);
  await f.sync2();
  assert.ok(!f.sees(f.one, m.id), "behind the door");
  unnamed(f);
  await f.config({ type: "save", url: HALL, configuration: envelope(HALL, { walls: wall.vision.walls }) }); // the door taken away
  await f.dm({ type: "move", id: "no-such-token", x: 0.5, y: 0.5 });
  await f.sync2();
  assert.ok(f.sees(f.one, m.id), "through the open doorway");
});

test("an ambush in plain view stays unsent until it springs, close by and not from across the map", async t => {
  const f = await table(t);
  await f.dm({ type: "autoFight", on: false });
  const m = await f.add(0.625, 0.525, { ambush: true });
  await f.dm({ type: "autoFight", on: true });
  await f.step("Hero A", 0.175); // 45 feet: well in sight, but it lies in wait
  assert.ok(!f.sees(f.one, m.id) && !f.watcher.state().init[HALL]);
  unnamed(f);
  await f.step("Hero A", 0.375); // 25 feet
  await until("it is out", () => f.sees(f.one, m.id));
});

test("an invisible monster is never sent until a search finds it", async t => {
  const f = await table(t);
  await f.dm({ type: "autoFight", on: false });
  await f.dm({ type: "sheet", owner: "Player One", sheet: sheet("hero-00a", "Hero A", { abil: { str: 10, dex: 10, con: 10, int: 10, wis: 30, cha: 10 } }) });
  await f.step("Hero A", 0.375);
  const m = await f.add(0.475, 0.525, { conds: ["invisible"] });
  await f.sync2();
  for (const s of [f.one, f.two, f.tv]) assert.ok(!f.sees(s, m.id), s.name);
  unnamed(f);
  const own = f.one.state().tokens.find(k => k.sheetId === "hero-00a");
  const card = (await f.send({ type: "fightCard", targetId: own.id }, f.one)).card;
  assert.ok(card.choices.some(c => c.key === "trick:search:Perception"), "the search is offered");
  assert.equal((await f.send({ type: "fightCard", targetId: m.id }, f.one)).card, undefined, "it cannot be picked");
  for (let i = 0; i < 80 && !f.sees(f.one, m.id); i++) { await f.send({ type: "fightDo", targetId: own.id, key: "trick:search:Perception" }, f.one); await f.sync2(); }
  assert.ok(f.sees(f.two, m.id), "found: the group knows where it is");
  await f.step("Hero A", 0.375);
  await f.dm({ type: "move", id: m.id, x: 0.525, y: 0.525 });
  await f.sync2();
  assert.ok(!f.sees(f.one, m.id), "it moved: lost again");
});

test("the game's own fight lines do not name a creature the players cannot see", async t => {
  const f = await table(t);
  await f.step("Hero A", 0.375);
  await f.add(0.425, 0.525, { conds: ["invisible"] });
  await until("the fight starts by itself", () => f.watcher.state().init[HALL]);
  await f.dm({ type: "initFill", map: HALL });
  await f.sync2();
  const it = () => f.watcher.state().init[HALL], monster = f.token("Grumble");
  for (let i = 0; i < 4 && it().order[it().turn].tokenId !== monster.id; i++) await f.dm({ type: "initNext", map: HALL });
  await f.dm({ type: "monsterGo", map: HALL });
  await f.sync2();
  assert.ok(f.one.said("A fight starts! Everyone roll initiative.") || /something/i.test(f.one.raw));
  // its attack gave away where it is, from then on: nothing sent before that named it
  for (const s of [f.one, f.two, f.tv]) assert.doesNotMatch(s.messages.filter(m => m.type === "chat").map(m => m.entry.text || m.entry.label || "").join("\n").split(/^.*rolls to hit/m)[0], /grumble/i, s.name);
});

test("a monster strikes the hero it can reach, not a healthier one as near behind a wall, and a hidden one is not named", async t => {
  // a wall between the squares of Hero A and Hero B, who both stand beside the monster
  const f = await table(t, { configuration: envelope(HALL, { walls: [seg(0.5, 0, 0.5, 1)] }) });
  await f.dm({ type: "autoFight", on: false });
  await f.dm({ type: "sheet", owner: "Player Two", sheet: sheet("hero-00b", "Hero B", { hp: 40, hpMax: 40 }) });
  await f.move("Hero A", 0.475, 0.525);
  await f.move("Hero B", 0.525, 0.475);
  const m = await f.add(0.475, 0.475);
  await f.dm({ type: "initRoll", map: HALL });
  await f.dm({ type: "initFill", map: HALL });
  await f.sync2();
  const it = () => f.watcher.state().init[HALL];
  for (let i = 0; i < 4 && it().order[it().turn].tokenId !== m.id; i++) { await f.dm({ type: "initNext", map: HALL }); await f.sync(f.watcher); }
  assert.equal(it().order[it().turn].tokenId, m.id);
  await f.dm({ type: "update", id: m.id, hidden: true });
  await f.dm({ type: "monsterGo", map: HALL });
  await f.sync2();
  // (it was in plain view when the dice for initiative fell; hidden since, no line sent to a player names it)
  const lines = s => s.messages.filter(x => x.type === "chat").map(x => x.entry);
  const told = lines(f.watcher).map(e => e.text).join("\n");
  assert.doesNotMatch(told, /cannot reach anyone/);
  assert.match(told, /Grumble.*Hero A/);
  for (const s of [f.one, f.two]) assert.doesNotMatch(JSON.stringify(lines(s).filter(e => (e.fight || e.dice) && !/^Monsters roll/.test(e.text))), /grumble/i, s.name);
});

test("creatures a road's table puts down do not stand on the arriving heroes, and only those in view are sent", async t => {
  // the road is 40 squares of 5 feet across, 200 feet. The dice are fixed: two creatures come; the first rolls the very square the
  // hero arrives on (column 21, row 21: the 742nd of the 38 x 38 inside the outer ring), the second the far corner of them
  const COLS = 40;
  const f = await fixture(t, { configuration: null, env: { AUTO_STEP_MS: "60000", AUTO_GONE_MS: "60000", ...diceEnv(1, { 4: 4, 1444: 742, 1443: 1 }) } });
  await f.dm({ type: "grid", url: OTHER, cols: COLS });
  const content = path.join(path.dirname(f.data), "content"); // the campaign folder the fixture made
  fs.mkdirSync(path.join(content, "content"), { recursive: true });
  fs.writeFileSync(path.join(content, "content", "encounters.json"), JSON.stringify({ version: 1, level: "campaign", tables: [{ name: "Road imps", creature: "Road Imp", token: HALL,
    dice: { encounter: 20, count: 4, behaviour: 6 }, outcomes: [{ from: 1, to: 20, kind: "patrol" }], behaviours: [{ text: "Guarding the road", group: "guarding" }],
    maps: { "01 Other": { grid: [20, 20], guarding: [[10, 10]], moving: [[10, 10]], ambush: [[10, 10]] } } }] }));
  await f.restart();
  const one = await f.screen("player", "Player One", "hero-00a");
  await f.dm({ type: "room", id: "hero-00a", url: OTHER });
  await f.sync(f.watcher, one);
  const here = f.watcher.state().tokens.filter(k => k.map === OTHER), hero = here.find(k => k.sheetId === "hero-00a"), imps = here.filter(k => !k.sheetId);
  const square = k => [Math.floor(k.x * COLS) + 1, Math.floor(k.y * COLS) + 1], sent = k => one.state().tokens.some(x => x.id === k.id);
  assert.equal(imps.length, 2, "two are there");
  assert.deepEqual(square(hero), [21, 21], "the hero stands on the square the first one rolled");
  const near = imps.find(k => square(k).join() !== "2,2"), far = imps.find(k => k !== near);
  assert.deepEqual(square(near).map((n, i) => Math.abs(n - square(hero)[i])).sort(), [0, 1], "not on the hero: on the square beside: " + square(near));
  assert.deepEqual(square(far), [2, 2]);
  assert.ok(sent(near), "close by: sent");
  assert.ok(!sent(far), "95 feet away: not sent");
});

test("a second tab's remembered hero is not taken from the screen playing it, and a tap still switches", async t => {
  const f = await fixture(t, { configuration: null });
  const one = await f.screen("player", "Sam", "hero-00a");
  assert.deepEqual(await f.action({ type: "playing", id: "hero-00a", connection: one.id }, "Sam", "player"), [204, ""]);
  const owner = async () => (await f.saved()).sheets.find(s => s.id === "hero-00a").owner;
  const ask = async (screen, a) => { const r = await fetchTimed(f.base + "/api/action", { method: "POST", headers: { ...await actionHeaders(f.base, "player", screen.name), "x-connection": screen.id }, body: JSON.stringify({ who: screen.name, role: "player", connection: screen.id, ...a }) }); return r.status === 200 ? r.json() : {}; };
  const touch = screen => ask(screen, { type: "move", id: "no-such-token", x: 0.5, y: 0.5 });

  // a new name, in a tab that shares the browser's memory: it is told to play nobody, and nothing it does takes the hero
  const fresh = await f.screen("player", "Newcomer", "hero-00a");
  await touch(fresh);
  assert.equal(await owner(), "Sam");
  assert.deepEqual(await ask(fresh, { type: "playing", id: "hero-00a", connection: fresh.id, remembered: true }), { play: "" });
  await touch(fresh);
  assert.equal(await owner(), "Sam");

  // any name may play a hero nobody else is playing, remembered or not
  const two = await f.screen("player", "Robin", "hero-00b");
  await ask(two, { type: "playing", id: "hero-00b", connection: two.id, remembered: true });
  await touch(two);
  assert.equal((await f.saved()).sheets.find(s => s.id === "hero-00b").owner, "Robin");

  // tapped on purpose: it is theirs as soon as they do something
  await ask(two, { type: "playing", id: "hero-00a", connection: two.id });
  await touch(two);
  assert.equal(await owner(), "Robin");
});

test("tapping a hero somebody else is playing asks first", () => {
  const text = fs.readFileSync(path.join(__dirname, "..", "client", "player.js"), "utf8").replace(/\r/g, "");
  const from = text.indexOf("function switchHero(id)"), code = text.slice(from, text.indexOf("\n}", from) + 2);
  let yes = false, asked = 0; const kept = new Map();
  const ctx = vm.createContext({ users: [{ name: "Sam", playing: "h1" }], confirm: () => (asked++, yes), playing: () => null, viewMap: () => "/hall",
    renderState() {}, heroTok: () => true, send() {}, localStorage: { setItem: (k, v) => kept.set(k, v) }, mhChoosing: false, sel: null, pickedHero: null, toldPlaying: null });
  vm.runInContext(code, ctx);
  vm.runInContext('switchHero("h1")', ctx);
  assert.deepEqual([asked, kept.size], [1, 0], "no: nothing changes");
  yes = true; vm.runInContext('switchHero("h1")', ctx);
  assert.deepEqual([asked, kept.get("dvtt-play")], [2, "h1"]);
  vm.runInContext('switchHero("h2")', ctx);
  assert.equal(asked, 2, "a free hero is not asked about");
});

test("the page tells the server which choice was tapped, and follows the hero the server names", async () => {
  const client = f => fs.readFileSync(path.join(__dirname, "..", "client", f), "utf8").replace(/\r/g, "");
  const text = client("player.js"), between = (from, to) => text.slice(text.indexOf(from), text.indexOf(to, text.indexOf(from)));
  const sent = [], store = new Map();
  const ctx = vm.createContext({ toldPlaying: null, pickedHero: null, connection: "c1", state: {}, isDM: () => false,
    sessionStorage: { getItem: k => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)) },
    playing: () => (store.get("dvtt-play") === "" ? null : { id: store.get("dvtt-play") || "h-remembered" }),
    send: async a => { sent.push(a); return a.type === "playing" && a.id === "h-remembered" ? { ok: true, status: 200, json: async () => ({ play: "h-mine" }) } : { ok: true, status: 204 }; },
    renderState() {}, renderTokens() {} });
  vm.runInContext(between("function tellPlaying()", "// the panel still shows"), ctx);
  vm.runInContext("tellPlaying()", ctx);
  await until("the server's answer is followed", () => store.get("dvtt-play") === "h-mine" && sent.some(a => a.id === "h-mine"));
  assert.ok(sent.filter(a => a.type === "playing").every(a => a.remembered), "nothing was tapped");
  vm.runInContext('pickedHero = "h-other"; toldPlaying = null;', ctx); store.set("dvtt-play", "h-other");
  vm.runInContext("tellPlaying()", ctx);
  assert.equal(sent.filter(a => a.type === "playing").at(-1).remembered, undefined);
});
