// Run from repository root: node --test app/tests/villain-fire-and-light.test.js
// What fire, acid and radiant damage do to the summoned villain holds for every way a hero deals it, not for attacks and area
// spells alone: an improvised action ("Try Something Cool") and a helper a hero called keep his wounds open and burn twice
// as hard in the light, as a blow does.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const VillainPowers = require("../engine/villain-powers.js");
const { HALL, fixture, sheet } = require("./darkness-kit");
const { actionHeaders, fetchTimed } = require("./server-test-kit");
const { diceEnv } = require("./seeded-dice");

test("an improvised action and a called helper hurt the villain by his own rules: fire keeps his wounds open, radiant is doubled in the light", async t => {
  const f = await fixture(t, { configuration: null, env: diceEnv(1, { 20: 15, 6: 3 }) });
  await f.dm({ type: "sheet", owner: "Player One", sheet: sheet("hero-00a", "Hero A", { cls: "Cleric", level: 9, hp: 50, hpMax: 50, ac: 14, speed: 30, abil: { str: 10, dex: 14, con: 14, int: 10, wis: 18, cha: 10 },
    spells: "Spell slots: four level 1, three level 2, three level 3, three level 4, one level 5. Sacred Flame, Guardian of Faith" }) });
  await f.dm({ type: "autoFight", on: false });
  await f.dm({ type: "add", map: HALL, url: "", name: "The Master", kind: "monster", x: 0.275, y: 0.525, hpMax: 900 });
  // he was summoned with an Essence that closes his wounds unless fire or acid stops it, and the light is on him in round 1
  fs.mkdirSync(path.join(path.dirname(f.data), "content", "content"), { recursive: true });
  fs.writeFileSync(path.join(path.dirname(f.data), "content", VillainPowers.FILE), JSON.stringify({ version: 1, powers: { R: { power: "Regeneration", form: "skin that grows back", regen: ["L", "2L", "3L"], stops: ["fire", "acid"] } } }));
  const saved = await f.saved();
  await f.stop();
  Object.assign(saved.tokens.find(k => k.name === "The Master"), { kind: "villain", group: { L: 9, P: 1 }, hpMax: 900, hp: 900, lit: 1 });
  saved.campaign = { ...saved.campaign, finale: { stage: "summoned", types: ["R"], at: 1, trust: 0, level: 9 } };
  fs.writeFileSync(f.file, JSON.stringify(saved));
  await f.start();
  f.watcher = await f.screen("dm", "Test DM");
  const one = await f.screen("player", "Player One", "hero-00a"), now = () => f.sync(f.watcher, one);
  const post = async a => { const r = await fetchTimed(f.base + "/api/action", { method: "POST", headers: await actionHeaders(f.base, "player", "Player One"), body: JSON.stringify({ who: "Player One", role: "player", connection: one.id, ...a }) }); const out = await r.json(); await now(); return out; };
  const press = async (label, name) => { const id = f.token(name).id, c = (await post({ type: "fightCard", targetId: id })).card.choices.find(c => c.label === label); assert.ok(c && !c.off, label + ": " + (c ? c.off : "not offered")); return post({ type: "fightDo", targetId: id, key: c.key }); };
  const master = async () => (await f.saved()).tokens.find(k => k.kind === "villain"), it = () => f.watcher.state().init[HALL];
  await now();
  await f.dm({ type: "initRoll", map: HALL }); await now();
  if (it().waiting) { await f.dm({ type: "initFill", map: HALL }); await now(); }
  for (let i = 0; i < 8 && it().order[it().turn].tokenId !== f.token("Hero A").id; i++) { await f.dm({ type: "initNext", map: HALL }); await now(); }
  assert.equal(it().order[it().turn].tokenId, f.token("Hero A").id);
  assert.equal(it().round, 1);

  // a helper's radiant strike: 20, doubled while the light is on him
  await press("Cast Guardian of Faith", "Hero A");
  assert.match((await press("Your glowing guardian attacks", "The Master")).message, /\(40 damage\)/);
  assert.equal((await master()).hp, 860);
  assert.equal((await master()).seared, undefined, "nothing has burned him yet");

  // an improvised action with fire: 2d6 is 6, and his wounds stay open on his next turn
  const id = f.token("The Master").id;
  await post({ type: "improvAsk", said: "I kick the brazier over him", targetId: id });
  const ask = f.watcher.state().improv.asks[0];
  await f.dm({ type: "improvRule", id: ask.id, answer: "yes", ruling: { name: "Kick the brazier", kind: "check", skill: "Athletics", dc: 5, cost: "movement", target: "creature", range: 30, success: [{ do: "damage", dice: "2d6", type: "fire", to: "target" }] } });
  await now();
  assert.match((await post({ type: "improvDo", askId: ask.id })).message, /The Master takes 6 fire damage/);
  assert.equal((await master()).hp, 854);
  assert.equal((await master()).seared, true, "the fire keeps his wounds open");
});

test("a hero's warm flames and holy light hurt the villain by his own rules too", async t => {
  const f = await fixture(t, { configuration: null, env: diceEnv(1, { 20: 15, 8: 5 }) });
  await f.dm({ type: "sheet", owner: "Player One", sheet: sheet("hero-00a", "Hero A", { cls: "Wizard", level: 9, hp: 50, hpMax: 50, ac: 14, speed: 30, abil: { str: 10, dex: 14, con: 14, int: 18, wis: 10, cha: 10 },
    spells: "Spell slots: four level 1, three level 2, three level 3, three level 4, one level 5. Fire Bolt, Fire Shield" }) });
  await f.dm({ type: "autoFight", on: false });
  await f.dm({ type: "add", map: HALL, url: "", name: "The Master", kind: "monster", x: 0.275, y: 0.525, hpMax: 900 });
  fs.mkdirSync(path.join(path.dirname(f.data), "content", "content"), { recursive: true });
  fs.writeFileSync(path.join(path.dirname(f.data), "content", VillainPowers.FILE), JSON.stringify({ version: 1, powers: { R: { power: "Regeneration", form: "skin that grows back", regen: ["L", "2L", "3L"], stops: ["fire", "acid"] } } }));
  const saved = await f.saved();
  await f.stop();
  Object.assign(saved.tokens.find(k => k.name === "The Master"), { kind: "villain", group: { L: 9, P: 1 }, hpMax: 900, hp: 900, lit: 1 });
  saved.campaign = { ...saved.campaign, finale: { stage: "summoned", types: ["R"], at: 1, trust: 0, level: 9 } };
  // the hero shines with a holy light that burns monsters near them for 10 radiant damage as each of their turns starts
  saved.boons = { "hero-00a": [{ name: "Holy Nimbus", nimbus: 10 }] };
  fs.writeFileSync(f.file, JSON.stringify(saved));
  await f.start();
  f.watcher = await f.screen("dm", "Test DM");
  const one = await f.screen("player", "Player One", "hero-00a"), now = () => f.sync(f.watcher, one);
  const post = async a => { const r = await fetchTimed(f.base + "/api/action", { method: "POST", headers: await actionHeaders(f.base, "player", "Player One"), body: JSON.stringify({ who: "Player One", role: "player", connection: one.id, ...a }) }); const out = await r.json(); await now(); return out; };
  const press = async (label, name) => { const id = f.token(name).id, c = (await post({ type: "fightCard", targetId: id })).card.choices.find(c => c.label === label); assert.ok(c && !c.off, label + ": " + (c ? c.off : "not offered")); return post({ type: "fightDo", targetId: id, key: c.key }); };
  const master = async () => (await f.saved()).tokens.find(k => k.kind === "villain"), it = () => f.watcher.state().init[HALL];
  const turnOf = async name => { for (let i = 0; i < 8 && it().order[it().turn].tokenId !== f.token(name).id; i++) { await f.dm({ type: "initNext", map: HALL }); await now(); } assert.equal(it().order[it().turn].tokenId, f.token(name).id); };
  await now();
  await f.dm({ type: "initRoll", map: HALL }); await now();
  if (it().waiting) { await f.dm({ type: "initFill", map: HALL }); await now(); }

  // round 1, the light is on him: the holy light's 10 is doubled
  await turnOf("Hero A");
  assert.equal(it().round, 1);
  assert.equal((await master()).hp, 880);
  assert.equal((await master()).seared, undefined, "nothing has burned him yet");

  // he strikes a hero wrapped in warm flames: the fire that burns him keeps his wounds open
  await press("Cast Fire Shield", "Hero A");
  await turnOf("The Master");
  await f.dm({ type: "monsterGo", map: HALL }); await now();
  // his wounds close by 5, the flames burn him for 10 (2d8), and in round 2, the light no longer on him, the holy light for 10
  assert.equal((await master()).hp, 880 + 5 - 10 - 10);
  assert.equal((await master()).seared, true, "the fire keeps his wounds open");
});
