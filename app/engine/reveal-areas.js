"use strict";
const E=require("./exploration");
const MAX_PATCHES=200;
function record(v,keys,label){
  if(!v||typeof v!=="object"||Array.isArray(v)||![Object.prototype,null].includes(Object.getPrototypeOf(v))||
     Reflect.ownKeys(v).length!==keys.length||!keys.every(k=>Object.hasOwn(v,k)))
    throw new TypeError("Invalid "+label);
}
function patchCopy(p){
  record(p,["kind","rect"],"reveal patch");
  if(p.kind!=="reveal"&&p.kind!=="hide")throw new RangeError("Patch kind must be reveal or hide");
  record(p.rect,["x","y","w","h"],"patch rectangle");
  const {x,y,w,h}=p.rect;
  if(![x,y,w,h].every(Number.isFinite)||x<0||y<0||w<=0||h<=0||
     x>1||y>1||w>1||h>1||x+w>1||y+h>1)
    throw new RangeError("Patch rectangle must have positive size and lie inside the picture");
  return {kind:p.kind,rect:{x,y,w,h}};
}
function validate(list){
  if(!Array.isArray(list))throw new TypeError("Patches must be an array");
  if(list.length>MAX_PATCHES)throw new RangeError("At most 200 reveal or hide patches are allowed");
  const out=[];
  for(let i=0;i<list.length;i++){
    if(!Object.hasOwn(list,i))throw new TypeError("Missing patch");
    out.push(patchCopy(list[i]));
  }
  return out;
}
function add(list,patch){return validate([...validate(list),patch]);}
function remove(list,index){
  const out=validate(list);
  if(!Number.isInteger(index)||index<0||index>=out.length)throw new RangeError("Patch index out of range");
  out.splice(index,1);return out;
}
function clear(list){validate(list);return [];}

// 'seen' is the row-major index array returned by E.squaresSeen;
// 'explored' is E's immutable square bitset. Accept a square bitset for
// seen as well, preserving its representation in the returned result.
// Apply only to the supplied view, not to the persistent exploration
// history. A subsequent reveal can restore remembered squares but cannot
// fabricate current visibility after a hide.
function apply({patches,seen,explored,grid}){
  const list=validate(patches),blank=E.empty(grid);
  const remembered=E.union(blank,explored);
  const seenIsArray=Array.isArray(seen);
  const visible=seenIsArray?E.add(blank,seen):E.union(blank,seen);
  // E owns the exact whole-square layout, including partial strips and
  // calibration. Use its centre sampling helper once to classify each
  // square by the last applicable patch. Zero means untouched.
  const winners=new Int8Array(blank.cols*blank.rows);
  let i=0;
  E.squaresSeen({grid,viewer:null,engine:{classify(_viewer,p){
    for(let j=list.length-1;j>=0;j--){
      const {kind,rect:r}=list[j];
      if(p.x>=r.x&&p.x<=r.x+r.w&&p.y>=r.y&&p.y<=r.y+r.h){
        winners[i]=kind==="hide"?-1:1;break;
      }
    }
    i++;return "dark";
  }}});
  // Later reveal overrides an earlier hide for exploration. For seen,
  // a reveal must never add visibility: only the original seen bits
  // survive, except that ANY hide removes them until actual sight is
  // recomputed by the caller. This also handles hide then reveal.
  // Compute hidden-at-any-time squares via the same centre sampler.
  const hidden=new Set(list.some(p=>p.kind==="hide")?E.squaresSeen({
    grid,viewer:null,engine:{classify(_viewer,p){
      return list.some(({kind,rect:r})=>kind==="hide"&&p.x>=r.x&&p.x<=r.x+r.w&&p.y>=r.y&&p.y<=r.y+r.h)?"bright":"dark";
    }}
  }):[]);
  const now=[],memory=[];
  // fogFor enumerates the set once, without repeatedly validating every
  // bitset byte through has(). Rebuild through E.add so padding and
  // immutable layout identity stay exactly as in exploration.js.
  const oldNow=new Set(E.fogFor({explored:visible,visibleNow:[],grid}).exploredNotVisible);
  const oldMemory=new Set(E.fogFor({explored:remembered,visibleNow:[],grid}).exploredNotVisible);
  for(let k=0;k<winners.length;k++){
    if(oldNow.has(k)&&!hidden.has(k))now.push(k);
    if(winners[k]===1||winners[k]===0&&oldMemory.has(k))memory.push(k);
  }
  return {seen:seenIsArray?now:E.add(blank,now),explored:E.add(blank,memory)};
}
module.exports=Object.freeze({MAX_PATCHES,validate,add,remove,clear,apply});
