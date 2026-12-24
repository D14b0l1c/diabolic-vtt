// Run from repository root: node --test app/tests/campaign-ledger.test.js
// The campaign ledger (engine/campaign-ledger.js): Essences bottled, absorbed, smashed and faded; candy; death and revival;
// the Fifth Toll and the endings. The rules come from the Halloween campaign's Essence, trust and endings notes.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const L = require("../engine/campaign-ledger.js");
const TABLE = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "..", "campaigns", "halloween-haunted-mansion", "content", "candy.json"), "utf8"));

const TYPES = ["Essence of Dread", "Essence of Corruption", "Essence of Frenzy", "Essence of Decay", "Essence of Suffering", "Essence of Terror"];
const HEROES = ["a", "b", "c"];
let n = 0;
const ctx = () => ({ id: "e" + ++n, at: 1000 + n, types: TYPES, heroes: HEROES });
const camp = () => ({ round: 0, trust: 0, essences: [], clues: [], lockL: null });
const add = (c, type, status = "bottled", holder = null) => L.addEssence(c, { type, status, holder }, ctx());

test("bottles count once per type, whoever carries them; absorbed powers never count", () => {
  const c = camp();
  add(c, TYPES[0], "bottled", "a"); add(c, TYPES[0], "bottled", "b"); add(c, TYPES[1], "absorbed", "a");
  assert.deepEqual(L.bottledTypes(c), [TYPES[0]]);
  assert.deepEqual(c.essences, [TYPES[0]], "the tracker's list follows the ledger");
  assert.equal(c.essenceHigh, 1);
  assert.deepEqual(L.absorbedTypes(c, "a"), [TYPES[1]]);
  assert.throws(() => add(c, TYPES[1], "absorbed", "a"), /already absorbed/);
  assert.throws(() => add(c, TYPES[1], "absorbed"), /which hero/);
  assert.throws(() => add(c, "Essence of Nothing"), /type of this campaign/);
  assert.throws(() => add(c, TYPES[2], "bottled", "z"), /one of the heroes/);
});

test("smashing the last bottle of a type lowers the count; the highest count reached stays", () => {
  const c = camp();
  const one = add(c, TYPES[0]), two = add(c, TYPES[0]); add(c, TYPES[1]);
  assert.equal(c.essenceHigh, 2);
  L.changeEssence(c, one.id, { status: "destroyed" }, ctx());
  assert.deepEqual(L.bottledTypes(c), [TYPES[0], TYPES[1]].sort(), "a spare of the same type keeps it counted");
  L.changeEssence(c, two.id, { status: "destroyed" }, ctx());
  assert.deepEqual(L.bottledTypes(c), [TYPES[1]]);
  assert.equal(c.essenceHigh, 2, "milestones are never taken back");
  assert.throws(() => L.changeEssence(c, two.id, { status: "bottled" }, ctx()), /cannot become/);
  assert.throws(() => L.changeEssence(c, two.id, { holder: "a" }, ctx()), /Only a bottle/);
});

test("a game saved before the ledger keeps its bottled types as bottles", () => {
  const c = { ...camp(), essences: [TYPES[0], TYPES[1]], essenceHigh: 2 };
  add(c, TYPES[2]);
  assert.deepEqual(L.bottledTypes(c), [TYPES[0], TYPES[1], TYPES[2]].sort());
  assert.equal(c.essenceLedger.filter(e => e.id.startsWith("earlier-")).length, 2);
});

const use = (c, r, heroId = r.holder) => L.useCandy(c, r.id, { heroId }, ctx());
test("candy: the d4 picks Trick or Treat, the d20 the row of the campaign's table; Tricks are shared once crushed", () => {
  const c = camp(), roll = (heroId, d4, d20, extra = {}) => L.candyRoll(c, { heroId, d4, d20, ...extra }, { ...ctx(), table: TABLE });
  assert.deepEqual(TABLE.treats.map(r => [r.lo, r.hi]).flat().length, 22, "eleven rows, d20 1 to 20");
  const a = roll("a", 2, 1), b = roll("a", 4, 16), t = roll("b", 3, 15), u = roll("a", 1, 15);
  assert.deepEqual([a.kind, a.name, a.stat, a.delta], ["treat", "Candy of Strength", "str", 1]);
  assert.deepEqual([b.name, b.stat], ["Candy of Protection", "ac"]);
  assert.deepEqual([t.kind, t.name, t.stat, t.delta], ["trick", "Trick of the Wrapper", "ac", -1]);
  assert.equal(u.kind, "trick");
  assert.deepEqual([L.treatTotals(c, "a"), L.trickTotals(c)], [{}, {}], "rolled candy is held and does nothing yet");
  for (const r of [a, b, t, u]) use(c, r);
  assert.deepEqual(L.treatTotals(c, "a"), { str: 1, ac: 1 });
  assert.deepEqual(L.trickTotals(c), { ac: -2 }, "one shared ledger, whoever rolled");
  const found = L.candyRoll(c, { heroId: "b", d4: null, d20: 20, source: "discovery" }, { ...ctx(), table: TABLE });
  assert.deepEqual([found.kind, found.name, found.stat, found.source, found.restore, found.state], ["treat", "Candy of Restoration", null, "discovery", true, "held"]);
  assert.throws(() => roll("a", 3, 20), /d6/, "Rotten Trick needs the d6");
  assert.equal(roll("a", 3, 20, { d6: 5 }).stat, "wis");
  assert.throws(() => roll("a", 5, 3), /d4/);
  assert.throws(() => roll("a", 2, 0), /d20/);
  assert.equal(L.candy(c, "a"), 2);
});

test("death takes the Treats eaten and absorbed powers, not the bottles or held candy; revival by sacrifice spends one bottle", () => {
  const c = camp();
  const carried = add(c, TYPES[0], "bottled", "a"); add(c, TYPES[1], "absorbed", "a"); add(c, TYPES[2], "absorbed", "a");
  for (const d20 of [1, 3]) use(c, L.candyRoll(c, { heroId: "a", d4: 2, d20 }, { ...ctx(), table: TABLE }));
  use(c, L.candyRoll(c, { heroId: "a", d4: 1, d20: 13 }, { ...ctx(), table: TABLE }));
  const kept = L.candyRoll(c, { heroId: "a", d4: 2, d20: 5 }, { ...ctx(), table: TABLE });
  const lost = L.fall(c, "a", ctx());
  assert.deepEqual(lost, { candy: 2, powers: [TYPES[1], TYPES[2]].sort(), held: 1 });
  assert.equal(L.candy(c, "a"), 0);
  assert.deepEqual(L.trickTotals(c), { speed: -1 }, "the shared Tricks stay");
  assert.deepEqual(L.inventory(c, "a").map(r => r.id), [kept.id], "held candy stays with the dead hero");
  assert.throws(() => L.useCandy(c, kept.id, { heroId: "a" }, ctx()), /dead/);
  assert.throws(() => L.giveCandy(c, kept.id, { heroId: "a", to: "b" }, ctx()), /dead/, "only the DM hands on a dead hero's candy");
  L.giveCandy(c, kept.id, { heroId: "a", to: "b" }, { ...ctx(), dm: true });
  assert.deepEqual(L.inventory(c, "b").map(r => r.id), [kept.id]);
  assert.throws(() => L.giveCandy(c, kept.id, { heroId: "b", to: "a" }, ctx()), /dead hero cannot take/);
  assert.deepEqual(L.absorbedTypes(c, "a"), []);
  assert.deepEqual(L.bottledTypes(c), [TYPES[0]], "the bottle the hero carried is still the party's");
  assert.throws(() => L.candyRoll(c, { heroId: "a", d4: 2, d20: 1 }, { ...ctx(), table: TABLE }), /dead/);
  assert.throws(() => L.fall(c, "a", ctx()), /already/);
  const { bottle } = L.revive(c, "a", { bottleId: carried.id });
  assert.equal(bottle.status, "destroyed");
  assert.deepEqual(L.bottledTypes(c), [], "the last bottle of its type: the count goes down");
  assert.throws(() => L.revive(c, "a", {}), /not recorded as dead/);
  L.fall(c, "b", ctx()); L.revive(c, "b", { bottleId: null });
  assert.equal(c.fallen.b, undefined, "revival by magic names no bottle");
});

test("the Fifth Toll needs five types, freezes them and trust, and rings once", () => {
  const c = camp(); c.trust = 4; c.round = 7;
  for (const t of TYPES.slice(0, 4)) add(c, t);
  assert.throws(() => L.toll(c, {}, { at: 5, level: 3 }), /has 4/);
  add(c, TYPES[4]); add(c, TYPES[5]);
  assert.throws(() => L.toll(c, {}, { at: 5, level: 3 }), /choose the five/);
  assert.throws(() => L.toll(c, { types: TYPES.slice(0, 4) }, { at: 5, level: 3 }), /exactly 5/);
  const f = L.toll(c, { types: TYPES.slice(1) }, { at: 5, level: 3 });
  assert.deepEqual(f, { stage: "summoned", types: TYPES.slice(1).sort(), at: 5, trust: 4, level: 3 });
  assert.equal(c.round, 10, "the clock reads midnight");
  assert.throws(() => L.toll(c, {}, { at: 6, level: 3 }), /already rung/);
  assert.deepEqual(L.playerView(c, []).finale.types, TYPES.slice(1).sort());
  const b = c.essenceLedger.find(e => e.status === "bottled");
  L.fall(c, "c", ctx());
  assert.throws(() => L.revive(c, "c", { bottleId: b.id }), /once the villain is summoned/);
});

test("endings: victory only with the villain down, midnight only without a summoning, then nothing changes", () => {
  const c = camp();
  c.round = 10; add(c, TYPES[0]);
  assert.throws(() => L.finish(c, "victory", { at: 1, villainDown: true }), /summoned villain/);
  assert.throws(() => L.finish(c, "defeat", { at: 1 }), /final fight/);
  const night = { ...camp(), round: 9 };
  assert.throws(() => L.finish(night, "midnight", { at: 1 }), /strikes midnight/);
  assert.equal(L.finish(c, "midnight", { at: 2 }).stage, "midnight");
  assert.throws(() => add(c, TYPES[1]), /night is over/);

  const win = camp();
  for (const t of TYPES.slice(0, 5)) add(win, t);
  add(win, TYPES[5], "absorbed", "a");
  L.toll(win, {}, { at: 3, level: 2 });
  assert.throws(() => L.finish(win, "victory", { at: 4, villainDown: false }), /down/);
  L.finish(win, "victory", { at: 4, villainDown: true });
  assert.deepEqual(L.absorbedTypes(win, "a"), [], "absorbed powers fade at victory");
  assert.equal(win.finale.stage, "victory");

  const wiped = camp();
  assert.equal(L.finish(wiped, "defeat", { at: 1, allFallen: true }).stage, "defeat", "every hero dead ends the night");
});

test("a player's view: only its own heroes, no trust", () => {
  const c = camp(); c.trust = -3;
  add(c, TYPES[0], "bottled", "a"); add(c, TYPES[1], "absorbed", "b");
  use(c, L.candyRoll(c, { heroId: "a", d4: 2, d20: 1 }, { ...ctx(), table: TABLE }));
  use(c, L.candyRoll(c, { heroId: "b", d4: 1, d20: 1 }, { ...ctx(), table: TABLE }));
  const held = L.candyRoll(c, { heroId: "a", d4: 2, d20: 3 }, { ...ctx(), table: TABLE });
  L.candyRoll(c, { heroId: "b", d4: 2, d20: 5 }, { ...ctx(), table: TABLE });
  const v = L.playerView(c, ["a"]);
  assert.deepEqual(v.tricks, { str: -1 });
  assert.deepEqual(v.trickNames, { "Trick of Weakness": 1 }, "the shared Tricks by name");
  assert.deepEqual(v.heroes, { a: { candy: 1, treats: { str: 1 }, treatNames: { "Candy of Strength": 1 }, absorbed: [], bottles: [TYPES[0]],
    held: [{ id: held.id, kind: "treat", name: "Candy of Dexterity", stat: "dex", delta: 1, at: held.at }] } }, "its own held candy only");
  assert.deepEqual(v.found.map(e => [e.type, e.status, e.holder]), [[TYPES[0], "bottled", "a"], [TYPES[1], "absorbed", "b"]], "every awarded Essence, never its powers");
  assert.deepEqual(v.recentCandy.slice(0, 2).map(r => [r.heroId, r.kind, r.name, r.d4, r.d20]), [["a", "treat", "Candy of Strength", 2, 1], ["b", "trick", "Trick of Weakness", 1, 1]]);
  assert.ok(!JSON.stringify(v).includes("trust"));
});

// The dawn countdown (Villain/Umbraeth Final Encounter, Dawn deadline): twelve final rounds from midnight, 30 minutes each.
const summonedCamp = () => { const c = camp(); for (const t of TYPES.slice(0, 5)) add(c, t); L.toll(c, {}, { at: 5, level: 4 }); return c; };
test("dawn: twelve final rounds from midnight, each counted once, the signals told once, dawn ends the night", () => {
  const c = summonedCamp();
  assert.deepEqual(L.dawnView(c), { done: 0, of: 12, time: "12:00 AM", left: 12 });
  assert.equal(L.dawnAdvance(c, { round: 1 }).done, 0, "round 1 under way: nothing completed");
  assert.deepEqual(L.dawnAdvance(c, { round: 3 }), { done: 2, signals: [2], dawn: false });
  assert.equal(L.dawnView(c).time, "1:00 AM");
  assert.deepEqual(L.dawnAdvance(c, { round: 2 }), { done: 2, signals: [], dawn: false }, "Previous, a reset tracker or a reroll count nothing twice");
  assert.deepEqual(L.dawnAdvance(c, { round: 1 }), { done: 2, signals: [], dawn: false });
  assert.deepEqual(L.dawnAdvance(c, { step: 1 }), { done: 3, signals: [], dawn: false }, "the DM steps it by hand");
  assert.deepEqual(L.dawnAdvance(c, { round: 4 }), { done: 3, signals: [], dawn: false }, "the tracker catching up adds nothing");
  assert.deepEqual(L.dawnAdvance(c, { step: -1 }), { done: 2, signals: [], dawn: false });
  assert.deepEqual(L.dawnAdvance(c, { step: 1 }).signals, [], "a signal is told once");
  assert.deepEqual(L.dawnAdvance(c, { round: 12 }), { done: 11, signals: [4, 6, 8, 10, 11], dawn: false });
  assert.equal(L.dawnView(c).time, "5:30 AM");
  assert.equal(c.finale.stage, "summoned", "victory is still possible in round 12");
  assert.deepEqual(L.dawnAdvance(c, { round: 13, villainDown: true }), { done: 11, signals: [], dawn: false }, "the villain down stops the countdown");
  assert.throws(() => L.dawnAdvance(c, { step: 1, villainDown: true }), /victory/);
  assert.throws(() => L.finish(c, "dawn", { at: 9 }), /by itself/);
  assert.deepEqual(L.dawnAdvance(c, { round: 13, at: 99 }), { done: 12, signals: [], dawn: true });
  assert.equal(c.finale.stage, "dawn");
  assert.equal(c.finale.endedAt, 99);
  assert.equal(L.over(c), true, "dawn is an ending");
  assert.deepEqual(L.dawnView(c), { done: 12, of: 12, time: "6:00 AM", left: 0 });
  assert.equal(L.playerView(c, []).finale.dawn.time, "6:00 AM", "players see the countdown");
  assert.throws(() => L.dawnAdvance(c, { step: -1 }), /over/);
  assert.equal(L.dawnAdvance(c, { round: 20 }), null, "after dawn nothing moves");
  assert.throws(() => L.finish(c, "victory", { at: 1, villainDown: true }), /over/);
});
test("dawn: no countdown before the toll; the toll restores nothing", () => {
  const c = camp();
  assert.equal(L.dawnAdvance(c, { round: 5 }), null);
  assert.throws(() => L.dawnAdvance(c, { step: 1 }), /Fifth Toll/);
  assert.equal(L.dawnView(c), null);
  for (const t of TYPES.slice(0, 5)) add(c, t, "bottled", "a");
  add(c, TYPES[5], "absorbed", "a");
  L.candyRoll(c, { heroId: "a", d4: 2, d20: 1 }, { ...ctx(), table: TABLE });
  const before = JSON.stringify([c.essenceLedger, c.candyLog]);
  L.toll(c, {}, { at: 5, level: 4 });
  assert.equal(JSON.stringify([c.essenceLedger, c.candyLog]), before, "absorbed powers, bottles and candy are as they were");
  assert.equal(c.finale.dawn, undefined);
  assert.throws(() => L.dawnAdvance(c, { step: -1 }), /No final round/);
  assert.throws(() => L.dawnAdvance(c, { step: 2 }), /by one/);
});

test("held candy: only its holder uses or gives it, once; a Treat's effect goes to the eater", () => {
  const c = camp(), roll = (heroId, d4, d20) => L.candyRoll(c, { heroId, d4, d20 }, { ...ctx(), table: TABLE });
  const treat = roll("a", 2, 15), trick = roll("a", 1, 1);
  assert.deepEqual(L.inventory(c, "a").map(r => r.name), ["Candy of Protection", "Trick of Weakness"]);
  assert.throws(() => L.useCandy(c, treat.id, { heroId: "b" }, ctx()), /not in that hero's inventory/);
  assert.throws(() => L.giveCandy(c, treat.id, { heroId: "a", to: "a" }, ctx()), /already holds/);
  assert.throws(() => L.giveCandy(c, treat.id, { heroId: "a", to: "z" }, ctx()), /who takes it/);
  L.giveCandy(c, treat.id, { heroId: "a", to: "b" }, ctx());
  assert.deepEqual([L.inventory(c, "a").length, L.inventory(c, "b").length], [1, 1]);
  L.useCandy(c, treat.id, { heroId: "b" }, ctx());
  assert.deepEqual([L.treatTotals(c, "a"), L.treatTotals(c, "b")], [{}, { ac: 1 }], "the eater gets the effect, not the roller");
  assert.equal(L.candy(c, "b"), 1);
  assert.throws(() => L.useCandy(c, treat.id, { heroId: "b" }, ctx()), /already been eaten/);
  assert.throws(() => L.giveCandy(c, treat.id, { heroId: "b", to: "a" }, ctx()), /already been eaten/, "each candy is used once");
  L.useCandy(c, trick.id, { heroId: "a" }, ctx());
  assert.throws(() => L.useCandy(c, trick.id, { heroId: "a" }, ctx()), /already been crushed/);
});

test("a Trick crushed mid-fight is on later encounters only, never the one running", () => {
  const c = camp(), roll = (heroId, d4, d20) => L.candyRoll(c, { heroId, d4, d20 }, { ...ctx(), table: TABLE });
  const before = roll("a", 1, 15), during = roll("b", 1, 1);
  L.useCandy(c, before.id, { heroId: "a" }, ctx()); // crushed outside a fight
  const fight = L.encounterBegins(c);
  assert.deepEqual(L.trickTotals(c, fight), { ac: -1 }, "crushed before the fight: on its monsters");
  L.useCandy(c, during.id, { heroId: "b" }, ctx()); // crushed mid-fight (a bonus action)
  assert.deepEqual(L.trickTotals(c, fight), { ac: -1 }, "not on the encounter it was crushed in");
  assert.deepEqual(L.tricksWaiting(c, [fight]).map(r => r.name), ["Trick of Weakness"]);
  assert.deepEqual(L.playerView(c, [], { encounters: [fight] }).tricksWaiting, { "Trick of Weakness": 1 });
  const next = L.encounterBegins(c);
  assert.deepEqual(L.trickTotals(c, next), { ac: -1, str: -1 }, "on the next encounter");
  assert.deepEqual(L.tricksWaiting(c, [next]), []);
  assert.deepEqual(L.tricksWaiting(c, []), [], "no fight running: nothing waits");
});

test("Candy of Restoration is only fed to a downed hero, never eaten", () => {
  const c = camp();
  const r = L.candyRoll(c, { heroId: "a", d4: 2, d20: 20 }, { ...ctx(), table: TABLE });
  assert.throws(() => L.useCandy(c, r.id, { heroId: "a" }, ctx()), /only on a hero at 0 hit points/);
  const other = L.candyRoll(c, { heroId: "a", d4: 2, d20: 1 }, { ...ctx(), table: TABLE });
  assert.throws(() => L.feedRestoration(c, other.id, { heroId: "a", to: "b" }, ctx()), /Only Candy of Restoration/);
  L.fall(c, "c", ctx());
  assert.throws(() => L.feedRestoration(c, r.id, { heroId: "a", to: "c" }, ctx()), /not on the dead/);
  const fed = L.feedRestoration(c, r.id, { heroId: "a", to: "b" }, ctx());
  assert.deepEqual([fed.state, fed.eater, fed.fedBy], ["used", "b", "a"]);
  assert.equal(L.candy(c, "b"), 0, "spent, not kept as a Treat");
});

test("a game saved with candy applied at once (no inventory) is migrated: Treats eaten by the roller, Tricks on every encounter", () => {
  const c = { ...camp(), candyLog: [
    { id: "o1", heroId: "a", kind: "treat", name: "Candy of Strength", stat: "str", delta: 1, d4: 2, d20: 1, at: 1 },
    { id: "o2", heroId: "b", kind: "trick", name: "Trick of the Wrapper", stat: "ac", delta: -1, d4: 1, d20: 15, at: 2 },
    { id: "o3", heroId: "a", kind: "treat", name: "Candy of Speed", stat: "speed", delta: 1, d4: 4, d20: 13, at: 3, lost: true }] };
  L.migrate(c);
  assert.deepEqual(c.candyLog.map(r => [r.state, r.eater ?? null, r.crushedIn ?? null]), [["used", "a", null], ["used", null, -1], ["used", "a", null]]);
  assert.deepEqual(L.treatTotals(c, "a"), { str: 1 }, "a Treat lost at death stays lost");
  assert.deepEqual(L.trickTotals(c, 1), { ac: -1 }, "an old Trick is on the first counted encounter");
  assert.deepEqual(L.inventory(c, "a"), [], "nothing held");
  assert.equal(JSON.stringify(L.migrate(c)), JSON.stringify(c), "migrating twice changes nothing");
});

test("a hero uses a bottle: the Essence is absorbed and the bottle no longer counts; not another hero's, not a type it has, not twice", () => {
  const c = camp(), mine = add(c, TYPES[0], "bottled", "a"), theirs = add(c, TYPES[1], "bottled", "b"), loose = add(c, TYPES[2]);
  assert.deepEqual(L.bottledTypes(c).length, 3);
  assert.throws(() => L.absorbBottle(c, theirs.id, { heroId: "a" }, { heroes: HEROES }), /Another hero/);
  const e = L.absorbBottle(c, mine.id, { heroId: "a" }, { heroes: HEROES });
  assert.deepEqual([e.status, e.holder], ["absorbed", "a"]);
  assert.deepEqual(L.absorbedTypes(c, "a"), [TYPES[0]]);
  assert.equal(L.bottledTypes(c).length, 2, "the used bottle is not counted");
  assert.equal(c.essenceHigh, 3, "a count once reached is kept");
  assert.throws(() => L.absorbBottle(c, mine.id, { heroId: "a" }, { heroes: HEROES }), /gone/);
  const same = add(c, TYPES[0], "bottled", "a");
  assert.throws(() => L.absorbBottle(c, same.id, { heroId: "a" }, { heroes: HEROES }), /already has this power/);
  assert.equal(L.absorbBottle(c, loose.id, { heroId: "c" }, { heroes: HEROES }).holder, "c", "a bottle nobody carries may be used by any hero");
  assert.throws(() => L.absorbBottle(c, theirs.id, { heroId: "x" }, { heroes: HEROES }), /Pick one of the heroes/);
});

test("using a bottle has limits: one Essence's power for a hero, a warning for the party's only bottle of a kind, and none of those in the last two rounds", () => {
  const c = camp(), one = add(c, TYPES[0], "bottled", "a"), two = add(c, TYPES[0], "bottled", "a"), other = add(c, TYPES[1], "bottled", "a");
  assert.deepEqual(L.useLimits(c, one, "a"), {}, "a spare of its kind is free to use");
  assert.deepEqual(L.useLimits(c, other, "a"), { last: true }, "the only bottle of its kind is warned about");
  c.round = L.ROUNDS - 1;
  assert.match(L.useLimits(c, other, "a").no, /kept for the summoning/);
  assert.throws(() => L.absorbBottle(c, other.id, { heroId: "a" }, { heroes: HEROES }), /kept for the summoning/);
  assert.deepEqual(L.useLimits(c, one, "a"), {}, "a spare is still free near midnight");
  L.absorbBottle(c, one.id, { heroId: "a" }, { heroes: HEROES });
  c.round = 2;
  assert.match(L.useLimits(c, other, "a").no, /can hold only one/);
  assert.throws(() => L.absorbBottle(c, other.id, { heroId: "a" }, { heroes: HEROES }), /can hold only one/);
  assert.match(L.useLimits(c, two, "a").no, /already has this power/);
  assert.deepEqual(L.useLimits(c, other, "b"), { last: true }, "another hero may still use one");
});
