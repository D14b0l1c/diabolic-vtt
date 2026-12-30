// Run from repository root: node --test app/tests/exits-walk-order.test.js
// "Walk to this way out" always ends with the leave step. For every exit of every map of both campaigns a hero is put a few
// squares from it and ordered to walk to it, as the player's screen orders it (the middle of the exit's area): the hero
// leaves, or is told why not (a shut door, a part of the story still to come). An exit whose area holds the middle of no
// grid square, or lies between two rows, is walked into all the same.
"use strict";
const test = require("node:test"), assert = require("node:assert/strict"), fs = require("node:fs"), os = require("node:os"), path = require("node:path");
const { serve, sheet } = require("./darkness-kit.js"), { actionHeaders, fetchTimed } = require("./server-test-kit.js");
const MapExits = require("../engine/map-exits.js");

test("an exit's area drawn off the grid is entered by the square that overlaps it, and by no square beside it", () => {
  const data = { exits: [{ map: "m", area: [0.301, 0.545, 0.323, 0.570] }] }, half = { x: 1 / 60, y: 1 / 40 };
  // squares of 1/30 by 1/20: no middle of a square lies in the area; the square with its middle at (0.3167, 0.575) overlaps it
  assert.equal(MapExits.entered(data, "m", { x: 0.35, y: 0.575 }, { x: 0.3167, y: 0.575 }), null, "by the middle alone it is never entered");
  assert.ok(MapExits.entered(data, "m", { x: 0.35, y: 0.575 }, { x: 0.3167, y: 0.575 }, half));
  assert.equal(MapExits.entered(data, "m", { x: 0.45, y: 0.575 }, { x: 0.35, y: 0.575 }, half), null, "the square beside it is not in it");
  assert.ok(MapExits.entered(data, "m", { x: 0.3167, y: 0.525 }, { x: 0.3167, y: 0.575 }, half), "the square above holds only a sliver of it: a step down from there enters it");
  const two = { exits: [{ map: "m", area: [0.301, 0.525, 0.323, 0.575] }] }; // half on one row, half on the next
  assert.equal(MapExits.entered(two, "m", { x: 0.3167, y: 0.525 }, { x: 0.3167, y: 0.575 }, half), null, "moving about inside it is not entering it");
  // an area that is whole squares is entered exactly as before: the square that only touches its edge is outside
  const whole = { exits: [{ map: "m", area: [0.9, 0.4, 1, 0.6] }] }, h = { x: 0.025, y: 0.025 };
  assert.equal(MapExits.entered(whole, "m", { x: 0.775, y: 0.525 }, { x: 0.875, y: 0.525 }, h), null);
  assert.ok(MapExits.entered(whole, "m", { x: 0.875, y: 0.525 }, { x: 0.925, y: 0.525 }, h));
  // an area whose rounded numbers reach a hair into the next square does not take that square in
  const hair = { exits: [{ map: "m", area: [0.899999, 0.399999, 1, 0.600001] }] };
  for (const beside of [{ x: 0.875, y: 0.525 }, { x: 0.925, y: 0.375 }, { x: 0.925, y: 0.625 }]) assert.equal(MapExits.over(hair.exits[0], beside, h), false, JSON.stringify(beside));
  assert.equal(MapExits.over(hair.exits[0], { x: 0.925, y: 0.425 }, h), true);
  // an area that lies half on one row and half on the next is both rows; one narrower than a square is the square that holds most of it
  assert.deepEqual([0.425, 0.475, 0.525, 0.375].map(y => MapExits.over({ area: [0.9, 0.425, 1, 0.475] }, { x: 0.925, y }, h)), [true, true, false, false]);
  assert.deepEqual([0.925, 0.975, 0.875].map(x => MapExits.over({ area: [0.94, 0.4, 0.96, 0.6] }, { x, y: 0.525 }, h)), [true, true, false]);
  assert.deepEqual([0.925, 0.975].map(x => MapExits.over({ area: [0.945, 0.4, 0.975, 0.6] }, { x, y: 0.525 }, h)), [false, true]);
});

test("a hero who walks up to a monster beside or in a way out stays in the room and in the fight", async t => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "vtt-exits-")), data = path.join(root, "data");
  fs.mkdirSync(data);
  const f = await serve(t, { root, data, content: path.join(__dirname, "..", "..", "campaigns", "winter-wonderland") });
  const dm = await f.screen("dm", "Test DM"), map = dm.hello.catalog.maps.find(m => m.name === "02 Entrance Courtyard").url;
  await f.dm({ type: "autoFight", on: false });
  await f.dm({ type: "sheet", owner: "Player One", sheet: { ...sheet("hero-00a", "Hero A"), hp: 200, hpMax: 200, speed: 60, attacks: [{ name: "Longsword", hit: 9, dmg: "1d8+3 slashing" }] } });
  await f.dm({ type: "room", id: "hero-00a", url: map });
  const one = await f.screen("player", "Player One", "hero-00a"), at = (c, r) => ({ x: (c + 0.5) / 16, y: (r + 0.5) / 16 }); // the bottom row, columns 6 to 9, is the Village gate
  const as = async a => { const r = await fetchTimed(f.base + "/api/action", { method: "POST", headers: await actionHeaders(f.base, "player", "Player One"), body: JSON.stringify({ who: "Player One", role: "player", connection: one.id, ...a }) }); assert.equal(r.status, 200); await f.sync(dm); };
  const token = name => dm.state().tokens.find(k => k.name === name);
  // hero, target, others in the way: the shortest walk to the first target ends in the gate, the second target stands in it
  for (const [hero, foe, others] of [[at(7, 14), at(5, 14), [at(6, 14), at(6, 13), at(7, 13)]], [at(7, 11), at(7, 15), []]]) {
    for (const k of dm.state().tokens.filter(k => k.kind === "monster")) await f.dm({ type: "remove", id: k.id });
    await f.dm({ type: "move", id: token("Hero A").id, ...hero });
    await f.dm({ type: "add", map, url: "", name: "Target", kind: "monster", hpMax: 900, ...foe });
    for (const [i, p] of others.entries()) await f.dm({ type: "add", map, url: "", name: "Other " + i, kind: "monster", hpMax: 900, ...p });
    await f.dm({ type: "initRoll", map }); await f.sync(dm);
    for (let i = 0; i < 8; i++) { const it = dm.state().init[map]; if (it.order[it.turn].tokenId === token("Hero A").id) break; await f.dm({ type: "initNext", map }); await f.sync(dm); }
    await as({ type: "fightDo", key: "atk:0", targetId: token("Target").id });
    const h = token("Hero A");
    assert.equal(h.map, map, "still in the courtyard"); assert.ok(h.y < 15 / 16, "not in the gate: " + h.y);
    assert.ok(h.x !== hero.x || h.y !== hero.y, "walked up"); assert.ok(Math.max(Math.abs(h.x - foe.x), Math.abs(h.y - foe.y)) < 1.1 / 16, "beside it");
    await f.dm({ type: "initEnd", map });
  }
});

test("Winter Wonderland: the square beside a way out is not the way out, and a way out narrower than a square is still walked into", async t => {
  const pack = path.join(__dirname, "..", "..", "campaigns", "winter-wonderland"), exits = JSON.parse(fs.readFileSync(path.join(pack, "content", "map-exits.json"), "utf8")).exits;
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "vtt-exits-")), data = path.join(root, "data");
  fs.mkdirSync(data);
  const f = await serve(t, { root, data, content: pack });
  const dm = await f.screen("dm", "Test DM"), maps = dm.hello.catalog.maps;
  await f.dm({ type: "sheet", owner: "Player One", sheet: sheet("hero-00a", "Hero A") });
  await f.dm({ type: "autoFight", on: false });
  await f.sync(dm);
  const one = await f.screen("player", "Player One", "hero-00a");
  const as = async a => { const r = await fetchTimed(f.base + "/api/action", { method: "POST", headers: await actionHeaders(f.base, "player", "Player One"), body: JSON.stringify({ who: "Player One", role: "player", connection: one.id, ...a }) }); return r.status === 200 ? r.json() : { refused: r.status }; };
  const hero = () => dm.state().tokens.find(k => k.sheetId === "hero-00a");
  // the squares of a map, from what a player's screen is told of it: its columns and the picture's shape
  const put = async (name) => {
    const map = maps.find(m => m.name === name);
    await f.dm({ type: "room", id: "hero-00a", url: map.url });
    await f.sync(dm);
    return map;
  };
  const stepInto = async (map, from, to) => {
    await f.dm({ type: "room", id: "hero-00a", url: map.url });
    await f.dm({ type: "move", id: hero().id, x: from.x, y: from.y });
    await f.sync(dm);
    const reply = await as({ type: "move", id: hero().id, x: to.x, y: to.y });
    await f.sync(dm);
    return { reply, here: !!hero() && hero().map === map.url, at: hero() && [hero().x, hero().y] };
  };
  // the Sanctum's south doors are the last row, columns 12 to 15 of 28: the squares of that row beside them are floor
  const sanctum = await put("00 Sanctum of the First Star"), south = exits.find(e => e.map === sanctum.name && e.name === "South doors");
  const sq = 1 / 28, mid = (c, r) => ({ x: (c + 0.5) * sq, y: (r + 0.5) * sq });
  assert.deepEqual(south.area.map(v => Math.round(v * 28)), [12, 27, 16, 28], "the doors' squares");
  for (const col of [11, 16]) {
    const beside = await stepInto(sanctum, mid(col, 26), mid(col, 27));
    assert.equal(beside.reply.went, undefined, "column " + col + ": nobody leaves from beside the doors");
    assert.ok(beside.here, "column " + col + ": still in the Sanctum");
    assert.ok(!/door|closed|locked/i.test(beside.reply.message || ""), "column " + col + ": and nothing is said of the doors: " + JSON.stringify(beside.reply));
  }
  const through = await stepInto(sanctum, mid(13, 26), mid(13, 27));
  assert.ok(through.reply.went || !through.here || through.reply.left || /door|closed|locked/i.test(through.reply.message || ""), "the doors' own square is the way out: " + JSON.stringify(through));
  // the Grand Reception: every way out is walked into by a step onto the square that holds its middle
  const hall = await put("03 Grand Reception"), g = dm.state().grid[hall.url] || hall.cols;
  t.diagnostic("Grand Reception: " + JSON.stringify([g, hall.cols, hall.width, hall.height]));
  for (const e of exits.filter(e => e.map === hall.name && !e.after)) {
    const goal = { x: (e.area[0] + e.area[2]) / 2, y: (e.area[1] + e.area[3]) / 2 };
    const reply = await (async () => { await f.dm({ type: "room", id: "hero-00a", url: hall.url }); await f.dm({ type: "move", id: hero().id, x: Math.min(0.9, Math.max(0.1, goal.x)), y: Math.min(0.85, Math.max(0.15, goal.y)) }); await f.sync(dm); return as({ type: "move", id: hero().id, x: goal.x, y: goal.y, walk: true }); })();
    await f.sync(dm);
    assert.ok(reply.went || !hero() || hero().map !== hall.url || reply.left || /door|closed|locked/i.test(reply.message || ""), e.name + ": " + JSON.stringify(reply));
  }
});

for (const campaign of ["winter-wonderland", "halloween-haunted-mansion"]) test(campaign + ": a walk ordered to any way out of any map ends with the leave step", async t => {
  const pack = path.join(__dirname, "..", "..", "campaigns", campaign), file = path.join(pack, "content", "map-exits.json");
  if (!fs.existsSync(file)) return t.skip("no exits file");
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "vtt-exits-")), data = path.join(root, "data");
  fs.mkdirSync(data);
  const f = await serve(t, { root, data, content: pack, lifeMs: 540000 }); // every way out of every map of a campaign: minutes on a slow or busy computer
  const dm = await f.screen("dm", "Test DM"), maps = dm.hello.catalog.maps;
  await f.dm({ type: "sheet", owner: "Player One", sheet: sheet("hero-00a", "Hero A") });
  await f.sync(dm);
  const one = await f.screen("player", "Player One", "hero-00a");
  const as = async a => { const r = await fetchTimed(f.base + "/api/action", { method: "POST", headers: await actionHeaders(f.base, "player", "Player One"), body: JSON.stringify({ who: "Player One", role: "player", connection: one.id, ...a }) }); return r.status === 200 ? r.json() : { refused: r.status }; };
  const hero = () => dm.state().tokens.find(k => k.sheetId === "hero-00a");
  const exits = JSON.parse(fs.readFileSync(file, "utf8")).exits, wrong = [], told = new Set();
  let left = 0, checked = 0;
  for (const e of exits) {
    const map = maps.find(m => m.name === e.map); if (!map) continue;
    if (e.after) continue; // a passage that opens only at the end of the story
    checked++;
    const goal = { x: (e.area[0] + e.area[2]) / 2, y: (e.area[1] + e.area[3]) / 2 };
    // a few squares from the way out, on each side in turn: from one of them at least the order ends with the leave step
    let ok = false, last = "";
    for (const [dx, dy] of [[0, 0.11], [0, -0.11], [0.08, 0], [-0.08, 0], [0.08, 0.11], [-0.08, -0.11], [0.08, -0.11], [-0.08, 0.11], [0, 0.22], [0, -0.22], [0.16, 0], [-0.16, 0]]) {
      const from = { x: goal.x + dx, y: goal.y + dy };
      if (from.x < 0.02 || from.x > 0.98 || from.y < 0.02 || from.y > 0.98) continue;
      await f.dm({ type: "room", id: "hero-00a", url: map.url });
      await f.sync(dm);
      for (const k of dm.state().tokens.filter(k => k.map === map.url && !k.sheetId && (k.kind === "monster" || k.kind === "villain"))) await f.dm({ type: "remove", id: k.id });
      if (dm.state().init[map.url]) await f.dm({ type: "initEnd", map: map.url });
      await f.sync(dm);
      if (!hero() || hero().map !== map.url) { last = "the hero could not be put on the map"; continue; }
      await f.dm({ type: "move", id: hero().id, x: from.x, y: from.y });
      const reply = await as({ type: "move", id: hero().id, x: goal.x, y: goal.y, walk: true });
      await f.sync(dm);
      const gone = !!reply.went || !hero() || hero().map !== map.url;
      if (gone) { ok = true; left++; break; }
      if (reply.left || /door|locked|closed|sealed|first|yet|cannot leave|must|before/i.test(reply.message || "") && !/cannot find a way/.test(reply.message)) { ok = true; told.add(reply.message); break; }
      last = reply.message || JSON.stringify(reply);
    }
    if (!ok) wrong.push(`${e.map}: "${e.name}": ${last}`);
  }
  t.diagnostic(`${checked} exits; the hero left by ${left}; told why not: ${[...told].join(" | ")}`);
  assert.ok(checked > 20, "the exits were looked at: " + checked);
  assert.deepEqual(wrong, []);
});

test("Winter Wonderland with no DM: on every map the line of what to do next says something", async t => {
  const pack = path.join(__dirname, "..", "..", "campaigns", "winter-wonderland");
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "vtt-next-")), data = path.join(root, "data");
  fs.mkdirSync(data);
  const f = await serve(t, { root, data, content: pack, env: { AUTO_DM_IDLE_MS: "250", AUTO_STEP_MS: "600000", AUTO_GONE_MS: "600000", AUTO_ANSWER_MS: "600000" }, lifeMs: 540000 }); // every map of the campaign, as above
  const dm = await f.screen("dm", "Test DM"), maps = dm.hello.catalog.maps;
  await f.dm({ type: "sheet", owner: "Player One", sheet: sheet("hero-00a", "Hero A") });
  await f.sync(dm);
  const one = await f.screen("player", "Player One", "hero-00a");
  const as = async a => { const r = await fetchTimed(f.base + "/api/action", { method: "POST", headers: await actionHeaders(f.base, "player", "Player One"), body: JSON.stringify({ who: "Player One", role: "player", connection: one.id, ...a }) }); return r.status === 200 ? r.json() : {}; };
  const empty = [], lines = {};
  for (const m of maps) {
    await f.dm({ type: "room", id: "hero-00a", url: m.url });
    await f.sync(dm);
    for (const k of dm.state().tokens.filter(k => k.map === m.url && !k.sheetId && (k.kind === "monster" || k.kind === "villain"))) await f.dm({ type: "remove", id: k.id });
    if (dm.state().init[m.url]) await f.dm({ type: "initEnd", map: m.url });
    await f.sync(dm);
    const me = dm.state().tokens.find(k => k.sheetId === "hero-00a");
    if (!me || me.map !== m.url) continue;
    await new Promise(r => setTimeout(r, 400)); // the DM has gone quiet: the table runs itself
    let line = "";
    for (let i = 0; i < 20 && !line; i++) { await as({ type: "move", id: me.id, x: me.x, y: me.y }); await new Promise(r => setTimeout(r, 60)); line = one.state().storyNow || ""; }
    lines[m.name] = line;
    if (!line) empty.push(m.name);
  }
  t.diagnostic(JSON.stringify(lines));
  assert.ok(Object.keys(lines).length > 25, "the maps were looked at: " + Object.keys(lines).length);
  assert.deepEqual(empty, []);
});

test("Winter Wonderland with no DM: the palace gates open as soon as the Ward Stone is worked, and the walk to them goes through", async t => {
  const pack = path.join(__dirname, "..", "..", "campaigns", "winter-wonderland");
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "vtt-gates-")), data = path.join(root, "data");
  fs.mkdirSync(data);
  const f = await serve(t, { root, data, content: pack, env: { AUTO_DM_IDLE_MS: "300", AUTO_STEP_MS: "100" } });
  const dm = await f.screen("dm", "Test DM"), gatesMap = dm.hello.catalog.maps.find(m => m.name === "16 Crown of Eternal Frost - Entrance");
  await f.dm({ type: "sheet", owner: "Player One", sheet: sheet("hero-00a", "Hero A") });
  await f.dm({ type: "autoFight", on: false }); // (the doors are asked here, not a fight)
  await f.dm({ type: "room", id: "hero-00a", url: gatesMap.url });
  await f.sync(dm);
  for (const k of dm.state().tokens.filter(k => k.map === gatesMap.url && !k.sheetId && (k.kind === "monster" || k.kind === "villain"))) await f.dm({ type: "remove", id: k.id });
  if (dm.state().init[gatesMap.url]) await f.dm({ type: "initEnd", map: gatesMap.url });
  const hero = () => dm.state().tokens.find(k => k.sheetId === "hero-00a");
  await f.dm({ type: "move", id: hero().id, x: 15.5 / 30, y: 8.5 / 30 }); // (squares of 1/30)
  await f.dm({ type: "add", map: gatesMap.url, url: "", name: "Ward Stone", kind: "npc", x: 15.5 / 30, y: 9.5 / 30 });
  await f.sync(dm);
  const one = await f.screen("player", "Player One", "hero-00a");
  const as = async a => { const r = await fetchTimed(f.base + "/api/action", { method: "POST", headers: await actionHeaders(f.base, "player", "Player One"), body: JSON.stringify({ who: "Player One", role: "player", connection: one.id, ...a }) }); return r.status === 200 ? r.json() : { refused: r.status }; };
  await new Promise(r => setTimeout(r, 800)); // the DM has gone quiet: the table runs itself
  const gate = { x: 0.5, y: 0.05 };
  const shut = await as({ type: "move", id: hero().id, x: gate.x, y: gate.y, walk: true });
  assert.match(shut.message || "", /^The doors will not open yet\. Release the ward at the Ward Stone\.$/, JSON.stringify(shut));
  const stone = dm.state().tokens.find(k => k.name === "Ward Stone");
  await f.sync(dm);
  const back = await as({ type: "move", id: hero().id, x: stone.x, y: stone.y, walk: true, near: true });
  assert.equal(back.arrived, true, "the hero walks back to the stone: " + JSON.stringify([back, hero().x, hero().y, stone.x, stone.y]));
  const card = (await as({ type: "npcCard", npcId: stone.id })).npc;
  const job = card.options.find(o => /^story:/.test(o.key));
  assert.ok(job, "the stone's job is offered: " + JSON.stringify(card));
  const did = await as({ type: "npcDo", npcId: stone.id, key: job.key });
  assert.ok(did.said || did.message, JSON.stringify(did));
  // the very next thing the player does is the walk to the gates: they are open, and the hero goes through
  let out = await as({ type: "move", id: hero().id, x: gate.x, y: gate.y, walk: true });
  assert.ok(!/locked|closed|will not open/i.test(out.message || ""), "nothing is said of a locked door: " + JSON.stringify(out));
  if (out.left) out = await as({ type: "move", id: hero().id, x: gate.x, y: gate.y, walk: true });
  await f.sync(dm);
  assert.ok(out.went || !hero() || hero().map !== gatesMap.url, "the hero went through: " + JSON.stringify(out));
});
