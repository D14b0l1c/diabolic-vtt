"use strict";
const MAX_POINTS=2000;
const round=n=>Math.round(n*10000)/10000;
const cross=(a,b,c)=>(b.x-a.x)*(c.y-a.y)-(b.y-a.y)*(c.x-a.x);
function polygon(poly){
  if(!Array.isArray(poly))throw new TypeError("Invalid visibility polygon");
  return poly.map(p=>{
    if(!Number.isFinite(p.x)||!Number.isFinite(p.y)||p.x<0||p.x>1||p.y<0||p.y>1)throw new RangeError("Invalid visibility coordinate");
    return {x:p.x,y:p.y};
  });
}
const rounded=p=>p.map(q=>({x:round(q.x),y:round(q.y)}));
const size=r=>Array.isArray(r)?r.length:r.los.length+r.lit.reduce((n,p)=>n+p.length,0);
const total=regions=>regions.reduce((n,r)=>n+size(r),0);
function bounds(poly){
  let x0=Infinity,y0=Infinity,x1=-Infinity,y1=-Infinity;
  for(const p of poly){x0=Math.min(x0,p.x);y0=Math.min(y0,p.y);x1=Math.max(x1,p.x);y1=Math.max(y1,p.y);}
  return {x0,y0,x1,y1};
}
const overlaps=(a,b)=>a.x0<=b.x1&&b.x0<=a.x1&&a.y0<=b.y1&&b.y0<=a.y1;
function signedArea(p){let a=0;for(let i=0;i<p.length;i++){const q=p[i],r=p[(i+1)%p.length];a+=q.x*r.y-q.y*r.x;}return a/2;}
function contains(poly,p){
  let yes=false;
  for(let i=0,j=poly.length-1;i<poly.length;j=i++){
    const a=poly[i],b=poly[j];
    if((a.y>p.y)!==(b.y>p.y)&&p.x<(b.x-a.x)*(p.y-a.y)/(b.y-a.y)+a.x)yes=!yes;
  }
  return yes;
}
function on(a,b,p){
  return Math.abs(cross(a,b,p))<=1e-14&&p.x>=Math.min(a.x,b.x)-1e-14&&p.x<=Math.max(a.x,b.x)+1e-14&&p.y>=Math.min(a.y,b.y)-1e-14&&p.y<=Math.max(a.y,b.y)+1e-14;
}
function intersects(a,b,c,d){
  const x=cross(a,b,c),y=cross(a,b,d),z=cross(c,d,a),w=cross(c,d,b);
  return (x>0&&y<0||x<0&&y>0)&&(z>0&&w<0||z<0&&w>0)||on(a,b,c)||on(a,b,d)||on(c,d,a)||on(c,d,b);
}
function pixelDistance(p,a,b,g){
  const x=(p.x-a.x)*g.width,y=(p.y-a.y)*g.height,u=(b.x-a.x)*g.width,v=(b.y-a.y)*g.height;
  const t=u||v?Math.max(0,Math.min(1,(x*u+y*v)/(u*u+v*v))):0;
  return Math.hypot(x-t*u,y-t*v);
}
// Inward-only vertex removal: a convex ear whose new chord does not cross
// any other edge. The removed original vertices must all stay within 0.1
// square of that chord. This is a cumulative bound, not a per-step bound.
// Rounding is checked separately against the original polygon.
function simplify(poly,g,tolerance){
  const sign=Math.sign(signedArea(poly));
  if(!sign||poly.length<3)return [];
  const nodes=poly.map((p,i)=>({p,i}));
  // Repeated sweeps are bounded by the number of removed vertices.
  let changed=true;
  while(changed&&nodes.length>3){
    changed=false;
    for(let i=0;i<nodes.length&&nodes.length>3;i++){
      const n=nodes.length,a=nodes[(i+n-1)%n],b=nodes[i],c=nodes[(i+1)%n];
      if(sign*cross(a.p,b.p,c.p)<0)continue;
      let fits=true;
      for(let j=(a.i+1)%poly.length;j!==c.i;j=(j+1)%poly.length)
        if(pixelDistance(poly[j],a.p,c.p,g)>tolerance){fits=false;break;}
      if(!fits)continue;
      // A chord may touch its adjacent edges at its endpoints only.
      for(let j=0;j<n;j++){
        const u=nodes[j],v=nodes[(j+1)%n];
        if(u===a||u===b||u===c||v===a||v===b||v===c)continue;
        if(intersects(a.p,c.p,u.p,v.p)){fits=false;break;}
      }
      if(!fits)continue;
      nodes.splice(i,1);changed=true;i--;
    }
  }
  return nodes.map(n=>n.p);
}
// For reduction, quantize inward rather than trusting nearest rounding.
// Every output edge must stay inside the original polygon. Reject any
// crossing or touching of its boundary: a strict interior ring is safe.
// A rounded candidate can fail near a wall; try nearby lattice points.
// The same 0.1-square tolerance includes both simplification and rounding.
function safeRound(candidate,original,g,tolerance){
  if(candidate.length<3)return [];
  const out=[];
  for(const p of candidate){
    const x=round(p.x),y=round(p.y),choices=[];
    for(let i=-2;i<=2;i++)for(let j=-2;j<=2;j++){
      const q={x:round(x+i/10000),y:round(y+j/10000)};
      if(q.x<0||q.x>1||q.y<0||q.y>1)continue;
      const d=pixelDistance(q,p,p,g);
      if(d<=tolerance&&contains(original,q))choices.push({q,d});
    }
    choices.sort((a,b)=>a.d-b.d||a.q.x-b.q.x||a.q.y-b.q.y);
    if(!choices.length)return [];
    out.push(choices[0].q);
  }
  if(Math.sign(signedArea(out))!==Math.sign(signedArea(original)))return [];
  for(let i=0;i<out.length;i++){
    const a=out[i],b=out[(i+1)%out.length];
    for(let j=0;j<original.length;j++){
      if(intersects(a,b,original[j],original[(j+1)%original.length]))return [];
    }
    for(let j=i+2;j<out.length;j++){
      if(i===0&&j===out.length-1)continue;
      if(intersects(a,b,out[j],out[(j+1)%out.length]))return [];
    }
  }
  return out;
}
// Last resort: inscribed grid-aligned rectangles. Each rectangle is tested
// against every original boundary and is strictly interior to the polygon.
// Used only when a safe rounded outline cannot be made or fitted. This
// can hide more than 0.1 square; the tolerance applies to simplification,
// not to dropping entire visible regions in the minimal fallback.
function interiorBox(poly,g,near){
  const b=bounds(poly),cx=Math.max(b.x0,Math.min(b.x1,near.x)),cy=Math.max(b.y0,Math.min(b.y1,near.y));
  const middle={x:(b.x0+b.x1)/2,y:(b.y0+b.y1)/2};
  const centers=[{x:cx,y:cy},middle];
  // A polygon may be concave and its bounding box centre outside.
  // Edge midpoints pulled toward the centroid give more candidates.
  for(let i=0;i<poly.length;i+=Math.max(1,Math.floor(poly.length/16))){
    const a=poly[i],b=poly[(i+1)%poly.length];
    centers.push({x:(a.x+b.x+2*middle.x)/4,y:(a.y+b.y+2*middle.y)/4});
  }
  for(const c of centers){
    if(!contains(poly,c))continue;
    for(let k=0;k<12;k++){
      const dx=(b.x1-b.x0)/4/2**k,dy=(b.y1-b.y0)/4/2**k;
      const x0=Math.ceil((c.x-dx)*10000)/10000,x1=Math.floor((c.x+dx)*10000)/10000;
      const y0=Math.ceil((c.y-dy)*10000)/10000,y1=Math.floor((c.y+dy)*10000)/10000;
      if(x1<=x0||y1<=y0)break;
      const box=[{x:x0,y:y0},{x:x1,y:y0},{x:x1,y:y1},{x:x0,y:y1}];
      if(box.some(p=>!contains(poly,p)))continue;
      let safe=true;
      for(let i=0;i<4&&safe;i++)for(let j=0;j<poly.length;j++)
        if(intersects(box[i],box[(i+1)%4],poly[j],poly[(j+1)%poly.length])){safe=false;break;}
      if(safe)return box;
    }
  }
  return [];
}
function sightShape({engine,grid,viewers,ambient}){
  if(!Array.isArray(viewers))throw new TypeError("Viewers must be an array");
  if(ambient!==undefined&&!["bright","dim","dark"].includes(ambient))throw new RangeError("Invalid ambient");
  let observed;
  const raw=[];
  for(const viewer of viewers){
    const v=engine.visibility(viewer),dark=v.illuminationMasks!==null,level=dark?"dark":"lit";
    if(observed&&observed!==level)throw new Error("Inconsistent visibility ambient");
    observed=level;
    if(ambient!==undefined&&(ambient==="dark")!==dark)throw new Error("Ambient does not match prepared engine");
    if(!dark)raw.push({viewer,region:polygon(v.losPolygon)});
    else if(v.singlePolygon){if(v.polygon.length>=3)raw.push({viewer,region:polygon(v.polygon)});}
    else if(v.illuminationMasks.length)raw.push({viewer,region:{los:polygon(v.losPolygon),lit:v.illuminationMasks.map(polygon)}});
  }
  const result=(see,reduced)=>{
    const out={ambient:ambient??observed??"unknown",see};
    // Preserve the original JSON for small rooms. Absence means "none".
    if(reduced!=="none")out.reduced=reduced;
    return out;
  };
  const regions=raw.map(r=>r.region);
  const oldRound=r=>Array.isArray(r)?rounded(r):{los:rounded(r.los),lit:r.lit.map(rounded)};
  if(total(regions)<=MAX_POINTS)return result(regions.map(oldRound),"none");
  // The old synthetic-cap regression uses a zero-area non-engine polygon.
  // Actual prepared engines expose classify; reject malformed fake geometry.
  if(typeof engine.classify!=="function")throw new RangeError("Sight shape exceeds 2000 points");
  const g={width:grid.width,height:grid.height},square=grid.squareSizePx??g.width/grid.squaresAcross;
  const tolerance=square*.1;
  const entries=raw.map(({viewer,region:r})=>{
    if(Array.isArray(r))return {viewer,region:r};
    const b=bounds(r.los);
    return {viewer,region:{los:r.los,lit:r.lit.filter(p=>p.length>=3&&Math.abs(signedArea(p))>0&&overlaps(b,bounds(p)))}};
  }).filter(({region:r})=>Array.isArray(r)||r.lit.length);
  // All reduced paths, including mask dropping, use conservative rounding.
  // Reserve half the tolerance for rounding; the actual displacement is
  // then checked against the other half by safeRound.
  function convert(poly,near,reduce,box=false){
    const candidate=reduce?simplify(poly,g,tolerance/2):poly;
    const q=safeRound(candidate,poly,g,tolerance/2);return q.length?q:box?interiorBox(poly,g,near):[];
  }
  function attempt(reduce){
    const out=[];
    for(const {viewer,region:r} of entries){
      if(Array.isArray(r)){
        const p=convert(r,viewer.position,reduce);if(!p.length)return null;out.push(p);
      }else{
        const los=convert(r.los,viewer.position,reduce);if(!los.length)return null;
        const lit=[];
        for(const p of r.lit){const q=convert(p,viewer.position,reduce);if(!q.length)return null;lit.push(q);}
        out.push({los,lit});
      }
      if(total(out)>MAX_POINTS)return null;
    }
    return out;
  }
  // If dropping alone fits, try the original outlines first.
  if(total(entries.map(e=>e.region))<=MAX_POINTS){
    const dropped=attempt(false);if(dropped)return result(dropped,"dropped");
  }
  const simplified=attempt(true);if(simplified)return result(simplified,"simplified");
  // Last resort: preserve a share for each viewer. Prefer the darkvision
  // mask (first in engine order) and then masks nearest to the hero's
  // position, measured by their bounding boxes. Never use bare LOS in
  // darkness. If a complex LOS cannot fit, use a strictly interior box.
  const out=[];let used=0;
  function compact(poly,near,limit){
    let p=convert(poly,near,true);
    if(p.length>=3&&p.length<=limit)return p;
    p=interiorBox(poly,g,near);
    return p.length<=limit?p:[];
  }
  function proximity(poly,p){
    const b=bounds(poly);
    return Math.hypot(Math.max(b.x0-p.x,0,p.x-b.x1)*g.width,Math.max(b.y0-p.y,0,p.y-b.y1)*g.height);
  }
  for(let i=0;i<entries.length;i++){
    const {viewer,region:r}=entries[i],near=viewer.position;
    const share=Math.floor((MAX_POINTS-used)/(entries.length-i));
    if(Array.isArray(r)){
      const p=compact(r,near,share);if(p.length>=3){out.push(p);used+=p.length;}continue;
    }
    const los=compact(r.los,near,Math.floor(share/2));
    if(!los.length)continue;
    let left=share-los.length;
    const masks=r.lit.map((p,j)=>({p,j,d:viewer.darkvisionFeet>0&&j===0?-1:proximity(p,near)})).sort((a,b)=>a.d-b.d||a.j-b.j);
    const lit=[];
    for(const {p} of masks){
      if(left<3)break;
      const q=compact(p,near,left);
      if(q.length>=3&&overlaps(bounds(los),bounds(q))){lit.push(q);left-=q.length;}
    }
    if(lit.length){const r={los,lit};out.push(r);used+=size(r);}
  }
  return result(out,"minimal");
}
module.exports=Object.freeze({MAX_POINTS,sightShape});
