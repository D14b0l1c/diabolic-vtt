"use strict";
// Pure, DM-only diagnostics for a validated saved envelope. No reporting
// transport, repairs or assumptions about the intended room layout.
const Configuration=require("./map-configuration");
const equal=(a,b)=>a.x===b.x&&a.y===b.y;
const identical=(a,b)=>(equal(a.a,b.a)&&equal(a.b,b.b))||(equal(a.a,b.b)&&equal(a.b,b.a));
const length=w=>Math.hypot(w.b.x-w.a.x,w.b.y-w.a.y);
// Be conservative: exact collinearity and containment, not a snap radius.
// Nearby lines may intentionally describe different physical boundaries.
function covers(outer,inner){
 const dx=outer.b.x-outer.a.x,dy=outer.b.y-outer.a.y;
 const on=p=>{
   const x=p.x-outer.a.x,y=p.y-outer.a.y;
   return dx*y===dy*x&&p.x>=Math.min(outer.a.x,outer.b.x)&&p.x<=Math.max(outer.a.x,outer.b.x)&&
     p.y>=Math.min(outer.a.y,outer.b.y)&&p.y<=Math.max(outer.a.y,outer.b.y);
 };
 return on(inner.a)&&on(inner.b);
}
function sameProperties(a,b){
 if((a.blocksSight!==false)!==(b.blocksSight!==false)||(a.blocksMovement!==false)!==(b.blocksMovement!==false))return false;
 if(a.blocks===undefined||b.blocks===undefined)return a.blocks===b.blocks;
 // A reversed segment swaps the named side, not the physical blocked side.
 const sameDirection=(a.b.x-a.a.x)*(b.b.x-b.a.x)+(a.b.y-a.a.y)*(b.b.y-b.a.y)>0;
 return sameDirection?a.blocks===b.blocks:a.blocks!==b.blocks;
}
// Grid is accepted for future scale-dependent checks; none of these
// findings needs it, so an absent or unusable grid cannot hide a finding.
function inside(p,points){let hit=false;for(let i=0,j=points.length-1;i<points.length;j=i++){const a=points[i],b=points[j];if((a.y>p.y)!==(b.y>p.y)&&p.x<(b.x-a.x)*(p.y-a.y)/(b.y-a.y)+a.x)hit=!hit;}return hit;}
function lint({configuration,grid}){
 const {vision:{walls,doors,ambient},terrain=[]}=Configuration.validateEnvelope(configuration);
 const findings=[],lengths=walls.map(length);
 const add=(code,kind,index,message)=>findings.push({code,kind,index,message});
 for(let i=0;i<walls.length;i++){
   const w=walls[i];
   let best=-1;
   for(let j=0;j<walls.length;j++){
     if(i===j)continue;
     const other=walls[j],same=identical(w,other);
     if(same?j>i:lengths[j]<=lengths[i])continue;
     if(!sameProperties(w,other)||(!same&&!covers(other,w)))continue;
     if(best<0||lengths[j]>lengths[best]||(lengths[j]===lengths[best]&&j<best))best=j;
   }
   if(best<0)continue;
   if(identical(w,walls[best]))add("duplicate-wall","wall",i,"Remove wall "+(i+1)+" if you want to keep identical wall "+(best+1)+" instead.");
   else add("covered-wall","wall",i,"Remove wall "+(i+1)+" because wall "+(best+1)+" already covers it with the same blocking properties.");
 }
 doors.forEach((d,i)=>{
   if(d.darknessOnly){
     if(ambient!=="dark")add("darkness-door-ambient","door",i,"This door needs dark ambient light to appear.");
     if(d.locked)add("darkness-door-locked","door",i,"This door will appear in darkness, but it also needs to be unlocked.");
     if(walls.some(w=>w.blocksMovement!==false&&covers(w,d)))add("darkness-door-covered","door",i,"A wall covers this doorway and may prevent heroes from passing through it.");
     const p={x:(d.a.x+d.b.x)/2,y:(d.a.y+d.b.y)/2};
     if(terrain.some(a=>a.obscured&&inside(p,a.points)))add("darkness-door-obscured","door",i,"Fog may prevent heroes from seeing this doorway.");
   }
   if(d.state==="open"&&d.secret===true)add("open-secret-door","door",i,"Close door "+(i+1)+" or clear its Secret setting because an open door cannot be secret.");
 });
 return findings;
}
module.exports=Object.freeze({lint});
