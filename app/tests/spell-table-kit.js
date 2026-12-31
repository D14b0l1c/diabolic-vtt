// Two heroes, monsters and a fight on a running server, for the tests of spells: spell-areas.test.js and spell-zones.test.js.
"use strict";
const assert = require("node:assert/strict");
const { HALL, fixture, sheet } = require("./darkness-kit.js");
const { actionHeaders, fetchTimed } = require("./server-test-kit.js");
const { diceEnv } = require("./seeded-dice.js");
const Options = require("../engine/class-options-2014.js");

// A square is 0.05 wide. Hero A, the caster, stands at (0.225, 0.525); Hero B is put where a test wants it. Every d20 shows 3 (a
// saving throw that fails), every d6 a 3, every d8 a 5.
const WIZARD = { cls: "Wizard", level: 9, hp: 50, hpMax: 50, ac: 14, speed: 30, abil: { str: 10, dex: 14, con: 14, int: 18, wis: 10, cha: 10 },
  spells: "Spell slots: four level 1, three level 2, three level 3, three level 4, one level 5. Fire Bolt, Burning Hands, Thunderwave, Sleep, Fireball, Lightning Bolt, Ice Storm, Cone of Cold, Web",
  attacks: [{ name: "Longsword", hit: 20, dmg: "1d8+3 slashing" }, { name: "Longsword +1", hit: 20, dmg: "1d8+3 slashing" }] };
async function table(t, { hero = WIZARD, other = {}, d20 = 3, walls = null, fight = true, build, dice = {} } = {}) {
  const f = await fixture(t, { configuration: walls, env: diceEnv(1, { 20: d20, 6: 3, 8: 5, ...dice }) });
  await f.dm({ type: "sheet", owner: "Player One", sheet: sheet("hero-00a", "Hero A", { ...hero, ...(build ? { build } : {}) }) });
  await f.dm({ type: "sheet", owner: "Player Two", sheet: sheet("hero-00b", "Hero B", { level: 9, hp: 90, hpMax: 90, abil: { str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10 }, ...other }) });
  f.one = await f.screen("player", "Player One", "hero-00a");
  f.now = () => f.sync(f.watcher, f.one);
  f.as = async a => { await f.dm({ map: HALL, ...a }); await f.now(); };
  f.send = async a => {
    const r = await fetchTimed(f.base + "/api/action", { method: "POST", headers: await actionHeaders(f.base, "player", "Player One"), body: JSON.stringify({ who: "Player One", role: "player", connection: f.one.id, ...a }) });
    const out = r.status === 200 ? await r.json() : { status: r.status };
    await f.now(); return out;
  };
  f.id = name => f.token(name).id;
  f.card = async name => (await f.send({ type: "fightCard", targetId: f.id(name) })).card;
  f.choice = async (label, name) => (await f.card(name)).choices.find(c => c.label === label);
  f.key = async (label, name) => { const c = await f.choice(label, name); assert.ok(c && !c.off, `${label} at ${name}: ${c ? c.off : "not offered"}`); return c.key; };
  f.aim = async (label, name, more) => { const r = await f.send({ type: "fightAim", targetId: f.id(name), key: await f.key(label, name), ...more }); assert.ok(r.aim, r.message); return r.aim; };
  f.cast = async (label, name, more) => f.send({ type: "fightDo", targetId: f.id(name), key: await f.key(label, name), ...more });
  // the same by Player Two's hero
  f.two = async (label, name, more) => {
    f.second ||= await f.screen("player", "Player Two", "hero-00b");
    const send = async a => { const r = await fetchTimed(f.base + "/api/action", { method: "POST", headers: await actionHeaders(f.base, "player", "Player Two"), body: JSON.stringify({ who: "Player Two", role: "player", connection: f.second.id, ...a }) }), out = r.status === 200 ? await r.json() : {}; await f.now(); return out; };
    const { card } = await send({ type: "fightCard", targetId: f.id(name) }), c = card.choices.find(c => c.label === label); assert.ok(c && !c.off, `${label} at ${name}: ${c ? c.off : "not offered"}`);
    return send({ type: "fightDo", targetId: f.id(name), key: c.key, ...more });
  };
  f.walk = async (name, x, y) => f.as({ type: "move", id: f.id(name), x, y, own: true });
  f.hero = name => f.watcher.state().sheets.find(s => s.name === name);
  f.monster = async (name, x, y, more = {}) => { await f.as({ type: "add", url: "", name, kind: "monster", x, y, hpMax: 900, ...more }); return f.token(name); };
  f.lost = name => 900 - f.token(name).hp;
  f.put = async (name, x, y) => { await f.move(name, x, y); await f.now(); };
  f.lines = () => f.watcher.messages.filter(m => m.type === "chat").map(m => m.entry);
  f.turn = async (name = "Hero A") => { const it = () => f.watcher.state().init[HALL]; const id = f.id(name); for (let i = 0; i < 14 && it().order[it().turn].tokenId !== id; i++) await f.as({ type: "initNext" }); assert.equal(it().order[it().turn].tokenId, id); };
  f.again = async () => { await f.as({ type: "initNext" }); await f.turn(); };
  await f.as({ type: "autoFight", on: false });
  // the fight is started once its monsters stand where the test wants them
  f.fight = async () => { await f.as({ type: "initRoll" }); await f.turn(); };
  await f.now();
  return f;
}

// a hero made with the builder, for what only its class features show
const make = (cls, level, spells, more = {}) => ({ version: 1, ruleset: "5e-2014", race: { id: "human", choices: { language: ["Elvish"] } }, backgroundId: "acolyte", background: { languages: ["Giant", "Dwarvish"] },
  baseAbilities: { str: 14, dex: 14, con: 14, int: 16, wis: 16, cha: 16 }, advancement: Array.from({ length: level }, (_, i) => ({ classId: cls, level: i + 1 })), subclasses: { [cls]: Options.srdSubclasses[cls] }, equipment: [], spells: spells.map(id => ({ id, classId: cls, prepared: true })), ...more });

module.exports = { table, WIZARD, make };
