// Run from repository root: node --test app/tests/token-conditions.test.js
// Conditions on a token (the token card's chips) and the token's size, on a running server: what is kept, who may change them,
// and that they are saved with the game. The server keeps only the SRD condition names (and concentrating and bloodied), each
// once, and one level of exhaustion at a time, as the 2014 rules have it. The DM changes any token; a player a player token only.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { fetchTimed: fetch } = require("./server-test-kit.js");
const { HALL, fixture } = require("./darkness-kit.js");

// an action sent from a screen's own connection, as the page sends it
const post = async (f, a, screen) => {
  const r = await fetch(f.base + "/api/action", { method: "POST", headers: { "Content-Type": "application/json", "x-connection": screen.id }, body: JSON.stringify(a) });
  return [r.status, await r.text()];
};
// a room with a hero of each player and a monster, with vision off, so every screen is sent every token
async function table(t) {
  const f = await fixture(t, { configuration: null });
  await f.dm({ type: "add", name: "Ghoul", kind: "monster", map: HALL, x: 0.5, y: 0.2, hpMax: 22, url: "" });
  await f.sync(f.watcher);
  return f;
}

test("the DM's conditions on a token: SRD names only, each once, and one level of exhaustion", async t => {
  const f = await table(t);
  const ghoul = () => f.token("Ghoul");
  await f.dm({ type: "update", id: ghoul().id, conds: ["prone", "poisoned", "prone", "on fire", "Prone", 7, null, "bloodied", "concentrating"] });
  await f.sync(f.watcher);
  assert.deepEqual(ghoul().conds, ["prone", "poisoned", "bloodied", "concentrating"]);
  // the chips add a level of exhaustion at the end of the list: that level replaces the one before, up or down
  await f.dm({ type: "update", id: ghoul().id, conds: [...ghoul().conds, "exhaustion 2"] });
  await f.sync(f.watcher);
  assert.deepEqual(ghoul().conds, ["prone", "poisoned", "bloodied", "concentrating", "exhaustion 2"]);
  await f.dm({ type: "update", id: ghoul().id, conds: [...ghoul().conds, "exhaustion 5"] });
  await f.sync(f.watcher);
  assert.deepEqual(ghoul().conds, ["prone", "poisoned", "bloodied", "concentrating", "exhaustion 5"]);
  await f.dm({ type: "update", id: ghoul().id, conds: ["exhaustion 1", "exhaustion 6", "stunned", "exhaustion 3"] });
  await f.sync(f.watcher);
  assert.deepEqual(ghoul().conds, ["stunned", "exhaustion 3"]);
  // anything but a list changes nothing; an empty list clears them
  await f.dm({ type: "update", id: ghoul().id, conds: "prone" });
  await f.sync(f.watcher);
  assert.deepEqual(ghoul().conds, ["stunned", "exhaustion 3"]);
  await f.dm({ type: "update", id: ghoul().id, conds: [] });
  await f.sync(f.watcher);
  assert.deepEqual(ghoul().conds, []);
});

test("a player changes the conditions and size of a player token only; a monster's stay the DM's", async t => {
  const f = await table(t);
  const { one, two } = await f.players();
  const ghoul = () => f.token("Ghoul"), hero = () => f.token("Hero A");
  await f.dm({ type: "update", id: ghoul().id, conds: ["frightened"], size: 2 });
  await f.sync(f.watcher);
  assert.deepEqual([ghoul().conds, ghoul().size], [["frightened"], 2]);
  // a player's change to a monster is not taken, and nothing is said about it
  assert.deepEqual(await post(f, { type: "update", id: ghoul().id, conds: ["prone"], size: 1, hidden: true, hp: 0 }, one), [204, ""]);
  await f.sync(f.watcher, one);
  assert.deepEqual([ghoul().conds, ghoul().size, ghoul().hidden, ghoul().hp], [["frightened"], 2, false, 22]);
  // a player token: conditions and size are the players' to change, as the token card and menu offer
  assert.deepEqual(await post(f, { type: "update", id: hero().id, conds: ["prone", "exhaustion 1"], size: 2 }, one), [204, ""]);
  await f.sync(f.watcher, one, two);
  assert.deepEqual([hero().conds, hero().size], [["prone", "exhaustion 1"], 2]);
  assert.deepEqual(two.state().tokens.find(k => k.id === hero().id).conds, ["prone", "exhaustion 1"], "every screen is sent the change");
  // size stays inside what a token may be, and the DM still changes either
  await post(f, { type: "update", id: hero().id, size: 40 }, one);
  await f.dm({ type: "update", id: ghoul().id, size: 3, conds: [] });
  await f.sync(f.watcher);
  assert.deepEqual([hero().size, ghoul().size, ghoul().conds], [6, 3, []]);
});

test("conditions are saved with the game, come back after a restart, and a new night clears them", async t => {
  const f = await table(t);
  await f.dm({ type: "update", id: f.token("Ghoul").id, conds: ["restrained"] });
  await f.dm({ type: "update", id: f.token("Hero A").id, conds: ["poisoned", "exhaustion 2"] });
  await f.sync(f.watcher);
  const saved = await f.saved();
  assert.deepEqual(saved.tokens.find(k => k.name === "Hero A").conds, ["poisoned", "exhaustion 2"]);
  await f.restart();
  assert.deepEqual([f.token("Ghoul").conds, f.token("Hero A").conds], [["restrained"], ["poisoned", "exhaustion 2"]]);
  // a campaign reset: the heroes stay, without their conditions; the monster goes with the other monsters
  await f.dm({ type: "campaignReset" });
  await f.sync(f.watcher);
  assert.deepEqual([f.token("Ghoul"), f.token("Hero A").conds], [undefined, []]);
});

// ---------- conditions in play: rolls and movement (engine/conditions-2014.js) ----------
// The server rolls under a token's conditions whatever the screen asks: a player's roll cannot leave out a disadvantage or an
// automatic failure, and the chat line says why. The DM can still move any token.
const rolls = f => f.watcher.messages.filter(m => m.type === "chat" && m.entry.roll).map(m => m.entry);
const lastRoll = f => rolls(f).at(-1);
const json = ([status, text]) => [status, text ? JSON.parse(text) : null];
const conds = async (f, name, list) => { await f.dm({ type: "update", id: f.token(name).id, conds: list }); await f.sync(f.watcher); };

test("a hero's own rolls are rolled under its conditions, the chat says why, and the player cannot leave them out", async t => {
  const f = await table(t);
  const { one } = await f.players();
  const send = async a => { const r = await post(f, a, one); await f.sync(f.watcher, one); return r; };
  await conds(f, "Hero A", ["poisoned"]);
  // the hero panel's check: disadvantage, said in plain words
  await send({ type: "roll", expr: "1d20+2", adv: "", label: "Hero A: Strength check" });
  assert.deepEqual([lastRoll(f).roll.adv, lastRoll(f).why, lastRoll(f).label], ["dis", "disadvantage: poisoned", "Hero A: Strength check"]);
  assert.equal(lastRoll(f).roll.dice.length, 1, "one die kept, the other dropped");
  // asking for advantage: the two cancel
  await send({ type: "roll", expr: "1d20+2", adv: "adv", label: "Hero A: Stealth" });
  assert.deepEqual([lastRoll(f).roll.adv, lastRoll(f).roll.dropped, lastRoll(f).why], [null, null, "straight roll: advantage (chosen) and disadvantage (poisoned) cancel"]);
  // a request without the hero's name, without a kind, or with a kind that does not match the label: still the hero's
  await send({ type: "roll", expr: "d20+5", label: "Longsword to hit" });
  assert.deepEqual([lastRoll(f).roll.adv, lastRoll(f).why], ["dis", "disadvantage: poisoned"], "the hero this screen plays");
  await send({ type: "roll", expr: "1d20+5", adv: "", label: "Hero A: Longsword to hit", kind: "damage", sheetId: "hero-00a" });
  assert.equal(lastRoll(f).roll.adv, "dis");
  // a saving throw is not a check: poisoned changes nothing, and there is nothing to explain
  await send({ type: "roll", expr: "1d20+1", adv: "", label: "Hero A: Wisdom save" });
  assert.deepEqual([lastRoll(f).roll.adv, lastRoll(f).why], [null, undefined]);
  // damage and other dice are never changed
  await send({ type: "roll", expr: "1d8+3", label: "Hero A: Longsword damage" });
  assert.deepEqual([lastRoll(f).roll.adv, lastRoll(f).why], [null, undefined]);
  // taken off: the same roll is a plain roll again
  await conds(f, "Hero A", []);
  await send({ type: "roll", expr: "1d20+2", adv: "", label: "Hero A: Strength check" });
  assert.deepEqual([lastRoll(f).roll.adv, lastRoll(f).why], [null, undefined]);
});

test("saving throws fail automatically, an incapacitated hero cannot attack, and attacks count the target's conditions", async t => {
  const f = await table(t);
  const { one } = await f.players();
  const send = async a => { const r = json(await post(f, a, one)); await f.sync(f.watcher, one); return r; };
  await conds(f, "Hero A", ["paralyzed"]);
  await send({ type: "roll", expr: "1d20+9", label: "Hero A: Dexterity save" });
  assert.deepEqual([lastRoll(f).roll.autoFail, lastRoll(f).why], ["paralyzed", "automatic failure: paralyzed"]);
  await send({ type: "roll", expr: "1d20+9", label: "Hero A: Strength save" });
  assert.equal(lastRoll(f).roll.autoFail, "paralyzed");
  await send({ type: "roll", expr: "1d20+9", label: "Hero A: Constitution save" });
  assert.deepEqual([lastRoll(f).roll.autoFail, lastRoll(f).why], [undefined, undefined]);
  // a paralyzed hero takes no actions: the attack is refused, privately, and nothing is rolled
  const before = rolls(f).length;
  assert.deepEqual(await send({ type: "roll", expr: "1d20+5", label: "Hero A: Longsword to hit" }), [200, { message: "Hero A cannot attack: paralyzed (no actions)." }]);
  assert.equal(rolls(f).length, before);
  // the DM's own roll for the hero still happens, with the reason
  await f.dm({ type: "roll", expr: "1d20+5", label: "Hero A: Longsword to hit" });
  await f.sync(f.watcher);
  assert.match(lastRoll(f).why, /^cannot take actions: paralyzed/);
  // the target: the token selected on the map (targetId)
  await conds(f, "Hero A", []);
  await conds(f, "Ghoul", ["restrained"]);
  await send({ type: "roll", expr: "1d20+5", label: "Hero A: Longsword to hit", targetId: f.token("Ghoul").id });
  assert.deepEqual([lastRoll(f).roll.adv, lastRoll(f).why], ["adv", "advantage: target restrained"]);
  // a target the players cannot see counts for nothing, and says nothing
  await f.dm({ type: "update", id: f.token("Ghoul").id, hidden: true });
  await send({ type: "roll", expr: "1d20+5", label: "Hero A: Longsword to hit", targetId: f.token("Ghoul").id });
  assert.deepEqual([lastRoll(f).roll.adv, lastRoll(f).why], [null, undefined]);
});

test("speed 0: a player cannot move the token, the DM can, and taking the condition off lets it move again", async t => {
  const f = await table(t);
  const { one } = await f.players();
  await f.dm({ type: "autoFight", on: false }); // speed alone, without a fight's turns
  const hero = () => f.token("Hero A");
  for (const list of [["grappled"], ["restrained", "prone"], ["unconscious"], ["exhaustion 5"]]) {
    await conds(f, "Hero A", list);
    const reply = json(await post(f, { type: "move", id: hero().id, x: 0.3, y: 0.525 }, one));
    await f.sync(f.watcher, one);
    assert.equal(reply[0], 200);
    assert.match(reply[1].message, /^Hero A cannot move: speed 0 \(/);
    assert.deepEqual([hero().x, hero().y], [0.225, 0.525], list.join());
  }
  assert.deepEqual(json(await post(f, { type: "move", id: hero().id, x: 0.3, y: 0.525 }, one))[1], { message: "Hero A cannot move: speed 0 (exhaustion 5)." });
  // prone or exhaustion 2 do not stop a move
  await conds(f, "Hero A", ["prone", "exhaustion 2"]);
  await post(f, { type: "move", id: hero().id, x: 0.3, y: 0.525 }, one);
  await f.sync(f.watcher, one);
  assert.equal(hero().x, 0.3);
  // the DM moves a grappled hero
  await conds(f, "Hero A", ["grappled"]);
  await f.move("Hero A", 0.25, 0.525);
  await f.sync(f.watcher);
  assert.equal(hero().x, 0.25);
  await conds(f, "Hero A", []);
  assert.deepEqual(await post(f, { type: "move", id: hero().id, x: 0.35, y: 0.525 }, one), [204, ""]);
  await f.sync(f.watcher, one);
  assert.equal(hero().x, 0.35);
});

test("the DM's requests and monster attacks are rolled under the conditions of both sides", async t => {
  const f = await table(t);
  const { two } = await f.players();
  await f.dm({ type: "add", name: "Banshee", kind: "monster", map: HALL, x: 0.825, y: 0.525, hpMax: 45, url: "" }); // next to Hero B
  await f.sync(f.watcher);
  const attack = async (extra = {}) => { await f.dm({ type: "monsterCombatRoll", map: HALL, tokenId: f.token("Banshee").id, sheetId: "hero-00b", ...extra }); await f.sync(f.watcher); return f.watcher.state().monsterCombatRolls.at(-1); };
  await conds(f, "Banshee", ["poisoned"]);
  assert.deepEqual(await attack().then(r => [r.attack.adv, r.why]), ["dis", "disadvantage: poisoned"]);
  // the attack's own line: a hit is followed by a damage line, which has no reason of its own
  assert.equal(rolls(f).filter(e => / vs Hero B /.test(e.label)).at(-1).why, "disadvantage: poisoned; AC 14 from the sheet", "the DM's chat line says it too, with the AC used and why");
  await conds(f, "Hero B", ["restrained"]);
  assert.deepEqual(await attack().then(r => [r.attack.adv, r.why]), [null, "straight roll: advantage (target restrained) and disadvantage (poisoned) cancel"]);
  await conds(f, "Banshee", []);
  await conds(f, "Hero B", ["paralyzed"]);
  // a hit from within 5 feet on a paralyzed hero is a critical hit (Armor Class 0: everything but a natural 1 hits)
  const hits = [];
  for (let i = 0; i < 6; i++) { const r = await attack({ ac: 0 }); assert.equal(r.attack.adv, "adv"); if (r.hit) hits.push(r); }
  assert.ok(hits.length > 0);
  for (const r of hits) assert.deepEqual([r.critical, r.why], [true, "advantage: target paralyzed; a hit is a critical hit: target paralyzed within 5 feet"]);
  // farther away: advantage, no critical hit unless the die is a 20
  await f.move("Banshee", 0.5, 0.2);
  const far = await attack({ ac: 0 });
  assert.deepEqual([far.attack.adv, far.critical], ["adv", far.attack.nat === 20]);

  // the DM's request for a saving throw: answered under the hero's conditions as they are when the player rolls
  await f.dm({ type: "encounterRequest", map: HALL, sheetId: "hero-00b", dc: 2, bonus: 30, kind: "save", ability: "dex", label: "Dodge the falling chandelier" });
  await f.sync(f.watcher, two);
  const pending = f.watcher.state().encounterRolls.at(-1);
  assert.deepEqual([pending.kind, pending.ability], ["save", "dex"]);
  await post(f, { type: "encounterRespond", id: pending.id }, two);
  await f.sync(f.watcher, two);
  const done = f.watcher.state().encounterRolls.at(-1);
  assert.deepEqual([done.success, done.result.autoFail, done.why], [false, "paralyzed", "automatic failure: paralyzed"], "a total of 31 against DC 2 still fails");
  // a check asked by its label alone ("CON check"), with the hero poisoned, and the DM's own advantage
  await conds(f, "Hero B", ["poisoned"]);
  await f.dm({ type: "encounterRequest", map: HALL, sheetId: "hero-00b", dc: 10, bonus: 0, adv: "adv", label: "CON check" });
  await f.sync(f.watcher, two);
  await post(f, { type: "encounterRespond", id: f.watcher.state().encounterRolls.at(-1).id }, two);
  await f.sync(f.watcher, two);
  assert.deepEqual([f.watcher.state().encounterRolls.at(-1).result.adv, f.watcher.state().encounterRolls.at(-1).why], [null, "straight roll: advantage (chosen) and disadvantage (poisoned) cancel"]);
});

test("conditions still apply after a restart, and initiative is rolled under them", async t => {
  const f = await table(t);
  await conds(f, "Hero A", ["frightened", "grappled"]);
  await f.restart();
  const { one } = await f.players();
  assert.deepEqual(json(await post(f, { type: "move", id: f.token("Hero A").id, x: 0.3, y: 0.525 }, one))[1], { message: "Hero A cannot move: speed 0 (grappled)." });
  await post(f, { type: "roll", expr: "1d20+2", label: "Hero A: Athletics" }, one);
  await f.sync(f.watcher, one);
  assert.deepEqual([lastRoll(f).roll.adv, lastRoll(f).why], ["dis", "disadvantage: frightened"]);
  // initiative is a Dexterity check: the announcement says why, and nothing new is saved with the order
  await f.dm({ type: "initRoll", map: HALL });
  await f.sync(f.watcher);
  const said = f.watcher.messages.filter(m => m.type === "chat" && /^Initiative: /.test(m.entry.text || "")).at(-1).entry.text;
  assert.match(said, /Hero A \d+ \(d20 \d+[+-]\d+; disadvantage: frightened\)/);
  assert.doesNotMatch(said, /Hero B[^,]*disadvantage/);
  const saved = await f.saved();
  assert.ok(Object.values(saved.init).every(it => it.order.every(o => !("why" in o))));
});
