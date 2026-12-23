// Run from repository root: node --test app/tests/winter-exits-walkable.test.js
// A hero's token is moved from the middle of one square to the middle of the next. On every Winter Wonderland map with a
// room setup, from each place heroes arrive (the arrival of every exit that leads there), every exit of that map can be
// walked into that way: the door it needs can be reached while it is shut, and its area holds the middle of a square that
// can be walked to once the door is open. The walking is the tabletop's own (engine/movement.js, engine/door-interaction.js).
"use strict";
const test = require("node:test"), assert = require("node:assert/strict"), fs = require("node:fs"), path = require("node:path");
const Movement = require("../engine/movement.js"), Door = require("../engine/door-interaction.js");

const pack = path.join(__dirname, "..", "..", "campaigns", "winter-wonderland");
const read = f => JSON.parse(fs.readFileSync(path.join(pack, "content", f), "utf8"));
const exits = read("map-exits.json").exits, rooms = read("room-scenes.json").rooms;
const slug = name => name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
// the size of a .webp picture, from its header
function pictureSize(name) {
  const b = fs.readFileSync(path.join(pack, "Lairs", "images", name + " map.webp")), kind = b.toString("ascii", 12, 16);
  if (kind === "VP8 ") return [b.readUInt16LE(26) & 0x3fff, b.readUInt16LE(28) & 0x3fff];
  if (kind === "VP8L") { const v = b.readUInt32LE(21); return [(v & 0x3fff) + 1, ((v >> 14) & 0x3fff) + 1]; }
  if (kind === "VP8X") return [1 + b.readUIntLE(24, 3), 1 + b.readUIntLE(27, 3)];
  throw Error("not a .webp picture: " + name);
}
// a map with a room setup and a grid: its squares, and the squares that can be walked to from some of them
function room(name) {
  const file = path.join(pack, "content", "map-configs", slug(name) + ".json"), note = path.join(pack, "Lairs", name + ".md");
  if (!fs.existsSync(file) || !fs.existsSync(note)) return null;
  const size = fs.readFileSync(note, "utf8").match(/^[ \t]*Size:[ \t]*(\d{1,3})[ \t]*[x×][ \t]*\d{1,3}\b/im);
  if (!size) return null;
  const saved = JSON.parse(fs.readFileSync(file, "utf8")), vision = (saved.configuration || saved).vision;
  const cols = Number(size[1]), [width, height] = pictureSize(name), rows = Math.round(cols * height / width), grid = { squaresAcross: cols, width, height };
  const middle = (c, r) => ({ x: (c + 0.5) / cols, y: (r + 0.5) / rows });
  const square = (x, y) => [Math.min(cols - 1, Math.floor(x * cols)), Math.min(rows - 1, Math.floor(y * rows))];
  const walked = (from, doorsOpen) => {
    const config = { ...vision, doors: vision.doors.map(d => (doorsOpen ? { ...d, state: "open" } : d)) };
    const seen = new Set(from.map(s => s.join())), queue = [...from];
    for (let i = 0; i < queue.length; i++) {
      const [c, r] = queue[i];
      for (const [x, y] of [[c + 1, r], [c - 1, r], [c, r + 1], [c, r - 1], [c + 1, r + 1], [c - 1, r - 1], [c + 1, r - 1], [c - 1, r + 1]]) {
        if (x < 0 || y < 0 || x >= cols || y >= rows || seen.has(x + "," + y)) continue;
        if (Movement.blocked({ config, grid, from: middle(c, r), to: middle(x, y), size: 1, escapeOverlap: true }).blocked) continue;
        seen.add(x + "," + y); queue.push([x, y]);
      }
    }
    return [...seen].map(s => s.split(",").map(Number));
  };
  return { configuration: saved.configuration || saved, vision, grid, middle, square, walked };
}

test("every exit of a map can be walked into from wherever heroes arrive on that map", () => {
  const wrong = [];
  let checked = 0;
  for (const name of [...new Set(exits.map(e => e.map))].sort()) {
    const here = room(name);
    if (!here) continue; // an overview without a grid: a token is put anywhere on it
    const arrivals = [];
    for (const e of exits) {
      const lands = e.to === name ? e.arrive || (rooms[name] || {}).arrival : e.closed && e.closed.to === name ? e.closed.arrive || (rooms[name] || {}).arrival : null;
      if (lands) arrivals.push({ from: `${e.map} (${e.name})`, squares: lands.x.flatMap(x => lands.y.map(y => here.square(x, y))) });
    }
    for (const a of arrivals) {
      const shut = here.walked(a.squares, false), open = here.walked(a.squares, true);
      for (const e of exits.filter(e => e.map === name)) {
        checked++;
        const inside = list => list.some(([c, r]) => { const p = here.middle(c, r); return p.x >= e.area[0] && p.x <= e.area[2] && p.y >= e.area[1] && p.y <= e.area[3]; });
        if (e.door) {
          const door = here.vision.doors.find(d => Math.hypot((d.a.x + d.b.x) / 2 - e.door[0], (d.a.y + d.b.y) / 2 - e.door[1]) < 0.03);
          if (!door) { wrong.push(`${name}: "${e.name}" names a door the room setup does not have`); continue; }
          if (door.state !== "open" && !shut.some(([c, r]) => Door.inReach(door, { ...here.middle(c, r), size: 1 }, here.grid))) wrong.push(`${name}: the door of "${e.name}" cannot be reached, coming from ${a.from}`);
        }
        if (!inside(e.door ? open : shut)) wrong.push(`${name}: "${e.name}" cannot be walked into, coming from ${a.from}`);
      }
    }
  }
  assert.ok(checked > 100, "the exits were looked at: " + checked);
  assert.deepEqual(wrong, []);
});

test("every map of the campaign can be reached from the Sanctum through exits, the ring roads included", () => {
  const maps = fs.readdirSync(path.join(pack, "Lairs", "images")).filter(f => / map\.webp$/.test(f)).map(f => f.replace(/ map\.webp$/, ""));
  const start = maps.find(m => m.startsWith("00 ")), seen = new Set([start]), queue = [start];
  for (let i = 0; i < queue.length; i++)
    for (const e of exits.filter(e => e.map === queue[i]))
      for (const to of [e.to, e.closed && e.closed.to]) if (to && !seen.has(to)) { seen.add(to); queue.push(to); }
  assert.deepEqual(maps.filter(m => !seen.has(m)), []);
  // a ring road is walked from the village, and leads to the two buildings at its ends
  for (const road of maps.filter(m => /^(19|2[0-3]) /.test(m))) {
    assert.equal(exits.filter(e => e.map.startsWith("01 ") && e.to === road).length, 1, "the village leads to " + road);
    assert.equal(exits.filter(e => e.map === road).length, 2, road + " has two ends");
  }
});

test("a thing that lies on a map can be seen and reached from a clear square a hero can walk to", () => {
  // as the tabletop decides it for a player: the room's own sight and light (engine/vision-runtime.js), for a hero with no darkvision
  const VisionRuntime = require("../engine/vision-runtime.js");
  const things = read("map-things.json").maps, wrong = [];
  let checked = 0;
  for (const [name, list] of Object.entries(things)) {
    const here = room(name);
    if (!here) continue;
    const terrain = here.configuration.terrain || [], engine = VisionRuntime.prepare(here.vision, here.grid, terrain.filter(a => a.obscured), []);
    const lands = exits.filter(e => e.to === name || (e.closed && e.closed.to === name)).map(e => (e.to === name ? e.arrive : e.closed.arrive) || (rooms[name] || {}).arrival).filter(Boolean);
    if (!lands.length && (rooms[name] || {}).arrival) lands.push(rooms[name].arrival);
    const open = here.walked(lands.flatMap(a => a.x.flatMap(x => a.y.map(y => here.square(x, y)))), true);
    // a square to stand on: no wall runs through the middle of it (a hero is not asked to step into a display case)
    const squares = here.grid.squaresAcross, tall = squares * here.grid.height / here.grid.width;
    const clear = (c, r) => !here.vision.walls.some(w => {
      const p = { x: c + 0.5, y: r + 0.5 }, a = { x: w.a.x * squares, y: w.a.y * tall }, b = { x: w.b.x * squares, y: w.b.y * tall };
      const len = (b.x - a.x) ** 2 + (b.y - a.y) ** 2, k = len ? Math.max(0, Math.min(1, ((p.x - a.x) * (b.x - a.x) + (p.y - a.y) * (b.y - a.y)) / len)) : 0;
      return Math.hypot(p.x - a.x - k * (b.x - a.x), p.y - a.y - k * (b.y - a.y)) < 0.25;
    });
    for (const t of list) {
      if (!t.col || !t.row || t.at === "fallen") continue; // laid where its keeper fell
      checked++;
      const at = here.middle(t.col - 1, t.row - 1);
      const seen = open.some(([c, r]) => clear(c, r) && Door.inReach({ a: at, b: at }, { ...here.middle(c, r), size: 1 }, here.grid) && ["bright", "dim"].includes(engine.classify({ position: here.middle(c, r), darkvisionFeet: 0 }, at)));
      if (!seen) wrong.push(`${name}: ${t.item || t.book || t.handout || "a thing"} at column ${t.col}, row ${t.row}`);
    }
  }
  assert.ok(checked >= 6, "the things were looked at: " + checked);
  assert.deepEqual(wrong, []);
});
