"use strict";
const Vision=require("./vision");
const MAX_AREAS=64,MAX_POINTS=32,MAX_LABEL=60,EPS=1e-10;
const FLAGS=["difficultTerrain","obscured","hazard"];
// Elevation (Phase 16A): a flat height or a slope (stairs, ramp), whole feet from -500 to 500.
const MIN_FEET=-500,MAX_FEET=500,TOWARD=["up","down","left","right"];
const own=(o,k)=>Object.hasOwn(o,k);
function record(o,required,optional=[]){
  if(!o||typeof o!=="object"||Array.isArray(o)||![Object.prototype,null].includes(Object.getPrototypeOf(o))||
    required.some(k=>!own(o,k))||Reflect.ownKeys(o).some(k=>!required.includes(k)&&!optional.includes(k)))
    throw new TypeError("Invalid terrain fields.");
}
function point(p){
  record(p,["x","y"]);
  if(![p.x,p.y].every(n=>Number.isFinite(n)&&n>=0&&n<=1))throw new RangeError("Terrain points must be inside the picture.");
  return {x:p.x,y:p.y};
}
const cross=(a,b,c)=>(b.x-a.x)*(c.y-a.y)-(b.y-a.y)*(c.x-a.x);
const same=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y)<=EPS;
function on(p,a,b){
  return Math.abs(cross(a,b,p))<=EPS*Math.hypot(b.x-a.x,b.y-a.y)&&
    p.x>=Math.min(a.x,b.x)-EPS&&p.x<=Math.max(a.x,b.x)+EPS&&
    p.y>=Math.min(a.y,b.y)-EPS&&p.y<=Math.max(a.y,b.y)+EPS;
}
function intersects(a,b,c,d){
  if(on(a,c,d)||on(b,c,d)||on(c,a,b)||on(d,a,b))return true;
  return (cross(a,b,c)>0)!==(cross(a,b,d)>0)&&(cross(c,d,a)>0)!==(cross(c,d,b)>0);
}
function edges(poly){return poly.map((a,i)=>[a,poly[(i+1)%poly.length]]);}
function polygon(points){
  if(!Array.isArray(points)||points.length<3||points.length>MAX_POINTS)throw new RangeError("A terrain area needs 3 to 32 points.");
  const poly=Array.from(points,point),n=poly.length;
  for(let i=0;i<n;i++)for(let j=i+1;j<n;j++)if(same(poly[i],poly[j]))throw new RangeError("Terrain points must be distinct.");
  const sides=edges(poly);
  for(let i=0;i<n;i++){
    const [a,b]=sides[i],c=poly[(i+2)%n];
    if(on(c,a,b)||on(a,b,c))throw new RangeError("Terrain edges must not overlap.");
    for(let j=i+1;j<n;j++){
      if(j===i+1||i===0&&j===n-1)continue;
      if(intersects(a,b,...sides[j]))throw new RangeError("Terrain edges must not cross or touch each other.");
    }
  }
  const area=sides.reduce((sum,[a,b])=>sum+a.x*b.y-a.y*b.x,0);
  if(Math.abs(area)<=EPS)throw new RangeError("A terrain area must have a nonzero area.");
  return poly;
}
function feet(v){
  if(!Number.isInteger(v)||v<MIN_FEET||v>MAX_FEET)throw new RangeError("A terrain height must be a whole number of feet from -500 to 500.");
  return v;
}
function validate(areas){
  if(!Array.isArray(areas)||areas.length>MAX_AREAS)throw new RangeError("A room holds at most 64 terrain areas.");
  const ids=new Set();
  return Array.from(areas,a=>{
    record(a,["points",...FLAGS],["label","elevation","slope","underFt","levelId"]);
    const out={points:polygon(a.points)};
    if(own(a,"label")){
      if(typeof a.label!=="string"||a.label.length>MAX_LABEL||/[\x00-\x1f\x7f]/.test(a.label))throw new TypeError("A terrain label must be at most 60 characters on one line.");
      if(a.label.trim())out.label=a.label.trim();
    }
    for(const k of FLAGS){
      if(typeof a[k]!=="boolean")throw new TypeError("Terrain properties must be true or false.");
      out[k]=a[k];
    }
    if(own(a,"elevation")&&own(a,"slope"))throw new TypeError("A terrain area has a height or a slope, not both.");
    if(own(a,"elevation"))out.elevation=feet(a.elevation);
    if(own(a,"slope")){
      record(a.slope,["toward","fromFt","toFt"]);
      if(!TOWARD.includes(a.slope.toward))throw new RangeError("A slope rises toward up, down, left or right.");
      out.slope={toward:a.slope.toward,fromFt:feet(a.slope.fromFt),toFt:feet(a.slope.toFt)};
    }
    // Phase 16F: a level surface (a bridge, a balcony) is flat ground with open space under it, its underside underFt feet
    // high, below its top. Something can pass under it.
    if(own(a,"underFt")){
      if(!own(out,"elevation"))throw new TypeError("A level surface is flat: give it a height, not a slope.");
      if(!Number.isInteger(a.underFt)||a.underFt<MIN_FEET||a.underFt>=out.elevation)throw new RangeError("A level surface's underside is a whole number of feet below its top, from -500 up.");
      out.underFt=a.underFt;
    }
    // its levelId names it for the tokens standing on it and the walls standing on it, through edits of its height
    if(own(a,"levelId")){
      if(!own(out,"underFt"))throw new TypeError("Only a level surface has a level id.");
      if(typeof a.levelId!=="string"||!/^[A-Za-z0-9_-]{1,40}$/.test(a.levelId))throw new RangeError("A level id is 1 to 40 letters, digits, - or _.");
      out.levelId=a.levelId;
    }
    if(own(out,"levelId")){if(ids.has(out.levelId))throw new RangeError("Two level surfaces have the same level id.");ids.add(out.levelId);}
    if(!FLAGS.some(k=>out[k])&&!own(out,"elevation")&&!out.slope)throw new RangeError("A terrain area needs at least one property.");
    return out;
  });
}
function contains(poly,p){
  let inside=false;
  for(const [a,b] of edges(poly)){
    if(on(p,a,b))return true;
    if((a.y>p.y)!==(b.y>p.y)&&p.x<(b.x-a.x)*(p.y-a.y)/(b.y-a.y)+a.x)inside=!inside;
  }
  return inside;
}
function areasAt(areas,at){
  const p=point(at);
  return validate(areas).flatMap((a,index)=>contains(a.points,p)?[index]:[]);
}
// The token is an axis-aligned square in picture pixels. Its straight sweep
// is the convex hull of the start and end footprints, not a bounding box.
function hull(points){
  const sorted=points.slice().sort((a,b)=>a.x-b.x||a.y-b.y);
  function half(list){
    const out=[];
    for(const p of list){
      while(out.length>=2&&cross(out.at(-2),out.at(-1),p)<=0)out.pop();
      out.push(p);
    }
    return out;
  }
  return half(sorted).slice(0,-1).concat(half(sorted.reverse()).slice(0,-1));
}
function overlap(a,b){
  return a.some(p=>contains(b,p))||b.some(p=>contains(a,p))||
    edges(a).some(e=>edges(b).some(f=>intersects(...e,...f)));
}
function movement({areas,grid,from,to,size=1}){
  const list=validate(areas),a=point(from),b=point(to),g=Vision.validateGrid(grid);
  if(!Number.isFinite(size)||size<.5||size>6)throw new RangeError("Invalid terrain token size.");
  const square=g.squareSizePx??g.width/g.squaresAcross,rx=size*square/(2*g.width),ry=size*square/(2*g.height);
  const footprint=p=>[{x:p.x-rx,y:p.y-ry},{x:p.x+rx,y:p.y-ry},{x:p.x+rx,y:p.y+ry},{x:p.x-rx,y:p.y+ry}];
  const start=footprint(a),end=footprint(b),sweep=hull([...start,...end]);
  return list.flatMap((area,index)=>{
    const poly=area.points,starts=overlap(poly,start),ends=overlap(poly,end);
    if(!starts&&!ends&&!overlap(poly,sweep))return [];
    return [{index,starts,ends,enters:!starts&&ends,leaves:starts&&!ends,crosses:!starts&&!ends}];
  });
}
// A departure alone does not announce terrain. A crossing or destination
// does, once, regardless of how many areas or properties are involved.
function message(args){
  const areas=validate(args.areas),hits=movement({...args,areas}).filter(h=>h.ends||h.crosses);
  const difficult=hits.some(h=>areas[h.index].difficultTerrain);
  const hazardous=hits.some(h=>!h.starts&&areas[h.index].hazard);
  // Authored hazard labels belong to the DM's separate prompt only.
  if(!hazardous)return difficult?"This ground is difficult terrain.":null;
  return "This ground is hazardous"+(difficult?" and is difficult terrain.":".");
}
module.exports=Object.freeze({MAX_AREAS,MAX_POINTS,MAX_LABEL,MIN_FEET,MAX_FEET,TOWARD,validate,contains,areasAt,movement,message});
