// Run from repository root: node --test app/tests/card-reveal.test.js
// Candy and Essence cards (client/card-reveal.js): what happened lately from the DM's ledger or a player's view, the cards
// still to show (once each, within a minute, the hidden opening Treats as one summary), the card text with a picture that
// may be missing, and the DM tracker's dawn countdown and card thumbnails (client/campaign-ledger-panel.js).
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const R = require("../client/card-reveal.js");
const Panel = require("../client/campaign-ledger-panel.js");

const NOW = 1_000_000;
const player = {
  essenceCount: 1, names: { a: "Test Hero A", b: "Test Hero B" },
  recentCandy: [
    { id: "c0", heroId: "a", source: "roll", kind: "treat", name: "Candy of Strength", stat: "str", delta: 1, d4: 2, d20: 1, at: NOW - 120000 },
    { id: "c1", heroId: "b", source: "roll", kind: "trick", name: "Trick of Weakness", stat: "str", delta: -1, d4: 1, d20: 2, at: NOW - 5000 },
    { id: "c2", heroId: "a", source: "discovery", kind: "treat", name: "Candy of Strength", stat: "str", delta: 1, d20: 1, at: NOW - 4000 },
    { id: "c3", heroId: "a", source: "discovery", kind: "treat", name: "Candy of Protection", stat: "ac", delta: 1, d20: 15, at: NOW - 3900 },
    { id: "c4", heroId: "a", source: "discovery", kind: "treat", name: "Candy of Strength", stat: "str", delta: 1, d20: 2, at: NOW - 3800 }],
  found: [
    { id: "e1", type: "Essence of Dread", status: "bottled", holder: "a", at: NOW - 3000 },
    { id: "e2", type: "Essence of Dread", status: "absorbed", holder: "b", at: NOW - 2000, visual: "A pale glow." }]
};

test("the events of a player's view, in order, with the heroes' names", () => {
  const ev = R.events(player, {}, {});
  assert.deepEqual(ev.map(x => x.id), ["c0", "c1", "c2", "c3", "c4", "e1", "e2"]);
  const trick = ev.find(x => x.id === "c1");
  assert.deepEqual([trick.trick, trick.heroName, trick.dice, trick.effect], [true, "Test Hero B", "d4 1 · d20 2", "-1 Strength"]);
  const [first, again] = ev.filter(x => x.kind === "essence");
  assert.deepEqual([first.first, again.first, first.holderName, again.holderName, first.count], [true, false, "Test Hero A", "Test Hero B", 1]);
});

test("the DM's events come from the whole ledger", () => {
  const c = { essences: ["Essence of Dread"], candyLog: [{ id: "d1", heroId: "h", kind: "treat", name: "Candy of Speed", stat: "speed", delta: 5, d4: 4, d20: 9, at: NOW }],
    essenceLedger: [{ id: "x", type: "Essence of Dread", status: "bottled", holder: null, at: NOW }] };
  const ev = R.events(c, { sheets: [{ id: "h", name: "Hero H" }] }, { dm: true });
  assert.deepEqual(ev.map(x => [x.kind, x.heroName || x.holderName, x.dm || false]), [["candy", "Hero H", false], ["essence", "", true]]);
  assert.match(R.html(ev[1]), /Essences\/Essence%20of%20Dread\.webp"/, "without a content key held the address is everybody's; never role=dm");
});

test("once each, only within a minute; the hidden opening Treats as one summary card", () => {
  const shown = new Set(["c1"]);
  const cards = R.pending(R.events(player, {}, {}), NOW, id => shown.has(id));
  assert.deepEqual(cards.map(c => c.kind), ["summary", "essence", "essence"], "the old roll and the one already shown are not shown again");
  assert.deepEqual(cards[0].items, ["Candy of Strength", "Candy of Protection", "Candy of Strength"]);
  assert.deepEqual(cards[0].ids, ["c2", "c3", "c4"]);
  const h = R.html(cards[0]);
  assert.match(h, /Test Hero A found 3 Treats/);
  assert.match(h, /Candy of Strength<\/span><b>×2/);
  assert.equal(R.pending(R.events(player, {}, {}), NOW + 70000, () => false).length, 0, "nothing older than a minute");
});

test("card text: Trick or Treat, the effect, Essence Discovered or Additional, never a power for others; text never as HTML", () => {
  const ev = R.events(player, {}, {}), cards = R.pending(ev, NOW, () => false);
  const trick = R.html(cards.find(c => c.id === "c1"));
  assert.match(trick, /card-face trick/);
  assert.match(trick, /-1 Strength on every monster of later encounters/);
  assert.match(trick, /Held: use it to curse the monsters of every later lair\./, "a rolled candy is held until used");
  assert.match(trick, /Candy\/Trick%20of%20Weakness\.webp/);
  const ess = cards.filter(c => c.kind === "essence").map(R.html);
  assert.match(ess[0], /Essence Discovered/); assert.match(ess[0], /Carried by Test Hero A/); assert.match(ess[0], /1 \/ 5 distinct bottled/);
  assert.match(ess[1], /Additional Essence Acquired/); assert.match(ess[1], /Absorbed by Test Hero B/);
  assert.ok(!ess.join("").includes("Your power"));
  assert.match(R.html({ kind: "essence", reveal: false, name: "Essence of Dread", status: "absorbed", buff: "Psychic resistance" }), /Your power:<\/b> Psychic resistance/);
  const evil = R.html({ kind: "candy", name: "<img src=x>", heroName: "<b>", trick: false, effect: "" });
  assert.ok(!evil.includes("<img src=x>") && !evil.includes("<b><"));
  assert.match(R.html(cards.find(c => c.id === "c1")), /data-pic/, "a missing picture is dropped and the text stays");
});

test("the DM tracker: the dawn countdown with its corrections, Dawn as an ending, a card for every type", () => {
  const types = ["Essence of Dread", "Essence of Fear"];
  const st = { sheets: [], tokens: [{ kind: "villain", hpMax: 100, hp: 50 }] };
  const c = { essenceLedger: [{ id: "x", type: types[0], status: "bottled", holder: null }], finale: { stage: "summoned", types, trust: 0, level: 3, dawn: 7 } };
  const h = Panel.html(c, st, { types });
  assert.match(h, /Until dawn: <b>3:30 AM<\/b> · final round 8 of 12 · 5 left/);
  assert.match(h, /data-led="dawn" data-v="-1"\s+title/, "the DM may take a round back");
  assert.match(h, /data-led-card="Essence of Fear"/, "the DM opens any type's card");
  assert.match(h, /<td><button class="mini led-card" data-led-card="Essence of Dread"/, "a thumbnail in the ledger row");
  const down = Panel.html(c, { sheets: [], tokens: [{ kind: "villain", hpMax: 100, hp: 0 }] }, { types });
  assert.match(down, /countdown stands still/);
  assert.match(down, /data-led="dawn" data-v="1" disabled/);
  assert.match(Panel.html({ finale: { stage: "dawn", types } }, st, {}), /🌄 Dawn: the souls stay trapped/);
  const step = Panel.act({ dataset: { led: "dawn", v: "1" } }, { querySelector: () => null }, c);
  assert.equal(step.type, "dawnStep"); assert.equal(step.by, 1); assert.ok(step.confirm, "a correction is confirmed");
  assert.equal(Panel.act({ dataset: { led: "dawn", v: "-1" } }, { querySelector: () => null }, c).by, -1);
});

// The player's Campaign box (client/player-campaign.js) with the cards: the dawn line, its own heroes' Treats, the shared
// Tricks and the Essences discovered, as thumbnails that open their card. Loaded with stand-in page pieces.
test("the player's Campaign box: dawn, My Treats, Shared Tricks and Essences discovered", () => {
  const fs = require("node:fs"), path = require("node:path"), vm = require("node:vm");
  const all = [];
  const node = tag => { const el = { tag, children: [], dataset: {}, attrs: {}, listeners: {}, textContent: "", className: "", hidden: false, html: "",
    set innerHTML(v) { el.html = String(v); el.children = []; }, get innerHTML() { return el.html; },
    appendChild(c) { el.children.push(c); return c; }, setAttribute(k, v) { el.attrs[k] = v; }, addEventListener(k, f) { el.listeners[k] = f; },
    querySelector() { return node("x"); } }; all.push(el); return el; };
  const box = node("section"), shown = [];
  const campaign = { ...player, round: 10, essenceCount: 1, revealedClues: [], heroes: { a: { candy: 3, treats: { str: 2, ac: 1 }, treatNames: { "Candy of Strength": 2, "Candy of Protection": 1 }, absorbed: [], bottles: ["Essence of Dread"] } },
    trickNames: { "Trick of Weakness": 1 }, finale: { stage: "summoned", types: [], dawn: { done: 3, of: 12, time: "1:30 AM", left: 9 } },
    found: [...player.found, { id: "e3", type: "Essence of Fear", status: "absorbed", holder: "a", at: 1, buff: "Immunity to the frightened condition." }] };
  const ctx = vm.createContext({ $: q => (q === "#playerCampaign" ? box : null), document: { createElement: node }, state: { campaign, sheets: [{ id: "a", name: "Test Hero A" }] },
    isDM: () => false, Expedition: require("../client/expedition.js"), CardReveal: { ...R, show: (doc, card) => shown.push(card) }, renderAll: () => {} });
  vm.runInContext(fs.readFileSync(path.join(__dirname, "..", "client", "player-campaign.js"), "utf8"), ctx);
  vm.runInContext("renderAll()", ctx);
  const texts = all.map(el => el.textContent).filter(Boolean);
  assert.ok(texts.includes("🌄 Until dawn: 1:30 AM · final round 4 of 12 · 9 rounds left. Defeat the villain before 6:00 AM."), "the dawn countdown");
  assert.ok(texts.includes("🍬 Test Hero A's Treats") && texts.includes("🎃 Shared Tricks") && texts.includes("🧪 Essences discovered (1/5 bottled)"));
  const thumbs = all.filter(el => el.className.split(" ").includes("pc-thumb"));
  assert.deepEqual(thumbs.map(t => t.title), ["Candy of Strength", "Candy of Protection", "Trick of Weakness", "Essence of Dread: Bottled (Test Hero A), Absorbed (Test Hero B)", "Essence of Fear: Absorbed (Test Hero A)"]);
  assert.ok(all.some(el => el.textContent === "×2"), "two of one candy show once with a count");
  thumbs[4].listeners.click();
  assert.equal(shown[0].buff, "Immunity to the frightened condition.", "its own hero's absorbed power is on its card");
  thumbs[3].listeners.click();
  assert.equal(shown[1].buff, "", "another hero's power is never shown");
  assert.equal(shown[1].visual, "A pale glow.");
  const img = all.find(el => el.tag === "img" && el.src && el.src.includes("Essence%20of%20Fear"));
  assert.ok(img && "data-pic" in img.attrs, "a missing picture leaves the name");
});

test("a candy its hero no longer holds is not called held: used or given away, for a player and for the DM", () => {
  const Ledger = require("../engine/campaign-ledger.js");
  const roll = (id, more) => ({ id, heroId: "a", holder: "a", state: "held", source: "roll", kind: "trick", name: "Trick of Weakness", stat: "str", delta: -1, d4: 1, d20: 2, at: NOW, ...more });
  const c = { candyLog: [roll("held"), roll("used", { state: "used", holder: null }), roll("given", { holder: "b" }),
    roll("feed", { kind: "treat", name: "Candy of Restoration", stat: null, delta: 0, restore: true })] };
  const theirs = R.events({ recentCandy: Ledger.recentCandy(c), names: { a: "Test Hero A" } }, {}, {}), dms = R.events(c, {}, { dm: true });
  for (const list of [theirs, dms]) {
    assert.deepEqual(list.map(x => [x.id, x.held]), [["held", true], ["used", false], ["given", false], ["feed", true]]);
    assert.match(R.html(list[0]), /Held: use it/);
    for (const card of [list[1], list[2]]) { assert.doesNotMatch(R.html(card), /Held:/); assert.match(R.html(card), /Already used or given away\./); }
    assert.match(R.html(list[3]), /Held: feed it to a hero at 0 hit points\./);
  }
});
