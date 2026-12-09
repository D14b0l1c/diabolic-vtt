"use strict";
// Door interaction geometry in physical grid squares, independent of picture aspect.
function distance(door,token,grid){
  const square=grid.squareSizePx??grid.width/grid.squaresAcross;
  const units=p=>({x:p.x*grid.width/square,y:p.y*grid.height/square});
  const a=units(door.a),b=units(door.b),p=units(token),r=token.size/2;
  const dx=b.x-a.x,dy=b.y-a.y;
  // Distance squared from a point on the segment to the token's square is
  // piecewise quadratic. Split at each crossing of a footprint edge.
  const cuts=[0,1];
  for(const [v,d,c] of [[a.x,dx,p.x],[a.y,dy,p.y]])if(d!==0)for(const e of [c-r,c+r]){
    const t=(e-v)/d;if(t>0&&t<1)cuts.push(t);
  }
  cuts.sort((x,y)=>x-y);
  const at=t=>Math.hypot(Math.max(0,Math.abs(a.x+t*dx-p.x)-r),Math.max(0,Math.abs(a.y+t*dy-p.y)-r));
  let best=Infinity;
  for(let i=1;i<cuts.length;i++){
    const l=cuts[i-1],h=cuts[i],mid=(l+h)/2;
    let q=0,k=0;
    for(const [v,d,c] of [[a.x,dx,p.x],[a.y,dy,p.y]]){
      const m=v+d*mid;
      const edge=m<c-r?c-r:m>c+r?c+r:null;
      if(edge!==null){q+=d*d;k+=d*(v-edge);}
    }
    best=Math.min(best,at(l),at(h),at(q?Math.max(l,Math.min(h,-k/q)):mid));
  }
  return best*5;
}
const EPS=1e-8;
const inReach=(door,token,grid)=>distance(door,token,grid)<=5+EPS;
// Clip against the open footprint. A line along its edge or a single
// corner contact has no positive length in the interior.
function interior(door,t,grid){
  const square=grid.squareSizePx??grid.width/grid.squaresAcross;
  const scale={x:grid.width/square,y:grid.height/square};
  let lo=0,hi=1;
  for(const k of ["x","y"]){
    const a=(door.a[k]-t[k])*scale[k],d=(door.b[k]-door.a[k])*scale[k],r=t.size/2-EPS;
    if(r<=0)return false;
    if(Math.abs(d)<=EPS){if(Math.abs(a)>=r)return false;continue;}
    const u=(-r-a)/d,v=(r-a)/d;
    lo=Math.max(lo,Math.min(u,v));hi=Math.min(hi,Math.max(u,v));
    if(hi<=lo)return false;
  }
  return (hi-lo)*Math.hypot((door.b.x-door.a.x)*scale.x,(door.b.y-door.a.y)*scale.y)>EPS;
}
const occupied=(door,tokens,grid)=>tokens.some(t=>interior(door,t,grid));
const midpoint=d=>({x:(d.a.x+d.b.x)/2,y:(d.a.y+d.b.y)/2});
module.exports=Object.freeze({distance,inReach,occupied,midpoint});
