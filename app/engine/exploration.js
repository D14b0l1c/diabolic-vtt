"use strict";
const Vision=require("./vision");

// Whole squares only, indexed in row-major order. Exploration is bounded to
// 120 x 120 whole squares (1800 bitset bytes before base64, plus header).
// Larger calibrated or unusually tall grids are refused, never truncated.
const MAX_AXIS=120;
function layout(grid){
  const g=Vision.validateGrid(grid);
  const size=g.squareSizePx===undefined?g.width/g.squaresAcross:g.squareSizePx;
  const x=g.offsetXPx??0,y=g.offsetYPx??0;
  const whole=n=>Math.floor(n+8*Number.EPSILON*Math.max(1,Math.abs(n)));
  const cols=whole((g.width-x)/size),rows=whole((g.height-y)/size);
  if(cols>MAX_AXIS||rows>MAX_AXIS)throw new RangeError("Exploration supports at most 120 whole squares per axis");
  // Include physical calibration in the identity, not merely dimensions:
  // two grids with identical counts but different centres cannot share history.
  const key=JSON.stringify([g.width,g.height,size,x,y]);
  return {cols,rows,key,size,x,y,width:g.width,height:g.height};
}
function make(l,bytes){
  return Object.freeze({cols:l.cols,rows:l.rows,key:l.key,bits:Object.freeze(Array.from(bytes))});
}
function check(e){
  if(!e||!Number.isInteger(e.cols)||!Number.isInteger(e.rows)||e.cols<0||e.rows<0||e.cols>MAX_AXIS||e.rows>MAX_AXIS||typeof e.key!=="string"||!Array.isArray(e.bits)||e.bits.length!==Math.ceil(e.cols*e.rows/8)||e.bits.some(b=>!Number.isInteger(b)||b<0||b>255))
    throw new TypeError("Invalid exploration set");
  const rem=e.cols*e.rows%8;
  if(rem&&e.bits.at(-1)>>>rem)throw new RangeError("Invalid exploration padding");
  return e;
}
function same(a,b){
  if(a.cols!==b.cols||a.rows!==b.rows||a.key!==b.key)throw new RangeError("Exploration grid does not match");
}
function index(i,e){
  if(!Number.isInteger(i)||i<0||i>=e.cols*e.rows)throw new RangeError("Square index outside exploration grid");
  return i;
}
function bit(e,i){return !!(e.bits[i>>3]&(1<<(i&7)));}
function empty(grid){
  const l=layout(grid);
  return make(l,new Uint8Array(Math.ceil(l.cols*l.rows/8)));
}
function add(explored,squares){
  const e=check(explored),bytes=e.bits.slice();
  for(const i of squares){index(i,e);bytes[i>>3]|=1<<(i&7);}
  return make(e,bytes);
}
function has(explored,i){
  const e=check(explored);return bit(e,index(i,e));
}
function union(a,b){
  check(a);check(b);same(a,b);
  return make(a,a.bits.map((v,i)=>v|b.bits[i]));
}
function count(explored){
  const e=check(explored);let n=0;
  for(let b of e.bits)while(b){b&=b-1;n++;}
  return n;
}
// Versioned ASCII header with dimensions and physical identity, followed by
// canonical base64 of the bitset. No arbitrary allocation from stored input.
function encode(explored){
  const e=check(explored);
  return "E1:"+e.cols+":"+e.rows+":"+e.key+":"+Buffer.from(e.bits).toString("base64");
}
function decode(text,grid){
  const e=empty(grid),prefix="E1:"+e.cols+":"+e.rows+":"+e.key+":";
  if(typeof text!=="string"||!text.startsWith(prefix))throw new RangeError("Exploration grid or version does not match");
  const body=text.slice(prefix.length),length=e.bits.length;
  if(body.length!==4*Math.ceil(length/3))throw new RangeError("Invalid exploration bitset length");
  const bytes=Buffer.from(body,"base64");
  if(bytes.length!==length||bytes.toString("base64")!==body)throw new RangeError("Invalid exploration base64");
  return check(make(e,bytes));
}
function squaresSeen({engine,grid,viewer}){
  const l=layout(grid),out=[];
  for(let row=0;row<l.rows;row++)for(let col=0;col<l.cols;col++){
    const p={x:(l.x+(col+.5)*l.size)/l.width,y:(l.y+(row+.5)*l.size)/l.height};
    const level=engine.classify(viewer,p);
    if(level==="bright"||level==="dim")out.push(row*l.cols+col);
  }
  return out;
}
function fogFor({explored,visibleNow,grid}){
  const e=check(explored);same(e,layout(grid));
  const now=new Set();
  for(const i of visibleNow)now.add(index(i,e));
  const visible=[],remembered=[],unseen=[];
  for(let i=0;i<e.cols*e.rows;i++){
    (now.has(i)?visible:bit(e,i)?remembered:unseen).push(i);
  }
  return {visibleNow:visible,exploredNotVisible:remembered,neverSeen:unseen};
}
module.exports=Object.freeze({MAX_AXIS,squaresSeen,empty,add,has,union,count,encode,decode,fogFor});
