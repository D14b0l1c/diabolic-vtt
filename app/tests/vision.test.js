"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { performance } = require("node:perf_hooks");
const V = require("../engine/vision");
const p = (x,y) => ({x,y});
const s = (a,b) => ({a,b});
const config = (v={}) => ({ambient:"bright", walls:[], doors:[], windows:[], lights:[], ...v});
const grid = {squaresAcross:20,width:1000,height:500};
const square = {...grid,height:1000};
const viewer = (x=.2,y=.5,darkvisionFeet=0) => ({position:p(x,y),darkvisionFeet});
const close = (a,b,tol=1e-6) => assert.ok(Math.abs(a-b)<=tol, a+" != "+b);
const area = poly => Math.abs(poly.reduce((sum,a,i)=>{const b=poly[(i+1)%poly.length];return sum+a.x*b.y-a.y*b.x;},0))/2;
const wall = s(p(.5,0),p(.5,1));
test("open room polygon fills the normalized map",()=>{
  const e=V.createVision(config(),grid), v=e.visibility(viewer());
  close(area(v.polygon),1); assert.equal(v.singlePolygon,true);
  assert.equal(v.classify(p(.99,.99)),"bright");
  assert.equal(e.lineOfSight(p(0,0),p(1,1)),true);
});
test("feet use square pixels on rectangular maps",()=>{
  assert.deepEqual(V.feetToMapUnits(5,grid),{x:.05,y:.1});
  const e=V.createVision(config(),grid);
  close(e.distanceFeet(p(.1,.1),p(.4,.1)),30);
  close(e.distanceFeet(p(.1,.1),p(.1,.7)),30);
  close(e.distanceFeet(p(.1,.1),p(.4,.9)),50);
});
test("single full-height wall divides map in half",()=>{
  const e=V.createVision(config({walls:[wall]}),grid), v=e.visibility(viewer());
  close(area(v.polygon),.5);
  assert.ok(v.polygon.every(a=>a.x<=.500001));
  assert.equal(v.classify(p(.8,.5)),"unseen");
  assert.equal(v.classify(p(.4,.5)),"bright");
  assert.equal(e.lineOfSight(p(.2,.5),p(.5,.5)),false);
});
test("corner occludes behind both arms",()=>{
  const e=V.createVision(config({walls:[s(p(.5,0),p(.5,.5)),s(p(.5,.5),p(1,.5))]}),square);
  const v=e.visibility(viewer(.75,.25));
  close(area(v.polygon),.25);
  assert.equal(v.classify(p(.8,.1)),"bright");
  assert.equal(v.classify(p(.25,.25)),"unseen");
  assert.equal(v.classify(p(.8,.8)),"unseen");
});
test("closed versus open door",()=>{
  const closed=V.createVision(config({doors:[{...wall,state:"closed"}]}),grid);
  const open=V.createVision(config({doors:[{...wall,state:"open"}]}),grid);
  const a=p(.2,.5),b=p(.8,.5);
  assert.equal(closed.lineOfSight(a,b),false); assert.equal(closed.canMove(a,b),false);
  assert.equal(open.lineOfSight(a,b),true); assert.equal(open.canMove(a,b),true);
  close(area(closed.visibility(viewer()).polygon),.5);
  close(area(open.visibility(viewer()).polygon),1);
});
test("window permits sight but blocks movement",()=>{
  const e=V.createVision(config({windows:[wall]}),grid);
  assert.equal(e.lineOfSight(p(.2,.5),p(.8,.5)),true);
  assert.equal(e.canMove(p(.2,.5),p(.8,.5)),false);
  close(area(e.visibility(viewer()).polygon),1);
});
test("light behind a wall cannot illuminate a visible target",()=>{
  const e=V.createVision(config({ambient:"dark",walls:[wall],lights:[{position:p(.6,.5),brightFeet:30,dimFeet:60}]}),square);
  const v=e.visibility(viewer());
  assert.equal(v.classify(p(.4,.5)),"dark");
  assert.equal(v.classify(p(.6,.5)),"unseen");
  assert.equal(v.illuminationMasks.length,1);
  assert.equal(v.singlePolygon,false);
  assert.ok(v.illuminationMasks[0].every(a=>a.x>=.499999));
});
test("light radii are outer distances and brightest source wins",()=>{
  const e=V.createVision(config({ambient:"dark",lights:[{position:p(.5,.5),brightFeet:10,dimFeet:20},{position:p(.75,.5),brightFeet:5,dimFeet:10}]}),square);
  const v=viewer(.1,.5);
  for(const [x,level] of [[.5,"bright"],[.6,"bright"],[.65,"dim"],[.75,"bright"],[.9,"dark"]]) assert.equal(e.classify(v,p(x,.5)),level);
});
test("darkvision upgrades darkness to dim and dim to bright within radius",()=>{
  const e=V.createVision(config({ambient:"dark"}),square), v=e.visibility(viewer(.5,.5,20));
  assert.equal(v.classify(p(.5,.5)),"dim");
  assert.equal(v.classify(p(.7,.5)),"dim");
  assert.equal(v.classify(p(.71,.5)),"dark");
  assert.equal(v.singlePolygon,true);
  close(area(v.polygon),Math.PI*.04,.001);
  assert.deepEqual(e.visibility(viewer(.5,.5)).polygon,[]);
  const dim=V.createVision(config({ambient:"dim"}),square);
  assert.equal(dim.classify(viewer(.5,.5,20),p(.6,.5)),"bright");
  assert.equal(dim.classify(viewer(.5,.5,20),p(.8,.5)),"dim");
});
test("viewer exactly at wall endpoint: departure allowed, overlap blocked",()=>{
  const e=V.createVision(config({walls:[s(p(.5,.5),p(.5,.9))]}),square);
  assert.equal(e.lineOfSight(p(.5,.5),p(.4,.5)),true);
  assert.equal(e.lineOfSight(p(.5,.5),p(.6,.5)),true);
  assert.equal(e.lineOfSight(p(.5,.5),p(.5,.8)),false);
  assert.equal(e.lineOfSight(p(.5,.5),p(.5,.5)),true);
  assert.ok(e.visibility(viewer(.5,.5)).polygon.every(q=>Number.isFinite(q.x)&&Number.isFinite(q.y)));
});
test("zero length rejected; overlapping and crossing segments deterministic",()=>{
  assert.throws(()=>V.validateConfig(config({walls:[s(p(.5,.5),p(.5,.5))]})),/zero-length/);
  const e=V.createVision(config({walls:[wall,s(p(.5,.2),p(.5,.8)),s(p(.25,.5),p(.75,.5))]}),square);
  assert.equal(e.lineOfSight(p(.2,.25),p(.8,.25)),false);
  assert.equal(e.lineOfSight(p(.2,.25),p(.3,.75)),false);
  const v=viewer(.2,.25);
  assert.deepEqual(e.visibility(v).polygon,e.visibility(v).polygon);
});
test("points outside map are unseen and movement is disallowed",()=>{
  const e=V.createVision(config(),grid);
  assert.equal(e.classify(viewer(),p(1.01,.5)),"unseen");
  assert.equal(e.lineOfSight(p(-.1,.5),p(.1,.5)),false);
  assert.equal(e.canMove(p(.1,.5),p(.1,-.1)),false);
  assert.throws(()=>e.visibility(viewer(-.1,.5)),/viewer.position.x/);
});
test("strict validation rejects unknown fields, nonfinite numbers and oversized input",()=>{
  const bad=[
    {...config(),extra:1}, config({ambient:"sunlight"}), config({walls:null}),
    config({walls:[{...wall,tag:"x"}]}), config({walls:[s(p(-.1,0),p(.5,1))]}),
    config({walls:[s(p(NaN,0),p(.5,1))]}), config({walls:[s(p("0",0),p(.5,1))]}),
    config({doors:[{...wall,state:"locked"}]}), config({windows:[{...wall,state:"open"}]}),
    config({lights:[{position:p(.5,.5),brightFeet:20,dimFeet:10}]}),
    config({lights:[{position:p(.5,.5),brightFeet:0,dimFeet:Infinity}]}),
    config({lights:[{position:p(.5,.5),brightFeet:-1,dimFeet:10}]}),
    config({walls:Array(501).fill(wall)}),config({walls:Array(500).fill(wall),windows:[wall]}),
    config({lights:Array(65).fill({position:p(.5,.5),brightFeet:1,dimFeet:2})}),
    config({walls:Array(1)})
  ];
  for(const v of bad) assert.throws(()=>V.validateConfig(v));
  assert.throws(()=>V.validateConfig({ambient:"bright"}),/missing field/);
  for(const g of [{...grid,squaresAcross:0},{...grid,squaresAcross:5.5},{...grid,width:0},{...grid,height:Infinity},{...grid,extra:1}]) assert.throws(()=>V.validateGrid(g));
  assert.throws(()=>V.createVision(config(),grid).visibility(viewer(.5,.5,-1)),/darkvisionFeet/);
});
test("plain browser script exports Vision",()=>{
  const context=vm.createContext({});
  vm.runInContext(fs.readFileSync(path.join(__dirname,"../engine/vision.js"),"utf8"),context);
  assert.equal(typeof context.Vision.createVision,"function");
  assert.equal(vm.runInContext('Vision.lineOfSight({ambient:"bright",walls:[],doors:[],windows:[],lights:[]},{x:0,y:0},{x:1,y:1})',context),true);
});
test("500 segments timing guard and deterministic outline",()=>{
  const walls=Array.from({length:500},(_,i)=>{const x=(i%25+1)/27,y=(Math.floor(i/25)+1)/22;return s(p(x,y),p(x+.008,y+.004));});
  const start=performance.now();
  const e=V.createVision(config({walls}),square);
  const a=e.visibility(viewer(.01,.01)).polygon;
  assert.ok(a.length>3);
  assert.deepEqual(a,e.visibility(viewer(.01,.01)).polygon);
  assert.ok(performance.now()-start<5000,"500 segments exceeded 5 second budget");
});
