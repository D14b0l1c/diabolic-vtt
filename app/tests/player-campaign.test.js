// Run from repository root: node --test app/tests/player-campaign.test.js
// The player's read-only Campaign block under My hero (client/player-campaign.js): the clock and round, Essences out of 5 and
// the titles of the revealed clues, written as text, redrawn with every update, and never on the DM's screen. The page's file
// is loaded into a context with stand-in page pieces; what the server sends is in player-payload.test.js.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const Expedition = require("../client/expedition.js");

const client = path.join(__dirname, "..", "client");
const read = name => fs.readFileSync(path.join(client, name), "utf8").replace(/\r/g, "");

function node(tag) {
  const el = { tag, hidden: false, children: [], dataset: {}, value: 0, textContent: "", html: "", parts: {},
    set innerHTML(v) { el.html = String(v); el.children = []; el.parts = {}; }, get innerHTML() { return el.html; },
    appendChild(c) { el.children.push(c); return c; },
    querySelector(q) { return el.parts[q] || (el.parts[q] = node(q)); } };
  return el;
}
function page(role, campaign) {
  const box = node("section"), calls = [];
  const ctx = vm.createContext({ $: q => (q === "#playerCampaign" ? box : null), document: { createElement: node }, state: { campaign }, isDM: () => role === "dm", Expedition,
    renderAll: () => calls.push("base") });
  vm.runInContext(read("player-campaign.js"), ctx);
  return { box, ctx, calls, draw: () => vm.runInContext("renderAll()", ctx) };
}

test("the Campaign block: the clock, the round, Essences out of 5 and each revealed clue's title as text", () => {
  const evil = "<img src=x onerror=alert(1)>";
  const p = page("player", { round: 3, essenceCount: 2, revealedClues: [{ n: 2, title: "Diary page" }, { n: 4, title: evil }] });
  p.draw();
  assert.deepEqual(p.calls, ["base"], "everything else is drawn as before");
  assert.equal(p.box.hidden, false);
  assert.match(p.box.innerHTML, /<h3>Campaign<\/h3>/);
  assert.ok(!p.box.innerHTML.includes("Diary") && !p.box.innerHTML.includes("onerror"), "titles are never written as HTML");
  assert.equal(p.box.querySelector('[data-f="clock"]').textContent, "8:30 PM");
  assert.equal(p.box.querySelector('[data-f="round"]').textContent, Expedition.roundLabel(3));
  assert.equal(p.box.querySelector('[data-f="ess"]').textContent, "2/5");
  const items = p.box.querySelector(".pc-clues").children;
  assert.deepEqual(items.map(li => [li.value, li.textContent]), [[2, "Diary page"], [4, evil]]);
  // the next update redraws it
  p.ctx.state = { campaign: { round: 0, essenceCount: 0, revealedClues: [] } };
  p.draw();
  assert.equal(p.box.querySelector('[data-f="clock"]').textContent, "7:00 PM");
  assert.equal(p.box.querySelector('[data-f="ess"]').textContent, "0/5");
  assert.equal(p.box.querySelector('[data-f="none"]').textContent, "none yet");
  assert.equal(p.box.querySelector(".pc-clues").children.length, 0);
});

test("the DM's screen has no Campaign block (the tracker is in the Scene panel), nor does a screen with no campaign yet", () => {
  const dm = page("dm", { round: 2, trust: 5, essences: ["x"], clues: [true] });
  dm.draw();
  assert.equal(dm.box.hidden, true); assert.equal(dm.box.innerHTML, "");
  const none = page("player", undefined);
  none.draw();
  assert.equal(none.box.hidden, true);
});

test("the block sits in the player's My hero area and its file is loaded after app.js", () => {
  const html = read("index.html");
  assert.match(html, /<section id="myHero" class="player-only"><\/section>[\s\S]{0,300}?<section id="playerCampaign" class="player-only" hidden><\/section>/);
  assert.ok(html.indexOf(`<script src="player-campaign.js">`) > html.indexOf(`<script src="app.js">`));
});
