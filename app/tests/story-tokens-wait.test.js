// Run from repository root: node --test app/tests/story-tokens-wait.test.js
// A token kept out of sight for a later part of the story is not on the map yet. A hero's magic that finds what hides finds
// what lies in wait (an ambush), never such a token. The boss of the ending (content/map-things.json "ending") is in no fight
// that starts by itself before the step that calls it, and a game saved with it shown puts it out of sight again.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { HALL, fixture, until, sheet } = require("./darkness-kit");
const { actionHeaders, fetchTimed, forgetDM } = require("./server-test-kit");
const { dmOnce } = require("./no-dm-kit");

const FAST = { AUTO_STEP_MS: "100", AUTO_GONE_MS: "300", AUTO_ANSWER_MS: "1200", AUTO_TURN_MS: "1500", AUTO_DM_IDLE_MS: "200" };
const wizard = sheet("hero-00a", "Hero A", { cls: "wizard", level: 9, hp: 200, hpMax: 200, ac: 16, speed: 30, build: { version: 1, ruleset: "5e-2014", race: { id: "human", choices: { language: ["Elvish"] } },
  backgroundId: "acolyte", background: { languages: ["Giant", "Dwarvish"] }, baseAbilities: { str: 10, dex: 14, con: 14, int: 16, wis: 12, cha: 10 },
  advancement: Array.from({ length: 9 }, (_, i) => ({ classId: "wizard", level: i + 1 })), subclasses: {}, equipment: ["quarterstaff"],
  spells: ["fire-bolt", "arcane-eye", "see-invisibility", "detect-magic"].map(id => ({ id, classId: "wizard", prepared: true })) } });
const token = (name, x, more = {}) => ({ id: "tok-" + name.toLowerCase().replace(/\W+/g, "-"), url: "/minion.svg", name, kind: "monster", owner: "", map: HALL, x, y: 0.525, size: 1, hidden: true, conds: [], hp: 30, hpMax: 30, ...more });
const ENDING = { map: "00 Start", npc: "Elder", boss: "Old King", spot: [0.5, 0.5], stand: [[0.3, 0.3]], steps: [{ id: "call", items: ["Crown of Nowhere"], next: "He comes.", summon: true }] };

// the game a DM set up and left: a wizard, and what the test puts on the map
async function table(t, tokens, things = {}) {
  const f = await fixture(t, { configuration: null, env: FAST });
  await f.dm({ type: "sheet", owner: "Player One", sheet: wizard });
  const content = path.join(path.dirname(f.data), "content");
  fs.mkdirSync(path.join(content, "content"), { recursive: true });
  fs.writeFileSync(path.join(content, "content", "map-things.json"), JSON.stringify({ version: 1, ending: ENDING, ...things }));
  const saved = await f.saved();
  await f.stop();
  const hero = saved.tokens.find(k => k.sheetId === "hero-00a");
  saved.tokens.push(...tokens.map(k => ({ ...k, x: Math.min(0.95, hero.x + k.x), y: hero.y }))); // x: how far east of the hero
  fs.writeFileSync(f.file, JSON.stringify(saved));
  forgetDM(f.base);
  await f.start();
  f.dm = a => dmOnce(f.base, a); // no DM screen stays at this table
  f.one = await f.screen("player", "Player One", "hero-00a");
  await new Promise(r => setTimeout(r, 400));
  f.send = async a => {
    const r = await fetchTimed(f.base + "/api/action", { method: "POST", headers: await actionHeaders(f.base, "player", "Player One"), body: JSON.stringify({ who: "Player One", role: "player", connection: f.one.id, ...a }) });
    return r.status === 200 ? r.json() : { status: r.status };
  };
  f.own = () => f.one.state().tokens.find(k => k.sheetId === "hero-00a");
  f.kick = () => f.send({ type: "move", id: f.own().id, x: f.own().x, y: f.own().y });
  f.cast = async id => {
    const card = (await f.send({ type: "fightCard", targetId: f.own().id })).card;
    const pick = card.choices.find(c => c.key.startsWith("spell:" + id) && !c.off) || card.choices.find(c => c.key.includes(id) && !c.off);
    assert.ok(pick, id + " can be cast: " + JSON.stringify(card.choices.map(c => [c.key, c.off])));
    return f.send({ type: "fightDo", targetId: f.own().id, key: pick.key });
  };
  return f;
}

test("a hero's magic finds what lies in wait, never a token kept out of sight for a later part of the story", async t => {
  const f = await table(t, [token("Old King", 0.6, { kind: "villain" }), token("Story Wolf", 0.55, { story: true }), token("Lurker", 0.5, { ambush: true, stealth: 30 })]);
  await f.kick();
  for (const spell of ["arcane-eye", "see-invisibility"]) await f.cast(spell);
  await until("what lay in wait is found", async () => (await f.saved()).tokens.find(k => k.name === "Lurker").hidden === false ? true : (await new Promise(r => setTimeout(r, 100)), false));
  const saved = await f.saved();
  assert.equal(saved.tokens.find(k => k.name === "Old King").hidden, true, "the boss of the ending stays out of sight");
  assert.equal(saved.tokens.find(k => k.name === "Story Wolf").hidden, true, "and so does a token the campaign keeps for its story (\"hidden\": \"story\" in its start data)");
  assert.ok(!f.one.state().tokens.some(k => k.name === "Old King" || k.name === "Story Wolf"), "the player's screen is sent neither");
});

test("the boss of the ending, shown before its step, is in no fight and goes out of sight again", async t => {
  const f = await table(t, [token("Old King", 0.05, { kind: "villain", hidden: false }), token("Grumble", 0.1, { hidden: false })]);
  await f.kick();
  let saved;
  for (let i = 0; i < 100; i++) { saved = await f.saved(); if ((saved.init || {})[HALL] && saved.tokens.find(k => k.name === "Old King").hidden) break; await new Promise(r => setTimeout(r, 100)); }
  const it = saved.init[HALL];
  assert.ok(it, "the monster that is in the story starts its fight");
  assert.equal(saved.tokens.find(k => k.name === "Old King").hidden, true, "out of sight again");
  assert.ok(!it.order.some(o => o.name === "Old King") && !(it.foes || []).includes("tok-old-king"), "and not in the turn order: " + JSON.stringify(it.order.map(o => o.name)));
  assert.ok(it.order.some(o => o.tokenId === "tok-grumble"));
});

test("a hidden hostile token comes out by itself with no DM; one kept for the story, a villain and a guardian that sleeps do not", async t => {
  const f = await table(t, [token("Plain Wolf", 0.3), token("Story Wolf", 0.32, { story: true }), token("Other King", 0.34, { kind: "villain" }), token("Sleeper", 0.36)],
    { guardians: [{ map: "00 Start", names: ["Sleeper"], until: ["never-done"] }] });
  await f.kick();
  await until("the plain one comes out", async () => (await f.saved()).tokens.find(k => k.name === "Plain Wolf").hidden === false ? true : (await new Promise(r => setTimeout(r, 100)), await f.kick(), false));
  for (let i = 0; i < 4; i++) { await new Promise(r => setTimeout(r, 300)); await f.kick(); }
  const saved = await f.saved(), it = (saved.init || {})[HALL];
  for (const name of ["Story Wolf", "Other King", "Sleeper"]) {
    const k = saved.tokens.find(x => x.name === name);
    assert.equal(k.hidden, true, name + " stays out of sight");
    assert.ok(!k.ambush, name + " is not laid in ambush");
    assert.ok(!it || (!(it.foes || []).includes(k.id) && !it.order.some(o => o.tokenId === k.id)), name + " is in no fight");
  }
});

test("a game saved before start tokens said when they are in the game plays on: nothing throws, the hidden ones come out", async t => {
  // as an old save has them: no party sizes, nothing they fade with, a creature waiting in its chamber, one already eased
  const f = await table(t, [token("Old One", 0.3), token("Old Two", 0.32), token("Old Chamber", 0.34, { hidden: false, waits: [0.6, 0.4, 0.9, 0.7], encounter: "Old table" }),
    token("Old Weak", 0.36, { hidden: false, hp: 1, hpMax: 1, stat: { L: 3, heroes: 1, pools: {}, max: {}, used: {} } })]);
  await f.kick();
  await until("both come out", async () => (await f.saved()).tokens.filter(k => /^Old (One|Two)$/.test(k.name)).every(k => k.hidden === false) ? true : (await new Promise(r => setTimeout(r, 100)), await f.kick(), false));
  for (let i = 0; i < 3; i++) { await new Promise(r => setTimeout(r, 300)); assert.notEqual((await f.kick()).status, 500); }
  assert.ok(!/TypeError|ReferenceError|Unhandled/.test(f.output), f.output.slice(-800));
  const saved = await f.saved();
  assert.ok(saved.tokens.every(k => !(k.hpMax < 1)), "no creature is left with no hit points to have");
});
