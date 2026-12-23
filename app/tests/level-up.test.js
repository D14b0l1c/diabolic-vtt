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
      assert.equal(sheet.hpMax, DIE[cls] + 1 + (level - 1) * (DIE[cls] / 2 + 1 + con) + (con - 1), `${cls} ${level} hit points`);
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
