// Run from repository root: node --test app/tests/placed-monsters-come-out.test.js
// Winter Wonderland with no DM: a creature the campaign placed out of sight on a map always comes out. On every map that has
// such creatures, with one, three, four and five heroes, the room is played until nothing stands there (the test strikes
// down whatever is in view, as a DM who then sits still): every hidden one written for that party size showed itself, the
// ones written for another size are not in the game, and nothing hostile is left that the players cannot see. The one kept
// for the last part of the story stays where it is. Skipped while the pack places no creature out of sight.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { serve, until } = require("./darkness-kit");
const { forgetDM } = require("./server-test-kit");
const { dmOnce, savedNow } = require("./no-dm-kit");

const pack = path.join(__dirname, "..", "..", "campaigns", "winter-wonderland");
const startFile = path.join(pack, "content", "game-start.json");
const start = fs.existsSync(startFile) ? JSON.parse(fs.readFileSync(startFile, "utf8")) : { tokens: [] };
const things = fs.existsSync(path.join(pack, "content", "map-things.json")) ? JSON.parse(fs.readFileSync(path.join(pack, "content", "map-things.json"), "utf8")) : {};
const kept = (things.ending || {}).boss || ""; // waits for its part of the story
const hostile = t => !t.sheetId && (t.kind === "monster" || t.kind === "villain");
const placed = (start.tokens || []).filter(t => hostile(t) && t.hidden !== false && t.name !== kept);
const skip = !placed.length && "the pack places no creature out of sight";
const sized = !placed.some(t => Array.isArray(t.heroes)) && "the pack's start creatures carry no party sizes";
let woken = []; try { woken = (JSON.parse(fs.readFileSync(path.join(pack, "content", "map-things.json"), "utf8")).guardians || []).flatMap(g => g.until || []); } catch {}
const FAST = { AUTO_STEP_MS: "100", AUTO_GONE_MS: "300", AUTO_ANSWER_MS: "600", AUTO_TURN_MS: "20000", AUTO_WIPE_MS: "300", AUTO_DM_IDLE_MS: "250" };
const wait = ms => new Promise(r => setTimeout(r, ms));
const hero = i => ({ id: "hero-" + i, name: "Test Hero " + "ABCDE"[i], cls: "Fighter", level: 1, hp: 300, hpMax: 300, ac: 25, speed: 30,
  abil: { str: 16, dex: 14, con: 14, int: 10, wis: 12, cha: 10 }, attacks: [{ name: "Longsword", hit: 20, dmg: "1d4+20 slashing" }] });

test("the pack says which party sizes a hidden creature is written for, as its room notes do", { skip: skip || sized }, () => {
  for (const t of placed) if (t.heroes) assert.ok(t.heroes.length && t.heroes.every(n => Number.isInteger(n) && n >= 1 && n <= 5) && t.heroes.includes(5), t.name + ": sizes from one to five, five among them");
});

for (const size of [1, 3, 4, 5]) test(`with no DM and ${size} hero${size > 1 ? "es" : ""}, every placed hidden creature comes out before its room is done`, { skip, timeout: 1500000 }, async t => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "vtt-placed-")), data = path.join(root, "data");
  fs.mkdirSync(data);
  const f = await serve(t, { root, data, content: pack, env: FAST, lifeMs: 1440000 }); // eight maps played to empty, each look a DM's press that comes and goes (minutes with five heroes, more on a busy computer)
  let dm = await f.screen("dm", "Test DM");
  const ids = Array.from({ length: size }, (_, i) => "hero-" + i);
  for (const [i] of ids.entries()) await f.dm({ type: "sheet", owner: "Player " + (i + 1), sheet: hero(i) });
  await f.sync(dm); await savedNow(f.base, path.join(data, "state.json")); await f.stop(); // (on disk before the server is ended)
  // what a game started from the library has on its maps
  const file = path.join(data, "state.json"), saved = JSON.parse(fs.readFileSync(file, "utf8"));
  for (const k of (start.tokens || []).filter(hostile)) saved.tokens.push({ id: crypto.randomUUID(), conds: [], size: 1, ...k, hidden: k.hidden !== false });
  // the wards are broken: a keeper that sleeps while its ward holds, seen or unseen, wakes with it (what sleeps stays
  // hidden: story-tokens-wait.test.js)
  saved.npcHeard = [...new Set([...(saved.npcHeard || []), ...woken])];
  fs.writeFileSync(file, JSON.stringify(saved));
  forgetDM(f.base); await f.start();
  // no DM screen stays from here on: each press of the test's comes and goes, and the game is read from what it saves
  f.dm = a => dmOnce(f.base, a);
  const players = []; for (const [i, id] of ids.entries()) players.push(await f.screen("player", "Player " + (i + 1), id));
  const read = () => savedNow(f.base, file);
  let now = await read();
  const lines = () => (now.chat || []).map(e => e.text || "");
  for (const map of [...new Set(placed.map(k => k.map))]) {
    const name = decodeURI(map).replace(/^.*\/|\s+map\.\w+$/g, ""), due = (start.tokens || []).filter(k => hostile(k) && k.name !== kept && k.map === map && (!k.heroes || k.heroes.includes(size))); // in view or not
    for (const id of ids) await f.dm({ type: "room", id, url: map });
    const shown = new Map(), on = () => now.tokens.filter(k => k.map === map && hostile(k) && k.name !== kept && !(k.encounter && k.ambush)); // not what a road's dice laid in ambush: that springs as the heroes walk on
    const before = lines().length;
    let rounds = 0;
    for (; rounds < 40; rounds++) {
      now = await read();
      const me = now.tokens.find(k => k.sheetId === ids[0]); // a player does something: the game looks around
      await f.action({ type: "move", id: me.id, x: me.x, y: me.y, connection: players[0].id }, "Player 1", "player");
      await wait(250);
      now = await read();
      const here = on(), up = here.filter(k => !k.hidden && !(k.hp <= 0));
      for (const k of up) shown.set(k.id, k);
      if (!here.some(k => !(k.hp <= 0))) break;
      // everything in view falls, also what a road's dice laid in ambush once it has sprung: left standing it keeps a fight
      // going, and what is placed out of sight waits for that fight's later rounds
      for (const k of now.tokens.filter(k => k.map === map && hostile(k) && k.name !== kept && !k.hidden && !(k.hp <= 0))) await f.dm({ type: "update", id: k.id, hp: 0 });
    }
    now = await read();
    const left = on().filter(k => !(k.hp <= 0));
    assert.deepEqual(left.map(k => k.name + (k.hidden ? " (hidden)" : "")), [], `${name}, ${size} heroes: nothing is left standing, seen or unseen`);
    const came = [...shown.values()].filter(k => !k.encounter).map(k => k.name).sort();
    assert.deepEqual(came, due.map(k => k.name).sort(), `${name}, ${size} heroes: the placed creatures that came out`);
    const told = lines().slice(before).filter(x => /Something was hiding here!|appears and joins the fight!|Ambush|You spot something/.test(x));
    // (how the table is told depends on the way it came out: found by a hero's eyes, sprung with a fight, called in, or the
    // last one showing itself; the lines are in the note below)
    t.diagnostic(`${name}, ${size} heroes: ${came.join(", ")} came out in ${rounds} looks; rolled besides: ${[...shown.values()].filter(k => k.encounter).length}. ${told.join(" | ")}`);
  }
  if (kept) assert.ok(now.tokens.filter(k => k.name === kept).every(k => k.hidden), kept + " still waits for its part of the story");
  for (const p of players) if (p.res) p.res.destroy();
});

test("a hidden creature that fades with another is gone once that one has fallen", { skip: skip || (!placed.some(k => k.fades) && "no start creature fades with another") }, async t => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "vtt-placed-")), data = path.join(root, "data");
  fs.mkdirSync(data);
  const f = await serve(t, { root, data, content: pack, env: FAST, lifeMs: 540000 }); // eight maps played to empty, each look a DM's press that comes and goes
  let dm = await f.screen("dm", "Test DM");
  await f.dm({ type: "sheet", owner: "Player 1", sheet: hero(0) });
  await f.sync(dm); await savedNow(f.base, path.join(data, "state.json")); await f.stop(); // (on disk before the server is ended)
  const file = path.join(data, "state.json"), saved = JSON.parse(fs.readFileSync(file, "utf8")), shade = placed.find(k => k.fades);
  for (const k of (start.tokens || []).filter(hostile)) saved.tokens.push({ id: crypto.randomUUID(), conds: [], size: 1, ...k, hidden: k.hidden !== false, ...(k.name === shade.fades ? { hp: 0 } : {}) });
  fs.writeFileSync(file, JSON.stringify(saved));
  forgetDM(f.base); await f.start();
  f.dm = a => dmOnce(f.base, a);
  const one = await f.screen("player", "Player 1", "hero-0");
  await f.dm({ type: "room", id: "hero-0", url: shade.map });
  const me = (await savedNow(f.base, file)).tokens.find(k => k.sheetId === "hero-0");
  // Only a look with no DM screen takes it away, and here the one such look is the player's move. A DM's press has come and
  // gone just before, and the server may still count its screen when the move arrives: waited for, or the look keeps it
  await until("the DM's screen has gone", async () => !(await (await fetch(f.base + "/api/health")).json()).dmConnected);
  assert.deepEqual(await f.action({ type: "move", id: me.id, x: me.x, y: me.y, connection: one.id }, "Player 1", "player"), [204, ""]);
  assert.deepEqual((await savedNow(f.base, file)).tokens.filter(k => k.map === shade.map && hostile(k) && k.name === shade.name && !k.encounter), [], shade.name + " has faded: " + shade.fades + " has fallen");
  if (one.res) one.res.destroy();
});

test("a DM screen at the table whose DM sits still past the idle time: the game runs itself, the placed hidden creatures come out, and none is taken away", { skip, timeout: 120000 }, async t => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "vtt-placed-")), data = path.join(root, "data");
  fs.mkdirSync(data);
  // a DM who does nothing for a quarter of a second sits still; a turn nobody takes passes soon (what the dice put on the map
  // starts a fight, and what hides joins it from its second round)
  const f = await serve(t, { root, data, content: pack, env: { ...FAST, AUTO_TURN_MS: "1500" } });
  let dm = await f.screen("dm", "Test DM");
  await f.dm({ type: "sheet", owner: "Player 1", sheet: hero(0) });
  await f.sync(dm); await savedNow(f.base, path.join(data, "state.json")); await f.stop(); // (on disk before the server is ended)
  const file = path.join(data, "state.json"), saved = JSON.parse(fs.readFileSync(file, "utf8"));
  for (const k of (start.tokens || []).filter(hostile)) saved.tokens.push({ id: crypto.randomUUID(), conds: [], size: 1, ...k, hidden: k.hidden !== false });
  saved.npcHeard = [...new Set([...(saved.npcHeard || []), ...woken])];
  // the dice have been rolled for every map already: nothing roams in view somewhere out of the hero's reach, so what hides
  // has nobody to wait behind and shows itself
  saved.rolledRooms = [...new Set(placed.map(k => k.map))];
  fs.writeFileSync(file, JSON.stringify(saved));
  await f.start();
  dm = await f.screen("dm", "Test DM");
  const one = await f.screen("player", "Player 1", "hero-0");
  const all = () => dm.state().tokens.filter(k => hostile(k) && !k.encounter), count = all().length;
  // a map with one creature hidden for every party size and one for five heroes only
  // (a pack whose start tokens do not say their party sizes: any map with a hidden creature)
  const maps = [...new Set(placed.map(k => k.map))], plain = m => placed.some(k => k.map === m && !k.heroes && !k.fades), five = m => placed.some(k => k.map === m && k.heroes && !k.heroes.includes(1));
  const empty = m => !(start.tokens || []).some(k => hostile(k) && k.map === m && k.hidden === false); // nothing in view: what hides shows itself at once
  const map = maps.find(m => plain(m) && five(m) && empty(m)) || maps.find(m => plain(m) && empty(m)) || maps.find(plain);
  assert.ok(map, "the pack has a map with a hidden creature");
  const hidden = () => all().filter(k => k.map === map && k.hidden), was = placed.filter(k => k.map === map).length;
  await f.dm({ type: "room", id: "hero-0", url: map });
  for (const end = Date.now() + 60000; hidden().length === was && Date.now() < end;) { // only watching from here on: the DM sits still
    await wait(500);
    const me = dm.state().tokens.find(k => k.sheetId === "hero-0");
    await f.action({ type: "move", id: me.id, x: me.x, y: me.y, connection: one.id }, "Player 1", "player");
  }
  assert.ok(hidden().length < was, "a placed hidden creature came out by itself");
  assert.ok(dm.messages.some(m => m.type === "chat" && /Something was hiding here!|appears and joins the fight!|You spot something|Ambush/.test(m.entry.text || "")), "and the table was told");
  await wait(1200);
  assert.equal(all().length, count, "no token is taken away while a DM screen is connected");
  if (five(map)) assert.ok(hidden().some(k => Array.isArray(k.heroes) && !k.heroes.includes(1)), "the one written for five heroes stays hidden");
  for (const p of [dm, one]) if (p.res) p.res.destroy();
});

test("a DM who is at it: the placed hidden creatures stay hidden and none is taken away", { skip, timeout: 120000 }, async t => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "vtt-placed-")), data = path.join(root, "data");
  fs.mkdirSync(data);
  const f = await serve(t, { root, data, content: pack, env: { ...FAST, AUTO_DM_IDLE_MS: "600000" } }); // not taken for gone
  let dm = await f.screen("dm", "Test DM");
  await f.dm({ type: "sheet", owner: "Player 1", sheet: hero(0) });
  await f.sync(dm); await savedNow(f.base, path.join(data, "state.json")); await f.stop(); // (on disk before the server is ended)
  const file = path.join(data, "state.json"), saved = JSON.parse(fs.readFileSync(file, "utf8"));
  for (const k of (start.tokens || []).filter(hostile)) saved.tokens.push({ id: crypto.randomUUID(), conds: [], size: 1, ...k, hidden: k.hidden !== false });
  fs.writeFileSync(file, JSON.stringify(saved));
  await f.start();
  dm = await f.screen("dm", "Test DM");
  const one = await f.screen("player", "Player 1", "hero-0");
  const hid = () => dm.state().tokens.filter(k => hostile(k) && k.hidden && !k.encounter && k.name !== kept).length, before = placed.length;
  for (const map of [...new Set(placed.map(k => k.map))]) {
    await f.dm({ type: "room", id: "hero-0", url: map });
    for (let i = 0; i < 3; i++) {
      await f.sync(dm); await wait(200);
      const me = dm.state().tokens.find(k => k.sheetId === "hero-0");
      await f.action({ type: "move", id: me.id, x: me.x, y: me.y, connection: one.id }, "Player 1", "player");
    }
    await wait(300); await f.sync(dm);
    assert.equal(hid(), before, decodeURI(map) + ": every placed hidden creature is still there and still hidden");
  }
  assert.ok(!dm.messages.some(m => m.type === "chat" && /Something was hiding here!|appears and joins the fight!/.test(m.entry.text || "")));
  for (const p of [dm, one]) if (p.res) p.res.destroy();
});
