"use strict";
// Diabolic VTT - travel between places (content/village-paths.json, optional in a campaign pack; docs/village-travel.md).
// A picture of a settlement, the places a party can stop at, and the paths between them, each fought on a battle map the
// campaign already has. The DM's screen offers a group only the stops next to where it is; players are sent nothing of it.
//   { "version": 1, "title"?, "picture": "<picture in the pack>", "size": [width, height], "rule"?: "<the roll rule>",
//     "stops": [{ "id", "name", "x", "y" (pixels of the picture), "building"?: true, "map": "<map name>", "maps"?: [...] }],
//     "paths": [{ "ends": [id, id], "map": "<map name>", "road": "<name>", "clockwise"?: true (from the first end),
//                 "text"?: "<who is met on this stretch>", "enter"?: { "<end id>": { "x": [fractions], "y": [first, last] } } }] }
// A journey runs from a building to the next building: its one road roll is made on the first road it takes that the DM has
// not marked cleared. Nothing is ever rolled here. Pure: nothing here touches the game or names a campaign.
const FILE = "content/village-paths.json";
const MAX_TRAIL = 20;
const record = v => v !== null && typeof v === "object" && !Array.isArray(v);
const word = (v, max = 200) => typeof v === "string" && !!v.trim() && v.length <= max && !/[\u0000-\u001f]/.test(v);
const POINTS = ["north", "north-east", "east", "south-east", "south", "south-west", "west", "north-west"];
const STATUSES = ["cleared", "patrol"];

// The compass direction from one stop to another, north being the top of the picture.
function compass(from, to) {
  const degrees = (Math.atan2(to.x - from.x, from.y - to.y) * 180 / Math.PI + 360) % 360;
  return POINTS[Math.round(degrees / 45) % 8];
}

// The file checked against the campaign's maps (mapUrl(name) answers a map's address or ""). A stop or path that cannot be
// used is said and left out; null when nothing usable is left.
function normalize(raw, mapUrl, warn = () => {}) {
  if (!record(raw) || raw.version !== 1 || !Array.isArray(raw.stops) || !Array.isArray(raw.paths)) { warn("it is not a version 1 list of stops and paths."); return null; }
  const size = Array.isArray(raw.size) && raw.size.length === 2 && raw.size.every(n => Number.isFinite(n) && n > 0) ? raw.size : null;
  if (!size) { warn('"size" must be the width and height of the picture.'); return null; }
  const stops = [], byId = new Map();
  for (const s of raw.stops.slice(0, 100)) {
    const map = record(s) && word(s.map) ? mapUrl(s.map) : "";
    if (!record(s) || !word(s.id, 60) || !word(s.name) || !Number.isFinite(s.x) || !Number.isFinite(s.y) || !map || byId.has(s.id)) {
      warn(`a stop was left out (${record(s) ? String(s.id).slice(0, 60) : "not an object"}): it needs its own id, a name, a place on the picture and a map the campaign has.`);
      continue;
    }
    const also = (Array.isArray(s.maps) ? s.maps : []).filter(v => word(v)).map(mapUrl).filter(Boolean);
    const stop = { id: s.id, name: s.name.trim(), x: s.x, y: s.y, building: s.building === true, map, maps: [...new Set([map, ...also])] };
    stops.push(stop); byId.set(stop.id, stop);
  }
  const fractions = list => Array.isArray(list) && list.length > 0 && list.every(v => Number.isFinite(v) && v >= 0 && v <= 1);
  const paths = [];
  for (const p of raw.paths.slice(0, 300)) {
    const ends = record(p) && Array.isArray(p.ends) && p.ends.length === 2 ? p.ends : [], map = record(p) && word(p.map) ? mapUrl(p.map) : "";
    if (ends.length !== 2 || ends[0] === ends[1] || !ends.every(id => byId.has(id)) || !map) { warn(`a path was left out (${ends.join(" to ").slice(0, 120)}): it needs two different stops and a map the campaign has.`); continue; }
    const enter = {};
    for (const id of ends) { const e = record(p.enter) && p.enter[id]; if (record(e) && fractions(e.x) && fractions(e.y) && e.y.length === 2) enter[id] = { x: e.x, y: e.y }; }
    paths.push({ ends: [...ends], map, mapName: p.map, road: word(p.road) ? p.road.trim() : "", clockwise: p.clockwise === true, enter, text: word(p.text, 500) ? p.text.trim() : "" });
    // a crossing counts every map whose road runs through it: a party standing there may be on any of them
    for (const id of ends) { const s = byId.get(id); if (!s.building && !s.maps.includes(map)) s.maps.push(map); }
  }
  if (!stops.length || !paths.length) return null;
  return { title: word(raw.title) ? raw.title.trim() : "Travel", picture: word(raw.picture, 400) ? raw.picture : "", size, stops, paths, rule: word(raw.rule, 600) ? raw.rule.trim() : "" };
}

const stopOf = (data, id) => data.stops.find(s => s.id === id);
const pathBetween = (data, a, b) => data.paths.find(p => (p.ends[0] === a && p.ends[1] === b) || (p.ends[0] === b && p.ends[1] === a));
// The paths leading away from a stop, clockwise by compass from north.
function options(data, from) {
  const here = stopOf(data, from);
  if (!here) return [];
  return data.paths.filter(p => p.ends.includes(from)).map(p => {
    const to = stopOf(data, p.ends[0] === from ? p.ends[1] : p.ends[0]);
    return { to: to.id, name: to.name, building: to.building, direction: compass(here, to), path: p,
      road: p.road + (p.clockwise ? p.ends[0] === from ? ", clockwise" : ", counterclockwise" : "") };
  }).sort((a, b) => POINTS.indexOf(a.direction) - POINTS.indexOf(b.direction));
}

// Where a hero is. What was recorded holds while the hero is still on the map travel left it on; a hero moved there by hand
// is at the building whose own maps include that map, or nowhere known (null). A crossing is only ever reached by travel.
function positionOf(data, kept, room) {
  if (record(kept) && kept.map === room && stopOf(data, kept.stop) && (!kept.toward || pathBetween(data, kept.stop, kept.toward))) return kept;
  const stop = data.stops.find(s => s.building && s.maps.includes(room));
  return stop ? { stop: stop.id, map: room, rolled: null, trail: [] } : null;
}

// What the DM does on entering a road: status is the DM's mark on that road ("cleared", "patrol" or none), rolled the road
// (map address) this journey's roll was made on. label(map) is the road's name in words.
function roll(status, rolled, map, label) {
  if (status === "cleared") return { due: false, words: "Cleared road: no roll." };
  if (status === "patrol") return { due: false, words: "A surviving patrol holds this road: resume it as recorded. No new roll." };
  if (!rolled) return { due: true, words: "ROLL the road d20 now (this journey's one roll)." };
  return { due: false, words: rolled === map ? "No new roll: this journey's roll was made on this road, and its result stands." : "No new roll: this journey's roll was made on " + label(rolled) + "." };
}
// The journey's roll after a group enters a road: a cleared road takes none, so the roll waits for the next one.
const rolledAfter = (status, rolled, map) => rolled || (status === "cleared" ? null : map);
// The step back: the place kept before the last one. The journey keeps its roll (its result stands).
function stepBack(pos) {
  const trail = (pos.trail || []).slice(), last = trail.pop();
  return last ? { ...last, rolled: last.rolled || pos.rolled || null, trail } : null;
}
const kept = pos => ({ stop: pos.stop, ...(pos.toward ? { toward: pos.toward } : {}), map: pos.map, rolled: pos.rolled || null });
const step = (from, next) => ({ ...next, trail: [...(from?.trail || []), ...(from ? [kept(from)] : [])].slice(-MAX_TRAIL) });

module.exports = { FILE, STATUSES, normalize, compass, options, positionOf, stopOf, pathBetween, roll, rolledAfter, stepBack, step };
