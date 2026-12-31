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
  // what is wrong is said as a DM would write it, with no place in a file
  const words = async a => (await f.action(a))[1];
  for (const text of [await words({ type: "encounterBuild", map: HALL, entries: [{ monster: GOBLIN, spawn: { schemaVersion: 1, spawn: { mode: "dice", dice: {} } } }] }),
    await words({ type: "scalingSet", scope: "game", settings: custom({ monsters: { [GOBLIN]: { spawn: { schemaVersion: 1, spawn: { mode: "dice", dice: {} } } } } }) })]) { assert.match(text, /like 1d4: 1 to 20 dice with 2, .* 20 or 100 sides/); assert.doesNotMatch(text, /sides:|\(\//); }
  await bad({ type: "scalingSet", scope: "map", map: "/content/nowhere.png", settings: null }, /map/i);
  assert.equal((await f.foes()).length, 0); assert.equal((await f.view()).game, null);
  const [status] = await f.preview({ monster: "nobody" }); assert.equal(status, 400);
});

test("the words of a build say what the difficulty did to the dice", async t => {
  const f = await game(t), four = spawn({ mode: "dice", dice: { count: 4, sides: 2 }, rollPer: "group", minimum: 0, maximum: { type: "none" } });
  const build = async more => (await f.action({ type: "encounterBuild", map: HALL, entries: [{ monster: GOBLIN, spawn: four }], ...more }))[1];
  assert.match(await build({ difficulty: "hard" }), /; the difficulty makes it 125%; each /);
  assert.doesNotMatch(await build({}), /the difficulty makes it/);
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
test("Halloween: a lair's group stands on whole squares, each creature on one of its own", async t => {
  const { s, dm, maps } = await campaign(t, "halloween-haunted-mansion", 1), room = maps.find(m => m.name === "05 Zombie Graveyard"), side = room.width / room.cols, had = new Set(dm.state().tokens.map(k => k.id));
  await s.dm({ type: "encounter", monster: "Zombie", map: room.url, fresh: true, groups: 6 }); await s.sync(dm);
  const placed = dm.state().tokens.filter(k => !had.has(k.id)), squares = placed.map(k => [k.x * room.width / side, k.y * room.height / side]);
  assert.ok(placed.length >= 6);
  for (const q of squares) for (const v of q) assert.ok(Math.abs(v - Math.floor(v) - 0.5) < 1e-6, "in the middle of a square: " + q);
  assert.equal(new Set(squares.map(q => q.map(Math.floor).join())).size, placed.length, "no two on one square");
});
test("Christmas: monsters of the campaign's levels take a difficulty and a DM's numbers, and keep their own without", async t => {
  const { s, dm, maps } = await campaign(t, "winter-wonderland", 4), map = maps.find(m => m.name.startsWith("02 ")).url, id = "campaign:monster:corrupted-elf", place = async () => { const had = new Set(dm.state().tokens.map(k => k.id)); await s.dm({ type: "encounterBuild", map, entries: [{ monster: id, spawn: EACH }] }); await s.sync(dm); return dm.state().tokens.filter(k => !had.has(k.id)); };
  const own = await place(); assert.ok(own.length >= 2 && own.length <= 4); assert.equal(own[0].scaled, undefined);
  await s.dm({ type: "scalingSet", scope: "game", settings: custom({ difficulty: "hard" }) }); assert.equal((await place())[0].hpMax, Math.round(own[0].hpMax * 1.15));
  await s.dm({ type: "scalingSet", scope: "game", settings: custom({ monsters: { [id]: { scaling: table({ 1: { maxHp: 77 } }) } } }) }); assert.ok((await place()).every(k => k.hpMax === 77));
});

// ---------- the encounter of a map ----------
const wait = extra => ({ schemaVersion: 1, encounters: { "01 Other": { entries: [{ monster: GOBLIN, spawn: spawn({ mode: "dice", dice: { count: 2, sides: 2 }, rollPer: "hero", divisor: 1, rounding: "floor", minimum: 2, maximum: { type: "perHero", count: 2 } }) }, { monster: OGRE, spawn: spawn({ mode: "fixed", count: 1 }), fixed: true }], difficulty: "hard", start: "arrive", ...extra } } });
async function waiting(t, extra) {
  const f = await game(t); await f.dm({ type: "autoFight", on: true });
  for (const [i, n] of [["a", "One"], ["b", "Two"]]) await f.dm({ type: "sheet", owner: "Player " + n, sheet: sheet("hero-00" + i, "Hero " + n, { room: HALL }) });
  await f.set("game", wait(extra)); f.go = (id, url) => f.dm({ type: "room", id, url }); return f;
}
test("an encounter saved for a map comes by itself with its own dice and difficulty, grows with a later hero, and comes once, also after a restart", async t => {
  const f = await waiting(t); assert.equal((await f.foes()).length, 0, "nothing before the heroes get there");
  const goblins = l => l.filter(k => /Goblin/.test(k.name)), ogres = l => l.filter(k => /Ogre/.test(k.name));
  await f.go("hero-00a", OTHER); let foes = await f.foes();
  assert.deepEqual([goblins(foes).length, ogres(foes).length], [2, 1], "two for one hero, the most its rule lets come, and the exact number");
  assert.ok(foes.every(k => k.map === OTHER && k.stat)); assert.equal(goblins(foes)[0].hpMax, 8, "7 at Hard"); assert.equal(ogres(foes)[0].hpMax, 59, "fixed numbers");
  await f.go("hero-00b", OTHER); foes = await f.foes();
  assert.equal(goblins(foes).length, 4, "two more for the second hero"); assert.equal(ogres(foes).length, 1, "an exact number does not grow");
  for (const k of foes) await f.dm({ type: "remove", id: k.id });
  await f.restart(); for (const url of [HALL, OTHER]) for (const id of ["hero-00a", "hero-00b"]) await f.go(id, url);
  assert.equal((await f.foes()).length, 0, "it comes once");
});
test("an encounter for the DM to build does not come by itself, one that was built does not come again, and bad ones are refused", async t => {
  const f = await waiting(t, { start: "dm" });
  await f.go("hero-00a", OTHER); assert.equal((await f.foes()).length, 0);
  await f.go("hero-00a", HALL); const g = await waiting(t); await g.dm({ type: "encounterBuild", map: OTHER, entries: [{ monster: OGRE, spawn: spawn({ mode: "fixed", count: 1 }) }] });
  await g.go("hero-00a", OTHER); assert.equal((await g.foes()).length, 1);
  for (const bad of [{ start: "sometime" }, { difficulty: "silly" }, { entries: [] }, { entries: [{ monster: "x y" }] }, { entries: Array.from({ length: 13 }, () => ({ monster: GOBLIN })) }]) assert.equal((await g.action({ type: "scalingSet", scope: "game", settings: wait(bad) }))[0], 400, JSON.stringify(bad).slice(0, 60));
  assert.equal((await g.view()).game.encounters["01 Other"].start, "arrive", "refused ones change nothing");
});
test("without a DM a map's encounter comes too", async t => {
  const f = await fixture(t, { configuration: null, env: { AUTO_STEP_MS: "60000", AUTO_GONE_MS: "60000", AUTO_DM_IDLE_MS: "1" } });
  await f.dm({ type: "sheet", owner: "Player One", sheet: sheet("hero-00a", "Hero One", { room: HALL }) });
  await f.dm({ type: "scalingSet", scope: "game", settings: wait() }); await f.dm({ type: "exitsShown", on: true }).catch(() => {});
  await f.dm({ type: "room", id: "hero-00a", url: OTHER }); await f.sync(f.watcher); assert.equal(f.watcher.state().tokens.filter(k => /Ogre/.test(k.name)).length, 1);
});
test("in a Create session the settings are the campaign's: a new game of it starts with them, and its DM can change them for that game", async t => {
  const { apiFixture } = require("./api-test-kit.js"), f = await apiFixture(t), H = { "content-type": "application/json" }, json = r => r.json();
  const ref = (await json(await f.get("/api/library/campaigns")))[0].ref, first = await f.screen("dm", "First"); let last = { "x-connection": first.id };
  const open = async (campaign, mode) => { const r = await f.post("/api/games", { campaign, mode }, { ...H, ...last }), { game, dmKey } = await json(r); assert.equal(r.status, 201); const dm = await f.screen("dm", "Dana", "&gamekey=" + encodeURIComponent(dmKey)); last = { "x-game-key": dmKey }; return { game, key: { ...H, "x-connection": dm.id, "x-game-key": dmKey }, view: async () => json(await f.get("/api/scaling", { "x-connection": dm.id })) }; };
  const copy = await json(await f.post("/api/library/campaigns/duplicate", { ref, title: "Our tale" }, { ...H, "x-connection": first.id }));
  const made = await open(copy.ref || copy.campaign.ref, "authoring"), v = await made.view(); assert.equal(v.authoring, true); assert.equal(v.campaign, null);
  const map = v.rooms[0].name, settings = { schemaVersion: 1, mode: "custom", difficulty: "story", encounters: { [map]: { entries: [{ monster: OGRE }], start: "arrive" } } };
  const put = body => f.post("/api/creator/scaling", body, made.key);
  assert.equal((await put({ settings: { ...settings, difficulty: "silly" } })).status, 400); assert.equal((await put({})).status, 400); assert.equal((await made.view()).campaign, null);
  const r = await put({ settings }); assert.equal(r.status, 200, await r.clone().text()); assert.equal((await made.view()).campaign.difficulty, "story");
  assert.equal((await f.post("/api/games/" + made.game.id + "/save-to-library", {}, made.key)).status, 200);
  const played = await open(made.game.campaign.ref), seen = await played.view(); assert.equal(seen.authoring, false); assert.equal(seen.game, null); assert.deepEqual(seen.campaign.encounters, settings.encounters);
  assert.equal((await f.post("/api/creator/scaling", { settings: null }, played.key)).status, 200); assert.equal((await played.view()).campaign, null, "this game's own copy only");
});
test("regeneration comes once a round, also when the DM steps back and forward again", async t => {
  const f = await game(t); await f.set("game", custom({ monsters: { [GOBLIN]: { scaling: table({ 1: { maxHp: 60, regeneration: 5 } }) } } }));
  await f.dm({ type: "encounterBuild", map: HALL, entries: [{ monster: GOBLIN, spawn: spawn({ mode: "fixed", count: 2 }) }] }); await f.dm({ type: "initRoll", map: HALL });
  const init = async () => { await f.sync(f.watcher); return f.watcher.state().init[HALL]; }, goblins = new Set((await f.foes()).map(k => k.id)), id = (await init()).order.slice(1).find(o => goblins.has(o.tokenId)).tokenId, // a hero may stand anywhere in the order
    up = async () => { const it = await init(); return it.order[it.turn].tokenId; }, hp = async () => (await f.foes()).find(k => k.id === id).hp, step = type => f.dm({ type, map: HALL });
  await f.dm({ type: "update", id, hp: 20 }); while (await up() !== id) await step("initNext"); assert.equal(await hp(), 25);
  await step("initPrev"); await step("initNext"); assert.equal(await hp(), 25, "the same turn again");
  while ((await init()).round === 1) await step("initNext"); while (await up() !== id) await step("initNext");
  assert.equal(await hp(), 30, "the next round's");
});

test("a creature whose turn starts because the one before it left on its own turn regenerates like any other", async t => {
  const f = await game(t); await f.set("game", custom({ monsters: { [GOBLIN]: { scaling: table({ 1: { maxHp: 60, regeneration: 5 } }) } } }));
  await f.dm({ type: "encounterBuild", map: HALL, entries: [{ monster: GOBLIN, spawn: spawn({ mode: "fixed", count: 3 }) }] }); await f.dm({ type: "initRoll", map: HALL });
  const init = async () => { await f.sync(f.watcher); return f.watcher.state().init[HALL]; }, goblins = new Set((await f.foes()).map(k => k.id)), hp = async id => (await f.foes()).find(k => k.id === id).hp;
  for (const id of goblins) await f.dm({ type: "update", id, hp: 20 });
  // the DM takes the one whose turn it is out of the order, then removes the token of the next one whose turn it is
  for (const leave of [o => f.dm({ type: "initRemove", map: HALL, id: o.id }), o => f.dm({ type: "remove", id: o.tokenId })]) {
    let it = await init();
    const at = it.order.findIndex((o, i) => i > 0 && goblins.has(o.tokenId)), next = it.order[at], before = it.order[at - 1]; // a hero may stand anywhere in the order
    while ((it = await init()).order[it.turn].id !== before.id) await f.dm({ type: "initNext", map: HALL });
    const was = await hp(next.tokenId);
    await leave(before); it = await init();
    assert.equal(it.order[it.turn].id, next.id, "the turn passes to the next one");
    assert.equal(await hp(next.tokenId), was + 5, "and its turn starts as any turn does");
    assert.equal(it.order[it.turn].began, it.round);
    await f.dm({ type: "initPrev", map: HALL }); await f.dm({ type: "initNext", map: HALL });
    assert.equal(await hp(next.tokenId), was + 5, "once");
  }
});
