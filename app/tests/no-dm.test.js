// Run from repository root: node --test app/tests/no-dm.test.js
// A game with no DM screen: monsters take their turns, unanswered questions settle themselves, falls, finding things,
// leaving together, experience, and a hero of any class and level using everything on the card.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const Options = require("../engine/class-options-2014.js");
const Classes = require("../engine/classes-2014.js");
const Outcomes = require("../engine/spell-outcomes.js");
const Save = require("../engine/save-rules.js");
const { HALL, OTHER, fixture, sheet, until } = require("./darkness-kit");
const { actionHeaders, fetchTimed, forgetDM } = require("./server-test-kit");

const FAST = { AUTO_STEP_MS: "100", AUTO_GONE_MS: "300", AUTO_ANSWER_MS: "1200", AUTO_TURN_MS: "1500" };
const SPELLS = { bard: ["healing-word", "vicious-mockery", "invisibility", "counterspell"], cleric: ["sacred-flame", "cure-wounds", "bless", "spare-the-dying", "revivify"], druid: ["produce-flame", "entangle", "goodberry"],
  paladin: ["cure-wounds", "shield-of-faith"], ranger: ["cure-wounds", "hunters-mark"], sorcerer: ["fire-bolt", "magic-missile", "fly", "shield"], warlock: ["eldritch-blast", "hellish-rebuke", "hold-person"],
  wizard: ["fire-bolt", "fireball", "sleep", "mage-armor", "misty-step", "feather-fall", "counterspell", "web", "detect-magic"] };
const GEAR = { barbarian: ["greataxe"], bard: ["rapier"], cleric: ["mace"], druid: ["quarterstaff"], fighter: ["longsword", { id: "longbow", equipped: false }, "arrows-20"], monk: ["shortsword"],
  paladin: ["longsword"], ranger: ["longbow", "arrows-20"], rogue: ["rapier"], sorcerer: ["dagger"], warlock: ["dagger"], wizard: ["quarterstaff"] };
// classes: [["wizard", 11]] or a multiclass list
const made = (id, name, classes, extra = {}) => {
  const advancement = classes.flatMap(([cls, n]) => Array.from({ length: n }, (_, i) => ({ classId: cls, level: i + 1 })));
  const main = classes[0][0];
  return sheet(id, name, { cls: main, level: advancement.length, hp: 200, hpMax: 200, ac: 16, speed: 30, ...extra, build: { version: 1, ruleset: "5e-2014", race: { id: "human", choices: { language: ["Elvish"] } },
    backgroundId: "acolyte", background: { languages: ["Giant", "Dwarvish"] }, baseAbilities: { str: 16, dex: 16, con: 14, int: 16, wis: 16, cha: 16 }, advancement,
    subclasses: Object.fromEntries(classes.filter(([, n]) => n >= 3).map(([c]) => [c, Options.srdSubclasses[c]])),
    equipment: [...new Set(classes.flatMap(([c]) => GEAR[c]))], spells: classes.flatMap(([c]) => (SPELLS[c] || []).map(id => ({ id, classId: c, prepared: true }))) } });
};

// a table whose DM screen sets the scene and then leaves: only players' screens stay connected
async function table(t, { heroes, state, prepare } = {}) {
  const f = await fixture(t, { configuration: null, env: FAST });
  if (heroes) for (const [i, h] of heroes.entries()) await f.dm({ type: "sheet", owner: i ? "Player Two" : "Player One", sheet: h });
  if (prepare) await prepare(f);
  const saved = await f.saved();
  await f.stop();
  if (state) state(saved);
  fs.writeFileSync(f.file, JSON.stringify(saved));
  forgetDM(f.base);
  await f.start();
  f.one = await f.screen("player", "Player One", "hero-00a");
  f.two = await f.screen("player", "Player Two", "hero-00b");
  const send = async (a, screen) => {
    const r = await fetchTimed(f.base + "/api/action", { method: "POST", headers: await actionHeaders(f.base, "player", screen.name), body: JSON.stringify({ who: screen.name, role: "player", connection: screen.id, ...a }) });
    return r.status === 200 ? r.json() : { status: r.status };
  };
  f.send = send;
  const own = f.one.state().tokens.find(k => k.sheetId === "hero-00a"); // the game looks round at the first thing a player does
  await send({ type: "move", id: own.id, x: own.x, y: own.y }, f.one);
  f.hero = (screen = f.one) => screen.state().sheets.find(s => s.id === (screen === f.one ? "hero-00a" : "hero-00b"));
  f.tokenOf = (id, screen = f.one) => screen.state().tokens.find(k => k.sheetId === id);
  f.chat = () => [...f.one.hello.state.chat, ...f.one.messages.filter(m => m.type === "chat").map(m => m.entry)].map(e => e.text || e.label || "");
  return f;
}
const addMonster = async (f, x, y, hp = 40) => { await f.dm({ type: "add", map: HALL, url: "", name: "Grumble", kind: "monster", x, y, hpMax: hp }); };
const fightOn = async (f, player = true) => {
  await until("the fight is waiting for a roll", () => f.one.state().init[HALL]);
  if (player) await f.send({ type: "initMine", sheetId: "hero-00a" }, f.one);
};

test("every spell without a damage or healing roll has an outcome the game applies", () => {
  const spells = require("../catalogs/srd-5.1/spells.json");
  const HeroSpells = require("../engine/hero-spells.js");
  const missing = spells.filter(s => !/reaction/i.test(String(s.castingTime)) && !HeroSpells.diceOf(s, 3) && !Outcomes.outcome(s.id));
  assert.deepEqual(missing.map(s => s.id), []);
});

test("Evasion: nothing on a made Dexterity save, half on a failed one", () => {
  const derived = { features: [{ id: "evasion" }] }, move = { abil: "dex", half: true };
  assert.equal(Save.left(derived, move, true, 20), 0);
  assert.equal(Save.left(derived, move, false, 20), 10);
  assert.equal(Save.left({ features: [] }, move, false, 20), 20);
});

test("with no DM the monsters play their turns and an absent player's turn is passed", async t => {
  const f = await table(t, { prepare: async f => { await addMonster(f, 0.275, 0.525); } });
  await fightOn(f);
  await until("the monster attacks by itself", () => f.chat().some(x => /rolls to hit/.test(x)), 20000);
  f.one.res.destroy();
  await until("the player who left is passed over", () => f.two.messages.some(m => m.type === "chat" && /Hero A waits this turn out/.test(m.entry.text)), 30000);
});

test("a fight won gives every hero the same experience", async t => {
  const f = await table(t, { heroes: [made("hero-00a", "Hero A", [["wizard", 5]]), sheet("hero-00b", "Hero B")], prepare: async f => { await addMonster(f, 0.275, 0.525, 1); } });
  await fightOn(f);
  const m = () => f.one.state().tokens.find(k => k.name === "Grumble");
  for (let i = 0; i < 60 && f.one.state().init[HALL]; i++) {
    const it = f.one.state().init[HALL], o = it && !it.waiting && it.order[it.turn];
    if (o && o.tokenId === f.tokenOf("hero-00a").id) {
      const card = (await f.send({ type: "fightCard", targetId: m().id }, f.one)).card;
      const bolt = card && card.choices.find(c => /Magic Missile|Fire Bolt|Fireball/.test(c.label) && !c.off);
      if (bolt) await f.send({ type: "fightDo", targetId: m().id, key: bolt.key }, f.one);
    }
    await new Promise(r => setTimeout(r, 150));
  }
  await until("experience is given to both", () => f.chat().some(x => /Every hero gets \d+ experience/.test(x)) && f.hero(f.two).xp > 0, 20000).catch(e => { throw Error(e.message + " " + JSON.stringify([f.one.state().init[HALL], f.one.state().tokens.map(k => [k.name, k.hp, k.down]), f.chat().slice(-8), f.hero().xp]) + f.output.slice(-800)); });
});

test("falling: the damage rolls itself, and Feather Fall is offered to the one who has it", async t => {
  const f = await table(t, { heroes: [made("hero-00a", "Hero A", [["wizard", 5]])], state: s => { const k = s.tokens.find(k => k.sheetId === "hero-00a"); k.fly = 40; k.conds = ["prone"]; } });
  const ask = await until("the faller is asked", () => f.one.state().fightAsk && f.one.state().fightAsk.defend);
  assert.match(ask.text, /falling 40 feet/);
  assert.deepEqual(ask.options.map(o => o.key), ["feather", "tumble", "take"]);
  await f.send({ type: "fightDefend", id: ask.id, key: "feather" }, f.one);
  await until("floated down", () => f.chat().some(x => /Feather Fall/.test(x)));
  assert.equal(f.hero().hp, f.hero().hpMax);
});

test("falling with nobody answering lands, hurts and leaves the hero prone", async t => {
  const f = await table(t, { heroes: [made("hero-00a", "Hero A", [["fighter", 3]])], state: s => { const k = s.tokens.find(k => k.sheetId === "hero-00a"); k.fly = 40; k.conds = ["prone"]; } });
  await until("landed", () => f.hero().hp < f.hero().hpMax, 20000);
  assert.ok(f.hero().hpMax - f.hero().hp <= 24);
  assert.ok(f.tokenOf("hero-00a").conds.includes("prone"));
  assert.ok(f.chat().some(x => /falling 40 feet|falls 40 feet/i.test(x)), "the roll is in the chat");
});

test("a search finds a hidden note: it opens on the finder's screen only and stays theirs", async t => {
  const f = await table(t, { prepare: async f => {
    const content = path.join(path.dirname(f.data), "content");
    for (const dir of ["content", "Artwork"]) fs.mkdirSync(path.join(content, dir), { recursive: true });
    fs.copyFileSync(path.join(content, "Lairs", "images", "00 Start map.png"), path.join(content, "Artwork", "well.png"));
    fs.writeFileSync(path.join(content, "content", "map-things.json"), JSON.stringify({ version: 1, maps: { "00 Start": [{ picture: "Artwork/well.png", col: 6, row: 11, hidden: true, find: { dc: 1 } }] } }));
  } });
  const token = f.tokenOf("hero-00a");
  const out = await f.send({ type: "fightDo", targetId: token.id, key: "trick:search:Perception" }, f.one);
  assert.match(out.message, /You find/);
  await until("it opens for the finder", () => f.one.messages.some(m => m.type === "openGiven"));
  assert.ok(!f.two.messages.some(m => m.type === "openGiven"));
  assert.ok(!f.two.raw.includes("well.png"));
  assert.ok(f.chat().some(x => /finds/.test(x)));
});

test("leaving: the others are asked, and whoever joins goes along", async t => {
  const f = await table(t, { prepare: async f => {
    const content = path.join(path.dirname(f.data), "content");
    fs.mkdirSync(path.join(content, "content"), { recursive: true });
    fs.writeFileSync(path.join(content, "content", "map-exits.json"), JSON.stringify({ version: 1, exits: [{ map: "00 Start", name: "North way", area: [0, 0, 1, 0.15], to: "01 Other" }] }));
    await f.move("Hero B", 0.275, 0.525);
  } });
  const a = f.tokenOf("hero-00a");
  const moved = await f.send({ type: "move", id: a.id, x: 0.225, y: 0.075 }, f.one);
  assert.equal(moved.message, "Who's with you? Waiting for an answer.", f.output);
  const ask = await until("the other player is asked", () => f.two.state().fightAsk && f.two.state().fightAsk.exit);
  assert.deepEqual(ask.options.map(o => o.key), ["join", "stay"]);
  await f.send({ type: "exitAnswer", id: ask.id, key: "join" }, f.two);
  await until("both arrive", () => f.hero().room === OTHER && f.hero(f.two).room === OTHER);
});

// every button a hero of this make is offered is pressed once, on a monster, their own card and a friend's. A DM screen
// stays here only to give the action back between presses, so that each button really runs.
async function pressEverything(t, classes) {
  const f = await fixture(t, { configuration: null });
  await f.dm({ type: "sheet", owner: "Player One", sheet: made("hero-00a", "Hero A", classes) });
  await f.dm({ type: "sheet", owner: "Player Two", sheet: sheet("hero-00b", "Hero B", { hp: 3 }) });
  await f.dm({ type: "add", map: HALL, url: "", name: "Grumble", kind: "monster", x: 0.275, y: 0.525, hpMax: 5000 });
  await f.move("Hero B", 0.225, 0.575);
  f.one = await f.screen("player", "Player One", "hero-00a");
  const send = async a => {
    const r = await fetchTimed(f.base + "/api/action", { method: "POST", headers: await actionHeaders(f.base, "player", "Player One"), body: JSON.stringify({ who: "Player One", role: "player", connection: f.one.id, ...a }) });
    return r.status === 200 ? r.json() : { status: r.status };
  };
  await f.sync(f.watcher);
  const id = name => f.token(name).id, it = () => f.watcher.state().init[HALL];
  if (!it()) await f.dm({ type: "initRoll", map: HALL });
  await send({ type: "initMine", sheetId: "hero-00a" });
  await f.sync(f.watcher);
  for (let i = 0; i < 6 && it().order[it().turn].tokenId !== id("Hero A"); i++) { await f.dm({ type: "initNext", map: HALL }); await f.sync(f.watcher); }
  const seen = new Set();
  for (const name of ["Grumble", "Hero A", "Hero B"]) {
    const targetId = id(name), reset = async () => { for (const part of ["action", "bonus", "reaction"]) await send({ type: "turnMark", map: HALL, sheetId: "hero-00a", part, used: false }); };
    await reset();
    const card = (await send({ type: "fightCard", targetId })).card;
    assert.ok(card && card.choices.length, name + ": " + JSON.stringify(card));
    for (const c of card.choices) {
      assert.ok(!/ask the dm|the dm /i.test(c.label + " " + (c.sub || "")), c.label);
      if (seen.has(c.key)) continue;
      seen.add(c.key);
      await reset();
      const out = await send({ type: "fightDo", targetId, key: c.key });
      assert.ok(!out.status, c.label + ": " + out.status);
      assert.ok(!/\bDM\b/.test(out.message || ""), c.label + ": " + out.message);
    }
  }
  assert.ok(!/TypeError|ReferenceError|RangeError|is not a function|is not defined/.test(f.output), f.output.slice(-2000));
  return seen;
}
for (const cls of Classes.listClasses().map(c => c.id || c)) {
  test(`a level 17 ${cls} can press everything on the card with no DM`, async t => { const seen = await pressEverything(t, [[cls, 17]]); assert.ok(seen.size > 8, [...seen].join(" ")); });
}
test("a level 11 wizard with cleric levels and a fighter monk can use everything too", async t => {
  await pressEverything(t, [["wizard", 9], ["cleric", 3]]);
  await pressEverything(t, [["fighter", 6], ["monk", 6]]);
});
