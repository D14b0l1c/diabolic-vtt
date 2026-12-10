// Run from repository root: node --test app/tests/concentration-server.test.js
// Concentration and triggered events in live play (engine/concentration-2014.js and effects.js through server.js): one
// casting per creature holding effects on several targets, the Constitution save damage asks for, what ends it, who is told,
// effects that end at the start or end of a creature's turn (never twice when the tracker is stepped back), death as an
// event, and all of it kept across a restart and a backup restore.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { fetchTimed: fetch } = require("./server-test-kit.js");
const { HALL, fixture } = require("./darkness-kit.js");

const post = async (f, a, screen) => {
  const r = await fetch(f.base + "/api/action", { method: "POST", headers: { "Content-Type": "application/json", "x-connection": screen.id }, body: JSON.stringify(a) });
  return [r.status, await r.text()];
};
const json = ([status, text]) => [status, text ? JSON.parse(text) : null];
const dm = async (f, a) => { const r = json(await f.action(a)); await f.sync(f.watcher); return r; };
async function table(t) {
  const f = await fixture(t, { configuration: null });
  await f.dm({ type: "add", name: "Ghoul", kind: "monster", map: HALL, x: 0.5, y: 0.2, hpMax: 22, url: "" });
  await f.sync(f.watcher);
  return f;
}
const said = f => f.watcher.messages.filter(m => m.type === "chat" && m.entry.sys).map(m => m.entry.text);
const fx = f => f.watcher.state().effects || {};
const active = f => fx(f).active || [];
const conc = f => fx(f).concentration || [];
const bless = { id: "bless", name: "Bless", duration: { kind: "rounds", rounds: 10 }, operations: [{ kind: "add", stat: "attack", value: 1 }, { kind: "add", stat: "saves", value: 1 }] };
const put = (f, name, effect, extra = {}) => dm(f, { type: "effectApply", tokenId: f.token(name).id, effect, ...extra });
const conds = (f, name) => f.token(name).conds || [];

test("one casting holds effects on several targets; a new casting ends the first and takes every one of its effects off", async t => {
  const f = await table(t);
  const { one, two } = await f.players();
  const from = { sourceId: f.token("Hero A").id };
  assert.deepEqual(await put(f, "Hero A", bless, { ...from, concentration: "new", concentrationId: "cast-1" }), [200, { message: "Bless is on Hero A, held by Hero A's concentration." }]);
  assert.deepEqual(await put(f, "Hero B", bless, { ...from, concentration: "cast-1", instanceId: "fx-b" }), [200, { message: "Bless is on Hero B, held by Hero A's concentration." }]);
  assert.deepEqual(conc(f).map(c => [c.id, c.target, c.name, c.visibility, c.holds]), [["cast-1", "Hero A", "Bless", "indicator", 2]]);
  assert.deepEqual(active(f).map(e => e.concentration), ["cast-1", "cast-1"]);
  // the chip is set by the server; the spell's name goes to the hero's own player only
  assert.ok(conds(f, "Hero A").includes("concentrating"));
  await f.sync(one, two);
  assert.deepEqual(one.state().effects.concentration, [{ tokenId: f.token("Hero A").id, target: "Hero A", name: "Bless", saves: 0 }]);
  assert.equal(two.state().effects.concentration, undefined);
  assert.equal(two.state().effects.concentrationOn, undefined);
  assert.ok(two.state().tokens.find(x => x.name === "Hero A").conds.includes("concentrating"), "the indicator is public");
  assert.ok(two.said("Hero A is concentrating."));
  assert.ok(!two.said("Hero A is concentrating on Bless."));
  assert.ok(one.said("Hero A is concentrating on Bless."));
  // a request repeated with the same instance id changes nothing; a casting that is not the source's now is refused
  for (const how of ["cast-1", "new"]) // the same instance again, even asking for a new casting: nothing changes
    assert.deepEqual(await put(f, "Hero B", bless, { ...from, concentration: how, instanceId: "fx-b" }), [200, { message: "That effect (fx-b) was already put on: nothing changed." }]);
  assert.deepEqual(conc(f).map(c => [c.id, c.holds]), [["cast-1", 2]]);
  const [status, text] = await f.action({ type: "effectApply", tokenId: f.token("Ghoul").id, effect: bless, sourceId: f.token("Hero B").id, concentration: "cast-1" });
  assert.equal(status, 400); assert.match(text, /Hero B is not concentrating on that casting now/);
  const [s2, t2] = await f.action({ type: "effectApply", tokenId: f.token("Ghoul").id, effect: bless, concentration: "new" });
  assert.equal(s2, 400); assert.match(t2, /needs its source/);
  // the same spell cast again is a new casting: the first ends, with its effects on both heroes
  await put(f, "Ghoul", { id: "bane", name: "Bane", operations: [{ kind: "add", stat: "attack", value: -1 }] }, { ...from, concentration: "new" });
  assert.deepEqual(active(f).map(e => [e.name, e.target]), [["Bane", "Ghoul"]]);
  assert.ok(said(f).includes("Bless on Hero B has ended: Hero A's concentration ended."), "players are not told the new spell");
  assert.ok(said(f).includes("Hero A is no longer concentrating: it began concentrating on something else."));
  assert.equal(fx(f).ended.find(e => e.target === "Hero B").reason, "Hero A's concentration on Bless ended (it began concentrating on Bane)");
  assert.deepEqual(conc(f).map(c => [c.name, c.holds]), [["Bane", 1]]);
  // the DM ends it: the effect comes off and the chip goes
  assert.deepEqual(await dm(f, { type: "concentrationEnd", tokenId: f.token("Hero A").id }), [200, { message: "Hero A is no longer concentrating on Bane." }]);
  assert.deepEqual([active(f), conc(f), conds(f, "Hero A").includes("concentrating")], [[], [], false]);
  assert.equal(fx(f).ended.at(-1).reason, "Hero A's concentration on Bane ended (the DM ended it)");
});

test("damage asks the hero's player for a Constitution save at DC max(10, half); the answer keeps or ends it, and a late answer changes nothing", async t => {
  const f = await table(t);
  const { one, two } = await f.players();
  await dm(f, { type: "concentrationStart", tokenId: f.token("Hero A").id, name: "Bless", concentrationId: "c-1" });
  await put(f, "Hero B", bless, { sourceId: f.token("Hero A").id, concentration: "c-1" });
  await f.dm({ type: "sheetHp", id: "hero-00a", mode: "damage", amount: 8 }); await f.sync(f.watcher, one, two);
  const ask = one.state().encounterRolls.at(-1);
  assert.deepEqual([ask.label, ask.expr], ["Constitution save (concentration)", "1d20+0"]);
  assert.equal(f.watcher.state().encounterRolls.at(-1).dc, 10);
  assert.deepEqual(two.state().encounterRolls, [], "only the hero's own player is asked");
  assert.ok(said(f).includes("🔒 Hero A took 8 damage while concentrating on Bless: Constitution save DC 10, asked of Player One."));
  assert.equal(conc(f)[0].saves.length, 1);
  await post(f, { type: "encounterRespond", id: ask.id }, one); await f.sync(f.watcher);
  const r = f.watcher.state().encounterRolls.find(x => x.id === ask.id);
  assert.equal(r.success, r.result.total >= 10);
  if (r.success) assert.deepEqual(conc(f).map(c => [c.name, c.saves.length]), [["Bless", 0]]);
  else assert.deepEqual([conc(f), active(f)], [[], []]);
  // the damage of a big hit: DC is half of it. A new casting comes before the answer: the old save is cancelled and never ends it
  await dm(f, { type: "concentrationStart", tokenId: f.token("Hero A").id, name: "Bless", concentrationId: "c-2" });
  await f.dm({ type: "encounterHP", map: HALL, sheetId: "hero-00a", mode: "damage", amount: 1 }); // a monster's minimum
  let hit; // a confirmed monster attack (AC 1: only a natural 1 misses, and then it is rolled again)
  for (let i = 0; i < 20 && !(hit && hit.status === "pending"); i++) {
    await f.dm({ type: "monsterCombatRoll", map: HALL, tokenId: f.token("Ghoul").id, sheetId: "hero-00a", acMode: "final", ac: 1 }); await f.sync(f.watcher);
    hit = f.watcher.state().monsterCombatRolls.at(-1);
  }
  await f.dm({ type: "sheetPatch", id: "hero-00a", patch: { hpMax: 200, hp: 200 } });
  await dm(f, { type: "monsterCombatResolve", id: hit.id, amount: 24 });
  assert.deepEqual(conc(f)[0].saves.map(s => s.dc), [10, 12]);
  const late = f.watcher.state().encounterRolls.filter(x => x.status === "pending").at(-1);
  await dm(f, { type: "concentrationStart", tokenId: f.token("Hero A").id, name: "Shield of Faith", concentrationId: "c-3" });
  assert.equal(f.watcher.state().encounterRolls.find(x => x.id === late.id).status, "cancelled");
  assert.equal((await post(f, { type: "encounterRespond", id: late.id }, one))[0], 400);
  assert.deepEqual(conc(f).map(c => c.id), ["c-3"]);
  // the DM answers from the token card: a recorded failure ends it, and a second answer is stale
  await f.dm({ type: "sheetHp", id: "hero-00a", mode: "damage", amount: 3 }); await f.sync(f.watcher);
  const save = conc(f)[0].saves[0];
  assert.deepEqual(await dm(f, { type: "concentrationSave", tokenId: f.token("Hero A").id, saveId: save.id, passed: false }), [200, { message: "Hero A loses concentration on Shield of Faith." }]);
  assert.equal(f.watcher.state().encounterRolls.find(x => x.id === save.request).status, "cancelled", "the player's request is withdrawn");
  assert.deepEqual(await dm(f, { type: "concentrationSave", tokenId: f.token("Hero A").id, saveId: save.id, passed: true }), [200, { message: "Hero A is not concentrating." }]);
  assert.ok(two.said("Hero A is no longer concentrating: it failed a Constitution save."), "the others are not told the spell");
});

test("an incapacitating condition, 0 hit points and death end concentration; death ends what ends on death, once", async t => {
  const f = await table(t);
  const start = (name, id) => dm(f, { type: "concentrationStart", tokenId: f.token(name).id, name: "Hold Person", concentrationId: id });
  await start("Hero A", "a-1");
  await f.dm({ type: "update", id: f.token("Hero A").id, conds: ["stunned"] }); await f.sync(f.watcher);
  assert.deepEqual(conc(f), []);
  assert.ok(said(f).includes("Hero A is no longer concentrating: it is stunned."));
  assert.deepEqual(conds(f, "Hero A"), ["stunned"], "the chip came off");
  // a creature that cannot concentrate cannot start: refused in words, nothing changes
  const [refused, why] = await f.action({ type: "concentrationStart", tokenId: f.token("Hero A").id, name: "Bless" });
  assert.equal(refused, 400); assert.match(why, /Hero A cannot concentrate: it is stunned/);
  const [refused2, why2] = await f.action({ type: "effectApply", tokenId: f.token("Hero B").id, effect: { id: "b", operations: [{ kind: "add", stat: "ac", value: 1 }] }, sourceId: f.token("Hero A").id, concentration: "new" });
  assert.equal(refused2, 400); assert.match(why2, /Hero A cannot concentrate: it is stunned/);
  assert.deepEqual([conc(f), active(f)], [[], []]);
  await f.dm({ type: "update", id: f.token("Hero A").id, conds: [] });
  await start("Hero A", "a-2");
  await f.dm({ type: "encounterHP", map: HALL, sheetId: "hero-00a", mode: "damage", amount: 40 }); await f.sync(f.watcher);
  assert.deepEqual(conc(f), []);
  assert.ok(said(f).includes("Hero A is no longer concentrating: it dropped to 0 hit points."));
  // a monster concentrating in secret: the DM alone hears of it; its death ends it and the effects that end on death
  await dm(f, { type: "concentrationStart", tokenId: f.token("Ghoul").id, name: "Darkness", visibility: "secret" });
  await put(f, "Ghoul", { id: "curse", name: "Curse", removeOn: ["death"], operations: [{ kind: "add", stat: "saves", value: -1 }] });
  assert.equal(conds(f, "Ghoul").includes("concentrating"), false, "no chip for a secret concentration");
  await f.dm({ type: "update", id: f.token("Ghoul").id, hp: 12 }); await f.sync(f.watcher);
  assert.deepEqual(conc(f)[0].saves.map(s => [s.dc, s.damage, s.request]), [[10, 10, undefined]]);
  assert.ok(said(f).includes("🔒 Ghoul took 10 damage while concentrating on Darkness: Constitution save DC 10; answer it on the token card."));
  const [, held] = await dm(f, { type: "concentrationSave", tokenId: f.token("Ghoul").id, bonus: 30 });
  assert.equal(held.message, "Ghoul keeps concentrating on Darkness.", "d20+30 cannot miss DC 10");
  await f.dm({ type: "update", id: f.token("Ghoul").id, hp: 0 }); await f.sync(f.watcher);
  assert.deepEqual([conc(f), active(f)], [[], []]);
  assert.equal(fx(f).ended.at(-1).reason, "death");
  assert.ok(said(f).includes("🔒 Ghoul's concentration on Darkness has ended: it died."));
  // an effect put on the dead monster now is not ended by a death that came before it
  await put(f, "Ghoul", { id: "curse-2", name: "Curse", removeOn: ["death"], operations: [{ kind: "add", stat: "saves", value: -1 }] });
  assert.deepEqual(active(f).map(e => e.name), ["Curse"]);
  const { one } = await f.players();
  assert.doesNotMatch(one.raw, /Darkness/, "nothing of a secret concentration reaches a player");
});

test("effects end at the start or end of an identified creature's next turn, once, even when the tracker is stepped back", async t => {
  const f = await table(t);
  await put(f, "Ghoul", { id: "mark", name: "Mark", operations: [{ kind: "add", stat: "ac", value: 0 }] }); // effects exist before the fight
  await f.dm({ type: "initRoll", map: HALL }); await f.sync(f.watcher);
  const it = () => f.watcher.state().init[HALL], who = i => it().order[i].name, now = () => who(it().turn);
  const next = async () => { await f.dm({ type: "initNext", map: HALL }); await f.sync(f.watcher); };
  const prev = async () => { await f.dm({ type: "initPrev", map: HALL }); await f.sync(f.watcher); };
  const [first, second, third] = [0, 1, 2].map(who);
  const turn = (id, at, of) => ({ id, name: id, duration: { kind: "turn", at, of }, operations: [{ kind: "add", stat: "ac", value: 1 }] });
  // during the first creature's turn: on the second, until the start and until the end of its next turn
  await put(f, second, turn("until-start", "start", "target"));
  await put(f, second, turn("until-end", "end", "target"));
  // on the first, from the third, until the start of the source's next turn; and until the end of its own next turn
  await put(f, first, turn("from-third", "start", "source"), { sourceId: f.token(third).id });
  await put(f, first, turn("own-end", "end", "target"));
  const names = () => active(f).filter(e => e.name !== "Mark").map(e => e.name).sort();
  assert.equal(active(f).find(e => e.name === "until-end").duration, "until the end of its next turn");
  await next(); // second's turn starts
  assert.equal(now(), second);
  assert.deepEqual(names(), ["from-third", "own-end", "until-end"]);
  assert.ok(said(f).some(s => s === `until-start on ${second} has ended: the start of ${second}'s turn.`));
  await prev(); await next(); // back and forward again: nothing fires twice
  assert.deepEqual(names(), ["from-third", "own-end", "until-end"]);
  await next(); // second's turn ends, third's starts
  assert.deepEqual(names(), ["own-end"]);
  // the first creature's turn in progress when "own-end" was put on does not count: its next one does
  await next(); assert.equal(now(), first);
  assert.deepEqual(names(), ["own-end"]);
  await f.restart(); // the place the tracker reached is kept with the game
  await prev(); await next(); assert.deepEqual(names(), ["own-end"]);
  await next();
  assert.deepEqual(names(), []);
  // the DM has no turn; an effect waiting for a turn ends with the fight
  const [s, text] = await f.action({ type: "effectApply", tokenId: f.token(first).id, effect: turn("x", "end", "source") });
  assert.equal(s, 400); assert.match(text, /needs a source token/);
  await put(f, first, turn("waiting", "end", "target"));
  await f.dm({ type: "initEnd", map: HALL }); await f.sync(f.watcher);
  assert.deepEqual(names(), []);
  assert.equal(fx(f).ended.at(-1).reason, "the fight ended");
});

test("an effect put on before a fight that ends at the start of its creature's next turn ends when that creature goes first", async t => {
  const f = await table(t);
  const turn = { id: "dodge", name: "Dodge", duration: { kind: "turn", at: "start", of: "target" }, operations: [{ kind: "roll-mode", roll: "save", mode: "advantage" }] };
  for (const n of ["Hero A", "Hero B", "Ghoul"]) await put(f, n, { ...turn, id: "dodge-" + n.replace(" ", "-") });
  await f.dm({ type: "initRoll", map: HALL }); await f.sync(f.watcher);
  const it = f.watcher.state().init[HALL], first = it.order[it.turn].name;
  assert.deepEqual(active(f).map(e => e.target).sort(), ["Hero A", "Hero B", "Ghoul"].filter(n => n !== first).sort());
});

test("concentration and turn timing survive a restart and a backup restore; the DM sets who is told", async t => {
  const f = await table(t);
  const { two } = await f.players();
  await put(f, "Hero B", bless, { sourceId: f.token("Hero A").id, concentration: "new", concentrationId: "keep" });
  await f.dm({ type: "sheetHp", id: "hero-00a", mode: "damage", amount: 4 }); await f.sync(f.watcher);
  const saved = await f.saved();
  assert.equal(saved.effects.concentration.by["sheet:hero-00a"].id, "keep");
  await f.restart();
  assert.deepEqual(conc(f).map(c => [c.id, c.holds, c.saves.length]), [["keep", 1, 1]]);
  assert.equal(active(f)[0].concentration, "keep");
  const headers = { "x-connection": f.watcher.id };
  const b = await (await fetch(f.base + "/api/v1/game/backups", { method: "POST", headers })).json();
  await dm(f, { type: "concentrationEnd", tokenId: f.token("Hero A").id });
  assert.deepEqual([conc(f), active(f)], [[], []]);
  const r = await fetch(f.base + "/api/v1/game/backups/" + encodeURIComponent(b.id) + "/restore", { method: "POST", headers });
  assert.equal(r.status, 200, await r.clone().text());
  await f.sync(f.watcher);
  assert.deepEqual(conc(f).map(c => [c.id, c.holds]), [["keep", 1]]);
  // named: everybody who can see the hero sees the spell's name; secret: nobody but the DM, and no chip
  assert.equal((await dm(f, { type: "concentrationShow", tokenId: f.token("Hero A").id, visibility: "named" }))[0], 200);
  const p2 = await f.screen("player", "Player Two", "hero-00b"); await f.sync(p2);
  assert.deepEqual(p2.state().effects.concentrationOn, { [f.token("Hero A").id]: "Bless" });
  await dm(f, { type: "concentrationShow", tokenId: f.token("Hero A").id, visibility: "secret" });
  await f.sync(p2);
  assert.equal(p2.state().effects.concentrationOn, undefined);
  assert.equal(conds(f, "Hero A").includes("concentrating"), false);
  for (const a of [{ type: "concentrationStart", tokenId: f.token("Hero B").id, name: "Haste" }, { type: "concentrationEnd", tokenId: f.token("Hero A").id },
    { type: "concentrationSave", tokenId: f.token("Hero A").id, passed: true }, { type: "concentrationShow", tokenId: f.token("Hero A").id, visibility: "named" }])
    assert.deepEqual(json(await post(f, a, two)).map((v, i) => i ? v.error.code : v), [403, "DM_REQUIRED"], a.type);
  for (const bad of [{ name: "" }, { name: "Haste", visibility: "loud" }, { name: "Haste", concentrationId: "<x>" }])
    assert.equal((await f.action({ type: "concentrationStart", tokenId: f.token("Hero B").id, ...bad }))[0], 400);
  // a campaign reset ends it with everything else
  await f.dm({ type: "campaignReset" }); await f.sync(f.watcher);
  assert.deepEqual(conc(f), []);
});
