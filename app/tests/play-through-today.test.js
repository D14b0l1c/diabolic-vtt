// Run from repository root: node --test app/tests/play-through-today.test.js
// What a whole game with nobody running the table still got wrong: a fight that could not end (a monster one square away
// behind a wall), and the last net under every such fight.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { HALL, OTHER, seg, envelope, fixture, sheet, until } = require("./darkness-kit");
const { asDM } = require("./no-dm-kit");
const { actionHeaders, fetchTimed, forgetDM, closeDM } = require("./server-test-kit");

// (AUTO_DM_IDLE_MS: a look through a DM's eyes in the middle of a test does not hold the table up for a minute)
const FAST = { AUTO_STEP_MS: "60", AUTO_GONE_MS: "200", AUTO_ANSWER_MS: "200", AUTO_TURN_MS: "300", AUTO_WIPE_MS: "800", AUTO_DM_IDLE_MS: "300" };
const A = "hero-00a", B = "hero-00b", C = "hero-00c";
const sleep = ms => new Promise(r => setTimeout(r, ms));

// The DM's screen never stays: a scene is set, the server restarted, and only the players come.
async function table(t, { prepare, change, configuration = null, things, exits, three, env } = {}) {
  const f = await fixture(t, { configuration, env: { ...FAST, ...env } });
  await f.dm({ type: "grid", url: HALL, cols: 20 });
  if (three) { await f.dm({ type: "sheet", owner: "Player Three", sheet: sheet(C, "Hero C") }); await f.sync(f.watcher); await f.move("Hero C", 0.525, 0.725); }
  if (prepare) await prepare(f);
  const saved = await f.saved();
  await f.stop();
  if (change) change(saved);
  fs.writeFileSync(f.file, JSON.stringify(saved));
  if (things) { const dir = path.join(f.data, "..", "content", "content"); fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(path.join(dir, "map-things.json"), JSON.stringify(things)); }
  if (exits) { const dir = path.join(f.data, "..", "content", "content"); fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(path.join(dir, "map-exits.json"), JSON.stringify({ version: 1, exits })); }
  forgetDM(f.base);
  await f.start();
  f.one = await f.screen("player", "Player One", A);
  f.two = await f.screen("player", "Player Two", B);
  if (three) f.three = await f.screen("player", "Player Three", C);
  f.send = async (screen, a) => {
    const r = await fetchTimed(f.base + "/api/action", { method: "POST", headers: await actionHeaders(f.base, "player", screen.name), body: JSON.stringify({ who: screen.name, role: "player", connection: screen.id, ...a }) });
    return r.status === 200 ? r.json() : { status: r.status };
  };
  f.own = (screen, id) => screen.state().tokens.find(k => k.sheetId === id);
  f.look = () => { const own = f.own(f.one, A); return f.send(f.one, { type: "move", id: own.id, x: own.x, y: own.y }); };
  f.chat = () => [...f.one.hello.state.chat, ...f.one.messages.filter(m => m.type === "chat").map(m => m.entry)].map(e => e.text || e.label || "");
  f.fight = () => (f.one.state().init || {})[HALL];
  f.once = async a => { const [status, text] = await asDM(f.base, a); assert.ok(status === 200 || status === 204, a.type + ": " + status + " " + text); };
  // (through a DM's eyes, for what a player's screen does not show; that DM's screen is closed again, so no DM's screen
  // stays at the table: with one connected, the table passes no turn for a hero whose player is at a screen)
  f.all = async () => { const saved = await f.saved(); closeDM(f.base); return saved; };
  return f;
}
const monster = (f, x, y, extra = {}) => f.dm({ type: "add", map: HALL, url: "", name: "Grumble", kind: "monster", x, y, hpMax: 40, ...extra });
const sturdy = saved => { for (const s of saved.sheets) Object.assign(s, { hp: 200, hpMax: 200 }); };
const begin = async f => {
  await f.look();
  await until("the fight starts", () => f.fight(), 20000);
  await f.send(f.one, { type: "initMine", sheetId: A });
  await f.send(f.two, { type: "initMine", sheetId: B });
};
const tokenOf = (saved, name) => saved.tokens.find(k => k.name === name);

test("a monster one square from a hero behind a wall it cannot get round gives up, and the fight ends", async t => {
  // a closed box of walls far from everybody; in the fight the monster ends up inside it, a hero one square outside
  const box = [[0.5, 0.1, 0.55, 0.1], [0.55, 0.1, 0.55, 0.15], [0.55, 0.15, 0.5, 0.15], [0.5, 0.15, 0.5, 0.1]].map(s => seg(...s));
  const f = await table(t, { configuration: envelope(HALL, { walls: box }), prepare: f => monster(f, 0.525, 0.525), change: sturdy });
  await begin(f);
  const before = await f.all();
  await f.once({ type: "move", id: tokenOf(before, "Grumble").id, x: 0.525, y: 0.125 });
  await f.once({ type: "move", id: tokenOf(before, "Hero A").id, x: 0.475, y: 0.125 });
  await f.once({ type: "move", id: tokenOf(before, "Hero B").id, x: 0.425, y: 0.125 });
  // (no monster near anyone: the fight may say so as well as that the monster gives up)
  await until("it ends by itself", () => !f.fight() && f.chat().some(x => /gives up\.|give up\.|cannot get to anyone\. The fight is over\.|No monster is near\. The fight is over\./.test(x)), 90000).catch(e => { throw Error(e.message + " " + JSON.stringify([f.fight(), f.chat().slice(-8)])); });
  await sleep(1500);
  assert.ok(!f.fight(), "and does not start again");
  const after = await f.all(), m = tokenOf(after, "Grumble");
  assert.ok(m, "it stays on the map");
  assert.deepEqual([m.x, m.y, m.lost], [0.525, 0.125, true]);
});

test("six whole rounds in which nobody loses a hit point: the free monsters give up and the fight is over", async t => {
  const f = await table(t, { prepare: f => monster(f, 0.325, 0.525), change: sturdy });
  await begin(f);
  // (both heroes slip out of sight: the monster finds nobody to strike, and nobody strikes it)
  const before = await f.all();
  for (const name of ["Hero A", "Hero B"]) await f.once({ type: "update", id: tokenOf(before, name).id, hidden: true });
  const hp = Object.fromEntries((await f.all()).sheets.map(s => [s.id, s.hp]));
  await until("the monster gives up", () => f.chat().some(x => /^Nobody has been hurt for a long while\. The Grumble gives up\.$/.test(x)), 120000);
  await until("the fight is over", () => !f.fight(), 5000);
  assert.ok(f.chat().includes("The fight is over. You can move on."));
  const after = await f.all(), m = tokenOf(after, "Grumble");
  assert.equal(m.hp === undefined ? 40 : m.hp, 40, "unhurt, and still on the map");
  assert.equal(m.lost, true);
  assert.deepEqual(Object.fromEntries(after.sheets.map(s => [s.id, s.hp])), hp, "nobody lost a hit point in those rounds");
});

test("a room's guardian is never sent away, however long nobody is hurt", async t => {
  const things = { version: 1, maps: {}, guardians: [{ map: "00 Start", names: ["Grumble"], until: ["never-done"], say: "It does not stir." }] };
  const f = await table(t, { things, prepare: f => monster(f, 0.325, 0.525), change: saved => { sturdy(saved); tokenOf(saved, "Grumble").woken = true; } });
  await begin(f);
  const before = await f.all();
  for (const name of ["Hero A", "Hero B"]) await f.once({ type: "update", id: tokenOf(before, name).id, hidden: true });
  await until("nine rounds go by", () => !f.fight() || f.fight().round >= 9, 150000);
  assert.ok(f.fight(), "the fight is still on");
  const after = await f.all(), m = tokenOf(after, "Grumble");
  assert.ok(after.init[HALL].foes.includes(m.id), "the guardian is still in it");
  assert.ok(!m.lost, "and was not sent away");
  assert.ok(!f.chat().some(x => /gives up|give up/.test(x)), JSON.stringify(f.chat().slice(-6)));
});

// ----- one group again -----
const NORTH = [{ map: "00 Start", name: "North way", area: [0, 0, 1, 0.15], to: "01 Other" }];
const exitAsk = screen => (screen.state().fightAsk || {}).exit;
const goNorth = (f, screen, id, x) => f.send(screen, { type: "move", id: f.own(screen, id).id, x, y: 0.075 });

test("a hero who once went on alone is asked to come along like everyone else when the others stand on its map again", async t => {
  // as the game leaves it: two heroes still a group, the third in none (it pressed Go alone, and the others caught up)
  const f = await table(t, { three: true, exits: NORTH, env: { AUTO_ANSWER_MS: "60000" }, change: saved => { saved.bands = [{ leader: A, members: [A, B] }]; } });
  await f.look();
  await goNorth(f, f.one, A, 0.225);
  const how = await until("the leaver is asked how", () => exitAsk(f.one));
  assert.equal((await f.send(f.one, { type: "exitAnswer", id: how.id, key: "ask" })).message, "Who's with you? Waiting for an answer.");
  const asked = await until("the hero who went alone before is asked too", () => { const x = exitAsk(f.three); return x && /Hero A is going to 01 Other\. Go together\?/.test(x.text) && x; });
  await until("and the other one", () => exitAsk(f.two) && /Go together/.test(exitAsk(f.two).text));
  await f.send(f.three, { type: "exitAnswer", id: asked.id, key: "join" });
  await f.send(f.two, { type: "exitAnswer", id: exitAsk(f.two).id, key: "join" });
  await until("all three arrive", () => [A, B, C].every(id => f.one.state().sheets.find(s => s.id === id).room === OTHER));
  const bands = (await f.all()).bands;
  assert.equal(bands.length, 1);
  assert.deepEqual([...bands[0].members].sort(), [A, B, C], "one group again");
});

test("heroes who arrive where another hero waits are one group with it again", async t => {
  // the third hero went ahead alone; the two who stayed are a group of their own
  const f = await table(t, { three: true, exits: NORTH, env: { AUTO_ANSWER_MS: "60000" }, prepare: f => f.dm({ type: "room", id: C, url: OTHER }),
    change: saved => { saved.bands = [{ leader: B, members: [A, B] }]; } });
  await f.look();
  await goNorth(f, f.one, A, 0.225);
  const how = await until("the leaver is asked how", () => exitAsk(f.one));
  await f.send(f.one, { type: "exitAnswer", id: how.id, key: "ask" });
  const asked = await until("the other is asked", () => exitAsk(f.two));
  await f.send(f.two, { type: "exitAnswer", id: asked.id, key: "join" });
  await until("both arrive", () => [A, B].every(id => f.one.state().sheets.find(s => s.id === id).room === OTHER));
  const bands = (await f.all()).bands;
  assert.equal(bands.length, 1, JSON.stringify(bands));
  assert.deepEqual([...bands[0].members].sort(), [A, B, C], "whoever was there is with whoever arrives");
});

// ----- resting after a fight -----
const WOKE = "You wake up! You have 1 HP. Rest to feel better.";
const fighter = (s, hp) => Object.assign(s, { hp, hpMax: 100, ac: 30, abil: { str: 16, dex: 14, con: 14, int: 10, wis: 10, cha: 10 }, attacks: [{ name: "Longsword", hit: 30, dmg: "1d8+3 slashing" }] });
const grumble = f => f.one.state().tokens.find(k => k.name === "Grumble");

test("when the fight is won every hero is asked to rest, once; one at half health or less is told so", async t => {
  const f = await table(t, { prepare: f => monster(f, 0.275, 0.525, { hpMax: 1 }), change: saved => { fighter(saved.sheets.find(s => s.id === A), 40); fighter(saved.sheets.find(s => s.id === B), 100); } });
  await begin(f);
  assert.equal(exitAsk(f.one), undefined, "nothing is asked while the fight is on");
  // (a natural 1 misses: the hero swings on each of its turns until the monster is down)
  for (const end = Date.now() + 60000; f.fight() && Date.now() < end;) { const m = grumble(f); if (m) await f.send(f.one, { type: "fightDo", targetId: m.id, key: "atk:0" }); await sleep(80); }
  await until("the fight is won", () => !f.fight() && f.chat().some(x => /You won! The fight is over\./.test(x)), 5000);
  const ask = await until("the hurt hero is asked to rest", () => exitAsk(f.one));
  const hp = f.one.state().sheets.find(s => s.id === A).hp;
  assert.ok(hp > 0 && hp <= 50, "still at half health or less: " + hp);
  assert.equal(ask.text, `The fight is over. You are hurt: ${hp} of 100 HP. Rest now?`);
  assert.deepEqual(ask.options.map(o => [o.key, o.label]), [["rest", "Rest now"], ["later", "Keep going"]]);
  await f.look();
  assert.equal((await until("the healthy hero is asked too", () => exitAsk(f.two))).text, "The fight is over. Rest now?");
  assert.equal((await f.send(f.one, { type: "exitAnswer", id: ask.id, key: "rest" })).message, "Fully rested!");
  await until("rested", () => f.one.state().sheets.find(s => s.id === A).hp === 100);
  await f.look();
  assert.equal(exitAsk(f.one), undefined, "asked once");
});

test("the wake-up card's Rest is not offered while a fight is on where the hero stands: it comes when the fight is over", async t => {
  // (no step passes by itself: the fight that starts stays as it is until the test ends it)
  const f = await table(t, { env: { AUTO_STEP_MS: "600000", AUTO_GONE_MS: "600000", AUTO_ANSWER_MS: "600000", AUTO_TURN_MS: "600000" }, prepare: f => monster(f, 0.275, 0.525),
    change: saved => { fighter(saved.sheets.find(s => s.id === A), 1); saved.wakeAsks = { [A]: { id: "woke-1", at: Date.now() + 5000 } }; } });
  await f.look();
  await until("the fight starts", () => f.fight(), 20000);
  await f.look();
  assert.equal(exitAsk(f.one), undefined, "no Rest card in the fight");
  assert.equal((await f.send(f.one, { type: "exitAnswer", id: "woke-1", key: "rest" })).message, "Not in the middle of a fight. You can rest when it is over.");
  assert.equal(f.one.state().sheets.find(s => s.id === A).hp, 1);
  const all = await f.all();
  await f.once({ type: "update", id: tokenOf(all, "Grumble").id, hp: 0 });
  await until("the fight is over", () => !f.fight());
  const ask = await until("the card comes now", () => exitAsk(f.one));
  assert.deepEqual([ask.id, ask.text], ["woke-1", WOKE]);
  assert.equal((await f.send(f.one, { type: "exitAnswer", id: ask.id, key: "rest" })).message, "Fully rested!");
});

// ----- the next-step line -----
test("with several doors the story keeps shut on a map, the next-step line names what the way out asks for, as that door does", async t => {
  const story = [
    { id: "door-side", event: "side-room-open", map: "00 Start", lock: { map: "00 Start", door: [0.2, 0.5], needs: [{ event: "ward-side", say: "Work the side ward on the door." }] } },
    { id: "door-out", event: "way-out-open", map: "00 Start", lock: { map: "00 Start", door: [0.5, 0.02], needs: [{ event: "ward-first", say: "Set the first ward in its chamber." }, { event: "ward-second", say: "Set the second ward in its chamber." }] } }];
  const f = await table(t, { things: { version: 1, maps: {}, story }, exits: [{ map: "00 Start", name: "North door", area: [0, 0, 1, 0.15], to: "01 Other", door: [0.5, 0.01] }] });
  await f.look();
  const line = await until("the next step is shown", () => f.one.state().storyNow);
  assert.equal(line, "Set the first ward in its chamber.", "the way out first, not the side room's door");
});

test("a guardian's room that is done names the room that comes next, where a way out leads to a door the story still keeps shut", async t => {
  const things = { version: 1, maps: {}, guardians: [{ map: "00 Start", names: ["Grumble"], until: ["never-done"], say: "It does not stir." }],
    story: [{ id: "door-next", event: "next-room-open", map: "01 Other", lock: { map: "01 Other", door: [0.5, 0.9], needs: [{ event: "seal-next", say: "Solve the seal at the door." }] } }] };
  const f = await table(t, { things, exits: [{ map: "00 Start", name: "North door", area: [0, 0, 1, 0.15], to: "01 Other" }] });
  await f.look();
  const line = await until("the next step is shown", () => f.one.state().storyNow);
  assert.equal(line, "All done here! Go out through the North door. Next: Other.");
});
