"use strict";
// Which squares of a drawn room (engine/scene-model.js) can be come to from a square, as a check of the drawing: from the middle of
// one square to the next, where no wall is between. Doors count as open, unless they are locked or secret. The game itself decides
// each step in play; this says early that a way in leads nowhere. Pure, for the page, its worker and the server.
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory(require("./scene-geometry.js"));
  else root.MapReach = factory(root.SceneGeometry);
})(typeof globalThis === "object" ? globalThis : this, function (Geometry) {
  const T = Geometry.TICKS, H = T / 2, STEP_FT = 5;
  const turn = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  const on = (a, b, p) => Math.min(a[0], b[0]) <= p[0] && p[0] <= Math.max(a[0], b[0]) && Math.min(a[1], b[1]) <= p[1] && p[1] <= Math.max(a[1], b[1]);
  function meet(a, b, c, d) {
    const p = turn(a, b, c), q = turn(a, b, d), r = turn(c, d, a), s = turn(c, d, b);
    if (((p > 0 && q < 0) || (p < 0 && q > 0)) && ((r > 0 && s < 0) || (r < 0 && s > 0))) return true;
    return (p === 0 && on(a, b, c)) || (q === 0 && on(a, b, d)) || (r === 0 && on(c, d, a)) || (s === 0 && on(c, d, b));
  }
  // the pieces of the walls that nobody walks through: [[a, b], ...]
  function barriers(scene) {
    const out = [], gaps = new Map();
    for (const e of scene.entities) if (e.kind === "opening" && e.type === "door" && !e.locked && !e.secret) gaps.set(e.parentId, [...(gaps.get(e.parentId) || []), e]);
    for (const w of scene.entities) {
      if (w.kind !== "wall" || w.blocksMovement === false) continue;
      let from = 0; const long = Geometry.length(w.a, w.b), piece = (s, t) => { if (t > s) out.push([Geometry.along(w.a, w.b, s), Geometry.along(w.a, w.b, t)]); };
      for (const o of (gaps.get(w.id) || []).sort((x, y) => x.offsetTicks - y.offsetTicks)) { piece(from, o.offsetTicks); from = o.offsetTicks + o.widthTicks; }
      piece(from, long);
    }
    return out;
  }
  function inside([x, y], points) {
    let yes = false;
    for (let i = 0, j = points.length - 1; i < points.length; j = i++) { const [a, b] = points[i], [c, d] = points[j]; if ((b > y) !== (d > y) && x < (c - a) * (y - b) / (d - b) + a) yes = !yes; }
    return yes;
  }
  // the height of the ground in the middle of each square, in feet: of two areas the later one counts, as in play
  function heights(scene) {
    const { columns: w, rows: h } = scene.grid, out = new Float64Array(w * h);
    for (const e of scene.entities) {
      if (e.kind !== "terrain" || (e.elevationFt === undefined && !e.slope)) continue;
      const xs = e.points.map(p => p[0]), ys = e.points.map(p => p[1]), [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
      const rise = { right: p => (p[0] - x0) / (x1 - x0), left: p => (x1 - p[0]) / (x1 - x0), down: p => (p[1] - y0) / (y1 - y0), up: p => (y1 - p[1]) / (y1 - y0) };
      for (let y = Math.max(0, Math.floor(y0 / T)); y < Math.min(h, Math.ceil(y1 / T)); y++) for (let x = Math.max(0, Math.floor(x0 / T)); x < Math.min(w, Math.ceil(x1 / T)); x++) {
        const p = [x * T + H, y * T + H]; if (inside(p, e.points)) out[y * w + x] = e.slope ? e.slope.fromFt + (e.slope.toFt - e.slope.fromFt) * rise[e.slope.toward](p) : e.elevationFt;
      }
    }
    return out;
  }
  // starts: squares [column, row]; size: how many squares across the one who goes is (its top left square is what counts);
  // free: it swims or flies, so that heights do not stop it. Answers a mask, 1 for each square it can stand on.
  function explore(scene, starts, { size = 1, free = false } = {}) {
    const { columns: w, rows: h } = scene.grid, walls = barriers(scene), high = free ? null : heights(scene), across = [], along = [];
    // the walls that could cut a step, by row (steps to the right) and by column (steps down)
    for (const s of walls) {
      const lo = i => Math.max(0, Math.floor(Math.min(s[0][i], s[1][i]) / T) - 1), hi = i => Math.floor(Math.max(s[0][i], s[1][i]) / T) + 1;
      for (let y = lo(1); y <= Math.min(h - 1, hi(1)); y++) (across[y] = across[y] || []).push(s); for (let x = lo(0); x <= Math.min(w - 1, hi(0)); x++) (along[x] = along[x] || []).push(s);
    }
    const middle = (x, y) => [x * T + H, y * T + H], memo = new Map();
    const step = (x, y, right) => { // from the middle of one square to the next
      const k = (y * w + x) * 2 + (right ? 1 : 0); if (memo.has(k)) return memo.get(k);
      const a = middle(x, y), b = right ? middle(x + 1, y) : middle(x, y + 1), clear = !((right ? across[y] : along[x]) || []).some(([p, q]) => meet(a, b, p, q)) && (free || Math.abs(high[y * w + x] - high[(right ? y : y + 1) * w + (right ? x + 1 : x)]) <= STEP_FT);
      memo.set(k, clear); return clear;
    };
    const fits = (x, y) => { if (x < 0 || y < 0 || x + size > w || y + size > h) return false; for (let b = 0; b < size; b++) for (let a = 0; a < size; a++) if ((a + 1 < size && !step(x + a, y + b, true)) || (b + 1 < size && !step(x + a, y + b, false))) return false; return true; };
    const seen = new Uint8Array(w * h), todo = []; for (const [x, y] of starts) if (fits(x, y) && !seen[y * w + x]) { seen[y * w + x] = 1; todo.push([x, y]); }
    while (todo.length) {
      const [x, y] = todo.pop();
      for (const [dx, dy] of [[1, 0], [0, 1], [-1, 0], [0, -1]]) {
        const a = x + dx, b = y + dy; if (!fits(a, b) || seen[b * w + a]) continue; let clear = true;
        for (let i = 0; i < size && clear; i++) clear = dx ? step(Math.min(x, a), y + i, true) && (size < 2 || step(Math.max(x, a) + size - 2, y + i, true)) : step(x + i, Math.min(y, b), false) && (size < 2 || step(x + i, Math.max(y, b) + size - 2, false));
        if (clear) { seen[b * w + a] = 1; todo.push([a, b]); }
      }
    }
    return seen;
  }
  // The ways in of a map made by the computer (scene.generated.spots) that cannot be come to from the first: their names
  function lost(scene) {
    const made = scene.generated, spots = made && made.spots || []; if (spots.length < 2) return [];
    const seen = explore(scene, squares(spots[0]), { size: made.size || 1, free: !!made.free }), w = scene.grid.columns;
    return spots.slice(1).filter(s => !squares(s).some(([x, y]) => seen[y * w + x])).map(s => s.name);
  }
  const squares = s => { const out = []; for (let y = 0; y < s.size[1]; y++) for (let x = 0; x < s.size[0]; x++) out.push([s.at[0] + x, s.at[1] + y]); return out; };

  return Object.freeze({ barriers, heights, explore, lost });
});
