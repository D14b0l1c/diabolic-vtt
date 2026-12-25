// Run from repository root: node --test app/tests/spell-popups.test.js
// The pop-up a caster gets for a spell shows what happened, as the card says it: the damage the creature took after its
// saving throw (none when it dodged), and the health a healing spell gave back, not only the dice.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { HALL, fixture, sheet } = require("./darkness-kit");
const { actionHeaders, fetchTimed } = require("./server-test-kit");

test("the roll a caster is sent carries what happened: the damage after the save, the health given back", async t => {
  const f = await fixture(t, { configuration: null });
  await f.dm({ type: "sheet", owner: "Player One", sheet: sheet("hero-00a", "Hero A", { cls: "Cleric", level: 3, hp: 24, hpMax: 24, ac: 30, abil: { wis: 16 }, spells: "Spell slots: four level 1, two level 2. Healing Word, Sacred Flame.",
    attacks: [{ name: "Sacred Flame", hit: 0, dmg: "1d8 radiant", save: { dc: 13, abil: "dex" } }, { name: "Healing Word (heal)", hit: 0, dmg: "1d4+3" }] }) });
  const one = await f.screen("player", "Player One", "hero-00a");
  const send = async a => { const r = await fetchTimed(f.base + "/api/action", { method: "POST", headers: await actionHeaders(f.base, "player", "Player One"), body: JSON.stringify({ who: "Player One", role: "player", connection: one.id, ...a }) }); const out = r.status === 200 ? await r.json() : {}; await f.sync(f.watcher, one); return out; };
  const rolls = () => one.messages.filter(x => x.type === "chat" && x.entry.roll).map(x => x.entry);
  // healing: 1d4+3 is at least 4, and only 2 are missing
  await f.dm({ type: "sheetPatch", id: "hero-00a", patch: { hp: 22 } }); await f.sync(f.watcher, one);
  let card = (await send({ type: "fightCard" })).card, heal = card.choices.find(c => c.label === "Heal with Healing Word");
  assert.ok(heal && !heal.off, JSON.stringify(card.choices.map(c => c.label)));
  const healed = await send({ type: "fightDo", key: heal.key });
  assert.match(healed.message, /2 health back!/);
  const h = rolls().at(-1);
  assert.match(h.label, /Healing Word healing$/); assert.ok(h.roll.total >= 4);
  assert.deepEqual([h.shown, h.why], [2, "health given back"], "the pop-up's number is the card's");
  // a saving throw spell, cast until the creature has both made and failed its save
  await f.dm({ type: "autoFight", on: false });
  await f.dm({ type: "add", map: HALL, url: "", name: "Grumble", kind: "monster", x: 0.275, y: 0.525, hpMax: 5000 }); await f.sync(f.watcher, one);
  const m = f.token("Grumble"), mine = f.token("Hero A").id;
  await f.dm({ type: "initRoll", map: HALL }); await f.sync(f.watcher, one);
  if (f.watcher.state().init[HALL].waiting) await send({ type: "initMine", sheetId: "hero-00a" });
  const it = () => f.watcher.state().init[HALL];
  for (let i = 0; i < 8 && it().order[it().turn].tokenId !== mine; i++) { await f.dm({ type: "initNext", map: HALL }); await f.sync(f.watcher, one); }
  const seen = { dodged: 0, hit: 0 };
  for (let i = 0; i < 40 && !(seen.dodged && seen.hit); i++) {
    await f.dm({ type: "turnMark", map: HALL, sheetId: "hero-00a", part: "action", used: false }); await f.sync(f.watcher, one);
    card = (await send({ type: "fightCard", targetId: m.id })).card;
    const flame = card.choices.find(c => c.label === "Sacred Flame" || c.label === "Cast Sacred Flame");
    assert.ok(flame && !flame.off, JSON.stringify(card.choices.map(c => [c.label, c.off])));
    const out = await send({ type: "fightDo", key: flame.key, targetId: m.id }), e = rolls().at(-1), took = /for (\d+) damage/.exec(out.message);
    assert.match(e.label, /Sacred Flame damage$/);
    if (took) { seen.hit++; assert.equal(Number.isFinite(e.shown) ? e.shown : e.roll.total, Number(took[1]), out.message); }
    else { seen.dodged++; assert.match(out.message, /dodges/); assert.deepEqual([e.shown, e.why], [0, "it dodged: no damage"], "a dodged spell is not shown as its dice"); assert.ok(e.roll.total >= 1); }
  }
  assert.ok(seen.dodged && seen.hit, JSON.stringify(seen));
});

test("the player's pop-up shows that number in place of the dice total", () => {
  assert.match(fs.readFileSync(path.join(__dirname, "..", "client", "player.js"), "utf8"), /<b>\$\{Number\.isFinite\(m\.shown\) \? m\.shown : r\.total\}<\/b>/);
});
