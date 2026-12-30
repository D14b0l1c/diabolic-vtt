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
