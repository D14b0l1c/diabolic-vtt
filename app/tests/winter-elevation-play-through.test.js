// Run from repository root: node --test app/tests/winter-elevation-play-through.test.js
// Phase 16G for the Winter Wonderland pack: the battle maps that have raised and sunken ground (the Sanctum of the First Star's
// observation balcony, its stairs and the village stair, the treasury and confluence platforms, the passage and palace stairs,
// the throne dais), read from the pack itself.
// - every map setup still validates and stays inside the room's sight budget, the heights included;
// - the ground at each feature, walking up every stair and ramp without a climb or a fall, a drop off the balcony being a fall;
// - sight: from the balcony a creature sees over its edge, and the edge hides what stands under it and far back on it;
// - a new game: no token the starting data places stands on a slope or straddles a sheer edge, so nothing falls or climbs at
//   load; the DM is sent the ground under each creature, a player is sent no height of any area, and the ground under their
//   own hero only; a player's hero walks up the balcony stair and is told the ground, not a climb.
// Maps with creature-form regions (the elves' roads) have no heights. One server of its own for the play part.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { server, fetchTimed: fetch, START_GAME_MS } = require("./server-test-kit.js");
const { diceEnv } = require("./seeded-dice.js");
const MapConfiguration = require("../engine/map-configuration.js");
const VisionCheck = require("../engine/vision-check.js");
const VisionRuntime = require("../engine/vision-runtime.js");
const Elevation = require("../engine/elevation.js");
const Terrain = require("../engine/terrain.js");

const pack = path.join(__dirname, "..", "..", "campaigns", "winter-wonderland");
const setupsDir = path.join(pack, "content", "map-configs");
const read = rel => JSON.parse(fs.readFileSync(path.join(pack, ...rel.split("/")), "utf8"));
const skip = !fs.existsSync(setupsDir) && "the pack has no map setups";
const start = skip ? { tokens: [] } : read("content/game-start.json");
const nameOf = url => decodeURI(url).replace(/^.*\/|\s+map\.\w+$/g, "");
const setups = skip ? [] : fs.readdirSync(setupsDir).filter(n => n.endsWith(".json")).sort().map(file => {
  const raw = read("content/map-configs/" + file), name = nameOf(raw.map);
  const note = fs.readFileSync(path.join(pack, "Lairs", name + ".md"), "utf8");
  const m = note.match(/(\d+) × (\d+) for (\d+) × (\d+) squares/);
  return { file, raw, name, url: raw.map, picture: m && { width: +m[1], height: +m[2] }, cols: m && +m[3], rows: m && +m[4] };
});
const shapedOf = s => (s.raw.terrain || []).filter(Elevation.shaped);
const elevated = setups.filter(s => shapedOf(s).length);
const byName = n => setups.find(s => s.name === n);
// a square's middle (columns and rows counted from 1, as the room notes write them) as picture fractions
const sq = (s, col, row) => ({ x: (col - .5) / s.cols, y: (row - .5) / s.rows });
// a point on the grid lines (counted from 0), for the edges of a square
const at = (s, x, y) => ({ x: x / s.cols, y: y / s.rows });

// What the maps were given (owner-approved heights): the ground in the middle of squares, in feet. Slopes give fractions.
const GROUND = {
  "00 Sanctum of the First Star": [[[14, 3], 10], [[12, 2], 10], [[17, 4], 10], [[11, 3], 10], [[18, 3], 10], [[11, 4], 5], [[18, 4], 5],
    [[11, 5], 0], [[14, 11], 0], [[14, 15], 0], [[14, 25], 0], [[14, 26], -10 / 6], [[14, 28], -10 * 5 / 6]],
  "13 Grand Workshop": [[[12, 12], 1], [[11, 11], 1], [[14, 14], 1], [[12, 9], 0], [[9, 12], 0], [[16, 12], 0]],
  "14 Starlit Reindeer Barn": [[[23, 12], 1], [[22, 11], 1], [[25, 14], 1], [[23, 9], 0], [[20, 12], 0], [[27, 12], 0]],
  "15 Underground Passage": [[[1, 5], 10 * 7 / 8], [[4, 6], 10 / 8], [[5, 5], 0], [[30, 15], 0]],
  "16 Crown of Eternal Frost - Entrance": [[[15, 25], 0], [[15, 26], -1], [[16, 30], -9], [[15, 10], 0]],
  "18 Throne of the First Winter": [[[14, 4], 2], [[13, 2], 2], [[11, 3], 2], [[17, 3], 2], [[14, 5], 1], [[14, 7], 0], [[8, 3], 0], [[19, 3], 0]],
};
// Walks on the ground, [from square, to square, the ground at the end]: stairs and ramps, never a climb or a drop.
const WALKS = {
  "00 Sanctum of the First Star": [[[11, 6], [11, 3], 10], [[18, 6], [18, 3], 10], [[11, 3], [14, 3], 10], [[18, 3], [15, 2], 10], [[14, 24], [14, 28], -10 * 5 / 6], [[15, 28], [15, 24], 0]],
  "13 Grand Workshop": [[[12, 8], [12, 12], 1], [[12, 17], [12, 13], 1], [[8, 12], [11, 12], 1], [[17, 13], [14, 13], 1], [[8, 8], [12, 12], 1], [[17, 17], [13, 13], 1]],
  "14 Starlit Reindeer Barn": [[[23, 8], [23, 12], 1], [[24, 17], [24, 13], 1], [[19, 12], [22, 12], 1], [[28, 13], [25, 13], 1], [[19, 9], [23, 12], 1]],
  "15 Underground Passage": [[[6, 5], [1, 5], 10 * 7 / 8], [[1, 6], [7, 6], 0]],
  "16 Crown of Eternal Frost - Entrance": [[[15, 24], [15, 30], -9], [[16, 30], [16, 22], 0]],
  "18 Throne of the First Winter": [[[14, 8], [14, 4], 2], [[7, 3], [12, 3], 2], [[20, 3], [15, 3], 2], [[7, 7], [12, 3], 2], [[14, 4], [14, 9], 0]],
};
// Seeded creatures: the ground under each (whole feet, as the DM is sent it).
const SEEDED = { "Gildrath, the Hoarder": 1, "Crysalith, the Heartless": 1, "The Mother of Winter": 2 };

test("Winter Wonderland elevation: every map setup validates and stays inside its sight budget", { skip }, () => {
  assert.ok(setups.length >= 29, "the pack's battle map setups");
  assert.deepEqual(elevated.map(s => s.name), Object.keys(GROUND), "the maps that have raised or sunken ground");
  for (const s of setups) {
    assert.ok(s.picture && s.cols && s.rows, s.name + ": the room note gives the picture and the squares");
    const cfg = MapConfiguration.validateEnvelope(s.raw, s.url);
    MapConfiguration.validatePlay(cfg);
    const grid = { width: s.picture.width, height: s.picture.height, squaresAcross: s.cols };
    const r = VisionCheck.check({ config: cfg.vision, grid, picture: s.picture, terrain: cfg.terrain || [] });
    for (const f of r.findings.filter(f => f.level === "problem")) assert.ok(!["budget", "crossings", "configuration"].includes(f.code), s.name + ": " + f.text);
    assert.ok(r.budget.rayTests <= 4500000 && r.budget.remainingLights > 0, s.name + ": inside the sight budget");
    // heights are whole feet, only on terrain areas; the maps keep no wall or light heights they did not have
    for (const a of shapedOf(s)) {
      assert.ok(typeof a.label === "string" && a.label && !/\b[A-Z]{1,3}-?\d{1,3}\b/.test(a.label), s.name + ": a plain label");
      if (a.slope) assert.ok(Number.isInteger(a.slope.fromFt) && Number.isInteger(a.slope.toFt));
      else assert.ok(Number.isInteger(a.elevation));
      assert.ok(!a.difficultTerrain && !a.obscured && !a.hazard, s.name + ": " + a.label + " only shapes the ground");
    }
    if (s.raw.regions && s.raw.regions.length) assert.equal(shapedOf(s).length, 0, s.name + ": a map with creature-form regions has no heights");
  }
});

test("Winter Wonderland elevation: the ground at each feature, and every stair and ramp is walked", { skip }, () => {
  for (const s of elevated) {
    const areas = shapedOf(s);
    for (const [[c, r], ft] of GROUND[s.name]) assert.ok(Math.abs(Elevation.groundAt(areas, sq(s, c, r)) - ft) < 1e-3, s.name + ": the ground at column " + c + ", row " + r + " is " + ft + " ft");
    for (const [[c1, r1], [c2, r2], ft] of WALKS[s.name]) {
      const w = Elevation.walk({ areas, from: sq(s, c1, r1), to: sq(s, c2, r2) });
      const where = s.name + ": " + [c1, r1] + " to " + [c2, r2];
      assert.deepEqual([w.climbFeet, w.drops], [0, []], where + " is walked, with no climb and no drop");
      assert.ok(Math.abs(w.toFt - ft) < 1e-3, where + " ends on " + ft + " ft (" + w.toFt + ")");
    }
  }
  // off the balcony over its rail: a 10 ft drop, a fall of 1d6; climbing back up its front is a climb, at its cost
  const sanctum = byName("00 Sanctum of the First Star"), areas = shapedOf(sanctum);
  const off = Elevation.walk({ areas, from: sq(sanctum, 14, 4), to: sq(sanctum, 14, 6) });
  assert.deepEqual([off.drops, Elevation.fallDice(off.drops)], [[10], 1]);
  const up = Elevation.walk({ areas, from: sq(sanctum, 14, 6), to: sq(sanctum, 14, 4) });
  assert.deepEqual([up.climbFeet, Elevation.climbCost(up.climbFeet)], [10, 20]);
  // the throne dais and the platforms have no sheer side to step off: leaving them is walked too
  for (const [name, from, to] of [["18 Throne of the First Winter", [14, 4], [8, 6]], ["13 Grand Workshop", [12, 12], [9, 9]], ["14 Starlit Reindeer Barn", [23, 12], [27, 16]]]) {
    const s = byName(name), w = Elevation.walk({ areas: shapedOf(s), from: sq(s, ...from), to: sq(s, ...to) });
    assert.deepEqual([w.climbFeet, w.drops], [0, []], name + ": stepping down off it");
  }
});

test("Winter Wonderland elevation: from the Sanctum balcony a creature sees over its edge; the edge hides what is under it", { skip }, () => {
  const s = byName("00 Sanctum of the First Star"), cfg = MapConfiguration.validateEnvelope(s.raw, s.url);
  const e = VisionRuntime.prepare(cfg.vision, { width: s.picture.width, height: s.picture.height, squaresAcross: s.cols }, cfg.terrain || [], shapedOf(s));
  assert.equal(e.heights, true);
  const balcony = sq(s, 15, 3), back = sq(s, 15, 2);
  assert.equal(e.tokenEye({ ...balcony, size: 1 }), 15, "a Medium creature on the balcony sees from 15 ft");
  assert.equal(e.lineOfSight(balcony, sq(s, 15, 12), 15, 5), true, "over the balcony's edge to the floor");
  assert.equal(e.lineOfSight(sq(s, 15, 20), back, 5, 15), true, "from across the chamber, the back of the balcony");
  assert.equal(e.lineOfSight(sq(s, 15, 6), back, 5, 15), false, "from right below, the edge hides the back of the balcony");
  assert.equal(e.lineOfSight(balcony, { x: balcony.x, y: at(s, 0, 4.1).y }, 15, 5), false, "and the edge hides the floor just under it");
  // a pedestal is waist high and blocks no sight; the balcony's own walls still stop sight at every height
  assert.equal(e.lineOfSight(sq(s, 11, 13), sq(s, 18, 13), 5, 5), true);
  assert.equal(e.lineOfSight(balcony, sq(s, 5, 2), 15, 5), false);
});

test("Winter Wonderland elevation: no creature the starting data places stands on a slope or straddles a sheer edge", { skip }, () => {
  for (const s of setups) {
    const areas = shapedOf(s);
    const tokens = start.tokens.filter(t => nameOf(t.map) === s.name);
    for (const t of tokens) {
      if (!areas.length) continue;
      const half = (t.size || 1) / 2, ground = new Set();
      for (const dx of [-half * .98, 0, half * .98]) for (const dy of [-half * .98, 0, half * .98]) {
        const p = { x: Math.min(1, Math.max(0, t.x + dx / s.cols)), y: Math.min(1, Math.max(0, t.y + dy / s.rows)) };
        const under = Terrain.areasAt(areas, p);                       // the last area drawn decides the ground
        assert.ok(!under.length || !areas[under.at(-1)].slope, s.name + ": " + t.name + " does not stand on a stair or ramp");
        ground.add(Elevation.groundAt(areas, p));
      }
      assert.equal(ground.size, 1, s.name + ": " + t.name + " stands on level ground, not over an edge");
      assert.equal(Math.round([...ground][0]), SEEDED[t.name] || 0, s.name + ": the ground under " + t.name);
    }
  }
});

// ---------- a new game on a server of its own ----------
const A = "hero-elev-a", B = "hero-elev-b";
const hero = (id, name) => ({ id, name, cls: "Fighter", level: 1, hp: 12, hpMax: 12, ac: 16, speed: 30, abil: { str: 16, dex: 12, con: 14, int: 10, wis: 12, cha: 8 } });
const words = s => JSON.stringify(String(s)).slice(1, -1);
async function until(what, check) {
  let last;
  for (let i = 0; i < 500; i++) { try { const v = await check(); if (v) return v; } catch (e) { last = e; } await new Promise(r => setTimeout(r, 15)); }
  assert.fail("did not happen: " + what + (last ? " (" + last.message + ")" : ""));
}

test("Winter Wonderland elevation in play: the DM is sent the ground, a player no area height, and the balcony stair is walked", { skip }, async t => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "vtt-winter-elev-")), data = path.join(root, "data");
  fs.mkdirSync(data);
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const s = server(t, { root, data, content: pack, books: path.join(data, "no-books"), env: diceEnv(1612) });
  await s.start();
  const [campaign] = await (await fetch(s.base + "/api/library/campaigns")).json();
  const made = await fetch(s.base + "/api/games", { timeoutMs: START_GAME_MS, method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ campaign: campaign.ref, name: "Heights" }) });
  assert.equal(made.status, 201, await made.clone().text());
  const game = await made.json();
  const screen = (role, name, heroId) => s.connect(s.base + "/api/events?role=" + role + "&name=" + encodeURIComponent(name) + (heroId ? "&hero=" + heroId : "")
    + (role === "dm" ? "&gamekey=" + encodeURIComponent(game.dmKey) : "&code=" + game.game.joinCode), (res, done) => {
    const sc = { messages: [], name, raw: "" }; let rest = ""; res.setEncoding("utf8");
    res.on("data", chunk => {
      sc.raw += chunk; rest += chunk;
      for (let i; (i = rest.indexOf("\n\n")) >= 0; rest = rest.slice(i + 2)) {
        const line = rest.slice(0, i); if (!line.startsWith("data: ")) continue;
        const m = JSON.parse(line.slice(6)); if (m.type === "ping") continue;
        if (m.type === "state") sc.messages = sc.messages.filter(x => x.type !== m.type);
        sc.messages.push(m); if (m.type === "hello") { sc.hello = m; sc.id = m.you.connection; done(sc); }
      }
    });
    sc.state = () => sc.messages.filter(m => m.type === "state" || m.type === "hello").at(-1).state;
    sc.said = text => sc.raw.includes(words(text));
  });
  const act = async (sc, a) => {
    const r = await fetch(s.base + "/api/action", { method: "POST", headers: { "Content-Type": "application/json", "x-connection": sc.id }, body: JSON.stringify(a) });
    const text = await r.text(); let out = text; try { out = JSON.parse(text); } catch {}
    return [r.status, out];
  };
  const ok = async (sc, a) => { const [status, out] = await act(sc, a); assert.ok(status === 204 || status === 200, a.type + ": " + status + " " + JSON.stringify(out)); return out; };
  let marks = 0;
  const sync = async (dm, ...screens) => { const text = "sync " + (++marks); await ok(dm, { type: "chat", text }); for (const sc of [dm, ...screens]) await until(sc.name + " is up to date", () => sc.said(text)); };
  const groundFor = async (sc, url, points) => fetch(s.base + "/api/elevation-ground?map=" + encodeURIComponent(url) + "&points=" + points.map(p => p.x + "," + p.y).join(";"), { headers: { "x-connection": sc.id } });

  const dm = await screen("dm", "Test DM");
  assert.doesNotMatch(s.output, /left out|was not used|could not|Error|Deprecated/i, s.output);
  await ok(dm, { type: "sheet", owner: "Player One", sheet: hero(A, "Test Hero A") });
  await ok(dm, { type: "sheet", owner: "Player Two", sheet: hero(B, "Test Hero B") });
  await sync(dm);
  const one = await screen("player", "Player One", A), two = await screen("player", "Player Two", B);
  await sync(dm, one, two);
  const tokenOf = (sc, id) => sc.state().tokens.find(k => k.sheetId === id);

  // nothing fell or climbed when the game was made: no fall request is waiting for the DM
  assert.doesNotMatch(dm.raw, /"fall":\{/, "no fall at load");
  // the DM is sent the ground under each creature on the raised maps; the DM's ruler asks for the ground, a player may not
  for (const room of elevated) {
    for (const k of dm.state().tokens.filter(k => k.map === room.url)) assert.equal(k.ground, SEEDED[k.name], room.name + ": the ground under " + k.name);
    const [[c, r], ft] = GROUND[room.name][0], res = await groundFor(dm, room.url, [sq(room, c, r)]);
    assert.equal(res.status, 200);
    assert.deepEqual((await res.json()).feet, [Math.round(ft)], room.name + ": the DM's ruler");
    assert.equal((await groundFor(one, room.url, [sq(room, c, r)])).status, 403, room.name + ": not a player's");
    assert.equal((await fetch(s.base + "/api/map-configuration?map=" + encodeURIComponent(room.url), { headers: { "x-connection": one.id } })).status, 403);
  }

  // the party in the Sanctum: Test Hero A walks up the west stair onto the balcony
  const sanctum = byName("00 Sanctum of the First Star");
  if (dm.state().map !== sanctum.url) { await ok(dm, { type: "map", url: sanctum.url }); await until("the party is in the Sanctum", () => dm.state().sheets.filter(x => !x.role).every(x => x.room === sanctum.url)); }
  await sync(dm, one, two);
  const id = tokenOf(dm, A).id, foot = sq(sanctum, 11, 6);
  await ok(dm, { type: "move", id, ...foot });
  await sync(dm, one, two);
  const [status, said] = await act(one, { type: "move", id, ...sq(sanctum, 11, 3) });
  assert.equal(status, 200, JSON.stringify(said));
  assert.match(said.message, /the ground here is 10 ft/);
  assert.doesNotMatch(said.message, /climb|dropped/);
  await ok(one, { type: "move", id, ...sq(sanctum, 14, 3) });
  await sync(dm, one, two);
  assert.equal(tokenOf(one, A).ground, 10, "Player One is told the ground under their own hero");
  assert.equal(tokenOf(dm, A).ground, 10);
  assert.ok(!("ground" in tokenOf(two, A)), "Player Two is not told the ground under another hero");
  assert.doesNotMatch(dm.raw, /"fall":\{/, "walking the stair is no fall");

  // the DM visits every raised map; a player is never sent an area, a slope or a height of one
  for (const room of elevated) {
    if (dm.state().map !== room.url) { await ok(dm, { type: "map", url: room.url }); await until("the party is on " + room.name, () => dm.state().sheets.filter(x => !x.role).every(x => x.room === room.url)); }
    await sync(dm, one, two);
  }
  const labels = [...new Set(elevated.flatMap(r => shapedOf(r).map(a => a.label)))];
  for (const p of [one, two]) {
    assert.doesNotMatch(p.raw, /"elevation"|"slope"|"fromFt"|"heightEdges"|"fall":\{/, p.name + " is sent no height of an area");
    for (const label of labels) assert.ok(!p.raw.includes(words(JSON.stringify({ label }).slice(1, -1))), p.name + " is never sent the area " + label);
    for (const k of p.state().tokens.filter(k => k.sheetId !== (p === one ? A : B))) assert.ok(!("ground" in k), p.name + ": no ground for " + k.name);
  }
});
