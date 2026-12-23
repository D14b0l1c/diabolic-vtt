// Run from repository root: node --test app/tests/night-run.test.js
// A campaign with a Devil's Die that says how its night goes with no DM (content/no-dm-night.json): the welcome and the
// first candy, the die rolled when the heroes stand around it, the lair's own monsters, the Essence, clue, level and clock
// of a cleared lair, the summoning at five kinds and the words of the ending.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const NightRun = require("../engine/night-run.js");
const VillainPowers = require("../engine/villain-powers.js");
const { HALL, OTHER, seg, envelope, fixture, until } = require("./darkness-kit");
const { actionHeaders, fetchTimed, forgetDM } = require("./server-test-kit");

const FAST = { AUTO_STEP_MS: "100", AUTO_GONE_MS: "300", AUTO_ANSWER_MS: "1200", AUTO_TURN_MS: "1500", AUTO_DM_IDLE_MS: "200" };
const NIGHT = { version: 1, host: "The Keeper", hall: "00 Start", die: { x: 0.525, y: 0.225, title: "The die", note: "Stand around it." }, bottle: { ability: "wis", dc: 1 },
  opening: "Welcome to the house.", clues: ["The first clue.", "The second clue.", "", "", ""], hours: { 1: "One round gone." },
  words: { now: { gather: "Gather at the die.", leave: "Leave now.", summon: "Gather to summon." }, bottled: "{hero} bottles the {essence}: {count} of 5.", midnight: "The master wakes." },
  endings: { victory: "The house is quiet.", midnight: "The clock stops." } };

test("the night's file is made safe: words it leaves out have plain ones, numbers out of range are not used", () => {
  const n = NightRun.normalize({ version: 1, host: "H", die: { x: 4, y: "no" }, bottle: { ability: "luck", dc: 15 }, clues: ["a"], hours: { 2: "two", x: "no" }, words: { now: { gather: "Go." } } });
  assert.deepEqual([n.die.x, n.die.y, n.die.title], [0.5, 0.5, "The die"]);
  assert.deepEqual(n.bottle, { ability: "wis", dc: 15 });
  assert.deepEqual(n.clues, ["a", "", "", "", ""]);
  assert.deepEqual(n.hours, { 2: "two" });
  assert.equal(n.words.now.gather, "Go.");
  assert.ok(n.words.now.leave && n.words.won && n.words.bottled.includes("{essence}"));
  assert.equal(NightRun.normalize({ version: 1 }).bottle, null);
  assert.throws(() => NightRun.normalize({ version: 2 }), /version/);
});

test("who bottles, which bottle is given up, and standing at the die", () => {
  assert.equal(NightRun.collector([{ id: "a", bonus: 1 }, { id: "b", bonus: 4 }, { id: "c", bonus: 4 }]).id, "b");
  assert.equal(NightRun.collector([]), null);
  // a spare of a kind the party has twice goes first; with no spare, the newest
  assert.equal(NightRun.sacrifice([{ id: 1, type: "A", at: 1 }, { id: 2, type: "B", at: 2 }, { id: 3, type: "A", at: 3 }, { id: 4, type: "C", at: 4 }]).id, 3);
  assert.equal(NightRun.sacrifice([{ id: 1, type: "A", at: 1 }, { id: 2, type: "B", at: 2 }]).id, 2);
  assert.equal(NightRun.sacrifice([]), null);
  assert.equal(NightRun.near({ x: 0.6, y: 0.5 }, { x: 0.5, y: 0.5 }, 20, 20), true);
  assert.equal(NightRun.near({ x: 0.7, y: 0.5 }, { x: 0.5, y: 0.5 }, 20, 20), false);
  assert.equal(NightRun.fill("{hero} has {count}, {other}", { hero: "A", count: 2 }), "A has 2, {other}");
});

// a small campaign with one door behind the die, its own monster with an Essence, a villain and the night's file; only the
// players' screens stay connected
async function night(t, change, { dm = false, setup } = {}) {
  const f = await fixture(t, { configuration: null, env: dm ? { ...FAST, AUTO_DM_IDLE_MS: "600000" } : FAST });
  const content = path.join(path.dirname(f.data), "content");
  for (const dir of ["Handouts", "Monsters", "Villain", "content"]) fs.mkdirSync(path.join(content, dir), { recursive: true });
  fs.writeFileSync(path.join(content, "Handouts", "Monster-List.md"), "## Door roll (d20)\n\n| d20 | Lair |\n|---|---|\n" + Array.from({ length: 20 }, (_, i) => `| ${i + 1} | [[01 Other]] |`).join("\n") + "\n");
  fs.writeFileSync(path.join(content, "Monsters", "Goblin.md"), "---\ntype: \"monster\"\nlair: \"[[01 Other]]\"\nessence:\n  - \"Essence of Trickery\"\n---\n# Goblin\n");
  fs.writeFileSync(path.join(content, "Villain", "The Master.md"), "---\ntype: \"villain\"\n---\n# The Master\n");
  fs.writeFileSync(path.join(content, NightRun.FILE), JSON.stringify(NIGHT));
  fs.writeFileSync(path.join(content, VillainPowers.FILE), JSON.stringify({ version: 1, shape: "{name} takes shape:", powers: {
    B: { power: "Cloak of Mist", form: "a cloak of mist", move: { save: "wis", cond: "frightened", feet: 60, area: true, once: true } }, C: { power: "Long Fangs", form: "long fangs", rider: { dice: "Hd6", type: "necrotic" } }, D: { power: "Not played" } } }));
  fs.writeFileSync(path.join(content, "content", "candy.json"), JSON.stringify({ version: 1, treats: [{ lo: 1, hi: 20, name: "Candy of Strength", stat: "str", delta: 1 }], tricks: [{ lo: 1, hi: 20, name: "Trick of Weakness", stat: "str", delta: -1 }] }));
  if (setup) await setup(f);
  const saved = await f.saved();
  await f.stop();
  if (change) change(saved);
  fs.writeFileSync(f.file, JSON.stringify(saved));
  f.join = async () => {
    forgetDM(f.base);
    await f.start();
    // a DM who is there and at work (a DM screen that has done nothing for a long time counts as away)
    if (dm) { f.dmScreen = await f.screen("dm", "Test DM"); await f.dm({ type: "move", id: "no-such-token", x: 0.5, y: 0.5 }); }
    f.one = await f.screen("player", "Player One", "hero-00a");
    f.two = await f.screen("player", "Player Two", "hero-00b");
    if (!dm) await new Promise(r => setTimeout(r, 400)); // the DM's last press is long enough ago
  };
  f.send = async (a, screen) => {
    const r = await fetchTimed(f.base + "/api/action", { method: "POST", headers: await actionHeaders(f.base, "player", screen.name), body: JSON.stringify({ who: screen.name, role: "player", connection: screen.id, ...a }) });
    return r.status === 200 ? r.json() : { status: r.status };
  };
  f.walk = async (screen, id, x, y) => { const k = screen.state().tokens.find(k => k.sheetId === id); return f.send({ type: "move", id: k.id, x, y }, screen); };
  f.chat = () => [...f.one.hello.state.chat, ...f.one.messages.filter(m => m.type === "chat").map(m => m.entry)].map(e => e.text || e.label || "");
  // the game as it is saved, read while only players are there (the file is written a moment after every change)
  f.game = () => JSON.parse(fs.readFileSync(f.file, "utf8"));
  await f.join();
  return f;
}

test("with no DM the house welcomes the heroes, rolls the die when they gather and fills the lair behind the door", async t => {
  const f = await night(t);
  await f.walk(f.one, "hero-00a", 0.225, 0.525); // the game looks round at the first thing a player does
  await until("the welcome", () => f.chat().some(x => x.includes("The Keeper") && x.includes("Welcome to the house.")));
  await until("a first candy each", () => { const c = f.one.state().campaign; return (c.recentCandy || []).length === 2; });
  assert.equal(f.one.state().storyNow, "Gather at the die.");
  assert.equal((f.one.state().pins[HALL] || []).some(p => p.title === "The die"), true);
  assert.equal((f.one.state().granted || []).some(g => /The Keeper/.test(g.name || "")), true, "the welcome is a card of the hero's own");
  // one hero at the die is not the party
  await f.walk(f.one, "hero-00a", 0.525, 0.275);
  await new Promise(r => setTimeout(r, 500));
  assert.equal(f.one.state().expedition, null);
  await f.walk(f.two, "hero-00b", 0.575, 0.275);
  await until("the die is rolled and both heroes are in the lair", () => f.one.state().expedition && f.one.state().sheets.every(s => s.room === OTHER));
  const ex = f.one.state().expedition;
  assert.deepEqual(Object.keys(ex.groups[0]).sort(), ["door", "g", "heroes", "lair"], "a player is told the door, never how many wait behind it nor the twist");
  const seen = f.one.state().tokens.filter(k => k.map === OTHER && k.kind === "monster");
  // where they stand is new each game, so they may be out of sight: what a player is sent of them never has their numbers
  assert.ok(seen.every(k => /^Goblin/.test(k.name) && !("hp" in k) && !("group" in k)), "no health and no count for a player");
  const there = (await until("the lair is saved", () => { const g = f.game(); return g.tokens.some(k => k.map === OTHER && k.kind === "monster") && g; })).tokens.filter(k => k.map === OTHER && k.kind === "monster");
  assert.ok(there.length >= 1 && there.length <= 4 && there.every(k => /^Goblin/.test(k.name)), "the lair's own monster, one to four of them");
  const fair = require("../client/scaling.js").group(3, 2, there.length);
  assert.ok(there.every(k => k.hpMax === fair.hp && k.group.N === there.length && k.group.P === 2), "the group shares the health of one fair fight for two heroes");
  await until("the fight starts by itself", () => f.one.state().init[OTHER]);
  const game = await until("the night knows who is out", () => { const g = f.game(); return g.night && g.night.out && g; });
  assert.equal(game.night.out.monster, "Goblin");
  assert.equal(game.campaign.lockL, 3, "monsters at the heroes' average level");
  assert.equal(f.chat().some(x => /Monster level locked|Encounter in |twist/i.test(x)), false, "how many and the twist stay hidden");
});

test("a cleared lair left behind: the Essence is bottled, the first clue and a level come, the clock strikes once", async t => {
  const f = await night(t, s => {
    s.campaign.round = 0; s.night = { greeted: ["hero-00a", "hero-00b"], out: { map: OTHER, lair: "01 Other", monster: "Goblin", heroes: ["hero-00a", "hero-00b"], won: true } };
    s.expedition = { round: 1, L: 3, groups: [{ g: 1, d20: 1, d4: 2, d6: 3, heroes: ["hero-00a", "hero-00b"] }], dest: [{ n: 1, lair: "01 Other", monster: "Goblin", map: OTHER, groups: [{ g: 1, d20: 1, d4: 2, d6: 3, heroes: ["hero-00a", "hero-00b"] }], built: true }] };
    s.tokens.push({ id: "foe-1", url: "/minion.svg", name: "Goblin 1", kind: "monster", owner: "", map: OTHER, x: 0.5, y: 0.5, size: 1, hidden: false, conds: [], hp: 0, hpMax: 12 });
  });
  await f.walk(f.one, "hero-00a", 0.225, 0.525);
  await until("the round is settled", () => f.one.state().campaign.round === 1);
  const c = f.one.state().campaign, lines = f.chat();
  assert.equal(c.essenceCount, 1);
  assert.deepEqual(c.revealedClues.map(x => x.n), [1]);
  assert.ok(lines.some(x => /bottles the Essence of Trickery: 1 of 5\./.test(x)), "who bottled it is told");
  assert.ok(lines.some(x => x.includes("The first clue.")) && lines.some(x => x.includes("One round gone.")));
  assert.deepEqual(f.one.state().sheets.filter(s => !s.role).map(s => s.level), [4, 4], "one level for the first kind bottled");
  assert.equal(lines.filter(x => /experience points/.test(x)).length, 0, "levels come with the Essences, not with experience");
  assert.equal(f.one.state().storyNow, "Gather at the die.");
  const game = await until("the settled round is saved", () => { const g = f.game(); return g.night && !g.night.out && g.campaign.round === 1 && g; });
  assert.equal(game.tokens.some(k => k.map === OTHER && k.kind === "monster"), false, "the lair is empty again");
  assert.equal(game.expedition, null);
});

test("a lair creature set down behind a wall is put where the heroes can meet it", async t => {
  // the lair's map has a wall from top to bottom; the creature stands on the far side of it, the heroes on the near side
  const f = await night(t, s => {
    s.night = { greeted: ["hero-00a", "hero-00b"], out: { map: OTHER, lair: "01 Other", monster: "Goblin", heroes: ["hero-00a", "hero-00b"] } };
    s.tokens.filter(k => k.sheetId).forEach((k, i) => Object.assign(k, { map: OTHER, x: 0.15, y: 0.45 + i * 0.1 }));
    s.tokens.push({ id: "foe-1", url: "/minion.svg", name: "Goblin 1", kind: "monster", owner: "", map: OTHER, x: 0.85, y: 0.5, size: 1, hidden: false, conds: [], hp: 12, hpMax: 12 });
    s.tokens.push({ id: "foe-2", url: "/minion.svg", name: "Goblin 2", kind: "monster", owner: "", map: OTHER, x: 0.45, y: 0.3, size: 1, hidden: false, conds: [], hp: 12, hpMax: 12 });
  }, { setup: f => f.config({ type: "save", url: OTHER, configuration: envelope(OTHER, { walls: [seg(0.7, 0, 0.7, 1)] }) }) });
  const game = await until("the lair is looked at", () => { const g = f.game(); return g.night && g.night.out && g.night.out.placed && g; });
  const [far, near] = ["foe-1", "foe-2"].map(id => game.tokens.find(k => k.id === id));
  assert.ok(far.x < 0.7 && far.x > 0.6 && Math.abs(far.y - 0.5) < 0.06, "the nearest free square on the heroes' side: " + JSON.stringify([far.x, far.y]));
  assert.deepEqual([near.x, near.y], [0.45, 0.3], "one that stands well is left where it is");
});

test("a lair that was lost costs its round and brings no Essence; midnight with too few ends the night", async t => {
  const f = await night(t, s => {
    s.campaign.round = 9; s.night = { greeted: ["hero-00a", "hero-00b"], out: { map: OTHER, lair: "01 Other", monster: "Goblin", heroes: ["hero-00a", "hero-00b"] } };
    s.tokens.push({ id: "foe-1", url: "/minion.svg", name: "Goblin 1", kind: "monster", owner: "", map: OTHER, x: 0.5, y: 0.5, size: 1, hidden: false, conds: [], hp: 12, hpMax: 12 });
  });
  await f.walk(f.one, "hero-00a", 0.225, 0.525);
  await until("the night ends at midnight", () => (f.one.state().campaign.finale || {}).stage === "midnight");
  assert.equal(f.one.state().campaign.essenceCount, 0);
  await until("the last words", () => f.chat().some(x => x.includes("The clock stops.")));
  assert.equal(f.one.state().storyNow, "The night is over.");
});

test("five kinds bottled: gathering wakes the master, and his fall ends the night with its words", async t => {
  const types = ["Essence of Trickery", "B", "C", "D", "E"];
  const f = await night(t, s => {
    s.campaign.round = 4; s.night = { greeted: ["hero-00a", "hero-00b"] };
    // only the monster's own kind is a kind of this small campaign: the ledger is written as a game would have it
    s.campaign.essenceLedger = types.map((type, i) => ({ id: "e" + i, type, status: "bottled", holder: null, at: i })); s.campaign.essences = [...types].sort(); s.campaign.essenceHigh = 5;
  });
  await f.walk(f.one, "hero-00a", 0.525, 0.275);
  await f.walk(f.two, "hero-00b", 0.575, 0.275);
  await until("the toll", () => (f.one.state().campaign.finale || {}).stage === "summoned");
  await until("the master is seen and the fight starts", () => f.one.state().tokens.some(k => k.kind === "villain" && k.name === "The Master") && f.one.state().init[HALL]);
  assert.ok(f.chat().some(x => x.includes("The master wakes.")));
  // the Essences that summoned him show in his shape, and the table plays what they give him
  assert.ok(f.chat().some(x => x === "The Master takes shape: a cloak of mist; long fangs."), "his shape is told, with no numbers");
  await until("he uses a power of his summoning", () => f.chat().some(x => /uses Cloak of Mist!/.test(x)));
  // he falls (the save is changed as a blow would)
  await f.saved(); await f.stop();
  const s = JSON.parse(fs.readFileSync(f.file, "utf8"));
  s.tokens.find(k => k.kind === "villain").hp = 0;
  fs.writeFileSync(f.file, JSON.stringify(s));
  await f.join();
  await f.walk(f.one, "hero-00a", 0.525, 0.275);
  await until("victory", () => (f.one.state().campaign.finale || {}).stage === "victory");
  await until("the last words", () => f.chat().some(x => x.includes("The house is quiet.")));
  assert.equal(f.one.state().init[HALL], undefined);
});

test("a DM at the table keeps the night in hand: nothing is rolled or told by itself", async t => {
  const f = await night(t, null, { dm: true });
  await f.walk(f.one, "hero-00a", 0.525, 0.275);
  await f.walk(f.two, "hero-00b", 0.575, 0.275);
  await new Promise(r => setTimeout(r, 900));
  assert.equal(f.one.state().expedition, null);
  assert.equal(f.chat().some(x => x.includes("Welcome to the house.")), false);
  assert.equal(f.one.state().storyNow, undefined);
  assert.ok(f.dmScreen);
});

test("where a lair's creatures stand: squares the dice pick, off the outer ring, away from the way in, on open ground only", () => {
  const Encounters = require("../engine/encounters.js");
  let n = 0; const roll = max => (n = (n * 7 + 3) % max) + 1; // any die will do
  const from = { x: 0.5, y: 0.9 }, open = (c, r) => c !== 5;   // column 5 is walled off
  const spots = Encounters.squares([10, 10], from, 4, roll, open);
  assert.equal(spots.length, 4);
  assert.equal(new Set(spots.map(p => p.x + "," + p.y)).size, 4, "no two on one square");
  for (const p of spots) {
    const c = Math.round(p.x * 10 + 0.5), r = Math.round(p.y * 10 + 0.5);
    assert.ok(c >= 2 && c <= 9 && r >= 2 && r <= 9, "never the outermost ring");
    assert.notEqual(c, 5, "never a square that is walled off");
    assert.ok(Math.hypot(p.x * 10 - from.x * 10, p.y * 10 - from.y * 10) > 4, "not close to where the heroes come in");
  }
  const other = Encounters.squares([10, 10], from, 4, max => max, open);
  assert.notDeepEqual(other, spots, "other dice, other squares");
});
