// Run from repository root: node --test app/tests/hero-abilities.test.js
// What a sheet filled in by hand has, the fight card offers: the other hand's weapon, every spell the sheet lists, a beast
// form's own attacks, a shielding spell when a hit lands, each class's own hit die, and plain words when something runs out.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const HeroOptions = require("../engine/hero-options.js");
const { HALL, fixture, sheet, until } = require("./darkness-kit");
const { actionHeaders, fetchTimed } = require("./server-test-kit");

// a table with one hand-filled hero at a screen; the DM keeps the fight in hand unless env says otherwise
async function table(t, hero, env) {
  const f = await fixture(t, { configuration: null, env });
  await f.dm({ type: "sheet", owner: "Player One", sheet: sheet("hero-00a", "Hero A", hero) });
  f.one = await f.screen("player", "Player One", "hero-00a");
  f.sync2 = () => f.sync(f.watcher, f.one);
  f.send = async a => {
    const r = await fetchTimed(f.base + "/api/action", { method: "POST", headers: await actionHeaders(f.base, "player", "Player One"), body: JSON.stringify({ who: "Player One", role: "player", connection: f.one.id, ...a }) });
    const out = r.status === 200 ? await r.json() : {};
    await f.sync2();
    return out;
  };
  f.card = async targetId => (await f.send({ type: "fightCard", targetId })).card;
  f.do = (key, targetId) => f.send({ type: "fightDo", key, targetId });
  f.hero = id => f.watcher.state().sheets.find(s => s.id === (id || "hero-00a"));
  f.patch = async (id, patch) => { await f.dm({ type: "sheetPatch", id, patch }); await f.sync2(); };
  f.said = () => f.watcher.messages.filter(m => m.type === "chat").map(m => m.entry.text || m.entry.label || "");
  f.monster = async (x = 0.275, y = 0.525, more = {}) => {
    await f.dm({ type: "add", map: HALL, url: "", name: "Grumble", kind: "monster", x, y, hpMax: 900, ...more });
    await f.sync2();
    return f.token("Grumble");
  };
  // a fight the DM starts and steps to the hero's turn
  f.fight = async () => {
    await f.dm({ type: "autoFight", on: false });
    await f.dm({ type: "initRoll", map: HALL }); await f.sync2();
    if (f.watcher.state().init[HALL].waiting) await f.send({ type: "initMine", sheetId: "hero-00a" });
    await f.myTurn();
  };
  f.it = () => f.watcher.state().init[HALL];
  f.myTurn = async () => {
    const mine = f.token("Hero A").id;
    for (let i = 0; i < 12 && f.it().order[f.it().turn].tokenId !== mine; i++) { await f.dm({ type: "initNext", map: HALL }); await f.sync2(); }
  };
  f.nextTurn = async () => { await f.dm({ type: "initNext", map: HALL }); await f.sync2(); await f.myTurn(); };
  await f.sync2();
  return f;
}
const labels = card => card.choices.map(c => c.label);
const find = (card, label) => card.choices.find(c => (label instanceof RegExp ? label.test(c.label) : c.label === label));
const BASE = { level: 5, hp: 40, hpMax: 40, ac: 30 };
// the DM's screen is open but nobody is playing the DM: the game decides (a DM's own action still goes through)
// a DM who did something in this very millisecond counts as gone too: with "1" a fast player was taken to have a DM
const NO_DM = { AUTO_DM_IDLE_MS: "-1", AUTO_STEP_MS: "600000", AUTO_GONE_MS: "600000", AUTO_ANSWER_MS: "600000", AUTO_TURN_MS: "600000" };

// ----- two-weapon fighting -----
test("the other hand: a row marked for it, a second light weapon, or any one-handed weapon with Dual Wielder", () => {
  const row = (i, name, light) => ({ i, name, melee: true, light: !!light, oneHanded: !/Greatsword/.test(name) });
  const rapier = row(0, "Rapier"), marked = row(1, "Dagger (off-hand)", true), short = row(2, "Shortsword", true), axe = row(3, "Handaxe", true), great = row(4, "Greatsword");
  assert.deepEqual(HeroOptions.offHand([rapier, marked], 0), { i: 1, keep: true }, "the marked row, with the damage it was given");
  assert.deepEqual(HeroOptions.offHand([short, axe], 2), { i: 3, keep: false }, "two light weapons: no modifier");
  assert.deepEqual(HeroOptions.offHand([short, axe], 2, { style: true }), { i: 3, keep: true });
  assert.equal(HeroOptions.offHand([rapier, short], 0), null, "a rapier is not light");
  assert.deepEqual(HeroOptions.offHand([rapier, short], 0, { dualWielder: true }), { i: 2, keep: false });
  assert.equal(HeroOptions.offHand([great, short], 4, { dualWielder: true }), null);
  assert.equal(HeroOptions.offHand([short], 2), null);
  // two of the same weapon: two rows of the same name, or one row and a count of two in the item list
  const dagger = row(5, "Dagger", true), dagger2 = row(6, "Dagger", true), thrownRow = row(7, "Dagger (thrown)", true);
  assert.deepEqual(HeroOptions.offHand([dagger, dagger2], 5), { i: 6, keep: false });
  assert.equal(HeroOptions.offHand([dagger, thrownRow], 5), null, "one dagger written twice");
  assert.deepEqual(HeroOptions.offHand([dagger, thrownRow], 5, { count: () => 2 }), { i: 5, keep: false });
  assert.equal(HeroOptions.offHand([dagger], 5, { count: () => 1 }), null);
  assert.ok(HeroOptions.feats({ features: "Dual Wielder. Second Wind." }, null).has("dual-wielder"));
  assert.ok(!HeroOptions.feats({ features: "Lucky. Brave." }, null).has("lucky"));
  assert.ok(!HeroOptions.feats({ features: "Dual Wielder", build: {} }, null).has("dual-wielder"), "a built hero's feats come from its build");
});

test("after a swing with a one-handed weapon the other hand is offered as the quick extra, once", async t => {
  const f = await table(t, { ...BASE, cls: "Fighter", abil: { str: 16, dex: 14 }, features: "Second Wind. Dual Wielder (+1 AC with two weapons).",
    attacks: [{ name: "Longsword", hit: 30, dmg: "1d8+3 slashing" }, { name: "Battleaxe", hit: 30, dmg: "1d8+3 slashing" }, { name: "Greatsword", hit: 30, dmg: "2d6+3 slashing" }] });
  const m = await f.monster();
  await f.fight();
  let card = await f.card(m.id);
  assert.ok(!find(card, /^Other hand/), "nothing before the first swing: " + labels(card).join(" | "));
  await f.do(find(card, "Attack with Greatsword").key, m.id);
  assert.ok(!find(await f.card(m.id), /^Other hand/), "a two-handed swing leaves no hand free");
  await f.nextTurn();
  await f.do(find(await f.card(m.id), "Attack with Longsword").key, m.id);
  card = await f.card(m.id);
  const other = find(card, "Other hand: Battleaxe");
  assert.ok(other && !other.off, labels(card).join(" | "));
  const out = await f.do(other.key, m.id);
  assert.match(out.message, /Battleaxe/);
  const dealt = /with Battleaxe for (\d+) damage/.exec(out.message);
  if (dealt && !/huge hit/.test(out.message)) assert.ok(Number(dealt[1]) <= 8, "1d8 without the modifier: " + out.message);
  assert.match((await f.do(other.key, m.id)).message, /quick extra/, "one a turn");
});

// ----- every spell the sheet names -----
const HandSpells = require("../engine/hand-spells.js");
const CATALOGS = { spells: require("../catalogs/srd-5.1/spells.json") };
const CASTER = { ...BASE, cls: "Cleric", abil: { wis: 16 },
  spells: "Spell slots: four level 1, three level 2, two level 3. Cantrips: Guidance, Sacred Flame, light. Bless (friends add a d4), Shield of Faith, Sanctuary, Command, Guiding Bolt, Inflict Wounds, Hold Person, Faerie Fire, Cure Wounds, Shield.",
  attacks: [{ name: "Mace", hit: 5, dmg: "1d6+2 bludgeoning" }, { name: "Guiding Bolt", hit: 30, dmg: "4d6 radiant" }] };

test("the spells a sheet names are read from its text: whole names, the longer first, everyday words only as list items", () => {
  const names = sheet => HandSpells.listed(sheet, CATALOGS).map(d => d.name);
  assert.deepEqual(names(CASTER), ["Bless", "Command", "Cure Wounds", "Faerie Fire", "Guidance", "Guiding Bolt", "Hold Person", "Inflict Wounds", "Light", "Sacred Flame", "Sanctuary", "Shield", "Shield of Faith"]);
  assert.deepEqual(names({ spells: "Spell slots: 1st 4. Shield of Faith. My bolt of light is my aid in the dark; Mass Cure Wounds" }), ["Mass Cure Wounds", "Shield of Faith"]);
  assert.deepEqual(names({ spells: "", attacks: [{ name: "Fire Bolt", dmg: "1d10 fire" }] }), ["Fire Bolt"]);
  assert.equal(HandSpells.ownWords(CASTER, CATALOGS.spells.find(s => s.id === "bless")), "friends add a d4");
});

test("every spell a hand-filled sheet names has a button: it spends its slot, does what the game knows of it, and only one is held", async t => {
  const f = await table(t, CASTER);
  await f.dm({ type: "autoFight", on: false });
  let card = await f.card();
  for (const name of ["Guidance", "Bless", "Shield of Faith", "Sanctuary", "Light"]) assert.ok(find(card, "Cast " + name), name + ": " + labels(card).join(" | "));
  assert.ok(!find(card, "Cast Shield"), "a reaction is asked when its moment comes");
  assert.equal(find(card, "Cast Guidance").sub, "As often as you like");
  assert.equal(find(card, "Cast Bless").sub, "4 left");
  assert.match((await f.do("hand:bless")).message, /blesses the heroes/);
  card = await f.card();
  assert.equal(find(card, "Cast Shield of Faith").sub, "3 left", "one level 1 slot spent");
  assert.match((await f.do("hand:shield-of-faith")).message, /harder to hit/);
  assert.ok(f.said().some(x => /Hero A lets Bless go: only one such spell can be held at a time\./.test(x)), f.said().slice(-6).join(" / "));
  assert.equal(find(await f.card(), "Cast Sanctuary").sub, "2 left");
  // at a monster: the ones the sheet only names, and stronger slots for the ones with dice
  const m = await f.monster();
  card = await f.card(m.id);
  for (const name of ["Command", "Faerie Fire", "Hold Person", "Sacred Flame", "Guiding Bolt", "Inflict Wounds"]) assert.ok(find(card, "Cast " + name), name + ": " + labels(card).join(" | "));
  assert.ok(!find(card, "Cast Bless"), "a help is not thrown at a monster");
  assert.match(find(card, "Guiding Bolt: level 2 slot").sub, /^5d6 \(3 left\)/);
  assert.match(find(card, "Guiding Bolt: level 3 slot").sub, /^6d6 \(2 left\)/);
  assert.match(find(card, "Inflict Wounds: level 3 slot").sub, /^5d10 /);
  assert.ok(!find(card, /^Hold Person: level/) && !find(card, /^Sacred Flame: level/));
  assert.equal(find(card, "Cast Sacred Flame").sub, "As often as you like");
  await f.do(find(card, "Guiding Bolt: level 3 slot").key, m.id);
  const roll = f.watcher.messages.filter(x => x.type === "chat" && x.entry.roll && /Guiding Bolt/.test(x.entry.label || "")).at(-1);
  assert.ok(roll, "it rolled");
  card = await f.card(m.id);
  assert.match(find(card, "Guiding Bolt: level 3 slot").sub, /\(1 left\)/);
  assert.match((await f.do("hand:command", m.id)).message, /Down!|resists/);
  assert.equal(find(await f.card(m.id), "Cast Hold Person").sub, "3 left", "level 1 slots: Bless, Shield of Faith and Command took three, so the level 2 slot is next for a level 2 spell");
});

// ----- a beast's shape -----
test("in a beast's shape the card offers the beast's own attacks, shows its health, and always the way back", async t => {
  const f = await table(t, { ...BASE, level: 4, cls: "Druid 4 (Circle of the Moon)", abil: { wis: 16 }, spells: "Spell slots: four level 1, three level 2. Cantrips: Produce Flame. Entangle, Faerie Fire.",
    attacks: [{ name: "Scimitar", hit: 4, dmg: "1d6+2 slashing" }] });
  await f.dm({ type: "autoFight", on: false });
  const m = await f.monster();
  let card = await f.card();
  assert.ok(find(card, "Turn into a Brown Bear"), "a Moon druid's stronger forms: " + labels(card).join(" | "));
  assert.ok(!find(card, "Change back"));
  assert.match((await f.do("power:shape:brown-bear")).message, /turns into a Brown Bear/);
  card = await f.card();
  assert.match(card.note, /^You are a Brown Bear: 34 of 34 beast health\./);
  assert.ok(find(card, "Change back") && !find(card, /^Turn into/), labels(card).join(" | "));
  assert.equal(find(card, "Mend your beast shape").off, "Not yet. The beast is not hurt.");
  card = await f.card(m.id);
  assert.deepEqual(labels(card).filter(l => /^Attack with/.test(l)), ["Attack with Bite", "Attack with Claws"]);
  assert.ok(!labels(card).some(l => /^Cast /.test(l)), "a beast casts nothing: " + labels(card).join(" | "));
  assert.ok(find(card, "Change back"), "the way back is on the monster's card too");
  assert.match((await f.do(find(card, "Attack with Claws").key, m.id)).message, /with Claws/);
  assert.match((await f.do("power:unshape", m.id)).message, /changes back from the Brown Bear/);
  card = await f.card(m.id);
  assert.ok(find(card, "Attack with Scimitar") && !find(card, "Attack with Bite") && find(card, "Cast Entangle"), labels(card).join(" | "));
  assert.doesNotMatch(card.note || "", /beast health/);
});

// ----- a reaction spell when a hit lands -----
test("a hand-filled hero that names Shield is asked when a hit would land; yes spends a slot and the hit misses", async t => {
  const f = await table(t, { ...BASE, ac: 14, hp: 400, hpMax: 400, cls: "Wizard", abil: { int: 16 }, spells: "Spell slots: four level 1, three level 2. Cantrips: Fire Bolt. Shield, Mage Armor, Magic Missile.", attacks: [{ name: "Dagger", hit: 4, dmg: "1d4+1 piercing" }] });
  const m = await f.monster();
  await f.fight();
  const ask = () => (f.one.state().fightAsk || {}).defend;
  for (let i = 0; i < 60 && !(ask() && ask().options.some(o => o.key === "shield")); i++) {
    if (ask()) await f.send({ type: "fightDefend", id: ask().id, key: "take" });
    for (let k = 0; k < 6 && f.it().order[f.it().turn].tokenId !== m.id; k++) { await f.dm({ type: "initNext", map: HALL }); await f.sync2(); }
    await f.dm({ type: "monsterGo", map: HALL }); await f.sync2();
  }
  assert.deepEqual(ask().options.map(o => [o.label, o.sub]), [["Use Shield?", "+5 AC until your next turn: this hit misses"], ["Take the hit", ""]]);
  const hp = f.hero().hp;
  await f.send({ type: "fightDefend", id: ask().id, key: "shield" });
  assert.equal(f.hero().hp, hp, "the hit is blocked");
  assert.ok(f.said().some(x => /Hero A's shield of magic blocks it!/.test(x)));
  await f.myTurn();
  assert.equal(find(await f.card(), "Cast Mage Armor").sub, "3 left", "one level 1 slot went on the Shield");
});

// ----- a short rest -----
test("a short rest rolls each class's own hit die, the largest first, and a wizard's recovery says what it gave back", async t => {
  const f = await table(t, { ...BASE, level: 4, hp: 1, hpMax: 200, cls: "Fighter 2 / Wizard 2", hitDice: "2d10 + 2d6", abil: { int: 16 }, features: "Second Wind. Arcane Recovery.",
    spells: "Spell slots: three level 1, two level 2. Mage Armor, Mirror Image.", attacks: [{ name: "Longsword", hit: 5, dmg: "1d8+3 slashing" }] });
  await f.do("hand:mirror-image"); await f.do("hand:mirror-image"); await f.do("hand:mage-armor");
  assert.equal(find(await f.card(), "Cast Mirror Image").off, "None left until you rest.", "both level 2 slots are spent: the button stays, greyed");
  const out = await f.do("rest:short");
  assert.match(out.message, /Hero A takes a short rest: (\d+) health back \(hit dice: 2d10 \+ 2d6\), Arcane Recovery: 1 spell slot back \(level 1\)\./, out.message);
  const got = Number(/(\d+) health back/.exec(out.message)[1]);
  assert.ok(got >= 4 && got <= 32 && f.hero().hp === 1 + got, "2d10 + 2d6: " + got);
  // the dice are spent until a night's sleep, and the recovery is once a day
  const again = await f.do("rest:short");
  assert.doesNotMatch(again.message, /health back|Arcane Recovery/, again.message);
  assert.match(again.message, /no hit dice left to heal with until a night's sleep/, again.message);
  const Play = require("../engine/encounter-play.js");
  assert.deepEqual(["fighter", "wizard", "rogue"].map(c => Play.classLevel({ cls: "Fighter 3 / Wizard 2", level: 5 }, c)), [3, 2, 0], "the level beside the class word");
  assert.equal(Play.classLevel({ cls: "Life Cleric", level: 5 }, "cleric"), 5);
});

// ----- cantrip dice -----
test("a hand-filled hero's damage cantrip shows and rolls the dice of the hero's whole level, on the sheet and on the fight card alike", () => {
  const Cues = require("../client/hero-cues.js");
  for (const def of CATALOGS.spells.filter(s => s.level === 0)) {
    const d = require("../engine/hero-spells.js").diceOf(def, 3);
    if (!d) continue;
    for (const level of [1, 4, 5, 10, 11, 16, 17, 20]) for (const typed of [1, 2, 3, 4]) {
      const row = { name: def.name, dmg: typed + d.dice.slice(1) + " " + d.type }, card = HandSpells.castRoll(Cues.attackInfo(row).expr, def, 0, level);
      assert.equal(Cues.attackInfo(row, level).expr, card.each, `${def.name} typed ${row.dmg} at level ${level}`);
    }
  }
  // the whole level, not the level in one class; the typed text itself is never changed
  const row = { name: "Sacred Flame", dmg: "1d8 radiant" };
  assert.deepEqual([Cues.attackInfo(row, 5).expr, Cues.attackInfo(row, 5).leveled, Cues.attackInfo(row).expr, row.dmg], ["2d8", true, "1d8", "1d8 radiant"]);
  assert.equal(Cues.attackInfo({ name: "Sacred Flame", dmg: "2d8 radiant" }, 3).expr, "1d8");
  assert.equal(Cues.attackInfo({ name: "Longsword", dmg: "2d8+3 slashing" }, 3).expr, "2d8+3", "a weapon keeps what was typed");
  assert.equal(Cues.attackInfo({ name: "Fire Bolt", dmg: "1d10+2 fire" }, 11).expr, "3d10+2");
  assert.equal(Cues.attackInfo({ name: "Fire Bolt", dmg: "5d10 fire" }, 11).expr, "5d10", "dice no level gives were typed on purpose");
});

// ----- a healer's bonus and the slot that is spent -----
test("a healing bonus of 2 + the slot's level follows the slot actually spent", () => {
  const spell = id => CATALOGS.spells.find(s => s.id === id);
  const life = { cls: "Cleric (Life) 5", level: 5, abil: { wis: 18 }, spells: "Cure Wounds, Healing Word", attacks: [{ name: "Cure Wounds (heal)", dmg: "1d8+7" }, { name: "Healing Word", dmg: "1d4+4" }] };
  assert.deepEqual([1, 2, 3].map(n => HandSpells.healDice(life, spell("cure-wounds"), n)), ["1d8+7", "2d8+8", "3d8+9"], "a row typed with the bonus: one more for each level above");
  assert.deepEqual([1, 2].map(n => HandSpells.healDice(life, spell("healing-word"), n)), ["1d4+7", "2d4+8"], "a row typed without it gets all of it");
  assert.equal(HandSpells.healDice({ ...life, attacks: [] }, spell("cure-wounds"), 2), "2d8+8", "no row: the spell's own dice");
  assert.equal(HandSpells.healDice({ ...life, cls: "Cleric 5", features: "Disciple of Life: healing spells give more." }, spell("cure-wounds"), 2), "2d8+8");
  assert.equal(HandSpells.healDice({ ...life, cls: "Cleric 5" }, spell("cure-wounds"), 2), "2d8+7", "another cleric: the typed number as it is");
});

// ----- a spell held in the hand and thrown -----
test("a flame held in the hand is thrown from far away: its reach is the throw, not the caster's own square", async t => {
  const f = await table(t, { ...BASE, level: 4, cls: "Druid 4", abil: { wis: 16 }, spells: "Cantrips: Produce Flame.", attacks: [{ name: "Scimitar", hit: 4, dmg: "1d6+2 slashing" }] });
  const m = await f.monster(0.275, 0.825);
  await f.fight();
  const c = find(await f.card(m.id), "Cast Produce Flame"), sword = find(await f.card(m.id), "Attack with Scimitar");
  assert.ok(sword && /Walk up|Too far/.test(sword.sub + sword.off), "the monster is not beside the hero: " + JSON.stringify(sword));
  assert.ok(c && !c.off, "offered from a few squares away: " + (c ? c.off : labels(await f.card(m.id)).join(" | ")));
});

// ----- ammunition and thrown weapons -----
test("a hand-filled sheet's bolts and javelins count down from its item list; none left is said; every thrown one is found after the fight, and it still swings up close", async t => {
  assert.deepEqual([["Crossbow bolts x20", "bolt"], ["20 crossbow bolts", "bolt"], ["Javelins (4)", "javelin"], ["javelins: 4", "javelin"], ["a javelin", "javelin"], ["+1 dagger", "dagger"]].map(([text, word]) => HeroOptions.countIn(text, word)), [20, 20, 4, 4, null, null]);
  const f = await table(t, { ...BASE, level: 4, cls: "Fighter", abil: { str: 16 }, inventory: "Chain mail. Javelins x2. Light crossbow, bolts x1. Rope.",
    attacks: [{ name: "Javelin", hit: 5, dmg: "1d6+3 piercing" }, { name: "Light Crossbow", hit: 4, dmg: "1d8+2 piercing" }, { name: "Longsword", hit: 5, dmg: "1d8+3 slashing" }] });
  const m = await f.monster(0.125, 0.875);
  await f.fight();
  const throwIt = async name => { const c = find(await f.card(m.id), "Attack with " + name); assert.ok(c && !c.off, name + ": " + (c && c.off)); const out = await f.do(c.key, m.id); await f.nextTurn(); return out; };
  assert.equal(find(await f.card(m.id), "Attack with Javelin").sub, "Far away: harder to hit (disadvantage)"); // (beyond its 30 feet, within its 120)
  await throwIt("Javelin"); await throwIt("Light Crossbow"); await throwIt("Javelin");
  const card = await f.card(m.id);
  assert.equal(find(card, "Attack with Javelin").off, "No javelins left.");
  assert.equal(find(card, "Attack with Light Crossbow").off, "No bolts left.");
  assert.equal((await f.do(find(card, "Attack with Javelin").key, m.id)).message, "No javelins left.");
  // beside the monster the same weapon is swung, thrown out or not
  await f.dm({ type: "move", id: m.id, x: 0.275, y: 0.525 }); await f.sync2();
  const close = find(await f.card(m.id), "Attack with Javelin");
  assert.deepEqual([close.off || "", close.sub], ["", "Up close"]);
  await f.dm({ type: "move", id: m.id, x: 0.125, y: 0.875 }); await f.sync2();
  await f.dm({ type: "initEnd", map: HALL }); await f.sync2();
  assert.ok(f.said().some(x => x === "Hero A picks up what was thrown: 2 javelins."), f.said().slice(-5).join(" / "));
  await f.fight();
  const again = await f.card(m.id);
  assert.ok(!find(again, "Attack with Javelin").off, "the javelins are back");
  await throwIt("Javelin"); await throwIt("Javelin");
  assert.equal(find(await f.card(m.id), "Attack with Javelin").off, "No javelins left.", "both came back, and both are thrown again");
  assert.equal(find(again, "Attack with Light Crossbow").off, "No bolts left.", "a bolt is not picked up");
});

// ----- what ran out, and what a rest gives back -----
test("a power that is used up stays on the card, greyed, and a short rest says what came back or that there was nothing", async t => {
  const f = await table(t, { ...BASE, hp: 39, cls: "Fighter", abil: { str: 16 }, hitDice: "5d10", attacks: [{ name: "Longsword", hit: 5, dmg: "1d8+3 slashing" }] });
  assert.match((await f.do("power:second-wind")).message, /second wind/);
  await f.patch("hero-00a", { hp: 40 });
  await f.patch("hero-00a", { hp: 39 });
  assert.equal(find(await f.card(), "Second Wind").off, "None left until you rest.");
  await f.patch("hero-00a", { hp: 40 });
  assert.equal((await f.do("rest:short")).message, "Hero A takes a short rest: ready again: Second wind.");
  assert.equal((await f.do("rest:short")).message, "Hero A takes a short rest. Nothing to get back.");
});

// ----- rage -----
test("a rage gives two dice on the shove, the swing after a wild one keeps its advantage, and the rage ends after ten rounds or with the fight", async t => {
  const f = await table(t, { ...BASE, hp: 400, hpMax: 400, cls: "Barbarian", abil: { str: 18, dex: 12 }, attacks: [{ name: "Greataxe", hit: 7, dmg: "1d12+4 slashing" }] });
  const m = await f.monster();
  await f.fight();
  const rolls = label => f.watcher.messages.filter(x => x.type === "chat" && x.entry.roll && label.test(x.entry.label || "")).map(x => x.entry.roll);
  assert.equal(find(await f.card(m.id), "Grab it").sub, "Athletics +4");
  assert.match((await f.do("power:rage")).message, /flies into a rage/);
  assert.equal(find(await f.card(m.id), "Grab it").sub, "Athletics +4 · two dice while raging");
  await f.do("trick:shove", m.id);
  assert.ok(Number.isFinite(rolls(/Push it over/).at(-1).dropped), "the shove rolled two dice: " + JSON.stringify(rolls(/Push it over/).at(-1)));
  await f.nextTurn();
  await f.do("atk:0:reckless", m.id);
  await f.do("atk:0", m.id);
  const swings = rolls(/Greataxe to hit/).slice(-2);
  assert.ok(swings.length === 2 && swings.every(r => Number.isFinite(r.dropped)), "both swings of the turn roll two dice: " + JSON.stringify(swings));
  for (let i = 0; i < 12 && !f.said().some(x => /rage ends/.test(x)); i++) await f.nextTurn();
  assert.ok(f.said().includes("Hero A's rage ends: it lasts ten rounds."), f.said().slice(-4).join(" / "));
  assert.equal(f.it().round - 1, 10, "ten rounds after it began in round 1");
  assert.equal(find(await f.card(m.id), "Grab it").sub, "Athletics +4");
  assert.match((await f.do("power:rage")).message, /flies into a rage/);
  await f.dm({ type: "initEnd", map: HALL }); await f.sync2();
  assert.ok(f.said().includes("Hero A's rage ends with the fight."), f.said().slice(-4).join(" / "));
});

// ----- health typed below 0 -----
test("health typed below 0 is 0, and a heal reports what it really gave back", async t => {
  const f = await table(t, { ...BASE, hp: -12, hpMax: 40, cls: "Fighter", attacks: [] });
  assert.equal(f.hero().hp, 0, "clamped when the sheet is taken in");
  await f.patch("hero-00a", { hp: -12 });
  await f.dm({ type: "sheet", owner: "Player Two", sheet: sheet("hero-00c", "Hero C", { ...BASE, cls: "Paladin", abil: { cha: 14 }, attacks: [] }) });
  await f.sync2();
  const before = Math.max(0, f.hero().hp);
  const two = await f.screen("player", "Player Two", "hero-00c");
  await f.move("Hero C", 0.275, 0.525); await f.sync(f.watcher, f.one, two);
  const r = await fetchTimed(f.base + "/api/action", { method: "POST", headers: await actionHeaders(f.base, "player", "Player Two"), body: JSON.stringify({ who: "Player Two", role: "player", connection: two.id, type: "fightDo", key: "power:lay-on-hands", targetId: f.token("Hero A").id }) });
  const out = r.status === 200 ? await r.json() : {};
  await f.sync(f.watcher, f.one, two);
  const said = /(\d+) health back/.exec(out.message || "");
  assert.ok(said, JSON.stringify(out));
  assert.equal(f.hero().hp - before, Number(said[1]), "the amount said is the amount given: " + out.message);
});

// ----- talking a monster down -----
test("who can be talked to: no boss, no undead and nothing mindless is calmed, a trick needs a mind, and only animals are soothed", () => {
  const why = (skill, m) => HeroOptions.talkBlock(skill, { immune: [], ...m });
  assert.equal(why("Persuasion", { name: "Goblin 2" }), "");
  assert.match(why("Persuasion", { name: "Frost King", boss: true }), /too set on the fight/);
  assert.equal(why("Deception", { name: "Frost King", boss: true }), "", "a boss can be tricked");
  assert.match(why("Persuasion", { name: "Ghost" }), /the dead do not listen/);
  assert.equal(why("Deception", { name: "Ghost" }), "", "the undead with a mind can be tricked");
  for (const skill of Object.keys(HeroOptions.TALK)) assert.match(why(skill, { name: "Zombie 1" }), /no mind of its own/);
  assert.match(why("Animal Handling", { name: "Goblin" }), /Only animals/);
  assert.equal(why("Animal Handling", { name: "Dire Wolf" }), "");
  assert.equal(why("Animal Handling", { name: "Snowfang", type: "beast", int: 2 }), "");
  assert.match(why("Persuasion", { name: "Ice Sprite", immune: ["charmed"] }), /cannot be calmed/);
  assert.deepEqual([HeroOptions.TALK_DC, HeroOptions.TALK_FEET], [12, 30]);
});

test("calming a monster makes it friendly until it is hurt, each way is tried once on a monster, and a calmed one leaves when the fight ends", async t => {
  const f = await table(t, { ...BASE, cls: "Bard", abil: { cha: 30, wis: 30 }, skills: { Persuasion: 1, Deception: 1, "Animal Handling": 1 }, attacks: [{ name: "Rapier", hit: 30, dmg: "1d8+3 piercing" }]  }, NO_DM);
  const m = await f.monster();
  await f.fight();
  let card = await f.card(m.id);
  assert.ok(!find(card, "Soothe it like an animal"), "never possible on this one: no button");
  assert.equal(find(card, "Try to calm it").sub, "Persuasion +13 · needs 12");
  assert.equal((await f.do("trick:talk:Persuasion", m.id)).message, "The Grumble calms down: it is friendly now and does not attack, unless somebody hurts it.");
  assert.ok(f.token("Grumble").conds.includes("charmed"));
  await f.nextTurn();
  assert.equal(find(await f.card(m.id), "Try to calm it").off, "Already tried on this one.");
  let hit = "";
  for (let i = 0; i < 6 && !/is angry again!/.test(hit); i++) { hit = (await f.do("atk:0", m.id)).message; await f.nextTurn(); }
  assert.match(hit, /hits? .*the Grumble.* The Grumble is angry again!|huge hit.*angry again!/i);
  assert.ok(!f.token("Grumble").conds.includes("charmed"), "hurt: no longer friendly");
  assert.equal((await f.do("trick:talk:Persuasion", m.id)).message, "Already tried on this one.");
  assert.equal((await f.do("trick:talk:Deception", m.id)).message, "Hero A tricks the Grumble: its next attack is clumsy.");
  assert.equal(f.it().order.find(o => o.tokenId === m.id).shaken, true);
  // an animal is soothed, and leaves in peace when the fight is over
  await f.dm({ type: "initEnd", map: HALL });
  await f.dm({ type: "add", map: HALL, url: "", name: "Wolf", kind: "monster", x: 0.275, y: 0.425, hpMax: 50 }); await f.sync2();
  const wolf = f.token("Wolf");
  await f.fight();
  assert.match((await f.do("trick:talk:Animal Handling", wolf.id)).message, /The Wolf calms down/);
  await f.dm({ type: "initEnd", map: HALL }); await f.sync2();
  assert.ok(f.said().includes("The Wolf wanders off in peace."), f.said().slice(-5).join(" / "));
  assert.equal(f.token("Wolf").hp, 0, "it counts as beaten");
});

// ----- Reliable Talent -----
test("Reliable Talent on a hand-filled rogue of level 11: a low die counts as 10 on a trained skill, and the roll line says so", async t => {
  const r = nat => ({ nat, total: nat + 9 });
  const rogue = { cls: "Rogue", level: 11, skills: { Stealth: 2 } };
  let low = r(3);
  assert.equal(HeroOptions.reliableRoll(rogue, null, "Stealth", low), "Reliable Talent: the 3 counts as 10");
  assert.equal(low.total, 19);
  low = r(3); assert.equal(HeroOptions.reliableRoll(rogue, null, "Arcana", low), "", "not a trained skill"); assert.equal(low.total, 12);
  low = r(12); assert.equal(HeroOptions.reliableRoll(rogue, null, "Stealth", low), ""); assert.equal(low.total, 21);
  assert.equal(HeroOptions.reliableRoll({ cls: "Rogue", level: 10, skills: { Stealth: 1 } }, null, "Stealth", r(2)), "", "level 10: not yet");
  assert.equal(HeroOptions.reliableRoll({ cls: "Bard", level: 5, features: "Reliable Talent.", skills: { Stealth: 1 } }, null, "Stealth", r(2)), "Reliable Talent: the 2 counts as 10");
  // at the table: the sheet's own skill button, and a check on the fight card
  const f = await table(t, { ...BASE, level: 11, cls: "Rogue", abil: { dex: 20, cha: 10 }, skills: { Stealth: 2, Persuasion: 1 } });
  const rolls = () => f.watcher.messages.filter(m => m.type === "chat" && m.entry.roll && /Stealth|Persuasion/.test(m.entry.label || "")).map(m => m.entry);
  for (let i = 0; i < 40 && !rolls().some(e => e.roll.nat < 10 && /Stealth/.test(e.label)); i++) await f.send({ type: "roll", expr: "1d20+13", label: "Hero A: Stealth" });
  const m = await f.monster();
  await f.fight();
  await f.do("trick:talk:Persuasion", m.id);
  assert.ok(rolls().some(e => /Persuasion/.test(e.label)), "the card's check is in the roll lines");
  const seen = rolls();
  assert.ok(seen.some(e => e.roll.nat < 10 && /Stealth/.test(e.label)), "a low die came up on the sheet button");
  for (const e of seen) {
    const plus = /Stealth/.test(e.label) ? 13 : 4;
    if (e.roll.nat < 10) { assert.equal(e.roll.total, 10 + plus, JSON.stringify(e)); assert.equal(e.why, `Reliable Talent: the ${e.roll.nat} counts as 10`); }
    else { assert.equal(e.roll.total, e.roll.nat + plus); assert.ok(!e.why); }
  }
});

// ----- traits read from the sheet's text -----
test("a hand-filled gnome rolls two dice on a save of the mind against a monster's power, and the line says why", () => {
  assert.deepEqual(HeroOptions.traits({ race: "Forest Gnome", cls: "Wizard", level: 3 }), ["gnome-cunning"]);
  assert.deepEqual(HeroOptions.traits({ race: "Human", cls: "Barbarian", level: 2, features: "Rage\nBrave (advantage against being frightened)" }), ["brave", "danger-sense"]);
  assert.deepEqual(HeroOptions.traits({ race: "Half-Elf", features: "She is brave and cunning like a gnome." }), ["fey-ancestry"], "words in a sentence are not traits");
  assert.deepEqual(HeroOptions.traits({ race: "Gnome", build: {} }), [], "a built hero's traits come from its build");
  const MonsterMoves = require("../engine/monster-moves.js");
  const fear = MonsterMoves.fromDescription({ name: "Chilling Gaze", kind: "action", level: 1, description: "A magical fear: each hero within 30 feet makes a Wisdom saving throw or is frightened." }, 5, 13);
  assert.equal(fear.magic, true, "a power its words mark as magic");
  assert.equal(MonsterMoves.fromDescription({ name: "Loud Roar", kind: "action", level: 1, description: "Each hero within 30 feet makes a Wisdom saving throw or is frightened." }, 5, 13).magic, false, "a roar is no magic, whatever it asks to be saved with");
  assert.equal(MonsterMoves.fromDescription({ name: "Tail Sweep", kind: "action", level: 1, description: "Each creature within 10 feet makes a Dexterity saving throw or is knocked prone." }, 5, 13).magic, false);
  // the engine's own save, with a host that rolls an 8 and a 15
  const said = [], rolled = [];
  const engine = require("../engine/play-powers.js").create({ state: () => ({ init: {}, boons: {} }), derived: () => null, saveBonus: () => 2, d20Plus: n => "1d20+" + n, say: line => said.push(line),
    roll: (expr, mode) => { rolled.push(mode); return mode === "adv" ? { nat: 15, total: 17 } : { nat: 8, total: 10 }; } });
  const gnome = { id: "hero-00a", name: "Hero A", race: "Rock Gnome", cls: "Wizard", level: 3, abil: {} }, human = { ...gnome, id: "hero-00b", name: "Hero B", race: "Human" };
  assert.equal(engine.save(gnome, null, fear).made, true);
  assert.equal(said.pop(), "Hero A rolls a WIS save with two dice (Gnome Cunning): 15 on the die, 17 in all.");
  assert.equal(engine.save(human, null, fear).made, false);
  assert.equal(said.pop(), "Hero B rolls a WIS save: 8 on the die, 10 in all.");
  assert.equal(engine.save(gnome, null, { abil: "dex", dc: 13, magic: true }).made, false, "not a save of the mind");
  assert.deepEqual(rolled, ["adv", null, null]);
});

// ----- a conjured weapon strikes beside its target -----
test("a conjured weapon's attack is a melee spell attack: an enemy next to the caster does not spoil it, as it does a shot", async t => {
  const f = await table(t, { ...BASE, cls: "Cleric", abil: { wis: 16 }, spellAbil: "wis", spells: "Guiding Bolt, Spiritual Weapon. Spell slots: four level 1, three level 2.",
    attacks: [{ name: "Spiritual Weapon (spell)", hit: 6, dmg: "1d8+3 force" }, { name: "Mace", hit: 4, dmg: "1d6+1 bludgeoning" }] });
  const m = await f.monster();
  await f.fight();
  const rolls = () => f.watcher.messages.filter(x => x.type === "chat" && x.entry.roll && x.entry.roll.nat != null).map(x => x.entry);
  const card = await f.card(m.id);
  assert.ok(find(card, "Attack with Spiritual Weapon") && find(card, "Cast Guiding Bolt"), labels(card).join(" | "));
  await f.do("atk:0", m.id);
  const weapon = rolls().at(-1);
  assert.match(weapon.label, /Spiritual Weapon/);
  assert.equal(weapon.roll.adv, null, "one die: " + JSON.stringify(weapon));
  assert.ok(!find(await f.card(m.id), /^Other hand/), "it is not a hand's swing");
  await f.nextTurn();
  await f.do("hand:guiding-bolt", m.id);
  const bolt = rolls().at(-1);
  assert.match(bolt.label, /Guiding Bolt/);
  assert.equal(bolt.roll.adv, "dis", "a shot with an enemy beside you: " + JSON.stringify(bolt));
  // from across the room the conjured weapon still strikes, with nobody walking anywhere
  await f.dm({ type: "move", id: m.id, x: 0.275, y: 0.725 }); await f.sync2(); await f.nextTurn();
  const far = find(await f.card(m.id), "Attack with Spiritual Weapon");
  assert.equal(far.off || "", "", JSON.stringify(far));
  assert.equal(far.sub, "It strikes for you");
});

// ----- an item's advantage on a skill: a reminder with a switch, never automatic -----
test("an item that gives advantage on a named skill is a switch beside that skill; a sheet with no spellcasting ability has no spell attack to roll", () => {
  const HeroCues = require("../client/hero-cues.js"), Sheet = require("../client/standard-sheet.js");
  const hero = { id: "hero-00a", name: "Hero A", cls: "Rogue", level: 3, abil: {}, skills: { Stealth: 1 }, attacks: [],
    inventory: "Rope\nCloak of the Quiet Wood (advantage on Stealth checks)\nHeavy boots: disadvantage on Acrobatics", features: "Keen Nose gives advantage on Perception and Survival checks." };
  assert.deepEqual(HeroCues.skillEdges(hero), [{ skill: "Stealth", from: "Cloak of the Quiet Wood" }, { skill: "Perception", from: "Keen Nose" }, { skill: "Survival", from: "Keen Nose" }]);
  assert.deepEqual(HeroCues.skillEdges({ inventory: "Rope, torches" }), []);
  const esc = v => String(v ?? "").replace(/[&<>"]/g, c => "&#" + c.charCodeAt(0) + ";");
  const draw = s => { global.HeroCues = HeroCues; try { return Sheet.html(s, { esc, prof: 2, bonus: () => 1 }); } finally { delete global.HeroCues; } };
  const html = draw(hero);
  assert.match(html, /<button type="button" class="mini ss-edge" data-roll="skill:Stealth" data-edge="adv"[^>]*>Two dice: Cloak of the Quiet Wood<\/button>/);
  assert.equal((html.match(/data-edge="adv"/g) || []).length, 3, "only the skills the sheet's words name");
  assert.ok(!/data-roll="skill:Acrobatics" data-edge/.test(html), "a disadvantage is not a switch");
  // the sheet works its numbers out again after every change (computed in client/sheet.js): run on the drawn buttons, the
  // switch keeps its words and the button that cannot be pressed keeps its dash; a skill's own button gets its bonus
  const sheetJs = require("node:fs").readFileSync(require("node:path").join(__dirname, "..", "client", "sheet.js"), "utf8");
  const body = /function computed\(\) \{[\s\S]*?\n\}/.exec(sheetJs)[0];
  const buttons = [...draw({ ...hero, spells: "a scroll" }).matchAll(/<button type="button" class="[^"]*" data-roll="([^"]+)"( data-edge="adv")?( disabled)?[^>]*>([^<]*)<\/button>/g)]
    .map(m => ({ dataset: { roll: m[1], ...(m[2] ? { edge: "adv" } : {}) }, disabled: !!m[3], textContent: m[4] }));
  const run = new Function("cur", "document", "StandardSheet", "sg", "bonus", "prof", body + "; computed();");
  run(hero, { querySelectorAll: q => (/\[data-roll\]$/.test(q) ? buttons : []), querySelector: () => null }, Sheet, n => (n >= 0 ? "+" : "") + n, () => 7, () => 2);
  const shown = roll => buttons.filter(b => b.dataset.roll === roll).map(b => b.textContent);
  assert.deepEqual(shown("skill:Stealth"), ["+7", "Two dice: Cloak of the Quiet Wood"]);
  assert.deepEqual(shown("spell"), ["—"]);
  assert.deepEqual(shown("skill:Arcana"), ["+7"]);
  assert.match(sheetJs, /t\.dataset\.edge === "adv"\) \{ const r = sheetRoll\(s, t\.dataset\.roll, "adv"\)/, "the switch rolls that skill with two dice");
  // the Spells page of a hero with no spellcasting ability: nothing to roll
  const plain = draw({ ...hero, spells: "a scroll she cannot read yet" }), caster = draw({ ...hero, spellAbil: "int", spells: "Fire Bolt" });
  assert.match(plain, /data-roll="spell" disabled title="No spellcasting ability is chosen on this sheet\.">—<\/button><small>Spell Attack Bonus/);
  assert.match(caster, /<button type="button" class="r big" data-roll="spell">/);
});

// ----- words a child reads -----
test("plain words: the third failed death save, a fear that does not take hold, a bigger slot than the spell needs", async t => {
  assert.equal(HeroOptions.fallenLine("Hero A", true), "Hero A is knocked out. A friend next to them can help them up, and they wake up when the fight is over.");
  assert.equal(HeroOptions.fallenLine("Hero A", false), "Hero A has fallen.");
  assert.equal(HeroOptions.slotWords(1, 1, 2), "2 left");
  assert.equal(HeroOptions.slotWords(1, 2, 1), "Uses a level 2 slot (1 left)");
  assert.equal(HeroOptions.slotWords(0, 0), "As often as you like");
  // the powers engine's own words after a save
  const engine = require("../engine/play-powers.js").create({ state: () => ({ init: {}, boons: {} }), derived: () => null, hurt: () => "" });
  const hero = { id: "hero-00a", name: "Hero A", abil: {} };
  assert.equal(engine.suffer(hero, null, { abil: "wis", dc: 13, cond: "frightened" }, { made: true }, 0), "Hero A is not afraid.");
  assert.equal(engine.suffer(hero, null, { abil: "con", dc: 13, cond: "poisoned" }, { made: true }, 0), "Hero A shakes it off.");
  assert.equal(engine.suffer(hero, null, { abil: "dex", dc: 13, half: true }, { made: true }, 9), "Hero A gets out of the way and takes 4 damage.");
  // a spell whose own slots are used up says which bigger slot it will spend
  const f = await table(t, { ...BASE, cls: "Wizard", abil: { int: 16 }, spellAbil: "int", spells: "Burning Hands, Mage Armor. Spell slots: one level 1, two level 2." });
  const m = await f.monster();
  await f.fight();
  assert.equal(find(await f.card(m.id), "Cast Burning Hands").sub, "1 left");
  await f.do("hand:burning-hands", m.id); await f.nextTurn();
  assert.equal(find(await f.card(m.id), "Cast Burning Hands").sub, "Uses a level 2 slot (2 left)");
  assert.equal(find(await f.card(), "Cast Mage Armor").sub, "Uses a level 2 slot (2 left)");
});

// ----- a cantrip with nothing to do in a fight -----
test("a cantrip made for show still has a button outside a fight, and says its one sentence", async t => {
  const f = await table(t, { ...BASE, cls: "Cleric", abil: { wis: 16 }, spellAbil: "wis", spells: "Cantrips: Thaumaturgy, Minor Illusion, Prestidigitation, Mending. Spell slots: two level 1." });
  let card = await f.card();
  for (const name of ["Thaumaturgy", "Minor Illusion", "Prestidigitation", "Mending"]) assert.ok(find(card, "Cast " + name), name + ": " + labels(card).join(" | "));
  assert.equal(find(card, "Cast Thaumaturgy").sub, "As often as you like");
  assert.equal((await f.do("hand:thaumaturgy")).message, "Hero A casts Thaumaturgy. Hero A's voice booms like thunder!");
  assert.equal((await f.do("hand:minor-illusion")).message, "Hero A casts Minor Illusion. A pretend noise! The monsters look the wrong way.");
  assert.ok(!f.watcher.state().init[HALL], "no fight was started by it");
  // a hero whose spells the game chose (as after a level gained): the same button
  await f.dm({ type: "sheet", owner: "Player One", sheet: sheet("hero-00a", "Hero A", { ...BASE, level: 4, cls: "Warlock", classes: [{ classId: "warlock", level: 4 }], abil: { cha: 16 }, casting: { auto: true } }) });
  await f.sync2();
  card = await f.card();
  assert.ok(find(card, "Cast Minor Illusion"), labels(card).join(" | "));
  assert.equal((await f.do("spell:minor-illusion")).message, "Hero A casts Minor Illusion. A pretend noise! The monsters look the wrong way.");
  // in a fight it is a monster's business again: on the monster's card, not the hero's own
  const m = await f.monster();
  await f.fight();
  assert.ok(!find(await f.card(), "Cast Minor Illusion"));
  assert.ok(find(await f.card(m.id), "Cast Minor Illusion"));
});

// ----- who is never talked out of a fight -----
test("with the shipped Winter pack no relic guardian, nor the story's own foes, can be calmed or soothed; an ordinary monster can", async t => {
  const fs = require("node:fs"), os = require("node:os"), path = require("node:path"), { serve } = require("./darkness-kit");
  const pack = path.join(__dirname, "..", "..", "campaigns", "winter-wonderland");
  const things = JSON.parse(fs.readFileSync(path.join(pack, "content", "map-things.json"), "utf8"));
  const story = [...new Set([...things.guardians.flatMap(g => g.names), things.ending.boss, ...things.ending.steps.map(s => s.defeated).filter(Boolean)])];
  for (const name of ["Astravex, the Hope Eater", "Vaeloria, the Silent Song", "Ignarok, the Black Hearth", "Gildrath, the Hoarder", "Crysalith, the Heartless", "Fallen Star Sentinel", "The Mother of Winter", "The Forsaken Claus"]) assert.ok(story.includes(name), name + " is one of the story's foes");
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "vtt-talk-")), data = path.join(root, "data");
  fs.mkdirSync(data);
  const f = await serve(t, { root, data, content: pack, env: NO_DM });
  const dm = await f.screen("dm", "Test DM"), hub = dm.state().map;
  await f.dm({ type: "autoFight", on: false }); // no fight starts by itself: the cards are asked in peace
  await f.dm({ type: "sheet", owner: "Player One", sheet: sheet("hero-00a", "Hero A", { ...BASE, level: 11, cls: "Rogue", abil: { cha: 30, wis: 30 }, skills: { Persuasion: 2, "Animal Handling": 2, Deception: 2 } }) });
  await f.sync(dm);
  const hero = dm.state().tokens.find(k => k.sheetId === "hero-00a");
  const one = await f.screen("player", "Player One", "hero-00a");
  const send = async a => {
    const r = await fetchTimed(f.base + "/api/action", { method: "POST", headers: await actionHeaders(f.base, "player", "Player One"), body: JSON.stringify({ who: "Player One", role: "player", connection: one.id, ...a }) });
    const out = r.status === 200 ? await r.json() : {}; await f.sync(dm, one); return out;
  };
  const put = async (name, kind = "monster") => {
    for (const k of dm.state().tokens.filter(k => k.kind === "monster" || k.kind === "villain")) await f.dm({ type: "remove", id: k.id });
    await f.dm({ type: "add", map: hub, url: "", name, kind, x: hero.x + 0.03, y: hero.y, hpMax: 60 }); await f.sync(dm, one);
    return dm.state().tokens.find(k => k.name === name);
  };
  for (const name of story) {
    const m = await put(name), card = (await send({ type: "fightCard", targetId: m.id })).card;
    for (const label of ["Try to calm it", "Soothe it like an animal"]) {
      const b = find(card, label);
      assert.ok(b ? /^It cannot be /.test(b.off) : label !== "Try to calm it", `${name}: ${label} = ${JSON.stringify(b)}`);
    }
    const said = (await send({ type: "fightDo", key: "trick:talk:Persuasion", targetId: m.id })).message;
    assert.match(said, /too set on the fight|no mind of its own/, name + ": " + said);
    const now = dm.state().tokens.find(k => k.id === m.id);
    assert.ok(now.hp > 0 && now.hp === (now.hpMax || now.hp), name + " is not hurt or sent away: " + now.hp);
    assert.ok(!(now.conds || []).includes("charmed"), name + " is not charmed");
  }
  // an ordinary creature of the pack, and nobody fighting: it goes at once and stands in nobody's way
  const m = await put("Snow Goblin");
  assert.equal(find((await send({ type: "fightCard", targetId: m.id })).card, "Try to calm it").off || "", "");
  assert.equal((await send({ type: "fightDo", key: "trick:talk:Persuasion", targetId: m.id })).message, "The Snow Goblin calms down and wanders off in peace.");
  assert.equal(dm.state().tokens.find(k => k.id === m.id).hp, 0);
  assert.ok(!((dm.state().calm || {})[hub] || []).includes(m.id), "not kept as a monster that waits");
});

test("with a DM playing, the three talk buttons ask the DM as before and change nothing by themselves", async t => {
  const f = await table(t, { ...BASE, cls: "Bard", abil: { cha: 30 }, skills: { Persuasion: 1 } });
  const m = await f.monster();
  await f.fight();
  const b = find(await f.card(m.id), "Try to calm it");
  assert.equal(b.sub, "Persuasion +13");
  assert.equal((await f.do("trick:talk:Persuasion", m.id)).message, "It works!");
  assert.ok(!(f.token("Grumble").conds || []).includes("charmed"));
});

// ----- reading a sheet's own lines -----
test("a line that speaks of slots still gives its spells, and only a plain count of a weapon or its ammunition is a count", () => {
  const HandSpells = require("../engine/hand-spells.js");
  const spells = require("../catalogs/srd-5.1/spells.json"), catalogs = { spells: Array.isArray(spells) ? spells : spells.spells || spells.items || Object.values(spells)[0] };
  const names = text => HandSpells.listed({ spells: text, attacks: [] }, catalogs).map(d => d.name).sort();
  assert.deepEqual(names("Level 1 (4 slots): Bless, Cure Wounds, Shield of Faith"), ["Bless", "Cure Wounds", "Shield of Faith"]);
  assert.deepEqual(names("Shield, Magic Missile (uses a 1st level slot), Fire Bolt, Misty Step"), ["Fire Bolt", "Magic Missile", "Misty Step", "Shield"]);
  assert.deepEqual(names("Spell slots: four level 1, two level 2.\nCantrips: Fire Bolt"), ["Fire Bolt"]);
  const count = (text, word) => HeroOptions.countIn(text, word);
  for (const [text, word, n] of [["Bolts x20", "bolt", 20], ["20 crossbow bolts", "bolt", 20], ["Javelins (4)", "javelin", 4], ["javelins: 4", "javelin", 4], ["Quiver with 20 arrows", "arrow", 20], ["3 silvered daggers", "dagger", 3], ["Arrows ×12", "arrow", 12]])
    assert.equal(count(text, word), n, text);
  for (const [text, word] of [["1 quiver of arrows", "arrow"], ["2 quivers of arrows", "arrow"], ["Dagger (20/60)", "dagger"], ["10 gp dagger", "dagger"], ["+1 dagger", "dagger"], ["1 case of bolts", "bolt"], ["Dagger, 2 lb", "dagger"], ["Pouch of 3 gp, dagger", "dagger"], ["Longbow and arrows", "arrow"]])
    assert.equal(count(text, word), null, text + " is not a count");
});

// ----- hit dice from whatever the box holds -----
test("the hit dice box may hold counts, a bare die, a bare number or nothing: each class's own die by its level", () => {
  const pool = (cls, level, hitDice) => require("../engine/play-powers.js").create({}).hitDicePool({ cls, level, hitDice }, null).join(",");
  assert.equal(pool("Barbarian", 3, ""), "12,12,12");
  assert.equal(pool("Barbarian", 3, "d12"), "12,12,12");
  assert.equal(pool("Barbarian", 3, "6"), "12,12,12", "a bare number is no die");
  assert.equal(pool("Fighter 2 / Wizard 3", 5, undefined), "10,10,6,6,6");
  assert.equal(pool("Fighter 2 / Wizard 3", 5, "d10, d6"), "10,10,6,6,6");
  assert.equal(pool("Fighter 2 / Wizard 3", 5, "2d10 + 3d6"), "10,10,6,6,6");
  assert.equal(pool("Rogue", 4, "4d8"), "8,8,8,8");
  assert.equal(pool("Tinker", 2, ""), "8,8", "an unknown class: d8");
});

// ----- a hand-filled hero of two classes that casts -----
test("two classes: the casting class gives the ability, levels come from the numbers in the class line, and the slots follow the levels read", () => {
  const fs = require("node:fs"), path = require("node:path"), Build = require("../engine/build-sheet.js"), HandSpells = require("../engine/hand-spells.js"), Play = require("../engine/encounter-play.js");
  const dir = path.join(__dirname, "../catalogs/srd-5.1"), srd = Object.fromEntries(fs.readdirSync(dir).filter(f => f.endsWith(".json")).map(f => [f.slice(0, -5), JSON.parse(fs.readFileSync(path.join(dir, f), "utf8"))]));
  const catalogs = Build.catalogsFor(srd, []), abil = { int: 16, wis: 8, cha: 12 };
  assert.equal(HandSpells.castMod({ cls: "Fighter 2 / Wizard 3", level: 5, abil }), 3, "the wizard's Intelligence, not the first word's");
  assert.equal(HandSpells.castMod({ cls: "Fighter 2 / Wizard 3", level: 5, abil, spellAbil: "cha" }), 1, "the ability the sheet chose comes first");
  assert.equal(HandSpells.castMod({ cls: "Rogue 3 / Bard 2", level: 5, abil }), 1);
  const level = (cls, id) => Play.classLevel({ cls, level: 5 }, id);
  assert.deepEqual([level("Fighter 2 / Wizard 3", "fighter"), level("Fighter 2 / Wizard 3", "wizard")], [2, 3]);
  assert.deepEqual([level("Fighter / Wizard", "fighter"), level("Fighter / Wizard", "wizard")], [5, 1], "no numbers: the first class is the whole level, the next is level 1");
  assert.equal(level("Fighter (once a ranger)", "ranger"), 0, "words in brackets are a note");
  const slots = (cls, n) => HandSpells.slotsOf({ cls, level: n, abil, spells: "Fire Bolt" }, catalogs);
  assert.deepEqual(slots("Fighter 2 / Wizard 3", 5), { 1: 4, 2: 2 }, "a wizard of level 3, not a full caster of level 5");
  assert.deepEqual(slots("Cleric 3 / Wizard 2", 5), { 1: 4, 2: 3, 3: 2 }, "two full casters: their levels together");
  assert.deepEqual(slots("Paladin 4 / Sorcerer 3", 7), { 1: 4, 2: 3, 3: 2 }, "half of the paladin's levels count");
  assert.deepEqual(slots("Wizard", 5), { 1: 4, 2: 3, 3: 2 });
  assert.deepEqual(HandSpells.slotsOf({ cls: "Fighter 2 / Wizard 3", level: 5, abil, spells: "Spell slots: three level 1." }, catalogs), { 1: 3 }, "the sheet's own words win");
});

// ----- free text is read carefully -----
test("feats, traits, spells and subclasses are read only where a sheet really names them", () => {
  const HeroCues = require("../client/hero-cues.js"), HandSpells = require("../engine/hand-spells.js");
  const fs = require("node:fs"), path = require("node:path"), Build = require("../engine/build-sheet.js");
  const dir = path.join(__dirname, "../catalogs/srd-5.1"), srd = Object.fromEntries(fs.readdirSync(dir).filter(f => f.endsWith(".json")).map(f => [f.slice(0, -5), JSON.parse(fs.readFileSync(path.join(dir, f), "utf8"))]));
  const catalogs = Build.catalogsFor(srd, []);
  // a feat of one word
  for (const text of ["Curious, Alert, Kind", "Quiet. Alert. Loyal.", "Stay Alert. Watch the door.", "She is always alert"]) assert.equal(HeroOptions.named({ features: text }, "Alert"), false, text);
  for (const text of ["Dual Wielder. Alert (+5 initiative, cannot be surprised).", "Sneak Attack 9d6, Dual Wielder, Alert", "Alert", "- Alert: +5 initiative", "Feats: Lucky, Alert", "Feats:\nLucky\nAlert", "Alert feat"]) assert.equal(HeroOptions.named({ features: text }, "Alert"), true, text);
  assert.equal(HeroOptions.named({ features: "", notes: "Alert", backstory: "Feats: Alert", traits: "Alert" }, "Alert"), false, "only the features boxes are read");
  assert.equal(HeroOptions.named({ features: "", features2: "Feats: Alert" }, "Alert"), true, "the second features box counts");
  assert.equal(HeroCues.initMod({ abil: { dex: 14 }, level: 3, features: "", notes: "Curious, Alert, Kind" }), 2);
  assert.equal(HeroCues.initMod({ abil: { dex: 14 }, level: 3, features: "Sneak Attack 2d6, Dual Wielder, Alert" }), 7);
  assert.ok(!HeroOptions.feats({ features: "Lucky, Mobile and Brave little thing" }, null).has("lucky"));
  assert.ok(HeroOptions.feats({ features: "Feats: Lucky, Mobile" }, null).has("mobile"));
  // a people's traits come from the species line alone
  for (const race of ["Forest Gnome", "Gnome"]) assert.deepEqual(HeroOptions.traits({ race }), ["gnome-cunning"], race);
  for (const race of ["Half-Elf", "Elf", "Elven", "Wood Elf"]) assert.deepEqual(HeroOptions.traits({ race }), ["fey-ancestry"], race);
  assert.deepEqual(HeroOptions.traits({ race: "Dwarven" }), ["dwarven-resilience"]);
  for (const race of ["Human, elf friend", "Human raised by a dwarf", "Human"]) assert.deepEqual(HeroOptions.traits({ race }), [], race);
  assert.deepEqual(HeroOptions.traits({ race: "Human", notes: "Gnome Cunning", backstory: "Brave" }), []);
  // spells: whole names at the marks of a list, in the spells text
  const names = (spells, attacks = []) => HandSpells.listed({ spells, attacks }, catalogs).map(d => d.name).sort();
  assert.deepEqual(names("Heal the sick"), []);
  assert.deepEqual(names("Wish I could Fly"), []);
  assert.deepEqual(names("Fire bolt and shield"), ["Fire Bolt", "Shield"]);
  assert.deepEqual(names("Cantrips: Light, Mending\n1st: Bless (three friends add 1d4), Cure Wounds - heals 1d8+3"), ["Bless", "Cure Wounds", "Light", "Mending"]);
  assert.deepEqual(names("", [{ name: "Shield", hit: 4, dmg: "1d4+2 bludgeoning" }, { name: "Fire Bolt", hit: 5, dmg: "1d10 fire" }]), ["Fire Bolt"], "a row named Shield is a shield unless the spells text names the spell");
  assert.deepEqual(names("Shield", [{ name: "Shield", hit: 4, dmg: "1d4+2" }]), ["Shield"]);
  assert.deepEqual(names("", [{ name: "Shield (spell)", hit: 0, dmg: "1d4" }]), ["Shield"]);
  assert.equal(HandSpells.helpers({ spells: "Heal the sick, help the poor", attacks: [] }, catalogs).length, 0);
  assert.deepEqual(HandSpells.helpers({ spells: "Cure Wounds, Mass Cure Wounds", attacks: [] }, catalogs).map(d => d.name).sort(), ["Cure Wounds", "Mass Cure Wounds"]);
  // a subclass word beside its class, not in a note
  const life = cls => HandSpells.healDice({ cls, level: 5, abil: { wis: 16 }, attacks: [] }, catalogs.spells.find(s => s.id === "cure-wounds"), 1);
  assert.equal(life("Cleric (Wild life lover)"), "1d8+3");
  for (const cls of ["Life Cleric 5", "Cleric (Life Domain)", "Cleric 5 (Life)"]) assert.equal(life(cls), "1d8+6", cls);
  assert.equal(HeroOptions.subclassWord({ cls: "Druid (loves the moon and stars)" }, "moon", ["druid", "circle"]), false);
  assert.equal(HeroOptions.subclassWord({ cls: "Druid (Circle of the Moon)" }, "moon", ["druid", "circle"]), true);
  assert.equal(HeroOptions.subclassWord({ cls: "Moon Druid 4" }, "moon", ["druid", "circle"]), true);
});

test("a conjured weapon named only in the spells text: its casting says plainly how to strike with it later", async t => {
  const f = await table(t, { ...BASE, cls: "Cleric", abil: { wis: 16 }, spellAbil: "wis", spells: "Spiritual Weapon, Bless. Spell slots: two level 2." });
  assert.equal((await f.do("hand:spiritual-weapon")).message, "Hero A casts Spiritual Weapon. To strike with it, add an attack row named Spiritual Weapon to the sheet.");
  assert.doesNotMatch((await f.do("hand:bless")).message, /attack row/);
});
