"use strict";
// Chance, noise and outlines for maps made by the computer (engine/map-generators.js). Pure, and in whole numbers throughout, so
// that the same seed gives the same map in every browser and on the server.
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.MapNoise = factory();
})(typeof globalThis === "object" ? globalThis : this, function () {
  const mix = h => { h = Math.imul(h ^ (h >>> 16), 0x85ebca6b); h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35); return (h ^ (h >>> 16)) >>> 0; };
  // one number, 0 to 2^32 - 1, out of whole numbers and words
  function hash(...parts) {
    let h = 0x811c9dc5;
    for (const p of parts) {
      if (typeof p === "string") for (let i = 0; i < p.length; i++) h = Math.imul(h ^ p.charCodeAt(i), 0x01000193);
      else h = mix(Math.imul(h, 31) + (p | 0));
      h = mix(h + 0x9e3779b9);
    }
    return h >>> 0;
  }
  // Numbers drawn one after another. What is drawn from one stream never changes what another gives.
  function stream(...parts) {
    let s = hash(...parts);
    const next = () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return (t ^ (t >>> 14)) >>> 0; };
    const int = n => Math.floor(next() * n / 4294967296); // 0 to n - 1
    return { int, between: (lo, hi) => lo + int(hi - lo + 1), chance: percent => int(100) < percent, pick: list => list[int(list.length)],
      shuffle(list) { const out = list.slice(); for (let i = out.length - 1; i > 0; i--) { const j = int(i + 1); [out[i], out[j]] = [out[j], out[i]]; } return out; } };
  }

  // Smooth noise, 0 to 65535, at x, y in 256ths of a lattice step. around: after so many steps to the right it begins again.
  function noise(seed, x, y, around = 0) {
    const xi = Math.floor(x / 256), yi = Math.floor(y / 256), ease = t => (t * t * (768 - 2 * t)) >> 16, u = ease(x - xi * 256), v = ease(y - yi * 256), col = i => around ? ((i % around) + around) % around : i;
    const at = (i, j) => hash(seed, col(i), j) >>> 16, a = at(xi, yi) * (256 - u) + at(xi + 1, yi) * u, b = at(xi, yi + 1) * (256 - u) + at(xi + 1, yi + 1) * u;
    return Math.floor((a * (256 - v) + b * v) / 65536);
  }
  // Several of them on one another, each finer and weaker
  function fractal(seed, x, y, octaves, around = 0) {
    let sum = 0, all = 0; for (let o = 0; o < octaves; o++) { const w = 1 << (octaves - 1 - o); sum += w * noise(hash(seed, o), x * (1 << o), y * (1 << o), around * (1 << o)); all += w; }
    return Math.floor(sum / all);
  }

  // ----- squares -----
  const SIDES = [[0, -1], [1, 0], [0, 1], [-1, 0]];
  // the pieces of what `is` says yes to, by sides that touch: lists of indexes, in the order of their first squares
  function pieces(w, h, is) {
    const seen = new Uint8Array(w * h), out = [];
    for (let i = 0; i < w * h; i++) {
      if (seen[i] || !is(i)) continue; const piece = [i]; seen[i] = 1;
      for (let n = 0; n < piece.length; n++) { const x = piece[n] % w, y = (piece[n] - x) / w; for (const [dx, dy] of SIDES) { const a = x + dx, b = y + dy, j = b * w + a; if (a >= 0 && b >= 0 && a < w && b < h && !seen[j] && is(j)) { seen[j] = 1; piece.push(j); } } }
      out.push(piece);
    }
    return out;
  }
  // The outlines of a set of squares (a Set of indexes, or a mask): lists of crossings [x, y]. The outer ones run clockwise on the
  // screen, those round a hole the other way. Squares that only touch at a corner are apart.
  function outlines(w, h, inside) {
    const from = new Map(), key = (x, y) => y * (w + 1) + x, on = (x, y) => x >= 0 && y >= 0 && x < w && y < h && inside(y * w + x);
    const edge = (x, y, a, b) => { const k = key(x, y); if (!from.has(k)) from.set(k, []); from.get(k).push([a, b]); };
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (on(x, y)) {
      if (!on(x, y - 1)) edge(x, y, x + 1, y); if (!on(x + 1, y)) edge(x + 1, y, x + 1, y + 1); if (!on(x, y + 1)) edge(x + 1, y + 1, x, y + 1); if (!on(x - 1, y)) edge(x, y + 1, x, y);
    }
    const loops = [];
    for (const [k, list] of from) while (list.length) {
      const loop = [], x0 = k % (w + 1), y0 = (k - x0) / (w + 1); let [x, y] = [x0, y0], dir = null;
      do {
        const ways = from.get(key(x, y)); let n = 0; // where two squares touch at a corner, turn right: round the same square
        if (ways.length > 1 && dir) n = Math.max(0, ways.findIndex(([a, b]) => dir[0] * (b - y) - dir[1] * (a - x) > 0));
        const [to] = ways.splice(n, 1), step = [to[0] - x, to[1] - y]; if (!dir || step[0] !== dir[0] || step[1] !== dir[1]) loop.push([x, y]); dir = step; [x, y] = to;
      } while (x !== x0 || y !== y0);
      if (dir[0] === Math.sign(loop[1][0] - loop[0][0]) && dir[1] === Math.sign(loop[1][1] - loop[0][1])) loop.shift(); // it began in the middle of a side
      loops.push(loop);
    }
    return loops;
  }
  const area = loop => loop.reduce((n, [x, y], i) => { const [a, b] = loop[(i + 1) % loop.length]; return n + x * b - a * y; }, 0); // twice the area; more than 0: an outer one
  // An outline through the middles of the squares' sides instead of round their corners, `unit` ticks to a square. On the
  // edge of the board the corners stay.
  function soften(loop, w, h, unit) {
    const out = [], edge = ([x, y]) => x === 0 || y === 0 || x === w || y === h;
    loop.forEach((p, i) => {
      const q = loop[(i + 1) % loop.length], n = Math.abs(q[0] - p[0]) + Math.abs(q[1] - p[1]), dx = Math.sign(q[0] - p[0]), dy = Math.sign(q[1] - p[1]);
      if (edge(p)) out.push([p[0] * unit, p[1] * unit]);
      for (let k = 0; k < n; k++) out.push([p[0] * unit + dx * (2 * k + 1) * unit / 2, p[1] * unit + dy * (2 * k + 1) * unit / 2]);
    });
    return out;
  }
  // Fewer corners: those nearer than `reach` to the line that is left go, and on until there are at most `most`. closed: its ends meet.
  function thin(points, reach, most = 200, closed = true) {
    if (points.length < 3) return points;
    let start = points;
    if (closed) { let far = 0, d = -1; points.forEach((p, i) => { const e = (p[0] - points[0][0]) ** 2 + (p[1] - points[0][1]) ** 2; if (e > d) { d = e; far = i; } }); start = [...points, points[0]]; const out = [...run(start.slice(0, far + 1), reach).slice(0, -1), ...run(start.slice(far), reach).slice(0, -1)]; return out.length > most ? thin(points, reach * 2, most) : out; }
    const out = run(start, reach); return out.length > most ? thin(points, reach * 2, most, false) : out;
  }
  function run(points, reach) {
    const keep = new Uint8Array(points.length), stack = [[0, points.length - 1]]; keep[0] = keep[points.length - 1] = 1;
    while (stack.length) {
      const [i, j] = stack.pop(), [ax, ay] = points[i], dx = points[j][0] - ax, dy = points[j][1] - ay, long = dx * dx + dy * dy; let best = -1, at = -1;
      for (let k = i + 1; k < j; k++) { const c = Math.abs(dx * (points[k][1] - ay) - dy * (points[k][0] - ax)); if (c > best) { best = c; at = k; } }
      if (at > 0 && best * best > reach * reach * long) { keep[at] = 1; stack.push([i, at], [at, j]); }
    }
    return points.filter((_, i) => keep[i]);
  }
  // Paints a board of levels (0, 1, 2 …, one to a square) as shapes on one another: put(level, loop, id) from the lowest up. A shape
  // of a level covers all higher ones in it, so that no gap shows between two. Level 0 is what is there already.
  function paint(w, h, levels, put) {
    const used = new Set(), name = (level, first) => { let id = level + "-" + first, n = 1; while (used.has(id)) id = level + "-" + first + "-" + ++n; used.add(id); return id; };
    const top = levels.reduce((a, b) => Math.max(a, b), 0);
    (function fill(region, level) {
      if (level > top) return;
      for (const piece of pieces(w, h, i => region[i] && levels[i] >= level)) {
        const mask = new Uint8Array(w * h); for (const i of piece) mask[i] = 1;
        const loops = outlines(w, h, i => mask[i]);
        for (const loop of loops) if (area(loop) > 0) put(level, loop, name(level, piece[0]));
        // what a hole holds: everything the shape does not reach from the edge of the board
        const holes = loops.filter(l => area(l) < 0);
        if (holes.length) {
          const open = new Uint8Array(w * h), todo = []; const see = i => { if (!mask[i] && !open[i]) { open[i] = 1; todo.push(i); } };
          for (let x = 0; x < w; x++) { see(x); see((h - 1) * w + x); } for (let y = 0; y < h; y++) { see(y * w); see(y * w + w - 1); }
          while (todo.length) { const i = todo.pop(), x = i % w, y = (i - x) / w; for (let b = Math.max(0, y - 1); b <= Math.min(h - 1, y + 1); b++) for (let a = Math.max(0, x - 1); a <= Math.min(w - 1, x + 1); a++) see(b * w + a); }
          for (const loop of holes) {
            const [x, y] = loop.reduce((a, b) => b[1] < a[1] || (b[1] === a[1] && b[0] < a[0]) ? b : a), first = y * w + x, hole = new Uint8Array(w * h), list = [first]; hole[first] = 1;
            for (let n = 0; n < list.length; n++) { const cx = list[n] % w, cy = (list[n] - cx) / w; for (let b = Math.max(0, cy - 1); b <= Math.min(h - 1, cy + 1); b++) for (let a = Math.max(0, cx - 1); a <= Math.min(w - 1, cx + 1); a++) { const j = b * w + a; if (!mask[j] && !open[j] && !hole[j]) { hole[j] = 1; list.push(j); } } }
            const low = list.reduce((m, i) => Math.min(m, levels[i]), top); put(low, loop.slice().reverse(), name(low, first)); fill(hole, low + 1);
          }
        }
        fill(mask, level + 1);
      }
    })(new Uint8Array(w * h).fill(1), 1);
  }

  // ----- ways -----
  // The cheapest way from any of `starts` to a square `goal` says yes to: a list of indexes from the start on, or null. cost(from, to)
  // is a whole number of at least 1, or 0 where one cannot go. Of two that cost the same always the same one is taken.
  function way(w, h, starts, goal, cost) {
    const best = new Float64Array(w * h).fill(Infinity), back = new Int32Array(w * h).fill(-1), heap = queue();
    for (const i of starts) { best[i] = 0; heap.push(0, i); }
    for (let top; (top = heap.pop());) {
      const [d, i] = top; if (d > best[i]) continue;
      if (goal(i)) { const out = [i]; for (let j = back[i]; j >= 0; j = back[j]) out.push(j); return out.reverse(); }
      const x = i % w, y = (i - x) / w;
      for (const [dx, dy] of SIDES) { const a = x + dx, b = y + dy; if (a < 0 || b < 0 || a >= w || b >= h) continue; const j = b * w + a, c = cost(i, j); if (c > 0 && d + c < best[j]) { best[j] = d + c; back[j] = i; heap.push(d + c, j); } }
    }
    return null;
  }
  // what is smallest comes first, and of equals the one with the smaller number
  function queue() {
    const a = [], less = (p, q) => p[0] < q[0] || (p[0] === q[0] && p[1] < q[1]);
    return {
      push(d, i) { let n = a.length; a.push([d, i]); while (n) { const up = (n - 1) >> 1; if (!less(a[n], a[up])) break; [a[n], a[up]] = [a[up], a[n]]; n = up; } },
      pop() { const top = a[0], last = a.pop(); if (a.length) { a[0] = last; for (let n = 0; ;) { let m = n; for (const c of [2 * n + 1, 2 * n + 2]) if (c < a.length && less(a[c], a[m])) m = c; if (m === n) break; [a[n], a[m]] = [a[m], a[n]]; n = m; } } return top; },
    };
  }

  return Object.freeze({ hash, stream, noise, fractal, SIDES, pieces, outlines, area, soften, thin, paint, way, queue });
});
