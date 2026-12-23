// Run from repository root: node --test app/tests/winter-wonderland-first-session.test.js
// The first session of the Winter Wonderland pack, played on a running server by a DM and two players, as its notes give it
// (DM Secrets/First-Time DM Guide): the Sanctum, the village overview, the Entrance Courtyard, and an elf crossing a region
// boundary on a road. The pack is the server's mounted campaign, read only; the game is started from the library as the DM
// dashboard starts it (its own join code, DM key and pinned copy of the pack, in a temp folder), because only a started game
// begins with what the pack's content/game-start.json brings. One server and one game for the whole file: the parts below run
// in the order of the session and each goes on from where the one before it stopped.
// What is checked: the catalog each side is sent, tokens placed and moved, a door and a lantern, what each player sees with
// the room's vision setup on, a split party, pinned notes, requested checks and saves, initiative, attack and damage rolls,
// the Library's book picker, a save and a restart, the elf's forms, and what a player is refused.
// Skipped while the pack has no Entrance Courtyard setup.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const Terrain = require("../engine/terrain.js");
const MapRegions = require("../engine/map-regions.js");
const os = require("node:os");
const path = require("node:path");
const { server, fetchTimed: fetch, START_GAME_MS } = require("./server-test-kit.js");
const Elevation = require("../engine/elevation.js");

const pack = path.join(__dirname, "..", "..", "campaigns", "winter-wonderland");
const skip = !fs.existsSync(path.join(pack, "content", "map-configs", "02-entrance-courtyard.json")) && "the pack has no Entrance Courtyard setup yet";
const manifest = skip ? {} : JSON.parse(fs.readFileSync(path.join(pack, "campaign.json"), "utf8"));
const C = rel => "/content/" + encodeURI(rel);
const M = name => C("Lairs/images/" + name + " map.webp");
const SANCTUM = M("00 Sanctum of the First Star"), VILLAGE = M("01 Winter Wonderland Village"), COURT = M("02 Entrance Courtyard");
const ROAD = M("19 Outer Route - Archives to Hall of Silent Bells"), CONVERGENCE = M("29 Central Convergence"), THRONE = M("18 Throne of the First Winter");
const SPIRIT_TOKEN = C("Artwork/Tokens/Spirit/Hollow Spirit - Token - 512.webp");
const A = "hero-test-a", B = "hero-test-b";
const DM_REQUIRED = { error: { code: "DM_REQUIRED", message: "Only the DM can do that." } };
const at = (col, cols) => (col - 0.5) / cols;                     // the middle of a column or row (from 1), as a fraction of the picture
const square = (t, cols) => [Math.floor(t.x * cols) + 1, Math.floor(t.y * cols) + 1];
const hero = (id, name, extra) => ({ id, name, cls: "Fighter", level: 1, hp: 12, hpMax: 12, ac: 16, speed: 30, abil: { str: 16, dex: 12, con: 14, int: 10, wis: 12, cha: 8 }, ...extra });
// is a point inside one of the polygons of a sight shape
const inside = (see, x, y) => see.some(poly => { let hit = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const a = poly[i], b = poly[j]; if ((a.y > y) !== (b.y > y) && x < (b.x - a.x) * (y - a.y) / (b.y - a.y) + a.x) hit = !hit; } return hit; });

async function until(what, check) {
  let last;
  for (let i = 0; i < 500; i++) { try { const v = await check(); if (v) return v; } catch (e) { last = e; } await new Promise(r => setTimeout(r, 15)); }
  assert.fail("did not happen: " + what + (last ? " (" + last.message + ")" : ""));
}

// A server of its own with the pack as its mounted campaign and a game of it started from the library. Screens stay connected
// and keep every message; an action, a request and a file are sent from a screen's own connection, as the page sends them.
async function table(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "vtt-winter-")), data = path.join(root, "data");
  fs.mkdirSync(data);
  const s = server(t, { root, data, content: pack, books: path.join(data, "no-books") });
  await s.start();
  const f = { s, data };
  const [campaign] = await (await fetch(s.base + "/api/library/campaigns")).json();
  const made = await fetch(s.base + "/api/games", { timeoutMs: START_GAME_MS, method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ campaign: campaign.ref, name: "First session" }) });
  assert.equal(made.status, 201, await made.clone().text());
  f.game = await made.json();
  // the first message of a screen that is not let in
  f.refused = query => s.connect(s.base + "/api/events?" + query, (res, done) => {
    let rest = ""; res.setEncoding("utf8");
    res.on("data", chunk => { rest += chunk; const i = rest.indexOf("\n\n"); if (i >= 0 && rest.startsWith("data: ")) done(JSON.parse(rest.slice(6, i))); });
  });
  f.screen = (role, name, heroId) => s.connect(s.base + "/api/events?role=" + role + "&name=" + encodeURIComponent(name) + (heroId ? "&hero=" + heroId : "")
    + (role === "dm" ? "&gamekey=" + encodeURIComponent(f.game.dmKey) : "&code=" + f.game.game.joinCode), (res, done) => {
    const sc = { messages: [], name }; let rest = ""; res.setEncoding("utf8");
    res.on("data", chunk => {
      rest += chunk;
      for (let i; (i = rest.indexOf("\n\n")) >= 0; rest = rest.slice(i + 2)) {
        const line = rest.slice(0, i); if (!line.startsWith("data: ")) continue;
        const m = JSON.parse(line.slice(6)); if (m.type === "ping") continue;
        sc.messages.push(m); if (m.type === "hello") { sc.hello = m; sc.id = m.you.connection; done(sc); }
      }
    });
    sc.state = () => sc.messages.filter(m => m.type === "state" || m.type === "hello").at(-1).state;
    sc.catalog = () => sc.messages.filter(m => m.type === "catalog" || m.type === "hello").at(-1).catalog;
    sc.chat = () => [...sc.hello.state.chat, ...sc.messages.filter(m => m.type === "chat").map(m => m.entry)];
    sc.token = name => sc.state().tokens.find(k => k.name === name);
    sc.text = () => JSON.stringify(sc.messages);
  });
  f.act = async (sc, a) => {
    const r = await fetch(s.base + "/api/action", { method: "POST", headers: { "Content-Type": "application/json", "x-connection": sc.id }, body: JSON.stringify(a) });
    const text = await r.text(); let out = text; try { out = JSON.parse(text); } catch {}
    return [r.status, out];
  };
  f.ok = async (sc, a) => { const [status, out] = await f.act(sc, a); assert.ok(status === 204 || status === 200, a.type + ": " + status + " " + JSON.stringify(out)); return out; };
  f.config = async (sc, body) => (await fetch(s.base + "/api/map-configuration", { method: "POST", headers: { "Content-Type": "application/json", "x-connection": sc.id }, body: JSON.stringify(body) })).status;
  f.setup = async (sc, map) => { const r = await fetch(s.base + "/api/map-configuration?map=" + encodeURIComponent(map), { headers: { "x-connection": sc.id } }); return [r.status, r.status === 200 ? await r.json() : await r.text()]; };
  f.status = async (url, key) => { const r = await fetch(s.base + url + (key ? "?ck=" + key : "")); await r.arrayBuffer(); return r.status; };
  // everything sent so far has arrived: a line of the DM's that every screen gets comes after it
  let marks = 0;
  f.sync = async (dm, ...screens) => {
    const text = "sync " + (++marks);
    await f.ok(dm, { type: "chat", text });
    for (const sc of [dm, ...screens]) await until(sc.name + " is up to date", () => sc.chat().some(e => e.text === text));
  };
  // a DM and two players, each with a hero of their own (made once, in the opening room)
  f.party = async () => {
    const dm = await f.screen("dm", "Test DM");
    await f.ok(dm, { type: "autoFight", on: false }); // these tests place their own monsters and run their own turns: nothing comes or starts by itself
    if (!dm.state().sheets.some(sh => sh.id === A)) {
      await f.ok(dm, { type: "sheet", owner: "Player One", sheet: hero(A, "Test Hero A") });
      await f.ok(dm, { type: "sheet", owner: "Player Two", sheet: hero(B, "Test Hero B", { cls: "Wizard", ac: 12, hp: 8, hpMax: 8 }) });
    }
    const one = await f.screen("player", "Player One", A), two = await f.screen("player", "Player Two", B);
    await f.sync(dm, one, two);
    return { dm, one, two, key: dm.hello.you.contentKey };
  };
  return f;
}

test("the first Winter Wonderland session on a running server", { skip }, async t => {
  const f = await table(t);
  await t.test("the pack loads without a complaint, and the DM's catalog lists its maps, monsters, notes, tokens, books, Library and forms", () => catalogPart(f));
  await t.test("a player is refused the DM's notes and guides, maps not yet visited, monster pictures before they are shown and the DM's routes", () => refusalsPart(f));
  await t.test("the opening, played: Sanctum, village and Entrance Courtyard with a DM and two players, then a save and a restart", () => openingPart(f));
  await t.test("an elf crossing a boundary changes form, picture and powers, and changes back; the players are told only what they see", () => elfPart(f));
});

async function catalogPart(f) {
  const dm = await f.screen("dm", "Test DM"), cat = dm.hello.catalog;
  assert.doesNotMatch(f.s.output, /left out|was not used|could not|Error|Deprecated/i, f.s.output);
  // the game takes its DM only with its DM key and a player only with its join code
  assert.equal((await f.refused("role=dm&name=Somebody")).code, "DM_KEY");
  assert.equal((await f.refused("role=player&name=Somebody")).code, "JOIN_CODE");
  assert.equal((await f.refused("role=player&name=Somebody&code=WRONG1")).code, "JOIN_CODE");
  assert.equal(cat.title, manifest.title);
  assert.equal(cat.maps.length, 31, "maps 00 to 29 and the Archives navigation map");
  assert.deepEqual(cat.maps.filter(m => m.navigation).map(m => m.name).sort(), ["01 Winter Wonderland Village", "Archives of Eternal Winter"]);
  assert.deepEqual(cat.maps.slice(0, 3).map(m => [m.name, m.cols, !!m.note]), [["00 Sanctum of the First Star", 28, true], ["01 Winter Wonderland Village", null, false], ["02 Entrance Courtyard", 16, true]]);
  assert.ok(cat.maps.every(m => m.navigation || (m.note && m.cols > 0)), "every tactical map has its room note and its grid size");
  for (const name of ["Hollow Spirit", "Corrupted Elf", "Astravex, the Hope Eater"]) assert.ok(cat.monsters.some(m => m.name === name), name);
  for (const name of ["Hollow Spirit", "Eldrivar", "Solstice", ...manifest.creatureForms[0].forms.map(x => "Corrupted Elf - " + x.name)]) assert.ok(cat.tokens.some(k => k.name === name), name + " token");
  for (const name of ["DM Guide", "First-Time DM Guide - Winter Wonderland", "Player Guide", "Opening scene", "Entrance Courtyard", "Corrupted Elf Encounters", "Library Discovery Roll"]) assert.ok(cat.notes.some(n => n.name === name), name);
  assert.ok(cat.books.length >= 1, "the free rules");
  assert.equal(cat.library.title, manifest.library.title);
  assert.deepEqual(cat.library.books.map(b => b.title), manifest.library.books.map(b => b.title));
  assert.equal(cat.library.rules.length, manifest.library.rules.length);
  assert.deepEqual(cat.forms.map(c => [c.creature, c.forms.map(x => x.tag)]), manifest.creatureForms.map(c => [c.creature, c.forms.map(x => x.tag)]));
  assert.ok(cat.forms[0].forms.every(x => x.url && x.powers && x.powers.url && x.powers.heading), "each form has its token and its powers section");
  for (const k of ["campaignClock", "devilsDie", "tricksOrTreats", "essence", "finalProgression"]) assert.equal(cat.features[k], false, k);
  // the game starts in the Sanctum with what the pack brings: Eldrivar shown, the courtyard's spirits hidden, the opening pinned
  const st = dm.hello.state;
  assert.equal(st.map, SANCTUM);
  // (the pack also places creatures on later maps as their setups are made; the opening is checked for its own two maps)
  // On the Sanctum Eldrivar is the one token shown; a token of the finale may wait there hidden (the players' side is below).
  assert.deepEqual(st.tokens.filter(k => (k.map === SANCTUM && !k.hidden) || k.map === COURT).map(k => [k.name, k.map, k.hidden]), [["Eldrivar", SANCTUM, false], ["Hollow Spirit", COURT, true], ["Hollow Spirit", COURT, true]]);
  const waiting = st.tokens.filter(k => k.map === SANCTUM && k.hidden), kept = st.pins[SANCTUM].filter(p => !p.shown);
  assert.ok(waiting.every(k => !k.sheetId), "a token waiting on the Sanctum is nobody's sheet: it takes no arrival square");
  assert.deepEqual(st.pins[SANCTUM].slice(0, 2).map(p => [p.title, p.shown]), [["The Last Christmas Wish", true], ["Five Relics, One Hope", false]]);
  assert.ok(st.pins[SANCTUM].slice(2).every(p => !p.shown), "any other note pinned in the Sanctum is the DM's");
  // a player's catalog: the room the party is in and no other, the Player Guide, and nothing of the DM's
  const player = await f.screen("player", "Player One"), mine = player.hello.catalog;
  assert.deepEqual(mine.maps.map(m => m.name), ["00 Sanctum of the First Star"]);
  assert.deepEqual([mine.monsters, mine.tokens, mine.forms, mine.library, mine.doors], [[], [], undefined, undefined, undefined]);
  assert.deepEqual(mine.notes.map(n => n.name).sort(), ["Found Books Record", "Knowledge Progression Record", "Player Guide"]);
  assert.doesNotMatch(JSON.stringify(player.hello), /Throne|Crown of Eternal Frost|Underground Passage|Morvanna|Forsaken|Hollow Spirit|Corrupted Elf/);
  // The finale is set up on the same map. Of it a player is sent nothing at the start: no token but Eldrivar's and no note but
  // the opening's (a player whose hero is not in the room yet has not even those), and no id, name, picture, title or text of
  // a token or note the DM's side keeps there. (The opening part looks again with the heroes on the dais.)
  const sent = JSON.stringify(player.hello), words = s => JSON.stringify(s).slice(1, -1);
  assert.ok(player.hello.state.tokens.every(k => k.name === "Eldrivar" && k.map === SANCTUM && !k.hidden), "no token but Eldrivar's");
  assert.ok(Object.entries(player.hello.state.pins || {}).every(([map, pins]) => map === SANCTUM && pins.every(p => p.title === "The Last Christmas Wish" && p.shown)), "no note but the opening's");
  assert.ok(kept.length >= 1, "the DM's side keeps at least the mission note back");
  for (const k of waiting) for (const part of [k.id, k.name, k.url]) assert.ok(!sent.includes(words(part)), "a waiting token's " + part + " is not sent to a player");
  for (const p of kept) for (const part of [p.id, p.title, p.note]) assert.ok(!sent.includes(words(part)), "the kept note " + p.title + " is not sent to a player");
  assert.doesNotMatch(sent, /Cursed|Nicholas|Rite of Five Realms|Awakening|Star of Despair|Bell of Sorrow|Lantern of Wrath|Chains of Greed|Heart of Hatred|ashes|purif/i);
}

async function openingPart(f) {
  const { dm, one, two, key } = await f.party();
  const tokenOf = id => dm.state().tokens.find(k => k.sheetId === id);
  const move = (sc, id, col, row, cols) => f.act(sc, { type: "move", id: tokenOf(id).id, x: at(col, cols), y: at(row, cols) });

  // ----- the Sanctum: arrival, the pinned notes, a requested check, the village doors -----
  assert.deepEqual([square(tokenOf(A), 28), square(tokenOf(B), 28)], [[14, 14], [15, 14]], "the heroes arrive on the dais");
  assert.deepEqual(one.state().tokens.map(k => k.name).sort(), ["Eldrivar", "Test Hero A", "Test Hero B"]);
  assert.deepEqual(one.state().pins[SANCTUM].map(p => p.title), ["The Last Christmas Wish"]);
  assert.ok(!one.text().includes("Five Relics, One Hope"), "the mission waits for the DM");
  const mission = dm.state().pins[SANCTUM].find(p => p.title === "Five Relics, One Hope");
  assert.deepEqual(await f.act(one, { type: "pinUpdate", map: SANCTUM, id: mission.id, changes: { shown: true } }), [403, DM_REQUIRED]);
  await f.ok(dm, { type: "pinUpdate", map: SANCTUM, id: mission.id, changes: { shown: true } });
  await until("both players have the mission", () => [one, two].every(p => p.state().pins[SANCTUM].length === 2));
  // vision is off until the DM switches the room's setup on (a pack with "visionAtStart" starts with it on); only the DM can
  if (!manifest.visionAtStart) assert.equal(one.state().sight, undefined);
  assert.equal(await f.config(one, { type: "toggle", url: SANCTUM, enabled: true }), 403);
  assert.equal(await f.config(dm, { type: "toggle", url: SANCTUM, enabled: true }), 200);
  await until("Player One is sent what its hero sees", () => one.state().sight && one.state().sight.map === SANCTUM);
  assert.equal(one.state().sight.ambient, "dim");
  // the heroes stand on the dais with the room's vision on: what waits there hidden for the finale is still not theirs
  await f.sync(dm, one, two);
  const unseen = dm.state().tokens.filter(k => k.map === SANCTUM && k.hidden), unshown = dm.state().pins[SANCTUM].filter(p => !p.shown);
  for (const p of [one, two]) {
    assert.deepEqual(p.state().tokens.filter(k => k.map === SANCTUM && !k.sheetId).map(k => k.name), [], "no token without a sheet is a player's in the Sanctum");
    for (const k of unseen) assert.ok(!p.text().includes(k.id) && !p.text().includes(JSON.stringify(k.url).slice(1, -1)), "a hidden token of the Sanctum is not sent to " + p.name);
    for (const n of unshown) assert.ok(!p.text().includes(n.id), "the kept note " + n.title + " is not sent to " + p.name);
  }
  // Eldrivar's exhaustion: Wisdom (Medicine) DC 10, asked of one hero; only that hero's player can roll it, and the DC stays the DM's
  const ask = { type: "encounterRequest", sheetId: A, map: SANCTUM, label: "Eldrivar's exhaustion", dc: 10, bonus: 1, kind: "check", ability: "wis" };
  assert.deepEqual(await f.act(one, ask), [403, DM_REQUIRED]);
  await f.ok(dm, ask);
  const asked = await until("the request reaches Player One", () => one.state().encounterRolls[0]);
  assert.deepEqual(Object.keys(asked).sort(), ["adv", "expr", "id", "label", "sheetId"]);
  assert.deepEqual(two.state().encounterRolls, []);
  assert.equal((await f.act(two, { type: "encounterRespond", id: asked.id }))[0], 400, "not another player's to roll");
  await f.ok(one, { type: "encounterRespond", id: asked.id });
  const rolled = await until("the check is rolled", () => dm.state().encounterRolls.find(r => r.id === asked.id && r.status === "rolled"));
  assert.equal(rolled.success, rolled.result.total >= 10);
  assert.ok(rolled.result.total >= 2 && rolled.result.total <= 21);
  await f.ok(dm, { type: "autoStory", on: false }); // the story would keep the doors shut until Eldrivar is heard
  // a player moves its own hero, not Eldrivar; the closed village doors stop it until it opens them from beside them
  const eldrivar = dm.token("Eldrivar");
  await f.act(one, { type: "move", id: eldrivar.id, x: 0.1, y: 0.1 });
  const door = one.state().playerDoors.markers[0];
  assert.equal(door.state, "closed");
  const open = id => ({ type: "playerDoor", connection: one.id, map: SANCTUM, handle: door.handle, tokenId: tokenOf(A).id, state: id });
  await f.ok(one, open("open"));                                                    // from the dais: out of reach
  assert.deepEqual(await move(one, A, 14, 27, 28), [200, { message: "A wall is in the way." }]);
  assert.deepEqual(await move(one, A, 14, 25, 28), [204, ""]);
  await f.sync(dm, one);
  assert.deepEqual([dm.token("Eldrivar").x, one.state().playerDoors.markers[0].state, square(tokenOf(A), 28)], [eldrivar.x, "closed", [14, 25]]);
  await f.ok(one, open("open"));
  await until("the village doors are open", () => one.state().playerDoors.markers[0].state === "open");
  // the village stair runs down from the doors (Phase 16G): a hero on it is told the ground under it, if the setup gives one
  const sanctumAreas = (JSON.parse(fs.readFileSync(path.join(pack, "content", "map-configs", "00-sanctum-of-the-first-star.json"), "utf8")).terrain || []).filter(Elevation.shaped);
  const stairFt = Math.round(Elevation.groundAt(sanctumAreas, { x: at(14, 28), y: at(27, 28) }));
  assert.deepEqual(await move(one, A, 14, 27, 28), stairFt ? [200, { message: "You moved 10 feet; " + (stairFt < 0 ? "you are " + -stairFt + " ft below the main floor." : "the ground here is " + stairFt + " ft.") }] : [204, ""]);

  // ----- the village overview: no grid, destinations shown by the DM, the DM's road note never sent, dice in the open and in secret -----
  assert.deepEqual(await f.act(one, { type: "map", url: VILLAGE }), [403, DM_REQUIRED]);
  await f.ok(dm, { type: "map", url: VILLAGE });
  await until("both heroes are in the village", () => dm.state().sheets.filter(s => !s.role).every(s => s.room === VILLAGE));
  await f.sync(dm, one, two);
  assert.deepEqual(one.catalog().maps.map(m => [m.name, m.grid]), [["00 Sanctum of the First Star", undefined], ["01 Winter Wonderland Village", false]], "a visited map is named to the players; the overview has no grid");
  assert.deepEqual(one.state().pins[VILLAGE].map(p => p.title), ["A Wonderland Forgotten"]);
  const DESTINATIONS = ["Sanctum of the First Star", "Archives of Eternal Winter", "Hall of Silent Bells", "House of the Hearth", "Grand Workshop", "Starlit Reindeer Barn"]; // (the village pins other notes too)
  const places = dm.state().pins[VILLAGE].filter(p => !p.shown && DESTINATIONS.includes(p.title));
  assert.equal(places.length, 6, "the Sanctum and the five districts");
  for (const p of places) await f.ok(dm, { type: "pinUpdate", map: VILLAGE, id: p.id, changes: { shown: true } });
  await until("the destinations are shown", () => one.state().pins[VILLAGE].length === 7);
  await f.ok(dm, { type: "roll", expr: "1d20", label: "Road to the Archives", secret: true });
  await f.ok(two, { type: "roll", expr: "1d20+2", label: "Test Hero B: Investigation" });
  await f.sync(dm, one, two);
  assert.ok(dm.chat().some(e => e.label === "Road to the Archives" && e.secret));
  assert.ok(one.chat().some(e => e.label === "Test Hero B: Investigation" && e.who === "Player Two"), "a player's roll is everybody's to see");
  for (const p of [one, two]) assert.ok(!p.text().includes("Road to the Archives") && !p.text().includes("The road to the Archives"), "the road dice and the road note are the DM's");

  // ----- a split party: one hero goes ahead to the courtyard -----
  assert.equal(await f.status(COURT), 404, "the courtyard's picture is not a player's before a hero is there");
  assert.equal(await f.config(dm, { type: "toggle", url: COURT, enabled: true }), 200);
  await f.ok(dm, { type: "room", id: A, url: COURT });
  await until("Player One sees the courtyard", () => one.state().sight && one.state().sight.map === COURT);
  await f.sync(dm, one, two);
  assert.equal(await f.status(COURT), 200);
  assert.deepEqual(square(tokenOf(A), 16), [8, 15], "arrival at the village gate");
  assert.deepEqual(one.state().pins[COURT].map(p => p.title), ["The Forgotten Knowledge"]);
  assert.equal(one.state().pins[VILLAGE], undefined, "the room it left is not on its map");
  assert.deepEqual([two.state().sight, Object.keys(two.state().pins), two.state().tokens.map(k => k.name)], [undefined, [VILLAGE], ["Test Hero B"]], "the hero left behind keeps the village and sees nobody in the courtyard");
  const see = one.state().sight.see;
  assert.equal(one.state().sight.ambient, "dim");
  assert.ok(inside(see, at(8, 16), at(12, 16)), "the walkway is seen");
  assert.ok(!inside(see, 0.2, 0.02), "behind the north wall stays dark");
  assert.equal(one.state().playerLights.markers.length, 4, "the four lanterns");
  await f.ok(dm, { type: "room", id: B, url: COURT });
  await until("Player Two is in the courtyard too", () => two.state().sight && two.state().sight.map === COURT);
  assert.deepEqual(square(tokenOf(B), 16), [9, 15]);

  // ----- the courtyard: terrain, a memorial, the Library doors, a lantern -----
  assert.deepEqual(await move(one, A, 8, 12, 16), [204, ""]);
  assert.match((await move(one, A, 8, 8, 16))[1].message, /difficult terrain/, "the frozen fountain basin");
  assert.match((await move(one, A, 5, 4, 16))[1].message, /difficult terrain/, "the western snow bed");
  assert.deepEqual(await move(one, A, 4, 4, 16), [200, { message: "A wall is in the way." }], "a memorial stops a hero");
  assert.deepEqual(await move(one, A, 8, 1, 16), [200, { message: "A wall is in the way." }], "the closed Library doors");
  assert.deepEqual(await move(one, A, 8, 2, 16), [204, ""]);
  await f.sync(dm, one);
  const doors = () => one.state().playerDoors.markers, north = doors().find(d => d.y < 0.5);
  assert.deepEqual(doors().map(d => d.state).sort(), ["closed", "open"], "the Library doors closed, the village gate open");
  const library = state => ({ type: "playerDoor", connection: one.id, map: COURT, handle: north.handle, tokenId: tokenOf(A).id, state });
  await f.ok(one, library("open"));
  await until("the Library doors open with no key", () => doors().every(d => d.state === "open"));
  await f.ok(one, library("closed"));
  await until("and close again", () => doors().some(d => d.state === "closed"));
  assert.deepEqual(await move(one, A, 7, 2, 16), [204, ""]);
  await f.sync(dm, one);
  const lamp = one.state().playerLights.markers.find(l => l.tokenId), lantern = lit => ({ type: "playerLight", connection: one.id, map: COURT, handle: lamp.handle, tokenId: tokenOf(A).id, lit });
  assert.ok(lamp, "a lantern is within reach");
  await f.ok(one, lantern(false));
  await until("the lantern is out", () => one.state().playerLights.markers.filter(l => !l.lit).length === 1);
  await f.ok(one, lantern(true));
  await until("and lit again", () => one.state().playerLights.markers.every(l => l.lit));

  // ----- The Wandering Guide: hidden until the DM shows it, then initiative, attacks, damage, a save and the end of the fight -----
  const spirits = dm.state().tokens.filter(k => k.name === "Hollow Spirit" && k.map === COURT);
  assert.deepEqual(spirits.map(k => [square(k, 16), k.hp, k.hpMax]), [[[6, 8], 12, 12], [[12, 6], 12, 12]]);
  for (const p of [one, two]) assert.ok(!p.text().includes("Hollow Spirit"), "nothing of a hidden spirit is sent to " + p.name);
  assert.equal(await f.status(SPIRIT_TOKEN), 404, "nor its picture");
  await f.act(one, { type: "update", id: spirits[0].id, hidden: false });
  await f.sync(dm, one);
  assert.equal(dm.state().tokens.find(k => k.id === spirits[0].id).hidden, true, "a player cannot show it");
  await f.ok(dm, { type: "update", id: spirits[0].id, hidden: false });
  await f.ok(dm, { type: "remove", id: spirits[1].id }); // three or four heroes: one spirit
  await until("the players see the spirit", () => [one, two].every(p => p.token("Hollow Spirit")));
  assert.deepEqual(Object.keys(one.token("Hollow Spirit")).filter(k => ["hp", "hpMax", "ac", "form"].includes(k)), [], "not its hit points or Armor Class");
  assert.equal(await f.status(SPIRIT_TOKEN), 200);
  assert.deepEqual(await f.act(one, { type: "initAsk", map: COURT }), [403, DM_REQUIRED]);
  await f.ok(dm, { type: "initAsk", map: COURT });
  await until("the heroes are asked to roll", () => (dm.state().init[COURT] || {}).waiting);
  assert.deepEqual(await f.act(one, { type: "initMine", sheetId: B, connection: one.id }), [200, { message: "Choose that hero before rolling initiative." }]);
  await f.ok(one, { type: "initMine", sheetId: A, connection: one.id });
  await f.ok(dm, { type: "initFill", map: COURT });
  const fight = () => dm.state().init[COURT];
  await until("everybody has a place", () => fight() && !fight().waiting && fight().order.every(o => Number.isFinite(o.value)));
  assert.deepEqual(fight().order.map(o => o.name).sort(), ["Hollow Spirit", "Test Hero A", "Test Hero B"]);
  assert.deepEqual(fight().order.map(o => o.value), [...fight().order.map(o => o.value)].sort((x, y) => y - x));
  await f.ok(one, { type: "roll", expr: "1d20+5", label: "Test Hero A: Longsword to hit" });
  await f.ok(one, { type: "roll", expr: "1d8+3", label: "Test Hero A: Longsword damage" });
  assert.deepEqual(await f.act(one, { type: "encounterHP", map: COURT, tokenId: spirits[0].id, mode: "damage", amount: 7 }), [403, DM_REQUIRED]);
  await f.ok(dm, { type: "encounterHP", map: COURT, tokenId: spirits[0].id, mode: "damage", amount: 7 });
  // the spirit's Spectral Touch (+4, 1d6 + 1): with the pack's creature profiles (content/monster-profiles) the attack button rolls it;
  // a pack without them answers that the profile is unavailable, and the DM rolls it in secret with the dice either way
  const profiled = fs.existsSync(path.join(pack, "content", "monster-profiles", "Hollow Spirit.json"));
  assert.deepEqual(await f.act(dm, { type: "monsterCombatRoll", map: COURT, tokenId: spirits[0].id, sheetId: A }), profiled ? [204, ""] : [400, "Monster profile unavailable"]);
  await f.ok(dm, { type: "roll", expr: "1d20+4", label: "Hollow Spirit: Spectral Touch to hit", secret: true });
  await f.ok(dm, { type: "roll", expr: "1d6+1", label: "Hollow Spirit: Spectral Touch damage", secret: true });
  await f.ok(dm, { type: "encounterHP", map: COURT, sheetId: A, mode: "damage", amount: 4 });
  // Lantern of Lost Courage: a DC 12 Wisdom save, and frightened on a failure
  await f.ok(dm, { type: "encounterRequest", sheetId: B, map: COURT, label: "Lantern of Lost Courage", dc: 12, bonus: 1, kind: "save", ability: "wis" });
  const save = await until("the save reaches Player Two", () => two.state().encounterRolls[0]);
  await f.ok(two, { type: "encounterRespond", id: save.id });
  await f.ok(dm, { type: "update", id: tokenOf(B).id, conds: ["frightened"] });
  assert.deepEqual(await f.act(one, { type: "initNext", map: COURT }), [403, DM_REQUIRED]);
  const turn = fight().turn;
  await f.ok(dm, { type: "initNext", map: COURT });
  await f.ok(dm, { type: "encounterHP", map: COURT, tokenId: spirits[0].id, mode: "damage", amount: 5 });
  await f.sync(dm, one, two);
  assert.equal(fight().turn, (turn + 1) % 3);
  assert.deepEqual([dm.token("Hollow Spirit").hp, dm.state().sheets.find(s => s.id === A).hp, tokenOf(B).conds], [0, 8, ["frightened"]]);
  assert.equal(one.token("Hollow Spirit").down, true, "the players see it fall");
  assert.ok(dm.state().encounterRolls.find(r => r.id === save.id).status === "rolled");
  assert.ok(one.chat().some(e => e.label === "Test Hero A: Longsword to hit") && two.chat().some(e => String(e.label).startsWith("Test Hero A: Longsword damage"))); // a natural 20 adds the critical hit to the label
  assert.ok(!one.text().includes("Spectral Touch"), "the DM's secret rolls stay with the DM");
  assert.deepEqual(await f.act(one, { type: "initEnd", map: COURT }), [403, DM_REQUIRED]);
  await f.ok(dm, { type: "initEnd", map: COURT });
  await until("the fight is over", () => !dm.state().init[COURT] && !one.state().init[COURT]);

  // ----- the Library's book picker: the roll's book is shown, then its text shared; a restricted book is only located -----
  const books = dm.hello.catalog.library.books, found = books.find(b => b.discovery === 12), restricted = books.find(b => b.discovery === 1);
  assert.deepEqual([await f.status(found.cover), await f.status(found.cover, key), await f.status(found.manuscript), await f.status(found.manuscript, key)], [404, 200, 404, 200]);
  assert.deepEqual(await f.act(one, { type: "libraryBook", op: "show", book: found.id }), [403, DM_REQUIRED]);
  await f.ok(dm, { type: "libraryBook", op: "show", book: found.id });
  await until("the book is on the players' shelf", () => one.state().libraryShelf);
  assert.deepEqual(one.state().libraryShelf, { title: manifest.library.title, books: [{ title: found.title, cover: found.cover, located: false }] });
  assert.deepEqual([await f.status(found.cover), await f.status(found.manuscript)], [200, 404], "the cover and title only");
  await f.ok(dm, { type: "libraryBook", op: "share", book: found.id });
  await until("its text is shared", () => one.state().libraryShelf.books[0].text === found.manuscript);
  assert.deepEqual([await f.status(found.manuscript), await f.status(found.reference), await f.status(found.reward)], [200, 404, 404], "never the DM reference or the reward");
  await f.ok(dm, { type: "libraryBook", op: "locate", book: restricted.id });
  assert.match((await f.ok(dm, { type: "libraryBook", op: "share", book: restricted.id })).message, /only located/);
  assert.match((await f.ok(dm, { type: "libraryBook", op: "show", book: found.id })).message, /already on the players' shelf/);
  await f.sync(dm, one);
  assert.deepEqual(one.state().libraryShelf.books.map(b => [b.title, b.located, "text" in b]), [[found.title, false, true], [restricted.title, true, false]]);
  assert.equal(await f.status(restricted.manuscript), 404);

  // ----- the stopping point: the game is saved, and after a restart the DM resumes the same state -----
  const before = dm.state();
  await new Promise(r => setTimeout(r, 2200)); // the game is written within two seconds of a change
  await f.s.stop(); await f.s.start();
  const again = await f.screen("dm", "Test DM"), after = again.state();
  for (const k of ["map", "tokens", "pins", "init", "library", "visionOn", "encounterRolls"]) assert.deepEqual(after[k], before[k], k + " is as it was left");
  assert.deepEqual(after.sheets.filter(s => !s.role), before.sheets.filter(s => !s.role), "the heroes: rooms, hit points and all");
  const [, court] = await f.setup(again, COURT);
  assert.deepEqual([court.enabled, court.configuration.vision.doors.map(d => d.state).sort()], [true, ["closed", "open"]]);
  const back = await f.screen("player", "Player One", A);
  assert.deepEqual([back.state().sight.map, back.state().libraryShelf.books.length, back.token("Test Hero A").map], [COURT, 2, COURT]);
}

async function elfPart(f) {
  const { dm, one, key } = await f.party();
  const forms = dm.hello.catalog.forms[0].forms, spirit = forms.find(x => x.tag === "spirit"), air = forms.find(x => x.tag === "air");
  const byTag = Object.fromEntries(manifest.creatureForms[0].forms.map(x => [x.tag, x]));
  assert.deepEqual([spirit.url, air.url], [C(byTag.spirit.token), C(byTag.air.token)]);
  assert.deepEqual(spirit.powers, { url: C(byTag.spirit.powers.split("#")[0]), heading: byTag.spirit.powers.split("#")[1] });
  assert.deepEqual(air.powers, { url: C(byTag.air.powers.split("#")[0]), heading: byTag.air.powers.split("#")[1] });
  const powers = fs.readFileSync(path.join(pack, ...byTag.air.powers.split("#")[0].split("/")), "utf8");
  for (const x of manifest.creatureForms[0].forms) assert.ok(powers.includes("## " + x.powers.split("#")[1]), "the powers note has the section " + x.powers.split("#")[1]);
  // the road's regions are the pack's and the DM's: the first district to column 20, the second from column 21
  const [status, road] = await f.setup(dm, ROAD);
  assert.equal(status, 200);
  // the road lies as it does in the village, so its boundary is a line across it, drawn as areas of whole squares per side
  const regions = road.configuration.regions;
  assert.deepEqual([...new Set(regions.map(r => r.tag))], ["spirit", "air"]);
  // squares of the road itself (the ground that is not deep snow): columns 20 and 21 stand for the two that meet at the boundary
  const open = [];
  for (let c = 1; c <= 36; c++) for (let r = 1; r <= 24; r++) {
    const p = { x: at(c, 36), y: at(r, 24) };
    if (!road.configuration.terrain.some(area => Terrain.contains(area.points, p))) open.push({ c, r, p, tag: MapRegions.tagAt(regions, p) });
  }
  const gap = (m, n) => Math.hypot(m.c - n.c, m.r - n.r);
  const [last, first] = open.filter(k => k.tag === "spirit").flatMap(m => open.filter(n => n.tag === "air" && Math.abs(m.c - n.c) + Math.abs(m.r - n.r) === 1).map(n => [m, n]))
    .sort((m, n) => gap(m[0], { c: 18, r: 12 }) - gap(n[0], { c: 18, r: 12 }))[0];
  const side = (from, tag) => open.filter(k => k.tag === tag).sort((m, n) => gap(m, from) - gap(n, from));
  const onRoad = col => (col <= 20 ? side(last, "spirit")[20 - col] : side(first, "air")[col - 21]).p;
  assert.equal((await f.setup(one, ROAD))[0], 403);
  await f.ok(dm, { type: "map", url: ROAD });
  await f.ok(dm, { type: "add", map: ROAD, url: spirit.url, name: "Corrupted Elf - Spirit Form", kind: "monster", ...onRoad(10), hpMax: 11, hidden: true });
  await f.sync(dm, one);
  // the elf just put down: the last of the road's elves (the pack may place its own there)
  const id = dm.state().tokens.filter(k => k.map === ROAD && /^Corrupted Elf/.test(k.name)).pop().id, elf = () => dm.state().tokens.find(k => k.id === id);
  const walk = async (sc, col) => { await f.act(sc, { type: "move", id, ...onRoad(col) }); await f.sync(dm, one); return elf(); };
  // hidden: it changes for the DM, and the players hear and are sent nothing
  assert.deepEqual([(await walk(dm, 30)).name, elf().url], ["Corrupted Elf - Air Form", air.url]);
  assert.deepEqual([(await walk(dm, 10)).name, elf().url], ["Corrupted Elf - Spirit Form", spirit.url]);
  assert.ok(!one.text().includes("Corrupted Elf"));
  assert.deepEqual([await f.status(spirit.url), await f.status(air.url), await f.status(spirit.powers.url), await f.status(spirit.powers.url, key)], [404, 404, 404, 200]);
  // shown, hurt and poisoned; column 20 is still the first district's side
  await f.ok(dm, { type: "update", id, hidden: false });
  await f.ok(dm, { type: "update", id, hp: 6, conds: ["poisoned"] });
  assert.equal((await walk(dm, 20)).name, "Corrupted Elf - Spirit Form");
  assert.deepEqual([await f.status(spirit.url), await f.status(air.url)], [200, 404], "only the form the players have seen");
  // across the boundary: the same token in its Air Form, with everything else kept
  const crossed = await walk(dm, 21);
  assert.deepEqual([crossed.id, crossed.name, crossed.url, crossed.form, crossed.hp, crossed.hpMax, crossed.conds], [id, "Corrupted Elf - Air Form", air.url, { creature: "Corrupted Elf", tag: "air", auto: true }, 6, 11, ["poisoned"]]);
  const line = dm.chat().filter(e => e.secret).at(-1);
  assert.match(line.text, /changes form entering Hall of Silent Bells side of the boundary: Spirit Form to Air Form, now Corrupted Elf - Air Form\. HP 6\/11 kept\./);
  const seen = one.token("Corrupted Elf - Air Form");
  assert.deepEqual([seen.url, seen.conds, Object.keys(seen).filter(k => ["hp", "hpMax", "ac", "form"].includes(k))], [air.url, ["poisoned"], []]);
  assert.ok(one.chat().some(e => e.text === "Corrupted Elf changes into its Air Form."));
  assert.ok(!/side of the boundary|changes form|"regions"/.test(one.text()), "never the DM's line, a region's name or the regions");
  assert.equal(await f.status(air.url), 200);
  // back across: it reverts
  const back = await walk(dm, 20);
  assert.deepEqual([back.id, back.name, back.url, back.form.tag, back.hp, back.conds], [id, "Corrupted Elf - Spirit Form", spirit.url, "spirit", 6, ["poisoned"]]);
  assert.ok(one.chat().some(e => e.text === "Corrupted Elf changes into its Spirit Form."));
  // a player can neither set a form nor walk the elf across
  assert.deepEqual(await f.act(one, { type: "creatureForm", id, form: "air" }), [403, DM_REQUIRED]);
  assert.equal((await walk(one, 30)).name, "Corrupted Elf - Spirit Form");
  // the crossroads of the Central Convergence is one element: an elf put down there takes the Convergence Form and its first influence
  await f.ok(dm, { type: "add", map: CONVERGENCE, url: spirit.url, name: "Corrupted Elf - Spirit Form", kind: "monster", x: 0.5, y: 0.5, hpMax: 11, hidden: true });
  await f.sync(dm, one);
  assert.ok(dm.state().tokens.some(k => k.map === CONVERGENCE && k.name === "Corrupted Elf - Convergence Form" && k.form.tag === "convergence"));
  assert.match(dm.chat().filter(e => e.secret).at(-1).text, /First influence: d6 [1-6] \(/);
  assert.ok(!one.text().includes("Convergence") && !one.text().includes("First influence"));
}

async function refusalsPart(f) {
  const { dm, one, key } = await f.party();
  const dmOnly = ["DM Secrets/DM Guide.md", "DM Secrets/First-Time DM Guide - Winter Wonderland.md", "DM Secrets/Hidden Truths.md", "Lairs/02 Entrance Courtyard.md", "Lairs/18 Throne of the First Winter.md",
    "Locations/Library/Entrance Courtyard.md", "Storyline/Opening scene.md", "Storyline/Chapter I - The Last Christmas Wish.md", "Monsters/Hollow Spirit.md", "Monsters/Corrupted Elf at the Table.md",
    "Monsters/Signature Powers/Corrupted Elf - Powers.md", "Planning/Development Tracker.md", "campaign.json", "content/game-start.json", "content/room-checks.json", "content/room-scenes.json", "content/area-events.json",
    "Lairs/images/02 Entrance Courtyard map.webp", "Lairs/images/03 Grand Reception map.webp", "Lairs/images/15 Underground Passage map.webp", "Lairs/images/16 Crown of Eternal Frost - Entrance map.webp",
    "Lairs/images/18 Throne of the First Winter map.webp", "Lairs/images/29 Central Convergence map.webp", "Lairs/images/Archives of Eternal Winter map.webp",
    "Monsters/images/Hollow Spirit token.webp", "Monsters/images/Astravex, the Hope Eater token.webp", "Monsters/images/Corrupted Elf - Fire Form token.webp", "NPCs/images/Morvanna token.webp", "NPCs/images/Cursed Santa token.webp",
    "Artwork/Tokens/Spirit/Hollow Spirit - Token - 512.webp", "Artwork/Tokens/Characters/Morvanna - Token - 512.webp", "Artwork/Cursed Santa.png", "Artwork/Scenes/The Awakening.png",
    "Artwork/Manuscript covers/The Inversion of Virtue.png", "Library/Restricted/The Inversion of Virtue.md", "Feats/Keeper of History.md"];
  for (const rel of dmOnly) {
    assert.ok(fs.existsSync(path.join(pack, ...rel.split("/"))), rel + " is in the pack");
    assert.deepEqual([await f.status(C(rel)), await f.status(C(rel), key)], [404, 200], rel);
  }
  assert.equal(await f.status(C("content/map-configs/02-entrance-courtyard.json")), 403);
  for (const rel of ["Player Guide/Player Guide.md", "Player Guide/Found Books Record.md", "Player Guide/Knowledge Progression Record.md", "Lairs/images/00 Sanctum of the First Star map.webp",
    "Artwork/Tokens/Characters/Eldrivar - Token - 512.webp"]) assert.equal(await f.status(C(rel)), 200, rel);
  // the DM's routes, asked from a player's connection
  const from = async (p, method = "GET") => (await fetch(f.s.base + p, { method, headers: { "x-connection": one.id } })).status;
  for (const p of ["/api/v1/game/state", "/api/map-configuration?map=" + encodeURIComponent(COURT), "/api/map-setups/export", "/api/v1/game/backups", "/api/hero-preview?map=" + encodeURIComponent(COURT) + "&hero=" + A])
    assert.equal(await from(p), 403, p);
  // the DM's actions, sent from a player's screen
  const spirit = dm.state().tokens.find(k => k.name === "Hollow Spirit");
  for (const a of [{ type: "map", url: COURT }, { type: "room", id: A, url: COURT }, { type: "remove", id: spirit.id }, { type: "pinAdd", map: SANCTUM, x: 0.5, y: 0.5, title: "A note", note: "", shown: true },
    { type: "initRoll", map: SANCTUM }, { type: "libraryBook", op: "show", book: "the inversion of virtue" }, { type: "revealAreaAdd", map: SANCTUM, patch: { x: 0, y: 0, w: 1, h: 1, show: true } },
    { type: "creatureForm", id: spirit.id, form: "air" }, { type: "campaignReset" }, { type: "sheetDelete", id: "eldrivar-first-keeper" }])
    assert.deepEqual(await f.act(one, a), [403, DM_REQUIRED], a.type);
  // a token a player puts down with a picture the players may not load is a lettered token, and reveals nothing
  for (const rel of ["NPCs/images/Morvanna token.webp", "Artwork/Cursed Santa.png", "Monsters/images/Astravex, the Hope Eater token.webp", "Lairs/images/18 Throne of the First Winter map.webp"]) {
    await f.ok(one, { type: "add", map: SANCTUM, url: C(rel), name: "Peek", kind: "player", x: 0.9, y: 0.9 });
    await f.ok(one, { type: "sheetPatch", id: A, patch: { token: C(rel) } });
  }
  await f.sync(dm, one);
  assert.deepEqual(dm.state().tokens.filter(k => k.name === "Peek").map(k => k.url), Array(4).fill("/letter/P-" + dm.state().tokens.find(k => k.name === "Peek").url.match(/\d+/)[0] + ".svg"));
  assert.equal(dm.state().sheets.find(s => s.id === A).token, "");
  for (const rel of ["NPCs/images/Morvanna token.webp", "Artwork/Cursed Santa.png", "Monsters/images/Astravex, the Hope Eater token.webp"]) assert.equal(await f.status(C(rel)), 404, rel);
  assert.equal(await f.status(THRONE), 404);
  // nothing above changed the game
  const st = dm.state();
  assert.deepEqual([st.map, st.tokens.filter(k => k.name === "Hollow Spirit" && k.map === COURT).length, st.pins[SANCTUM].filter(p => ["The Last Christmas Wish", "Five Relics, One Hope"].includes(p.title)).length, st.sheets.some(s => s.id === "eldrivar-first-keeper"), st.init], [SANCTUM, 2, 2, true, {}]);
  assert.doesNotMatch(one.text(), /Throne|Crown of Eternal Frost|Underground Passage|Morvanna|Forsaken|Hollow Spirit|Corrupted Elf|Five Relics/);
  for (const k of st.tokens.filter(k => k.name === "Peek")) await f.ok(dm, { type: "remove", id: k.id });
  await f.sync(dm, one);
}
