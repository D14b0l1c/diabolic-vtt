// Run from repository root: node --test app/tests/small-party-fights.test.js
// A table with no DM and a campaign whose creatures have profiles (content/monster-profiles):
//   - one or two heroes meet a third, or two thirds, of a fight written for three: the creature's hit points (never under
//     what the game start gave its token) and the damage it deals; three heroes or more meet it as written
//   - one hero far ahead of the others does not lift the fight's level: the lower of the average and the middle level
//   - after a rescue the creature keeps the damage it took
//   - with a DM at the table nothing of this applies
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { HALL, OTHER, fixture, sheet } = require("./darkness-kit");
const { actionHeaders, fetchTimed, forgetDM } = require("./server-test-kit");

const FAST = { AUTO_STEP_MS: "100", AUTO_GONE_MS: "300", AUTO_ANSWER_MS: "1200", AUTO_TURN_MS: "1500", AUTO_DM_IDLE_MS: "200", AUTO_WIPE_MS: "400" };
// written for three, four and five heroes; it always hits (+20) for 12
const PROFILE = { version: 1, name: "Grumble", type: "Medium fiend", speed: "30 ft.", abilities: { str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10 },
  attacks: [{ name: "Claw", kind: "melee", reach: 5, damageType: "slashing", damage: "Claw" }], powers: [],
  statLines: [{ levels: "1-20", pb: 2, ac: 10, attack: 20, dc: 12, hp: { 3: 90, 4: 120, 5: 150 }, saves: {}, damage: { Claw: "12" } }] };
const grumble = (near, more = {}) => ({ id: "tok-grumble", url: "/minion.svg", name: "Grumble", kind: "monster", owner: "", map: HALL, x: Math.min(0.95, near.x + 0.05), y: near.y, size: 1, hidden: false, conds: [], hp: 20, hpMax: 20, ...more });
const sleep = ms => new Promise(r => setTimeout(r, ms));

// change(saved, heroA's token): the game as a DM left it. extra: more heroes. dm: a DM stays at the table.
async function table(t, change, { extra = [], dm = false } = {}) {
  const f = await fixture(t, { configuration: null, env: FAST });
  for (const [i, h] of extra.entries()) await f.dm({ type: "sheet", owner: "Player " + (i + 3), sheet: h });
  const content = path.join(path.dirname(f.data), "content");
  fs.mkdirSync(path.join(content, "content", "monster-profiles"), { recursive: true });
  fs.writeFileSync(path.join(content, "content", "monster-profiles", "Grumble.json"), JSON.stringify(PROFILE));
  const saved = await f.saved();
  await f.stop();
  for (const s of saved.sheets) if (!s.role) { s.hp = s.hpMax = 400; }
  change(saved, saved.tokens.find(k => k.sheetId === "hero-00a"));
  fs.writeFileSync(f.file, JSON.stringify(saved));
  if (!dm) forgetDM(f.base);
  await f.start();
  f.one = await f.screen("player", "Player One", "hero-00a");
  await sleep(400);
  f.send = async a => {
    const r = await fetchTimed(f.base + "/api/action", { method: "POST", headers: await actionHeaders(f.base, "player", "Player One"), body: JSON.stringify({ who: "Player One", role: "player", connection: f.one.id, ...a }) });
    return r.status === 200 ? r.json() : { status: r.status };
  };
  f.kick = () => { const k = f.one.state().tokens.find(k => k.sheetId === "hero-00a"); return f.send({ type: "move", id: k.id, x: k.x, y: k.y }); };
  f.when = async (what, check, ms = 90000) => { for (const end = Date.now() + ms; ;) { const s = await f.saved(), v = check(s); if (v) return v; if (Date.now() > end) assert.fail("did not happen: " + what + " " + f.output.slice(-1500) + JSON.stringify([s.tokens.find(k => k.id === "tok-grumble"), s.init, s.sheets.filter(h => !h.role).map(h => h.hp)]).slice(0, 300)); await sleep(100); } };
  return f;
}
const away = (s, ids) => { for (const id of ids) { s.sheets.find(x => x.id === id).room = OTHER; for (const k of s.tokens.filter(k => k.sheetId === id)) k.map = OTHER; } };
const beast = s => s.tokens.find(k => k.id === "tok-grumble");
// the first hit the hero took: the hit points lost, when the fight has gone that far
const firstHit = s => { const a = s.sheets.find(x => x.id === "hero-00a"); return a.hp < 400 ? 400 - a.hp : 0; };

test("one hero with no DM meets a third of the fight: hit points, never under the token's own, and damage", async t => {
  const f = await table(t, (s, a) => { away(s, ["hero-00b"]); s.tokens.push(grumble(a)); });
  await f.kick();
  const locked = await f.when("the fight starts and the creature takes its numbers", s => beast(s).stat && beast(s));
  assert.equal(locked.hpMax, 30, "90 for three heroes, a third for one");
  assert.ok(Math.abs(locked.stat.ease - 1 / 3) < 1e-9);
  await f.send({ type: "initMine", sheetId: "hero-00a" });
  const lost = await f.when("it hits", firstHit);
  assert.equal(lost % 4, 0, "each hit is 4, a third of 12: " + lost);
});

test("the token's own hit points at the start are the least it has", async t => {
  const f = await table(t, (s, a) => { away(s, ["hero-00b"]); s.tokens.push(grumble(a, { hp: 45, hpMax: 45 })); });
  await f.kick();
  const locked = await f.when("the creature takes its numbers", s => beast(s).stat && beast(s));
  assert.equal(locked.hpMax, 45);
});

test("two heroes meet two thirds of it", async t => {
  const f = await table(t, (s, a) => { s.tokens.push(grumble(a)); });
  await f.kick();
  const locked = await f.when("the creature takes its numbers", s => beast(s).stat && beast(s));
  assert.equal(locked.hpMax, 60);
  await f.send({ type: "initMine", sheetId: "hero-00a" });
  const s = await f.when("a hero is hit", x => x.sheets.some(h => !h.role && h.hp < 400) && x);
  for (const h of s.sheets.filter(h => !h.role)) assert.equal((400 - h.hp) % 8, 0, "each hit is 8: " + h.hp);
});

test("four heroes, one far ahead: the fight is as written, at the level of the others", async t => {
  const f = await table(t, (s, a) => { s.tokens.push(grumble(a)); },
    { extra: [sheet("hero-00c", "Hero C"), sheet("hero-00d", "Hero D", { level: 11 })] });
  await f.kick();
  const locked = await f.when("the creature takes its numbers", s => beast(s).stat && beast(s));
  assert.equal(locked.hpMax, 120, "the column for four heroes");
  assert.equal(locked.stat.ease, undefined);
  assert.equal(locked.stat.L, 3, "levels 3, 3, 3 and 11: the average is 5, the middle one 3");
  await f.send({ type: "initMine", sheetId: "hero-00a" });
  const s = await f.when("a hero is hit", x => x.sheets.some(h => !h.role && h.hp < 400) && x);
  for (const h of s.sheets.filter(h => !h.role)) assert.equal((400 - h.hp) % 12, 0, "each hit is 12: " + h.hp);
});

test("with a DM at the table one hero meets the fight as written", async t => {
  const f = await table(t, (s, a) => { away(s, ["hero-00b"]); s.tokens.push(grumble(a)); }, { dm: true });
  await f.dm({ type: "initRoll", map: HALL });
  const locked = await f.when("the creature takes its numbers", s => beast(s).stat && beast(s));
  assert.equal(locked.hpMax, 90, "the nearest column, for three heroes");
  assert.equal(locked.stat.ease, undefined);
});

test("after a rescue the creature keeps the damage it took", async t => {
  const f = await table(t, (s, a) => {
    away(s, ["hero-00b"]);
    s.tokens.push(grumble(a, { hp: 11, hpMax: 30, stat: { L: 3, heroes: 1, ease: 1 / 3, floor: 20, pools: {}, max: {}, used: {} } }));
    const hero = s.sheets.find(x => x.id === "hero-00a"); hero.hp = 0; hero.death = { s: 0, f: 3 };
  });
  await f.kick();
  const s = await f.when("help came", x => x.sheets.find(h => h.id === "hero-00a").hp > 0 && x);
  assert.equal(beast(s).hp, 11, "what was done to it stays done");
  assert.equal(beast(s).hpMax, 30);
  assert.ok(Math.abs(beast(s).stat.ease - 1 / 3) < 1e-9, "and it is still a third of the fight");
});
