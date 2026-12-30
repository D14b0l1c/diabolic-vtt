// Run from repository root: node --test app/tests/family-play-fight.test.js
// What a first game at home asked of fights and of the party: a room's creatures, the turn limit and its warning.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const Encounters = require("../engine/encounters.js");
const { HALL, OTHER, fixture, sheet, until } = require("./darkness-kit");
const { asDM } = require("./no-dm-kit");
const { actionHeaders, fetchTimed, forgetDM } = require("./server-test-kit");

const serverText = fs.readFileSync(path.join(__dirname, "..", "server.js"), "utf8");
const FAST = { AUTO_STEP_MS: "60", AUTO_GONE_MS: "200", AUTO_ANSWER_MS: "200", AUTO_TURN_MS: "300", AUTO_WIPE_MS: "800", AUTO_DM_IDLE_MS: "300" };
const A = "hero-00a", B = "hero-00b", C = "hero-00c";
const sleep = ms => new Promise(r => setTimeout(r, ms));

// A scene is set through a DM's screen, the server restarted, and the players come: Player One with Hero A, Player Two with
// Hero B (and Player Three with Hero C). No DM's screen is there unless a test opens one (f.dmScreen).
async function table(t, { prepare, change, configuration = null, three, env, encounters } = {}) {
  const f = await fixture(t, { configuration, env: { ...FAST, ...env } });
  await f.dm({ type: "grid", url: HALL, cols: 20 });
  if (three) { await f.dm({ type: "sheet", owner: "Player Three", sheet: sheet(C, "Hero C") }); await f.sync(f.watcher); await f.move("Hero C", 0.525, 0.725); }
  if (prepare) await prepare(f);
  const saved = await f.saved();
  await f.stop();
  if (change) change(saved);
  fs.writeFileSync(f.file, JSON.stringify(saved));
  if (encounters) { const dir = path.join(f.data, "..", "content", "content"); fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(path.join(dir, "encounters.json"), JSON.stringify(encounters)); }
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

// ----- how far away a monster is, and what reaches it -----
const ARMED = saved => {
  const a = saved.sheets.find(s => s.id === A);
  Object.assign(a, { hp: 200, hpMax: 200, abil: { str: 16, dex: 16, int: 16 }, attacks: [{ name: "Dagger", hit: 5, dmg: "1d4+3 piercing" }, { name: "Longsword", hit: 5, dmg: "1d8+3 slashing" },
    { name: "Shortbow", hit: 5, dmg: "1d6+3 piercing" }, { name: "Fire Bolt", hit: 5, dmg: "1d10 fire" }, { name: "Shocking Grasp", hit: 5, dmg: "1d8 lightning" }] });
  saved.autoFight = false; // no fight starts by itself: the card is read at leisure
};
test("a monster's card says how far away it is and what each attack reaches; a weapon it is beyond the range of is not offered", async t => {
  const f = await table(t, { prepare: f => monster(f, 0.925, 0.525), change: ARMED });
  const id = tokenOf(await f.all(), "Grumble").id;
  const card = async () => (await f.send(f.one, { type: "fightCard", targetId: id })).card;
  const put = async x => { await f.once({ type: "move", id, x, y: 0.525 }); await until("the monster stands there", () => (f.one.state().tokens.find(k => k.id === id) || {}).x === x); };
  const labels = c => c.choices.filter(x => x.group === "attack" || x.group === "magic").map(x => [x.label, x.sub || "", x.off || ""]);
  // 70 feet away: beyond a thrown dagger's long range (60) and a walk with the sword
  let c = await card();
  assert.equal(c.range, "70 ft away. Dagger (60 ft): move 10 ft closer. Longsword (5 ft): move 65 ft closer. Shortbow (320 ft): in range. Fire Bolt (120 ft): in range. Shocking Grasp (5 ft): move 65 ft closer.");
  assert.equal(c.walk, true, "the card still offers the walk toward it");
  assert.deepEqual(labels(c).filter(x => /Dagger|Longsword/.test(x[0])), [], "neither is on the card");
  assert.deepEqual(labels(c).find(x => x[0] === "Attack with Shortbow"), ["Attack with Shortbow", "From far away", ""]);
  assert.equal(labels(c).find(x => x[0] === "Cast Fire Bolt")[2], "");
  assert.equal(labels(c).find(x => x[0] === "Cast Shocking Grasp")[2], "Too far away: 70 ft. This reaches 5 ft. Move 65 ft closer first.", "a spell says the feet that are missing");
  assert.equal((await f.send(f.one, { type: "fightDo", targetId: id, key: "atk:0" })).message, "Too far away: 70 ft. This reaches 60 ft. Move 10 ft closer first.", "and a press that got through is told the same");
  // 50 feet: within the dagger's long range, so it is offered and says what the distance costs
  await put(0.725); c = await card();
  assert.deepEqual(labels(c).find(x => x[0] === "Attack with Dagger"), ["Attack with Dagger", "Far away: harder to hit (disadvantage)", ""]);
  assert.match(c.range, /^50 ft away\. Dagger \(60 ft\): far away, harder to hit\. Longsword \(5 ft\): move 45 ft closer\./);
  assert.equal(labels(c).find(x => x[0] === "Attack with Longsword"), undefined);
  // 30 feet: the hero can walk up to it this turn
  await put(0.525); c = await card();
  assert.deepEqual(labels(c).find(x => x[0] === "Attack with Longsword"), ["Attack with Longsword", "Walk up and hit", ""]);
  assert.match(c.range, /^30 ft away\. .*Longsword \(5 ft\): walk up and hit\./);
  // next to it
  await put(0.275); c = await card();
  assert.deepEqual(labels(c).find(x => x[0] === "Attack with Longsword"), ["Attack with Longsword", "Up close", ""]);
  assert.match(c.range, /^5 ft away\. Dagger \(60 ft\): in range\. Longsword \(5 ft\): in range\./);
  assert.equal(c.walk, undefined);
});

test("the card shows the line of distances, and the walk button when an attack was left off for the distance", () => {
  const Fight = require("../client/fight.js");
  const far = { name: "Elf", kind: "monster", picture: "", choices: [], range: "70 ft away. Longsword (5 ft): move 65 ft closer.", walk: true };
  assert.match(Fight.cardHtml(far, "", false), /<p class="fc-note fc-range">70 ft away\. Longsword \(5 ft\): move 65 ft closer\.<\/p>/);
  assert.match(Fight.cardHtml(far, "", false), /data-fight="walk">Walk next to it<\/button>/);
  const spell = { ...far, walk: undefined, choices: [{ key: "spell:x", group: "magic", label: "Cast X", off: "Too far away: 70 ft. This reaches 30 ft. Move 40 ft closer first." }] };
  assert.match(Fight.cardHtml(spell, "", false), /data-fight="walk"/);
  assert.doesNotMatch(Fight.cardHtml({ ...far, walk: undefined }, "", false), /data-fight="walk"/);
});

// ----- resting -----
const exitAsk = screen => (screen.state().fightAsk || {}).exit;
const fighter = (s, hp) => Object.assign(s, { hp, hpMax: 100, ac: 30, abil: { str: 16, dex: 14, con: 14, int: 10, wis: 10, cha: 10 }, attacks: [{ name: "Longsword", hit: 30, dmg: "1d8+3 slashing" }] });
const REST = [["rest", "Rest now"], ["later", "Keep going"]];
const hpOf = (screen, id) => screen.state().sheets.find(s => s.id === id).hp;

test("with no DM: a fight won offers the whole party a rest once, hurt or not; each player chooses", async t => {
  const f = await table(t, { prepare: f => monster(f, 0.275, 0.525, { hpMax: 1 }), change: saved => { fighter(saved.sheets.find(s => s.id === A), 90); fighter(saved.sheets.find(s => s.id === B), 100); } });
  await begin(f);
  assert.equal(exitAsk(f.one), undefined, "nothing is asked while the fight is on");
  for (const end = Date.now() + 90000; f.fight() && Date.now() < end;) {
    const m = f.one.state().tokens.find(k => k.name === "Grumble");
    if (m) await f.send(f.one, { type: "fightDo", targetId: m.id, key: "atk:0" });
    await sleep(80);
  }
  await until("the fight is won", () => !f.fight(), 30000);
  const one = await until("Hero A is asked", () => exitAsk(f.one)), two = await until("Hero B is asked", () => exitAsk(f.two));
  assert.deepEqual([one.text, two.text], ["The fight is over. Rest now?", "The fight is over. Rest now?"]);
  assert.deepEqual([one.options.map(o => [o.key, o.label]), two.options.map(o => [o.key, o.label])], [REST, REST]);
  assert.equal((await f.send(f.one, { type: "exitAnswer", id: one.id, key: "rest" })).message, "Fully rested!");
  await until("Hero A is at full health, and the table is told", () => hpOf(f.one, A) === 100 && f.chat().includes("Hero A takes a long rest."));
  assert.equal((await f.send(f.two, { type: "exitAnswer", id: two.id, key: "later" })).message, "You can rest later, under My hero.");
  await f.look(); await f.look(f.two, B);
  assert.deepEqual([exitAsk(f.one), exitAsk(f.two)], [undefined, undefined], "asked once");
});

test("with a DM at work: the fight the DM ends offers the same rest; Everyone rests and Offer a long rest are the DM's", async t => {
  const f = await table(t, { prepare: f => monster(f, 0.275, 0.525), change: saved => { fighter(saved.sheets.find(s => s.id === A), 40); fighter(saved.sheets.find(s => s.id === B), 100); saved.autoFight = false; } });
  const dm = await f.screen("dm", "Test DM"), tv = await f.screen("player", "Table");
  const asDm = async a => { const r = await fetchTimed(f.base + "/api/action", { method: "POST", headers: { "x-connection": dm.id }, body: JSON.stringify({ who: "Test DM", role: "dm", ...a }) }); return [r.status, r.status === 200 ? await r.json() : await r.text()]; };
  const said = (screen, text) => [...screen.hello.state.chat, ...screen.messages.filter(m => m.type === "chat").map(m => m.entry)].some(e => e.text === text);
  // a DM's own fight, ended by the DM
  assert.equal((await asDm({ type: "initAsk", map: HALL }))[0], 204);
  await until("the fight is on", () => f.fight());
  assert.equal((await asDm({ type: "sheetRest", id: "party", party: "offer" }))[1].message, "Not in the middle of a fight. They can rest when it is over.");
  // a hero away from the fight rests, and the DM is told who was left out
  assert.equal((await asDm({ type: "room", id: B, url: OTHER }))[0], 204);
  assert.deepEqual(await asDm({ type: "sheetRest", id: "party", party: "rest" }), [200, { message: "Fully rested: Hero B. Not Hero A: in a fight." }]);
  assert.equal((await asDm({ type: "room", id: B, url: HALL }))[0], 204);
  assert.equal((await asDm({ type: "update", id: dm.state().tokens.find(k => k.name === "Grumble").id, hp: 0 }))[0], 204); // the monster is beaten
  if (f.fight()) await asDm({ type: "initEnd", map: HALL });
  await until("the fight is over", () => !f.fight());
  const one = await until("Hero A is asked", () => exitAsk(f.one)), two = await until("Hero B is asked", () => exitAsk(f.two));
  assert.deepEqual([one.text, two.text], ["The fight is over. You are hurt: 40 of 100 HP. Rest now?", "The fight is over. Rest now?"]);
  for (const [screen, ask] of [[f.one, one], [f.two, two]]) await f.send(screen, { type: "exitAnswer", id: ask.id, key: "later" });
  await until("both said Keep going", () => !exitAsk(f.one) && !exitAsk(f.two));
  assert.equal(hpOf(f.one, A), 40);
  // only the DM may rest or ask the whole party
  const refused = await fetchTimed(f.base + "/api/action", { method: "POST", body: JSON.stringify({ who: "Player One", role: "player", connection: f.one.id, type: "sheetRest", id: "party", party: "rest" }) });
  assert.equal(refused.status, 403);
  // "Offer a long rest": the same choice on every player's screen, said on the shared screen, and the DM's log says who rested
  assert.deepEqual(await asDm({ type: "sheetRest", id: "party", party: "offer" }), [200, { message: "Asked: Hero A, Hero B." }]);
  const again = await until("Hero A is asked", () => exitAsk(f.one)), other = await until("Hero B is asked", () => exitAsk(f.two));
  assert.deepEqual([again.text, other.text], ["A long rest is offered. You are hurt: 40 of 100 HP. Rest now?", "A long rest is offered. Rest now?"]);
  assert.deepEqual(again.options.map(o => [o.key, o.label]), REST);
  await until("the shared screen says a rest was offered", () => said(tv, "A long rest is offered. Each player chooses: Rest now, or Keep going."));
  assert.equal((await f.send(f.one, { type: "exitAnswer", id: again.id, key: "rest" })).message, "Fully rested!");
  await f.send(f.two, { type: "exitAnswer", id: other.id, key: "later" });
  await until("the DM's log says who rested and who did not", () => said(dm, "Hero A takes a long rest.") && said(dm, "Hero B keeps going: no rest."));
  assert.ok(!said(tv, "Hero B keeps going: no rest."), "that line is the DM's alone");
  assert.equal(hpOf(dm, A), 100);
  // "Everyone rests": at once, no question
  await asDm({ type: "sheetHp", id: B, mode: "damage", amount: 30 });
  await until("Hero B is hurt", () => hpOf(dm, B) < 100);
  assert.deepEqual(await asDm({ type: "sheetRest", id: "party", party: "rest" }), [200, { message: "Fully rested: Hero A, Hero B." }]);
  await until("everyone is at full health", () => hpOf(dm, A) === 100 && hpOf(dm, B) === 100 && said(tv, "Everyone rests. Fully rested: Hero A, Hero B."));
  assert.deepEqual([exitAsk(f.one), exitAsk(f.two)], [undefined, undefined]);
});

test("Long rest is under Health on the player's My hero tab while no fight is on, and the DM's two rest buttons sit with the party", () => {
  const client = name => fs.readFileSync(path.join(__dirname, "..", "client", name), "utf8");
  const player = client("player.js"), hp = player.indexOf('<div class="mh-hp">'), rest = player.indexOf('${restNow(s) ? `<button class="mh-big" data-a="rest"'), dice = player.indexOf("<h3>Roll a die</h3>");
  assert.ok(hp > 0 && rest > hp && rest < dice, "inside the Health box, above the dice");
  assert.match(player, /const restNow = s => !\(state\.tokens \|\| \[\]\)\.some\(t => t\.sheetId === s\.id && \(state\.init \|\| \{\}\)\[t\.map\]\)/, "not during a fight where the hero stands");
  const page = client("index.html");
  assert.match(page, /<span id="partyInfo"><\/span> <button id="restAll" class="mini"[^>]*>Everyone rests<\/button> <button id="restOffer" class="mini"[^>]*>Offer a long rest<\/button>/);
  const sheets = client("sheet.js");
  assert.match(sheets, /\$\("#restAll"\)\.onclick = \(\) => \{ if \(confirm\([^)]*\)\) sendTold\(\{ type: "sheetRest", id: "party", party: "rest" \}\)\.then\(saidBack\); \};/);
  assert.match(sheets, /\$\("#restOffer"\)\.onclick = \(\) => sendTold\(\{ type: "sheetRest", id: "party", party: "offer" \}\)\.then\(saidBack\);/);
});

// ----- a player who leaves, and the DM's Kick player -----
const STEPS_OUT = name => `${name} steps out of the game. ${name} comes back when their player joins again.`;
const ROOM = { version: 1, level: "campaign", tables: [{ name: "Grumbles", creature: "Grumble", token: "/g.png", dice: { encounter: 20, count: 4, behaviour: 6 },
  outcomes: [{ from: 1, to: 20, kind: "none" }], behaviours: [{ text: "Waiting", group: "guarding" }], maps: { "01 Other": { once: true } } }] };
const dmKit = async f => {
  const dm = await f.screen("dm", "Test DM");
  const act = async a => { const r = await fetchTimed(f.base + "/api/action", { method: "POST", headers: { "x-connection": dm.id }, body: JSON.stringify({ who: "Test DM", role: "dm", ...a }) }); return [r.status, r.status === 200 ? await r.json() : await r.text()]; };
  const said = text => [...dm.hello.state.chat, ...dm.messages.filter(m => m.type === "chat").map(m => m.entry)].some(e => e.text === text);
  const away = () => (dm.messages.filter(m => m.type === "presence").at(-1) || {}).away || [];
  return { dm, act, said, away };
};

test("a player who leaves: after a while the hero steps out by itself, is in no turn order, is not moved, not counted and gets no share, and is back beside the others when the player joins again", async t => {
  const f = await table(t, { three: true, encounters: ROOM, env: { AUTO_AWAY_MS: "2500", AUTO_TURN_MS: "600000" }, prepare: f => monster(f, 0.325, 0.525, { hpMax: 1 }),
    change: saved => { for (const s of saved.sheets) fighter(s, 100); } });
  await begin(f);
  assert.ok(f.fight().order.some(o => o.name === "Hero C"), "Hero C is in the fight");
  f.drop(f.three);
  assert.ok(f.own(f.one, C), "a screen that has just gone does not take its hero away");
  await until("Hero C steps out, and the table is told", () => f.chat().includes(STEPS_OUT("Hero C")), 60000);
  await until("its token is off the map", () => !f.own(f.one, C));
  assert.ok(!f.fight() || !f.fight().order.some(o => o.name === "Hero C"), "and it is in no turn order");
  let saved = await f.all();
  assert.deepEqual([saved.sheets.find(s => s.id === C).hp, saved.sheets.find(s => s.id === C).hpMax], [100, 100], "the sheet is kept as it was");
  assert.equal(saved.away[C].tokens.length, 1, "its token is kept aside with the game");
  assert.ok(!saved.tokens.some(k => k.sheetId === C));
  // the fight is won without it: only the heroes who are there share the experience
  await sleep(2 * Number(FAST.AUTO_DM_IDLE_MS)); // f.all looked as the DM, and while a DM is there the table gives no experience by itself
  for (const end = Date.now() + 90000; f.fight() && Date.now() < end;) {
    const up = f.up(), m = f.one.state().tokens.find(k => k.name === "Grumble");
    if (up && m) { await f.send(up.screen, { type: "fightDo", targetId: m.id, key: "atk:0" }); await f.send(up.screen, { type: "initDone", map: HALL, sheetId: up.id }); } // (a hero too far away to swing ends its turn)
    await sleep(80);
  }
  await until("the fight is won and experience is given", () => !f.fight() && f.chat().some(x => /^Every hero gets \d+ experience points\.$/.test(x)), 30000);
  saved = await f.all();
  const xp = id => Number(saved.sheets.find(s => s.id === id).xp) || 0;
  assert.ok(xp(A) > 0 && xp(A) === xp(B), "the two who fought share it");
  assert.equal(xp(C), 0, "the hero whose player left gets none");
  // the party is sent to another room: the away hero is not moved, and the room's creatures are rolled for two heroes
  await f.once({ type: "map", url: OTHER });
  await until("the two heroes are in the other room", () => (f.own(f.one, A) || {}).map === OTHER && (f.own(f.two, B) || {}).map === OTHER);
  saved = await f.all();
  assert.deepEqual(saved.counted[OTHER], [A, B], "counted: the two who are there");
  assert.equal(saved.sheets.find(s => s.id === C).room === OTHER, false, "the away hero was not moved along");
  assert.ok(!saved.tokens.some(k => k.sheetId === C));
  const dice = f.chat().map(x => /a d4 for each hero, halved \(([\d, ]+)\)/.exec(x)).find(Boolean);
  assert.ok(dice && dice[1].split(",").length === 2, "a die for each of the two heroes: " + (dice && dice[0]));
  // the player joins again: the hero is back where the group is, beside a friend
  f.three = await f.screen("player", "Player Three", C);
  await until("Hero C is back", () => f.chat().includes("Hero C is back!") && (f.own(f.one, C) || {}).map === OTHER, 60000);
  const c = f.own(f.one, C), near = [f.own(f.one, A), f.own(f.one, B)].some(k => Math.abs(k.x - c.x) <= 0.101 && Math.abs(k.y - c.y) <= 0.101);
  assert.ok(near, "within two squares of a friend: " + JSON.stringify([c.x, c.y]));
  saved = await f.all();
  assert.equal(saved.away, undefined, "nobody is away any more");
  assert.equal(saved.sheets.find(s => s.id === C).room, OTHER);
});

test("a player back in the middle of a fight has a turn in it again", async t => {
  const f = await table(t, { env: { AUTO_AWAY_MS: "1000", AUTO_TURN_MS: "600000" }, prepare: f => monster(f, 0.325, 0.525), change: saved => { for (const s of saved.sheets) fighter(s, 100); } });
  await begin(f);
  f.drop(f.two);
  await until("Hero B steps out", () => !f.fight(f.one).order.some(o => o.name === "Hero B"), 60000);
  f.two = await f.screen("player", "Player Two", B);
  await until("Hero B is back in the turn order", () => f.fight(f.one).order.filter(o => o.name === "Hero B" && Number.isFinite(o.value)).length === 1, 60000);
});

test("a screen that is gone for less than the wait does not take its hero out of the game", async t => {
  const f = await table(t, { env: { AUTO_AWAY_MS: "6000" }, change: saved => { saved.autoFight = false; } });
  f.drop(f.two);
  await sleep(1500);
  f.two = await f.screen("player", "Player Two", B);
  await sleep(7000);
  assert.ok(f.own(f.one, B), "Hero B is still on the map");
  assert.ok(!f.chat(f.one).includes(STEPS_OUT("Hero B")));
});

test("Kick player: the DM takes a hero out at once, also after its player has left; the sheet is kept, and the hero is back when the player joins again or the DM brings it back", async t => {
  const f = await table(t, { env: { AUTO_AWAY_MS: "2500" }, change: saved => { saved.autoFight = false; } });
  const { dm, act, said, away } = await dmKit(f);
  // a player who has already left: kicked by the hero's own entry
  f.drop(f.two);
  assert.equal((await act({ type: "kick", name: "", hero: B }))[0], 204);
  await until("Hero B steps out", () => said(STEPS_OUT("Hero B")) && !dm.state().tokens.some(k => k.sheetId === B));
  assert.deepEqual(away(), [B], "the DM's screen is told who is away");
  assert.ok(dm.state().sheets.some(s => s.id === B), "the sheet is kept");
  // a connected player, kicked from the list of who is online: the screen is sent away and the hero steps out
  assert.equal((await act({ type: "kick", name: "Player One" }))[0], 204);
  await until("Player One's screen is sent away", () => f.one.messages.some(m => m.type === "kicked"));
  await until("Hero A steps out", () => said(STEPS_OUT("Hero A")) && !dm.state().tokens.some(k => k.sheetId === A));
  assert.deepEqual(away().sort(), [A, B]);
  // a player may not kick
  const refused = await fetchTimed(f.base + "/api/action", { method: "POST", body: JSON.stringify({ who: "Table", role: "player", type: "kick", name: "", hero: B }) });
  assert.equal(refused.status, 403);
  // the player joins again as that hero: it is back
  f.one = await f.screen("player", "Player One", A);
  await until("Hero A is back", () => said("Hero A is back!") && dm.state().tokens.some(k => k.sheetId === A), 60000);
  // the DM brings the other one back by hand: it stays, though no player plays it
  assert.equal((await act({ type: "place", id: B }))[0], 204);
  await until("Hero B is back", () => said("Hero B is back!") && dm.state().tokens.some(k => k.sheetId === B));
  await sleep(6000); // (more than twice the wait after which a hero whose player left steps out)
  assert.ok(dm.state().tokens.some(k => k.sheetId === B), "a hero the DM brought back stays");
  assert.deepEqual(away(), []);
});

test("the DM's screen: Kick player on a hero's entry and in the list of who is online, and an away hero is said to be away", () => {
  const client = name => fs.readFileSync(path.join(__dirname, "..", "client", name), "utf8");
  const sheets = client("sheet.js"), page = client("app.js");
  assert.match(sheets, /<button class="mini kick" title="[^"]*">Kick player<\/button>/);
  assert.match(sheets, /send\(\{ type: "kick", name: "", hero: s\.id \}\)/);
  assert.match(sheets, /d\.querySelector\("b"\)\.textContent = s\.name \+ \(away \? " \(away\)" : ""\);/);
  assert.match(sheets, /Bring back<\/button>/);
  assert.match(page, /\$\{u\.dm \? "Remove" : "Kick player"\}/);
  assert.match(page, /`\$\{s\.name\} — away \(comes back when their player joins again\)`/);
  assert.match(page, /awayHeroes = m\.away \|\| \[\];/);
});

// ----- a fight with no monster near -----
// A wide open map: 40 squares across (200 feet). The two heroes stand together on the left.
const wide = (monsters, more) => ({ env: { AUTO_FOLLOW_MS: "150", AUTO_TURN_MS: "600000", ...(more || {}).env }, prepare: async f => {
  await f.dm({ type: "grid", url: HALL, cols: 40 });
  await f.move("Hero A", 0.2125, 0.5125); await f.move("Hero B", 0.2375, 0.5625);
  for (const [name, x, y, extra] of monsters) await f.dm({ type: "add", map: HALL, url: "", name, kind: "monster", x, y, hpMax: 40, ...extra });
  if ((more || {}).prepare) await more.prepare(f);
}, change: saved => { for (const sh of saved.sheets) fighter(sh, 100); if ((more || {}).change) more.change(saved); } });
const FAR = "No monster is near. The fight is over.";
const feetApart = (a, b) => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y)) * 200;

for (const withDM of [false, true]) test(`${withDM ? "with a DM's screen open" : "with no DM"}: when the heroes are far from every monster of the fight it ends by itself; the monster follows, hurt as it is, and a new fight starts with initiative when it is near`, async t => {
  const f = await table(t, wide([["Grumble", 0.2875, 0.5125]], { change: saved => { tokenOf(saved, "Grumble").hp = 25; } }));
  const kit = withDM ? await dmKit(f) : null;
  await begin(f);
  const first = await f.all(), id = tokenOf(first, "Grumble").id;
  assert.deepEqual(first.init[HALL].foes, [id]);
  // the heroes get far away (set there, as a long walk would): 100 feet and more from the monster
  await f.once({ type: "move", id: f.own(f.one, A).id, x: 0.8125, y: 0.5125 });
  await f.once({ type: "move", id: f.own(f.two, B).id, x: 0.8375, y: 0.5625 });
  await until("the fight is over by itself", () => !f.fight() && f.chat().includes(FAR), 30000);
  assert.ok(f.chat().includes("The Grumble follows you."), "the table is told that it follows");
  // the rest is offered at once, and says what follows
  for (const screen of [f.one, f.two]) {
    const ask = await until("the rest is offered", () => exitAsk(screen) && /Rest now\?$/.test(exitAsk(screen).text) && exitAsk(screen), 30000);
    assert.equal(ask.text, "The fight is over. A monster still follows you. Rest now?");
  }
  // it comes after them by itself, and a new fight starts: everyone rolls again
  await until("a new fight starts", () => f.fight() && f.fight().waiting, 60000);
  const again = await f.all(), m = tokenOf(again, "Grumble");
  assert.equal(m.hp, 25, "the monster kept its damage");
  assert.ok(feetApart(m, f.own(f.one, A)) <= 60 || feetApart(m, f.own(f.two, B)) <= 60, "it walked up: " + JSON.stringify([m.x, m.y]));
  assert.equal(again.init[HALL].order.filter(o => o.tokenId === m.id).length, 1, "and is in the new turn order once");
  if (kit) assert.ok(kit.dm.state().init[HALL], "the DM's screen shows the new fight");
});

test("a monster far off on the map does not join a fight, keeps no turn and stays where it is; it fights when the heroes come near", async t => {
  const f = await table(t, wide([["Grumble", 0.2875, 0.5125, { hpMax: 1 }], ["Lurker", 0.9125, 0.5125]]));
  await begin(f);
  let saved = await f.all();
  const lurker = tokenOf(saved, "Lurker");
  assert.deepEqual(saved.init[HALL].foes, [tokenOf(saved, "Grumble").id], "only the monster that is near is in the fight");
  assert.ok(!saved.init[HALL].order.some(o => o.tokenId === lurker.id), "the far one has no turn");
  for (const end = Date.now() + 90000; f.fight() && Date.now() < end;) {
    const up = f.up(), m = f.one.state().tokens.find(k => k.name === "Grumble");
    if (up && m) { await f.send(up.screen, { type: "fightDo", targetId: m.id, key: "atk:0" }); await f.send(up.screen, { type: "initDone", map: HALL, sheetId: up.id }); }
    await sleep(80);
  }
  await until("the fight is won", () => !f.fight() && f.chat().includes("You won! The fight is over."), 30000);
  await until("the rest is offered though a monster stands far off", () => exitAsk(f.one) && exitAsk(f.one).text === "The fight is over. Rest now?", 30000);
  await sleep(1500); // (ten times the pause between a follower's steps)
  saved = await f.all();
  assert.deepEqual([tokenOf(saved, "Lurker").x, tokenOf(saved, "Lurker").y], [lurker.x, lurker.y], "it did not move");
  assert.ok(!tokenOf(saved, "Lurker").follows && !saved.init[HALL]);
  // the heroes come within its sight: the fight starts
  await f.once({ type: "move", id: f.own(f.one, A).id, x: 0.7625, y: 0.5125 });
  await f.look();
  await until("a fight with the far monster starts", () => f.fight(), 30000);
  assert.deepEqual((await f.all()).init[HALL].foes, [lurker.id]);
});

test("a hero's turn in a fight the DM started, with no monster near anyone: Leave the fight and rest ends it, and the rest is offered", async t => {
  const f = await table(t, wide([["Grumble", 0.9125, 0.5125]], { prepare: f => f.dm({ type: "initAsk", map: HALL }) }));
  await f.send(f.one, { type: "initMine", sheetId: A });
  await f.send(f.two, { type: "initMine", sheetId: B });
  const screen = await until("a hero is asked on its turn", () => [f.one, f.two].find(x => (x.state().fightAsk || {}).lost), 60000);
  const ask = screen.state().fightAsk.lost;
  assert.equal(ask.text, "Your turn! No monster is near.");
  assert.deepEqual(ask.options.map(o => [o.key, o.label]), [["leave", "Leave the fight and rest"], ["skip", "Skip my turn"]]);
  const told = await f.send(screen, { type: "fightLost", key: "leave" });
  assert.equal(told.message, "The fight is over. You can rest now.");
  await until("the fight is over for everyone", () => !f.fight(f.one) && !f.fight(f.two) && f.chat().includes(FAR), 30000);
  for (const x of [f.one, f.two]) await until("the rest is offered", () => exitAsk(x) && /Rest now\?$/.test(exitAsk(x).text), 30000);
});
