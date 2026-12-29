// Run from repository root: node --test app/tests/monster-scaling-server.test.js
// Monster scaling on a running server (docs/monster-scaling.md): the DM's settings and preview, mixed encounters, numbers that stay as they were
// taken when the fight began, through a restart, another level and other settings, and nothing of it on a player's screen.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { DM, HALL, OTHER, fixture } = require("./darkness-kit");
const { fetchTimed: fetch } = require("./server-test-kit");

const GOBLIN = "srd-5-1:monster:goblin", OGRE = "srd-5-1:monster:ogre", WITCH = "campaign:monster:goblin";
const table = levels => ({ schemaVersion: 1, enabled: true, method: "level", minimumLevel: 1, maximumLevel: 20, missingValuePolicy: "inheritBase", scalableProperties: ["maxHp", "armorClass", "attackBonus", "damageDice", "damageModifier", "saveDc", "regeneration"], levels });
const spawn = (spawn) => ({ schemaVersion: 1, spawn });
const EACH = spawn({ mode: "dice", dice: { count: 1, sides: 4 }, rollPer: "hero", divisor: 2, rounding: "floor", minimum: 1, maximum: { type: "perHero", count: 1 } });
const custom = extra => ({ schemaVersion: 1, mode: "custom", ...extra });

async function game(t, env) {
  const f = await fixture(t, { configuration: null, env: { AUTO_STEP_MS: "60000", AUTO_GONE_MS: "60000", ...env } });
  f.view = async () => { const r = await fetch(f.base + "/api/scaling", { headers: DM }); assert.equal(r.status, 200); return r.json(); };
  f.preview = async body => { const r = await fetch(f.base + "/api/scaling/preview", { method: "POST", headers: { ...DM, "Content-Type": "application/json" }, body: JSON.stringify(body) }); return [r.status, await r.json()]; };
  f.set = (scope, settings, map) => f.dm({ type: "scalingSet", scope, settings, ...(map ? { map } : {}) });
  f.foes = async () => { await f.sync(f.watcher); return f.watcher.state().tokens.filter(k => k.kind === "monster"); };
  await f.dm({ type: "autoFight", on: false });
  return f;
}

test("with nothing set, a monster plays exactly as it is written", async t => {
  const f = await game(t);
  await f.dm({ type: "encounterBuild", map: HALL, entries: [{ monster: GOBLIN, spawn: spawn({ mode: "fixed", count: 2 }) }] });
  const foes = await f.foes(); assert.equal(foes.length, 2);
  for (const g of foes) { assert.equal(g.hpMax, 7); assert.equal(g.scaled, undefined); assert.ok(g.hidden); assert.ok(g.stat); }
  const v = await f.view(); assert.equal(v.game, null); assert.deepEqual(v.maps, {}); assert.ok(v.monsters.some(m => m.id === GOBLIN));
  const [status, p] = await f.preview({ monster: GOBLIN }); assert.equal(status, 200); assert.deepEqual(p.changes, []); assert.deepEqual(p.original, p.scaled);
});

test("a DM's level table: preview, a mixed encounter, numbers kept through level, settings and restart, and none of it shown to players", async t => {
  const f = await game(t), scaling = table({ 3: { maxHp: 21, armorClass: 16, attacks: { scimitar: { attackBonus: 6, damageDice: { count: 2, sides: 6 }, damageModifier: 0 } } }, 5: { maxHp: 40 } });
  const [status, p] = await f.preview({ monster: GOBLIN, scaling, spawn: EACH, heroes: 4 }); assert.equal(status, 200);
  assert.equal(p.level, 3); assert.equal(p.original.maxHp, 7); assert.equal(p.scaled.maxHp, 21); assert.equal(p.scaled.attacks.find(a => a.id === "scimitar").damage.replace("+0", ""), "2d6"); assert.equal(p.levels[6].scaled.maxHp, 40, "the last filled level goes on"); assert.equal(p.levels[0].scaled.maxHp, 7);
  assert.equal(p.spawn.average, 3.84375);
  assert.equal((await f.view()).game, null, "a preview changes nothing");

  await f.set("game", custom({ monsters: { [GOBLIN]: { scaling } } }));
  await f.dm({ type: "encounterBuild", map: HALL, entries: [{ monster: GOBLIN, spawn: spawn({ mode: "fixed", count: 2 }) }, { monster: OGRE, spawn: spawn({ mode: "fixed", count: 1 }) }] });
  let foes = await f.foes(); const goblins = foes.filter(k => /Goblin/.test(k.name)), ogre = foes.find(k => /Ogre/.test(k.name));
  assert.equal(goblins.length, 2); for (const g of goblins) { assert.equal(g.hpMax, 21); assert.match(g.scaled, /^[0-9a-f]{32}$/); }
  assert.equal(ogre.hpMax, 59); assert.equal(ogre.scaled, undefined, "fixed, as nobody set anything for it");
  const kept = await (await fetch(f.base + "/api/scaling/kept/" + goblins[0].scaled, { headers: DM })).json();
  assert.ok(kept.changes.some(c => c.property === "armorClass" && c.original === 15 && c.value === 16));

  await f.dm({ type: "update", id: goblins[0].id, hidden: false, hp: 9 });
  const { one } = await f.players(), seen = one.state().tokens.find(k => k.id === goblins[0].id);
  assert.ok(seen); assert.equal(seen.scaled, undefined); assert.doesNotMatch(one.raw, /scaledCreatures|scalableProperties|"scaling"/);

  await f.set("game", custom({ monsters: { [GOBLIN]: { scaling: table({ 1: { maxHp: 99 } }) } } }));
  await f.restart();
  foes = await f.foes(); const after = foes.find(k => k.id === goblins[0].id);
  assert.equal(after.hpMax, 21); assert.equal(after.hp, 9, "damage stays"); assert.equal(after.scaled, goblins[0].scaled);
  await f.dm({ type: "initRoll", map: HALL }); foes = await f.foes(); assert.equal(foes.find(k => k.id === after.id).hp, 9, "a fight that starts gives nothing back"); assert.equal(foes.find(k => k.id === after.id).hpMax, 21);
  await f.dm({ type: "scalingSet", scope: "game", settings: null }); assert.equal((await f.view()).game, null);
  assert.equal((await f.foes()).find(k => k.id === after.id).hpMax, 21, "switched off, the ones in play keep their numbers");
});

test("difficulty: HP and damage only; a map's own setting beats the game's, and off means off", async t => {
  const f = await game(t);
  await f.set("game", custom({ difficulty: "hard" }));
  let [, p] = await f.preview({ monster: OGRE }); assert.equal(p.scaled.maxHp, 68); assert.equal(p.scaled.armorClass, p.original.armorClass); assert.equal(p.scaled.attackBonus, p.original.attackBonus); assert.equal(p.scaled.multiattack, p.original.multiattack);
  await f.set("map", custom({ difficulty: "story" }), HALL);
  [, p] = await f.preview({ monster: OGRE, map: HALL }); assert.equal(p.scaled.maxHp, 47);
  [, p] = await f.preview({ monster: OGRE, map: OTHER }); assert.equal(p.scaled.maxHp, 68);
  await f.set("map", { schemaVersion: 1, mode: "off" }, HALL);
  [, p] = await f.preview({ monster: OGRE, map: HALL }); assert.equal(p.scaled.maxHp, 59);
});

test("a Halloween monster keeps its own scaling until the DM changes it, then keeps the changed numbers", async t => {
  const f = await game(t);
  await f.dm({ type: "encounterBuild", map: HALL, entries: [{ monster: WITCH, spawn: spawn({ mode: "fixed", count: 1 }) }] });
  const plain = (await f.foes())[0], base = require("../client/scaling.js").build(require("../monster-profiles/goblin.json"), 3).hp; assert.equal(plain.hpMax, base); assert.equal(plain.scaled, undefined);
  await f.set("game", custom({ monsters: { [WITCH]: { scaling: table({ 1: { maxHp: 33 } }) } } }));
  await f.dm({ type: "encounterBuild", map: HALL, entries: [{ monster: WITCH, spawn: spawn({ mode: "fixed", count: 1 }) }] });
  const foes = await f.foes(); assert.equal(foes.find(k => k.id === plain.id).hpMax, base); assert.equal(foes.find(k => k.id !== plain.id).hpMax, 33);
});

test("the DM changes one creature: only that one, damage stays, and null works its numbers out again", async t => {
  const f = await game(t);
  await f.dm({ type: "encounterBuild", map: HALL, entries: [{ monster: OGRE, spawn: spawn({ mode: "fixed", count: 2 }) }] });
  const [a, b] = await f.foes(); await f.dm({ type: "update", id: a.id, hp: 49 });
  await f.dm({ type: "scalingToken", tokenId: a.id, values: { maxHp: 100, armorClass: 0 } });
  let foes = await f.foes(), now = foes.find(k => k.id === a.id); assert.equal(now.hpMax, 100); assert.equal(now.hp, 90); assert.equal(foes.find(k => k.id === b.id).hpMax, 59);
  await f.dm({ type: "scalingToken", tokenId: a.id, values: null });
  now = (await f.foes()).find(k => k.id === a.id); assert.equal(now.hpMax, 59); assert.equal(now.hp, 49);
  await f.dm({ type: "update", id: a.id, hp: 0 }); await f.dm({ type: "scalingToken", tokenId: a.id, values: { maxHp: 100 } });
  assert.equal((await f.foes()).find(k => k.id === a.id).hp, 0, "scaling raises nobody");
});

test("only the DM may, bad input changes nothing, and an encounter is placed whole or not at all", async t => {
  const f = await game(t), bad = async (a, words) => { const [status, text] = await f.action(a); assert.notEqual(status, 204); assert.notEqual(status, 200); assert.match(text, words); };
  for (const a of [{ type: "scalingSet", scope: "game", settings: null }, { type: "encounterBuild", map: HALL, entries: [{ monster: GOBLIN }] }, { type: "scalingToken", tokenId: "x", values: null }]) assert.equal((await f.action(a, "Player One", "player"))[0], 403);
  assert.equal((await fetch(f.base + "/api/scaling", { headers: { "X-Role": "player", "X-Name": "Player One" } })).status, 403);
  await bad({ type: "scalingSet", scope: "game", settings: custom({ monsters: { [GOBLIN]: { scaling: { ...table({}), levels: { 25: { maxHp: 5 } } } } } }) }, /level/i);
  await bad({ type: "encounterBuild", map: HALL, entries: [{ monster: GOBLIN, spawn: spawn({ mode: "fixed", count: 3 }) }, { monster: "srd-5-1:monster:nobody" }] }, /no such monster/);
  await bad({ type: "encounterBuild", map: HALL, entries: Array.from({ length: 3 }, () => ({ monster: GOBLIN, spawn: spawn({ mode: "fixed", count: 20 }) })) }, /40 at most/);
  await bad({ type: "scalingSet", scope: "map", map: "/content/nowhere.png", settings: null }, /map/i);
  assert.equal((await f.foes()).length, 0); assert.equal((await f.view()).game, null);
  const [status] = await f.preview({ monster: "nobody" }); assert.equal(status, 400);
});

test("a shared budget is divided among those who come", async t => {
  const f = await game(t), [, r] = await f.preview({ monster: OGRE, scaling: { schemaVersion: 1, enabled: true, method: "budget", scalableProperties: [] }, count: 4, heroes: 2 });
  assert.deepEqual(r.findings.filter(x => x.severity === "error"), []); assert.equal(r.scaled.maxHp, 30, "59 for each of two heroes, shared by four"); assert.equal(r.scaled.armorClass, r.original.armorClass);
});

// ---------- the two campaigns that come with the app ----------
const fs = require("node:fs"), os = require("node:os"), path = require("node:path");
const { serve, sheet } = require("./darkness-kit");
async function campaign(t, name, heroes) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "vtt-scaling-")), data = path.join(root, "data"); fs.mkdirSync(data);
  const s = await serve(t, { root, data, content: path.join(__dirname, "..", "..", "campaigns", name), env: { AUTO_STEP_MS: "60000", AUTO_GONE_MS: "60000" } }), dm = await s.screen("dm", "Test DM");
  await s.dm({ type: "autoFight", on: false });
  for (let i = 0; i < heroes; i++) await s.dm({ type: "sheet", owner: "Player " + i, sheet: sheet("hero-" + i, "Test Hero " + i) });
  await s.sync(dm); return { s, dm, maps: dm.hello.catalog.maps };
}
test("Halloween: a lair and the villain at Hard have more hit points and nothing else, and at no difficulty the numbers they always had", async t => {
  const { s, dm, maps } = await campaign(t, "halloween-haunted-mansion", 3), hall = maps.find(m => m.name === "00 Start"), other = maps.find(m => m.name.startsWith("02 ")), boss = dm.hello.catalog.monsters.find(m => m.villain), minion = dm.hello.catalog.monsters.find(m => !m.villain && m.profile && m.lair);
  const build = async (monster, map) => { const had = new Set(dm.state().tokens.map(k => k.id)); await s.dm({ type: "encounter", monster, map, fresh: true, groups: 1 }); await s.sync(dm); return dm.state().tokens.filter(k => !had.has(k.id)); };
  const plain = (await build(boss.name, hall.url))[0], few = await build(minion.name, other.url); assert.equal(plain.scaled, undefined); assert.ok(few.length);
  await s.dm({ type: "scalingSet", scope: "game", settings: custom({ difficulty: "hard" }) });
  const hard = (await build(boss.name, hall.url))[0]; assert.equal(hard.hpMax, Math.round(plain.hpMax * 1.15)); assert.match(hard.scaled, /^[0-9a-f]{32}$/);
  const hero = dm.state().tokens.find(k => k.sheetId); await s.dm({ type: "monsterCombatRoll", map: hero.map, tokenId: hard.id, sheetId: hero.sheetId, ac: 1 }).catch(e => assert.match(e.message, /room|map|reach/i));
  await s.dm({ type: "scalingToken", tokenId: hard.id, values: { maxHp: 300 } }); await s.sync(dm); assert.equal(dm.state().tokens.find(k => k.id === hard.id).hpMax, 300);
  assert.equal(dm.state().tokens.find(k => k.id === plain.id).hpMax, plain.hpMax);
});
test("Christmas: monsters of the campaign's levels take a difficulty and a DM's numbers, and keep their own without", async t => {
  const { s, dm, maps } = await campaign(t, "winter-wonderland", 4), map = maps.find(m => m.name.startsWith("02 ")).url, id = "campaign:monster:corrupted-elf", place = async () => { const had = new Set(dm.state().tokens.map(k => k.id)); await s.dm({ type: "encounterBuild", map, entries: [{ monster: id, spawn: EACH }] }); await s.sync(dm); return dm.state().tokens.filter(k => !had.has(k.id)); };
  const own = await place(); assert.ok(own.length >= 2 && own.length <= 4); assert.equal(own[0].scaled, undefined);
  await s.dm({ type: "scalingSet", scope: "game", settings: custom({ difficulty: "hard" }) }); assert.equal((await place())[0].hpMax, Math.round(own[0].hpMax * 1.15));
  await s.dm({ type: "scalingSet", scope: "game", settings: custom({ monsters: { [id]: { scaling: table({ 1: { maxHp: 77 } }) } } }) }); assert.ok((await place()).every(k => k.hpMax === 77));
});
