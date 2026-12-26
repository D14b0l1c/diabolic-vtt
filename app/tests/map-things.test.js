"use strict";
// Things on a map and NPCs: what a player's screen is sent and may do (engine/map-things.js, server.js playerThingsFor).
const test = require("node:test"), assert = require("node:assert/strict");
const fs = require("node:fs"), path = require("node:path");
const MapThings = require("../engine/map-things");
const Interact = require("../client/interact");
const PartyLedger = require("../engine/party-ledger");
const { HALL, serve, sheet } = require("./darkness-kit");

test("a thing file keeps only what it can use; options come from the hero's own sheet", () => {
  const warned = [];
  const pack = MapThings.normalize({ version: 1, maps: { "00 Start": [{ item: "Map", col: 2, row: 3, hidden: true }, { item: "x" }, { item: "a", book: "b", col: 1, row: 1 }] },
    npcs: { Owl: { about: "An owl.", animal: true, languages: ["Elvish"], options: [{ skill: "Nature" }, { skill: "Juggling" }] } } }, m => warned.push(m));
  assert.deepEqual(pack.things, [{ map: "00 Start", kind: "item", ref: "Map", col: 2, row: 3, hidden: true }]);
  assert.equal(warned.length, 2);
  assert.deepEqual(MapThings.options({}, {}).map(o => o.label), ["Talk"]);
  const hero = { skills: { Persuasion: 1, Athletics: 1, "Animal Handling": 2 }, spells: "Cantrips: Friends\n1st level: Speak with Animals", languages: ["Common", "Elvish"] };
  assert.deepEqual(MapThings.options(hero, pack.npcs.get("owl")).map(o => o.label), ["Talk", "Ask nicely for help", "Calm the animal", "Study what kind of creature it is", "Speak Elvish", "Use Speak with Animals", "Use Friends"]);
  assert.equal(Interact.isNpc(null), false);
});

async function game(t) {
  const os = require("node:os");
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "vtt-things-")), data = path.join(root, "data"), content = path.join(root, "content");
  fs.mkdirSync(data);
  fs.mkdirSync(path.join(content, "Lairs", "images"), { recursive: true });
  fs.mkdirSync(path.join(content, "content"));
  fs.mkdirSync(path.join(content, "Artwork"));
  const png = Buffer.alloc(33);
  Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]).copy(png); png.writeUInt32BE(13, 8); png.write("IHDR", 12, "ascii"); png.writeUInt32BE(1000, 16); png.writeUInt32BE(1000, 20);
  for (const name of ["00 Start", "01 Other"]) fs.writeFileSync(path.join(content, "Lairs", "images", name + " map.png"), png);
  fs.writeFileSync(path.join(content, "Artwork", "plan.png"), png);
  fs.writeFileSync(path.join(content, "content", "room-materials.json"), JSON.stringify({ version: 1, rooms: {}, itemCards: { "Village Map": { text: "Roads of the village.", art: "Artwork/plan.png" } } }));
  // squares of 50 px: hero A starts on column 5, row 11
  fs.writeFileSync(path.join(content, "content", "map-things.json"), JSON.stringify({ version: 1,
    maps: { "00 Start": [{ item: "Village Map", col: 6, row: 11 }, { item: "Secret Key", col: 4, row: 11, hidden: true }] },
    npcs: { Butler: { about: "The butler of the house.", languages: ["Elvish"] },
      "Old Panel": { about: "Two old panels.", choices: [{ key: "work", label: "Work it", tell: "It turns." }] } } }));
  const f = await serve(t, { root, data, content });
  f.watcher = await f.screen("dm", "Test DM");
  f.token = name => f.watcher.state().tokens.find(k => k.name === name);
  await f.dm({ type: "grid", url: HALL, cols: 20 });
  await f.dm({ type: "sheet", owner: "Player One", sheet: sheet("hero-00a", "Hero A", { skills: { Persuasion: 1 }, features: "Languages: Common, Elvish", abil: { cha: 14 } }) });
  await f.dm({ type: "sheet", owner: "Player Two", sheet: sheet("hero-00b", "Hero B") });
  await f.sync(f.watcher);
  await f.dm({ type: "move", id: f.token("Hero A").id, x: 0.225, y: 0.525 });
  await f.dm({ type: "move", id: f.token("Hero B").id, x: 0.775, y: 0.525 });
  await f.dm({ type: "add", kind: "npc", name: "Butler", map: HALL, x: 0.175, y: 0.525 });
  f.one = await f.screen("player", "Player One", "hero-00a");
  f.two = await f.screen("player", "Player Two", "hero-00b");
  await f.sync(f.one, f.two, f.watcher);
  f.ask = async (a, who = "Player One", c = f.one) => { const [status, text] = await f.action({ connection: c.id, ...a }, who, "player"); return status === 200 ? JSON.parse(text) : { status, text }; };
  f.markers = c => c.state().playerThings?.markers || [];
  return f;
}
// "said" turns a JSON answer into its message where there is one, so read the raw reply
const reply = async (f, a, who = "Player One", c = f.one) => {
  const { actionHeaders, fetchTimed } = require("./server-test-kit");
  const r = await fetchTimed(f.base + "/api/action", { method: "POST", headers: await actionHeaders(f.base, "player", who), body: JSON.stringify({ who, role: "player", connection: c.id, ...a }) });
  return r.status === 200 ? r.json() : {};
};

test("a player reads and takes only what their hero stands next to; the DM keeps control", async t => {
  const f = await game(t);
  const near = f.markers(f.one), far = f.markers(f.two);
  assert.equal(near.length, 1, "the hidden key is not told");
  assert.equal(near[0].name, "Village Map");
  assert.ok(near[0].tokenId);
  assert.equal(far[0].name, "Village Map", "its name is read from across the room, so nobody walks past it");
  assert.equal(far[0].tokenId, undefined);
  assert.doesNotMatch(f.one.raw, /Secret Key|The butler|Roads of the village/);
  const at = { map: HALL, handle: near[0].handle, tokenId: near[0].tokenId };
  // another player, with the handle and the other's token, gets nothing
  const stolen = await reply(f, { type: "thingLook", ...at }, "Player Two", f.two);
  assert.equal(stolen.thing, undefined);
  assert.equal((await reply(f, { type: "thingTake", ...at }, "Player Two", f.two)).thing, undefined);
  const seen = (await reply(f, { type: "thingLook", ...at })).thing;
  assert.equal(seen.text, "Roads of the village.");
  const picture = await fetch(f.base + seen.pictures[0]);
  assert.equal(picture.status, 200);
  assert.match((await reply(f, { type: "thingTake", ...at })).message, /yours\. It is in your Items\./); // named as the player's panel names it
  await f.sync(f.one, f.two, f.watcher);
  assert.deepEqual(f.markers(f.one), []);
  assert.deepEqual(f.markers(f.two), []);
  const carries = () => PartyLedger.gear(f.one.state().sheets.find(s => s.id === "hero-00a")).map(g => g.name);
  assert.deepEqual(carries(), ["Village Map"]);
  assert.equal(f.one.state().itemCards["village map"].text, "Roads of the village.");
  // the other player is shown its card, and is not given the item
  assert.deepEqual(f.two.state().granted.map(g => [g.name, g.kind, g.peek]), [["Village Map", "card", true]]);
  assert.equal(f.two.state().itemCards, undefined);
  const line = [...f.watcher.messages].filter(m => m.type === "chat").map(m => m.entry).find(e => /Hero A takes Village Map/.test(e.text));
  assert.ok(line && !line.secret, "what a hero takes is told to everybody");
  assert.equal((await fetch(f.base + seen.pictures[0])).status, 404, "the looking address ends once it is taken");
  // the DM takes it back: it lies there again and the hero no longer has it
  const taken = f.watcher.state().things.find(x => x.name === "Village Map");
  assert.equal(taken.holder, "hero-00a");
  await f.dm({ type: "thingUpdate", id: taken.id, op: "back" });
  await f.sync(f.one, f.watcher);
  assert.equal(f.markers(f.one).length, 1);
  assert.deepEqual(carries(), []);
  assert.equal(f.watcher.state().party?.items?.length || 0, 0);
  // hidden by the DM: no marker, and the old handle does nothing
  await f.dm({ type: "thingUpdate", id: taken.id, op: "hide" });
  await f.sync(f.one);
  assert.deepEqual(f.markers(f.one), []);
  assert.equal((await reply(f, { type: "thingLook", ...at })).thing, undefined);
  // a player cannot do the DM's part
  assert.equal((await f.action({ type: "thingAdd", map: HALL, x: 0.2, y: 0.5, kind: "item", ref: "Gold" }, "Player One", "player"))[0], 403);
  await f.dm({ type: "thingAdd", map: HALL, x: 0.275, y: 0.525, kind: "item", ref: "Lantern Oil" });
  await f.sync(f.one, f.watcher);
  assert.equal(f.markers(f.one)[0].name, "Lantern Oil");
  const added = f.watcher.state().things.find(x => x.name === "Lantern Oil");
  await f.dm({ type: "thingUpdate", id: added.id, op: "remove" });
  await f.sync(f.one);
  assert.deepEqual(f.markers(f.one), []);
});

test("a hero made with the builder can take a thing from the map", async t => {
  const f = await game(t);
  const built = sheet("hero-00a", "Hero A", { cls: "fighter", level: 1, build: { version: 1, ruleset: "5e-2014", race: { id: "human", choices: { language: ["Elvish"] } }, backgroundId: "acolyte",
    background: { languages: ["Giant", "Dwarvish"] }, baseAbilities: { str: 16, dex: 14, con: 14, int: 10, wis: 10, cha: 10 }, advancement: [{ classId: "fighter", level: 1 }], equipment: ["longsword"] } });
  await f.dm({ type: "sheet", owner: "Player One", sheet: built });
  await f.sync(f.one, f.watcher);
  assert.ok(f.watcher.state().sheets.find(s => s.id === "hero-00a").build, "the sheet is a built one");
  const near = f.markers(f.one)[0];
  assert.match((await reply(f, { type: "thingTake", map: HALL, handle: near.handle, tokenId: near.tokenId })).message || "", /yours/);
});

test("an NPC card gives player-safe words and what this hero can try; the table is told", async t => {
  const f = await game(t), butler = f.token("Butler").id;
  const card = (await reply(f, { type: "npcCard", npcId: butler })).npc;
  assert.equal(card.about, "The butler of the house.");
  assert.equal(card.near, true);
  assert.deepEqual(card.options.map(o => o.label), ["Talk", "Ask nicely for help", "Speak Elvish"]);
  const other = (await reply(f, { type: "npcCard", npcId: butler }, "Player Two", f.two)).npc;
  assert.equal(other.near, false);
  assert.deepEqual(other.options, []);
  assert.equal((await reply(f, { type: "npcDo", npcId: butler, key: "talk" }, "Player Two", f.two)).message, "You cannot do that from here.");
  await reply(f, { type: "npcDo", npcId: butler, key: "talk", say: "Good evening" });
  await reply(f, { type: "npcDo", npcId: butler, key: "skill:Persuasion" });
  await f.sync(f.one, f.two, f.watcher);
  const lines = c => c.messages.filter(m => m.type === "chat").map(m => m.entry);
  assert.ok(lines(f.watcher).some(e => e.text === '💬 Hero A wants to talk to Butler. "Good evening"'));
  const roll = lines(f.watcher).find(e => e.roll);
  assert.equal(roll.label, "Hero A: Persuasion with Butler");
  assert.equal(roll.roll.total - roll.roll.dice[0], 4, "Charisma 14 and proficiency at level 3");
  assert.match(f.two.raw, /wants to talk/, "everybody sees who speaks to whom");
});

test("a panel offers its own choices only and cannot be attacked", async t => {
  const f = await game(t);
  await f.dm({ type: "add", kind: "npc", name: "Old Panel", map: HALL, x: 0.225, y: 0.475 });
  await f.sync(f.one, f.watcher);
  const panel = f.token("Old Panel").id;
  const card = (await reply(f, { type: "npcCard", npcId: panel })).npc;
  assert.deepEqual(card.options.map(o => o.label), ["Work it"]);
  assert.equal(card.attack, undefined);
  assert.equal((await reply(f, { type: "npcDo", npcId: panel, key: "attack", confirm: true })).message, "You cannot do that from here.");
});

test("show opens a thing on the chosen screens without giving it; a given picture that is an item's card is listed once", async t => {
  const f = await game(t);
  await f.dm({ type: "grant", kind: "item", ref: "Village Map", to: ["hero-00a"], show: true });
  await f.sync(f.one, f.two, f.watcher);
  const shown = f.one.state().granted;
  assert.deepEqual(shown.map(g => [g.name, g.peek, g.words]), [["Village Map", true, "Roads of the village."]]);
  assert.equal(shown[0].files.pictures.length, 1);
  assert.equal(f.two.state().granted, undefined);
  assert.ok(!(f.watcher.state().sheets.find(s => s.id === "hero-00a").inventoryItems || []).length, "nobody was given it");
  await f.dm({ type: "grant", kind: "picture", ref: "/content/Artwork/plan.png", to: "all" });
  await f.sync(f.one, f.two);
  assert.ok(f.two.state().granted.some(g => g.name === "Village Map" && g.kind === "picture" && !g.peek), "named as the item, never by its file");
  await f.dm({ type: "grant", kind: "item", ref: "Village Map", to: ["hero-00a"] });
  await f.sync(f.one, f.two);
  assert.ok(!f.one.state().granted.some(g => g.kind === "picture"), "the carrier has the item alone");
  assert.ok(f.two.state().granted.some(g => g.kind === "picture"));
});
