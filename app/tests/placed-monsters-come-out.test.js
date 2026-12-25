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
const FAST = { AUTO_STEP_MS: "100", AUTO_GONE_MS: "300", AUTO_ANSWER_MS: "600", AUTO_TURN_MS: "20000", AUTO_WIPE_MS: "300", AUTO_DM_IDLE_MS: "250" };
const wait = ms => new Promise(r => setTimeout(r, ms));
const hero = i => ({ id: "hero-" + i, name: "Test Hero " + "ABCDE"[i], cls: "Fighter", level: 1, hp: 300, hpMax: 300, ac: 25, speed: 30,
  abil: { str: 16, dex: 14, con: 14, int: 10, wis: 12, cha: 10 }, attacks: [{ name: "Longsword", hit: 20, dmg: "1d4+20 slashing" }] });

test("the pack says which party sizes a hidden creature is written for, as its room notes do", { skip: skip || sized }, () => {
  for (const t of placed) if (t.heroes) assert.ok(t.heroes.length && t.heroes.every(n => Number.isInteger(n) && n >= 1 && n <= 5) && t.heroes.includes(5), t.name + ": sizes from one to five, five among them");
});

for (const size of [1, 3, 4, 5]) test(`with no DM and ${size} hero${size > 1 ? "es" : ""}, every placed hidden creature comes out before its room is done`, { skip, timeout: 600000 }, async t => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "vtt-placed-")), data = path.join(root, "data");
  fs.mkdirSync(data);
  const f = await serve(t, { root, data, content: pack, env: FAST });
  let dm = await f.screen("dm", "Test DM");
  const ids = Array.from({ length: size }, (_, i) => "hero-" + i);
  for (const [i] of ids.entries()) await f.dm({ type: "sheet", owner: "Player " + (i + 1), sheet: hero(i) });
  await f.sync(dm); await wait(500); await f.stop();
  // what a game started from the library has on its maps
  const file = path.join(data, "state.json"), saved = JSON.parse(fs.readFileSync(file, "utf8"));
  for (const k of (start.tokens || []).filter(hostile)) saved.tokens.push({ id: crypto.randomUUID(), conds: [], size: 1, ...k, hidden: k.hidden !== false });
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
      for (const k of up) await f.dm({ type: "update", id: k.id, hp: 0 });
    }
    now = await read();
    const left = on().filter(k => !(k.hp <= 0));
    assert.deepEqual(left.map(k => k.name + (k.hidden ? " (hidden)" : "")), [], `${name}, ${size} heroes: nothing is left standing, seen or unseen`);
    const came = [...shown.values()].filter(k => !k.encounter).map(k => k.name).sort();
    assert.deepEqual(came, due.map(k => k.name).sort(), `${name}, ${size} heroes: the placed creatures that came out`);
    const told = lines().slice(before).filter(x => /Something was hiding here!|appears and joins the fight!|Ambush|You spot something/.test(x));
    if (due.some(k => k.hidden !== false)) assert.ok(told.length >= 1, `${name}, ${size} heroes: the players were told (${told.join(" | ")})`);
    t.diagnostic(`${name}, ${size} heroes: ${came.join(", ")} came out in ${rounds} looks; rolled besides: ${[...shown.values()].filter(k => k.encounter).length}. ${told.join(" | ")}`);
  }
  if (kept) assert.ok(now.tokens.filter(k => k.name === kept).every(k => k.hidden), kept + " still waits for its part of the story");
  for (const p of players) if (p.res) p.res.destroy();
});

test("a hidden creature that fades with another is gone once that one has fallen", { skip: skip || (!placed.some(k => k.fades) && "no start creature fades with another") }, async t => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "vtt-placed-")), data = path.join(root, "data");
  fs.mkdirSync(data);
  const f = await serve(t, { root, data, content: pack, env: FAST });
  let dm = await f.screen("dm", "Test DM");
  await f.dm({ type: "sheet", owner: "Player 1", sheet: hero(0) });
  await f.sync(dm); await wait(500); await f.stop();
  const file = path.join(data, "state.json"), saved = JSON.parse(fs.readFileSync(file, "utf8")), shade = placed.find(k => k.fades);
  for (const k of (start.tokens || []).filter(hostile)) saved.tokens.push({ id: crypto.randomUUID(), conds: [], size: 1, ...k, hidden: k.hidden !== false, ...(k.name === shade.fades ? { hp: 0 } : {}) });
  fs.writeFileSync(file, JSON.stringify(saved));
  forgetDM(f.base); await f.start();
  f.dm = a => dmOnce(f.base, a);
  const one = await f.screen("player", "Player 1", "hero-0");
  await f.dm({ type: "room", id: "hero-0", url: shade.map });
  const me = (await savedNow(f.base, file)).tokens.find(k => k.sheetId === "hero-0");
  await f.action({ type: "move", id: me.id, x: me.x, y: me.y, connection: one.id }, "Player 1", "player");
  await wait(250);
  assert.deepEqual((await savedNow(f.base, file)).tokens.filter(k => k.map === shade.map && hostile(k) && k.name === shade.name && !k.encounter), [], shade.name + " has faded: " + shade.fades + " has fallen");
  if (one.res) one.res.destroy();
});

test("with a DM screen at the table, also one that sits still past the idle time, the placed hidden creatures stay hidden and none is taken away", { skip, timeout: 120000 }, async t => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "vtt-placed-")), data = path.join(root, "data");
  fs.mkdirSync(data);
  const f = await serve(t, { root, data, content: pack, env: FAST }); // FAST: a DM who does nothing for a quarter of a second counts as sitting still
  let dm = await f.screen("dm", "Test DM");
  await f.dm({ type: "sheet", owner: "Player 1", sheet: hero(0) });
  await f.sync(dm); await wait(500); await f.stop();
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
      await f.sync(dm); await wait(400); // the DM has sat still for longer than the idle time when the player moves
      const me = dm.state().tokens.find(k => k.sheetId === "hero-0");
      await f.action({ type: "move", id: me.id, x: me.x, y: me.y, connection: one.id }, "Player 1", "player");
    }
    await wait(300); await f.sync(dm);
    assert.equal(hid(), before, decodeURI(map) + ": every placed hidden creature is still there and still hidden");
  }
  assert.ok(!dm.messages.some(m => m.type === "chat" && /Something was hiding here!|appears and joins the fight!/.test(m.entry.text || "")));
  for (const p of [dm, one]) if (p.res) p.res.destroy();
});
