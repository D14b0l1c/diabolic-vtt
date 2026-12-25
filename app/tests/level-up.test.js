// Run from repository root: node --test app/tests/level-up.test.js
// Gaining levels (engine/level-up.js): every class walked from level 1 to 20, as a hero of the guided builder and as a
// hand-filled hero, against the class tables of the 2014 rules written out here: features by level, hit points, proficiency
// bonus, spell slots, the numbers that grow, and the choices the rules leave to the player, each with a default.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const LevelUp = require("../engine/level-up.js");
const BuildSheet = require("../engine/build-sheet.js");
const HeroSpells = require("../engine/hero-spells.js");
const Growth = require("../engine/hero-growth.js");
const Notes = require("../engine/feature-notes-2014.js");
const { deriveSheet } = require("../engine/derive-sheet.js");
const { CLASSES, VERSION, RULESET } = require("../engine/character-build.js");

const srd = Object.fromEntries(["weapons", "armor", "gear", "tools", "packs", "magic-items", "spells", "feats", "conditions"].map(n => [n, require("../catalogs/srd-5.1/" + n + ".json")]));
const catalogs = BuildSheet.catalogsFor(srd, []);
const SCORES = { str: 15, dex: 14, con: 13, int: 12, wis: 10, cha: 8 };
const finish = s => { if (s.build) BuildSheet.applyBuild(s, catalogs); return s; };
const built = (cls, extra = {}) => finish({ id: "test-hero-" + cls, name: "Test Hero", hp: 1, build: BuildSheet.cleanBuild({ version: VERSION, ruleset: RULESET, race: { id: "human" }, baseAbilities: SCORES, advancement: [{ classId: cls }], ...extra }) });
const DIE = { barbarian: 12, bard: 8, cleric: 8, druid: 8, fighter: 10, monk: 8, paladin: 10, ranger: 10, rogue: 8, sorcerer: 6, warlock: 8, wizard: 6 };
const hand = (cls, level = 1, extra = {}) => ({ id: "test-hand-" + cls, name: "Test Hero", cls: cls[0].toUpperCase() + cls.slice(1) + " " + level, classes: [{ classId: cls, level }], level, hpMax: DIE[cls] + 1 + (level - 1) * (DIE[cls] / 2 + 2), hp: 5,
  hitDice: level + "d" + DIE[cls], abil: { ...SCORES }, skills: { Stealth: 1, Perception: 1, Athletics: 1, Insight: 1 }, attacks: [], features: "", spells: "", spellAbil: "", ...extra });

// ---- the class tables (2014 rules): the features each level gives, by the default subclass of the game
const FEATURES = {
  barbarian: { 2: ["Reckless Attack", "Danger Sense"], 3: ["Frenzy"], 5: ["Extra Attack", "Fast Movement"], 6: ["Mindless Rage"], 7: ["Feral Instinct"], 9: ["Brutal Critical"], 10: ["Intimidating Presence"], 11: ["Relentless Rage"],
    14: ["Retaliation"], 15: ["Persistent Rage"], 18: ["Indomitable Might"], 20: ["Primal Champion"] },
  bard: { 2: ["Jack of All Trades", "Song of Rest"], 3: ["Expertise", "Bonus Proficiencies", "Cutting Words"], 5: ["Font of Inspiration"], 6: ["Countercharm", "Additional Magical Secrets"], 10: ["Magical Secrets"], 14: ["Peerless Skill"], 20: ["Superior Inspiration"] },
  cleric: { 2: ["Channel Divinity", "Turn Undead", "Bonus Proficiency", "Disciple of Life", "Preserve Life"], 5: ["Destroy Undead"], 6: ["Blessed Healer"], 8: ["Divine Strike"], 10: ["Divine Intervention"], 17: ["Supreme Healing"] },
  druid: { 2: ["Wild Shape", "Bonus Cantrip", "Natural Recovery"], 3: ["Circle Spells"], 6: ["Land's Stride"], 10: ["Nature's Ward"], 14: ["Nature's Sanctuary"], 18: ["Timeless Body", "Beast Spells"], 20: ["Archdruid"] },
  fighter: { 2: ["Action Surge"], 3: ["Improved Critical"], 5: ["Extra Attack"], 7: ["Remarkable Athlete"], 9: ["Indomitable"], 10: ["Additional Fighting Style"], 15: ["Superior Critical"], 18: ["Survivor"] },
  monk: { 2: ["Ki", "Unarmored Movement"], 3: ["Deflect Missiles", "Open Hand Technique"], 4: ["Slow Fall"], 5: ["Extra Attack", "Stunning Strike"], 6: ["Ki-Empowered Strikes", "Wholeness of Body"], 7: ["Evasion", "Stillness of Mind"],
    10: ["Purity of Body"], 11: ["Tranquility"], 13: ["Tongue of the Sun and Moon"], 14: ["Diamond Soul"], 15: ["Timeless Body"], 17: ["Quivering Palm"], 18: ["Empty Body"], 20: ["Perfect Self"] },
  paladin: { 2: ["Fighting Style", "Spellcasting", "Divine Smite"], 3: ["Divine Health", "Channel Divinity", "Oath Spells", "Sacred Weapon", "Turn the Unholy"], 5: ["Extra Attack"], 6: ["Aura of Protection"], 7: ["Aura of Devotion"],
    10: ["Aura of Courage"], 11: ["Improved Divine Smite"], 14: ["Cleansing Touch"], 15: ["Purity of Spirit"], 18: ["Aura improvements"], 20: ["Holy Nimbus"] },
  ranger: { 2: ["Fighting Style", "Spellcasting"], 3: ["Primeval Awareness", "Hunter's Prey"], 5: ["Extra Attack"], 7: ["Defensive Tactics"], 8: ["Land's Stride"], 10: ["Hide in Plain Sight"], 11: ["Multiattack"], 14: ["Vanish"],
    15: ["Superior Hunter's Defense"], 18: ["Feral Senses"], 20: ["Foe Slayer"] },
  rogue: { 2: ["Cunning Action"], 3: ["Fast Hands", "Second-Story Work"], 5: ["Uncanny Dodge"], 7: ["Evasion"], 9: ["Supreme Sneak"], 11: ["Reliable Talent"], 13: ["Use Magic Device"], 14: ["Blindsense"], 15: ["Slippery Mind"],
    17: ["Thief's Reflexes"], 18: ["Elusive"], 20: ["Stroke of Luck"] },
  sorcerer: { 2: ["Font of Magic", "Dragon Ancestor", "Draconic Resilience"], 3: ["Metamagic"], 6: ["Elemental Affinity"], 14: ["Dragon Wings"], 18: ["Draconic Presence"], 20: ["Sorcerous Restoration"] },
  warlock: { 2: ["Eldritch Invocations", "Expanded Spell List", "Dark One's Blessing"], 3: ["Pact Boon"], 6: ["Dark One's Own Luck"], 10: ["Fiendish Resilience"], 11: ["Mystic Arcanum (6th)"], 13: ["Mystic Arcanum (7th)"], 14: ["Hurl Through Hell"],
    15: ["Mystic Arcanum (8th)"], 17: ["Mystic Arcanum (9th)"], 20: ["Eldritch Master"] },
  wizard: { 2: ["Evocation Savant", "Sculpt Spells"], 6: ["Potent Cantrip"], 10: ["Empowered Evocation"], 14: ["Overchannel"], 18: ["Spell Mastery"], 20: ["Signature Spells"] },
};
// the levels an ability score improvement (or a feat) comes at
const ASI = { fighter: [4, 6, 8, 12, 14, 16, 19], rogue: [4, 8, 10, 12, 16, 19] }, ASI_OTHER = [4, 8, 12, 16, 19];
// the numbers that grow: [key of the plan's scaling, level, what it reads]
const SCALING = {
  barbarian: [["rages", 3, "3"], ["rages", 6, "4"], ["rages", 12, "5"], ["rages", 17, "6"], ["rages", 20, "unlimited"], ["rageDamage", 9, "+3"], ["rageDamage", 16, "+4"], ["brutalCriticalDice", 13, "2"], ["brutalCriticalDice", 17, "3"], ["attacks", 5, "2"]],
  bard: [["bardicInspirationDie", 5, "d8"], ["bardicInspirationDie", 10, "d10"], ["bardicInspirationDie", 15, "d12"], ["songOfRestDie", 9, "d8"], ["songOfRestDie", 13, "d10"], ["songOfRestDie", 17, "d12"]],
  cleric: [["channelDivinityUses", 6, "2"], ["channelDivinityUses", 18, "3"], ["destroyUndeadCr", 5, "1/2 or lower"], ["destroyUndeadCr", 8, "1 or lower"], ["destroyUndeadCr", 11, "2 or lower"], ["destroyUndeadCr", 14, "3 or lower"], ["destroyUndeadCr", 17, "4 or lower"],
    ["divineStrikeDice", 8, "1d8"], ["divineStrikeDice", 14, "2d8"]],
  druid: [["wildShapeMaxCr", 2, "1/4 or lower"], ["wildShapeMaxCr", 4, "1/2 or lower"], ["wildShapeMaxCr", 8, "1 or lower"]],
  fighter: [["attacks", 5, "2"], ["attacks", 11, "3"], ["attacks", 20, "4"], ["actionSurgeUses", 17, "2"], ["indomitableUses", 13, "2"], ["indomitableUses", 17, "3"]],
  monk: [["martialArtsDie", 5, "d6"], ["martialArtsDie", 11, "d8"], ["martialArtsDie", 17, "d10"], ["kiPoints", 2, "2"], ["kiPoints", 20, "20"], ["unarmoredMovement", 6, "+15 feet"], ["unarmoredMovement", 18, "+30 feet"], ["attacks", 5, "2"]],
  paladin: [["layOnHandsPool", 2, "10"], ["layOnHandsPool", 20, "100"], ["attacks", 5, "2"], ["auraRange", 18, "30 feet"]],
  ranger: [["attacks", 5, "2"]],
  rogue: [["sneakAttackDice", 3, "2d6"], ["sneakAttackDice", 5, "3d6"], ["sneakAttackDice", 11, "6d6"], ["sneakAttackDice", 19, "10d6"]],
  sorcerer: [["sorceryPoints", 2, "2"], ["sorceryPoints", 20, "20"]],
  warlock: [["invocationsKnown", 5, "3"], ["invocationsKnown", 18, "8"]],
  wizard: [["arcaneRecoveryLevels", 3, "2"], ["arcaneRecoveryLevels", 19, "10"]],
};
const FULL = { 1: [2], 2: [3], 3: [4, 2], 4: [4, 3], 5: [4, 3, 2], 9: [4, 3, 3, 3, 1], 11: [4, 3, 3, 3, 2, 1], 17: [4, 3, 3, 3, 2, 1, 1, 1, 1], 20: [4, 3, 3, 3, 3, 2, 2, 1, 1] };
const HALF = { 2: [2], 5: [4, 2], 9: [4, 3, 2], 13: [4, 3, 3, 1], 17: [4, 3, 3, 3, 1], 20: [4, 3, 3, 3, 2] };
const SLOTS = { bard: FULL, cleric: FULL, druid: FULL, sorcerer: FULL, wizard: FULL, paladin: HALF, ranger: HALF };
const PACT = { 1: [1, 1], 2: [2, 1], 3: [2, 2], 5: [2, 3], 9: [2, 5], 11: [3, 5], 17: [4, 5], 20: [4, 5] };
const proficiency = level => (level >= 17 ? 6 : level >= 13 ? 5 : level >= 9 ? 4 : level >= 5 ? 3 : 2);
const names = list => [...list].sort();

for (const cls of CLASSES) {
  test(`${cls}: a builder's hero walked from level 1 to 20 gets what the class table gives at every level`, () => {
    const steps = LevelUp.walk(built(cls), catalogs, 20, finish);
    assert.equal(steps.length, 19);
    const asiAt = ASI[cls] || ASI_OTHER;
    let hp = DIE[cls] + 1; // Constitution 13
    for (const { level, plan, chosen, sheet } of steps) {
      // features: exactly the table's (the default subclass is chosen at the first level-up that can)
      const subclass = chosen.subclass ? plan.choices.find(c => c.kind === "subclass").options.find(o => o.id === chosen.subclass.id).features.map(f => f.name) : [];
      const got = plan.features.map(f => f.name), want = FEATURES[cls][level] || [];
      assert.deepEqual(names(got.filter(n => n !== "Aura improvements")), names(want.filter(n => n !== "Aura improvements")), `${cls} ${level} features`);
      for (const f of plan.features) assert.ok(f.note, `${cls} ${level}: ${f.name} has a line of its own`);
      // hit points: the average of the die, plus Constitution as it is at that level (raised scores count for every level)
      const derived = deriveSheet(sheet.build, catalogs), con = derived.abilities.con.mod;
      hp = DIE[cls] + con + (level - 1) * (DIE[cls] / 2 + 1 + con) + (cls === "sorcerer" ? level : 0);
      assert.equal(sheet.hpMax, hp, `${cls} ${level} hit points`);
      assert.equal(sheet.level, level);
      assert.equal(derived.proficiencyBonus, proficiency(level), `${cls} ${level} proficiency`);
      assert.equal(plan.proficiency.to, proficiency(level));
      assert.equal(derived.hp.hitDiceText, level + "d" + DIE[cls]);
      // an improvement exactly when the table has one, and it is taken
      assert.equal(!!chosen.asi, asiAt.includes(level), `${cls} ${level} ability score improvement`);
      // spell slots
      if (SLOTS[cls] && SLOTS[cls][level]) assert.deepEqual(derived.spellcasting.slots, SLOTS[cls][level], `${cls} ${level} slots`);
      if (cls === "warlock" && PACT[level]) assert.deepEqual([derived.spellcasting.pact.count, derived.spellcasting.pact.slotLevel], PACT[level], `warlock ${level} pact slots`);
      if (!SLOTS[cls] && cls !== "warlock") assert.deepEqual(derived.spellcasting.slots, []);
      // nothing the level-up could choose is left open, and nothing was chosen that the rules do not allow
      const open = derived.pending.filter(p => p.source === "class:" + cls && !["skill", "tool", "language", "expertise"].includes(p.kind) && !(p.kind === "fighting-style" && cls === "fighter" && level < 10) && !(["favored-enemy", "favored-terrain"].includes(p.kind)));
      assert.deepEqual(open, [], `${cls} ${level} open choices`);
      assert.deepEqual(derived.warnings.map(w => w.code), [], `${cls} ${level} warnings`);
    }
    // the numbers that grow, at the levels they grow
    for (const [key, level, reads] of SCALING[cls]) {
      const s = steps.find(x => x.level === level).plan.scaling.find(x => x.key === key);
      assert.ok(s, `${cls} ${level}: ${key} is told`);
      assert.equal(s.to, reads, `${cls} ${level} ${key}`);
    }
    // damage cantrips of a caster roll more dice at 5, 11 and 17
    if (SLOTS[cls] && !["paladin", "ranger"].includes(cls)) for (const [level, dice] of [[5, "2 dice"], [11, "3 dice"], [17, "4 dice"]]) assert.equal(steps.find(x => x.level === level).plan.scaling.find(x => x.key === "cantrips").to, dice);
    // every feature of the table is on the sheet at 20, and the ones that run out have counters
    const last = steps.at(-1).sheet, derived = deriveSheet(last.build, catalogs);
    for (const list of Object.values(FEATURES[cls])) for (const n of list) if (n !== "Aura improvements") assert.ok(last.features.includes(n), `${cls} 20 sheet lists ${n}`);
    assert.ok(BuildSheet.trackers(derived).every(t => t.max > 0));
  });

  test(`${cls}: a hand-filled hero walked from level 1 to 20 gets the same, written on its own sheet`, () => {
    const steps = LevelUp.walk(hand(cls), catalogs, 20);
    assert.equal(steps.length, 19);
    for (const { level, plan, sheet } of steps) {
      assert.equal(sheet.level, level);
      assert.deepEqual(sheet.classes, [{ classId: cls, level }]);
      assert.equal(sheet.hitDice, level + "d" + DIE[cls]);
      assert.equal(sheet.cls, cls[0].toUpperCase() + cls.slice(1) + " " + level);
      const con = Math.floor((sheet.abil.con - 10) / 2);
      // from the 1st level's maximum this sheet started with (die + 1): the average and Constitution for each level after
      // (the sorcerer's bloodline, told at its first level-up, gives one more for every level)
      assert.equal(sheet.hpMax, DIE[cls] + 1 + (level - 1) * (DIE[cls] / 2 + 1 + con) + (con - 1) + (cls === "sorcerer" ? level : 0), `${cls} ${level} hit points`);
      for (const n of FEATURES[cls][level] || []) if (n !== "Aura improvements") assert.ok(sheet.features.includes(n), `${cls} ${level}: ${n} is written on the sheet`);
      // the derived view the fight buttons and counters read has the same features and slots as a builder's hero
      const derived = HeroSpells.derivedOf(sheet, catalogs);
      assert.ok(derived, "the sheet has grown: it is read by the engine");
      for (const n of FEATURES[cls][level] || []) if (n !== "Aura improvements") assert.ok(derived.features.some(f => f.name === n), `${cls} ${level}: ${n} is known to the fight`);
      if (SLOTS[cls] && SLOTS[cls][level]) assert.deepEqual(derived.spellcasting.slots, SLOTS[cls][level], `${cls} ${level} slots`);
      if (plan.slots) assert.match(sheet.spells, new RegExp("Level " + level + ":\\nSpell slots now: "));
    }
    const last = steps.at(-1).sheet;
    assert.ok(last.growth && last.growth.subclasses[cls], "the subclass chosen is kept");
    assert.ok(Object.values(last.abil).every(v => v <= 20));
    // improvements went on the sheet's own scores: two points each time
    const gained = Object.keys(SCORES).reduce((n, k) => n + last.abil[k] - SCORES[k], 0);
    assert.equal(gained, 2 * (ASI[cls] || ASI_OTHER).length);
  });
}

test("the subclasses beyond the built-in twelve: an Assassin and a druid of the Circle of the Moon get their features by level", () => {
  const rogue = LevelUp.walk(hand("rogue", 2), catalogs, 17);
  // level 3: the path is asked, with the built-in one as the default; here the player picks the other
  const three = LevelUp.apply(hand("rogue", 2), catalogs, { picks: { subclass: ["assassin"] } });
  assert.deepEqual(three.plan.choices.find(c => c.kind === "subclass").options.map(o => o.id).sort(), ["assassin", "thief"]);
  assert.equal(three.sheet.growth.subclasses.rogue, "assassin");
  assert.match(three.sheet.features, /Assassinate: Advantage against any creature that has not acted yet/);
  const steps = LevelUp.walk(three.sheet, catalogs, 17);
  const at = n => steps.find(s => s.level === n).plan.features.map(f => f.name);
  assert.ok(at(9).includes("Infiltration Expertise")); assert.ok(at(13).includes("Impostor")); assert.ok(at(17).includes("Death Strike"));
  assert.ok(!rogue.some(s => s.plan.features.some(f => f.name === "Impostor")), "the default path is the Thief's");
  const druid = LevelUp.apply(hand("druid", 1), catalogs, { picks: { subclass: ["moon"] } });
  assert.match(druid.sheet.features, /Combat Wild Shape/); assert.match(druid.sheet.features, /Circle Forms/);
  const later = LevelUp.walk(druid.sheet, catalogs, 14);
  for (const [level, name] of [[6, "Primal Strike"], [10, "Elemental Wild Shape"], [14, "Thousand Forms"]]) assert.ok(later.find(s => s.level === level).plan.features.some(f => f.name === name), name);
  for (const s of Notes.EXTRA_SUBCLASSES) for (const list of Object.values(s.features)) for (const n of list) assert.ok(Notes.note(Growth.slug(n), s.classId), n + " has a line");
});

test("a subclass the game does not list is typed by name: it is kept, shown, and its features are added by hand", () => {
  const done = LevelUp.apply(hand("fighter", 2), catalogs, { picks: { subclass: { other: "Battle Master" } } });
  assert.deepEqual(done.sheet.growth.custom, [{ id: "battle-master", classId: "fighter", name: "Battle Master" }]);
  assert.equal(done.sheet.growth.subclasses.fighter, "battle-master");
  assert.match(done.sheet.features, /Battle Master/);
  const derived = HeroSpells.derivedOf(done.sheet, catalogs);
  assert.equal(derived.classes[0].subclassName, "Battle Master");
  // it is not asked again, and later levels still give the class's own features
  const next = LevelUp.walk(done.sheet, catalogs, 5);
  assert.ok(!next.some(s => s.plan.choices.some(c => c.kind === "subclass")));
  assert.ok(next.at(-1).plan.features.some(f => f.name === "Extra Attack"));
});

test("a hand-filled sheet that names its subclass and options in its own words is read from them, before anything was chosen", () => {
  const sheet = hand("fighter", 6, { features: "Dueling: +2 damage with a one-handed weapon.\nSecond Wind\nAction Surge\nChampion: Improved Critical" });
  assert.equal(Growth.guessSubclass(sheet, "fighter"), "champion");
  const derived = require("../engine/level-up.js").buildView(sheet, catalogs);
  assert.deepEqual(derived.subclasses, { fighter: "champion" });
  assert.deepEqual(derived.choices.options.fighter["fighting-style"], ["dueling"]);
  const p = LevelUp.plan(sheet, catalogs);
  assert.ok(!p.choices.some(c => c.kind === "subclass" || c.kind === "fighting-style"), "nothing already on the sheet is asked again");
  assert.deepEqual(p.features.map(f => f.name), ["Remarkable Athlete"]);
  // a barbarian whose sheet says nothing of its path is asked for it at the next level, with what it missed
  const quiet = LevelUp.plan(hand("barbarian", 6), catalogs), path = quiet.choices.find(c => c.kind === "subclass");
  assert.deepEqual(path.picked, ["berserker"]);
  assert.deepEqual(path.options[0].features.map(f => f.name), ["Frenzy", "Mindless Rage"]);
  assert.equal(Growth.guessSubclass(hand("rogue", 10, { features: "Assassinate: advantage against a creature that has not acted." }), "rogue"), "assassin");
  assert.equal(Growth.guessSubclass(hand("druid", 2, { features: "Druid 2 (Circle of the Moon)" }), "druid"), "moon");
  assert.equal(Growth.guessSubclass(hand("cleric", 4, { features: "Preserve Life: heal friends" }), "cleric"), null, "a word inside another feature's name names nothing");
});

test("the player's picks are taken where the rules allow them, and the defaults fill everything left out", () => {
  const sheet = hand("fighter", 3, { growth: { subclasses: { fighter: "champion" } }, abil: { ...SCORES, str: 19 } });
  const p = LevelUp.plan(sheet, catalogs), asi = p.choices.find(c => c.kind === "asi");
  assert.deepEqual(asi.picked, { asi: { str: 1, con: 1 } }, "the default raises the class's main score, never past 20");
  const two = LevelUp.apply(sheet, catalogs, { picks: { asi: { asi: { dex: 1, wis: 1 } } } }).sheet;
  assert.deepEqual([two.abil.dex, two.abil.wis, two.abil.str], [15, 11, 19]);
  // more than two points, or past 20: the default instead
  assert.equal(LevelUp.apply(sheet, catalogs, { picks: { asi: { asi: { str: 2 } } } }).sheet.abil.str, 20);
  assert.equal(LevelUp.apply(sheet, catalogs, { picks: { asi: { asi: { dex: 2, wis: 2 } } } }).sheet.abil.dex, 14);
  // a feat written by hand from a rulebook, instead of the scores
  const feat = LevelUp.apply(sheet, catalogs, { picks: { asi: { feat: { name: "Sentinel Stance", note: "Creatures you hit cannot move away." } } } });
  assert.deepEqual(feat.sheet.abil, sheet.abil);
  assert.equal(feat.sheet.growth.feats[0].name, "Sentinel Stance");
  assert.ok(HeroSpells.derivedOf(feat.sheet, catalogs).features.some(f => f.name === "Sentinel Stance" && /^feat/.test(f.source)));
  assert.match(feat.lines.join(" "), /Feat: Sentinel Stance/);
  // a catalog feat by its id
  assert.equal(LevelUp.apply(sheet, catalogs, { picks: { asi: { feat: "grappler" } } }).sheet.growth.feats[0], "grappler");
  // spells: the ones picked, topped up to the number the level gives
  const sorcerer = built("sorcerer"), plan = LevelUp.plan(sorcerer, catalogs), spells = plan.choices.find(c => c.kind === "spell");
  const pick = spells.options.find(o => !spells.picked.includes(o.id)).id;
  const done = LevelUp.apply(sorcerer, catalogs, { picks: { spells: [pick, "not-a-spell"] } });
  assert.deepEqual(done.chosen.spells, [pick]);
  assert.ok(finish(done.sheet).build.spells.some(s => s.id === pick && s.classId === "sorcerer"));
});

test("an improvement on a hand-filled sheet moves what follows from the score: hit points, attack lines, save DCs", () => {
  const sheet = hand("wizard", 3, { abil: { ...SCORES, int: 16, con: 13 }, spellAbil: "int", hp: 10, growth: { subclasses: { wizard: "evocation" } },
    attacks: [{ name: "Fire Bolt", hit: 5, dmg: "1d10" }, { name: "Dagger", hit: 4, dmg: "1d4+2" }, { name: "Burning Hands", hit: 0, dmg: "3d6", save: { dc: 13, abil: "dex" } }, { name: "Old Sword", hit: 9, dmg: "1d8+7" }] });
  const done = LevelUp.apply(sheet, catalogs, { picks: { asi: { asi: { int: 2 } } } });
  assert.equal(done.sheet.abil.int, 18);
  assert.deepEqual(done.sheet.attacks.map(a => [a.name, a.hit, a.save ? a.save.dc : a.dmg]), [["Fire Bolt", 6, "1d10"], ["Dagger", 4, "1d4+2"], ["Burning Hands", 0, 14], ["Old Sword", 9, "1d8+7"]]);
  assert.match(done.lines.join(" · "), /Fire Bolt: attack \+5 → \+6/);
  // Constitution raised: one more hit point for every level, also the ones already gained
  const con = LevelUp.apply(sheet, catalogs, { picks: { asi: { asi: { con: 1, dex: 1 } } } }).sheet;
  assert.equal(con.hpMax - sheet.hpMax, 4 + 1 + 4, "the wizard's average die and the new Constitution for the level, and 1 for each of the 3 levels before");
  // the proficiency bonus rises at 5: the lines that were proficiency + ability follow, a number typed by hand does not
  const five = LevelUp.apply(done.sheet, catalogs).sheet;
  assert.deepEqual(five.attacks.map(a => a.hit), [7, 5, 0, 9]);
  assert.equal(five.attacks[2].save.dc, 15);
  assert.equal(five.attacks[0].dmg, "2d10", "and the cantrip rolls its level 5 dice");
});

test("a multiclass hero grows in the class the player picks; its spell slots follow both classes", () => {
  const sheet = hand("cleric", 4, { cls: "Cleric 4 / Druid 2", classes: [{ classId: "cleric", level: 4 }, { classId: "druid", level: 2 }], level: 6, hitDice: "6d8", hpMax: 45, spellAbil: "wis", abil: { ...SCORES, wis: 18 },
    features: "Life Domain\nCircle of the Moon\nDisciple of Life", spells: "Cleric prepared: Healing Word, Guiding Bolt, Bless, Cure Wounds.\nDruid prepared: Entangle, Faerie Fire, Cure Wounds.\nCantrips: Sacred Flame, Guidance, Produce Flame, Druidcraft." });
  const p = LevelUp.plan(sheet, catalogs);
  assert.deepEqual(p.classes.map(c => [c.classId, c.level]), [["cleric", 4], ["druid", 2]]);
  assert.equal(p.classId, "cleric"); assert.equal(p.classLevel, 5);
  assert.deepEqual(p.slots.to, ["1st level: 4", "2nd level: 3", "3rd level: 3", "4th level: 1"], "cleric 5 and druid 2 cast as a level 7 caster");
  const druid = LevelUp.apply(sheet, catalogs, { classId: "druid" });
  assert.deepEqual(druid.sheet.classes, [{ classId: "cleric", level: 4 }, { classId: "druid", level: 3 }]);
  assert.equal(druid.sheet.cls, "Cleric 4 / Druid 3");
  assert.equal(druid.plan.classLevel, 3);
  // the spells its own words name became its spell buttons, each for the class its line names
  const spells = druid.sheet.casting.spells;
  assert.ok(spells.some(s => s.id === "healing-word" && s.classId === "cleric" && s.prepared));
  assert.ok(spells.some(s => s.id === "entangle" && s.classId === "druid"));
  assert.ok(spells.some(s => s.id === "cure-wounds" && s.classId === "druid") && spells.some(s => s.id === "cure-wounds" && s.classId === "cleric"));
  assert.ok(spells.some(s => s.id === "sacred-flame" && s.classId === "cleric"));
  assert.deepEqual(druid.sheet.growth.subclasses, { cleric: "life", druid: "moon" });
  const list = HeroSpells.list(HeroSpells.derivedOf(druid.sheet, catalogs), druid.sheet.play, catalogs);
  assert.ok(list.some(s => s.id === "healing-word" && s.ways.some(w => w.way === "slot:1")), "and they are cast with its slots");
  // a class the hero does not have is not taken: the first class grows
  assert.equal(LevelUp.apply(sheet, catalogs, { classId: "wizard" }).plan.classId, "cleric");
});

test("a sheet whose class is written in its own words gets the level, the hit points its hit dice tell, and a list of what to look up", () => {
  const sheet = { id: "test-plain-1", name: "Test Hero", cls: "Sky Pirate", level: 3, hpMax: 24, hp: 20, hitDice: "3d8", abil: { ...SCORES }, skills: {}, attacks: [], features: "Typed by hand.", spells: "" };
  const p = LevelUp.plan(sheet, catalogs);
  assert.equal(p.kind, "plain"); assert.equal(p.to, 4); assert.equal(p.hp.gain, 6); assert.deepEqual(p.choices, []);
  assert.ok(p.reminders.length >= 3);
  const done = LevelUp.apply(sheet, catalogs);
  assert.equal(done.sheet.level, 4); assert.equal(done.sheet.hpMax, 30); assert.equal(done.sheet.hp, 26);
  assert.equal(done.sheet.features, "Typed by hand."); assert.equal(done.sheet.cls, "Sky Pirate");
  // class text that reads as a class is a class list from then on
  const read = LevelUp.apply({ ...sheet, cls: "Rogue 3", features: "Thief" }, catalogs);
  assert.deepEqual(read.sheet.classes, [{ classId: "rogue", level: 4 }]);
  assert.equal(read.plan.kind, "hand");
});

test("level 20 is the last: there is no plan, and nothing is asked of an NPC's sheet", () => {
  assert.equal(LevelUp.plan(hand("fighter", 20), catalogs), null);
  assert.equal(LevelUp.plan({ ...hand("fighter", 3), role: "npc" }, catalogs), null);
  assert.throws(() => LevelUp.apply(hand("fighter", 20), catalogs), /cannot gain a level/);
});

test("the note a player reads says the level, the hit points, what is new and what grew", () => {
  const done = LevelUp.apply(hand("rogue", 10, { hpMax: 73, features: "Assassinate" }), catalogs);
  const text = LevelUp.note("Test Hero", done.plan, done.lines);
  assert.equal(text, "Test Hero is now level 11: HP 73 → 79, proficiency +4. New: Reliable Talent. Sneak Attack: 6d6.");
});

// ---------- a quick-made hero (client/player.js kits) grows with every number in step ----------
const kitSrc = require("node:fs").readFileSync(require("node:path").join(__dirname, "../client/player.js"), "utf8").replace(/\r/g, "");
const kits = require("node:vm").runInNewContext("const mod = s => Math.floor((s - 10) / 2), sg = n => (n >= 0 ? '+' : '') + n;\n" + kitSrc.slice(kitSrc.indexOf("const KITS ="), kitSrc.indexOf("let mhSave")) + "\n({ KITS, kitSheet })");
const Legacy = require("../engine/legacy-level.js");
const amod = n => Math.floor((n - 10) / 2), prof = l => 2 + Math.floor((l - 1) / 4);
// the hero as the page makes it and the server stores it: the kit, its class list, and its first spells
function quickHero(cls) {
  const s = { id: "quick-" + cls.toLowerCase(), ...JSON.parse(JSON.stringify(kits.kitSheet("Test Hero", cls))), classes: [{ classId: cls.toLowerCase(), level: 1 }], cls: cls + " 1" };
  if (kits.KITS[cls].cast) { const m = HeroSpells.clean({ ...s, casting: { auto: true } }, catalogs); s.casting = m.casting; s.play = m.play; }
  return s;
}
// every weapon line is the proficiency bonus and the ability's modifier to hit, and that modifier on the damage
function rowsRight(s, label, plus = {}) {
  for (const a of s.attacks) {
    const key = Legacy.KIT_ATTACKS[a.name], m = amod(s.abil[key === "cast" ? s.spellAbil : key]);
    assert.equal(a.hit, prof(s.level) + m, `${label} ${a.name} to hit`);
    if (key === "cast") continue;
    const want = m + (plus[a.name] || 0);
    assert.match(a.dmg, new RegExp("^1d\\d+" + (want ? "\\" + (want > 0 ? "+" : "-") + Math.abs(want) : "") + " [a-z]+$"), `${label} ${a.name} damage ${a.dmg}, modifier ${want}`);
  }
}

test("the tester's fighter: an improvement in Strength moves the longsword's damage as well as its attack bonus, at 4, 8 and 12", () => {
  let s = quickHero("Fighter");
  assert.deepEqual([s.abil.str, s.attacks[0].hit, s.attacks[0].dmg], [16, 5, "1d8+3 slashing"]);
  const seen = {};
  for (const step of LevelUp.walk(s, catalogs, 12)) { seen[step.level] = [step.sheet.abil.str, step.sheet.attacks[0].hit, step.sheet.attacks[0].dmg]; if (step.level === 4) assert.match(step.plan && LevelUp.note("Test Hero", step.plan, []), /level 4/); }
  assert.deepEqual(seen[4], [18, 6, "1d8+4 slashing"]);
  assert.deepEqual(seen[8], [20, 8, "1d8+5 slashing"]);
  assert.deepEqual(seen[12], [20, 9, "1d8+7 slashing"], "Strength 20, and the Dueling style of level 10 adds its 2 (a longsword with a shield)");
  // the old kit's numbers (Strength 15, no race): the same rule
  const old = { ...quickHero("Fighter"), abil: { str: 15, dex: 13, con: 14, int: 8, wis: 12, cha: 10 }, level: 3, classes: [{ classId: "fighter", level: 3 }], cls: "Fighter 3", hpMax: 28, hp: 28, hitDice: "3d10", attacks: [{ name: "Longsword", hit: 4, dmg: "1d8+2 slashing" }] };
  const four = LevelUp.apply(old, catalogs, { picks: { asi: { asi: { str: 2 } } } });
  assert.deepEqual([four.sheet.abil.str, four.sheet.attacks[0].hit, four.sheet.attacks[0].dmg], [17, 5, "1d8+3 slashing"]);
  assert.match(four.lines.join(" · "), /Longsword: attack \+4 → \+5/);
});

for (const cls of Object.keys(kits.KITS)) test(`${cls}: a quick-made hero walked to 12 keeps attack, damage, Armor Class, hit points and skills right at every level`, () => {
  let s = quickHero(cls); const id = cls.toLowerCase(), first = LevelUp.plan(s, catalogs);
  rowsRight(s, cls + " 1");
  // nothing chosen at level 1 is asked again at level 2
  const asked = first.choices.map(c => c.kind);
  if (id === "fighter") assert.ok(!asked.includes("fighting-style"), "the fighter has its fighting style");
  if (["cleric", "sorcerer", "warlock"].includes(id)) assert.ok(!asked.includes("subclass"), cls + " has its " + first.className + " path");
  if (id === "sorcerer") assert.ok(!asked.includes("dragon-ancestor"));
  if (id === "ranger") assert.ok(!asked.includes("favored-enemy") && !asked.includes("favored-terrain"));
  const skills = Object.keys(s.skills);
  for (const step of LevelUp.walk(s, catalogs, 12)) {
    const was = s; s = step.sheet;
    const style = Object.values((s.growth || {}).options || {}).flatMap(o => o["fighting-style"] || []), dueling = style.includes("dueling") && Legacy.KIT_AC[id][2] === 2;
    rowsRight(s, cls + " " + s.level, dueling ? Object.fromEntries(s.attacks.filter(Legacy.oneHanded).map(a => [a.name, 2])) : {});
    assert.equal(s.ac, Legacy.kitAc(id, s.abil) + (style.includes("defense") ? 1 : 0), `${cls} ${s.level} Armor Class`);
    assert.equal(s.hpMax, Legacy.hpFor(s.classes, s.abil.con) + (id === "sorcerer" ? s.level : 0), `${cls} ${s.level} hit points: Constitution counts for every level (and Draconic Resilience)`);
    for (const n of skills) assert.ok(s.skills[n] >= was.skills[n], `${cls} ${s.level} keeps ${n}`);
    assert.doesNotMatch(s.features, /To finish your hero/);
  }
  assert.equal(s.level, 12);
  if (id === "monk") assert.deepEqual(s.attacks.map(a => a.dmg), ["1d8+5 bludgeoning", "1d8+5 piercing"], "the Martial Arts die of level 11");
});

test("a line somebody typed keeps its numbers: a magic sword, a renamed weapon, damage of other dice", () => {
  const s = { ...quickHero("Fighter"), level: 3, classes: [{ classId: "fighter", level: 3 }], cls: "Fighter 3", hpMax: 28, hp: 28, hitDice: "3d10",
    attacks: [{ name: "Longsword", hit: 5, dmg: "1d8+3 slashing" }, { name: "Longsword", hit: 6, dmg: "1d8+4 slashing" }, { name: "Moon Blade", hit: 9, dmg: "2d6+7 slashing" }, { name: "Longsword", hit: 5, dmg: "1d8+5 slashing" },
      { name: "Longbow", hit: 4, dmg: "1d8+2 piercing" }] };
  const done = LevelUp.apply(s, catalogs, { picks: { asi: { asi: { str: 2 } } } }).sheet;
  assert.deepEqual(done.attacks.map(a => [a.hit, a.dmg]), [[6, "1d8+4 slashing"], [6, "1d8+4 slashing"], [9, "2d6+7 slashing"], [6, "1d8+5 slashing"], [4, "1d8+2 piercing"]],
    "the kit's line follows; the +1 sword, the blade of another name and the bow (Dexterity did not change) stay; a damage bonus typed on top of the ability's stays as typed");
  // Dexterity raised: the bow follows, attack and damage, and the longsword does not
  const dex = LevelUp.apply(s, catalogs, { picks: { asi: { asi: { dex: 2 } } } }).sheet;
  assert.deepEqual(dex.attacks.map(a => [a.hit, a.dmg]).filter((x, i) => [0, 4].includes(i)), [[5, "1d8+3 slashing"], [5, "1d8+3 piercing"]]);
  assert.equal(dex.ac, s.ac, "chain mail does not count Dexterity");
});

test("a bard's rapier follows Dexterity, not Charisma, though both give the same modifier", () => {
  const s = { ...quickHero("Bard"), level: 3, classes: [{ classId: "bard", level: 3 }], cls: "Bard 3", hpMax: 24, hp: 24, hitDice: "3d8", abil: { str: 8, dex: 14, con: 13, int: 10, wis: 12, cha: 15 }, ac: 13, attacks: [{ name: "Rapier", hit: 4, dmg: "1d8+2 piercing" }],
    growth: { subclasses: { bard: "lore" } } };
  const cha = LevelUp.apply(s, catalogs, { picks: { asi: { asi: { cha: 2 } } } }).sheet;
  assert.deepEqual([cha.attacks[0].hit, cha.attacks[0].dmg, cha.ac], [4, "1d8+2 piercing", 13]);
  const dex = LevelUp.apply(s, catalogs, { picks: { asi: { asi: { dex: 2 } } } });
  assert.deepEqual([dex.sheet.attacks[0].hit, dex.sheet.attacks[0].dmg, dex.sheet.ac], [5, "1d8+3 piercing", 14], "attack, damage and leather armor follow Dexterity");
  assert.match(dex.lines.join(" · "), /Armor Class 13 → 14/);
});

test("a hero saved with a stale damage modifier or without skills is put right at its next level, and a typed line is not", () => {
  // the tester's saved fighter: Strength 19 at level 8, the longsword still rolling the level 1 modifier
  const stale = { id: "stale-0001", name: "Test Hero", cls: "Fighter 8", classes: [{ classId: "fighter", level: 8 }], level: 8, hp: 76, hpMax: 76, ac: 18, hitDice: "8d10", abil: { str: 19, dex: 13, con: 14, int: 8, wis: 12, cha: 10 },
    skills: {}, growth: { subclasses: { fighter: "champion" }, options: { fighter: { "fighting-style": ["defense"] } } }, spells: "", spellAbil: "",
    features: "Fighter: The easiest hero to start with.\nTo finish your hero: pick 2 skills you are good at (tap the dot next to a skill).\nFighter 2:\nAction Surge",
    attacks: [{ name: "Longsword", hit: 7, dmg: "1d8+2 slashing" }, { name: "Longsword", hit: 8, dmg: "1d8+2 slashing" }, { name: "Dagger", hit: 4, dmg: "1d4+1 piercing" }, { name: "Great Club", hit: 7, dmg: "1d8+2 bludgeoning" }] };
  const kept = JSON.stringify(stale), done = LevelUp.apply(stale, catalogs, {});
  assert.equal(JSON.stringify(stale), kept, "the sheet given is not changed");
  assert.deepEqual(done.sheet.attacks.map(a => [a.hit, a.dmg]), [[8, "1d8+4 slashing"], [8, "1d8+2 slashing"], [5, "1d4+1 piercing"], [8, "1d8+2 bludgeoning"]],
    "the kit's own line (attack bonus as the game keeps it) gets Strength 19's +4; the +1 sword, the dagger that was right and the club of another name keep their damage (level 9 moves the proficiency bonus of the lines that had it)");
  assert.match(done.lines.join(" · "), /Longsword: damage 1d8\+4 slashing/);
  assert.deepEqual(done.sheet.skills, { Athletics: 1, Perception: 1, Insight: 1, Religion: 1 }, "the kit's skills, since none was ever picked");
  assert.doesNotMatch(done.sheet.features, /To finish your hero/); assert.match(done.sheet.features, /Skills: the filled dots/);
  // skills the player did pick stay; only the reminder goes
  const picked = LevelUp.apply({ ...stale, skills: { Survival: 1, History: 1 } }, catalogs, {}).sheet;
  assert.deepEqual(picked.skills, { Survival: 1, History: 1 }); assert.doesNotMatch(picked.features, /To finish your hero|filled dots/);
  // Legacy.repair on its own (what the server runs when a game is loaded): twice changes nothing more; other sheets are left alone
  const copy = JSON.parse(kept); assert.equal(Legacy.repair(copy).length, 2); assert.deepEqual(Legacy.repair(copy), []);
  for (const other of [{ ...JSON.parse(kept), role: "npc" }, { ...JSON.parse(kept), build: {} }, hand("fighter", 8, { attacks: [{ name: "Longsword", hit: 9, dmg: "1d8+1" }], features: "Typed." })]) {
    const before = JSON.stringify(other); assert.deepEqual(Legacy.repair(other), []); assert.equal(JSON.stringify(other), before);
  }
});

test("a wizard's new spells: what fits is made ready, the rest waits in the spellbook, and the player is told where to swap", () => {
  let s = quickHero("Wizard");
  const ready = x => x.casting.spells.filter(v => v.prepared).length, leveled = x => x.casting.spells.filter(v => catalogs.spells.find(d => d.id === v.id).level > 0).length;
  assert.deepEqual([leveled(s), ready(s)], [6, 4], "level 1: six spells in the book, Intelligence 16 and level 1 make four ready");
  const plan = LevelUp.plan(s, catalogs), choice = plan.choices.find(c => c.kind === "spell");
  assert.match(choice.hint, /You can have 5 spells ready to cast at once: the new ones that fit are made ready for you, the others wait in your spellbook\./);
  const two = LevelUp.apply(s, catalogs, {});
  assert.deepEqual([leveled(two.sheet), ready(two.sheet)], [8, 5]);
  const told = LevelUp.note("Test Hero", two.plan, two.lines);
  assert.match(told, /Ready to cast \(5 of 5\): [^.]+\./);
  assert.match(told, /Your spellbook also holds [^.]+: more than you can have ready at once\. To swap one in, open your hero sheet, go to Spells and tap Choose spells\./);
  // every ready spell is a button to cast, and none of the waiting ones is
  const cast = HeroSpells.list(HeroSpells.derivedOf(two.sheet, catalogs), two.sheet.play, catalogs).filter(x => x.level > 0 && x.ways.some(w => /^slot/.test(w.way))).map(x => x.id).sort();
  assert.deepEqual(cast, two.sheet.casting.spells.filter(v => v.prepared).map(v => v.id).sort());
  // Intelligence raised at 4: the limit grows by two, and both places are filled from the book
  s = LevelUp.apply(two.sheet, catalogs, {}).sheet;
  const four = LevelUp.apply(s, catalogs, { picks: { asi: { asi: { int: 2 } } } });
  assert.deepEqual([four.sheet.abil.int, ready(four.sheet)], [18, 4 + 4], "level 4 and Intelligence 18: eight ready");
  assert.match(four.lines.join(" · "), /Ready to cast \(8 of 8\)/);
  // a builder's wizard is held to the same check
  const b = built("wizard", { spells: ["fire-bolt", "light", "mage-hand", "magic-missile", "shield", "sleep", "mage-armor", "burning-hands", "detect-magic"].map((id, i) => ({ id, classId: "wizard", ...(i >= 3 && i < 5 ? { prepared: true } : {}) })) });
  const grown = LevelUp.apply(b, catalogs, {}), after = finish(grown.sheet);
  const limit = deriveSheet(after.build, catalogs).spellcasting.classes.wizard.prepared;
  assert.equal(after.build.spells.filter(v => v.prepared).length, limit, "a builder's wizard with places open has them filled");
  assert.match(grown.lines.join(" · "), new RegExp("Ready to cast \\(" + limit + " of " + limit + "\\)"));
});

for (const cls of ["Cleric", "Druid", "Paladin"]) test(`${cls}: every place the prepared limit gives is filled at each level, also when the casting score rises`, () => {
  let s = quickHero(cls); const id = cls.toLowerCase();
  for (const step of LevelUp.walk(s, catalogs, 9)) {
    s = step.sheet;
    const c = HeroSpells.derivedOf(s, catalogs).spellcasting.classes[id];
    if (!c || !c.prepared) continue;
    const always = new Set(HeroSpells.derivedOf(s, catalogs).spells.filter(x => x.alwaysPrepared).map(x => x.id));
    assert.equal(s.casting.spells.filter(v => v.prepared && !always.has(v.id)).length, c.prepared, `${cls} ${s.level}: ${c.prepared} ready`);
    assert.doesNotMatch(LevelUp.note("Test Hero", step.plan, []), /spellbook also holds/);
  }
});

// ---- a hand-filled hero of two classes: each attack row follows the ability it uses, and no other
const TWO = { id: "hero-two", name: "Two", cls: "Fighter 3 / Wizard 3", classes: [{ classId: "fighter", level: 3 }, { classId: "wizard", level: 3 }], level: 6, hp: 48, hpMax: 48, hitDice: "3d10 + 3d6", ac: 18, speed: 30,
  abil: { str: 14, dex: 15, con: 15, int: 19, wis: 11, cha: 11 }, saves: { str: true, con: true }, skills: { Athletics: 1, Arcana: 1 }, spellAbil: "int",
  attacks: [{ name: "Longsword (one hand)", hit: 5, dmg: "1d8+4 slashing" }, { name: "Longsword (two hands)", hit: 5, dmg: "1d10+2 slashing" }, { name: "Light Crossbow", hit: 5, dmg: "1d8+2 piercing" }, { name: "Fire Bolt", hit: 7, dmg: "2d10 fire" }],
  features: "Fighting Style: Dueling\nSecond Wind\nAction Surge\nChampion\nArcane Recovery\nSchool of Evocation", spells: "Spell slots: 4 level 1, 2 level 2.", inventory: "", notes: "" };
test("Strength +2 on a fighter and wizard: the longsword rows gain attack and damage, the crossbow and the cantrip stay", () => {
  const done = LevelUp.apply(TWO, catalogs, { classId: "fighter", picks: { asi: { asi: { str: 2 } } } });
  assert.deepEqual(done.sheet.attacks.map(a => [a.name, a.hit, a.dmg]), [["Longsword (one hand)", 6, "1d8+5 slashing"], ["Longsword (two hands)", 6, "1d10+3 slashing"], ["Light Crossbow", 5, "1d8+2 piercing"], ["Fire Bolt", 7, "2d10 fire"]]);
  // Dexterity +2 moves the crossbow and leaves the longsword; Intelligence +2 moves the cantrip's attack only
  const dex = LevelUp.apply(TWO, catalogs, { classId: "fighter", picks: { asi: { asi: { dex: 2 } } } }).sheet.attacks.map(a => [a.hit, a.dmg]);
  assert.deepEqual(dex, [[5, "1d8+4 slashing"], [5, "1d10+2 slashing"], [6, "1d8+3 piercing"], [7, "2d10 fire"]]);
  const int = LevelUp.apply({ ...TWO, abil: { ...TWO.abil, int: 18 } }, catalogs, { classId: "fighter", picks: { asi: { asi: { int: 2 } } } }).sheet.attacks.map(a => [a.hit, a.dmg]);
  assert.deepEqual(int, [[5, "1d8+4 slashing"], [5, "1d10+2 slashing"], [5, "1d8+2 piercing"], [8, "2d10 fire"]]);
});

// ---- what a level gives to the speed, Armor Class and hit points written on a hand-filled sheet
test("a barbarian's speed is 40 from level 5, a monk's grows with Unarmored Movement, and each is added once", () => {
  const barbarian = { id: "hero-bar", name: "Bar", cls: "Barbarian 4", classes: [{ classId: "barbarian", level: 4 }], level: 4, hp: 45, hpMax: 45, hitDice: "4d12", ac: 15, speed: 30,
    abil: { str: 20, dex: 15, con: 17, int: 9, wis: 11, cha: 11 }, attacks: [{ name: "Greataxe", hit: 7, dmg: "1d12+5 slashing" }, { name: "Handaxe", hit: 7, dmg: "1d6+5" }], features: "Rage\nPath of the Berserker: Frenzy\nUnarmored Defense" };
  const five = LevelUp.apply(barbarian, catalogs, {});
  assert.equal(five.sheet.speed, 40); assert.ok(five.lines.includes("Speed 30 → 40 feet"), five.lines.join(" | "));
  assert.ok(five.lines.includes("Greataxe: attack +7 → +8") && five.lines.includes("Handaxe: attack +7 → +8"), "every row that moved is named: " + five.lines.join(" | "));
  assert.equal(LevelUp.apply(five.sheet, catalogs, {}).sheet.speed, 40, "level 6 adds nothing more");
  assert.equal(LevelUp.apply({ ...barbarian, speed: 25 }, catalogs, {}).sheet.speed, 35, "added to the speed the sheet has (a small folk's 25)");
  const speeds = [30, ...LevelUp.walk(quickHero("Monk"), catalogs, 18).map(s => s.sheet.speed)];
  assert.deepEqual([1, 2, 5, 6, 9, 10, 13, 14, 17, 18].map(l => speeds[l - 1]), [30, 40, 40, 45, 45, 50, 50, 55, 55, 60]);
  assert.equal(LevelUp.walk(quickHero("Fighter"), catalogs, 12).at(-1).sheet.speed, 30);
});

test("a draconic sorcerer: Armor Class 13 + Dexterity and one more hit point a level, for a new quick hero and for one told at its level-up", () => {
  const made = quickHero("Sorcerer"), dex = Math.floor((made.abil.dex - 10) / 2), con = Math.floor((made.abil.con - 10) / 2);
  assert.deepEqual([made.ac, made.hpMax], [13 + dex, 6 + con + 1]);
  const five = LevelUp.walk(made, catalogs, 5).at(-1).sheet;
  assert.equal(five.hpMax, Legacy.hpFor(five.classes, five.abil.con) + 5); assert.equal(five.ac, 13 + Math.floor((five.abil.dex - 10) / 2));
  // an older quick sorcerer: no bloodline on the sheet, Armor Class 10 + Dexterity. Level 2 asks, and the bloodline's numbers come
  const old = { ...made, ac: 10 + dex, hp: 6 + con, hpMax: 6 + con, growth: undefined, features: "Sorcerer: born with magic." };
  const plan = LevelUp.plan(old, catalogs);
  assert.ok(plan.choices.some(c => c.kind === "subclass"));
  const two = LevelUp.apply(old, catalogs, {}).sheet;
  assert.equal(two.growth.subclasses.sorcerer, "draconic-bloodline");
  assert.deepEqual([two.ac, two.hpMax], [13 + dex, Legacy.hpFor(two.classes, two.abil.con) + 2]);
  assert.equal(LevelUp.apply(two, catalogs, {}).sheet.hpMax, Legacy.hpFor([{ classId: "sorcerer", level: 3 }], two.abil.con) + 3);
  // armour typed on the sheet is left alone
  assert.equal(LevelUp.apply({ ...old, ac: 15 }, catalogs, {}).sheet.ac, 15);
});

// ---- a cleric and druid of the Circle of the Moon: healing rows, wild shape words, cantrips and spells already known
const PRIEST = { id: "hero-pri", name: "Pri", cls: "Cleric 3 / Druid 3", classes: [{ classId: "cleric", level: 3 }, { classId: "druid", level: 3 }], level: 6, hp: 45, hpMax: 45, hitDice: "6d8", ac: 18, speed: 30,
  abil: { str: 11, dex: 15, con: 15, int: 11, wis: 19, cha: 11 }, saves: { wis: true, cha: true }, skills: { Insight: 1, Medicine: 1 }, spellAbil: "wis",
  attacks: [{ name: "Mace", hit: 3, dmg: "1d6 bludgeoning" }, { name: "Sacred Flame", hit: 0, dmg: "2d8 radiant", save: { dc: 15, abil: "dex" } }, { name: "Produce Flame", hit: 7, dmg: "2d8 fire" }, { name: "Cure Wounds (heal)", hit: 0, dmg: "1d8+7" }, { name: "Healing Word (heal)", hit: 0, dmg: "1d4+7" }, { name: "Healing Word", hit: 0, dmg: "1d4+2" }],
  features: "Life Domain: Disciple of Life\nCircle of the Moon\nWild Shape", spells: "Spell slots: 4 level 1, 3 level 2, 3 level 3.\nCantrips: Sacred Flame, Guidance, Light, Produce Flame, Druidcraft\nCleric: Bless, Guiding Bolt, Healing Word\nDruid: Entangle, Faerie Fire", inventory: "", notes: "" };
test("Wisdom going up raises the healing rows; a row's (heal) mark is not taken for the spell Heal", () => {
  const done = LevelUp.apply(PRIEST, catalogs, { classId: "cleric", picks: { asi: { asi: { wis: 1, con: 1 } } } });
  assert.deepEqual(done.sheet.attacks.filter(a => /Cure|Healing/.test(a.name)).map(a => a.dmg), ["1d8+8", "1d4+8", "1d4+2"], "a bonus smaller than the modifier was never the modifier: left");
  assert.ok(done.lines.includes("Cure Wounds (heal): 1d8+7 → 1d8+8"), done.lines.join(" | "));
  assert.ok(!done.sheet.casting.spells.some(s => s.id === "heal"), "Heal is a level 6 spell the sheet never named");
  assert.ok(!done.lines.some(l => /\bHeal\b(?!ing)/.test(l)), done.lines.join(" | "));
  // no change of Wisdom, no change of the rows
  assert.deepEqual(LevelUp.apply(PRIEST, catalogs, { classId: "cleric", picks: { asi: { asi: { str: 2 } } } }).sheet.attacks.filter(a => /Cure|Healing/.test(a.name)).map(a => a.dmg), ["1d8+7", "1d4+7", "1d4+2"]);
});
test("a new cantrip is never one the hero has, and what is made ready by default is not ready already through another class", () => {
  for (const classId of ["cleric", "druid"]) {
    const plan = LevelUp.plan(PRIEST, catalogs, { classId }), cantrips = plan.choices.find(c => c.kind === "cantrip"), ready = plan.choices.find(c => c.kind === "prepared");
    const known = ["sacred-flame", "guidance", "light", "produce-flame", "druidcraft"];
    assert.ok(cantrips, classId + " 4 learns a cantrip");
    for (const id of known) assert.ok(!cantrips.options.some(o => o.id === id), classId + ": " + id + " is not offered again");
    assert.ok(!known.includes(cantrips.picked[0]));
    if (ready) for (const id of ["healing-word", "bless", "guiding-bolt", "entangle", "faerie-fire"]) assert.ok(!ready.picked.includes(id), classId + ": " + id + " is ready already");
  }
});
test("a Circle of the Moon druid is told its own wild shape limit: challenge 1, from level 6 a third of the level", () => {
  const moon = (level, features = "Circle of the Moon\nWild Shape") => LevelUp.plan({ ...PRIEST, cls: "Druid " + level, classes: [{ classId: "druid", level }], level, features }, catalogs, {}).scaling.find(s => s.key === "wildShapeMaxCr");
  assert.equal(moon(3), undefined, "level 4 changes nothing for the Moon: still 1");
  assert.equal(moon(7), undefined);
  assert.deepEqual([moon(5).from, moon(5).to], ["1 or lower", "2 or lower"]);
  assert.deepEqual([moon(8).from, moon(8).to], ["2 or lower", "3 or lower"]);
  const land = moon(3, "Circle of the Land\nWild Shape");
  assert.deepEqual([land.from, land.to], ["1/4 or lower", "1/2 or lower"], "any other druid keeps the common limit");
});
test("a spell two classes of a hero both have is one button on the fight card", () => {
  const source = require("node:fs").readFileSync(require("node:path").join(__dirname, "..", "server.js"), "utf8");
  assert.match(source, /const spellList = \(spellDerived \? HeroSpells\.list\(spellDerived, sh\.play, deriveCatalogs\(\)\) : \[\]\)\.filter\(\(s, i, all\) => all\.findIndex\(x => x\.id === s\.id\) === i\);/);
  const sheet = LevelUp.apply(PRIEST, catalogs, { classId: "druid", picks: { prepared: ["healing-word"] } }).sheet, list = HeroSpells.list(HeroSpells.derivedOf(sheet, catalogs), sheet.play, catalogs);
  assert.equal(list.filter(s => s.id === "healing-word").length, 2, "the list itself has it once for each class");
  assert.equal(list.filter((s, i, all) => all.findIndex(x => x.id === s.id) === i).filter(s => s.id === "healing-word").length, 1);
});

test("expertise on quick heroes: a rogue starts with two, is asked for two more at level 6; a bard is asked for two at level 3", () => {
  const rogue = quickHero("Rogue"), twice = s => Object.entries(s.skills).filter(([, v]) => v === 2).map(([n]) => n).sort();
  assert.deepEqual(twice(rogue), ["Perception", "Stealth"]);
  const steps = LevelUp.walk(rogue, catalogs, 6), six = steps.at(-1);
  assert.ok(!steps.slice(0, -1).some(s => s.plan.choices.some(c => c.kind === "expertise")), "nothing is asked again before level 6");
  const asked = six.plan.choices.find(c => c.kind === "expertise");
  assert.ok(asked && asked.count === 2, JSON.stringify(six.plan.choices.map(c => c.kind)));
  assert.equal(twice(six.sheet).length, 4, twice(six.sheet).join(", "));
  const bard = LevelUp.walk(quickHero("Bard"), catalogs, 3), three = bard.at(-1);
  assert.equal(bard[0].plan.choices.some(c => c.kind === "expertise"), false);
  assert.equal(three.plan.choices.find(c => c.kind === "expertise").count, 2);
  assert.equal(twice(three.sheet).length, 2, twice(three.sheet).join(", "));
  for (const n of twice(three.sheet)) assert.ok(Object.keys(quickHero("Bard").skills).includes(n), n + " was a skill the bard already had");
});

// ---- a first level in a new class, taken in the level-up
test("Add a new class: the plan lists the classes a hero could add, and its first level brings that class's features, spells and slots", () => {
  const barbarian = { id: "hero-add", name: "Add", cls: "Barbarian 4", classes: [{ classId: "barbarian", level: 4 }], level: 4, hp: 45, hpMax: 45, hitDice: "4d12", ac: 15, speed: 30,
    abil: { str: 20, dex: 15, con: 17, int: 9, wis: 14, cha: 11 }, saves: { str: true, con: true }, skills: { Athletics: 1 }, attacks: [{ name: "Greataxe", hit: 7, dmg: "1d12+5 slashing" }], features: "Rage\nPath of the Berserker: Frenzy\nUnarmored Defense", spells: "" };
  const own = LevelUp.plan(barbarian, catalogs, {});
  assert.equal(own.adding, undefined); assert.equal(own.adds.length, 11); assert.ok(!own.adds.some(c => c.classId === "barbarian"));
  // a class named without asking to add it changes nothing: the hero's own class grows
  assert.deepEqual([LevelUp.plan(barbarian, catalogs, { classId: "cleric" }).classId, LevelUp.apply(barbarian, catalogs, { classId: "cleric" }).sheet.cls], ["barbarian", "Barbarian 5"]);
  const plan = LevelUp.plan(barbarian, catalogs, { classId: "cleric", add: true });
  assert.deepEqual([plan.classId, plan.classLevel, plan.from, plan.to, plan.adding], ["cleric", 1, 4, 5, true]);
  assert.deepEqual(plan.hp, { die: 8, gain: 8, from: 45, to: 53 }, "the average of a d8 and Constitution +3");
  assert.deepEqual(plan.slots, { from: [], to: ["1st level: 2"] });
  assert.deepEqual(plan.choices.map(c => [c.kind, c.count]), [["subclass", 1], ["cantrip", 3], ["prepared", 3]]);
  assert.match(plan.reminders.join(" "), /does not give the saving throws, armour, weapons or gear/);
  const done = LevelUp.apply(barbarian, catalogs, { classId: "cleric", add: true }), s = done.sheet;
  assert.deepEqual([s.cls, s.level, s.hitDice, s.hpMax, s.spellAbil], ["Barbarian 4 / Cleric 1", 5, "4d12 + 1d8", 53, "wis"]);
  assert.deepEqual(s.classes, [{ classId: "barbarian", level: 4 }, { classId: "cleric", level: 1 }]);
  assert.deepEqual(s.saves, { str: true, con: true }, "the first class's saving throws only");
  assert.equal(s.attacks[0].hit, 8, "level 5: the proficiency bonus is +3");
  assert.match(s.features, /Cleric 1 \(level 5\):/); assert.match(s.features, /Disciple of Life/);
  const derived = HeroSpells.derivedOf(s, catalogs), list = HeroSpells.list(derived, s.play, catalogs);
  assert.deepEqual(Object.keys(derived.spellcasting.classes), ["cleric"]);
  assert.ok(["Sacred Flame", "Cure Wounds", "Healing Word", "Bless"].every(n => list.some(x => x.name === n)), list.map(x => x.name).join(", "));
  assert.deepEqual(BuildSheet.trackers(derived).filter(t => t.group === "slot").map(t => [t.level, t.max]), [[1, 2]]);
  assert.ok(BuildSheet.trackers(derived).some(t => /rage/i.test(t.key)), "and the barbarian's own counters are still there");
  // afterwards both classes are offered, and the new one grows like any other
  const next = LevelUp.plan(s, catalogs, { classId: "cleric" });
  assert.deepEqual([next.classes.map(c => c.classId), next.classId, next.classLevel, next.adds.length], [["barbarian", "cleric"], "cleric", 2, 10]);
  // every class can be added to every quick hero, and to a builder's hero
  for (const cls of Object.keys(kits.KITS)) for (const add of ["fighter", "rogue", "wizard", "warlock", "paladin"]) {
    if (add === cls.toLowerCase()) continue;
    const got = LevelUp.apply(quickHero(cls), catalogs, { classId: add, add: true, force: true }).sheet; // (force: whatever the scores)
    assert.deepEqual(got.classes, [{ classId: cls.toLowerCase(), level: 1 }, { classId: add, level: 1 }], cls + " + " + add);
    assert.ok(HeroSpells.derivedOf(got, catalogs), cls + " + " + add + " is read by the engine");
  }
});
test("Add a new class on a builder's hero: the build takes the first level of the new class and the sheet is derived from it", () => {
  const fighter = LevelUp.walk(built("fighter"), catalogs, 3, finish).at(-1).sheet;
  const plan = LevelUp.plan(fighter, catalogs, { classId: "wizard", add: true });
  assert.deepEqual([plan.kind, plan.classId, plan.classLevel, plan.adding, plan.to], ["build", "wizard", 1, true, 4]);
  const grown = finish(LevelUp.apply(fighter, catalogs, { classId: "wizard", add: true }).sheet);
  assert.deepEqual(grown.classes, [{ classId: "fighter", level: 3 }, { classId: "wizard", level: 1 }]);
  assert.equal(grown.level, 4);
  const derived = HeroSpells.derivedOf(grown, catalogs);
  assert.deepEqual(Object.keys(derived.spellcasting.classes), ["wizard"]);
  assert.ok(derived.spells.some(s => s.level === 0) && derived.spells.some(s => s.level === 1), "cantrips and a spellbook");
  assert.ok(derived.features.some(f => f.name === "Arcane Recovery") && derived.features.some(f => f.name === "Action Surge"));
});

test("Add a new class asks for 13 in the key scores of the class left and the class entered, and says why not in plain words", () => {
  const hero = (cls, abil) => ({ id: "hero-min", name: "Min", cls: cls[0].toUpperCase() + cls.slice(1) + " 3", classes: [{ classId: cls, level: 3 }], level: 3, hp: 20, hpMax: 20, hitDice: "3d8", ac: 12, speed: 30,
    abil: { str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10, ...abil }, saves: {}, skills: { Athletics: 1 }, attacks: [{ name: "Club", hit: 2, dmg: "1d4 bludgeoning" }], features: "Typed", spells: "" });
  const off = (sheet, id) => (LevelUp.plan(sheet, catalogs, {}).adds.find(c => c.classId === id) || {}).off;
  const fighter = hero("fighter", { str: 16, int: 9, wis: 14 });
  assert.equal(off(fighter, "cleric"), undefined, "Strength 16 to leave, Wisdom 14 to enter");
  assert.equal(off(fighter, "wizard"), "Not yet: a Wizard needs Intelligence 13. Your hero has Intelligence 9.");
  assert.equal(off(fighter, "paladin"), "Not yet: a Paladin needs Strength 13 and Charisma 13. Your hero has Strength 16, Charisma 10.");
  assert.equal(off(hero("fighter", { str: 10, dex: 14, wis: 14 }), "cleric"), undefined, "a fighter's Dexterity 13 is enough to leave");
  // the class the hero has: its own key score must be 13 too
  const weak = hero("wizard", { int: 12, wis: 15 });
  assert.equal(off(weak, "cleric"), "Not yet: to learn a second class, a Wizard needs Intelligence 13. Your hero has Intelligence 12.");
  // asked anyway: the plan is the hero's own class, and taking the level is refused with the same words and changes nothing
  const plan = LevelUp.plan(fighter, catalogs, { classId: "wizard", add: true });
  assert.deepEqual([plan.classId, plan.adding], ["fighter", undefined]);
  assert.throws(() => LevelUp.apply(fighter, catalogs, { classId: "wizard", add: true }), { name: "RangeError", message: "Not yet: a Wizard needs Intelligence 13. Your hero has Intelligence 9." });
  assert.deepEqual(LevelUp.apply(fighter, catalogs, { classId: "cleric", add: true }).sheet.classes, [{ classId: "fighter", level: 3 }, { classId: "cleric", level: 1 }]);
  // the sheet's class editor and the hero makers (force) are an adult's choice
  assert.deepEqual(LevelUp.apply(fighter, catalogs, { classId: "wizard", add: true, force: true }).sheet.classes, [{ classId: "fighter", level: 3 }, { classId: "wizard", level: 1 }]);
});

test("the Defense style adds its 1 only in armour: a monk or barbarian with no armour keeps its Armor Class and is told", () => {
  const hero = (cls, ac, abil) => ({ id: "hero-def", name: "Def", cls: cls[0].toUpperCase() + cls.slice(1) + " 3", classes: [{ classId: cls, level: 3 }], level: 3, hp: 24, hpMax: 24, hitDice: "3d8", ac, speed: 30,
    abil: { str: 14, dex: 16, con: 14, int: 10, wis: 14, cha: 10, ...abil }, saves: {}, skills: { Athletics: 1 }, attacks: [{ name: "Club", hit: 4, dmg: "1d4+2 bludgeoning" }], features: "Typed", spells: "" });
  const fight = sheet => LevelUp.apply(sheet, catalogs, { classId: "fighter", add: true, picks: { "fighting-style": ["defense"] } });
  for (const [cls, ac, why] of [["monk", 15, "10 + Dexterity + Wisdom"], ["barbarian", 15, "10 + Dexterity + Constitution"], ["barbarian", 17, "the same with a shield"], ["rogue", 13, "10 + Dexterity: no armour at all"]]) {
    const done = fight(hero(cls, ac));
    assert.equal(done.sheet.ac, ac, cls + " " + ac + ": " + why);
    assert.ok(done.lines.some(l => /Defense adds 1 to Armor Class while your hero wears armour/.test(l)), done.lines.join(" | "));
    assert.equal((done.sheet.growth.options.fighter["fighting-style"] || [])[0], "defense", "the style is still the hero's");
  }
  for (const [cls, ac] of [["rogue", 15], ["barbarian", 16], ["monk", 17], ["cleric", 18]]) { // armour on: studded leather, a breastplate, a typed number, chain mail and shield
    const done = fight(hero(cls, ac));
    assert.equal(done.sheet.ac, ac + 1, cls + " " + ac);
    assert.equal(done.lines.some(l => /while your hero wears armour/.test(l)), false);
  }
});
