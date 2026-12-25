// Run from repository root: node --test app/tests/map-exits.test.js
// Walking to another map (engine/map-exits.js, content/map-exits.json): a player who moves a hero through an exit takes the
// hero and companions there; closed doors and the lair exit seal hold; the DM's drags and a switched-off table take nobody;
// a road keeps the hero's place on the village paths. The shipped campaigns' files are checked at the end.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const MapExits = require("../engine/map-exits.js");
const { serve, sheet } = require("./darkness-kit.js");
const { actionHeaders } = require("./server-test-kit.js");

const names = ["00 Hall", "01 Yard", "02 Road", "03 Mill"];
const url = name => "/content/Lairs/images/" + encodeURIComponent(name + " map.png");
const [HALL, YARD, ROAD, MILL] = names.map(url);
const png = () => { const b = Buffer.alloc(33); Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]).copy(b); b.writeUInt32BE(13, 8); b.write("IHDR", 12, "ascii"); b.writeUInt32BE(1000, 16); b.writeUInt32BE(1000, 20); return b; };
const EXITS = { version: 1, exits: [
  { map: "00 Hall", name: "East door", area: [0.4, 0.4, 0.5, 0.6], door: [0.5, 0.5], to: "01 Yard", arrive: { x: [0.225, 0.275], y: [0.525, 0.575] } },
  { map: "01 Yard", name: "West edge", area: [0, 0, 0.1, 1], to: "00 Hall", arrive: { x: [0.225, 0.275], y: [0.525, 0.575] } },
  { map: "01 Yard", name: "Road out", area: [0.9, 0, 1, 1], to: "02 Road", stop: "fork", arrive: { x: [0.325], y: [0.525, 0.525] } },
  { map: "01 Yard", name: "To the Mill", area: [0, 0.9, 1, 1], to: "03 Mill", closed: { door: [0.5, 0.5], to: "00 Hall", arrive: { x: [0.125], y: [0.125, 0.125] } } }
] };
const PATHS = { version: 1, size: [100, 100],
  stops: [{ id: "hall", name: "the Hall", x: 50, y: 50, building: true, map: "00 Hall", maps: ["01 Yard"] }, { id: "fork", name: "the fork", x: 50, y: 80, map: "02 Road" }],
  paths: [{ ends: ["hall", "fork"], map: "02 Road", road: "the hall road" }] };
const seg = (ax, ay, bx, by) => ({ a: { x: ax, y: ay }, b: { x: bx, y: by } });
const config = (map, door, id) => ({ version: 1, map, vision: { ambient: "bright", walls: [], windows: [], lights: [], doors: [{ ...seg(0.5, 0.4, 0.5, 0.6), ...door }] }, doorIds: [id], lightIds: [] });

test("the file is checked, and only a move from outside into an exit counts", () => {
  const said = [];
  const data = MapExits.normalize({ version: 1, exits: [...EXITS.exits, { map: "99 Nowhere", to: "00 Hall", area: [0, 0, 1, 1] }, { map: "00 Hall", to: "01 Yard", area: [0.5, 0, 0.4, 1] }] },
    name => (names.includes(name) ? url(name) : ""), m => said.push(m));
  assert.equal(data.exits.length, 4);
  assert.equal(said.length, 2);
  assert.equal(MapExits.entered(data, HALL, { x: 0.3, y: 0.5 }, { x: 0.45, y: 0.5 }).name, "East door");
  assert.equal(MapExits.entered(data, HALL, { x: 0.42, y: 0.5 }, { x: 0.45, y: 0.5 }), null, "already inside");
  assert.equal(MapExits.entered(data, YARD, { x: 0.3, y: 0.5 }, { x: 0.45, y: 0.5 }), null);
  assert.equal(MapExits.normalize({ version: 2 }, () => ""), null);
});

async function game(t, door = { state: "open" }) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "vtt-exits-")), data = path.join(root, "data"), content = path.join(root, "content");
  fs.mkdirSync(data); fs.mkdirSync(path.join(content, "Lairs", "images"), { recursive: true }); fs.mkdirSync(path.join(content, "content"));
  for (const name of names) fs.writeFileSync(path.join(content, "Lairs", "images", name + " map.png"), png());
  fs.writeFileSync(path.join(content, "content", "map-exits.json"), JSON.stringify(EXITS));
  fs.writeFileSync(path.join(content, "content", "village-paths.json"), JSON.stringify(PATHS));
  const f = await serve(t, { root, data, content });
  const post = async body => {
    const r = await fetch(f.base + "/api/map-configuration", { method: "POST", headers: { "X-Role": "dm", "X-Name": "Test DM", "Content-Type": "application/json", ...await actionHeaders(f.base, "dm") }, body: JSON.stringify(body) });
    assert.ok(r.ok, body.type + ": " + r.status + " " + await r.text());
  };
  const save = async (url, d, id) => {
    await post({ type: "save", url, configuration: config(url, d, id) });
    await post({ type: "toggle", url, enabled: true });
  };
  await save(HALL, door, "east-door");
  await save(MILL, { state: "closed" }, "mill-door");
  f.watcher = await f.screen("dm", "Test DM");
  for (const map of names.map(url)) await f.dm({ type: "grid", url: map, cols: 20 });
  await f.dm({ type: "sheet", owner: "Player One", sheet: sheet("hero-00a", "Hero A") });
  await f.dm({ type: "sheet", owner: "Player One", sheet: sheet("pal-0001", "Pal", { role: "npc", companionOf: "hero-00a" }) });
  await f.dm({ type: "add", map: HALL, sheetId: "pal-0001", x: 0.125, y: 0.125, kind: "npc", name: "Pal" });
  f.one = await f.screen("player", "Player One", "hero-00a");
  await f.sync(f.watcher, f.one);
  f.token = async (id = "hero-00a") => { await f.sync(f.watcher); return f.watcher.state().tokens.find(k => k.sheetId === id); };
  f.room = async () => { await f.sync(f.watcher); return f.watcher.state().sheets.find(s => s.id === "hero-00a").room; };
  f.walk = async (x, y, who = "hero-00a") => f.action({ type: "move", id: (await f.token(who)).id, x, y }, "Player One", "player");
  // puts the hero somewhere as the DM's drag does: no exit is taken
  f.put = async (x, y) => f.dm({ type: "move", id: (await f.token()).id, x, y });
  return f;
}

test("a player walks through a door: the hero and companion go, nobody else's view does, and no bounce back", async t => {
  const f = await game(t);
  await f.put(0.325, 0.525);
  assert.equal(await f.room(), HALL, "the DM's own drag takes nobody");
  const before = f.watcher.state().map;
  assert.deepEqual(await f.walk(0.425, 0.525), [200, JSON.stringify({ went: "hero-00a" })]);
  const hero = await f.token(), pal = await f.token("pal-0001");
  assert.equal(await f.room(), YARD);
  assert.deepEqual([hero.map, hero.x, hero.y], [YARD, 0.225, 0.525]);
  assert.equal(pal.map, YARD);
  assert.equal(f.watcher.state().map, before, "the table's map is left alone");
  await f.sync(f.one);
  assert.equal(f.one.state().sheets.find(s => s.id === "hero-00a").room, YARD, "the player's screen follows the hero's room");
  assert.ok(f.one.said("Hero A goes to 01 Yard."));
  await f.walk(0.275, 0.525);
  assert.equal(await f.room(), YARD);
  await f.walk(0.075, 0.525);
  assert.equal(await f.room(), HALL, "walking into the yard's edge leads back");
  // the DM alone is told of the exits
  const catalogAs = async (role, name) => (await fetch(f.base + "/api/catalog?role=" + role, { headers: { "X-Role": role, "X-Name": name, ...await actionHeaders(f.base, role, name) } })).json();
  assert.equal((await catalogAs("dm", "Test DM")).exits.length, 4);
  assert.equal((await catalogAs("player", "Player One")).exits, undefined);
  // a player has the ways out of the hero's own room as named travel points, and no other room's
  const mine = f.one.state().playerExits;
  assert.equal(mine.map, f.one.state().sheets.find(s => s.id === "hero-00a").room);
  assert.ok(mine.exits.length > 0 && mine.exits.every(e => e.name && e.to && e.area.length === 4));
  assert.ok(!JSON.stringify(mine).includes("West edge"), "the yard's way out is not told in the hall");
});

test("a companion's token, or a table with it switched off, takes nobody", async t => {
  const f = await game(t);
  await f.put(0.325, 0.525);
  await f.walk(0.425, 0.425, "pal-0001");
  assert.equal(await f.room(), HALL);
  assert.equal((await f.action({ type: "autoTravel", on: false }, "Player One", "player"))[0], 403);
  await f.dm({ type: "autoTravel", on: false });
  await f.walk(0.425, 0.525);
  assert.equal(await f.room(), HALL);
  assert.equal(f.watcher.state().autoTravel, false, "the DM's switch shows it off");
  await f.dm({ type: "autoTravel", on: true });
  await f.put(0.325, 0.525);
  await f.walk(0.425, 0.525);
  assert.equal(await f.room(), YARD);
});

test("a closed or locked door keeps the hero in", async t => {
  for (const [door, words] of [[{ state: "closed" }, "The door is closed."], [{ state: "closed", locked: true }, "This door is locked."]]) {
    await t.test(words, async t => {
      const f = await game(t, door);
      await f.put(0.325, 0.525);
      assert.deepEqual(await f.walk(0.425, 0.525), [200, JSON.stringify({ message: words })]);
      const hero = await f.token();
      assert.deepEqual([hero.map, hero.x, hero.y], [HALL, 0.325, 0.525]);
    });
  }
});

test("the lair exit seal holds while a monster stands", async t => {
  const f = await game(t, { state: "open", exitSealed: true });
  await f.dm({ type: "autoFight", on: false }); // no initiative or turns: this is about the seal alone
  await f.dm({ type: "add", map: HALL, x: 0.875, y: 0.875, kind: "monster", name: "Foe", hpMax: 5 });
  await f.put(0.325, 0.525);
  const [status, text] = await f.walk(0.425, 0.525);
  assert.equal(status, 200);
  assert.match(text, /pulls you back/);
  assert.equal(await f.room(), HALL);
  await f.sync(f.watcher);
  await f.dm({ type: "remove", id: f.watcher.state().tokens.find(k => k.name === "Foe").id });
  await f.walk(0.425, 0.525);
  assert.equal(await f.room(), YARD);
});

test("a road keeps the hero's place on the village paths, and the DM alone is told of the road roll", async t => {
  const f = await game(t);
  await f.dm({ type: "room", id: "hero-00a", url: YARD });
  await f.put(0.525, 0.525);
  await f.walk(0.925, 0.525);
  assert.equal(await f.room(), ROAD);
  assert.equal(f.watcher.state().travel.groups[0].at, "fork");
  await f.sync(f.watcher, f.one);
  const told = f.watcher.messages.filter(m => m.type === "chat").map(m => m.entry.text).filter(s => /road d20/.test(s));
  assert.deepEqual(told, ["Hero A is on the hall road (map 02). ROLL the road d20 now (this journey's one roll)."]);
  assert.ok(!f.one.raw.includes("road d20"));
});

test("an exit to a building whose door is shut leads outside it instead", async t => {
  const f = await game(t);
  await f.dm({ type: "room", id: "hero-00a", url: YARD });
  await f.put(0.525, 0.525);
  await f.walk(0.525, 0.925);
  const hero = await f.token();
  assert.deepEqual([hero.map, hero.x, hero.y], [HALL, 0.125, 0.125]);
});

// ----- the shipped campaigns (a campaign gets its file on its own branch) -----
const campaigns = path.join(__dirname, "..", "..", "campaigns");
for (const campaign of fs.readdirSync(campaigns, { withFileTypes: true }).filter(d => d.isDirectory()).map(d => d.name)) {
  const root = path.join(campaigns, campaign), file = path.join(root, MapExits.FILE);
  test(campaign + ": every exit is used, its doors exist and nobody arrives on an exit", { skip: !fs.existsSync(file) && "no map-exits.json" }, () => {
    const images = path.join(root, "Lairs", "images"), maps = new Map();
    for (const f of fs.readdirSync(images)) { const m = f.match(/^(.+) map\.\w+$/i); if (m) maps.set(m[1], m[1]); }
    const raw = JSON.parse(fs.readFileSync(file, "utf8")), said = [];
    const data = MapExits.normalize(raw, name => maps.get(name) || "", m => said.push(m));
    assert.deepEqual(said, []);
    assert.equal(data.exits.length, raw.exits.length);
    const doors = new Map();
    for (const f of fs.readdirSync(path.join(root, "content", "map-configs"))) {
      const c = JSON.parse(fs.readFileSync(path.join(root, "content", "map-configs", f), "utf8"));
      doors.set(decodeURIComponent(c.map.split("/").pop()).replace(/ map\.\w+$/i, ""), c.vision.doors);
    }
    const hasDoor = (map, at) => (doors.get(map) || []).some(d => Math.hypot((d.a.x + d.b.x) / 2 - at[0], (d.a.y + d.b.y) / 2 - at[1]) < 0.03);
    const clear = (map, arrive, what) => { for (const x of arrive.x) for (const y of arrive.y) assert.equal(data.exits.find(e => e.map === map && MapExits.inside(e, { x, y })), undefined, what + " arrives on an exit of " + map); };
    for (const e of data.exits) {
      const what = e.map + ", " + e.name;
      if (e.door) assert.ok(hasDoor(e.map, e.door), what + ": no door there");
      if (e.arrive) clear(e.to, e.arrive, what);
      if (e.closed) { assert.ok(hasDoor(e.to, e.closed.door), what + ": no door on " + e.to); if (e.closed.arrive) clear(e.closed.to, e.closed.arrive, what); }
    }
    const paths = path.join(root, "content", "village-paths.json");
    if (fs.existsSync(paths)) {
      const stops = new Set(JSON.parse(fs.readFileSync(paths, "utf8")).stops.map(s => s.id));
      for (const e of data.exits) if (e.stop) assert.ok(stops.has(e.stop), e.name + ": " + e.stop);
    }
  });
}
