"use strict";
const Vision = require("./vision");
const OneWay = require("./one-way");

// viewer is { heroId, darkvisionFeet, companionIds: [] }; heroes is the
// list of those descriptors for table view. The caller passes heroId null
// for a deleted hero sheet or one converted to an NPC.
// Companion IDs are sheet IDs resolved by the caller; tokens are map-scoped.
// A prepared engine belongs to this exact map config and grid: discard it
// whenever either changes, including a door state change.
// No mutation, persistence, network access or server state dependencies.
// This is the one place a room's one-way walls are turned into the walls a viewer or a light is worked out against:
// OneWay.wallsFor, asked by the engine for each place it looks or shines from. A room with none gets the plain engine.
function prepare(config, grid) {
  const oneWay = Array.isArray(config?.walls) ? config.walls.filter(w => w && w.blocksSight !== false && Object.hasOwn(w, "blocks")) : [];
  if (!oneWay.length) return Vision.createVision(config, grid);
  return Vision.createVision(config, grid, point => OneWay.wallsFor({oneWay, point}));
}

function tokenRadius(size, grid) {
  return Vision.feetToMapUnits(size * 2.5, grid);
}

function visibleTokensFor({config, grid, tokens, viewer, heroes = [], isDM, enabled, engine}) {
  if (isDM) return tokens.slice();
  const publicTokens = tokens.filter(t => !t.hidden);
  if (!enabled || !config) return publicTokens;

  const selected = !!viewer?.heroId;
  const descriptors = selected ? [viewer] : heroes.filter(h => h?.heroId);
  const allied = new Set();
  const origins = [];
  for (const h of descriptors) {
    const hero = publicTokens.find(t => t.sheetId === h.heroId);
    // In table view, absent or hidden heroes contribute nothing.
    if (!selected && !hero) continue;
    allied.add(h.heroId);
    for (const id of h.companionIds || []) allied.add(id);
    if (hero) origins.push({position:{x:hero.x,y:hero.y},darkvisionFeet:h.darkvisionFeet ?? 0});
  }
  // Selected hero without a visible token: allies only, never full sight.
  // No selected hero and no visible table origins: empty view.
  if (!origins.length) return publicTokens.filter(t => allied.has(t.sheetId));

  const vision = engine || prepare(config, grid);
  const radii = new Map();
  const samples = t => {
    const points = [{x:t.x,y:t.y}];
    if (Number.isFinite(t.size) && t.size > 1) {
      if (!radii.has(t.size)) radii.set(t.size,tokenRadius(t.size,grid));
      const r = radii.get(t.size);
      points.push({x:t.x-r.x,y:t.y},{x:t.x+r.x,y:t.y},
        {x:t.x,y:t.y-r.y},{x:t.x,y:t.y+r.y});
    }
    return points;
  };
  return publicTokens.filter(t => {
    if (allied.has(t.sheetId)) return true;
    const points = samples(t);
    return origins.some(origin => points.some(p => {
      const level = vision.classify(origin,p);
      return level === "bright" || level === "dim";
    }));
  });
}
module.exports = {visibleTokensFor, prepare, tokenRadius};
