// Run from repository root: node --test app/tests/winter-finale-no-dm.test.js
// Winter Wonderland with no DM, from the five relics to the last page: the hidden stair opens in the Sanctum, the walk back
// from the throne, the Rite on Eldrivar's card, the fight and the ending, all through what four players' screens can send.
// A DM sets the scene (who holds what) and leaves. Skipped while the pack has no "ending".
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { serve, until, DM } = require("./darkness-kit");
const { actionHeaders, fetchTimed, forgetDM } = require("./server-test-kit");
const { dmOnce, savedNow } = require("./no-dm-kit");

const pack = path.join(__dirname, "..", "..", "campaigns", "winter-wonderland");
const setup = name => JSON.parse(fs.readFileSync(path.join(pack, "content", "map-configs", name.toLowerCase().replace(/[^a-z0-9]+/g, "-") + ".json"), "utf8"));
const things = () => JSON.parse(fs.readFileSync(path.join(pack, "content", "map-things.json"), "utf8"));
const skip = !(fs.existsSync(path.join(pack, "content", "map-things.json")) && things().ending) && "the pack has no ending yet";

const FAST = { AUTO_STEP_MS: "100", AUTO_GONE_MS: "300", AUTO_ANSWER_MS: "600", AUTO_TURN_MS: "20000", AUTO_WIPE_MS: "300" };
const RELICS = ["Star of Hope", "Bell of Joy", "Lantern of Warmth", "Gift of Generosity", "Heart of Love"];
const ASHES = "Ashes of the First Winter", CLAUS = "The Forsaken Claus", WITCH = "The Mother of Winter";
const IDS = ["hero-a", "hero-b", "hero-c", "hero-d"];
const nameOf = url => decodeURI(url).replace(/^.*\/|\s+map\.\w+$/g, "");
const hero = (id, i, extra) => ({ id, name: "Test Hero " + "ABCD"[i], cls: "Fighter", level: 1, hp: 300, hpMax: 300, ac: 25, speed: 30,
  abil: { str: 16, dex: 14, con: 14, int: 10, wis: 12, cha: 10 }, attacks: [{ name: "Longsword", hit: 20, dmg: "1d4+20 slashing" }], ...extra });

// A game on the shipped pack: a DM gives the four heroes what they hold, then goes home; four players stay.
async function table(t, { items = RELICS, sheets = {}, env = {} } = {}) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "vtt-finale-")), data = path.join(root, "data");
  fs.mkdirSync(data);
  const f = await serve(t, { root, data, content: pack, env: { ...FAST, ...env }, lifeMs: 600000 }); // a long story: a server may live longer on a busy machine
  f.file = path.join(data, "state.json");
  const dm = await f.screen("dm", "Test DM");
  const maps = dm.hello.catalog.maps;
  f.url = name => maps.find(m => m.name === name).url;
  f.cols = name => maps.find(m => m.name === name).cols;
  for (const [i, id] of IDS.entries()) await f.dm({ type: "sheet", owner: "Player " + (i + 1), sheet: hero(id, i, sheets) });
  f.give = async (name, i) => {
    await f.dm({ type: "partyLoot", op: "add", name, qty: 1 });
    await f.sync(dmScreen);
    const item = dmScreen.state().party.items.find(x => x.name === name);
    await f.dm({ type: "partyTake", id: item.id, sheetId: IDS[i % 4] });
  };
  let dmScreen = dm;
  for (const [i, name] of items.entries()) await f.give(name, i);
  // what a game started from the library has on the Sanctum: Eldrivar, and Claus waiting unseen in a corner
  await f.sync(dm);
  const hub = dm.state().map;
  await f.dm({ type: "add", map: hub, url: "", name: "Eldrivar", kind: "npc", x: 0.482143, y: 0.375 });
  await f.dm({ type: "add", map: hub, url: "", name: CLAUS, kind: "villain", x: 0.964286, y: 0.035714, size: 2, hidden: true, hpMax: 79 });
  await f.sync(dm);
  // the DM goes: the server is stopped with what it saved, and only players come back
  f.leave = async change => {
    await f.sync(dmScreen);
    await savedNow(f.base, f.file); // on disk before the server is ended: a busy machine writes it later
    await f.stop();
    if (change) { const saved = JSON.parse(fs.readFileSync(f.file, "utf8")); change(saved); fs.writeFileSync(f.file, JSON.stringify(saved)); }
    forgetDM(f.base);
    await f.start();
    f.players = [];
    for (const [i, id] of IDS.entries()) f.players.push(await f.screen("player", "Player " + (i + 1), id));
  };
  f.comeBack = async () => { dmScreen = await f.screen("dm", "Test DM"); return dmScreen; };
  f.send = async (i, a) => {
    const c = f.players[i];
    const r = await fetchTimed(f.base + "/api/action", { method: "POST", headers: await actionHeaders(f.base, "player", c.name), body: JSON.stringify({ who: c.name, role: "player", connection: c.id, ...a }) });
    return r.status === 200 ? r.json() : { status: r.status };
  };
  f.state = (i = 0) => f.players[i].state();
  f.sheet = i => f.state(i).sheets.find(s => s.id === IDS[i]);
  f.token = (i, seen = i) => f.state(seen).tokens.find(k => k.sheetId === IDS[i]);
  f.named = name => f.state().tokens.find(k => k.name === name);
  f.chat = () => [...f.players[0].hello.state.chat, ...f.players[0].messages.filter(m => m.type === "chat").map(m => m.entry)].map(e => e.text || e.label || "");
  f.now = words => until("the players are told: " + words, () => String(f.state().storyNow || "").includes(words)).catch(e => { throw Error(e.message + " | now: " + f.state().storyNow + " | " + JSON.stringify(f.chat().slice(-6)) + f.output.slice(-600)); });
  const left = []; f.left = left; // what a hero walking out was told still lay there
  f.walk = async (i, x, y) => f.send(i, { type: "move", id: f.token(i).id, x, y });
  // square by square round the walls of the map, as a player would walk it there (a shut door still refuses the step)
  f.path = async (i, x, y) => {
    const url = f.token(i).map, room = maps.find(m => m.url === url), cols = room.cols, rows = Math.round(cols * room.height / room.width);
    const walls = setup(nameOf(url)).vision.walls;
    const side = (a, b, c) => Math.sign((b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x));
    const free = (a, b) => !walls.some(w => side(a, b, w.a) * side(a, b, w.b) <= 0 && side(w.a, w.b, a) * side(w.a, w.b, b) <= 0);
    const centre = (c, r) => ({ x: (c + 0.5) / cols, y: (r + 0.5) / rows }), cell = p => [Math.min(cols - 1, Math.floor(p.x * cols)), Math.min(rows - 1, Math.floor(p.y * rows))];
    const from = cell(f.token(i)), goal = cell({ x, y }), seen = new Map([[from.join(), null]]), queue = [from];
    while (queue.length && !seen.has(goal.join())) {
      const [c, r] = queue.shift();
      for (const [nc, nr] of [[c + 1, r], [c - 1, r], [c, r + 1], [c, r - 1]]) if (nc >= 0 && nr >= 0 && nc < cols && nr < rows && !seen.has(nc + "," + nr) && free(centre(c, r), centre(nc, nr))) { seen.set(nc + "," + nr, [c, r]); queue.push([nc, nr]); }
    }
    assert.ok(seen.has(goal.join()), "there is a way on " + nameOf(url));
    const steps = []; for (let at = goal; seen.get(at.join()); at = seen.get(at.join())) steps.unshift(at);
    for (const [c, r] of steps) {
      if (f.token(i).map !== url) return;
      const p = centre(c, r); let out = await f.walk(i, p.x, p.y);
      if (out.left) { left.push(out.left.name); out = await f.walk(i, p.x, p.y); } // told once of what still lies here; the second step goes
      assert.doesNotMatch(String(out.message || ""), /wall|door is/i, nameOf(url) + " " + [c, r]);
      if (leaving(i) || out.message === "Who's with you? Waiting for an answer." || /how do you want to leave\?$/.test(String(out.message || "")) || out.went) return;
      // (a square someone else stands on is not shared: the walker ends beside them)
      const there = k => Math.abs(k.x - p.x) < 0.02 && Math.abs(k.y - p.y) < 0.02;
      await until("the step is made", () => f.token(i).map !== url || there(f.token(i)) || f.state(i).tokens.some(k => k.id !== f.token(i).id && k.map === url && there(k)), 5000);
    }
  };
  // (a "Rest now?" after a fight is in the same place as the questions of a way out, and is not one of them)
  const leaving = i => { const x = (f.state(i).fightAsk || {}).exit; return x && !x.options.some(o => o.key === "rest") ? x : null; };
  // one hero walks into an exit, the others say they come along
  f.go = async (x, y, to) => {
    await f.path(0, x, y);
    // the one leaving chooses first: ask the others along
    const how = await until("the leaver is asked how, or has gone", () => { const x = leaving(0); return (x && x.options.some(o => o.key === "ask") && x) || nameOf(f.token(0).map) === to; });
    if (how !== true) await f.send(0, { type: "exitAnswer", id: how.id, key: "ask" });
    for (let i = 1; i < 4; i++) {
      const ask = await until("hero " + i + " is asked to come", () => leaving(i) || nameOf(f.token(0).map) === to).catch(e => { throw Error(e.message + " " + JSON.stringify([IDS.map((_, n) => [f.token(n) && nameOf(f.token(n).map), f.token(n)?.x, f.token(n)?.y, f.state(n).fightAsk]), f.chat().slice(-6), Object.keys(f.state().init)])); });
      if (ask !== true) await f.send(i, { type: "exitAnswer", id: ask.id, key: "join" });
    }
    await until("everybody is in " + to, () => IDS.every((_, i) => f.token(i) && nameOf(f.token(i).map) === to)).catch(e => { throw Error(e.message + " " + JSON.stringify(IDS.map((_, i) => [nameOf(f.token(i).map), f.token(i).x, f.token(i).y])) + JSON.stringify(f.chat().slice(-6))); });
  };
  // Eldrivar's card, standing beside him
  f.eldrivar = async (i = 0) => {
    const npc = await until("Eldrivar is in sight", () => f.named("Eldrivar"), 5000).catch(e => { throw Error(e.message + JSON.stringify([f.state().tokens.map(k => [k.name, nameOf(k.map), k.hidden]), f.state().storyNow])); });
    await f.walk(i, npc.x, npc.y + 1 / 28);
    const out = await f.send(i, { type: "npcCard", npcId: npc.id });
    assert.ok(out.npc, JSON.stringify(out));
    return out.npc;
  };
  f.choose = async (label, i = 0) => {
    const npc = await f.eldrivar(i);
    const option = npc.options.find(o => o.label.startsWith(label));
    assert.ok(option, label + " is offered: " + JSON.stringify(npc.options.map(o => o.label)));
    const reply = await f.send(i, { type: "npcDo", npcId: npc.id, key: option.key });
    // (the campaign warns once before the Rite: the hero who chose it is asked, and goes on)
    if (!/^A hard fight comes next\./.test(reply.message || "")) return reply;
    const ask = await until("asked before the hard fight", () => { const x = (f.state(i).fightAsk || {}).exit; return x && x.options.some(o => o.key === "go") && x; });
    assert.deepEqual(ask.options.map(o => o.label), ["Go on", "Rest first", "Not yet"]);
    return f.send(i, { type: "exitAnswer", id: ask.id, key: "go" });
  };
  return f;
}

// every hero rolls initiative and, on their turn, stands by the foe and hits it, until what it brings has happened
async function fight(f, map, name, done) {
  for (let i = 0; i < 4; i++) await f.send(i, { type: "initMine", sheetId: IDS[i] });
  const url = f.url(map), cols = f.cols(map), start = Date.now();
  while (!done()) {
    assert.ok(Date.now() - start < 90000, "the fight ends: " + JSON.stringify([f.named(name), f.chat().slice(-10)]));
    const it = f.state().init[url], o = it && !it.waiting && it.order[it.turn];
    const i = o ? IDS.findIndex((_, n) => f.token(n) && f.token(n).id === o.tokenId) : -1;
    const foe = f.named(name);
    if (i >= 0 && foe && f.sheet(i).hp > 0) {
      // the squares along the near side of it
      const size = foe.size || 1, col = Math.floor(foe.x * cols - size / 2 + 0.01) - 1 + i, row = Math.floor(foe.y * cols + size / 2 - 0.01) + 1;
      await f.walk(i, (col + 0.5) / cols, (row + 0.5) / cols);
      await f.send(i, { type: "fightDo", targetId: foe.id, key: "atk:0" });
      await f.send(i, { type: "initDone", map: url, sheetId: IDS[i] });
    }
    await new Promise(r => setTimeout(r, 120));
  }
}

test("with no DM the hidden stair opens, the walk back works, and the Rite, the fight and the ending play through", { skip }, async t => {
  const f = await table(t);
  await f.leave();
  const SANCTUM = "00 Sanctum of the First Star";
  // five relics in the Sanctum: the resonance is told and the stair opens
  await f.now("A hidden stair opened");
  assert.ok(f.chat().some(x => /all five relics/i.test(x)), "the first step was told");
  await until("a note marks the stair", () => (f.state().pins[f.url(SANCTUM)] || []).some(p => p.title === "The hidden stair"));
  // no monster in the Sanctum before the Rite
  assert.ok(!f.state().tokens.some(k => k.name === CLAUS));
  await f.go(3 / 28, 14 / 28, "15 Underground Passage");

  // the throne room (the way there is the districts' own tests): the Mother of Winter stands as a new game places her
  const dm = await f.comeBack();
  for (let i = 0; i < 4; i++) await f.dm({ type: "room", id: IDS[i], url: f.url("18 Throne of the First Winter") });
  await f.sync(dm);
  for (const k of dm.state().tokens.filter(k => ["monster", "villain"].includes(k.kind) && /^1[5-8] /.test(nameOf(k.map)))) await f.dm({ type: "remove", id: k.id });
  const throne = f.url("18 Throne of the First Winter"), cols = f.cols("18 Throne of the First Winter");
  await f.dm({ type: "add", map: throne, url: "", name: WITCH, kind: "villain", x: 13.5 / cols, y: 3.5 / cols, hpMax: 73 });
  await f.sync(dm);
  for (let i = 0; i < 4; i++) await f.dm({ type: "move", id: dm.state().tokens.find(k => k.sheetId === IDS[i]).id, x: (12.5 + i) / cols, y: 4.5 / cols });
  await f.leave(saved => {
    saved.rolledRooms = dm.hello.catalog.maps.map(m => m.url);
    saved.npcHeard = [...(saved.npcHeard || []), "ward-gates", "ward-vault", "ward-spirit", "ward-air", "ward-fire", "ward-earth", "ward-water"];
  });
  await f.walk(0, 12.5 / cols, 4.5 / cols); // the game looks round at the first thing a player does
  await until("the Mother of Winter attacks", () => f.state().init[throne]);
  await fight(f, "18 Throne of the First Winter", WITCH, () => /pick them up|^Take the Ashes of the First Winter\./.test(String(f.state().storyNow))); // (in the Throne room the line is the room's own step)
  // her ashes lie where she fell: a player picks them up
  // (first whoever she called to help her falls as well, by a DM's hand that comes and goes: those fights are other tests';
  // the game looks round at the next thing a player does. All of them, as the server has them: one out of the players' sight
  // would keep the fight on, and the ashes are laid out only when it is over)
  for (const k of (await savedNow(f.base, f.file)).tokens.filter(k => k.map === throne && k.kind === "monster")) await dmOnce(f.base, { type: "update", id: k.id, hp: 0 });
  await f.walk(0, f.token(0).x, f.token(0).y);
  const where = await until("the ashes are there", () => ((f.state(1).playerThings || {}).markers || [])[0]).catch(async e => {
    const now = await savedNow(f.base, f.file); // how the server has the room: the next one to read this need not guess
    throw Error(e.message + " " + JSON.stringify({ tokens: now.tokens.filter(k => k.map === throne).map(k => [k.name, k.kind, k.hp, k.hidden ? "hidden" : "seen", k.x, k.y]), init: now.init[throne], owed: now.winOwed, things: now.things, storyNow: f.state().storyNow, playerThings: IDS.map((_, i) => f.state(i).playerThings), chat: now.chat.slice(-25).map(c => c.text || c.label) }));
  });
  await f.path(1, where.x, where.y);
  const marker = await until("the ashes are in reach", () => ((f.state(1).playerThings || {}).markers || []).find(m => m.tokenId));
  assert.match((await f.send(1, { type: "thingTake", map: throne, handle: marker.handle, tokenId: marker.tokenId })).message, /Ashes of the First Winter is yours/);
  await f.now("Take them to Eldrivar");
  // the throne room, the palace, the passage and the west stair: by the players' own feet
  await f.go(0.5, 0.98, "17 Crown of Eternal Frost - Interior");
  await f.go(0.5, 0.98, "16 Crown of Eternal Frost - Entrance");
  await f.go(0.5, 0.93, "15 Underground Passage");
  await f.go(0.02, 0.23, SANCTUM);
  await f.now("Begin the Rite");

  // the Rite waits for everybody, then for a player's choice
  assert.ok(!f.named(CLAUS), "nothing starts until a player says so");
  const card = await f.eldrivar(0);
  assert.equal(card.options[0].label, "Begin the Rite: bring Nicholas home");
  assert.match((await f.send(0, { type: "npcDo", npcId: card.id, key: "story:ending-next" })).message, /Begin the Rite/);
  await f.choose("Begin the Rite");
  await until("Claus steps out", () => f.named(CLAUS));
  await until("a fight starts", () => f.state().init[f.url(SANCTUM)]);
  assert.ok(f.chat().some(x => /golden light turns red/i.test(x)));
  await fight(f, SANCTUM, CLAUS, () => String(f.state().storyNow).includes("Set Nicholas free"));
  assert.equal(f.state().tokens.filter(k => k.map === f.url(SANCTUM) && ["monster"].includes(k.kind)).length, 0, "no random monster came to the Sanctum");

  await f.choose("Set Nicholas free");
  await f.now("Free the village");
  await until("Nicholas stands there", () => f.named("Nicholas") && !f.named(CLAUS));
  await f.choose("Free the village");
  await f.now("The End!");
  assert.match((await f.choose("What do we do now?")).message, /The End!/);
  assert.doesNotMatch(f.output, /story door|the ending's note|playing by itself/);
});

test("with no DM a party beaten by Claus wakes, and may begin the Rite again", { skip }, async t => {
  const f = await table(t, { items: [...RELICS, ASHES], sheets: { hp: 1, hpMax: 1, ac: 1 }, env: { AUTO_TURN_MS: "500" } });
  await f.leave();
  await f.now("Begin the Rite");
  await f.choose("Begin the Rite");
  await until("a fight starts", () => f.state().init[f.url("00 Sanctum of the First Star")]);
  for (let i = 0; i < 4; i++) await f.send(i, { type: "initMine", sheetId: IDS[i] });
  // nobody fights back: every hero falls, help comes, and he is gone from sight until they choose again
  await until("the Rite is offered again", () => String(f.state().storyNow).includes("try again"), 90000).catch(e => { throw Error(e.message + JSON.stringify([f.state().storyNow, f.chat().slice(-12), IDS.map((_, i) => f.sheet(i).hp)])); });
  assert.ok(!f.named(CLAUS));
  await f.choose("Begin the Rite");
  await until("Claus is back", () => f.named(CLAUS));
});

test("a table with a DM keeps the story in the DM's hands", { skip }, async t => {
  const f = await table(t, { items: [...RELICS, ASHES] });
  const dm = await f.comeBack();
  const player = await f.screen("player", "Player 1", IDS[0]);
  await f.dm({ type: "chat", text: "still here" });
  await new Promise(r => setTimeout(r, 1200));
  await f.sync(dm, player);
  assert.ok(!String(player.state().storyNow || "").includes("relics"));
  assert.ok(!((player.state().pins || {})[f.url("00 Sanctum of the First Star")] || []).some(p => p.title === "The hidden stair"));
  // the passage is not there to walk into
  const token = () => player.state().tokens.find(k => k.sheetId === IDS[0]);
  const headers = await actionHeaders(f.base, "player", "Player 1");
  await fetchTimed(f.base + "/api/action", { method: "POST", headers, body: JSON.stringify({ who: "Player 1", role: "player", connection: player.id, type: "move", id: token().id, x: 3 / 28, y: 14 / 28 }) });
  await f.sync(dm, player);
  assert.equal(nameOf(token().map), "00 Sanctum of the First Star");
  assert.ok(Math.abs(token().x - 3 / 28) < 0.03, "the move itself is made");
  assert.equal(dm.state().tokens.find(k => k.name === CLAUS).hidden, true);
});
