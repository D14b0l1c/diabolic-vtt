// Run from repository root: node --test app/tests/small-party-fights.test.js
// A table with no DM and a campaign whose creatures have profiles (content/monster-profiles):
//   - one or two heroes meet a third, or two thirds, of a fight written for three: the creature's hit points (never under
//     what the game start gave its token) and the damage it deals; three heroes or more meet it as written
//   - one hero far ahead of the others does not lift the fight's level: the lower of the average and the middle level
//   - after a rescue the creature keeps the damage it took
//   - a guardian (a creature with legendary powers) facing three heroes or more attacks as well as using its power in a turn
//   - with a DM at the table nothing of this applies
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { HALL, OTHER, fixture, sheet } = require("./darkness-kit");
const { actionHeaders, fetchTimed, forgetDM } = require("./server-test-kit");
const { dmOnce } = require("./no-dm-kit");

const FAST = { AUTO_STEP_MS: "100", AUTO_GONE_MS: "300", AUTO_ANSWER_MS: "1200", AUTO_TURN_MS: "400", AUTO_DM_IDLE_MS: "100", AUTO_WIPE_MS: "400" };
// written for three, four and five heroes; it always hits (+20) for 12
const PROFILE = { version: 1, name: "Grumble", type: "Medium fiend", speed: "30 ft.", abilities: { str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10 },
  attacks: [{ name: "Claw", kind: "melee", reach: 5, damageType: "slashing", damage: "Claw" }], powers: [],
  statLines: [{ levels: "1-20", pb: 2, ac: 10, attack: 20, dc: 12, hp: { 3: 90, 4: 120, 5: 150 }, saves: {}, damage: { Claw: "12" } }] };
const grumble = (near, more = {}) => ({ id: "tok-grumble", url: "/minion.svg", name: "Grumble", kind: "monster", owner: "", map: HALL, x: Math.min(0.95, near.x + 0.05), y: near.y, size: 1, hidden: false, conds: [], hp: 20, hpMax: 20, ...more });
const sleep = ms => new Promise(r => setTimeout(r, ms));

// change(saved, heroA's token): the game as a DM left it. extra: more heroes. dm: a DM stays at the table.
async function table(t, change, { extra = [], dm = false, profile = PROFILE, env = {} } = {}) {
  const f = await fixture(t, { configuration: null, env: { ...FAST, ...env } });
  for (const [i, h] of extra.entries()) await f.dm({ type: "sheet", owner: "Player " + (i + 3), sheet: h });
  const content = path.join(path.dirname(f.data), "content");
  fs.mkdirSync(path.join(content, "content", "monster-profiles"), { recursive: true });
  fs.writeFileSync(path.join(content, "content", "monster-profiles", profile.name + ".json"), JSON.stringify(profile));
  const saved = await f.saved();
  await f.stop();
  for (const s of saved.sheets) if (!s.role) { s.hp = s.hpMax = 400; }
  change(saved, saved.tokens.find(k => k.sheetId === "hero-00a"));
  fs.writeFileSync(f.file, JSON.stringify(saved));
  if (!dm) forgetDM(f.base);
  await f.start();
  if (!dm) f.dm = a => dmOnce(f.base, a); // no DM screen stays at this table: each press of the test's comes and goes
  f.one = await f.screen("player", "Player One", "hero-00a");
  await sleep(400);
  f.send = async a => {
    const r = await fetchTimed(f.base + "/api/action", { method: "POST", headers: await actionHeaders(f.base, "player", "Player One"), body: JSON.stringify({ who: "Player One", role: "player", connection: f.one.id, ...a }) });
    return r.status === 200 ? r.json() : { status: r.status };
  };
  f.kick = () => { const k = f.one.state().tokens.find(k => k.sheetId === "hero-00a"); return f.send({ type: "move", id: k.id, x: k.x, y: k.y }); };
  f.when = async (what, check, ms = 90000) => { for (const end = Date.now() + ms; ;) { const s = await f.saved(), v = check(s); if (v) return v; if (Date.now() > end) assert.fail("did not happen: " + what + " " + f.output.slice(-1500) + JSON.stringify([s.tokens.find(k => k.id === "tok-grumble"), s.init, s.sheets.filter(h => !h.role).map(h => h.hp), s.monsterMove, s.pendingHit, (s.chat || []).slice(-8).map(c => c.text)]).slice(0, 2500)); await sleep(700); } }; // not too often: reading the game counts as a DM at work, and the game waits while one is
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

// a guardian: one power a fight (6, half on a save) and a legendary power to its name
const KING = { ...PROFILE, name: "Grumble King",
  powers: [{ name: "Roar", level: 1, kind: "action", uses: 1, per: "encounter", range: "30 ft.", save: "con", onSave: "half", damage: "Roar", damageType: "thunder", text: "A roar." }, { name: "Stomp", level: 1, kind: "legendary", text: "It stomps." }],
  statLines: [{ levels: "1-20", pb: 2, ac: 10, attack: 20, dc: 12, hp: { 3: 90, 4: 120, 5: 150 }, saves: {}, damage: { Claw: "12", Roar: "6" } }] };
// what the table was told in the turn the guardian used its power: from "uses Roar!" to the next hero's turn going by
const roarTurn = s => { const c = (s.chat || []).map(e => e.text || ""), i = c.findIndex(x => /uses Roar!/.test(x)); if (i < 0) return null; const rest = c.slice(i + 1), j = rest.findIndex(x => /waits this turn out/.test(x)); return j < 0 ? null : rest.slice(0, j); };
const strikes = lines => lines.filter(x => /Grumble King (hits|misses)/.test(x));

test("a guardian facing four heroes with no DM uses its power and attacks in the same turn", async t => {
  const f = await table(t, (s, a) => { s.tokens.push(grumble(a, { name: "Grumble King" })); },
    { profile: KING, extra: [sheet("hero-00c", "Hero C"), sheet("hero-00d", "Hero D")] });
  await f.kick();
  await f.when("the creature takes its numbers", s => beast(s).stat && beast(s));
  await f.send({ type: "initMine", sheetId: "hero-00a" });
  const lines = await f.when("its turn with the power is over", roarTurn);
  assert.equal(strikes(lines).length, 1, "the power and then the claw, in one turn: " + lines.join(" | "));
});

test("the same guardian facing two heroes uses its power in place of its attack, as before", async t => {
  const f = await table(t, (s, a) => { s.tokens.push(grumble(a, { name: "Grumble King" })); }, { profile: KING });
  await f.kick();
  await f.when("the creature takes its numbers", s => beast(s).stat && beast(s));
  await f.send({ type: "initMine", sheetId: "hero-00a" });
  const lines = await f.when("its turn with the power is over", roarTurn);
  assert.equal(strikes(lines).length, 0, "the power and nothing more in that turn: " + lines.join(" | "));
});

test("with a DM at the table the same guardian facing four heroes uses its power in place of its attack", async t => {
  const f = await table(t, (s, a) => { s.tokens.push(grumble(a, { name: "Grumble King" })); },
    { profile: KING, dm: true, env: { AUTO_DM_IDLE_MS: "600000" }, extra: [sheet("hero-00c", "Hero C"), sheet("hero-00d", "Hero D")] }); // a DM who is not taken for gone
  await f.dm({ type: "initRoll", map: HALL });
  for (let i = 0; i < 12; i++) { // the DM runs the fight by hand, turn by turn, until the guardian has had its turn
    const s = await f.saved(), it = s.init[HALL], o = it && !it.waiting && it.order[it.turn];
    if ((s.chat || []).some(e => /uses Roar!/.test(e.text || "")) && o && o.tokenId !== "tok-grumble") break;
    if (!o) { await f.dm({ type: "initFill", map: HALL }); continue; }
    await f.dm(o.tokenId === "tok-grumble" ? { type: "monsterGo", map: HALL } : { type: "initNext", map: HALL });
  }
  const c = (await f.saved()).chat.map(e => e.text || ""), i = c.findIndex(x => /uses Roar!/.test(x));
  assert.ok(i >= 0, "the guardian used its power: " + c.slice(-6).join(" | "));
  assert.equal(strikes(c.slice(i + 1)).length, 0, "and did not attack as well: " + c.slice(i + 1).join(" | "));
});

test("heroes who come later: one went ahead and met a third of the fight, with four there it is the fight as written, less the damage done", async t => {
  const f = await table(t, (s, a) => { away(s, ["hero-00b", "hero-00c", "hero-00d"]); s.tokens.push(grumble(a)); },
    { extra: [sheet("hero-00c", "Hero C"), sheet("hero-00d", "Hero D")] });
  await f.kick();
  const first = await f.when("the creature takes its numbers for one", s => beast(s).stat && beast(s));
  assert.equal(first.hpMax, 30);
  await f.dm({ type: "update", id: "tok-grumble", hp: 21 }); // nine points of damage done
  await f.dm({ type: "room", id: "hero-00b", url: HALL });
  await f.kick();
  const two = await f.when("it is the fight for two", s => beast(s).hpMax === 60 && beast(s));
  assert.equal(two.hp, 51); assert.ok(Math.abs(two.stat.ease - 2 / 3) < 1e-9);
  for (const id of ["hero-00c", "hero-00d"]) await f.dm({ type: "room", id, url: HALL });
  await f.kick();
  // (as written from the third hero on: the column of the moment the third came, as a fight's numbers always were)
  const four = await f.when("it is the fight as written", s => beast(s).hpMax >= 90 && beast(s));
  assert.equal(four.hpMax - four.hp, 9, "the damage it took stays");
  assert.equal(four.stat.ease, undefined);
});

test("a DM screen at the table whose DM sits still past the idle time: the game runs itself, so the lone hero meets a third and the guardian uses its whole turn", async t => {
  const f = await table(t, (s, a) => { away(s, ["hero-00b"]); s.tokens.push(grumble(a)); }, { dm: true }); // idle after 100 ms
  f.watcher = await f.screen("dm", "Test DM");
  const dmSees = () => f.watcher.state().tokens.find(k => k.id === "tok-grumble");
  for (const end = Date.now() + 30000; !(dmSees() && dmSees().stat) && Date.now() < end;) { await sleep(400); await f.kick(); } // only watching: the DM sits still
  assert.equal(dmSees().hpMax, 30, "a third of 90");
  assert.ok(Math.abs(dmSees().stat.ease - 1 / 3) < 1e-9);
  const g = await table(t, (s, a) => { s.tokens.push(grumble(a, { name: "Grumble King" })); },
    { profile: KING, dm: true, extra: [sheet("hero-00c", "Hero C"), sheet("hero-00d", "Hero D")] });
  g.watcher = await g.screen("dm", "Test DM");
  require("./turn-kit").endsTurns(t, g.base, HALL, [{ screen: g.one, id: "hero-00a" }]); // Hero A's player is at its screen and ends its turns
  await sleep(600);
  await g.kick();
  const chat = () => [...g.watcher.hello.state.chat, ...g.watcher.messages.filter(m => m.type === "chat").map(m => m.entry)].map(e => e.text || "");
  const turn = () => roarTurn({ chat: chat().map(text => ({ text })) });
  // (with the DM's screen there, the next hero's turn waits for its player: what follows the power is read as it comes)
  const after = () => { const c = chat(), i = c.findIndex(x => /uses Roar!/.test(x)); return i < 0 ? [] : c.slice(i + 1); };
  for (const end = Date.now() + 60000; !strikes(after()).length && Date.now() < end;) await sleep(300);
  assert.ok(chat().some(x => /uses Roar!/.test(x)), "the guardian used its power: " + chat().slice(-8).join(" | "));
  assert.ok(strikes(after()).length >= 1, "and attacked in the same turn: " + after().join(" | "));
});

test("a DM who is at it: the lone hero's fight is as written", async t => {
  const f = await table(t, (s, a) => { away(s, ["hero-00b"]); s.tokens.push(grumble(a)); }, { dm: true, env: { AUTO_DM_IDLE_MS: "600000" } });
  await f.dm({ type: "initRoll", map: HALL });
  const b = beast(await f.saved());
  assert.ok(b.stat, "the creature has taken its numbers");
  assert.equal(b.hpMax, 90, "as written, not a third"); assert.equal(b.stat.ease, undefined);
});

test("a creature written with 1 hit point still has 1 for a lone hero", async t => {
  const TINY = { ...PROFILE, statLines: [{ ...PROFILE.statLines[0], hp: 1 }] };
  const f = await table(t, (s, a) => { away(s, ["hero-00b"]); const g = grumble(a); delete g.hp; delete g.hpMax; s.tokens.push(g); }, { profile: TINY });
  await f.kick();
  const locked = await f.when("the creature takes its numbers", s => beast(s).stat && beast(s));
  assert.equal(locked.hpMax, 1); assert.equal(locked.hp, 1);
});
