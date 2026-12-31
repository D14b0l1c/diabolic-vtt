// Run from repository root: node --test app/tests/milestone-levels.test.js
// Milestone levels (engine/milestone-levels.js): what a campaign's own data counts as a milestone gives every hero a level,
// once. With no DM at work (no DM screen, or one open but quiet) it is given by itself and each player takes it on the
// level-up screen; a DM at work is told, unless the DM switched "Milestone levels by themselves" on. Played on the
// shipped Winter Wonderland pack.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const Milestones = require("../engine/milestone-levels.js");
const Ledger = require("../engine/party-ledger.js");
const { serve, until } = require("./darkness-kit");
const { actionHeaders, fetchTimed, forgetDM } = require("./server-test-kit");

// a small campaign of the test's own: three things a quest counts and one creature its ending waits to see beaten
const THINGS = { version: 1, quests: [{ id: "lamps", title: "Find the lamps", text: "Bring them home.", counts: ["Bright Lamp", "Old Key", "Silver Bell", "Glass Star"] }], ending: { steps: [{ id: "end", defeated: "The Last Shadow" }] } };
function campaign() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "vtt-milestone-")), pack = path.join(root, "pack"), data = path.join(root, "data");
  fs.mkdirSync(path.join(pack, "content"), { recursive: true }); fs.mkdirSync(data);
  fs.writeFileSync(path.join(pack, "content", "map-things.json"), JSON.stringify(THINGS));
  return { root, pack, data, file: path.join(data, "state.json") };
}

test("the milestones of a campaign: every thing a quest counts and every creature the ending waits to see beaten, each once", () => {
  const data = { quests: [{ id: "q", counts: ["Bright Lamp", "Old Key", "Bright Lamp"] }, { id: "r", counts: ["Old  key"] }, { id: "none" }],
    ending: { steps: [{ id: "all", items: ["Bright Lamp", "Old Key"] }, { id: "witch", defeated: "The Winter Witch", optional: true }, { id: "end", defeated: "The Last Shadow" }] } };
  const all = Milestones.list(data);
  assert.deepEqual(all.map(m => [m.id, m.kind, m.name]), [["held:bright lamp", "held", "Bright Lamp"], ["held:old key", "held", "Old Key"], ["beaten:the winter witch", "beaten", "The Winter Witch"], ["beaten:the last shadow", "beaten", "The Last Shadow"]]);
  assert.deepEqual(Milestones.list({}), []); assert.deepEqual(Milestones.list(null), []); assert.deepEqual(Milestones.list({ quests: "x", ending: { steps: [null, { id: "a" }] } }), []);
  const facts = (held, beaten, steps = []) => ({ held: n => held.includes(n), beaten: n => beaten.includes(n), stepDone: id => steps.includes(id) });
  assert.deepEqual(Milestones.due(all, undefined, facts([], [])), []);
  assert.deepEqual(Milestones.due(all, undefined, facts(["Old Key"], ["The Last Shadow"])).map(m => m.id), ["held:old key", "beaten:the last shadow"]);
  assert.deepEqual(Milestones.due(all, { done: ["held:old key"] }, facts(["Old Key", "Bright Lamp"], [])).map(m => m.id), ["held:bright lamp"], "one given before is never due again");
  assert.deepEqual(Milestones.due(all, {}, facts([], [], ["witch"])).map(m => m.id), ["beaten:the winter witch"], "a step of the ending that is done counts as its creature beaten");
  assert.equal(Milestones.words(all[0]), "The party has the Bright Lamp"); assert.equal(Milestones.words(all[2]), "The Winter Witch is beaten");
  assert.deepEqual(Milestones.clean({ done: ["a", "a", 3], auto: "yes", more: 1 }), { done: ["a"] }); assert.deepEqual(Milestones.clean({ auto: true }), { done: [], auto: true });
});

test("a milestone level is a level owed to every hero that can still gain one", () => {
  const sheets = [{ id: "a", name: "A", level: 4 }, { id: "b", name: "B", level: 19, levelsOwed: 1 }, { id: "c", name: "C", level: 20 }, { id: "n", name: "N", level: 3, role: "npc" }, { id: "d", name: "D", level: 2, levelsOwed: 2, rev: 7 }];
  assert.deepEqual(Milestones.award(sheets).map(s => s.id), ["a", "d"]);
  assert.deepEqual(sheets.map(s => s.levelsOwed), [1, 1, undefined, undefined, 3]);
  assert.equal(sheets[4].rev, 8);
  assert.deepEqual(Ledger.xpView(sheets[0]), { xp: 2700, level: 4, next: 6500, need: 0, ready: true, owed: 1 }, "the level-up screen offers it");
});

const FAST = { AUTO_STEP_MS: "100", AUTO_GONE_MS: "300", AUTO_ANSWER_MS: "600", AUTO_TURN_MS: "20000", AUTO_WIPE_MS: "300" };
const IDS = ["hero-a", "hero-b", "hero-c", "hero-d"];
const hero = (id, i) => ({ id, name: "Test Hero " + "ABCD"[i], cls: "Fighter 4", classes: [{ classId: "fighter", level: 4 }], level: 4, hp: 36, hpMax: 36, hitDice: "4d10", ac: 18, speed: 30,
  abil: { str: 16, dex: 14, con: 14, int: 10, wis: 12, cha: 10 }, skills: { Athletics: 1 }, attacks: [{ name: "Longsword", hit: 5, dmg: "1d8+3 slashing" }], features: "Typed by the player.\nChampion\nDefense" });

const wait = ms => new Promise(r => setTimeout(r, ms));
// one table on the small campaign: four heroes, their players' screens on demand, and the DM's
async function table(t, env = {}) {
  const c = campaign(), f = await serve(t, { root: c.root, data: c.data, content: c.pack, env: { ...FAST, ...env } });
  for (const [i, id] of IDS.entries()) await f.dm({ type: "sheet", owner: "Player " + (i + 1), sheet: hero(id, i) });
  f.file = c.file;
  // a thing the party has: put on the party's list by the DM's key (no DM screen is needed for that), taken by a hero
  f.give = async (name, i = 0) => {
    const got = await f.dm({ type: "partyLoot", op: "add", name, qty: 1 }), state = () => JSON.parse(fs.readFileSync(c.file, "utf8"));
    const item = await until("the thing is on the party's list", () => { try { return (state().party.items || []).find(x => x.name === name); } catch { return null; } });
    await f.dm({ type: "partyTake", id: item.id, sheetId: IDS[i % 4] }); return got;
  };
  f.players = async () => { forgetDM(f.base); const list = []; for (const [i, id] of IDS.entries()) list.push(await f.screen("player", "Player " + (i + 1), id)); return list; };
  // The players sit down with no DM screen at the table. (A DM's press in a test opens a DM screen, so what happens "with no
  // DM" happens here in the saved game: the game is stopped, change(saved) rewrites it, and only the players come back.)
  f.playersOnly = async change => {
    await wait(600); await f.stop();
    if (change) { const saved = JSON.parse(fs.readFileSync(c.file, "utf8")); change(saved); fs.writeFileSync(c.file, JSON.stringify(saved)); }
    await f.start(); return f.players();
  };
  f.saved = () => JSON.parse(fs.readFileSync(c.file, "utf8"));
  f.owed = () => f.saved().sheets.filter(s => !s.role).map(s => s.levelsOwed || 0);
  return f;
}
const lines = screen => [...((screen.hello && screen.hello.state.chat) || []), ...screen.messages.filter(m => m.type === "chat").map(m => m.entry)].map(e => e.text || "");

const carries = (saved, i, name) => { const sh = saved.sheets.find(x => x.id === IDS[i]); sh.carried = [...(sh.carried || []), { name, qty: 1 }]; };

test("no DM screen at the table: each thing the party gets gives every hero one level to take, once, through a restart", async t => {
  const f = await table(t);
  let seats = await f.playersOnly();
  const mine = i => seats[i].state().sheets.find(s => s.id === IDS[i]);
  const send = async (i, a) => { const c = seats[i], r = await fetchTimed(f.base + "/api/action", { method: "POST", headers: await actionHeaders(f.base, "player", c.name), body: JSON.stringify({ who: c.name, role: "player", connection: c.id, ...a }) }); return r.status === 200 ? r.json() : { status: r.status, text: await r.text() }; };
  await until("the game notes that nothing was reached before it began", () => { try { return Array.isArray(f.saved().milestones.done); } catch { return false; } });
  assert.deepEqual(seats[0].messages.filter(m => m.type === "presence").at(-1).users.filter(u => u.dm), [], "no DM screen");
  seats = await f.playersOnly(saved => carries(saved, 0, "Bright Lamp"));
  await until("every hero is owed a level", () => IDS.every((id, i) => (mine(i) || {}).levelsOwed === 1));
  seats = await f.playersOnly(saved => carries(saved, 1, "Old Key"));
  await until("every hero is owed two levels", () => IDS.every((id, i) => (mine(i) || {}).levelsOwed === 2));
  assert.equal(lines(seats[0]).filter(x => /^⭐ The party has the .+! Every hero gains a level\. Press Level up! on your hero and choose what it gets\.$/.test(x)).length, 2, lines(seats[0]).slice(-6).join(" | "));
  assert.equal(lines(seats[0]).some(x => /🔒/.test(x)), false, "the DM's line is not a player's");
  assert.equal(Ledger.xpView(mine(0)).ready, true, "Level up! is offered on the player's own screen");
  // the player takes the levels, one at a time, with the choices of each
  const first = await send(0, { type: "levelMine", sheetId: IDS[0] });
  assert.deepEqual([first.level, first.again], [5, true], JSON.stringify(first));
  const second = await send(0, { type: "levelMine", sheetId: IDS[0], picks: { asi: { asi: { str: 2 } } } });
  assert.deepEqual([second.level, second.again], [6, false]);
  await until("the sheet arrives", () => mine(0).level === 6);
  assert.deepEqual([mine(0).levelsOwed, mine(0).abil.str, mine(0).attacks[0].hit, mine(0).attacks[0].dmg], [undefined, 18, 7, "1d8+4 slashing"]);
  assert.deepEqual(await send(0, { type: "levelMine", sheetId: IDS[0] }), { message: "You cannot level up yet." });
  // a restart and everybody sitting down again: nothing is given a second time
  seats = await f.playersOnly();
  await wait(1200);
  assert.deepEqual([0, 1, 2, 3].map(i => [mine(i).level, mine(i).levelsOwed || 0]), [[6, 0], [4, 2], [4, 2], [4, 2]]);
  assert.deepEqual(f.saved().milestones.done.sort(), ["held:bright lamp", "held:old key"]);
});

test("a game saved before milestone levels were kept: what the party already has is written down and pays nothing; the next thing pays one level", async t => {
  const f = await table(t);
  // the game as an older version saved it: three things in the heroes' hands, no record of milestones
  let seats = await f.playersOnly(saved => { delete saved.milestones; ["Bright Lamp", "Old Key", "Silver Bell"].forEach((name, i) => carries(saved, i, name)); });
  await until("what was reached is written down", () => { try { return ((f.saved().milestones || {}).done || []).length === 3; } catch { return false; } });
  await wait(800);
  assert.deepEqual(seats[0].state().sheets.filter(s => !s.role).map(s => s.levelsOwed || 0), [0, 0, 0, 0], "three things held: no level is handed out for them");
  assert.equal(lines(seats[0]).some(x => /^⭐/.test(x)), false);
  seats = await f.playersOnly(saved => carries(saved, 3, "Glass Star"));
  await until("the fourth thing gives one level", () => seats[0].state().sheets.filter(s => !s.role).every(s => s.levelsOwed === 1));
  await wait(600);
  assert.deepEqual(seats[0].state().sheets.filter(s => !s.role).map(s => s.levelsOwed || 0), [1, 1, 1, 1]);
  await until("the fourth thing is written down", () => { try { return f.saved().milestones.done.length >= 4; } catch { return false; } }); // (a save may wait a second)
  assert.equal(f.saved().milestones.done.length, 4);
});

test("a DM screen that is open but quiet: the level is given by itself, once, and the DM reads that it was", async t => {
  const f = await table(t, { AUTO_DM_IDLE_MS: "300" });
  let dm = await f.screen("dm", "Test DM"), seats = await f.players();
  const owed = () => dm.state().sheets.filter(s => !s.role).map(s => s.levelsOwed || 0);
  // The DM screen is open and nothing is pressed on it. A thing comes into the party's hands without the DM pressing
  // anything: the game was stopped, and the saved game holds it.
  await wait(600); await f.sync(dm, ...seats); await f.stop();
  const saved = f.saved(); assert.deepEqual(saved.milestones, { done: [] }, "the game noted that nothing was reached before it began");
  saved.sheets.find(s => s.id === IDS[0]).carried = [{ name: "Bright Lamp", qty: 1 }]; fs.writeFileSync(f.file, JSON.stringify(saved));
  await f.start(); dm = await f.screen("dm", "Test DM"); seats = await f.players();
  await until("the level is owed to every hero", () => owed().every(n => n === 1));
  assert.equal(lines(dm).filter(x => /^🔒 Milestone level given by itself: The party has the Bright Lamp/.test(x)).length, 1);
  assert.equal(lines(dm).some(x => /Milestone reached/.test(x)), false, "nothing is left for the quiet DM to give");
  // once: the rounds go by and nothing more is paid for it
  await wait(1500); await f.sync(dm);
  assert.deepEqual(owed(), [1, 1, 1, 1]);
  assert.equal(lines(dm).filter(x => /Milestone level given by itself/.test(x)).length, 1);
  assert.deepEqual(f.saved().milestones.done.length, 1);
});

test("reached a moment after a DM's press: the DM is told it will come, and it is given by itself once the DM sits quiet, once", async t => {
  const f = await table(t, { AUTO_DM_IDLE_MS: "2500" });
  const dm = await f.screen("dm", "Test DM"), seats = await f.players();
  const owed = () => dm.state().sheets.filter(s => !s.role).map(s => s.levelsOwed || 0);
  await until("the game notes that nothing was reached before it began", () => { try { return Array.isArray(f.saved().milestones.done); } catch { return false; } }); // (what the party has before that pays nothing)
  await f.give("Bright Lamp", 0); // (the DM's own press hands it over: the DM is at work at that moment)
  await until("the DM is told that it waits", () => lines(dm).some(x => /^🔒 Milestone reached: The party has the Bright Lamp\. It is given by itself once you sit quiet/.test(x)));
  assert.deepEqual(owed(), [0, 0, 0, 0], "not while the DM is at work");
  await until("the level comes by itself when the DM has sat quiet", () => owed().every(n => n === 1), 15000);
  await wait(1500); await f.sync(dm);
  assert.deepEqual(owed(), [1, 1, 1, 1]);
  assert.equal(lines(dm).filter(x => /Milestone level given by itself/.test(x)).length, 1);
  assert.equal(lines(dm).filter(x => /Milestone reached/.test(x)).length, 1);
  assert.equal(f.saved().milestones.done.length, 1);
  void seats;
});

test("a DM at work is told and gives the level by hand, and it is never paid again; the switch gives it by itself", async t => {
  const f = await table(t); // (the DM counts as at work for the usual time after each press)
  const dm = await f.screen("dm", "Test DM"), seats = await f.players();
  const told = () => lines(dm).filter(x => /^🔒 Milestone reached: The party has the /.test(x)).length;
  const owed = () => dm.state().sheets.filter(s => !s.role).map(s => s.levelsOwed || 0);
  await f.dm({ type: "campaign", milestoneAuto: false }); await wait(700); // (the DM presses something: at work from here on)
  await f.give("Bright Lamp", 0);
  await until("the DM is told", () => told() === 1);
  await wait(600); await f.sync(dm);
  assert.deepEqual(owed(), [0, 0, 0, 0], "the DM is at work: the DM gives the level");
  assert.match(lines(dm).find(x => /Milestone reached/.test(x)), /Give the level with "\+1 level to all", or tick "Milestone levels by themselves"\.$/);
  assert.equal(lines(seats[0]).some(x => /^⭐|🔒/.test(x)), false);
  // the DM gives that level by hand; the milestone is not paid a second time, by itself or later
  await f.dm({ type: "levelUp" }); await f.sync(dm);
  assert.deepEqual(owed(), [1, 1, 1, 1]);
  await wait(1500); await f.sync(dm);
  assert.deepEqual(owed(), [1, 1, 1, 1]);
  assert.equal(lines(dm).some(x => /Milestone level given by itself/.test(x)), false);
  // the switch: the next thing gives its level with the DM at work; off again, the one after is only said
  await f.dm({ type: "campaign", milestoneAuto: true }); await f.sync(dm);
  assert.deepEqual(dm.state().milestones, { auto: true });
  await f.give("Old Key", 1);
  await until("the second thing's level is owed", () => owed().every(n => n === 2));
  assert.ok(lines(dm).some(x => /^🔒 Milestone level given by itself: The party has the Old Key/.test(x)));
  await f.dm({ type: "campaign", milestoneAuto: false }); await f.give("Silver Bell", 2);
  await until("the DM is told of the third", () => told() === 2);
  await wait(600); await f.sync(dm);
  assert.deepEqual(owed(), [2, 2, 2, 2]);
});
