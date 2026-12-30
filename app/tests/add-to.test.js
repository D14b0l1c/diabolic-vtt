// Run from repository root: node --test app/tests/add-to.test.js
// "Add to a campaign or game" (client/add-to.js): what the builder pages offer.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const AddTo = require("../client/add-to.js");

const games = { running: "g2", games: [{ id: "g0", name: "My working copy", mode: "authoring", campaign: { title: "Reef" }, joinCode: "AAAAAA" }, { id: "g1", name: "Old", mode: "play", campaign: { title: "Reef" } }, { id: "g2", name: "Friday", mode: "play", campaign: { title: "Friday" } }] };
const campaigns = [{ id: "reef", ref: "custom/reef", kind: "custom", title: "Reef" }, { id: "winter", ref: "builtin/winter", kind: "prebuilt", title: "Winter" }];

test("the open game comes first, Create sessions last, and a built-in campaign is not offered", () => {
  const all = AddTo.places({ games, campaigns });
  assert.deepEqual(all.map(p => p.name), ["Friday", "Old", "My working copy", "Reef"]);
  assert.deepEqual([all[0].running, all[2].authoring, all[2].code, all[3].ref], [true, true, "AAAAAA", "custom/reef"]);
  assert.deepEqual(AddTo.places({ kinds: ["game"], games, campaigns }).every(p => p.kind === "game"), true);
  assert.deepEqual(all.map(AddTo.about), ["Game. Open now.", "Game of Reef. Not open now: it goes in when the game is opened.", "Create session of Reef. Not open now: it goes in when the game is opened.", "Your campaign. New games of it will have it."]);
});

test("a browser that may not see the list is offered the game that is open now, with its join code asked", () => {
  const [one, ...more] = AddTo.places({ games: null, running: { id: "g2", name: "Friday", title: "Reef", mode: "play", needsCode: true }, campaigns: null });
  assert.equal(more.length, 0);
  assert.deepEqual([one.id, one.running, one.asksCode], ["g2", true, true]);
  assert.deepEqual(AddTo.places({ games: null, running: null, campaigns: null }), []);
});

test("what waits for closed games is said for one game and for several", () => {
  assert.equal(AddTo.opened(["Friday"]), "it is opened");
  assert.equal(AddTo.opened(["Friday", "Sunday"]), "they are opened");
});
