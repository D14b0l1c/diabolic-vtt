// Run from repository root: node --test app/tests/milestone-levels.test.js
// Milestone levels (engine/milestone-levels.js): what a campaign's own data counts as a milestone gives every hero a level,
// once. With no DM at the table it is given by itself and each player takes it on the level-up screen; with a DM it is said
// to the DM, unless the DM switched "Milestone levels by themselves" on. Played on the shipped Winter Wonderland pack.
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

const pack = path.join(__dirname, "..", "..", "campaigns", "winter-wonderland");
const thingsFile = path.join(pack, "content", "map-things.json");
const things = () => JSON.parse(fs.readFileSync(thingsFile, "utf8"));
const skip = !(fs.existsSync(thingsFile) && Milestones.list(things()).length) && "the pack names no milestones";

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

test("Winter Wonderland's milestones are its five relics and its two great foes: seven levels, as its chapters say", { skip }, () => {
  const all = Milestones.list(require("../engine/map-things.js").load(pack));
  assert.equal(all.filter(m => m.kind === "held").length, 5); assert.equal(all.filter(m => m.kind === "beaten").length, 2); assert.equal(all.length, 7);
});

const FAST = { AUTO_STEP_MS: "100", AUTO_GONE_MS: "300", AUTO_ANSWER_MS: "600", AUTO_TURN_MS: "20000", AUTO_WIPE_MS: "300" };
const IDS = ["hero-a", "hero-b", "hero-c", "hero-d"];
const hero = (id, i) => ({ id, name: "Test Hero " + "ABCD"[i], cls: "Fighter 4", classes: [{ classId: "fighter", level: 4 }], level: 4, hp: 36, hpMax: 36, hitDice: "4d10", ac: 18, speed: 30,
  abil: { str: 16, dex: 14, con: 14, int: 10, wis: 12, cha: 10 }, skills: { Athletics: 1 }, attacks: [{ name: "Longsword", hit: 5, dmg: "1d8+3 slashing" }], features: "Typed by the player.\nChampion\nDefense" });

test("no DM: each relic the party holds gives every hero one level to take, once, through reload and rejoin; a DM is only told, unless the switch is on", { skip }, async t => {
  const relics = Milestones.list(things()).filter(m => m.kind === "held").map(m => m.name);
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "vtt-milestone-")), data = path.join(root, "data");
  fs.mkdirSync(data);
  const f = await serve(t, { root, data, content: pack, env: FAST }), file = path.join(data, "state.json");
  let dm = await f.screen("dm", "Test DM");
  for (const [i, id] of IDS.entries()) await f.dm({ type: "sheet", owner: "Player " + (i + 1), sheet: hero(id, i) });
  const give = async (name, i) => {
    await f.dm({ type: "partyLoot", op: "add", name, qty: 1 }); await f.sync(dm);
    await f.dm({ type: "partyTake", id: dm.state().party.items.find(x => x.name === name).id, sheetId: IDS[i % 4] });
  };
  const secret = screen => screen.messages.filter(m => m.type === "chat").map(m => m.entry.text || "");
  const owed = screen => screen.state().sheets.filter(s => !s.role).map(s => s.levelsOwed || 0);
  // ---- a DM at the table: the milestone is said to the DM and nothing is given
  await give(relics[0], 0); await give(relics[1], 1);
  await until("the DM is told of both", () => secret(dm).filter(x => /^🔒 Milestone reached: The party has the /.test(x)).length === 2);
  await f.sync(dm);
  assert.deepEqual(owed(dm), [0, 0, 0, 0], "with a DM at the table and the switch off the DM gives the level");
  assert.match(secret(dm).find(x => /Milestone reached/.test(x)), /Give the level with "\+1 level to all", or tick "Milestone levels by themselves"\.$/);
  // ---- the same saved game from before milestone levels were kept, played with no DM: both are given when the players sit down
  const players = async change => {
    if (dm) await f.sync(dm);
    dm = null; await new Promise(r => setTimeout(r, 500)); await f.stop();
    if (change) { const saved = JSON.parse(fs.readFileSync(file, "utf8")); change(saved); fs.writeFileSync(file, JSON.stringify(saved)); }
    forgetDM(f.base); await f.start();
    const list = []; for (const [i, id] of IDS.entries()) list.push(await f.screen("player", "Player " + (i + 1), id));
    return list;
  };
  let seats = await players(saved => { delete saved.milestones; });
  const send = async (i, a) => { const c = seats[i], r = await fetchTimed(f.base + "/api/action", { method: "POST", headers: await actionHeaders(f.base, "player", c.name), body: JSON.stringify({ who: c.name, role: "player", connection: c.id, ...a }) }); return r.status === 200 ? r.json() : { status: r.status, text: await r.text() }; };
  const mine = i => seats[i].state().sheets.find(s => s.id === IDS[i]);
  const chat = i => [...seats[i].hello.state.chat, ...seats[i].messages.filter(m => m.type === "chat").map(m => m.entry)].map(e => e.text || "");
  await until("every hero is owed two levels", () => IDS.every((id, i) => (mine(i) || {}).levelsOwed === 2));
  assert.equal(chat(0).filter(x => /^⭐ The party has the .+! Every hero gains a level\. Press Level up! on your hero and choose what it gets\.$/.test(x)).length, 2, chat(0).slice(-6).join(" | "));
  assert.equal(chat(0).some(x => /🔒/.test(x)), false, "the DM's line is not a player's");
  assert.equal(Ledger.xpView(mine(0)).ready, true, "Level up! is offered on the player's own screen");
  // the player takes the levels, one at a time, with the choices of each
  const plan = (await send(0, { type: "levelMine", sheetId: IDS[0], preview: true })).plan;
  assert.deepEqual([plan.from, plan.to], [4, 5]);
  const first = await send(0, { type: "levelMine", sheetId: IDS[0] });
  assert.deepEqual([first.level, first.again], [5, true], JSON.stringify(first));
  const second = await send(0, { type: "levelMine", sheetId: IDS[0], picks: { asi: { asi: { str: 2 } } } });
  assert.deepEqual([second.level, second.again], [6, false]);
  await until("the sheet arrives", () => mine(0).level === 6);
  assert.deepEqual([mine(0).levelsOwed, mine(0).abil.str, mine(0).attacks[0].hit, mine(0).attacks[0].dmg], [undefined, 18, 7, "1d8+4 slashing"], "level 6 gave the fighter its improvement, and the longsword follows");
  assert.deepEqual(await send(0, { type: "levelMine", sheetId: IDS[0] }), { message: "You cannot level up yet." });
  assert.deepEqual([1, 2, 3].map(i => [mine(i).level, mine(i).levelsOwed]), [[4, 2], [4, 2], [4, 2]], "the others keep theirs until their own players take them");
  // ---- reload and rejoin: nothing is given a second time, and a player who comes late still has what is owed
  await new Promise(r => setTimeout(r, 600));
  seats = await players();
  await new Promise(r => setTimeout(r, 1200));
  assert.deepEqual([0, 1, 2, 3].map(i => [mine(i).level, mine(i).levelsOwed || 0]), [[6, 0], [4, 2], [4, 2], [4, 2]]);
  assert.equal((await send(1, { type: "levelMine", sheetId: IDS[1] })).level, 5);
  assert.equal(JSON.parse(fs.readFileSync(file, "utf8")).milestones.done.length, 2);
  // ---- the DM comes back and switches the levels on: the next relic gives its level with the DM there
  dm = await f.screen("dm", "Test DM");
  await f.dm({ type: "campaign", milestoneAuto: true }); await f.sync(dm);
  assert.deepEqual(dm.state().milestones, { auto: true });
  await give(relics[2], 2);
  await until("the third relic's level is owed", () => (dm.state().sheets.find(s => s.id === IDS[2]) || {}).levelsOwed === 3);
  assert.deepEqual(dm.state().sheets.filter(s => !s.role).map(s => [s.level, s.levelsOwed || 0]), [[6, 1], [5, 2], [4, 3], [4, 3]]);
  assert.ok(secret(dm).some(x => /^🔒 Milestone level given by itself: The party has the /.test(x)));
  // switched off again: the next one is only said
  await f.dm({ type: "campaign", milestoneAuto: false }); await give(relics[3], 3);
  await until("the DM is told of the fourth", () => secret(dm).filter(x => /^🔒 Milestone reached/.test(x)).length === 1);
  await f.sync(dm);
  assert.deepEqual(dm.state().sheets.filter(s => !s.role).map(s => s.levelsOwed || 0), [1, 2, 3, 3]);
});
