"use strict";
// Draws a drawn room (engine/scene-model.js) on a canvas: for the DM's drawing page, and later for the picture a room is played on.
// The same drawing with the same art always gives the same picture. Nothing here reads the page or the network.
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory(require("../engine/scene-geometry.js"));
  else root.SceneDraw = factory(root.SceneGeometry);
})(typeof globalThis === "object" ? globalThis : this, function (Geometry) {
  const T = Geometry.TICKS, WALL = 0.25, PAPER = "#d9ccb0", INK = "#241a14", PLAIN = "#b9ad97"; // a wall is a quarter square thick
  // what lies under what, inside one layer
  const DEPTH = { floor: 0, path: 0, terrain: 1, zone: 1, prop: 2, wall: 3, opening: 4, light: 5, roof: 6 };

  // Where the board is on the canvas: `square` canvas pixels to a square, the picture's top left corner at 0, 0.
  function view(scene, square) {
    const g = scene.grid, space = Geometry.createSpace(g), k = square / space.calibration.squareSizePx, ox = space.calibration.offsetXPx * k, oy = space.calibration.offsetYPx * k;
    return { square, width: space.widthPx * k, height: space.heightPx * k, ox, oy, columns: g.columns, rows: g.rows,
      xy: p => [ox + p[0] * square / T, oy + p[1] * square / T], ticks: (x, y) => [Math.round((x - ox) * T / square), Math.round((y - oy) * T / square)] };
  }
  // the things in the order they are painted: by layer, then by what they are, then as they are listed
  // A drawing is never changed in place, so its order is worked out once; every caller gets a list of its own.
  const orders = new WeakMap();
  function painted(scene) { let list = orders.get(scene); if (!list) orders.set(scene, list = sorted(scene)); return list.slice(); }
  const names = new WeakMap(), thing = (scene, id) => { let m = names.get(scene); if (!m) names.set(scene, m = new Map(scene.entities.map(e => [e.id, e]))); return m.get(id); };
  function sorted(scene) {
    const order = new Map(scene.layers.map((l, i) => [l.id, [l.order, i]]));
    return scene.entities.map((e, i) => ({ e, i, l: order.get(e.layerId) })).sort((a, b) => a.l[0] - b.l[0] || a.l[1] - b.l[1] || DEPTH[a.e.kind] - DEPTH[b.e.kind] || a.i - b.i).map(x => x.e);
  }
  // a prop's width and height on the map in squares, as it is turned
  const turned = (squares, turn) => turn % 180 ? [squares[1], squares[0]] : squares;
  // the line through some canvas points, closed or not; smooth: rounded, through the middle of each side
  function trace(ctx, pts, closed, smooth) {
    const mid = (p, q) => [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2], n = pts.length; ctx.beginPath();
    if (!smooth || n < 3) { pts.forEach((p, i) => i ? ctx.lineTo(...p) : ctx.moveTo(...p)); if (closed) ctx.closePath(); return; }
    ctx.moveTo(...(closed ? mid(pts[n - 1], pts[0]) : pts[0]));
    for (let i = closed ? 0 : 1; i < (closed ? n : n - 1); i++) ctx.quadraticCurveTo(...pts[i], ...(closed || i < n - 2 ? mid(pts[i], pts[(i + 1) % n]) : pts[n - 1]));
    if (closed) ctx.closePath();
  }

  // art(name) gives { image, squares, width } or null while it is missing: then a plain shape stands in for it.
  // play: the picture players get. A secret door is plain wall in it, and any other door an empty doorway, as the game says whether it is open.
  // background: the picture under an imported grid. editing: also draw what only the DM sees (terrain, lights, grid).
  // window: [left, top, right, bottom] in canvas pixels: things wholly outside of it are passed over.
  // roofs: draw them too, whole in the picture players get and half see-through while editing. hidden: ids of layers left out.
  function draw(ctx, scene, { square, art = () => null, background = null, editing = false, play = false, grid = editing, roofs = editing, hidden = null, window: seen = null } = {}) {
    const v = view(scene, square), tile = (a, turn = 0, at = [v.ox, v.oy]) => {
      const p = ctx.createPattern(a.image, "repeat"), k = square * a.squares[0] / a.width, r = turn, c = Math.cos(r) * k, s = Math.sin(r) * k;
      p.setTransform({ a: c, b: s, c: -s, d: c, e: at[0], f: at[1] }); return p;
    };
    const outline = pts => { ctx.beginPath(); pts.forEach((p, i) => { const [x, y] = v.xy(p); if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y); }); ctx.closePath(); };
    // something lying along a wall, from a to b
    const along = (a, b, paint) => { const [x, y] = v.xy(a), [x2, y2] = v.xy(b); ctx.save(); ctx.translate(x, y); ctx.rotate(Math.atan2(y2 - y, x2 - x)); paint(Math.hypot(x2 - x, y2 - y), square * WALL); ctx.restore(); };
    // how far a thing may be painted beyond the points that say where it is
    const beyond = e => e.kind === "prop" ? (Math.hypot(...((art(e.asset) || {}).squares || [1, 1])) / 2 * (e.percent || 100) / 100) * square : e.kind === "path" ? e.widthTicks / 2 * square / T + 1 : square * WALL + 2;
    const outside = e => {
      const points = e.points || (e.at ? [e.at] : e.kind === "wall" ? [e.a, e.b] : null); if (!points) return false; let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
      for (const [x, y] of points) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; } const m = beyond(e), k = square / T; return v.ox + x1 * k + m < seen[0] || v.ox + x0 * k - m > seen[2] || v.oy + y1 * k + m < seen[1] || v.oy + y0 * k - m > seen[3];
    };
    ctx.save(); ctx.beginPath(); ctx.rect(0, 0, v.width, v.height); ctx.clip();
    ctx.fillStyle = PAPER; ctx.fillRect(0, 0, v.width, v.height);
    if (background) ctx.drawImage(background, 0, 0, v.width, v.height);
    const openings = new Map(); for (const e of scene.entities) if (e.kind === "opening" && !(play && e.secret)) { if (!openings.has(e.parentId)) openings.set(e.parentId, []); openings.get(e.parentId).push(e); }
    // Walls, doors and windows without art over a picture (from a Universal VTT file) are in the picture already: only the DM sees where they are.
    const bare = e => !!scene.background && !(e.kind === "opening" ? e.style || thing(scene, e.parentId).material : e.material);
    const line = (a, b, color) => { const [x, y] = v.xy(a), [x2, y2] = v.xy(b); ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x2, y2); for (const [w, c] of [[5, "rgba(0,0,0,.6)"], [2.5, color]]) { ctx.lineWidth = w; ctx.strokeStyle = c; ctx.stroke(); } };
    for (const e of painted(scene)) {
      if ((hidden && hidden.has(e.layerId)) || (seen && outside(e))) continue;
      if (e.kind === "floor" || (e.kind === "roof" && roofs)) {
        const a = art(e.material); trace(ctx, e.points.map(v.xy), true, e.smooth); ctx.globalAlpha = e.kind === "roof" && !play ? .7 : 1; ctx.fillStyle = a ? tile(a) : PLAIN; ctx.fill(); ctx.globalAlpha = 1;
        if (e.kind === "roof") { ctx.strokeStyle = INK; ctx.lineWidth = Math.max(1.5, square * .06); ctx.stroke(); }
      } else if (e.kind === "path") { const a = art(e.material); trace(ctx, e.points.map(v.xy), false, e.smooth); ctx.lineCap = ctx.lineJoin = "round"; ctx.lineWidth = e.widthTicks * square / T; ctx.strokeStyle = a ? tile(a) : PLAIN; ctx.stroke(); ctx.lineCap = "butt"; ctx.lineJoin = "miter"; }
      else if (e.kind === "prop") {
        const a = art(e.asset), [x, y] = v.xy(e.at), [w, h] = a ? a.squares : [1, 1];
        ctx.save(); ctx.translate(x, y); ctx.rotate(e.turn * Math.PI / 180); const big = (e.percent || 100) / 100; ctx.scale(e.mirror ? -big : big, big);
        if (a) ctx.drawImage(a.image, -w * square / 2, -h * square / 2, w * square, h * square);
        else { ctx.fillStyle = PLAIN; ctx.strokeStyle = INK; ctx.lineWidth = 1.5; ctx.fillRect(-square * .35, -square * .35, square * .7, square * .7); ctx.strokeRect(-square * .35, -square * .35, square * .7, square * .7); }
        ctx.restore();
      } else if ((e.kind === "wall" || e.kind === "opening") && bare(e)) {
        if (play) continue;
        if (e.kind === "wall") line(e.a, e.b, e.blocksSight === false ? "#f5a8b8" : "#ff5470");
        else { const w = thing(scene, e.parentId); line(...[e.offsetTicks, e.offsetTicks + e.widthTicks].map(t => Geometry.along(w.a, w.b, t)), e.type === "window" ? "#5fb8ff" : "#5fdc8c"); }
      } else if (e.kind === "wall") {
        const cuts = (openings.get(e.id) || []).sort((a, b) => a.offsetTicks - b.offsetTicks), whole = Geometry.length(e.a, e.b), a = e.material && art(e.material); let from = 0;
        const piece = (f, t) => { if (t > f) along(Geometry.along(e.a, e.b, f), Geometry.along(e.a, e.b, t), (long, thick) => {
          // at a wall's own ends it reaches half its thickness further, so two walls that meet make a whole corner
          const l = f === 0 ? thick / 2 : 0, r = t === whole ? thick / 2 : 0;
          if (a) { const p = ctx.createPattern(a.image, "repeat"), k = square * a.squares[0] / a.width; p.setTransform({ a: k, b: 0, c: 0, d: k, e: 0, f: -thick / 2 }); ctx.fillStyle = p; } else ctx.fillStyle = INK;
          ctx.globalAlpha = e.blocksSight === false ? 0.6 : 1; ctx.fillRect(-l, -thick / 2, long + l + r, thick);
        }); };
        for (const o of cuts) { piece(from, o.offsetTicks); from = o.offsetTicks + o.widthTicks; }
        piece(from, whole);
      } else if (e.kind === "opening") {
        if (play && e.secret) continue;
        const w = thing(scene, e.parentId), a = e.style && art(e.style), at = t => Geometry.along(w.a, w.b, t);
        along(at(e.offsetTicks), at(e.offsetTicks + e.widthTicks), (long, thick) => {
          if (play && e.type === "door") { ctx.fillStyle = "#3a2a1d"; ctx.fillRect(0, -thick / 2, long, thick); ctx.fillStyle = "#6d4c30"; for (const x of [0, long - thick / 2]) ctx.fillRect(x, -thick * .7, thick / 2, thick * 1.4); return; }
          if (a) return ctx.drawImage(a.image, 0, -thick / 2, long, thick);
          ctx.fillStyle = e.type === "window" ? "#9cc9d6" : "#94683f"; ctx.strokeStyle = INK; ctx.lineWidth = 1.5; ctx.fillRect(0, -thick * .3, long, thick * .6); ctx.strokeRect(0, -thick * .3, long, thick * .6);
        });
      } else if (editing && e.kind === "terrain") { outline(e.points); ctx.fillStyle = e.hazard ? "rgba(179,18,46,.28)" : "rgba(141,164,255,.28)"; ctx.fill(); ctx.setLineDash([6, 4]); ctx.strokeStyle = INK; ctx.lineWidth = 1; ctx.stroke(); ctx.setLineDash([]); }
      else if (editing && e.kind === "zone") { outline(e.points); ctx.fillStyle = { dry: "rgba(255,240,190,.3)", surface: "rgba(120,200,230,.3)", water: "rgba(30,110,190,.35)", space: "rgba(40,20,70,.4)" }[e.place]; ctx.fill(); ctx.setLineDash([2, 4]); ctx.strokeStyle = INK; ctx.lineWidth = 2; ctx.stroke(); ctx.setLineDash([]); }
      else if (editing && e.kind === "light") { const [x, y] = v.xy(e.at); ctx.beginPath(); ctx.arc(x, y, square * .16, 0, 7); ctx.fillStyle = "#ffe08a"; ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 1.5; ctx.stroke(); }
    }
    if (grid) {
      ctx.beginPath();
      for (let i = 0; i <= v.columns; i++) { const x = v.ox + i * square; ctx.moveTo(x, v.oy); ctx.lineTo(x, v.oy + v.rows * square); }
      for (let i = 0; i <= v.rows; i++) { const y = v.oy + i * square; ctx.moveTo(v.ox, y); ctx.lineTo(v.ox + v.columns * square, y); }
      ctx.strokeStyle = "rgba(0,0,0,.28)"; ctx.lineWidth = 1; ctx.stroke();
    }
    ctx.restore();
  }
  return Object.freeze({ WALL, view, painted, thing, turned, trace, draw });
});
