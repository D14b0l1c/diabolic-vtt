"use strict";
// Pure browser/Node drawing model, with no external dependencies or I/O.
// The local pure grid, exploration and palette helpers remain authoritative.
(function(root,factory){
  if(typeof module==="object"&&module.exports)module.exports=factory(
    require("./exploration"),require("./map-grid"),require("../client/grid-style"));
  else root.MapDrawings=factory(root.Exploration,root.MapGrid,root.GridStyle);
})(typeof globalThis==="object"?globalThis:this,function(E,MapGrid,GridStyle){
  "use strict";
  const MAX_DRAWINGS=200,MAX_POINTS=64;
  const base=["id","kind","colour","shown"];
  const own=(o,k)=>Object.hasOwn(o,k);
  const plain=o=>!!o&&typeof o==="object"&&!Array.isArray(o)&&
    [Object.prototype,null].includes(Object.getPrototypeOf(o));
  const reserved=k=>k==="prototype"||own(Object.prototype,k);
  function record(o,keys,label){
    if(!plain(o)||Reflect.ownKeys(o).length!==keys.length||!keys.every(k=>own(o,k)))
      throw new TypeError("Invalid "+label+" fields.");
  }
  function number(n,min,max,label){
    if(typeof n!=="number"||!Number.isFinite(n)||n<min||n>max)
      throw new RangeError("Invalid "+label+".");
    return n;
  }
  function point(p){
    record(p,["x","y"],"drawing point");
    return {x:number(p.x,0,1,"point x"),y:number(p.y,0,1,"point y")};
  }
  function pointsCopy(points,min,max){
    if(!Array.isArray(points)||points.length<min||points.length>max)
      throw new RangeError("Invalid number of drawing points.");
    const out=[];
    for(let i=0;i<points.length;i++){
      if(!own(points,i))throw new TypeError("Missing drawing point.");
      out.push(point(points[i]));
    }
    return out;
  }
  function idCheck(id){
    if(typeof id!=="string"||!id.length||[...id].length>64||reserved(id)||/[\x00-\x1f\x7f-\x9f]/.test(id))
      throw new TypeError("Invalid drawing id.");
  }
  // Line/arrow/path/rect use points; circle uses centre and radius;
  // text uses point and text. Circle radius is in picture-width units.
  // With no aspect ratio in the model, only its centre is a bounded
  // anchor; the renderer may clip the circumference at the picture.
  function copy(d){
    if(!plain(d)||!own(d,"kind"))throw new TypeError("Invalid drawing.");
    let geometry;
    switch(d.kind){
      case "line":case "arrow":case "rect":
        record(d,[...base,"points"],"drawing");
        geometry={points:pointsCopy(d.points,2,2)};break;
      case "path":
        record(d,[...base,"points"],"drawing");
        geometry={points:pointsCopy(d.points,3,MAX_POINTS)};break;
      case "circle":
        record(d,[...base,"centre","radius"],"drawing");
        geometry={centre:point(d.centre),radius:number(d.radius,0,1,"circle radius")};
        if(!geometry.radius)throw new RangeError("Circle radius must be positive.");
        break;
      case "text":
        record(d,[...base,"point","text"],"drawing");
        if(typeof d.text!=="string"||[...d.text].length<1||[...d.text].length>40||
          /[\x00-\x1f\x7f-\x9f]/.test(d.text))
          throw new RangeError("Drawing text must contain 1 to 40 characters without control characters.");
        geometry={point:point(d.point),text:d.text};break;
      default:throw new RangeError("Unknown drawing kind.");
    }
    idCheck(d.id);
    if(!GridStyle.colours().some(c=>c.name===d.colour))throw new RangeError("Unknown drawing colour.");
    if(typeof d.shown!=="boolean")throw new TypeError("Drawing shown must be a boolean.");
    return {id:d.id,kind:d.kind,...geometry,colour:d.colour,shown:d.shown};
  }
  function validate(list){
    if(!Array.isArray(list))throw new TypeError("Drawings must be an array.");
    if(list.length>MAX_DRAWINGS)throw new RangeError("At most 200 drawings are allowed.");
    const out=[],ids=new Set();
    for(let i=0;i<list.length;i++){
      if(!own(list,i))throw new TypeError("Missing drawing.");
      const d=copy(list[i]);
      if(ids.has(d.id))throw new RangeError("Duplicate drawing id.");
      ids.add(d.id);out.push(d);
    }
    return out;
  }
  function find(list,id){
    idCheck(id);
    const i=list.findIndex(d=>d.id===id);
    if(i<0)throw new RangeError("Unknown drawing id.");
    return i;
  }
  function add(list,drawing){return validate([...validate(list),drawing]);}
  function update(list,id,changes){
    const out=validate(list),i=find(out,id),d=out[i];
    // IDs and kinds identify a saved shape; edit only its own geometry,
    // colour and visibility, not a different shape's fields.
    if(!plain(changes)||!Reflect.ownKeys(changes).every(k=>k!=="id"&&k!=="kind"&&own(d,k)))
      throw new TypeError("Unknown or immutable drawing field.");
    out[i]=copy({...d,...changes});return out;
  }
  function move(list,id,dx,dy){
    const out=validate(list),i=find(out,id),d=out[i];
    number(dx,-1,1,"horizontal movement");number(dy,-1,1,"vertical movement");
    const shift=p=>point({x:p.x+dx,y:p.y+dy});
    const changes=d.points?{points:d.points.map(shift)}:
      d.kind==="circle"?{centre:shift(d.centre)}:{point:shift(d.point)};
    out[i]=copy({...d,...changes});return out;
  }
  function remove(list,id){const out=validate(list);out.splice(find(out,id),1);return out;}
  function clear(list){validate(list);return [];}
  function forDM(list){return validate(list);}
  const anchors=d=>d.points||(d.kind==="circle"?[d.centre]:[d.point]);
  function forPlayer({drawings,seen,explored,grid}){
    const shown=validate(drawings).filter(d=>d.shown);
    // No sets means vision is off. If either is supplied, use the
    // supplied set(s) only, refusing mismatched grids, never fail open.
    if(seen===undefined&&explored===undefined)return shown;
    const blank=E.empty(grid),asSet=s=>s===undefined?blank:Array.isArray(s)?E.add(blank,s):E.union(blank,s);
    const known=E.union(asSet(seen),asSet(explored));
    // Same squareOf / whole-square and outer-edge policy as map-pins.
    // E.empty has already validated the grid and computed the exact layout.
    const g=MapGrid.createGrid(grid.width,grid.height,grid.squaresAcross??30,
      grid.squareSizePx===undefined?undefined:{squareSizePx:grid.squareSizePx,offsetXPx:grid.offsetXPx,offsetYPx:grid.offsetYPx});
    function axis(value,length,offset,count,index){
      const end=offset+count*g.squareSizePx;
      return value===1&&Math.abs(end-length)<=8*Number.EPSILON*length?count-1:index;
    }
    function visible(p){
      const {col,row}=g.squareOf({x:p.x*g.width,y:p.y*g.height});
      const c=axis(p.x,g.width,g.offsetXPx,blank.cols,col),r=axis(p.y,g.height,g.offsetYPx,blank.rows,row);
      return c>=0&&r>=0&&c<blank.cols&&r<blank.rows&&E.has(known,r*blank.cols+c);
    }
    return shown.filter(d=>anchors(d).some(visible));
  }
  // Ramer-Douglas-Peucker with a bounded output: choose the largest
  // remaining deviation first, deterministic tie-breaking by input
  // order. At most 62 splits, no recursion or unbounded stack.
  function simplify(points,tolerance){
    const p=pointsCopy(points,1,Number.MAX_SAFE_INTEGER);
    number(tolerance,0,Number.MAX_VALUE,"stroke tolerance");
    if(p.length<=2)return p;
    function span(start,end){
      const a=p[start],b=p[end],dx=b.x-a.x,dy=b.y-a.y,len=dx*dx+dy*dy;
      let index=-1,distance=-1;
      for(let i=start+1;i<end;i++){
        const q=p[i],t=len?Math.max(0,Math.min(1,((q.x-a.x)*dx+(q.y-a.y)*dy)/len)):0;
        const d=Math.hypot(q.x-(a.x+t*dx),q.y-(a.y+t*dy));
        if(d>distance){distance=d;index=i;}
      }
      return {start,end,index,distance};
    }
    const keep=[0,p.length-1],pending=[span(0,p.length-1)];
    while(keep.length<MAX_POINTS&&pending.length){
      pending.sort((a,b)=>b.distance-a.distance||a.index-b.index);
      const s=pending.shift();
      if(s.index<0||s.distance<=tolerance)break;
      keep.push(s.index);
      if(s.index-s.start>1)pending.push(span(s.start,s.index));
      if(s.end-s.index>1)pending.push(span(s.index,s.end));
    }
    return keep.sort((a,b)=>a-b).map(i=>p[i]);
  }
  return Object.freeze({MAX_DRAWINGS,MAX_POINTS,validate,add,update,move,remove,clear,forDM,forPlayer,simplify});
});
