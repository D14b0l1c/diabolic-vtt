// Run from repository root: node --test app/tests/hero-spells.test.js
// Spell slots and spell buttons of a quick-made hero (engine/hero-spells.js) and the castSpell action, for every casting class;
// a hero from before this, which must stay exactly as it is; and the derived modifier of a requested roll.
"use strict";
const test = require("node:test"), assert = require("node:assert/strict"), fs = require("node:fs"), path = require("node:path");
const Spells = require("../engine/hero-spells.js"), Build = require("../engine/build-sheet.js"), Casting = require("../engine/spellcasting-2014.js"), Cues = require("../client/hero-cues.js"), Sync = require("../client/sheet-sync.js");
const Picker = require("../client/builder-spells.js");
const { HALL, fixture } = require("./darkness-kit");
const dir = path.join(__dirname, "../catalogs/srd-5.1"), srd = Object.fromEntries(fs.readdirSync(dir).filter(f => f.endsWith(".json")).map(f => [f.slice(0, -5), JSON.parse(fs.readFileSync(path.join(dir, f), "utf8"))]));
const catalogs = Build.catalogsFor(srd, []), byId = new Map(catalogs.spells.map(s => [s.id, s]));
const abil = { str: 8, dex: 12, con: 13, int: 15, wis: 15, cha: 15 };
const quick = (classId, level, more) => { const s = { abil, classes: [{ classId, level }], casting: { auto: true }, ...more }; return Object.assign(s, Spells.clean(s, catalogs)); };

test("every casting class at every level: its own slots, starter spells from its own list, never over a limit", () => {
  for (const [classId, ids] of Object.entries(Spells.STARTER)) for (const id of ids) assert.ok(byId.get(id) && byId.get(id).classes.includes(classId), classId + " " + id);
  for (const classId of Spells.CASTERS) for (let level = 1; level <= 20; level++) {
    const s = quick(classId, level), d = Spells.derivedOf(s, catalogs), at = classId + " " + level, want = Casting.slotsFor([{ classId, level }]);
    assert.deepEqual([d.spellcasting.slots, d.warnings], [want.slots, []], at);
    const counters = Build.trackers(d);
    assert.deepEqual(counters.filter(t => t.group === "slot").map(t => t.max), want.slots, at);
    assert.equal(counters.some(t => t.group === "pact"), classId === "warlock", at);
    assert.equal(s.casting.spells.length > 0, level > 1 || !["paladin", "ranger"].includes(classId), at);
    for (const x of Spells.list(d, s.play, catalogs)) assert.ok(x.ways.length && x.name && x.timeText, at + " " + x.id);
  }
});

test("the builder's own picker works on a quick-made hero: take one off, add another, limits in words", () => {
  const s = quick("cleric", 1), b = Spells.buildOf(s), d = Spells.derivedOf(s, catalogs), ctx = { catalogs };
  assert.match(Picker.toggleSpell(b, d, ctx, "cleric", "command").error, /Take one off first/);
  const off = Picker.toggleSpell(b, d, ctx, "cleric", "bless").build, s2 = { ...s, casting: { spells: off.spells } };
  const on = Picker.toggleSpell(Spells.buildOf(s2), Spells.derivedOf(s2, catalogs), ctx, "cleric", "command");
  assert.ok(on.build.spells.some(x => x.id === "command" && x.prepared));
});

test("casting pays with the slot asked for, says when none is left, and a long rest brings it back", () => {
  const s = quick("wizard", 3), d = Spells.derivedOf(s, catalogs), cast = (spell, way, play = s.play) => Spells.cast(d, play, catalogs, { spell, way });
  assert.deepEqual(cast("magic-missile", "slot:1").play.used, { "slot:1": 1 });
  assert.deepEqual(cast("magic-missile", "slot:2").play.used, { "slot:2": 1 });
  assert.deepEqual(cast("fire-bolt", "free").play.used, {});
  assert.deepEqual(cast("detect-magic", "ritual").play.used, {});
  assert.match(cast("magic-missile", "slot:1", { used: { "slot:1": 4 } }).error, /nothing left/);
  assert.match(cast("detect-magic", "slot:1").error, /cannot be cast that way/, "in the book, not prepared: only as a ritual");
  assert.match(cast("fireball", "slot:3").error, /not ready/); assert.match(cast("misty-step", "slot:1").error, /cannot be cast that way/);
  assert.deepEqual(Sync.longRest({ hpMax: 5, casting: s.casting, play: { used: { "slot:1": 2 } } }).play, { used: {} });
  assert.equal("play" in Sync.longRest({ hpMax: 5 }), false);
});

test("the dice of a spell follow its own text and the slot spent", () => {
  const s = quick("cleric", 5), list = Spells.list(Spells.derivedOf(s, catalogs), s.play, catalogs), roll = (id, way) => { const w = list.find(x => x.id === id).ways.find(x => x.way === way).roll; return [w.dice, w.type, w.heal]; };
  assert.deepEqual(roll("cure-wounds", "slot:1"), ["1d8+2", "healing", true]); assert.deepEqual(roll("cure-wounds", "slot:3"), ["3d8+2", "healing", true]);
  assert.deepEqual(roll("sacred-flame", "free"), ["2d8", "radiant", false]);
  assert.deepEqual([Spells.timeOf("1 bonus action"), Spells.timeOf("1 reaction, which you take when you fall"), Spells.timeOf("1 action or 8 hours"), Spells.timeOf("10 minutes")], ["bonus", "reaction", "action", "long"]);
  assert.equal(Spells.diceOf(byId.get("dimension-door"), 3), null, "its dice are a mishap's, not the spell's");
  assert.deepEqual(Spells.diceOf(byId.get("fireball"), 3), { dice: "8d6", plus: 0, type: "fire", heal: false, upcast: "1d6" });
});

test("a running server: a quick-made hero gets its spells, casts them in a fight, and an older hero is left as it was", async t => {
  const f = await fixture(t, { configuration: null });
  const { one, two } = await f.players(), sheet = id => f.watcher.state().sheets.find(s => s.id === id);
  const act = async (a, screen = one, who = "Player One") => { const out = await f.action({ connection: screen.id, ...a }, who, "player"); await f.sync(one, two, f.watcher); return out; };
  // the older kind: no class list, its own text. A save of one field adds nothing about magic to it.
  const before = structuredClone(sheet("hero-00b"));
  await act({ type: "sheetPatch", id: "hero-00b", patch: { spells: "Cantrips: light. Two slots." } }, two, "Player Two");
  const old = sheet("hero-00b"); assert.deepEqual(["casting" in old, "play" in old, old.spells], [false, false, "Cantrips: light. Two slots."]);
  assert.deepEqual(Object.keys(old).filter(k => k !== "rev").sort(), Object.keys(before).filter(k => k !== "rev").sort());
  assert.deepEqual(JSON.parse((await act({ type: "castSpell", id: "hero-00b", spell: "light", way: "free" }, two, "Player Two"))[1]).message, "That spell is not ready on this hero. Choose spells on the hero sheet.");
  // Hero A becomes a quick-made cleric, the way the sheet's button asks for it
  await f.dm({ type: "sheetClasses", id: "hero-00a", classes: [{ classId: "cleric", level: 1 }] });
  await act({ type: "sheetPatch", id: "hero-00a", patch: { "abil.wis": 16, casting: { auto: true } } });
  const a = sheet("hero-00a"); assert.deepEqual(Object.keys(a.casting), ["spells"]); assert.ok(a.casting.spells.some(x => x.id === "healing-word" && x.prepared)); assert.deepEqual(a.play, { used: {} });
  await f.dm({ type: "initRoll", map: HALL }); await f.sync(f.watcher);
  const it = () => f.watcher.state().init[HALL], id = f.token("Hero A").id; while (it().order[it().turn].tokenId !== id) { await f.dm({ type: "initNext", map: HALL }); await f.sync(f.watcher); }
  const row = () => one.state().turnGuide.find(r => r.sheetId === "hero-00a");
  assert.equal((await act({ type: "castSpell", id: "hero-00a", spell: "healing-word", way: "slot:1" }))[0], 204);
  assert.deepEqual([sheet("hero-00a").play.used, row().bonus, row().action], [{ "slot:1": 1 }, "spell", ""]);
  // after a quick spell only a cantrip that turn: the second slot waits for the hero's next turn
  assert.match(JSON.parse((await act({ type: "castSpell", id: "hero-00a", spell: "cure-wounds", way: "slot:1" }))[1]).message, /only cast a cantrip/);
  do { await f.dm({ type: "initNext", map: HALL }); await f.sync(f.watcher); } while (it().order[it().turn].tokenId !== id);
  assert.equal((await act({ type: "castSpell", id: "hero-00a", spell: "cure-wounds", way: "slot:1" }))[0], 204);
  assert.deepEqual([sheet("hero-00a").play.used, row().action], [{ "slot:1": 2 }, "spell"]);
  const [status, said] = await act({ type: "castSpell", id: "hero-00a", spell: "cure-wounds", way: "slot:1" });
  assert.equal(status, 200); assert.match(JSON.parse(said).message, /nothing left to cast it with/);
  assert.equal((await act({ type: "castSpell", id: "hero-00a", spell: "cure-wounds", way: "slot:1" }, two, "Player Two"))[0], 400, "not another player's");
  // a levelled spell's own dice do not take the action again
  await f.dm({ type: "turnMark", map: HALL, sheetId: "hero-00a", part: "action", used: false });
  await act({ type: "roll", expr: "1d20+4", label: "Hero A: Guiding Bolt to hit", turn: false }); assert.equal(row().action, "");
  // a level up keeps the spells and the used slots, and the new slots are there; a long rest brings all back; a restart keeps it
  // (the DM's level is owed to a hero whose player is at the table, and that player takes it)
  await f.dm({ type: "levelUp" }); await f.sync(f.watcher);
  assert.deepEqual([sheet("hero-00a").level, sheet("hero-00a").levelsOwed], [1, 1]);
  assert.equal(JSON.parse((await act({ type: "levelMine", sheetId: "hero-00a" }))[1]).level, 2);
  assert.deepEqual([sheet("hero-00a").level, sheet("hero-00a").levelsOwed, sheet("hero-00a").play.used], [2, undefined, { "slot:1": 2 }]);
  for (const s of a.casting.spells) assert.ok(sheet("hero-00a").casting.spells.some(x => x.id === s.id), s.id + " is kept");
  const grown = structuredClone(sheet("hero-00a").casting);
  await f.restart(); const saved = (await f.screen("dm", "Test DM")).state().sheets.find(s => s.id === "hero-00a");
  assert.deepEqual([saved.play.used, saved.casting], [{ "slot:1": 2 }, grown]);
});

test("a requested roll uses the hero's derived number: items, auras and half proficiency, with another ability too", () => {
  const s = { level: 5, abil: { str: 8, dex: 14, con: 10, int: 10, wis: 10, cha: 16 }, saves: { dex: true }, skills: { Intimidation: 1 },
    build: {}, rolls: { init: 3, saves: { str: 2, dex: 8, con: 3, int: 3, wis: 3, cha: 6 }, checks: { str: 0, dex: 3, con: 1, int: 1, wis: 1, cha: 4 }, skills: { Intimidation: 6, Stealth: 3 } } };
  assert.deepEqual([Cues.checkBonus(s, "save", "dex"), Cues.checkBonus(s, "check", "dex", ""), Cues.checkBonus(s, "check", "dex", "Stealth"), Cues.checkBonus(s, "check", "cha", "Intimidation")], [8, 3, 3, 6]);
  assert.equal(Cues.checkBonus(s, "check", "str", "Intimidation"), 2, "Strength (Intimidation): 6 with Charisma +3 changed for Strength -1");
  const hand = { ...s, build: undefined, rolls: undefined };
  assert.deepEqual([Cues.checkBonus(hand, "save", "dex"), Cues.checkBonus(hand, "save", "str"), Cues.checkBonus(hand, "check", "dex", "Stealth"), Cues.checkBonus(hand, "check", "cha", "Intimidation")], [5, -1, 2, 6], "a hand-filled sheet as before");
});

test("the Spells block: slots left, a button for what can be cast, and nothing at all for a hero without spells", () => {
  const vm = require("node:vm"), code = fs.readFileSync(path.join(__dirname, "../client/spell-buttons.js"), "utf8");
  const s = { id: "h", name: "Ash", ...quick("wizard", 1) }, d = Spells.derivedOf(s, catalogs), esc = v => String(v).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;"), sent = [];
  const block = play => ({ counters: Build.trackers(d, play), spells: Spells.list(d, play, catalogs), open: 0 });
  const ctx = { Builder: { spellsOf: x => (x.casting ? block(x.play) : null), spellText: () => [], load: async () => {} }, HeroCues: Cues, esc, sg: n => (n < 0 ? "" : "+") + n, renderMyHero() {}, attackTarget: () => null, mhAdv: "", mhCrit: false, send: a => sent.push(a), sendTold: async a => { sent.push(a); return { ok: true, status: 204 }; }, toast() {}, connection: "c" };
  vm.createContext(ctx); vm.runInContext(code + ";globalThis.S = SpellButtons;", ctx);
  let html = ctx.S.html(s);
  assert.match(html, /data-spell-id="magic-missile"[^>]*data-spell-do="cast">Cast</); assert.match(html, /Cast as a ritual/); assert.match(html, /Attack \+4/);
  assert.equal(ctx.S.html({ id: "o", name: "Oak", spells: "light" }), "");
  ctx.S.click({ dataset: { spellDo: "cast", spellId: "magic-missile", spellClass: "wizard" } }, s); ctx.S.click({ dataset: { spellDo: "roll", spellId: "fire-bolt", spellClass: "wizard" } }, s); ctx.S.click({ dataset: { spellDo: "roll", spellId: "magic-missile", spellClass: "wizard" } }, s);
  assert.deepEqual(sent.map(a => [a.type, a.way || a.expr, a.turn]), [["castSpell", "slot:1", undefined], ["roll", "1d10", undefined], ["roll", "1d4+1", false]]);
  html = ctx.S.html({ ...s, play: { used: { "slot:1": 2 } } }); assert.match(html, /data-spell-id="magic-missile"[^>]*disabled>No slots left/);
});

test("out of slots: a warlock is told a short rest brings pact slots back, every other caster a long rest", () => {
  const lock = quick("warlock", 3), d = Spells.derivedOf(lock, catalogs), spell = Spells.list(d, lock.play, catalogs).find(x => x.ways.some(w => w.way === "pact"));
  let play = lock.play;
  for (const w of spell.ways.filter(w => w.way === "pact").slice(0, 1)) for (let i = 0; i < w.left; i++) play = Spells.cast(d, play, catalogs, { spell: spell.id, way: "pact" }).play;
  const out = Spells.cast(d, play, catalogs, { spell: spell.id, way: "pact" });
  assert.match(out.error, /nothing left to cast it with \(pact slot, level 2\)\. A short rest brings pact slots back\.$/);
  assert.doesNotMatch(out.error, /long rest/);
  const wiz = quick("wizard", 1), dw = Spells.derivedOf(wiz, catalogs), ws = Spells.list(dw, wiz.play, catalogs).find(x => x.ways.some(w => w.way === "slot:1"));
  let wp = wiz.play; for (let i = 0; i < 2; i++) wp = Spells.cast(dw, wp, catalogs, { spell: ws.id, way: "slot:1" }).play;
  assert.match(Spells.cast(dw, wp, catalogs, { spell: ws.id, way: "slot:1" }).error, /A long rest brings spell slots back\.$/);
});

test("a hit that does no damage is said as a glancing blow, never as \"for 0 damage\"", () => {
  const server = fs.readFileSync(path.join(__dirname, "../server.js"), "utf8");
  const line = server.split("\n").find(l => l.includes('lands a huge hit on') && l.includes("text ="));
  assert.ok(line, "the line a weapon hit is told with");
  assert.match(line, /got\.amount \|\| got\.word === "immune" \? `for \$\{got\.amount\} damage!` : "but the blow glances off: no damage this time\."/);
});
