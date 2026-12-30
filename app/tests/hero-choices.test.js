// Run from repository root: node --test app/tests/hero-choices.test.js
// What a hero is offered is what that hero can really do: heroes of every class made by the app's own builder, and the rules
// of a fight (initiative, turns, movement, walking away, ambushes, a hit that can be answered), on a server of its own.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const Options = require("../engine/class-options-2014.js");
const Classes = require("../engine/classes-2014.js");
const Rules = require("../engine/hero-options.js");
const { HALL, fixture, sheet } = require("./darkness-kit");
const { actionHeaders, fetchTimed } = require("./server-test-kit");
const { diceEnv } = require("./seeded-dice");

test("leaving a reach, surprise, smite dice and what a quiet monster sees", () => {
  const grid = { width: 1000, height: 1000, squaresAcross: 20 }, at = (x, y = 0.525) => ({ x, y, size: 1 });
  assert.equal(Rules.leaves(at(0.275), at(0.425), at(0.225), 5, grid), true);
  assert.equal(Rules.leaves(at(0.275), at(0.275, 0.575), at(0.225), 5, grid), false, "still next to it");
  assert.equal(Rules.enters(at(0.425), at(0.325), at(0.225), 10, grid), true);
  assert.equal(Rules.surprised(12, [15, 13]), true);
  assert.equal(Rules.surprised(12, [15, null]), false, "one of them is in plain sight");
  assert.equal(Rules.surprised(12, []), false);
  assert.deepEqual([Rules.smiteDice(1), Rules.smiteDice(3), Rules.smiteDice(9)], [2, 4, 5]);
  assert.deepEqual([1, 5, 11, 17].map(Rules.beams), [1, 2, 3, 4]);
});

const GEAR = { barbarian: ["greataxe"], bard: ["rapier"], cleric: ["mace"], druid: ["quarterstaff"], fighter: ["longsword", { id: "longbow", equipped: false }, "arrows-20"], monk: ["shortsword"],
  paladin: ["longsword"], ranger: ["longbow", { id: "shortsword", equipped: false }, "arrows-20"], rogue: ["rapier", { id: "shortbow", equipped: false }, "arrows-20"], sorcerer: ["dagger"], warlock: ["dagger"], wizard: ["quarterstaff"] };
const SPELLS = { bard: ["vicious-mockery", "healing-word"], cleric: ["sacred-flame", "cure-wounds", "healing-word"], druid: ["produce-flame", "cure-wounds"],
  paladin: ["cure-wounds"], ranger: ["cure-wounds"], sorcerer: ["fire-bolt", "magic-missile"], warlock: ["eldritch-blast", "hellish-rebuke"], wizard: ["fire-bolt", "magic-missile", "shield"] };
const build = (cls, level) => ({ version: 1, ruleset: "5e-2014", race: { id: "human", choices: { language: ["Elvish"] } }, backgroundId: "acolyte", background: { languages: ["Giant", "Dwarvish"] },
  baseAbilities: { str: 16, dex: 14, con: 14, int: 14, wis: 14, cha: 14 }, advancement: Array.from({ length: level }, (_, i) => ({ classId: cls, level: i + 1 })),
  subclasses: level >= 3 ? { [cls]: Options.srdSubclasses[cls] } : {}, equipment: GEAR[cls], spells: SPELLS[cls] || [] });
const made = (id, name, cls, level, extra) => sheet(id, name, { cls, level, hp: 40, hpMax: 40, ac: 30, speed: 30, build: build(cls, level), ...extra });

const reply = async (f, a, who, screen) => {
  const r = await fetchTimed(f.base + "/api/action", { method: "POST", headers: await actionHeaders(f.base, "player", who), body: JSON.stringify({ who, role: "player", connection: screen.id, ...a }) });
  return r.status === 200 ? r.json() : {};
};
async function table(t, cls, level, { auto = true, env } = {}) {
  const f = await fixture(t, { configuration: null, env });
  if (!auto) await f.dm({ type: "autoFight", on: false });
  await f.dm({ type: "sheet", owner: "Player One", sheet: made("hero-00a", "Hero A", cls, level) });
  f.one = await f.screen("player", "Player One", "hero-00a");
  f.sync2 = () => f.sync(f.watcher, f.one);
  f.monster = async (x, y, hp = 300, extra = {}) => {
    await f.dm({ type: "add", map: HALL, url: "", name: "Grumble", kind: "monster", x, y, hpMax: hp, ...extra });
    await f.sync2();
    return f.watcher.state().tokens.filter(k => k.name === "Grumble").at(-1);
  };
  f.it = () => f.watcher.state().init[HALL];
  f.card = async targetId => { await f.sync2(); return (await reply(f, { type: "fightCard", targetId }, "Player One", f.one)).card; };
  f.do = async (key, targetId) => { const out = await reply(f, { type: "fightDo", targetId, key }, "Player One", f.one); await f.sync2(); return out; };
  f.turnTo = async id => { await f.sync2(); const up = () => f.it().order[f.it().turn].tokenId; for (let i = 0; i < 8 && up() !== id; i++) { await f.dm({ type: "initNext", map: HALL }); await f.sync2(); } assert.equal(up(), id); };
  // a fight with the hero's initiative rolled, on the hero's turn
  f.fight = async (x = 0.275, y = 0.525, hp) => {
    const m = await f.monster(x, y, hp);
    if (!f.it()) { await f.dm({ type: "initRoll", map: HALL }); await f.sync2(); }
    if (f.it().waiting) { await reply(f, { type: "initMine", sheetId: "hero-00a" }, "Player One", f.one); await f.sync2(); }
    await f.turnTo(f.token("Hero A").id);
    return m;
  };
  return f;
}

// what each class must and must not be offered, by the level it has it at
const EXPECT = {
  barbarian: { at: { 1: ["Attack with Greataxe"] }, self: {}, never: [/Cast /, /Second Wind/] },
  bard: { at: { 1: ["Attack with Rapier", "Cast Vicious Mockery"] }, self: {}, never: [/Rage/, /Divine Smite/] },
  cleric: { at: { 1: ["Attack with Mace", "Cast Sacred Flame"], 2: ["Turn Undead"] }, self: { 1: ["Heal with Cure Wounds"] }, never: [/Rage/] },
  druid: { at: { 1: ["Attack with Quarterstaff", "Cast Produce Flame"] }, self: {}, never: [/Rage/, /Turn Undead/] },
  fighter: { at: { 1: ["Attack with Longsword"] }, self: { 1: ["Second Wind"] }, never: [/Cast /, /Rage/] },
  monk: { at: { 1: ["Attack with Shortsword"] }, self: {}, never: [/Rage/, /Cast /] },
  paladin: { at: { 1: ["Attack with Longsword"], 2: ["Longsword + Divine Smite"] }, self: { 1: ["Healing touch", "Divine Sense"] }, never: [/Rage/] },
  ranger: { at: { 1: ["Attack with Longbow"] }, self: {}, never: [/Rage/] },
  rogue: { at: { 1: ["Attack with Rapier"] }, self: {}, never: [/Cast /, /Rage/] },
  sorcerer: { at: { 1: ["Cast Fire Bolt", "Cast Magic Missile"] }, self: {}, never: [/Rage/, /Cast Shield/] },
  warlock: { at: { 1: ["Cast Eldritch Blast"] }, self: {}, never: [/Rage/, /Rebuke/] },
  wizard: { at: { 1: ["Attack with Quarterstaff", "Cast Fire Bolt"] }, self: {}, never: [/Rage/, /Cast Shield/] }
};

test("every class, at low and high levels, is offered its own things and nobody else's", async t => {
  const f = await table(t, "fighter", 1, { auto: false });
  const m = await f.monster(0.275, 0.525);
  assert.equal(Classes.listClasses().length, Object.keys(EXPECT).length);
  for (const [cls, want] of Object.entries(EXPECT)) for (const level of [1, 2, 3, 5, 11, 20]) {
    await f.dm({ type: "sheet", owner: "Player One", sheet: made("hero-00a", "Hero A", cls, level) });
    const foe = await f.card(m.id), self = await f.card();
    assert.ok(foe && self, cls + " " + level);
    const on = card => card.choices.map(c => c.label), all = [...on(foe), ...on(self)];
    for (const [from, labels] of Object.entries(want.at)) if (level >= Number(from)) for (const l of labels) assert.ok(on(foe).includes(l), `${cls} ${level}: ${l} in ${on(foe).join(" | ")}`);
    for (const [from, labels] of Object.entries(want.self)) if (level >= Number(from)) for (const l of labels) assert.ok(on(self).includes(l) || l === "Second Wind" || /Heal|Healing/.test(l), `${cls} ${level}: ${l} in ${on(self).join(" | ")}`);
    for (const never of want.never) assert.ok(!all.some(l => never.test(l)), `${cls} ${level} must not be offered ${never}: ${all.join(" | ")}`);
    if (level === 1) assert.ok(!all.some(l => /Divine Smite|Wild swing|Action Surge|Turn Undead/.test(l)), `${cls} 1 is offered a later thing: ${all.join(" | ")}`);
    assert.ok(on(self).includes("Search (Perception)") && on(self).includes("Sneak"), cls + " can look and creep");
    assert.ok(!on(self).includes("Dodge"), "no turn actions outside a fight");
    assert.ok([...foe.choices, ...self.choices].every(c => !c.off || /Too far|Move |You have no|in the way|loading|None left until you rest|No \w[\w ]* left\.|Not yet\. |It cannot be |Only animals |Already tried/.test(c.off)), "nothing greyed out that teaches nothing: " + [...foe.choices, ...self.choices].filter(c => c.off).map(c => c.label + " = " + c.off).join(" | "));
  }
});

test("a fight asks the player to roll, offers nothing until then, and keeps to the turn", async t => {
  const f = await table(t, "fighter", 2);
  const m = await f.monster(0.275, 0.525);
  assert.ok(f.it().waiting, "the hero's own roll is waited for");
  assert.equal(f.one.state().fightAsk.roll.sheetId, "hero-00a");
  assert.ok(f.watcher.state().dmAsks.some(a => a.map === HALL), "the DM is told a fight started");
  const before = await f.card(m.id);
  assert.deepEqual([before.note, before.choices], ["Roll initiative first!", []]);
  const move = await reply(f, { type: "move", id: f.token("Hero A").id, x: 0.225, y: 0.625 }, "Player One", f.one);
  assert.equal(move.message, "Roll initiative first!");
  await reply(f, { type: "initMine", sheetId: "hero-00a" }, "Player One", f.one);
  await f.turnTo(f.token("Hero A").id);
  assert.equal(f.one.state().fightAsk, undefined);
  const far = await reply(f, { type: "move", id: f.token("Hero A").id, x: 0.825, y: 0.525 }, "Player One", f.one);
  assert.match(far.message, /only move|no movement/);
  const self = await f.card();
  assert.ok(self.choices.some(c => c.label === "Dodge"));
  assert.ok(!self.choices.some(c => c.label === "Action Surge"), "only once the big thing is used");
  await f.do("atk:0", m.id);
  const after = await f.card(m.id);
  assert.ok(!after.choices.some(c => c.key === "atk:0"), "the big thing is spent");
  assert.ok((await f.card()).choices.some(c => c.label === "Action Surge"));
});

test("walking out of reach is swung at by itself, and Disengage stops it", async t => {
  const f = await table(t, "rogue", 2);
  await f.fight();
  const rolls = () => f.one.messages.filter(m => m.type === "chat" && /as Hero A moves away|on the way out/.test(m.entry.text)).length;
  await reply(f, { type: "move", id: f.token("Hero A").id, x: 0.125, y: 0.525 }, "Player One", f.one);
  await f.sync2();
  assert.equal(rolls(), 1, "one swing as the hero leaves");
  await f.dm({ type: "initNext", map: HALL });
  await f.turnTo(f.token("Hero A").id);
  await f.dm({ type: "move", id: f.token("Hero A").id, x: 0.225, y: 0.525, drag: true });
  const card = await f.card(), step = card.choices.find(c => c.label === "Disengage: step away safely");
  assert.ok(step, card.note + " " + card.choices.map(c => c.label).join(" | "));
  await f.do(step.key);
  await reply(f, { type: "move", id: f.token("Hero A").id, x: 0.125, y: 0.525 }, "Player One", f.one);
  await f.sync2();
  assert.equal(rolls(), 1, "no swing after stepping away safely");
});

test("a rogue is asked about a hit before it lands", async t => {
  // the hero's armor comes from its build, so typing a lower one changes nothing, and left to chance the monster could miss
  // turn after turn: every d20 of this server shows 15, a hit and not a critical one
  const f = await table(t, "rogue", 5, { env: diceEnv(1, { 20: 15 }) });
  const m = await f.fight();
  await f.turnTo(m.id);
  await f.dm({ type: "monsterGo", map: HALL });
  await f.sync2();
  const ask = f.one.state().fightAsk.defend;
  assert.deepEqual(ask.options.map(o => o.label), ["Uncanny Dodge", "Take the hit"]);
  const hp = f.watcher.state().sheets.find(s => s.id === "hero-00a").hp;
  await reply(f, { type: "fightDefend", id: ask.id, key: "uncanny" }, "Player One", f.one);
  await f.sync2();
  assert.ok(f.watcher.state().sheets.find(s => s.id === "hero-00a").hp < hp);
  assert.equal(f.one.state().fightAsk, undefined);
});

test("a hidden monster lying in wait is not sent to the player, and springs when the hero walks into its range", async t => {
  const f = await table(t, "fighter", 1);
  const m = await f.monster(0.825, 0.525);
  await f.dm({ type: "initEnd", map: HALL });
  await f.dm({ type: "update", id: m.id, ambush: true });
  await f.sync2();
  assert.ok(!f.one.state().tokens.some(k => k.id === m.id), "the player is not sent it");
  assert.equal(f.it(), undefined);
  await f.dm({ type: "chat", text: "quiet" });
  for (const x of [0.425, 0.625, 0.775]) { await f.move("Hero A", x, 0.525); await f.sync2(); if (f.it()) break; }
  assert.equal(f.watcher.state().tokens.find(k => k.id === m.id).hidden, false, "it is seen: spotted or sprung");
});

test("a downed hero rolls to hang on, and the DM can press it for them", async t => {
  const f = await table(t, "fighter", 1);
  await f.fight();
  await f.dm({ type: "sheetPatch", id: "hero-00a", patch: { hp: 0 } });
  await f.dm({ type: "initNext", map: HALL });
  await f.turnTo(f.token("Hero A").id);
  const card = await f.card();
  assert.deepEqual(card.choices.map(c => c.key), ["death"], card.note + " " + JSON.stringify([f.watcher.state().sheets.find(s => s.id === "hero-00a").death, f.it().order[f.it().turn]]));
  const ask = f.watcher.state().dmAsks.find(a => a.death === "hero-00a");
  assert.ok(ask, "the DM is told");
  await f.dm({ type: "fightSeen", id: ask.id });
  await f.sync2();
  const d = f.watcher.state().sheets.find(s => s.id === "hero-00a");
  assert.ok(d.hp > 0 || d.death.s + d.death.f >= 1);
});

test("a death save the player rolls takes the DM's button away, so no second one is rolled for the same turn", async t => {
  const f = await table(t, "fighter", 1), asks = () => (f.watcher.state().dmAsks || []).filter(a => a.death === "hero-00a");
  await f.fight();
  await f.dm({ type: "sheetPatch", id: "hero-00a", patch: { hp: 0 } });
  await f.dm({ type: "initNext", map: HALL });
  await f.turnTo(f.token("Hero A").id);
  assert.equal(asks().length, 1, "the DM is told");
  const old = asks()[0];
  await reply(f, { type: "sheetPatch", id: "hero-00a", patch: { "death.s": 1, "death.f": 0 } }, "Player One", f.one); // what the player's screen sends after its roll
  await f.sync2();
  assert.deepEqual(asks(), []);
  await f.dm({ type: "fightSeen", id: old.id }); // a press that crossed with it rolls nothing
  await f.sync2();
  assert.deepEqual(f.watcher.state().sheets.find(s => s.id === "hero-00a").death, { s: 1, f: 0 });
});

test("the DM is not asked twice for one hero's death save, nor for a hero who is up again", async t => {
  const f = await table(t, "fighter", 1), asks = () => (f.watcher.state().dmAsks || []).filter(a => a.death === "hero-00a");
  await f.fight();
  await f.dm({ type: "sheetPatch", id: "hero-00a", patch: { hp: 0 } });
  await f.dm({ type: "initNext", map: HALL });
  await f.turnTo(f.token("Hero A").id);
  await f.dm({ type: "initNext", map: HALL }); // nobody rolled
  await f.turnTo(f.token("Hero A").id);
  assert.equal(asks().length, 1);
  await f.dm({ type: "sheetHp", id: "hero-00a", mode: "heal", amount: 3 });
  await f.sync2();
  assert.deepEqual(asks(), []);
});
