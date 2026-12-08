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
  assert.equal(e.lineOfSight(p(.2,.5),p(.5,.5)),true);
  assert.equal(e.lineOfSight(p(.5,.5),p(.2,.5)),true);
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
test("viewer exactly at wall endpoint: contact allowed at both ends, overlap blocked",()=>{
  const e=V.createVision(config({walls:[s(p(.5,.5),p(.5,.9))]}),square);
  assert.equal(e.lineOfSight(p(.5,.5),p(.4,.5)),true);
  assert.equal(e.lineOfSight(p(.4,.5),p(.5,.5)),true);
  assert.equal(e.lineOfSight(p(.5,.5),p(.6,.5)),true);
  assert.equal(e.lineOfSight(p(.5,.5),p(.5,.8)),false);
  assert.equal(e.lineOfSight(p(.5,.8),p(.5,.5)),false);
  assert.equal(e.lineOfSight(p(.5,.5),p(.5,.5)),true);
  assert.ok(e.visibility(viewer(.5,.5)).polygon.every(q=>Number.isFinite(q.x)&&Number.isFinite(q.y)));
});
test("zero length rejected; overlapping and crossing segments deterministic",()=>{
  assert.throws(()=>V.validateConfig(config({walls:[s(p(.5,.5),p(.5,.5))]})),/zero-length/);
  const e=V.createVision(config({walls:[wall,s(p(.5,.2),p(.5,.8)),s(p(.25,.5),p(.75,.5))]}),square);
  assert.equal(e.lineOfSight(p(.2,.25),p(.8,.25)),false);
  assert.equal(e.lineOfSight(p(.2,.25),p(.3,.75)),false);
  const v=viewer(.2,.25);
  assertPolygonMatches(e,v,1200);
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
// Deterministic samples avoid relying on a visual-only outline or a
// self-comparison of two results produced by exactly the same calculation.
function inPolygon(q, poly) {
  let inside=false;
  for(let i=0,j=poly.length-1;i<poly.length;j=i++){
    const a=poly[i], b=poly[j];
    if((a.y>q.y)!==(b.y>q.y) && q.x<(b.x-a.x)*(q.y-a.y)/(b.y-a.y)+a.x) inside=!inside;
  }
  return inside;
}
function samplePoints(n) {
  let seed=123456789;
  const next=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)+.5)/4294967296;
  return Array.from({length:n},()=>p(next(),next()));
}
function assertPolygonMatches(e,v,n) {
  const poly=e.visibility(v).losPolygon;
  for(const q of samplePoints(n)) {
    assert.equal(inPolygon(q,poly),e.lineOfSight(v.position,q),JSON.stringify(q));
    assert.equal(e.lineOfSight(v.position,q),e.lineOfSight(q,v.position));
  }
}
test("sloped wall source and wall end do not cast a spurious wedge",()=>{
  const w=s(p(.25,.5),p(.1,.8)),c=config({walls:[w]});
  const e=V.createVision(c,square);
  for(const v of [viewer(.2,.6),viewer(.25,.5),viewer(.1,.8)]){
    close(area(e.visibility(v).polygon),1);
    assertPolygonMatches(e,v,1000);
  }
  const e2=V.createVision(config({walls:[w,s(p(.8,0),p(.8,1))]}),square);
  close(area(e2.visibility(viewer(.2,.6)).polygon),.8);
  assertPolygonMatches(e2,viewer(.2,.6),1000);
});
test("wall sconces illuminate symmetrically without losing a circular wedge",()=>{
  const w=s(p(.65,.2),p(.35,.8)),source=p(.5,.5);
  const e=V.createVision(config({ambient:"dark",walls:[w],lights:[{position:source,brightFeet:20,dimFeet:40}]}),square);
  const v=e.visibility(viewer(.3,.5));
  close(area(v.illuminationMasks[0]),Math.PI*.16,.001);
  for(const target of [p(.4,.5),p(.6,.5),source]) {
    assert.equal(e.lineOfSight(source,target),e.lineOfSight(target,source));
    assert.equal(e.classify(viewer(source.x,source.y),target),"bright");
  }
  assert.equal(e.lineOfSight(p(.5,.5),p(.65,.2)),false);
  assert.equal(e.lineOfSight(p(.65,.2),p(.5,.5)),false);
  for(const q of samplePoints(1500)){
    // Exclude the polygon's intentional circular sampling error.
    const d=Math.hypot(q.x-.5,q.y-.5);
    if(Math.abs(d-.4)<.001)continue;
    assert.equal(inPolygon(q,v.illuminationMasks[0]),d<.4&&e.lineOfSight(source,q));
  }
});
test("bounded cold visibility at maximum lights and near ray-work limit",t=>{
  const walls=[];
  // All 8 x 16 intersections are proper crossings: exactly the limit.
  for(let i=0;i<8;i++)walls.push(s(p(.25+i*.06,.2),p(.25+i*.06,.8)));
  for(let i=0;i<16;i++)walls.push(s(p(.2,.25+i*.03),p(.8,.25+i*.03)));
  // 70 segments, 128 crossings, 64 lights: 4,490,640 of 4,500,000
  // permitted ray/segment tests, before any geometric early exits.
  for(let i=0;i<46;i++)walls.push(s(p(.02,.005+i*.0035),p(.98,.005+i*.0035)));
  const lights=Array.from({length:V.LIMITS.lights},(_,i)=>({position:p(.03+(i%8)*.13,.03+Math.floor(i/8)*.13),brightFeet:30,dimFeet:80}));
  const c=config({ambient:"dark",walls,lights});
  const budget=V.complexity(c);
  assert.equal(budget.rayTests,4490640);
  assert.ok(budget.rayTests<=V.LIMITS.rayTests);
  const times=[];
  for(let i=0;i<3;i++){
    const start=performance.now(),e=V.createVision(c,square),vis=e.visibility(viewer(.11,.91,60));
    times.push(performance.now()-start);
    assert.equal(vis.illuminationMasks.length,V.LIMITS.lights+1);
    assert.ok(vis.losPolygon.length>2);
    assert.ok(vis.rayTests>0 && vis.rayTests<=budget.rayTests);
    const warm=e.visibility(viewer(.11,.91,60));
    assert.ok(warm.rayTests>0 && warm.rayTests<vis.rayTests);
  }
  t.diagnostic("cold dense crossing/light visibility (ms): "+times.map(n=>n.toFixed(2)).join(", "));

  const dense=[];
  for(let i=0;i<250;i++){
    const z=(i+1)/251;
    dense.push(s(p(z,0),p(z,1)),s(p(0,z),p(1,z)));
  }
  assert.throws(()=>V.createVision(config({walls:dense,lights}),square),/too many proper segment crossings/);
  const maxSegments=walls.slice(0,24);
  for(let i=0;i<476;i++)maxSegments.push(s(p(.02,.0001+i*.00035),p(.98,.0001+i*.00035)));
  const start=performance.now();
  const maxConfig=config({ambient:"dark",walls:maxSegments});
  const maxBudget=V.complexity(maxConfig);
  assert.ok(maxBudget.rayTests<=V.LIMITS.rayTests);
  const maxVis=V.createVision(maxConfig,square).visibility(viewer(.11,.91,60));
  const maxTime=performance.now()-start;
  t.diagnostic("cold 500-segment/128-crossing visibility (ms): "+maxTime.toFixed(2));
  assert.ok(maxVis.polygon.length>2);
  assert.ok(maxVis.rayTests>0 && maxVis.rayTests<=maxBudget.rayTests);
  const parallel=Array.from({length:500},(_,i)=>s(p(0,(i+1)/501),p(1,(i+1)/501)));
  assert.throws(()=>V.validateConfig(config({walls:parallel,lights})),/500 sight-blocking segments \(500 total\), 64 lights, 0 proper crossings; at most 0 lights fit/);
  // The previously accepted 500-segment configurations without lights remain valid.
  assert.equal(V.validateConfig(config({walls:parallel})).walls.length,500);
});

test("typical room with 80 walls, 6 doors and 8 lights is comfortably within the work budget",t=>{
  const walls=Array.from({length:80},(_,i)=>s(p(.1,.01+i*.01),p(.4,.01+i*.01)));
  const doors=Array.from({length:6},(_,i)=>({...s(p(.4,.1+i*.1),p(.5,.1+i*.1)),state:i%2?"open":"closed"}));
  const lights=Array.from({length:8},(_,i)=>({position:p(.6,.1+i*.1),brightFeet:15,dimFeet:30}));
  const c=config({ambient:"dark",walls,doors,lights}),budget=V.complexity(c);
  assert.deepEqual(budget,{segments:86,crossings:0,lights:8,maxLights:59,rayTests:725840});
  assert.ok(budget.rayTests<V.LIMITS.rayTests/5);
  const vis=V.createVision(c,square).visibility(viewer(.75,.5,60));
  assert.equal(vis.illuminationMasks.length,9);
  assert.ok(vis.rayTests>0 && vis.rayTests<=budget.rayTests);
  t.diagnostic("typical room actual ray tests: "+vis.rayTests+" / "+budget.rayTests);
});
