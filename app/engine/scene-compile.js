"use strict";
// Makes the room setup the game plays (engine/map-configuration.js, version 1) from a drawn room (engine/scene-model.js). Pure:
// nothing is read, written or kept, and the same drawing always gives the same setup. The game's own checks have the last word,
// and nothing that matters in play is left out to fit: a drawing that cannot be played as drawn is refused with a SceneError.
const Geometry = require("./scene-geometry.js");
const { SceneError, validateScene } = require("./scene-model.js");
const Environment = require("./environment.js");
const MapConfiguration = require("./map-configuration.js");
const { LIMITS } = require("./vision.js");
const { kindOfName, USABLE } = require("./improvised-actions.js");

const fail = (code, message, ...ids) => { throw new SceneError(code, message, ids); };

// Two walls that run over one another: a door in one would stay shut behind the other, so the DM has to say which is meant.
// Walls that touch, cross or meet end to end are fine. Whole numbers, so nothing is nearly on a line.
function overlapping(p, q) {
  const dx = p.b[0] - p.a[0], dy = p.b[1] - p.a[1];
  const off = e => dx * (e[1] - p.a[1]) - dy * (e[0] - p.a[0]);
  if (off(q.a) !== 0 || off(q.b) !== 0) return false;
  const k = Math.abs(dx) >= Math.abs(dy) ? 0 : 1;
  return Math.min(Math.max(p.a[k], p.b[k]), Math.max(q.a[k], q.b[k])) > Math.max(Math.min(p.a[k], p.b[k]), Math.min(q.a[k], q.b[k]));
}

// map: the address of the picture the setup is for. Answers { configuration, sources }; sources says which entity each wall,
// window and terrain area of the setup came from, in the setup's order (doors and lights keep their own ids).
// names: a Map from a picture of a kit to its name; what a hero can use of the room is known by it (improvised-actions.js kindOfName).
function compile(drawing, { map, names = new Map() }) {
  const scene = validateScene(drawing), space = Geometry.createSpace(scene.grid), at = p => space.toPicture(p);
  const vision = { ambient: scene.ambient, walls: [], doors: [], windows: [], lights: [] };
  const doorIds = [], lightIds = [], terrain = [], sources = { walls: [], windows: [], terrain: [] };
  const walls = scene.entities.filter(e => e.kind === "wall"), openings = new Map(walls.map(w => [w.id, []]));
  for (const e of scene.entities) if (e.kind === "opening") openings.get(e.parentId).push(e);
  // each wall gives the setup at least one piece
  if (walls.length > LIMITS.segments) fail("NOT_PLAYABLE", "The game plays at most " + LIMITS.segments + " walls, doors and windows in a room; this drawing has " + walls.length + " walls.");
  for (let i = 0; i < walls.length; i++) for (let j = i + 1; j < walls.length; j++) if (overlapping(walls[i], walls[j]))
    fail("WALLS_OVERLAP", "The walls " + walls[i].id + " and " + walls[j].id + " run over one another. Keep one, or end one where the other starts.", walls[i].id, walls[j].id);

  const clash = Environment.clash(scene.entities.filter(e => e.kind === "zone"));
  if (clash) fail("ZONES_CLASH", "Two parts of the room say different things of the same spot. Give one of them a higher order.", ...clash);

  for (const w of walls) {
    const inWall = openings.get(w.id).sort((a, b) => a.offsetTicks - b.offsetTicks), whole = Geometry.length(w.a, w.b);
    // a door or window of a room setup is always full height, on the ground, and the same from both sides
    if (inWall.length && ["heightFt", "onLevel", "blocks", "blocksSight", "blocksMovement"].some(k => w[k] !== undefined && w[k] !== true))
      fail("OPENING_UNSUPPORTED", inWall[0].id + " is in the wall " + w.id + ", but only a full-height wall on the ground that stops sight and movement can hold a door or window.", inWall[0].id, w.id);
    const piece = (from, to) => ({ a: at(Geometry.along(w.a, w.b, from)), b: at(Geometry.along(w.a, w.b, to)) });
    const solid = (from, to) => {
      if (!(to > from)) return;
      vision.walls.push({ ...piece(from, to), ...(w.blocks ? { blocks: w.blocks } : {}), ...(w.blocksSight === false ? { blocksSight: false } : {}), ...(w.blocksMovement === false ? { blocksMovement: false } : {}),
        ...(w.heightFt ? { height: w.heightFt } : {}), ...(w.onLevel ? { onLevel: w.onLevel } : {}) });
      sources.walls.push(w.id);
    };
    let from = 0;
    for (const o of inWall) {
      const end = o.offsetTicks + o.widthTicks;
      solid(from, o.offsetTicks);
      if (o.type === "window") { vision.windows.push(piece(o.offsetTicks, end)); sources.windows.push(o.id); }
      else { vision.doors.push({ ...piece(o.offsetTicks, end), state: o.initialState, ...(o.locked ? { locked: true } : {}), ...(o.secret ? { secret: true } : {}) }); doorIds.push(o.id); }
      from = end;
    }
    solid(from, whole);
  }
  for (const e of scene.entities) {
    if (e.kind === "light") {
      vision.lights.push({ position: at(e.at), brightFeet: e.brightFt, dimFeet: e.dimFt, ...(e.heightFt !== undefined ? { heightFt: e.heightFt } : {}) });
      lightIds.push(e.id);
    }
    if (e.kind === "terrain") {
      terrain.push({ points: e.points.map(at), ...(e.label ? { label: e.label } : {}), difficultTerrain: !!e.difficultTerrain, obscured: !!e.obscured, hazard: !!e.hazard,
        ...(e.elevationFt !== undefined ? { elevation: e.elevationFt } : {}), ...(e.slope ? { slope: { ...e.slope } } : {}), ...(e.underFt !== undefined ? { underFt: e.underFt, levelId: e.id } : {}) });
      sources.terrain.push(e.id);
    }
  }
  // the things that can be used, such as a brazier: the first ones drawn, and only as far as they fit beside what the room itself needs
  const usable = scene.entities.filter(e => e.kind === "prop").map(e => { const name = String(names.get(e.asset) || e.asset.split("/")[1].replace(/-/g, " ")).replace(/[<>\x00-\x1f\x7f]/g, " ").replace(/\s+/g, " ").trim().slice(0, 60).trim(), kind = kindOfName(name); return kind && { id: ("drawn-" + e.id).slice(0, 60).replace(/-+$/, ""), kind, name, ...at(e.at) }; }).filter((u, i, all) => u && /^[a-z0-9-]+$/.test(u.id) && all.findIndex(o => o && o.id === u.id) === i).slice(0, USABLE);
  let configuration;
  try {
    configuration = MapConfiguration.validateEnvelope({ version: 1, map, vision, doorIds, lightIds, grid: { ...space.calibration }, wallArt: .5, ...(terrain.length ? { terrain } : {}) }, map);
    MapConfiguration.validatePlay(configuration);
  } catch (e) { fail("NOT_PLAYABLE", "The game cannot play this room as drawn: " + e.message); }
  if (usable.length) { const more = { ...configuration, usable }; if (Buffer.byteLength(JSON.stringify(more)) <= MapConfiguration.MAX_BYTES) configuration = MapConfiguration.validateEnvelope(more, map); }
  const bytes = Buffer.byteLength(JSON.stringify(configuration));
  if (bytes > MapConfiguration.MAX_BYTES) fail("TOO_LARGE", "The room setup would be " + Math.ceil(bytes / 1024) + " KB: at most " + MapConfiguration.MAX_BYTES / 1024 + " KB.");
  return { configuration, sources };
}

module.exports = { compile };
