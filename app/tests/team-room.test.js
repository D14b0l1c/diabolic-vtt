// Run from repository root: node --test app/tests/team-room.test.js
// teamRoom { group, url }: the DM sends every hero of one group (the group numbers of the "team" action) to a room, each with
// its companions, so a campaign without the Devil's Die can split its party as the Halloween expedition does and join it again.
// On a small campaign folder of two rooms (darkness-kit.js): the groups are sent apart and back together, the other group stays
// where it is, an empty group is answered, a player is refused, and a campaign.json that switches the split party off closes it.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { fixture, sheet, HALL, OTHER } = require("./darkness-kit.js");
const CampaignManifest = require("../engine/campaign-manifest.js");

test("the DM sends a group to a room with its companions, and the groups join again", async t => {
  const f = await fixture(t, { configuration: null });
  await f.dm({ type: "sheet", sheet: sheet("pet-00a", "Hound", { role: "npc", companionOf: "hero-00a", level: 1 }) });
  await f.dm({ type: "sheet", owner: "Player Three", sheet: sheet("hero-00c", "Hero C") });
  await f.sync(f.watcher);
  await f.dm({ type: "add", map: HALL, sheetId: "pet-00a", name: "Hound", kind: "npc", x: 0.3, y: 0.5 });
  for (const [id, group] of [["hero-00a", 1], ["hero-00b", 2], ["hero-00c", 1]]) await f.dm({ type: "team", id, group });
  await f.sync(f.watcher);
  const rooms = () => Object.fromEntries(f.watcher.state().sheets.map(s => [s.id, s.room]));
  const tokenMap = id => f.watcher.state().tokens.find(k => k.sheetId === id).map;

  // a player cannot send a group
  const [status] = await f.action({ type: "teamRoom", group: 1, url: OTHER }, "Player One", "player");
  assert.equal(status, 403);
  // group 1 goes to the other room: its two heroes and Hero A's hound; group 2 stays in the hall
  await f.dm({ type: "teamRoom", group: 1, url: OTHER });
  await f.sync(f.watcher);
  assert.deepEqual([rooms()["hero-00a"], rooms()["hero-00c"], rooms()["pet-00a"], rooms()["hero-00b"]], [OTHER, OTHER, OTHER, HALL]);
  assert.deepEqual(["hero-00a", "hero-00c", "pet-00a", "hero-00b"].map(tokenMap), [OTHER, OTHER, OTHER, HALL]);
  assert.ok(f.watcher.said("Group 1 (Hero A, Hero C) go to 01 Other."), "everybody is told who went where");
  // an empty group is answered and nothing moves
  assert.deepEqual(await f.action({ type: "teamRoom", group: 5, url: HALL }), [200, JSON.stringify({ message: "Group 5 has no heroes." })]);
  // and together again
  await f.dm({ type: "teamRoom", group: 2, url: OTHER });
  await f.sync(f.watcher);
  assert.deepEqual(Object.values(rooms()).filter(Boolean), [OTHER, OTHER, OTHER, OTHER]);
});

test("a campaign that keeps its party together closes teamRoom", () => {
  const off = { features: { splitParty: false } }, on = { features: { splitParty: true } };
  assert.deepEqual(CampaignManifest.featuresOf({ type: "teamRoom", group: 1, url: HALL }), ["splitParty"]);
  assert.deepEqual(CampaignManifest.switchedOff(off, { type: "teamRoom", group: 1, url: HALL }), { feature: "splitParty", label: "groups in different rooms" });
  assert.equal(CampaignManifest.switchedOff(on, { type: "teamRoom", group: 1, url: HALL }), null);
});
