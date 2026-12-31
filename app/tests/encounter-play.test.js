// Run from repository root: node --test app/tests/encounter-play.test.js
// Playing an encounter with one press: the rules (engine/encounter-play.js), the player's card, the monster's turn, and
// fights that start and end by themselves, on a server of its own.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const Play = require("../engine/encounter-play");
const Encounters = require("../engine/encounters");
const Fight = require("../client/fight");
const Interact = require("../client/interact");
const { HALL, fixture, sheet, seg, envelope } = require("./darkness-kit");
const { actionHeaders, fetchTimed } = require("./server-test-kit");

const GRID = { width: 1000, height: 1000, squaresAcross: 20 };
const at = (x, y, size = 1) => ({ x, y, size });

test("reach and distance are counted in squares", () => {
  assert.equal(Play.feet(at(0.225, 0.525), at(0.275, 0.525), GRID), 5);
  assert.equal(Play.feet(at(0.225, 0.525), at(0.275, 0.575), GRID), 5, "a diagonal neighbour is next to it");
  assert.equal(Play.feet(at(0.225, 0.525), at(0.425, 0.525), GRID), 20);
  assert.equal(Play.feet(at(0.225, 0.525), at(0.3, 0.525, 2), GRID), 5, "a large creature is reached at its edge");
  assert.deepEqual(Play.reachOf("Rapier"), { melee: 5, range: null, finesse: true });
  assert.equal(Play.reachOf("Shortbow").melee, 0);
  assert.deepEqual(Play.reachOf("Dagger").range, [20, 60]);
  assert.deepEqual(Play.reachOf("Halberd", { kind: "weapon", properties: ["reach"], range: "10" }), { melee: 10, range: null, finesse: false });
  assert.equal(Play.spellReach("120 feet"), 120);
  assert.equal(Play.spellReach("Touch"), 5);
});

test("a walk goes round what stands in the way and no further than the movement", () => {
  const goal = { x: 0.525, y: 0.525, size: 1 }, done = s => Play.feet({ ...s, size: 1 }, goal, GRID) <= 5;
  const open = Play.walk({ from: at(0.225, 0.525), grid: GRID, squares: 6, near: goal, done, free: () => true, blocked: () => false });
  assert.equal(open.found, true);
  assert.equal(open.path.length, 5);
  const short = Play.walk({ from: at(0.225, 0.525), grid: GRID, squares: 2, near: goal, done, free: () => true, blocked: () => false });
  assert.equal(short.found, false);
  assert.equal(short.path.length, 2, "as close as two squares get");
  const walled = Play.walk({ from: at(0.225, 0.525), grid: GRID, squares: 6, near: goal, done, free: () => true, blocked: (a, b) => a.x < 0.35 !== b.x < 0.35 });
  assert.equal(walled.found, false);
});

test("a creature standing between two squares steps onto one and gets to its hero", () => {
  const hero = { x: 0.525, y: 0.525, size: 1 }, done = s => Play.feet({ ...s, size: 1 }, hero, GRID) <= 5;
  const free = s => Math.max(Math.abs(s.x - hero.x), Math.abs(s.y - hero.y)) * 20 >= 0.75; // not on top of the hero
  for (const from of [at(0.6, 0.45), at(0.25, 0.3), at(0.61, 0.6)]) {
    const way = Play.walk({ from, grid: GRID, squares: 6, near: hero, done, free, blocked: () => false }), end = way.path.at(-1);
    assert.equal(way.found, true, JSON.stringify(from));
    assert.ok(done(end)); assert.ok(Math.abs(((end.x * 20) % 1) - 0.5) < 1e-6 && Math.abs(((end.y * 20) % 1) - 0.5) < 1e-6, "in the middle of a square");
    let was = from; for (const s of way.path) { assert.ok(Math.max(Math.abs(s.x - was.x), Math.abs(s.y - was.y)) * 20 < 1.02, "one square at a time"); was = s; }
  }
  // a Large one stands with its middle on a corner: in line already
  const large = Play.walk({ from: { ...at(0.3, 0.55), size: 2 }, grid: GRID, squares: 6, near: hero, done: s => Play.feet({ ...s, size: 2 }, hero, GRID) <= 5, free: () => true, blocked: () => false });
  assert.equal(large.found, true); assert.ok(Math.abs(large.path.at(-1).x * 20 - Math.round(large.path.at(-1).x * 20)) < 1e-6);
});

test("the attacks a Multiattack names", () => {
  const list = ["Bite", "Claws", "Tail"].map(name => ({ name })), names = (text, n) => { const p = Play.planOf(text, list, n); return p && p.map(a => a.name); };
  assert.deepEqual(names("The beast makes three attacks: one with its bite and two with its claws.", 3), ["Bite", "Claws", "Claws"]);
  assert.deepEqual(names("It makes three attacks: one with its bite and two with its claws. It can make one tail attack in place of its two claw attacks.", 3), ["Bite", "Claws", "Claws"]);
  assert.equal(names("The beast makes two melee attacks.", 2), null, "no attack is named");
  assert.equal(names("The beast makes one bite attack.", 2), null, "another number than it makes");
  assert.equal(names("", 2), null);
});

test("defenses, health words and the sneak dice", () => {
  assert.deepEqual(Play.harm(9, "fire", { resistances: ["fire"] }), { amount: 4, word: "resists" });
  assert.deepEqual(Play.harm(9, "fire", { vulnerabilities: ["Fire"] }), { amount: 18, word: "weak" });
  assert.deepEqual(Play.harm(9, "poison", { damageImmunities: ["poison, cold"] }), { amount: 0, word: "immune" });
  assert.deepEqual(Play.harm(9, "slashing", { resistances: ["slashing from nonmagical weapons"] }), { amount: 9, word: "" });
  assert.equal(Play.healthWord(3, 10), "badly hurt");
  assert.equal(Play.sneakDice(3), "2d6");
});

test("a party's first road always has a patrol in plain sight", () => {
  const table = { dice: { encounter: 20, count: 4, behaviour: 6 }, outcomes: [{ from: 1, to: 20, kind: "none" }], counts: [{ from: 1, to: 20, by: [2], cap: 4 }],
    behaviours: [{ text: "Preparing an ambush", group: "ambush" }], maps: { road: { grid: [20, 20], guarding: [[5, 5]], moving: [[8, 8]], ambush: [[2, 2]] } } };
  assert.equal(Encounters.generate(table, "road", { level: 1, heroes: 2 }, () => 1).count, 2, "one each at the least");
  const sure = Encounters.generate(table, "road", { level: 1, heroes: 2, sure: true }, () => 1);
  assert.equal(sure.kind, "patrol");
  assert.equal(sure.group, "moving");
  assert.equal(sure.count, 2);
});

test("the card shows a few big choices first, and the NPC card too", () => {
  const choices = [...Array(6)].map((_, i) => ({ key: "atk:" + i, group: "attack", label: "A" + i, off: i === 0 ? "Too far." : undefined })).concat({ key: "trick:dodge", group: "trick", label: "Dodge" });
  const { big, rest } = Fight.split(choices);
  assert.deepEqual(big.map(c => c.key), ["atk:1", "atk:2", "atk:3", "atk:4"]);
  assert.equal(rest.length, 3);
  const html = Fight.cardHtml({ name: "<Elf>", health: "a bit hurt", kind: "monster", picture: "", choices, canEnd: true }, "", false);
  assert.match(html, /&lt;Elf&gt;/);
  assert.match(html, /End my turn/);
  const few = Interact.fewFirst(["story:hello", "talk", "skill:Persuasion", "skill:Deception", "skill:Insight", "spell:Friends"].map(key => ({ key })));
  assert.deepEqual(few.first.map(o => o.key), ["story:hello", "talk", "skill:Insight"]);
  assert.equal(few.more.length, 3);
});

test("the DM's screen follows the heroes and a new fight", () => {
  assert.equal(Fight.whereTo({ a: "/x" }, { a: "/y" }, [], {}, "/x"), "/y");
  assert.equal(Fight.whereTo({ a: "/x", b: "/x" }, { a: "/y", b: "/x" }, [], {}, "/x"), "", "somebody stayed behind");
  assert.equal(Fight.whereTo({ a: "/x" }, { a: "/x" }, [], { "/z": { auto: true } }, "/x"), "/z");
  assert.equal(Fight.whereTo(null, { a: "/x" }, null, {}, "/y"), "");
});

// ---------- on a server ----------
const hero = (id, name, extra) => sheet(id, name, { cls: "Fighter", level: 3, hp: 28, hpMax: 28, ac: 30, speed: 30, abil: { str: 16, dex: 14, con: 14, int: 10, wis: 10, cha: 14 },
  attacks: [{ name: "Longsword", hit: 30, dmg: "1d8+3 slashing" }, { name: "Longbow", hit: 4, dmg: "1d8+2 piercing" }], ...extra });
const reply = async (f, a, who, screen) => {
  const r = await fetchTimed(f.base + "/api/action", { method: "POST", headers: await actionHeaders(f.base, "player", who), body: JSON.stringify({ who, role: "player", connection: screen.id, ...a }) });
  return r.status === 200 ? r.json() : {};
};
async function game(t) {
  const f = await fixture(t, { configuration: null, names: ["Hero A", "Hero B"] });
  await f.dm({ type: "sheet", owner: "Player One", sheet: hero("hero-00a", "Hero A") });
  await f.dm({ type: "sheet", owner: "Player Two", sheet: hero("hero-00b", "Hero B") });
  f.one = await f.screen("player", "Player One", "hero-00a");
  f.two = await f.screen("player", "Player Two", "hero-00b");
  f.monster = async (x, y, hp = 200) => {
    await f.dm({ type: "add", map: HALL, url: "", name: "Grumble", kind: "monster", x, y, hpMax: hp });
    await f.sync(f.watcher, f.one, f.two);
    // the heroes' players have screens, so they roll their own; here the DM presses "Roll for them"
    if (f.it()?.waiting) { await f.dm({ type: "initFill", map: HALL }); await f.sync(f.watcher, f.one, f.two); }
    return f.watcher.state().tokens.filter(k => k.name === "Grumble").at(-1);
  };
  f.it = () => f.watcher.state().init[HALL];
  f.up = () => f.watcher.state().tokens.find(k => k.id === f.it().order[f.it().turn].tokenId);
  // moves the tracker on until this token is up (first the screen catches up: an old turn would look like this token's)
  f.turnTo = async id => { await f.sync(f.watcher); for (let i = 0; i < 8 && f.up().id !== id; i++) { await f.dm({ type: "initNext", map: HALL }); await f.sync(f.watcher); } assert.equal(f.up().id, id); await f.sync(f.one, f.two); };
  f.lines = () => f.one.messages.filter(m => m.type === "chat" && m.entry.fight).map(m => m.entry.text);
  return f;
}

test("a fight starts when a monster has a hero in range; the player gets plain choices and never the monster's numbers", async t => {
  const f = await game(t);
  const m = await f.monster(0.275, 0.525);
  assert.ok(f.it(), "a fight is on");
  assert.equal(f.it().order.length, 3);
  assert.ok(f.lines().some(x => x.startsWith("A fight starts!")));
  await f.turnTo(f.token("Hero A").id);
  const card = (await reply(f, { type: "fightCard", targetId: m.id }, "Player One", f.one)).card;
  assert.equal(card.name, "Grumble");
  assert.equal(card.canEnd, true);
  const sword = card.choices.find(c => c.label === "Attack with Longsword");
  assert.equal(sword.sub, "Up close");
  assert.ok(!sword.off);
  assert.doesNotMatch(JSON.stringify(card), /"ac"|"atk"|"dc"/);
  assert.deepEqual([card.hp, card.hpMax], [200, 200], "its hit points are everybody's to see");
  // out of turn, and across the room
  const waiting = (await reply(f, { type: "fightCard", targetId: m.id }, "Player Two", f.two)).card;
  assert.ok(waiting.choices.filter(c => c.group === "attack").every(c => c.off === "Wait for your turn."));
  assert.equal((await reply(f, { type: "fightDo", targetId: m.id, key: sword.key }, "Player Two", f.two)).message, "Wait for your turn.");
});

test("one press attacks: the server rolls, applies the damage, counts the action and tells the room", async t => {
  const f = await game(t);
  const m = await f.monster(0.275, 0.525);
  await f.turnTo(f.token("Hero A").id);
  const done = await reply(f, { type: "fightDo", targetId: m.id, key: "atk:0" }, "Player One", f.one);
  assert.match(done.message, /^Hero A (hits|lands a huge hit on|misses) the Grumble with Longsword/);
  await f.sync(f.watcher, f.one, f.two);
  const hp = f.watcher.state().tokens.find(k => k.id === m.id).hp;
  if (/misses/.test(done.message)) assert.equal(hp, 200); else assert.ok(hp < 200 && hp >= 200 - 30);
  assert.ok(f.lines().includes(done.message));
  assert.equal(f.one.state().tokens.find(k => k.id === m.id).hp, hp, "the player's screen follows the damage");
  assert.equal(f.one.state().tokens.find(k => k.id === m.id).ac, undefined);
  const again = await reply(f, { type: "fightDo", targetId: m.id, key: "atk:0" }, "Player One", f.one);
  assert.equal(again.message, "You already did your big thing this turn.");
  // a second wind is the fighter's quick extra: once until a rest
  const self = (await reply(f, { type: "fightCard" }, "Player One", f.one)).card;
  assert.equal(self.choices.find(c => c.key === "power:second-wind"), undefined, "nothing is offered that cannot be done: no healing at full health");
});

test("a far monster is walked up to; a monster's turn is one press and ends the turn", async t => {
  const f = await game(t);
  const m = await f.monster(0.475, 0.525);
  await f.turnTo(f.token("Hero A").id);
  const card = (await reply(f, { type: "fightCard", targetId: m.id }, "Player One", f.one)).card;
  assert.equal(card.choices.find(c => c.key === "atk:0").sub, "Walk up and hit");
  await reply(f, { type: "fightDo", targetId: m.id, key: "atk:0" }, "Player One", f.one);
  await f.sync(f.watcher);
  assert.equal(Play.feet(f.token("Hero A"), f.token("Grumble"), GRID), 5);
  assert.equal((await f.action({ type: "monsterGo", map: HALL }, "Player One", "player"))[0], 403);
  await f.turnTo(m.id);
  const before = f.it().turn;
  const [status, text] = await f.action({ type: "monsterGo", map: HALL });
  assert.equal(status, 200);
  assert.match(text, /The Grumble (rushes up and )?(hits|misses) Hero/);
  await f.sync(f.watcher);
  assert.notEqual(f.it().turn, before);
});

test("the last monster down ends the fight; a fight the DM ended does not restart", async t => {
  const f = await game(t);
  const m = await f.monster(0.275, 0.525, 1);
  await f.turnTo(f.token("Hero A").id);
  for (let i = 0; i < 6 && f.it(); i++) { // a natural 1 misses: try again next turn
    await reply(f, { type: "fightDo", targetId: m.id, key: "atk:0" }, "Player One", f.one);
    await f.sync(f.watcher, f.one);
    if (f.it()) { await f.dm({ type: "initNext", map: HALL }); await f.turnTo(f.token("Hero A").id); }
  }
  assert.equal(f.it(), undefined);
  assert.ok(f.lines().includes("You won! The fight is over."));
  await f.monster(0.325, 0.525);
  assert.ok(f.it(), "a new monster starts a new fight");
  await f.dm({ type: "initEnd", map: HALL });
  await f.sync(f.watcher, f.one);
  await f.dm({ type: "chat", text: "still calm" });
  await f.sync(f.watcher);
  assert.equal(f.it(), undefined);
  await f.dm({ type: "autoFight", on: false });
  await f.monster(0.375, 0.525);
  assert.equal(f.it(), undefined, "switched off: nothing starts by itself");
});

test("a door the story kept shut opens by itself once nothing is left to do", async t => {
  const f = await fixture(t, {});
  const config = async () => (await (await fetchTimed(f.base + "/api/map-configuration?map=" + encodeURIComponent(HALL), { headers: await actionHeaders(f.base, "dm", "Test DM") })).json()).configuration;
  const door = (await config()).vision.doors[0];
  assert.equal(door.state, "closed");
  const dir = path.join(path.dirname(f.data), "content", "content");
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, "map-things.json"), JSON.stringify({ version: 1, story: [{ id: "go", event: "go", map: "00 Start",
    lock: { map: "00 Start", door: [(door.a.x + door.b.x) / 2, (door.a.y + door.b.y) / 2], needs: [] } }] }));
  await f.dm({ type: "autoFight", on: true });
  await f.sync(f.watcher);
  assert.equal((await config()).vision.doors[0].state, "open");
  assert.ok(f.watcher.messages.some(m => m.type === "chat" && m.entry.text === "The doors swing open."));
});

test("Walk up and hit is offered only for a walk the press can make, past a friend in a passage and round a corner", async t => {
  const f = await game(t);
  const m = await f.monster(0.525, 0.575);
  // a passage one square wide between low rails leads from the hero into a railed yard; the monster stands in the yard, round
  // the corner of the passage's end. There is no other way in.
  const rails = [[0.25, 0.5, 0.45, 0.5], [0.25, 0.55, 0.45, 0.55], [0.45, 0.4, 0.45, 0.5], [0.45, 0.55, 0.45, 0.7], [0.45, 0.4, 0.6, 0.4], [0.6, 0.4, 0.6, 0.7], [0.6, 0.7, 0.45, 0.7]];
  await f.config({ type: "save", url: HALL, configuration: envelope(HALL, { walls: rails.map(r => ({ ...seg(...r), blocksSight: false })) }) });
  await f.config({ type: "toggle", url: HALL, enabled: true });
  // two stand in the passage one behind the other, the second no hero: a step onto the first one's square is pushed back, and
  // the hero's own walk does not pass the second. The button does not promise that walk.
  await f.move("Hero B", 0.325, 0.525);
  await f.dm({ type: "add", kind: "npc", name: "Old Friend", map: HALL, url: "", x: 0.375, y: 0.525 });
  await f.sync(f.watcher, f.one, f.two);
  await f.turnTo(f.token("Hero A").id);
  const sword = async () => (await reply(f, { type: "fightCard", targetId: m.id }, "Player One", f.one)).card.choices.find(c => c.key === "atk:0");
  // (a sword that cannot get there is not on the card at all: the card's line of distances says how far it is)
  assert.equal(await sword(), undefined);
  assert.match((await reply(f, { type: "fightCard", targetId: m.id }, "Player One", f.one)).card.range, /^\d+ ft away\. .*\(5 ft\): move \d+ ft closer\./);
  assert.deepEqual([f.token("Hero A").x, f.token("Hero A").y], [0.225, 0.525], "and nothing was walked");
  // only the friend hero in the passage: the hero walks past, round the corner, and swings, in one press
  await f.dm({ type: "remove", id: f.token("Old Friend").id });
  await f.sync(f.watcher, f.one, f.two);
  assert.equal(f.token("Old Friend"), undefined);
  assert.equal((await sword()).sub, "Walk up and hit");
  const done = await reply(f, { type: "fightDo", targetId: m.id, key: "atk:0" }, "Player One", f.one);
  await f.sync(f.watcher);
  assert.match(done.message, /^Hero A (hits|lands a huge hit on|misses) the Grumble with Longsword/, "the walk was made and the swing followed: " + done.message);
  assert.equal(Play.feet(f.token("Hero A"), f.token("Grumble"), GRID), 5);
  assert.deepEqual([f.token("Hero B").x, f.token("Hero B").y], [0.325, 0.525], "the friend was not pushed about");
});
