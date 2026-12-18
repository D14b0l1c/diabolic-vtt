"use strict";
// Terrain elevation, 2.5D (Phase 16A and 16B). The map stays a flat picture; terrain areas may carry a height in feet
// (engine/terrain.js: "elevation", or a "slope" for stairs and ramps). This module answers three questions:
//   groundAt     the height of the ground at a point of the picture
//   walk         what a straight walk from one point to another does in height: ramps are walked, a sheer rise is climbed,
//                a sheer drop is a fall
//   fallDice     the falling damage for a drop under the 2014 rules: 1d6 per full 10 feet, at most 20d6
// Rules for the ground (owner approved, 2026-12-17):
//   - Only areas with a height or a slope shape the ground. Outside all of them the ground is 0 ft.
//   - Where such areas overlap, the one drawn last (the highest index in the list) decides.
//   - A slope rises from fromFt on one side of its area to toFt on the side it rises toward ("up", "down", "left" or "right"
//     on the picture), in a straight line between the area's outermost points in that direction.
// Several levels on one map (Phase 16F, owner approved, 2026-12-18): a flat area with an underside (terrain "underFt") is a level surface, a bridge or a
// balcony, with open space under it. At a point the ground is then a stack: the ground below (the other areas, as above,
// or 0 ft) and each level surface over it, from the lowest up. A token stands on one of them: the highest at or below the
// height it recorded (its "level"), or the top one when it recorded none; a token that recorded the level id of a surface
// there (its "levelId", the stable name a level surface may carry) stands on that one, whatever its height now. A walk keeps to the surface it is on: under a
// bridge it stays on the ground below, it gets onto a bridge only from ground that meets it at its height (a ramp, a stair,
// a landing), and walking off a bridge's edge is a drop. A map with no level surface is worked out exactly as before.
const Terrain=require("./terrain");
const STEP_FEET=.5;     // a change of height smaller than this at an area's edge is walked, not climbed or dropped
const MAX_FALL_DICE=20;
const shaped=a=>Object.hasOwn(a,"elevation")||!!a.slope;
const isLevel=a=>!!a&&Object.hasOwn(a,"underFt"); // Phase 16F: a level surface (bridge, balcony)
function point(p){
  if(!p||typeof p!=="object"||![p.x,p.y].every(n=>Number.isFinite(n)&&n>=0&&n<=1))throw new RangeError("A point must be inside the picture.");
  return {x:p.x,y:p.y};
}
// The validated areas that shape the ground, each with its index in the full list and, for a slope, its extent.
function prepare(areas){
  const list=Terrain.validate(areas).flatMap((a,index)=>{
    if(!shaped(a))return [];
    const xs=a.points.map(p=>p.x),ys=a.points.map(p=>p.y);
    return [{...a,index,box:{minX:Math.min(...xs),maxX:Math.max(...xs),minY:Math.min(...ys),maxY:Math.max(...ys)}}];
  });
  list.levels=list.some(isLevel); // Phase 16F
  return list;
}
function heightIn(a,p){
  if(!a.slope)return a.elevation;
  const {toward,fromFt,toFt}=a.slope,b=a.box;
  const span=toward==="left"||toward==="right"?b.maxX-b.minX:b.maxY-b.minY;
  const along=toward==="right"?p.x-b.minX:toward==="left"?b.maxX-p.x:toward==="down"?p.y-b.minY:b.maxY-p.y;
  const t=span>0?Math.min(1,Math.max(0,along/span)):0;
  return fromFt+(toFt-fromFt)*t;
}
function groundIn(list,p,levelFt,levelId){
  if(list.levels)return pick(stackIn(list,p),levelFt,levelId).ft; // Phase 16F
  for(let i=list.length-1;i>=0;i--)if(Terrain.contains(list[i].points,p))return heightIn(list[i],p);
  return 0;
}
// ----- Phase 16F: the stack of surfaces at a point -----
// The ground below: the areas that are not level surfaces, the one drawn last deciding.
function baseIn(list,p){
  for(let i=list.length-1;i>=0;i--)if(!isLevel(list[i])&&Terrain.contains(list[i].points,p))return {ft:heightIn(list[i],p),area:null};
  return {ft:0,area:null};
}
// Every surface at a point, from the lowest up: [{ ft, area }] where area is null for the ground below, else the level
// surface. A level surface less than STEP_FEET above the ground there is not a level of its own; of two level surfaces
// less than STEP_FEET apart only the lower is kept.
function stackIn(list,p){
  const out=[baseIn(list,p)];
  if(!list.levels)return out;
  const ups=list.filter(a=>isLevel(a)&&Terrain.contains(a.points,p)).sort((a,b)=>a.elevation-b.elevation);
  for(const a of ups)if(a.elevation>=out.at(-1).ft+STEP_FEET)out.push({ft:a.elevation,area:a});
  return out;
}
// The surface a token stands on: the one whose level id is levelId, else the highest at or below levelFt (half a foot of
// tolerance), else the lowest; the top one when levelFt is not a number.
function pick(stack,levelFt,levelId){
  if(typeof levelId==="string"){const named=stack.find(s=>s.area&&s.area.levelId===levelId);if(named)return named;}
  if(typeof levelFt!=="number"||!Number.isFinite(levelFt))return stack.at(-1);
  for(let i=stack.length-1;i>=0;i--)if(stack[i].ft<=levelFt+STEP_FEET)return stack[i];
  return stack[0];
}
// The surfaces at a point of a room, in feet from the lowest up, each with underFt for a level surface.
function stackAt(areas,at){return stackIn(prepare(areas),point(at)).map(s=>s.area?{ft:s.ft,underFt:s.area.underFt,...(s.area.levelId?{levelId:s.area.levelId}:{})}:{ft:s.ft});}
// ----- end Phase 16F -----
// The height of the ground at a point, in feet (a slope gives fractions; screens round it). levelFt (Phase 16F, optional):
// the height a token recorded, on a map with level surfaces; levelId: the level id it recorded.
function groundAt(areas,at,levelFt,levelId){return groundIn(prepare(areas),point(at),levelFt,levelId);}
// The same, as a function for many points of one room: the areas are checked once (engine/vision-elevation.js, Phase 16D).
function ground(areas){const list=prepare(areas);return (at,levelFt,levelId)=>list.length?groundIn(list,point(at),levelFt,levelId):0;}
// Phase 16F: the ground below every level surface (the level surfaces left out), as a function for many points: walls,
// fixed lights and the edges of raised ground stand on it.
function baseGround(areas){const list=prepare(areas).filter(a=>!isLevel(a));return at=>list.length?groundIn(list,point(at)):0;}
// Where the straight line from a to b crosses an area's edge, as fractions of the line (0..1), touches at corners included.
function crossings(a,b,poly){
  const dx=b.x-a.x,dy=b.y-a.y,out=[];
  for(let i=0;i<poly.length;i++){
    const c=poly[i],d=poly[(i+1)%poly.length],ex=d.x-c.x,ey=d.y-c.y,det=dx*ey-dy*ex;
    if(Math.abs(det)<1e-15){ // parallel: a shared stretch starts and ends where the edge's ends lie on the line
      const len2=dx*dx+dy*dy;
      for(const q of [c,d])if(Math.abs((q.x-a.x)*dy-(q.y-a.y)*dx)<=1e-12)out.push(((q.x-a.x)*dx+(q.y-a.y)*dy)/len2);
      continue;
    }
    const t=((c.x-a.x)*ey-(c.y-a.y)*ex)/det,u=((c.x-a.x)*dy-(c.y-a.y)*dx)/det;
    if(u>=-1e-12&&u<=1+1e-12)out.push(t);
  }
  return out.filter(t=>t>1e-9&&t<1-1e-9);
}
// A straight walk from one point to another, on the ground. Between two edge crossings the ground is continuous (one area, or
// none, decides it all along), so a ramp is walked. At an edge crossing a rise of STEP_FEET or more is climbed and a fall of
// STEP_FEET or more is a drop. Answers the ground at both ends, each step in order, the feet climbed and every drop.
function walk({areas,from,to,levelFt,levelId}){
  const list=prepare(areas),a=point(from),b=point(to);
  if(list.levels)return walkLevels(list,a,b,levelFt,levelId); // Phase 16F
  const fromFt=groundIn(list,a),toFt=groundIn(list,b),steps=[];
  if(list.length&&(a.x!==b.x||a.y!==b.y)){
    const at=t=>({x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t});
    const cuts=[...new Set(list.flatMap(area=>crossings(a,b,area.points)))].sort((x,y)=>x-y);
    cuts.forEach((t,i)=>{
      const before=i?cuts[i-1]:0,after=i<cuts.length-1?cuts[i+1]:1,d=Math.min(1e-6,(t-before)/2,(after-t)/2);
      const low=groundIn(list,at(Math.max(0,t-d))),high=groundIn(list,at(Math.min(1,t+d))),change=high-low;
      if(change>=STEP_FEET)steps.push({kind:"climb",feet:change,at:t});
      else if(change<=-STEP_FEET)steps.push({kind:"drop",feet:-change,at:t});
    });
  }
  const climbFeet=steps.filter(s=>s.kind==="climb").reduce((n,s)=>n+s.feet,0);
  return {fromFt,toFt,steps,climbFeet,drops:steps.filter(s=>s.kind==="drop").map(s=>s.feet)};
}
// Phase 16F: a walk on a map with level surfaces. It keeps to the surface it is on between edges; at each edge it goes on
// on the highest surface at or below its height (half a foot of tolerance): the same level, ground at its height, or a drop.
// Only when every surface there is higher does it climb, onto the lowest. Answers walk's answer, level: the height of the
// surface it ends on when the end has more than one surface (rounded), else undefined, and levelId: that surface's level id.
function walkLevels(list,a,b,levelFt,levelId){
  const on=(s,p)=>s.area?s.area.elevation:baseIn(list,p).ft;
  let cur=pick(stackIn(list,a),levelFt,levelId);
  const fromFt=on(cur,a),steps=[];
  if(a.x!==b.x||a.y!==b.y){
    const at=t=>({x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t});
    const cuts=[...new Set(list.flatMap(area=>crossings(a,b,area.points)))].sort((x,y)=>x-y);
    cuts.forEach((t,i)=>{
      const before=i?cuts[i-1]:0,after=i<cuts.length-1?cuts[i+1]:1,d=Math.min(1e-6,(t-before)/2,(after-t)/2);
      const pb=at(Math.max(0,t-d)),pa=at(Math.min(1,t+d)),low=on(cur,pb);
      cur=pick(stackIn(list,pa),low);
      const change=on(cur,pa)-low;
      if(change>=STEP_FEET)steps.push({kind:"climb",feet:change,at:t});
      else if(change<=-STEP_FEET)steps.push({kind:"drop",feet:-change,at:t});
    });
  }
  const end=stackIn(list,b),toFt=on(cur,b);
  const climbFeet=steps.filter(s=>s.kind==="climb").reduce((n,s)=>n+s.feet,0);
  return {fromFt,toFt,steps,climbFeet,drops:steps.filter(s=>s.kind==="drop").map(s=>s.feet),
    level:end.length>1?Math.round(toFt):undefined,levelId:end.length>1&&cur.area&&cur.area.levelId||undefined};
}
// The highest ground along a straight line (for a flying token: does its flight run into higher ground?). flyFt (Phase
// 16F, optional) and tallFt (its body's height, 0 if not given): a level surface whose underside is at or above the top of
// its body is flown under, not into.
function highest({areas,from,to,flyFt,tallFt=0}){
  const body=typeof flyFt==="number"?flyFt+(Number.isFinite(tallFt)?tallFt:0):undefined;
  const all=prepare(areas),list=Object.assign(all.filter(a=>!(isLevel(a)&&body!==undefined&&a.underFt>=body)),{levels:all.levels}),a=point(from),b=point(to);
  let top=Math.max(groundIn(list,a),groundIn(list,b));
  if(!list.length)return top;
  const at=t=>({x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t});
  const cuts=[0,...new Set(list.flatMap(area=>crossings(a,b,area.points))),1].sort((x,y)=>x-y);
  for(let i=1;i<cuts.length;i++){
    const lo=cuts[i-1],hi=cuts[i];if(hi-lo<=0)continue;
    for(const t of [lo+(hi-lo)*1e-6,(lo+hi)/2,hi-(hi-lo)*1e-6])top=Math.max(top,groundIn(list,at(t))); // a slope peaks at an end of a stretch
  }
  return top;
}
// Falling damage for the drops of one move, 2014 rules: 1d6 bludgeoning for each full 10 feet of each drop, 20d6 at most.
function fallDice(drops){
  const list=(Array.isArray(drops)?drops:[drops]).filter(n=>Number.isFinite(n)&&n>0);
  return Math.min(MAX_FALL_DICE,list.reduce((n,feet)=>n+Math.floor(feet/10+1e-9),0));
}
// The extra movement a climb costs, 2014 rules: each foot climbed costs 1 extra foot (no climbing speed), so climbing h feet
// uses 2h feet of movement on top of the walk across the map. A creature with a climbing speed (Phase 16E) pays no extra:
// climbing h feet uses h feet.
const climbCost=(climbFeet,climbSpeed=false)=>Number.isFinite(climbFeet)&&climbFeet>0?(climbSpeed?1:2)*climbFeet:0;
// Feet as a screen shows them: whole feet.
const feetText=n=>String(Math.round(n)===0?0:Math.round(n));
module.exports=Object.freeze({STEP_FEET,MAX_FALL_DICE,shaped,isLevel,groundAt,ground,baseGround,stackAt,walk,highest,fallDice,climbCost,feetText});
