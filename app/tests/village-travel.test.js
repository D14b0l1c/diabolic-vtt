// Run from repository root: node --test app/tests/village-travel.test.js
// Travel between places (engine/village-travel.js, content/village-paths.json): the file is checked against the campaign's
// maps, the DM is offered only the next stops, a group goes by road and arrives, one road roll is due per journey, a step can
// be taken back, a player is sent nothing of it, and a campaign without the file has none of it.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const VillageTravel = require("../engine/village-travel.js");
const { serve, sheet } = require("./darkness-kit.js");

const maps = ["00 Temple", "01 Road", "02 Mill", "03 Lane"];
const url = name => "/content/Lairs/images/" + encodeURIComponent(name + " map.png");
const PATHS = { version: 1, title: "Test travel", size: [100, 100], rule: "One roll per journey.",
  stops: [{ id: "temple", name: "the Temple", x: 50, y: 50, building: true, map: "00 Temple" }, { id: "fork", name: "the fork", x: 50, y: 80, map: "01 Road" },
    { id: "mill", name: "the Mill", x: 80, y: 50, building: true, map: "02 Mill" }],
  paths: [{ ends: ["temple", "fork"], map: "01 Road", road: "the temple road", text: "Who is met.", enter: { temple: { x: [0.25], y: [0.25, 0.25] } } },
    { ends: ["fork", "mill"], map: "03 Lane", road: "the lane", clockwise: true }] };
const png = () => { const b = Buffer.alloc(33); Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]).copy(b); b.writeUInt32BE(13, 8); b.write("IHDR", 12, "ascii"); b.writeUInt32BE(1000, 16); b.writeUInt32BE(1000, 20); return b; };

test("the file is checked, compass words are read from the picture, and only neighbours are offered", () => {
  const said = [];
  const data = VillageTravel.normalize({ ...PATHS, stops: [...PATHS.stops, { id: "lost", name: "Lost", x: 1, y: 1, map: "99 Nowhere" }],
    paths: [...PATHS.paths, { ends: ["temple", "lost"], map: "01 Road" }] }, name => (maps.includes(name) ? url(name) : ""), m => said.push(m));
  assert.equal(said.length, 2);
  assert.deepEqual(data.stops.map(s => s.id), ["temple", "fork", "mill"]);
  assert.deepEqual(VillageTravel.options(data, "fork").map(o => [o.to, o.direction, o.road]), [["temple", "north", "the temple road"], ["mill", "north-east", "the lane, clockwise"]]);
  assert.deepEqual(VillageTravel.options(data, "temple").map(o => [o.to, o.direction]), [["fork", "south"]]);
  assert.equal(VillageTravel.options(data, "mill")[0].road, "the lane, counterclockwise");
  // a crossing may be stood on from any map whose road runs through it
  assert.deepEqual(VillageTravel.stopOf(data, "fork").maps, [url("01 Road"), url("03 Lane")]);
  assert.equal(VillageTravel.positionOf(data, null, url("01 Road")), null);
  assert.equal(VillageTravel.positionOf(data, null, url("02 Mill")).stop, "mill");
  assert.equal(VillageTravel.normalize({ version: 2 }, () => ""), null);
});

test("one road roll per journey, waiting on a cleared road", () => {
  const label = m => m;
  assert.equal(VillageTravel.roll("", null, "a", label).due, true);
  assert.equal(VillageTravel.roll("", "a", "b", label).due, false);
  assert.equal(VillageTravel.roll("cleared", null, "a", label).due, false);
  assert.equal(VillageTravel.roll("patrol", null, "a", label).due, false);
  assert.equal(VillageTravel.rolledAfter("cleared", null, "a"), null);
  assert.equal(VillageTravel.rolledAfter("patrol", null, "a"), "a");
  assert.equal(VillageTravel.rolledAfter("", "a", "b"), "a");
});

async function game(t, paths) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "vtt-travel-")), data = path.join(root, "data"), content = path.join(root, "content");
  fs.mkdirSync(data); fs.mkdirSync(path.join(content, "Lairs", "images"), { recursive: true }); fs.mkdirSync(path.join(content, "content"));
  for (const name of maps) fs.writeFileSync(path.join(content, "Lairs", "images", name + " map.png"), png());
  if (paths) fs.writeFileSync(path.join(content, "content", "village-paths.json"), JSON.stringify(paths));
  const f = await serve(t, { root, data, content });
  f.watcher = await f.screen("dm", "Test DM");
  await f.dm({ type: "grid", url: url("00 Temple"), cols: 20 });
  await f.dm({ type: "sheet", owner: "Player One", sheet: sheet("hero-00a", "Hero A") });
  await f.dm({ type: "sheet", owner: "Player Two", sheet: sheet("hero-00b", "Hero B") });
  await f.sync(f.watcher);
  return f;
}

test("a group goes by road, arrives, turns back, and the players are sent nothing of it", async t => {
  const f = await game(t, PATHS), one = await f.screen("player", "Player One", "hero-00a");
  const groups = async () => { await f.sync(f.watcher, one); return f.watcher.state().travel.groups; };
  const rooms = () => f.watcher.state().sheets.map(s => s.room);
  const go = (op, extra) => f.dm({ type: "travel", op, group: 1, ...extra });

  let [g] = await groups();
  assert.equal(g.at, "temple");
  assert.deepEqual(g.options.map(o => [o.to, o.direction, o.number, o.roll.due]), [["fork", "south", 1, true]]);
  assert.equal((await f.action({ type: "travel", op: "go", group: 1, to: "fork" }, "Player One", "player"))[0], 403);
  assert.deepEqual(await f.action({ type: "travel", op: "go", group: 1, to: "mill" }), [200, JSON.stringify({ message: "That place cannot be reached from here in one step." })]);

  await go("go", { to: "fork" });
  [g] = await groups();
  assert.equal(g.at, "fork");
  assert.deepEqual(rooms(), [url("01 Road"), url("01 Road")]);
  const token = f.watcher.state().tokens.find(k => k.sheetId === "hero-00a");
  assert.ok(token.x < 0.35 && token.y < 0.35, "placed at the end of the road they came from");
  assert.deepEqual(g.options.map(o => [o.to, o.roll.due]), [["temple", false], ["mill", false]], "the journey has had its roll");

  await go("go", { to: "mill" });
  [g] = await groups();
  assert.deepEqual([g.at, g.toward, g.options.length, g.back], ["fork", "mill", 0, "Turn back to the fork"]);
  assert.deepEqual(rooms(), [url("03 Lane"), url("03 Lane")]);
  await go("arrive");
  [g] = await groups();
  assert.deepEqual([g.at, g.toward], ["mill", undefined]);
  assert.deepEqual(rooms(), [url("02 Mill"), url("02 Mill")]);
  assert.equal(g.options[0].roll.due, true, "a new journey has its own roll");

  await go("back");
  [g] = await groups();
  assert.deepEqual([g.at, g.toward], ["fork", "mill"]);
  assert.deepEqual(rooms(), [url("03 Lane"), url("03 Lane")]);

  // a cleared road takes no roll
  await go("set", { to: "temple" });
  await go("road", { road: url("01 Road"), status: "cleared" });
  [g] = await groups();
  assert.equal(g.options[0].roll.words, "Cleared road: no roll.");

  // two groups travel apart
  await f.dm({ type: "team", id: "hero-00b", group: 2 });
  await f.dm({ type: "travel", op: "go", group: 2, to: "fork" });
  const two = await groups();
  assert.deepEqual(two.map(x => [x.group, x.at]), [[1, "temple"], [2, "fork"]]);
  assert.deepEqual(rooms(), [url("00 Temple"), url("01 Road")]);

  assert.ok(one.messages.filter(m => m.type === "state" || m.type === "hello").every(m => !("travel" in m.state)));
  assert.ok(!one.raw.includes("the lane") && !one.raw.includes("Who is met"), "no path name or note reaches a player");
});

test("a campaign without the file has no travel view", async t => {
  const f = await game(t, null);
  assert.equal(f.watcher.state().travel, undefined);
  assert.deepEqual(await f.action({ type: "travel", op: "go", group: 1, to: "fork" }), [200, JSON.stringify({ message: "This campaign has no village paths." })]);
});
