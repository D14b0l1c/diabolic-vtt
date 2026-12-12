// Run from repository root: node --test app/tests/campaign-ledger-panel.test.js
// The DM's ledger in the Campaign tracker (client/campaign-ledger-panel.js): what it shows and the actions its controls send,
// the villain's powers read from the campaign's power note, and the Fifth Toll shown once on a screen.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const P = require("../client/campaign-ledger-panel.js");

const note = fs.readFileSync(path.join(__dirname, "..", "..", "campaigns", "halloween-haunted-mansion", "Villain", "Umbraeth Essence Powers.md"), "utf8");
const T = ["Essence of Dread", "Essence of Corruption", "Essence of Frenzy", "Essence of Decay", "Essence of Suffering", "Essence of Terror"];
const st = { sheets: [{ id: "a", name: "Hero <A>" }, { id: "b", name: "Hero B" }, { id: "n", name: "Guide", role: "npc" }], tokens: [] };

test("the ledger lists each Essence with its controls, and each hero's candy, powers and life", () => {
  const c = { essenceLedger: [{ id: "1", type: T[0], status: "bottled", holder: "a" }, { id: "2", type: T[1], status: "absorbed", holder: "b" }, { id: "3", type: T[2], status: "destroyed", holder: null }],
    candyLog: [{ heroId: "a", kind: "treat", stat: "str", delta: 1, d4: 2, d20: 1, name: "Candy of Strength" }, { heroId: "b", kind: "trick", stat: "ac", delta: -1, d4: 1, d20: 15, name: "Trick of the Wrapper" }],
    fallen: { b: { at: 1 } } };
  const h = P.html(c, st, { types: T });
  assert.match(h, /Hero &lt;A&gt;/, "names are escaped");
  assert.ok(!h.includes("Guide"), "only heroes");
  assert.match(h, /data-led="smash" data-id="1"/);
  assert.match(h, /data-led="fade" data-id="2"/);
  assert.match(h, /smashed/);
  assert.match(h, /data-led="revive" data-id="b"/);
  assert.match(h, /sacrifice Dread/);
  assert.match(h, /data-led="fell" data-id="a"/);
  assert.match(h, /<b>1<\/b> eaten \+1 STR/, "hero A's Treats");
  assert.match(h, /Crushed Tricks on every monster of later encounters: <b>-1 AC<\/b>/);
  assert.match(h, /Hero &lt;A&gt;: d4 2, d20 1 → Candy of Strength/);
  assert.match(h, /data-led="toll" disabled/, "the toll waits for five types");
});

test("held candy: crush, eat, give and feed controls; a Trick crushed during the running fight is shown apart", () => {
  const sheets = { sheets: [{ id: "a", name: "Hero A", hp: 10, hpMax: 10 }, { id: "b", name: "Hero B", hp: 0, hpMax: 12 }], tokens: [], init: { "/m": { encounter: 2 } } };
  const c = { candyLog: [
    { id: "t1", heroId: "a", kind: "trick", stat: "ac", delta: -1, name: "Trick of the Wrapper", state: "held", holder: "a" },
    { id: "s1", heroId: "a", kind: "treat", stat: "str", delta: 1, name: "Candy of Strength", state: "held", holder: "a" },
    { id: "r1", heroId: "a", kind: "treat", stat: null, delta: 0, name: "Candy of Restoration", restore: true, state: "held", holder: "a" },
    { id: "t2", heroId: "b", kind: "trick", stat: "str", delta: -1, name: "Trick of Weakness", state: "used", crushedIn: 1 },
    { id: "t3", heroId: "b", kind: "trick", stat: "dex", delta: -1, name: "Trick of Clumsiness", state: "used", crushedIn: 2 },
    { id: "e1", heroId: "a", kind: "treat", stat: "ac", delta: 1, name: "Candy of Protection", state: "used", eater: "b" }] };
  const h = P.html(c, sheets, {});
  assert.match(h, /data-led="use" data-id="t1" data-hero="a"[^>]*>Crush</);
  assert.match(h, /data-led="use" data-id="s1" data-hero="a"[^>]*>Eat</);
  assert.ok(!/data-led="use" data-id="r1"/.test(h), "Restoration is never eaten");
  assert.match(h, /data-led-in="feed-r1"><option value="b">Hero B<\/option><\/select> <button class="mini" data-led="feed" data-id="r1"/, "fed to the downed hero");
  assert.match(h, /data-led-in="give-s1"><option value="b">Hero B<\/option>/);
  assert.match(h, /later encounters: <b>-1 STR, -1 DEX<\/b> · not on the fight running now: <b>-1 DEX<\/b>/);
  assert.match(h, /Candy of Protection \(eaten by Hero B\)/);
  const box = { querySelector: q => ({ '[data-led-in="give-s1"]': { value: "b" }, '[data-led-in="feed-r1"]': { value: "b" } })[q] || null };
  const btn = (led, id) => ({ dataset: { led, id, hero: "a" } });
  assert.deepEqual(P.act(btn("use", "t1"), box), { type: "candyUse", heroId: "a", id: "t1" });
  assert.deepEqual(P.act(btn("give", "s1"), box), { type: "candyGive", heroId: "a", id: "s1", to: "b" });
  assert.deepEqual(P.act(btn("feed", "r1"), box), { type: "candyFeed", heroId: "a", id: "r1", to: "b" });
});

test("the toll is offered at five types, with a choice when there are more; then the powers and the endings", () => {
  const five = { essenceLedger: T.slice(0, 5).map((type, i) => ({ id: String(i), type, status: "bottled", holder: null })) };
  assert.match(P.html(five, st, { types: T }), /data-led="toll" >/);
  const six = { essenceLedger: T.map((type, i) => ({ id: String(i), type, status: "bottled", holder: null })) };
  assert.equal((P.html(six, st, { types: T }).match(/data-toll=/g) || []).length, 6);
  const summoned = { ...five, finale: { stage: "summoned", types: T.slice(0, 5), trust: 2, level: 6 } };
  const h = P.html(summoned, st, { types: T, powerNote: note, tier: 2 });
  assert.match(h, /Aura of Dread<\/b> \(Dread\): 20-ft aura/);
  assert.match(h, /Undying Resilience<\/b> \(Suffering\): 2 attempts/);
  assert.match(h, /data-v="victory" disabled/);
  assert.match(P.html(summoned, { ...st, tokens: [{ kind: "villain", hp: 0, hpMax: 40 }] }, { types: T }), /data-v="victory" >/);
  assert.match(P.html({ round: 10, essenceLedger: [] }, st, { types: T }), /data-v="midnight"/);
  assert.match(P.html({ finale: { stage: "victory" } }, st, { types: T }), /Victory<\/b>\. The night is over/);
});

test("the villain's powers come from the note's table at the summoning tier", () => {
  const rows = P.powerRows(note, ["Essence of Regeneration", "Essence of Madness"], 3);
  assert.deepEqual(rows.map(r => [r.power, r.detail]), [["Mind Shatter", "20-ft aura"], ["Unending Regeneration", "heal 3L"]]);
});

test("each control sends its action", () => {
  const inputs = { type: T[3], status: "absorbed", holder: "a", "c4-a": "", "c20-a": "14", "price-b": "7" };
  const box = { querySelector: q => { const k = (q.match(/data-led-in="([^"]+)"/) || [])[1]; return k in inputs ? { value: inputs[k] } : null; }, querySelectorAll: () => [] };
  const btn = (led, extra = {}) => ({ dataset: { led, ...extra } });
  assert.deepEqual(P.act(btn("add"), box, {}), { type: "essenceAdd", essence: T[3], status: "absorbed", holder: "a" });
  assert.deepEqual(P.act(btn("candy", { id: "a" }), box, {}), { type: "candy", heroId: "a", d20: 14 }, "an empty d4 is rolled by the server");
  assert.deepEqual(P.act(btn("discovery", { id: "a" }), box, {}), { type: "candy", heroId: "a", source: "discovery", d20: 14 });
  assert.deepEqual(P.act(btn("revive", { id: "b" }), box, {}), { type: "heroRevive", heroId: "b", bottleId: "7" });
  assert.equal(P.act(btn("smash", { id: "1" }), box, {}).status, "destroyed");
  assert.equal(P.act(btn("toll"), box, {}).type, "fifthToll");
  assert.deepEqual(P.act({ dataset: { led: "holder", id: "1" }, value: "" }, box, {}), { type: "essenceChange", id: "1", holder: null });
  assert.equal(P.act({ dataset: {} }, box, {}), null);
});

test("the Fifth Toll is shown once per summoning, and only when it has just rung", () => {
  const added = [], store = new Map();
  const doc = { body: { appendChild: n => added.push(n) }, createElement: () => ({ setAttribute() {}, addEventListener() {}, set innerHTML(v) { this.html = v; } }) };
  const storage = { getItem: k => store.get(k) || null, setItem: (k, v) => store.set(k, v) };
  const camp = { finale: { stage: "summoned", at: 1000 } };
  assert.equal(P.tollOverlay(doc, storage, camp, 2000), true);
  assert.match(added[0].html, /strikes midnight/);
  assert.equal(P.tollOverlay(doc, storage, camp, 2500), false, "not again on the next update or a reload");
  assert.equal(P.tollOverlay(doc, storage, { finale: { stage: "summoned", at: 1 } }, 100000), false, "not when it rang long ago");
  assert.equal(P.tollOverlay(doc, storage, {}, 2000), false);
});
