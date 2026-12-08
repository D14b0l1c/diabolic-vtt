// Run from repository root: node --test app/tests/sight-shape-packed.test.js
// A shape too large for the plain form is packed: every lit area once for the whole shape, however many viewers it lights.
// What darkness-draw.js leaves undarkened of such a shape is compared, point by point, with what the engine says is seen.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { sightShape, MAX_POINTS, MAX_PACKED_BYTES } = require("../engine/sight-shape.js");
const { prepare } = require("../engine/vision-runtime.js");
const { draw } = require("../client/darkness-draw.js");

const BOUND = 64 * 1024, N = 100;
const p = (x, y) => ({ x, y });
const box = (x, y, w) => [{ a: p(x, y), b: p(x + w, y) }, { a: p(x + w, y), b: p(x + w, y + w) }, { a: p(x + w, y + w), b: p(x, y + w) }, { a: p(x, y + w), b: p(x, y) }];
const bytes = shape => Buffer.byteLength(JSON.stringify({ map: "/map-uploads/" + "m".repeat(200) + ".png", ...shape }));
const packedPoints = shape => [...shape.areas, ...shape.see.map(r => typeof r === "string" ? r : r.los)].reduce((n, s) => n + s.length / 5, 0);

// The room this was made for: 30 pillars, a lamp beside each, six heroes in a row and every second one with darkvision.
const GRID = { width: 3000, height: 3000, squaresAcross: 60 };
function pillars() {
  const walls = [], lights = [];
  for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) {
    if (lights.length === 30) break;
    const x = 0.08 + 0.11 * i, y = 0.08 + 0.11 * j;
    walls.push(...box(x, y, 0.02));
    lights.push({ position: p(x + 0.055, y + 0.055), brightFeet: 20, dimFeet: 40 });
  }
  return { ambient: "dark", walls, doors: [], windows: [], lights };
}
const HEROES = Array.from({ length: 6 }, (x, k) => ({ position: p(0.03 + 0.16 * k, 0.5), darkvisionFeet: k % 2 ? 60 : 0 }));
// The most lamps a room may have, with a few walls: 64 lamps and 20 segments.
function lamps() {
  const walls = [], lights = [];
  for (let b = 0; b < 5; b++) walls.push(...box(0.1 + 0.8 * ((b * 2) % 5) / 5, 0.1 + 0.8 * b / 5, 0.03));
  for (let i = 0; i < 64; i++) lights.push({ position: p(0.07 + 0.123 * (i % 8), 0.07 + 0.123 * Math.floor(i / 8)), brightFeet: 20, dimFeet: 40 });
  return { ambient: "dark", walls, doors: [], windows: [], lights };
}

// A drawing context that keeps, for a lattice of N x N points, which are still inside the clip, and marks the ones a fill
// covers. The points lie off every wall, and a little off the round numbers the rooms here are laid out on, so that none
// stands exactly on the line from a hero or a lamp past a pillar's corner.
function lattice() {
  const xs = new Float64Array(N * N), ys = new Float64Array(N * N), painted = new Uint8Array(N * N), stack = [];
  for (let i = 0; i < N * N; i++) { xs[i] = ((i % N) + 0.5) / N + 0.0021; ys[i] = (Math.floor(i / N) + 0.5) / N - 0.0013; }
  let allowed = Array.from(xs.keys()), paths = [], current = null;
  const within = (i, poly) => {
    const x = xs[i], y = ys[i];
    if (x < poly.x0 || x > poly.x1 || y < poly.y0 || y > poly.y1) return false;
    let hit = false;
    for (let k = 0, j = poly.length - 2; k < poly.length; j = k, k += 2) {
      const ax = poly[k], ay = poly[k + 1], bx = poly[j], by = poly[j + 1];
      if ((ay > y) !== (by > y) && x < (bx - ax) * (y - ay) / (by - ay) + ax) hit = !hit;
    }
    return hit;
  };
  const start = (x, y) => { current = [x, y]; current.x0 = current.x1 = x; current.y0 = current.y1 = y; paths.push(current); };
  const ctx = {
    save() { stack.push(allowed); }, restore() { allowed = stack.pop(); },
    beginPath() { paths = []; current = null; },
    rect(x, y, w, h) { start(x, y); ctx.lineTo(x + w, y); ctx.lineTo(x + w, y + h); ctx.lineTo(x, y + h); },
    moveTo(x, y) { start(x, y); },
    lineTo(x, y) { current.push(x, y); current.x0 = Math.min(current.x0, x); current.x1 = Math.max(current.x1, x); current.y0 = Math.min(current.y0, y); current.y1 = Math.max(current.y1, y); },
    closePath() {},
    clip(rule) { allowed = allowed.filter(i => { let n = 0; for (const poly of paths) if (within(i, poly)) n++; return rule === "evenodd" ? n % 2 : n > 0; }); },
    set fillStyle(v) {}, get fillStyle() { return ""; },
    fillRect() { for (const i of allowed) { assert.equal(painted[i], 0, "painted twice"); painted[i] = 1; } }
  };
  return { ctx, xs, ys, painted, stack };
}
// Of the lattice: the points the engine says some viewer sees lit, the points the drawing leaves undarkened, and how they agree.
// A shape's points are rounded to 1/10000 of the picture (as the plain form's always were), which moves an edge by up to
// half of that: a point shown though not seen is wrong unless what is seen begins within 1/10000 of it (edge).
const STEP = 0.0001, AROUND = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
function compare(engine, shape, viewers) {
  const lit = (x, y) => viewers.some(v => ["bright", "dim"].includes(engine.classify(v, p(x, y))));
  const l = lattice();
  draw(l.ctx, { shape, width: 1, height: 1 });
  assert.equal(l.stack.length, 0);
  let seen = 0, shown = 0, wrong = 0, edge = 0;
  for (let i = 0; i < N * N; i++) {
    const x = l.xs[i], y = l.ys[i], truth = lit(x, y);
    if (truth) seen++;
    if (l.painted[i]) continue;
    if (truth) shown++;
    else if (AROUND.some(([dx, dy]) => lit(x + dx * STEP, y + dy * STEP))) edge++;
    else wrong++;
  }
  return { seen, shown, wrong, edge, coverage: seen ? shown / seen : 1, text: "seen " + seen + ", shown " + shown + ", shown but not seen " + wrong + ", on an edge " + edge };
}
const make = (config, viewers, grid = GRID, work) => { const engine = prepare(config, grid); return { engine, shape: sightShape({ engine, grid, viewers, ambient: config.ambient, work }) }; };

for (const count of [1, 6]) test("30 pillars and 30 lamps, " + count + " of the heroes: all of what is seen is drawn, and nothing else", t => {
  const viewers = HEROES.slice(0, count), config = pillars();
  assert.equal(config.walls.length, 120);
  const { engine, shape } = make(config, viewers);
  assert.deepEqual(Object.keys(shape), ["ambient", "see", "areas"], "packed, and not reduced");
  assert.equal(shape.ambient, "dark");
  assert.equal(shape.see.length, count);
  assert.equal(shape.areas.length, 30 + Math.floor(count / 2), "every lamp once, and a disc for each hero with darkvision");
  for (const r of shape.see) {
    assert.deepEqual(Object.keys(r), ["los", "lit"]);
    assert.ok(r.lit.length > 0 && r.lit.every(i => Number.isInteger(i) && i >= 0 && i < shape.areas.length) && new Set(r.lit).size === r.lit.length);
  }
  for (const s of [...shape.areas, ...shape.see.map(r => r.los)]) assert.match(s, /^([A-Za-z0-9_-]{5}){3,}$/);
  const size = bytes(shape), c = compare(engine, shape, viewers);
  t.diagnostic(count + " viewers: " + packedPoints(shape) + " points, " + size + " bytes; " + c.text);
  assert.ok(size < BOUND, size + " bytes");
  assert.equal(c.wrong, 0, "nothing is shown that is not seen");
  assert.ok(c.seen > 1000 && c.coverage >= 0.99, "coverage " + c.coverage);
  // the same again, from a new engine: the same text
  assert.equal(JSON.stringify(make(pillars(), viewers).shape), JSON.stringify(shape));
  assert.equal(JSON.stringify(sightShape({ engine, grid: GRID, viewers, ambient: "dark" })), JSON.stringify(shape));
});

test("the most lamps a room may have, six heroes: a shape under the bound that shows nothing unseen", t => {
  const config = lamps();
  assert.equal(config.lights.length, 64);
  assert.equal(config.walls.length, 20);
  const { engine, shape } = make(config, HEROES);
  const size = bytes(shape), c = compare(engine, shape, HEROES);
  t.diagnostic("64 lamps: " + packedPoints(shape) + " points, " + size + " bytes" + (shape.reduced ? ", " + shape.reduced : "") + "; " + c.text);
  assert.ok(size < BOUND, size + " bytes");
  assert.equal(c.wrong, 0);
  assert.equal(shape.reduced, undefined);
  assert.ok(c.coverage >= 0.99, "coverage " + c.coverage);
  assert.equal(shape.areas.length, 64 + 3);
});

test("a room at the most the engine takes, 64 lamps among 80 wall segments, six heroes: reduced, and still nothing unseen is shown", t => {
  const walls = [], lights = [];
  for (let b = 0; b < 20; b++) walls.push(...box(0.1 + 0.8 * ((b * 7) % 20) / 20, 0.1 + 0.8 * b / 20, 0.005));
  for (let i = 0; i < 64; i++) lights.push({ position: p(0.07 + 0.123 * (i % 8), 0.07 + 0.123 * Math.floor(i / 8)), brightFeet: 20, dimFeet: 40 });
  const config = { ambient: "dark", walls, doors: [], windows: [], lights };
  const { engine, shape } = make(config, HEROES);
  const size = bytes(shape), c = compare(engine, shape, HEROES), named = shape.see.reduce((n, r) => n + r.lit.length, 0);
  t.diagnostic("64 lamps, 80 segments: " + packedPoints(shape) + " points, " + size + " bytes, " + shape.reduced + ", " + shape.areas.length + " areas named " + named + " times; " + c.text);
  assert.equal(shape.reduced, "dropped");
  assert.ok(JSON.stringify(shape).length <= MAX_PACKED_BYTES && size < BOUND, size + " bytes");
  assert.equal(shape.see.length, 6);
  assert.equal(c.wrong, 0);
  assert.ok(c.coverage >= 0.9, "coverage " + c.coverage);
  assert.equal(JSON.stringify(make(config, HEROES).shape), JSON.stringify(shape));
  // one hero alone in the same room needs no reducing
  const alone = make(config, HEROES.slice(0, 1));
  assert.equal(alone.shape.reduced, undefined);
  assert.equal(compare(alone.engine, alone.shape, HEROES.slice(0, 1)).wrong, 0);
});

test("each lit area is read once for the shape, not once for each viewer", () => {
  const config = pillars(), engine = prepare(config, GRID);
  const seen = HEROES.map(v => engine.visibility(v)), distinct = new Set(seen.flatMap(v => v.illuminationMasks));
  assert.equal(distinct.size, 33, "the engine hands every viewer the same 30 lamp areas, and three their own disc");
  const points = list => list.reduce((n, poly) => n + poly.length, 0);
  const six = { polygons: 0, points: 0 }, one = { polygons: 0, points: 0 };
  sightShape({ engine, grid: GRID, viewers: HEROES, ambient: "dark", work: six });
  sightShape({ engine, grid: GRID, viewers: HEROES.slice(0, 1), ambient: "dark", work: one });
  assert.deepEqual(six, { polygons: 6 + 33, points: points(seen.map(v => v.losPolygon)) + points([...distinct]) });
  assert.deepEqual(one, { polygons: 1 + 30, points: seen[0].losPolygon.length + points(seen[0].illuminationMasks) });
  assert.ok(six.points < 1.3 * one.points, "six viewers are little more work than one: " + six.points + " and " + one.points);
  // a small shape is counted too, and is the plain form
  const small = { polygons: 0, points: 0 }, open = { ambient: "bright", walls: [], doors: [], windows: [], lights: [] };
  const s = sightShape({ engine: prepare(open, GRID), grid: GRID, viewers: HEROES, ambient: "bright", work: small });
  assert.equal(small.polygons, 6);
  assert.deepEqual(Object.keys(s), ["ambient", "see"]);
});

// A made-up engine: what it hands out is used as it is.
const ring = (cx, cy, r, n) => Array.from({ length: n }, (x, i) => p(cx + r * Math.cos(2 * Math.PI * i / n), cy + r * Math.sin(2 * Math.PI * i / n)));
const fake = (los, masks) => ({ visibility: () => ({ losPolygon: los, illuminationMasks: masks, singlePolygon: false, polygon: los }) });
const VIEWER = { position: p(0.1, 0.5), darkvisionFeet: 0 };

test("the plain form is used up to its point limit, the packed form from the next point on", () => {
  const square = n => [...Array.from({ length: n - 3 }, (x, i) => p(0.2 + 0.6 * i / (n - 3), 0.2)), p(0.8, 0.2), p(0.8, 0.8), p(0.2, 0.8)];
  const bright = los => ({ visibility: () => ({ losPolygon: los, illuminationMasks: null }) });
  const plain = sightShape({ engine: bright(square(MAX_POINTS)), grid: GRID, viewers: [VIEWER] });
  assert.deepEqual(Object.keys(plain), ["ambient", "see"]);
  assert.equal(plain.see[0].length, MAX_POINTS);
  const packed = sightShape({ engine: bright(square(MAX_POINTS + 1)), grid: GRID, viewers: [VIEWER] });
  assert.deepEqual(Object.keys(packed), ["ambient", "see", "areas"]);
  assert.deepEqual(packed.areas, []);
  // repeated points and points on a straight line between their neighbours are not sent: the four corners are
  assert.equal(packed.see.length, 1);
  assert.equal(packed.see[0].length, 4 * 5);
  const a = lattice(), b = lattice();
  draw(a.ctx, { shape: plain, width: 1, height: 1 });
  draw(b.ctx, { shape: packed, width: 1, height: 1 });
  assert.deepEqual(b.painted, a.painted, "and both are drawn the same");
  assert.equal(a.painted.reduce((n, v) => n + v, 0), N * N - 60 * 60);
  // no area at all is no region
  assert.deepEqual(sightShape({ engine: bright(Array.from({ length: MAX_POINTS + 1 }, () => p(0.5, 0.5))), grid: GRID, viewers: [VIEWER], ambient: "dim" }), { ambient: "dim", see: [], areas: [] });
  assert.throws(() => sightShape({ engine: bright([...square(MAX_POINTS), p(1.5, 0)]), grid: GRID, viewers: [VIEWER] }), /Invalid visibility coordinate/);
});

test("a lit area that cannot meet a viewer's line of sight is not in its list, and one no viewer can use is not sent", () => {
  const left = [p(0, 0), p(0.4, 0), p(0.4, 1), p(0, 1)], near = ring(0.2, 0.5, 0.1, 1200), far = ring(0.8, 0.5, 0.1, 1200);
  const shape = sightShape({ engine: fake(left, [far, near]), grid: GRID, viewers: [VIEWER, VIEWER], ambient: "dark" });
  assert.equal(shape.areas.length, 1);
  assert.deepEqual(shape.see.map(r => r.lit), [[0], [0]]);
  assert.equal(shape.see[0].los.length, 20);
  // only areas out of reach: nothing is seen
  assert.deepEqual(sightShape({ engine: fake(left, [far, far.slice(1)]), grid: GRID, viewers: [VIEWER], ambient: "dark" }), { ambient: "dark", see: [], areas: [] });
});

test("more than a shape may hold: the lit areas farthest from the viewer are left out, and it says so", () => {
  // 64 lit areas of 400 points in a row away from the viewer: twice what fits
  const los = [p(0, 0), p(1, 0), p(1, 1), p(0, 1)];
  const masks = Array.from({ length: 64 }, (x, i) => ring(0.12 + 0.012 * i, 0.5, 0.1, 400));
  const order = masks.map((m, i) => (i * 37) % 64), engine = fake(los, order.map(i => masks[i]));
  const shape = sightShape({ engine, grid: GRID, viewers: [VIEWER], ambient: "dark" });
  assert.deepEqual(Object.keys(shape), ["ambient", "see", "areas", "reduced"]);
  assert.equal(shape.reduced, "dropped");
  assert.ok(JSON.stringify(shape).length <= MAX_PACKED_BYTES && bytes(shape) < BOUND, bytes(shape) + " bytes");
  const kept = shape.areas.length;
  assert.ok(kept >= 25 && kept < 64, kept + " areas kept");
  assert.deepEqual(shape.see[0].lit, Array.from({ length: kept }, (x, i) => i));
  // the ones kept are the nearest, in the order the engine gave them
  const whole = masks.map(m => sightShape({ engine: fake(los, [m, ring(0.5, 0.5, 0.4, 2000)]), grid: GRID, viewers: [VIEWER], ambient: "dark" }).areas[0]);
  assert.deepEqual(shape.areas, order.filter(i => i < kept).map(i => whole[i]));
  assert.deepEqual(sightShape({ engine, grid: GRID, viewers: [VIEWER], ambient: "dark" }), shape);
  // with a second viewer at the far end, an area is sent while either still has it
  const two = sightShape({ engine, grid: GRID, viewers: [VIEWER, { position: p(0.95, 0.5), darkvisionFeet: 0 }], ambient: "dark" });
  assert.equal(two.reduced, "dropped");
  assert.ok(bytes(two) < BOUND);
  assert.ok(two.see.length === 2 && two.see.every(r => r.lit.length > 0));
  assert.ok(two.areas.includes(whole[0]) && two.areas.includes(whole[63]) && !two.areas.includes(whole[32]));
  // lines of sight alone too many: whole regions are left out, never an error
  const big = { visibility: () => ({ losPolygon: ring(0.5, 0.5, 0.4, 5000), illuminationMasks: null }) };
  const most = sightShape({ engine: big, grid: GRID, viewers: Array.from({ length: 6 }, () => VIEWER) });
  assert.equal(most.reduced, "dropped");
  assert.ok(most.see.length >= 1 && most.see.length < 6 && bytes(most) < BOUND);
});

test("a packed shape that is not what it should be is refused by the drawing", () => {
  const l = lattice(), good = sightShape({ engine: fake([p(0, 0), p(1, 0), p(1, 1), p(0, 1)], [ring(0.5, 0.5, 0.2, 2000)]), grid: GRID, viewers: [VIEWER], ambient: "dark" });
  draw(l.ctx, { shape: good, width: 1, height: 1 });
  assert.equal(l.painted[N * N / 2 + N / 2], 0);
  assert.equal(l.painted[0], 1);
  for (const bad of [{ ...good, areas: [] }, { ...good, areas: ["AAAA"] }, { ...good, areas: ["AAAA!AAAAAAAAAA"] }, { ...good, areas: ["_____AAAAAAAAAA"] }, { ...good, see: [{ los: good.see[0].los, lit: [0.5] }] }, { ...good, see: [{ los: 7, lit: [0] }] }])
    assert.throws(() => draw(lattice().ctx, { shape: bad, width: 1, height: 1 }), /Invalid/);
});
