// Run from repository root: node --test app/tests/dm-level-owed.test.js
// The DM's "+1 level to all" for a hero whose player is at the table is a level owed: the player takes it on the level-up
// screen, by the same rule as a level earned, so a hand-filled hero of one class gets its features, dice and attack rows.
// A hero nobody is playing still gets the level at once, so the game never waits.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { fixture, sheet } = require("./darkness-kit");
const { actionHeaders, fetchTimed } = require("./server-test-kit");

test("+1 level to all: a hand-filled barbarian and rogue take the level themselves and get what the level gives", async t => {
  const f = await fixture(t, { configuration: null });
  await f.dm({ type: "sheet", owner: "Player One", sheet: sheet("hero-00a", "Hero A", { cls: "Barbarian 6", classes: [{ classId: "barbarian", level: 6 }], level: 6, hp: 65, hpMax: 65, hitDice: "6d12", ac: 15,
    abil: { str: 20, dex: 15, con: 17, int: 9, wis: 11, cha: 11 }, attacks: [{ name: "Greataxe", hit: 8, dmg: "1d12+5 slashing" }], features: "Rage\nPath of the Berserker: Frenzy\nUnarmored Defense\nReckless Attack\nDanger Sense\nExtra Attack\nFast Movement\nMindless Rage" }) });
  await f.dm({ type: "sheet", owner: "Player Two", sheet: sheet("hero-00b", "Hero B", { cls: "Rogue 12", classes: [{ classId: "rogue", level: 12 }], level: 12, hp: 87, hpMax: 87, hitDice: "12d8", ac: 17,
    abil: { str: 8, dex: 19, con: 15, int: 15, wis: 12, cha: 10 }, features: "Sneak Attack\nAssassin: Assassinate\nCunning Action\nUncanny Dodge\nEvasion\nReliable Talent",
    attacks: [{ name: "Night Blade (main)", hit: 8, dmg: "1d8+4 piercing" }, { name: "Dagger", hit: 8, dmg: "1d4+4 piercing" }, { name: "Shortbow", hit: 8, dmg: "1d6+4 piercing" }, { name: "Sneak Attack (once a turn)", hit: 0, dmg: "6d6" }] }) });
  await f.dm({ type: "sheet", owner: "", sheet: sheet("hero-00c", "Hero C", { cls: "Fighter", level: 3, hp: 28, hpMax: 28 }) });
  const one = await f.screen("player", "Player One", "hero-00a"), two = await f.screen("player", "Player Two", "hero-00b");
  const send = async (c, a) => { const r = await fetchTimed(f.base + "/api/action", { method: "POST", headers: await actionHeaders(f.base, "player", c.name), body: JSON.stringify({ who: c.name, role: "player", connection: c.id, ...a }) }); const out = r.status === 200 ? await r.json() : {}; await f.sync(f.watcher, one, two); return out; };
  const hero = id => f.watcher.state().sheets.find(s => s.id === id);
  await f.dm({ type: "levelUp" }); await f.sync(f.watcher, one, two);
  assert.deepEqual(["hero-00a", "hero-00b", "hero-00c"].map(id => [hero(id).level, hero(id).levelsOwed || 0]), [[6, 1], [12, 1], [4, 0]], "owed to the heroes being played; given at once to the one nobody plays");
  const told = one.messages.filter(m => m.type === "chat").map(m => m.entry.text || "");
  assert.ok(told.some(x => /Hero A can gain a level! Press Level up! and choose what your hero gets\./.test(x)), told.slice(-4).join(" | "));
  // the barbarian: level 7 brings its feature
  const a = await send(one, { type: "levelMine", sheetId: "hero-00a" });
  assert.equal(a.level, 7, JSON.stringify(a)); assert.match(a.message, /Feral Instinct/);
  assert.match(hero("hero-00a").features, /Feral Instinct/);
  assert.deepEqual([hero("hero-00a").levelsOwed, hero("hero-00a").hitDice, hero("hero-00a").hpMax], [undefined, "7d12", 75]);
  // the rogue: level 13 raises the proficiency bonus on every weapon row, the blade of its own name too, and the sneak dice
  const b = await send(two, { type: "levelMine", sheetId: "hero-00b" });
  assert.equal(b.level, 13, JSON.stringify(b));
  assert.deepEqual(hero("hero-00b").attacks.map(r => [r.name, r.hit, r.dmg]), [["Night Blade (main)", 9, "1d8+4 piercing"], ["Dagger", 9, "1d4+4 piercing"], ["Shortbow", 9, "1d6+4 piercing"], ["Sneak Attack (once a turn)", 0, "7d6"]]);
  assert.match(b.message, /Sneak Attack/);
  assert.deepEqual(await send(two, { type: "levelMine", sheetId: "hero-00b" }), { message: "You cannot level up yet." });
});
