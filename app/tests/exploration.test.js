"use strict";
const test=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path"),vm=require("node:vm");
const E=require("../engine/exploration"),V=require("../engine/vision");
// The prepared engine returned by vision-runtime.prepare is Vision.createVision.
// This branch intentionally has no dependency on the unmerged runtime branch.
const grid={width:100,height:100,squaresAcross:10};
const config=(ambient="bright",extra={})=>({ambient,walls:[],doors:[],windows:[],lights:[],...extra});
const viewer={position:{x:.25,y:.55},darkvisionFeet:0};
const wall={a:{x:.5,y:0},b:{x:.5,y:1}};
const seen=(c=config(),g=grid,v=viewer)=>E.squaresSeen({engine:V.createVision(c,g),grid:g,viewer:v});
test("wall blocks whole square centres on the far side",()=>{
 const squares=seen(config("bright",{walls:[wall]}));
 assert.equal(squares.length,50);assert.ok(squares.includes(52));assert.ok(!squares.includes(57));
 assert.deepEqual(squares,[...squares].sort((a,b)=>a-b));
});
test("opening a door reveals new squares and preserves exploration",()=>{
 const closed=seen(config("bright",{doors:[{...wall,state:"closed"}]}));
 const opened=seen(config("bright",{doors:[{...wall,state:"open"}]}));
 assert.equal(closed.length,50);assert.equal(opened.length,100);
 const old=E.add(E.empty(grid),closed),next=E.add(old,opened);
 assert.equal(E.count(old),50);assert.equal(E.count(next),100);
});
test("darkness requires light or darkvision",()=>{
 assert.deepEqual(seen(config("dark")),[]);
 const dv=seen(config("dark"),grid,{...viewer,darkvisionFeet:5});
 assert.ok(dv.includes(52));assert.ok(dv.includes(53));assert.ok(!dv.includes(57));
 assert.ok(seen(config("dark",{lights:[{position:viewer.position,brightFeet:5,dimFeet:10}]})).includes(53));
});
test("calibrated partial strips and legacy fractional rows are excluded",()=>{
 const g={width:105,height:87,squareSizePx:20,offsetXPx:7,offsetYPx:8};
 const e=E.empty(g);assert.equal(e.cols,4);assert.equal(e.rows,3);
 assert.deepEqual(seen(config(),g),Array.from({length:12},(_,i)=>i));
 const legacy={width:100,height:85,squaresAcross:10};
 assert.equal(seen(config(),legacy).length,80);
});
test("encode decode round trip and maximum bitset size",()=>{
 const g={width:1200,height:1200,squaresAcross:120},e=E.add(E.empty(g),[0,7,8,14399]);
 assert.equal(e.bits.length,1800);assert.equal(E.count(e),4);
 assert.deepEqual(E.decode(E.encode(e),g),e);
 assert.ok(E.has(e,14399));assert.ok(!E.has(e,14398));
 assert.equal(E.encode(e).split(":").at(-1).length,2400);
});
test("wrong grid, malformed text, padding and out of bounds are refused",()=>{
 const e=E.add(E.empty(grid),[0,99]),text=E.encode(e);
 assert.throws(()=>E.decode(text,{...grid,squaresAcross:11}),/grid/);
 assert.throws(()=>E.decode(text,{...grid,width:200,height:200}),/grid/);
 const g={width:105,height:87,squareSizePx:20,offsetXPx:7,offsetYPx:8};
 assert.throws(()=>E.decode(E.encode(E.empty(g)),{...g,offsetXPx:6}),/grid/);
 assert.throws(()=>E.decode(text+"A",grid),/length/);
 assert.throws(()=>E.decode(text.slice(0,-4)+"!!!!",grid),/base64/);
 const clean=E.encode(E.empty(grid)),prefix=clean.slice(0,clean.lastIndexOf(":")+1);
 assert.throws(()=>E.decode(prefix+Buffer.alloc(13,255).toString("base64"),grid),/padding/);
 assert.throws(()=>E.add(e,[100]),/outside/);
 assert.throws(()=>E.has(e,-1),/outside/);
 assert.throws(()=>E.union(e,E.empty({...grid,squaresAcross:11})),/grid/);
 assert.throws(()=>E.empty({width:100,height:1300,squaresAcross:10}),/120/);
});
test("union of two heroes and fog categories are disjoint and exhaustive",()=>{
 const c=config("bright",{walls:[wall]});
 const left=E.add(E.empty(grid),seen(c)),right=E.add(E.empty(grid),seen(c,grid,{position:{x:.75,y:.55},darkvisionFeet:0}));
 const both=E.union(left,right);assert.equal(E.count(both),100);
 const fog=E.fogFor({explored:left,visibleNow:[52,57,57],grid});
 assert.deepEqual(fog.visibleNow,[52,57]);assert.equal(fog.exploredNotVisible.length,49);assert.equal(fog.neverSeen.length,49);
 assert.equal(new Set([...fog.visibleNow,...fog.exploredNotVisible,...fog.neverSeen]).size,100);
});
test("deep-frozen inputs are not mutated",()=>{
 const freeze=o=>{if(o&&typeof o==="object"){Object.values(o).forEach(freeze);Object.freeze(o);}return o;};
 const g=freeze({...grid}),v=freeze({position:{...viewer.position},darkvisionFeet:0}),c=freeze(config("bright",{walls:[{a:{...wall.a},b:{...wall.b}}]}));
 const e=freeze(E.empty(g)),s=freeze(seen(c,g,v)),before=JSON.stringify([g,v,c,e,s]);
 const next=E.add(e,s);E.union(e,next);E.fogFor({explored:next,visibleNow:s,grid:g});E.decode(E.encode(next),g);
 assert.equal(E.count(e),0);assert.equal(JSON.stringify([g,v,c,e,s]),before);
});
test("all 21 campaign pictures see every whole square in bright open rooms",()=>{
 const app=path.resolve(__dirname,".."),root=path.resolve(app,"../campaigns/halloween-haunted-mansion/Lairs/images");
 const source=fs.readFileSync(path.join(app,"server.js"),"utf8"),start=source.indexOf("function imageDimensions("),end=source.indexOf("const mapDimensionCache",start);
 assert.ok(start>=0&&end>start);const ctx=vm.createContext({Buffer});vm.runInContext(source.slice(start,end),ctx);
 const files=fs.readdirSync(root).filter(f=>/ map\./i.test(f));assert.equal(files.length,21);
 for(const file of files){
   const d=ctx.imageDimensions(fs.readFileSync(path.join(root,file)));assert.ok(d&&d.width>5&&d.height>5,file);
   const cols=Math.min(30,Math.floor(120*d.width/d.height));assert.ok(cols>=5,file);
   for(const g of [{width:d.width,height:d.height,squaresAcross:cols},{width:d.width,height:d.height,squareSizePx:d.width/cols,offsetXPx:d.width/cols*.2,offsetYPx:d.width/cols*.3}]){
     const e=E.empty(g),s=seen(config(),g);assert.equal(s.length,e.cols*e.rows,file);assert.equal(E.count(E.add(e,s)),s.length,file);
   }
 }
});
