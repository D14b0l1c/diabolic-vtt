"use strict";
const test=require("node:test"), assert=require("node:assert/strict");
const V=require("../engine/vision"), M=require("../engine/map-grid");
const grid={width:1000,height:500,squareSizePx:32.5,offsetXPx:12.5,offsetYPx:8.25};
const p=(x,y)=>({x,y});
const config=(v={})=>({ambient:"dark",walls:[],doors:[],windows:[],lights:[],...v});
const close=(a,b,tol=1e-9)=>assert.ok(Math.abs(a-b)<=tol,a+" != "+b);
test("decimal grid validation preserves precision and returns a defensive copy",()=>{
 const result=V.validateGrid(grid);
 assert.deepEqual(result,grid);assert.notEqual(result,grid);
 const precise={...grid,squareSizePx:31.123456789,offsetXPx:.123456789,offsetYPx:1.234567891};
 assert.deepEqual(V.validateGrid(precise),precise);
 for(const squareSizePx of [1,100000]){
   const g={...grid,squareSizePx,offsetXPx:0,offsetYPx:0};
   assert.deepEqual(V.validateGrid(g),g);
 }
});
test("decimal scale matches MapGrid and normalized radii on rectangular images",()=>{
 const m=M.createGrid(grid.width,grid.height,30,{squareSizePx:grid.squareSizePx,offsetXPx:grid.offsetXPx,offsetYPx:grid.offsetYPx});
 assert.equal(V.feetToMapUnits(5,grid).x,.0325);
 assert.equal(V.feetToMapUnits(5,grid).y,.065);
 assert.deepEqual(V.feetToMapUnits(0,grid),p(0,0));
 const e=V.createVision(config(),grid);
 const a=m.squareCenter(1,2),b=m.squareCenter(4,6);
 close(e.distanceFeet(p(a.x/grid.width,a.y/grid.height),p(b.x/grid.width,b.y/grid.height)),25);
 close(e.distanceFeet(p(a.x/grid.width,a.y/grid.height),p(b.x/grid.width,b.y/grid.height)),m.distanceFeet(a,b));
});
test("offset translation never alters vision or distance",()=>{
 const g={...grid,offsetXPx:0,offsetYPx:0}, c=config({lights:[{position:p(.5,.5),brightFeet:5,dimFeet:10}]});
 const a=V.createVision(c,grid),b=V.createVision(c,g),viewer={position:p(.5,.5),darkvisionFeet:15};
 assert.deepEqual(V.feetToMapUnits(15,grid),V.feetToMapUnits(15,g));
 assert.deepEqual(a.visibility(viewer).polygon,b.visibility(viewer).polygon);
 assert.deepEqual(a.visibility(viewer).illuminationMasks,b.visibility(viewer).illuminationMasks);
 assert.equal(a.distanceFeet(p(.1,.2),p(.3,.4)),b.distanceFeet(p(.1,.2),p(.3,.4)));
});
test("calibrated darkvision and light radii agree with analytic distances and footprints",()=>{
 const viewer={position:p(.5,.5),darkvisionFeet:10};
 const e=V.createVision(config(),grid), vis=e.visibility(viewer);
 assert.equal(vis.classify(p(.565,.5)),"dim");assert.equal(vis.classify(p(.566,.5)),"dark");
 close(Math.max(...vis.polygon.map(q=>q.x)),.565);
 close(Math.max(...vis.polygon.map(q=>q.y)),.63);
 const light=V.createVision(config({lights:[{position:p(.5,.5),brightFeet:5,dimFeet:10}]}),grid);
 const normal={...viewer,darkvisionFeet:0};
 assert.equal(light.classify(normal,p(.5325,.5)),"bright");
 assert.equal(light.classify(normal,p(.55,.5)),"dim");
 assert.equal(light.classify(normal,p(.57,.5)),"dark");
 close(Math.max(...light.visibility(normal).illuminationMasks[0].map(q=>q.x)),.565);
});
test("calibrated validation rejects bad scale, offsets, dimensions and mixed shapes",()=>{
 for(const squareSizePx of [0,-1,.99,NaN,Infinity,100000.01,"32.5"])assert.throws(()=>V.validateGrid({...grid,squareSizePx}));
 for(const k of ["offsetXPx","offsetYPx"])for(const value of [-1,NaN,Infinity,32.5,100001,"0"])assert.throws(()=>V.validateGrid({...grid,[k]:value}));
 for(const k of ["width","height"])for(const value of [0,-1,NaN,Infinity,100001,1.5])assert.throws(()=>V.validateGrid({...grid,[k]:value}));
 assert.throws(()=>V.validateGrid({...grid,squaresAcross:30}));
 const {offsetYPx,...missing}=grid;assert.throws(()=>V.validateGrid(missing));
 for(const feet of [-1,NaN,Infinity,100001])assert.throws(()=>V.feetToMapUnits(feet,grid));
});
