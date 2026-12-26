// Run from repository root: node --test app/tests/family-play-fight.test.js
// What a first family game asked of fights and of the party: a room's creatures, the turn limit and its warning.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const Encounters = require("../engine/encounters.js");
const { HALL, fixture, sheet, until } = require("./darkness-kit");
const { asDM } = require("./no-dm-kit");
const { actionHeaders, fetchTimed, forgetDM } = require("./server-test-kit");

const serverText = fs.readFileSync(path.join(__dirname, "..", "server.js"), "utf8");
const FAST = { AUTO_STEP_MS: "60", AUTO_GONE_MS: "200", AUTO_ANSWER_MS: "200", AUTO_TURN_MS: "300", AUTO_WIPE_MS: "800", AUTO_DM_IDLE_MS: "300" };
const A = "hero-00a", B = "hero-00b", C = "hero-00c";
const sleep = ms => new Promise(r => setTimeout(r, ms));

// A scene is set through a DM's screen, the server restarted, and the players come: Player One with Hero A, Player Two with
// Hero B (and Player Three with Hero C). No DM's screen is there unless a test opens one (f.dmScreen).
async function table(t, { prepare, change, configuration = null, three, env } = {}) {
  const f = await fixture(t, { configuration, env: { ...FAST, ...env } });
  await f.dm({ type: "grid", url: HALL, cols: 20 });
  if (three) { await f.dm({ type: "sheet", owner: "Player Three", sheet: sheet(C, "Hero C") }); await f.sync(f.watcher); await f.move("Hero C", 0.525, 0.725); }
  if (prepare) await prepare(f);
  const saved = await f.saved();
  await f.stop();
  if (change) change(saved);
  fs.writeFileSync(f.file, JSON.stringify(saved));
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
  f.look = (screen = f.one, id = A) => { const own = f.own(screen, id); return f.send(screen, { type: "move", id: own.id, x: own.x, y: own.y }); };
  f.chat = (screen = f.two) => [...screen.hello.state.chat, ...screen.messages.filter(m => m.type === "chat").map(m => m.entry)].map(e => e.text || e.label || "");
  f.fight = (screen = f.two) => (screen.state().init || {})[HALL];
  f.once = async a => { const [status, text] = await asDM(f.base, a); assert.ok(status === 200 || status === 204, a.type + ": " + status + " " + text); };
  f.all = () => f.saved(); // (through a DM's eyes, for what a player's screen does not show)
  f.drop = screen => { screen.res.destroy(); };
  // whose turn it is: { id, screen } of a hero, or null on a monster's turn
  f.up = (screen = f.two) => {
    const it = f.fight(screen), o = it && !it.waiting && it.order[it.turn], k = o && screen.state().tokens.find(x => x.id === o.tokenId);
    return k && k.sheetId ? { id: k.sheetId, screen: k.sheetId === A ? f.one : k.sheetId === B ? f.two : f.three } : null;
  };
  return f;
}
const monster = (f, x, y, extra = {}) => f.dm({ type: "add", map: HALL, url: "", name: "Grumble", kind: "monster", x, y, hpMax: 40, ...extra });
const sturdy = saved => { for (const s of saved.sheets) Object.assign(s, { hp: 200, hpMax: 200 }); };
const begin = async f => {
  await f.look();
  await until("the fight starts", () => f.fight(), 30000);
  await f.send(f.one, { type: "initMine", sheetId: A });
  await f.send(f.two, { type: "initMine", sheetId: B });
  if (f.three) await f.send(f.three, { type: "initMine", sheetId: C });
  await until("everyone has rolled", () => f.fight() && !f.fight().waiting, 30000);
};
const tokenOf = (saved, name) => saved.tokens.find(k => k.name === name);

const dice = n => 1 + Math.floor(Math.random() * n);

test("a room with several creatures: each kind gets one before the rest is shared out", () => {
  assert.deepEqual(Encounters.mix(4, [3, 1, 1]), [2, 1, 1], "the last one listed is no longer left out by a low roll");
  assert.deepEqual(Encounters.mix(3, [4, 1, 1]), [1, 1, 1]);
  assert.deepEqual(Encounters.mix(6, [4, 1, 2]), [4, 1, 1]);
  for (let i = 0; i < 500; i++) {
    const kinds = 2 + (i % 3), total = kinds + dice(8) - 1, claims = Array.from({ length: kinds }, () => dice(4));
    const out = Encounters.mix(total, claims, dice);
    assert.equal(out.reduce((a, b) => a + b, 0), total, "the mix still sums to the total");
    assert.ok(out.every(n => n >= 1), `every kind is there (${total} of ${claims}: ${out})`);
  }
});

test("fewer creatures than kinds: the highest rolls come, and the dice break a tie, so no kind is always left out", () => {
  assert.deepEqual(Encounters.mix(2, [1, 3, 2]), [0, 1, 1]);
  const came = [0, 0, 0];
  for (let i = 0; i < 600; i++) {
    const out = Encounters.mix(2, [2, 2, 2], dice);
    assert.equal(out.reduce((a, b) => a + b, 0), 2);
    assert.ok(out.every(n => n <= 1), "never two of one kind while another is left out");
    out.forEach((n, k) => { came[k] += n; });
  }
  assert.ok(came.every(n => n > 100), `each kind comes in its turn (${came})`);
});

test("a whole room rolled for four heroes: every kind that shares the room is among the creatures", () => {
  const table = (name, creature, number) => ({ name, creature, token: "/t.png", number, dice: { encounter: 20, count: 4, behaviour: 6 },
    outcomes: [{ from: 1, to: 20, kind: "none" }], behaviours: [{ text: "Waiting", group: "guarding" }], maps: { hall: { once: true } } });
  const data = Encounters.normalize({ version: 1, level: "campaign", tables: [table("Singers", "Singer", "1d4"), table("Ghosts", "Ghost", "1d3"), table("Birds", "Bird", "1d3")] }, name => "/" + name, assert.fail);
  const tables = Encounters.tablesFor(data, "/hall");
  for (let i = 0; i < 300; i++) {
    const parts = Encounters.generateAll(tables, "/hall", { heroes: 4, grid: [20, 20] }, dice);
    assert.deepEqual(parts.map(p => p.table.creature), ["Singer", "Ghost", "Bird"], "four heroes meet at least four, so all three kinds come");
    assert.ok(parts.every(p => p.rolled.squares.length === p.rolled.count), "each has its squares");
  }
});

// ----- the turn limit -----
test("a turn nobody ends lasts five minutes by default", () => {
  assert.match(serverText, /turn: Number\(process\.env\.AUTO_TURN_MS\) \|\| 300000,/);
});

test("with no DM: the player is warned before the turn passes, may ask for more time, and is then passed over", async t => {
  const f = await table(t, { prepare: f => monster(f, 0.325, 0.525), change: sturdy, env: { AUTO_TURN_MS: "5000" } });
  await begin(f);
  const turn = await until("a hero's turn", () => f.up(), 60000), name = turn.id === A ? "Hero A" : "Hero B";
  const other = turn.screen === f.one ? f.two : f.one;
  const hurry = await until("the countdown starts on that player's screen", () => (turn.screen.state().fightAsk || {}).hurry, 60000);
  assert.ok(hurry.left > 0 && hurry.left <= 2500, "the last half of a short wait: " + hurry.left);
  assert.equal((other.state().fightAsk || {}).hurry, undefined, "nobody else is hurried");
  assert.ok(!f.chat().includes(`${name} waits this turn out.`), "not passed over yet");
  assert.deepEqual(await f.send(turn.screen, { type: "fightLost", key: "more" }), { message: "OK. Take your time." });
  await until("the countdown is gone", () => !(turn.screen.state().fightAsk || {}).hurry, 30000);
  assert.equal((f.up() || {}).id, turn.id, "and the turn is still theirs");
  await until("in the end the turn passes, and says so", () => f.chat().includes(`${name} waits this turn out.`), 60000);
  assert.deepEqual(await f.send(other, { type: "fightLost", key: "more" }).then(r => r.message === "OK. Take your time." || r.message === "That moment has passed."), true);
});

test("while a DM's screen is connected no hero with a player at a screen is passed over; one whose player has gone is", async t => {
  const f = await table(t, { prepare: f => monster(f, 0.325, 0.525), change: sturdy });
  const dm = await f.screen("dm", "Test DM"); // it sits there and does nothing: the fight runs itself
  await begin(f);
  const turn = await until("a hero's turn", () => f.up(), 60000), name = turn.id === A ? "Hero A" : "Hero B";
  await sleep(4000); // (many times the turn limit of this table)
  assert.equal((f.up(dm) || {}).id, turn.id, "the turn is still that hero's");
  assert.ok(!f.chat(dm).some(x => / waits this turn out\.$/.test(x)));
  assert.equal((turn.screen.state().fightAsk || {}).hurry, undefined, "and nothing counts down");
  f.drop(turn.screen);
  await until("its player gone, the hero is passed over", () => f.chat(dm).includes(`${name} waits this turn out.`), 60000);
});

test("a screen that drops for a moment and comes back does not cost its hero the turn", async t => {
  const f = await table(t, { prepare: f => monster(f, 0.325, 0.525), change: sturdy, env: { AUTO_TURN_MS: "600000", AUTO_GONE_MS: "4000" } });
  await begin(f);
  const turn = await until("a hero's turn", () => f.up(), 60000), name = turn.id === A ? "Hero A" : "Hero B", watcher = turn.screen === f.one ? f.two : f.one;
  await sleep(5000); // the turn is older than the short wait of a hero with no player
  f.drop(turn.screen);
  await f.screen("player", turn.screen.name, turn.id);
  await sleep(3000);
  assert.equal((f.up(watcher) || {}).id, turn.id, "the turn is still that hero's");
  assert.ok(!f.chat(watcher).includes(`${name} waits this turn out.`));
});

test("the countdown's words are short and plain", () => {
  const Fight = require("../client/fight.js");
  assert.equal(Fight.hurryText(42), "Your turn ends in 42 seconds.");
  assert.equal(Fight.hurryText(1), "Your turn ends in 1 second.");
  assert.equal(Fight.hurryText(0), "Your turn is ending.");
});
