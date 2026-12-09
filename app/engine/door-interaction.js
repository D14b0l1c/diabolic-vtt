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
const occupied=(door,tokens,grid)=>tokens.some(t=>distance(door,t,grid)<=EPS);
const midpoint=d=>({x:(d.a.x+d.b.x)/2,y:(d.a.y+d.b.y)/2});
module.exports=Object.freeze({distance,inReach,occupied,midpoint});
