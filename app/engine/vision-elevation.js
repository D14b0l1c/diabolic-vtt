"use strict";
// Vision, light and cover with height (Phase 16D), 2.5D. The vision engine (engine/vision.js) works out what is seen on the
// flat picture; this module gives it the heights. Owner approved (2026-12-17):
//   - A wall may have a height in whole feet above the ground under it (the ground at its middle). Without one it is full
//     height, as ever. A one-way wall is always full height.
//   - The edge of a raised or sunken area is a low wall whose top is the higher ground on either side of it: a 30 ft ledge
//     hides what is on it and beyond it from lower ground, and a creature on it looks down over its edge.
//   - A creature sees from its eye: its height (its flying height, else the ground under it) plus EYE_FT for its size. It is
//     seen at the same point, so seeing is symmetric. A line of sight is blocked by a wall or edge only where it passes at or
//     below that wall's top (a tie blocks).
//   - The shape a player is shown leaves out the walls whose top is below the viewer's eye; which creatures are seen is
//     always worked out along the exact line, so a low wall left out of the shape never shows a creature hidden behind it.
//   - A carried light shines from its carrier's eye; a fixed light from the ground where it sits, plus its heightFt.
//   - Cover is the DM's advice, never applied: from the attacker's best corner, at its eye, 12 lines to the target's four
//     corners at three heights of its body (low, middle, eye). 0-5 blocked: none; 6-8: half (+2 AC and Dexterity saves);
//     9-11: three-quarters (+5); 12: total. Walls that stop sight, closed doors and area edges count; creatures do not.
// A room without heights (no wall height and no raised or sunken area) is worked out exactly as before.
// Several levels (Phase 16F): a level surface (terrain with "underFt", a bridge or a balcony) is a floor between its
// underside and its top that sight and light do not pass through, except over its open edges; it makes no edge wall of its
// own. Walls, fixed lights and the edges of raised ground stand on the ground below the level surfaces; a wall whose onLevel
// names a level surface (its levelId) stands on that surface instead, and blocks only from there up to its top. A token
// stands on the surface its recorded level names (engine/elevation.js).
const Vision=require("./vision");
const Elevation=require("./elevation");
// Eye height in feet above a creature's own height, by token size in squares (a Small and a Medium token are both 1 square).
const EYE_FT=Object.freeze({tiny:1,small:3,medium:5,large:10,huge:15,gargantuan:20});
function eyeFt(size){
  const n=Number.isFinite(size)?size:1;
  return n<1?EYE_FT.tiny:n<2?EYE_FT.medium:n<3?EYE_FT.large:n<4?EYE_FT.huge:EYE_FT.gargantuan;
}
const clamp=n=>Math.min(1,Math.max(0,n));
// The edges of the raised and sunken areas where the ground steps by STEP_FEET or more, each with the higher ground as its top.
// Sampled just inside and just outside three points of each edge; the side of a slope counts at its highest point. Shared
// edges are kept once. ground: Elevation.ground of the same areas.
function edges(areas,ground){
  const out=[],seen=new Set(),D=1e-6;
  for(const area of areas.filter(Elevation.shaped))area.points.forEach((a,i)=>{
    const b=area.points[(i+1)%area.points.length],dx=b.x-a.x,dy=b.y-a.y,len=Math.hypot(dx,dy);
    if(!(len>0))return;
    const nx=-dy/len*D,ny=dx/len*D;
    let top=-Infinity,step=false;
    for(const t of [.1,.5,.9]){
      const m={x:a.x+dx*t,y:a.y+dy*t};
      const one=ground({x:clamp(m.x+nx),y:clamp(m.y+ny)}),two=ground({x:clamp(m.x-nx),y:clamp(m.y-ny)});
      top=Math.max(top,one,two);
      if(Math.abs(one-two)>=Elevation.STEP_FEET)step=true;
    }
    if(!step)return;
    const k=[a,b].map(p=>Math.round(p.x*1e9)+","+Math.round(p.y*1e9)).sort().join("|");
    if(seen.has(k))return;
    seen.add(k);out.push({a:{x:a.x,y:a.y},b:{x:b.x,y:b.y},top});
  });
  return out;
}
// The heights of one room for the vision engine. config: the vision configuration as the engine is given it (obscured-area
// edges already added as walls, engine/vision-runtime.js); areas: the room's terrain areas. Answers null when nothing in it
// has a height (the engine then works as before), else { config: with the area edges added as walls that stop sight only,
// elevation: the engine's elevation option, ground: the ground at a point, edges }.
function geometry(config,areas=[]){
  const shaped=(Array.isArray(areas)?areas:[]).filter(Elevation.shaped);
  const walls=Array.isArray(config?.walls)?config.walls:[];
  if(!shaped.length&&!walls.some(w=>w&&Object.hasOwn(w,"height"))&&!(config?.lights||[]).some(l=>l&&Object.hasOwn(l,"heightFt")))return null;
  const ground=Elevation.ground(shaped),hold=standing(shaped,ground);
  const found=edges(shaped.filter(a=>!Elevation.isLevel(a)),hold.base);
  const all=walls.concat(found.map(e=>({a:e.a,b:e.b,blocksMovement:false})));
  const bands=walls.map(hold.band);
  const tops=bands.map(b=>b.top).concat(found.map(e=>e.top));
  const lightFt=(config.lights||[]).map(l=>hold.base(l.position)+(Number.isInteger(l.heightFt)?l.heightFt:0));
  const elevation={tops,lightFt,eyeAt:p=>ground(p)+EYE_FT.medium};
  if(hold.slabs.length){elevation.bottoms=bands.map(b=>b.bottom);elevation.slabs=hold.slabs;} // Phase 16F
  return {config:{...config,walls:all},ground,edges:found,elevation};
}
// ----- Phase 16F: what walls and lights stand on, and the floors of the level surfaces -----
// base: the ground below the level surfaces; band(wall): { top, bottom } in feet (bottom undefined: down to the ground);
// slabs: the level surfaces' floors, { points, underFt, ft, box }. A room without level surfaces: base is the ground, every
// band is the 16D one and there are no slabs.
function standing(shaped,ground){
  const levels=shaped.filter(Elevation.isLevel),base=levels.length?Elevation.baseGround(shaped):ground;
  const band=w=>{
    const mid={x:(w.a.x+w.b.x)/2,y:(w.a.y+w.b.y)/2},on=typeof w?.onLevel==="string"&&levels.find(a=>a.levelId===w.onLevel);
    const foot=on?on.elevation:base(mid);
    return {top:Number.isInteger(w?.height)?foot+w.height:Infinity,bottom:on?foot:undefined};
  };
  const slabs=levels.map(a=>{const xs=a.points.map(p=>p.x),ys=a.points.map(p=>p.y);
    return {points:a.points,underFt:a.underFt,ft:a.elevation,box:{minX:Math.min(...xs),maxX:Math.max(...xs),minY:Math.min(...ys),maxY:Math.max(...ys)}};});
  return {base,band,slabs};
}
// ----- end Phase 16F -----
// A token's own height: its flying height, else the ground under it. Its eye: that plus EYE_FT for its size.
function tokenFt(t,ground){
  if(Number.isInteger(t.fly))return t.fly;
  try{return ground?ground({x:clamp(t.x),y:clamp(t.y)},Number.isFinite(t.level)?t.level:undefined,typeof t.levelId==="string"?t.levelId:undefined):0;}catch{return 0;} // level: Phase 16F
}
const tokenEye=(t,ground)=>tokenFt(t,ground)+eyeFt(t.size);
// Cover between two tokens: { level: "none" | "half" | "three-quarters" | "total", blocked, lines: 12, acBonus (0, 2, 5 or
// null for total), from: the kinds of what blocks ("walls", "doors", "edges"), words }. config: the room's vision
// configuration with doors as they stand now; areas: its terrain; grid: the engine's grid. Never throws on a token place.
const COVER=[[12,"total",null],[9,"three-quarters",5],[6,"half",2],[0,"none",0]];
function coverBetween({config,areas=[],grid,attacker,target}){
  const g=Vision.validateGrid(grid),c=Vision.validateConfig(config);
  const shaped=(Array.isArray(areas)?areas:[]).filter(Elevation.shaped),ground=Elevation.ground(shaped),hold=standing(shaped,ground);
  const segs=[];
  for(const w of c.walls)if(w.blocksSight!==false)segs.push({a:w.a,b:w.b,kind:"walls",...hold.band(w)});
  for(const d of c.doors)if(d.state==="closed")segs.push({a:d.a,b:d.b,kind:"doors",top:Infinity});
  for(const e of edges(shaped.filter(a=>!Elevation.isLevel(a)),hold.base))segs.push({...e,kind:"edges"});
  const square=g.squareSizePx??g.width/g.squaresAcross,sx=square/g.width,sy=square/g.height;
  // corners a tenth of the way in, so a token standing against a wall is behind it and not on it
  const corners=t=>{const s=Math.min(6,Math.max(.5,Number.isFinite(t.size)?t.size:1)),rx=s*sx*.45,ry=s*sy*.45;
    return [[-1,-1],[1,-1],[1,1],[-1,1]].map(([i,j])=>({x:clamp(t.x+i*rx),y:clamp(t.y+j*ry)}));};
  const from=tokenFt(attacker,ground),eye=from+eyeFt(attacker.size),base=tokenFt(target,ground),h=eyeFt(target.size);
  const ends=corners(target).flatMap(p=>[base+h*.1,base+h*.5,base+h].map(z=>({...p,z})));
  const blocking=(p,pz,q)=>{
    const dx=q.x-p.x,dy=q.y-p.y,out=[];
    for(const s of segs){
      const ex=s.b.x-s.a.x,ey=s.b.y-s.a.y,det=dx*ey-dy*ex;
      if(Math.abs(det)<1e-15)continue;
      const qx=s.a.x-p.x,qy=s.a.y-p.y,t=(qx*ey-qy*ex)/det,u=(qx*dy-qy*dx)/det;
      if(t<0||t>1||u<0||u>1)continue;
      const z=pz+(q.z-pz)*t;
      if(z<=s.top&&!(z<s.bottom))out.push(s.kind);
    }
    for(const s of hold.slabs)if(Vision.slabBlocks(p,q,pz,q.z,s))out.push("floors"); // Phase 16F: a level surface's floor
    return out;
  };
  let best=null;
  for(const p of corners(attacker)){
    const kinds=new Set();let blocked=0;
    for(const q of ends){const k=blocking(p,eye,q);if(k.length){blocked++;k.forEach(x=>kinds.add(x));}}
    if(!best||blocked<best.blocked)best={blocked,kinds};
    if(!blocked)break;
  }
  const [,level,acBonus]=COVER.find(([n])=>best.blocked>=n);
  const from_=["walls","doors","edges","floors"].filter(k=>best.kinds.has(k));
  const named={walls:"walls",doors:"a closed door",edges:"the edge of higher ground",floors:"a floor between levels"};
  const words=level==="none"?"no cover":level==="total"?"total cover"+(from_.length?" from "+from_.map(k=>named[k]).join(" and "):""):
    level+" cover, +"+acBonus+" AC and Dexterity saves"+(from_.length?", from "+from_.map(k=>named[k]).join(" and "):"");
  return {level,blocked:best.blocked,lines:12,acBonus,from:from_,words};
}
// Phase 16F: a function from a wall to its height band { top, bottom } in a room with these terrain areas.
function wallBands(areas){const shaped=(Array.isArray(areas)?areas:[]).filter(Elevation.shaped);return standing(shaped,Elevation.ground(shaped)).band;}
module.exports=Object.freeze({EYE_FT,eyeFt,edges,geometry,tokenFt,tokenEye,coverBetween,wallBands});
