"use strict";
// Continuous centre-path estimate, not token collision or a turn budget.
const Terrain=require("./terrain"),Vision=require("./vision");
const EPS=1e-12,MAX_PATH_POINTS=256;
const cross=(ax,ay,bx,by)=>ax*by-ay*bx;
function point(p){
 if(!p||typeof p!=="object"||Array.isArray(p)||
   ![Object.prototype,null].includes(Object.getPrototypeOf(p))||
   Reflect.ownKeys(p).length!==2||!Object.hasOwn(p,"x")||!Object.hasOwn(p,"y")||
   ![p.x,p.y].every(n=>Number.isFinite(n)&&n>=0&&n<=1))
   throw new RangeError("Path points must be inside the picture.");
 return {x:p.x,y:p.y};
}
// Partition a leg at every polygon crossing, including collinear ends.
// Boundary intervals count as difficult; isolated touches have zero length.
function intervals(a,b,poly){
 const dx=b.x-a.x,dy=b.y-a.y,len=Math.hypot(dx,dy),ux=dx/len,uy=dy/len,cuts=[0,1];
 const add=t=>{if(t>0&&t<1)cuts.push(t);};
 const along=p=>((p.x-a.x)*ux+(p.y-a.y)*uy)/len;
 for(let i=0;i<poly.length;i++){
   const c=poly[i],d=poly[(i+1)%poly.length],ex=d.x-c.x,ey=d.y-c.y,l=Math.hypot(ex,ey);
   const x=c.x-a.x,y=c.y-a.y,det=cross(ux,uy,ex,ey);
   if(Math.abs(det)<=EPS*l){
     if(Math.abs(cross(x,y,ux,uy))<=EPS&&Math.abs(cross(d.x-a.x,d.y-a.y,ux,uy))<=EPS){add(along(c));add(along(d));}
     continue;
   }
   const t=cross(x,y,ex,ey)/det/len,u=cross(x,y,ux,uy)/det;
   if(u>=-EPS&&u<=1+EPS)add(t);
 }
 cuts.sort((x,y)=>x-y);
 function contains(p){
   let inside=false;
   for(let i=0;i<poly.length;i++){
     const c=poly[i],d=poly[(i+1)%poly.length],ex=d.x-c.x,ey=d.y-c.y,l=Math.hypot(ex,ey);
     const x=p.x-c.x,y=p.y-c.y,dot=x*ex+y*ey;
     if(Math.abs(cross(ex,ey,x,y))<=EPS*l&&dot>=-EPS*l&&dot<=l*l+EPS*l)return true;
     if((c.y>p.y)!==(d.y>p.y)&&p.x<(d.x-c.x)*(p.y-c.y)/(d.y-c.y)+c.x)inside=!inside;
   }
   return inside;
 }
 const spans=[];
 for(let i=1;i<cuts.length;i++){
   const lo=cuts[i-1],hi=cuts[i],t=(lo+hi)/2;
   if(hi>lo&&contains({x:a.x+t*dx,y:a.y+t*dy}))spans.push([lo,hi]);
 }
 return spans;
}
function unionLength(spans){
 spans.sort((a,b)=>a[0]-b[0]);
 let total=0,end=0;
 for(const [lo,hi] of spans){
   total+=Math.max(0,hi-Math.max(lo,end));end=Math.max(end,hi);
 }
 return Math.min(1,total);
}
function pathCost({areas,path,grid}){
 const terrain=Terrain.validate(areas).filter(a=>a.difficultTerrain),g=Vision.validateGrid(grid);
 if(!Array.isArray(path)||!path.length||path.length>MAX_PATH_POINTS)throw new RangeError("A path needs 1 to 256 points.");
 const points=Array.from(path,point),square=g.squareSizePx??g.width/g.squaresAcross;
 let distanceFeet=0,difficultFeet=0;
 for(let i=1;i<points.length;i++){
   const a=points[i-1],b=points[i],feet=Math.hypot((b.x-a.x)*g.width,(b.y-a.y)*g.height)/square*5;
   if(!feet)continue;
   distanceFeet+=feet;
   difficultFeet+=feet*unionLength(terrain.flatMap(t=>intervals(a,b,t.points)));
 }
 return {distanceFeet,difficultFeet,costFeet:distanceFeet+difficultFeet};
}
module.exports=Object.freeze({pathCost,MAX_PATH_POINTS});
