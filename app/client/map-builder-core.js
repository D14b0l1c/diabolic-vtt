"use strict";
// What the DM's drawing page (map-builder.js) does with a press on the board: finds the thing there and makes the commands
// (engine/scene-commands.js) an edit is sent as. No page and no network, so the tests run it as it is.
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory(require("../engine/scene-geometry.js"), require("./scene-draw.js"));
  else root.MapBuilderCore = factory(root.SceneGeometry, root.SceneDraw);
})(typeof globalThis === "object" ? globalThis : this, function (Geometry, SceneDraw) {
  const T = Geometry.TICKS;
  const layerFor = { floor: "ground", prop: "furniture", wall: "structure", opening: "structure", light: "structure", terrain: "ground", zone: "ground" };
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
    if (e.kind === "floor" || e.kind === "terrain" || e.kind === "zone") return e.points;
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

  return Object.freeze({ newId, withKit, rectangle, fillFloor, propPlace, placeProp, KINDS_OF_WALL, LIGHTS, uncovered, drawWall, drawRoom, crossing, openingPlace, placeOpening, middle, placeLight, placeArea, placeZone, starter, change, outline, thingAt, move, turn, remove, within });
});
