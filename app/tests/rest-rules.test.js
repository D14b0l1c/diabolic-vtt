// Run from repository root: node --test app/tests/rest-rules.test.js
// Where a campaign lets the heroes rest and which fights it warns of (engine/rest-rules.js, content/rest-rules.json), on a
// running server with no DM: resting is refused in words or taken by the player's own press, never by itself; a hard fight is
// asked about first; a rest brings no beaten monster back.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const Rest = require("../engine/rest-rules.js");
const { HALL, OTHER, fixture, serve, sheet, until } = require("./darkness-kit");
const { actionHeaders, fetchTimed, forgetDM } = require("./server-test-kit");

const A = "hero-00a", B = "hero-00b", ROAD = "This road is no place to rest. Go back to the Start.";
const FAST = { AUTO_STEP_MS: "100", AUTO_GONE_MS: "300", AUTO_ANSWER_MS: "60000", AUTO_TURN_MS: "60000", AUTO_DM_IDLE_MS: "200", AUTO_WIPE_MS: "400" };

test("the file: what cannot be read is said, and never allows a rest by mistake", () => {
  const said = [], url = n => (/^Room/.test(n) ? "/" + n : "");
  const r = Rest.normalize({ version: 1, cleared: "stay", places: [{ maps: ["Room 1", "Nowhere"], short: true, long: { cleared: ["Room 2"] } }, { maps: ["Room 3"], short: "yes", long: { cleared: ["Nowhere"] } }, 5],
    elsewhere: { short: true, long: false, say: "Not on the road." }, major: [{ map: "Room 2", say: "Big!" }, { guardian: "Room 3" }, { ending: "call" }, { map: "Nowhere" }, { map: "Room 1", ending: "call" }] }, url, m => said.push(m));
  assert.equal(r.stay, true);
  assert.deepEqual([...r.places], [["/Room 1", { short: true, long: { cleared: ["/Room 2"] } }], ["/Room 3", { short: false, long: false }]]);
  assert.deepEqual([...r.major], [["map:/Room 2", "Big!"], ["guardian:/Room 3", ""], ["ending:call", ""]]);
  assert.equal(said.length, 7, said.join("\n"));
  assert.equal(Rest.normalize({ version: 2 }, url), null);
  const safe = new Set(["/Room 1"]), off = (kind, map) => Rest.refusal(r, kind, map, m => safe.has(m), m => m.slice(1));
  assert.equal(off("short", "/Room 1"), "");
  assert.equal(off("long", "/Room 1"), "It is not safe enough for a long rest yet. First clear: Room 2.");
  safe.add("/Room 2"); assert.equal(off("long", "/Room 1"), "");
  safe.delete("/Room 1"); assert.equal(off("long", "/Room 1"), Rest.UNSAFE);
  assert.equal(off("long", "/Road"), "Not on the road."); assert.equal(off("short", "/Road"), Rest.UNSAFE);
  assert.equal(off("long", "/Room 3"), Rest.NO_PLACE);
  assert.equal(Rest.refusal(null, "long", "/Road", () => false, String), "", "no file: anywhere");
});

const imps = { version: 1, tables: [{ name: "Imps", creature: "Road Imp", token: "/content/Lairs/images/00%20Start%20map.png", dice: { encounter: 20, count: 4, behaviour: 2 }, outcomes: [{ from: 1, to: 20, kind: "patrol" }],
  behaviours: [{ text: "Wandering", group: "moving" }], maps: { "01 Other": { grid: [20, 20], guarding: [[10, 10]], moving: [[10, 10]], ambush: [[10, 10]] } } }] };
const exits = { version: 1, exits: [{ map: "00 Start", to: "01 Other", name: "East gate", area: [0.9, 0.4, 1, 0.6], arrive: { x: [0.1], y: [0.5] }, stop: "east" }] };
// the DM's scene, changed on disk, then only the players' screens
async function table(t, { rules, change = () => {}, both = true, more = {} } = {}) {
  const f = await fixture(t, { configuration: null, env: FAST });
  const saved = await f.saved(); await f.stop();
  change(saved); fs.writeFileSync(f.file, JSON.stringify(saved));
  const dir = path.join(path.dirname(f.data), "content", "content"); fs.mkdirSync(dir, { recursive: true });
  for (const [n, v] of Object.entries({ "encounters.json": imps, "map-exits.json": exits, ...(rules ? { "rest-rules.json": { version: 1, ...rules } } : {}), ...more })) fs.writeFileSync(path.join(dir, n), JSON.stringify(v));
  forgetDM(f.base); await f.start();
  f.one = await f.screen("player", "Player One", A);
  if (both) f.two = await f.screen("player", "Player Two", B);
  await new Promise(r => setTimeout(r, 400));
  f.send = async (screen, a) => {
    const r = await fetchTimed(f.base + "/api/action", { method: "POST", headers: await actionHeaders(f.base, "player", screen.name), body: JSON.stringify({ who: screen.name, role: "player", connection: screen.id, ...a }) });
    return r.status === 200 ? r.json() : { status: r.status };
  };
  f.hero = id => f.one.state().sheets.find(s => s.id === id);
  f.mine = id => f.one.state().tokens.find(k => k.sheetId === id);
  f.ask = screen => (screen.state().fightAsk || {}).exit;
  f.rest = (screen, id, kind) => f.send(screen, { type: "sheetRest", id, ...(kind ? { kind } : {}) });
  f.disk = async () => { const s = await f.saved(); forgetDM(f.base); return s; };
  return f;
}
const hurt = s => { for (const h of s.sheets) Object.assign(h, { hp: 5, hpMax: 40, hitDice: "3d10" }); };
// a DM's press, with the words that come back
const told = async (f, dm, party) => { const r = await fetchTimed(f.base + "/api/action", { method: "POST", headers: await actionHeaders(f.base, "dm", "Test DM"), body: JSON.stringify({ who: "Test DM", role: "dm", connection: dm.id, type: "sheetRest", id: "party", party }) }); return (await r.json()).message; };
const RULES = { places: [{ maps: ["00 Start"], short: true, long: true }], elsewhere: { short: false, long: false, say: ROAD } };
const foe = (map, extra) => ({ id: "foe-1", url: "/minion.svg", name: "Goblin", kind: "monster", owner: "", map, x: 0.9, y: 0.1, size: 1, hidden: false, conds: [], hp: 50, hpMax: 50, ...extra });

test("with no DM: a hero rests where the campaign allows it and is told why elsewhere, by hand only", async t => {
  const f = await table(t, { rules: RULES, change: s => { hurt(s); s.sheets.find(h => h.id === B).room = OTHER; s.tokens.find(k => k.sheetId === B).map = OTHER; } });
  assert.equal(f.one.state().restOff, undefined);
  assert.deepEqual(f.two.state().restOff, { long: ROAD, short: ROAD });
  assert.equal((await f.rest(f.two, B)).message, ROAD);
  assert.equal((await f.rest(f.two, B, "short")).message, ROAD);
  assert.deepEqual([f.hero(A).hp, f.two.state().sheets.find(h => h.id === B).hp], [5, 5], "nobody is healed by waiting or by a refused rest");
  assert.match((await f.rest(f.one, A, "short")).message, /Hero A takes a short rest: \d+ health back/);
  const some = await until("some health is back", () => f.hero(A).hp > 5 && f.hero(A).hp); assert.ok(some <= 40);
  await f.rest(f.one, A);
  await until("a whole night", () => f.hero(A).hp === 40);
});

test("without the file every campaign keeps its rests: anywhere outside a fight", async t => {
  const f = await table(t, { change: s => { hurt(s); s.sheets.find(h => h.id === A).room = OTHER; s.tokens.find(k => k.sheetId === A).map = OTHER; } });
  assert.equal(f.one.state().restOff, undefined);
  await f.rest(f.one, A);
  await until("rested", () => f.hero(A).hp === 40);
});

test("a hero who wakes where nobody can rest is told where to go, not asked to rest", async t => {
  const f = await table(t, { rules: RULES, change: s => { const h = s.sheets.find(x => x.id === A); h.hp = 0; h.room = OTHER; s.tokens.find(k => k.sheetId === A).map = OTHER; } });
  await f.send(f.two, { type: "move", id: f.two.state().tokens.find(k => k.sheetId === B).id, x: 0.7, y: 0.5 });
  const ask = await until("woken", () => f.ask(f.one));
  assert.equal(ask.text, "You wake up! You have 1 HP. " + ROAD);
  assert.deepEqual(ask.options.map(o => o.label), ["OK"]);
  assert.equal((await f.send(f.one, { type: "exitAnswer", id: ask.id, key: "rest" })).message, ROAD, "a press the screen does not offer");
  assert.equal(f.hero(A).hp, 1);
});

test("what still lies in wait keeps a place unsafe, a sleeping one does not", async t => {
  const f = await table(t, { rules: RULES, both: false, change: s => { hurt(s); s.tokens.push(foe(HALL, { hidden: true, ambush: true })); } });
  assert.equal((await f.rest(f.one, A)).message, Rest.UNSAFE);
  assert.equal(f.hero(A).hp, 5);
  const g = await table(t, { rules: RULES, both: false, change: s => { hurt(s); s.tokens.push(foe(HALL)); },
    more: { "map-things.json": { version: 1, guardians: [{ map: "00 Start", names: ["Goblin"], until: ["bells"], say: "It sleeps." }] } } });
  await g.rest(g.one, A);
  await until("rested beside the sleeper", () => g.hero(A).hp === 40);
});

test("before a hard fight the leader is asked: rest first, not yet, go on; and a rest brings nothing back", async t => {
  const f = await table(t, { rules: { ...RULES, cleared: "stay", major: [{ map: "01 Other", say: "A hard fight waits." }] }, both: false, change: s => { hurt(s); s.sheets = s.sheets.filter(h => h.id === A); s.tokens = s.tokens.filter(k => k.sheetId === A); Object.assign(s.tokens[0], { x: 0.85, y: 0.5 }); } });
  const walk = () => f.send(f.one, { type: "move", id: f.mine(A).id, x: 0.95, y: 0.5 });
  assert.equal((await walk()).message, "A hard fight comes next. Are you ready?");
  let ask = await until("asked", () => f.ask(f.one));
  assert.equal(ask.text, "A hard fight waits. Hurt: Hero A 5 of 40 HP. Go on?");
  assert.deepEqual(ask.options.map(o => o.label), ["Go on", "Rest first", "Not yet"]);
  assert.equal(f.hero(A).room || HALL, HALL);
  await f.send(f.one, { type: "exitAnswer", id: ask.id, key: "rest" });
  ask = await until("the rest is the player's own choice", () => f.ask(f.one) && /Rest now/.test(f.ask(f.one).text) && f.ask(f.one));
  assert.equal(ask.text, "A hard fight comes next. You are hurt: 5 of 40 HP. Rest now?");
  assert.deepEqual(ask.options.map(o => o.label), ["Rest now", "Short rest", "Keep going"]);
  assert.equal(f.hero(A).hp, 5, "nothing is healed before the answer");
  await f.send(f.one, { type: "exitAnswer", id: ask.id, key: "rest" });
  await until("rested", () => f.hero(A).hp === 40);
  await walk();
  ask = await until("asked again: nobody said go on yet", () => f.ask(f.one));
  assert.equal(ask.text, "A hard fight waits. Nobody is hurt. Go on?");
  await f.send(f.one, { type: "exitAnswer", id: ask.id, key: "stay" });
  await until("closed", () => !f.ask(f.one)); assert.equal(f.hero(A).room || HALL, HALL);
  await walk(); ask = await until("and again", () => f.ask(f.one));
  await f.send(f.one, { type: "exitAnswer", id: ask.id, key: "go" });
  await until("there", () => f.hero(A).room === OTHER);
  // what came is beaten; the hero goes home, rests and comes back: the room is as it was left
  let saved = await f.disk(); const came = saved.tokens.filter(k => /^Road Imp( \d+)?$/.test(k.name)); assert.ok(came.length, "the dice brought some");
  await f.stop();
  for (const k of saved.tokens) if (/^Road Imp( \d+)?$/.test(k.name)) k.hp = 0;
  saved.init = {}; const h = saved.sheets.find(x => x.id === A); h.room = HALL; h.hp = 5; Object.assign(saved.tokens.find(k => k.sheetId === A), { map: HALL, x: 0.85, y: 0.5 });
  fs.writeFileSync(f.file, JSON.stringify(saved)); forgetDM(f.base); await f.start(); f.one = await f.screen("player", "Player One", A);
  await new Promise(r => setTimeout(r, 400));
  await f.rest(f.one, A); await until("rested at home", () => f.hero(A).hp === 40);
  await walk(); await until("back, with no warning: the fight is over", () => f.hero(A).room === OTHER);
  saved = await f.disk();
  assert.deepEqual(saved.tokens.filter(k => /^Road Imp( \d+)?$/.test(k.name) && k.hp !== 0), [], "no monster is back");
  assert.equal(saved.init[OTHER], undefined);
});

test("with a DM at the table the same places hold for players and for the DM's rest for everyone, and one hero's own sheet is the DM's call", async t => {
  const f = await table(t, { rules: { ...RULES, cleared: "stay" }, change: s => { hurt(s); s.rolledRooms = [OTHER]; for (const h of s.sheets) h.room = OTHER; for (const k of s.tokens) if (k.sheetId) k.map = OTHER; } });
  const dm = await f.screen("dm", "Test DM"); await f.sync(dm);
  assert.equal(dm.state().meets, undefined);
  assert.equal((await f.rest(f.one, A)).message, ROAD);
  assert.equal(await told(f, dm, "rest"), "Nobody can take a long rest where they are. " + ROAD);
  assert.equal(await told(f, dm, "offer"), "Nobody can take a long rest where they are. " + ROAD);
  assert.equal(f.ask(f.one), undefined, "nothing is offered where nobody can rest");
  // one of them is back where resting is allowed: that hero rests, and the DM reads who did not
  await f.dm({ type: "room", id: A, url: HALL }); await f.sync(dm);
  assert.equal(await told(f, dm, "rest"), "Fully rested: Hero A. Not Hero B: " + ROAD);
  await until("Hero A has slept", () => f.hero(A).hp === 40);
  assert.equal(dm.state().sheets.find(h => h.id === B).hp, 5);
  // one who is down cannot choose: the DM reads why nobody was asked, and that the other button works
  await f.dm({ type: "sheetHp", id: A, mode: "damage", amount: 40 }); await f.sync(dm);
  assert.equal(await told(f, dm, "offer"), "Nobody was asked. Not Hero A: down, and cannot choose. Not Hero B: " + ROAD + " Everyone rests works without asking.");
  await told(f, dm, "rest"); await until("up again", () => f.hero(A).hp === 40);
  // in a fight and on the road: each with its own reason
  await f.dm({ type: "add", name: "Goblin", kind: "monster", url: "/minion.svg", map: HALL, x: 0.9, y: 0.1, hp: 9, hpMax: 9 }); await f.dm({ type: "initRoll", map: HALL }); await f.sync(dm);
  assert.ok(dm.state().init[HALL], "a fight is on");
  assert.equal(await told(f, dm, "rest"), "Nobody can take a long rest where they are. Not Hero A: in a fight. Not Hero B: " + ROAD);
  await f.dm({ type: "initEnd", map: HALL }); for (const k of dm.state().tokens.filter(k => k.name === "Goblin")) await f.dm({ type: "remove", id: k.id }); await f.sync(dm);
  // an offer taken along to a place without rest is asked by the rule again, where the hero stands when they answer
  await f.dm({ type: "sheetHp", id: A, mode: "damage", amount: 10 });
  assert.match(await told(f, dm, "offer"), /^Asked: Hero A\./);
  await f.dm({ type: "room", id: A, url: OTHER }); await f.sync(dm);
  const offer = Object.values(f.one.state().fightAsk || {}).find(q => /long rest is offered/.test((q || {}).text || ""));
  assert.ok(offer, JSON.stringify(f.one.state().fightAsk));
  assert.ok(!offer.options.some(o => o.key === "rest"), "the night is no longer among the answers");
  await f.send(f.one, { type: "exitAnswer", id: offer.id, key: "rest" });
  await new Promise(r => setTimeout(r, 300)); assert.equal(f.hero(A).hp, 30);
  await f.dm({ type: "sheetRest", id: B });
  await until("the DM's own word for one hero", () => dm.state().sheets.find(h => h.id === B).hp === 40);
});

const pack = path.join(__dirname, "..", "..", "campaigns", "winter-wonderland"), file = path.join(pack, "content", "rest-rules.json");
test("Winter Wonderland: every line of its file is used, and the notes' resting places are open", { skip: !fs.existsSync(file) && "the pack is not here" }, () => {
  const maps = new Set(fs.readdirSync(path.join(pack, "Lairs")).filter(n => /^\d\d .*\.md$/.test(n)).map(n => n.slice(0, -3)));
  const r = Rest.normalize(JSON.parse(fs.readFileSync(file, "utf8")), n => (maps.has(n) ? n : ""), m => assert.fail(m));
  const off = (kind, map) => Rest.refusal(r, kind, map, () => true, String);
  for (const m of ["00 Sanctum of the First Star", "03 Grand Reception", "08 Eldrivar's Study", "13 Grand Workshop"]) for (const k of ["short", "long"]) assert.equal(off(k, m), "", m);
  for (const m of ["15 Underground Passage", "18 Throne of the First Winter", "21 Outer Route - House of the Hearth to Grand Workshop"]) for (const k of ["short", "long"]) assert.ok(off(k, m), m);
  const things = JSON.parse(fs.readFileSync(path.join(pack, "content", "map-things.json"), "utf8"));
  for (const key of r.major.keys()) { const [what, id] = [key.slice(0, key.indexOf(":")), key.slice(key.indexOf(":") + 1)];
    if (what === "guardian") assert.ok(things.guardians.some(g => g.map === id), key); if (what === "ending") assert.ok(things.ending.steps.some(s => s.id === id && s.press), key); }
});

// the palace, on the shipped campaign: nobody rests there with a DM or without one, cleared or not; the Sanctum is the place
test("Winter Wonderland: in the palace nobody rests, with a DM and without one; in the Sanctum they do", { skip: !fs.existsSync(file) && "the pack is not here" }, async t => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "vtt-palace-rest-")), data = path.join(root, "data"); fs.mkdirSync(data);
  const f = await serve(t, { root, data, content: pack, env: FAST }), dm = await f.screen("dm", "Test DM");
  const PALACE = ["15 Underground Passage", "16 Crown of Eternal Frost - Entrance", "17 Crown of Eternal Frost - Interior", "18 Throne of the First Winter"], WHY = "This palace is no place to rest. Go back to the Sanctum of the First Star.";
  const url = name => dm.hello.catalog.maps.find(m => m.name === name).url;
  await f.dm({ type: "sheet", owner: "Player One", sheet: { ...sheet(A, "Hero A"), hp: 5, hpMax: 40, hitDice: "3d10" } });
  const saved = () => JSON.parse(fs.readFileSync(path.join(data, "state.json"), "utf8")), hp = () => one.state().sheets.find(h => h.id === A).hp;
  let one;
  const ask = async kind => { const r = await fetchTimed(f.base + "/api/action", { method: "POST", headers: await actionHeaders(f.base, "player", "Player One"), body: JSON.stringify({ who: "Player One", role: "player", connection: one.id, type: "sheetRest", id: A, kind }) }); return r.status === 200 ? r.json() : {}; };
  // cleared of everything hostile, so that only the campaign's rule is left to say no
  const place = async name => { await f.dm({ type: "room", id: A, url: url(name) }); await f.sync(dm); for (const k of dm.state().tokens.filter(k => ["monster", "villain"].includes(k.kind))) await f.dm({ type: "remove", id: k.id }); await f.dm({ type: "initEnd", map: url(name) }); await f.sync(dm); };
  one = await f.screen("player", "Player One", A);
  for (const name of PALACE) {
    await place(name);
    for (const kind of ["long", "short"]) assert.equal((await ask(kind)).message, WHY, name + " with a DM, " + kind);
    for (const party of ["rest", "offer"]) assert.equal(await told(f, dm, party), "Nobody can take a long rest where they are. " + WHY, name + ", " + party);
  }
  // the same rooms with no DM: the DM's scene for each is kept, and the game is started again with a player only
  await until("saved", () => { try { return saved().sheets[0].room === url(PALACE[3]); } catch { return false; } });
  await f.stop();
  for (const name of [...PALACE, "00 Sanctum of the First Star"]) {
    const s = saved(); s.sheets[0].room = url(name); s.init = {}; s.rolledRooms = dm.hello.catalog.maps.map(m => m.url);
    s.tokens = s.tokens.filter(k => k.sheetId); s.tokens[0].map = url(name);
    fs.writeFileSync(path.join(data, "state.json"), JSON.stringify(s));
    forgetDM(f.base); await f.start(); one = await f.screen("player", "Player One", A);
    if (PALACE.includes(name)) { for (const kind of ["long", "short"]) assert.equal((await ask(kind)).message, WHY, name + " with no DM, " + kind); assert.equal(hp(), 5); }
    else { assert.equal(one.state().restOff, undefined); await ask("long"); await until("a night in the Sanctum", () => hp() === 40); }
    await f.stop();
  }
});
