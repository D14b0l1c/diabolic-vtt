"use strict";
const test=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path"),vm=require("node:vm");
const G=require("../engine/map-grid");
const app=path.resolve(__dirname,".."),source=fs.readFileSync(path.join(app,"server.js"),"utf8");
const inside=p=>assert.ok(p.x>=0&&p.x<=1&&p.y>=0&&p.y<=1,JSON.stringify(p));
test("decimal exact division retains the final full row and column",()=>{
 const g=G.createGrid(700,700,57,{squareSizePx:700/57,offsetXPx:0,offsetYPx:0});
 assert.equal(g.lastCol,56);assert.equal(g.lastRow,56);
});
test("calibrated partial strips snap to real square centres",()=>{
 const g=G.createGrid(200,200,30,{squareSizePx:47.5,offsetXPx:12.25,offsetYPx:12.25});
 assert.deepEqual(g.snapPoint({x:5,y:5}),{x:36,y:36});
 assert.deepEqual(g.snapPoint({x:199,y:199}),g.squareCenter(g.lastCol,g.lastRow));
 for(const p of [{x:0,y:0},{x:200,y:200}])inside(g.snapNormalized(p));
});
test("client legacy column fallback still draws and snaps",()=>{
 const ctx=vm.createContext({MapGrid:G,catalog:{maps:[]},viewMap:()=>"/test",W:()=>1000,Hh:()=>500,cols:()=>200});
 vm.runInContext(fs.readFileSync(path.join(app,"client/grid-alignment.js"),"utf8"),ctx);
 const grid=vm.runInContext("currentMapGrid()",ctx);
 assert.equal(grid.squareSizePx,5);assert.equal(grid.tokenSize(2),10);
 const p=grid.snapNormalized({x:7,y:12});assert.equal(p.x,.0075);assert.equal(p.y,.025);
});
test("all 21 original campaign maps support arrivals, free squares and snapping",()=>{
 const root=path.resolve(app,"../campaigns/halloween-haunted-mansion");
 const scenes=JSON.parse(fs.readFileSync(path.join(root,"content/room-scenes.json"))).rooms;
 const ctx=vm.createContext({Buffer,fs,MapGrid:G,state:{grid:{}},catalog:()=>({maps:[]})});
 vm.runInContext(source.slice(source.indexOf("function imageDimensions("),source.indexOf("let catCache")),ctx);
 vm.runInContext(source.slice(source.indexOf("function freeSquare("),source.indexOf("const roomLabel =")),ctx);
 const files=fs.readdirSync(path.join(root,"Lairs/images")).filter(f=>/ map\./i.test(f));assert.equal(files.length,21);
 for(const file of files){
   const name=file.replace(/ map\.\w+$/i,""),note=fs.readFileSync(path.join(root,"Lairs",name+".md"),"utf8");
   const match=note.match(/^[ \t]*Size:[ \t]*(\d{1,3})[ \t]*[x×][ \t]*\d{1,3}\b/im)||note.match(/(\d{1,3})\s*[x×]\s*\d{1,3}\s+map/i);
   const cols=match?Number(match[1]):30, dims=ctx.mapDimensions(path.join(root,"Lairs/images",file));
   assert.ok(dims.width>5&&dims.height>5,name+" image dimensions");
   const room={...dims,cols,url:"/test"},g=G.createGrid(dims.width,dims.height,cols);
   ctx.catalog=()=>({maps:[room]});
   const arr=scenes[name].arrival;
   const candidates=g.arrivalCandidates(arr);assert.ok(candidates.length,name);candidates.forEach(inside);
   const taken=[];
   for(let i=0;i<6;i++){const p=ctx.freeSquare(room.url,.5,.5,taken);inside(p);assert.ok(g.isFree(p,taken),name);taken.push(p);}
   for(const p of [{x:0,y:0},{x:dims.width,y:dims.height},{x:dims.width*.31,y:dims.height*.73}])inside(g.snapNormalized(p));
   // Exercise the calibrated path using the same actual image and authored scale.
   room.calibration={squareSizePx:dims.width/cols,offsetXPx:0,offsetYPx:0};
   const c=G.createGrid(dims.width,dims.height,cols,room.calibration);
   c.arrivalCandidates(arr).forEach(inside);
   const occupied=[];for(let i=0;i<6;i++){const p=ctx.freeSquare(room.url,.5,.5,occupied);inside(p);assert.ok(c.isFree(p,occupied),name);occupied.push(p);}
   for(const p of [{x:0,y:0},{x:dims.width,y:dims.height}])inside(c.snapNormalized(p));
 }
});
test("calibrated encounter ring uses physical square scale and free-square placement",()=>{
 const start=source.indexOf("const encounterRoom=catalog()"),end=source.indexOf("if (m.villain)",start);
 assert.ok(start>=0&&end>start);
 const room={url:"/test",width:1000,height:500,cols:30,calibration:{squareSizePx:32.5,offsetXPx:12.5,offsetYPx:8.25}};
 const grid=G.createGrid(room.width,room.height,30,room.calibration),state={grid:{},tokens:[]};
 const ctx=vm.createContext({catalog:()=>({maps:[room]}),map:room.url,state,placementGrid:()=>grid,freeSquare:(map,x,y,taken)=>{const q=grid.arrivalSquare({x,y});return grid.arrivalSquareToPoint(q.col,q.row);}});
 vm.runInContext(source.slice(start,end)+";globalThis.positions=[ring(0,4,3),ring(1,4,3),encounterPosition(centre)];",ctx);
 for(const p of ctx.positions){inside(p);const q=grid.arrivalSquare(p);assert.deepEqual({x:p.x,y:p.y},grid.arrivalSquareToPoint(q.col,q.row));}
 assert.ok(Math.abs((ctx.positions[0].x-.5)*1000-97.5)<32.5);
 assert.ok(Math.abs((ctx.positions[1].y-.5)*500-97.5)<32.5);
});

test("four and eight calibrated encounter monsters occupy distinct squares",()=>{
 const start=source.indexOf("const encounterRoom=catalog()"),end=source.indexOf("if (m.villain)",start);
 const room={url:"/test",width:1000,height:500,cols:30,calibration:{squareSizePx:32.5,offsetXPx:12.5,offsetYPx:8.25}};
 const state={grid:{},tokens:[]},grid=G.createGrid(room.width,room.height,30,room.calibration);
 const ctx=vm.createContext({catalog:()=>({maps:[room]}),map:room.url,state,placementGrid:()=>grid});
 vm.runInContext(source.slice(source.indexOf("function freeSquare("),source.indexOf("const roomLabel =")),ctx);
 vm.runInContext(source.slice(start,end)+";globalThis.ringPosition=ring;",ctx);
 for(const n of [4,8]){
   state.tokens=[];const taken=new Set();
   for(let i=0;i<n;i++){
     const p=ctx.ringPosition(i,n,n===4?3:4),q=grid.arrivalSquare(p),key=q.col+":"+q.row;
     assert.ok(!taken.has(key));taken.add(key);state.tokens.push({...p,map:room.url});
   }
   assert.equal(taken.size,n);
 }
});
