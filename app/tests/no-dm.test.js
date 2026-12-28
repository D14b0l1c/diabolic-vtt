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
const { HALL, OTHER, envelope, fixture, sheet, until } = require("./darkness-kit");
const { actionHeaders, fetchTimed, forgetDM } = require("./server-test-kit");
const { endsTurns } = require("./turn-kit");
const { dmOnce, savedNow } = require("./no-dm-kit");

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
async function table(t, { heroes, state, prepare, env } = {}) {
  const f = await fixture(t, { configuration: null, env: { ...FAST, ...env } });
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

test("a DM screen left open and idle does not slow the monsters after their first press", async t => {
  const f = await table(t, { env: { AUTO_DM_IDLE_MS: "30000" }, prepare: async f => { await addMonster(f, 0.275, 0.525); } });
  await f.screen("dm", "Idle DM");
  await fightOn(f);
  // (with a DM's screen connected the table passes no turn for a hero whose player is at a screen: the players end theirs)
  endsTurns(t, f.base, HALL, [{ screen: f.one, id: "hero-00a" }, { screen: f.two, id: "hero-00b" }]);
  await until("the monster attacks twice", () => f.chat().filter(x => /rolls to hit/.test(x)).length >= 2, 15000);
});

test("a fight won gives every hero the same experience", async t => {
  const f = await table(t, { heroes: [made("hero-00a", "Hero A", [["wizard", 5]]), sheet("hero-00b", "Hero B")], prepare: async f => {
    pack(f, { maps: { "00 Start": [{ item: "Silver Bell", col: 1, row: 1, hidden: true, reveal: "victory", at: "fallen", party: true }] } });
    await addMonster(f, 0.275, 0.525, 1);
  } });
  await fightOn(f);
  const m = () => f.one.state().tokens.find(k => k.name === "Grumble");
  for (let i = 0; i < 240 && f.one.state().init[HALL]; i++) {
    const it = f.one.state().init[HALL], o = it && !it.waiting && it.order[it.turn];
    if (o && o.tokenId === f.tokenOf("hero-00a").id) {
      const card = (await f.send({ type: "fightCard", targetId: m().id }, f.one)).card;
      const bolt = card && card.choices.find(c => /Magic Missile|Fire Bolt|Fireball/.test(c.label) && !c.off);
      if (bolt) await f.send({ type: "fightDo", targetId: m().id, key: bolt.key }, f.one);
    }
    await new Promise(r => setTimeout(r, 150));
  }
  await until("experience is given to both", () => f.chat().some(x => /Every hero gets \d+ experience/.test(x)) && f.hero(f.two).xp > 0, 60000).catch(e => { throw Error(e.message + " " + JSON.stringify([f.one.state().init[HALL], f.one.state().tokens.map(k => [k.name, k.hp, k.down]), f.chat().slice(-8), f.hero().xp]) + f.output.slice(-800)); });
  // the share announced is the share each hero got (counted from where its level starts)
  const share = Number(f.chat().map(x => /Every hero gets (\d+) experience/.exec(x)).find(Boolean)[1]);
  const start = sh => require("../engine/party-ledger.js").XP_LEVELS[sh.level - 1];
  assert.deepEqual([f.hero(), f.hero(f.two)].map(sh => sh.xp - start(sh)), [share, share]);
  await until("what the victory leaves is laid out", () => f.chat().some(x => /Silver Bell is here/.test(x)));
});

test("what a victory leaves is laid out when the last monster falls, also one that stood far from the fight", async t => {
  const f = await table(t, { prepare: async f => {
    pack(f, { maps: { "00 Start": [{ item: "Silver Bell", col: 1, row: 1, hidden: true, reveal: "victory", at: "fallen", party: true }] } });
    await f.move("Hero B", 0.225, 0.625);
    await addMonster(f, 0.275, 0.525);
    await f.dm({ type: "add", map: HALL, url: "", name: "Straggler", kind: "monster", x: 0.975, y: 0.525, hpMax: 5 }); // 70 feet away: no part of the fight
  }, env: { AUTO_STEP_MS: "60000", AUTO_FOLLOW_MS: "60000" } });
  const bell = () => f.chat().filter(x => /Silver Bell is here/.test(x)).length;
  const fall = name => dmOnce(f.base, { type: "update", id: ids[name], hp: 0 });
  const saved = await savedNow(f.base, f.file), ids = Object.fromEntries(saved.tokens.map(k => [k.name, k.id])), grumble = saved.tokens.find(k => k.name === "Grumble");
  await until("the fight with the near one starts", () => f.one.state().init[HALL]);
  await fall("Grumble");
  await until("that fight is over", () => f.chat().includes("You won! The fight is over."));
  assert.equal(bell(), 0, "one monster of the room still stands");
  await fall("Straggler"); // outside any fight
  await until("the room is won", () => bell(), 5000);
  const thing = await until("it is there to take", () => ((f.one.state().playerThings || {}).markers || [])[0]);
  assert.deepEqual([thing.x, thing.y], [grumble.x, grumble.y], "where the strongest one fell");
  await dmOnce(f.base, { type: "move", id: "no-such-token", x: 0.5, y: 0.5 });
  assert.equal(bell(), 1, "told once");
});

test("a player's own level-up names that hero and no one else", async t => {
  const f = await table(t, { heroes: [made("hero-00a", "Hero A", [["cleric", 4]]), sheet("hero-00b", "Hero B")], state: s => { s.sheets.find(x => x.id === "hero-00a").xp = 6500; } });
  await f.send({ type: "levelMine", sheetId: "hero-00a" }, f.one);
  await until("the level is told", () => f.chat().some(x => x === "Hero A gains a level!"));
  assert.ok(!f.chat().some(x => /every hero|Essence/i.test(x)));
  const flame = f.hero().attacks.find(a => a.name === "Sacred Flame");
  assert.match(flame.dmg, /^2d8 radiant/, "the cantrip has its level 5 dice");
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
  // the one leaving chooses first (tests/sneak.test.js): here, to ask the others
  assert.equal(moved.message, "Go to 01 Other: how do you want to leave?", f.output);
  const how = await until("the leaver is asked how", () => f.one.state().fightAsk && f.one.state().fightAsk.exit);
  assert.equal((await f.send({ type: "exitAnswer", id: how.id, key: "ask" }, f.one)).message, "Who's with you? Waiting for an answer.");
  const ask = await until("the other player is asked", () => f.two.state().fightAsk && f.two.state().fightAsk.exit);
  assert.deepEqual(ask.options.map(o => o.key), ["join", "stay"]);
  await f.send({ type: "exitAnswer", id: ask.id, key: "join" }, f.two);
  await until("both arrive", () => f.hero().room === OTHER && f.hero(f.two).room === OTHER);
});

test("leaving: with no answer in a short time the group goes together, and only whoever says Stay is left behind", async t => {
  const exits = async f => {
    const content = path.join(path.dirname(f.data), "content");
    fs.mkdirSync(path.join(content, "content"), { recursive: true });
    fs.writeFileSync(path.join(content, "content", "map-exits.json"), JSON.stringify({ version: 1, exits: [{ map: "00 Start", name: "North way", area: [0, 0, 1, 0.15], to: "01 Other" }] }));
    await f.move("Hero B", 0.275, 0.525);
  };
  for (const stays of [false, true]) {
    const f = await table(t, { prepare: exits });
    await f.send({ type: "move", id: f.tokenOf("hero-00a").id, x: 0.225, y: 0.075 }, f.one);
    const how = await until("the leaver is asked how", () => f.one.state().fightAsk && f.one.state().fightAsk.exit);
    await f.send({ type: "exitAnswer", id: how.id, key: "ask" }, f.one);
    const ask = await until("the other player is asked", () => f.two.state().fightAsk && f.two.state().fightAsk.exit);
    assert.equal(ask.text, "Hero A is going to 01 Other. Go together?");
    assert.deepEqual(ask.options.map(o => o.label), ["Go", "Stay"]);
    if (stays) await f.send({ type: "exitAnswer", id: ask.id, key: "stay" }, f.two);
    await until("the leaver arrives", () => f.hero().room === OTHER);
    if (stays) assert.notEqual(f.hero(f.two).room, OTHER, "Stay was pressed");
    else await until("the one who did not answer came along", () => f.hero(f.two).room === OTHER);
  }
});

// a campaign's own files for a table: shelves, a book's cover, things and NPCs
const pack = (f, things, books) => {
  const content = path.join(path.dirname(f.data), "content");
  for (const dir of ["content", "Artwork"]) fs.mkdirSync(path.join(content, dir), { recursive: true });
  fs.copyFileSync(path.join(content, "Lairs", "images", "00 Start map.png"), path.join(content, "Artwork", "cover.png"));
  fs.writeFileSync(path.join(content, "content", "map-things.json"), JSON.stringify({ version: 1, ...things }));
  if (books) fs.writeFileSync(path.join(content, "campaign.json"), JSON.stringify({ version: 1, ruleset: "5e-2014", id: "shelves", title: "Shelves", features: {},
    library: { books: books.map(n => ({ title: "Book " + n, cover: "Artwork/cover.png", discovery: n })) } }));
};
const numbers = Array.from({ length: 30 }, (_, i) => i + 1);
for (const [where, expected] of [["00 Start", /^You find Book \d+!$/], ["01 Other", /^Book \d+ lies behind a ward\.$/]]) {
  test(`searching the shelves with the books shelved on ${where}`, async t => {
    const f = await table(t, { prepare: async f => pack(f, { shelves: { maps: ["00 Start"], restricted: { map: "01 Other", until: "ward-open" } },
      maps: { [where]: numbers.map(n => ({ book: "Book " + n, col: 1 + (n % 10), row: 1 + Math.floor(n / 10), hidden: true })) } }, numbers) });
    // the shelves are searched with Search something, and with no other action (guided exploration)
    const out = await f.send({ type: "fightDo", targetId: f.tokenOf("hero-00a").id, key: "trick:search:Investigation" }, f.one);
    assert.match(out.message, expected, f.output);
    await until("the roll is in the chat", () => f.chat().some(x => /searches the shelves: \d+ on the d20 and \d on the d10/.test(x)));
    assert.ok(!f.two.messages.some(m => m.type === "openGiven"));
  });
}

test("a guardian waits for its puzzle: no fight with it and no blow reaches it", async t => {
  const f = await table(t, { prepare: async f => {
    pack(f, { guardians: [{ map: "00 Start", names: ["Grumble"], until: ["solved"], say: "It does not wake." }] });
    await f.dm({ type: "add", map: HALL, url: "", name: "Grumble", kind: "monster", x: 0.275, y: 0.525, hpMax: 20 });
  } });
  const grumble = f.one.state().tokens.find(k => k.name === "Grumble");
  assert.ok(!f.one.state().init[HALL], "no fight starts by itself");
  const card = (await f.send({ type: "fightCard", targetId: grumble.id }, f.one)).card;
  const blow = card.choices.find(c => /attack|hit|swing|longsword|dagger|unarmed/i.test(c.key + " " + c.label)) || card.choices[0];
  assert.ok(blow, JSON.stringify(card)); assert.equal((await f.send({ type: "fightDo", targetId: grumble.id, key: blow.key }, f.one)).message, "It does not wake.");
});

test("an NPC's gift of a book is every hero's", async t => {
  const f = await table(t, { prepare: async f => {
    pack(f, { npcs: { Elder: { choices: [{ key: "gift", label: "Ask about the foes", gives: "Book 31", after: "met:Grumble", tell: "Read this." }] } } }, [31]);
    await f.dm({ type: "add", map: HALL, url: "", name: "Elder", kind: "npc", x: 0.275, y: 0.525 });
  }, state: s => { s.npcHeard = ["met:Grumble"]; } });
  const elder = f.one.state().tokens.find(k => k.name === "Elder");
  const out = await f.send({ type: "npcDo", npcId: elder.id, key: "story:gift" }, f.one);
  assert.ok(out.open, JSON.stringify(out) + f.output);
  await until("both heroes hold it", () => f.two.messages.some(m => m.type === "chat" && /gives the heroes a book: Book 31/.test(m.entry.text)));
});

test("a hazard is a save rolled before any damage, told to everybody", async t => {
  const hazard = { points: [{ x: 0.4, y: 0.3 }, { x: 0.6, y: 0.3 }, { x: 0.6, y: 0.7 }, { x: 0.4, y: 0.7 }], hazard: true, obscured: false, difficultTerrain: false, label: "Loose ice" };
  const g = await fixture(t, { configuration: envelope(HALL, {}, { terrain: [hazard] }), enabled: false, env: { AUTO_DM_IDLE_MS: "-1" } });
  const { one, two } = await g.players(), id = g.token("Hero A").id;
  await new Promise(r => setTimeout(r, 20));
  await g.action({ type: "move", id, x: 0.475, y: 0.525 }, "Player One", "player");
  await until("told", () => two.messages.some(m => m.type === "chat" && /steps into a hazard: Loose ice/.test(m.entry.text)) && two.messages.some(m => m.type === "chat" && /DEX save/.test(m.entry.text)));
  assert.ok(one);
});

test("the story's questions are the players' buttons, with a DM screen open", async t => {
  const f = await table(t, { prepare: async f => {
    pack(f, { npcs: { Elder: { about: "The old keeper." } }, story: [{ id: "hello", event: "hello", map: "00 Start" },
      { id: "questions", event: "asked", after: "hello", npc: "Elder", ask: "Any questions?", doneNow: "Go now.", answers: [{ q: "Where are we?", say: "In the hall." }] }] });
    await f.dm({ type: "add", map: HALL, url: "", name: "Elder", kind: "npc", x: 0.275, y: 0.525 });
  }, state: s => { s.storyAsked = "questions"; s.npcHeard = ["hello"]; s.autoStory = true; } });
  await f.screen("dm", "Test DM");
  const elder = f.one.state().tokens.find(k => k.name === "Elder");
  const card = (await f.send({ type: "npcCard", npcId: elder.id }, f.one)).npc;
  assert.deepEqual(card.options.slice(0, 1).concat(card.options.filter(o => o.ready)).map(o => o.label), ["Where are we?", "I'm ready to go"], JSON.stringify(card));
  assert.equal(card.friendly, true, "a quest-giver is a friend: the card keeps Attack behind More");
  await f.send({ type: "npcDo", npcId: elder.id, key: "story:ask-0" }, f.one);
  await until("everybody reads the answer", () => f.two.messages.some(m => m.type === "chat" && /In the hall\./.test(m.entry.text)));
  await f.send({ type: "npcDo", npcId: elder.id, key: "story:no-more" }, f.one);
  await until("the story goes on", () => f.two.messages.some(m => m.type === "chat" && /no more questions/.test(m.entry.text)));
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

// ----- leaving alone is asked first -----
const north = { prepare: async f => {
  const content = path.join(path.dirname(f.data), "content", "content");
  fs.mkdirSync(content, { recursive: true });
  fs.writeFileSync(path.join(content, "map-exits.json"), JSON.stringify({ version: 1, exits: [{ map: "00 Start", name: "North way", area: [0, 0, 1, 0.15], to: "01 Other" }] }));
} };
const stepNorth = async (f, x = 0.225) => f.send({ type: "move", id: f.tokenOf("hero-00a").id, x, y: 0.075 }, f.one);

test("with the other hero down, walking out alone asks first: stay keeps the hero, go takes it", async t => {
  const f = await table(t, { ...north, state: s => { const b = s.sheets.find(x => x.id === "hero-00b"); b.hp = 0; b.death = { s: 3, f: 0 }; }, env: { AUTO_ANSWER_MS: "60000", AUTO_STEP_MS: "600000" } }); // (no step passes: the hero who lies there is not woken while the test asks)
  assert.equal((await stepNorth(f)).message, "Go to 01 Other on your own?", f.output);
  let ask = await until("the player is asked", () => f.one.state().fightAsk && f.one.state().fightAsk.exit);
  assert.deepEqual(ask.options.map(o => o.key), ["go", "stay"]);
  await f.send({ type: "exitAnswer", id: ask.id, key: "stay" }, f.one);
  await until("the question goes", () => !(f.one.state().fightAsk || {}).exit); // (the room's own question may be open behind it)
  assert.equal(f.hero().room || HALL, HALL);
  await f.send({ type: "move", id: f.tokenOf("hero-00a").id, x: 0.225, y: 0.525 }, f.one);
  await stepNorth(f);
  ask = await until("asked again", () => f.one.state().fightAsk && f.one.state().fightAsk.exit);
  await f.send({ type: "exitAnswer", id: ask.id, key: "go" }, f.one);
  await until("the hero arrives", () => f.hero().room === OTHER);
});

test("in a fight, walking onto a way out asks first, and going draws the swing of a monster in reach", async t => {
  const f = await table(t, { ...north, env: { AUTO_STEP_MS: "600000", AUTO_GONE_MS: "600000", AUTO_ANSWER_MS: "600000", AUTO_TURN_MS: "600000" }, prepare: async f => {
    await north.prepare(f);
    await addMonster(f, 0.275, 0.075, 300);
    await f.dm({ type: "initRoll", map: HALL });
  }, state: s => {
    const it = s.init[HALL], own = s.tokens.find(k => k.sheetId === "hero-00a");
    delete it.waiting;
    for (const o of it.order) { delete o.pending; delete o.surprised; }
    // (the hero fights alone: with a friend in the same fight nobody walks out, see solo-player-flow.test.js)
    const friend = s.tokens.find(k => k.sheetId === "hero-00b");
    if (friend) { it.order = it.order.filter(o => o.tokenId !== friend.id); s.tokens = s.tokens.filter(k => k !== friend); }
    it.turn = it.order.findIndex(o => o.tokenId === own.id);
    Object.assign(own, { x: 0.225, y: 0.175 });
  } });
  const out = await stepNorth(f);
  assert.equal(out.message, "Leave the fight and go to 01 Other?", f.output);
  assert.equal(f.hero().room || HALL, HALL, "not moved on before the answer");
  const ask = await until("the player is asked", () => f.one.state().fightAsk && f.one.state().fightAsk.exit);
  const swings = () => f.chat().filter(x => /on the way out|as Hero A moves away/.test(x)).length;
  assert.equal(swings(), 0, "still next to the monster");
  await f.send({ type: "exitAnswer", id: ask.id, key: "go" }, f.one);
  await until("the hero is gone", () => f.hero().room === OTHER);
  assert.equal(swings(), 1);
});

test("ready to go: an item a hero already holds is not asked for again", async t => {
  const f = await table(t, { prepare: async f => {
    pack(f, { npcs: { Elder: { about: "The old keeper." } }, story: [{ id: "hello", event: "hello", map: "00 Start" },
      { id: "questions", event: "asked", after: "hello", npc: "Elder", ask: "Any questions?", doneNow: "Take the Old Map. Then go.", held: { item: "Old Map", line: "{name} has the Old Map. Go now." } }] });
    await f.dm({ type: "add", map: HALL, url: "", name: "Elder", kind: "npc", x: 0.275, y: 0.525 });
  }, state: s => { s.storyAsked = s.storyAt = "questions"; s.npcHeard = ["hello"]; s.autoStory = true; } });
  const dm = await f.screen("dm", "Test DM");
  const elder = f.one.state().tokens.find(k => k.name === "Elder");
  const ready = async () => (await f.send({ type: "npcDo", npcId: elder.id, key: "story:no-more" }, f.one));
  const lines = () => dm.messages.filter(m => m.type === "chat").map(m => m.entry.text).filter(x => /heroes are ready to go/.test(x));
  // another hero takes it first
  await f.dm({ type: "partyLoot", op: "add", name: "Old Map", qty: 1 });
  await f.sync(dm);
  await f.dm({ type: "partyTake", id: dm.state().party.items.at(-1).id, sheetId: "hero-00b" });
  await f.sync(f.one, dm);
  await ready();
  await until("told who has it", () => lines().length);
  assert.match(lines()[0], /Elder: "Hero B has the Old Map\. Go now\."$/);
  assert.equal(f.one.state().storyNow, "Hero B has the Old Map. Go now.");
});
