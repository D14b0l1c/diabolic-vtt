// Run from repository root: node --test app/tests/turn-guide.test.js
// The turn helper: what the server marks (engine/turn-guide.js, turnMark, attack rolls, Dash, movement), when it resets, that it
// survives a restart, who is told and who may correct it, that it stops nothing, and the words a player reads.
"use strict";
const test = require("node:test"), assert = require("node:assert/strict");
const { HALL, fixture } = require("./darkness-kit");
const Guide = require("../engine/turn-guide.js"), Helper = require("../client/turn-helper.js");

const A = "hero-00a", B = "hero-00b";
async function fight(t) {
  const f = await fixture(t, { configuration: null });
  await f.dm({ type: "initRoll", map: HALL }); await f.sync(f.watcher);
  const it = () => f.watcher.state().init[HALL], up = () => it().order[it().turn].tokenId, id = name => f.token(name).id;
  const next = async name => { do { await f.dm({ type: "initNext", map: HALL }); await f.sync(f.watcher); } while (up() !== id(name)); };
  if (up() !== id("Hero A")) await next("Hero A");
  const { one, two, table } = await f.players();
  const row = (screen, hero = A) => (screen.state().turnGuide || []).find(r => r.sheetId === hero);
  const act = async (a, screen, who) => { const out = await f.action({ connection: screen.id, ...a }, who, "player"); await f.sync(one, two, f.watcher); return out; };
  const mark = (part, used, screen = one, who = "Player One", hero = A) => act({ type: "turnMark", map: HALL, sheetId: hero, part, used }, screen, who);
  return { f, one, two, table, row, act, mark, next, id };
}
const parts = r => [r.up, r.action, r.bonus, r.reaction];

test("an attack roll, a Dash and the movement are marked by the game; the turn starts fresh, the reaction on the hero's own turn", async t => {
  const g = await fight(t), { f, one, two, row, act, mark, next } = g;
  assert.deepEqual(parts(row(one)), [true, "", "", ""]);
  assert.deepEqual(row(one).move, { speed: 30, left: 30 });
  // a saving throw or a check is no action; an attack roll is
  await act({ type: "roll", expr: "1d20+2", label: "Hero A: Dexterity save" }, one, "Player One");
  assert.equal(row(one).action, "");
  assert.equal((await act({ type: "roll", expr: "1d20+5", label: "Hero A: Longsword to hit" }, one, "Player One"))[0], 204);
  assert.deepEqual(parts(row(one)), [true, "attack", "", ""]);
  // a second attack, a bonus action spell and a second Dash are all still allowed: it is a guide
  assert.equal((await act({ type: "roll", expr: "1d20+5", label: "Hero A: Longsword to hit" }, one, "Player One"))[0], 204);
  const [status, said] = await act({ type: "initDash", map: HALL, tokenId: g.id("Hero A") }, one, "Player One");
  assert.deepEqual([status, JSON.parse(said).message], [200, "Dash used. You can move twice your speed this turn."]);
  assert.deepEqual([row(one).action, row(one).move], ["attack", { speed: 60, left: 60, dash: true }], "the first reason stays, the allowance doubles");
  await mark("bonus", true); await mark("reaction", true); await mark("movement", true);
  assert.deepEqual([...parts(row(one)), row(one).move.left], [true, "attack", "hand", "hand", 0]);
  // the next hero's turn: A's reaction stays used until A's own turn starts
  await next("Hero B"); await f.sync(one, two);
  assert.deepEqual([row(one).up, row(one).reaction, row(one).move], [false, "hand", undefined]);
  assert.deepEqual(parts(row(two, B)), [true, "", "", ""]);
  await next("Hero A"); await f.sync(one);
  assert.deepEqual([...parts(row(one)), row(one).move], [true, "", "", "", { speed: 30, left: 30 }]);
});

test("an attack rolled on somebody else's turn marks nothing; a reaction can be tapped then, an action cannot", async t => {
  const g = await fight(t), { f, one, two, row, act, mark, next } = g;
  await next("Hero B"); await f.sync(one, two);
  await act({ type: "roll", expr: "1d20+5", label: "Hero A: Longsword to hit" }, one, "Player One");
  assert.deepEqual([parts(row(one)), parts(row(two, B))], [[false, "", "", ""], [true, "", "", ""]]);
  assert.equal((await mark("reaction", true))[0], 204);
  assert.equal(row(one).reaction, "hand");
  const [status, said] = await mark("action", true);
  assert.deepEqual([status, JSON.parse(said).message], [200, "That counts on Hero A's own turn. Only the reaction can be used on other turns."]);
});

test("marks survive a reload and a restart; the DM sees and corrects them; another player neither sees nor changes them", async t => {
  const g = await fight(t), { f, one, two, row, act, mark } = g;
  await act({ type: "roll", expr: "1d20+5", label: "Hero A: Longsword to hit" }, one, "Player One");
  await mark("reaction", true);
  assert.equal(row(two), undefined, "another player's screen is not sent Hero A's marks");
  assert.equal(JSON.stringify(two.state().init).includes('"did"'), false);
  assert.deepEqual(f.watcher.state().turnGuide.map(r => r.sheetId).sort(), [A, B]);
  assert.equal((await mark("action", false, two, "Player Two"))[0], 400);
  assert.equal(row(f.watcher).action, "attack");
  for (const bad of [{ part: "speech", used: true }, { part: "action", used: "yes" }, { part: "dash", used: true }, { part: "__proto__", used: true }])
    assert.equal((await act({ type: "turnMark", map: HALL, sheetId: A, ...bad }, one, "Player One"))[0], 400, JSON.stringify(bad));
  await f.restart();
  const again = await f.screen("player", "Player One", A);
  assert.deepEqual(parts(row(again)), [true, "attack", "", "hand"]);
  await f.dm({ type: "turnMark", map: HALL, sheetId: A, part: "action", used: false }); await f.sync(again);
  assert.deepEqual(parts(row(again)), [true, "", "", "hand"]);
  await f.dm({ type: "turnMark", map: HALL, sheetId: A, part: "movement", used: true }); await f.sync(again);
  assert.equal(row(again).move.left, 0);
  await f.dm({ type: "turnMark", map: HALL, sheetId: A, part: "movement", used: false }); await f.sync(again);
  assert.equal(row(again).move.left, 30);
  await f.dm({ type: "initEnd", map: HALL }); await f.sync(again);
  assert.equal("turnGuide" in again.state(), false, "no fight, nothing to say");
});

test("a Dash takes the action and gives it back when undone", async t => {
  const g = await fight(t), { one, row, act, mark } = g;
  await act({ type: "initDash", map: HALL, tokenId: g.id("Hero A") }, one, "Player One");
  assert.deepEqual([row(one).action, row(one).move.left], ["dash", 60]);
  await mark("dash", false);
  assert.deepEqual([row(one).action, row(one).move], ["", { speed: 30, left: 30 }]);
});

test("the engine: marks keep their first reason, unknown parts change nothing, nobody has a row while rolls are awaited", () => {
  const o = { tokenId: "a" }, it = { order: [o, { tokenId: "b" }], turn: 0, round: 1 };
  assert.equal(Guide.mark(o, "action", "attack"), true); assert.equal(Guide.mark(o, "action", "dash"), false); assert.deepEqual(o.did, { action: "attack" });
  assert.equal(Guide.mark(o, "toString", "hand"), false); assert.equal(Guide.mark(o, "action", null), true); assert.equal("did" in o, false);
  const state = { init: { "/m": it }, tokens: [{ id: "a", map: "/m", sheetId: "h" }, { id: "b", map: "/m", sheetId: "n" }], sheets: [{ id: "h" }, { id: "n", role: "npc" }] };
  assert.deepEqual(Guide.rows(state, () => ({})).map(r => r.sheetId), ["h"]);
  it.waiting = true; assert.deepEqual(Guide.rows(state, () => ({})), []);
  assert.equal(Guide.savedAgainst("Ash: Sacred Flame damage (radiant; Dex save, DC 13)"), "Ash");
  assert.equal(Guide.savedAgainst("Ash: Longsword damage"), null);
});

test("the words: what is left, a hint from the hero's own class, down and stunned, and names are escaped", () => {
  const row = { map: "/m", sheetId: "h", tokenId: "t", up: true, action: "", bonus: "", reaction: "", move: { speed: 30, left: 20 } };
  const hero = { id: "h", name: "Ash", hp: 8, classes: [{ classId: "rogue", level: 2 }], attacks: [{ name: "Rapier" }] };
  let g = Helper.guide(row, hero, null);
  assert.deepEqual(g.steps.map(s => [s.name, s.used, s.state]), [["Move", false, "20 of 30 feet left"], ["Action", false, "ready"], ["Bonus action", false, "ready"], ["Reaction", false, "ready"]]);
  assert.match(g.steps[1].hint, /tap Attack for your Rapier/); assert.match(g.steps[2].hint, /Cunning Action/);
  assert.equal(g.next, "Next: move if you want to, then use your action.");
  assert.match(Helper.guide(row, { ...hero, classes: [{ classId: "wizard", level: 1 }] }, null).steps[2].hint, /Most turns have none/);
  assert.match(Helper.guide(row, { ...hero, classes: [{ classId: "cleric", level: 1 }] }, [{ name: "Healing Word", time: "bonus", ways: [{ left: 1 }] }]).steps[2].hint, /Healing Word/);
  g = Helper.guide({ ...row, action: "attack" }, hero, null);
  assert.deepEqual([g.steps[1].state, g.next], ["used (attack)", "You can still move 20 feet. Done? Tap End my turn."]);
  assert.equal(Helper.guide({ ...row, action: "attack", move: { speed: 30, left: 0 } }, hero, null).next, "All done? Tap End my turn.");
  assert.deepEqual(Helper.guide({ ...row, up: false }, hero, null).steps.map(s => s.part), ["reaction"]);
  assert.match(Helper.guide(row, { ...hero, hp: 0 }, null).note, /Roll a death save/);
  assert.match(Helper.guide({ ...row, stuck: "stunned" }, hero, null).note, /You are stunned/);
  // the DM's row of a hero at 0 health says so and offers no action to mark
  const down = death => Helper.dmHtml([row], [{ ...hero, hp: 0, death }]);
  assert.match(down({ s: 0, f: 1 }), /Ash<\/b> <small>\(now\)<\/small> <small>down: a death save/); assert.match(down({ s: 3, f: 0 }), /stable/); assert.match(down({ s: 0, f: 3 }), /dead/);
  assert.equal(/<button/.test(down({ s: 0, f: 0 })), false); assert.match(Helper.dmHtml([row], [hero]), /data-turn="action"/);
  const html = Helper.boxHtml(row, { ...hero, name: "<img src=x>" }, null);
  assert.equal(html.includes("<img"), false);
  assert.match(Helper.chips(row), /Move: 20 ft left/); assert.equal(Helper.chips({ ...row, up: false }), "");
});
