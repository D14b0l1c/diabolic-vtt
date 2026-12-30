"use strict";
// Maps made by the computer (docs/map-generators.md): from a number, the seed, and a few choices to ordinary things of a drawing
// (engine/scene-model.js), which the DM then edits like any other. The same seed and choices always give the same map. Pure: the
// page runs it in a worker, and what comes out is sent to the server as an edit like any other.
//   record: { generator, version, seed, params, things?, try?, parts?: [{ area: [x, y, w, h], seed, try? }], ... } as the drawing keeps it
// A part is an area made anew with a seed of its own, in which everything outside of it stays as it was.
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory(require("./map-noise.js"), require("./map-reach.js"), require("./scene-geometry.js"), require("./scene-model.js"), require("./scene-commands.js"), require("./environment.js"));
  else root.MapGenerators = factory(root.MapNoise, root.MapReach, root.SceneGeometry, root.SceneModel, root.SceneCommands, root.Environment);
})(typeof globalThis === "object" ? globalThis : this, function (Noise, Reach, Geometry, SceneModel, SceneCommands, Environment) {
  const T = Geometry.TICKS, TRIES = 24, MOST = 1000, { hash, stream } = Noise;
  const H = "harbor-kit/", X = "expedition-kit/";
  class GeneratorError extends Error { constructor(code, message) { super(message); this.name = "GeneratorError"; this.code = code; } }
  class Retry extends Error {} // this throw of the dice came to nothing: the next one is tried
  const again = why => { throw new Retry(why); };
  const range = (id, name, min, max, value) => ({ id, name, type: "number", min, max, value }), choice = (id, name, choices, value) => ({ id, name, type: "choice", choices, value }), flag = (id, name, value) => ({ id, name, type: "flag", value });

  // ----- what every generator works with -----
  function workbench(record, grid) {
    const w = grid.columns, h = grid.rows, parts = record.parts || [], out = [], ids = new Set(), base = hash(record.seed, record.try || 0), things = record.things || 0;
    const partSeed = parts.map(p => hash(p.seed, p.try || 0, "part")), holds = (p, x, y) => x >= p.area[0] && y >= p.area[1] && x < p.area[0] + p.area[2] && y < p.area[1] + p.area[3];
    const seedAt = (x, y) => { for (let n = parts.length - 1; n >= 0; n--) if (holds(parts[n], x, y)) return partSeed[n]; return base; };
    const clip = p => [Math.max(0, Math.min(w * T, p[0])), Math.max(0, Math.min(h * T, p[1]))];
    const bench = { w, h, p: record.params, parts, partSeed, base, holds, things, spots: [], must: [], notes: [], out, clip, size: 1, free: false,
      add(kind, id, layerId, fields) { id = "gen-" + id; if (ids.has(id)) throw new Error("Twice: " + id); ids.add(id); out.push({ id, kind, layerId, ...fields }); return id; },
      floor: (id, points, material, smooth) => bench.add("floor", id, "ground", { points: points.map(clip), material, ...(smooth ? { smooth: true } : {}) }),
      path: (id, points, material, widthTicks) => points.length > 1 && bench.add("path", id, "ground", { points: Noise.thin(points.map(clip), T / 4, 200, false), widthTicks, material, smooth: true }),
      prop: (id, asset, at, more) => bench.add("prop", id, "furniture", { at: clip(at), asset, ...more }),
      ground: material => bench.floor("ground", [[0, 0], [w * T, 0], [w * T, h * T], [0, h * T]], material),
      // the chance that belongs to a square: for what lies about ("decor") and for what is worth finding ("loot")
      luck: (name, x, y) => stream(seedAt(x, y), name, things, x, y),
      // what lies about: `at(x, y)` answers [percent, [assets]] or null for a square. At most about `cap` in all.
      strew(cap, at) {
        const share = Math.min(1000, Math.floor(1000 * cap * 12 / (w * h)));
        for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
          const what = at(x, y); if (!what) continue; const r = bench.luck("decor", x, y); if (r.int(100000) >= what[0] * share) continue;
          bench.prop("thing-" + x + "-" + y, r.pick(what[1]), [x * T + T / 4 + r.int(T / 2), y * T + T / 4 + r.int(T / 2)], { turn: r.int(24) * 15, percent: 70 + r.int(9) * 5 });
        }
      } };
    return bench;
  }
  const middle = ([x, y], unit = T) => [x * unit + unit / 2, y * unit + unit / 2];
  // Values of a board, blended over a few squares into the new ones of every part. make(seed, i): a value of square i
  function field(b, cells, make) {
    const { cw, ch, unit } = cells, out = new Int32Array(cw * ch); for (let i = 0; i < out.length; i++) out[i] = make(b.base, i);
    b.parts.forEach((p, n) => cells.inside(p, i => {
      const x = i % cw, y = (i - x) / cw, [ax, ay, aw, ah] = p.area.map(v => v / unit), far = Math.min(ax <= 0 ? 99 : x - ax, ay <= 0 ? 99 : y - ay, ax + aw >= b.w / unit ? 99 : ax + aw - 1 - x, ay + ah >= b.h / unit ? 99 : ay + ah - 1 - y), k = Math.max(0, Math.min(256, Math.floor(far * 80)));
      out[i] = Math.floor((out[i] * (256 - k) + make(b.partSeed[n], i) * k) / 256);
    }));
    return out;
  }
  // The board in cells of `unit` squares each
  function coarse(b, unit) {
    const cw = Math.ceil(b.w / unit), ch = Math.ceil(b.h / unit);
    return { cw, ch, unit, inside(p, each) { for (let y = 0; y < ch; y++) for (let x = 0; x < cw; x++) if (b.holds(p, x * unit, y * unit) && b.holds(p, Math.min(b.w, (x + 1) * unit) - 1, Math.min(b.h, (y + 1) * unit) - 1)) each(y * cw + x); } };
  }
  const near8 = (cw, ch, i, each) => { const x = i % cw, y = (i - x) / cw; for (let b = Math.max(0, y - 1); b <= Math.min(ch - 1, y + 1); b++) for (let a = Math.max(0, x - 1); a <= Math.min(cw - 1, x + 1); a++) if (a !== x || b !== y) each(b * cw + a); };
  const share = (values, percent) => { const s = Array.from(values).sort((a, b) => a - b); return s.length ? s[Math.min(s.length - 1, Math.floor(s.length * percent / 100))] : 0; }; // so many percent are smaller
  // Specks smaller than `least` cells become like what is round them. only: a mask of what may change
  function clean(cw, ch, levels, least, only) {
    const top = levels.reduce((a, b) => Math.max(a, b), 0);
    for (let k = 0; k <= top; k++) for (const piece of Noise.pieces(cw, ch, i => levels[i] === k)) {
      if (piece.length >= least || (only && piece.some(i => !only[i]))) continue;
      const round = new Map(); for (const i of piece) near8(cw, ch, i, j => { if (levels[j] !== k) round.set(levels[j], (round.get(levels[j]) || 0) + 1); });
      const [most] = [...round].sort((a, b) => b[1] - a[1] || a[0] - b[0])[0] || [k]; for (const i of piece) levels[i] = most;
    }
  }
  // Rounding a shape must not draw it away from the edge of the board: a corner there gets one close by on either side
  const edged = (b, points) => { const out = around(b, points); return out.length > 200 ? points : out; };
  const around = (b, points) => points.flatMap((p, i) => {
    if (p[0] !== 0 && p[1] !== 0 && p[0] !== b.w * T && p[1] !== b.h * T) return [p]; const near = q => { const dx = q[0] - p[0], dy = q[1] - p[1], far = Math.max(Math.abs(dx), Math.abs(dy)); return far < T / 4 ? [] : [[p[0] + Math.round(dx * T / 16 / far), p[1] + Math.round(dy * T / 16 / far)]]; };
    return [...near(points[(i + points.length - 1) % points.length]), p, ...near(points[(i + 1) % points.length])];
  });
  // Paints levels as smooth shapes, materials[level], and answers the shapes: [{ level, points, id }]
  function shapes(b, { cw, ch, unit }, levels, materials, name) {
    const out = [], U = unit * T;
    Noise.paint(cw, ch, levels, (level, loop, id) => { const points = Noise.thin(Noise.soften(loop, cw, ch, U), U / 4, 180).map(b.clip); if (points.length < 3) return; out.push({ level, points, id }); if (materials) b.floor(name + "-" + id, edged(b, points), materials[level], true); });
    return out;
  }
  // The same outline with few corners, none of its sides crossing another, as an area that counts in play needs it; or null
  function plain(points, most = 32) {
    for (let reach = T / 4, n = 0; n < 8; reach *= 2, n++) {
      const p = Noise.thin(points, reach, most); if (p.length < 3) return null; let clear = new Set(p.map(String)).size === p.length;
      for (let i = 0; i < p.length && clear; i++) for (let j = i + 1; j < p.length && clear; j++) {
        const a = p[i], c = p[(i + 1) % p.length], d = p[j], e = p[(j + 1) % p.length], cross = (q, r, s) => (r[0] - q[0]) * (s[1] - q[1]) - (r[1] - q[1]) * (s[0] - q[0]), within = (q, r, s) => cross(q, r, s) === 0 && Math.min(q[0], r[0]) <= s[0] && s[0] <= Math.max(q[0], r[0]) && Math.min(q[1], r[1]) <= s[1] && s[1] <= Math.max(q[1], r[1]);
        if (j === i + 1 || (i === 0 && j === p.length - 1)) { const [o, q, r] = j === i + 1 ? [a, c, e] : [d, a, c]; if (within(o, q, r) || within(q, r, o)) clear = false; continue; }
        if (within(a, c, d) || within(a, c, e) || within(d, e, a) || within(d, e, c) || ((cross(a, c, d) > 0) !== (cross(a, c, e) > 0) && (cross(d, e, a) > 0) !== (cross(d, e, c) > 0))) clear = false;
      }
      if (clear) return p;
    }
    return null;
  }
  // A way as cells, where a part of the board was made anew: what lay in it is led through it again, from where it comes in to where
  // it goes out. ends(i): where a way that ended in there may end now
  function reroute(cw, ch, line, mask, cost, ends, what) {
    let out = [];
    for (let i = 0; i < line.length;) {
      if (!mask[line[i]]) { out.push(line[i++]); continue; }
      let j = i; while (j < line.length && mask[line[j]]) j++;
      const from = i ? line[i - 1] : line[0], to = j < line.length ? line[j] : null, found = Noise.way(cw, ch, [from], k => to !== null ? k === to : mask[k] && ends(k), (a, c) => mask[c] || c === to ? cost(a, c) : 0);
      if (!found) again("no way for " + what + " through that area"); out = [...out, ...found.slice(i ? 1 : 0, to !== null ? -1 : undefined)]; i = j;
    }
    return out;
  }

  // ----- land and sea, seen from high above -----
  const LAND = [H + "deep-water", H + "shallows", H + "sand", H + "grass", X + "cave-rock", X + "snow"], [DEEP, SHALLOW, SAND, GRASS, ROCK, SNOW] = [0, 1, 2, 3, 4, 5];
  // base(c): what else is laid out once the land is there; anew(c, mask, cost): what a part made anew does to that
  function land(b, { steps, lift, seaShare, high, warmth, rivers, around = false, cliffs = false }, base = () => {}, anew = () => {}) {
    const c = coarse(b, Math.max(1, Math.ceil(Math.max(b.w, b.h) / 60))), { cw, ch } = c, n = cw * ch, wide = around ? steps : 0, at = (seed, name, i, octaves) => { const x = i % cw, y = (i - x) / cw; return Noise.fractal(hash(seed, name), Math.floor(x * 256 * steps / cw), Math.floor(y * 256 * steps / cw), octaves, wide); };
    const fields = k => { const some = { ...b, parts: b.parts.slice(0, k) }; return { height: field(some, c, (s, i) => at(s, "height", i, 4) + lift(i % cw, Math.floor(i / cw), cw, ch)), warm: field(some, c, (s, i) => (at(s, "warmth", i, 2) - 32768) >> 1), wet: field(some, c, (s, i) => at(s, "rain", i, 3)) }; };
    Object.assign(c, fields(0)); const level = c.level = new Uint8Array(n); c.isSea = i => level[i] <= SHALLOW; c.isLand = i => level[i] > SHALLOW;
    // the borders between sea, hills and snow are those of the board as it was made first, so that a part does not move them
    const sea = share(c.height, seaShare), dry = c.height.filter(v => v >= sea), under = c.height.filter(v => v < sea), rock = high > 0 ? share(dry, 100 - high) : Infinity, peak = high > 0 && !cliffs ? share(dry, 100 - high / 4) : Infinity, shelf = share(under, 60);
    const side = (i, each) => { const x = i % cw, y = (i - x) / cw; for (const [dx, dy] of Noise.SIDES) { let a = x + dx; const d = y + dy; if (around) a = (a + cw) % cw; if (a >= 0 && d >= 0 && a < cw && d < ch) each(d * cw + a); } };
    const kind = i => {
      const v = c.height[i]; if (v < sea) return v < shelf ? DEEP : SHALLOW;
      let shore = false, drop = 0; side(i, j => { if (c.height[j] < sea) shore = true; drop = Math.max(drop, Math.abs(v - c.height[j])); }); const heat = warmth(Math.floor(i / cw), ch) + c.warm[i] - ((v - sea) >> 1);
      return v >= peak || (heat < 12000 && !shore && !cliffs) ? SNOW : v >= rock || (cliffs && shore && drop > 3800) ? ROCK : shore || (heat > 42000 && c.wet[i] < 34000) ? SAND : GRASS;
    };
    for (let i = 0; i < n; i++) level[i] = kind(i); clean(cw, ch, level, 3);
    // rivers: from everywhere the way down to the sea (or, on dry land, off the board), out of hollows over their lowest rim
    const down = new Int32Array(n).fill(-1), seen = new Uint8Array(n), heap = Noise.queue(), ends = []; for (let i = 0; i < n; i++) if (c.isSea(i)) ends.push(i);
    if (!ends.length) for (let i = 0; i < n; i++) if (i % cw === 0 || i % cw === cw - 1 || i < cw || i >= n - cw) ends.push(i);
    const mouths = new Set(ends), hills = share(dry, 60); for (const i of ends) { seen[i] = 1; heap.push(c.isSea(i) ? 0 : c.height[i], i); }
    for (let top; (top = heap.pop());) side(top[1], j => { if (!seen[j]) { seen[j] = 1; down[j] = top[1]; heap.push(Math.max(top[0], c.height[j]), j); } });
    c.streams = []; c.river = new Set();
    for (const from of stream(b.base, "rivers").shuffle([...Array(n).keys()].filter(i => c.isLand(i) && !mouths.has(i) && c.height[i] >= hills))) {
      if (c.streams.length >= rivers) break; if (c.river.has(from)) continue; const line = [from]; let i = from; while (down[i] >= 0 && !c.river.has(i)) { i = down[i]; line.push(i); if (mouths.has(i)) break; }
      if (line.length < 5) continue; for (const j of line) c.river.add(j); c.streams.push(line);
    }
    base(c);
    b.parts.forEach((part, k) => {
      const mask = new Uint8Array(n); c.inside(part, i => { mask[i] = 1; }); Object.assign(c, fields(k + 1)); for (let i = 0; i < n; i++) if (mask[i]) level[i] = kind(i); clean(cw, ch, level, 3, mask);
      const old = c.streams; c.river = new Set(); c.streams = old.map(line => { const out = reroute(cw, ch, line, mask, (i, j) => 1 + Math.max(0, (c.height[j] - c.height[i]) >> 8), i => c.isSea(i) || c.river.has(i), "a river"); for (const i of out) c.river.add(i); return out; });
      anew(c, mask);
    });
    return c;
  }
  // a way over the board, in pieces where it leaves on one side and comes back on the other
  function lay(b, c, line, id, material, width) {
    const U = c.unit * T; let piece = [], n = 0; const put = () => { if (piece.length > 1) b.path(id + (n ? "-" + n : ""), piece, material, width); n++; piece = []; };
    for (const i of line) { const x = i % c.cw, p = [x, (i - x) / c.cw], last = piece[piece.length - 1], q = middle(p, U); if (last && Math.abs(last[0] - q[0]) > U * 2) put(); piece.push(q); } put();
  }
  const woods = (b, c, dense, cap) => b.strew(cap, (x, y) => { const i = Math.floor(y / c.unit) * c.cw + Math.floor(x / c.unit); if (c.river.has(i) || (c.taken && c.taken.has(i))) return null; return c.level[i] === GRASS ? c.wet[i] > 32500 ? [dense, [X + "pine"]] : [2, [H + "bush", H + "rock"]] : c.level[i] === ROCK ? [8, [H + "rock", X + "stalagmite"]] : c.level[i] === SNOW ? [4, [X + "pine", H + "rock"]] : null; });

  const CLIMATE = { mixed: "Cold at the top and bottom, hot between", cold: "Cold", mild: "Mild", hot: "Hot" };
  function continent(b) {
    const { p } = b, open = p.edges !== "land", warmth = (y, ch) => p.climate === "mixed" ? 58000 - Math.floor(Math.abs(2 * y + 1 - ch) * 52000 / ch) : { cold: 14000, mild: 32000, hot: 52000 }[p.climate];
    const c = land(b, { steps: { few: 2, some: 4, many: 7 }[p.lands], seaShare: 100 - p.land, high: p.mountains, rivers: p.rivers, around: p.edges === "around", warmth,
      lift(x, y, cw, ch) { if (!open) return 0; const m = Math.max(p.edges === "around" ? 0 : Math.floor(Math.abs(2 * x + 1 - cw) * 256 / cw), Math.floor(Math.abs(2 * y + 1 - ch) * 256 / ch)); return -Math.floor(m * m * m * 3 / 1280); } });
    b.ground(LAND[0]); shapes(b, c, c.level, LAND, "land");
    c.streams.forEach(line => lay(b, c, line, "river-" + line[0], LAND[SHALLOW], Math.max(T / 2, Math.floor(c.unit * T * 5 / 8))));
    woods(b, c, 14, 160); b.free = true;
  }

  const SIDE = { left: "Left", right: "Right", top: "Top", bottom: "Bottom" };
  function countryside(b) {
    const { p } = b, sea = p.sea, places = [], roads = [], cost = c => (i, j) => c.isLand(j) ? 4 + Math.floor(Math.abs(c.height[i] - c.height[j]) / 512) + (c.level[j] >= ROCK ? 10 : 0) + (c.river.has(j) ? 12 : 0) : 0;
    const c = land(b, { steps: 3, seaShare: sea === "none" ? 0 : 30, high: p.hills, rivers: p.rivers, cliffs: true, warmth: () => 30000,
      lift: (x, y, cw, ch) => sea === "none" ? 0 : (Math.floor(({ left: 2 * x + 1, right: 2 * cw - 2 * x - 1 }[sea] ?? 0) * 256 / (2 * cw)) + Math.floor(({ top: 2 * y + 1, bottom: 2 * ch - 2 * y - 1 }[sea] ?? 0) * 256 / (2 * ch)) - 128) * 220 }, land => {
      const { cw, ch } = land, main = Noise.pieces(cw, ch, land.isLand).sort((x, y) => y.length - x.length || x[0] - y[0])[0] || [], apart = Math.max(4, Math.floor(Math.min(cw, ch) / 3)), way = cost(land);
      const good = i => { const x = i % cw, y = (i - x) / cw; let ok = x > 1 && y > 1 && x < cw - 2 && y < ch - 2 && land.level[i] === GRASS && !land.river.has(i); if (ok) near8(cw, ch, i, j => { if (!land.isLand(j) || land.river.has(j)) ok = false; }); return ok; };
      for (const i of stream(b.base, "settlements").shuffle(main.filter(good))) { if (places.length >= p.settlements) break; if (places.every(j => Math.abs(i % cw - j % cw) + Math.abs(Math.floor(i / cw) - Math.floor(j / cw)) >= apart)) places.push(i); }
      if (places.length < p.settlements) b.notes.push("There was room for " + places.length + " of " + p.settlements + " settlements.");
      const road = new Set(places.slice(0, 1)), wanted = new Set(places.slice(1)), edge = i => { const x = i % cw, y = (i - x) / cw; return x === 0 || y === 0 || x === cw - 1 || y === ch - 1; }, from = () => [...road].sort((x, y) => x - y);
      while (wanted.size) { const line = Noise.way(cw, ch, from(), i => wanted.has(i), way); if (!line) again("water lies between two settlements"); for (const i of line) { road.add(i); wanted.delete(i); } roads.push(line); }
      if (places.length) { const out = Noise.way(cw, ch, from(), edge, way); if (!out) again("no road leads off the board"); roads.push(out); }
    }, (land, mask) => {
      if (places.some(i => !land.isLand(i))) again("a settlement would lie in the sea"); const { cw, ch } = land;
      roads.forEach((line, n) => { if (line.length > 1) roads[n] = reroute(cw, ch, line, mask, cost(land), i => i === line[line.length - 1], "a road"); });
    });
    const { cw, unit } = c, spot = i => [Math.min(b.w - 1, i % cw * unit + (unit >> 1)), Math.min(b.h - 1, Math.floor(i / cw) * unit + (unit >> 1))]; c.taken = new Set(roads.flat());
    b.ground(LAND[0]); shapes(b, c, c.level, LAND, "land");
    c.streams.forEach(line => lay(b, c, line, "river-" + line[0], LAND[SHALLOW], Math.max(T / 2, Math.floor(unit * T * 3 / 4))));
    roads.forEach((line, n) => {
      lay(b, c, line, "road-" + n, H + "dirt", Math.max(T / 2, Math.floor(unit * T / 2)));
      line.forEach((i, k) => { if (c.river.has(i) && k && k < line.length - 1) { const o = middle([i % cw, Math.floor(i / cw)], unit * T); b.path("bridge-" + n + "-" + i, [line[k - 1], i, line[k + 1]].map(j => middle([j % cw, Math.floor(j / cw)], unit * T).map((v, a) => Math.floor((v * 3 + o[a]) / 4))), H + "planks", Math.max(T / 2, Math.floor(unit * T * 5 / 8))); } });
    });
    places.forEach((i, n) => {
      const [mx, my] = middle([i % cw, Math.floor(i / cw)], unit * T), s = stream(b.base, "houses", i), z = Math.floor(unit * T * 3 / 8);
      s.shuffle([[-1, -1], [1, -1], [1, 1], [-1, 1], [0, -1], [0, 1]]).slice(0, 3 + s.int(3)).forEach(([dx, dy], k) => { const hx = mx + dx * unit * T * 3 / 4, hy = my + dy * unit * T * 3 / 4, half = z - s.int(z / 3 | 0); b.floor("house-" + n + "-" + k, [[hx - half, hy - z / 2], [hx + half, hy - z / 2], [hx + half, hy + z / 2], [hx - half, hy + z / 2]].map(q => q.map(Math.floor)), H + "tiles"); });
      near8(cw, c.ch, i, j => c.taken.add(j)); b.spots.push({ name: "Settlement " + (n + 1), at: spot(i), size: [1, 1] });
    });
    if (roads.length) b.spots.push({ name: "The road", at: spot(roads[roads.length - 1].slice(-1)[0]), size: [1, 1] });
    woods(b, c, 16, 160); b.free = true;
  }

  // ----- houses along two streets -----
  const rect = ([x, y, w, h]) => [[x, y], [x + w, y], [x + w, y + h], [x, y + h]].map(p => p.map(v => v * T));
  function town(b) {
    const { w, h, p } = b, r = stream(b.base, "layout"), m = p.wall ? 2 : 0; if (w < 20 || h < 16) throw new GeneratorError("TOO_SMALL", "A village needs a board of at least 20 x 16 squares.");
    const sx = Math.floor(w / 2) - 1 + r.between(-Math.floor(w / 12), Math.floor(w / 12)), sy = Math.floor(h / 2) - 1 + r.between(-Math.floor(h / 12), Math.floor(h / 12)), lots = [];
    const split = ([x, y, a, c], n) => {
      if (a < 7 || c < 7) return; const wide = a >= c, long = wide ? a : c;
      if (long >= 14 && n < 6) { const cut = 7 + r.int(long - 13); if (wide) { split([x, y, cut, c], n + 1); split([x + cut, y, a - cut, c], n + 1); } else { split([x, y, a, cut], n + 1); split([x, y + cut, a, c - cut], n + 1); } return; }
      lots.push([x, y, a, c]);
    };
    for (const q of [[m, m, sx - m, sy - m], [sx + 3, m, w - m - sx - 3, sy - m], [m, sy + 3, sx - m, h - m - sy - 3], [sx + 3, sy + 3, w - m - sx - 3, h - m - sy - 3]]) split(q, 0);
    let homes = r.shuffle(lots.map((_, i) => i)).slice(0, p.houses).map(i => ({ i, seed: hash(b.base, "house", i) }));
    if (homes.length < p.houses) b.notes.push("There was room for " + homes.length + " of " + p.houses + " houses.");
    b.parts.forEach((part, n) => { // the houses in a part are built anew, on other lots of it
      const own = i => { const [x, y, a, c] = lots[i]; return b.holds(part, x, y) && b.holds(part, x + a - 1, y + c - 1); }, gone = homes.filter(o => own(o.i)).length;
      homes = [...homes.filter(o => !own(o.i)), ...stream(b.partSeed[n], "lots").shuffle(lots.map((_, i) => i).filter(own)).slice(0, gone).map(i => ({ i, seed: hash(b.partSeed[n], "house", i) }))];
    });
    homes.sort((x, y) => x.i - y.i);
    b.ground(H + "grass"); const paved = p.wall ? H + "flagstones" : H + "dirt"; 
    const taken = new Uint8Array(w * h), street = (x, y) => (x >= sx && x < sx + 3) || (y >= sy && y < sy + 3), built = homes.map(({ i, seed }) => {
      const [x, y, a, c] = lots[i], s = stream(seed), hw = s.between(4, Math.min(8, a - 2)), hh = s.between(4, Math.min(7, c - 2)), hx = x + 1 + s.int(a - 1 - hw), hy = y + 1 + s.int(c - 1 - hh);
      for (let v = hy; v < hy + hh; v++) for (let u = hx; u < hx + hw; u++) taken[v * w + u] = 1;
      const right = x < sx ? 1 : -1, low = y < sy ? 1 : -1, toX = x < sx ? sx - hx - hw : hx - sx - 3, toY = y < sy ? sy - hy - hh : hy - sy - 3, side = toX <= toY ? (right > 0 ? 1 : 3) : (low > 0 ? 2 : 0);
      return { i, seed, s, box: [hx, hy, hw, hh], side, at: 1 + s.int((side % 2 ? hh : hw) - 2) };
    });
    for (const { i, seed, s, box, side, at } of built) {
      const [x, y, a, c] = box, pts = rect(box), wood = s.chance(60) ? H + "timber-wall" : H + "stone-wall"; b.floor("home-" + i, pts, H + "planks");
      const walls = pts.map((q, k) => b.add("wall", "home-" + i + "-w" + k, "structure", { a: q, b: pts[(k + 1) % 4], material: wood })), long = k => k % 2 ? c : a, along = (k, n) => k < 2 ? n : long(k) - 1 - n;
      b.add("opening", "home-" + i + "-door", "structure", { parentId: walls[side], offsetTicks: along(side, at) * T, widthTicks: T, type: "door", style: H + "oak-door", initialState: "closed" });
      const lit = (side + 1 + s.int(3)) % 4; b.add("opening", "home-" + i + "-window", "structure", { parentId: walls[lit], offsetTicks: (1 + s.int(long(lit) - 2)) * T, widthTicks: T, type: "window", style: H + "casement" });
      if (p.roofs) b.add("roof", "home-" + i + "-roof", "roofs", { points: pts, material: H + "tiles" });
      const inside = [[x + at, y], [x + a - 1, y + at], [x + at, y + c - 1], [x, y + at]][side], step = [[0, -1], [1, 0], [0, 1], [-1, 0]][side], out = [inside[0] + step[0], inside[1] + step[1]]; b.must.push(inside);
      const line = Noise.way(w, h, [out[1] * w + out[0]], j => street(j % w, Math.floor(j / w)), (_, j) => taken[j] || j % w < m || j % w >= w - m || j < m * w || j >= (h - m) * w ? 0 : 1);
      if (!line) again("a house cannot be reached from the street"); b.path("home-" + i + "-path", line.map(j => middle([j % w, Math.floor(j / w)])), H + "dirt", T * 5 / 8); for (const j of line) taken[j] = 2;
      furnish(b, "home-" + i, seed, box, [inside], [[H + "bed", 1, 2], [H + "table", 2, 1], [H + "barrel", 1, 1], [H + "crate", 1, 1], [H + "chair", 1, 1], [H + "bookshelf", 2, 1]], 2 + (a * c > 24 ? 2 : 0), 25);
    }
    b.floor("street-h", rect([0, sy, w, 3]), paved); b.floor("street-v", rect([sx, 0, 3, h]), paved);
    if (p.wall) {
      const q = rect([1, 1, w - 2, h - 2]), sides = q.map((s, k) => b.add("wall", "town-w" + k, "structure", { a: s, b: q[(k + 1) % 4], material: H + "stone-wall" }));
      [sx - 1, sy - 1, w - 2 - (sx - 1) - 3, h - 2 - (sy - 1) - 3].forEach((o, k) => b.add("opening", "gate-" + k, "structure", { parentId: sides[k], offsetTicks: o * T, widthTicks: 3 * T, type: "door", style: H + "iron-gate", initialState: "open" }));
    }
    const say = p.wall ? " gate" : " road"; b.spots.push({ name: "West" + say, at: [0, sy], size: [1, 3] }, { name: "North" + say, at: [sx, 0], size: [3, 1] }, { name: "East" + say, at: [w - 1, sy], size: [1, 3] }, { name: "South" + say, at: [sx, h - 1], size: [3, 1] });
    b.strew(70, (x, y) => taken[y * w + x] || street(x, y) || x < m || y < m || x >= w - m || y >= h - m ? null : [5, [X + "pine", H + "bush", H + "bush", H + "rock"]]);
  }
  // Things along the walls of a room, never before a door; and now and then a chest. doors: squares to keep free
  function furnish(b, id, seed, [x, y, w, h], doors, things, count, chest) {
    // what would stand before a door is left out, and nothing else changes for it
    const free = new Set(doors.flatMap(([a, c]) => [[a, c], [a + 1, c], [a - 1, c], [a, c + 1], [a, c - 1]].map(String))), taken = new Set(), luck = name => stream(seed, name, b.things, x, y), r = luck("decor"), l = luck("loot");
    const put = (s, name, [asset, tw, th]) => {
      for (let n = 0; n < 12; n++) {
        const turn = s.int(2) * 90, [a, c] = turn ? [th, tw] : [tw, th]; if (a > w || c > h) continue; const flat = s.int(2), px = flat ? x + s.int(w - a + 1) : s.int(2) ? x : x + w - a, py = flat ? s.int(2) ? y : y + h - c : y + s.int(h - c + 1), all = []; for (let v = 0; v < c; v++) for (let u = 0; u < a; u++) all.push([px + u, py + v].join());
        if (all.some(k => taken.has(k))) continue; for (const k of all) taken.add(k); if (!all.some(k => free.has(k))) b.prop(id + "-" + name, asset, [px * T + a * T / 2, py * T + c * T / 2], turn ? { turn } : {}); return;
      }
    };
    if (l.chance(chest)) put(l, "chest", [H + "chest", 1, 1]); r.shuffle(things).slice(0, count).forEach((t, n) => put(r, "f" + n, t));
  }

  // ----- rooms and corridors -----
  function dungeon(b) {
    const { w, h, p } = b, s = p.wide ? 2 : 1, r = stream(b.base, "layout"), cell = new Int16Array(w * h), doors = [], rooms = []; b.size = s; // cell: 0 rock, 1 corridor, 2 and more a room
    if (w < 16 || h < 14) throw new GeneratorError("TOO_SMALL", "A dungeon needs a board of at least 16 x 14 squares.");
    const free = ([x, y, a, c], ok) => { for (let v = y - s - 1; v < y + c + s + 1; v++) for (let u = x - s - 1; u < x + a + s + 1; u++) if (u >= 0 && v >= 0 && u < w && v < h && cell[v * w + u]) return false; return x > s && y > s && x + a < w - s && y + c < h - s && (!ok || ok(x, y, a, c)); };
    const dig = (rnd, count, seed, [ax, ay, aw, ah], ok) => { let made = 0; for (let n = 0; n < count * 60 && made < count; n++) { const a = rnd.between(4, Math.min(9, 3 + Math.floor(w / 6))), c = rnd.between(4, Math.min(8, 3 + Math.floor(h / 5))), box = [ax + rnd.int(Math.max(1, aw - a + 1)), ay + rnd.int(Math.max(1, ah - c + 1)), a, c]; if (!free(box, ok)) continue; made++; const id = rooms.length + 2; rooms.push({ id, box, seed }); fill(box, id); } return made; };
    const fill = ([x, y, a, c], v) => { for (let j = y; j < y + c; j++) for (let i = x; i < x + a; i++) cell[j * w + i] = v; };
    const made = dig(r, p.rooms, b.base, [0, 0, w, h]); if (made < 2) again("fewer than two rooms fit"); if (made < p.rooms) b.notes.push("There was room for " + made + " of " + p.rooms + " rooms.");
    const ways = r.shuffle(rooms.map((_, i) => i)).slice(0, Math.min(p.exits, rooms.length)).map(i => rooms[i].id);
    // where a corridor s squares wide with its top left square at i would lie flat against a room: [room, side, first crossing]
    const against = i => {
      const x = i % w, y = (i - x) / w, out = [], one = (u, v, du, dv) => { const id = u >= 0 && v >= 0 && u < w && v < h ? cell[v * w + u] : 0; if (id < 2) return 0; for (let n = 1; n < s; n++) if (cell[(v + dv * n) * w + u + du * n] !== id) return 0; return id; };
      for (const [side, u, v, du, dv] of [["h", x, y - 1, 1, 0], ["v", x + s, y, 0, 1], ["h", x, y + s, 1, 0], ["v", x - 1, y, 0, 1]]) { const id = one(u, v, du, dv); if (id) out.push({ id, dir: side, at: side === "h" ? [x, v < y ? y : y + s] : [u < x ? x : x + s, y] }); }
      return out.filter(d => doors.every(o => o.dir !== d.dir || o.at[d.dir === "h" ? 1 : 0] !== d.at[d.dir === "h" ? 1 : 0] || Math.abs(o.at[d.dir === "h" ? 0 : 1] - d.at[d.dir === "h" ? 0 : 1]) > s || same(o, d)));
    };
    const same = (o, d) => o.dir === d.dir && o.at[0] === d.at[0] && o.at[1] === d.at[1], cells = i => { const out = []; for (let v = 0; v < s; v++) for (let u = 0; u < s; u++) out.push(i + v * w + u); return out; };
    // Which rooms and corridors hang together, for one who is s squares wide: { room(id), way(i) } answer a number, way -1 where no
    // corridor of that width has its top left square; all: the numbers there are. A secret door joins nothing.
    function groups() {
      const g = new Int32Array(w * h).fill(-1), up = [], number = new Map(), find = i => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; }, lies = i => cell[i] === 1 && i % w + s <= w && i + (s - 1) * w < w * h && cells(i).every(j => cell[j] === 1);
      for (const o of rooms) { number.set(o.id, up.length); up.push(up.length); } for (const l of Noise.pieces(w, h, lies)) { for (const i of l) g[i] = up.length; up.push(up.length); }
      const beyond = i => cell[i] >= 2 ? number.get(cell[i]) : -1;
      for (const d of doors) if (!d.secret) { const [x, y] = d.at, i = y * w + x, back = d.dir === "h" ? w : 1, a = beyond(i - back) >= 0 ? beyond(i - back) : g[i - back * s], c = beyond(i) >= 0 ? beyond(i) : g[i]; if (a >= 0 && c >= 0) up[find(a)] = find(c); }
      return { room: id => find(number.get(id)), way: i => g[i] < 0 ? -1 : find(g[i]), all: new Set(up.map((_, i) => find(i))) };
    }
    // rock right beside a corridor: a second one there would only make it wider
    const beside = j => cells(j).some(k => cell[k] === 0 && [1, -1, w, -w].some(d => cell[k + d] === 1));
    // digs a corridor from what `from` says yes to, to what `to` does; false: there is no room for one
    function corridor(allowed, from, to, price, secret) {
      const can = i => { const x = i % w, y = (i - x) / w; return x >= 1 && y >= 1 && x + s < w && y + s < h && cells(i).every(j => cell[j] < 2 && (cell[j] === 1 || !allowed || allowed[j])); }, starts = [];
      for (let i = 0; i < w * h; i++) if (can(i) && (from(i, null) || against(i).some(d => from(null, d.id)))) starts.push(i);
      const line = Noise.way(w, h, starts, i => to(i, null) || against(i).some(d => to(null, d.id)), (_, j) => can(j) ? cells(j).every(k => cell[k] === 1) ? price[1] : price[0] + (beside(j) ? 4 : 0) : 0); if (!line) return false;
      const [a, z] = [line[0], line[line.length - 1]], d0 = from(a, null) ? null : against(a).find(d => from(null, d.id)), d1 = to(z, null) ? null : against(z).find(d => to(null, d.id) && !(d0 && a === z && same(d0, d)));
      for (const i of line) for (const j of cells(i)) cell[j] = 1;
      for (const d of [d0, d1]) { const there = d && doors.find(o => same(o, d)); if (there && !secret) delete there.secret; if (d && !there) doors.push({ dir: d.dir, at: d.at, ...(secret && d === d0 ? { secret: true } : {}) }); }
      return true;
    }
    const join = allowed => {
      for (let n = 0; n < 200; n++) {
        const g = groups(), home = g.room(rooms[0].id); if (g.all.size < 2) return;
        if (!corridor(allowed, (i, id) => id !== null ? g.room(id) === home : g.way(i) === home, (i, id) => id !== null ? g.room(id) !== home : g.way(i) >= 0 && g.way(i) !== home, [3, 1])) again("a room could not be reached");
      }
      again("a room could not be reached");
    };
    const loops = (rnd, count, allowed, list) => { for (let n = 0; n < count && list.length > 1; n++) { const a = rnd.pick(list), c = rnd.pick(list.filter(o => o !== a)); corridor(allowed, (i, id) => id === a.id, (i, id) => id === c.id, [2, 5], p.secrets); } };
    join(null); loops(r, Math.round(rooms.length * p.loops / 100), null, rooms);
    b.parts.forEach((part, n) => {
      const allowed = new Uint8Array(w * h), rnd = stream(b.partSeed[n], "layout"), [ax, ay, aw, ah] = part.area; for (let y = ay; y < ay + ah; y++) for (let x = ax; x < ax + aw; x++) allowed[y * w + x] = 1;
      const whole = ([x, y, a, c]) => x >= ax && y >= ay && x + a <= ax + aw && y + c <= ay + ah, gone = new Set(rooms.filter(o => whole(o.box) && !ways.includes(o.id)).map(o => o.id));
      // a wide corridor that the edge of the area cuts keeps its width there
      const rim = i => { const x = i % w, y = (i - x) / w; return s > 1 && ((x === ax && ax) || (y === ay && ay) || (x === ax + aw - 1 && ax + aw < w) || (y === ay + ah - 1 && ay + ah < h)); };
      for (let i = 0; i < w * h; i++) if (allowed[i] && ((cell[i] === 1 && !rim(i)) || gone.has(cell[i]))) cell[i] = 0;
      if (s > 1) for (let i = 0; i < w * h; i++) if (allowed[i] && cell[i] === 1 && ![0, 1, w, w + 1].some(k => cells(i - k).every(j => cell[j] === 1))) cell[i] = 0;
      rooms.splice(0, rooms.length, ...rooms.filter(o => !gone.has(o.id)));
      for (let i = doors.length - 1; i >= 0; i--) { const d = doors[i], [x, y] = d.at, sides = d.dir === "h" ? [(y - 1) * w + x, y * w + x] : [y * w + x - 1, y * w + x]; if (sides.some(k => !cell[k])) doors.splice(i, 1); }
      const top = Math.max(1, ...rooms.map(o => o.id)), before = rooms.length; while (rooms.length < top - 1) rooms.push(null); // new rooms get new numbers
      dig(rnd, Math.max(1, gone.size), b.partSeed[n], part.area, (x, y, a, c) => whole([x, y, a, c])); rooms.splice(0, rooms.length, ...rooms.filter(Boolean)); if (!rooms.length) again("no room fits in that area");
      join(allowed); loops(rnd, Math.round((rooms.length - before) * p.loops / 100), allowed, rooms.filter(o => whole(o.box)));
    });
    // drawn: the ground, corridors, rooms, then a wall wherever two different things meet
    b.ground(X + "cave-rock"); Noise.paint(w, h, Uint8Array.from(cell, v => v === 1 ? 1 : 0), (level, loop, id) => b.floor("hall-" + id, loop.length > 200 ? Noise.thin(loop.map(q => q.map(v => v * T)), 1, 200) : loop.map(q => q.map(v => v * T)), level ? H + "dirt" : X + "cave-rock"));
    const nameOf = o => o.box.slice(0, 2).join("-"); for (const o of rooms) b.floor("room-" + nameOf(o), rect(o.box), H + "flagstones");
    const walls = [], line = (dir, outer, inner, differs) => { for (let i = 1; i < outer; i++) for (let j = 0; j < inner; j++) if (differs(i, j)) { let k = j; while (k < inner && differs(i, k)) k++; const a = dir === "h" ? [j, i] : [i, j], z = dir === "h" ? [k, i] : [i, k]; walls.push({ dir, a, z, id: b.add("wall", "wall-" + dir + "-" + a.join("-"), "structure", { a: a.map(v => v * T), b: z.map(v => v * T), material: H + "stone-wall" }) }); j = k; } };
    line("h", h, w, (y, x) => cell[(y - 1) * w + x] !== cell[y * w + x]); line("v", w, h, (x, y) => cell[y * w + x - 1] !== cell[y * w + x]);
    for (const d of doors) { const k = d.dir === "h" ? 0 : 1, wall = walls.find(q => q.dir === d.dir && q.a[1 - k] === d.at[1 - k] && q.a[k] <= d.at[k] && q.z[k] >= d.at[k] + s); if (!wall) again("a door has no wall"); b.add("opening", "door-" + d.dir + "-" + d.at.join("-"), "structure", { parentId: wall.id, offsetTicks: (d.at[k] - wall.a[k]) * T, widthTicks: s * T, type: "door", style: H + "oak-door", initialState: "closed", ...(d.secret ? { secret: true } : {}) }); }
    const things = [[H + "table", 2, 1], [H + "barrel", 1, 1], [H + "crate", 1, 1], [H + "bookshelf", 2, 1], [H + "bed", 1, 2], [H + "pillar", 1, 1], [H + "chair", 1, 1]];
    rooms.forEach(o => {
      const [x, y, a, c] = o.box, name = "room-" + nameOf(o), near = doors.flatMap(d => { const [u, v] = d.at, out = []; for (let k = 0; k < s; k++) out.push(...(d.dir === "h" ? [[u + k, v - 1], [u + k, v]] : [[u - 1, v + k], [u, v + k]])); return out; }).filter(([u, v]) => u >= x && v >= y && u < x + a && v < y + c), way = ways.indexOf(o.id); b.must.push([x + (a >> 1), y + (c >> 1)]);
      if (way >= 0) { const at = [x + (a >> 1) - 1, y + (c >> 1) - 1]; b.prop("stairs-" + way, H + "stairs", [at[0] * T + T / 2, at[1] * T + T], {}); near.push(at, [at[0], at[1] + 1]); b.spots.push({ name: "Stairs " + (way + 1), at, size: [s, 2] }); }
      if (stream(o.seed, "light", b.things, x, y).int(100) < p.lit && !near.some(([u, v]) => v === y && Math.abs(u - x - (a >> 1)) < 2)) b.add("light", name + "-light", "structure", { at: [x * T + a * T / 2, y * T + T / 2], brightFt: 20, dimFt: 40 }) && b.prop(name + "-torch", H + "torch", [x * T + a * T / 2, y * T + T / 2]);
      furnish(b, name, o.seed, o.box, near, things, Math.min(5, Math.floor(a * c / 10)), 35);
    });
    b.spots.sort((q, z) => q.name < z.name ? -1 : 1); b.room = { environmentId: "building", ambient: "dark" };
  }

  // ----- caves and mines -----
  function cave(b) {
    const { p } = b, unit = Math.max(1, Math.ceil(Math.sqrt(b.w * b.h / 1500))), c = coarse(b, unit), { cw, ch } = c, n = cw * ch, U = unit * T; if (cw < 12 || ch < 10) throw new GeneratorError("TOO_SMALL", "A cave needs a board of at least 12 x 10 squares.");
    const rim = i => { const x = i % cw, y = (i - x) / cw; return x === 0 || y === 0 || x === cw - 1 || y === ch - 1; }, r = stream(b.base, "layout"), open = new Uint8Array(n), hard = (seed, i) => hash(seed, "rock", i) % 100 >= p.open;
    const smooth = only => { for (let k = 0; k < 4; k++) { const was = open.slice(); for (let i = 0; i < n; i++) { if (rim(i) || (only && !only[i])) continue; let rock = was[i] ? 0 : 1; near8(cw, ch, i, j => { if (!was[j]) rock++; }); open[i] = rock >= 5 ? 0 : 1; } } };
    const join = (allowed, keep) => {
      for (const piece of Noise.pieces(cw, ch, i => open[i])) if (piece.length < 6 && !piece.some(i => keep.has(i)) && (!allowed || piece.every(i => allowed[i]))) for (const i of piece) open[i] = 0;
      for (let k = 0; k < 200; k++) {
        const pieces = Noise.pieces(cw, ch, i => open[i]).sort((x, y) => y.length - x.length || x[0] - y[0]); if (!pieces.length) again("there was nothing but rock"); if (pieces.length < 2) return;
        const main = new Set(pieces[0]), line = Noise.way(cw, ch, pieces[0], i => open[i] && !main.has(i), (_, j) => open[j] ? 1 : (allowed && !allowed[j]) || (rim(j) && !keep.has(j)) ? 0 : 2 + (hash(b.base, "dig", j) & 1)); if (!line) again("two parts of the cave could not be joined"); for (const i of line) open[i] = 1;
      }
    };
    for (let i = 0; i < n; i++) open[i] = rim(i) || hard(b.base, i) ? 0 : 1; smooth(null);
    // ways in: a gap in the edge on each of some sides
    const mouths = r.shuffle([["West", y => y * cw, ch], ["North", x => x, cw], ["East", y => y * cw + cw - 1, ch], ["South", x => (ch - 1) * cw + x, cw]]).slice(0, p.exits).map(([name, at, long]) => ({ name, i: at(2 + r.int(long - 4)) })), keep = new Set(mouths.map(m => m.i)); for (const i of keep) open[i] = 1;
    join(null, keep);
    const cost = (_, j) => open[j] ? 1 + (hash(b.base, "track", j) & 1) : 0, far = () => { const m = mouths[0].i; let best = m, d = -1; for (let i = 0; i < n; i++) if (open[i] && !rim(i)) { const e = Math.abs(i % cw - m % cw) + Math.abs(Math.floor(i / cw) - Math.floor(m / cw)); if (e > d) { d = e; best = i; } } return best; }, deep = far();
    let track = p.mine ? Noise.way(cw, ch, [mouths[0].i], i => i === deep, cost) : null;
    // pools, where there is room on all sides
    const level = new Uint8Array(n), damp = (s, i) => Noise.fractal(hash(s, "water"), Math.floor(i % cw * 256 * 5 / cw), Math.floor(Math.floor(i / cw) * 256 * 5 / cw), 2), most = share(Array.from({ length: n }, (_, i) => damp(b.base, i)), 68);
    const pool = (seed, only) => {
      const on = new Set(track || []); for (let i = 0; i < n; i++) if (!only || only[i]) { level[i] = open[i]; if (!p.water || !open[i] || on.has(i) || keep.has(i) || i === deep || damp(seed, i) <= most) continue; let all = true; near8(cw, ch, i, j => { if (!open[j]) all = false; }); if (all) level[i] = 2; }
      for (const piece of Noise.pieces(cw, ch, i => level[i] === 2)) if (piece.length < 3 && (!only || piece.every(i => only[i]))) for (const i of piece) level[i] = 1;
    };
    pool(b.base, null);
    b.parts.forEach((part, k) => {
      const mask = new Uint8Array(n); c.inside(part, i => { mask[i] = 1; if (!rim(i)) open[i] = hard(b.partSeed[k], i) ? 0 : 1; }); smooth(mask); if (mask[deep]) { open[deep] = 1; keep.add(deep); } join(mask, keep);
      if (track) track = reroute(cw, ch, track, mask, cost, i => i === deep, "the track"); pool(b.partSeed[k], mask);
    });
    const line = new Set(track || []);
    b.ground(X + "cave-rock"); const pools = shapes(b, c, level, [X + "cave-rock", H + "dirt", H + "shallows"], "cave").filter(s => s.level === 2);
    pools.slice(0, 40).forEach(s => { const points = plain(s.points); if (points) b.add("terrain", "pool-" + s.id, "ground", { points, label: "Water", difficultTerrain: true }); });
    let count = 0; const W = b.w * T, HH = b.h * T, side = (q, z) => (q[0] === z[0] && (q[0] === 0 || q[0] === W)) || (q[1] === z[1] && (q[1] === 0 || q[1] === HH));
    for (const loop of Noise.outlines(cw, ch, i => open[i])) { const pts = Noise.thin(Noise.soften(loop, cw, ch, U), U * 3 / 10, 200).map(b.clip); pts.forEach((q, i) => { const z = pts[(i + 1) % pts.length]; if ((q[0] === z[0] && q[1] === z[1]) || side(q, z)) return; count++; b.add("wall", "rock-" + q.join("-") + "-" + z.join("-"), "structure", { a: q, b: z, material: X + "rock-wall" }); }); }
    if (count > 480) again("its walls had too many corners for the game");
    const at = i => middle([i % cw, Math.floor(i / cw)], U), sq = i => [Math.min(b.w - 1, i % cw * unit + (unit >> 1)), Math.min(b.h - 1, Math.floor(i / cw) * unit + (unit >> 1))];
    if (track && track.length > 2) { b.path("track", track.map(at), H + "planks", T / 2); track.forEach((i, k) => { if (k % 5 === 3 && k < track.length - 1) b.prop("prop-" + i, H + "pillar", [at(i)[0] + T * 3 / 8, at(i)[1] + T * 3 / 8], { percent: 50 }); }); b.prop("cart", X + "mine-cart", at(track[Math.floor(track.length * 2 / 3)])); }
    for (const m of mouths) { const x = m.i % cw * unit, y = Math.floor(m.i / cw) * unit, edge = { West: [0, y], North: [x, 0], East: [b.w - 1, y], South: [x, b.h - 1] }[m.name], len = [Math.min(unit, b.w - x), Math.min(unit, b.h - y)]; b.spots.push({ name: m.name + (p.mine ? " adit" : " mouth"), at: edge, size: m.name === "West" || m.name === "East" ? [1, len[1]] : [len[0], 1] }); }
    if (p.shaft) { b.prop("ladder", X + "ladder", middle(sq(deep))); b.spots.push({ name: "Ladder", at: sq(deep), size: [1, 1] }); }
    const roomy = new Uint8Array(n); for (let i = 0; i < n; i++) if (open[i] && !line.has(i) && i !== deep && !keep.has(i)) { let all = true; near8(cw, ch, i, j => { if (!open[j]) all = false; }); if (all) roomy[i] = 1; }
    for (let i = 0; i < n; i++) if (roomy[i]) b.must.push(sq(i));
    b.strew(110, (x, y) => { const i = Math.floor(y / unit) * cw + Math.floor(x / unit); return roomy[i] && level[i] === 1 ? [9, p.mine ? [H + "rock", H + "crate", X + "crystal", H + "barrel"] : [X + "stalagmite", X + "mushrooms", H + "rock", X + "crystal"]] : null; });
    b.room = { environmentId: p.mine ? "mine" : "cave", ambient: "dark" };
  }

  // ----- the sea and its bed: the same seed gives the bed that lies under the surface, with the same places to dive -----
  function ocean(b) {
    const { p } = b, c = coarse(b, Math.max(1, Math.ceil(Math.max(b.w, b.h) / 50))), { cw, ch, unit } = c, n = cw * ch, make = (s, i) => Noise.fractal(hash(s, "bed"), Math.floor(i % cw * 256 * 4 / cw), Math.floor(Math.floor(i / cw) * 256 * 4 / cw), 4);
    const first = field({ ...b, parts: [] }, c, make), low = p.trench ? share(first, p.trench) : -1, high = share(first, 100 - p.reef), kind = q => q < low ? 0 : q < high || !p.reef ? 1 : 2, level = Uint8Array.from(first, kind), bed = p.show === "bed"; clean(cw, ch, level, 4);
    b.parts.forEach((part, k) => { const now = field({ ...b, parts: b.parts.slice(0, k + 1) }, c, make), mask = new Uint8Array(n); c.inside(part, i => { mask[i] = 1; level[i] = kind(now[i]); }); clean(cw, ch, level, 4, mask); });
    b.ground(bed ? X + "deep-bed" : H + "deep-water");
    const seen = shapes(b, c, level, bed ? [X + "deep-bed", X + "sea-bed", H + "sand"] : null, "bed");
    if (bed) {
      const FT = [-30, 0, 15]; b.add("terrain", "bed-all", "ground", { points: rect([0, 0, b.w, b.h]), label: "Trench", elevationFt: FT[0] });
      seen.slice(0, 60).forEach(s => { const points = plain(s.points); if (points) b.add("terrain", "height-" + s.id, "ground", { points, label: ["Trench", "Sea bed", "Reef"][s.level], elevationFt: FT[s.level] }); });
    } else shapes(b, c, Uint8Array.from(level, q => q === 2 ? 1 : 0), [H + "deep-water", H + "shallows"], "reef");
    const r = stream(b.base, "dives"), places = [], apart = Math.max(3, Math.floor(Math.min(cw, ch) / 3)), base = Uint8Array.from(first, q => q < low ? 0 : 1); // where a part is made anew the dives stay
    for (const i of r.shuffle([...Array(n).keys()])) { const x = i % cw, y = Math.floor(i / cw); if (places.length >= p.dives) break; if (x > 0 && y > 0 && x < cw - 1 && y < ch - 1 && base[i] && places.every(j => Math.abs(x - j % cw) + Math.abs(y - Math.floor(j / cw)) >= apart)) places.push(i); }
    if (places.length < p.dives) again("there was no room for so many places to dive");
    const near = new Set(places); places.forEach((i, k) => { const at = [i % cw * unit + (unit >> 1), Math.floor(i / cw) * unit + (unit >> 1)].map((q, a) => Math.min(q, [b.w, b.h][a] - 1)); b.prop("dive-" + (k + 1), bed ? H + "rope" : H + "boat", middle(at), {}); b.spots.push({ name: (bed ? "Way up " : "Dive ") + (k + 1), at, size: [1, 1] }); near8(cw, ch, i, j => near.add(j)); });
    if (bed) b.strew(170, (x, y) => { const i = Math.floor(y / unit) * cw + Math.floor(x / unit); return near.has(i) ? null : level[i] === 2 ? [16, [X + "coral", X + "coral", X + "kelp"]] : level[i] === 1 ? [5, [X + "kelp", H + "rock"]] : [2, [X + "vent", H + "rock"]]; });
    b.free = true; b.room = { environmentId: bed ? "reef" : "sea-surface", ambient: "bright" };
  }

  // ----- islands in the sky, and rocks in empty space -----
  const COS = [1024, 946, 724, 392, 0, -392, -724, -946, -1024, -946, -724, -392, 0, 392, 724, 946], root = v => Math.floor(Math.sqrt(v)); // the square root is exact enough to be the same everywhere
  const blob = ([x, y], R, seed) => { const s = stream(seed, "shape"); return COS.map((k, i) => { const q = Math.floor(R * T * (72 + s.int(29)) / 100); return [Math.floor(x * T + q * k / 1024), Math.floor(y * T + q * COS[(i + 12) % 16] / 1024)]; }); };
  function sky(b) {
    const { w, h, p } = b, space = p.kind === "space", r = stream(b.base, "layout"), big = Math.max(3, Math.floor(Math.min(w, h) / 7)), least = space ? 1 : 3, pads = []; if (Math.min(w, h) < 16) throw new GeneratorError("TOO_SMALL", "Islands need a board of at least 16 x 16 squares.");
    // a landing place at the edge, with the way to it kept free
    if (space) for (const k of r.shuffle([0, 1, 2, 3]).slice(0, p.landings)) { const at = r.between(2, (k % 2 ? w : h) - 6), box = [...[[3, at], [at, 3], [w - 7, at], [at, h - 7]][k], 4, 4]; pads.push({ k, box, lane: [[0, at, 7, 4], [at, 0, 4, 7], [w - 7, at, 7, 4], [at, h - 7, 4, 7]][k] }); }
    for (let i = 0; i < pads.length; i++) for (let j = 0; j < i; j++) if (pads[i].lane.every((v, a) => a > 1 || (v < pads[j].lane[a] + pads[j].lane[a + 2] && pads[j].lane[a] < v + pads[i].lane[a + 2]))) again("two landing places lay on one another");
    const clear = (x, y, R, all) => x - R > 0 && y - R > 0 && x + R < w && y + R < h && all.every(o => (o.at[0] - x) ** 2 + (o.at[1] - y) ** 2 >= (o.R + R + 2) ** 2) && pads.every(({ lane: [a, c, u, v] }) => { const dx = Math.max(a - x, 0, x - a - u), dy = Math.max(c - y, 0, y - c - v); return dx * dx + dy * dy >= (R + 2) ** 2; });
    const place = (rnd, count, seed, [ax, ay, aw, ah], all, whole) => { const made = []; for (let n = 0; n < count * 80 && made.length < count; n++) { const R = rnd.between(least, Math.max(least, big - Math.floor(n / 40))), at = [ax + rnd.int(aw), ay + rnd.int(ah)]; if (whole && (at[0] - R < ax || at[1] - R < ay || at[0] + R > ax + aw || at[1] + R > ay + ah)) continue; if (clear(...at, R, [...all, ...made])) made.push({ at, R, seed: hash(seed, "island", ...at) }); } return made; };
    let isles = place(r, p.count, b.base, [0, 0, w, h], []); if (isles.length < 2) again("there was no room for two of them"); if (isles.length < p.count) b.notes.push("There was room for " + isles.length + " of " + p.count + ".");
    b.parts.forEach((part, n) => {
      const [ax, ay, aw, ah] = part.area, own = o => o.at[0] - o.R >= ax && o.at[1] - o.R >= ay && o.at[0] + o.R <= ax + aw && o.at[1] + o.R <= ay + ah;
      // islands stay where they are, so that the bridges to them still fit, and get another shape; rocks in space are strewn anew
      if (space) { const rest = isles.filter(o => !own(o)); isles = [...rest, ...place(stream(b.partSeed[n], "layout"), isles.length - rest.length, b.partSeed[n], part.area, rest, true)]; } else isles = isles.map(o => own(o) ? { ...o, seed: hash(b.partSeed[n], "island", ...o.at) } : o);
    });
    b.ground(space ? X + "stars" : X + "clouds"); const id = o => o.at.join("-"), walk = !space && p.bridges;
    if (!space) b.add("terrain", "open-sky", "ground", { points: rect([0, 0, w, h]), label: "Open sky", elevationFt: -200 });
    if (walk) { // the shortest bridges that join them all
      const on = new Set([0]); while (on.size < isles.length) {
        let best = null; for (const i of [...on].sort((x, y) => x - y)) isles.forEach((o, j) => { if (on.has(j)) return; const d = (o.at[0] - isles[i].at[0]) ** 2 + (o.at[1] - isles[i].at[1]) ** 2; if (!best || d < best[0]) best = [d, i, j]; }); on.add(best[2]);
        const [a, z] = [isles[best[1]], isles[best[2]]], [p0, p1] = [a, z].map(o => o.at.map(v => v * T)), dx = p1[0] - p0[0], dy = p1[1] - p0[1], long = root(dx * dx + dy * dy), nx = Math.floor(-dy * T * 5 / 4 / long), ny = Math.floor(dx * T * 5 / 4 / long), name = id(a) + "-" + id(z);
        b.add("path", "bridge-" + name, "ground", { points: [p0, p1], widthTicks: T * 5 / 2, material: H + "planks" }); b.add("terrain", "span-" + name, "ground", { points: [[p0[0] + nx, p0[1] + ny], [p1[0] + nx, p1[1] + ny], [p1[0] - nx, p1[1] - ny], [p0[0] - nx, p0[1] - ny]].map(b.clip), label: "Bridge", elevationFt: 0 });
      }
    }
    const holds = isles.map(o => ({ ...o, points: blob(o.at, o.R, o.seed) }));
    holds.forEach(o => { b.floor("isle-" + id(o), o.points, space ? X + "cave-rock" : H + "grass", !space); if (space) o.points.forEach((q, i) => b.add("wall", "rock-" + id(o) + "-" + i, "structure", { a: q, b: o.points[(i + 1) % 16], material: X + "rock-wall" })); else { b.add("terrain", "top-" + id(o), "ground", { points: o.points, label: "Island", elevationFt: walk ? 0 : [0, 0, 20, -20, 40][hash(o.seed, "height") % 5] }); b.must.push(o.at); } });
    if (space) pads.forEach(({ k, box }, i) => { const at = ["West", "North", "East", "South"][k]; b.floor("pad-" + i, rect(box), X + "deck-plates"); b.add("light", "beacon-" + i, "structure", { at: [(box[0] + 2) * T, (box[1] + 2) * T], brightFt: 30, dimFt: 60 }); b.spots.push({ name: at + " landing", at: box.slice(0, 2), size: [4, 4] }); });
    else holds.slice().sort((x, y) => y.R - x.R || x.at[0] - y.at[0]).slice(0, p.landings).forEach((o, i) => { const at = o.at.map(v => v - 1); b.floor("pad-" + i, rect([...at, 2, 2]), H + "flagstones"); b.spots.push({ name: "Landing " + (i + 1), at, size: [2, 2] }); });
    if (space) { const rnd = (x, y) => holds.some(o => (o.at[0] - x) ** 2 + (o.at[1] - y) ** 2 < (o.R + 2) ** 2) || pads.some(({ lane: [a, c, u, v] }) => x >= a - 1 && y >= c - 1 && x <= a + u && y <= c + v); b.strew(40, (x, y) => rnd(x, y) || !x || !y || x === w - 1 || y === h - 1 ? null : [2, [X + "asteroid"]]); }
    else b.strew(90, (x, y) => { const o = holds.find(q => (q.at[0] - x) ** 2 + (q.at[1] - y) ** 2 <= (q.R - 2) ** 2); return o && (o.at[0] - x) ** 2 + (o.at[1] - y) ** 2 > 5 ? [10, [H + "bush", H + "rock", X + "pine"]] : null; });
    b.free = !walk; b.room = { environmentId: space ? "open-space" : "cloud-island", ambient: "bright" };
  }

  const LIST = [
    { id: "land", version: 1, name: "Continent or islands", words: "A map to look at from high above: seas, coasts, mountains, deserts and rivers.", make: continent, params: [range("land", "Land, percent", 15, 85, 45), choice("lands", "How many lands", { few: "One or two large ones", some: "Several", many: "Many small ones" }, "some"), choice("edges", "At the edge", { sea: "Sea all round", land: "The land goes on", around: "Left and right meet, as on a globe" }, "sea"), choice("climate", "Climate", CLIMATE, "mixed"), range("mountains", "Mountains, percent of the land", 0, 50, 15), range("rivers", "Rivers", 0, 12, 5)] },
    { id: "coast", version: 1, name: "Coast or countryside", words: "Settlements with roads between them, rivers, hills, beaches and cliffs.", make: countryside, params: [choice("sea", "The sea is", { none: "Nowhere", ...SIDE }, "left"), range("settlements", "Settlements", 0, 8, 3), range("hills", "Hills, percent of the land", 0, 50, 15), range("rivers", "Rivers", 0, 6, 2)] },
    { id: "town", version: 1, name: "Village or town", words: "Houses with doors, windows and furniture along two streets.", make: town, params: [range("houses", "Houses", 2, 24, 8), flag("wall", "A wall with gates round it", false), flag("roofs", "Roofs, for a picture from outside", true)] },
    { id: "dungeon", version: 1, name: "Dungeon", words: "Rooms, corridors and doors. Every room can be reached.", make: dungeon, params: [range("rooms", "Rooms", 2, 24, 9), range("exits", "Stairs in and out", 1, 4, 2), range("loops", "Extra corridors, percent of the rooms", 0, 100, 30), flag("secrets", "The extra corridors have secret doors", false), flag("wide", "Wide enough for large creatures", false), range("lit", "Rooms with a torch, percent", 0, 100, 40)] },
    { id: "cave", version: 1, name: "Cave or mine", words: "Winding rock with ways in from the edge.", make: cave, params: [range("open", "Open space, percent", 45, 65, 56), range("exits", "Ways in", 1, 4, 2), flag("water", "Pools of water", true), flag("mine", "A mine, with a track and props", false), flag("shaft", "A ladder deep inside", false)] },
    { id: "ocean", version: 1, name: "Sea or sea bed", words: "Reefs, sea bed and trenches. Make the surface on one board and the bed on another with the same number: the places to dive are the same.", make: ocean, params: [choice("show", "Draw", { bed: "The sea bed", surface: "The surface" }, "bed"), range("reef", "Reef, percent", 0, 60, 30), range("trench", "Trench, percent", 0, 50, 15), range("dives", "Places to dive", 1, 6, 2)] },
    { id: "sky", version: 1, name: "Sky islands or asteroids", words: "Islands with bridges between them, or rocks in empty space with landing places.", make: sky, params: [choice("kind", "Where", { sky: "In the sky", space: "In empty space" }, "sky"), range("count", "How many", 2, 16, 7), flag("bridges", "Bridges between the islands", true), range("landings", "Landing places", 1, 3, 2)] },
  ];
  const of = id => LIST.find(g => g.id === id) || null;
  const bad = message => { throw new GeneratorError("BAD_CHOICE", message); };
  // The choices, checked, with what is left out as it is by default
  function choices(g, given = {}) {
    for (const k of Object.keys(given)) if (!g.params.some(q => q.id === k)) bad(g.name + " has no choice “" + String(k).slice(0, 40) + "”.");
    return Object.fromEntries(g.params.map(q => { const v = given[q.id] ?? q.value; if (q.type === "flag" ? typeof v !== "boolean" : q.type === "choice" ? !Object.prototype.hasOwnProperty.call(q.choices, v) : !Number.isInteger(v) || v < q.min || v > q.max) bad(q.name + (q.type === "number" ? " is a whole number from " + q.min + " to " + q.max + "." : ": that is not one of the choices.")); return [q.id, v]; }));
  }

  // The game works out what is seen from walls and lights together (engine/vision.js), so a map of many walls gets fewer lights
  function lamps(b) {
    const count = kind => b.out.filter(e => e.kind === kind), n = count("wall").length + count("opening").length * 2, lights = count("light"), most = n ? Math.floor(4500000 / ((8 * n + 156) * n)) - 2 : 64; if (n > 500 || most < 0) again("it had more walls than the game can play");
    if (lights.length <= Math.min(64, most)) return; const gone = new Set(lights.slice(Math.min(64, most)).flatMap(e => [e.id, e.id.replace(/-light$/, "-torch")])); b.out.splice(0, b.out.length, ...b.out.filter(e => !gone.has(e.id))); b.notes.push("With so many walls the game can play only " + Math.min(64, most) + " lights, so there are no more.");
  }
  // One throw: the things a record stands for, without looking whether all of it can be reached
  function draw(record, grid) {
    const g = of(record.generator); if (!g || g.version !== record.version) throw new GeneratorError("OTHER_VERSION", "This map was made by another version of Diabolic VTT.");
    const b = workbench(record, grid); g.make(b); if (b.out.length > MOST) again("it had more than " + MOST + " things"); lamps(b); return b;
  }
  const LAYERS = [{ id: "ground", order: 0 }, { id: "furniture", order: 10 }, { id: "structure", order: 20 }, { id: "roofs", order: 30, name: "Roofs" }];
  const packs = things => [...new Set(things.map(e => (e.material || e.asset || e.style || "").split("/")[0]).filter(Boolean))].sort();
  // those things as a drawing of their own, checked, so that every field is as a drawing has it
  const board = (b, grid) => SceneModel.validateScene({ schemaVersion: 1, boardId: "made", role: "tactical", grid: { columns: grid.columns, rows: grid.rows, feetPerSquare: 5, pixelsPerSquare: 16 }, frame: { datumId: "ground", originElevationFt: 0, axisSign: 1 }, packRefs: packs(b.out).map(id => ({ id, version: "1.0.0" })), layers: LAYERS, entities: b.out });
  function reached(scene, b) {
    if (!b.spots.length || (b.free && !b.must.length && b.spots.length < 2)) return; const seen = Reach.explore(scene, square(b.spots[0]), { size: b.size, free: b.free }), w = scene.grid.columns;
    for (const s of b.spots) if (!square(s).some(([x, y]) => seen[y * w + x])) again("“" + s.name + "” could not be reached");
    if (b.must.some(([x, y]) => ![[0, 0], [-1, 0], [0, -1], [-1, -1]].slice(0, b.size > 1 ? 4 : 1).some(([a, c]) => seen[(y + c) * w + x + a]))) again("a part of it could not be reached");
  }
  const square = s => { const out = []; for (let y = 0; y < s.size[1]; y++) for (let x = 0; x < s.size[0]; x++) out.push([s.at[0] + x, s.at[1] + y]); return out; };

  // What a drawing would become: { commands, scene, record, counts: { added, changed, removed, kept }, notes }, or a GeneratorError.
  // ask: { generator, seed, params, things? } for a whole map, or { area: [x, y, w, h], seed } or { things } for the map that is there.
  // What the DM changed, added or locked stays. kits: [{ id, version }]; progress(0 to 100).
  function propose(scene, ask, kits, progress = () => {}) {
    const old = scene.generated || null, grid = scene.grid, whole = ask.generator !== undefined, g = of(whole ? ask.generator : old && old.generator);
    if (!whole && !old) throw new GeneratorError("NOT_MADE", "This board has no map made by the computer yet."); if (!g) bad("There is no such kind of map."); if (grid.squareSizePx !== undefined) throw new GeneratorError("HAS_PICTURE", "A map can be made on an empty board, not over a picture.");
    const seedOk = v => Number.isInteger(v) && v >= 0 && v <= 4294967295 ? v : bad("The number of a map is a whole number from 0 to 4294967295."), same = old && of(old.generator) && of(old.generator).version === old.version; if (!whole && !same) throw new GeneratorError("OTHER_VERSION", "This map was made by another version of Diabolic VTT. It can be made anew as a whole.");
    const base = r => ({ generator: r.generator, version: r.version, seed: r.seed, params: r.params, ...(r.things ? { things: r.things } : {}), ...(r.try ? { try: r.try } : {}), ...(r.parts ? { parts: r.parts } : {}) });
    let next, last; // last(n): the record of throw n
    if (whole) { next = { generator: g.id, version: g.version, seed: seedOk(ask.seed), params: choices(g, ask.params), ...(ask.things ? { things: seedOk(ask.things) } : {}) }; last = n => ({ ...next, ...(n ? { try: n } : {}) }); }
    else if (ask.area) {
      const [x, y, a, c] = Array.isArray(ask.area) && ask.area.length === 4 && ask.area.every(Number.isInteger) ? ask.area : bad("An area is four whole numbers."); if (x < 0 || y < 0 || a < 6 || c < 6 || x + a > grid.columns || y + c > grid.rows) bad("The area has to lie on the board and be at least 6 x 6 squares."); if ((old.parts || []).length >= 20) throw new GeneratorError("TOO_MANY", "Twenty areas of this map were made anew already. Make a new map instead.");
      const seed = seedOk(ask.seed); last = n => ({ ...base(old), parts: [...(old.parts || []), { area: [x, y, a, c], seed, ...(n ? { try: n } : {}) }] });
    } else { next = { ...base(old), things: seedOk(ask.things) }; last = n => n ? null : next; }
    // what was made before, to tell it from what the DM did since
    const before = same ? board(draw(base(old), grid), grid).entities : scene.entities.filter(e => e.id.startsWith("gen-")); progress(10);
    let why = "";
    for (let n = 0; n < TRIES; n++) {
      const record = last(n); if (!record) break; progress(10 + Math.floor(80 * n / TRIES));
      try { const b = draw(record, grid), made = board(b, grid); reached(made, b); return merge(scene, before, made.entities, b, record, kits, whole); }
      catch (e) { if (e instanceof Retry) { why = e.message; continue; } throw e; }
    }
    throw new GeneratorError("NO_MAP", "No map came out that can be played: " + why + ". Try another number, " + (ask.area ? "a larger area" : "a larger board or fewer things") + ".");
  }
  // Brings what is made now into the drawing as it is: three sides, as the DM may have changed what was made before
  function merge(scene, before, made, b, record, kits, whole) {
    const same = (x, y) => JSON.stringify(x) === JSON.stringify(y), was = new Map(before.map(e => [e.id, e])), will = new Map(made.map(e => [e.id, e])), here = new Map(scene.entities.map(e => [e.id, e])), first = [], commands = [], counts = { added: 0, changed: 0, removed: 0, kept: 0 }, stays = new Set(), notes = b.notes.slice();
    const locked = new Set(scene.layers.filter(l => l.locked).map(l => l.id)), layers = new Set(scene.layers.map(l => l.id)), spare = (scene.layers.find(l => !l.locked) || scene.layers[0]).id, layer = id => layers.has(id) || id === "roofs" ? id : spare, put = e => ({ ...e, layerId: layer(e.layerId) });
    // walls that hold a door the DM put there, or changed, stay as they are with all that is in them
    for (const e of scene.entities) if (e.kind === "opening" && !(was.has(e.id) && same(e, put(was.get(e.id)))) && here.has(e.parentId)) stays.add(e.parentId);
    for (const e of scene.entities) { const o = was.get(e.id); if (!o) { if (will.has(e.id)) stays.add(e.id); } else if (!same(e, put(o)) || locked.has(e.layerId)) stays.add(e.id); }
    const holds = e => stays.has(e.id) || (e.kind === "opening" && stays.has(e.parentId));
    const refs = packs(made).filter(id => !scene.packRefs.some(p => p.id === id)); if (refs.length) first.push({ type: "setPacks", packRefs: [...scene.packRefs, ...refs.map(id => { const k = kits.find(x => x.id === id); if (!k) throw new GeneratorError("NO_KIT", "The pictures “" + id + "” are not on this server."); return { id, version: k.version }; })] });
    if (made.some(e => e.kind === "roof") && !layers.has("roofs")) first.push({ type: "addLayer", layer: { id: "roofs", order: Math.max(...scene.layers.map(l => l.order)) + 10, name: "Roofs" } });
    // out: what is not made any more (doors before their walls)
    const gone = scene.entities.filter(e => was.has(e.id) && !will.has(e.id)), out = gone.filter(e => !holds(e)); counts.kept += gone.length - out.length; counts.removed = out.length;
    for (const e of [...out.filter(e => e.kind === "opening"), ...out.filter(e => e.kind !== "opening")]) commands.push({ type: "removeEntity", id: e.id });
    const left = new Set(out.map(e => e.id)), order = scene.entities.filter(e => !left.has(e.id)).map(e => e.id); let at = 0, blocked = 0; // at: where the next thing goes, so that what lies under others goes on doing so
    for (const m of made) {
      const e = put(m), now = here.get(e.id);
      if (now) {
        if (!holds(now)) { const names = [...new Set([...Object.keys(e), ...Object.keys(now)])].filter(k => !same(e[k], now[k])); if (names.length) { const set = Object.fromEntries(names.filter(k => e[k] !== undefined).map(k => [k, e[k]])), unset = names.filter(k => e[k] === undefined); commands.push({ type: "changeEntity", id: e.id, ...(Object.keys(set).length ? { set } : {}), ...(unset.length ? { unset } : {}) }); counts.changed++; } } else if (!same(m, was.get(m.id))) counts.kept++;
        const i = order.indexOf(e.id); if (i >= at) at = i + 1; else if (!locked.has(now.layerId)) { order.splice(i, 1); order.splice(at - 1, 0, e.id); commands.push({ type: "orderEntity", id: e.id, index: at - 1 }); } continue;
      }
      if (was.has(e.id) && same(was.get(e.id), m)) continue; // the DM took it away
      if (locked.has(e.layerId)) { blocked++; continue; } if (e.kind === "opening" && (stays.has(e.parentId) || !order.includes(e.parentId))) continue;
      commands.push({ type: "addEntity", entity: e, index: at }); order.splice(at, 0, e.id); at++; counts.added++;
    }
    if (blocked) notes.push("A locked layer was left alone: " + blocked + " new things would have gone on it."); if (counts.kept) notes.push(counts.kept + (counts.kept === 1 ? " thing that you changed stays as it is." : " things that you changed stay as they are."));
    const generated = { ...record, size: b.size, free: b.free, spots: b.spots, packs: packs(made).map(id => scene.packRefs.find(p => p.id === id) || first[0].packRefs.find(p => p.id === id)) }, set = { generated }, place = whole && !scene.environmentId && b.room && Environment.of(b.room.environmentId);
    if (place) Object.assign(set, { environmentId: place.id, ambient: b.room.ambient, frame: Environment.frameOf(place) });
    const all = [...first, ...commands, { type: "changeRoom", set }]; if (all.length > SceneCommands.MAX_COMMANDS) throw new GeneratorError("TOO_MANY", "That would change more than " + SceneCommands.MAX_COMMANDS + " things at once. Remove some first, or choose a smaller area.");
    const done = SceneCommands.apply(scene, all).scene, lost = Reach.lost(done); for (const name of lost) notes.push("“" + name + "” can no longer be reached: something that you drew is in the way."); if (!commands.length) notes.push("Nothing changes.");
    return { commands: all, scene: done, record: done.generated, counts, notes, place: place ? place.name : "" };
  }

  return Object.freeze({ LIST: Object.freeze(LIST.map(({ make, ...g }) => Object.freeze(g))), of: id => { const g = of(id); return g ? { id: g.id, version: g.version, name: g.name, words: g.words, params: g.params } : null; }, GeneratorError, choices, propose });
});
