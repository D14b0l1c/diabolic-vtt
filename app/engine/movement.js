"use strict";
const Vision=require("./vision");
const MapGrid=require("./map-grid");
// Distances here are in grid squares, including on rectangular pictures.
const EPS=1e-9, TAU=2*Math.PI;
const copy=p=>({x:p.x,y:p.y});
const sub=(a,b)=>({x:a.x-b.x,y:a.y-b.y});
const cross=(a,b)=>a.x*b.y-a.y*b.x;
const dot=(a,b)=>a.x*b.x+a.y*b.y;
const length=p=>Math.hypot(p.x,p.y);
const plus=(a,b)=>({x:a.x+b.x,y:a.y+b.y});
function point(p){
  if(!p||![p.x,p.y].every(v=>Number.isFinite(v)&&v>=0&&v<=1))
    throw new RangeError("Movement point must be inside the picture");
  return copy(p);
}
// A large token already intersecting a barrier can leave it. Clip the
// barrier against the inset starting footprint, in grid-square units.
function overlapsStart(s,p,r){
  let lo=0,hi=1;
  for(const k of ["x","y"]){
    const d=s.b[k]-s.a[k],min=p[k]-r,max=p[k]+r;
    if(Math.abs(d)<=EPS){if(s.a[k]<min-EPS||s.a[k]>max+EPS)return false;continue;}
    const u=(min-s.a[k])/d,v=(max-s.a[k])/d;
    lo=Math.max(lo,Math.min(u,v));hi=Math.min(hi,Math.max(u,v));
    if(lo>hi+EPS)return false;
  }
  return true;
}
function prepare({config,grid,from,to,size=1,escapeOverlap=false}){
  const a=point(from),b=point(to),g=Vision.validateGrid(grid);
  if(!Number.isFinite(size)||size<1||size>100000)throw new RangeError("Invalid token size");
  const c=config==null?null:Vision.validateConfig(config);
  const map=MapGrid.createGrid(g.width,g.height,g.squaresAcross??30,
    g.squareSizePx===undefined?undefined:{squareSizePx:g.squareSizePx,offsetXPx:g.offsetXPx,offsetYPx:g.offsetYPx});
  const units=p=>({x:p.x*g.width/map.squareSizePx,y:p.y*g.height/map.squareSizePx});
  const barriers=[];
  if(c)for(const [kind,list] of [["wall",c.walls],["door",c.doors],["window",c.windows]])
    list.forEach((s,index)=>{
      if((kind!=="door"||s.state==="closed")&&(kind!=="wall"||s.blocksMovement!==false))barriers.push({a:units(s.a),b:units(s.b),by:{kind,index},order:barriers.length});
    });
  // An edge resting on a wall is not a crossing. Use exactly four
  // inset corner tracks for a large token, not a solid swept rectangle.
  const r=size/2-.01;
  const offsets=size===1?[{x:0,y:0}]:[{x:-r,y:-r},{x:r,y:-r},{x:-r,y:r},{x:r,y:r}];
  return {a,b,map,units,barriers:escapeOverlap&&size>1?barriers.filter(s=>!overlapsStart(s,units(a),r)):barriers,offsets,size};
}
function earlier(best,candidate,tolerance=EPS){
  return !best||candidate.t<best.t-tolerance||
    Math.abs(candidate.t-best.t)<=tolerance&&candidate.order<best.order;
}
// Proper crossings only. Parallel and collinear motion, a lone contact
// at the start or finish, and touching a free barrier end do not block.
// At a shared endpoint, incident segments on opposite sides of the
// track constitute a closed corner. Do not join merely nearby ends.
function trackHit(a,b,barriers){
  const d=sub(b,a),len=length(d);
  if(len<=EPS)return null;
  let best=null;
  const ends=[];
  function offer(t,s){const h={t,by:s.by,order:s.order};if(earlier(best,h,EPS/len))best=h;}
  for(const s of barriers){
    const v=sub(s.b,s.a),vl=length(v),q=sub(s.a,a),det=cross(d,v);
    if(Math.abs(det)<=EPS*len*vl)continue;
    const t=cross(q,v)/det,u=cross(q,d)/det;
    if(t<=EPS/len||t>=1-EPS/len||u < -EPS/vl||u>1+EPS/vl)continue;
    if(u>EPS/vl&&u<1-EPS/vl){offer(t,s);continue;}
    const at=u<=EPS/vl?s.a:s.b,other=u<=EPS/vl?s.b:s.a;
    const side=cross(d,sub(other,at))/len;
    if(Math.abs(side)>EPS)ends.push({at,t,side,s});
  }
  ends.sort((a,b)=>a.t-b.t||a.s.order-b.s.order);
  for(let i=0;i<ends.length;i++){
    const e=ends[i];
    for(let j=i+1;j<ends.length;j++){
      const f=ends[j];
      if((f.t-e.t)*len>2*EPS)break;
      if(length(sub(e.at,f.at))<=EPS&&Math.sign(e.side)!==Math.sign(f.side))
        offer(Math.min(e.t,f.t),e.s.order<=f.s.order?e.s:f.s);
    }
  }
  return best;
}
function first(ctx,a,b){
  a=ctx.units(a);b=ctx.units(b);
  let best=null;
  for(const o of ctx.offsets){
    const h=trackHit(plus(a,o),plus(b,o),ctx.barriers);
    if(h&&earlier(best,h))best=h;
  }
  return best;
}
const angle=d=>Math.atan2(d.y,d.x);
const mod=n=>(n%TAU+TAU)%TAU;
// A path is piecewise linear. If a previous step arrived at a barrier
// and the next departs on the opposite side, they cross at the joint.
// Treat all barrier rays incident there as angular sectors. Incoming and
// outgoing rays in different sectors cross; a ray along a barrier is
// allowed (sliding). A single free end cannot separate the sectors.
function jointHit(a,p,b,barriers){
  const u=sub(a,p),v=sub(b,p);
  if(length(u)<=EPS||length(v)<=EPS)return null;
  const start=angle(u),span=mod(angle(v)-start);
  if(span<=EPS||TAU-span<=EPS)return null;
  let left=null,right=null;
  for(const s of barriers){
    const d=sub(s.b,s.a),l=length(d),q=sub(p,s.a);
    if(Math.abs(cross(d,q))>EPS*l||dot(q,d)<-EPS*l||dot(sub(p,s.b),d)>EPS*l)continue;
    for(const end of [s.a,s.b]){
      const ray=sub(end,p);if(length(ray)<=EPS)continue;
      const t=mod(angle(ray)-start);
      if(t<=EPS||TAU-t<=EPS||Math.abs(t-span)<=EPS)return null;
      if(t<span){if(!left||s.order<left.order)left=s;}
      else if(!right||s.order<right.order)right=s;
    }
  }
  return left&&right?(left.order<=right.order?left:right):null;
}
function joint(ctx,a,p,b){
  a=ctx.units(a);p=ctx.units(p);b=ctx.units(b);
  let best=null;
  for(const o of ctx.offsets){
    const h=jointHit(plus(a,o),plus(p,o),plus(b,o),ctx.barriers);
    if(h&&(!best||h.order<best.order))best=h;
  }
  return best;
}
// Follow the same lattice as token snapping: square centres for odd
// sizes, grid crossings for even sizes. A diagonal drag is a deterministic
// dominant-axis sequence of adjacent square steps. Preserve exact endpoints.
function* steps(ctx){
  const {a,b,map,size}=ctx,phase=Math.round(size)%2?.5:0;
  const index=(v,limit,offset)=>Math.round((v*limit-offset)/map.squareSizePx-phase);
  const x0=index(a.x,map.width,map.offsetXPx),y0=index(a.y,map.height,map.offsetYPx);
  const x1=index(b.x,map.width,map.offsetXPx),y1=index(b.y,map.height,map.offsetYPx);
  const n=Math.max(Math.abs(x1-x0),Math.abs(y1-y0));
  for(let i=1;i<n;i++){
    const col=Math.round(x0+(x1-x0)*i/n),row=Math.round(y0+(y1-y0)*i/n);
    const p=!map.calibrated&&phase===.5?map.arrivalSquareToPoint(col,row):{
      x:(map.offsetXPx+(col+phase)*map.squareSizePx)/map.width,
      y:(map.offsetYPx+(row+phase)*map.squareSizePx)/map.height
    };
    if(p.x>=0&&p.x<=1&&p.y>=0&&p.y<=1)yield p;
  }
  yield copy(b);
}
const allowed=stop=>({blocked:false,by:null,stop:copy(stop)});
const denied=(hit,stop)=>({blocked:true,by:{kind:hit.by.kind,index:hit.by.index},stop:copy(stop)});
// Direct sweep: find the first crossing, then stop on the last reachable
// lattice position strictly before it. If none exists retain the start.
function blocked(args){
  const ctx=prepare(args),hit=first(ctx,ctx.a,ctx.b);
  if(!hit)return allowed(ctx.b);
  let stop=ctx.a,previous=null;
  const a=ctx.units(ctx.a),d=sub(ctx.units(ctx.b),a),den=dot(d,d);
  for(const p of steps(ctx)){
    const t=dot(sub(ctx.units(p),a),d)/den;
    if(t>=hit.t-EPS||first(ctx,stop,p))break;
    if(previous&&joint(ctx,previous,stop,p)){stop=previous;break;}
    previous=stop;stop=p;
  }
  return denied(hit,stop);
}
// Multi-square drag: test actual steps in order, not just the chord.
// An intermediate barrier contact cannot split a crossing into two free
// endpoint contacts. A token originally on a barrier may leave either side.
function path(args){
  const ctx=prepare(args);let stop=ctx.a,previous=null;
  if(!ctx.barriers.length||length(sub(ctx.a,ctx.b))===0)return allowed(ctx.b);
  for(const p of steps(ctx)){
    const atJoint=previous&&joint(ctx,previous,stop,p);
    if(atJoint)return denied(atJoint,previous);
    const hit=first(ctx,stop,p);
    if(hit)return denied(hit,stop);
    previous=stop;stop=p;
  }
  return allowed(ctx.b);
}
module.exports=Object.freeze({blocked,path});
