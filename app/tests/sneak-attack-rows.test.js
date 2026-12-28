// Run from repository root: node --test app/tests/sneak-attack-rows.test.js
// A hand-filled rogue whose blades have names of their own: the sneak attack is added when the row is used with Dexterity
// (its own attack bonus tells), and a row that is the Sneak Attack feature itself is never offered as an attack.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const Play = require("../engine/encounter-play.js");
const { HALL, fixture, sheet, until } = require("./darkness-kit");
const { diceEnv } = require("./seeded-dice");
const { actionHeaders, fetchTimed, forgetDM } = require("./server-test-kit");

test("a row used with Dexterity is a finesse weapon whatever it is called; a Strength weapon and a row of other numbers are not", () => {
  const rogue = { prof: 3, str: 0, dex: 4 };
  assert.equal(Play.reachOf("Gloomsteel Blade (main)", null).finesse, false, "the name alone tells nothing");
  assert.equal(Play.reachOf("Gloomsteel Blade (main)", null, { ...rogue, hit: 7 }).finesse, true, "proficiency and Dexterity");
  assert.equal(Play.reachOf("Gloomsteel Blade (off-hand)", null, { ...rogue, hit: 8 }).finesse, true, "and a +1 blade");
  assert.equal(Play.reachOf("Gloomsteel Blade", null, { ...rogue, hit: 3 }).finesse, false, "proficiency and Strength: not used with Dexterity");
  assert.equal(Play.reachOf("Gloomsteel Blade", null, { ...rogue, hit: 12 }).finesse, false, "a bonus nothing explains");
  assert.equal(Play.reachOf("Greatsword of Dawn", null, { ...rogue, hit: 7 }).finesse, false, "a weapon that is always swung with Strength");
  assert.equal(Play.reachOf("Odd Blade", null, { prof: 3, str: 3, dex: 3, hit: 6 }).finesse, false, "equal scores do not tell");
  assert.equal(Play.reachOf("Dagger", null, { prof: 3, str: 4, dex: 0, hit: 7 }).finesse, true, "the names known before still count");
  assert.deepEqual(Play.reachOf("Gloomsteel Blade", null, { ...rogue, hit: 7 }), { melee: 5, range: null, finesse: true });
  // the builder's own line keeps deciding for a builder's hero
  assert.equal(Play.reachOf("Gloomsteel Blade", { kind: "weapon", properties: [], range: "" }, { ...rogue, hit: 7 }).finesse, false);
  assert.equal(Play.reachOf("Gloomsteel Blade", { kind: "weapon", properties: ["finesse"], range: "" }).finesse, true);
});

test("rows that are a feature's extra damage are told from weapons, and a Sneak Attack row gives its dice", () => {
  for (const name of ["Sneak Attack (once a turn)", "Sneak Attack", "sneak attack 3d6", "Divine Smite", "Rage damage", "Colossus Slayer"]) assert.equal(Play.featureRow({ name }), true, name);
  for (const name of ["Dagger", "Sneaky Blade", "Smiting Hammer", "Gloomsteel Blade (main)", "", undefined]) assert.equal(Play.featureRow({ name }), false, String(name));
  assert.equal(Play.sneakRow([{ name: "Dagger", dmg: "1d4+4" }, { name: "Sneak Attack (once a turn)", hit: 0, dmg: "4d6" }]), "4d6");
  assert.equal(Play.sneakRow([{ name: "Sneak Attack 3d6", dmg: "" }]), "3d6");
  assert.equal(Play.sneakRow([{ name: "Dagger", dmg: "1d4+4" }]), ""); assert.equal(Play.sneakRow(null), "");
});

const FAST = { AUTO_STEP_MS: "100", AUTO_GONE_MS: "300", AUTO_ANSWER_MS: "1200", AUTO_TURN_MS: "8000" };
test("in a fight with no DM: the custom-named blade gets its sneak attack beside an ally, and the Sneak Attack row is not a button", async t => {
  const rogue = sheet("hero-00a", "Hero A", { cls: "Rogue 7", classes: [{ classId: "rogue", level: 7 }], level: 7, hp: 500, hpMax: 500, ac: 30, hitDice: "7d8", abil: { str: 10, dex: 18, con: 14, int: 12, wis: 12, cha: 10 },
    attacks: [{ name: "Gloomsteel Blade (main)", hit: 37, dmg: "1d8+4 piercing" }, { name: "Sneak Attack (once a turn)", hit: 0, dmg: "4d6" }], features: "Typed by the player.", spells: "" });
  // the off-hand row is exactly proficiency and Dexterity, so the dice decide whether it hits: every d20 of this server shows
  // 15, a hit and not a critical one. Left to chance, a fight could miss (or land a critical, told in other words) in every
  // round there was time for.
  rogue.attacks.unshift({ name: "Gloomsteel Blade (off-hand)", hit: 7, dmg: "1d8+4 piercing" });
  const f = await fixture(t, { configuration: null, env: { ...FAST, ...diceEnv(1, { 20: 15 }) } });
  await f.dm({ type: "sheet", owner: "Player One", sheet: rogue });
  await f.dm({ type: "sheet", owner: "Player Two", sheet: sheet("hero-00b", "Hero B", { hp: 500, hpMax: 500, ac: 30 }) });
  await f.dm({ type: "add", map: HALL, url: "", name: "Grumble", kind: "monster", x: 0.275, y: 0.525, hpMax: 5000 });
  await f.sync(f.watcher);
  await f.move("Hero B", 0.325, 0.525); // the ally stands next to the monster, on its other side
  const saved = await f.saved(); await f.stop(); fs.writeFileSync(f.file, JSON.stringify(saved)); forgetDM(f.base); await f.start();
  const one = await f.screen("player", "Player One", "hero-00a"); await f.screen("player", "Player Two", "hero-00b");
  const send = async a => { const r = await fetchTimed(f.base + "/api/action", { method: "POST", headers: await actionHeaders(f.base, "player", one.name), body: JSON.stringify({ who: one.name, role: "player", connection: one.id, ...a }) }); return r.status === 200 ? r.json() : { status: r.status, text: await r.text() }; };
  const token = name => one.state().tokens.find(k => k.name === name || k.sheetId === name), chat = () => [...one.hello.state.chat, ...one.messages.filter(m => m.type === "chat").map(m => m.entry)].map(e => e.text || e.label || "");
  const own = token("hero-00a"); await send({ type: "move", id: own.id, x: own.x, y: own.y });
  await until("the fight is waiting for a roll", () => one.state().init[HALL]);
  await send({ type: "initMine", sheetId: "hero-00a" });
  let labels = null;
  for (let i = 0; i < 200 && !chat().some(x => /hits .* with Gloomsteel Blade \(off-hand\) for \d+ damage!/.test(x)); i++) {
    const it = one.state().init[HALL], o = it && !it.waiting && it.order[it.turn];
    if (o && o.tokenId === own.id) {
      const card = (await send({ type: "fightCard", targetId: token("Grumble").id })).card;
      if (card) {
        labels = labels || card.choices.map(c => c.label);
        const hit = card.choices.find(c => c.label === "Attack with Gloomsteel Blade (off-hand)" && !c.off);
        if (hit) await send({ type: "fightDo", targetId: token("Grumble").id, key: hit.key });
      }
    }
    await new Promise(r => setTimeout(r, 150));
  }
  assert.ok(labels, "the card was drawn");
  assert.ok(labels.includes("Attack with Gloomsteel Blade (off-hand)") && labels.includes("Attack with Gloomsteel Blade (main)"), labels.join(" | "));
  assert.ok(!labels.some(l => /sneak attack/i.test(l)), "the Sneak Attack row is not offered as an attack: " + labels.join(" | "));
  assert.equal(chat().filter(x => x === "Hero A: Gloomsteel Blade (off-hand) to hit").length, 1, "one swing is enough");
  const hits = chat().filter(x => /hits .* with Gloomsteel Blade \(off-hand\) for \d+ damage!/.test(x));
  assert.ok(hits.length, chat().slice(-8).join(" | "));
  assert.match(hits[0], /Sneak Attack!/, "a hit with an ally next to the target adds the sneak attack");
  const amount = Number(/for (\d+) damage!/.exec(hits[0])[1]);
  assert.ok(amount >= 1 + 4 + 4, "the blade's own damage and four more dice: " + hits[0]);
});
