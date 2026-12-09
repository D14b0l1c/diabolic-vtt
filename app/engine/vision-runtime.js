"use strict";
const Vision = require("./vision");
const OneWay = require("./one-way");
const Terrain = require("./terrain");

// viewer is { heroId, darkvisionFeet, companionIds: [] }; heroes is the
// list of those descriptors for table view. The caller passes heroId null
// for a deleted hero sheet or one converted to an NPC.
// Companion IDs are sheet IDs resolved by the caller; tokens are map-scoped.
// A prepared engine belongs to this exact map config and grid: discard it
// whenever either changes, including a door state change.
// No mutation, persistence, network access or server state dependencies.
// This is the one place a room's one-way walls are turned into the walls a viewer or a light is worked out against:
// OneWay.wallsFor, asked by the engine for each place it looks or shines from. A room with none gets the plain engine.
// Heavy obscuration: zero sight through the interior. Use the existing
// segment and ray limits, never a second ray pass or a larger budget.
function obscuredConfig(config, areas = []) {
  const polygons = Terrain.validate(areas).filter(a => a.obscured).map(a => a.points);
  if (!polygons.length) return {config, polygons};
  const edges = polygons.flatMap(poly => poly.map((a,i) => ({a,b:poly[(i+1)%poly.length],blocksMovement:false})));
  return {config:Vision.validateConfig({...config,walls:config.walls.concat(edges)}),polygons};
}
function contains(poly,p) {
  let inside=false;
  for(let i=0;i<poly.length;i++){
    const a=poly[i],b=poly[(i+1)%poly.length],dx=b.x-a.x,dy=b.y-a.y,x=p.x-a.x,y=p.y-a.y;
    const length=Math.hypot(dx,dy),along=(x*dx+y*dy)/length;
    if(Math.abs(dx*y-dy*x)<=1e-10*length&&along>=-1e-10&&along<=length+1e-10)return true;
    if((a.y>p.y)!==(b.y>p.y)&&p.x<a.x+(p.y-a.y)*dx/dy)inside=!inside;
  }
  return inside;
}
function prepare(config, grid, areas = []) {
  const obscured=obscuredConfig(config,areas);
  const base=preparePlain(obscured.config,grid);
  if(!obscured.polygons.length)return base;
  const g=Vision.validateGrid(grid),square=g.squareSizePx??g.width/g.squaresAcross;
  // Show the grid cell containing the hero, not a radius. This is a
  // presentation-only exception: exact classification stays unseen.
  function ownSquare(p){
    const ox=g.offsetXPx??0,oy=g.offsetYPx??0;
    const x=ox+Math.floor((p.x*g.width-ox)/square)*square;
    const y=oy+Math.floor((p.y*g.height-oy)/square)*square;
    const clamp=n=>Math.max(0,Math.min(1,n));
    const x0=clamp(x/g.width),x1=clamp((x+square)/g.width);
    const y0=clamp(y/g.height),y1=clamp((y+square)/g.height);
    return [{x:x0,y:y0},{x:x1,y:y0},{x:x1,y:y1},{x:x0,y:y1}];
  }
  const cache=new Map();
  function blind(p){
    const key=p.x+","+p.y;
    if(!cache.has(key)){
      if(cache.size>=256)cache.clear();
      cache.set(key,obscured.polygons.some(poly=>contains(poly,p)));
    }
    return cache.get(key);
  }
  return Object.freeze({...base,
    classify:(viewer,target)=>blind(viewer.position)?"unseen":base.classify(viewer,target),
    lineOfSight:(a,b)=>!blind(a)&&base.lineOfSight(a,b),
    visibility(viewer){
      if(!blind(viewer.position))return base.visibility(viewer);
      const dark=config.ambient==="dark";
      const cell=ownSquare(viewer.position);
      return {polygon:cell,losPolygon:cell,illuminationMasks:dark?[cell]:null,singlePolygon:true,rayTests:0,classify:()=>"unseen"};
    }
  });
}
function preparePlain(config, grid) {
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
module.exports = {visibleTokensFor, prepare, tokenRadius, obscuredConfig};
