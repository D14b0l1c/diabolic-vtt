// Run from repository root: node --test app/tests/halloween-maps.test.js
// The 21 Halloween room setups against what their lair notes say (roadmap Phase 5). Every fact below is copied from the
// lair note named in the row, in the note's own one-based squares (column 1 is the left edge, row 1 the top): the grid,
// the light level, the doors and their kinds, windows, named lights, marked terrain, where the heroes arrive and where the
// Essence lies. The walk checks use the movement engine on the saved setup: the arrival squares are open floor joined to
// each other, and the Essence can be reached from them with every door open, but not past a closed hidden door.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const Configuration = require("../engine/map-configuration.js");
const Movement = require("../engine/movement.js");
const Terrain = require("../engine/terrain.js");
const { byLairName } = require("./halloween-lairs.js");

const content = path.join(__dirname, "..", "..", "campaigns", "halloween-haunted-mansion");
const source = fs.readFileSync(path.join(__dirname, "..", "server.js"), "utf8");
const start = source.indexOf("function imageDimensions("), end = source.indexOf("function placementGrid(", start);
assert.ok(start >= 0 && end > start, "server image reader");
const { mapDimensions } = new Function("fs", source.slice(start, end) + "\nreturn {mapDimensions};")(fs);
const scenes = JSON.parse(fs.readFileSync(path.join(content, "content", "room-scenes.json"), "utf8")).rooms;

// door: columns and rows of the squares on both sides of the door line, one-based and inclusive, as the note gives them;
// kind: "sealed" (exit sealed until the monsters fall), "hidden" (shows only in darkness), "secret" (the DM reveals it),
// "locked" or "plain". state is checked when the note says open or closed.
const kindOf = d => d.exitSealed ? "sealed" : d.darknessOnly ? "hidden" : d.secret ? "secret" : d.locked ? "locked" : "plain";
const D = (cols, rows, kind, state) => ({ cols, rows, kind, state });
// Rooms redrawn in the upgrade have their facts read from the campaign's own files rather than pinned here: the grid from
// the lair note's size line, the doors and their kinds from the room setup, the arrival squares from room-scenes.json and,
// for a lair, the Essence from the note's "Essence:" line, windows and marked terrain from its "Windows:" and "Terrain:" lines (columns, rows, and "behind a hidden door" when one guards it).
// The entrance hall is always read this way; a lair is read this way once its note carries the Essence line, and until
// then keeps its pinned row below. The checks below hold every room to the same rules either way.
function fileFacts(name) {
  const note = fs.readFileSync(path.join(content, "Lairs", name + ".md"), "utf8");
  const size = note.match(/^Size:\s*(\d+)\s*x\s*(\d+)/m);
  assert.ok(size, name + ": the note states its size");
  const file = fs.readdirSync(path.join(content, "Lairs", "images")).find(f => f.startsWith(name + " map."));
  const setup = JSON.parse(fs.readFileSync(path.join(content, "content", "map-configs", Configuration.campaignFilename(
    "/content/" + encodeURI("Lairs/images/" + file))), "utf8"));
  const { width, height } = mapDimensions(path.join(content, "Lairs", "images", file));
  const cal = setup.grid || null, cols = Number(size[1]);
  const sq = cal ? cal.squareSizePx : width / cols, ox = cal ? cal.offsetXPx : 0, oy = cal ? cal.offsetYPx : 0;
  const col = x => (x * width - ox) / sq, row = y => (y * height - oy) / sq, last = Math.floor((height - oy) / sq + 1e-9);
  // squares on both sides of a door line, one-based
  const span = (p, q) => p === q ? [Math.round(p), Math.round(p) + 1] : [Math.floor(Math.min(p, q) + 1e-9) + 1, Math.ceil(Math.max(p, q) - 1e-9)];
  const doors = setup.vision.doors.map(d => D(span(col(d.a.x), col(d.b.x)), span(row(d.a.y), row(d.b.y)), kindOf(d), d.state));
  const a = scenes[name] && scenes[name].arrival;
  assert.ok(a, "room-scenes.json gives the arrival squares of " + name);
  const cs = a.x.map(x => Math.floor(col(x)) + 1), rs = a.y.map(y => Math.min(last - 1, Math.floor(row(y))) + 1);
  const facts = { size: [cols, Number(size[2])], ambient: setup.vision.ambient,
    arrive: [[Math.min(...cs), Math.max(...cs)], [Math.min(...rs), Math.max(...rs)]], doors };
  if (name === "00 Start") {
    assert.equal(facts.ambient, "dim", "the hall is dimly lit");
    assert.equal(doors.filter(d => d.kind === "locked" && d.state === "closed").length, 1, "the hall has one locked, closed front door");
    return facts;
  }
  const e = essenceLine(note);
  assert.ok(e, name + ": the note gives its Essence line");
  // Windows and marked terrain: the note's own "Windows:" and "Terrain:" lines when it has them, otherwise the pinned row's.
  const pinned = PINNED[name] || {}, w = note.match(/^Windows:\s*(\d+)/m);
  const terrain = [...note.matchAll(/^Terrain:\s*(.+?),\s*column\s+(\d+(?:\.\d+)?),\s*row\s+(\d+(?:\.\d+)?)(.*)$/gm)].map(m => ({
    label: new RegExp(m[1].replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i"), at: [+m[2], +m[3]],
    ...(/difficult/i.test(m[4]) ? { difficult: true } : {}), ...(/hazard/i.test(m[4]) ? { hazard: true } : {}) }));
  return { ...facts, essence: [[e.c1, e.c2], [e.r1, e.r2]], behindHidden: e.hidden,
    windows: w ? Number(w[1]) : pinned.windows, terrain: terrain.length ? terrain : pinned.terrain };
}
// "Terrain: Blood Waltz, column 18, row 6" (", difficult" or ", hazard" after the row when the area is marked so)
// "Essence: columns 4–7, rows 4–10, behind a hidden door" or "Essence: column 21, rows 17–18"
function essenceLine(note) {
  const m = note.match(/^Essence:\s*columns?\s+(\d+)(?:\s*[–-]\s*(\d+))?,\s*rows?\s+(\d+)(?:\s*[–-]\s*(\d+))?(.*)$/m);
  if (!m) return null;
  return { c1: +m[1], c2: +(m[2] || m[1]), r1: +m[3], r2: +(m[4] || m[3]), hidden: /behind a hidden door/i.test(m[5]) };
}
// keyed by the lair's title; byLairName gives each row the note's name as the campaign numbers it now
const PINNED = byLairName({
  "01 Vampire Lair": { size: [34, 34], ambient: "dark", windows: 0, arrive: [[17, 19], [27, 34]], essence: [[4, 7], [4, 10]], behindHidden: true,
    terrain: [{ label: /Blood Waltz/, at: [18, 6] }],
    doors: [D([17, 19], [34, 34], "sealed", "closed"), D([16, 20], [1, 2], "sealed", "closed"), D([1, 2], [18, 20], "sealed", "closed"), D([34, 34], [18, 20], "sealed", "closed"),
      D([10, 11], [11, 12], "hidden", "closed"), D([8, 9], [6, 8], "hidden", "closed"), D([25, 27], [17, 18], "hidden", "closed"),
      D([26, 27], [11, 12], "hidden", "closed"), D([8, 9], [33, 34], "hidden", "closed"), D([25, 26], [30, 31], "hidden", "closed")] },
  "02 Werewolf Hunting Grounds": { size: [23, 23], ambient: "dim", lights: 0, arrive: [[13, 15], [16, 20]], essence: [[21, 21], [17, 18]],
    doors: [D([13, 15], [22, 23], "sealed")] },
  "03 Ghost Haunting Chamber": { size: [14, 15], ambient: "dark", windows: 6, arrive: [[8, 8], [11, 15]], essence: [[10, 10], [14, 14]], behindHidden: true,
    doors: [D([7, 9], [1, 2], "sealed", "closed"), D([8, 9], [15, 15], "sealed", "closed"), D([9, 10], [13, 14], "hidden", "closed")] },
  "04 Zombie Graveyard": { size: [27, 27], ambient: "dim", arrive: [[14, 15], [22, 25]], essence: [[20, 23], [5, 7]],
    terrain: [{ label: /soil/i, at: [14, 15], difficult: true }, { label: /soil/i, at: [20, 19.5], difficult: true }],
    doors: [D([14, 15], [26, 26], "sealed", "closed"), D([13, 15], [2, 4], "sealed", "closed"), D([2, 3], [14, 16], "sealed", "closed"), D([25, 26], [14, 16], "sealed", "closed")] },
  "05 Witch Ritual Chamber": { size: [19, 15], ambient: "dim", windows: 2, arrive: [[9, 11], [3, 5]], essence: [[16, 17], [8, 8]],
    doors: [D([9, 11], [2, 3], "sealed", "closed")] },
  "06 Mummy Cursed Tomb": { size: [16, 16], ambient: "dim", arrive: [[8, 9], [13, 15]], essence: [[11, 11], [5, 5]],
    doors: [D([8, 9], [16, 16], "sealed", "closed"), D([8, 9], [2, 2], "sealed", "closed")] },
  "07 Skeleton Bone Crypt": { size: [18, 18], ambient: "dim", lights: 0, arrive: [[9, 10], [13, 17]], essence: [[9, 10], [3, 3]],
    doors: [D([9, 10], [18, 18], "sealed", "closed")] },
  "08 Goblin Barracks": { size: [16, 16], ambient: "dim", arrive: [[8, 9], [12, 15]], essence: [[4, 4], [14, 14]], behindHidden: true,
    doors: [D([8, 9], [15, 16], "sealed"), D([12, 12], [5, 6], "plain", "closed"), D([5, 6], [4, 5], "secret", "closed"), D([5, 6], [12, 12], "secret", "closed")] },
  "09 Demon Inferno Pit": { size: [41, 38], ambient: "bright", arrive: [[7, 11], [20, 20]], essence: [[15, 16], [14, 15]],
    terrain: [{ label: /Lava/, at: [3, 20], hazard: true }, { label: /Lava/, at: [20, 3], hazard: true }],
    doors: [D([6, 7], [19, 21], "sealed", "closed"), D([35, 36], [19, 21], "sealed", "closed")] },
  "10 Frankenstein Lab": { size: [42, 31], ambient: "bright", arrive: [[23, 24], [24, 31]], essence: [[6, 10], [5, 10]],
    doors: [D([18, 21], [5, 5], "sealed", "closed")] },
  "11 Headless Horseman Haunted Stable": { size: [23, 16], ambient: "dim", windows: 3, arrive: [[4, 6], [8, 9]], essence: [[21, 22], [3, 4]],
    lights: [{ at: [19, 3], bright: 10, dim: 20 }, { at: [7, 3], bright: 10, dim: 25 }],
    doors: [D([3, 3], [8, 9], "sealed", "open"), D([7, 8], [8, 9], "plain", "closed"), D([18, 18], [6, 7], "plain", "closed"), D([17, 18], [13, 14], "plain", "closed")] },
  "12 Banshee Phantom Courtyard": { size: [25, 23], ambient: "dim", arrive: [[12, 14], [21, 22]], essence: [[8, 8], [10, 10]],
    doors: [D([12, 14], [23, 23], "sealed", "open")] },
  "13 Ghoul Cold Storage": { size: [54, 30], ambient: "dim", arrive: [[26, 29], [7, 9]], essence: [[28, 30], [18, 20]],
    lights: [{ at: [28, 4], bright: 15, dim: 30 }],
    doors: [D([27, 28], [2, 2], "sealed", "open")] },
  "14 Troll Cave": { size: [31, 24], ambient: "dim", lights: 0, arrive: [[10, 12], [19, 20]], essence: [[22, 22], [19, 19]],
    doors: [D([3, 3], [14, 16], "sealed", "closed")] },
  "15 Scarecrow Field": { size: [41, 27], ambient: "dim", arrive: [[23, 24], [24, 26]], essence: [[8, 9], [17, 19]], behindHidden: true,
    doors: [D([22, 27], [27, 27], "sealed", "open"), D([17, 22], [1, 1], "sealed", "closed"), D([10, 11], [15, 16], "secret", "closed")] },
  "16 Sinister Clown Tent": { size: [25, 24], ambient: "dim", arrive: [[13, 15], [22, 23]], essence: [[7, 9], [8, 11]],
    doors: [D([13, 14], [5, 5], "sealed", "closed")] },
  "17 Black Cat Library": { size: [35, 30], ambient: "dim", arrive: [[18, 20], [27, 29]], essence: [[5, 7], [14, 17]],
    doors: [D([17, 20], [29, 30], "sealed", "open")] },
  "18 Grim Reaper Crossroad": { size: [26, 26], ambient: "dim", lights: 0, arrive: [[13, 15], [25, 26]], essence: [[6, 6], [9, 9]],
    doors: [D([13, 16], [26, 26], "sealed", "open")] },
  "19 Haunted Doll House": { size: [21, 20], ambient: "dim", windows: 3, arrive: [[10, 12], [8, 9]], essence: [[12, 12], [13, 13]],
    lights: [{ at: [13, 5], bright: 15, dim: 45 }],
    doors: [D([10, 12], [4, 5], "sealed", "open")] },
  "20 Pumpkin-Headed Monster Patch": { size: [21, 21], ambient: "dim", arrive: [[11, 13], [19, 20]], essence: [[15, 17], [14, 16]],
    doors: [D([10, 12], [20, 21], "sealed", "open"), D([13, 14], [1, 3], "sealed", "closed")] }
});
const ROOMS = { "00 Start": fileFacts("00 Start") };
for (const name of Object.keys(PINNED)) {
  const note = fs.readFileSync(path.join(content, "Lairs", name + ".md"), "utf8");
  ROOMS[name] = essenceLine(note) ? fileFacts(name) : PINNED[name];
}

function loadRoom(name) {
  const file = path.join(content, "content", "map-configs", Configuration.campaignFilename(
    "/content/" + encodeURI("Lairs/images/" + fs.readdirSync(path.join(content, "Lairs", "images")).find(f => f.startsWith(name + " map.")))));
  const setup = Configuration.validateEnvelope(JSON.parse(fs.readFileSync(file, "utf8")));
  const image = path.join(content, "Lairs", "images", decodeURIComponent(setup.map.split("/Lairs/images/")[1]));
  const { width, height } = mapDimensions(image);
  const facts = ROOMS[name], cols = facts.size[0];
  const cal = setup.grid || null; // a calibrated room (a painted grid) keeps its own square size and offset
  const sq = cal ? cal.squareSizePx : width / cols, ox = cal ? cal.offsetXPx : 0, oy = cal ? cal.offsetYPx : 0;
  const grid = cal ? { width, height, squareSizePx: sq, offsetXPx: ox, offsetYPx: oy } : { squaresAcross: cols, width, height };
  // one-based square <-> fraction of the picture
  const centre = (c, r) => ({ x: (ox + (c - 0.5) * sq) / width, y: (oy + (r - 0.5) * sq) / height });
  const toCol = x => (x * width - ox) / sq, toRow = y => (y * height - oy) / sq; // grid lines from 0
  const rows = Math.floor((height - oy) / sq + 1e-9);
  return { setup, width, height, sq, cols, rows, grid, centre, toCol, toRow, facts };
}


// Squares joined by single steps a token can take (sides and corners), on the setup given.
function reachable(room, config, from) {
  const key = (c, r) => c + "," + r, seen = new Set([key(...from)]), queue = [from];
  while (queue.length) {
    const [c, r] = queue.shift();
    for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
      const n = [c + dc, r + dr];
      if (n[0] < 1 || n[1] < 1 || n[0] > Math.floor(room.toCol(1)) || n[1] > room.rows || seen.has(key(...n))) continue;
      const a = room.centre(c, r), b = room.centre(...n);
      if (b.x > 1 || b.y > 1 || b.x < 0 || b.y < 0) continue;
      if (Movement.blocked({ config, grid: room.grid, from: a, to: b }).blocked) continue;
      seen.add(key(...n)); queue.push(n);
    }
  }
  return seen;
}
// does the segment p-q cross the segment a-b (fractions of the picture, compared in squares)?
function crosses(p, q, a, b, room) {
  const u = v => ({ x: v.x * room.width, y: v.y * room.height });
  const [P, Q, A, B] = [p, q, a, b].map(u), side = (o, s, t) => (s.x - o.x) * (t.y - o.y) - (s.y - o.y) * (t.x - o.x);
  const d1 = side(A, B, P), d2 = side(A, B, Q), d3 = side(P, Q, A), d4 = side(P, Q, B);
  return ((d1 > 0) !== (d2 > 0)) && ((d3 > 0) !== (d4 > 0)) && d1 !== 0 && d2 !== 0;
}
const withDoors = (setup, open) => ({ ...setup.vision, doors: setup.vision.doors.map(d => {
  if (!open(d)) return d;
  const { secret, darknessOnly, ...rest } = d; return { ...rest, state: "open" };
}) });

test("every room of the campaign has its facts here", () => {
  const maps = fs.readdirSync(path.join(content, "Lairs", "images")).filter(f => / map\./.test(f)).map(f => f.replace(/ map\..*$/, "")).sort();
  assert.deepEqual(maps, Object.keys(ROOMS).sort());
  assert.equal(maps.length, 21);
});

for (const name of Object.keys(ROOMS)) {
  test(name, async t => {
    const room = loadRoom(name), { setup, facts } = room, v = setup.vision;
    const note = fs.readFileSync(path.join(content, "Lairs", name + ".md"), "utf8");

    await t.test("grid: the note's size, whole rows on the picture", () => {
      const size = note.match(/^Size:\s*(\d+)\s*x\s*(\d+)/m);
      assert.ok(size, "the note states its size");
      assert.deepEqual([Number(size[1]), Number(size[2])], facts.size);
      const across = room.width / room.sq, down = (room.height - (setup.grid ? setup.grid.offsetYPx : 0)) / room.sq;
      assert.ok(Math.abs(across - facts.size[0]) < 1, `squares across ${across.toFixed(2)}`);
      assert.ok(Math.abs(down - facts.size[1]) < 1, `rows down ${down.toFixed(2)} for ${facts.size[1]}`);
    });

    await t.test("light: the note's light level and named lights", () => {
      assert.equal(v.ambient, facts.ambient);
      if (typeof facts.lights === "number") assert.equal(v.lights.length, facts.lights);
      for (const l of Array.isArray(facts.lights) ? facts.lights : []) {
        const near = v.lights.find(x => Math.abs(room.toCol(x.position.x) + 0.5 - l.at[0]) <= 1.5 && Math.abs(room.toRow(x.position.y) + 0.5 - l.at[1]) <= 1.5);
        assert.ok(near, `a light near column ${l.at[0]}, row ${l.at[1]}`);
        assert.deepEqual([near.brightFeet, near.dimFeet], [l.bright, l.dim]);
      }
      if (facts.windows !== undefined) assert.equal(v.windows.length, facts.windows, "windows");
    });

    await t.test("doors: where the note puts them, of the kind it says", () => {
      const used = new Set();
      for (const want of facts.doors) {
        const found = v.doors.findIndex((d, i) => {
          if (used.has(i)) return false;
          const mx = room.toCol((d.a.x + d.b.x) / 2), my = room.toRow((d.a.y + d.b.y) / 2);
          return mx >= want.cols[0] - 1.6 && mx <= want.cols[1] + 0.6 && my >= want.rows[0] - 1.6 && my <= want.rows[1] + 0.6;
        });
        assert.ok(found >= 0, `a door at columns ${want.cols.join("-")}, rows ${want.rows.join("-")}`);
        used.add(found);
        const d = v.doors[found];
        assert.equal(kindOf(d), want.kind, `door at columns ${want.cols.join("-")}, rows ${want.rows.join("-")}`);
        if (want.state) assert.equal(d.state, want.state, `door at columns ${want.cols.join("-")}, rows ${want.rows.join("-")}`);
        if (want.kind === "sealed") assert.notEqual(d.locked, true, "the notes lock no lair door");
      }
      // no hidden, secret or locked door the note does not name
      for (const k of ["hidden", "secret", "locked"])
        assert.equal(v.doors.filter(d => kindOf(d) === k).length, facts.doors.filter(d => d.kind === k).length, k + " doors");
      if (name !== "00 Start") assert.ok(v.doors.some(d => d.exitSealed), "a lair has a sealed exit");
    });

    await t.test("terrain the note marks", () => {
      for (const want of facts.terrain || []) {
        const at = room.centre(...want.at);
        const area = (setup.terrain || []).find(a => want.label.test(a.label || "") && Terrain.areasAt([a], at).length);
        assert.ok(area, `${want.label} at column ${want.at[0]}, row ${want.at[1]}`);
        if (want.difficult) assert.equal(area.difficultTerrain, true);
        if (want.hazard) assert.equal(area.hazard, true);
      }
    });

    await t.test("arrival: the note's squares, open floor joined together", () => {
      const a = scenes[name] && scenes[name].arrival;
      assert.ok(a, "room-scenes.json gives arrival squares");
      const last = Math.floor(room.toRow(1)), squares = [];
      const row = y => Math.min(last, Math.floor(room.toRow(y))) + 1;
      for (const y of [row(a.y[0]), row(a.y[1])]) for (const x of a.x) squares.push([Math.floor(room.toCol(x)) + 1, y]);
      for (const [c, r] of squares) {
        assert.ok(c >= facts.arrive[0][0] && c <= facts.arrive[0][1], `arrival column ${c} in ${facts.arrive[0].join("-")}`);
        assert.ok(r >= facts.arrive[1][0] && r <= facts.arrive[1][1], `arrival row ${r} in ${facts.arrive[1].join("-")}`);
        for (const area of (setup.terrain || [])) assert.ok(!(area.hazard && Terrain.areasAt([area], room.centre(c, r)).length), `arrival square ${c},${r} is not in a hazard`);
      }
      const joined = reachable(room, v, squares[0]);
      for (const s of squares) assert.ok(joined.has(s.join(",")), `arrival square ${s.join(",")} can be walked to from ${squares[0].join(",")}`);
      room.arrival = squares;
    });

    if (facts.essence) await t.test("the Essence can be reached; a hidden one only through its hidden door", () => {
      // A hero reaches the Essence from a square they can walk to that is next to one of its squares, with no full wall, window
      // or closed door on the straight line between the two middles. Low obstacles, and the outline of the thing it lies in
      // (a jar: walls with both ends within about half a square of its squares), do not stop a hand.
      const [cr, rr] = facts.essence, from = room.arrival[0];
      const own = w => [w.a, w.b].every(p => { const c = room.toCol(p.x), r = room.toRow(p.y);
        return c >= cr[0] - 1.6 && c <= cr[1] + 0.6 && r >= rr[0] - 1.6 && r <= rr[1] + 0.6; });
      const reaches = config => {
        const walked = reachable(room, config, from);
        const solid = [...config.walls.filter(w => w.blocksSight !== false && !own(w)), ...config.windows, ...config.doors.filter(d => d.state === "closed")];
        for (let c = cr[0]; c <= cr[1]; c++) for (let r = rr[0]; r <= rr[1]; r++) {
          const e = room.centre(c, r);
          for (let dc = -1; dc <= 1; dc++) for (let dr = -1; dr <= 1; dr++) {
            if (!walked.has((c + dc) + "," + (r + dr))) continue;
            const h = room.centre(c + dc, r + dr);
            if (!solid.some(s => crosses(h, e, s.a, s.b, room))) return true;
          }
        }
        return false;
      };
      assert.ok(reaches(withDoors(setup, d => !d.exitSealed)), "with the room's doors open a hero can reach the Essence");
      assert.equal(reaches(withDoors(setup, d => !d.exitSealed && !d.secret && !d.darknessOnly)), !facts.behindHidden,
        facts.behindHidden ? "a closed hidden door keeps the Essence out of reach" : "no hidden door stands in the way");
    });
  });
}
