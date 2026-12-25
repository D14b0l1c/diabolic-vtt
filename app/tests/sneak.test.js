// Run from repository root: node --test app/tests/sneak.test.js
// Players choose how they play: hiding and invisibility between players (each other player rolls to notice, on their own
// screen, and is sent the hero only when the roll says so), and leaving a map with the others asked or alone without a word.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const Sneak = require("../engine/sneak.js");
const Fight = require("../client/fight.js");
const { HALL, OTHER, fixture, sheet, until } = require("./darkness-kit");
const { actionHeaders, fetchTimed, forgetDM } = require("./server-test-kit");

const FAST = { AUTO_STEP_MS: "100", AUTO_GONE_MS: "300", AUTO_ANSWER_MS: "60000", AUTO_TURN_MS: "60000" };
const A = "hero-00a", B = "hero-00b", C = "hero-00c";
// a look that finds nobody hiding: the table's plain answer, whatever the die showed (tests/guided-exploration.test.js)
const NOTHING = /^(You don't notice anything\.( A friend can still try\.)?|You look and listen carefully\. You see no creatures and no traps\.|You look around again but notice nothing new\.)$/;
const sleep = ms => new Promise(r => setTimeout(r, ms));
// numbers no die can get round: a keen eye rolls 23 or more, a dull one 15 or less; a master sneak rolls 23 or more, a clumsy one 15 or less
const KEEN = { level: 20, abil: { wis: 30 }, skills: { Perception: 2 } }, DULL = { abil: { wis: 1 } };
const MASTER = { level: 20, abil: { dex: 30 }, skills: { Stealth: 2 } }, CLUMSY = { abil: { dex: 1 } }, NIMBLE = { abil: { dex: 30 } }; // NIMBLE: passive Stealth 20

// The DM's screen sets the scene and leaves; only the players come. heroes: { id: what the sheet gets }. three: a third hero and player.
async function table(t, { heroes = {}, three = false, exits = false, env, change, screens = [A, B, ...(three ? [C] : [])] } = {}) {
  const f = await fixture(t, { configuration: null, env: { ...FAST, ...env } });
  if (three) { await f.dm({ type: "sheet", owner: "Player Three", sheet: sheet(C, "Hero C") }); await f.sync(f.watcher); await f.move("Hero C", 0.525, 0.725); }
  if (exits) {
    const content = path.join(path.dirname(f.data), "content", "content");
    fs.mkdirSync(content, { recursive: true });
    fs.writeFileSync(path.join(content, "map-exits.json"), JSON.stringify({ version: 1, exits: [{ map: "00 Start", name: "North way", area: [0, 0, 1, 0.15], to: "01 Other" }] }));
  }
  const saved = await f.saved();
  await f.stop();
  for (const s of saved.sheets) Object.assign(s, heroes[s.id] || {});
  if (change) change(saved);
  fs.writeFileSync(f.file, JSON.stringify(saved));
  forgetDM(f.base);
  await f.start();
  const names = { [A]: "Player One", [B]: "Player Two", [C]: "Player Three" };
  f.at = {};
  for (const id of screens) f.at[id] = await f.screen("player", names[id], id);
  f.send = async (id, a) => {
    const screen = f.at[id];
    const r = await fetchTimed(f.base + "/api/action", { method: "POST", headers: await actionHeaders(f.base, "player", screen.name), body: JSON.stringify({ who: screen.name, role: "player", connection: screen.id, ...a }) });
    return r.status === 200 ? r.json() : { status: r.status };
  };
  f.state = id => f.at[id].state();
  f.tokenOf = (viewer, id) => f.state(viewer).tokens.find(k => k.sheetId === id);
  f.chat = id => [...f.at[id].hello.state.chat, ...f.at[id].messages.filter(m => m.type === "chat").map(m => m.entry)];
  f.words = id => f.chat(id).map(e => e.text || e.label || "");
  f.mine = (id, key) => f.send(id, { type: "fightDo", targetId: f.tokenOf(id, id).id, key });
  f.conds = (id, conds) => f.send(id, { type: "update", id: f.tokenOf(id, id).id, conds });
  f.notice = id => until(id + " is asked to roll", () => (f.state(id).fightAsk || {}).notice);
  f.roll = async id => { const ask = await f.notice(id); return f.send(id, { type: "exitAnswer", id: ask.id, key: "roll" }); };
  f.north = (id, x = 0.225) => f.send(id, { type: "move", id: f.tokenOf(id, id).id, x, y: 0.075 });
  // the game looks round at the first thing a player does
  const own = f.tokenOf(screens[0], screens[0]);
  await f.send(screens[0], { type: "move", id: own.id, x: own.x, y: own.y });
  return f;
}

test("the rules of a cloak: each viewer is judged alone", () => {
  const rec = Sneak.fresh("c1", { hidden: true, invisible: false, dc: 15, map: "m", x: 0.1, y: 0.1 });
  assert.equal(Sneak.status(rec, "b"), "clear", "not rolled yet: still seen");
  assert.equal(Sneak.settle(rec, "b", 15), true, "a tie notices, as for monsters");
  assert.equal(Sneak.settle(rec, "c", 14), false);
  assert.deepEqual([Sneak.status(rec, "b"), Sneak.status(rec, "c")], ["clear", "none"]);
  assert.equal(Sneak.status(rec, "c", { aware: true }), "clear", "a sense that needs no roll");
  assert.equal(Sneak.table(rec), "clear");
  assert.equal(Sneak.moved(rec, 0.2, 0.1), false, "a hider who was spotted stays spotted");
  // invisible: located is a marker, and only until the hero moves
  const inv = Sneak.fresh("c2", { hidden: false, invisible: true, dc: 12, map: "m", x: 0.1, y: 0.1 });
  Sneak.settle(inv, "b", 12); Sneak.settle(inv, "c", 3);
  assert.deepEqual([Sneak.status(inv, "b"), Sneak.status(inv, "c"), Sneak.status(inv, "d", { all: true }), Sneak.table(inv)], ["marker", "none", "clear", "none"]);
  Sneak.grant(inv, "c", true);
  assert.equal(Sneak.status(inv, "c"), "clear", "a spell that shows the invisible");
  assert.equal(Sneak.moved(inv, 0.3, 0.1), true);
  assert.deepEqual([Sneak.status(inv, "b"), Sneak.status(inv, "c")], ["none", "clear"]);
  assert.match(Sneak.reminder(rec), /gives you away/);
  assert.equal(Sneak.badge(inv), "Invisible");
});

test("the list of every way out of sight the table knows, and the Sneak buttons", () => {
  const names = Sneak.TRIGGERS.map(x => x.name).join(" | ");
  for (const n of ["Sneak (before a fight)", "Hide (in a fight", "Cunning Action", "Vanish", "Invisibility (spell)", "Greater Invisibility", "Mislead", "Etherealness", "Empty Body", "One with Shadows", "by hand", "Pass without Trace", "Camouflage", "True Seeing", "See Invisibility", "Blindsense", "Feral Senses"]) assert.ok(names.includes(n), n);
  for (const x of Sneak.TRIGGERS) { assert.ok(["hidden", "invisible", "bonus", "sense"].includes(x.kind)); assert.ok(x.others && x.ends, x.name); }
  // the spells on that list are ones the table plays, and the powers are on a hero's card
  const Outcomes = require("../engine/spell-outcomes.js"), all = JSON.stringify(Outcomes);
  for (const id of ["invisibility", "greater-invisibility", "mislead", "etherealness"]) assert.ok(new RegExp(`"${id}":\\{[^}]*"invisible":true`).test(all.replace(/\s/g, "")) || /invisible/.test(JSON.stringify(Outcomes.outcome ? Outcomes.outcome(id) : Outcomes[id] || Outcomes.OUTCOMES?.[id] || "")), id);
  const powers = fs.readFileSync(path.join(__dirname, "..", "engine", "play-powers.js"), "utf8");
  for (const key of ["empty-body", "shadows", "vanish", "camouflage"]) assert.ok(powers.includes(`"${key}"`), key);
  assert.equal(Sneak.groupOf("trick:hide", "trick"), "sneak");
  assert.equal(Sneak.groupOf("spell:invisibility", "extra"), "sneak");
  assert.equal(Sneak.groupOf("spell:fireball", "magic"), "magic");
  const html = Fight.cardHtml({ name: "My moves", picture: "", kind: "self", note: "", choices: [{ key: "trick:hide", group: "sneak", label: "Sneak", sub: "Stealth +2" }, { key: "x", group: "attack", label: "Hit", sub: "" }] }, "", false);
  assert.match(html, /<h4>Sneak<\/h4>.*data-key="trick:hide"/s);
  assert.deepEqual(Sneak.exitOptions("quiet").map(o => [o.key, !!o.pick]), [["ask", false], ["quiet", true], ["stay", false]]);
  assert.deepEqual(Sneak.exitOptions().filter(o => o.pick).map(o => o.key), ["ask"]);
});

test("a hero sneaks: the other player is asked to roll, and a keen eye keeps seeing them", async t => {
  const f = await table(t, { heroes: { [A]: CLUMSY, [B]: KEEN } });
  const card = (await f.send(A, { type: "fightCard", targetId: f.tokenOf(A, A).id })).card;
  assert.deepEqual(card.choices.filter(c => c.group === "sneak").map(c => c.key), ["trick:hide"]);
  const out = await f.mine(A, "trick:hide");
  assert.match(out.message, /friends must roll/);
  const ask = await f.notice(B);
  assert.match(ask.text, /^Hero A slips out of sight! Roll to notice/);
  assert.deepEqual(ask.options.map(o => [o.key, o.label]), [["roll", "Roll to notice"]]);
  assert.match(ask.options[0].sub, /^Perception \+\d+/);
  assert.deepEqual(Fight.askParts(f.state(B), false, HALL)[0].buttons.map(b => [b.does, b.label]), [["notice", "Roll to notice"]]);
  assert.ok(f.tokenOf(B, A), "until the roll they still see the hero");
  assert.equal((f.state(A).fightAsk || {}).notice, undefined, "the hider is not asked");
  // the hider's Stealth roll is the hider's own
  assert.ok(f.chat(A).some(e => e.label === "Hero A: Hide" && e.roll), "the hider sees the roll");
  assert.ok(!f.at[B].raw.includes("Hero A: Hide"), "nobody else is sent it");
  assert.deepEqual((await f.roll(B)).message, "You still see Hero A.");
  await until("the question goes", () => !(f.state(B).fightAsk || {}).notice);
  assert.ok(f.tokenOf(B, A));
  assert.ok(f.chat(B).some(e => e.label === "Hero B: Perception" && e.roll && e.roll.total >= 23), "the roll is in the roller's own log");
  assert.ok(!f.at[A].raw.includes("Hero B: Perception"), "and only there");
  // the hider is told how they stand, and gets the way back
  assert.equal(f.state(A).sneak.tokens[f.tokenOf(A, A).id], "Hidden");
  assert.match(f.state(A).sneak.note, /^You are hidden\. .*gives you away/);
  assert.equal(f.state(B).sneak, undefined);
  const again = (await f.send(A, { type: "fightCard", targetId: f.tokenOf(A, A).id })).card.choices.filter(c => c.group === "sneak");
  assert.deepEqual(again.map(c => [c.key, c.off || ""]), [["trick:hide", "You are already sneaking."], ["trick:unhide", ""]].filter(([k]) => again.some(c => c.key === k)));
  assert.ok(again.some(c => c.key === "trick:unhide"));
});

test("a master sneak is lost to a dull eye: no token, no sheet's token, no name on the map; looking finds nothing; stepping out shows them", async t => {
  const f = await table(t, { heroes: { [A]: MASTER, [B]: DULL } });
  await f.mine(A, "trick:hide");
  assert.equal((await f.roll(B)).message, "You lose sight of them.");
  await until("Hero A is gone from the other screen", () => !f.tokenOf(B, A));
  const own = f.tokenOf(A, A);
  assert.ok(own, "the hider always sees themselves");
  // the hider moves: nothing of it reaches the other player
  const before = f.at[B].raw.length;
  await f.send(A, { type: "move", id: own.id, x: 0.325, y: 0.525 });
  await until("the hider has moved", () => f.tokenOf(A, A).x === 0.325);
  await sleep(300);
  const since = f.at[B].raw.slice(before);
  assert.ok(!since.includes(own.id) && !since.includes('"x":0.325'), "no token, no position");
  assert.ok(!JSON.stringify(f.state(B).tokens).includes("Hero A"));
  // Look around: a dull eye cannot reach a master's roll, and is told no number
  const look = await f.mine(B, "trick:search:Perception");
  assert.match(look.message, NOTHING);
  assert.ok(!f.tokenOf(B, A));
  assert.ok(!/Stealth|\b2[3-9]\b|\b3\d\b|\b4[0-2]\b/.test(f.words(B).filter(x => /Hero A/.test(x)).join(" ")), "the Stealth number is never told");
  // the DM's screen sees everybody, with a badge
  const dm = await f.screen("dm", "Test DM");
  const seen = dm.hello.state.tokens.find(k => k.sheetId === A);
  assert.ok(seen);
  assert.equal(dm.hello.state.sneak.tokens[seen.id], "Hidden");
  // stepping out of hiding
  assert.equal((await f.mine(A, "trick:unhide")).message, "You step back into view.");
  await until("Hero A is back on the other screen", () => f.tokenOf(B, A));
  assert.equal(f.state(A).sneak, undefined);
});

test("invisible: two viewers get different results, a located hero is only a marker until it moves, and Look around finds it again", async t => {
  const f = await table(t, { three: true, heroes: { [A]: NIMBLE, [B]: KEEN, [C]: DULL } });
  await f.conds(A, ["invisible"]);
  const [askB, askC] = [await f.notice(B), await f.notice(C)];
  assert.match(askB.text, /^Hero A turns invisible!/);
  assert.notEqual(askB.id, askC.id);
  assert.equal((await f.roll(B)).message, "You can tell someone is there.");
  assert.equal((await f.roll(C)).message, "You lose sight of them.");
  const own = f.tokenOf(A, A);
  const marker = await until("the keen eye has a marker", () => f.state(B).tokens.find(k => k.kind === "sensed"));
  assert.deepEqual([marker.name, marker.x, marker.y, marker.sheetId, marker.url], ["Someone is here", own.x, own.y, "", ""]);
  assert.notEqual(marker.id, own.id);
  await until("neither is sent the token itself", () => !f.tokenOf(B, A) && !f.tokenOf(C, A));
  assert.ok(!f.state(C).tokens.some(k => k.kind === "sensed"), "the dull eye has nothing at all");
  assert.equal(f.state(A).sneak.tokens[own.id], "Invisible");
  // it moves: the marker is gone
  await f.send(A, { type: "move", id: own.id, x: 0.325, y: 0.525 });
  await until("the marker goes", () => !f.state(B).tokens.some(k => k.kind === "sensed"));
  assert.match((await f.mine(C, "trick:search:Perception")).message, NOTHING);
  assert.equal((await f.mine(B, "trick:search:Perception")).message, "You spot someone you cannot see!");
  const found = await until("the marker is back", () => f.state(B).tokens.find(k => k.kind === "sensed"));
  assert.equal(found.x, 0.325);
  // the condition ends: everybody sees the hero
  await f.conds(A, []);
  for (const id of [B, C]) await until(id + " sees Hero A again", () => f.tokenOf(id, A));
  assert.ok(!f.state(B).tokens.some(k => k.kind === "sensed"));
});

test("a roll nobody presses is made by the table, at once for a player who is away", async t => {
  const f = await table(t, { three: true, screens: [A, B], heroes: { [A]: MASTER, [B]: DULL, [C]: DULL }, env: { NOTICE_MS: "1500" } });
  await f.mine(A, "trick:hide");
  await f.notice(B);
  const cloak = async () => (await f.saved()).cloaks[A];
  const first = await cloak();
  assert.ok(first.lost.includes(C), "the hero with no screen was rolled for at once");
  assert.ok(!first.lost.includes(B) && !first.seen.includes(B), "the player at a screen is waited for");
  assert.ok(f.tokenOf(B, A));
  await until("the table rolled for the slow player", () => f.words(B).includes("You lose sight of them."), 15000);
  await until("and the hero is gone from that screen", () => !f.tokenOf(B, A) && !(f.state(B).fightAsk || {}).notice);
  assert.ok(f.chat(B).some(e => e.label === "Hero B: Perception" && e.roll), "with the roll shown to them");
});

test("at a way out the one leaving chooses: going alone tells nobody, and the choice is remembered", async t => {
  const f = await table(t, { exits: true });
  const before = f.at[B].raw.length;
  const moved = await f.north(A);
  assert.equal(moved.message, "Go to 01 Other: how do you want to leave?", f.output);
  const ask = await until("the leaver is asked how", () => (f.state(A).fightAsk || {}).exit);
  assert.deepEqual(ask.options.map(o => [o.key, o.label, !!o.pick]), [["ask", "Ask the others to come", true], ["quiet", "Go alone, quietly", false], ["stay", "Stay here", false]]);
  assert.match(Fight.askHtml(Fight.askParts(f.state(A), false, HALL)), /class="fc-do fc-pick"[^>]*data-key="ask"/);
  assert.equal((f.state(B).fightAsk || {}).exit, undefined, "nobody else is asked yet");
  assert.equal((await f.send(A, { type: "exitAnswer", id: ask.id, key: "quiet" })).message, "You slip away quietly.");
  await until("the hero has gone", () => f.state(A).sheets.find(s => s.id === A).room === OTHER);
  await until("and is off the old map for the other player", () => !f.tokenOf(B, A));
  await sleep(400);
  // nothing the other player is sent says that they left, or where to
  const since = f.at[B].raw.slice(before);
  assert.ok(!/goes to|slips away|01 Other map\.png","x"|who's with/i.test(since), since.slice(0, 400));
  assert.deepEqual(f.at[B].messages.filter(m => m.type === "chat" && /Hero A/.test(JSON.stringify(m.entry))), []);
  assert.equal(f.state(B).sheets.find(s => s.id === A).room, undefined, "their sheet does not say where they are");
  assert.equal((f.state(B).fightAsk || {}).exit, undefined);
  assert.ok(!f.state(B).tokens.some(k => k.map === OTHER));
  // the DM alone is told
  const dm = await f.screen("dm", "Test DM");
  assert.ok(dm.hello.state.chat.some(e => e.secret && /Hero A slips away to 01 Other without a word/.test(e.text)));
  assert.equal(dm.hello.state.sheets.find(s => s.id === A).room, OTHER);
  dm.res.destroy();
  forgetDM(f.base);
  assert.equal((await f.saved()).exitPick[A], "quiet");
  // the one left behind is alone on the map: they just go, and meet the first hero as ever
  const went = await f.north(B, 0.775);
  assert.equal(went.went, B, JSON.stringify(went));
  await until("they meet", () => f.tokenOf(B, A) && f.tokenOf(A, B));
  assert.equal(f.state(B).sheets.find(s => s.id === A).room, OTHER);
});

test("asking the others to come is the flow as it was, and a hero out of sight is offered the quiet way first and is not asked along", async t => {
  const f = await table(t, { exits: true, heroes: { [A]: MASTER, [B]: DULL } });
  await f.north(A);
  let ask = await until("the leaver is asked how", () => (f.state(A).fightAsk || {}).exit);
  assert.equal((await f.send(A, { type: "exitAnswer", id: ask.id, key: "ask" })).message, "Who's with you? Waiting for an answer.");
  const asked = await until("the other player is asked", () => { const x = (f.state(B).fightAsk || {}).exit; return x && /Hero A is going to 01 Other\. Go together\?/.test(x.text) && x; });
  assert.deepEqual(asked.options.map(o => o.key), ["join", "stay"]);
  assert.ok(f.words(B).some(x => /Hero A asks: who's with me to 01 Other\?/.test(x)));
  await f.send(B, { type: "exitAnswer", id: asked.id, key: "stay" });
  await until("the leaver goes on alone", () => f.state(A).sheets.find(s => s.id === A).room === OTHER);
  assert.ok(f.words(B).some(x => /Hero A goes to 01 Other/.test(x)), "asked for and so told");
  assert.equal(f.state(B).sheets.find(s => s.id === A).room, OTHER);
  assert.equal((await f.saved()).exitPick[A], "ask");
});

test("a hidden hero at a way out has the quiet way marked, and is not asked to come when another leaves", async t => {
  const f = await table(t, { exits: true, heroes: { [A]: MASTER, [B]: DULL } });
  await f.mine(A, "trick:hide");
  await f.roll(B);
  await until("lost", () => !f.tokenOf(B, A));
  // the other hero leaves: the one they cannot see is not asked; with nobody to ask it is the question for going alone
  const alone = await f.north(B, 0.775);
  assert.equal(alone.message, "Go to 01 Other on your own?");
  assert.equal((f.state(A).fightAsk || {}).exit, undefined);
  const own = await until("asked", () => (f.state(B).fightAsk || {}).exit);
  await f.send(B, { type: "exitAnswer", id: own.id, key: "stay" });
  await f.send(B, { type: "move", id: f.tokenOf(B, B).id, x: 0.775, y: 0.525 });
  // the hidden hero leaves: quiet is the one marked, and going is not told
  await f.north(A);
  const ask = await until("the hider is asked how", () => (f.state(A).fightAsk || {}).exit);
  assert.deepEqual(ask.options.filter(o => o.pick).map(o => o.key), ["quiet"]);
  await f.send(A, { type: "exitAnswer", id: ask.id, key: "quiet" });
  await until("gone", () => f.state(A).sheets.find(s => s.id === A).room === OTHER);
  await sleep(300);
  assert.ok(!f.words(B).some(x => /goes to|slips away/.test(x)));
});
