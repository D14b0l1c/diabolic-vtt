"use strict";
// Areas of effect in three dimensions (Phase 16E). Pure: no game state, no I/O. Every length is in feet; x and y run across
// the map's picture (5 feet a square), z is height above the map's ground level.
// Shapes, 2014 rules on a grid, with the 16C rules distance (the longer of the flat grid distance and the height difference,
// client/ruler-core.js rulesFeet; the flat grid distance is the longer of the two sides, as a diagonal step is 5 feet):
//   sphere    { kind, size: radius }: within the radius of the point of origin, by the rules distance
//   cylinder  { kind, size: radius, height }: within the radius on the flat, and its body overlaps the height band from the
//             cylinder's base (origin.z) up to base + height
//   cone      { kind, size: length }: within the length of the origin by the rules distance, and inside the cone's spread
//             (its width at any distance equals that distance, a half-angle of atan(1/2)) around the line toward its aim
//   line      { kind, size: length, width (default 5) }: within width/2 of the line from the origin toward its aim, and no
//             further along it than the length by the rules distance
// A creature is a box: its footprint (size squares of 5 feet a side, centred on x, y) and its body from z up to z + tall. It
// is in the area when any part of that box is: exact for a sphere and a cylinder, for a cone and a line checked at 75 points
// of the box (5 x 5 across its footprint at its feet, middle and top), never further apart than a quarter of its width.
// On a map without heights, with nothing flying, every z is 0 and the shapes are the flat grid shapes.
const KINDS = Object.freeze(["sphere", "cylinder", "cone", "line"]);
const SQUARE = 5, EPS = 1e-6, CONE_SLOPE = 0.5; // a cone's half-width over its distance
const finite = n => typeof n === "number" && Number.isFinite(n);
const rulesFeet = (flat, height) => Math.max(flat, Math.abs(height));
function check(shape) {
  if (!shape || typeof shape !== "object" || !KINDS.includes(shape.kind)) throw new RangeError("An area is a sphere, cylinder, cone or line.");
  const whole = (n, lo, hi, what) => { if (!Number.isInteger(n) || n < lo || n > hi) throw new RangeError(what + " is a whole number of feet from " + lo + " to " + hi + "."); return n; };
  const out = { kind: shape.kind, size: whole(shape.size, 1, 1000, shape.kind === "sphere" || shape.kind === "cylinder" ? "Its radius" : "Its length") };
  if (shape.kind === "cylinder") out.height = whole(shape.height, 1, 1000, "Its height");
  if (shape.kind === "line") out.width = shape.width === undefined ? SQUARE : whole(shape.width, 1, 100, "Its width");
  return out;
}
const point = (p, what) => { if (!p || ![p.x, p.y, p.z].every(finite)) throw new RangeError(what + " is a point with x, y and z in feet."); return { x: p.x, y: p.y, z: p.z }; };
// a creature's box: { minX, maxX, minY, maxY, minZ, maxZ }
function box(c) {
  const half = (finite(c.size) && c.size > 0 ? Math.min(6, c.size) : 1) * SQUARE / 2, tall = finite(c.tall) && c.tall > 0 ? c.tall : SQUARE;
  return { minX: c.x - half, maxX: c.x + half, minY: c.y - half, maxY: c.y + half, minZ: c.z, maxZ: c.z + tall };
}
const gap = (v, lo, hi) => v < lo ? lo - v : v > hi ? v - hi : 0;
// The flat grid distance and the height difference from a point to the nearest part of a box.
const flatTo = (p, b) => Math.max(gap(p.x, b.minX, b.maxX), gap(p.y, b.minY, b.maxY));
const heightTo = (p, b) => gap(p.z, b.minZ, b.maxZ);
function samples(b) {
  const out = [], at = (lo, hi, i, n) => lo + (hi - lo) * i / (n - 1);
  for (let i = 0; i < 5; i++) for (let j = 0; j < 5; j++) for (let k = 0; k < 3; k++) out.push({ x: at(b.minX, b.maxX, i, 5), y: at(b.minY, b.maxY, j, 5), z: at(b.minZ, b.maxZ, k, 3) });
  return out;
}
// the direction from the origin to the aim, of length 1, and how far the rules distance runs along it per foot
function axis(origin, toward) {
  const d = { x: toward.x - origin.x, y: toward.y - origin.y, z: toward.z - origin.z }, len = Math.hypot(d.x, d.y, d.z);
  if (!(len > EPS)) throw new RangeError("A cone or a line needs an aim away from its point of origin.");
  const u = { x: d.x / len, y: d.y / len, z: d.z / len };
  return { u, rulesPerFoot: rulesFeet(Math.max(Math.abs(u.x), Math.abs(u.y)), u.z) };
}
function inside(shape, origin, ax, b) {
  if (shape.kind === "sphere") return rulesFeet(flatTo(origin, b), heightTo(origin, b)) <= shape.size + EPS;
  if (shape.kind === "cylinder") return flatTo(origin, b) <= shape.size + EPS && b.maxZ >= origin.z - EPS && b.minZ <= origin.z + shape.height + EPS;
  const { u, rulesPerFoot } = ax;
  return samples(b).some(p => {
    const d = { x: p.x - origin.x, y: p.y - origin.y, z: p.z - origin.z }, along = d.x * u.x + d.y * u.y + d.z * u.z;
    if (along < -EPS) return false;
    const off = Math.sqrt(Math.max(0, d.x * d.x + d.y * d.y + d.z * d.z - along * along));
    if (shape.kind === "cone") return rulesFeet(Math.max(Math.abs(d.x), Math.abs(d.y)), d.z) <= shape.size + EPS && off <= along * CONE_SLOPE + EPS;
    return along * rulesPerFoot <= shape.size + EPS && off <= shape.width / 2 + EPS;
  });
}
// Which creatures an area touches. shape: as above; origin: { x, y, z } (the point of origin; for a cylinder the centre of its
// base); toward: { x, y, z } the aim of a cone or a line; creatures: [{ id, x, y, z, size, tall }]; exclude: ids left out (the
// caster of a cone or a line). Answers the ids in the creatures' order.
function within({ shape, origin, toward, creatures, exclude = [] }) {
  const s = check(shape), o = point(origin, "The point of origin");
  const ax = s.kind === "cone" || s.kind === "line" ? axis(o, point(toward, "The aim")) : null;
  const skip = new Set(Array.isArray(exclude) ? exclude : []);
  return (Array.isArray(creatures) ? creatures : []).filter(c => c && !skip.has(c.id) && [c.x, c.y, c.z].every(finite) && inside(s, o, ax, box(c))).map(c => c.id);
}
module.exports = Object.freeze({ KINDS, CONE_SLOPE, check, within, rulesFeet });
