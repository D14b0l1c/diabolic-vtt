// Run from repository root: node --test app/tests/dawn-clock.test.js
// The mansion's clock after the Fifth Toll. The clock stops at midnight when the expedition rounds are over, but the night
// goes on: each final round of the dawn countdown is 30 minutes, to 6:00 AM at dawn. Before, every screen's clock (the
// player's Campaign block, the clock beside the room name, the DM's tracker) still said 12:00 AM beside "6:00 AM: dawn
// broke". Now each shows the countdown's time, from the DM's campaign and from what a player's screen is sent alike.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const Expedition = require("../client/expedition.js");
const CampaignLedger = require("../engine/campaign-ledger.js");

const client = path.join(__dirname, "..", "client");
const read = name => fs.readFileSync(path.join(client, name), "utf8").replace(/\r/g, "");
const TYPES = ["Essence of A", "Essence of B", "Essence of C", "Essence of D", "Essence of E"];
// the DM's campaign after the toll with `done` final rounds completed, and what a player's screen is sent of it
const dm = (done, stage = "summoned") => ({ round: 10, finale: { stage, types: TYPES, at: 1, level: 3, trust: 0, ...(done == null ? {} : { dawn: done }) } });
const player = c => ({ round: c.round, essenceCount: 5, revealedClues: [], ...CampaignLedger.playerView(c, []) });

test("the clock: 30 minutes a round to midnight, then 30 minutes a final round to 6:00 AM", () => {
  assert.equal(Expedition.clockTime({ round: 0 }), "7:00 PM");
  assert.equal(Expedition.clockTime({ round: 3 }), "8:30 PM");
  assert.equal(Expedition.clockTime({ round: 10 }), "12:00 AM");
  assert.equal(Expedition.clockTime(undefined), "7:00 PM");
  assert.equal(Expedition.clockTime(dm(undefined)), "12:00 AM", "the toll rings at midnight");
  assert.equal(Expedition.clockTime(dm(0)), "12:00 AM");
  assert.equal(Expedition.clockTime(dm(7)), "3:30 AM");
  assert.equal(Expedition.clockTime(dm(12, "dawn")), "6:00 AM", "dawn");
  assert.equal(Expedition.clockTime(dm(5, "victory")), "2:30 AM", "the DM sees when the villain fell");
  // a player's screen is sent the countdown as { done, of, time, left }
  assert.equal(player(dm(7)).finale.dawn.time, "3:30 AM");
  assert.equal(Expedition.clockTime(player(dm(7))), "3:30 AM");
  assert.equal(Expedition.clockTime(player(dm(12, "dawn"))), "6:00 AM");
  // a finale without the five types (the midnight failure) does not move the clock
  assert.equal(Expedition.clockTime({ round: 10, finale: { stage: "midnight" } }), "12:00 AM");
});

function node(tag) {
  const el = { tag, hidden: false, children: [], dataset: {}, value: 0, textContent: "", html: "", parts: {}, className: "",
    set innerHTML(v) { el.html = String(v); el.children = []; el.parts = {}; }, get innerHTML() { return el.html; },
    appendChild(c) { el.children.push(c); return c; }, append(...c) { el.children.push(...c); },
    querySelector(q) { return el.parts[q] || (el.parts[q] = node(q)); } };
  return el;
}

test("the player's Campaign block says 6:00 AM at dawn and the countdown's time before it", () => {
  const box = node("section");
  const ctx = vm.createContext({ $: q => (q === "#playerCampaign" ? box : null), document: { createElement: node }, state: { campaign: player(dm(12, "dawn")), sheets: [] },
    isDM: () => false, Expedition, renderAll: () => {} });
  vm.runInContext(read("player-campaign.js"), ctx);
  vm.runInContext("renderAll()", ctx);
  assert.equal(box.querySelector('[data-f="clock"]').textContent, "6:00 AM");
  assert.ok(box.children.some(d => /^🌄 6:00 AM: dawn broke/.test(d.textContent)), "beside the dawn line");
  ctx.state = { campaign: player(dm(3)), sheets: [] };
  vm.runInContext("renderAll()", ctx);
  assert.equal(box.querySelector('[data-f="clock"]').textContent, "1:30 AM");
  assert.ok(box.children.some(d => /Until dawn: 1:30 AM/.test(d.textContent)));
});

test("the clock beside the room name and the DM's tracker read the same clock", () => {
  const app = read("app.js"), story = read("story.js");
  const render = app.slice(app.indexOf("function renderClock()"), app.indexOf("\n}\n", app.indexOf("function renderClock()")));
  assert.match(render, /Expedition\.clockTime\(state\.campaign\)/);
  assert.doesNotMatch(render, /19 \* 60/, "no clock of its own");
  assert.match(story, /time = Expedition\.clockTime\(c\)/);
  assert.doesNotMatch(story, /19 \* 60 \+ 30 \* r,/, "the tracker's time is not worked out from the round alone");
});
