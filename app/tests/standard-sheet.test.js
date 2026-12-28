// Run from repository root: node --test app/tests/standard-sheet.test.js
// The character sheet in the standard sheet layout: one drawing (client/standard-sheet.js) for the open sheet in a game and for
// the last step of the guided builder; the story boxes it adds to a sheet (client/sheet-sync.js) and how the server keeps them;
// the spells of the Spells page (client/builder-spells.js); and the layout's rules in the style sheet.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const Sheet = require("../client/standard-sheet.js");
const Sync = require("../client/sheet-sync.js");
const { deriveSheet, toLegacySheet } = require("../engine/derive-sheet.js");

const app = path.join(__dirname, "..");
const read = f => fs.readFileSync(path.join(app, f), "utf8").replace(/\r/g, "");
const esc = v => String(v ?? "").replace(/[&<>"]/g, c => "&#" + c.charCodeAt(0) + ";");
const hero = (extra = {}) => ({ id: "hero-001", name: "Aldric", owner: "Player one", cls: "Fighter", race: "Human", level: 3, hp: 9, hpMax: 20, ac: 15, speed: 30,
  abil: { str: 14, dex: 12, con: 13, int: 10, wis: 11, cha: 8 }, saves: { str: true }, skills: { Athletics: 1, Stealth: 2 },
  attacks: [{ name: "Longsword", hit: 5, dmg: "1d8+2 slashing" }], death: { s: 1, f: 0 }, inventory: "rope", ...extra });
const draw = (s, o = {}) => Sheet.html(s, { esc, prof: 2, bonus: k => (k === "skill:Perception" ? 3 : k === "spell" ? 5 : 1), ...o });

test("the fields of the layout: six abilities, eighteen skills in order, five coins, three pages", () => {
  assert.deepEqual(Sheet.ABILS.map(a => a[1]), ["Strength", "Dexterity", "Constitution", "Intelligence", "Wisdom", "Charisma"]);
  assert.equal(Sheet.SKILLS.length, 18);
  assert.deepEqual(Sheet.SKILLS.map(s => s[0]), [...Sheet.SKILLS.map(s => s[0])].sort(), "alphabetical");
  assert.deepEqual(Sheet.COINS.map(c => c[1]), ["CP", "SP", "EP", "GP", "PP"]);
  assert.deepEqual(Sheet.PAGES.map(p => p[1]), ["Sheet", "Story", "Spells"]);
});

test("page 1 has every box of the layout under its plain label", () => {
  const html = draw(hero({ coins: { gp: 12, sp: 3 }, xp: 300, background: "Soldier", alignment: "Neutral good", traits: "Brave" }), { slots: { player: "Player one" } });
  for (const label of ["Character Name", "Class &amp; Level", "Background", "Player Name", "Race", "Alignment", "Experience Points", "Inspiration", "Proficiency Bonus",
    "Saving Throws", "Skills", "Passive Wisdom (Perception)", "Other Proficiencies &amp; Languages", "Armor Class", "Initiative", "Speed", "Hit Point Maximum",
    "Current Hit Points", "Temporary Hit Points", "Hit Dice (total)", "Death Saves", "Successes", "Failures", "Attacks &amp; Spellcasting", "Atk Bonus", "Damage/Type", "Equipment",
    "Personality Traits", "Ideals", "Bonds", "Flaws", "Features &amp; Traits"]) assert.ok(html.includes(label), label);
  for (const [, name] of Sheet.ABILS) assert.ok(html.includes(`<small>${name}</small>`), name);
  for (const [name, abil] of Sheet.SKILLS) assert.ok(html.includes(`${name} <small>(${abil[0].toUpperCase() + abil.slice(1)})</small>`), name);
  assert.match(html, /data-k="background" type="text" value="Soldier"/);
  assert.match(html, /data-c="xp">300</);
  assert.match(html, /<b>GP<\/b><span>12<\/span>/); assert.match(html, /<b>PP<\/b><span>0<\/span>/);
  assert.match(html, /data-c="pp">13</, "ten plus the Perception bonus");
  assert.match(html, /data-skill="Stealth"[^>]*>◆</, "doubled"); assert.match(html, /data-skill="Athletics"[^>]*>●</); assert.match(html, /data-skill="Arcana"[^>]*>○</);
  assert.equal([...html.matchAll(/class="ss-bubble on" data-death-set="s:/g)].length, 1);
  assert.equal([...html.matchAll(/class="ss-bubble" data-death-set="/g)].length, 5);
});

test("page 2 and page 3: the story boxes, and spells only for a hero that casts them", () => {
  const plain = draw(hero());
  for (const label of ["Age", "Height", "Weight", "Eyes", "Skin", "Hair", "Character Appearance", "Character Backstory", "Allies &amp; Organizations", "Additional Features &amp; Traits", "Treasure"]) assert.ok(plain.includes(label), label);
  assert.equal(Sheet.casts(hero()), false);
  assert.deepEqual(Sheet.pages(hero()).map(p => p[0]), ["sheet", "story"]);
  assert.doesNotMatch(plain, /data-sec="spells"/);
  assert.match(plain, /id="addCasting"/, "a hand-filled hero can be given a Spells page");
  const caster = hero({ spellAbil: "wis", cls: "Cleric" });
  assert.deepEqual(Sheet.pages(caster).map(p => p[0]), ["sheet", "story", "spells"]);
  assert.deepEqual(Sheet.pages(hero(), true).map(p => p[0]), ["sheet", "story", "spells"]);
  const html = draw(caster, { page: "spells" });
  for (const label of ["Spellcasting Class", "Spellcasting Ability", "Spell Save DC", "Spell Attack Bonus"]) assert.ok(html.includes(label), label);
  assert.match(html, /data-c="dc">13</, "eight plus the spell attack bonus");
  assert.match(html, /data-sec="sheet" hidden/); assert.match(html, /data-sec="spells">/);
  assert.match(html, /data-sec-pick="spells">Open the Spells page</);
});

test("a sheet from before the new boxes draws them empty, and odd or missing parts do not stop the drawing", () => {
  for (const s of [hero(), { id: "x", name: "Old" }, { id: "x", name: "Old", abil: null, saves: 5, skills: "no", attacks: "no", death: null, coins: "many" }]) {
    const html = draw(s);
    for (const k of Object.keys(Sync.STORY)) assert.equal(html.split(`data-k="${k}"`).length, 2, k);
    assert.match(html, /<textarea data-k="bonds" placeholder=""><\/textarea>/);
    assert.match(html, /data-k="eyes" type="text" value=""/);
    assert.doesNotMatch(html, /undefined|NaN|\[object/);
  }
});

test("everything typed is escaped, in every box", () => {
  const bad = `"><img src=x onerror=alert(1)>`, s = hero({ name: bad, cls: bad, race: bad, hitDice: bad, conditions: bad, inventory: bad, features: bad, spells: bad, notes: bad, spellAbil: "int",
    attacks: [{ name: bad, hit: 1, dmg: bad }], ...Object.fromEntries(Object.keys(Sync.STORY).map(k => [k, bad])) });
  for (const html of [draw(s, { slots: { player: esc(bad) } }), draw({ ...s, classes: [{ classId: "fighter", level: 3 }] })]) assert.equal(html.includes("<img"), false);
  assert.equal(Sheet.spellBook({ levels: [{ level: 1, total: 2, used: 1, key: bad, spells: [{ id: bad, name: bad, prepared: true }] }] }, esc, true).includes("<img"), false);
});

test("the builder's preview: nothing rolls, nothing is removed, and only the story boxes can be typed in", () => {
  const keys = ["traits", "eyes", "backstory"], html = draw(hero({ classes: [{ classId: "fighter", level: 3 }] }), { preview: true, storyKeys: keys });
  assert.match(html, /class="ss ss-preview"/);
  for (const m of html.matchAll(/<button type="button" class="r[^"]*" data-roll="[^"]+"([^>]*)>/g)) assert.match(m[1], /disabled/);
  for (const id of ["addAtk", "hurt", "heal", "hpAmt", "editClasses", "addCasting"]) assert.equal(html.includes(`id="${id}"`), false, id);
  assert.doesNotMatch(html, /data-del=/);
  for (const m of html.matchAll(/<(?:input|textarea|select)\b[^>]*data-k="([^"]+)"[^>]*>/g)) assert.equal(/ disabled/.test(m[0]), !keys.includes(m[1]), m[1]);
});

test("the Spells page lists cantrips, then each level with its slots, its spells and a prepared dot", () => {
  const book = { levels: [{ level: 0, total: 0, used: 0, key: "", spells: [{ id: "light", name: "Light", prepared: true }] },
    { level: 1, total: 4, used: 1, key: "slot:1", spells: [{ id: "bless", name: "Bless", prepared: true, always: true }, { id: "command", name: "Command", prepared: false }] },
    { level: 2, total: 2, used: 2, key: "slot:2", spells: [] }, { level: 3, pact: true, total: 2, used: 0, key: "pact", spells: [] }] };
  const live = Sheet.spellBook(book, esc, true), still = Sheet.spellBook(book, esc, false);
  assert.match(live, /<h4>Cantrips<\/h4>/); assert.match(live, /<h4>Level 1 /); assert.match(live, /Pact magic, level 3/);
  assert.match(live, /Slots Total <b>4<\/b><\/span><span>Slots Expended <b>1<\/b>/);
  assert.match(live, /data-trk-use="slot:1">Use/); assert.match(live, /data-trk-back="slot:1">Undo/);
  assert.match(live, /data-trk-use="slot:2" disabled/, "no slot left"); assert.match(live, /data-trk-back="pact" disabled/, "none spent");
  assert.match(live, /class="ss-prep on" title="Always prepared"[^>]*><\/span><span>Bless</); assert.match(live, /class="ss-prep" title="Not prepared"[^>]*><\/span><span>Command</);
  assert.match(live, /class="ss-prep on" title="A cantrip is always ready"/);
  assert.match(live, /No spells of this level yet/);
  assert.doesNotMatch(still, /data-trk-|data-lookup/, "the builder's preview has no buttons");
  assert.equal(Sheet.spellBook(null, esc, true), ""); assert.equal(Sheet.spellBook({ levels: [] }, esc, true), "");
});

test("the story boxes: optional text with a limit each; a patch may set them and nothing else new", () => {
  assert.deepEqual(Object.keys(Sync.STORY), ["background", "alignment", "traits", "ideals", "bonds", "flaws", "profs", "age", "height", "weight", "eyes", "skin", "hair", "backstory", "allies", "features2", "treasure"]);
  assert.deepEqual(Sync.storyFields({ name: "x" }), {}, "an older sheet has none and gains none");
  assert.deepEqual(Sync.storyFields(null), {}); assert.deepEqual(Sync.storyFields([]), {});
  assert.deepEqual(Sync.storyFields({ bonds: "My brother", eyes: "  ", age: 12, hair: "x".repeat(50), flaws: { toString: () => "no" }, other: "left out" }), { bonds: "My brother", hair: "x".repeat(20) });
  const patched = Sync.applyPatch(hero(), { bonds: "My brother", eyes: "green" });
  assert.deepEqual([patched.bonds, patched.eyes], ["My brother", "green"]);
  assert.deepEqual(Sync.buildPatch({ ...hero(), ideals: "Honor" }, ["ideals", "treasure"]), { ideals: "Honor", treasure: "" });
  assert.throws(() => Sync.applyPatch(hero(), { nickname: "x" }), /Unknown sheet field/);
  assert.equal(Sync.pathOf("backstory", { build: {} }), "backstory");
  // an update from the server reaches an open sheet's story boxes, except the one being typed in
  const merged = Sync.mergeOpen({ ...hero(), bonds: "typing..." }, { ...hero(), bonds: "old", ideals: "Honor" }, ["bonds"]);
  assert.deepEqual([merged.bonds, merged.ideals], ["typing...", "Honor"]);
});

test("the server keeps the story boxes of a sheet, cut to their limits, and an older saved sheet is left as it was", () => {
  const src = read("server.js"), start = src.indexOf("function cleanSheet(a) {"), body = src.slice(start, src.indexOf("\nfunction healSheet", start));
  assert.match(body, /Object\.assign\(s, require\("\.\/client\/sheet-sync\.js"\)\.storyFields\(a\)\);/);
  assert.ok(body.indexOf("storyFields(a)") < body.indexOf("if (a.build != null)"), "before a build is worked out: the build's own background and proficiencies win");
});

test("a built hero's background and its other proficiencies and languages come from the build", () => {
  const levels = n => Array.from({ length: n }, () => ({ classId: "rogue" }));
  const build = { version: 1, ruleset: "5e-2014", race: { id: "human", choices: { language: ["Elvish"] } }, backgroundId: "acolyte", background: { languages: ["Giant", "Dwarvish"] },
    baseAbilities: { str: 10, dex: 15, con: 12, int: 10, wis: 10, cha: 10 }, advancement: levels(1), subclasses: {} };
  const legacy = toLegacySheet(deriveSheet(build), build), lines = legacy.profs.split("\n");
  assert.equal(legacy.background, "Acolyte");
  assert.match(lines[0], /^Languages: Common, Elvish/); assert.ok(lines.some(l => /^Armor: light armor$/.test(l))); assert.ok(lines.some(l => /^Weapons: simple weapons, /.test(l)));
  assert.ok(lines.some(l => /^Tools: thieves tools$/.test(l)), legacy.profs);
  assert.ok(legacy.profs.length <= Sync.STORY.profs);
});

test("one drawing for both places, and the layout reflows by the room it has", () => {
  const sheet = read("client/sheet.js"), builder = read("client/builder.js"), css = read("client/style.css"), html = read("client/index.html");
  assert.match(sheet, /\$\("#sheetBody"\)\.innerHTML = StandardSheet\.html\(s, \{/);
  assert.match(builder, /return StandardSheet\.html\(s, \{ esc, preview: true, storyKeys: storyKeys\(\),/);
  assert.match(builder, /<div class="bd-sheet">\$\{sheetPreview\(\)\}<\/div>/, "the last step of the builder shows the sheet");
  assert.match(builder, /Object\.assign\(sheet, B\.story\);/, "what was typed there is saved with the character");
  assert.equal((sheet + builder).includes("data-sec=\"overview\""), false, "no second drawing of the sheet is left");
  // one column by default; three columns of the page where the sheet itself is wide enough, whatever the window is
  assert.match(css, /\.ss \{ container-type: inline-size;/);
  assert.match(css, /\.ss-cols \{ display: grid; grid-template-columns: minmax\(0, 1fr\); gap: 10px; \}/);
  assert.match(css, /@container \(min-width: 900px\) \{\n  \.ss-cols \{ grid-template-columns: [^;]+; grid-template-rows: auto 1fr; grid-template-areas: "abil combat traits" "abil attacks features"; \}/);
  assert.match(css, /body\.sheet-wide:not\(\.dm\) #sidePanel #sheet:not\(\[hidden\]\) \{ position: fixed; inset: 0;/, "a player's Full page");
  assert.match(css, /\.ss-tabs button \{ flex: 1; min-height: 44px;/, "big tabs to tap");
  // the printable copy is a plain link somebody clicks, written once in the page
  assert.match(html, /<a id="printableSheet" href="https:\/\/[^"]+\.pdf" target="_blank" rel="noopener noreferrer" hidden>Printable sheet<\/a>/);
  assert.match(sheet, /const printable = \(\$\("#printableSheet"\) \|\| \{\}\)\.href;/);
});

test("a healing row has no Hit button and its dice say Heal; a feature's dice have no Hit button; a weapon keeps both", () => {
  assert.deepEqual(["Cure Wounds (heal)", "Healing Word", "Mass Cure Wounds", "Prayer of Healing", "Potion (heals 2d4+2)", "Sneak Attack (once a turn)", "Divine Smite", "Longsword", "Healing Blade", "Guiding Bolt"].map(name => Sheet.rowKind({ name })),
    ["heal", "heal", "heal", "heal", "heal", "extra", "extra", "", "", ""]);
  assert.equal(Sheet.rowKind(null), "");
  const page = draw(hero({ attacks: [{ name: "Longsword", hit: 5, dmg: "1d8+2 slashing" }, { name: "Cure Wounds (heal)", hit: 0, dmg: "1d8+7" }, { name: "Sneak Attack (once a turn)", hit: 0, dmg: "5d6" }] }));
  assert.match(page, /data-roll="atk:0">Hit<\/button><button type="button" class="r" data-roll="dmg:0">Dmg</);
  assert.doesNotMatch(page, /data-roll="atk:1"/); assert.match(page, /title="No attack roll: it heals\.">–<\/button><button type="button" class="r" data-roll="dmg:1">Heal</);
  assert.doesNotMatch(page, /data-roll="atk:2"/); assert.match(page, /title="No attack roll: it is added to a hit\.">–<\/button><button type="button" class="r" data-roll="dmg:2">Dmg</);
});

test("in a game: a healing roll is called healing, Delete stands apart from Close and asks first, and a roll's pop-up shows over the full-page sheet", () => {
  const sheet = read("client/sheet.js"), css = read("client/style.css");
  assert.match(sheet, /StandardSheet\.rowKind\(s\.attacks\[i\]\) === "heal" \? " healing" : " damage"/);
  assert.match(sheet, /"No attack roll: it heals\. Press Heal\."/);
  // Delete is the first of the sheet's buttons and Close the last, with room between them
  const tools = /const tools = `<div class="sh-tools">([\s\S]*?)<\/div>`;/.exec(sheet)[1], buttons = [...tools.matchAll(/id="(\w+)"/g)].map(m => m[1]);
  assert.equal(buttons[0], "delSheet"); assert.equal(buttons.at(-1), "closeSheet"); assert.ok(buttons.length >= 4);
  assert.match(css, /\.sh-tools \.sh-del \{ margin-right: 28px; \}/);
  assert.match(sheet, /t\.id === "delSheet" && confirm\(`Are you sure you want to delete \$\{s\.name\}\?/);
  // the pop-up is moved to the page itself while the sheet covers it, and back afterwards
  assert.match(css, /body > #toast \{ position: fixed; z-index: 60; \}/);
  assert.ok(60 > Number(/body\.sheet-wide:not\(\.dm\) #sidePanel #sheet:not\(\[hidden\]\) \{ position: fixed; inset: 0; z-index: (\d+);/.exec(css)[1]));
  const body = { kids: [], classList: { on: new Set(), toggle(n, v) { v ? this.on.add(n) : this.on.delete(n); } }, appendChild(n) { n.parentNode = body; } };
  const map = { insertBefore(n) { n.parentNode = map; } }, pop = { parentNode: map, nextSibling: null };
  const sheetWide = new Function("document", /function sheetWide\(on\) \{[\s\S]*?\n\}/.exec(sheet)[0] + "; return sheetWide;")({ body, getElementById: id => (id === "toast" ? pop : null) });
  sheetWide(true); assert.equal(pop.parentNode, body); assert.ok(body.classList.on.has("sheet-wide"));
  sheetWide(true); assert.equal(pop.parentNode, body);
  sheetWide(false); assert.equal(pop.parentNode, map); assert.ok(!body.classList.on.has("sheet-wide"));
  sheetWide(false); assert.equal(pop.parentNode, map);
});
