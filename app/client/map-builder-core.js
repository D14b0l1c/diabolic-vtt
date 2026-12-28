"use strict";
// What the DM's drawing page (map-builder.js) does with a press on the board: finds the thing there and makes the commands
// (engine/scene-commands.js) an edit is sent as. No page and no network, so the tests run it as it is.
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory(require("../engine/scene-geometry.js"), require("./scene-draw.js"));
  else root.MapBuilderCore = factory(root.SceneGeometry, root.SceneDraw);
})(typeof globalThis === "object" ? globalThis : this, function (Geometry, SceneDraw) {
  const T = Geometry.TICKS;
  const layerFor = { floor: "ground", path: "ground", roof: "roofs", prop: "furniture", wall: "structure", opening: "structure", light: "structure", terrain: "ground", zone: "ground" };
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
  // Roofs lie on a layer of their own, over everything, so that they can be put out of sight. It is made with the first one.
  const roofLayer = scene => scene.layers.some(l => l.id === "roofs") ? [] : [{ type: "addLayer", layer: { id: "roofs", order: Math.max(...scene.layers.map(l => l.order)) + 10, name: "Roofs" } }];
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
  // ----- free shapes, paths and the brush -----
  // what: "floor", "path" (with widthTicks) or "roof"; points: its corners
  function drawShape(scene, kit, assetId, what, points, { widthTicks = T, smooth } = {}, random) {
    const clean = points.map(p => within(scene, p.map(Math.round))).filter((p, i, all) => !i || p[0] !== all[i - 1][0] || p[1] !== all[i - 1][1]);
    if (clean.length > 2 && what !== "path" && clean[0].every((v, i) => v === clean[clean.length - 1][i])) clean.pop();
    if (clean.length < (what === "path" ? 2 : 3)) return null;
    const layer = what === "roof" ? roofLayer(scene) : [], c = add(scene, what, { points: clean.slice(0, 200), material: kit.id + "/" + assetId, ...(what === "path" ? { widthTicks } : {}), ...(smooth ? { smooth: true } : {}) }, random);
    if (what === "roof") c.entity.layerId = "roofs";
    return withKit(scene, kit, [...layer, c]);
  }
  // Fewer points for a line drawn by hand: those that lie nearer than `reach` to what is left of it go. At most `most` stay.
  function simplify(points, reach = T / 10, most = 200) {
    const keep = new Set([0, points.length - 1]), stack = [[0, points.length - 1]];
    while (stack.length) { const [i, j] = stack.pop(); let far = reach, at = -1; for (let k = i + 1; k < j; k++) { const d = points[i][0] === points[j][0] && points[i][1] === points[j][1] ? Math.hypot(points[k][0] - points[i][0], points[k][1] - points[i][1]) : nearLine(points[k], points[i], points[j]); if (d > far) { far = d; at = k; } } if (at > 0) { keep.add(at); stack.push([i, at], [at, j]); } }
    const out = points.filter((_, i) => keep.has(i)); return out.length > most ? simplify(points, reach * 2, most) : out;
  }
  // The places along a stroke where scattered things go, `apart` ticks from one another, none twice
  function along(points, apart) {
    const out = points.length ? [points[0]] : []; let last = points[0];
    for (const p of points) { let d; while ((d = Math.hypot(p[0] - last[0], p[1] - last[1])) >= apart) { last = last.map((v, i) => Math.round(v + (p[i] - v) * apart / d)); out.push(last); } }
    return out;
  }
  // Things strewn along a stroke, each turned and sized a little differently
  function scatter(scene, kit, asset, points, random = Math.random) {
    let s = scene; const out = [];
    for (const p of along(points, Math.max(...asset.squares) * T * .8).slice(0, 200)) {
      const at = within(scene, p.map(v => Math.round(v + (random() - .5) * T * .5))), c = add(s, "prop", { asset: kit.id + "/" + asset.id, at, turn: Math.floor(random() * 24) * 15, percent: 80 + Math.floor(random() * 9) * 5 }, random);
      out.push(c); s = { ...s, entities: [...s.entities, c.entity] };
    }
    return out.length ? withKit(scene, kit, out) : null;
  }
  // The corners of a thing that can be dragged, and how few it may have; null: it has none
  const corners = e => e.points ? { points: e.points, least: e.kind === "path" ? 2 : 3, most: ["terrain", "zone"].includes(e.kind) ? 32 : 200 } : e.kind === "wall" ? { points: [e.a, e.b], least: 2, most: 2 } : null;
  function moveCorner(scene, e, i, to) {
    const p = within(scene, to), c = corners(e); if (!c || c.points[i].every((v, k) => v === p[k])) return null;
    return [{ type: "changeEntity", id: e.id, set: e.kind === "wall" ? { [i ? "b" : "a"]: p } : { points: e.points.map((q, k) => k === i ? p : q) } }];
  }
  // a new corner after corner i
  function addCorner(scene, e, i, at) { const c = corners(e); return c && c.points.length < c.most ? [{ type: "changeEntity", id: e.id, set: { points: [...e.points.slice(0, i + 1), within(scene, at), ...e.points.slice(i + 1)] } }] : null; }
  function dropCorner(e, i) { const c = corners(e); return c && c.points.length > c.least ? [{ type: "changeEntity", id: e.id, set: { points: e.points.filter((_, k) => k !== i) } }] : null; }

  // A prop's middle so that it fills whole squares: on a crossing where it is an even number of squares wide, else mid-square.
  function propPlace(scene, point, squares, turn, free) {
    const s = SceneDraw.turned(squares, Math.round(turn / 90) * 90);
    if (free) return within(scene, point);
    return within(scene, point.map((v, i) => { const n = Math.max(1, Math.round(s[i])); return n % 2 ? (Math.floor(v / T) + 0.5) * T : Math.round(v / T) * T; }));
  }
  const placeProp = (scene, kit, asset, at, turn, random, more = {}) => withKit(scene, kit, [add(scene, "prop", { asset: kit.id + "/" + asset.id, at, turn, ...more }, random)]);

  const nearLine = (p, a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], t = Math.min(1, Math.max(0, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy))); return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy); };
  function insideShape(p, points) {
    let inside = false;
    for (let i = 0, j = points.length - 1; i < points.length; j = i++) { const [xi, yi] = points[i], [xj, yj] = points[j]; if ((yi > p[1]) !== (yj > p[1]) && p[0] < (xj - xi) * (p[1] - yi) / (yj - yi) + xi) inside = !inside; }
    return inside;
  }
  // the corners round a thing, for hitting and for marking it. squaresOf(name): a prop's size
  function outline(scene, e, squaresOf) {
    if (e.points) return e.points;
    if (e.kind === "prop" || e.kind === "light") {
      const [w, h] = (e.kind === "light" ? [.5, .5] : squaresOf(e.asset) || [1, 1]).map(n => n * (e.percent || 100) / 100), [x, y] = e.at, a = w * T / 2, b = h * T / 2, r = (e.turn || 0) * Math.PI / 180, c = Math.round(Math.cos(r) * 1e9) / 1e9, s = Math.round(Math.sin(r) * 1e9) / 1e9;
      const at = [[-a, -b], [a, -b], [a, b], [-a, b]].map(([p, q]) => [x + p * c - q * s, y + p * s + q * c]); return at;
    }
    const wall = e.kind === "wall" ? e : SceneDraw.thing(scene, e.parentId), at = t => Geometry.along(wall.a, wall.b, t);
    const [a, b] = e.kind === "wall" ? [e.a, e.b] : [at(e.offsetTicks), at(e.offsetTicks + e.widthTicks)], n = SceneDraw.WALL * T / 2 / Geometry.length(a, b), dx = (b[0] - a[0]) * n, dy = (b[1] - a[1]) * n;
    return [[a[0] - dx + dy, a[1] - dy - dx], [b[0] + dx + dy, b[1] + dy - dx], [b[0] + dx - dy, b[1] + dy + dx], [a[0] - dx - dy, a[1] - dy + dx]];
  }
  // The topmost thing at a point that is not on a locked layer, or null. reach: how near a wall counts, in ticks.
  function thingAt(scene, point, squaresOf, reach = T / 8, hidden = null) { // hidden: layers that are out of sight
    const locked = new Set(scene.layers.filter(l => l.locked).map(l => l.id));
    return SceneDraw.painted(scene).reverse().find(e => {
      if (locked.has(e.layerId) || (hidden && hidden.has(e.layerId))) return false;
      if (e.at) { const [w, h] = (e.kind === "prop" && squaresOf(e.asset)) || [1, 1], far = (w + h) * T / 2 * (e.percent || 100) / 100; if (Math.abs(point[0] - e.at[0]) > far || Math.abs(point[1] - e.at[1]) > far) return false; } // most things are nowhere near
      if (e.kind === "path") return e.points.some((p, i) => i && nearLine(point, e.points[i - 1], p) <= Math.max(reach, e.widthTicks / 2));
      if (e.kind === "wall") return nearLine(point, e.a, e.b) <= reach + SceneDraw.WALL * T / 2;
      if (e.kind === "opening") { const w = SceneDraw.thing(scene, e.parentId); return nearLine(point, Geometry.along(w.a, w.b, e.offsetTicks), Geometry.along(w.a, w.b, e.offsetTicks + e.widthTicks)) <= reach + SceneDraw.WALL * T / 2; }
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
  const turn = (e, by = 90) => e.kind === "prop" ? [{ type: "changeEntity", id: e.id, set: { turn: (e.turn + by + 360) % 360 } }] : null;

  // ----- several things at once: moved, turned, mirrored, copied, kept as a template -----
  // the things chosen, with the doors and windows of the walls among them; those alone in a wall that is not chosen stay where they are
  function together(scene, ids) { const on = new Set(ids), walls = new Set(scene.entities.filter(e => e.kind === "wall" && on.has(e.id)).map(e => e.id)); return scene.entities.filter(e => e.kind === "opening" ? walls.has(e.parentId) : on.has(e.id)); }
  const pointsOf = e => e.points || (e.at ? [e.at] : e.kind === "wall" ? [e.a, e.b] : []);
  function bounds(list) { const all = list.flatMap(pointsOf); return all.length ? [0, 1].map(i => [Math.min(...all.map(p => p[i])), Math.max(...all.map(p => p[i]))]) : null; }
  const placed = (e, f) => ({ ...e, ...(e.points ? { points: e.points.map(f) } : e.at ? { at: f(e.at) } : e.kind === "wall" ? { a: f(e.a), b: f(e.b) } : {}) });
  const SLOPE = { turn: { up: "right", right: "down", down: "left", left: "up" }, mirror: { left: "right", right: "left", up: "up", down: "down" } };
  // one thing turned a quarter clockwise ("turn") or with left and right changed ("mirror"), when f does that to its points
  function altered(e, how, f) {
    const out = placed(e, f);
    if (e.kind === "prop") { if (how === "turn") out.turn = (e.turn + 90) % 360; else { out.turn = (360 - e.turn) % 360; if (e.mirror) delete out.mirror; else out.mirror = true; } }
    if (e.slope) out.slope = { ...e.slope, toward: SLOPE[how][e.slope.toward] };
    if (e.blocks && how === "mirror") out.blocks = e.blocks === "left" ? "right" : "left";
    return out;
  }
  // what makes the drawing's things into `next`, those with the same ids
  const becomes = (scene, next) => { const was = new Map(scene.entities.map(e => [e.id, e])); return next.map(e => { const old = was.get(e.id), names = [...new Set([...Object.keys(e), ...Object.keys(old)])].filter(k => JSON.stringify(e[k]) !== JSON.stringify(old[k])), set = Object.fromEntries(names.filter(k => e[k] !== undefined).map(k => [k, e[k]])), unset = names.filter(k => e[k] === undefined); return names.length && { type: "changeEntity", id: e.id, ...(Object.keys(set).length ? { set } : {}), ...(unset.length ? { unset } : {}) }; }).filter(Boolean); };
  // brought back onto the board as one piece; null: it is larger than the board
  function onto(scene, list) {
    const b = bounds(list), max = size(scene); if (!b) return list; if (b.some(([lo, hi], i) => hi - lo > max[i])) return null;
    const by = b.map(([lo, hi], i) => lo < 0 ? -lo : hi > max[i] ? max[i] - hi : 0); return by.some(Boolean) ? list.map(e => placed(e, p => [p[0] + by[0], p[1] + by[1]])) : list;
  }
  function moveAll(scene, ids, by) {
    const list = together(scene, ids), b = bounds(list), max = size(scene); if (!b) return null;
    const [dx, dy] = by.map((d, i) => Math.min(max[i] - b[i][1], Math.max(-b[i][0], d))); if (!dx && !dy) return null;
    return becomes(scene, list.map(e => placed(e, p => [p[0] + dx, p[1] + dy])));
  }
  // how: "turn" or "mirror", about the middle of them all; kept on the squares
  function alterAll(scene, ids, how) {
    const list = together(scene, ids), b = bounds(list); if (!b) return null;
    const [x0, x1] = b[0], [y0, y1] = b[1], half = v => Math.trunc(v / T) * T, left = x0 + half((x1 - x0 - (y1 - y0)) / 2), top = y0 + half((y1 - y0 - (x1 - x0)) / 2);
    const next = onto(scene, list.map(e => altered(e, how, how === "mirror" ? p => [x0 + x1 - p[0], p[1]] : p => [left + (y1 - p[1]), top + (p[0] - x0)]))); if (!next) return null;
    const out = becomes(scene, next); return out.length ? out : null;
  }
  // The chosen things in places of their own, from 0, 0: { columns, rows, packRefs, entities }. null: there is nothing to keep.
  function template(scene, ids) {
    const list = together(scene, ids), b = bounds(list); if (!b) return null;
    const from = b.map(([lo]) => Math.floor(lo / T) * T), names = new Set(list.map(e => (e.material || e.asset || e.style || "").split("/")[0]));
    const have = new Set(list.map(e => e.id)), entities = list.map(e => { const c = placed(e, p => [p[0] - from[0], p[1] - from[1]]); if (c.onLevel && !have.has(c.onLevel)) delete c.onLevel; return c; });
    return { columns: Math.max(1, Math.ceil((b[0][1] - from[0]) / T)), rows: Math.max(1, Math.ceil((b[1][1] - from[1]) / T)), packRefs: scene.packRefs.filter(p => names.has(p.id)), entities };
  }
  // Puts a template with its top left corner at a crossing: new ids, with what they say of one another. Throws when the room uses
  // another version of a kit it needs, or it does not fit.
  function placeTemplate(scene, t, at, random) {
    const other = t.packRefs.find(p => scene.packRefs.some(q => q.id === p.id && q.version !== p.version)); if (other) throw new Error("This template needs the kit " + other.id + " " + other.version + ", and this room uses another version of it.");
    let s = scene; const ids = new Map(t.entities.map(e => { const id = newId(s, e.kind, random); s = { ...s, entities: [...s.entities, { id }] }; return [e.id, id]; })), commands = [], fresh = t.packRefs.filter(p => !scene.packRefs.some(q => q.id === p.id));
    const list = onto(scene, t.entities.map(e => placed(e, p => [p[0] + at[0], p[1] + at[1]]))); if (!list) throw new Error("That is larger than this room.");
    if (fresh.length) commands.push({ type: "setPacks", packRefs: [...scene.packRefs, ...fresh] });
    if (list.some(e => e.kind === "roof")) commands.push(...roofLayer(scene));
    const layers = new Set(scene.layers.map(l => l.id));
    for (const e of list) commands.push({ type: "addEntity", entity: { ...e, id: ids.get(e.id), layerId: layers.has(e.layerId) || (e.kind === "roof" && e.layerId === "roofs") ? e.layerId : layerOf(scene, e.kind), ...(e.parentId ? { parentId: ids.get(e.parentId) } : {}), ...(e.onLevel ? { onLevel: ids.get(e.onLevel) } : {}) } });
    return commands;
  }
  // a copy beside them, a square further right and down where there is room
  function duplicate(scene, ids, random) { const list = together(scene, ids), b = bounds(list), t = template(scene, ids), max = size(scene); return t && placeTemplate(scene, t, b.map(([lo, hi], i) => Math.floor(lo / T) * T + (hi + T <= max[i] ? T : lo >= T ? -T : 0)), random); }
  const removeAll = (scene, ids) => { const on = new Set(ids), gone = scene.entities.filter(e => on.has(e.id) || (e.kind === "opening" && on.has(e.parentId))); return gone.length ? [...gone.filter(e => e.kind === "opening"), ...gone.filter(e => e.kind !== "opening")].map(e => ({ type: "removeEntity", id: e.id })) : null; };
  // the things that lie wholly in a box, and are not on a locked or hidden layer
  function inBox(scene, a, b, squaresOf, hidden = null) {
    const lo = [0, 1].map(i => Math.min(a[i], b[i])), hi = [0, 1].map(i => Math.max(a[i], b[i])), off = new Set(scene.layers.filter(l => l.locked).map(l => l.id));
    return scene.entities.filter(e => e.kind !== "opening" && !off.has(e.layerId) && !(hidden && hidden.has(e.layerId)) && outline(scene, e, squaresOf).every(p => p.every((v, i) => v >= lo[i] && v <= hi[i]))).map(e => e.id);
  }
  // ----- walls, doors, windows, lights and areas -----
  const KINDS_OF_WALL = Object.freeze({ wall: {}, low: { heightFt: 3 }, railing: { blocksSight: false } });
  const LIGHTS = Object.freeze({ candle: [5, 10], torch: [20, 40], lantern: [30, 60] }); // bright and dim light in feet, as the 5e rules have them
  // The parts of a line from a to b where no wall runs yet, so that two rooms share the wall between them.
  function uncovered(scene, a, b) {
    const dx = b[0] - a[0], dy = b[1] - a[1], k = Math.abs(dx) >= Math.abs(dy) ? 0 : 1, d = b[k] - a[k]; if (!d) return [];
    const on = p => dx * (p[1] - a[1]) === dy * (p[0] - a[0]), part = p => (p[k] - a[k]) / d;
    const taken = scene.entities.filter(e => e.kind === "wall" && on(e.a) && on(e.b)).map(e => ({ from: part(e.a) < part(e.b) ? e.a : e.b, to: part(e.a) < part(e.b) ? e.b : e.a })).filter(t => part(t.to) > 0 && part(t.from) < 1).sort((x, y) => part(x.from) - part(y.from));
    const out = []; let at = a;
    for (const t of taken) { if (part(t.from) > part(at)) out.push([at, t.from]); if (part(t.to) > part(at)) at = t.to; }
    if (part(at) < 1) out.push([at, b]);
    return out;
  }
  // style: { kit, wall: an asset's id, kind: one of KINDS_OF_WALL }. null: there is a wall along all of it already.
  function wallLines(scene, lines, { kit, wall, kind = "wall" }, random) {
    const commands = []; let s = scene; // each new wall counts for the next
    for (const [a, b] of lines) for (const [from, to] of uncovered(s, a, b)) {
      const c = add(s, "wall", { a: from, b: to, ...(kit ? { material: kit.id + "/" + wall } : {}), ...KINDS_OF_WALL[kind] }, random);
      commands.push(c); s = { ...s, entities: [...s.entities, c.entity] };
    }
    return commands.length ? (kit ? withKit(scene, kit, commands) : commands) : null;
  }
  const drawWall = (scene, a, b, style, random) => wallLines(scene, [[a, b]], style, random);
  // Four walls round a rectangle of squares, with a floor in it when style.floor is one: an asset's id of the walls' kit, or { kit, a }.
  function drawRoom(scene, points, style, random) {
    const under = style.floor && style.floor.kit ? style.floor : { kit: style.kit, a: { id: style.floor } }, floor = style.floor ? fillFloor(scene, under.kit, under.a.id, points, random) : [], packs = floor.find(c => c.type === "setPacks");
    const walls = wallLines(packs ? { ...scene, packRefs: packs.packRefs } : scene, points.map((p, i) => [p, points[(i + 1) % 4]]), style, random) || [], all = [...floor, ...walls];
    return all.length ? all : null;
  }
  // The crossing nearest to a point, on the board
  const crossing = (scene, p) => within(scene, Geometry.snap(p));
  // Where a door or window goes for a press near a wall: { wall, offsetTicks, widthTicks } or null. One square wide, counted
  // along the wall in whole squares, and not over another.
  function openingPlace(scene, point, reach = T / 2) {
    let best = null;
    for (const e of scene.entities) if (e.kind === "wall") { const d = nearLine(point, e.a, e.b); if (d <= reach && (!best || d < best.d)) best = { e, d }; }
    if (!best) return null;
    const { e } = best, long = Geometry.length(e.a, e.b), widthTicks = Math.min(T, Math.floor(long)), t = ((point[0] - e.a[0]) * (e.b[0] - e.a[0]) + (point[1] - e.a[1]) * (e.b[1] - e.a[1])) / long;
    const offsetTicks = Math.max(0, Math.min(Math.floor(long) - widthTicks, Math.floor(t / T) * T));
    const free = !scene.entities.some(o => o.kind === "opening" && o.parentId === e.id && o.offsetTicks < offsetTicks + widthTicks && offsetTicks < o.offsetTicks + o.widthTicks);
    return free ? { wall: e, offsetTicks, widthTicks } : null;
  }
  function placeOpening(scene, place, type, kit, style, random) {
    const c = [add(scene, "opening", { parentId: place.wall.id, offsetTicks: place.offsetTicks, widthTicks: place.widthTicks, type, ...(kit ? { style: kit.id + "/" + style } : {}) }, random)];
    return kit ? withKit(scene, kit, c) : c;
  }
  const middle = (scene, p) => within(scene, p.map(v => (Math.floor(v / T) + 0.5) * T)).map((v, i) => Math.min(v, size(scene)[i] - T / 2));
  const placeLight = (scene, p, kind, random) => [add(scene, "light", { at: middle(scene, p), brightFt: LIGHTS[kind][0], dimFt: LIGHTS[kind][1] }, random)];
  // what an area does: { difficultTerrain, obscured, hazard, elevationFt }, at least one of them
  const placeArea = (scene, points, does, random) => [add(scene, "terrain", { points, ...does }, random)];
  // a part of the room that is otherwise than the rest: over what lies there already, so that the newest counts
  function placeZone(scene, points, place, random) {
    const box = pts => [0, 1].map(i => [Math.min(...pts.map(p => p[i])), Math.max(...pts.map(p => p[i]))]), mine = box(points);
    const under = scene.entities.filter(e => e.kind === "zone" && box(e.points).every(([lo, hi], i) => lo < mine[i][1] && mine[i][0] < hi)), priority = under.length ? Math.min(99, 1 + Math.max(...under.map(e => e.priority || 0))) : 0;
    return [add(scene, "zone", { points, place, ...(priority ? { priority } : {}) }, random)];
  }
  // Changes some fields; a value of undefined takes the field away. null: nothing changes.
  function change(e, fields) {
    const names = Object.keys(fields).filter(k => fields[k] !== e[k]); if (!names.length) return null;
    const set = Object.fromEntries(names.filter(k => fields[k] !== undefined).map(k => [k, fields[k]])), unset = names.filter(k => fields[k] === undefined);
    return [{ type: "changeEntity", id: e.id, ...(Object.keys(set).length ? { set } : {}), ...(unset.length ? { unset } : {}) }];
  }
  // What a room with these surroundings (engine/environment.js) begins with: its ground, a few shapes on it and a few things.
  // Art this server lacks is left out. null: there is none of it.
  function starter(scene, preset, kits, random) {
    const art = name => { const [k, id] = name.split("/"), kit = kits.find(x => x.id === k), a = kit && kit.assets.find(x => x.id === id); return a ? { kit, a } : null; };
    const max = size(scene), point = p => p.map((v, i) => Math.round(v / 100 * max[i] / T) * T), commands = []; let s = scene;
    const put = list => { for (const c of list) { commands.push(c); if (c.type === "setPacks") s = { ...s, packRefs: c.packRefs }; else if (c.type === "addEntity") s = { ...s, entities: [...s.entities, c.entity] }; } };
    const ground = art(preset.ground); if (ground) put(fillFloor(s, ground.kit, ground.a.id, rectangle(s, [0, 0], max.map(v => v - 1)), random));
    for (const [name, corners] of preset.shapes) { const x = art(name); if (x) put(withKit(s, x.kit, [add(s, "floor", { points: corners.map(point), material: name }, random)])); }
    for (const [name, x, y] of preset.things) {
      const p = art(name); if (!p) continue;
      const at = [x, y].map((v, i) => { const half = p.a.squares[i] * T / 2; return Math.max(half, Math.min(max[i] - half, v / 100 * max[i])); }); put(placeProp(s, p.kit, p.a, propPlace(s, at, p.a.squares, 0), 0, random));
    }
    return commands.length ? commands : null;
  }
  // with what hangs on it: a wall's doors and windows first
  const remove = (scene, e) => [...scene.entities.filter(o => o.kind === "opening" && o.parentId === e.id), e].map(x => ({ type: "removeEntity", id: x.id }));

  return Object.freeze({ drawShape, simplify, along, scatter, corners, moveCorner, addCorner, dropCorner, together, moveAll, alterAll, template, placeTemplate, duplicate, removeAll, inBox, layerFor, newId, withKit, rectangle, fillFloor, propPlace, placeProp, KINDS_OF_WALL, LIGHTS, uncovered, drawWall, drawRoom, crossing, openingPlace, placeOpening, middle, placeLight, placeArea, placeZone, starter, change, outline, thingAt, move, turn, remove, within });
});
