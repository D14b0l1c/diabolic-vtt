// Run from repository root: node --test app/tests/lore-boosts-server.test.js
// Lore boosts on a live server with a small campaign of its own (content/lore-boosts.json, engine/lore-boosts.js and
// engine/lore-play.js): a book is found and studied, a roll that passes and one that fails, the try after a long rest, the
// limit of ready books, every kind of boost changing a roll or giving a button that counts down, and the record outliving a
// save, a restart, a level and a sheet edit, for a hero of the builder and a hand-filled one. Nothing here needs a shipped campaign.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const Options = require("../engine/class-options-2014.js");
const { HALL, fixture, sheet, until } = require("./darkness-kit");
const { actionHeaders, fetchTimed, forgetDM } = require("./server-test-kit");

const spell = (id, name, uses, more = {}) => ({ kind: "spell", spell: id, name, uses, how: name + " is cast.", ...more });
const shelf = (book, boost, dc, a, b, c, skills = ["History", "Religion"]) => ({ book, boost, study: { skills, dc }, stages: [
  { stage: "understood", name: boost + " one", words: boost + ": the first words.", gives: a }, { stage: "practiced", name: boost + " two", words: boost + ": the second words.", gives: b },
  { stage: "mastered", name: boost + " three", words: boost + ": the third words.", gives: c }] });
// practice always fails its first roll (30) and so is earned by the sure try after a rest; mastery always passes (1)
const LORE = { version: 1, title: "Lore", ready: { books: 2, more: [{ level: 9, books: 3 }] }, practice: { dc: 30 }, mastery: { dc: 1 },
  limits: { abilityPoints: 4, abilityPointsEarly: { belowLevel: 5, most: 2 }, abilityScore: 20, skills: 2 },
  instead: { name: "Research insight", words: "Once each day you can roll one research check with advantage.", gives: [{ kind: "advantage", on: "one research check", uses: 1 }] },
  books: [
    shelf("Book 1", "Keeper", 1, [{ kind: "skill", skill: "History" }], [spell("misty-step", "Misty Step", "long-rest")],
      [{ kind: "ability", choose: ["int", "wis"] }, { kind: "advantage", on: "checks about old writing" }, { kind: "power", name: "Old Oath", action: "bonus", uses: { 1: 1, 11: 2 }, how: "A friend rolls again." }]),
    shelf("Book 2", "Ember", 1, [{ kind: "skill", from: "rolled" }], [{ kind: "attack", name: "Fire Bolt", feet: 120, dice: { 1: "1d10", 5: "2d10" }, type: "fire", uses: "at-will", how: "Throw fire." }], [{ kind: "ability", choose: ["int"] }], ["Arcana"]),
    shelf("Book 3", "Lantern", 1, [spell("light", "Light", "at-will")], [spell("absorb-elements", "Absorb Elements", "long-rest", { action: "reaction" })], [{ kind: "ability", choose: ["con", "wis"] }]),
    shelf("Book 4", "Stone", 30, [{ kind: "skill", skill: "Religion" }], [spell("jump", "Jump", "long-rest")], [{ kind: "ability", choose: ["str"] }], ["History"]),
    shelf("Book 5", "Guide", 1, [spell("guidance", "Guidance", "at-will")], [spell("dimension-door", "Dimension Door", "long-rest", { minLevel: 7 })], [{ kind: "ability", choose: ["cha"] }]),
    shelf("Book 6", "Third", 1, [{ kind: "skill", skill: "Nature" }], [spell("prayer-of-healing", "Prayer of Healing", "long-rest", { action: "minute" })], [{ kind: "ability", choose: ["dex"] }]),
    { book: "Book 7", boost: "Faces", stages: [{ stage: "read", name: "Faces", words: "You know their five faces.", gives: [{ kind: "advantage", roll: "form recognition", always: true }] }] }
  ] };
const built = (cls, level, abil = { str: 16, dex: 14, con: 14, int: 14, wis: 14, cha: 14 }) => ({ version: 1, ruleset: "5e-2014", race: { id: "human", choices: { language: ["Elvish"] } }, backgroundId: "acolyte", background: { languages: ["Giant", "Dwarvish"] },
  baseAbilities: abil, advancement: Array.from({ length: level }, (_, i) => ({ classId: cls, level: i + 1 })), subclasses: level >= 3 ? { [cls]: Options.srdSubclasses[cls] } : {}, equipment: ["longsword"], spells: [] });
const HAND = sheet("hero-00a", "Hero A", { cls: "Fighter", level: 3, hp: 40, hpMax: 40, abil: { str: 16, dex: 12, con: 14, int: 14, wis: 12, cha: 10 }, skills: { Athletics: 1 } });
const BUILT = sheet("hero-00a", "Hero A", { cls: "fighter", level: 3, hp: 400, hpMax: 400, ac: 30, speed: 30, build: built("fighter", 3) });

// The campaign's files, then a table: Hero A is Player One's (hero: its sheet), Hero B is Player Two's. With dm: false the
// DM's screen sets the scene and leaves. books: the books given to Hero A before play.
async function table(t, { hero = HAND, books = [], dm = true, lore = LORE, things } = {}) {
  const f = await fixture(t, { configuration: null, env: { AUTO_STEP_MS: "100", AUTO_GONE_MS: "300", AUTO_ANSWER_MS: "1200", AUTO_TURN_MS: "1500" } });
  const content = path.join(path.dirname(f.data), "content");
  for (const dir of ["content", "Artwork", "Library"]) fs.mkdirSync(path.join(content, dir), { recursive: true });
  fs.copyFileSync(path.join(content, "Lairs", "images", "00 Start map.png"), path.join(content, "Artwork", "cover.png"));
  for (let n = 1; n <= 7; n++) fs.writeFileSync(path.join(content, "Library", `Book ${n}.md`), `# Book ${n}\n\nWords of book ${n}.\n`);
  fs.writeFileSync(path.join(content, "campaign.json"), JSON.stringify({ version: 1, ruleset: "5e-2014", id: "lore-test", title: "Lore test", features: {},
    library: { books: [1, 2, 3, 4, 5, 6, 7].map(n => ({ title: "Book " + n, cover: "Artwork/cover.png", discovery: n, manuscript: `Library/Book ${n}.md` })) } }));
  if (lore) fs.writeFileSync(path.join(content, "content", "lore-boosts.json"), JSON.stringify(lore));
  if (things) fs.writeFileSync(path.join(content, "content", "map-things.json"), JSON.stringify({ version: 1, ...things }));
  await f.saved(); await f.stop(); forgetDM(f.base); await f.start(); // the campaign's files are read when the server starts
  f.watcher = await f.screen("dm", "Test DM");
  await f.dm({ type: "sheet", owner: "Player One", sheet: hero });
  for (const n of books) await f.dm({ type: "grant", kind: "book", ref: "book " + n, to: ["hero-00a"] });
  if (!dm) { const saved = await f.saved(); await f.stop(); fs.writeFileSync(f.file, JSON.stringify(saved)); forgetDM(f.base); await f.start(); }
  f.one = await f.screen("player", "Player One", "hero-00a");
  f.two = await f.screen("player", "Player Two", "hero-00b");
  f.send = async (a, screen = f.one) => {
    const r = await fetchTimed(f.base + "/api/action", { method: "POST", headers: await actionHeaders(f.base, "player", screen.name), body: JSON.stringify({ who: screen.name, role: "player", connection: screen.id, ...a }) });
    return r.status === 200 ? r.json() : { status: r.status, text: r.status === 204 ? "" : await r.text() };
  };
  f.settle = async () => { if (dm) await f.sync(f.watcher, f.one, f.two); else { const n = f.one.messages.length; await f.send({ type: "chat", text: "mark " + n }); await until("the screen is up to date", () => f.one.messages.some(m => m.type === "chat" && m.entry.text === "mark " + n)); } };
  f.study = async (n, screen = f.one, heroId = "hero-00a") => { const out = await f.send({ type: "loreStudy", heroId, book: "Book " + n }, screen); await f.settle(); return out; };
  f.hero = (screen = f.one, id = "hero-00a") => screen.state().sheets.find(s => s.id === id);
  f.lore = (screen = f.one, id = "hero-00a") => ((screen.state().lore || {}).heroes || {})[id];
  f.book = (n, screen = f.one) => f.lore(screen).books.find(b => b.book === "Book " + n);
  f.rolls = () => f.one.messages.filter(m => m.type === "chat" && m.entry.roll).map(m => m.entry);
  f.said = () => [...f.one.hello.state.chat, ...f.one.messages.filter(m => m.type === "chat").map(m => m.entry)].map(e => e.text || "");
  f.rest = async (id = "hero-00a") => { if (dm) await f.dm({ type: "sheetRest", id }); else await f.send({ type: "sheetRest", id }); await f.settle(); };
  f.tokenOf = id => f.one.state().tokens.find(k => k.sheetId === id);
  f.card = async targetId => { await f.settle(); return (await f.send({ type: "fightCard", targetId: targetId || f.tokenOf("hero-00a").id })).card; };
  f.do = async (key, targetId) => { const out = await f.send({ type: "fightDo", targetId: targetId || f.tokenOf("hero-00a").id, key }); await f.settle(); return out; };
  f.loreKeys = card => card.choices.filter(c => /^power:lore:/.test(c.key));
  // all three stages of a book: the study roll passes, practice fails once and is sure after a night, mastery passes
  f.master = async n => {
    assert.equal((await f.study(n)).passed, true, "understood");
    await f.rest(); assert.equal((await f.study(n)).passed, false, "the practice roll cannot reach 30");
    await f.rest(); assert.equal((await f.study(n)).passed, true, "practiced, with no roll");
    await f.rest(); assert.equal((await f.study(n)).passed, true, "mastered");
  };
  await f.settle();
  return f;
}

test("a studied book: a roll that passes gives the first boost, and the skill it teaches changes the hero's next roll", async t => {
  const f = await table(t, { books: [1, 4] });
  // before: the book in hand is on the hero's Lore list with its button, and History is untrained
  assert.deepEqual([f.book(1).stage, f.book(1).next.label, f.book(1).next.can, f.book(1).next.roll], [0, "Study this book", true, "History +2, 1 or more"]);
  assert.equal(f.hero().skills.History || 0, 0);
  const out = await f.study(1);
  assert.equal(out.passed, true);
  assert.equal(out.pop.title, "Keeper: Keeper one");
  assert.match(out.pop.lines[0], /^You rolled \d+ with History\. You needed 1 or more\. You did it!$/);
  assert.ok(out.pop.lines.includes("Keeper: the first words.") && out.pop.lines.includes("Hero A now knows History well."), out.pop.lines.join(" | "));
  const roll = f.rolls().find(e => e.label === "Hero A: History to study Book 1 (1 or more)");
  assert.ok(roll, "the study roll is the game's own, shown like every roll"); assert.equal(roll.roll.expr, "1d20+2");
  assert.equal(f.hero().skills.History, 1, "written on the sheet");
  assert.deepEqual([f.book(1).stage, f.book(1).earned[0].name, f.book(1).earned[0].words, f.book(1).earned[0].became], [1, "Keeper one", "Keeper: the first words.", ["History"]]);
  // the proficiency bonus (+2 at level 3) is in the next History roll: the study of another book
  const hard = await f.study(4);
  assert.equal(hard.passed, false);
  assert.equal(f.rolls().find(e => /to study Book 4/.test(e.label)).roll.expr, "1d20+4");
  // the DM sees what was earned: one line for everybody, and the hero's Lore list
  assert.ok(f.said().includes("📖 Hero A understands Book 1 and earns Keeper one."));
  assert.equal(f.lore(f.watcher).books.find(b => b.book === "Book 1").stage, 1);
  // another player is told nothing of this hero's list, and cannot study with it
  assert.equal(f.lore(f.two), undefined);
  assert.equal((await f.send({ type: "loreStudy", heroId: "hero-00a", book: "Book 1" }, f.two)).status, 403);
});

test("a roll that fails: not yet, no second try the same day, and after a long rest it succeeds with no roll", async t => {
  const f = await table(t, { books: [4] });
  const out = await f.study(4);
  assert.equal(out.passed, false);
  assert.match(out.pop.lines[0], /^You rolled \d+ with History\. You needed 30 or more\.$/);
  assert.deepEqual(out.pop.lines.slice(1), ["Not yet. Try again after a long rest.", "Next time it will work for sure, with no roll."]);
  assert.deepEqual([f.book(4).stage, f.book(4).next.can, f.book(4).next.off], [0, false, "Not yet. Try again after a long rest."]);
  const rolls = f.rolls().length, again = await f.study(4);
  assert.equal(again.message, "Not yet. Try again after a long rest."); assert.equal(f.rolls().length, rolls, "nothing is rolled");
  assert.equal(f.hero().skills.Religion || 0, 0);
  await f.rest();
  assert.deepEqual([f.book(4).next.can, f.book(4).next.sure], [true, true]);
  const sure = await f.study(4);
  assert.equal(sure.passed, true); assert.equal(f.rolls().length, rolls, "the sure try rolls nothing");
  assert.equal(sure.pop.lines[0], "This time it works with no roll. You did it!");
  assert.equal(f.hero().skills.Religion, 1);
  // the next stage waits for another night
  assert.deepEqual([f.book(4).next.label, f.book(4).next.can], ["Practice what you learned", false]);
  assert.match((await f.study(4)).message, /^Sleep first\. After a long rest you can practice what you learned\.$/);
});

test("a book not in hand cannot be studied; a campaign without the file has no lore at all", async t => {
  const f = await table(t, { books: [] });
  assert.equal(f.lore(), undefined);
  assert.equal((await f.study(1)).message, "Your hero needs the book in hand to study it.");
  const plain = await table(t, { lore: null, books: [1] });
  assert.equal(plain.lore(), undefined); assert.equal(plain.lore(plain.watcher), undefined);
  const out = await plain.send({ type: "loreStudy", heroId: "hero-00a", book: "Book 1" });
  assert.equal(out.status, 400); assert.match(out.text, /This campaign has no lore boosts/);
  assert.deepEqual(plain.loreKeys(await plain.card()), []);
  assert.equal(plain.hero().lore, undefined);
});

test("two books ready at a time: the third waits, a swap is asked for in plain words, and level 9 has three", async t => {
  const f = await table(t, { books: [3, 5, 1] });
  assert.equal((await f.study(3)).passed, true); assert.equal((await f.study(5)).passed, true);
  assert.deepEqual([f.lore().slots, f.lore().ready, f.book(3).ready, f.book(5).ready], [2, 2, true, true]);
  assert.equal(f.book(1).ready, undefined, "a book whose boosts always work takes no place");
  await f.master(1);
  assert.equal(f.book(1).ready, false, "Book 1 now has a spell and a power, and both places are taken");
  const keys = () => f.card().then(card => f.loreKeys(card).map(c => c.key).sort());
  assert.deepEqual(await keys(), ["power:lore:spell:guidance", "power:lore:spell:light"], "only the ready books give buttons");
  const no = await f.send({ type: "loreReady", heroId: "hero-00a", book: "Book 1" });
  assert.equal(no.status, 400); assert.match(no.text, /You can keep 2 books ready at a time\. Choose one to put away first\./);
  const swap = await f.send({ type: "loreReady", heroId: "hero-00a", book: "Book 1", swap: "Book 3" });
  assert.equal(swap.message, "Book 1 is ready: its powers work now.");
  await f.settle();
  assert.deepEqual([f.book(1).ready, f.book(3).ready, f.book(5).ready], [true, false, true]);
  assert.deepEqual(await keys(), ["power:lore:edge:book-1", "power:lore:power:old-oath", "power:lore:spell:guidance", "power:lore:spell:misty-step"]);
  // at level 9 there is a third place
  const nine = await table(t, { hero: { ...HAND, level: 9 }, books: [3, 5, 6] });
  for (const n of [3, 5]) await nine.study(n);
  await nine.study(6); await nine.rest(); await nine.study(6); await nine.rest(); await nine.study(6);
  assert.deepEqual([nine.lore().slots, nine.lore().ready, nine.book(6).ready], [3, 3, true]);
});

for (const [kind, hero] of [["a hand-filled hero", HAND], ["a hero of the builder", BUILT]]) {
  test(`${kind}: each kind of boost works, counts down, comes back after a night, and outlives a save, a restart, a level and a sheet edit`, async t => {
    const f = await table(t, { hero, books: [1, 2, 3, 7] });
    const int = f.hero().abil.int, wis = f.hero().abil.wis;
    await f.master(1);
    // --- +1 to an ability: the player picks, and the sheet is worked out again ---
    const choice = f.book(1).choices[0];
    assert.deepEqual([choice.kind, choice.ask, choice.options.map(o => o.value)], ["ability", "Which one gets +1?", ["int", "wis"]]);
    const picked = await f.send({ type: "loreChoose", heroId: "hero-00a", book: "Book 1", stage: choice.stage, index: choice.index, value: "int" });
    assert.equal(picked.message, "Hero A gains +1 Intelligence."); await f.settle();
    assert.equal(picked.pop.lines[1], hero.build ? "Everything that uses that ability is worked out again on your sheet." : `Your Intelligence is now ${int + 1}. Numbers you typed yourself stay as you typed them.`);
    assert.deepEqual([f.hero().abil.int, f.hero().abil.wis, f.book(1).choices], [int + 1, wis, undefined]);
    assert.deepEqual(f.book(1).earned[2].became, ["+1 Intelligence"]);
    // 14 became 15: the modifier is still +2, so one more point shows it; Book 2 gives Intelligence again (16: +3)
    await f.master(2);
    assert.equal(f.hero().skills.Arcana, 1, "the skill rolled with (Arcana, the book's only one)");
    const two = f.book(2).choices[0];
    await f.send({ type: "loreChoose", heroId: "hero-00a", book: "Book 2", stage: two.stage, index: two.index, value: "int" }); await f.settle();
    assert.equal(f.hero().abil.int, int + 2);
    // --- a skill and an ability in a roll: Arcana is now +3 (Intelligence 16) +2 (trained) ---
    await f.dm({ type: "grant", kind: "book", ref: "book 6", to: ["hero-00a"] }); await f.settle();
    assert.equal(f.book(6).next.roll, "History +5, 1 or more", "History: +3 and trained");
    // --- once-a-day spell: a button that is used up and comes back after a long rest ---
    let card = await f.card();
    const step = () => card.choices.find(c => c.key === "power:lore:spell:misty-step");
    assert.equal(step().label, "Cast Misty Step"); assert.match(step().sub, /\(once a day\)$/); assert.ok(!step().off);
    assert.match((await f.do("power:lore:spell:misty-step")).message, /can jump up to 30 feet/);
    card = await f.card();
    assert.equal(step(), undefined, "used up: the card no longer offers it");
    assert.equal((await f.do("power:lore:spell:misty-step")).message, "Used today. Sleep to get it back.");
    assert.deepEqual(f.lore().counted.find(c => c.label === "Cast Misty Step"), { label: "Cast Misty Step", max: 1, left: 0 });
    // --- a power applied by hand: said to everybody, counted ---
    assert.match((await f.do("power:lore:power:old-oath")).message, /Hero A uses Old Oath\. A friend rolls again\./);
    assert.equal((await f.do("power:lore:power:old-oath")).message, "Used today. Sleep to get it back.");
    // --- advantage switched on by hand: the next check is rolled twice, and only that one ---
    assert.equal((await f.send({ type: "loreStudy", heroId: "hero-00a", book: "Book 6" })).passed, true); await f.settle();
    assert.equal(f.rolls().find(e => /to study Book 6/.test(e.label)).roll.adv, null, "not switched on: one die");
    await f.do("power:lore:edge:book-1");
    await f.rest(); // (a night: the edge is put away with every other help, the counters come back, Book 6 may be practiced)
    card = await f.card();
    assert.ok(step() && !step().off, "a long rest gives the spell back");
    assert.ok(card.choices.some(c => c.key === "power:lore:power:old-oath"));
    assert.ok(f.lore().counted.every(c => c.left === c.max), "every counter is full again");
    await f.do("power:lore:edge:book-1");
    await f.study(6);
    const twice = f.rolls().filter(e => /to practice Book 6/.test(e.label)).at(-1);
    assert.equal(twice.roll.adv, "adv"); assert.ok(Number.isInteger(twice.roll.dropped), "two dice, the higher kept");
    // --- a cast attack: no counter, a roll to hit with proficiency and the best of Intelligence, Wisdom and Charisma ---
    await f.dm({ type: "add", map: HALL, url: "", name: "Grumble", kind: "monster", x: 0.275, y: 0.525, hpMax: 300 }); await f.settle();
    const foe = f.one.state().tokens.find(k => k.name === "Grumble"), it = () => f.watcher.state().init[HALL];
    if (!it()) { await f.dm({ type: "initRoll", map: HALL }); await f.settle(); }
    await f.dm({ type: "initFill", map: HALL }); await f.settle(); // the DM rolls for whoever still waits
    for (let i = 0; i < 8 && it().order[it().turn].tokenId !== f.tokenOf("hero-00a").id; i++) { await f.dm({ type: "initNext", map: HALL }); await f.settle(); }
    card = await f.card(foe.id);
    const bolt = card.choices.find(c => c.key === "power:lore:attack:fire-bolt");
    assert.ok(bolt, "the cast attack is offered against a monster: " + JSON.stringify(card)); assert.equal(bolt.sub, "Throw fire.");
    const hits = f.rolls().length;
    await f.do("power:lore:attack:fire-bolt", foe.id);
    const shot = f.rolls().slice(hits).find(e => e.label === "Hero A: Fire Bolt to hit");
    assert.ok(shot, f.rolls().slice(hits).map(e => e.label).join(" | ")); assert.equal(shot.roll.expr, "1d20+5", "proficiency +2 and Intelligence 16 (+3)");
    await f.dm({ type: "initEnd", map: HALL }); await f.settle();
    assert.ok((await f.card(foe.id)).choices.some(c => c.key === "power:lore:attack:fire-bolt"), "no counter: it is offered again");
    // --- the gift book: read with no roll, advantage on the roll it names when it is asked ---
    const gift = await f.study(7);
    assert.equal(gift.passed, true); assert.equal(f.book(7).ready, undefined);
    await f.dm({ type: "encounterRequest", sheetId: "hero-00a", map: HALL, bonus: 0, dc: 12, label: "Form recognition", kind: "check", ability: "int" }); await f.settle();
    const asked = f.one.state().encounterRolls.find(r => r.label === "Form recognition");
    await f.send({ type: "encounterRespond", id: asked.id }); await f.settle();
    const form = f.rolls().find(e => /Form recognition/.test(e.label));
    assert.ok(form, f.rolls().map(e => e.label).join(" | ")); assert.equal(form.roll.adv, "adv");
    await f.dm({ type: "encounterRequest", sheetId: "hero-00a", map: HALL, bonus: 0, dc: 12, label: "Something else", kind: "check", ability: "int" }); await f.settle();
    await f.send({ type: "encounterRespond", id: f.one.state().encounterRolls.find(r => r.label === "Something else").id }); await f.settle();
    assert.equal(f.rolls().find(e => /Something else/.test(e.label)).roll.adv, null, "any other asked roll: one die");

    // --- the record and what it wrote outlive a save and a restart ---
    const before = JSON.stringify([f.hero().lore, f.hero().abil, f.hero().skills.History, f.hero().skills.Arcana]);
    await f.restart(); f.one = await f.screen("player", "Player One", "hero-00a"); f.two = await f.screen("player", "Player Two", "hero-00b"); await f.settle();
    assert.equal(JSON.stringify([f.hero().lore, f.hero().abil, f.hero().skills.History, f.hero().skills.Arcana]), before);
    assert.deepEqual([f.book(1).stage, f.book(2).stage, f.book(7).stage], [3, 3, 1]);
    // --- a sheet saved from an older copy of itself (the form was open while the boosts arrived): nothing is lost ---
    const old = { ...f.hero(), rev: 1, notes: "edited" };
    if (old.build) old.build = { ...old.build, features: (old.build.features || []).filter(x => !String(x.id).startsWith("lore-")) };
    else { old.abil = { ...old.abil, int: int + 1 }; old.skills = { ...old.skills, History: 0, Arcana: 0 }; }
    delete old.lore;
    await f.send({ type: "sheet", sheet: old }); await f.settle();
    assert.equal(f.hero().notes, "edited");
    assert.equal(JSON.stringify([f.hero().lore, f.hero().abil, f.hero().skills.History, f.hero().skills.Arcana]), before, "the sheet edit kept every boost");
    // --- one field changed on the sheet ---
    await f.send({ type: "sheetPatch", id: "hero-00a", patch: { notes: "edited twice" } }); await f.settle();
    assert.equal(JSON.stringify([f.hero().lore, f.hero().abil, f.hero().skills.History, f.hero().skills.Arcana]), before);
    // --- a level gained ---
    const level = f.hero().level;
    await f.dm({ type: "levelUp" }); await f.settle();
    if (f.hero().level === level) { const mine = await f.send({ type: "levelMine", sheetId: "hero-00a", auto: true }); await f.settle(); assert.equal(f.hero().level, level + 1, JSON.stringify(mine)); }
    assert.equal(f.hero().level, level + 1);
    assert.deepEqual([f.hero().abil.int, f.hero().skills.History, f.hero().skills.Arcana], [int + 2, 1, 1], "the level kept what the boosts wrote");
    assert.equal(JSON.stringify(f.hero().lore), JSON.parse(before)[0] === undefined ? undefined : JSON.stringify(JSON.parse(before)[0]));
    assert.deepEqual((await f.card()).choices.filter(c => /^power:lore:/.test(c.key)).map(c => c.key).sort(), ["power:lore:edge:book-1", "power:lore:instead", "power:lore:power:old-oath", "power:lore:spell:misty-step"]);
  });
}

test("the limits: a third skill and a third early ability point become the campaign's instead, with its own once-a-day button", async t => {
  const f = await table(t, { books: [1, 2, 4, 6] });
  await f.study(1); await f.study(2); // History and Arcana: two skills
  assert.deepEqual([f.hero().skills.History, f.hero().skills.Arcana], [1, 1]);
  const third = await f.study(6);
  assert.ok(third.pop.lines.some(l => /^A limit was reached, so Hero A gets Research insight instead\./.test(l)), third.pop.lines.join(" | "));
  assert.equal(f.hero().skills.Nature || 0, 0);
  assert.deepEqual(f.book(6).earned[0].became, ["Research insight"]);
  assert.deepEqual(f.lore().instead, { name: "Research insight", words: "Once each day you can roll one research check with advantage." });
  const card = await f.card(), key = card.choices.find(c => c.key === "power:lore:instead");
  assert.ok(key); assert.match(key.sub, /\(once a day\)$/);
});

test("with no DM: a book found on the shelves is studied by its finder, and a night's rest opens the next stage", async t => {
  const numbers = Array.from({ length: 30 }, (_, i) => i + 1);
  const lore = { ...LORE, practice: { dc: 1 }, books: [...LORE.books.filter(b => b.book === "Book 7"), ...numbers.map(n => shelf("Shelf " + n, "Boost " + n, 1, [{ kind: "skill", skill: "History" }], [spell("jump", "Jump", "long-rest")], [{ kind: "ability", choose: ["int"] }]))] };
  const f = await fixture(t, { configuration: null, env: { AUTO_STEP_MS: "100", AUTO_GONE_MS: "300", AUTO_ANSWER_MS: "1200", AUTO_TURN_MS: "1500" } });
  const content = path.join(path.dirname(f.data), "content");
  for (const dir of ["content", "Artwork", "Library"]) fs.mkdirSync(path.join(content, dir), { recursive: true });
  fs.copyFileSync(path.join(content, "Lairs", "images", "00 Start map.png"), path.join(content, "Artwork", "cover.png"));
  for (const n of numbers) fs.writeFileSync(path.join(content, "Library", `Shelf ${n}.md`), `# Shelf ${n}\n`);
  fs.writeFileSync(path.join(content, "campaign.json"), JSON.stringify({ version: 1, ruleset: "5e-2014", id: "lore-shelves", title: "Lore shelves", features: {},
    library: { books: numbers.map(n => ({ title: "Shelf " + n, cover: "Artwork/cover.png", discovery: n, manuscript: `Library/Shelf ${n}.md` })) } }));
  fs.writeFileSync(path.join(content, "content", "lore-boosts.json"), JSON.stringify(lore));
  fs.writeFileSync(path.join(content, "content", "map-things.json"), JSON.stringify({ version: 1, shelves: { maps: ["00 Start"] }, maps: { "00 Start": numbers.map(n => ({ book: "Shelf " + n, col: 1 + (n % 10), row: 1 + Math.floor(n / 10), hidden: true })) } }));
  const saved = await f.saved(); await f.stop(); fs.writeFileSync(f.file, JSON.stringify(saved)); forgetDM(f.base); await f.start(); // and the DM's screen is gone
  const one = await f.screen("player", "Player One", "hero-00a");
  const send = async a => { const r = await fetchTimed(f.base + "/api/action", { method: "POST", headers: await actionHeaders(f.base, "player", "Player One"), body: JSON.stringify({ who: "Player One", role: "player", connection: one.id, ...a }) }); return r.status === 200 ? r.json() : { status: r.status }; };
  const own = one.state().tokens.find(k => k.sheetId === "hero-00a");
  await send({ type: "move", id: own.id, x: own.x, y: own.y });
  const found = await send({ type: "fightDo", targetId: own.id, key: "trick:search:Investigation" });
  assert.match(found.message, /^You find Shelf \d+!$/, f.output);
  const title = /^You find (Shelf \d+)!$/.exec(found.message)[1];
  const mine = () => ((one.state().lore || {}).heroes || {})["hero-00a"];
  const book = await until("the found book is on the finder's Lore list", () => mine() && mine().books.find(b => b.book === title));
  assert.deepEqual([book.stage, book.held, book.next.label, book.next.can], [0, true, "Study this book", true]);
  const out = await send({ type: "loreStudy", heroId: "hero-00a", book: title });
  assert.equal(out.passed, true);
  await until("the first stage is earned", () => mine().books.find(b => b.book === title).stage === 1);
  assert.match((await send({ type: "loreStudy", heroId: "hero-00a", book: title })).message, /^Sleep first/);
  await send({ type: "sheetRest", id: "hero-00a" });
  await until("the night opens the next stage", () => mine().books.find(b => b.book === title).next.can === true);
  assert.equal((await send({ type: "loreStudy", heroId: "hero-00a", book: title })).passed, true);
  const now = await until("practiced, and ready", () => { const b = mine().books.find(b => b.book === title); return b.stage === 2 && b.ready === true && b; });
  assert.equal(now.earned[1].words, now.boost + ": the second words.");
});

test("a table run by its DM: the DM sets a stage by hand, a player cannot, and nothing else changes", async t => {
  const f = await table(t, { books: [] });
  assert.equal((await f.send({ type: "loreSet", heroId: "hero-00a", book: "Book 3", stage: 1 })).status, 403);
  await f.dm({ type: "loreSet", heroId: "hero-00a", book: "Book 3", stage: 1 }); await f.settle();
  assert.deepEqual([f.book(3).stage, f.book(3).ready, f.book(3).held], [1, true, false]);
  assert.deepEqual(f.loreKeys(await f.card()).map(c => c.key), ["power:lore:spell:light"]);
  await f.dm({ type: "loreSet", heroId: "hero-00a", book: "Book 3", stage: 0 }); await f.settle();
  assert.equal(f.lore(), undefined); assert.equal(f.hero().lore, undefined);
  assert.deepEqual(f.loreKeys(await f.card()), []);
  // a sheet a player sends cannot write a record of its own over the stored one
  await f.send({ type: "sheet", sheet: { ...f.hero(), lore: { rests: 0, ready: [], books: { "book-1": { stage: 3 } } } } }); await f.settle();
  assert.equal(f.hero().lore, undefined);
});

// ----- found by review -----
const fight = async f => {
  await f.dm({ type: "add", map: HALL, url: "", name: "Grumble", kind: "monster", x: 0.275, y: 0.525, hpMax: 300 }); await f.settle();
  await f.dm({ type: "initRoll", map: HALL }); await f.settle(); await f.dm({ type: "initFill", map: HALL }); await f.settle();
  const it = () => f.watcher.state().init[HALL];
  for (let i = 0; i < 8 && it().order[it().turn].tokenId !== f.tokenOf("hero-00a").id; i++) { await f.dm({ type: "initNext", map: HALL }); await f.settle(); }
};

test("a saved record that does not fit the campaign's file: every screen still gets the game, and every action still works", async t => {
  const f = await table(t, { books: [1] });
  const saved = await f.saved();
  saved.sheets.find(x => x.id === "hero-00a").lore = { rests: 0, ready: ["book-7", "no-such-book"], books: { "book-7": { stage: 1, owed: [{ s: 2, i: 5 }] }, "no-such-book": { stage: 2, owed: [{ s: 0, i: 0 }] }, "book-1": { stage: 1, owed: [{ s: 1, i: 0 }, { s: 0, i: 3 }] } } };
  await f.stop(); fs.writeFileSync(f.file, JSON.stringify(saved)); forgetDM(f.base); await f.start();
  f.watcher = await f.screen("dm", "Test DM"); f.one = await f.screen("player", "Player One", "hero-00a"); f.two = await f.screen("player", "Player Two", "hero-00b");
  await f.settle(); // a line of chat reaches every screen: the state is still sent
  assert.deepEqual(f.lore().books.map(b => [b.book, b.stage, b.choices]), [["Book 1", 1, undefined], ["Book 7", 1, undefined]]);
  assert.equal(f.lore(f.watcher).books.length, 2);
  await f.send({ type: "sheetPatch", id: "hero-00a", patch: { notes: "still here" } }); await f.settle();
  assert.equal(f.hero().notes, "still here", "a later action is answered and every screen is told");
  assert.equal(f.hero(f.two) && f.hero(f.two).notes, "still here", "the other player's screen too");
  const no = await f.send({ type: "loreChoose", heroId: "hero-00a", book: "Book 7", stage: 2, index: 5, value: "int" });
  assert.equal(no.status, 400); assert.match(no.text, /There is nothing to choose there\./);
  assert.equal((await f.send({ type: "loreChoose", heroId: "hero-00a", book: "Book 1", stage: 1, index: 0, value: "int" })).status, 400);
  assert.ok((await f.card()).choices.length > 0, "the hero's card is still drawn");
});

test("advantage made ready for one check is used up by a roll the DM asks for, and by nothing but a check", async t => {
  const f = await table(t, { books: [] });
  await f.dm({ type: "loreSet", heroId: "hero-00a", book: "Book 1", stage: 3 }); await f.settle();
  const asked = async label => {
    await f.dm({ type: "encounterRequest", sheetId: "hero-00a", map: HALL, bonus: 0, dc: 12, label, kind: "check", ability: "int" }); await f.settle();
    await f.send({ type: "encounterRespond", id: f.one.state().encounterRolls.find(r => r.label === label).id }); await f.settle();
    return f.rolls().find(e => e.label.includes(label)).roll.adv;
  };
  assert.equal(await asked("Old writing one"), null);
  await f.do("power:lore:edge:book-1");
  assert.equal(await asked("Old writing two"), "adv", "the asked check is rolled twice");
  assert.equal(await asked("Old writing three"), null, "and the advantage is gone with it");
  const again = (await f.card()).choices.find(c => c.key === "power:lore:edge:book-1");
  assert.ok(again && !/put away|rest/i.test(again.label), "the button offers it again, not to put it away: " + JSON.stringify(again));
});

test("the DM takes a stage back and gives it again: nothing is given twice", async t => {
  const f = await table(t, { books: [] });
  const int = f.hero().abil.int;
  await f.dm({ type: "loreSet", heroId: "hero-00a", book: "Book 1", stage: 3 }); await f.settle();
  const c = f.book(1).choices[0];
  await f.send({ type: "loreChoose", heroId: "hero-00a", book: "Book 1", stage: c.stage, index: c.index, value: "int" }); await f.settle();
  assert.deepEqual([f.hero().abil.int, f.hero().skills.History], [int + 1, 1]);
  for (const stage of [2, 3, 0, 3]) { await f.dm({ type: "loreSet", heroId: "hero-00a", book: "Book 1", stage }); await f.settle(); }
  assert.deepEqual([f.book(1).stage, f.book(1).choices, f.hero().abil.int, f.hero().skills.History], [3, undefined, int + 1, 1]);
  assert.deepEqual(f.book(1).earned[2].became, ["+1 Intelligence"]);
});

test("a sheet new to the game keeps what it earned, with no choice waiting and no more ready books than it has places", async t => {
  const f = await table(t, { books: [] });
  const lore = { rests: 7, ready: ["book-3", "book-5", "book-6"], books: { "book-3": { stage: 2 }, "book-5": { stage: 2 }, "book-6": { stage: 3, owed: [{ s: 2, i: 0 }], got: [{ s: 0, i: 0, as: "skill:Nature" }] } } };
  await f.dm({ type: "sheet", owner: "Player One", sheet: sheet("hero-00c", "Hero C", { level: 3, lore }) }); await f.settle();
  const mine = f.lore(f.watcher, "hero-00c");
  assert.deepEqual([mine.slots, mine.ready, mine.books.map(b => [b.book, b.stage, b.ready, b.choices])], [2, 2, [["Book 3", 2, true, undefined], ["Book 5", 2, true, undefined], ["Book 6", 3, false, undefined]]]);
  // and a sheet already in the game cannot bring a record of its own
  await f.dm({ type: "sheet", sheet: { ...f.hero(f.watcher, "hero-00c"), lore: { rests: 0, ready: [], books: { "book-1": { stage: 3 } } } } }); await f.settle();
  assert.equal(f.lore(f.watcher, "hero-00c").books.some(b => b.book === "Book 1"), false);
});

test("a number the player types on the sheet is kept as typed, also one a boost had raised", async t => {
  const f = await table(t, { books: [] });
  const int = f.hero().abil.int;
  await f.dm({ type: "loreSet", heroId: "hero-00a", book: "Book 1", stage: 3 }); await f.settle();
  const c = f.book(1).choices[0];
  await f.send({ type: "loreChoose", heroId: "hero-00a", book: "Book 1", stage: c.stage, index: c.index, value: "int" }); await f.settle();
  assert.equal(f.hero().abil.int, int + 1);
  // a fresh save (the sheet as it stands now, with the number typed back and a skill unticked)
  const now = f.hero();
  const out = await f.send({ type: "sheet", sheet: { ...now, abil: { ...now.abil, int }, skills: { ...now.skills, History: 0 } } }); await f.settle();
  assert.ok(!out.stale, JSON.stringify(out));
  assert.deepEqual([f.hero().abil.int, f.hero().skills.History || 0], [int, 0], "typed, so kept");
  assert.equal(f.book(1).stage, 3, "the record is as it was");
});

test("what a spell costs and when: a reaction from the file, and a ten-minute spell is not for a fight", async t => {
  const f = await table(t, { books: [] });
  for (const n of [3, 6]) await f.dm({ type: "loreSet", heroId: "hero-00a", book: "Book " + n, stage: 2 });
  await f.settle();
  let card = await f.card();
  assert.ok(card.choices.some(c => c.key === "power:lore:spell:prayer-of-healing" && !c.off), "outside a fight it is offered");
  await fight(f);
  assert.equal((await f.do("power:lore:spell:prayer-of-healing")).message, "Use this outside a fight.");
  assert.deepEqual(f.lore().counted.find(c => c.label === "Cast Prayer of Healing"), { label: "Cast Prayer of Healing", max: 1, left: 1, off: "Use this outside a fight." });
  assert.equal(f.lore().fight, true);
  // Absorb Elements is not in the table's rulebooks: on the hero's own turn it costs the reaction, and the action is left
  const said = await f.do("power:lore:spell:absorb-elements");
  assert.match(said.message, /Hero A uses Absorb Elements\./);
  card = await f.card();
  assert.ok(card.choices.some(c => c.group === "attack" && !c.off) || !/action/i.test(card.note || ""), "the action is not spent: " + JSON.stringify(card.note));
  // in a fight nothing is chosen and no book is swapped
  assert.equal((await f.send({ type: "loreReady", heroId: "hero-00a", book: "Book 3", off: true })).message, "You can change your ready books when the fight is over.");
  assert.equal((await f.send({ type: "loreChoose", heroId: "hero-00a", book: "Book 3", stage: 0, index: 0, value: "int" })).message, "You can choose when the fight is over.");
});

test("following the notes: a study rolled with a skill the hero already has gives the research insight, and a reward can be declined", async t => {
  const f = await table(t, { hero: { ...HAND, skills: { Athletics: 1, Arcana: 1 } }, books: [2] });
  const out = await f.study(2); // Book 2 is studied with Arcana, its only skill
  assert.equal(out.passed, true);
  assert.ok(out.pop.lines.some(l => /^A limit was reached, so Hero A gets Research insight instead\./.test(l)) , out.pop.lines.join(" | "));
  assert.deepEqual([f.book(2).earned[0].became, f.book(2).choices], [["Research insight"], undefined]);
  // no thanks
  const int = f.hero().abil.int;
  await f.dm({ type: "loreSet", heroId: "hero-00a", book: "Book 2", stage: 3 }); await f.settle();
  const c = f.book(2).choices[0];
  const no = await f.send({ type: "loreChoose", heroId: "hero-00a", book: "Book 2", stage: c.stage, index: c.index, decline: true }); await f.settle();
  assert.equal(no.message, "No thanks: nothing was changed.");
  assert.deepEqual([f.book(2).choices, f.hero().abil.int, f.book(2).earned[2].became], [undefined, int, []]);
  assert.equal((await f.send({ type: "loreChoose", heroId: "hero-00a", book: "Book 2", stage: c.stage, index: c.index, value: "int" })).status, 400, "not by the player afterwards");
  await f.dm({ type: "loreChoose", heroId: "hero-00a", book: "Book 2", stage: c.stage, index: c.index, value: "int" }); await f.settle();
  assert.equal(f.hero().abil.int, int + 1, "the DM can still give it");
});

test("a book whose once-a-day power was used today is not swapped out or put away until a long rest", async t => {
  const f = await table(t, { books: [] });
  for (const n of [1, 6, 5]) await f.dm({ type: "loreSet", heroId: "hero-00a", book: "Book " + n, stage: 2 });
  await f.settle();
  assert.deepEqual([f.book(1).ready, f.book(6).ready, f.book(5).ready], [true, true, false]);
  await f.do("power:lore:spell:misty-step");
  const no = await f.send({ type: "loreReady", heroId: "hero-00a", book: "Book 5", swap: "Book 1" });
  assert.equal(no.message, "You used this book's power today. Swap after a long rest.");
  assert.equal((await f.send({ type: "loreReady", heroId: "hero-00a", book: "Book 1", off: true })).message, "You used this book's power today. Swap after a long rest.");
  await f.settle(); assert.equal(f.book(1).ready, true);
  // the other ready book has spent nothing: it may go
  assert.equal((await f.send({ type: "loreReady", heroId: "hero-00a", book: "Book 5", swap: "Book 6" })).message, "Book 5 is ready: its powers work now.");
  await f.rest();
  assert.equal((await f.send({ type: "loreReady", heroId: "hero-00a", book: "Book 6", swap: "Book 1" })).message, "Book 6 is ready: its powers work now.");
});
