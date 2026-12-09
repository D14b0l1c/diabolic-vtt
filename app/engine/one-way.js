"use strict";
const Vision=require("./vision");
const MAX_SEGMENTS=100;
// Vision's EPS is private, so mirror its normalized perpendicular-distance
// tolerance (vision.js: EPS=1e-10). Tests pin this to the engine's value.
const EPS=1e-10;
const plain=o=>!!o&&typeof o==="object"&&!Array.isArray(o)&&
  [Object.prototype,null].includes(Object.getPrototypeOf(o));
function wallCopy(segment){
  if(!plain(segment)||Reflect.ownKeys(segment).some(k=>!["a","b","blocks","blocksSight","blocksMovement"].includes(k))||
     !["a","b","blocks"].every(k=>Object.hasOwn(segment,k)))
    throw new TypeError("Invalid one-way wall fields");
  if(segment.blocks!=="left"&&segment.blocks!=="right")
    throw new RangeError("One-way wall must block left or right");
  // Reuse the public wall validator one wall at a time. Validating a
  // whole directional list as ordinary walls would impose a combined
  // sight budget on walls that may never act together.
  const {walls:[wall]}=Vision.validateConfig({
    ambient:"bright",walls:[segment],doors:[],windows:[],lights:[]
  });
  return {...wall,blocks:segment.blocks};
}
function validate(list){
  if(!Array.isArray(list))throw new TypeError("One-way walls must be an array");
  if(list.length>MAX_SEGMENTS)throw new RangeError("At most 100 one-way walls are allowed");
  const out=[];
  for(let i=0;i<list.length;i++){
    if(!Object.hasOwn(list,i))throw new TypeError("Missing one-way wall");
    out.push(wallCopy(list[i]));
  }
  return out;
}
function checkedPoint(p){
  if(!plain(p)||Reflect.ownKeys(p).length!==2||
     !Object.hasOwn(p,"x")||!Object.hasOwn(p,"y")||
     !Number.isFinite(p.x)||!Number.isFinite(p.y))
    throw new TypeError("Invalid source point");
  return p;
}
// Picture coordinates increase to the right and DOWN. Thus the usual
// Cartesian cross product has the opposite sign for visual left/right.
// Use the entire supporting line, including its extensions. Divide by
// segment length (not by its squared length) for the engine's tolerance.
function classify(s,p){
  const dx=s.b.x-s.a.x,dy=s.b.y-s.a.y,len=Math.hypot(dx,dy);
  const distance=(dx/len)*(p.y-s.a.y)-(dy/len)*(p.x-s.a.x);
  return Math.abs(distance)<=EPS?"on":distance<0?"left":"right";
}
function sideOf(segment,point){return classify(wallCopy(segment),checkedPoint(point));}
function wallsFor({oneWay,point}){
  const p=checkedPoint(point),walls=validate(oneWay);
  return walls.filter(s=>s.blocksSight!==false&&classify(s,p)===s.blocks).map(({a,b})=>({a,b}));
}
function flip(segment){
  const s=wallCopy(segment);
  return {...s,blocks:s.blocks==="left"?"right":"left"};
}
module.exports=Object.freeze({MAX_SEGMENTS,validate,sideOf,wallsFor,flip});
