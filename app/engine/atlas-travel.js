"use strict";
// Going from one drawn room to another (docs/region-maps.md): what a put-in-the-game region map holds, whether a hero may take a
// way, and where everybody who goes arrives. Pure: server.js knows the heroes, moves them and saves.
// A released region map: { id, releaseId, name, atlas (engine/atlas.js), maps: { boardId: a map's address }, areas: { anchorId: [left,
// top, right, bottom], fractions of that map } , doors: { doorId: [x, y], the middle of the door }, around?: { boardId: { environment,
// frame, zones? }, what is round that room and parts of it (engine/environment.js), corners as fractions of the map } }
const Atlas = require("./atlas.js"), Environment = require("./environment.js");
const FILE = "map-atlas.json", FORMAT = "diabolic-vtt-atlas-release", NEAR = 1, SEARCH = 2, RECEIPTS = 200;
const isRecord = o => !!o && typeof o === "object" && !Array.isArray(o);
const fraction = v => Number.isFinite(v) && v >= 0 && v <= 1;
const no = m => { throw new Error(m); };

const NAME = /^[a-z0-9][a-z0-9-]{0,39}$/, foot = v => v === undefined || (Number.isInteger(v) && Math.abs(v) <= 500);
const zonesRight = list => Array.isArray(list) && list.length > 0 && list.length <= 500 && list.every(z => isRecord(z) && typeof z.id === "string" && NAME.test(z.id) && Object.hasOwn(Environment.PLACES, z.place) && Number.isInteger(z.priority) && z.priority >= 0 && z.priority <= 99
  && foot(z.fromFt) && foot(z.toFt) && Array.isArray(z.points) && z.points.length >= 3 && z.points.length <= 32 && z.points.every(p => Array.isArray(p) && p.length === 2 && p.every(fraction)));

const write = releases => JSON.stringify({ format: FORMAT, schemaVersion: 1, atlases: releases }, null, 2) + "\n";
// What a file holds, checked, since a campaign can come from anybody. Throws an Error that says what is wrong.
function read(raw) {
  if (!isRecord(raw) || raw.format !== FORMAT || !Array.isArray(raw.atlases) || raw.atlases.length > 100) no("it is not a list of region maps");
  if (raw.schemaVersion !== 1) no("it needs a newer Diabolic VTT");
  const ids = new Set();
  return raw.atlases.map(r => {
    if (!isRecord(r) || typeof r.id !== "string" || !/^[a-z0-9][a-z0-9-]{0,39}$/.test(r.id) || ids.has(r.id) || !/^atl_[0-9a-f]{32}$/.test(r.releaseId) || typeof r.name !== "string" || !r.name || r.name.length > 80 || ![r.maps, r.areas, r.doors].every(isRecord)) no("a region map cannot be read");
    ids.add(r.id);
    const boards = new Map(Object.keys(r.maps).map(id => [id, { columns: 500, rows: 500 }])), atlas = Atlas.validate(r.atlas, boards), maps = Object.entries(r.maps), doors = Object.entries(r.doors);
    if (maps.some(([, url]) => typeof url !== "string" || url.length > 1000 || !/^\/(content|map-uploads)\//.test(url)) || new Set(maps.map(m => m[1])).size !== maps.length) no("a room of " + r.name + " has no map");
    const area = a => { const v = Object.hasOwn(r.areas, a.id) ? r.areas[a.id] : null; return Array.isArray(v) && v.length === 4 && v.every(fraction) && v[0] < v[2] && v[1] < v[3] ? [a.id, [...v]] : no("the spot " + a.name + " is not on its map"); };
    const around = r.around === undefined ? [] : isRecord(r.around) ? Object.entries(r.around) : no("the surroundings in " + r.name + " cannot be read");
    if (around.some(([id, a]) => !Object.hasOwn(r.maps, id) || !isRecord(a) || !isRecord(a.frame) || (a.environment === undefined ? !a.zones : typeof a.environment !== "string" || !NAME.test(a.environment)) || (a.zones !== undefined && !zonesRight(a.zones)) || typeof a.frame.datumId !== "string" || a.frame.datumId.length > 40 || !Number.isSafeInteger(a.frame.originElevationFt))) no("the surroundings in " + r.name + " cannot be read");
    if (doors.some(([, p]) => !Array.isArray(p) || p.length !== 2 || !p.every(fraction))) no("a door of " + r.name + " is not on its map");
    return { id: r.id, releaseId: r.releaseId, name: r.name, atlas, maps: Object.fromEntries(maps), areas: Object.fromEntries(atlas.anchors.map(area)), doors: Object.fromEntries(doors.map(([id, p]) => [id, [...p]])),
      ...(around.length ? { around: Object.fromEntries(around.map(([id, a]) => [id, { ...(a.environment !== undefined ? { environment: a.environment } : {}), ...(a.zones ? { zones: a.zones.map(z => ({ id: z.id, place: z.place, priority: z.priority, points: z.points.map(p => [...p]), ...(z.fromFt !== undefined ? { fromFt: z.fromFt } : {}), ...(z.toFt !== undefined ? { toFt: z.toFt } : {}) })) } : {}), frame: { datumId: a.frame.datumId, originElevationFt: a.frame.originElevationFt, axisSign: a.frame.axisSign === -1 ? -1 : 1 } }])) } : {}) };
  });
}
// Without the rooms that have no map any more, and what led there. addressOf(url): the map's address now, or null.
function follow(release, addressOf) {
  const maps = Object.fromEntries(Object.entries(release.maps).map(([id, url]) => [id, addressOf(url)]).filter(([, url]) => url)), { atlas } = release;
  const anchors = atlas.anchors.filter(a => maps[a.boardId]), there = new Set(anchors.map(a => a.id));
  return { ...release, maps, areas: Object.fromEntries(anchors.map(a => [a.id, release.areas[a.id]])), atlas: { ...atlas, anchors, places: atlas.places.map(({ boardId, ...p }) => boardId && maps[boardId] ? { ...p, boardId } : p),
    links: atlas.links.filter(l => there.has(l.from) && there.has(l.to)), start: there.has(atlas.start) ? atlas.start : null,
      ...(atlas.airlocks ? { airlocks: atlas.airlocks.filter(a => maps[a.boardId]) } : {}) } };
}

const boardOn = (release, map) => Object.keys(release.maps).find(id => release.maps[id] === map) || null;
// the ways out of a map: [{ link, from, to (anchors), area, map (where it leads) }]
function waysFrom(release, map) {
  const board = boardOn(release, map), at = new Map(release.atlas.anchors.map(a => [a.id, a]));
  return board === null ? [] : release.atlas.links.filter(l => at.get(l.from).boardId === board).map(l => ({ link: l, from: at.get(l.from), to: at.get(l.to), area: release.areas[l.from], map: release.maps[at.get(l.to).boardId] }));
}

// ----- squares of a map. grid: { columns, rows, x0, y0, dx, dy }: the first square's corner and a square's size, fractions of the map -----
const middle = (g, [c, r], n = 1) => ({ x: g.x0 + (c + n / 2) * g.dx, y: g.y0 + (r + n / 2) * g.dy });
const squaresIn = (g, [l, t, r, b]) => { const out = [], c = v => Math.round((v - g.x0) / g.dx), w = v => Math.round((v - g.y0) / g.dy); for (let y = w(t); y < Math.max(w(b), w(t) + 1); y++) for (let x = c(l); x < Math.max(c(r), c(l) + 1); x++) if (x >= 0 && y >= 0 && x < g.columns && y < g.rows) out.push([x, y]); return out; };
const sizeOf = t => Math.max(1, Math.min(6, Math.round(Number(t.size) || 1)));
const cornerOf = (g, t) => { const n = sizeOf(t); return [Math.round((t.x - g.x0) / g.dx - n / 2), Math.round((t.y - g.y0) / g.dy - n / 2)]; };
const footprint = ([c, r], n) => { const out = []; for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) out.push([c + x, r + y]); return out; };

// Does a token stand at a spot: on one of its squares or next to one, with no wall between? blocked(a, b): two points of the map.
function standsAt(g, area, token, blocked) {
  const feet = footprint(cornerOf(g, token), sizeOf(token)), spot = squaresIn(g, area);
  return spot.some(s => feet.some(f => { const far = Math.max(Math.abs(f[0] - s[0]), Math.abs(f[1] - s[1])); return far === 0 || (far <= NEAR && !blocked(middle(g, f), middle(g, s))); }));
}
// Where each of `who` ([{ id, size }], in this order) arrives: a Map of id to { x, y }, or null when one has no room, and then nobody
// goes. The spot's own squares first, row by row; then those around it, up to SEARCH squares off, never through a wall. taken: the
// tokens standing there. The same question always has the same answer.
function arrivals(g, area, who, taken, blocked) {
  const key = c => c[0] + "," + c[1], inside = c => c[0] >= 0 && c[1] >= 0 && c[0] < g.columns && c[1] < g.rows, full = new Set(taken.flatMap(t => footprint(cornerOf(g, t), sizeOf(t))).map(key));
  const reached = squaresIn(g, area), far = new Map(reached.map(c => [key(c), 0]));
  for (let i = 0; i < reached.length; i++) {
    const c = reached[i], d = far.get(key(c)); if (d >= SEARCH) continue;
    for (const [a, b] of [[0, -1], [1, 0], [0, 1], [-1, 0], [1, -1], [1, 1], [-1, 1], [-1, -1]]) { const next = [c[0] + a, c[1] + b]; if (inside(next) && !far.has(key(next)) && !blocked(middle(g, c), middle(g, next))) { far.set(key(next), d + 1); reached.push(next); } }
  }
  const out = new Map();
  for (const w of who) {
    const n = sizeOf(w), spot = reached.find(c => { const feet = footprint(c, n); return feet.every(f => far.has(key(f)) && !full.has(key(f))) && feet.every(f => !blocked(middle(g, c), middle(g, f))); });
    if (!spot) return null;
    for (const f of footprint(spot, n)) full.add(key(f));
    out.set(w.id, middle(g, spot, n));
  }
  return out;
}

// What stands against taking a way now, said without telling a player where it leads; "" when nothing does.
// facts: { door(doorId): "open" | "closed" | "locked" | null, been(placeId): has a hero been there, can(need's kind): can this hero do
// that, vessel(id): the stop a ship lies at }. door(doorId, true) asks whether it is shut
function refusal(release, link, facts) {
  for (const n of link.needs || []) {
    if (n.kind === "doorOpen") { const door = facts.door(n.doorId); if (door !== "open") return door === "locked" ? "The door here is locked." : "The door here is closed. Open it first."; }
    else if (n.kind === "doorShut") { if (facts.door(n.doorId, true) === "open") return "The other door of the airlock is open. Close it first."; }
    else if (n.kind === "vesselAt") { if (facts.vessel(n.vesselId) !== n.stopId) return "The ship is not here now."; }
    else if (Atlas.CAN.includes(n.kind)) { if (!facts.can(n.kind)) return { canSwim: "Only somebody who swims like a fish can go this way.", canFly: "Only somebody who can fly can go this way.", canBreathe: "You could not breathe there. Find something to breathe with first." }[n.kind]; }
    else if (!Atlas.within(release.atlas, n.placeId).some(facts.been)) return "You do not know the way yet. Look around elsewhere first.";
  }
  return "";
}

// ----- what the game remembers of it: state.atlas = { found: { atlas id: [place ids] }, ready: { way: [hero ids] }, receipts: [...] } -----
// A request already answered: its receipt. The same id for something else is refused by the caller (`other`).
function receiptOf(kept, heroId, requestId, wayId) {
  const r = ((kept || {}).receipts || []).find(x => x.hero === heroId && x.request === requestId);
  return !r ? null : r.way === wayId ? { receipt: r } : { other: true };
}
// ----- ships -----
const lies = (kept, release, vessel) => { const at = ((kept || {}).vessels || {})[release.id + "/" + vessel.id]; return vessel.stops.find(s => s.id === at) || vessel.stops.find(s => s.id === vessel.start); };
// the rooms on board, and the ships steered from a map: [{ vessel, helm (an anchor), area }]
const aboard = (release, vessel) => Object.keys(release.maps).filter(b => Atlas.placesOf(release.atlas, b).includes(vessel.placeId));
const helmsOn = (release, map) => (release.atlas.vessels || []).map(v => ({ vessel: v, helm: release.atlas.anchors.find(a => a.id === v.helm), area: release.areas[v.helm] })).filter(h => h.helm && release.maps[h.helm.boardId] === map);
// the other door of an airlock, by its place on the map: [x, y], or null
function otherDoor(release, map, point) {
  const board = boardOn(release, map), near = p => p && Math.hypot(p[0] - point[0], p[1] - point[1]) < 0.005, spot = id => (Object.hasOwn(release.doors, id) ? release.doors[id] : null);
  for (const a of release.atlas.airlocks || []) if (a.boardId === board) { const [p, q] = a.doors.map(spot); if (near(p)) return q; if (near(q)) return p; }
  return null;
}
const withReceipt = (kept, receipt) => ({ ...kept, receipts: [...(kept.receipts || []), receipt].slice(-RECEIPTS) });

module.exports = { FILE, NEAR, SEARCH, write, read, follow, boardOn, waysFrom, squaresIn, standsAt, arrivals, refusal, lies, aboard, helmsOn, otherDoor, receiptOf, withReceipt };
