"use strict";
const E=require("./exploration");
const Vision=require("./vision");
const MapGrid=require("./map-grid");
const MAX_PINS=100;
const fields=["id","x","y","title","note","shown"];
const editable=fields.slice(1);
function plain(v){
  return v!==null&&typeof v==="object"&&!Array.isArray(v)&&
    [Object.prototype,null].includes(Object.getPrototypeOf(v));
}
function idCheck(id){
  if(typeof id!=="string"||!id.length||/[\x00-\x1f\x7f]/.test(id))
    throw new TypeError("Invalid pin id");
}
function pinCopy(p){
  if(!plain(p)||Reflect.ownKeys(p).length!==fields.length||
     !fields.every(k=>Object.hasOwn(p,k)))throw new TypeError("Invalid pin fields");
  const {id,x,y,title,note,shown}=p;
  idCheck(id);
  if(![x,y].every(v=>Number.isFinite(v)&&v>=0&&v<=1))
    throw new RangeError("Pin position must be inside the picture");
  if(typeof title!=="string"||!title.trim()||[...title].length>60)
    throw new RangeError("Pin title must contain 1 to 60 characters");
  if(typeof note!=="string"||[...note].length>2000)
    throw new RangeError("Pin note must contain at most 2000 characters");
  // Text is kept literally, not interpreted as markup. The eventual UI
  // must render titles and notes as text, never as HTML.
  if(/[\x00-\x1f\x7f]/.test(title)||/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/.test(note))
    throw new TypeError("Invalid control character in pin text");
  if(typeof shown!=="boolean")throw new TypeError("Pin shown must be a boolean");
  return {id,x,y,title,note,shown};
}
function validate(list){
  if(!Array.isArray(list))throw new TypeError("Pins must be an array");
  if(list.length>MAX_PINS)throw new RangeError("At most 100 pins are allowed");
  const out=[],ids=new Set();
  for(let i=0;i<list.length;i++){
    if(!Object.hasOwn(list,i))throw new TypeError("Missing pin");
    const p=pinCopy(list[i]);
    if(ids.has(p.id))throw new RangeError("Duplicate pin id");
    ids.add(p.id);out.push(p);
  }
  return out;
}
function add(list,pin){return validate([...validate(list),pin]);}
function find(list,id){
  idCheck(id);
  const i=list.findIndex(p=>p.id===id);
  if(i<0)throw new RangeError("Unknown pin id");
  return i;
}
function update(list,id,changes){
  const out=validate(list),i=find(out,id);
  if(!plain(changes)||!Reflect.ownKeys(changes).every(k=>editable.includes(k)))
    throw new TypeError("Unknown or invalid pin change field");
  out[i]=pinCopy({...out[i],...changes});
  return out;
}
function move(list,id,x,y){return update(list,id,{x,y});}
function remove(list,id){
  const out=validate(list);out.splice(find(out,id),1);return out;
}
function forDM(pins){return validate(pins);}
function forPlayer({pins,seen,explored,grid}){
  const list=validate(pins),blank=E.empty(grid),g=Vision.validateGrid(grid);
  // Accept the index array returned by squaresSeen or an exploration bitset.
  // Verify grid identity before using any remembered or visible square.
  const current=Array.isArray(seen)?E.add(blank,seen):E.union(blank,seen);
  const known=E.union(current,explored);
  const map=MapGrid.createGrid(g.width,g.height,g.squaresAcross??30,
    g.squareSizePx===undefined?undefined:{squareSizePx:g.squareSizePx,offsetXPx:g.offsetXPx,offsetYPx:g.offsetYPx});
  const out=[];
  for(const p of list){
    if(!p.shown)continue;
    // Do not clamp into a known square: the partial strips excluded from
    // exploration must not disclose pins. A picture/grid outer boundary
    // is included in the last square only if that square reaches it.
    const px=p.x*g.width,py=p.y*g.height;
    const {col,row}=map.squareOf({x:px,y:py});
    const endX=map.offsetXPx+blank.cols*map.squareSizePx;
    const endY=map.offsetYPx+blank.rows*map.squareSizePx;
    const c=p.x===1&&Math.abs(endX-g.width)<=8*Number.EPSILON*g.width?blank.cols-1:col;
    const r=p.y===1&&Math.abs(endY-g.height)<=8*Number.EPSILON*g.height?blank.rows-1:row;
    if(c<0||r<0||c>=blank.cols||r>=blank.rows)continue;
    if(!E.has(known,r*blank.cols+c))continue;
    const {id,x,y,title,note}=p;
    out.push({id,x,y,title,note});
  }
  return out;
}
module.exports=Object.freeze({MAX_PINS,validate,add,update,move,remove,forPlayer,forDM});
