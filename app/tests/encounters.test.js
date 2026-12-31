// Run from repository root: node --test app/tests/encounters.test.js
// Encounters the table rolls by itself (engine/encounters.js, content/encounters.json): rolled when a group sets out for a
// road, put down as it arrives, at the level of the average hero in the game; nobody is told anything before that.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const Encounters = require("../engine/encounters.js");
const { serve, sheet } = require("./darkness-kit.js");
const { diceEnv } = require("./seeded-dice.js");

const names = ["00 Hall", "02 Road"];
const url = name => "/content/Lairs/images/" + encodeURIComponent(name + " map.png");
const [HALL, ROAD] = names.map(url);
const png = () => { const b = Buffer.alloc(33); Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]).copy(b); b.writeUInt32BE(13, 8); b.write("IHDR", 12, "ascii"); b.writeUInt32BE(1000, 16); b.writeUInt32BE(1000, 20); return b; };
const TABLE = (from, kind) => ({ version: 1, level: "campaign", tables: [{ name: "Road imps", creature: "Road Imp", token: "/content/Lairs/images/00%20Hall%20map.png",
  dice: { encounter: 20, count: 4, behaviour: 6 }, outcomes: [{ from, to: 20, kind }],
  counts: [{ from: 1, to: 2, by: [1], cap: 2 }, { from: 3, to: 20, by: [4], cap: "heroes" }], behaviours: [{ text: "Guarding the road", group: "guarding" }],
  maps: { "02 Road": { grid: [20, 20], guarding: [[10, 10]], moving: [[4, 4], [16, 16]], ambush: [[2, 2]] } } }] });
const PROFILE = { version: 1, name: "Road Imp", attacks: [{ name: "Bite", kind: "melee", damage: "Bite" }], statLines: [{ levels: "1-4", hp: 9, ac: 11, damage: { Bite: "1d4" } }, { levels: "5-20", hp: 40, ac: 15, damage: { Bite: "2d4" } }] };
const EXITS = { version: 1, exits: [{ map: "00 Hall", name: "Out", area: [0.9, 0, 1, 1], to: "02 Road", stop: "fork", arrive: { x: [0.2], y: [0.5, 0.5] } }] };
const PATHS = { version: 1, size: [100, 100], stops: [{ id: "hall", name: "the Hall", x: 50, y: 50, building: true, map: "00 Hall" }, { id: "fork", name: "the fork", x: 50, y: 80, map: "02 Road" }],
  paths: [{ ends: ["hall", "fork"], map: "02 Road", road: "the hall road" }] };

test("the dice: each hero going adds half a die, something always comes, the side a moving group stands", () => {
  const data = Encounters.normalize(TABLE(13, "patrol"), name => url(name), () => {}), table = Encounters.tableFor(data, ROAD);
  const dice = (...list) => () => list.shift();
  assert.equal(Encounters.generate(table, ROAD, { heroes: 1 }, dice(12, 1, 1)).count, 1, "below the table's rows a patrol still comes");
  assert.deepEqual([1, 2, 3, 4].map(n => Encounters.generate(table, ROAD, { heroes: 1 }, dice(13, n, 1)).count), [1, 1, 2, 2]);
  assert.equal(Encounters.generate(table, ROAD, { heroes: 3 }, dice(13, 4, 1, 3, 1)).count, 5);
  assert.equal(Encounters.generate(table, ROAD, { heroes: 9 }, () => 4).count, 12, "never more than a table holds");
  const spread = Encounters.generate(table, ROAD, { heroes: 9, from: { x: 0.5, y: 0.5 } }, n => 1 + Math.floor(Math.random() * n)).squares;
  assert.equal(new Set(spread.map(p => p.x + "," + p.y)).size, spread.length, "no two on one square");
  assert.ok(spread.every(p => p.x > 0.05 && p.x < 0.95 && p.y > 0.05 && p.y < 0.95 && Math.hypot(p.x - 0.5, p.y - 0.5) * 20 > 4), "off the ways out and away from where the heroes come in");
  assert.equal(Encounters.tableFor(data, HALL), null);
});

async function game(t, table, auto = false, more = [], env) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "vtt-enc-")), data = path.join(root, "data"), content = path.join(root, "content");
  fs.mkdirSync(data); fs.mkdirSync(path.join(content, "Lairs", "images"), { recursive: true }); fs.mkdirSync(path.join(content, "content", "monster-profiles"), { recursive: true });
  for (const name of names) fs.writeFileSync(path.join(content, "Lairs", "images", name + " map.png"), png());
  for (const [f, v] of [["map-exits", EXITS], ["village-paths", PATHS], ["encounters", table], ["monster-profiles/Road Imp", PROFILE], ...more.map(p => ["monster-profiles/" + p.name, p])]) fs.writeFileSync(path.join(content, "content", f + ".json"), JSON.stringify(v));
  const f = await serve(t, { root, data, content, env });
  f.watcher = await f.screen("dm", "Test DM");
  if (!auto) await f.dm({ type: "autoFight", on: false }); // most of these tests are about the dice alone: nothing comes or starts by itself
  for (const map of names.map(url)) await f.dm({ type: "grid", url: map, cols: 20 });
  await f.dm({ type: "map", url: HALL });
  await f.dm({ type: "sheet", owner: "Player One", sheet: sheet("hero-00a", "Hero A", { room: HALL }) });
  await f.dm({ type: "sheet", owner: "Player Two", sheet: sheet("hero-00b", "Hero B", { level: 9, room: HALL }) });
  await f.dm({ type: "team", id: "hero-00b", group: 2 });
  await f.sync(f.watcher);
  f.imps = async () => { await f.sync(f.watcher); return f.watcher.state().tokens.filter(k => /^Road Imp( \d+)?$/.test(k.name)); };
  f.walk = async () => {
    const id = (await (async () => { await f.sync(f.watcher); return f.watcher.state().tokens.find(k => k.sheetId === "hero-00a"); })()).id;
    await f.dm({ type: "move", id, x: 0.85, y: 0.5 });
    return f.action({ type: "move", id, x: 0.95, y: 0.5 }, "Player One", "player");
  };
  return f;
}

test("nothing is said or placed before the heroes reach the road; on arrival the imps stand at the campaign's average level", async t => {
  const f = await game(t, TABLE(1, "patrol"));
  assert.deepEqual(await f.imps(), []);
  assert.ok(!f.watcher.messages.some(m => m.type === "chat" && /Road Imp/.test(m.entry.text)), "the DM is told nothing of it");
  await f.walk();
  const imps = await f.imps();
  assert.ok(imps.length >= 1 && imps.length <= 2, "one hero in the group brings one or two");
  assert.deepEqual([imps[0].hpMax, imps[0].ac, imps[0].stat.L, imps[0].hidden, imps[0].map], [40, 15, 6, false, ROAD], "the average with the hero who stayed behind sets the numbers");
  assert.ok(imps[0].x > 0.05 && imps[0].x < 0.95 && imps[0].y > 0.05 && imps[0].y < 0.95);
  for (const more of imps.slice(1)) await f.dm({ type: "remove", id: more.id });
  assert.ok(f.watcher.messages.some(m => m.type === "chat" && m.entry.secret && /[12] Road Imp( tokens)?, guarding the road, level 6\./.test(m.entry.text)));
  await f.dm({ type: "remove", id: imps[0].id });
  assert.deepEqual(await f.imps(), [], "the DM may take it off again");
});

test("an ambush is put down hidden, and a road the table calls quiet still has monsters", async t => {
  const hidden = await game(t, TABLE(1, "ambush"));
  await hidden.walk();
  assert.equal((await hidden.imps())[0].hidden, true);
  const quiet = await game(t, TABLE(1, "none"));
  await quiet.walk();
  assert.ok((await quiet.imps()).length >= 1);
});

test("several of one name that arrive together are numbered, and one alone is not", async t => {
  const f = await game(t, TABLE(1, "none")); await f.walk();
  const names = (await f.imps()).map(k => k.name).sort(); assert.deepEqual(names, names.length === 1 ? ["Road Imp"] : names.map((_, i) => "Road Imp " + (i + 1)));
  assert.ok((await f.imps()).every(k => k.stat), "a number in the name leaves its profile alone");
});

test("a party's first walked road has its monsters unhidden, and the next road has some too", async t => {
  const f = await game(t, TABLE(1, "none"), true);
  await f.walk();
  const [imp, ...more] = await f.imps();
  assert.ok(more.length <= 1, "one hero brings one or two");
  assert.equal(imp.hidden, false);
  for (const other of more) await f.dm({ type: "remove", id: other.id });
  await f.dm({ type: "remove", id: imp.id });
  await f.dm({ type: "room", id: "hero-00a", url: HALL });
  await f.walk();
  assert.ok((await f.imps()).length >= 1, "the second road has monsters too");
});

test("heroes the DM sends to a road meet what its table rolls", async t => {
  const f = await game(t, TABLE(1, "patrol"), true);
  await f.dm({ type: "room", id: "hero-00a", url: ROAD });
  assert.ok((await f.imps()).length >= 1);
});

test("a room with a creature of its own has it the first time heroes come in, and only that once", async t => {
  const table = TABLE(1, "patrol");
  table.tables.push({ ...table.tables[0], name: "Imps in the hall", outcomes: [{ from: 1, to: 20, kind: "patrol" }], maps: { "00 Hall": { once: true, grid: [20, 20] } } });
  const f = await game(t, table, true);
  const inHall = async () => (await f.imps()).filter(k => k.map === HALL);
  await f.dm({ type: "room", id: "hero-00a", url: ROAD });
  assert.deepEqual(await inHall(), [], "nobody has come into the hall yet");
  await f.dm({ type: "room", id: "hero-00a", url: HALL });
  const met = await inHall();
  assert.ok(met.length >= 1 && met.length <= 2, "one hero going: one or two");
  assert.ok(met.every(k => !k.hidden));
  for (const imp of met) await f.dm({ type: "remove", id: imp.id });
  await f.dm({ type: "room", id: "hero-00a", url: ROAD });
  await f.dm({ type: "room", id: "hero-00a", url: HALL });
  assert.deepEqual(await inHall(), [], "a room is rolled once");
});

// Several creatures on one map (each table's "number" dice decide the mix) and one that keeps to a part of it ("area", "passive").
const OGRE = { ...PROFILE, name: "Hall Ogre", statLines: [{ levels: "1-20", hp: 77, ac: 17, damage: { Bite: "1d4" } }] };
const WISP = { ...PROFILE, name: "Vault Wisp", statLines: [{ levels: "1-20", hp: 33, ac: 12, damage: { Bite: "1d4" } }] };
function mixed() {
  const table = TABLE(1, "patrol"), room = { ...table.tables[0], outcomes: [{ from: 1, to: 20, kind: "patrol" }], maps: { "00 Hall": { once: true, grid: [20, 20] } } };
  table.tables.push({ ...room, name: "Imps in the hall", number: "1d4" }, { ...room, name: "Ogres in the hall", creature: "Hall Ogre", number: "1d2" },
    { ...room, name: "Wisp in the vault", creature: "Vault Wisp", maps: { "00 Hall": { once: true, grid: [20, 20], area: [15, 3, 18, 6], passive: true } } });
  return table;
}
const inHall = async f => { await f.sync(f.watcher); return f.watcher.state().tokens.filter(k => k.map === HALL && k.kind === "monster"); };
const told = c => c.messages.filter(m => m.type === "chat" && m.entry.appeared).map(m => m.entry);

test("several creatures share a map: one hero still meets one or two, each with its own token and numbers, and every player there is told with the dice", async t => {
  const f = await game(t, mixed(), true, [OGRE, WISP]);
  const one = await f.screen("player", "Player One", "hero-00a"), two = await f.screen("player", "Player Two", "hero-00b");
  await f.dm({ type: "room", id: "hero-00b", url: ROAD }); // the other hero is away: one hero comes into the hall
  await f.dm({ type: "room", id: "hero-00a", url: ROAD });
  assert.deepEqual(await inHall(f), [], "nobody has come into the hall yet");
  await f.dm({ type: "room", id: "hero-00a", url: HALL });
  const met = await inHall(f), roam = met.filter(k => k.name !== "Vault Wisp"), wisps = met.filter(k => k.name === "Vault Wisp");
  assert.ok(roam.length >= 1 && roam.length <= 2, "one hero going: one or two in all, whatever the mix: " + roam.length);
  for (const k of roam) assert.deepEqual([k.hpMax, k.ac, k.encounter], k.name === "Hall Ogre" ? [77, 17, "Ogres in the hall"] : [40, 15, "Imps in the hall"], "its own profile");
  assert.equal(wisps.length, 1, "the creature with a chamber is there besides, one of it");
  assert.ok(wisps[0].x > 14 / 20 && wisps[0].x < 18 / 20 && wisps[0].y > 2 / 20 && wisps[0].y < 6 / 20, "inside its chamber");
  assert.deepEqual([wisps[0].hpMax, wisps[0].hidden, wisps[0].waits], [33, false, [14 / 20, 2 / 20, 18 / 20, 6 / 20]]);
  // the pop-up: the player in the hall gets the large line, with the dice; the player on the road does not
  await f.sync(one, two);
  const lines = told(one).filter(e => e.at === HALL);
  assert.equal(lines.length, 1);
  assert.ok(lines[0].fight && !lines[0].secret, "shown large on a player's screen, as a fight's lines are");
  assert.match(lines[0].text, /^(\d (Road Imps?|Hall Ogres?))( and \d (Road Imps?|Hall Ogres?))? appears?! Dice: a d4 for each hero, halved \(\d\) = [12] in all\. .*rolled \d.*Waiting in its chamber: 1 Vault Wisp\.$/);
  for (const name of new Set(roam.map(k => k.name))) assert.ok(lines[0].text.includes(`${roam.filter(k => k.name === name).length} ${name}`), "the numbers told are the ones on the map");
  assert.deepEqual(told(two).filter(e => e.at === HALL), [], "a player elsewhere is not told");
  // kept with the game: a screen that connects later reads the same, and the hall is not rolled again
  const again = await f.screen("player", "Player One", "hero-00a");
  assert.ok(again.hello.state.chat.some(e => e.text === lines[0].text), "in the chat it is sent");
  await f.dm({ type: "room", id: "hero-00a", url: ROAD });
  await f.dm({ type: "room", id: "hero-00a", url: HALL });
  assert.deepEqual((await inHall(f)).map(k => k.id).sort(), met.map(k => k.id).sort(), "rolled once");
  await f.sync(one);
  assert.equal(told(one).filter(e => e.at === HALL).length, 1, "and told once");
});

test("a chamber's own creature stays inside it when its square is taken, and stands beside it only when the chamber is full", async t => {
  const arrives = async (area, fixed, before) => {
    const table = mixed(); table.tables.at(-1).maps["00 Hall"].area = area;
    const f = await game(t, table, true, [OGRE, WISP], diceEnv(1, fixed));
    await f.dm({ type: "room", id: "hero-00a", url: ROAD });
    for (const [c, r] of before || []) await f.dm({ type: "add", map: HALL, url: "", name: "Statue", kind: "npc", x: (c - 0.5) / 20, y: (r - 0.5) / 20 });
    await f.dm({ type: "room", id: "hero-00a", url: HALL });
    await f.sync(f.watcher);
    const all = f.watcher.state().tokens.filter(k => k.map === HALL).map(k => ({ name: k.name, waits: k.waits, at: [Math.floor(k.x * 20) + 1, Math.floor(k.y * 20) + 1] }));
    assert.equal(new Set(all.map(k => k.at.join())).size, all.length, "no two on one square: " + JSON.stringify(all));
    return { all, wisp: all.find(k => k.name === "Vault Wisp") };
  };
  // the group's first square is the 35th of the hall's 324 (column 18, row 3), at the chamber's right edge, and the wisp rolls that one too
  const pushed = await arrives([15, 3, 18, 6], { 4: 1, 324: 35, 16: 4 });
  assert.ok(pushed.all.some(k => /Road Imp|Hall Ogre/.test(k.name) && k.at.join() === "18,3"), "one of the group stands on the wisp's square: " + JSON.stringify(pushed.all));
  assert.deepEqual(pushed.wisp.at, [17, 3], "the nearest free square of its chamber");
  // the only free square of the chamber is its far one: still inside
  const far = await arrives([10, 3, 14, 3], { 4: 1, 324: 324, 5: 5 }, [[11, 3], [12, 3], [13, 3], [14, 3]]);
  assert.deepEqual(far.wisp.at, [10, 3]);
  // a full chamber: the nearest free square outside, and it still keeps to its chamber
  const full = await arrives([15, 3, 16, 3], { 4: 1, 324: 324, 2: 2 }, [[15, 3], [16, 3]]);
  assert.deepEqual(full.wisp.at, [17, 3]);
  assert.deepEqual(full.wisp.waits, [14 / 20, 2 / 20, 16 / 20, 3 / 20]);
});

test("a creature that keeps to its chamber starts nothing until a hero steps into the chamber", async t => {
  const f = await game(t, mixed(), true, [OGRE, WISP]);
  await f.screen("player", "Player One", "hero-00a");
  await f.dm({ type: "room", id: "hero-00a", url: ROAD });
  await f.dm({ type: "room", id: "hero-00a", url: HALL });
  for (const k of (await inHall(f)).filter(k => k.name !== "Vault Wisp")) await f.dm({ type: "remove", id: k.id });
  await f.dm({ type: "endFight", map: HALL }).catch(() => {});
  const hero = async () => { await f.sync(f.watcher); return f.watcher.state().tokens.find(k => k.sheetId === "hero-00a" && k.map === HALL); };
  const wisp = async () => (await inHall(f)).find(k => k.name === "Vault Wisp");
  const fighting = async () => { const w = await wisp(), it = (f.watcher.state().init || {})[HALL]; return !!it && it.order.some(o => o.tokenId === w.id); };
  // two squares from it, in plain sight, outside the chamber: any other creature would attack
  const w = await wisp(), row = (Math.floor(w.y * 20) + 0.5) / 20;
  await f.dm({ type: "move", id: (await hero()).id, x: 13.5 / 20, y: row });
  assert.ok((await wisp()).waits, "it waits");
  assert.equal(await fighting(), false, "and starts no fight");
  await f.dm({ type: "move", id: (await hero()).id, x: 14.5 / 20, y: row });
  assert.equal((await wisp()).waits, undefined, "a hero in its chamber: it wakes");
  assert.equal(await fighting(), true, "and fights");
});

test("a creature in its chamber that is struck from outside wakes too", async t => {
  const f = await game(t, mixed(), true, [OGRE, WISP]);
  await f.dm({ type: "room", id: "hero-00a", url: ROAD });
  await f.dm({ type: "room", id: "hero-00a", url: HALL });
  const wisp = async () => (await inHall(f)).find(k => k.name === "Vault Wisp");
  const w = await wisp();
  assert.ok(w.waits);
  await f.dm({ type: "update", id: w.id, hp: w.hp - 5 });
  assert.equal((await wisp()).waits, undefined);
});
