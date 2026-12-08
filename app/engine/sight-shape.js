"use strict";
// MAX_POINTS bounds the plain form (about 24 bytes of JSON a point). A shape
// that needs more is packed: 5 characters a point, each lit area once for the
// whole shape. MAX_PACKED_BYTES bounds that form's JSON (12000 points when it
// is points alone), which leaves room under 64 KiB for the map's name.
const MAX_POINTS=2000,MAX_PACKED_BYTES=60000,UNIT=10000;
const DIGITS="ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
function coordinate(p){
  if(!Number.isFinite(p.x)||!Number.isFinite(p.y)||p.x<0||p.x>1||p.y<0||p.y>1)throw new RangeError("Invalid visibility coordinate");
}
// Packed polygon: the same 4-decimal points as the plain form, as integers
// of 1/10000, x*16384+y in five base-64 digits each. Repeated points and
// points lying on the straight line between their neighbours are left out:
// the outline is the same. Fewer than three points left is no area: "".
function pack(poly,work){
  if(!Array.isArray(poly))throw new TypeError("Invalid visibility polygon");
  if(work){work.polygons++;work.points+=poly.length;}
  const q=[];
  const between=(i,x,y)=>{
    const ax=q[i-2],ay=q[i-1],bx=q[i],by=q[i+1];
    return (bx-ax)*(y-ay)===(by-ay)*(x-ax)&&(bx-ax)*(x-bx)+(by-ay)*(y-by)>=0;
  };
  for(const p of poly){
    coordinate(p);
    const x=Math.round(p.x*UNIT),y=Math.round(p.y*UNIT);
    let n=q.length;
    if(n&&q[n-2]===x&&q[n-1]===y)continue;
    while(n>=4&&between(n-2,x,y))q.length=n-=2;
    q.push(x,y);
  }
  // the outline is closed: the same two rules across its end
  for(let again=true;again&&q.length>=6;){
    const n=q.length;again=true;
    if(q[0]===q[n-2]&&q[1]===q[n-1]||between(n-2,q[0],q[1]))q.length=n-2;
    else if((q[0]-q[n-2])*(q[3]-q[n-1])===(q[1]-q[n-1])*(q[2]-q[n-2])&&(q[0]-q[n-2])*(q[2]-q[0])+(q[1]-q[n-1])*(q[3]-q[1])>=0)q.splice(0,2);
    else again=false;
  }
  if(q.length<6)return {text:"",box:null};
  let text="",x0=1/0,y0=1/0,x1=-1/0,y1=-1/0;
  for(let i=0;i<q.length;i+=2){
    const x=q[i],y=q[i+1],v=x*16384+y;
    text+=DIGITS[v>>>24&63]+DIGITS[v>>>18&63]+DIGITS[v>>>12&63]+DIGITS[v>>>6&63]+DIGITS[v&63];
    if(x<x0)x0=x;if(x>x1)x1=x;if(y<y0)y0=y;if(y>y1)y1=y;
  }
  return {text,box:{x0,y0,x1,y1}};
}
const overlap=(a,b)=>a.x0<b.x1&&b.x0<a.x1&&a.y0<b.y1&&b.y0<a.y1;
// JSON bytes: a polygon is its text, two quotes and a comma; a region with
// lit areas also has its keys; a reference is at most three digits and a comma.
const POLYGON=3,REGION=22,REFERENCE=4,FRAME=64;
function packedShape(seen,viewers,grid,level,work){
  const known=new Map(),regions=[];
  const area=mask=>{
    let a=known.get(mask);
    if(!a)known.set(mask,a={...pack(mask,work),uses:0,index:-1});
    return a;
  };
  seen.forEach((v,i)=>{
    const dark=v.illuminationMasks!==null;
    if(!dark||v.singlePolygon){
      const p=pack(dark?v.polygon:v.losPolygon,work);
      if(p.text)regions.push({los:p,lit:null,cost:p.text.length+POLYGON});
      return;
    }
    const los=pack(v.losPolygon,work);
    if(!los.text)return;
    // An area whose bounding box does not meet the line of sight's cannot
    // show anything to this viewer.
    const lit=[...new Set(v.illuminationMasks.map(area))].filter(a=>a.text&&overlap(a.box,los.box));
    if(!lit.length)return;
    for(const a of lit)a.uses++;
    regions.push({los,lit,cost:los.text.length+REGION,at:viewers[i]?.position});
  });
  let bytes=FRAME,reduced=false;
  for(const r of regions)bytes+=r.cost+(r.lit?r.lit.length*REFERENCE:0);
  for(const a of known.values())if(a.uses)bytes+=a.text.length+POLYGON;
  const release=a=>{bytes-=REFERENCE;if(!--a.uses)bytes-=a.text.length+POLYGON;};
  if(bytes>MAX_PACKED_BYTES){
    // Too much for one shape. Whole lit areas are left out, first the one
    // farthest from the nearest viewer it lights: viewers are shown less
    // than they see, never more.
    reduced=true;
    const w=Number.isFinite(grid?.width)?grid.width:1,h=Number.isFinite(grid?.height)?grid.height:1;
    const used=[...known.values()].filter(a=>a.uses);
    used.forEach((a,k)=>{a.order=k;a.far=1/0;});
    for(const r of regions)if(r.lit)for(const a of r.lit){
      const x=Number.isFinite(r.at?.x)?r.at.x:.5,y=Number.isFinite(r.at?.y)?r.at.y:.5;
      a.far=Math.min(a.far,Math.hypot(((a.box.x0+a.box.x1)/2/UNIT-x)*w,((a.box.y0+a.box.y1)/2/UNIT-y)*h));
    }
    used.sort((a,b)=>b.far-a.far||b.order-a.order);
    for(const a of used){
      if(bytes<=MAX_PACKED_BYTES)break;
      for(const r of regions){
        const k=r.lit&&!r.gone?r.lit.indexOf(a):-1;
        if(k<0)continue;
        r.lit.splice(k,1);release(a);
        if(!r.lit.length){r.gone=true;bytes-=r.cost;}
      }
    }
    // Lines of sight alone are too much: whole regions go, the largest first.
    const rest=regions.filter(r=>!r.gone).sort((a,b)=>b.cost-a.cost||regions.indexOf(b)-regions.indexOf(a));
    for(const r of rest){
      if(bytes<=MAX_PACKED_BYTES)break;
      r.gone=true;bytes-=r.cost;
      if(r.lit)for(const a of r.lit)release(a);
    }
  }
  const areas=[],see=[];
  for(const r of regions){
    if(r.gone)continue;
    if(!r.lit){see.push(r.los.text);continue;}
    see.push({los:r.los.text,lit:r.lit.map(a=>{
      if(a.index<0){a.index=areas.length;areas.push(a.text);}
      return a.index;
    })});
  }
  return {ambient:level,see,areas,...(reduced?{reduced:"dropped"}:{})};
}
// The prepared engine exposes illuminationMasks but not the ambient level.
// Supply ambient from the same configuration when available. Otherwise
// "lit" means bright OR dim (identical geometry); empty viewers need ambient
// explicitly if the caller wants the actual level. No geometry is invented.
// Two forms. Plain, whenever it fits in MAX_POINTS: {ambient, see}, each
// entry a polygon [{x,y}...] or in a dark room {los, lit:[polygon...]}.
// Packed, otherwise: {ambient, see, areas[, reduced:"dropped"]}, polygons as
// pack() writes them, and lit as indices into areas, where each lit area
// stands once however many viewers it lights.
// work, if given, counts what was read: {polygons, points}.
function sightShape({engine,grid,viewers,ambient,work}){
  if(!Array.isArray(viewers))throw new TypeError("Viewers must be an array");
  if(ambient!==undefined&&!["bright","dim","dark"].includes(ambient))throw new RangeError("Invalid ambient");
  let points=0,observed;
  const round=n=>Math.round(n*UNIT)/UNIT;
  function polygon(poly){
    if(work){work.polygons++;work.points+=poly.length;}
    return poly.map(p=>{
      coordinate(p);
      return {x:round(p.x),y:round(p.y)};
    });
  }
  const seen=[];
  for(const viewer of viewers){
    const v=engine.visibility(viewer),dark=v.illuminationMasks!==null;
    const level=dark?"dark":"lit";
    if(observed&&observed!==level)throw new Error("Inconsistent visibility ambient");
    observed=level;
    if(ambient!==undefined&&(ambient==="dark")!==dark)throw new Error("Ambient does not match prepared engine");
    const parts=!dark?[v.losPolygon]:v.singlePolygon?(v.polygon.length>=3?[v.polygon]:[]):v.illuminationMasks.length?[v.losPolygon,...v.illuminationMasks]:[];
    for(const poly of parts){
      if(!Array.isArray(poly))throw new TypeError("Invalid visibility polygon");
      points+=poly.length;
    }
    seen.push(v);
  }
  const level=ambient??observed??"unknown";
  if(points>MAX_POINTS)return packedShape(seen,viewers,grid,level,work);
  const see=[];
  for(const v of seen){
    const dark=v.illuminationMasks!==null;
    if(!dark)see.push(polygon(v.losPolygon));
    else if(v.singlePolygon) {
      if(v.polygon.length>=3)see.push(polygon(v.polygon));
    } else if(v.illuminationMasks.length){
      // Exact representation of the engine's sampled region: LOS intersect
      // union of lit masks. Do not use the LOS envelope alone as visibility.
      see.push({los:polygon(v.losPolygon),lit:v.illuminationMasks.map(polygon)});
    }
  }
  return {ambient:level,see};
}
module.exports=Object.freeze({MAX_POINTS,MAX_PACKED_BYTES,sightShape});
