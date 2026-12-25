"use strict";
// Diabolic VTT - walking to another map (content/map-exits.json, optional in a campaign pack; docs/map-exits.md).
// An exit is a rectangle of one map (fractions of its picture) that leads to another map: a hero whose player moves the token
// into it goes there.
//   { "version": 1, "exits": [{ "map": "<map name>", "name": "<what it is>", "area": [left, top, right, bottom], "to": "<map name>",
//       "door"?: [x, y] (the middle of a door of this map that must be open),
//       "arrive"?: { "x": [fractions], "y": [first, last] } (without it, the other map's arrival squares),
//       "stop"?: "<village-paths.json stop the hero is then at>",
//       "closed"?: { "door": [x, y] (a door of the other map), "to": "<map name>", "arrive"? } (where the hero goes while it is shut),
//       "after"?: "<step id of content/map-things.json ending>" (no way here until that step has played: a hidden passage) }] }
// Pure: nothing here touches the game or names a campaign.
const FILE = "content/map-exits.json";
const record = v => v !== null && typeof v === "object" && !Array.isArray(v);
const word = (v, max = 200) => typeof v === "string" && !!v.trim() && v.length <= max && !/[\u0000-\u001f]/.test(v);
const fraction = v => Number.isFinite(v) && v >= 0 && v <= 1;
const point = p => Array.isArray(p) && p.length === 2 && p.every(fraction) ? [p[0], p[1]] : null;
const arrival = a => record(a) && Array.isArray(a.x) && a.x.length && a.x.every(fraction) && Array.isArray(a.y) && a.y.length === 2 && a.y.every(fraction) ? { x: [...a.x], y: [...a.y] } : null;

// The file checked against the campaign's maps (mapUrl(name) answers a map's address or ""). An exit that cannot be used is
// said and left out; null when nothing usable is left.
function normalize(raw, mapUrl, warn = () => {}) {
  if (!record(raw) || raw.version !== 1 || !Array.isArray(raw.exits)) { warn("it is not a version 1 list of exits."); return null; }
  const exits = [];
  for (const e of raw.exits.slice(0, 500)) {
    const map = record(e) && word(e.map) ? mapUrl(e.map) : "", to = record(e) && word(e.to) ? mapUrl(e.to) : "";
    const a = record(e) && Array.isArray(e.area) && e.area.length === 4 && e.area.every(fraction) && e.area[0] < e.area[2] && e.area[1] < e.area[3] ? [...e.area] : null;
    if (!map || !to || map === to || !a) { warn(`an exit was left out (${record(e) ? String(e.map).slice(0, 80) : "not an object"}): it needs two maps the campaign has and an area of the first.`); continue; }
    const shut = record(e.closed) ? e.closed : null, other = shut && word(shut.to) ? mapUrl(shut.to) : "";
    exits.push({ map, to, area: a, name: word(e.name, 80) ? e.name.trim() : "Exit", door: point(e.door), arrive: arrival(e.arrive), stop: word(e.stop, 60) ? e.stop : "", ...(word(e.after, 80) ? { after: e.after } : {}),
      closed: shut && point(shut.door) && other ? { door: point(shut.door), to: other, arrive: arrival(shut.arrive) } : null });
  }
  return exits.length ? { exits } : null;
}

const inside = (e, p) => p.x >= e.area[0] && p.x <= e.area[2] && p.y >= e.area[1] && p.y <= e.area[3];
// The exit a move walks into: it ends inside one it did not start in. So a hero who arrives in an exit's squares, or moves
// about in them, stays; stepping out and in again leaves.
// half: half a grid square of the map, { x, y }. With it a hero is in an exit when the square stood on really overlaps the
// exit's area, so an area drawn off the grid (narrower than a square, or between two rows) is still walked into. A real
// overlap, each way: half a square of it, or (of an area narrower than a square) half the area. A square that only touches
// the area's edge, or shares a sliver with it because the area's numbers are rounded, is outside.
const shares = (lo, hi, a, b, half) => Math.min(hi, b) - Math.max(lo, a) >= Math.min(half, (b - a) / 2) - 1e-9;
const over = (e, p, half) => !half ? inside(e, p) : inside(e, p) || (shares(p.x - half.x, p.x + half.x, e.area[0], e.area[2], half.x) && shares(p.y - half.y, p.y + half.y, e.area[1], e.area[3], half.y));
function entered(data, map, from, to, half) {
  return data.exits.find(e => e.map === map && over(e, to, half) && !over(e, from, half)) || null;
}

module.exports = { FILE, normalize, inside, over, entered };
