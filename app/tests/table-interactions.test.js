// Run from repository root: node --test app/tests/table-interactions.test.js
// What a player meets at a table with no DM: whose cards a screen shows, the hero a browser tab keeps, old news on joining,
// the room's own checks on a search, and the line that describes the room.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const CardReveal = require("../client/card-reveal.js");
const { HALL, fixture, until } = require("./darkness-kit");
const { actionHeaders, fetchTimed, forgetDM } = require("./server-test-kit");

const FAST = { AUTO_STEP_MS: "100", AUTO_GONE_MS: "300", AUTO_ANSWER_MS: "1200", AUTO_TURN_MS: "1500" };
const A = "hero-00a", B = "hero-00b";

// The DM's screen never connects: a scene is set, the server restarted, and only the players come.
async function table(t, { prepare, change } = {}) {
  const f = await fixture(t, { configuration: null, env: FAST });
  if (prepare) await prepare(f);
  const saved = await f.saved();
  await f.stop();
  if (change) change(saved);
  fs.writeFileSync(f.file, JSON.stringify(saved));
  forgetDM(f.base);
  await f.start();
  f.send = async (screen, a) => {
    const r = await fetchTimed(f.base + "/api/action", { method: "POST", headers: await actionHeaders(f.base, "player", screen.name), body: JSON.stringify({ who: screen.name, role: "player", connection: screen.id, ...a }) });
    return r.status === 200 ? r.json() : { status: r.status };
  };
  return f;
}
const states = screen => screen.messages.filter(m => m.type === "state").length;

test("a candy card is for the screen of the hero who rolled it; an Essence card is for everyone", () => {
  const now = 1000000, camp = { recentCandy: [{ id: "k1", at: now, heroId: A, name: "Candy of Strength", kind: "treat", d20: 3 }, { id: "k2", at: now, heroId: B, name: "Sticky Trick", kind: "trick", d20: 13 }],
    found: [{ id: "e1", at: now, type: "Essence of Fear", status: "bottled" }], essenceCount: 1 };
  const list = CardReveal.events(camp, { sheets: [] }, {});
  assert.deepEqual(CardReveal.forHero(list, A).map(c => c.id).sort(), ["e1", "k1"]);
  assert.deepEqual(CardReveal.forHero(list, B).map(c => c.id).sort(), ["e1", "k2"]);
  assert.equal(CardReveal.forHero(list, "").length, 3, "a screen with no hero of its own (the table's) sees them all");
  // on a player's screen the cards are handed to the queue beside the map, not put over the map
  const kept = new Map(), store = { getItem: k => kept.get(k) || null, setItem: (k, v) => kept.set(k, v) }, got = [];
  const doc = { body: { appendChild() { throw Error("nothing is put over the map"); } }, createElement() { throw Error("nothing is put over the map"); }, querySelector: () => null };
  assert.equal(CardReveal.check(doc, store, camp, { sheets: [] }, { hero: A, sink: c => got.push(c.ids[0]) }, now), 2);
  assert.deepEqual(got.sort(), ["e1", "k1"]);
  assert.equal(CardReveal.check(doc, store, camp, { sheets: [] }, { hero: A, sink: c => got.push(c.ids[0]) }, now), 0, "each card once");
});

test("a hero stays with the browser tab that chose it, whatever name another screen joins under", async t => {
  const f = await table(t);
  const tab = "t" + "a".repeat(11);
  const play = async (screen, a) => {
    const r = await fetchTimed(f.base + "/api/action", { method: "POST", headers: await actionHeaders(f.base, "player", screen.name), body: JSON.stringify({ who: screen.name, role: "player", type: "playing", connection: screen.id, ...a }) });
    return [r.status, r.status === 200 ? await r.json() : null];
  };
  const first = await f.screen("player", "Player One");
  assert.deepEqual(await play(first, { id: A, screen: tab }), [204, null], "tapped on the first screen");
  // a second screen under the same name looks for the hero its browser remembers: it is not taken from the first
  const second = await f.screen("player", "Player One");
  assert.deepEqual(await play(second, { id: A, remembered: true, screen: "t" + "b".repeat(11) }), [200, { play: "" }]);
  // it taps the hero all the same, and the first screen's connection drops and comes back
  assert.deepEqual(await play(second, { id: A, screen: "t" + "b".repeat(11) }), [204, null]);
  first.res.destroy();
  const back = await f.screen("player", "Player One");
  assert.deepEqual(await play(back, { id: A, remembered: true, screen: tab }), [204, null], "the tab that chose the hero has it again");
  // a browser that only remembers the hero, and never chose it, still waits its turn
  const other = await f.screen("player", "Player Three");
  assert.deepEqual(await play(other, { id: A, remembered: true, screen: "t" + "c".repeat(11) }), [200, { play: "" }]);
  // a tab that chooses another hero lets the first one go
  assert.deepEqual(await play(back, { id: B, screen: tab }), [204, null]);
  second.res.destroy();
  await until("the second screen has gone", async () => (await play(other, { id: A, remembered: true, screen: "t" + "c".repeat(11) }))[0] === 204, 15000);
  const again = await f.screen("player", "Player One");
  assert.deepEqual(await play(again, { id: A, remembered: true, screen: tab }), [200, { play: "" }], "the hero it gave up is another screen's now");
});

test("choosing a hero with vision off: the screen is sent at once what that hero was told", async t => {
  const f = await table(t, { change: s => { s.grants = [{ id: "g-1", token: "a".repeat(48), sheetId: A, kind: "said", ref: "The host\nWelcome, guests.", name: "The host says", at: Date.now() }]; } });
  const one = await f.screen("player", "Player One"), two = await f.screen("player", "Player Two");
  assert.equal(one.hello.state.granted, undefined, "nothing of a hero's before one is chosen");
  await one.play(A);
  await until("the words are on the screen that chose the hero", () => states(one) > 0);
  assert.deepEqual(one.state().granted.map(g => [g.name, g.words, g.unread]), [["The host says", "Welcome, guests.", true]]);
  // a hero nobody told anything: as before, nothing new is sent
  await two.play(B);
  await new Promise(r => setTimeout(r, 300));
  assert.equal(states(two), 0);
});

test("a screen that joins is not shown the news of a rescue that is over", async t => {
  const f = await table(t, { change: s => { s.rescue = { id: "r1", stage: "safe", text: "Help came! Your heroes wake up safe.", at: Date.now() - 5000 }; } });
  const one = await f.screen("player", "Player One", A);
  await one.play(A);
  const own = one.hello.state.tokens.find(k => k.sheetId === A), before = states(one);
  await f.send(one, { type: "move", id: own.id, x: own.x, y: own.y }); // every screen is sent the game again
  await until("the screen has the game as it is now", () => states(one) > before);
  assert.ok(one.state().sheets.some(s => s.id === A), "its hero's view");
  assert.equal(one.state().fightAsk?.rescue, undefined);
});

test("a search tries the room's own checks with one roll: a word for the difficulty, the players' words for what is found", async t => {
  const f = await table(t, { prepare: async f => {
    const dir = path.join(path.dirname(f.data), "content", "content");
    fs.mkdirSync(dir, { recursive: true });
    const row = (label, more) => ({ label, kind: "check", ability: "wis", skills: ["Perception"], dc: "easy", trigger: "A look round", success: "Note for the DM", failure: "Nothing", ...more });
    fs.writeFileSync(path.join(dir, "room-checks.json"), JSON.stringify({ version: 1, rooms: { "00 Start": [row("Old carving", { say: "You spot an old carving" }), row("Loose stone", { dc: 1 }), row("Falling shelf", { search: false, dc: 1 }),
      row("Riddle", { dc: "monster" })] } }));
  } });
  const one = await f.screen("player", "Player One", A);
  await one.play(A);
  const token = one.state().tokens.find(k => k.sheetId === A), level = one.state().sheets.find(s => s.id === A).level || 1;
  const chat = () => [...one.hello.state.chat, ...one.messages.filter(m => m.type === "chat").map(m => m.entry)];
  const rolls = () => chat().filter(e => e.roll && e.label === "Hero A: Perception"), found = () => chat().map(e => e.text || "").filter(x => /finds out: /.test(x));
  const out = await f.send(one, { type: "fightDo", targetId: token.id, key: "trick:search:Perception" });
  await until("the roll and what it found are in the log", () => rolls().length === 1 && found().some(x => /You find something useful\./.test(x)));
  // one roll for every clue of the skill: the one left to its own moment and the one with no number are not tried
  const total = rolls()[0].roll.total;
  assert.equal(found().some(x => /finds out: You spot an old carving\./.test(x)), total >= 10 + Math.floor(level / 4), "easy is 10 and one more for every four levels: " + total);
  assert.ok(!chat().some(e => /Loose stone|Old carving|Note for the DM/.test(e.text || "")), "a clue's label and the DM's note are never told");
  assert.ok(!chat().some(e => /Falling shelf|Riddle/.test(e.text || "")));
  assert.match(out.message, /You find something useful\./);
  assert.doesNotMatch(out.message, /Note for the DM/);
  // each hero tries a clue once: a second look rolls for what may hide, and for no clue again
  await f.send(one, { type: "fightDo", targetId: token.id, key: "trick:search:Perception" });
  await until("the second look is in the log", () => rolls().length === 2);
  assert.equal(found().length, total >= 10 + Math.floor(level / 4) ? 2 : 1);
});

test("each lair in a player's list carries its own room's line", async t => {
  const f = await table(t, { prepare: async f => {
    const content = path.join(path.dirname(f.data), "content");
    fs.mkdirSync(path.join(content, "content"), { recursive: true });
    // two more lairs whose names sort the other way round from their numbers
    for (const name of ["02 Zebra Yard", "03 Apple Loft"]) fs.copyFileSync(path.join(content, "Lairs", "images", "00 Start map.png"), path.join(content, "Lairs", "images", name + " map.png"));
    fs.mkdirSync(path.join(content, "Handouts"), { recursive: true }); // the door table makes them lairs
    fs.writeFileSync(path.join(content, "Handouts", "Monster-List.md"), "| Door roll | Lair |\n|---|---|\n| 1 | [[01 Other]] |\n| 2 | [[02 Zebra Yard]] |\n| 3 | [[03 Apple Loft]] |\n");
    fs.writeFileSync(path.join(content, "content", "room-scenes.json"), JSON.stringify({ version: 1, rooms: { "01 Other": { player: "The other room." }, "02 Zebra Yard": { player: "A yard of zebras." }, "03 Apple Loft": { player: "A loft of apples." } } }));
  }, change: s => { s.discovered = { rooms: ["01 Other", "02 Zebra Yard", "03 Apple Loft"].map(n => "/content/Lairs/images/" + encodeURIComponent(n + " map.png")), creatures: [] }; } });
  const one = await f.screen("player", "Player One", A);
  const maps = one.hello.catalog.maps.filter(m => m.scene);
  assert.deepEqual(maps.map(m => m.title), ["Apple Loft", "Other", "Zebra Yard"], "players get the lairs by name, not by door");
  assert.ok(maps.length >= 3, "the lairs are listed: " + JSON.stringify(one.hello.catalog.maps.map(m => m.name)));
  for (const m of maps) assert.equal(m.scene, { "01 Other": "The other room.", "02 Zebra Yard": "A yard of zebras.", "03 Apple Loft": "A loft of apples." }[m.name], m.name);
});

// ----- the Halloween pack: what it gives a table with no DM must be playable as written -----
const pack = path.join(__dirname, "..", "..", "campaigns", "halloween-haunted-mansion");
const packJson = rel => JSON.parse(fs.readFileSync(path.join(pack, rel), "utf8"));

test("Halloween: everyone the pack stands on a map can be seen, has a sheet and answers a hero's questions in words", () => {
  const start = packJson("content/game-start.json"), things = require("../engine/map-things.js").load(pack);
  for (const t of start.tokens || []) {
    if (t.kind !== "npc") continue;
    assert.equal(t.hidden, false, t.name + " is there to be clicked");
    assert.ok(start.sheets.some(s => s.id === t.sheetId && s.name === t.name), t.name + " has a sheet");
    assert.ok(fs.existsSync(path.join(pack, decodeURIComponent(t.url.replace(/^\/content\//, "")))), t.name + ": the token picture");
    const card = things.npcs.get(t.name.toLowerCase());
    assert.ok(card && card.about, t.name + " has a card");
    assert.ok(card.object, t.name + " offers its own questions only: nothing waits on a DM's answer");
    const choices = card.choices || card.story || [];
    assert.ok(choices.length >= 2 && choices.length <= 4, t.name + ": a few questions");
    for (const c of choices) {
      assert.ok(c.label.length <= 40 && /\?$/.test(c.label), t.name + ": " + c.label);
      assert.ok(typeof c.tell === "string" && c.tell.length <= 200 && !/\bDM\b/.test(c.tell), t.name + ": " + c.label + " is answered in a short line");
    }
  }
});

test("Halloween: what a search tells the players is written for them", () => {
  const rooms = packJson("content/room-checks.json").rooms;
  for (const [room, rows] of Object.entries(rooms)) for (const r of rows) {
    if (r.say === undefined) continue;
    assert.equal(r.kind, "check", room + ": " + r.label);
    assert.notEqual(r.search, false, room + ": " + r.label + " is rolled by a search");
    assert.notEqual(r.dc, "monster", room + ": " + r.label + " has a difficulty a search can roll");
    assert.ok(/^You /.test(r.say) && r.say.length <= 200 && !/\bDM\b|\bDC\b|\(/.test(r.say), room + ": " + r.say);
  }
  // a hidden thing with no "find" could only be shown by a DM
  const things = require("../engine/map-things.js").load(pack).things;
  if (things.some(t => t.find)) assert.deepEqual(things.filter(t => t.hidden && !t.find && !t.reveal).map(t => t.ref), []);
});
