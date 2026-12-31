// Run from repository root: node --test app/tests/xp-levels.test.js
// Experience and levels with no DM at the table, through the server: what a fight won gives and to whom, the thresholds,
// a hero's own level-up (the plan, the choices, two levels at once, never another player's hero), and "Add from the
// rulebooks" (from the lists, by hand, remove, counters, a spell that can be cast).
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const Ledger = require("../engine/party-ledger.js");
const { HALL, OTHER, fixture, sheet, until } = require("./darkness-kit");
const { actionHeaders, fetchTimed, forgetDM } = require("./server-test-kit");

const FAST = { AUTO_STEP_MS: "100", AUTO_GONE_MS: "300", AUTO_ANSWER_MS: "1200", AUTO_TURN_MS: "1500" };
const SCORES = { str: 16, dex: 14, con: 14, int: 10, wis: 12, cha: 8 };
// a hand-filled hero: the sheet a player typed, with its class list
const hand = (id, name, cls, level, extra = {}) => sheet(id, name, { cls: cls[0].toUpperCase() + cls.slice(1) + " " + level, classes: [{ classId: cls, level }], level, hp: 30, hpMax: 30, hitDice: level + "d10", abil: { ...SCORES },
  skills: { Athletics: 1, Stealth: 1 }, attacks: [{ name: "Longsword", hit: 5, dmg: "1d8+3" }], features: "Typed by the player.", spells: "", ...extra });

// a table whose DM sets the scene and leaves: only players' screens stay
// xp: { heroId: points }, written into the saved game (experience is the hero's own: a sheet sent from a screen cannot set it)
async function table(t, { heroes, state, prepare, env, xp } = {}) {
  const f = await fixture(t, { configuration: null, env: { ...FAST, ...env } });
  for (const [i, h] of (heroes || []).entries()) await f.dm({ type: "sheet", owner: i === 0 ? "Player One" : i === 1 ? "Player Two" : "Player Three", sheet: h });
  if (prepare) await prepare(f);
  const saved = await f.saved();
  await f.stop();
  for (const [id, n] of Object.entries(xp || {})) saved.sheets.find(x => x.id === id).xp = n;
  if (state) state(saved);
  fs.writeFileSync(f.file, JSON.stringify(saved));
  forgetDM(f.base);
  await f.start();
  f.one = await f.screen("player", "Player One", "hero-00a");
  f.two = await f.screen("player", "Player Two", "hero-00b");
  f.send = async (a, screen = f.one) => {
    const r = await fetchTimed(f.base + "/api/action", { method: "POST", headers: await actionHeaders(f.base, "player", screen.name), body: JSON.stringify({ who: screen.name, role: "player", connection: screen.id, ...a }) });
    return r.status === 200 ? r.json() : { status: r.status, text: await r.text() };
  };
  f.sheetOf = id => f.one.state().sheets.find(s => s.id === id);
  f.tokenOf = id => f.one.state().tokens.find(k => k.sheetId === id);
  f.chat = () => [...f.one.hello.state.chat, ...f.one.messages.filter(m => m.type === "chat").map(m => m.entry)].map(e => e.text || e.label || "");
  return f;
}
const look = async f => { const own = f.tokenOf("hero-00a"); await f.send({ type: "move", id: own.id, x: own.x, y: own.y }); }; // the game looks round at the first thing a player does
const myTurn = f => until("it is Hero A's turn", () => { const it = f.one.state().init[HALL], o = it && !it.waiting && it.order[it.turn]; return o && o.tokenId === f.tokenOf("hero-00a").id; }, 40000);
const sheetOfState = (s, id) => s.sheets.find(x => x.id === id);

test("the experience each level starts at is the rulebook's table, and a level is ready exactly at its number", () => {
  assert.deepEqual([...Ledger.XP_LEVELS], [0, 300, 900, 2700, 6500, 14000, 23000, 34000, 48000, 64000, 85000, 100000, 120000, 140000, 165000, 195000, 225000, 265000, 305000, 355000]);
  for (let level = 1; level < 20; level++) {
    const at = Ledger.XP_LEVELS[level];
    assert.equal(Ledger.xpView({ level, xp: at - 1 }).ready, false, `level ${level}: one point short`);
    assert.deepEqual(Ledger.xpView({ level, xp: at - 1 }).need, 1);
    assert.equal(Ledger.xpView({ level, xp: at }).ready, true, `level ${level}: at ${at}`);
  }
  assert.equal(Ledger.xpView({ level: 20, xp: 999999 }).ready, false, "level 20 is the last");
  assert.equal(Ledger.xpView({ level: 3 }), null, "a hero that was never given experience is not asked");
});

test("a fight won with no DM: every hero in the game gets the same share, down or on another map, and nothing else on a sheet changes", async t => {
  const f = await table(t, {
    heroes: [hand("hero-00a", "Hero A", "fighter", 5, { attacks: [{ name: "Longsword", hit: 30, dmg: "1d8+3" }] }), hand("hero-00b", "Hero B", "fighter", 3), hand("hero-00c", "Hero C", "rogue", 4), hand("hero-00d", "Hero D", "wizard", 2), hand("hero-00e", "Hero E", "cleric", 1)],
    prepare: async f => { await f.dm({ type: "add", map: HALL, url: "", name: "Grumble", kind: "monster", x: 0.275, y: 0.525, hpMax: 100 }); },
    state: s => {
      s.tokens.find(k => k.name === "Grumble").hp = 1;
      sheetOfState(s, "hero-00b").xp = 2600;                                  // 100 short of level 4
      Object.assign(sheetOfState(s, "hero-00c"), { hp: 0, death: { s: 3, f: 0 }, xp: 3000 }); // down
      s.tokens.find(k => k.sheetId === "hero-00d").map = OTHER;                // in another room
      s.tokens = s.tokens.filter(k => k.sheetId !== "hero-00e");               // on no map: not in the game yet
    } });
  const before = Object.fromEntries(f.one.state().sheets.map(s => [s.id, JSON.parse(JSON.stringify(s))]));
  await look(f);
  await until("the fight is waiting for a roll", () => f.one.state().init[HALL]);
  await f.send({ type: "initMine", sheetId: "hero-00a" });
  const m = () => f.one.state().tokens.find(k => k.name === "Grumble");
  for (let i = 0; i < 80 && f.one.state().init[HALL]; i++) {
    const it = f.one.state().init[HALL], o = it && !it.waiting && it.order[it.turn];
    if (o && o.tokenId === f.tokenOf("hero-00a").id) {
      const card = (await f.send({ type: "fightCard", targetId: m().id })).card, hit = card && card.choices.find(c => /Longsword/.test(c.label) && !c.off);
      if (hit) await f.send({ type: "fightDo", targetId: m().id, key: hit.key });
    }
    await new Promise(r => setTimeout(r, 150));
  }
  await until("experience is given", () => f.chat().some(x => /Every hero gets \d+ experience/.test(x)), 20000);
  // a monster of 100 hit points is worth 450: four heroes are in the game, each gets 112 (the half points are dropped)
  assert.ok(f.chat().includes("Every hero gets 112 experience points."), f.chat().slice(-6).join(" | "));
  const xp = id => f.sheetOf(id).xp;
  assert.equal(xp("hero-00a"), 6500 + 112, "a hero never given experience starts from where its level starts");
  assert.equal(xp("hero-00b"), 2600 + 112);
  assert.equal(xp("hero-00c"), 3000 + 112, "a hero who is down gets its share");
  assert.equal(xp("hero-00d"), 300 + 112, "a hero in another room gets its share");
  assert.equal(xp("hero-00e"), undefined, "a hero on no map is not in the game");
  // the right hero, and only that one, is told it can level up; nobody's level moved by itself
  assert.ok(f.chat().includes("⭐ Hero B has enough experience to level up!"));
  assert.deepEqual(["a", "b", "c", "d"].map(k => Ledger.xpView(f.sheetOf("hero-00" + k)).ready), [false, true, false, false]);
  for (const [id, was] of Object.entries(before)) {
    const now = f.sheetOf(id);
    for (const k of ["name", "level", "cls", "classes", "hpMax", "features", "attacks", "abil", "skills", "owner", "hitDice"]) assert.deepEqual(now[k], was[k], `${id} ${k} is as it was`);
  }
  // given once: nothing more arrives for the same monster
  await new Promise(r => setTimeout(r, 1500));
  assert.equal(f.chat().filter(x => /Every hero gets/.test(x)).length, 1);
  assert.equal(xp("hero-00b"), 2712);
});

test("a hero's own level-up: the plan first, then the level with the player's picks; other heroes are untouched, and it is given once", async t => {
  const f = await table(t, { heroes: [hand("hero-00a", "Hero A", "fighter", 3, { features: "Typed by the player.\nChampion: Improved Critical\nDefense" }), hand("hero-00b", "Hero B", "fighter", 3)], xp: { "hero-00a": 2700, "hero-00b": 2700 } });
  const other = JSON.stringify(f.sheetOf("hero-00b"));
  const plan = (await f.send({ type: "levelMine", sheetId: "hero-00a", preview: true })).plan;
  assert.equal(plan.to, 4); assert.equal(plan.kind, "hand"); assert.deepEqual(plan.hp, { die: 10, gain: 8, from: 30, to: 38 });
  assert.deepEqual(plan.choices.map(c => c.kind), ["asi"], "the path and fighting style its own words name are not asked again");
  assert.equal(f.sheetOf("hero-00a").level, 3, "looking changes nothing");
  const done = await f.send({ type: "levelMine", sheetId: "hero-00a", picks: { asi: { asi: { dex: 2 } } } });
  assert.equal(done.level, 4); assert.equal(done.again, false);
  assert.match(done.message, /^Hero A is now level 4: HP 30 → 38, proficiency \+2\./);
  await until("the sheet arrives", () => f.sheetOf("hero-00a").level === 4);
  const now = f.sheetOf("hero-00a");
  assert.deepEqual([now.abil.dex, now.hpMax, now.hp, now.hitDice, now.cls, now.xp], [16, 38, 38, "4d10", "Fighter 4", 2700]);
  assert.deepEqual(now.classes, [{ classId: "fighter", level: 4 }]);
  assert.match(now.features, /^Typed by the player\.\nChampion: Improved Critical\nDefense\nFighter 4:\nAbility scores: Dexterity \+2/, "what the player typed stays, the level is written under it");
  assert.equal(now.owner, "Player One");
  assert.ok(f.chat().includes("Hero A gains a level!"));
  assert.equal(JSON.stringify(f.sheetOf("hero-00b")), other, "the other hero is as it was");
  // once: the experience is for one level
  assert.deepEqual(await f.send({ type: "levelMine", sheetId: "hero-00a" }), { message: "You cannot level up yet." });
  assert.equal(f.sheetOf("hero-00a").level, 4);
  // another player's hero is not theirs to level, to look at the plan of, or to add to
  assert.deepEqual(await f.send({ type: "levelMine", sheetId: "hero-00b" }), { message: "You cannot level up yet." });
  assert.deepEqual(await f.send({ type: "levelMine", sheetId: "hero-00b", preview: true }), { message: "You cannot level up yet." });
  const refused = await f.send({ type: "sheetAdd", id: "hero-00b", op: "add", entry: { ref: "feat:grappler" } });
  assert.ok(refused.status >= 400 && /another player's hero/.test(refused.text), JSON.stringify(refused));
  assert.equal(JSON.stringify(f.sheetOf("hero-00b")), other);
  // its own player can, with a DM's screen open as well: no DM step is in the way
  await f.screen("dm", "Idle DM");
  assert.equal((await f.send({ type: "levelMine", sheetId: "hero-00b" }, f.two)).level, 4);
});

test("experience for two levels: one level at a time, the second offered at once; the new feature is on the card in a fight", async t => {
  const f = await table(t, { heroes: [hand("hero-00a", "Hero A", "fighter", 1, { hp: 60, hpMax: 60, hitDice: "1d10" }), sheet("hero-00b", "Hero B")], xp: { "hero-00a": 900 }, // (hit points enough that the monster cannot knock the hero down first: then the card has nothing but the death save)
    prepare: async f => { await f.dm({ type: "add", map: HALL, url: "", name: "Grumble", kind: "monster", x: 0.275, y: 0.525, hpMax: 5000 }); }, env: { AUTO_TURN_MS: "8000" } });
  await look(f);
  await until("the fight is waiting for a roll", () => f.one.state().init[HALL]);
  await f.send({ type: "initMine", sheetId: "hero-00a" });
  await myTurn(f);
  const own = () => f.send({ type: "fightCard", targetId: f.tokenOf("hero-00a").id });
  // the action is used first: a second one is what Action Surge gives
  const dodge = (await own()).card.choices.find(c => c.label === "Dodge");
  await f.send({ type: "fightDo", targetId: f.tokenOf("hero-00a").id, key: dodge.key });
  assert.ok(!(await own()).card.choices.some(c => /Action Surge/.test(c.label)));
  const first = await f.send({ type: "levelMine", sheetId: "hero-00a" });
  assert.deepEqual([first.level, first.again], [2, true]);
  assert.match(first.message, /New: Action Surge\./);
  { const card = (await own()).card; assert.ok(card.choices.some(c => /Action Surge/.test(c.label)), "Action Surge is a button at once: " + card.choices.map(c => c.label).join(" | ")); }
  const second = await f.send({ type: "levelMine", sheetId: "hero-00a" });
  assert.deepEqual([second.level, second.again], [3, false]);
  await until("the sheet arrives", () => f.sheetOf("hero-00a").level === 3);
  const now = f.sheetOf("hero-00a");
  assert.equal(now.growth.subclasses.fighter, "champion", "the path was chosen for the player who did not choose");
  assert.match(now.features, /^Typed by the player\.\nFighter 2:\nAction Surge \(1 \/ short or long rest\): [^\n]+\nFighting style: Defense\n[^\n]+\nFighter 3:\nImproved Critical: [^\n]+\nPath: Champion$/, "each level under its own heading, with the fighting style the sheet never had");
  assert.equal(now.hpMax, 60 + 8 + 8);
  assert.deepEqual(await f.send({ type: "levelMine", sheetId: "hero-00a" }), { message: "You cannot level up yet." });
});

test("a builder's hero levels through its build: the choices land in the build and the sheet is derived again", async t => {
  const build = { version: 1, ruleset: "5e-2014", race: { id: "human", choices: { language: ["Elvish"] } }, backgroundId: "acolyte", background: { languages: ["Giant", "Dwarvish"] },
    baseAbilities: { str: 8, dex: 14, con: 14, int: 10, wis: 12, cha: 16 }, advancement: [{ classId: "sorcerer", level: 1 }, { classId: "sorcerer", level: 2 }], subclasses: { sorcerer: "draconic" },
    equipment: ["dagger"], spells: ["fire-bolt", "light", "mage-hand", "prestidigitation", "magic-missile", "shield", "sleep"].map(id => ({ id, classId: "sorcerer" })) };
  const f = await table(t, { heroes: [sheet("hero-00a", "Hero A", { cls: "sorcerer", level: 2, build }), sheet("hero-00b", "Hero B")], xp: { "hero-00a": 900 } });
  const plan = (await f.send({ type: "levelMine", sheetId: "hero-00a", preview: true })).plan;
  assert.equal(plan.kind, "build");
  assert.deepEqual(plan.choices.map(c => [c.kind, c.count]), [["metamagic", 2], ["spell", 1]]);
  assert.deepEqual(plan.slots.to, ["1st level: 4", "2nd level: 2"]);
  const done = await f.send({ type: "levelMine", sheetId: "hero-00a", picks: { "option:metamagic": ["twinned-spell", "quickened-spell"], spells: ["scorching-ray"] } });
  assert.equal(done.level, 3);
  await until("the sheet arrives", () => f.sheetOf("hero-00a").level === 3);
  const now = f.sheetOf("hero-00a");
  assert.equal(now.build.advancement.length, 3);
  assert.deepEqual(now.build.choices.options.sorcerer.metamagic, ["twinned-spell", "quickened-spell"]);
  assert.ok(now.build.spells.some(s => s.id === "scorching-ray"));
  assert.match(now.features, /Metamagic/); assert.match(now.spells, /Scorching Ray/);
  assert.equal(now.growth, undefined, "a built hero keeps everything in its build");
});

test("add from the rulebooks: from the lists and by hand, onto the right part of the sheet, with a counter, castable, and removable", async t => {
  const f = await table(t, { heroes: [hand("hero-00a", "Hero A", "fighter", 3), sheet("hero-00b", "Hero B")],
    prepare: async f => { await f.dm({ type: "add", map: HALL, url: "", name: "Grumble", kind: "monster", x: 0.275, y: 0.525, hpMax: 5000 }); }, env: { AUTO_TURN_MS: "8000" } });
  const add = (entry) => f.send({ type: "sheetAdd", id: "hero-00a", op: "add", entry });
  const options = (await f.send({ type: "sheetAdd", id: "hero-00a", op: "options" })).options;
  for (const kind of ["feature", "feat", "spell", "skill", "language"]) assert.ok(options.list.some(o => o.kind === kind), kind + " can be added");
  assert.ok(options.list.some(o => o.ref === "feature:fighter:champion:improved-critical" && o.note), "the features of its class and their paths, each with its line");
  assert.deepEqual(options.added, []);
  // a feat from the lists, a spell from the lists (a fighter: once per long rest), a skill, a language
  assert.match((await add({ ref: "feat:grappler" })).message, /Grappler was added: see Features & Traits/);
  assert.match((await add({ ref: "spell:magic-missile" })).message, /Magic Missile was added: see .*Spells/);
  await add({ ref: "skill:Perception" }); await add({ ref: "language:Elvish" });
  // by hand, from a book the table owns: a feature with uses, a spell with a level
  const byHand = await add({ kind: "feature", name: "Storm Step", note: "Move 30 feet as a bonus action.", uses: { max: 2, recharge: "long-rest" } });
  assert.equal(byHand.done, true);
  await add({ kind: "spell", name: "Ember Lash", note: "A whip of fire: 2d6 fire damage to one creature within 30 feet.", level: 1 });
  assert.deepEqual((await add({ kind: "feature", name: "" })).done, undefined, "nothing without a name");
  await until("the sheet arrives", () => /Storm Step/.test(f.sheetOf("hero-00a").features));
  const now = f.sheetOf("hero-00a");
  assert.match(now.features, /Grappler/); assert.match(now.features, /Storm Step \(2 \/ long rest\): Move 30 feet as a bonus action\./);
  assert.match(now.spells, /Magic Missile/); assert.match(now.spells, /Ember Lash/);
  assert.equal(now.skills.Perception, 1); assert.match(now.profs, /Elvish/);
  assert.equal(now.features.split("\n")[0], "Typed by the player.");
  assert.deepEqual(byHand.added.map(x => x.name).sort(), ["Language: Elvish", "Grappler", "Magic Missile", "Skill: Perception", "Storm Step"].sort());
  // counters: the feature's uses are counted on the sheet, used and given back, and a long rest restores them
  const key = byHand.added.find(x => x.name === "Storm Step").key.replace(/^feature:/, "feature:");
  const Spells = require("../engine/hero-spells.js"), Build = require("../engine/build-sheet.js");
  const srd = Object.fromEntries(["weapons", "armor", "gear", "tools", "packs", "magic-items", "spells", "feats", "conditions"].map(n => [n, require("../catalogs/srd-5.1/" + n + ".json")]));
  const trackers = Build.trackers(Spells.derivedOf(now, Build.catalogsFor(srd, [])));
  assert.ok(trackers.some(t => t.name === "Storm Step" && t.max === 2), JSON.stringify(trackers.map(t => t.name)) + key);
  assert.ok(trackers.some(t => t.name === "Magic Missile" && t.max === 1), "a spell a fighter added is cast once per long rest");
  const step = trackers.find(t => t.name === "Storm Step");
  await f.send({ type: "sheetPatch", id: "hero-00a", patch: { ["play.used." + step.key]: 1 } });
  await until("the use is counted on the sheet", () => ((f.sheetOf("hero-00a").play || {}).used || {})[step.key] === 1);
  // the added spells are spell buttons in a fight
  await look(f);
  await until("the fight is waiting for a roll", () => f.one.state().init[HALL]);
  await f.send({ type: "initMine", sheetId: "hero-00a" });
  await myTurn(f);
  const monster = f.one.state().tokens.find(k => k.name === "Grumble");
  const card = (await f.send({ type: "fightCard", targetId: monster.id })).card;
  assert.ok(card.choices.some(c => /Magic Missile/.test(c.label)), card.choices.map(c => c.label).join(" | "));
  assert.ok(card.choices.some(c => /Ember Lash/.test(c.label)), card.choices.map(c => c.label).join(" | "));
  // remove: what was added goes, what the player typed stays
  const all = (await f.send({ type: "sheetAdd", id: "hero-00a", op: "options" })).options.added;
  for (const x of all) assert.equal((await f.send({ type: "sheetAdd", id: "hero-00a", op: "remove", key: x.key })).done, true, x.name);
  await until("the sheet arrives", () => !/Storm Step/.test(f.sheetOf("hero-00a").features) && !/Added:/.test(f.sheetOf("hero-00a").spells || ""));
  const after = f.sheetOf("hero-00a");
  assert.equal(after.features.trim(), "Typed by the player."); assert.equal((after.spells || "").trim(), "");
  assert.ok(!after.skills.Perception); assert.ok(!/Elvish/.test(after.profs || ""));
  assert.deepEqual((await f.send({ type: "sheetAdd", id: "hero-00a", op: "options" })).options.added, []);
});

test("what a hero chose and added survives the sheet being saved from a screen, and the game being closed and opened", async t => {
  const f = await table(t, { heroes: [hand("hero-00a", "Hero A", "rogue", 2), sheet("hero-00b", "Hero B")], xp: { "hero-00a": 900 } });
  await f.send({ type: "levelMine", sheetId: "hero-00a", picks: { subclass: ["assassin"] } });
  await f.send({ type: "sheetAdd", id: "hero-00a", op: "add", entry: { kind: "feature", name: "Storm Step", uses: { max: 1, recharge: "long-rest" } } });
  await until("the sheet arrives", () => /Storm Step/.test(f.sheetOf("hero-00a").features));
  const grown = f.sheetOf("hero-00a").growth;
  assert.equal(grown.subclasses.rogue, "assassin");
  // the sheet saved whole from its player's screen, without the record or with a made-up one: the stored one is kept
  const mine = f.sheetOf("hero-00a");
  await f.send({ type: "sheet", sheet: { ...mine, notes: "a note", growth: { subclasses: { rogue: "thief" }, features: [{ name: "Wish at will" }] } } });
  await until("the note arrives", () => f.sheetOf("hero-00a").notes === "a note");
  assert.deepEqual(f.sheetOf("hero-00a").growth, grown);
  const { growth, ...bare } = f.sheetOf("hero-00a");
  await f.send({ type: "sheet", sheet: { ...bare, notes: "another" } });
  await until("the note arrives", () => f.sheetOf("hero-00a").notes === "another");
  assert.deepEqual(f.sheetOf("hero-00a").growth, grown);
  await f.restart();
  assert.deepEqual(f.watcher.state().sheets.find(s => s.id === "hero-00a").growth, grown);
});

test("a subclass the sheet names in its own words is in force in a fight: a Moon druid's stronger beast forms", async t => {
  const f = await table(t, { heroes: [hand("hero-00a", "Hero A", "druid", 2, { features: "Circle of the Moon", spellAbil: "wis" }), hand("hero-00b", "Hero B", "druid", 2, { features: "Wild Shape" })],
    prepare: async f => { await f.dm({ type: "add", map: HALL, url: "", name: "Grumble", kind: "monster", x: 0.275, y: 0.525, hpMax: 5000 }); }, env: { AUTO_TURN_MS: "8000" } });
  await look(f);
  await until("the fight is waiting for a roll", () => f.one.state().init[HALL]);
  await f.send({ type: "initMine", sheetId: "hero-00a" }); await f.send({ type: "initMine", sheetId: "hero-00b" }, f.two);
  await myTurn(f);
  const forms = (await f.send({ type: "fightCard", targetId: f.tokenOf("hero-00a").id })).card.choices.filter(c => /^Turn into/.test(c.label)).map(c => c.label);
  assert.deepEqual(forms, ["Turn into a Cat", "Turn into a Wolf", "Turn into a Boar", "Turn into a Black Bear", "Turn into a Warhorse", "Turn into a Brown Bear", "Turn into a Dire Wolf"], "challenge 1 and lower, nothing that flies");
  // the other druid, of no such circle, has the three small ones when its turn comes
  await until("it is Hero B's turn", () => { const it = f.two.state().init[HALL], o = it && !it.waiting && it.order[it.turn]; return o && o.tokenId === f.two.state().tokens.find(k => k.sheetId === "hero-00b").id; }, 40000);
  const plain = (await f.send({ type: "fightCard", targetId: f.two.state().tokens.find(k => k.sheetId === "hero-00b").id }, f.two)).card.choices.filter(c => /^Turn into/.test(c.label)).map(c => c.label);
  assert.deepEqual(plain, ["Turn into a Cat", "Turn into a Wolf", "Turn into a Boar"]);
});

test("a level the party was given waits for the player: the hero can level up without the points, once for each level owed", () => {
  const L = require("../engine/party-ledger.js");
  assert.equal(L.xpView({ level: 4 }), null);
  assert.deepEqual(L.xpView({ level: 4, levelsOwed: 2 }), { xp: 2700, level: 4, next: 6500, need: 0, ready: true, owed: 2 });
  assert.equal(L.xpView({ level: 20, levelsOwed: 1 }), null);
  assert.deepEqual(L.sheetFields({ levelsOwed: 2 }), { levelsOwed: 2 });
  assert.deepEqual(L.sheetFields({ levelsOwed: 0 }), {});
});
