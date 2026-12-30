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
  endings: { victory: "The house is quiet.", midnight: "The clock stops.", dawn: "The sun finds him still here." } };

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
async function night(t, change, { dm = false, setup, env } = {}) {
  const f = await fixture(t, { configuration: null, env: { ...FAST, ...(dm ? { AUTO_DM_IDLE_MS: "600000" } : {}), ...env } });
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
  const pinned = f.one.state().pins[HALL].find(p => p.title === "The die");
  assert.equal(pinned.mark, "die", "the screens are told to draw it as a die");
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
  assert.ok(seen.every(k => /^Goblin/.test(k.name) && !("ac" in k) && !("group" in k)), "no armour and no count for a player");
  const there = (await until("the lair is saved", () => { const g = f.game(); return g.tokens.some(k => k.map === OTHER && k.kind === "monster") && g; })).tokens.filter(k => k.map === OTHER && k.kind === "monster");
  assert.ok(there.length >= 1 && there.length <= 4 && there.every(k => /^Goblin/.test(k.name)), "the lair's own monster, one to four of them");
  const fair = require("../client/scaling.js").group(3, 2, there.length);
  assert.ok(there.every(k => k.hpMax === fair.hp && k.group.N === there.length && k.group.P === 2), "the group shares the health of one fair fight for two heroes");
  await until("the fight starts by itself", () => f.one.state().init[OTHER]);
  const game = await until("the night knows who is out", () => { const g = f.game(); return g.night && (g.night.outs || [])[0] && g; });
  assert.equal(game.night.outs[0].monster, "Goblin");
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
  assert.deepEqual(f.one.state().sheets.filter(s => !s.role).map(s => s.level + (s.levelsOwed || 0)), [4, 4], "one level for the first kind bottled: a hero whose player is there takes it on the level-up screen");
  assert.equal(lines.filter(x => /experience points/.test(x)).length, 0, "levels come with the Essences, not with experience");
  assert.equal(f.one.state().storyNow, "Gather at the die.");
  const game = await until("the settled round is saved", () => { const g = f.game(); return g.night && !g.night.out && !g.night.outs && g.campaign.round === 1 && g; });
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
  const game = await until("the lair is looked at", () => { const g = f.game(); return g.night && (g.night.outs || [])[0] && g.night.outs[0].placed && g; });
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

// ----- what a DM used to do in the night, done by the table (rulings of 2026-12-23) -----
const lairOut = more => ({ map: OTHER, lair: "01 Other", monster: "Goblin", heroes: ["hero-00a", "hero-00b"], placed: true, begun: true, ...more });
const goblin = (id, hp) => ({ id, url: "/minion.svg", name: "Goblin " + id.slice(-1), kind: "monster", owner: "", map: OTHER, x: 0.5, y: 0.5, size: 1, hidden: false, conds: [], hp, hpMax: 12 });

test("trust and the groups of the night", () => {
  assert.deepEqual([NightRun.trust(0).tier, NightRun.trust(0).from, NightRun.trust(0).blasts], ["neutral", "half", 0]);
  assert.equal(NightRun.trust(undefined).tier, "neutral", "nobody judged the talk: the host is neutral");
  const kind = NightRun.trust(99), cold = NightRun.trust(-99);
  assert.ok(kind.hints >= 1 && kind.from === "start" && kind.blasts === 0);
  assert.ok(cold.hints === 0 && cold.blasts >= 1 && cold.blasts <= 2);
  // the heroes by the group number each player chose, in order; nobody chose: one group
  assert.deepEqual(NightRun.groups(["a", "b", "c"], id => ({ a: 2, b: 1, c: 2 })[id]).map(g => g.heroes), [["b"], ["a", "c"]]);
  assert.deepEqual(NightRun.groups(["a", "b"], () => 1).map(g => g.heroes), [["a", "b"]]);
});

test("with no DM the rests follow the night: one long rest before the first door, none on demand after", async t => {
  const f = await night(t, s => { s.sheets.find(x => x.id === "hero-00a").hp = 5; });
  await f.walk(f.one, "hero-00a", 0.225, 0.525);
  await until("the welcome", () => f.chat().some(x => x.includes("Welcome to the house.")));
  await until("the player's screen knows the night", () => f.one.state().night && f.one.state().night.groups === true);
  assert.equal(f.one.state().night.rest, undefined, "the long rest is still to be had");
  await f.send({ type: "sheetRest", id: "hero-00a" }, f.one);
  await until("rested", () => f.one.state().sheets.find(s => s.id === "hero-00a").hp === 20);
  const again = await f.send({ type: "sheetRest", id: "hero-00a" }, f.one);
  assert.match(again.message, /long rest/i, "a second one is refused in words");
  await until("the screen is told why", () => /long rest/i.test(f.one.state().night.rest || ""));
  assert.equal(f.two.state().night.rest, undefined, "the other hero has not had theirs");
});

test("with no DM a player picks the group of their own hero, and each group rolls its own door", async t => {
  const f = await night(t);
  await f.walk(f.one, "hero-00a", 0.225, 0.525);
  await until("the welcome", () => f.chat().some(x => x.includes("Welcome to the house.")));
  await f.send({ type: "team", id: "hero-00b", group: 2 }, f.two);
  await f.send({ type: "team", id: "hero-00b", group: 5 }, f.one); // not this player's hero
  await until("the group is known", () => f.one.state().teams["hero-00b"] === 2);
  await f.walk(f.one, "hero-00a", 0.525, 0.275);
  await f.walk(f.two, "hero-00b", 0.575, 0.275);
  await until("both are through a door", () => f.one.state().expedition && f.one.state().sheets.every(s => s.room === OTHER));
  assert.deepEqual(f.one.state().expedition.groups.map(g => g.heroes), [["hero-00a"], ["hero-00b"]], "two groups, two rolls");
  const game = await until("the night knows who is out", () => { const g = f.game(); return g.night && (g.night.outs || []).length && g; });
  // in this small campaign every door leads to the one lair: doors to the same lair are one visit of it
  assert.equal(game.night.outs.length, 1);
  assert.deepEqual([...game.night.outs[0].heroes].sort(), ["hero-00a", "hero-00b"]);
  assert.equal(f.one.state().night.groups, false, "no changing groups while a door is open");
  assert.equal(f.one.state().storyNow, "Defeat the monsters of this lair.");
});

test("a lair's fight begins by itself, no hero is attacked twice in a round, and the lair's trap springs in round 3", async t => {
  const f = await night(t, null, { setup: f => fs.writeFileSync(path.join(path.dirname(f.data), "content", "content", "room-checks.json"),
    JSON.stringify({ version: 1, rooms: { "01 Other": [{ kind: "save", label: "Falling Net", ability: "dex", dc: "hard", failure: "The net comes down." }] } })) });
  await f.walk(f.one, "hero-00a", 0.525, 0.275);
  await f.walk(f.two, "hero-00b", 0.575, 0.275);
  await until("the fight starts by itself", () => f.one.state().init[OTHER]);
  await until("the trap", () => f.chat().some(x => /A trap springs: Falling Net!/.test(x)), 60000);
  const lines = f.chat(), upTo = lines.findIndex(x => /A trap springs/.test(x)), before = lines.slice(0, upTo);
  // two full rounds are over, and the third may have begun: three attacks on one hero at the most (four creatures sharing
  // two attacks a round could otherwise put all of them on one hero)
  for (const name of ["Hero A", "Hero B"]) assert.ok(before.filter(x => new RegExp("rolls to hit " + name).test(x)).length <= 3, name + " is attacked once a round");
  assert.ok(before.filter(x => /rolls to hit Hero/.test(x)).length <= 6);
  assert.match(lines[upTo], /Hero [AB]/, "one hero rolls the trap's save");
});

test("a lair's creature at the far end of a dark room comes first, and the heroes roll initiative once", async t => {
  const f = await night(t, s => {
    s.night = { greeted: ["hero-00a", "hero-00b"], out: { map: OTHER, lair: "01 Other", monster: "Goblin", heroes: ["hero-00a", "hero-00b"] } };
    s.tokens.filter(k => k.sheetId).forEach((k, i) => Object.assign(k, { map: OTHER, x: 0.05, y: 0.45 + i * 0.1 }));
    s.sheets.forEach(sh => { sh.room = OTHER; });
    s.tokens.push({ id: "foe-1", url: "/minion.svg", name: "Goblin", kind: "monster", owner: "", map: OTHER, x: 0.95, y: 0.5, size: 1, hidden: false, conds: [], hp: 300, hpMax: 300 });
  }, { setup: f => f.config({ type: "save", url: OTHER, configuration: envelope(OTHER, { ambient: "dark" }) }), env: { AUTO_FOLLOW_MS: "200" } });
  await until("the fight starts", () => f.one.state().init[OTHER]);
  await f.send({ type: "initMine", sheetId: "hero-00a" }, f.one); await f.send({ type: "initMine", sheetId: "hero-00b" }, f.two);
  await until("a turn is played", () => { const i = f.one.state().init[OTHER]; return i && !i.waiting; });
  const lines = f.chat();
  assert.equal(lines.filter(x => /Everyone roll initiative/.test(x)).length, 1, lines.slice(-12).join(" / "));
  assert.ok(!lines.some(x => /No monster is near/.test(x)));
  assert.ok(lines.some(x => /heard the door open\. They are coming!/.test(x)));
});

test("a lair group with nobody left standing is carried home: the living wake with 1 hit point, the dead cost a bottle", async t => {
  const f = await night(t, s => {
    s.campaign.round = 0; s.night = { greeted: ["hero-00a", "hero-00b"], outs: [lairOut()] };
    s.campaign.essenceLedger = [{ id: "e0", type: "B", status: "bottled", holder: null, at: 1 }]; s.campaign.essences = ["B"]; s.campaign.essenceHigh = 1;
    s.tokens.filter(k => k.sheetId).forEach((k, i) => Object.assign(k, { map: OTHER, x: 0.15, y: 0.45 + i * 0.1 }));
    for (const sh of s.sheets) { sh.room = OTHER; sh.hp = 0; sh.death = sh.id === "hero-00a" ? { s: 3, f: 0 } : { s: 0, f: 3 }; }
    s.tokens.push(goblin("foe-1", 12));
  });
  await f.send({ type: "chat", text: "..." }, f.one);
  await until("the round is settled", () => f.one.state().campaign.round === 1);
  const lines = f.chat(), sheets = f.one.state().sheets;
  assert.ok(lines.some(x => /Every hero in the lair is down/.test(x)), "the lair is lost in words");
  assert.ok(lines.some(x => /Hero A wakes/.test(x)), "the one who lived wakes");
  assert.deepEqual(sheets.map(s => s.room), [HALL, HALL], "both are in the hall again");
  assert.ok(sheets.every(s => s.hp >= 1), "one woke with 1 hit point, the other was brought back for the bottle");
  const game = await until("saved", () => { const g = f.game(); return g.campaign.round === 1 && !g.night.outs && g; });
  assert.equal(game.campaign.essenceLedger.filter(e => e.status === "bottled").length, 0, "the bottle is spent");
  assert.equal(game.tokens.some(k => k.map === OTHER && k.kind === "monster"), false);
  assert.equal((game.campaign.finale || {}).stage, undefined, "the night goes on");
});

test("every hero dead and no bottle left: the house keeps them, and both screens are told", async t => {
  const f = await night(t, s => {
    s.campaign.round = 2; s.night = { greeted: ["hero-00a", "hero-00b"], outs: [lairOut()] };
    s.tokens.filter(k => k.sheetId).forEach((k, i) => Object.assign(k, { map: OTHER, x: 0.15, y: 0.45 + i * 0.1 }));
    for (const sh of s.sheets) { sh.room = OTHER; sh.hp = 0; sh.death = { s: 0, f: 3 }; }
    s.tokens.push(goblin("foe-1", 12));
  });
  await f.send({ type: "chat", text: "..." }, f.one);
  await until("the night ends in defeat", () => (f.one.state().campaign.finale || {}).stage === "defeat");
  const heard = screen => [...screen.hello.state.chat, ...screen.messages.filter(m => m.type === "chat").map(m => m.entry)].map(e => e.text || e.label || "");
  await until("the last words on both screens", () => [f.one, f.two].every(s => heard(s).some(x => /No hero is left alive/.test(x))));
  assert.equal(f.two.state().storyNow, "The night is over.");
});

test("the final fight with no DM: a host who trusts the heroes lets in the light, and a spare vial smashed stops its power", async t => {
  const types = ["Essence of Trickery", "B", "C", "D", "E"];
  const f = await night(t, s => {
    s.campaign.round = 4; s.campaign.trust = 8; s.night = { greeted: ["hero-00a", "hero-00b"] };
    s.campaign.essenceLedger = [...types, "B"].map((type, i) => ({ id: "e" + i, type, status: "bottled", holder: null, at: i })); s.campaign.essences = [...types].sort(); s.campaign.essenceHigh = 5;
    for (const sh of s.sheets) { sh.hp = sh.hpMax = 90; }
  });
  await f.walk(f.one, "hero-00a", 0.525, 0.275);
  await f.walk(f.two, "hero-00b", 0.575, 0.275);
  await until("the master is seen and the fight starts", () => f.one.state().tokens.some(k => k.kind === "villain") && f.one.state().init[HALL]);
  await until("the host lets in the light", () => f.chat().some(x => /The Keeper tears the curtain from a window: light finds The Master/.test(x)));
  const master = () => f.one.state().tokens.find(k => k.kind === "villain");
  // on the hero's own turn the vial of a kind that summoned him can be smashed at him
  let told = "";
  for (let i = 0; i < 300 && !told && f.one.state().init[HALL]; i++) {
    const card = (await f.send({ type: "fightCard", targetId: master().id }, f.one)).card, vial = card && card.choices.find(c => /^vial:/.test(c.key) && !c.off);
    const out = vial ? await f.send({ type: "fightDo", targetId: master().id, key: vial.key }, f.one) : null;
    if (out && /smashes the vial of B/.test(out.message || "")) told = out.message; else await new Promise(r => setTimeout(r, 150));
  }
  assert.match(told, /Cloak of Mist is stopped/);
  const game = await until("saved", () => { const g = f.game(); return g.campaign.essenceLedger.some(e => e.status === "destroyed") && g; });
  assert.deepEqual(game.campaign.essenceLedger.filter(e => e.type === "B").map(e => e.status).sort(), ["bottled", "destroyed"], "one vial of the kind is gone");
  assert.ok(game.tokens.find(k => k.kind === "villain").suppressed.B >= 1, "its power is stopped for now");
  assert.deepEqual([...game.campaign.finale.types].sort(), [...types].sort(), "what summoned him is not changed by it");
});

test("dawn with the master still standing ends the night, and each player's screen gets the last words", async t => {
  const types = ["Essence of Trickery", "B", "C", "D", "E"];
  const f = await night(t, s => {
    s.campaign.round = 4; s.night = { greeted: ["hero-00a", "hero-00b"] };
    s.campaign.essenceLedger = types.map((type, i) => ({ id: "e" + i, type, status: "bottled", holder: null, at: i })); s.campaign.essences = [...types].sort(); s.campaign.essenceHigh = 5;
    s.campaign.finale = { stage: "dawn", types: [...types].sort(), at: 1, trust: 0, level: 3, dawn: 12, signals: [], endedAt: 2 };
  });
  await f.walk(f.one, "hero-00a", 0.225, 0.525);
  for (const screen of [f.one, f.two]) {
    await until("the last words in the log", () => [...screen.hello.state.chat, ...screen.messages.filter(m => m.type === "chat").map(m => m.entry)].some(e => String(e.text || "").includes("The sun finds him still here.")));
    await until("and as a card of the hero's own", () => (screen.state().granted || []).some(g => g.kind === "said" && g.words === "The sun finds him still here."));
    assert.equal(screen.state().storyNow, "The night is over.");
  }
});

test("while a group is out, each screen is told what its own hero is to do", async t => {
  const f = await night(t, s => {
    s.campaign.round = 0; s.night = { greeted: ["hero-00a", "hero-00b"], outs: [lairOut({ won: true })] };
    // the lair is cleared; one hero has left it and is back in the hall, the other is still inside
    const b = s.sheets.find(x => x.id === "hero-00b"); b.room = OTHER;
    Object.assign(s.tokens.find(k => k.sheetId === "hero-00b"), { map: OTHER, x: 0.15, y: 0.5 });
    s.tokens.push(goblin("foe-1", 0));
  });
  await f.walk(f.one, "hero-00a", 0.225, 0.525);
  await until("the one in the hall waits", () => f.one.state().storyNow === "Wait in the hall for the others to come back.");
  assert.equal(f.two.state().storyNow, "Leave now.");
  assert.equal(f.one.state().campaign.round, 0, "the round is not settled before everybody is back");
});

// Two lairs behind the die: door 20 leads to a second one, with a monster of its own.
const THIRD = "/content/Lairs/images/02%20Third%20map.png";
async function twoLairs(f) {
  const content = path.join(path.dirname(f.data), "content"), png = Buffer.alloc(33);
  Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]).copy(png); png.writeUInt32BE(13, 8); png.write("IHDR", 12, "ascii"); png.writeUInt32BE(1000, 16); png.writeUInt32BE(1000, 20);
  fs.writeFileSync(path.join(content, "Lairs", "images", "02 Third map.png"), png);
  fs.writeFileSync(path.join(content, "Handouts", "Monster-List.md"), "## Door roll (d20)\n\n| d20 | Lair |\n|---|---|\n" + Array.from({ length: 20 }, (_, i) => `| ${i + 1} | [[${i === 19 ? "02 Third" : "01 Other"}]] |`).join("\n") + "\n");
  fs.writeFileSync(path.join(content, "Monsters", "Ghoul.md"), "---\ntype: \"monster\"\nlair: \"[[02 Third]]\"\nessence: \n  - \"Essence of Hunger\"\n---\n# Ghoul\n");
}
const gather = async f => {
  await f.walk(f.one, "hero-00a", 0.525, 0.275);
  await f.walk(f.two, "hero-00b", 0.575, 0.275);
  return until("the die is rolled and the heroes are through a door", () => f.one.state().expedition && f.one.state().sheets.every(s => s.room !== HALL) && f.one.state().expedition);
};

test("with no DM a lair visited this night is not rolled again while another is left, and the group is told how many wait", async t => {
  // nineteen doors of twenty lead to the lair that was visited: the die still finds the one that was not
  const f = await night(t, s => { s.night = { greeted: ["hero-00a", "hero-00b"] }; s.visits = { "01 Other": { count: 1, twists: [], open: false } }; }, { setup: twoLairs });
  const ex = await gather(f);
  assert.deepEqual([ex.groups[0].door, ex.groups[0].lair], [20, "02 Third"]);
  assert.ok(f.one.state().sheets.every(s => s.room === THIRD));
  const line = await until("the pop-up of what waits", () => f.one.messages.find(m => m.type === "chat" && m.entry.appeared));
  assert.match(line.entry.text, /^[1-4] Ghouls? appears?! Dice: a d4 for each group \([1-4]\) = [1-4] in all\.$/);
  assert.ok(line.entry.fight && line.entry.at === THIRD, "shown large, to the players in that lair");
  const there = (await until("the lair is saved", () => { const g = f.game(); return g.tokens.some(k => k.map === THIRD && k.kind === "monster") && g; })).tokens.filter(k => k.map === THIRD && k.kind === "monster");
  assert.equal(Number(line.entry.text[0]), there.length, "the number told is the number there");
  assert.equal(f.chat().some(x => /twist/i.test(x)), false, "the twist stays hidden");
});

test("with no DM, once every lair was visited the die is free again; and a lair not yet visited is never passed over for one that was", async t => {
  const all = await night(t, s => { s.night = { greeted: ["hero-00a", "hero-00b"] }; s.visits = { "01 Other": { count: 1, twists: [], open: false }, "02 Third": { count: 1, twists: [], open: false } }; }, { setup: twoLairs });
  assert.ok((await gather(all)).groups[0].door >= 1, "a door is rolled all the same");
  const none = await night(t, s => { s.night = { greeted: ["hero-00a", "hero-00b"] }; s.visits = { "02 Third": { count: 1, twists: [], open: false } }; }, { setup: twoLairs });
  assert.equal((await gather(none)).groups[0].lair, "01 Other");
});
