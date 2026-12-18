// Run from repository root: node --test app/tests/active-effects-server.test.js
// Active effects in live play (engine/effects.js through server.js): the DM puts an effect on a token, the server applies it
// to the rolls it makes and to AC and speed, counts its rounds on the initiative of the room the token is in, ends it and
// says why, and keeps it with the game across a restart and a backup restore. Players cannot put effects on or take them off.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const { fetchTimed: fetch, said: refusalOf } = require("./server-test-kit.js");
const { HALL, OTHER, fixture } = require("./darkness-kit.js");

const post = async (f, a, screen) => {
  const r = await fetch(f.base + "/api/action", { method: "POST", headers: { "Content-Type": "application/json", "x-connection": screen.id }, body: JSON.stringify(a) });
  return [r.status, refusalOf(await r.text())];
};
const json = ([status, text]) => [status, text ? JSON.parse(text) : null];
// the DM's action with the answer: [status, body]
const dm = async (f, a) => { const r = json(await f.action(a)); await f.sync(f.watcher); return r; };
async function table(t) {
  const f = await fixture(t, { configuration: null });
  await f.dm({ type: "add", name: "Ghoul", kind: "monster", map: HALL, x: 0.5, y: 0.2, hpMax: 22, url: "" });
  await f.sync(f.watcher);
  return f;
}
const rolls = f => f.watcher.messages.filter(m => m.type === "chat" && m.entry.roll).map(m => m.entry);
const lastRoll = f => rolls(f).at(-1);
const said = f => f.watcher.messages.filter(m => m.type === "chat" && m.entry.sys).map(m => m.entry.text);
const fx = f => f.watcher.state().effects;
const active = f => (fx(f) || { active: [] }).active;
const bless = (extra = {}) => ({ id: "bless", name: "Bless", duration: { kind: "rounds", rounds: 10 },
  operations: [{ kind: "add", stat: "attack", value: 1 }, { kind: "add", stat: "saves", value: 1 }], ...extra });
const put = (f, name, effect, extra = {}) => dm(f, { type: "effectApply", tokenId: f.token(name).id, effect, ...extra });

test("the DM puts an effect on a hero: announced, shown with source, target and duration, and the hero's rolls carry it", async t => {
  const f = await table(t);
  const { one, two } = await f.players();
  assert.deepEqual(await put(f, "Hero A", bless(), { sourceId: f.token("Hero B").id }), [200, { message: "Bless is on Hero A." }]);
  assert.ok(said(f).includes("Hero A: Bless (from Hero B)."), "the line players read names it and its source, not its duration");
  const [e] = active(f);
  assert.deepEqual([e.name, e.target, e.source, e.duration, e.roundsLeft, e.tokenId], ["Bless", "Hero A", "Hero B", "10 rounds", 10, f.token("Hero A").id]);
  assert.deepEqual(fx(f).numbers[f.token("Hero A").id].rolls, { attack: { bonus: 1, mode: null }, save: { bonus: 1, mode: null } });
  // the player of Hero A sees the whole of it on the hero; the other player only its name on the token
  await f.sync(one, two);
  assert.deepEqual(one.state().effects.active.map(x => [x.name, x.duration, x.roundsLeft, x.source, x.does]), [["Bless", "10 rounds", 10, "Hero B", ["+1 to attack rolls", "+1 to saving throws"]]]);
  assert.deepEqual(two.state().effects, { onTokens: { [f.token("Hero A").id]: ["Bless"] } });
  // a save and an attack get +1, said in plain words; a check does not
  const send = async a => { await post(f, a, one); await f.sync(f.watcher, one); };
  await send({ type: "roll", expr: "1d20+1", label: "Hero A: Wisdom save" });
  assert.deepEqual([lastRoll(f).roll.expr, lastRoll(f).why], ["1d20+1+1", "+1 effect Bless"]);
  assert.equal(lastRoll(f).roll.total, lastRoll(f).roll.dice[0] + 2);
  await send({ type: "roll", expr: "1d20+5", label: "Hero A: Longsword to hit" });
  assert.deepEqual([lastRoll(f).roll.expr, lastRoll(f).why], ["1d20+5+1", "+1 effect Bless"]);
  await send({ type: "roll", expr: "1d20+2", label: "Hero A: Athletics" });
  assert.deepEqual([lastRoll(f).roll.expr, lastRoll(f).why], ["1d20+2", undefined]);
  // the stored sheet is not changed
  assert.equal(f.watcher.state().sheets.find(s => s.id === "hero-00a").ac, 14);
});

test("players cannot put effects on, take them off or end them", async t => {
  const f = await table(t);
  const { one } = await f.players();
  await put(f, "Hero A", bless());
  for (const a of [{ type: "effectApply", tokenId: f.token("Hero A").id, effect: bless({ id: "mine" }) }, { type: "effectRemove", instanceId: active(f)[0].instanceId },
    { type: "effectEvent", tokenId: f.token("Hero A").id, event: "long-rest" }]) {
    const [status, body] = json(await post(f, a, one));
    assert.deepEqual([status, body.error.code], [403, "DM_REQUIRED"], a.type);
  }
  await f.sync(f.watcher, one);
  assert.equal(active(f).length, 1);
});

test("an effect's advantage and a condition's disadvantage cancel; both reasons are said", async t => {
  const f = await table(t);
  const { one } = await f.players();
  await put(f, "Hero A", { id: "foresight", name: "Foresight", operations: [{ kind: "roll-mode", roll: "check", mode: "advantage" }, { kind: "roll-mode", roll: "attack", mode: "advantage" }] });
  await post(f, { type: "roll", expr: "1d20+2", label: "Hero A: Stealth" }, one); await f.sync(f.watcher, one);
  assert.deepEqual([lastRoll(f).roll.adv, lastRoll(f).why], ["adv", "advantage: effect Foresight"]);
  await f.dm({ type: "update", id: f.token("Hero A").id, conds: ["poisoned"] });
  await post(f, { type: "roll", expr: "1d20+2", label: "Hero A: Stealth" }, one); await f.sync(f.watcher, one);
  assert.deepEqual([lastRoll(f).roll.adv, lastRoll(f).why], [null, "straight roll: advantage (effect Foresight) and disadvantage (poisoned) cancel"]);
  // a disadvantage effect on a monster: its attack on a hero is at disadvantage, and Shield of Faith raises the hero's AC
  await put(f, "Ghoul", { id: "bane", name: "Bane", operations: [{ kind: "roll-mode", roll: "attack", mode: "disadvantage" }] });
  await put(f, "Hero B", { id: "shield-of-faith", name: "Shield of Faith", operations: [{ kind: "add", stat: "ac", value: 2 }] });
  await f.dm({ type: "monsterCombatRoll", map: HALL, tokenId: f.token("Ghoul").id, sheetId: "hero-00b", ac: 14 }); await f.sync(f.watcher);
  const r = f.watcher.state().monsterCombatRolls.at(-1);
  assert.deepEqual([r.attack.adv, r.ac, r.why], ["dis", 16, "disadvantage: effect Bane; AC 14 → 16: effect Shield of Faith"]);
  assert.deepEqual(fx(f).numbers[f.token("Hero B").id].ac, { base: 14, value: 16 });
});

test("rounds count on each room's own initiative: split parties expire separately, and the end is said with its reason", async t => {
  const f = await table(t);
  await f.dm({ type: "room", id: "hero-00b", url: OTHER }); await f.sync(f.watcher);
  const short = name => ({ id: "haste-" + name, name: "Haste", duration: { kind: "rounds", rounds: 2 }, operations: [{ kind: "add", stat: "ac", value: 2 }] });
  await put(f, "Hero A", short("a"));
  await put(f, "Hero B", short("b"));
  await put(f, "Ghoul", { id: "mark", name: "Mark", duration: { kind: "event", event: "encounter-end" }, operations: [{ kind: "roll-mode", roll: "save", mode: "disadvantage" }] });
  await f.dm({ type: "initRoll", map: HALL }); await f.sync(f.watcher);
  const round = () => f.watcher.state().init[HALL].round;
  const next = async () => { await f.dm({ type: "initNext", map: HALL }); await f.sync(f.watcher); };
  while (round() < 2) await next();
  assert.deepEqual(active(f).map(e => [e.target, e.roundsLeft]), [["Hero A", 1], ["Hero B", 2], ["Ghoul", null]]);
  // stepping back and forward again does not count a round twice
  await f.dm({ type: "initPrev", map: HALL }); await next();
  assert.equal(active(f).find(e => e.target === "Hero A").roundsLeft, 1);
  while (round() < 3) await next();
  assert.deepEqual(active(f).map(e => e.target), ["Hero B", "Ghoul"], "Hero B's room has had no round");
  assert.ok(said(f).includes("Haste on Hero A has ended: 2 rounds are up."));
  assert.deepEqual(fx(f).ended.at(-1), { ...fx(f).ended.at(-1), name: "Haste", target: "Hero A", source: "the DM", duration: "2 rounds", reason: "2 rounds are up" });
  // the end of the fight ends what lasts until then, for the tokens in that room only
  await f.dm({ type: "initEnd", map: HALL }); await f.sync(f.watcher);
  assert.deepEqual(active(f).map(e => e.target), ["Hero B"]);
  assert.equal(fx(f).ended.at(-1).reason, "the fight ended");
  // a hero who walks into the fight keeps the rounds it has left and counts there
  await f.dm({ type: "initRoll", map: HALL }); await f.sync(f.watcher);
  await f.dm({ type: "room", id: "hero-00b", url: HALL }); await f.sync(f.watcher);
  await f.dm({ type: "initAdd", map: HALL, tokenId: f.token("Hero B").id }); await f.sync(f.watcher);
  while (round() < 2) await next();
  assert.equal(active(f)[0].roundsLeft, 1);
  while (round() < 3) await next();
  assert.deepEqual(active(f), []);
});

test("stacking: unique is blocked, replace takes the old one off with a reason, a repeated instance changes nothing", async t => {
  const f = await table(t);
  const rage = (stack, id) => ({ id, name: "Rage", group: "rage", stack, operations: [{ kind: "roll-mode", roll: "check", mode: "advantage" }] });
  await put(f, "Hero A", rage("unique", "rage-1"), { instanceId: "rage-request-1" });
  assert.deepEqual(await put(f, "Hero A", rage("unique", "rage-1"), { instanceId: "rage-request-1" }), [200, { message: "That effect (rage-request-1) was already put on: nothing changed." }]);
  assert.deepEqual(await put(f, "Hero A", rage("unique", "rage-2")), [200, { message: 'Hero A already has an effect of the group "rage", which does not stack: Rage was not put on.' }]);
  assert.equal(active(f).length, 1);
  await put(f, "Hero A", { ...rage("replace", "rage-3"), name: "Greater Rage" });
  assert.deepEqual(active(f).map(e => e.name), ["Greater Rage"]);
  assert.equal(fx(f).ended.at(-1).reason, "replaced by Greater Rage");
  // cumulative effects add up
  const plus = id => ({ id, name: "Plus", operations: [{ kind: "add", stat: "saves", value: 1 }] });
  await put(f, "Hero B", plus("p1")); await put(f, "Hero B", plus("p2"));
  assert.equal(fx(f).numbers[f.token("Hero B").id].rolls.save.bonus, 2);
  // the DM takes one off: the reason is kept; a second time it has already ended
  const id = active(f).find(e => e.target === "Hero B").instanceId;
  assert.deepEqual(await dm(f, { type: "effectRemove", instanceId: id }), [204, null]);
  assert.equal(fx(f).ended.at(-1).reason, "the DM took it off");
  assert.deepEqual(await dm(f, { type: "effectRemove", instanceId: id }), [200, { message: "That effect has already ended." }]);
});

test("effects the tabletop cannot run, conflicts and bad requests are refused in words, and nothing changes", async t => {
  const f = await table(t);
  const refused = async (effect, pattern) => { const [status, text] = await f.action({ type: "effectApply", tokenId: f.token("Hero A").id, effect }); assert.equal(status, 400, text); assert.match(text, pattern); };
  await refused({ id: "x", operations: [{ kind: "add", stat: "ability.str", value: 2 }] }, /does not apply "add ability.str" in play yet/);
  await refused({ id: "x", operations: [{ kind: "defense", damage: "fire", mode: "resistance" }] }, /does not apply "defense fire"/);
  await refused({ id: "x", resource: { max: 1, recovery: "long-rest" }, operations: [{ kind: "add", stat: "ac", value: 1 }] }, /limited uses/);
  await refused({ id: "x", duration: { kind: "event", event: "unequip" }, operations: [{ kind: "add", stat: "ac", value: 1 }] }, /unequipping/);
  await refused({ id: "x", operations: [{ kind: "script", code: "x" }] }, /not an effect the tabletop can use/);
  // one operation the tabletop cannot run refuses the whole effect, with the ones it can
  await refused({ id: "mixed", operations: [{ kind: "add", stat: "ac", value: 1 }, { kind: "add", stat: "damage", value: 2 }] }, /does not apply "add damage"/);
  await refused({ id: "<b>", operations: [{ kind: "add", stat: "ac", value: 1 }] }, /not an effect the tabletop can use/);
  await put(f, "Hero A", { id: "set-15", operations: [{ kind: "set", stat: "ac", value: 15 }] });
  await refused({ id: "set-18", operations: [{ kind: "set", stat: "ac", value: 18 }] }, /conflicts with an effect already there/);
  assert.equal(active(f).length, 1);
  const [status] = await f.action({ type: "effectApply", tokenId: "no-such-token", effect: bless() });
  assert.equal(status, 400);
});

test("speed 0 from an effect stops a player's move with the reason; a long rest and the DM's events end effects", async t => {
  const f = await table(t);
  const { one } = await f.players();
  await put(f, "Hero A", { id: "web", name: "Web", duration: { kind: "event", event: "long-rest" }, operations: [{ kind: "set", stat: "speed", value: 0 }] });
  const [, reply] = json(await post(f, { type: "move", id: f.token("Hero A").id, x: 0.3, y: 0.525 }, one));
  assert.deepEqual(reply, { message: "Hero A cannot move: speed 0 (effect Web)." });
  await f.dm({ type: "sheetRest", id: "hero-00a" }); await f.sync(f.watcher);
  assert.deepEqual([active(f), fx(f).ended.at(-1).reason], [[], "a long rest"]);
  await put(f, "Ghoul", { id: "x", name: "Curse", removeOn: ["death"], operations: [{ kind: "add", stat: "saves", value: -2 }] });
  assert.deepEqual(await dm(f, { type: "effectEvent", tokenId: f.token("Ghoul").id, event: "short-rest" }), [200, { message: "No effect on Ghoul ends on a short rest." }]);
  assert.deepEqual(await dm(f, { type: "effectEvent", tokenId: f.token("Ghoul").id, event: "death" }), [200, { message: "1 effect on Ghoul ended." }]);
  // a token that leaves the game takes its effects with it
  await put(f, "Ghoul", { id: "y", name: "Mark", operations: [{ kind: "add", stat: "ac", value: -1 }] });
  await f.dm({ type: "remove", id: f.token("Ghoul").id }); await f.sync(f.watcher);
  assert.deepEqual(fx(f).ended.at(-1), { ...fx(f).ended.at(-1), name: "Mark", target: "Ghoul", reason: "its target left the game" });
});

test("a hidden token's effects are told to the DM only, and initiative is rolled with an effect's bonus", async t => {
  const f = await table(t);
  const { one } = await f.players();
  await f.dm({ type: "update", id: f.token("Ghoul").id, hidden: true });
  await put(f, "Ghoul", { id: "alert", name: "Alert", operations: [{ kind: "add", stat: "initiative", value: 5 }] });
  await f.sync(one);
  const line = f.watcher.messages.filter(m => m.type === "chat" && /Alert/.test(m.entry.text || "")).at(-1).entry;
  assert.deepEqual([line.text, line.secret], ["🔒 Ghoul: Alert (until taken off).", true]);
  assert.ok(!one.messages.some(m => m.type === "chat" && /Alert/.test(m.entry.text || "")));
  await put(f, "Hero A", { id: "alert", name: "Alert", operations: [{ kind: "add", stat: "initiative", value: 5 }] }, { secret: true });
  await f.sync(one);
  assert.equal(one.state().effects, undefined, "a secret effect is not sent to the hero's player");
  await f.dm({ type: "initRoll", map: HALL }); await f.sync(f.watcher);
  const order = f.watcher.state().init[HALL].order, a = order.find(o => o.name === "Hero A");
  assert.equal(a.value, a.die + a.mod);
  assert.equal(a.mod, f.watcher.state().init[HALL].order.find(o => o.name === "Hero B").mod + 5, "the same sheets: +5 from Alert");
  // the line the players read does not name the secret effect (its +5 is in the modifier); the DM is told on a line of its own
  const text = said(f).filter(s => /^Initiative: /.test(s)).at(-1);
  assert.match(text, /Hero A \d+ \(d20 \d+\+\d+\)/);
  assert.doesNotMatch(text, /Alert/);
  assert.ok(said(f).includes("🔒 Hero A: Initiative: +5 effect Alert (secret, not shown to players)."));
  await f.sync(one);
  assert.doesNotMatch(one.raw, /Alert/, "nothing of either effect reaches the player");
});

test("effects are saved with the game, come back after a restart and a backup restore; an old game loads and saves unchanged", async t => {
  const f = await table(t);
  await put(f, "Hero A", bless());
  await f.dm({ type: "initRoll", map: HALL }); await f.sync(f.watcher);
  while (f.watcher.state().init[HALL].round < 2) { await f.dm({ type: "initNext", map: HALL }); await f.sync(f.watcher); }
  const saved = await f.saved();
  assert.equal(saved.effects.ledger.effects[0].definition.name, "Bless");
  await f.restart();
  const { one } = await f.players();
  assert.deepEqual(active(f).map(e => [e.name, e.roundsLeft]), [["Bless", 9]]);
  await post(f, { type: "roll", expr: "1d20", label: "Hero A: Dexterity save" }, one); await f.sync(f.watcher, one);
  assert.equal(lastRoll(f).why, "+1 effect Bless");
  // the round counter came back too: the next round counts once
  while (f.watcher.state().init[HALL].round < 3) { await f.dm({ type: "initNext", map: HALL }); await f.sync(f.watcher); }
  assert.equal(active(f)[0].roundsLeft, 8);
  // a backup, the effect taken off, the backup restored: the effect is back
  const headers = { "x-connection": f.watcher.id };
  const b = await (await fetch(f.base + "/api/v1/game/backups", { method: "POST", headers })).json();
  await dm(f, { type: "effectRemove", instanceId: active(f)[0].instanceId });
  assert.deepEqual(active(f), []);
  const r = await fetch(f.base + "/api/v1/game/backups/" + encodeURIComponent(b.id) + "/restore", { method: "POST", headers });
  assert.equal(r.status, 200, await r.clone().text());
  await f.sync(f.watcher);
  assert.deepEqual(active(f).map(e => [e.name, e.roundsLeft]), [["Bless", 8]]);
  // a saved effect that cannot be read is left out; the rest of the game loads
  await f.stop();
  const text = JSON.parse(fs.readFileSync(f.file, "utf8"));
  text.effects.ledger.effects.push({ instanceId: "bad", targetId: "token:x", sourceId: "dm", definition: { id: "x", operations: [{ kind: "script" }] }, expiresAt: null, remaining: null });
  fs.writeFileSync(f.file, JSON.stringify(text));
  await f.start(); f.watcher = await f.screen("dm", "Test DM");
  assert.deepEqual(active(f).map(e => e.name), ["Bless"]);
});

test("a game saved before effects existed loads and is saved without an effects key", async t => {
  const f = await table(t);
  await f.dm({ type: "update", id: f.token("Ghoul").id, conds: ["prone"] });
  const before = await f.saved();
  assert.equal("effects" in before, false);
  await f.restart();
  assert.equal("effects" in await f.saved(), false);
  assert.equal(f.watcher.state().effects, undefined);
  // an effect put on and taken off again leaves the record of its end
  await put(f, "Ghoul", bless());
  await dm(f, { type: "effectRemove", instanceId: active(f)[0].instanceId });
  assert.deepEqual((await f.saved()).effects.ledger.effects, []);
  // a campaign reset clears every effect and the record
  await f.dm({ type: "campaignReset" }); await f.sync(f.watcher);
  assert.equal("effects" in await f.saved(), false);
});

test("a secret effect still counts on a roll the players read, which never names it; the DM is told on a line of its own", async t => {
  const f = await table(t);
  const { one } = await f.players();
  await put(f, "Hero A", { id: "curse", name: "Curse", operations: [{ kind: "add", stat: "saves", value: -2 }, { kind: "roll-mode", roll: "check", mode: "advantage" }] }, { secret: true });
  const send = async a => { await post(f, a, one); await f.sync(f.watcher, one); };
  await send({ type: "roll", expr: "1d20+1", label: "Hero A: Wisdom save" });
  // the secret -2 is folded into the roll's own modifier: no term of its own shows in the formula players read
  assert.deepEqual([lastRoll(f).roll.expr, lastRoll(f).why], ["1d20-1", undefined]);
  assert.ok(said(f).includes("🔒 Hero A: Wisdom save: -2 effect Curse (secret, not shown to players)."));
  // a secret advantage and a poisoned chip cancel: the line says "straight roll", never "disadvantage", and not why
  await f.dm({ type: "update", id: f.token("Hero A").id, conds: ["poisoned"] });
  await send({ type: "roll", expr: "1d20+2", label: "Hero A: Stealth" });
  assert.deepEqual([lastRoll(f).roll.adv, lastRoll(f).why], [null, "straight roll"]);
  // a public effect beside it is named, with its own number only
  await put(f, "Hero A", bless());
  await send({ type: "roll", expr: "1d20+1", label: "Hero A: Wisdom save" });
  assert.deepEqual([lastRoll(f).roll.expr, lastRoll(f).why], ["1d20-1+1", "+1 effect Bless"]);
  // the DM's own secret roll says it all
  await f.dm({ type: "roll", expr: "1d20+1", label: "Hero A: Wisdom save", secret: true }); await f.sync(f.watcher);
  assert.equal(lastRoll(f).why, "-2 effect Curse, +1 effect Bless");
  assert.equal(lastRoll(f).roll.expr, "1d20+1-1");
  // a save the DM asks for: the player's line does not name it either
  await f.dm({ type: "encounterRequest", sheetId: "hero-00a", map: HALL, bonus: 1, dc: 10, kind: "save", ability: "wis", label: "Wisdom save" });
  await f.sync(one);
  const ask = one.state().encounterRolls[0];
  await send({ type: "encounterRespond", id: ask.id });
  assert.equal(lastRoll(f).why, "+1 effect Bless");
  assert.match(lastRoll(f).roll.expr, /^1d20[+-]\d+\+1$/, "the requested roll folds the secret -2 into its own modifier too");
  assert.doesNotMatch(lastRoll(f).roll.expr, /-2/);
  assert.ok(said(f).includes("🔒 Hero A: Wisdom save: -2 effect Curse (secret, not shown to players)."));
  assert.doesNotMatch(one.raw, /Curse/, "nothing of the secret effect reaches the player");
});

test("the DM marks an effect public or secret; a secret one that replaces a public one is not named to the players", async t => {
  const f = await table(t);
  const { one, two } = await f.players();
  await put(f, "Hero A", { id: "ward", name: "Ward", group: "ward", operations: [{ kind: "add", stat: "ac", value: 1 }] }, { secret: true });
  const id = active(f)[0].instanceId;
  await f.sync(one);
  assert.equal(one.state().effects, undefined);
  assert.deepEqual(await dm(f, { type: "effectSecret", instanceId: id, secret: false }), [200, { message: "Ward is now public: players who can see the token see its name." }]);
  await f.sync(one, two);
  assert.deepEqual(one.state().effects.active.map(e => [e.name, e.does]), [["Ward", ["+1 AC"]]]);
  assert.deepEqual(two.state().effects.onTokens[f.token("Hero A").id], ["Ward"]);
  assert.ok(said(f).includes("Hero A: Ward."), "made public, it is announced");
  assert.deepEqual(await dm(f, { type: "effectSecret", instanceId: id, secret: false }), [200, { message: "Ward was already public." }]);
  assert.deepEqual(await dm(f, { type: "effectSecret", instanceId: id, secret: true }), [200, { message: "Ward is now secret: only the DM is told of it." }]);
  await f.sync(one, two);
  assert.deepEqual([one.state().effects, two.state().effects], [undefined, undefined]);
  assert.equal(active(f)[0].secret, true);
  // public again, then replaced by a secret one: the players read "replaced by another effect"
  await dm(f, { type: "effectSecret", instanceId: id, secret: false });
  await put(f, "Hero A", { id: "ward-2", name: "Hidden Ward", group: "ward", stack: "replace", operations: [{ kind: "add", stat: "ac", value: 2 }] }, { secret: true });
  await f.sync(one);
  assert.ok(one.messages.some(m => m.type === "chat" && m.entry.text === "Ward on Hero A has ended: replaced by another effect."));
  assert.doesNotMatch(one.raw, /Hidden Ward/);
  assert.equal(fx(f).ended.at(-1).reason, "replaced by Hidden Ward", "the DM's record keeps the whole reason");
  assert.equal(fx(f).ended.at(-1).tokenId, f.token("Hero A").id, "and the token it was on");
  for (const bad of [{ instanceId: id, secret: "yes" }]) assert.equal((await f.action({ type: "effectSecret", ...bad }))[0], 400);
  assert.equal(json(await post(f, { type: "effectSecret", instanceId: active(f)[0].instanceId, secret: false }, one))[0], 403);
});

test("public effect names reach players only for tokens in their own room, and their own heroes' wherever they are", async t => {
  const f = await table(t);
  const { one, two } = await f.players();
  await put(f, "Hero B", bless());
  await f.sync(one, two);
  assert.deepEqual(one.state().effects.onTokens, { [f.token("Hero B").id]: ["Bless"] }, "same room: the name is sent");
  await f.dm({ type: "room", id: "hero-00b", url: OTHER }); await f.sync(f.watcher, one, two);
  assert.ok(!one.state().tokens.some(k => k.name === "Hero B"), "the token of the other room is not sent to a screen playing a hero elsewhere");
  assert.equal(one.state().effects, undefined, "nothing of an effect on a token in another room");
  assert.doesNotMatch(one.raw.slice(one.raw.lastIndexOf("\"type\":\"state\"")), /Bless/);
  assert.deepEqual(two.state().effects.onTokens, { [f.token("Hero B").id]: ["Bless"] }, "a player's own hero keeps its marks in any room");
  assert.equal(two.state().effects.active[0].name, "Bless");
  await f.dm({ type: "room", id: "hero-00b", url: HALL }); await f.sync(f.watcher, one);
  assert.deepEqual(one.state().effects.onTokens, { [f.token("Hero B").id]: ["Bless"] }, "back in the room: sent again");
});
