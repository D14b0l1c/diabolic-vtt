// Run from repository root: node --test app/tests/storage-fixture.test.js
// The shared test installation (storage-fixture-kit.js) as the server keeps it now: what a change of the storage has to bring
// over unchanged. It restarts with every file and every screen's view equal, a switch to the other game and back loses nothing,
// players are told none of the hidden things, and building it twice gives the same contents. A test named "today:" records what
// the server does now where that looks wrong; a change of it is a decision, not an accident (docs/engineering/storage-inventory.md).
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { build, listFiles, contents, normalise, until, HIDDEN, ADA, BRAM, LANDING, CELLAR } = require("./storage-fixture-kit.js");
const SavedHeroes = require("../engine/saved-heroes.js");
const { apiFixture } = require("./api-test-kit.js");
const { game: protectedGame } = require("./auth-kit.js");

const TIME = { timeout: 170000 };
const json = file => JSON.parse(fs.readFileSync(file, "utf8"));
const names = list => list.map(x => x.name);

test("the installation holds what it says: two games, the same ids with different numbers, and every kind of state", TIME, async t => {
  const f = await build(t), s = json(f.stateFile), second = json(f.second.stateFile);
  // two games of two campaigns; the first one runs
  assert.deepEqual([json(path.join(f.data, "games", "main", "game.json")).layout, json(path.join(f.data, "games", f.second.id, "game.json")).layout, json(path.join(f.data, "games", "active.json")).id], ["root", "folder", "main"]);
  const spear = dir => json(path.join(dir, "content", "rules-catalog.json")).entries.find(e => e.id === "marsh-spear");
  assert.deepEqual([spear(f.content).damage, spear(path.join(f.data, "games", f.second.id, "campaign")).damage], ["1d6", "2d8"]);
  assert.equal((await f.get("/api/rules-catalog?kind=weapon")).options.find(e => e.id === "campaign:weapon:marsh-spear").damage, "1d6", "the first game's own numbers");
  // the shared hero: grown in the second game, older in the first, and the saved heroes have the newer one
  const ada = g => g.sheets.find(x => x.id === ADA), saved = fs.readdirSync(path.join(f.data, "saved-heroes")).filter(n => n.endsWith(".json")).map(n => json(path.join(f.data, "saved-heroes", n)));
  assert.deepEqual([[ada(s).level, ada(s).hpMax], [ada(second).level, ada(second).hpMax]], [[3, 28], [4, 36]]);
  const kept = saved.find(e => e.id === ADA);
  assert.deepEqual([kept.sheet.level, kept.sheet.hpMax, Object.keys(kept.seen).sort()], [4, 36, [f.second.id, "main"].sort()]);
  // the fight: paused, on Ada, whose action is used and who has walked 5 of 30 feet; two hounds hurt by different amounts
  const fight = s.init[LANDING];
  assert.deepEqual([s.paused, fight.order[fight.turn].name, fight.order[fight.turn].did], [true, "Ada", { action: "hand" }]);
  assert.ok(s.movementLedger.length, "the walk is saved");
  assert.deepEqual(s.tokens.filter(x => x.name === "Bog Hound").map(x => [x.hp, x.hpMax]), [[8, 11], [4, 11]]);
  // the blessing held by concentration, and the wand with two of three charges left
  const fx = s.effects.ledger.effects, held = s.effects.concentration.by["sheet:" + BRAM];
  assert.equal(fx.find(e => e.instanceId === "fx-lantern-blessing").link, held.id);
  assert.equal(fx.find(e => e.instanceId === "fx-reed-wand").remaining, 2);
  // the claimed reward and the hidden one, the darkness door, what was explored
  assert.deepEqual([ada(s).carried, names(s.party.items), s.party.stash], [[{ name: "Silver Reed", qty: 1 }], ["Drowned Crown"], { gp: 25 }]);
  assert.deepEqual(s.darknessDoorState[CELLAR].doors, { "cellar-shade": { state: "open" } });
  assert.ok(s.exploration.maps[LANDING][ADA]);
  // the uploaded picture is there, the Ferryman's is not
  const has = url => fs.existsSync(path.join(f.data, "uploads", decodeURIComponent(url.slice("/uploads/".length))));
  assert.deepEqual([has(f.pictures.ada), has(f.pictures.ferryman)], [true, false]);
});

test("a restart changes no file, and the DM and both players are sent what they were sent before", TIME, async t => {
  const f = await build(t);
  const views = await f.capture(), files = listFiles(f.data);
  await f.restart();
  assert.deepEqual(listFiles(f.data), files, "starting writes nothing new");
  assert.deepEqual(await f.capture(), views);
  assert.deepEqual(listFiles(f.data), files, "and neither do screens that come and go");
});

test("players are sent none of the hidden things, and each only what is its own", TIME, async t => {
  const f = await build(t), { dm, one, two } = await f.capture();
  const text = v => JSON.stringify(v), dmText = text(dm);
  for (const word of HIDDEN.forBoth) {
    if (word !== "secret-panel") assert.ok(dmText.includes(word), "the DM is told: " + word); // (the setup's own ids are asked for with the setup)
    for (const [who, v] of [["Player One", one], ["Player Two", two]]) assert.ok(!text(v).includes(word), who + " is told: " + word);
  }
  for (const word of HIDDEN.forTwo) { assert.ok(text(one).includes(word)); assert.ok(!text(two).includes(word), "Player Two is told: " + word); }
  // each player has the doors and creatures of its own hero's room only, and never the secret door
  assert.deepEqual(one.state.playerDoors.markers.map(d => [d.x, d.y, d.state]), [[0.5, 0.5, "open"]]);
  assert.deepEqual([two.state.playerDoors.map, two.state.playerDoors.markers.length], [CELLAR, 1]);
  assert.deepEqual([names(one.state.tokens), names(two.state.tokens)], [["Ada", "Bog Hound", "Bog Hound", "Ferryman"], ["Bram"]]);
  assert.deepEqual(Object.keys(two.state.init), [], "the fight is in the other room");
  assert.ok(!text(two).includes("Bog Hound") && !text(two).includes("socks"), "nor is Player Two told of the hounds or of what Ada carries");
});

test("leaving for the other game and coming back keeps both, each with its own numbers", TIME, async t => {
  const f = await build(t), key = { "x-game-key": f.second.dmKey };
  const views = await f.capture(), before = listFiles(f.data);
  await f.post("/api/games/" + f.second.id + "/resume", {}, key);
  assert.equal((await f.get("/api/rules-catalog?kind=weapon")).options.find(e => e.id === "campaign:weapon:marsh-spear").damage, "2d8");
  const dm = await f.screen("dm", "Test DM", "&gamekey=" + encodeURIComponent(f.second.dmKey));
  assert.deepEqual(dm.hello.state.sheets.map(x => [x.name, x.hpMax]), [["Ada", 36]]);
  assert.ok(!JSON.stringify(dm.hello).includes("Ferryman"), "nothing of the first game");
  await f.close(dm);
  await f.post("/api/games/main/resume", {}, key);
  assert.deepEqual(await f.capture(), views);
  // only the date each game was last played and the note of which game runs are written anew
  const after = listFiles(f.data), changed = Object.keys(after).filter(k => !before[k] || after[k].sha256 !== before[k].sha256);
  assert.deepEqual(Object.keys(before).filter(k => !after[k]), []);
  assert.deepEqual(changed.sort(), ["games/active.json", "games/" + f.second.id + "/game.json", "games/main/game.json"].sort());
});

test("building it twice gives the same contents", TIME, async t => {
  const [a, b] = await Promise.all([build(t), build(t)]);
  const one = contents(a.data), two = contents(b.data);
  assert.deepEqual(Object.keys(one), Object.keys(two));
  assert.deepEqual(one, two);
  assert.notDeepEqual(listFiles(a.data), listFiles(b.data), "without the normalising they differ: the ids and times are really there");
});

test("the normalising keeps what matters: another reference, order, a zero, a null and an absent field are differences", () => {
  const id = n => "0000000" + n + "-0000-4000-8000-000000000000", n = v => normalise(v, { build: true });
  assert.deepEqual(n({ tokens: [{ id: id(1) }, { id: id(2) }], up: id(1), at: 1790000000000 }), n({ tokens: [{ id: id(3) }, { id: id(4) }], up: id(3), at: 1790000000001 }));
  assert.notDeepEqual(n({ tokens: [{ id: id(1) }, { id: id(2) }], up: id(1) }), n({ tokens: [{ id: id(3) }, { id: id(4) }], up: id(4) }));
  for (const [a, b] of [[[1, 2], [2, 1]], [{ hp: 0 }, { hp: null }], [{ hp: null }, {}], [{ on: false }, {}], [{ x: -0.5 }, { x: 0.5 }]]) assert.notDeepEqual(n(a), n(b));
});

// ---------- what looks wrong today ----------
test("today: an action is answered before it is on the disk", TIME, async t => {
  const f = await build(t), dm = await f.screen("dm", "Test DM");
  await f.settled();
  await f.act(dm, { type: "chat", text: "Is this line safe yet?" });
  assert.ok(!fs.readFileSync(f.stateFile, "utf8").includes("safe yet"), "answered, and the file has nothing of it");
  await until("it is saved a moment later", () => fs.readFileSync(f.stateFile, "utf8").includes("safe yet"));
});

test("today: after a restart the players are told the table runs itself until the DM does something: that is kept in memory only", TIME, async t => {
  const f = await build(t);
  assert.equal((await f.capture()).one.state.selfRun, undefined, "a DM at work");
  await f.restart();
  assert.equal((await f.capture({ dmAtWork: false })).one.state.selfRun, true, "the DM's screen is connected, but has done nothing since the start");
  assert.equal((await f.capture()).one.state.selfRun, undefined);
});

test("today: a backup of the game leaves out the room setups, so a door stays as it is when an older game is restored", TIME, async t => {
  const f = await build(t), dm = await f.screen("dm", "Test DM"), h = { "x-connection": dm.id };
  const gate = async () => (await f.get("/api/map-configuration?map=" + encodeURIComponent(LANDING), h)).configuration;
  const [backup] = await f.get("/api/v1/game/backups", h), now = await gate();
  assert.equal(now.vision.doors[0].state, "open", "open when the backup was made");
  now.vision.doors[0].state = "closed";
  await f.post("/api/map-configuration", { type: "save", url: LANDING, configuration: now }, h);
  await f.post("/api/v1/game/backups/" + backup.id + "/restore", {}, h);
  assert.equal((await gate()).vision.doors[0].state, "closed");
});

test("today: a token whose picture is gone keeps its address: nothing says so, at the start or to a screen", TIME, async t => {
  const f = await build(t);
  await f.restart();
  assert.ok(!/ferryman/i.test(f.s.output));
  const { one } = await f.capture();
  assert.equal(one.state.tokens.find(x => x.name === "Ferryman").url, f.pictures.ferryman);
  assert.match(await f.get(f.pictures.ada).then(() => "there"), /there/);
  await assert.rejects(f.get(f.pictures.ferryman), /404/);
});

test("today: only asking which game is open makes a record on the disk, and anybody may ask", async t => {
  const f = await apiFixture(t), record = path.join(f.data, "games", "main", "game.json");
  assert.ok(!fs.existsSync(record));
  assert.equal((await f.get("/api/games/running")).status, 200);
  assert.ok(json(record).joinCode);
});

test("today: opening a saved game that cannot be read answers as if all were well, and the game starts empty beside the unread file", TIME, async t => {
  const f = await build(t), dir = path.dirname(f.second.stateFile);
  fs.writeFileSync(f.second.stateFile, fs.readFileSync(f.second.stateFile, "utf8").slice(0, -20));
  const { game, ...rest } = await f.post("/api/games/" + f.second.id + "/resume", {}, { "x-game-key": f.second.dmKey });
  assert.deepEqual([game.id, rest], [f.second.id, {}], "no word of it in the answer");
  assert.deepEqual(json(f.second.stateFile).sheets, []);
  assert.equal(fs.readdirSync(dir).filter(n => /^state\.corrupt-.+\.json$/.test(n)).length, 1);
});

test("today: a new join code is answered as made although it could not be written, and after a restart the old one works again", async t => {
  const f = await protectedGame(t), dm = await f.dmLogin(), players = body => f.req("/api/auth/players", { cookie: dm, method: "POST", body });
  const [, made] = await players({ action: "add", name: "Player One" });
  fs.mkdirSync(f.authFile + ".tmp"); // the second file the records are written to cannot be opened
  const [status, reset] = await players({ action: "reset", name: "Player One" });
  assert.equal(status, 200);
  assert.equal((await f.login("player", made.code, "Player One")).status, 401, "the old code ends, in memory");
  await f.stop(); await f.start();
  assert.deepEqual([(await f.login("player", made.code, "Player One")).status, (await f.login("player", reset.code, "Player One")).status], [200, 401]);
});

test("today: a hero that grows before its new game is first saved has not grown for the saved heroes", t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "vtt-heroes-")); t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const heroes = SavedHeroes.create({ dir }), hero = level => [{ sheet: { id: ADA, name: "Ada", level }, player: "Player One", picture: null }];
  heroes.sync(hero(3), { id: "main", name: "First" });
  heroes.sync(hero(4), { id: "g-2", name: "Second" }); // loaded and raised within the one save: the first look only notes it
  assert.equal(heroes.get(ADA).sheet.level, 3);
  heroes.sync(hero(5), { id: "g-2", name: "Second" });
  assert.equal(heroes.get(ADA).sheet.level, 5, "only the next change is kept");
});
