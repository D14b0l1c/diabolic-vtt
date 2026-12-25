// Run from repository root: node --test app/tests/level-up-view.test.js
// The level-up screen and "Add from the rulebooks" (client/level-up.js): what they draw from the server's plan and lists.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const View = require("../client/level-up.js");
const LevelUp = require("../engine/level-up.js");
const HeroAdd = require("../engine/hero-add.js");
const BuildSheet = require("../engine/build-sheet.js");

const srd = Object.fromEntries(["weapons", "armor", "gear", "tools", "packs", "magic-items", "spells", "feats", "conditions"].map(n => [n, require("../catalogs/srd-5.1/" + n + ".json")]));
const catalogs = BuildSheet.catalogsFor(srd, []);
const hero = (cls, level, extra = {}) => ({ id: "test-hero-1", name: "Test <b>Hero</b>", cls: cls + " " + level, classes: [{ classId: cls, level }], level, hpMax: 20, hp: 20, hitDice: level + "d8",
  abil: { str: 15, dex: 14, con: 13, int: 12, wis: 10, cha: 8 }, skills: { Stealth: 1, Perception: 1 }, attacks: [], features: "", spells: "", ...extra });

test("the level-up screen: what the level gives, every question with its default ticked, and a way to name a path of one's own", () => {
  const plan = LevelUp.plan(hero("rogue", 2), catalogs), picks = Object.fromEntries(plan.choices.map(c => [c.key, c.picked]));
  const html = View.planHtml(plan, picks, {}, [{ name: "Free rules", url: "/srd/rules.pdf" }]);
  assert.match(html, /Test &lt;b&gt;Hero&lt;\/b&gt; reaches <b>level 3<\/b> \(Rogue 3\)/, "a name is text, never markup");
  assert.match(html, /<b>Hit points<\/b> 20 → 26/);
  assert.match(html, /<b>Sneak Attack<\/b> 1d6 → 2d6/);
  assert.match(html, /value="thief" checked/); assert.match(html, /value="assassin">/);
  assert.match(html, /Not in the list\? Write its name/);
  assert.match(html, /Read it in the rulebooks: <a href="\/srd\/rules.pdf" target="_blank" rel="noopener">Free rules<\/a>/);
  // the features of the path that is ticked are shown under it
  assert.match(html, /<b>Fast Hands<\/b>: /);
  assert.match(View.planHtml(plan, { ...picks, subclass: ["assassin"] }, {}, []), /<b>Assassinate<\/b>: /);
});

test("an improvement is two pickers with the default chosen, or a feat from the list or written by hand", () => {
  const plan = LevelUp.plan(hero("fighter", 3, { growth: { subclasses: { fighter: "champion" } } }), catalogs), c = plan.choices.find(x => x.kind === "asi");
  const html = View.choiceHtml(c, c.picked);
  assert.equal((html.match(/data-lv="asi"/g) || []).length, 2);
  assert.match(html, /<option value="str" selected>Strength \(15\)<\/option>/);
  assert.match(html, /value="asi" checked/);
  assert.match(html, /<option value="grappler">Grappler<\/option>/);
  assert.match(View.choiceHtml(c, { feat: { name: "Sentinel \"Stance\"", note: "x" } }), /value="feat" checked[\s\S]*value="Sentinel &quot;Stance&quot;"/);
});

test("a long list is searched: what is ticked stays shown, the rest is narrowed", () => {
  const plan = LevelUp.plan(hero("wizard", 1, { spellAbil: "int" }), catalogs), c = plan.choices.find(x => x.kind === "spell");
  assert.ok(c.options.length > 12);
  const html = View.choiceHtml(c, c.picked, "zzzz");
  assert.equal((html.match(/data-lv="pick"/g) || []).length, c.picked.length);
  assert.equal((html.match(/ checked/g) || []).length, c.picked.length);
  assert.match(html, /type="search" data-lv="filter"/);
});

test("Add from the rulebooks: the list narrows by kind and words, the hero's own things first; the form and what was added are there", () => {
  const sheet = hero("rogue", 5), options = HeroAdd.options(sheet, catalogs);
  const feats = View.found(options.list, "feat", "grap");
  assert.deepEqual(feats.map(o => o.name), ["Grappler"]);
  const features = View.found(options.list, "feature", "");
  assert.ok(features.findIndex(o => o.other) > features.findIndex(o => !o.other), "the paths the hero did not take come after");
  const html = View.addHtml({ ...options, name: "A & B", added: [{ key: "feature:storm-step", kind: "feature", name: "Storm <Step>", uses: { max: 2 } }] }, { kind: "spell", words: "shield", hand: false, said: "" }, []);
  assert.match(html, /It goes on A &amp; B's sheet/);
  assert.match(html, /data-add="spell:shield"/); assert.ok(!/data-add="feat:/.test(html));
  for (const id of ["addKind", "addName", "addNote", "addUses", "addRest", "addLevel", "addHandGo"]) assert.match(html, new RegExp('id="' + id + '"'));
  assert.match(html, /<b>Storm &lt;Step&gt;<\/b> <small>Feature · 2 uses<\/small><\/span><button type="button" class="mini" data-remove="feature:storm-step">Remove<\/button>/);
});

test("the page has the two screens, loads the script before the fight card, and the sheet and the ledger call it", () => {
  const read = f => fs.readFileSync(path.join(__dirname, "..", "client", f), "utf8");
  const page = read("index.html");
  for (const id of ["levelDialog", "levelBody", "levelAuto", "levelGo", "levelClose", "addDialog", "addBody", "addClose"]) assert.match(page, new RegExp('id="' + id + '"'));
  assert.ok(page.indexOf('src="level-up.js"') > 0 && page.indexOf('src="level-up.js"') < page.indexOf('src="fight.js"'));
  assert.match(read("fight.js"), /does === "level" && typeof LevelUpView === "object"/);
  assert.match(read("sheet.js"), /LevelUpView\.decorateSheet\(s\)/);
  assert.match(read("party-ledger.js"), /LevelUpView\.check\(s\)/);
});

test("one of a name: the same thing is not added twice, so removing it takes its line and nothing else", () => {
  const sheet = hero("rogue", 5, { features: "Typed by the player." });
  const once = HeroAdd.add(sheet, catalogs, { kind: "feature", name: "Storm Step", note: "Move far." }).sheet;
  assert.throws(() => HeroAdd.add(once, catalogs, { kind: "feature", name: "storm step" }), /Storm Step is already on this hero|storm step is already on this hero/);
  assert.throws(() => HeroAdd.add(HeroAdd.add(sheet, catalogs, { ref: "feat:grappler" }).sheet, catalogs, { ref: "feat:grappler" }), /already on this hero/);
  const back = HeroAdd.remove(once, catalogs, "feature:storm-step").sheet;
  assert.equal(back.features, "Typed by the player.");
});

test("Add a new class: a small folded line on every hero's level-up, and the new class shown as the one that grows once chosen", () => {
  const one = hero("rogue", 2, { abil: { str: 15, dex: 14, con: 13, int: 14, wis: 10, cha: 8 } }), plan = LevelUp.plan(one, catalogs), picks = p => Object.fromEntries(p.choices.map(c => [c.key, c.picked]));
  const html = View.planHtml(plan, picks(plan), {}, []);
  assert.doesNotMatch(html, /Which class grows\?/, "a hero of one class is not asked which class grows");
  assert.match(html, /<details class="lv-add"><summary>Add a new class<\/summary>/, "folded away: not in a young player's way");
  assert.match(html, /<select data-lv="add" aria-label="The new class"><option value="">\(none: grow Rogue\)<\/option>/);
  assert.equal((/<select data-lv="add"[\s\S]*?<\/select>/.exec(html)[0].match(/<option /g) || []).length, 12, "the eleven other classes and none");
  assert.doesNotMatch(/<select data-lv="add"[\s\S]*?<\/select>/.exec(html)[0], /value="rogue"/);
  // a class the hero's scores do not reach yet is shown, cannot be chosen, and says why in plain words
  assert.match(html, /<option value="bard" disabled>Bard \(not yet\)<\/option>/); assert.match(html, /<option value="wizard">Wizard<\/option>/);
  assert.match(html, /<ul class="lv-off">[\s\S]*<li><b>Bard<\/b>: a Bard needs Charisma 13\. Your hero has Charisma 8\.<\/li>/);
  // chosen: the plan is the new class's first level
  const add = LevelUp.plan(one, catalogs, { classId: "wizard", add: true }), added = View.planHtml(add, picks(add), {}, []);
  assert.match(added, /reaches <b>level 3<\/b> \(Wizard 1\)/);
  assert.match(added, /<details class="lv-add" open>/); assert.match(added, /<option value="wizard" selected>Wizard<\/option>/);
  assert.match(added, /Which class grows\?/); assert.match(added, /value="rogue"> <span><b>Rogue<\/b><small>now level 2<\/small>/);
  assert.match(added, /New cantrips/);
  // the page sends the choice with the preview and with the level
  const source = fs.readFileSync(path.join(__dirname, "..", "client", "level-up.js"), "utf8");
  assert.match(source, /if \(t\.dataset\.lv === "add"\) return t\.value \? load\(plan\.sheetId, t\.value, true\) : load\(plan\.sheetId\);/);
  assert.match(source, /classId: plan\.classId, picks: sent, \.\.\.\(plan\.adding \? \{ add: true \} : \{\}\) \}/);
});

test("while a level is owed a Level up! button stays at the top of the player's screen, and opens the level-up again after Later", () => {
  const source = fs.readFileSync(path.join(__dirname, "..", "client", "level-up.js"), "utf8").replace(/\r/g, "");
  const start = source.indexOf("  function topButton("), body = source.slice(start, source.indexOf("    const x = PartyLedger.xpView(sheet), key", start));
  // run the page's own two functions against a small stand-in for the page
  const made = [], page = { body: { appendChild: e => made.push(e) }, createElement: () => ({ dataset: {}, listeners: {}, addEventListener(n, fn) { this.listeners[n] = fn; } }) };
  const opened = [], env = { document: page, q: sel => made.find(e => "#" + e.id === sel) || null, open: id => opened.push(id), isDM: () => env.dm, dm: false, PartyLedger: { xpView: s => ({ ready: !!s.levelsOwed }) }, told: new Set() };
  const check = new Function(...Object.keys(env), body + "  }\n  return check;")(...Object.values(env));
  check({ id: "hero-1", level: 3 });
  assert.equal(made.length, 0, "no level owed: no button");
  check({ id: "hero-1", level: 3, levelsOwed: 1 });
  assert.deepEqual([made.length, made[0].id, made[0].textContent, made[0].hidden, made[0].dataset.sheet], [1, "levelNow", "Level up!", false, "hero-1"]);
  made[0].listeners.click(); assert.deepEqual(opened, ["hero-1"]);
  check({ id: "hero-1", level: 4 });
  assert.deepEqual([made.length, made[0].hidden], [1, true], "the level taken: the button goes");
  check({ id: "hero-2", level: 2, levelsOwed: 2 });
  assert.deepEqual([made.length, made[0].hidden, made[0].dataset.sheet], [1, false, "hero-2"]);
  check(null); assert.equal(made[0].hidden, true);
  const css = fs.readFileSync(path.join(__dirname, "..", "client", "style.css"), "utf8");
  assert.match(css, /\.level-now \{ position: fixed; top: 8px;[^}]*min-height: 44px;/);
});
