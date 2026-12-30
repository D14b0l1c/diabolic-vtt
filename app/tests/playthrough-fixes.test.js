// Run from repository root: node --test app/tests/playthrough-fixes.test.js
// What hurt players in a full game with no DM: the party carried home twice, late heroes not counted, a cleared map filling
// again, a fight that could not end, heroes on one square, an ending with no buttons, and cards piling up.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const Fight = require("../client/fight.js");
const Given = require("../client/given.js");
const MapThings = require("../engine/map-things.js");
const CreatureProfiles = require("../engine/creature-profiles.js");
const CampaignManifest = require("../engine/campaign-manifest.js");
const { HALL, OTHER, seg, envelope, serve, fixture, sheet, until } = require("./darkness-kit");
const { actionHeaders, fetchTimed, forgetDM, closeDM } = require("./server-test-kit");
const { dmOnce } = require("./no-dm-kit");

const FAST = { AUTO_STEP_MS: "100", AUTO_GONE_MS: "300", AUTO_ANSWER_MS: "1200", AUTO_TURN_MS: "1500", AUTO_WIPE_MS: "800" };
const A = "hero-00a", B = "hero-00b";
const sleep = ms => new Promise(r => setTimeout(r, ms));

// The DM's screen never connects: a scene is set, the server restarted, and only the players come.
async function table(t, { map = HALL, prepare, change, configuration = null, env } = {}) {
  const f = await fixture(t, { configuration, env: { ...FAST, ...env } });
  await f.dm({ type: "grid", url: map, cols: 20 });
  if (prepare) await prepare(f);
  const saved = await f.saved();
  await f.stop();
  if (change) change(saved);
  fs.writeFileSync(f.file, JSON.stringify(saved));
  forgetDM(f.base);
  await f.start();
  f.one = await f.screen("player", "Player One", A);
  f.two = await f.screen("player", "Player Two", B);
  f.send = async (screen, a) => {
    const r = await fetchTimed(f.base + "/api/action", { method: "POST", headers: await actionHeaders(f.base, "player", screen.name), body: JSON.stringify({ who: screen.name, role: "player", connection: screen.id, ...a }) });
    return r.status === 200 ? r.json() : { status: r.status };
  };
  f.own = (screen, id) => screen.state().tokens.find(k => k.sheetId === id);
  f.look = () => { const own = f.own(f.one, A); return f.send(f.one, { type: "move", id: own.id, x: own.x, y: own.y }); };
  f.chat = () => [...f.one.hello.state.chat, ...f.one.messages.filter(m => m.type === "chat").map(m => m.entry)].map(e => e.text || e.label || "");
  return f;
}
const monster = (f, map, x, y, extra = {}) => f.dm({ type: "add", map, url: "", name: "Grumble", kind: "monster", x, y, hpMax: 40, ...extra });
// Hero B stands where the tests below wall a monster in, so that it is met: before anybody has rolled, it is put out beside
// Hero A. A hero shut in with the monster could be struck, and how the fight ended then went by the dice.
async function outOfTheBox(f) {
  await dmOnce(f.base, { type: "move", id: f.own(f.one, B).id, x: 0.225, y: 0.625 });
  await until("Hero B is out", () => f.own(f.one, B).x < 0.5);
}

test("the party is carried home once, rested, also when the fight gives experience first", async t => {
  const f = await table(t, { map: OTHER, prepare: async f => {
    for (const id of [A, B]) await f.dm({ type: "room", id, url: OTHER });
    await monster(f, OTHER, 0.525, 0.525);
    await monster(f, OTHER, 0.625, 0.525);
  }, change: saved => {
    for (const s of saved.sheets) Object.assign(s, { hp: 1, ac: 1 }); // the monster's first blows end it
    Object.assign(saved.tokens.filter(k => k.name.startsWith("Grumble"))[1], { hp: 0 });
  } });
  await f.look();
  await until("help came", () => f.chat().some(x => /Help came!/.test(x)), 60000);
  await sleep(3000);
  assert.ok(f.chat().some(x => /experience points/.test(x)), "the fight gave experience");
  // (a death save may get one up and down again before help comes; after it has come there is no second time)
  const came = f.chat().findIndex(x => /Help came!/.test(x));
  assert.deepEqual(f.chat().slice(came + 1).filter(x => /Everyone is down|Help came/.test(x)), []);
  for (const id of [A, B]) {
    const h = f.one.state().sheets.find(s => s.id === id);
    assert.equal(h.hp, h.hpMax);
    assert.deepEqual(h.death, { s: 0, f: 0 });
  }
});

test("a monster that can get to nobody does not keep the fight going for ever", async t => {
  // windows all round it: seen, and never walked to
  const box = [[0.7, 0.45, 0.85, 0.45], [0.85, 0.45, 0.85, 0.6], [0.85, 0.6, 0.7, 0.6], [0.7, 0.6, 0.7, 0.45]].map(s => seg(...s));
  const f = await table(t, { configuration: envelope(HALL, { windows: box }), prepare: f => monster(f, HALL, 0.775, 0.525) });
  await f.look();
  await until("the fight starts", () => f.one.state().init[HALL], 20000);
  await outOfTheBox(f);
  await f.send(f.one, { type: "initMine", sheetId: A });
  await f.send(f.two, { type: "initMine", sheetId: B });
  await until("it ends by itself", () => f.chat().some(x => /cannot get to anyone\. The fight is over\./.test(x)), 150000);
  assert.ok(!f.chat().some(x => /rolls to hit/.test(x)), "it never got to anyone");
  await sleep(1500);
  assert.ok(!(f.one.state().init || {})[HALL], "and does not start again");
});

test("a hero who ends on another's square stands beside them", async t => {
  const f = await table(t, {});
  const a = f.own(f.one, A), b = f.own(f.two, B);
  await f.send(f.two, { type: "move", id: b.id, x: a.x, y: a.y });
  await until("B has moved", () => f.own(f.one, B).x !== b.x || f.own(f.one, B).y !== b.y);
  const now = f.own(f.one, B);
  assert.ok(Math.abs(now.x - a.x) >= 0.025 || Math.abs(now.y - a.y) >= 0.025, "not on the same square");
  assert.ok(Math.abs(now.x - a.x) <= 0.06 && Math.abs(now.y - a.y) <= 0.06, "and next to it");
});

const ENDING = { map: "00 Start", npc: "Keeper", steps: [{ id: "village", next: "The End. Now choose.", farewell: {
  question: "Home, or stay?", closing: "Good night.", choices: [{ key: "home", label: "Go home", line: "{name} goes home." }, { key: "stay", label: "Stay", line: "{name} stays." }] } }] };

test("the ending asks each player with buttons, and closes when everyone has answered", async t => {
  assert.equal(MapThings.normalize({ version: 1, ending: ENDING }).ending.steps[0].farewell.choices.length, 2);
  assert.equal(MapThings.normalize({ version: 1, ending: { ...ENDING, steps: [{ id: "village", next: "x", farewell: { question: "?", choices: [{}] } }] } }).ending.steps[0].farewell, undefined);
  const f = await table(t, { prepare: async f => {
    const content = path.join(path.dirname(f.data), "content", "content");
    fs.mkdirSync(content, { recursive: true });
    fs.writeFileSync(path.join(content, "map-things.json"), JSON.stringify({ version: 1, ending: ENDING }));
  }, change: saved => { saved.ending = { done: ["village"], next: "The End. Now choose." }; } });
  await f.look();
  for (const screen of [f.one, f.two]) await until("asked", () => screen.state().fightAsk?.farewell);
  const prompt = Fight.askParts(f.one.state(), false, HALL).find(p => p.buttons.some(b => b.does === "farewell"));
  assert.deepEqual(prompt.buttons.map(b => b.label), ["Go home", "Stay"]);
  assert.equal((await f.send(f.one, { type: "farewell", key: "home" })).message, "Hero A goes home.");
  await until("no longer asked", () => !f.one.state().fightAsk?.farewell);
  assert.ok(!f.chat().includes("Good night."));
  await f.send(f.two, { type: "farewell", key: "stay" });
  await until("the closing line", () => f.chat().includes("Good night."));
});

// ----- monsters from a campaign's table -----
const names = ["00 Hall", "02 Road"];
const url = name => "/content/Lairs/images/" + encodeURIComponent(name + " map.png");
const [HALL2, ROAD] = names.map(url);
const png = () => { const b = Buffer.alloc(33); Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]).copy(b); b.writeUInt32BE(13, 8); b.write("IHDR", 12, "ascii"); b.writeUInt32BE(1000, 16); b.writeUInt32BE(1000, 20); return b; };
const TABLE = { version: 1, level: "campaign", tables: [{ name: "Road imps", creature: "Road Imp", token: "/content/Lairs/images/00%20Hall%20map.png",
  dice: { encounter: 20, count: 4, behaviour: 6 }, outcomes: [{ from: 1, to: 20, kind: "none" }],
  counts: [{ from: 1, to: 20, by: [4], cap: "heroes" }], behaviours: [{ text: "Guarding the road", group: "guarding" }],
  maps: { "02 Road": { grid: [20, 20], guarding: [[10, 10]], moving: [[4, 4], [16, 16]], ambush: [[2, 2]] } } }] };

const EXITS = { version: 1, exits: [{ map: "00 Hall", name: "Out", area: [0.9, 0, 1, 1], to: "02 Road", stop: "fork", arrive: { x: [0.2], y: [0.5, 0.5] } }] };
const PATHS = { version: 1, size: [100, 100], stops: [{ id: "hall", name: "the Hall", x: 50, y: 50, building: true, map: "00 Hall" }, { id: "fork", name: "the fork", x: 50, y: 80, map: "02 Road" }],
  paths: [{ ends: ["hall", "fork"], map: "02 Road", road: "the hall road" }] };
async function road(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "vtt-play-")), data = path.join(root, "data"), content = path.join(root, "content");
  fs.mkdirSync(data); fs.mkdirSync(path.join(content, "Lairs", "images"), { recursive: true }); fs.mkdirSync(path.join(content, "content"), { recursive: true });
  for (const name of names) fs.writeFileSync(path.join(content, "Lairs", "images", name + " map.png"), png());
  for (const [name, v] of [["encounters", TABLE], ["map-exits", EXITS], ["village-paths", PATHS]]) fs.writeFileSync(path.join(content, "content", name + ".json"), JSON.stringify(v));
  const f = await serve(t, { root, data, content });
  for (const map of [HALL2, ROAD]) await f.dm({ type: "grid", url: map, cols: 20 });
  await f.dm({ type: "map", url: HALL2 });
  await f.dm({ type: "sheet", owner: "Player One", sheet: sheet(A, "Hero A", { room: HALL2, hp: 200, hpMax: 200 }) });
  await f.dm({ type: "sheet", owner: "Player Two", sheet: sheet(B, "Hero B", { room: HALL2, hp: 200, hpMax: 200 }) });
  await f.dm({ type: "team", id: B, group: 2 });
  f.saved = async () => { await sleep(600); return JSON.parse(fs.readFileSync(file, "utf8")); };
  f.go = (id, to) => f.dm({ type: "room", id, url: to });
  const file = path.join(data, "state.json");
  f.file = file;
  f.imps = async () => (fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, "utf8")).tokens : []).filter(k => k.name.startsWith("Road Imp"));
  return f;
}
const settled = async (f, what, check) => { for (let i = 0; i < 200; i++) { const v = await f.imps(); if (check(v)) return v; await sleep(50); } assert.fail(what); };

test("a hero who arrives after the monsters were put down brings their own", async t => {
  const f = await road(t);
  await f.go(A, ROAD);
  const first = (await settled(f, "imps for the first hero", v => v.length)).length;
  assert.ok(first === 1 || first === 2);
  await f.go(B, ROAD);
  const both = (await settled(f, "imps for the second hero", v => v.length > first)).length;
  assert.ok(both - first === 1 || both - first === 2);
  await f.go(B, HALL2); await f.go(B, ROAD);
  await sleep(500);
  assert.equal((await f.imps()).length, both, "counted once");
});

test("with no DM a cleared map stays clear and the dead do not pile up", async t => {
  const f = await road(t);
  await f.go(A, ROAD);
  for (const imp of await settled(f, "imps", v => v.length)) await f.dm({ type: "update", id: imp.id, hp: 0 });
  await f.go(A, HALL2);
  const token = (await f.saved()).tokens.find(k => k.sheetId === A);
  await f.dm({ type: "move", id: token.id, x: 0.85, y: 0.5 });
  await settled(f, "saved", () => JSON.parse(fs.readFileSync(f.file, "utf8")).tokens.find(k => k.sheetId === A && k.x === 0.85));
  // the DM goes home: the hero's own player walks back onto the road
  await f.stop();
  forgetDM(f.base);
  await f.start();
  const one = await f.screen("player", "Player One", A);
  const send = async a => (await fetchTimed(f.base + "/api/action", { method: "POST", headers: await actionHeaders(f.base, "player", "Player One"), body: JSON.stringify({ who: "Player One", role: "player", connection: one.id, ...a }) })).status;
  assert.ok(await send({ type: "move", id: token.id, x: 0.95, y: 0.5 }) < 300);
  const ask = await until("asked whether to go alone", () => one.state().fightAsk?.exit);
  assert.ok(await send({ type: "exitAnswer", id: ask.id, key: "go" }) < 300);
  await settled(f, "gone to the road, with nothing on it", v => !v.length && JSON.parse(fs.readFileSync(f.file, "utf8")).sheets.find(x => x.id === A).room === ROAD);
});

// ----- cards and words -----
test("cards wait their turn, oldest first, and step aside while something must be answered", () => {
  const told = (id, unread = true, kind = "story") => ({ id, name: id, kind, words: "Words.", unread });
  const granted = [told("c1"), told("c2", false), told("c3", true, "said"), { id: "b1", kind: "book", name: "A book" }];
  assert.deepEqual(Given.cardQueue(granted, new Set(), [], "").map(c => c.id), ["c1", "c3"], "only words not read yet, and never a book by itself");
  assert.deepEqual(Given.cardQueue(granted, new Set(["c1"]), [{ k: "x" }], "").map(c => c.id), ["c3", "thing:x"], "one closed here is gone at once; what arrived follows the words");
  assert.deepEqual(Given.cardQueue(granted, new Set(), [], "c3").map(c => c.id), ["c3", "c1"], "one opened from the Journal goes first");
  // a screen that joins is shown the newest words only; the older ones are in the Journal
  // (an answer or a result from before, "said", is never replayed: the newest story or note is)
  assert.deepEqual(Given.onJoin(granted).show.map(g => g.id), ["c1"]);
  assert.deepEqual(Given.onJoin(granted).skip.map(g => g.id), ["c3"]);
  assert.deepEqual(Given.onJoin([told("c2", false)]), { show: [], skip: [] });
  // one card: the whole text and one button
  const html = Given.cardHtml({ id: "c1", grant: { id: "c1", name: "The host says", words: "One.\n\nTwo." } }, 2);
  assert.match(html, /<h3>The host says<\/h3>/);
  assert.match(html, /One\.[\s\S]*Two\./);
  assert.equal(html.match(/<button/g).length, 1, "one press closes it");
  assert.match(html, /data-gv="card-ok" data-id="c1">OK \(2 more\)</);
  assert.doesNotMatch(Given.cardHtml({ id: "c1", grant: { id: "c1", name: "N", words: "W" } }, 0), /more/);
  const rescue = Fight.waitingOn({ init: {}, fightAsk: { rescue: { id: "r", text: "Everyone is down!" } } }, HALL);
  assert.deepEqual(rescue, ["Everyone is down!"]);
  assert.equal(Fight.waitingOn({ init: { [HALL]: { order: [] } } }, HALL).length, 1);
  assert.deepEqual(Fight.waitingOn({ init: {} }, HALL), []);
});

test("each Open button is on its item's line and says which item", () => {
  const html = Given.row({ key: "k1", title: "Silver Bell" });
  assert.match(html, /<span>Silver Bell<\/span> <button[^>]*aria-label="Open Silver Bell">Open<\/button><\/p>$/);
});

test("a campaign may hide its maps' file numbers from players", () => {
  const manifest = { version: 1, ruleset: "5e-2014", id: "x", title: "X", features: {} };
  assert.equal(CampaignManifest.normalizeManifest({ ...manifest, hideMapNumbers: true }).hideMapNumbers, true);
  assert.equal("hideMapNumbers" in CampaignManifest.normalizeManifest(manifest), false);
});

test("a power may catch a set number, and a creature may strike in the same turn", () => {
  const p = CreatureProfiles.check({ version: 1, name: "Big Grumble", powersWithAttacks: true, attacks: [{ name: "Chain", kind: "melee", fixedDamage: "1d8" }],
    powers: [{ name: "Roar", save: "wis", targets: 2, fixedDamage: "2d6" }], statLines: [{ levels: "1-20", hp: 20, ac: 12, attack: 5, dc: 12 }] });
  assert.equal(p.powersWithAttacks, true);
  assert.equal(p.powers[0].targets, 2);
  assert.equal(CreatureProfiles.stats(p, 7).powersWithAttacks, true);
});

test("with no DM, a creature that strikes with its power uses one and then attacks in the same turn", async t => {
  const f = await table(t, { prepare: async f => {
    const dir = path.join(path.dirname(f.data), "content", "content", "monster-profiles");
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, "Big Grumble.json"), JSON.stringify({ version: 1, name: "Big Grumble", powersWithAttacks: true,
      attacks: [{ name: "Chain", kind: "melee", reach: 60, fixedDamage: "1d4" }], powers: [{ name: "Roar", uses: 1, save: "wis", onSave: "half", targets: 1, range: "within 60 ft.", fixedDamage: "1d4" }],
      statLines: [{ levels: "1-20", hp: 200, ac: 12, attack: 5, dc: 12 }] }));
    await monster(f, HALL, 0.275, 0.525, { name: "Big Grumble", hpMax: 200 });
  } });
  await f.look();
  await until("the fight starts", () => f.one.state().init[HALL], 20000);
  await f.send(f.one, { type: "initMine", sheetId: A });
  await f.send(f.two, { type: "initMine", sheetId: B });
  const at = (words, from = 0) => f.chat().findIndex((x, i) => i >= from && words.test(x));
  await until("the power, then the strike", () => at(/Roar/) >= 0 && at(/rolls to hit/, at(/Roar/)) >= 0, 30000).catch(e => { throw new Error(e.message + " " + JSON.stringify(f.chat().slice(-12))); });
});

test("a stable hero gets up soon after with no DM, and a fight does not wait for one who is down", async t => {
  const f = await table(t, { env: { AUTO_ANSWER_MS: "600000" }, // the players' own time to answer has nothing to do with it
    change: saved => { Object.assign(saved.sheets.find(s => s.id === B), { hp: 0, death: { s: 3, f: 1 } }); } });
  await f.look();
  const up = () => f.one.state().sheets.find(s => s.id === B).hp;
  await until("back up", () => up() === 1, 5000);
});

test("a fight that starts while a hero is down rolls for them", async t => {
  const f = await table(t, { prepare: f => monster(f, HALL, 0.275, 0.525), change: saved => { Object.assign(saved.sheets.find(s => s.id === B), { hp: 0, death: { s: 3, f: 0 } }); } });
  await f.look();
  await until("the fight starts", () => f.one.state().init[HALL], 20000);
  assert.ok(!f.one.state().init[HALL].order.find(o => o.name === "Hero B")?.pending);
});

test("only the placed guardian waits: one a table rolled under the same name acts", async t => {
  const things = { version: 1, guardians: [{ map: "00 Start", names: ["Grumble"], until: ["ward"] }] };
  const f = await table(t, { prepare: async f => {
    const dir = path.join(path.dirname(f.data), "content", "content");
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, "map-things.json"), JSON.stringify(things));
    await monster(f, HALL, 0.275, 0.525);
    await monster(f, HALL, 0.275, 0.625);
  }, change: saved => { saved.tokens.filter(k => k.name.startsWith("Grumble"))[1].encounter = "Road"; } });
  await f.look();
  await until("the fight starts", () => f.one.state().init[HALL], 20000);
  const [placed, rolled] = f.one.state().tokens.filter(k => k.name.startsWith("Grumble"));
  const order = f.one.state().init[HALL].order.map(o => o.tokenId);
  assert.ok(order.includes(rolled.id), "the rolled one fights");
  assert.ok(!order.includes(placed.id), "the placed one waits");
});

// A player's screen with stand-ins for the card beside the map and the reader dialog.
function reader(state, hero) {
  const elements = new Map(), sent = [];
  const element = () => ({ on: {}, dataset: {}, hidden: false, textContent: "", innerHTML: "", open: false, scrollTop: 0, addEventListener(type, fn) { this.on[type] = fn; }, querySelector: () => ({}),
    showModal() { this.open = true; }, close() { this.open = false; setImmediate(() => this.on.close && this.on.close()); } });
  const $ = id => (["#reader", "#readerTitle", "#readerBody", "#readerClose", "#audienceClose", "#audienceShow", "#tellCard"].includes(id) ? elements.get(id) || elements.set(id, element()).get(id) : null);
  const context = { $, state, document: { addEventListener() {} }, MutationObserver: class { observe() {} }, isDM: () => false, mySheet: () => true, viewMap: () => HALL, playing: () => ({ id: hero.id }),
    Fight, PartyLedger: { gear: sh => sh.gear || [] }, connection: "c", send: a => { sent.push(a); }, setImmediate };
  const given = require("node:vm").runInNewContext(fs.readFileSync(path.join(__dirname, "..", "client", "given.js"), "utf8") + "\n;Given", context);
  return { given, sent, card: () => $("#tellCard"), dialog: () => $("#reader"), title: () => $("#readerTitle"), body: () => $("#readerBody") };
}
const story = (id, unread = true) => ({ id, name: id, kind: "story", words: "Words of " + id + ".", at: 0, unread });

test("story cards never pile up: one beside the map, the rest wait, and a screen that joins is not shown them all again", () => {
  const hero = { id: A }, state = { sheets: [], init: {}, granted: [] };
  const page = reader(state, hero);
  page.given.render();
  assert.equal(page.card().hidden, true, "nothing to show");
  state.granted = [story("one"), story("two"), story("three")]; // told while the screen is there
  page.given.render();
  assert.match(page.card().innerHTML, /Words of one\.[\s\S]*OK \(2 more\)/);
  assert.equal(page.dialog().open, false, "no window opens over the map");
  assert.deepEqual(page.sent, [], "nothing is marked read unseen");
  // read on another screen: the next one takes its place
  state.granted = [story("one", false), story("two"), story("three")];
  page.given.render();
  assert.match(page.card().innerHTML, /Words of two\.[\s\S]*OK \(1 more\)/);
  // a question steps in front and the card comes back after it
  state.fightAsk = { farewell: { text: "Home, or stay?", options: [] } };
  page.given.render();
  assert.equal(page.card().hidden, true);
  delete state.fightAsk;
  page.given.render();
  assert.equal(page.card().hidden, false);
  // the same game on a screen that has just joined: the newest words only, the older ones marked read for the Journal
  const again = reader({ sheets: [], init: {}, granted: [story("one"), story("two"), story("three")] }, hero);
  again.given.render();
  assert.match(again.card().innerHTML, /Words of three\./);
  assert.doesNotMatch(again.card().innerHTML, /more/);
  assert.deepEqual(again.sent.map(a => [a.type, a.id]), [["storyRead", "one"], ["storyRead", "two"]]);
  // the screen takes another hero: that hero's newest words, once
  hero.id = B; again.sent.length = 0;
  again.given.render();
  assert.deepEqual(again.sent, []);
});

test("a candy card offers Use only while its hero holds the candy: on joining, while it waits, and while it is open", async () => {
  const state = { sheets: [], init: {}, granted: [], campaign: { recentCandy: [] } };
  const page = reader(state, { id: A }), tick = () => new Promise(r => setImmediate(() => setImmediate(r)));
  const card = (id, held) => ({ kind: "candy", trick: true, ids: [id], hero: A, name: "Trick of Weakness", held });
  page.given.render();
  page.given.reveal(card("k0", false)); // used before this screen joined
  assert.equal(page.dialog().open, true, "the card is still shown");
  assert.doesNotMatch(page.body().innerHTML, /candy-use|candy-keep/);
  page.given.reveal(card("k1", true)); page.given.reveal(card("k2", true));
  state.campaign.recentCandy = [{ id: "k1", gone: true }, { id: "k2" }]; // the DM uses it while the card waits
  page.dialog().close(); await tick();
  assert.equal(page.dialog().open, true);
  assert.doesNotMatch(page.body().innerHTML, /candy-use|candy-keep/);
  page.dialog().close(); await tick();
  assert.match(page.body().innerHTML, /data-gv="candy-use" data-id="k2"/, "a held one is offered as before");
  state.campaign.recentCandy = [{ id: "k1", gone: true }, { id: "k2", gone: true }]; // the DM uses it while the card is open
  page.given.render();
  assert.equal(page.dialog().open, true);
  assert.doesNotMatch(page.body().innerHTML, /candy-use|candy-keep/);
});

test("a candy or Essence card opens in a window over the screen, one after the other, and waits for a question", async () => {
  const state = { sheets: [], init: {}, granted: [] };
  const page = reader(state, { id: A });
  const title = () => page.title().textContent, tick = () => new Promise(r => setImmediate(() => setImmediate(r)));
  page.given.render();
  page.given.reveal({ kind: "candy", ids: ["k1"], name: "Candy of Strength" });
  page.given.reveal({ kind: "candy", trick: true, ids: ["k2"], name: "Trick of the Wrapper" });
  assert.equal(page.dialog().open, true, "it opens by itself");
  assert.equal(title(), "Treat: Candy of Strength");
  assert.match(page.dialog && page.body().innerHTML, /What it does:<\/b> A boost for your hero[\s\S]*data-gv="candy-use" data-id="k1"[^>]*>Eat<\/button> <button type="button" data-gv="candy-keep">Store</, "what it does, then Eat or Store");
  assert.equal(page.card().hidden, true, "not beside the map");
  state.granted = [story("one")];
  page.given.render();
  assert.equal(page.card().hidden, true, "one pop-up at a time: words wait while the window is open");
  page.dialog().close(); await tick();
  assert.equal(page.dialog().open, true, "the next card opens when the first is closed");
  assert.equal(title(), "Trick: Trick of the Wrapper");
  assert.match(page.body().innerHTML, />Use<\/button> <button type="button" data-gv="candy-keep">Store</, "a Trick: Use or Store");
  page.dialog().close(); await tick();
  assert.equal(page.dialog().open, false);
  assert.match(page.card().innerHTML, /Words of one\.[\s\S]*>OK</, "the words have their card once the windows are closed");
  state.granted = []; page.given.render();
  // while something must be answered the card waits, and opens after
  state.fightAsk = { farewell: { text: "Home, or stay?", options: [] } };
  page.given.reveal({ kind: "essence", ids: ["e1"], name: "Vampire" });
  assert.equal(page.dialog().open, false);
  delete state.fightAsk;
  page.given.render();
  assert.equal(page.dialog().open, true);
  assert.equal(title(), "Vampire");
  assert.doesNotMatch(page.body().innerHTML, /essence-use/, "an Essence that is not this hero's bottle has no buttons");
  // a bottle the hero carries: what using it gives, that it is consumed, then Use or Store
  page.dialog().close(); await tick();
  page.given.reveal({ kind: "essence", id: "e2", ids: ["e2"], name: "Essence of Dread", status: "bottled", use: { hero: A, gives: "Advantage on saves against fear <b>" } });
  assert.match(page.body().innerHTML, /If you use it:<\/b> Advantage on saves against fear &lt;b&gt;[\s\S]*It is consumed:<\/b> the bottle is gone for good[\s\S]*data-gv="essence-use" data-id="e2" data-hero="[^"]+">Use<\/button> <button type="button" data-gv="candy-keep">Store</);
  // a hero that already holds a power is told why and has only Store; the party's only bottle of a kind is marked to ask again
  page.dialog().close(); await tick();
  page.given.reveal({ kind: "essence", id: "e3", ids: ["e3"], name: "Essence of Decay", status: "bottled", use: { hero: A, gives: "More damage", no: "A hero can hold only one." } });
  assert.match(page.body().innerHTML, /gv-no">A hero can hold only one\.</); assert.doesNotMatch(page.body().innerHTML, /essence-use/);
  page.dialog().close(); await tick();
  page.given.reveal({ kind: "essence", id: "e4", ids: ["e4"], name: "Essence of Fear", status: "bottled", use: { hero: A, gives: "No fear", last: true } });
  assert.match(page.body().innerHTML, /data-gv="essence-use" data-id="e4" data-hero="[^"]+" data-last="1">Use</);
  // hidden Treats of one hero grow the card that is open
  page.dialog().close(); await tick();
  page.given.reveal({ kind: "summary", hero: A, heroName: "Hero", ids: ["s1"], items: ["Candy of Strength"] });
  page.given.reveal({ kind: "summary", hero: A, heroName: "Hero", ids: ["s2"], items: ["Candy of Speed"] });
  assert.equal(title(), "Hidden Treats");
  page.dialog().close(); await tick();
  assert.equal(page.dialog().open, false, "one card for both");
});

test("an item with a picture is offered beside the map and opens when asked", async () => {
  const state = { sheets: [{ id: A, name: "Hero A", gear: [] }], init: {}, itemCards: { relic: { art: "/a.png" } } };
  const page = reader(state, { id: A });
  page.given.render();
  state.sheets = [{ id: A, name: "Hero A", gear: [{ name: "Relic", qty: 1, key: "r", index: 0 }] }];
  page.given.render();
  assert.match(page.card().innerHTML, /<h3>Relic<\/h3>[\s\S]*data-gv="open"[\s\S]*Close</);
  assert.equal(page.dialog().open, false, "nothing opens over the map by itself");
});

test("in a fight a walk toward something farther than the turn's movement goes as far as the turn allows", async t => {
  const f = await table(t, { env: { AUTO_TURN_MS: "4000" }, prepare: async f => { await monster(f, HALL, 0.975, 0.975); await f.dm({ type: "initAsk", map: HALL }); }, change: saved => { for (const k of saved.tokens.filter(k => k.name.startsWith("Grumble"))) k.conds = ["paralyzed"]; for (const k of saved.tokens.filter(k => k.sheetId === A)) Object.assign(k, { x: 0.025, y: 0.025 }); } });
  await f.look();
  await until("the fight starts", () => f.one.state().init[HALL], 20000);
  await f.send(f.one, { type: "initMine", sheetId: A });
  await f.send(f.two, { type: "initMine", sheetId: B });
  const mine = () => { const it = f.one.state().init[HALL], o = it && !it.waiting && it.order[it.turn]; return o && o.tokenId === f.own(f.one, A).id; };
  await until("it is Hero A's turn", mine, 30000);
  const was = f.own(f.one, A), foe = f.one.state().tokens.find(k => k.name.startsWith("Grumble"));
  const out = await f.send(f.one, { type: "move", id: was.id, x: foe.x, y: foe.y, walk: true, near: true });
  assert.equal(out.message, "You move closer.");
  await until("the hero has moved", () => f.own(f.one, A).x !== was.x);
  const now = f.own(f.one, A), squares = Math.max(Math.abs(now.x - was.x), Math.abs(now.y - was.y)) / 0.05;
  assert.ok(squares >= 3 && squares <= 6.01, "as far as the turn allows, and no farther: " + squares);
  assert.ok(Math.hypot(foe.x - now.x, foe.y - now.y) < Math.hypot(foe.x - was.x, foe.y - was.y), "closer to it");
});

test("with no DM a hero who can see no monster on its turn is offered Move toward the fight and Skip my turn; only a turn with nothing at all to do, that its player has not touched, passes by itself", async t => {
  // walls all round the monster and the friend beside it: Hero A sees neither (the friend, who does, has an ordinary turn)
  const box = [[0.7, 0.45, 0.85, 0.45], [0.85, 0.45, 0.85, 0.6], [0.85, 0.6, 0.7, 0.6], [0.7, 0.6, 0.7, 0.45]].map(s => seg(...s));
  const f = await table(t, { configuration: envelope(HALL, { walls: box }), env: { AUTO_ANSWER_MS: "2000", AUTO_TURN_MS: "4000", AUTO_DM_IDLE_MS: "300" }, prepare: async f => { await monster(f, HALL, 0.775, 0.525); await f.dm({ type: "initAsk", map: HALL }); },
    change: saved => Object.assign(saved.sheets.find(s => s.id === B), { hp: 500, hpMax: 500 }) }); // (the friend outlasts the test's rounds)
  await f.look();
  await until("the fight is on", () => f.one.state().init[HALL], 20000);
  await f.send(f.one, { type: "initMine", sheetId: A });
  await f.send(f.two, { type: "initMine", sheetId: B });
  const screen = await until("a hero with nothing in sight is asked", () => [f.one, f.two].find(s => (s.state().fightAsk || {}).lost), 30000).catch(e => { throw Error(e.message + JSON.stringify([f.chat().slice(-8), f.one.state().init[HALL], f.one.state().fightAsk, f.two.state().fightAsk])); });
  const ask = screen.state().fightAsk.lost;
  assert.equal(ask.text, "Your turn! You cannot see a monster from here.");
  assert.deepEqual(ask.options.map(o => o.label), ["Move toward the fight", "Skip my turn"]);
  assert.equal(screen, f.one, "Hero A, who stands outside the walls");
  // Move toward the fight (the monster is walled in: as near as a way leads, or told that none does)
  const closer = (await f.send(f.one, { type: "fightLost", key: "closer" })).message;
  assert.match(closer, /^(You move closer\.|Your hero cannot find a way to the fight\. Skip your turn\.)$/);
  // Skip my turn: said, and the turn moves on
  assert.equal((await f.send(f.one, { type: "fightLost", key: "skip" })).message, "You skip this turn.");
  await until("the skip is said", () => f.chat().some(x => x === "Hero A skips this turn."));
  // the next such turn nobody touches: it passes by itself, and says so (after the wait any unanswered question gets)
  const idle = () => f.chat().filter(x => x === "Hero A cannot see a monster and waits this turn out.").length, long = () => f.chat().filter(x => x === "Hero A waits this turn out.").length;
  let last = ask.id;
  const asked = () => { const x = (f.one.state().fightAsk || {}).lost; return x && x.id !== last ? x : null; }; // (a turn after the one before)
  const turn = async () => { last = (await until("Hero A's turn again", asked, 40000)).id; };
  await turn();
  const began = Date.now();
  await until("a turn nobody uses passes by itself", () => idle() === 1, 40000);
  assert.ok(Date.now() - began >= 1500, "not at once: " + (Date.now() - began));
  // a player who does anything on the turn keeps it: the hero moves, and the turn is theirs for the long wait of any turn
  await turn();
  const own = f.own(f.one, A);
  await f.send(f.one, { type: "move", id: own.id, x: own.x, y: own.y + 0.05 });
  await until("the long wait ends that turn", () => long() === 1, 40000);
  assert.equal(idle(), 1, "it was not passed for having nothing to do");
  // a friend is down on the map: there is something to do (help them up), so the turn is not passed early either
  await turn();
  await f.dm({ type: "sheetHp", id: B, mode: "damage", amount: f.one.state().sheets.find(s => s.id === B).hp }); // (a DM looks in for this, and is gone again at once)
  closeDM(f.base); // (with a DM's screen left connected no turn of a hero whose player is at a screen passes by itself)
  await until("the friend is down", () => !(f.one.state().sheets.find(s => s.id === B).hp > 0));
  // (Hero A's player does nothing this turn, and Hero A stands where no monster was in sight a turn ago)
  await until("the long wait ends that turn too", () => long() === 2, 40000);
  assert.equal(idle(), 1, "it was not passed early: a friend needed help");
});

test("a hero walks through a friend's square in a narrow corridor, never stops on it, and is told who is in the way", async t => {
  // a corridor one square wide (the row at y 0.525), walled above and below; Hero B stands in it between Hero A and the far end
  const walls = [[0.1, 0.5, 0.7, 0.5], [0.1, 0.55, 0.7, 0.55]].map(s => seg(...s));
  const f = await table(t, { configuration: envelope(HALL, { walls }), change: saved => {
    Object.assign(saved.tokens.find(k => k.sheetId === A), { x: 0.225, y: 0.525 });
    Object.assign(saved.tokens.find(k => k.sheetId === B), { x: 0.275, y: 0.525 });
  } });
  const a = f.own(f.one, A);
  assert.equal((await f.send(f.one, { type: "move", id: a.id, x: 0.275, y: 0.525, walk: true })).message, "Hero B is in the way. Ask them to move, or wait.");
  const out = await f.send(f.one, { type: "move", id: a.id, x: 0.425, y: 0.525, walk: true });
  assert.equal(out.arrived, true, JSON.stringify(out));
  await until("Hero A is past the friend", () => Math.abs(f.own(f.one, A).x - 0.425) < 0.001 && Math.abs(f.own(f.one, A).y - 0.525) < 0.001);
  assert.ok(Math.abs(f.own(f.one, B).x - 0.275) < 0.001, "the friend has not been moved");
});

test("a monster that fell in a doorway does not block a walk: its square is walked over", async t => {
  // a corridor one square wide (the row at y 0.525), walled above, below and at the hero's end; a monster lies dead in it
  // between the hero and the only way out
  const walls = [[0.1, 0.5, 0.7, 0.5], [0.1, 0.55, 0.7, 0.55], [0.1, 0.5, 0.1, 0.55]].map(s => seg(...s));
  const f = await table(t, { configuration: envelope(HALL, { walls }), prepare: f => monster(f, HALL, 0.325, 0.525), change: saved => {
    Object.assign(saved.tokens.find(k => k.sheetId === A), { x: 0.225, y: 0.525 });
    Object.assign(saved.tokens.find(k => k.sheetId === B), { x: 0.825, y: 0.825 });
    Object.assign(saved.tokens.find(k => k.name === "Grumble"), { hp: 0 });
    saved.autoFight = false; // (the walk is asked here, not a fight)
  } });
  const a = f.own(f.one, A);
  assert.ok(f.one.state().tokens.some(k => k.name === "Grumble" && Math.abs(k.x - 0.325) < 0.001), "the fallen monster lies in the corridor: " + JSON.stringify(f.one.state().tokens.map(k => [k.name, k.x, k.y, k.hp])));
  const out = await f.send(f.one, { type: "move", id: a.id, x: 0.625, y: 0.525, walk: true });
  assert.equal(out.arrived, true, JSON.stringify(out));
  await until("the hero is past it", () => Math.abs(f.own(f.one, A).x - 0.625) < 0.001 && Math.abs(f.own(f.one, A).y - 0.525) < 0.001);
  // and one that stands there does stop the walk
  const g = await table(t, { configuration: envelope(HALL, { walls }), prepare: f => monster(f, HALL, 0.325, 0.525), change: saved => {
    Object.assign(saved.tokens.find(k => k.sheetId === A), { x: 0.225, y: 0.525 });
    Object.assign(saved.tokens.find(k => k.sheetId === B), { x: 0.825, y: 0.825 });
    saved.autoFight = false;
  } });
  const stopped = await g.send(g.one, { type: "move", id: g.own(g.one, A).id, x: 0.625, y: 0.525, walk: true });
  assert.equal(stopped.message, "Your hero cannot find a way there. Walk closer first.");
});

// ----- the ending: what a step tells is read before what the step brings on -----
const RITE = { map: "00 Start", npc: "Keeper", boss: "Dark King", spot: [0.5, 0.5], stand: [[0.4, 0.6], [0.45, 0.6]], steps: [
  { id: "rite", here: true, summon: true, tell: "The light turns red!", next: "Roll initiative and fight." },
  { id: "peace", defeated: "Dark King", tell: "It is over.", next: "Now each of you choose.", farewell: { question: "Home, or stay?", closing: "Good night.",
    choices: [{ key: "home", label: "Go home", line: "{name} goes home." }, { key: "stay", label: "Stay", line: "{name} stays." }] } }] };
const riteTable = (t, env, change) => table(t, { env, change, prepare: async f => {
  const content = path.join(path.dirname(f.data), "content", "content");
  fs.mkdirSync(content, { recursive: true });
  fs.writeFileSync(path.join(content, "map-things.json"), JSON.stringify({ version: 1, ending: RITE }));
} });
const cards = screen => (screen.state().granted || []).filter(g => g.kind === "said" && g.unread);

test("the cards of a step that starts the last fight are read before initiative is asked: the fight waits for them, and not for ever", async t => {
  const f = await riteTable(t, { AUTO_CARDS_MS: "600000" });
  await f.look();
  for (const screen of [f.one, f.two]) await until("the step's card is on the screen", () => cards(screen).length === 1);
  await sleep(1500);
  assert.equal(f.one.state().init[HALL], undefined, "no fight yet: the card is being read");
  assert.ok(!f.one.state().fightAsk?.roll, "and nobody is asked for initiative over it");
  assert.ok(!f.one.state().tokens.some(k => k.name === "Dark King"), "the boss has not stepped out");
  await f.send(f.one, { type: "storyRead", id: cards(f.one)[0].id });
  await sleep(1000);
  assert.equal(f.one.state().init[HALL], undefined, "one player is still reading");
  await f.send(f.two, { type: "storyRead", id: cards(f.two)[0].id });
  await until("the fight starts once everyone has read", () => f.one.state().init[HALL] && f.one.state().tokens.some(k => k.name === "Dark King"), 10000);
  // cards nobody closes hold the fight only for a while
  const g = await riteTable(t, { AUTO_CARDS_MS: "2000" });
  const began = Date.now();
  await g.look();
  await until("the card is on the screen", () => cards(g.one).length === 1);
  assert.equal(g.one.state().init[HALL], undefined);
  await until("the fight starts by itself", () => g.one.state().init[HALL], 15000);
  assert.ok(Date.now() - began >= 1500, "after the wait");
  assert.equal(cards(g.one).length, 1, "the card is still there to read");
});

test("the ending's last question comes after that hero's ending cards, not on top of them", async t => {
  const f = await riteTable(t, { AUTO_ANSWER_MS: "600000" }, saved => {
    saved.ending = { done: ["rite"], next: "Roll initiative and fight." };
    saved.tokens.push({ id: "dark-king", url: "/minion.svg", name: "Dark King", kind: "villain", owner: "DM", map: HALL, x: 0.5, y: 0.5, size: 1, hp: 0, hpMax: 50, conds: [] });
  });
  await f.look();
  for (const screen of [f.one, f.two]) await until("the last step's card is on the screen", () => cards(screen).length === 1);
  await sleep(1000);
  for (const screen of [f.one, f.two]) assert.ok(!screen.state().fightAsk?.farewell, "not asked while the card is unread");
  await f.send(f.one, { type: "storyRead", id: cards(f.one)[0].id });
  await until("asked once the card is closed", () => f.one.state().fightAsk?.farewell);
  assert.ok(!f.two.state().fightAsk?.farewell, "the other player is still reading");
  await f.send(f.two, { type: "storyRead", id: cards(f.two)[0].id });
  await until("then that player is asked too", () => f.two.state().fightAsk?.farewell);
  // the talk card that was open closes for the question (its old words do not stay under it)
  assert.match(fs.readFileSync(path.join(__dirname, "..", "client", "interact.js"), "utf8"), /\(state\.fightAsk \|\| \{\}\)\.farewell && talking\) closeNpc\(\);/);
});

test("a long game's read answers make room: a story card is still given when 300 things are already kept", async t => {
  const f = await riteTable(t, { AUTO_CARDS_MS: "600000" }, saved => {
    saved.grants = Array.from({ length: 300 }, (_, i) => ({ id: "old-" + i, token: String(i).padStart(48, "0"), sheetId: A, kind: "said", ref: "Keeper\nOld answer " + i, name: "Keeper", at: 1000 + i, read: true }));
  });
  await f.look();
  for (const screen of [f.one, f.two]) await until("the step's card is on the screen", () => cards(screen).length === 1);
  const kept = JSON.parse(fs.readFileSync(f.file, "utf8")).grants || (await f.saved()).grants;
  assert.ok(kept.length <= 300, "no more than 300 are kept: " + kept.length);
});

test("on a road, a monster that gave up does not keep the road shut: the line says the road is clear and Keep going is offered", async t => {
  // windows all round it: seen, and never walked to; the party was stopped on this road on its way to the other place
  const box = [[0.7, 0.45, 0.85, 0.45], [0.85, 0.45, 0.85, 0.6], [0.85, 0.6, 0.7, 0.6], [0.7, 0.6, 0.7, 0.45]].map(s => seg(...s));
  const paths = { version: 1, size: [100, 100], stops: [{ id: "other", name: "the Other House", x: 50, y: 50, building: true, map: "01 Other" }, { id: "fork", name: "the fork", x: 50, y: 80, map: "00 Start" }],
    paths: [{ ends: ["other", "fork"], map: "00 Start", road: "the old road" }] };
  const f = await table(t, { configuration: envelope(HALL, { windows: box }), prepare: async f => {
    const content = path.join(path.dirname(f.data), "content", "content");
    fs.mkdirSync(content, { recursive: true });
    fs.writeFileSync(path.join(content, "village-paths.json"), JSON.stringify(paths));
    await monster(f, HALL, 0.775, 0.525);
  }, change: saved => { saved.onward = { [A]: "other", [B]: "other" }; } });
  await f.look();
  await until("the fight starts", () => f.one.state().init[HALL], 60000);
  assert.equal(f.one.state().storyNow || "", "", "(in a fight the fight's own prompts lead)");
  await outOfTheBox(f);
  await f.send(f.one, { type: "initMine", sheetId: A });
  await f.send(f.two, { type: "initMine", sheetId: B });
  await until("it ends by itself", () => f.chat().some(x => /cannot get to anyone\. The fight is over\.|No monster is near\. The fight is over\./.test(x)), 150000).catch(e => { throw Error(e.message + " " + JSON.stringify([f.one.state().init, f.chat().slice(-8)])); });
  assert.ok(!f.chat().some(x => /rolls to hit/.test(x)), "it never got to anyone");
  await f.look();
  await until("the line says the road is clear", () => f.one.state().storyNow === "The road is clear. Keep going to the Other House.", 40000).catch(e => { throw Error(e.message + ": " + JSON.stringify([f.one.state().storyNow, f.one.state().fightAsk])); });
  // the fight's own question, "Rest now?", comes first; "Keep going" answers it, and then the road asks
  const rest = f.one.state().fightAsk.exit;
  if (!/^onward:/.test(rest.id)) { assert.match(rest.text, /Rest now\?$/); await f.send(f.one, { type: "exitAnswer", id: rest.id, key: "later" }); }
  await until("the road asks who keeps going", () => /^onward:/.test((f.one.state().fightAsk.exit || {}).id || ""), 40000);
  assert.ok(f.one.state().tokens.some(k => k.name === "Grumble"), "the monster is still on the map: nothing was deleted");
});
