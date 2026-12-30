// Run from repository root: node --test app/tests/monster-files.test.js
"use strict";
// What the monster import reads (client/monster-files.js): the free rules as a PDF, a filled in sheet, pasted text and monster files, and what it
// says to a file it cannot read.
const { test } = require("node:test"), assert = require("node:assert/strict"), fs = require("node:fs"), path = require("node:path");
const Files = require("../client/monster-files.js"), S = require("../engine/monster-statblock.js"), B = require("../client/monster-builder.js");
const app = path.join(__dirname, ".."), blob = file => new Blob([fs.readFileSync(path.join(app, file))]), says = r => r.findings.map(f => f.message).join(" ");
const SRD = require("../catalogs/srd-5.1/monsters.json");

test("every monster of the free rules is found in their PDF, and other things are passed over", async () => {
  const pages = [], r = await Files.read(blob("catalogs/srd-5.1/SRD_CC_v5.1.pdf"), { progress: t => pages.push(t) }), found = new Map(r.monsters.map(m => [m.name, m]));
  assert.deepEqual(SRD.filter(m => !(found.get(m.name) || {}).data).map(m => m.name), []); assert.equal(r.text, ""); assert.match(pages[0], /^Reading page 20 of \d+/);
  const { ac, hp, abilities } = found.get("Goblin").data; assert.deepEqual({ ac, hp, abilities }, (({ ac, hp, abilities }) => ({ ac, hp, abilities }))(SRD.find(m => m.name === "Goblin")));
  assert.ok(r.skipped.includes("Fireball (spell)")); assert.ok(r.monsters.length <= Files.LIMITS.monsters);
});

test("a filled in sheet asks for what is missing, and not for what is written down as none; a blank one is told", async () => {
  const blank = await Files.sheet(), put = (s, [k, v]) => { const lines = s.split("\r\n"), i = lines.findIndex(l => l.startsWith(k + " [") || l.startsWith(k + ":")); assert.ok(i > 0, k); lines[i] += v; return lines.join("\r\n"); };
  const text = [["Name", "Bog Lurker"], ["Size", "large"], ["Kind of creature", "ooze"], ["Armor class", "13"], ["Hit points", "22"], ["Strength", "16"], ["Dexterity", "8"], ["Constitution", "14"], ["Intelligence", "3"], ["Wisdom", "10"], ["Languages", "-"], ["Actions", "Slam. Melee Weapon Attack: +5 to hit, reach 5 ft., one target. Hit: 7 (1d8 + 3) bludgeoning damage."]].reduce(put, blank);
  for (const r of [await Files.read(new Blob([text])), await Files.readText(text)]) {
    assert.equal(r.monsters.length, 1); const [m] = r.monsters, open = B.openGaps(m); assert.equal(m.name, "Bog Lurker"); assert.equal(m.data, null);
    assert.ok(open.some(g => g.path === "/data/abilities/cha")); assert.ok(open.some(g => g.path === "/data/senses")); assert.ok(!open.some(g => g.path === "/data/languages"));
    const done = B.answered(r.monsters, 0, { "/data/abilities/cha": "5" }); assert.equal(done.data.abilities.cha, 5); assert.equal(done.data.size, "Large"); assert.equal(done.data.actions[0].name, "Slam");
  }
  assert.match(says(await Files.read(new Blob([blank]))), /not filled in yet/);
});

test("monster files and pasted stat blocks are read as before", async () => {
  const goblin = SRD.find(m => m.name === "Goblin"), file = JSON.stringify(S.pack([S.check(goblin).data])), r = await Files.read(new Blob([file]));
  assert.deepEqual([r.monsters.map(m => m.name), r.text], [["Goblin"], ""]); assert.deepEqual(r.monsters, S.readFile(file).monsters);
  const pasted = "Moss Imp\nSmall fey, unaligned\nArmor Class 12\nHit Points 7 (2d6)\nSpeed 30 ft.\nSTR DEX CON INT WIS CHA\n8 (-1) 14 (+2) 10 (+0) 10 (+0) 10 (+0) 10 (+0)\nChallenge 1/4 (50 XP)", p = await Files.readText(pasted);
  assert.deepEqual([p.monsters.map(m => m.name), p.text], [["Moss Imp"], pasted]);
});

test("a file of another kind is named for what it is", async () => {
  const said = async x => { const r = await Files.read(x instanceof Blob ? x : new Blob([x])); assert.deepEqual(r.monsters, []); return says(r); };
  assert.match(await said(blob("monster-profiles/banshee.json")), /own profiles.*cannot be brought in/); assert.match(await said("PK\u0003\u0004..."), /word-processor document.*Save it as a PDF or as plain text/);
  assert.match(await said("\u0000\u0001"), /kind of file cannot be read/); assert.match(await said("%PDF-1.7 nothing"), /PDF/); assert.match(await said("x ".repeat(1.1e6)), /at most 2 MB/); assert.match(await said("Dear diary"), /./);
});

// Invented creatures, in the layouts people copy them from.
const LAYOUTS = {
  website: `Cinder Maw
Large fiend (demon), chaotic evil

Armor Class
15 (natural armor)
Hit Points
85 (10d10 + 30)
Speed
40 ft., climb 30 ft.
STR
18 (+4)
DEX
14 (+2)
CON
17 (+3)
INT
6 (-2)
WIS
12 (+1)
CHA
8 (-1)
Saving Throws
DEX +5, CON +6
Skills
Perception +4
Damage Resistances
Cold, Lightning; Bludgeoning, Piercing, and Slashing from Nonmagical Attacks
Damage Immunities
Fire, Poison
Condition Immunities
Poisoned
Senses
Darkvision 120 ft., Passive Perception 14
Languages
Abyssal
Challenge
5 (1,800 XP)
Proficiency Bonus
+3
Magic Resistance. The maw has advantage on saving throws against spells and other magical effects.

Actions
Multiattack. The maw makes two attacks: one with its bite and one with its claws.

Bite. Melee Weapon Attack: +7 to hit, reach 5 ft., one target. Hit: 13 (2d8 + 4) piercing damage plus 7 (2d6) fire damage.

Claws. Melee Weapon Attack: +7 to hit, reach 5 ft., one target. Hit: 11 (2d6 + 4) slashing damage.

Cinder Breath (Recharge 5–6). The maw exhales embers in a 30-foot cone. Each creature in that area must make a DC 14 Dexterity saving throw, taking 24 (7d6) fire damage on a failed save, or half as much damage on a successful one.`,
  quoted: `___
> ## Lantern Wisp
> *Tiny elemental, neutral*
> ___
> - **Armor Class** 14
> - **Hit Points** 13 (3d4 + 6)
> - **Speed** 0 ft., fly 40 ft. (hover)
> ___
>|STR|DEX|CON|INT|WIS|CHA|
>|:---:|:---:|:---:|:---:|:---:|:---:|
>|2 (-4)|18 (+4)|14 (+2)|6 (-2)|12 (+1)|10 (+0)|
> ___
> - **Damage Immunities** fire, poison
> - **Condition Immunities** exhaustion, grappled, prone
> - **Senses** darkvision 60 ft., passive Perception 11
> - **Languages** Ignan
> - **Challenge** 1/2 (100 XP)
> ___
> ***Illumination.*** The wisp sheds bright light in a 10-foot radius.
>
> ### Actions
> ***Touch.*** *Melee Spell Attack:* +6 to hit, reach 5 ft., one creature. *Hit:* 7 (2d6) fire damage.`,
  framed: `{{monster,frame
## Reed Crab
*Small or Medium beast, unaligned*
___
**Armor Class** :: 13 (natural armor)
**Hit Points**  :: 11(2d8 + 2)
**Speed**       :: 20ft., swim 30ft.
___
|  STR  |  DEX  |  CON  |  INT  |  WIS  |  CHA  |
|:-----:|:-----:|:-----:|:-----:|:-----:|:-----:|
|13 (+1)|10 (+0)|12 (+1)|2 (-4)|10 (+0)|3 (-4)|
___
**Senses**    :: passive Perception 10
**Languages** :: —
**Challenge** :: 1/8 (25 XP)
___
***Amphibious.*** The crab can breathe air and water.
:
***Shell.*** It counts as half cover.
### Actions
***Claw.*** *Melee Weapon Attack:* +3 to hit, reach 5 ft., one target. *Hit:* 4 (1d6 + 1) bludgeoning damage, and the target is grappled (escape DC 11).
### Lair Actions
The crab calls the tide.
}}`,
  newer: `Marsh Stalker
Medium Monstrosity, Neutral Evil
AC 14		Initiative +3 (13)
HP 45 (6d8 + 18)
Speed 30 ft., Swim 30 ft.
MOD	SAVE	MOD	SAVE	MOD	SAVE
Str 16 +3 +3 Dex 16 +3 +5 Con 16 +3 +3
Int 7 −2 −2 Wis 12 +1 +1 Cha 8 −1 −1
Skills Stealth +5
Resistances Cold
Immunities Poison; Poisoned
Senses Darkvision 60 ft.; Passive Perception 11
Languages None
CR 2 (XP 450; PB +2)
Traits
Amphibious. The stalker can breathe air and water.
Actions
Multiattack. The stalker makes two Claw attacks.
Claw. Melee Attack Roll: +5, reach 5 ft. Hit: 7 (1d8 + 3) Slashing damage.
Mire Spit (Recharge 5–6). Dexterity Saving Throw: DC 13, each creature in a 15-foot Cone. Failure: 14 (4d6) Acid damage. Success: Half damage.
Bonus Actions
Slink. The stalker takes the Hide action.`
};
const only = async text => { const r = await Files.readText(text); assert.equal(r.monsters.length, 1, says(r)); const [m] = r.monsters; assert.ok(m.data, JSON.stringify(m.findings)); return { ...r, data: m.data, profile: S.compile(m.data).profile }; };

test("a stat block copied from a website, each value on a line of its own, keeps its challenge and has no line in a wrong place", async () => {
  const { data: d, profile: p } = await only(LAYOUTS.website);
  assert.deepEqual([d.name, d.ac, d.hp, d.cr, d.xp, d.abilities.str, d.traits.map(t => t.name)], ["Cinder Maw", 15, 85, "5", 1800, 18, ["Magic Resistance"]]);
  assert.doesNotMatch(JSON.stringify(d), /Proficiency Bonus/); assert.equal(p.attacks[0].extraType, "fire"); assert.ok(p.defenses.resistances.includes("Cold"));
});

test("a stat block out of a homebrew editor is read with its marks, and its lair part is said to be passed over", async () => {
  const { data: d } = await only(LAYOUTS.quoted);
  assert.deepEqual([d.name, d.ac, d.speed, d.cr, d.immunities, d.traits[0].name, d.actions[0].name], ["Lantern Wisp", 14, "0 ft., fly 40 ft. (hover)", "1/2", "fire, poison", "Illumination", "Touch"]);
  const r = await only(LAYOUTS.framed);
  assert.deepEqual([r.data.name, r.data.size, r.data.ac, r.data.hp, r.data.cr, r.data.traits.map(t => t.name), r.data.actions.map(a => a.name)], ["Reed Crab", "Small", 13, 11, "1/8", ["Amphibious", "Shell"], ["Claw"]]);
  assert.match(says(r), /Lair actions.*Reed Crab/); assert.doesNotMatch(JSON.stringify(r.data), /tide/);
});

test("the newer layout can be pasted, and its attacks, saving throws and defenses are played", async () => {
  const { data: d, profile: p } = await only(LAYOUTS.newer);
  assert.deepEqual([d.ac, d.hp, d.cr, d.xp, d.saves, d.resistances, d.immunities, d.conditionImmunities], [14, 45, "2", 450, "DEX +5", "Cold", "Poison", "Poisoned"]);
  assert.deepEqual([p.attacks[0].name, p.attacks[0].fixedDamage, p.attacks[0].damageType, p.statLines[0].attack, p.statLines[0].attacksPerAction, p.statLines[0].saves.dex], ["Claw", "1d8+3", "slashing", 5, 2, 5]);
  const spit = p.powers.find(w => /^Mire Spit/.test(w.name)); assert.deepEqual([spit.save, spit.dc, spit.fixedDamage, spit.damageType, spit.onSave, spit.recharge], ["dex", 13, "4d6", "acid", "half", 5]);
  assert.ok(d.actions.some(a => a.name === "Slink (Bonus Action)"));
});

test("in a PDF a monster whose armor class stands under its label is not left out", async () => {
  const Reader = require("../engine/homebrew-text.js"), r = Reader.find(Reader.linesOf(LAYOUTS.website));
  assert.deepEqual(r.entries.map(e => [e.kind, e.name, (e.data || {}).ac]), [["monster", "Cinder Maw", 15]]);
});
