// Run from repository root: node --test app/tests/campaign-features.test.js
// A campaign's campaign.json switches parts of the campaign UI off: the server sends its feature switches with the catalog,
// and the screens hide the tracker parts, the clock after the room's name and the Devil's Die buttons that are off. Without
// campaign.json nothing is sent and everything shows, as it always has.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const vm = require("node:vm");
const Features = require("../client/campaign-features.js");
const Expedition = require("../client/expedition.js");
const { FEATURES } = require("../engine/campaign-manifest.js");
const { server, fetchTimed: fetch } = require("./server-test-kit");
const read = f => fs.readFileSync(path.join(__dirname, "..", f), "utf8").replace(/\r/g, "");
const allOn = except => Object.fromEntries(FEATURES.map(k => [k, !except.includes(k)]));

test("no switches sent means everything shows; with switches only those set true show", () => {
  for (const name of FEATURES) assert.equal(Features.on({}, name), true, name);
  assert.equal(Features.on(null, "essence"), true);
  assert.equal(Features.on({ features: [] }, "essence"), true, "anything but a set of switches is ignored");
  const cat = { features: allOn(["essence"]) };
  assert.equal(Features.on(cat, "essence"), false);
  assert.equal(Features.on(cat, "devilsDie"), true);
  assert.equal(Features.on({ features: {} }, "campaignClock"), false, "a manifest that leaves a switch out has it off");
});

// ---------- the DM's campaign tracker, drawn by story.js in a stand-in page ----------
function tracker(catalogExtra) {
  const marked = [];
  const box = { innerHTML: "", addEventListener() {}, contains: () => false,
    querySelectorAll(sel) {
      assert.equal(sel, "[data-feature]");
      marked.length = 0;
      for (const m of this.innerHTML.matchAll(/<(\w+)[^>]*data-feature="(\w+)"[^>]*>/g)) marked.push({ tag: m[1], dataset: { feature: m[2] }, hidden: false });
      return marked;
    } };
  const els = { "#tracker": box };
  const el = () => ({ addEventListener() {}, options: [], innerHTML: "", textContent: "" });
  const ctx = vm.createContext({
    $: s => els[s] || (els[s] = el()), document: { addEventListener() {}, activeElement: null, querySelector: () => null },
    localStorage: { getItem: () => null, setItem() {}, removeItem() {} },
    state: { campaign: { round: 2, essences: ["Essence of Fear"], clues: [] }, sheets: [{ id: "h1", name: "Hero", owner: "Ann" }], teams: {}, expedition: { round: 3, L: 2, dest: [{ n: 4, lair: "Crypt", monster: "Gravewight", map: "/crypt", groups: [{ g: 1, d4: 2, heroes: ["h1"] }] }] } },
    catalog: { notes: [], monsters: [{ name: "Gravewight", essence: "Essence of Fear" }], maps: [], ...catalogExtra },
    Expedition, CampaignFeatures: Features, esc: v => String(v ?? ""), inline: v => String(v ?? ""), section: () => "", getNote: async () => "",
    viewMap: () => "/hall", isDM: () => true, send() {}, JSON, Set, Promise,
  });
  vm.runInContext(read("client/story.js"), ctx);
  return { run: () => vm.runInContext("renderTracker()", ctx), marked, box };
}

test("without campaign.json every part of the tracker shows, as today", async () => {
  const t = tracker({});
  await t.run();
  assert.deepEqual([...new Set(t.marked.map(m => m.dataset.feature))].sort(), ["campaignClock", "devilsDie", "essence", "finalProgression", "splitParty"]);
  assert.ok(t.marked.every(m => !m.hidden));
  assert.match(t.box.innerHTML, /Roll the Devil's Die/);
});

test("a manifest with essence:false hides the Essence row and nothing else", async () => {
  const t = tracker({ features: allOn(["essence"]) });
  await t.run();
  const hidden = t.marked.filter(m => m.hidden);
  assert.ok(hidden.length >= 1);
  assert.deepEqual([...new Set(hidden.map(m => m.dataset.feature))], ["essence"]);
  assert.ok(t.marked.filter(m => m.dataset.feature !== "essence").every(m => !m.hidden), "the clock and the Devil's Die stay");
});

test("without a final progression the Trust slider is gone, and the reset does not speak of it", async () => {
  const t = tracker({ features: allOn(["finalProgression"]) });
  await t.run();
  assert.deepEqual(t.marked.filter(m => m.hidden).map(m => m.dataset.feature), ["finalProgression"]);
  assert.match(t.box.innerHTML, /<div data-feature="finalProgression">Trust \(secret\)/);
  assert.doesNotMatch(t.box.innerHTML, /Essences, trust/);
});

test("clock and Devil's Die switches hide the clock box and the roll and door steps", async () => {
  const t = tracker({ features: allOn(["campaignClock", "devilsDie"]) });
  await t.run();
  assert.deepEqual(t.marked.filter(m => m.hidden).map(m => m.dataset.feature).sort(), ["campaignClock", "devilsDie", "devilsDie"]);
});

test("a campaign without groups in different rooms hides the group numbers and the hand-made lair group", async () => {
  const t = tracker({ features: allOn(["splitParty"]) });
  await t.run();
  assert.deepEqual(t.marked.filter(m => m.hidden).map(m => m.dataset.feature), ["splitParty"]);
  assert.match(read("client/index.html"), /<details id="lairGroupCreate" data-feature="splitParty">/);
  assert.match(read("client/story.js"), /for \(const id of \["#lairGroups"/, "and the switch is applied to that box");
});

test("the clock after the room's name and the monster card's Devil's Die button follow the switches", () => {
  const app = read("client/app.js"), monsters = read("client/monsters.js"), html = read("client/index.html");
  const clock = app.slice(app.indexOf("function renderClock()"), app.indexOf("// ---------- sidebar tabs"));
  assert.match(clock, /\$\("#clock"\)\.hidden = typeof CampaignFeatures === "object" && !CampaignFeatures\.on\(catalog, "campaignClock"\)/);
  assert.match(monsters, /dest = ex && !u && dieOn\(\) && ex\.dest\.find/);
  assert.match(monsters, /CampaignFeatures\.on\(catalog, "devilsDie"\)/);
  const at = s => html.indexOf(`<script src="${s}"></script>`);
  assert.ok(at("campaign-features.js") > 0 && at("campaign-features.js") < at("app.js") && at("campaign-features.js") < at("story.js"));
});

// ---------- the running server ----------
async function start(t, manifest) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "vtt-features-")), data = path.join(root, "data"), content = path.join(root, "content");
  fs.mkdirSync(data); fs.mkdirSync(path.join(content, "Lairs", "images"), { recursive: true });
  if (manifest !== undefined) fs.writeFileSync(path.join(content, "campaign.json"), typeof manifest === "string" ? manifest : JSON.stringify(manifest));
  const s = server(t, { root, data, content });
  await s.start();
  return s;
}
const catalogOf = async (s, role) => (await fetch(s.base + "/api/catalog", { headers: role === "dm" ? { "X-Role": "dm", "X-Name": "DM" } : {} })).json();

test("the server sends the manifest's switches to every screen, and nothing without campaign.json", async t => {
  const features = { campaignClock: true, devilsDie: true, essence: false };
  const s = await start(t, { version: 1, ruleset: "5e-2014", id: "test-pack", title: "Test pack", features });
  for (const role of ["player", "dm"]) {
    const cat = await catalogOf(s, role);
    assert.deepEqual(cat.features, Object.fromEntries(FEATURES.map(k => [k, features[k] === true])), role);
  }
  const none = await start(t);
  assert.equal("features" in await catalogOf(none, "player"), false);
  const broken = await start(t, "{");
  assert.equal("features" in await catalogOf(broken, "dm"), false, "a manifest that cannot be read changes nothing");
  assert.match(broken.output, /campaign\.json was not used/);
});
