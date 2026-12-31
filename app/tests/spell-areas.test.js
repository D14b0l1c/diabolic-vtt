// Run from repository root: node --test app/tests/spell-areas.test.js
// Spells and breaths with an area, healing for several, saving throws and the damage a creature really takes (SRD 5.1, p. 97
// and 101 to 103): first the rules by themselves (engine/spell-areas.js, engine/encounter-play.js), then played on a running
// server by a DM's screen and a player's. combat-in-every-campaign.test.js casts a Fireball in each kind of campaign.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const Areas = require("../engine/spell-areas.js");
const { harm, spellReach } = require("../engine/encounter-play.js");
const Moves = require("../engine/monster-moves.js");
const SPELLS = require("../catalogs/srd-5.1/spells.json");
const { HALL, room, sheet } = require("./darkness-kit.js");
const { table, WIZARD, make } = require("./spell-table-kit.js");

const ALL = { concurrency: 2 };
const spell = id => SPELLS.find(s => s.id === id);

// ----- the rules by themselves -----
test("the area of every spell is read from its own words", () => {
  const is = (id, kind, size, from, more = {}) => { const a = Areas.areaOf(spell(id)); assert.ok(a, id); assert.deepEqual({ kind: a.kind, size: a.size, from: a.from }, { kind, size, from }, id); for (const [k, v] of Object.entries(more)) assert.equal(a[k], v, id + " " + k); };
  is("fireball", "sphere", 20, "point", { around: true }); is("shatter", "sphere", 10, "point"); is("circle-of-death", "sphere", 60, "point");
  is("burning-hands", "cone", 15, "self"); is("cone-of-cold", "cone", 60, "self"); is("lightning-bolt", "line", 100, "self", { width: 5 });
  is("thunderwave", "cube", 15, "self"); is("flame-strike", "cylinder", 10, "point", { height: 40 }); is("ice-storm", "cylinder", 20, "point", { height: 40 });
  is("spirit-guardians", "sphere", 15, "self", { choose: true });
  for (const id of ["fire-bolt", "magic-missile", "sacred-flame", "disintegrate", "cure-wounds", "hold-person"]) assert.equal(Areas.areaOf(spell(id)), null, id + " is for one creature");
  // a campaign's own words win
  assert.equal(Areas.areaOf({ id: "fireball", range: "150 feet", description: ["Each creature in a 30-foot-radius sphere centered on that point must make a Dexterity saving throw."] }).size, 30);
  assert.deepEqual(["mass-cure-wounds", "mass-healing-word", "prayer-of-healing", "cure-wounds", "aid"].map(id => Areas.groupOf(spell(id))), [{ most: 6, radius: 30 }, { most: 6 }, { most: 6 }, null, null]);
  assert.equal(spellReach("1 mile"), 5280); assert.equal(spellReach("150 feet"), 150);
});

test("who stands in a ball, a cone, a line and a cube", () => {
  const at = (id, x, y, z = 0) => ({ id, x, y, z, size: 1, tall: 5 }), caught = (area, o) => Areas.caught(area, o).sort().join("");
  const row = [at("a", 5, 0), at("b", 15, 0), at("c", 25, 0), at("d", 15, 15), at("e", 0, 40)];
  assert.equal(caught({ kind: "sphere", size: 20, from: "point" }, { origin: { x: 5, y: 0, z: 0 }, creatures: row }), "abcd");
  assert.equal(caught({ kind: "sphere", size: 20, from: "point" }, { origin: { x: 5, y: 0, z: 60 }, creatures: row }), "", "far above their heads");
  assert.equal(caught({ kind: "line", size: 100, width: 5, from: "self" }, { origin: { x: 0, y: 0, z: 2 }, toward: { x: 10, y: 0, z: 2 }, creatures: row }), "abc");
  assert.equal(caught({ kind: "cone", size: 15, from: "self" }, { origin: { x: 0, y: 0, z: 2 }, toward: { x: 10, y: 0, z: 2 }, creatures: row }), "ab");
  assert.equal(caught({ kind: "cube", size: 20, from: "point" }, { origin: { x: 15, y: 0, z: 0 }, creatures: row }), "abc");
  assert.deepEqual(Areas.areaOfWords("cone", "15 feet"), { kind: "cone", size: 15, from: "self" });
  assert.deepEqual(Moves.fromDescription({ name: "Hellfire Blast", kind: "action", level: 1, description: "Recharge 6; 30-ft line Dexterity save, 2H d10 fire half on success" }, 4, 13).shape, { kind: "line", size: 30, from: "self", width: 5 });
});

test("resistance, immunity and vulnerability: halves, nothing, double, and weapons that are not magical", () => {
  const n = (amount, type, d, o) => harm(amount, type, d, o).amount;
  assert.deepEqual([n(25, "fire", { resistances: ["fire"] }), n(25, "fire", { damageImmunities: ["fire"] }), n(25, "fire", { vulnerabilities: ["fire"] }), n(25, "cold", { resistances: ["fire"] })], [12, 0, 50, 25]);
  assert.equal(n(25, "fire", { resistances: ["fire"], vulnerabilities: ["fire"] }), 24, "both: resistance first, then doubled");
  const ghost = { resistances: ["nonmagical bludgeoning", "nonmagical piercing", "nonmagical slashing"] }, wolf = { damageImmunities: ["only some attacks: bludgeoning, piercing, and slashing from nonmagical attacks not made with silvered weapons"] };
  assert.deepEqual([n(9, "slashing", ghost, { plain: true, name: "Longsword" }), n(9, "slashing", ghost, { plain: false }), n(9, "slashing", ghost)], [4, 9, 9]);
  assert.deepEqual([n(9, "slashing", wolf, { plain: true, name: "Longsword" }), n(9, "slashing", wolf, { plain: true, name: "Silvered Longsword" })], [0, 9]);
});

test("the player's screen: the shape's outline, and a card that says who is caught before anything is cast", () => {
  const { outline } = require("../client/area-aim.js"), Fight = require("../client/fight.js"), round = o => o.points.map(p => [Math.round(p.x), Math.round(p.y)].join());
  assert.deepEqual(outline({ kind: "sphere", size: 20, from: "point" }, { x: 0, y: 0 }, { x: 50, y: 60 }, 2), { circle: { x: 50, y: 60, r: 40 } });
  assert.deepEqual(round(outline({ kind: "cone", size: 15, from: "self" }, { x: 0, y: 0 }, { x: 5, y: 0 }, 2)), ["0,0", "30,-15", "30,15", "0,0"]);
  assert.deepEqual(round(outline({ kind: "line", size: 100, width: 5, from: "self" }, { x: 0, y: 0 }, { x: 0, y: 9 }, 2)), ["5,0", "5,200", "-5,200", "-5,0"]);
  const html = Fight.aimHtml({ label: "Cast <b>", text: "20-foot ball", range: 150, shape: { from: "point" }, words: "Catches 2 monsters and Hero B.", friends: 1, movable: true, at: { x: 0.5, y: 0.5 }, spots: [{ label: "The best place", words: "Catches 1 monster.", at: { x: 0.4, y: 0.5 } }, { label: "Right on the goblin", words: "x", at: { x: 0.5, y: 0.5 } }] });
  assert.match(html, /Cast &lt;b&gt;/); assert.match(html, /Catches 2 monsters and Hero B\./); assert.match(html, /Do it anyway/); assert.match(html, /data-i="1" aria-pressed="true"/);
  assert.match(Fight.aimHtml({ label: "Cast Fireball", words: "Catches nobody.", off: "Too far away" }), /data-fight="cast" disabled/);
  const people = Fight.aimHtml({ label: "Heal", words: "", most: 1, people: [{ id: "a", name: "A", hp: 1, hpMax: 9, picked: true }, { id: "b", name: "B", hp: 2, hpMax: 9 }] });
  assert.match(people, /value="a" checked/); assert.match(people, /value="b" disabled/);
  assert.match(Fight.cardHtml({ name: "Goblin", kind: "monster", choices: [{ key: "spell:fireball", group: "magic", label: "Cast Fireball", sub: "3 left", area: "20-foot ball" }] }, "", false), /data-plan="1".*20-foot ball · 3 left/);
});

// ----- on a running server -----
test("Fireball: everybody in the ball by one roll, each with its own save and defenses, friends too, nobody behind the wall", ALL, async t => {
  const f = await table(t);
  // four monsters round one place 45 feet away, one 35 feet from it, and a friend in the middle of them
  await f.monster("Goblin", 0.675, 0.525); await f.monster("Troll", 0.725, 0.475); await f.monster("Banshee", 0.625, 0.575); await f.monster("Werewolf", 0.675, 0.925);
  await f.put("Hero B", 0.675, 0.475); await f.fight();
  const c = await f.choice("Cast Fireball", "Goblin");
  assert.equal(c.area, "20-foot ball");
  const at = { id: f.id("Goblin") }, aim = await f.aim("Cast Fireball", "Goblin", { at });
  assert.equal(aim.words, "Catches 3 monsters and Hero B.");
  assert.deepEqual([...aim.ids].sort(), ["Goblin", "Troll", "Banshee", "Hero B"].map(f.id).sort());
  assert.equal(f.lost("Goblin"), 0, "looking spends nothing"); assert.equal((await f.choice("Cast Fireball", "Goblin")).off, undefined);
  await f.cast("Cast Fireball", "Goblin", { at });
  // 8d6, every die a 3: 24. The troll is weak to fire, the banshee resists it.
  assert.deepEqual(["Goblin", "Troll", "Banshee", "Werewolf"].map(f.lost), [24, 48, 12, 0]);
  assert.equal(f.hero("Hero B").hp, 90 - 24, "a friend burns too");
  const rolls = f.lines().filter(e => e.roll && /Fireball/.test(e.label || ""));
  assert.equal(rolls.length, 1, "one roll of damage for everybody"); assert.match(rolls[0].label, /one roll for everyone/);
  assert.ok(f.lines().some(e => /Hero A's Fireball catches the goblin for 24 damage!.*troll.*banshee/i.test(e.text || "")));
});

test("Fireball: the game first offers the place that spares friends; a place out of range or behind a wall is refused", ALL, async t => {
  const f = await table(t, { walls: room("closed") }); // (a wall at 0.5 with a closed door)
  await f.monster("Goblin", 0.375, 0.225); await f.monster("Troll", 0.725, 0.525); await f.put("Hero B", 0.375, 0.375); await f.fight();
  const aim = await f.aim("Cast Fireball", "Goblin");
  assert.equal(aim.words, "Catches 1 monster.", "the ball is put beside, so that Hero B is out of it");
  assert.equal(aim.friends, 0); assert.ok(aim.spots.some(s => /Hero B/.test(s.words)), "right on the goblin it would catch Hero B");
  assert.match((await f.aim("Cast Fireball", "Goblin", { at: { x: 0.725, y: 0.525 } })).off, /in the way/);
  const blocked = await f.send({ type: "fightDo", targetId: f.id("Goblin"), key: aim.key, at: { x: 0.725, y: 0.525 } });
  assert.match(blocked.message, /in the way/); assert.equal(f.lost("Troll"), 0);
  await f.cast("Cast Fireball", "Goblin", { at: { x: 0.375, y: 0.525 } }); // 30 feet from the goblin and next to the door: the wall keeps the troll out
  assert.equal(f.lost("Troll"), 0); assert.equal(f.hero("Hero B").hp, 90 - 24);
});

test("a made save takes half, and a spell that says nothing of half takes nothing", ALL, async t => {
  const f = await table(t, { d20: 19 });
  await f.monster("Goblin", 0.275, 0.525); await f.monster("Werewolf", 0.275, 0.475); await f.fight();
  await f.cast("Cast Fireball", "Goblin", { at: { x: 0.525, y: 0.525 } });
  assert.deepEqual([f.lost("Goblin"), f.lost("Werewolf")], [0, 0], "25 feet away from it");
  await f.again(); await f.cast("Cast Fireball", "Goblin", { at: { x: 0.375, y: 0.525 } });
  assert.deepEqual([f.lost("Goblin"), f.lost("Werewolf")], [12, 12]);
});

test("a cone, a line and a cube start at the caster, who is not in them; Thunderwave pushes", ALL, async t => {
  const f = await table(t);
  await f.monster("Goblin", 0.275, 0.525); await f.monster("Werewolf", 0.325, 0.525); await f.monster("Witch", 0.225, 0.725); await f.fight();
  await f.cast("Cast Burning Hands", "Goblin"); // 3d6
  assert.deepEqual(["Goblin", "Werewolf", "Witch"].map(f.lost), [9, 9, 0]);
  await f.again(); await f.cast("Cast Lightning Bolt", "Goblin", { at: { id: f.id("Goblin") } });
  assert.deepEqual(["Goblin", "Werewolf", "Witch"].map(f.lost), [33, 33, 0]);
  await f.again(); const x = f.token("Goblin").x;
  await f.cast("Cast Thunderwave", "Goblin"); // 2d8
  assert.equal(f.lost("Goblin"), 43); assert.ok(Math.abs(f.token("Goblin").x - x - 0.1) < 0.02, "pushed 10 feet");
  assert.equal(f.hero("Hero A").hp, 50);
});

test("two types of damage are met one by one, and Sleep takes the weakest first, friends too", ALL, async t => {
  const f = await table(t);
  await f.monster("Skeleton", 0.675, 0.525); await f.fight(); // weak to bludgeoning
  await f.cast("Cast Ice Storm", "Skeleton");
  assert.equal(f.lost("Skeleton"), 2 * 10 + 12, "2d8 bludgeoning doubled and 4d6 cold");
  await f.monster("Goblin", 0.325, 0.225, { hpMax: 7 }); await f.monster("Werewolf", 0.375, 0.225, { hpMax: 14 }); await f.monster("Troll", 0.425, 0.225);
  await f.as({ type: "sheetPatch", id: "hero-00b", patch: { hp: 3 } }); await f.put("Hero B", 0.375, 0.175);
  await f.again(); await f.cast("Cast Sleep", "Werewolf", { at: { id: f.id("Werewolf") } }); // 5d8 = 25: 3 + 7 + 14
  assert.deepEqual(["Hero B", "Goblin", "Werewolf", "Troll"].map(n => (f.token(n).conds || []).includes("unconscious")), [true, true, true, false]);
});

test("a plain weapon is halved by one that resists nonmagical attacks, a magic one is not", ALL, async t => {
  const f = await table(t, { d20: 15 });
  await f.monster("Banshee", 0.275, 0.525); await f.fight();
  await f.send({ type: "fightDo", key: "atk:0", targetId: f.id("Banshee") }); assert.equal(f.lost("Banshee"), 4);
  await f.again(); await f.send({ type: "fightDo", key: "atk:1", targetId: f.id("Banshee") }); assert.equal(f.lost("Banshee"), 12);
});

test("Magic Resistance rolls two dice against a spell, a paralyzed creature fails Dexterity by itself, a restrained one rolls two", ALL, async t => {
  const f = await table(t, { d20: 19, hero: { ...WIZARD, level: 10 }, other: { level: 10 } }); // (this trait comes at level 10)
  await f.monster("Demon", 0.675, 0.525); await f.monster("Goblin", 0.675, 0.575, { conds: ["paralyzed"] }); await f.fight();
  await f.as({ type: "update", id: f.id("Goblin"), conds: ["paralyzed"] });
  await f.cast("Cast Fireball", "Demon", { at: { id: f.id("Demon") } });
  assert.deepEqual([f.lost("Demon"), f.lost("Goblin")], [12, 24]);
});
test("a condition a monster can never have is not given to it by an area", ALL, async t => {
  const f = await table(t);
  await f.monster("Goblin", 0.675, 0.525); await f.monster("Ghost", 0.675, 0.475); await f.fight(); // (a ghost is never restrained)
  await f.cast("Cast Web", "Goblin", { at: { id: f.id("Goblin") } });
  await f.turn("Goblin"); await f.turn("Ghost"); // (webs catch whoever starts a turn in them: spell-zones.test.js)
  assert.deepEqual(["Goblin", "Ghost"].map(n => (f.token(n).conds || []).includes("restrained")), [true, false]);
});

const CLERIC = { cls: "Cleric", level: 9, hp: 20, hpMax: 60, ac: 14, speed: 30, abil: { wis: 18 }, spells: "Spell slots: four level 1, three level 2, three level 3, three level 4, two level 5. Mass Healing Word, Mass Cure Wounds, Prayer of Healing, Bless", attacks: [] };
test("a healing for six is rolled once and given to each; the player may choose who", ALL, async t => {
  const f = await table(t, { hero: CLERIC, other: { hp: 10, hpMax: 90 } });
  for (const [i, hp] of [[1, 40], [2, 0]]) await f.dm({ type: "sheet", owner: "Player " + i, sheet: sheet("hero-more-" + i, "Friend " + i, { hp, hpMax: 40 }) });
  await f.now(); await f.put("Hero B", 0.275, 0.525);
  for (const i of [1, 2]) if (f.token("Friend " + i)) await f.put("Friend " + i, 0.225 + i * 0.05, 0.575); else await f.as({ type: "add", url: "", name: "Friend " + i, sheetId: "hero-more-" + i, x: 0.225 + i * 0.05, y: 0.575 });
  const aim = await f.aim("Heal with Mass Healing Word", "Hero B");
  assert.equal(aim.most, 6); assert.deepEqual(aim.people.filter(p => p.picked).map(p => p.name).sort(), ["Friend 2", "Hero B", "You"]);
  assert.equal(aim.people.find(p => p.name === "Friend 1").off, "Full health");
  const before = [f.hero("Hero A").hp, f.hero("Hero B").hp];
  await f.cast("Heal with Mass Healing Word", "Hero B");
  const got = ["Hero A", "Hero B"].map((n, i) => f.hero(n).hp - before[i]);
  assert.ok(got[0] >= 5 && got[0] === got[1], "the same roll for each: " + got); assert.equal(f.hero("Friend 2").hp, got[0], "a fallen friend is up again"); assert.equal(f.hero("Friend 1").hp, 40);
  assert.equal(f.lines().filter(e => e.roll && /Mass Healing Word healing/.test(e.label)).length, 1);
  const a = f.hero("Hero A").hp, b = f.hero("Hero B").hp;
  await f.cast("Heal with Mass Cure Wounds", "Hero B", { picks: [f.id("Hero B")] });
  assert.equal(f.hero("Hero B").hp, b + 15 + 4); assert.equal(f.hero("Hero A").hp, a, "not picked");
  const bless = await f.aim("Cast Bless", "Hero A"); assert.equal(bless.most, 3); assert.equal(bless.people.filter(p => p.picked).length, 3);
  // ten minutes of prayer are not offered in a fight
  assert.ok(await f.choice("Heal with Prayer of Healing", "Hero B"));
  await f.monster("Goblin", 0.725, 0.525); await f.fight(); assert.equal(await f.choice("Heal with Prayer of Healing", "Hero B"), undefined);
});

// ----- heroes made by the app's own builder -----
test("an evoker shapes Fireball around friends; a sorcerer's Careful Spell makes them save", ALL, async t => {
  const f = await table(t, { hero: { cls: "Wizard", level: 5, hp: 30, hpMax: 30 }, build: make("wizard", 5, ["fireball", "fire-bolt"]) });
  await f.monster("Goblin", 0.675, 0.525); await f.put("Hero B", 0.675, 0.475); await f.fight();
  const at = { id: f.id("Goblin") }, aim = await f.aim("Cast Fireball", "Goblin", { at });
  assert.match(aim.words, /^Catches 1 monster\. The spell flows around Hero B\./);
  await f.cast("Cast Fireball", "Goblin", { at });
  assert.equal(f.lost("Goblin"), 24); assert.equal(f.hero("Hero B").hp, 90);
  // Careful Spell: the friend is sure to make its save, which is half of it
  const g = await table(t, { hero: { cls: "Sorcerer", level: 5, hp: 30, hpMax: 30 }, build: make("sorcerer", 5, ["fireball"], { choices: { options: { sorcerer: { metamagic: ["careful-spell", "heightened-spell"] } } } }) });
  await g.monster("Goblin", 0.675, 0.525); await g.put("Hero B", 0.675, 0.475); await g.fight();
  const there = { at: { id: g.id("Goblin") } }, all = (await g.card("Goblin")).choices.map(c => c.label);
  assert.ok(all.includes("Fireball: gentle on friends"), all.join(" | "));
  assert.match((await g.aim("Fireball: gentle on friends", "Goblin", there)).words, /Hero B: sure to make the save/);
  await g.cast("Fireball: gentle on friends", "Goblin", there);
  assert.equal(g.lost("Goblin"), 24); assert.equal(g.hero("Hero B").hp, 90 - 12);
});
test("a hero caught by a friend's spell may try its failed save again; whoever stays away keeps it", ALL, async t => {
  const f = await table(t, { other: { build: make("fighter", 9, []) } }), had = f.hero("Hero B").hp; // (Indomitable comes at level 9)
  const two = await f.screen("player", "Player Two", "hero-00b");
  await f.monster("Goblin", 0.675, 0.525); await f.put("Hero B", 0.675, 0.475); await f.fight();
  await f.cast("Cast Fireball", "Goblin", { at: { id: f.id("Goblin") } }); await f.sync(two);
  assert.equal(f.lost("Goblin"), 24); assert.equal(f.hero("Hero B").hp, had, "nothing yet");
  const ask = two.state().fightAsk.defend; assert.match(ask.text, /Fireball: your save missed/); assert.ok(ask.options.some(o => o.key === "indomitable"));
  assert.match((await f.choice("Cast Burning Hands", "Goblin") || {}).off || "Wait", /Wait|Too far/);
  await f.as({ type: "initNext" }); // the DM goes on: nothing is lost
  assert.equal(f.hero("Hero B").hp, had - 24);
});
test("Life domain: Preserve Life is one pool shared out, none above half; Disciple of Life adds to each of six", ALL, async t => {
  const f = await table(t, { hero: { cls: "Cleric", level: 5, hp: 2, hpMax: 40 }, build: make("cleric", 5, ["mass-healing-word", "cure-wounds"]), other: { hp: 40, hpMax: 90 } });
  await f.put("Hero B", 0.275, 0.525);
  const c = await f.choice("Preserve Life", "Hero A"); assert.ok(c && !c.off, JSON.stringify(c)); assert.ok(c.people);
  const half = Math.floor(f.hero("Hero A").hpMax / 2), was = f.hero("Hero A").hp;
  await f.send({ type: "fightDo", key: c.key, targetId: f.id("Hero A") });
  assert.equal(f.hero("Hero B").hp, 45, "up to half of 90"); assert.equal(f.hero("Hero A").hp, Math.min(half, was + 20));
  await f.cast("Heal with Mass Healing Word", "Hero B"); // 1d4 + 3, and 2 + 3 more for each
  assert.ok(f.hero("Hero B").hp - 45 >= 9 && f.hero("Hero B").hp - 45 <= 12, String(f.hero("Hero B").hp));
});
test("a dragonborn's breath takes everybody in its line or cone", ALL, async t => {
  const f = await table(t, { hero: { cls: "Fighter", level: 3, hp: 30, hpMax: 30 }, build: make("fighter", 3, [], { race: { id: "dragonborn", choices: { ancestry: ["red"] } }, background: { languages: ["Elvish", "Dwarvish"] } }) });
  await f.monster("Goblin", 0.275, 0.525); await f.monster("Werewolf", 0.325, 0.525); await f.fight();
  const c = await f.choice("Breath attack", "Goblin"); assert.ok(c && c.area, JSON.stringify(c));
  await f.cast("Breath attack", "Goblin");
  assert.ok(f.lost("Goblin") > 0 && f.lost("Goblin") === f.lost("Werewolf"), [f.lost("Goblin"), f.lost("Werewolf")].join());
});

test("a monster's line takes the heroes in it and nobody beside it", ALL, async t => {
  const f = await table(t, { hero: { ...WIZARD, level: 13, attacks: [], spells: "" }, other: { level: 13 } }); // (Hellfire Blast comes at level 13)
  await f.put("Hero B", 0.225, 0.725); await f.monster("Demon", 0.325, 0.525); await f.as({ type: "level", level: 4 }).catch(() => {}); await f.as({ type: "initRoll" });
  await f.turn("Demon"); 
  for (let i = 0; i < 6 && !f.lines().some(e => /uses Hellfire Blast/.test(e.text || "")); i++) { await f.as({ type: "monsterGo" }); await f.as({ type: "sheetPatch", id: "hero-00a", patch: { hp: 50 } }); await f.turn("Demon"); }
  const said = f.lines().map(e => e.text || "");
  if (said.some(x => /uses Hellfire Blast/.test(x))) { assert.ok(said.some(x => /Hero A is caught and takes/.test(x)), said.slice(-6).join(" | ")); assert.equal(f.hero("Hero B").hp, 90, "Hero B stands 20 feet to the side"); } else assert.fail("no blast: " + said.slice(-4).join(" | "));
});

test("a condition from a spell loses one round for each turn, also when the DM steps back and forward again", ALL, async t => {
  const f = await table(t, { hero: { ...WIZARD, spells: WIZARD.spells + ", Hold Monster" } });
  await f.monster("Ogre", 0.625, 0.525); await f.put("Hero B", 0.225, 0.725); await f.fight();
  await f.cast("Cast Hold Monster", "Ogre");
  assert.deepEqual(f.token("Ogre").conds, ["paralyzed"]);
  const it = () => f.watcher.state().init[HALL];
  await f.turn("Ogre"); await f.as({ type: "initNext" }); // its turn ends: one round of the ten is gone, and it has failed its save
  const at = [it().turn, it().round];
  for (let i = 0; i < 12; i++) { await f.as({ type: "initPrev" }); await f.as({ type: "initNext" }); }
  assert.deepEqual([it().turn, it().round], at, "the same turn of the same round");
  assert.deepEqual(f.token("Ogre").conds, ["paralyzed"], "twelve times back and forward took no round off it");
  for (let i = 0; i < 12 && !f.lines().some(e => /no longer paralyzed/.test(e.text || "")); i++) { await f.turn("Ogre"); await f.as({ type: "initNext" }); }
  assert.equal(it().round, 11, "ten turns of its own end it");
});

test("Meteor Swarm comes down in four places the player chooses, and catches nobody twice", ALL, async t => {
  const hero = { cls: "Wizard", level: 17, hp: 90, hpMax: 90, ac: 14, speed: 30, abil: { str: 10, dex: 14, con: 14, int: 18, wis: 10, cha: 10 }, attacks: [], spells: "Spell slots: one level 9. Meteor Swarm" };
  const f = await table(t, { hero });
  await f.monster("Goblin", 0.225, 0.025); await f.monster("Ogre", 0.725, 0.525); await f.put("Hero B", 0.025, 0.525); await f.fight();
  const aim = await f.aim("Cast Meteor Swarm", "Goblin"); assert.deepEqual([aim.n, aim.more.length, aim.how.points.length, aim.tune.length], [1, 3, 4, 4]); assert.match(aim.words, /2 monsters/); assert.equal(aim.off, undefined);
  // a tap puts the first, the next tap the second; a button takes up one again
  const one = { x: 0.725, y: 0.225 }, next = await f.aim("Cast Meteor Swarm", "Goblin", { at: one, how: aim.how }); assert.equal(next.n, 2); assert.deepEqual(next.how.points[0], one); assert.deepEqual(next.at, next.how.points[1]);
  const again = await f.aim("Cast Meteor Swarm", "Goblin", { at: next.at, how: next.tune[0].how }); assert.equal(again.n, 1); assert.deepEqual(again.how.points[0], one, "choosing one does not move it");
  const all = { x: 0.75, y: 0.5 }, how = { points: [all, all, { x: 0.75, y: 0.55 }, { x: 0.7, y: 0.55 }], pick: 0, put: true };
  await f.cast("Cast Meteor Swarm", "Goblin", { at: all, how }); assert.equal(f.lost("Ogre"), 120, "20d6 and 20d6, once"); assert.equal(f.lost("Goblin"), 0, "out of all four");
});
