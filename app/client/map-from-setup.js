// Diabolic VTT - the walls, doors, windows and lights that came with a picture (a Universal VTT file, read by map-import.js) as things of a
// drawing over that picture, so that the Map Builder can change them (docs/map-library.md). Pure: it gives the commands of one edit.
//   commands(scene, { walls, doors, windows, lights })   places are fractions of the picture, as in a room setup
// The things have no art: they are in the picture already, and scene-draw.js shows them to the DM only.
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory(require("../engine/scene-geometry.js")); else root.MapFromSetup = factory(root.SceneGeometry);
})(typeof globalThis === "object" ? globalThis : this, function (Geometry) {
  "use strict";
  const NEAR = Geometry.TICKS / 16, LEAST = 8; // so near is on the same line; shorter than this is nothing
  // the parts of a line from a to b that do not run along one that is there already; a part ends exactly where the other begins
  function rest(a, b, placed) {
    let parts = [[a, b]];
    for (const t of placed) parts = parts.flatMap(([p, q]) => {
      const long = Geometry.length(p, q), other = Geometry.length(...t); if (long < LEAST) return [];
      const off = (e, [m, n], l) => Math.abs((n[0] - m[0]) * (e[1] - m[1]) - (n[1] - m[1]) * (e[0] - m[0])) / l;
      if (!(t.every(e => off(e, [p, q], long) <= NEAR) || [p, q].every(e => off(e, t, other) <= NEAR))) return [[p, q]];
      const along = e => ((e[0] - p[0]) * (q[0] - p[0]) + (e[1] - p[1]) * (q[1] - p[1])) / long, [from, to] = [...t].sort((x, y) => along(x) - along(y));
      if (along(to) < LEAST || along(from) > long - LEAST) return [[p, q]];
      return [...(along(from) >= LEAST ? [[p, from]] : []), ...(along(to) <= long - LEAST ? [[to, q]] : [])];
    });
    return parts.filter(([p, q]) => Geometry.length(p, q) >= LEAST);
  }
  function commands(scene, { walls = [], doors = [], windows = [], lights = [] }) {
    const space = Geometry.createSpace(scene.grid), out = [], layerId = "structure"; let n = 0;
    // the nearest tick; at the edge of the picture the nearest may lie just outside it
    const at = p => { const t = space.toTicks(p); for (const i of [0, 1]) for (let k = 0; k < 2; k++) { const q = space.toPicture(t), v = i ? q.y : q.x; if (v < 0) t[i]++; else if (v > 1) t[i]--; } return t; };
    const add = entity => { const id = entity.kind + "-in-" + ++n; out.push({ type: "addEntity", entity: { id, layerId, ...entity } }); return id; };
    const placed = [], wall = (s, more = {}) => rest(at(s.a), at(s.b), placed).map(([a, b]) => { placed.push([a, b]); return { id: add({ kind: "wall", a, b, ...more }), long: Math.floor(Geometry.length(a, b)) }; });
    // Such files often draw a wall through a door, or the same wall twice. What stops nobody longer comes last: it gets only what is left.
    for (const [list, more] of [[doors, d => ({ type: "door", initialState: d.state === "open" ? "open" : "closed" })], [windows, () => ({ type: "window" })]])
      for (const d of list) for (const w of wall(d)) add({ kind: "opening", parentId: w.id, offsetTicks: 0, widthTicks: w.long, ...more(d) });
    for (const s of walls.filter(s => s.blocksSight !== false)) wall(s);
    for (const s of walls.filter(s => s.blocksSight === false)) wall(s, { blocksSight: false });
    for (const l of lights) add({ kind: "light", at: at(l.position), brightFt: Math.round(l.brightFeet), dimFt: Math.max(Math.round(l.brightFeet), Math.round(l.dimFeet)) });
    return out;
  }
  return Object.freeze({ commands });
});
