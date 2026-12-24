// Run from repository root: node --test app/tests/essence-powers-client.test.js
// What a hero's player reads of an absorbed Essence's power (client/card-reveal.js and client/player-campaign.js): on the
// Essence's card and in the Campaign box, what is applied by itself and the button with where it is and how it stands; and
// the list a power that teaches a spell is chosen from. The page's files run in a context with stand-in page pieces.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const R = require("../client/card-reveal.js");
const Expedition = require("../client/expedition.js");

const auto = { auto: ["Takes half psychic damage.", "Cannot be frightened."] };
const button = (state, more = {}) => ({ auto: [], button: { kind: "condition", label: "Flint: Make it frightened", hint: "It is frightened for 1 minute", where: "foe", state, ...more } });

test("the Essence's card: what is applied by itself, and the button with where it is found and how it stands", () => {
  assert.deepEqual(R.powerWords(auto), { auto: "Takes half psychic damage. Cannot be frightened.", button: "" });
  assert.equal(R.powerWords(button("ready")).button, "Flint: Make it frightened (on a monster's card): It is frightened for 1 minute. Ready.");
  assert.match(R.powerWords(button("used")).button, /Used: it comes back after a long rest\.$/);
  assert.match(R.powerWords(button("armed", { where: "self" })).button, /\(on My moves\).*waits for its moment\.$/);
  assert.match(R.powerWords(button("choose", { where: "card" })).button, /\(in your Campaign box\).*Not chosen yet\.$/);
  assert.match(R.powerWords(button("chosen", { where: "card", spell: "Light" })).button, /Chosen: Light\.$/);
  assert.deepEqual(R.powerWords(undefined), { auto: "", button: "" });
  const card = { kind: "essence", reveal: false, name: "Essence of Glass", status: "absorbed", holderName: "Test Hero A", buff: "Wails do less to you." };
  const html = R.html({ ...card, power: { ...auto, button: button("ready", { label: "<b>x</b>" }).button } });
  assert.match(html, /<b>Your power:<\/b> Wails do less to you\./);
  assert.match(html, /<b>Applied by itself:<\/b> Takes half psychic damage\. Cannot be frightened\./);
  assert.match(html, /<b>Your button:<\/b> &lt;b&gt;x&lt;\/b&gt; \(on a monster&#39;s card\)|<b>Your button:<\/b> &lt;b&gt;x&lt;\/b&gt; \(on a monster's card\)/, "the words are written as text");
  assert.ok(!/Applied by itself|Your button/.test(R.html(card)), "an Essence without a power has neither line");
});

// ----- the Campaign box -----
function node(tag) {
  const el = { tag, hidden: false, children: [], dataset: {}, value: "", textContent: "", html: "", parts: {}, on: {},
    set innerHTML(v) { el.html = String(v); el.children = []; el.parts = {}; }, get innerHTML() { return el.html; },
    appendChild(c) { el.children.push(c); return c; }, append(...c) { el.children.push(...c); }, addEventListener(type, fn) { el.on[type] = fn; }, setAttribute() {},
    querySelector(q) { return el.parts[q] || (el.parts[q] = node(q)); } };
  return el;
}
const flat = el => [el, ...(el.children || []).filter(c => c && typeof c === "object").flatMap(flat)];
function page(campaign, replies = []) {
  const box = node("section"), sent = [];
  const send = a => { sent.push(a); return Promise.resolve({ ok: true, json: async () => replies.shift() || {} }); };
  const ctx = vm.createContext({ $: q => (q === "#playerCampaign" ? box : null), document: { createElement: node }, state: { campaign, sheets: [{ id: "a", name: "Test Hero A" }] }, isDM: () => false, Expedition,
    CardReveal: R, send, renderAll: () => {} });
  vm.runInContext(fs.readFileSync(path.join(__dirname, "..", "client", "player-campaign.js"), "utf8"), ctx);
  const draw = () => vm.runInContext("renderAll()", ctx);
  const powers = () => box.children.filter(c => c.className === "pc-power");
  return { box, sent, draw, powers, texts: () => powers().flatMap(p => flat(p).map(x => x.textContent).filter(Boolean)) };
}
const found = (power, type = "Essence of Glass") => ({ round: 1, essenceCount: 0, heroes: { a: { candy: 0, absorbed: [type] } }, names: { a: "Test Hero A" }, found: [{ id: "e1", type, status: "absorbed", holder: "a", buff: "Words.", power }] });

test("the Campaign box: each of the player's heroes reads its power, what is applied and the button", () => {
  const p = page(found({ ...auto, button: button("used").button }));
  p.draw();
  assert.deepEqual(p.texts(), ["✨ Test Hero A: the power of the Essence of Glass is yours.", "Applied by itself: Takes half psychic damage. Cannot be frightened.",
    "Your button: Flint: Make it frightened (on a monster's card): It is frightened for 1 minute. Used: it comes back after a long rest."]);
  assert.equal(p.powers()[0].dataset.feature, "essence", "hidden with the Essences when a campaign switches them off");
  const thumb = flat(p.box).find(x => x.className && String(x.className).startsWith("pc-thumb"));
  assert.ok(thumb, "the Essence's thumbnail is there");
  // an Essence with words only, and another hero's power, write nothing here
  const none = page({ ...found(undefined) }); none.draw();
  assert.deepEqual(none.powers(), []);
  const other = page({ ...found(auto), heroes: {} }); other.draw();
  assert.deepEqual(other.powers(), []);
});

test("a power that teaches a spell: the list is asked for once, the choice is sent, and a chosen spell is only told", async () => {
  const learn = state => ({ auto: [], button: { kind: "learn", label: "Salt: Learn a spell", hint: "One spell of level 1 or lower", where: "card", state, ...(state === "chosen" ? { spell: "Light" } : { maxLevel: 1 }) } });
  const p = page(found(learn("choose"), "Essence of Salt"), [{ options: [{ id: "light", name: "Light", level: 0 }, { id: "shield", name: "Shield", level: 1 }] }]);
  p.draw();
  const open = flat(p.powers()[0]).find(x => x.tag === "button");
  assert.equal(open.textContent, "Choose a spell");
  await open.on.click();
  assert.equal(JSON.stringify(p.sent), JSON.stringify([{ type: "essenceLearn", heroId: "a" }]));
  const select = flat(p.powers()[0]).find(x => x.tag === "select"), go = flat(p.powers()[0]).find(x => x.tag === "button");
  assert.deepEqual(select.children.map(o => [o.value, o.textContent]), [["light", "Cantrip: Light"], ["shield", "Level 1: Shield"]]);
  select.value = "shield"; select.on.change();
  p.draw(); // an update redraws the box: the list and the choice so far are kept
  const again = flat(p.powers()[0]).find(x => x.tag === "select");
  assert.equal(again.value, "shield");
  assert.equal(p.sent.length, 1, "the list is not asked for again");
  flat(p.powers()[0]).find(x => x.tag === "button").on.click();
  assert.equal(JSON.stringify(p.sent[1]), JSON.stringify({ type: "essenceLearn", heroId: "a", spell: "shield" }));
  assert.equal(go.textContent, "Learn it");
  const done = page(found(learn("chosen"), "Essence of Salt")); done.draw();
  assert.ok(!flat(done.powers()[0]).some(x => x.tag === "button" || x.tag === "select"));
  assert.match(done.texts().at(-1), /Chosen: Light\.$/);
});
