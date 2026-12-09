"use strict";
const Movement=require("./movement"),Door=require("./door-interaction");
const MESSAGE="The mansion pulls you back. You must defeat the monsters before you can leave.";
function hostile(token,sheets){
 if(token.sheetId){const sheet=sheets.find(s=>s.id===token.sheetId);return sheet?.role==="monster"?sheet:null;}
 return ["monster","villain"].includes(token.kind)?token:null;
}
function cleared(map,tokens,sheets){
 return !tokens.some(t=>{
  if(t.map!==map)return false;
  const foe=hostile(t,sheets);
  return foe&&(!Number.isFinite(foe.hp)||foe.hp>0);
 });
}
const exits=config=>(config?.doors||[]).filter(d=>d.exitSealed===true);
const lifted=(state,map)=>state?.[map]===true;
function crossing(config,grid,token,to){
 // Treat only open, discovered marked exits as barriers for this check.
 const doors=exits(config).filter(d=>d.state==="open"&&!d.secret&&!d.darknessOnly);
 if(!doors.length)return null;
 const probe={...config,walls:[],windows:[],doors:doors.map(d=>({...d,state:"closed"}))};
 const hit=Movement.blocked({config:probe,grid,from:token,to,size:Math.max(1,token.size||1)});
 return hit.blocked?doors[hit.by.index]:null;
}
function returnSquare({config,grid,mapGrid,door,token,tokens}){
 // Stay on the side from which the hero approached, and never cross a
 // physical barrier to reach the return square. Search a bounded area
 // around the exit, nearest to its segment first; retain the old square
 // if the layout offers no safe return position.
 const size=Math.max(1,token.size||1),scale={x:grid.width/mapGrid.squareSizePx,y:grid.height/mapGrid.squareSizePx};
 const side=p=>(door.b.x-door.a.x)*(p.y-door.a.y)-(door.b.y-door.a.y)*(p.x-door.a.x);
 const initial=side(token);
 if(Math.abs(initial)<1e-10)return {x:token.x,y:token.y};
 const midpoint=Door.midpoint(door),q=mapGrid.arrivalSquare(midpoint),points=[];
 const closed={...config,doors:config.doors.map(d=>d===door?{...d,state:"closed"}:d)};
 const reach=Math.ceil(size/2)+3;
 for(let row=Math.max(0,q.row-reach);row<=Math.min(mapGrid.lastRow,q.row+reach);row++)
  for(let col=Math.max(0,q.col-reach);col<=Math.min(mapGrid.lastCol,q.col+reach);col++){
   const centre=mapGrid.arrivalSquareToPoint(col,row);
   const p=mapGrid.snapNormalized({x:centre.x*grid.width,y:centre.y*grid.height},size);
   if(side(p)*initial<=0||p.x*scale.x<size/2||p.y*scale.y<size/2||(1-p.x)*scale.x<size/2||(1-p.y)*scale.y<size/2)continue;
   if(Door.occupied(door,[{...p,size}],grid))continue;
   if(tokens.some(t=>t.id!==token.id&&Math.abs(t.x-p.x)*scale.x<(size+(t.size||1))/2-1e-8&&Math.abs(t.y-p.y)*scale.y<(size+(t.size||1))/2-1e-8))continue;
   if(Movement.blocked({config:closed,grid,from:token,to:p,size,escapeOverlap:true}).blocked)continue;
   points.push(p);
  }
 points.sort((a,b)=>Door.distance(door,{...a,size},grid)-Door.distance(door,{...b,size},grid)||Math.hypot((a.x-midpoint.x)*scale.x,(a.y-midpoint.y)*scale.y)-Math.hypot((b.x-midpoint.x)*scale.x,(b.y-midpoint.y)*scale.y));
 return points[0]||{x:token.x,y:token.y};
}
module.exports=Object.freeze({MESSAGE,cleared,exits,lifted,crossing,returnSquare});
