"use strict";
// What the DM's drawing page (map-builder.js) does with a press on the board: finds the thing there and makes the commands
// (engine/scene-commands.js) an edit is sent as. No page and no network, so the tests run it as it is.
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory(require("../engine/scene-geometry.js"), require("./scene-draw.js"));
  else root.MapBuilderCore = factory(root.SceneGeometry, root.SceneDraw);
})(typeof globalThis === "object" ? globalThis : this, function (Geometry, SceneDraw) {
  const T = Geometry.TICKS;
  const layerFor = { floor: "ground", prop: "furniture", wall: "structure", opening: "structure", light: "structure", terrain: "ground" };
  // the board as [columns, rows] of whole squares, in ticks
  const size = scene => [scene.grid.columns * T, scene.grid.rows * T];
  const within = (scene, p) => size(scene).map((max, i) => Math.min(max, Math.max(0, p[i])));

  function newId(scene, kind, random = Math.random) {
    const taken = new Set(scene.entities.map(e => e.id));
    for (;;) { const id = kind + "-" + Math.floor(random() * 36 ** 8).toString(36).padStart(8, "0"); if (!taken.has(id)) return id; }
  }
  // the layer a kind goes on: its own, or where a room from elsewhere has none, the first that is not locked
  function layerOf(scene, kind) {
    const own = scene.layers.find(l => l.id === layerFor[kind]);
    return (own || scene.layers.find(l => !l.locked) || scene.layers[0]).id;
  }
  // The kit an asset comes from is named in the drawing the first time one is used.
  function withKit(scene, kit, commands) {
    return scene.packRefs.some(p => p.id === kit.id) ? commands : [{ type: "setPacks", packRefs: [...scene.packRefs, { id: kit.id, version: kit.version }] }, ...commands];
  }
  const add = (scene, kind, fields, random) => ({ type: "addEntity", entity: { id: newId(scene, kind, random), kind, layerId: layerOf(scene, kind), ...fields } });

  // The rectangle of whole squares two presses span, or null.
  function rectangle(scene, a, b) {
    const [w, h] = size(scene), low = i => Math.max(0, Math.floor(Math.min(a[i], b[i]) / T) * T), high = (i, max) => Math.min(max, (Math.floor(Math.max(a[i], b[i]) / T) + 1) * T);
    const [x0, y0, x1, y1] = [low(0), low(1), high(0, w), high(1, h)];
    return x1 > x0 && y1 > y0 ? [[x0, y0], [x1, y0], [x1, y1], [x0, y1]] : null;
  }
  // Floor over a rectangle. Floors that would be wholly under it are taken away, so painting over never piles up.
  function fillFloor(scene, kit, assetId, points, random) {
    const [[x0, y0], , [x1, y1]] = points, layerId = layerOf(scene, "floor");
    const covered = scene.entities.filter(e => e.kind === "floor" && e.layerId === layerId && e.points.every(p => p[0] >= x0 && p[0] <= x1 && p[1] >= y0 && p[1] <= y1)).slice(0, 100);
    return withKit(scene, kit, [...covered.map(e => ({ type: "removeEntity", id: e.id })), add(scene, "floor", { points, material: kit.id + "/" + assetId }, random)]);
  }
  // A prop's middle so that it fills whole squares: on a crossing where it is an even number of squares wide, else mid-square.
  function propPlace(scene, point, squares, turn, free) {
    const s = SceneDraw.turned(squares, turn);
    if (free) return within(scene, point);
    return within(scene, point.map((v, i) => { const n = Math.max(1, Math.round(s[i])); return n % 2 ? (Math.floor(v / T) + 0.5) * T : Math.round(v / T) * T; }));
  }
  const placeProp = (scene, kit, asset, at, turn, random) => withKit(scene, kit, [add(scene, "prop", { asset: kit.id + "/" + asset.id, at, turn }, random)]);

  const nearLine = (p, a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], t = Math.min(1, Math.max(0, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy))); return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy); };
  function insideShape(p, points) {
    let inside = false;
    for (let i = 0, j = points.length - 1; i < points.length; j = i++) { const [xi, yi] = points[i], [xj, yj] = points[j]; if ((yi > p[1]) !== (yj > p[1]) && p[0] < (xj - xi) * (p[1] - yi) / (yj - yi) + xi) inside = !inside; }
    return inside;
  }
  // the corners round a thing, for hitting and for marking it. squaresOf(name): a prop's size
  function outline(scene, e, squaresOf) {
    if (e.kind === "floor" || e.kind === "terrain") return e.points;
    if (e.kind === "prop" || e.kind === "light") { const [w, h] = e.kind === "light" ? [.5, .5] : SceneDraw.turned(squaresOf(e.asset) || [1, 1], e.turn), [x, y] = e.at, a = w * T / 2, b = h * T / 2; return [[x - a, y - b], [x + a, y - b], [x + a, y + b], [x - a, y + b]]; }
    const wall = e.kind === "wall" ? e : scene.entities.find(w => w.id === e.parentId), at = t => Geometry.along(wall.a, wall.b, t);
    const [a, b] = e.kind === "wall" ? [e.a, e.b] : [at(e.offsetTicks), at(e.offsetTicks + e.widthTicks)], n = SceneDraw.WALL * T / 2 / Geometry.length(a, b), dx = (b[0] - a[0]) * n, dy = (b[1] - a[1]) * n;
    return [[a[0] - dx + dy, a[1] - dy - dx], [b[0] + dx + dy, b[1] + dy - dx], [b[0] + dx - dy, b[1] + dy + dx], [a[0] - dx - dy, a[1] - dy + dx]];
  }
  // The topmost thing at a point that is not on a locked layer, or null. reach: how near a wall counts, in ticks.
  function thingAt(scene, point, squaresOf, reach = T / 8) {
    const locked = new Set(scene.layers.filter(l => l.locked).map(l => l.id));
    return SceneDraw.painted(scene).reverse().find(e => {
      if (locked.has(e.layerId)) return false;
      if (e.kind === "wall") return nearLine(point, e.a, e.b) <= reach + SceneDraw.WALL * T / 2;
      if (e.kind === "opening") { const w = scene.entities.find(x => x.id === e.parentId); return nearLine(point, Geometry.along(w.a, w.b, e.offsetTicks), Geometry.along(w.a, w.b, e.offsetTicks + e.widthTicks)) <= reach + SceneDraw.WALL * T / 2; }
      return insideShape(point, outline(scene, e, squaresOf));
    }) || null;
  }
  // Moves a thing by whole ticks, kept on the board as one piece. A door moves with its wall, not by itself here. null: nothing to do.
  function move(scene, e, by) {
    const points = e.points || (e.at ? [e.at] : e.kind === "wall" ? [e.a, e.b] : null); if (!points) return null;
    const max = size(scene), [dx, dy] = by.map((d, i) => { const all = points.map(p => p[i]); return Math.min(max[i] - Math.max(...all), Math.max(-Math.min(...all), d)); });
    if (!dx && !dy) return null;
    const to = p => [p[0] + dx, p[1] + dy];
    return [{ type: "changeEntity", id: e.id, set: e.points ? { points: e.points.map(to) } : e.at ? { at: to(e.at) } : { a: to(e.a), b: to(e.b) } }];
  }
  const turn = e => e.kind === "prop" ? [{ type: "changeEntity", id: e.id, set: { turn: (e.turn + 90) % 360 } }] : null;
  // with what hangs on it: a wall's doors and windows first
  const remove = (scene, e) => [...scene.entities.filter(o => o.kind === "opening" && o.parentId === e.id), e].map(x => ({ type: "removeEntity", id: x.id }));

  return Object.freeze({ newId, withKit, rectangle, fillFloor, propPlace, placeProp, outline, thingAt, move, turn, remove, within });
});
