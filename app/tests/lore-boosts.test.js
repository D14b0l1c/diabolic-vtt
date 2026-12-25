// Run from repository root: node --test app/tests/lore-boosts.test.js
// Lore boosts without a server: the rules (engine/lore-boosts.js) on a small file of their own, what the screen draws of
// them (client/lore-boosts.js), and the file a shipped campaign carries, when the repository has one.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const Lore = require("../engine/lore-boosts.js");
const Screen = require("../client/lore-boosts.js");

const stages = (a, b, c) => [{ stage: "understood", name: "One", words: "First words.", gives: a }, { stage: "practiced", name: "Two", words: "Second words.", gives: b }, { stage: "mastered", name: "Three", words: "Third words.", gives: c }];
const RAW = { version: 1, ready: { books: 2, more: [{ level: 9, books: 3 }] }, practice: { dc: 12 }, mastery: { dc: 15 },
  limits: { abilityPoints: 4, abilityPointsEarly: { belowLevel: 5, most: 2 }, abilityScore: 20, skills: 2 },
  instead: { name: "Research insight", words: "One research check a day with advantage.", gives: [{ kind: "advantage", on: "one research check", uses: 1 }] },
  books: [
    { book: "Red Book", boost: "Red", study: { skills: ["History", "Arcana"], dc: 14 }, stages: stages([{ kind: "skill", from: "rolled" }], [{ kind: "spell", spell: "jump", name: "Jump", uses: "long-rest", minLevel: 5, how: "Jump far." }],
      [{ kind: "ability", choose: ["int", "wis"] }, { kind: "power", name: "Red Word", action: "reaction", uses: { 1: 1, 11: 2 }, how: "Say the word." }]) },
    { book: "Blue Book", boost: "Blue", study: { skills: ["Nature"], dc: 12 }, stages: stages([{ kind: "skill", skill: "Nature" }], [{ kind: "attack", name: "Spark", feet: 60, dice: { 1: "1d8", 5: "2d8" }, type: "lightning", uses: "at-will", how: "Throw a spark." }], [{ kind: "ability", choose: ["dex"] }, { kind: "advantage", on: "checks about weather" }]) },
    { book: "Green Book", boost: "Green", study: { skills: ["Medicine"], dc: 12 }, stages: stages([{ kind: "skill", skill: "Medicine" }], [{ kind: "spell", spell: "light", name: "Light", uses: "at-will", how: "Make light." }], [{ kind: "ability", choose: ["con"] }]) },
    { book: "Gift Book", boost: "Faces", stages: [{ stage: "read", name: "Faces", words: "You know the faces.", gives: [{ kind: "advantage", roll: "form recognition", always: true }] }] }
  ] };
const { data, problems } = Lore.load(RAW);
const hero = (more = {}) => ({ level: 3, score: a => ({ int: 14, wis: 20 })[a] || 10, trained: s => s === "Arcana", bonus: s => (s === "Arcana" ? 4 : 1), ...more });
const pass = (lore, title, more = {}) => Lore.resolve(data, lore, Lore.slug(title), { passed: true, level: 3, ...more }).lore;

test("the file: what is understood is kept, and each mistake is named and leaves the other books standing", () => {
  assert.deepEqual(problems, []);
  assert.deepEqual(data.books.map(b => [b.id, b.stages.length]), [["red-book", 3], ["blue-book", 3], ["green-book", 3], ["gift-book", 1]]);
  const bad = Lore.load({ version: 1, books: [RAW.books[0], { book: "Odd", boost: "Odd", study: { skills: ["History"], dc: 12 }, stages: stages([{ kind: "wish" }], [{ kind: "skill", skill: "History" }], [{ kind: "skill", skill: "History" }]) },
    { book: "No Roll", boost: "x", stages: RAW.books[0].stages }, { book: "Red Book", boost: "again", study: RAW.books[0].study, stages: RAW.books[0].stages }] });
  assert.deepEqual(bad.data.books.map(b => b.book), ["Red Book"]);
  assert.equal(bad.problems.length, 3); assert.match(bad.problems[0], /Odd/); assert.match(bad.problems[1], /study roll/); assert.match(bad.problems[2], /twice/);
  assert.equal(Lore.load({ version: 2, books: [] }).data, null);
  assert.deepEqual([bad.data.practice.dc, bad.data.mastery.dc, bad.data.ready.books], [12, 15, 2], "what a file leaves out has its usual value");
  for (const e of data.books.flatMap(b => b.stages).flatMap(s => s.gives)) assert.ok(Lore.KINDS.includes(e.kind));
});

test("studying: one roll with the best listed skill, a miss waits for a night and is then sure, later stages each wait for a night", () => {
  assert.equal(Lore.studySkill(data.books[0], hero().bonus, hero().trained), "Arcana", "the better bonus");
  assert.equal(Lore.studySkill(data.books[0], () => 2, s => s === "History"), "Arcana", "of equals, one the hero is not trained in");
  let st = Lore.status(data, undefined, "red-book");
  assert.deepEqual([st.stage, st.label, st.can, st.sure, st.dc], [0, "Study this book", true, false, 14]);
  let lore = Lore.resolve(data, undefined, "red-book", { passed: false, skill: "Arcana", level: 3 }).lore;
  st = Lore.status(data, lore, "red-book");
  assert.deepEqual([st.can, st.off], [false, "Not yet. Try again after a long rest."]);
  lore = Lore.rested(lore); st = Lore.status(data, lore, "red-book");
  assert.deepEqual([st.can, st.sure], [true, true]);
  const won = Lore.resolve(data, lore, "red-book", { passed: true, level: 3 });
  assert.equal(won.earned.name, "One"); lore = won.lore;
  st = Lore.status(data, lore, "red-book");
  assert.deepEqual([st.stage, st.label, st.can, st.dc, st.off], [1, "Practice what you learned", false, 12, "Sleep first. After a long rest you can practice what you learned."]);
  lore = Lore.rested(lore);
  assert.equal(Lore.status(data, lore, "red-book").can, true);
  lore = pass(lore, "Red Book"); st = Lore.status(data, lore, "red-book");
  assert.deepEqual([st.label, st.can, st.dc], ["Master it", false, 15]);
  lore = pass(Lore.rested(lore), "Red Book");
  assert.equal(Lore.status(data, lore, "red-book").next, null);
  assert.throws(() => Lore.resolve(data, lore, "red-book", { passed: true }), /already learned everything/);
  // the gift book: read, no roll, no waiting
  st = Lore.status(data, undefined, "gift-book");
  assert.deepEqual([st.label, st.can, st.sure, st.dc], ["Study this book", true, true, 0]);
});

test("what is kept for good: the rolled skill or the notes' fallback, the player's +1, a reward declined, and the campaign's limits", () => {
  // the skill rolled with is one the hero already knows: the campaign's instead, never another skill of the book
  let lore = Lore.resolve(data, undefined, "red-book", { passed: true, skill: "Arcana", level: 3 }).lore;
  let s = Lore.settle(data, lore, "red-book", hero());
  assert.deepEqual([s.writes, s.asks, s.instead], [[], 0, 1]); lore = s.lore;
  assert.deepEqual(Lore.buttons(data, lore, hero()).map(b => [b.key, b.kind, b.max]), [["lore:instead", "edge", 1]]);
  // rolled with a skill the hero does not know: that skill
  s = Lore.settle(data, Lore.resolve(data, undefined, "red-book", { passed: true, skill: "History", level: 3 }).lore, "red-book", hero());
  assert.deepEqual(s.writes, [{ kind: "skill", skill: "History" }]);
  s = Lore.settle(data, pass(lore, "Blue Book"), "blue-book", hero());
  assert.deepEqual(s.writes, [{ kind: "skill", skill: "Nature" }]); lore = s.lore;
  s = Lore.settle(data, pass(lore, "Green Book"), "green-book", hero());
  assert.deepEqual(s.writes, [{ kind: "skill", skill: "Medicine" }]); lore = s.lore;
  // a third skill is over the limit of two
  const full = { rests: 0, ready: [], books: { "blue-book": { stage: 1, got: [{ s: 0, i: 0, as: "skill:Nature" }] }, "green-book": { stage: 1, got: [{ s: 0, i: 0, as: "skill:Medicine" }] }, "red-book": { stage: 1, skill: "History", owed: [{ s: 0, i: 0 }] } } };
  assert.deepEqual([Lore.settle(data, full, "red-book", hero()).writes, Lore.settle(data, full, "red-book", hero()).instead], [[], 1]);
  // the +1 waits for the player; a score of 20 is not offered
  lore = pass(Lore.rested(pass(Lore.rested(lore), "Red Book")), "Red Book");
  s = Lore.settle(data, lore, "red-book", hero());
  assert.deepEqual([s.writes, s.asks], [[], 1]);
  const v = Lore.view(data, s.lore, hero(), () => true).books[0];
  assert.deepEqual(v.choices, [{ stage: 2, index: 0, kind: "ability", ask: "Which one gets +1?", options: [{ value: "int", label: "Intelligence (now 14)" }] }]);
  assert.throws(() => Lore.choose(data, s.lore, "red-book", 2, 0, "wis", hero()), /Choose one from the list/);
  const c = Lore.choose(data, s.lore, "red-book", 2, 0, "int", hero());
  assert.deepEqual(c.write, { kind: "ability", ability: "int" });
  assert.throws(() => Lore.choose(data, c.lore, "red-book", 2, 0, "int", hero()), /nothing to choose/);
  // no thanks: nothing is written, it is not asked again, and it is not listed as something the hero became
  const no = Lore.choose(data, s.lore, "red-book", 2, 0, undefined, hero(), { decline: true });
  assert.deepEqual([no.write, no.declined], [null, true]);
  const after = Lore.view(data, no.lore, hero(), () => true).books[0];
  assert.deepEqual([after.choices, after.earned[2].became], [undefined, []]);
  assert.throws(() => Lore.choose(data, no.lore, "red-book", 2, 0, "int", hero()), /nothing to choose/, "a player cannot take it back");
  assert.deepEqual(Lore.choose(data, no.lore, "red-book", 2, 0, "int", hero(), { dm: true }).write, { kind: "ability", ability: "int" }, "the DM can still give it");
  // a stage taken back and given again owes nothing that was already chosen
  const back = JSON.parse(JSON.stringify(c.lore)); back.books["red-book"].stage = 2;
  const again = Lore.resolve(data, back, "red-book", { passed: true, level: 3 }).lore;
  assert.equal(again.books["red-book"].owed, undefined);
  // below level 5 only two points: with two taken, the next becomes the instead; at level 5 it is a point again
  const two = { rests: 9, ready: [], books: { "red-book": { stage: 3, got: [{ s: 2, i: 0, as: "ability:int" }] }, "blue-book": { stage: 3, got: [{ s: 2, i: 0, as: "ability:dex" }] }, "green-book": { stage: 3, owed: [{ s: 2, i: 0 }] } } };
  assert.equal(Lore.settle(data, two, "green-book", hero()).instead, 1);
  assert.deepEqual([Lore.settle(data, two, "green-book", hero({ level: 5 })).instead, Lore.settle(data, two, "green-book", hero({ level: 5 })).asks], [0, 1]);
});

test("a record that does not fit the file: nothing is drawn of what is not there, a choice there is refused, and nothing throws", () => {
  const odd = { rests: 0, ready: ["gift-book", "gone-book"], books: { "gift-book": { stage: 1, owed: [{ s: 2, i: 5 }, { s: 0, i: 0 }] }, "gone-book": { stage: 2, owed: [{ s: 0, i: 0 }] }, "red-book": { stage: 3, owed: [{ s: 1, i: 0 }, { s: 2, i: 7 }, { s: 2, i: 0 }] } } };
  const v = Lore.view(data, odd, hero(), () => true);
  assert.deepEqual(v.books.map(b => [b.id, (b.choices || []).map(c => [c.stage, c.index])]), [["red-book", [[2, 0]]], ["blue-book", []], ["green-book", []], ["gift-book", []]]);
  assert.throws(() => Lore.choose(data, odd, "gift-book", 2, 5, "int", hero()), /nothing to choose/);
  assert.throws(() => Lore.choose(data, odd, "red-book", 1, 0, "int", hero()), /nothing to choose/, "a spell is not a choice");
  assert.throws(() => Lore.choose(data, odd, "gone-book", 0, 0, "int", hero()), /nothing to choose/);
  assert.doesNotThrow(() => { Lore.buttons(data, odd, hero()); Lore.effects(data, odd); Lore.settle(data, odd, "gift-book", hero()); Lore.settle(data, odd, "gone-book", hero()); Lore.status(data, odd, "gone-book"); });
  // cleaned with the file at hand, the choices that are not there are gone
  const fit = Lore.clean(odd, data);
  assert.deepEqual([fit.books["gift-book"].owed, fit.books["gone-book"].owed, fit.books["red-book"].owed], [undefined, undefined, [{ s: 2, i: 0 }]]);
  assert.deepEqual(Lore.clean(odd).books["gift-book"].owed, [{ s: 2, i: 5 }, { s: 0, i: 0 }], "without the file nothing can be judged");
});

test("a counter's readable name, and what a spell costs when the rulebooks do not list it", () => {
  assert.deepEqual(["lore:spell:jump", "lore:attack:spark", "lore:power:red-word", "lore:edge:blue-book", "lore:instead", "lore:spell:misty-step", "sneak", ""].map(k => Lore.titleOf(data, k)), ["Jump", "Spark", "Red Word", "Blue", "Research insight", "Misty Step", "", ""]);
  const got = Lore.load({ version: 1, books: [{ book: "B", boost: "B", study: { skills: ["History"], dc: 10 }, stages: stages([{ kind: "spell", spell: "absorb-elements", name: "Absorb Elements", uses: "long-rest", action: "reaction", how: "Halve it." }], [{ kind: "spell", spell: "prayer-of-healing", name: "Prayer of Healing", uses: "long-rest", action: "minute", how: "Heal." }], [{ kind: "ability", choose: ["int"] }]) }] });
  assert.deepEqual(got.problems, []);
  assert.deepEqual(Lore.buttons(got.data, { rests: 0, ready: ["b"], books: { b: { stage: 2 } } }, hero()).map(b => [b.key, b.action, b.book]), [["lore:spell:absorb-elements", "reaction", "b"], ["lore:spell:prayer-of-healing", "minute", "b"]]);
  assert.match(Lore.load({ version: 1, books: [{ book: "B", boost: "B", study: { skills: ["History"], dc: 10 }, stages: stages([{ kind: "spell", spell: "light", uses: "at-will", action: "soon", how: "x" }], [{ kind: "ability", choose: ["int"] }], [{ kind: "ability", choose: ["int"] }]) }] }).problems[0], /a spell's action/);
});

test("ready books: a free place is taken at once, a full shelf asks for a swap, and only ready books give their buttons", () => {
  let lore = { rests: 9, ready: [], books: {} };
  for (const t of ["Red Book", "Blue Book", "Green Book"]) { lore = pass(lore, t); lore = pass(lore, t); }
  assert.deepEqual(lore.ready, ["red-book", "blue-book"]);
  assert.equal(Lore.slots(data, 8), 2); assert.equal(Lore.slots(data, 9), 3);
  assert.deepEqual(Lore.buttons(data, lore, hero()).map(b => [b.key, b.kind, b.max, b.off || ""]), [["lore:spell:jump", "spell", 1, "You can cast this at level 5."], ["lore:attack:spark", "strike", 0, ""]]);
  assert.equal(Lore.buttons(data, lore, hero({ level: 5 })).find(b => b.kind === "strike").dice, "2d8", "a cast attack grows with the hero");
  assert.throws(() => Lore.setReady(data, lore, "green-book", { level: 3 }), /You can keep 2 books ready at a time\. Choose one to put away first\./);
  lore = Lore.setReady(data, lore, "green-book", { level: 3, swap: "red-book" });
  assert.deepEqual(lore.ready, ["blue-book", "green-book"]);
  assert.deepEqual(Lore.buttons(data, lore, hero()).map(b => b.key), ["lore:attack:spark", "lore:spell:light"]);
  assert.deepEqual(Lore.setReady(data, lore, "blue-book", { off: true }).ready, ["green-book"]);
  assert.deepEqual(Lore.setReady(data, lore, "red-book", { level: 9 }).ready, ["blue-book", "green-book", "red-book"], "a third place at level 9");
  assert.throws(() => Lore.setReady(data, lore, "gift-book", {}), /Study this book first/);
  // a power's uses follow the hero's level; a narrow advantage is a button, the gift book's is always on
  const all = { rests: 9, ready: ["red-book", "blue-book"], books: { "red-book": { stage: 3 }, "blue-book": { stage: 3 }, "gift-book": { stage: 1 } } };
  assert.deepEqual(Lore.buttons(data, all, hero({ level: 11 })).filter(b => b.kind !== "spell" && b.kind !== "strike").map(b => [b.key, b.kind, b.max, b.cost]), [["lore:power:red-word", "note", 2, "reaction"], ["lore:edge:blue-book", "edge", 0, "free"]]);
  assert.equal(Lore.edgeOn(data, all, "Hero: Form recognition (12)"), true);
  assert.equal(Lore.edgeOn(data, all, "Perception"), false);
  assert.equal(Lore.edgeOn(data, { ...all, books: { "red-book": { stage: 3 } } }, "Form recognition"), false);
  assert.equal(Lore.needsReady(data.books[3], { stage: 1 }), false, "the gift book takes no place");
});

test("the record on a sheet: cleaned, never changed by a saved sheet, and its numbers put back on a save from an older copy", () => {
  assert.equal(Lore.clean({ books: {} }), undefined);
  assert.deepEqual(Lore.clean({ rests: 2, ready: ["red-book", "nope", "blue-book"], books: { "red-book": { stage: 2, got: [{ s: 0, i: 0, as: "skill:History" }, { s: 0, i: 0, as: "gold:99" }], extra: 1 }, "blue-book": { stage: 0 }, "Bad Key!": { stage: 3 } }, junk: true }),
    { rests: 2, ready: ["red-book"], books: { "red-book": { stage: 2, got: [{ s: 0, i: 0, as: "skill:History" }] }, "blue-book": { stage: 0 } } });
  const stored = { id: "h", lore: { rests: 1, ready: [], books: { "red-book": { stage: 1 } }, wrote: { int: 15 } }, abil: { int: 15 }, skills: { History: 1 } };
  assert.deepEqual(Lore.keep({ id: "h", lore: { rests: 0, ready: [], books: { "red-book": { stage: 3 } } } }, stored).lore, stored.lore, "a saved sheet cannot give itself stages");
  assert.equal(Lore.keep({ id: "h", lore: { rests: 0, ready: [], books: { "red-book": { stage: 3 } } } }, { id: "h" }).lore, undefined);
  assert.deepEqual(Lore.keep({ id: "new", lore: stored.lore }, null).lore, stored.lore, "a sheet new to the game brings what it earned");
  // ... but no choice still waiting, and no more ready books than the hero has places for
  const carried = Lore.keep({ id: "new", level: 3, lore: { rests: 4, ready: ["red-book", "blue-book", "green-book", "gone"], books: { "red-book": { stage: 3, owed: [{ s: 2, i: 0 }] }, "blue-book": { stage: 2 }, "green-book": { stage: 2 }, gone: { stage: 2 } } } }, null, data).lore;
  assert.deepEqual([carried.ready, carried.books["red-book"], carried.books["green-book"].stage], [["red-book", "blue-book"], { stage: 3 }, 2]);
  const older = { ...stored, lore: { ...stored.lore, books: { "red-book": { stage: 1, got: [{ s: 0, i: 0, as: "skill:History" }] } } } };
  const late = Lore.mergeSave({ id: "h", abil: { int: 14 }, skills: { History: 0 } }, older, false, true);
  assert.deepEqual([late.abil.int, late.skills.History], [15, 1]);
  const typed = { id: "h", abil: { int: 14 }, skills: { History: 0 } };
  assert.equal(Lore.mergeSave(typed, older, false, false), typed, "a fresh save is what its player typed: nothing is put back");
  const dm = { id: "h", abil: { int: 14 }, skills: { History: 0 } };
  assert.equal(Lore.mergeSave(dm, stored, true, true), dm, "the DM's save is taken as it is");
  const built = Lore.mergeSave({ id: "h", build: { features: [{ id: "feat-a" }] } }, { id: "h", lore: stored.lore, build: { features: [{ id: "feat-a" }, { id: "lore-1-skill", name: "Lore: History" }] } }, false, true);
  assert.deepEqual(built.build.features.map(f => f.id), ["feat-a", "lore-1-skill"]);
});

test("the pop-up words of an earned stage say how it is used", () => {
  const t = Lore.told(data, data.books[0], data.books[0].stages[1], { level: 3, ready: true });
  assert.equal(t.title, "Red: Two");
  assert.deepEqual(t.lines, ["Second words.", "How to use it: press My moves, then Cast Jump. It wakes up when you reach level 5.", "This book is now ready: its powers work."]);
  const full = Lore.told(data, data.books[1], data.books[1].stages[2], { level: 3, ready: false, slots: 2 });
  assert.match(full.lines[1], /^How to use it: before such a roll, press My moves and then the advantage button\./);
  assert.match(full.lines[2], /^You can keep 2 books ready at a time, and you already have 2\./);
  assert.equal(Lore.told(data, data.books[3], data.books[3].stages[0]).title, "Faces");
});

test("the screen: the study row of an opened book, the Lore list, and the pop-ups, with every word written as text", () => {
  const view = Lore.view(data, { rests: 3, ready: ["red-book"], books: { "red-book": { stage: 2, wait: 3, got: [{ s: 0, i: 0, as: "skill:History" }] }, "blue-book": { stage: 1, wait: 9, owed: [{ s: 0, i: 0 }] } } }, hero(), b => b.id !== "green-book");
  view.counted = [{ label: "Cast Jump", max: 1, left: 1, off: "You can cast this at level 5." }, { label: "Red Word", max: 2, left: 1 }];
  const [red, blue, gift] = view.books;
  assert.deepEqual([red.book, blue.book, gift.book], ["Red Book", "Blue Book", "Gift Book"]);
  // the opened book
  const row = Screen.studyHtml([{ heroId: "h1", heroName: "Hero A", book: red }]);
  assert.match(row, /<b>Red<\/b>: 2 of 3 learned/);
  assert.match(row, /<button type="button" class="go" data-lore="study" data-hero="h1" data-book="Red Book">Master it<\/button>/);
  assert.match(row, /The game rolls for you: Arcana \+4, 15 or more\./);
  assert.match(Screen.studyHtml([{ heroId: "h1", heroName: "Hero A", book: blue }]), /Sleep first\. After a long rest you can practice what you learned\./);
  assert.ok(!/data-lore="study"/.test(Screen.studyHtml([{ heroId: "h1", heroName: "Hero A", book: blue }])), "no button while it must wait");
  assert.match(Screen.studyHtml([{ heroId: "h1", heroName: "A", book: gift }, { heroId: "h2", heroName: "B", book: gift }]), /Study this book with A<.*No roll is needed\..*Study this book with B</s);
  assert.match(Screen.studyHtml([{ heroId: "h1", heroName: "Hero A", book: { ...red, stage: 3, next: undefined } }]), /Hero A has learned everything this book teaches\./);
  // the Lore list: the player's has the buttons, another screen's has none, the DM's has its own
  const mine = Screen.listHtml(view, "h1", { mine: true });
  assert.match(mine, /Ready books: 1 of 2\./);
  assert.match(mine, /<b>One\.<\/b> First words\. <i>\(History\)<\/i>/);
  assert.match(mine, /data-lore="away" data-hero="h1" data-book="Red Book">Put away</);
  assert.match(mine, /data-lore="choose" data-hero="h1" data-book="Blue Book" data-stage="0" data-index="0">Choose your skill</);
  assert.match(mine, /Cast Jump: You can cast this at level 5\./); assert.match(mine, /Red Word: 1 of 2 left today\./);
  assert.match(mine, /Press My moves to find these buttons\./);
  const seen = Screen.listHtml(view, "h1", {});
  assert.ok(!/<button/.test(seen)); assert.match(seen, /Next: Master it\./);
  const dm = Screen.listHtml(view, "h1", { dm: true });
  assert.match(dm, /data-lore="set" data-hero="h1" data-book="Red Book" data-stage="3">Give the next stage</);
  assert.match(dm, /data-lore="set" data-hero="h1" data-book="Red Book" data-stage="1">Take one stage back</);
  assert.equal(Screen.listHtml({ ...view, books: [] }, "h1", { mine: true }), "");
  assert.equal(Screen.listHtml(undefined, "h1", { mine: true }), "");
  // the pop-ups
  assert.match(Screen.popHtml({ lines: ["Not yet. Try again after a long rest.", "<b>x</b>"] }), /<p class="gv-does">Not yet\. Try again after a long rest\.<\/p><p class="gv-does">&lt;b&gt;x&lt;\/b&gt;<\/p>.*data-lore="ok">OK</);
  const ask = Screen.chooseHtml("h1", blue, blue.choices[0]);
  assert.match(ask, /Which skill do you want to know well\?/); assert.match(ask, /data-lore="decline" data-hero="h1" data-book="Blue Book" data-stage="0" data-index="0">No thanks</); assert.match(ask, /data-lore="pick" data-hero="h1" data-book="Blue Book" data-stage="0" data-index="0" data-value="Nature">Nature</);
  const swap = Screen.swapHtml(view, "h1", blue);
  assert.match(swap, /You can keep 2 books ready at a time\. Which one do you put away for Blue\?/);
  assert.match(swap, /data-lore="swap" data-hero="h1" data-book="Blue Book" data-swap="Red Book">Red</);
  // a choice that waits is found for this screen's own hero only, and not one already closed
  const heroes = { h1: { ...view, mine: true }, h2: { ...view } };
  const next = Screen.waiting(heroes);
  assert.deepEqual([next.heroId, next.book.book, next.choice.kind], ["h1", "Blue Book", "skill"]);
  assert.equal(Screen.waiting(heroes, new Set([next.key])), null);
  assert.equal(Screen.waiting({ h2: view }), null);
  assert.equal(Screen.waiting({ h1: { ...view, mine: true, fight: true } }), null, "never in the middle of a fight");
});

// ----- the file of a shipped campaign -----
const campaigns = path.join(__dirname, "..", "..", "campaigns");
const shipped = fs.existsSync(campaigns) ? fs.readdirSync(campaigns).filter(c => fs.existsSync(path.join(campaigns, c, "content", "lore-boosts.json"))) : [];
test("a shipped campaign's lore file: every book is understood, is a book of its library, and gives only what the game can apply", { skip: shipped.length ? false : "no campaign in this repository ships content/lore-boosts.json" }, () => {
  const Spells = require("../engine/spell-outcomes.js");
  for (const c of shipped) {
    const raw = JSON.parse(fs.readFileSync(path.join(campaigns, c, "content", "lore-boosts.json"), "utf8")), got = Lore.load(raw);
    assert.deepEqual(got.problems, [], c);
    assert.equal(got.data.books.length, raw.books.length, c + ": every book of the file is kept");
    // nothing the file says is cut short
    raw.books.forEach((b, n) => b.stages.forEach((st, k) => { assert.equal(got.data.books[n].stages[k].words, st.words, b.book); st.gives.forEach((e, i) => { if (e.how) assert.equal(got.data.books[n].stages[k].gives[i].how, e.how, b.book + ": " + (e.name || e.spell)); }); }));
    const library = (JSON.parse(fs.readFileSync(path.join(campaigns, c, "campaign.json"), "utf8")).library || {}).books || [];
    const titles = new Set(library.map(b => b.title.toLowerCase()));
    assert.deepEqual(got.data.books.filter(b => !titles.has(b.book.toLowerCase())).map(b => b.book), [], c + ": books that are not in the library");
    assert.deepEqual(library.filter(b => !Lore.byTitle(got.data, b.title)).map(b => b.title), [], c + ": library books with no boost");
    for (const b of got.data.books) for (const s of b.stages) {
      assert.ok(s.words.length >= 20 && s.words.length <= 320 && !/\bDC\b|\bd20\b|proficien(t|cy) in\b/.test(s.words), `${b.book}, ${s.stage}: plain words (${s.words})`);
      for (const e of s.gives) {
        assert.ok(Lore.KINDS.includes(e.kind), `${b.book}: ${e.kind}`);
        if (e.kind === "skill" && e.skill) assert.ok(Object.hasOwn(Lore.SKILLS, e.skill), `${b.book}: ${e.skill}`);
        if (e.kind === "ability") assert.ok(e.choose.length && e.choose.every(a => Lore.ABIL.includes(a)), `${b.book}: abilities`);
        if (e.kind === "spell") assert.match(e.spell, /^[a-z-]+$/, `${b.book}: ${e.spell}`);
        if (e.kind === "attack") assert.match(Lore.diceOf(e, 1), /^\d+d\d+$/, `${b.book}: ${e.name}`);
      }
    }
    // a hero who has mastered every book: every button is one the hero's card can draw
    const all = { rests: 99, ready: got.data.books.map(b => b.id), books: Object.fromEntries(got.data.books.map(b => [b.id, { stage: b.stages.length }])) };
    const buttons = Lore.buttons(got.data, all, { level: 20 });
    assert.ok(buttons.length >= got.data.books.length - 1, c + ": buttons");
    for (const b of buttons) { assert.ok(["spell", "strike", "note", "edge"].includes(b.kind), b.key); assert.ok(b.label && b.hint && b.cost, b.key); if (b.kind === "spell" && !Spells.outcome(b.spell)) assert.ok(b.say, b.key + ": a spell with no outcome of the table says what to do"); }
  }
});
