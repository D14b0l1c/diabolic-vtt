// Run from repository root: node --test app/tests/winter-play-through.test.js
// Every map of the Winter Wonderland pack, visited in turn on a running server by a DM and two players, as
// campaign-play-through.test.js visits every Halloween room. Everything expected is read from the pack itself, so the test
// keeps holding when the campaign's data changes:
// - the pack's own notes and data agree on who stands on each map (the room note's token table against content/game-start.json,
//   the encounters that name their room) and every creature they name has a profile and token art;
// - on each map the DM is sent the map with its room note and grid, its setup, its pinned notes, its creatures as a new game
//   places them, each with a creature profile the Combat tab rolls from, and the area events whose checks are asked there;
// - a player is sent that map and the maps already visited, the Player Guide, the shown notes and the tokens not hidden, and never
//   a hidden token, a note kept for the DM, the room note, the monster list or the area events; a token the DM shows reaches the
//   players without its numbers, and is taken back when it is hidden again;
// - a split party: two groups, given their numbers by the DM, sent to two different roads at once (teamRoom), each player sent
//   its own road only, initiative and the Combat tab per road, then both groups together on the Central Convergence and back in
//   the Sanctum.
// One server and one game for the whole file, started from the library as the DM dashboard starts it. Skipped while the pack has
// no map setups.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const vm = require("node:vm");
const { server, fetchTimed: fetch, START_GAME_MS } = require("./server-test-kit.js");
const { diceEnv } = require("./seeded-dice.js");
const CampaignManifest = require("../engine/campaign-manifest.js");

const pack = path.join(__dirname, "..", "..", "campaigns", "winter-wonderland");
const setupsDir = path.join(pack, "content", "map-configs");
const skip = !fs.existsSync(path.join(setupsDir, "02-entrance-courtyard.json")) && "the pack has no map setups yet";
const read = rel => JSON.parse(fs.readFileSync(path.join(pack, ...rel.split("/")), "utf8"));
const manifest = skip ? {} : read("campaign.json");
const start = skip ? { tokens: [], pins: [] } : read("content/game-start.json");
const events = skip ? { areas: [] } : read("content/area-events.json");
const scenes = skip ? {} : read("content/room-scenes.json").rooms;
const C = rel => "/content/" + encodeURI(rel);
const nameOf = url => decodeURI(url).replace(/^.*\/|\s+map\.\w+$/g, "");      // "/content/Lairs/images/02%20Entrance%20Courtyard%20map.webp" -> "02 Entrance Courtyard"
const title = name => name.replace(/^\d\d /, "");                                // "02 Entrance Courtyard" -> "Entrance Courtyard"
const A = "hero-winter-a", B = "hero-winter-b", PET = "pet-winter-a";
const hero = (id, name, extra) => ({ id, name, cls: "Fighter", level: 1, hp: 12, hpMax: 12, ac: 16, speed: 30, abil: { str: 16, dex: 12, con: 14, int: 10, wis: 12, cha: 8 }, ...extra });
const foe = t => t.kind === "monster" || t.kind === "villain";
const words = s => JSON.stringify(String(s)).slice(1, -1);                    // a value as it stands inside the JSON a screen is sent

// ---------- what the pack says, per map ----------
const tokensOn = map => start.tokens.filter(t => nameOf(t.map) === nameOf(map));       // by the map's name: its address may be written either way
const pinsOn = map => start.pins.filter(p => nameOf(p.map) === nameOf(map));
// The room note's "Token" tables: each creature or character a new game puts on the map, and whether players see it from the
// start. A row that says the token is not on the map, and the heroes' row, place nothing.
function noteTokens(name) {
  const file = path.join(pack, "Lairs", name + ".md");
  if (!fs.existsSync(file)) return null;
  const rows = [], lines = fs.readFileSync(file, "utf8").split(/\r?\n/);
  let inTable = false;
  for (const line of lines) {
    if (/^\|\s*Token\s*\|/.test(line)) { inTable = true; continue; }
    if (!inTable) continue;
    if (!line.startsWith("|")) { inTable = false; continue; }
    if (/^\|\s*-/.test(line)) continue;
    const cells = line.split("|").slice(1, -1).map(c => c.trim());
    if (cells[0] === "Heroes" || /not on the map/i.test(cells[1])) continue;
    const first = cells[0].startsWith("[[") ? cells[0].replace(/^\[\[([^\]|]+)(?:\|[^\]]*)?\]\].*$/, "$1") : cells[0].replace(/\s*\(.*$/, "");
    rows.push([first, /^Yes\b/.test(cells.at(-1)) ? "shown" : "hidden"]);
  }
  return rows;
}
// The encounters of the area events and the map they are played on: the room an encounter names, else the one map all its
// event's checks are asked on.
const mapNames = skip ? [] : fs.readdirSync(path.join(pack, "Lairs", "images")).filter(f => / map\.\w+$/.test(f)).map(f => f.replace(/ map\.\w+$/, ""));
const encounters = [];
for (const area of events.areas) for (const e of area.events) {
  const rooms = [...new Set((e.checks || []).map(c => c.room).filter(Boolean))];
  for (const x of e.encounters || []) {
    const room = x.room ? mapNames.find(n => title(n) === x.room) : rooms.length === 1 ? rooms[0] : null;
    encounters.push({ area: area.title, event: e.title, name: x.name, room, byRoomName: !!x.room, groups: x.groups });
  }
}
const largest = groups => Object.entries(groups).sort((x, y) => Number(y[0].match(/\d+/g).pop()) - Number(x[0].match(/\d+/g).pop()))[0][1];
const count = list => list.reduce((o, k) => (o[k] = (o[k] || 0) + 1, o), {});

async function until(what, check) {
  let last;
  for (let i = 0; i < 500; i++) { try { const v = await check(); if (v) return v; } catch (e) { last = e; } await new Promise(r => setTimeout(r, 15)); }
  assert.fail("did not happen: " + what + (last ? " (" + last.message + ")" : ""));
}

// A server of its own with the pack mounted and a game of it started from the library; screens stay connected and keep the text
// of every message they are sent (raw), so what a player was ever sent can be searched.
async function table(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "vtt-winter-play-")), data = path.join(root, "data");
  fs.mkdirSync(data);
  const s = server(t, { root, data, content: pack, books: path.join(data, "no-books"), env: diceEnv(2412) });
  await s.start();
  const f = { s };
  const [campaign] = await (await fetch(s.base + "/api/library/campaigns")).json();
  const made = await fetch(s.base + "/api/games", { timeoutMs: START_GAME_MS, method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ campaign: campaign.ref, name: "Map by map" }) });
  assert.equal(made.status, 201, await made.clone().text());
  f.game = await made.json();
  f.screen = (role, name, heroId) => s.connect(s.base + "/api/events?role=" + role + "&name=" + encodeURIComponent(name) + (heroId ? "&hero=" + heroId : "")
    + (role === "dm" ? "&gamekey=" + encodeURIComponent(f.game.dmKey) : "&code=" + f.game.game.joinCode), (res, done) => {
    const sc = { messages: [], name, raw: "" }; let rest = ""; res.setEncoding("utf8");
    res.on("data", chunk => {
      sc.raw += chunk; rest += chunk;
      for (let i; (i = rest.indexOf("\n\n")) >= 0; rest = rest.slice(i + 2)) {
        const line = rest.slice(0, i); if (!line.startsWith("data: ")) continue;
        const m = JSON.parse(line.slice(6)); if (m.type === "ping") continue;
        if (m.type === "state" || m.type === "catalog") sc.messages = sc.messages.filter(x => x.type !== m.type); // only the last of each is read
        sc.messages.push(m); if (m.type === "hello") { sc.hello = m; sc.id = m.you.connection; done(sc); }
      }
    });
    sc.state = () => sc.messages.filter(m => m.type === "state" || m.type === "hello").at(-1).state;
    sc.catalog = () => sc.messages.filter(m => m.type === "catalog" || m.type === "hello").at(-1).catalog;
    sc.said = text => sc.raw.includes(words(text));
    sc.on = url => sc.state().tokens.filter(k => k.map === url);
  });
  f.act = async (sc, a) => {
    const r = await fetch(s.base + "/api/action", { method: "POST", headers: { "Content-Type": "application/json", "x-connection": sc.id }, body: JSON.stringify(a) });
    const text = await r.text(); let out = text; try { out = JSON.parse(text); } catch {}
    return [r.status, out];
  };
  f.ok = async (sc, a) => { const [status, out] = await f.act(sc, a); assert.ok(status === 204 || status === 200, a.type + ": " + status + " " + JSON.stringify(out)); return out; };
  f.config = async (sc, body) => (await fetch(s.base + "/api/map-configuration", { method: "POST", headers: { "Content-Type": "application/json", "x-connection": sc.id }, body: JSON.stringify(body) })).status;
  f.setup = async (sc, map) => (await fetch(s.base + "/api/map-configuration?map=" + encodeURIComponent(map), { headers: { "x-connection": sc.id } })).status;
  f.status = async (url, key) => { const r = await fetch(s.base + url + (key ? "?ck=" + key : "")); await r.arrayBuffer(); return r.status; };
  let marks = 0;
  f.sync = async (dm, ...screens) => {
    const text = "sync " + (++marks);
    await f.ok(dm, { type: "chat", text });
    for (const sc of [dm, ...screens]) await until(sc.name + " is up to date", () => sc.said(text));
  };
  return f;
}

test("Winter Wonderland: the pack's notes and starting data", { skip }, async t => {
  await t.test("the pack's notes and starting data agree on who is on each map", dataPart);
});
// Three games, each on a server of its own (a test server lives at most three minutes): the Sanctum, the village and the Archives;
// the districts and the Crown; the roads, the Central Convergence and the split party. Each game starts as a new game does.
const parts = [["the Sanctum, the village and the Archives", m => !/^(1[1-9]|2\d) /.test(m)], ["the districts and the Crown", m => /^1[1-8] /.test(m)], ["the roads and the Central Convergence", m => /^(19|2\d) /.test(m)]];
for (const [label, mine] of parts) test("Winter Wonderland, map by map: " + label, { skip }, async t => {
  const ctx = await session(t);
  const order = ctx.cat.maps.slice().sort((x, y) => x.name.localeCompare(y.name, "en", { numeric: true }));
  assert.equal(order.length, mapNames.length, "every map picture of Lairs/images is a map of the catalog");
  for (const room of order.filter(m => mine(m.name))) await t.test("map: " + room.name, () => mapPart(ctx, room));
  if (/roads/.test(label)) await t.test("a split party: two groups on two roads at once, then together again", () => splitPart(ctx));
});

// A new game with a DM, two players with a hero each and Test Hero A's companion, all in the Sanctum.
async function session(t) {
  const f = await table(t);
  const dm = await f.screen("dm", "Test DM"), cat = dm.hello.catalog, key = dm.hello.you.contentKey;
  assert.doesNotMatch(f.s.output, /left out|was not used|could not|Error|Deprecated/i, f.s.output);
  await f.ok(dm, { type: "finale", show: true }); // the pins of the finale are part of what is checked
  await f.ok(dm, { type: "sheet", owner: "Player One", sheet: hero(A, "Test Hero A") });
  await f.ok(dm, { type: "sheet", owner: "Player Two", sheet: hero(B, "Test Hero B", { cls: "Wizard", ac: 12, hp: 8, hpMax: 8 }) });
  await f.ok(dm, { type: "sheet", sheet: hero(PET, "Test Hound", { role: "npc", companionOf: A, cls: "", hp: 5, hpMax: 5, ac: 12 }) });
  await f.sync(dm);
  const heroToken = id => dm.state().tokens.find(k => k.sheetId === id);
  await f.ok(dm, { type: "add", map: dm.state().map, sheetId: PET, name: "Test Hound", kind: "npc", x: heroToken(A).x, y: heroToken(A).y });
  const one = await f.screen("player", "Player One", A), two = await f.screen("player", "Player Two", B);
  await f.sync(dm, one, two);
  // what the DM's side keeps back on every map at the start: never to be sent to a player unless the DM shows it
  const st = dm.state();
  const hiddenTokens = st.tokens.filter(k => k.hidden), keptPins = Object.values(st.pins).flat().filter(p => !p.shown);
  // the room scenes and room checks the DM's screen reads, and the check list's own rule for a row (client/room-check-controls.js)
  for (const rel of ["content/room-checks.json", "content/room-scenes.json", "content/area-events.json"]) assert.deepEqual([await f.status(C(rel)), await f.status(C(rel), key)], [404, 200], rel);
  const roomChecks = await (await fetch(f.s.base + C("content/room-checks.json") + "?ck=" + key)).json();
  const client = name => fs.readFileSync(path.join(__dirname, "..", "client", name), "utf8"), checks = client("room-check-controls.js");
  const validCheck = vm.runInNewContext(client("sheet.js").match(/const SKILLS = \[[\s\S]*?\]\];/)[0] + checks.match(/const roomCheckAbilities=[^\n]+/)[0] + checks.match(/function roomCheckValid\(r\)\{[\s\S]*?\n\}/)[0] + ";roomCheckValid");
  return { f, dm, one, two, cat, key, hiddenTokens, keptPins, roomChecks, validCheck, shownByUs: new Set(), visited: new Set([st.map]) };
}

function dataPart() {
  const profiles = fs.readdirSync(path.join(pack, "content", "monster-profiles")).map(n => read("content/monster-profiles/" + n));
  const profileOf = name => profiles.find(p => [p.name, ...(p.tokenNames || [])].includes(name) || name.startsWith(p.name + " - "));
  const problems = [];
  for (const file of fs.readdirSync(setupsDir).filter(n => n.endsWith(".json"))) {
    const setup = JSON.parse(fs.readFileSync(path.join(setupsDir, file), "utf8")), name = nameOf(setup.map);
    if (!mapNames.includes(name)) { problems.push(file + ": no map picture " + name); continue; }
    if (!scenes[name] || !scenes[name].arrival) problems.push(name + ": no room scene with arrival squares");
    // the room note's token table and what a new game places
    const rows = noteTokens(name), placed = tokensOn(setup.map).map(k => [k.name, k.hidden ? "hidden" : "shown"]);
    if (rows && rows.length) {
      const said = rows.map(r => r.join(" ")).sort(), got = placed.map(r => r.join(" ")).sort();
      if (JSON.stringify(said) !== JSON.stringify(got)) problems.push(name + ": the room note's tokens " + JSON.stringify(said) + ", the starting data " + JSON.stringify(got));
    }
    // every creature placed has a profile and its picture is in the pack
    for (const k of tokensOn(setup.map)) {
      if (!k.url.startsWith("/letter/") && !fs.existsSync(path.join(pack, ...decodeURI(k.url).replace(/^\/content\//, "").split("/")))) problems.push(name + ": " + k.name + " has no picture " + decodeURI(k.url));
      if (foe(k) && !profileOf(k.name)) problems.push(name + ": " + k.name + " has no creature profile");
    }
  }
  // an encounter that names its room has its creatures waiting there for the largest party, hidden until the encounter starts
  for (const e of encounters.filter(e => e.byRoomName)) {
    assert.ok(e.room, e.event + " / " + e.name + ": its room is a map");
    const here = count(tokensOn(e.room).map(k => k.name));
    for (const [creature, n] of Object.entries(count(largest(e.groups).flatMap(g => Array(g.count).fill(g.creature)))))
      if ((here[creature] || 0) < n) problems.push(e.room + ": " + e.name + " needs " + n + " " + creature + " for the largest party, the map has " + (here[creature] || 0));
  }
  // every creature an area event names is one the DM can put down: a profile and a token picture
  for (const area of events.areas) for (const e of area.events) for (const c of e.creatures || []) {
    const p = profileOf(c.name);
    if (!p) problems.push(e.title + ": " + c.name + " has no creature profile");
    else if (p.token && !fs.existsSync(path.join(pack, ...p.token.split("/")))) problems.push(c.name + ": its profile's token picture is missing");
  }
  assert.deepEqual(problems, []);
}

async function mapPart(ctx, room) {
  const { f, dm, one, two, cat, key } = ctx, url = room.url, name = room.name, players = [one, two];
  // ----- the DM: the map, its room note and grid, its setup, the areas whose checks are asked here -----
  if (room.navigation) assert.ok(!room.note && !room.cols, name + ": a navigation map has no room note and no grid");
  else {
    assert.ok(room.note && room.cols > 0, name + ": room note and grid size");
    assert.deepEqual([await f.status(room.note), await f.status(room.note, key)], [404, 200], name + ": the room note is the DM's");
    if (fs.existsSync(path.join(setupsDir, fs.readdirSync(setupsDir).find(n => JSON.parse(fs.readFileSync(path.join(setupsDir, n), "utf8")).map === url) || "-"))) {
      assert.equal(await f.setup(dm, url), 200, name + ": the DM has its map setup");
      assert.equal(await f.setup(one, url), 403, name + ": a player does not");
    }
  }
  // the area events whose checks are asked here are in the DM's Events panel, and the room's checks are the DM's to ask
  const listed = new Set(cat.areaEvents.areas.flatMap(a => a.events.map(e => e.id)));
  for (const e of events.areas.flatMap(a => a.events).filter(e => (e.checks || []).some(c => c.room === name))) assert.ok(listed.has(e.id), name + ": the DM's Events panel has " + e.title);
  const rows = (ctx.roomChecks.rooms[name] || []);
  assert.deepEqual(rows, read("content/room-checks.json").rooms[name] || [], name + ": the room's checks");
  assert.ok(rows.every(ctx.validCheck), name + ": every room check is one the DM's check list takes");
  // what a new game placed here, as the DM is sent it (nothing on this map was changed yet)
  const placed = dm.state().tokens.filter(k => k.map === url && ![A, B, PET].includes(k.sheetId));
  assert.deepEqual(placed.map(k => [k.name, !!k.hidden, k.url]).sort(), tokensOn(url).map(k => [k.name, !!k.hidden, k.url]).sort(), name + ": the creatures and characters of the starting data");
  assert.deepEqual((dm.state().pins[url] || []).map(p => [p.title, !!p.shown]), pinsOn(url).map(p => [p.title, !!p.shown]), name + ": the pinned notes of the starting data");
  for (const k of placed) assert.equal(await f.status(k.url, key), 200, name + ": " + k.name + "'s picture opens for the DM");

  // ----- the party goes there -----
  await f.ok(dm, { type: "map", url });
  ctx.visited.add(url);
  await until("both heroes are on " + name, () => dm.state().sheets.filter(s => !s.role).every(s => s.room === url));
  await f.sync(dm, one, two);
  assert.equal(heroOn(dm, PET).map, url, name + ": the companion came along");
  // every creature here has a creature profile the Combat tab rolls from, now that a hero is in the room with it
  for (const k of dm.state().tokens.filter(k => k.map === url && foe(k) && k.hp > 0))
    assert.deepEqual(await f.act(dm, { type: "monsterCombatRoll", map: url, tokenId: k.id, sheetId: A }), [204, ""], name + ": the Combat tab rolls " + k.name);
  await f.sync(dm, one, two);

  // ----- the players: the room as shipped (vision as a new game has it), then with vision off -----
  for (const p of players) {
    const mine = p.catalog();
    assert.deepEqual(mine.maps.map(m => m.url).sort(), [...ctx.visited].sort(), name + ": " + p.name + " is named the maps visited and no other");
    assert.deepEqual([mine.monsters, mine.tokens, mine.forms, mine.areaEvents, mine.library], [[], [], undefined, undefined, undefined], name + ": no monster list, forms, events or Library");
    assert.ok(mine.notes.every(n => decodeURI(n.url).startsWith("/content/Player Guide/")), name + ": only the Player Guide's notes");
    assertNothingKept(ctx, p, name);
    const shown = new Set(dm.state().tokens.filter(k => k.map === url && !k.hidden).map(k => k.id));
    assert.ok(p.on(url).every(k => shown.has(k.id)), name + ": " + p.name + " is sent only tokens that are not hidden");
    assert.ok(Object.keys(p.state().pins).every(m => m === url), name + ": " + p.name + " has the pinned notes of this map only");
    const shownNotes = new Set((dm.state().pins[url] || []).filter(n => n.shown).map(n => n.id));
    assert.ok((p.state().pins[url] || []).every(n => shownNotes.has(n.id)), name + ": " + p.name + " is sent shown notes only");
  }
  if (!room.navigation && await f.setup(dm, url) === 200) {
    assert.equal(await f.config(dm, { type: "toggle", url, enabled: false }), 200);
    await f.sync(dm, one, two);
    const shown = dm.state().tokens.filter(k => k.map === url && !k.hidden).map(k => k.id).sort();
    const notes = (dm.state().pins[url] || []).filter(n => n.shown).map(n => n.title);
    for (const p of players) {
      // every one that is not a monster; a monster only while the group has it in view (monsters-in-view.test.js)
      const got = p.on(url).map(k => k.id).sort(), calm = dm.state().tokens.filter(k => k.map === url && !k.hidden && !foe(k)).map(k => k.id);
      assert.ok(got.every(id => shown.includes(id)) && calm.every(id => got.includes(id)), name + ": with vision off " + p.name + " is sent no hidden token and every other");
      assert.deepEqual((p.state().pins[url] || []).map(n => n.title), notes, name + ": and every shown note");
    }
    assert.equal(await f.config(dm, { type: "toggle", url, enabled: true }), 200);
  }
  assert.equal(await f.status(url), 200, name + ": the map picture is the players' once they are there");
  for (const k of dm.state().tokens.filter(k => k.map === url && k.hidden))
    if (!dm.state().tokens.some(o => !o.hidden && o.url === k.url && ctx.visited.has(o.map)) && !ctx.shownByUs.has(k.url)) assert.equal(await f.status(k.url), 404, name + ": the picture of hidden " + k.name);

  // ----- the DM shows one hidden creature, then hides it again -----
  const waiting = dm.state().tokens.find(k => k.map === url && k.hidden && foe(k));
  if (waiting) {
    await f.ok(dm, { type: "update", id: waiting.id, hidden: false });
    ctx.shownByUs.add(waiting.id); ctx.shownByUs.add(waiting.url);
    if (!room.navigation) await f.config(dm, { type: "toggle", url, enabled: false });
    const stood = heroOn(dm, A); // a hero walks up to it: in view
    await f.ok(dm, { type: "move", id: stood.id, x: waiting.x, y: waiting.y });
    await until("the players are sent " + waiting.name, () => players.every(p => p.on(url).some(k => k.id === waiting.id)));
    for (const p of players) assert.deepEqual(Object.keys(p.on(url).find(k => k.id === waiting.id)).filter(k => ["ac", "form"].includes(k)), [], name + ": not its Armor Class"); // (its hit points are for everyone)
    assert.equal(await f.status(waiting.url), 200, name + ": its picture");
    await f.ok(dm, { type: "move", id: stood.id, x: stood.x, y: stood.y }); // back first: a hero standing on it would spot it again
    await f.ok(dm, { type: "update", id: waiting.id, hidden: true });
    await until("the players no longer have " + waiting.name, () => players.every(p => !p.on(url).some(k => k.id === waiting.id)));
    if (!room.navigation && await f.setup(dm, url) === 200) await f.config(dm, { type: "toggle", url, enabled: true });
  }
  await f.sync(dm, one, two);
  for (const p of players) assertNothingKept(ctx, p, name);
}

// Nothing the DM's side keeps back was ever sent to this player: no hidden token's id, no kept note's id or text, no area event
// (a token the test itself showed is left out).
// Each call reads what arrived since the one before (with an overlap, so nothing split between two reads is missed).
function assertNothingKept(ctx, p, where) {
  const from = Math.max(0, (p.checkedTo || 0) - 4000), raw = p.raw.slice(from); p.checkedTo = p.raw.length;
  for (const k of ctx.hiddenTokens) if (!ctx.shownByUs.has(k.id)) assert.ok(!raw.includes(k.id), where + ": " + p.name + " was sent the hidden " + k.name + " of " + nameOf(k.map));
  for (const n of ctx.keptPins) {
    assert.ok(!raw.includes(n.id), where + ": " + p.name + " was sent the id of the kept note " + n.title);
    if (n.note && n.note.length > 30) assert.ok(!raw.includes(words(n.note).slice(0, 3000)), where + ": " + p.name + " was sent the text of the kept note " + n.title);
  }
  assert.ok(!/"areaEvents"/.test(raw), where + ": the area events");
}
const heroOn = (sc, id) => sc.state().tokens.find(k => k.sheetId === id);

async function splitPart(ctx) {
  const { f, dm, one, two } = ctx;
  const maps = ctx.cat.maps, by = n => maps.find(m => m.name.startsWith(n + " ")).url;
  // two roads that share no end: the outer road from the Archives and the star road from the House of the Hearth; the center
  // of the village, where every road meets; and the Sanctum
  const ROAD_ONE = by("19"), ROAD_TWO = by("28"), CENTER = by("29"), SANCTUM = by("00");
  assert.deepEqual(CampaignManifest.switchedOff({ features: { ...manifest.features, splitParty: false } }, { type: "teamRoom", group: 1, url: ROAD_ONE }), { feature: "splitParty", label: "groups in different rooms" }, "a campaign that keeps its party together refuses it");
  assert.equal(CampaignManifest.switchedOff(manifest, { type: "teamRoom", group: 1, url: ROAD_ONE }), null, "this one splits");
  // the DM gives each hero a group; a player can do neither that nor send a group
  assert.equal((await f.act(one, { type: "team", id: A, group: 2 }))[0], 403);
  assert.equal((await f.act(one, { type: "teamRoom", group: 1, url: ROAD_ONE }))[0], 403);
  await f.ok(dm, { type: "team", id: A, group: 1 });
  await f.ok(dm, { type: "team", id: B, group: 2 });
  await f.sync(dm, one, two);
  for (const p of [one, two]) assert.deepEqual(p.state().teams, { [A]: 1, [B]: 2 }, p.name + " sees the groups");
  assert.deepEqual(await f.act(dm, { type: "teamRoom", group: 3, url: ROAD_ONE }), [200, { message: "Group 3 has no heroes." }]);
  // each group to its road, at once
  await f.ok(dm, { type: "teamRoom", group: 1, url: ROAD_ONE });
  await f.ok(dm, { type: "teamRoom", group: 2, url: ROAD_TWO });
  await f.sync(dm, one, two);
  const rooms = () => Object.fromEntries(dm.state().sheets.map(s => [s.id, s.room]));
  assert.deepEqual([rooms()[A], rooms()[PET], rooms()[B]], [ROAD_ONE, ROAD_ONE, ROAD_TWO], "group 1 with its companion on one road, group 2 on the other");
  assert.deepEqual([heroOn(dm, A).map, heroOn(dm, PET).map, heroOn(dm, B).map], [ROAD_ONE, ROAD_ONE, ROAD_TWO]);
  // each player is sent its own road only: its tokens, its notes, its sight
  await until("each player sees its own road", () => one.state().sight && one.state().sight.map === ROAD_ONE && two.state().sight && two.state().sight.map === ROAD_TWO);
  for (const [p, mine] of [[one, ROAD_ONE], [two, ROAD_TWO]]) {
    assert.ok(p.state().tokens.every(k => k.map === mine), p.name + " is sent no token of the other road");
    assert.deepEqual(Object.keys(p.state().pins), [mine], p.name + " has the notes of its own road");
    assertNothingKept(ctx, p, "split");
  }
  assert.ok(one.state().tokens.some(k => k.sheetId === PET) && !two.state().tokens.some(k => k.sheetId === A || k.sheetId === PET), "Player Two does not see group 1");
  // a fight on each road: initiative per map, each with its own group and its own elves
  const elves = url => dm.state().tokens.filter(k => k.map === url && foe(k));
  // no elf waits on a road before the dice bring one (content/encounters.json): the DM puts one down on each for the fight
  for (const road of [ROAD_ONE, ROAD_TWO]) if (!elves(road).length) await f.ok(dm, { type: "add", map: road, url: "/content/Monsters/images/Corrupted%20Elf%20-%20Spirit%20Form%20token.webp", name: "Corrupted Elf - Spirit Form", kind: "monster", x: 0.5, y: 0.5, hpMax: 11, hidden: true });
  await f.sync(dm, one, two);
  assert.ok(elves(ROAD_ONE).length && elves(ROAD_TWO).length, "the roads have their waiting elves");
  await f.ok(dm, { type: "update", id: elves(ROAD_ONE)[0].id, hidden: false }); ctx.shownByUs.add(elves(ROAD_ONE)[0].id);
  await f.ok(dm, { type: "initAsk", map: ROAD_ONE });
  await f.ok(dm, { type: "initAsk", map: ROAD_TWO });
  await f.sync(dm, one, two);
  const init = dm.state().init;
  assert.deepEqual(init[ROAD_ONE].order.map(o => o.tokenId).sort(), dm.state().tokens.filter(k => k.map === ROAD_ONE).map(k => k.id).sort(), "the first road's fight: group 1, its companion and that road's elves");
  assert.deepEqual(init[ROAD_TWO].order.map(o => o.tokenId).sort(), dm.state().tokens.filter(k => k.map === ROAD_TWO).map(k => k.id).sort(), "the second road's fight: group 2 and that road's elves");
  assert.deepEqual(init[ROAD_ONE].order.filter(o => o.pending).map(o => o.name), ["Test Hero A"]);
  assert.deepEqual(init[ROAD_TWO].order.filter(o => o.pending).map(o => o.name), ["Test Hero B"]);
  // a player's screen is sent only its own heroes' rooms (docs/security-model.md): nothing of the other road's fight
  assert.equal(two.state().init[ROAD_ONE], undefined, "Player Two is sent nothing of the other road's fight");
  assert.equal(one.state().init[ROAD_TWO], undefined, "nor Player One of the other");
  assert.ok(one.state().init[ROAD_ONE].order.every(o => !elves(ROAD_ONE).some(k => k.hidden && k.id === o.tokenId)), "nor Player One a hidden elf in its own");
  await f.ok(one, { type: "initMine", sheetId: A, connection: one.id });
  await f.ok(two, { type: "initMine", sheetId: B, connection: two.id });
  await until("both fights have their heroes' rolls", () => !dm.state().init[ROAD_ONE].waiting && !dm.state().init[ROAD_TWO].waiting);
  // the Combat tab: an elf attacks a hero in its own road, never one on the other road
  const elf = elves(ROAD_ONE)[0];
  assert.deepEqual(await f.act(dm, { type: "monsterCombatRoll", map: ROAD_ONE, tokenId: elf.id, sheetId: A }), [204, ""]);
  assert.equal((await f.act(dm, { type: "monsterCombatRoll", map: ROAD_ONE, tokenId: elf.id, sheetId: B }))[0], 400, "Test Hero B is on the other road");
  await f.ok(dm, { type: "initEnd", map: ROAD_ONE });
  await f.ok(dm, { type: "initEnd", map: ROAD_TWO });
  await f.ok(dm, { type: "update", id: elf.id, hidden: true });
  // together again on the Central Convergence: each group sent there, and each player sees the other's hero
  await f.ok(dm, { type: "teamRoom", group: 2, url: CENTER });
  await f.sync(dm, one, two);
  assert.deepEqual([rooms()[A], rooms()[B]], [ROAD_ONE, CENTER], "one group waits on its road while the other walks on");
  await f.ok(dm, { type: "teamRoom", group: 1, url: CENTER });
  await f.sync(dm, one, two);
  assert.deepEqual([rooms()[A], rooms()[PET], rooms()[B]], [CENTER, CENTER, CENTER]);
  assert.equal(await f.config(dm, { type: "toggle", url: CENTER, enabled: false }), 200);
  await f.sync(dm, one, two);
  for (const p of [one, two]) assert.deepEqual(p.state().tokens.filter(k => k.sheetId).map(k => k.sheetId).sort(), [A, B, PET].sort(), p.name + " sees the whole party together");
  // and back to the Sanctum, the whole party at once
  await f.ok(dm, { type: "map", url: SANCTUM });
  await f.sync(dm, one, two);
  assert.deepEqual([rooms()[A], rooms()[PET], rooms()[B]], [SANCTUM, SANCTUM, SANCTUM]);
  for (const p of [one, two]) assertNothingKept(ctx, p, "back in the Sanctum");
}
