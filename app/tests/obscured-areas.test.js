"use strict";
const test=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path");
const Vision=require("../engine/vision"),Runtime=require("../engine/vision-runtime"),Shape=require("../engine/sight-shape"),Preview=require("../engine/hero-preview"),Carried=require("../engine/carried-light");
const p=(x,y)=>({x,y}),grid={width:1000,height:1000,squaresAcross:20},map="/map-uploads/room.png";
const config=(ambient="bright",extra={})=>({ambient,walls:[],doors:[],windows:[],lights:[],...extra});
const fog={points:[p(.4,.3),p(.6,.3),p(.6,.7),p(.4,.7)],obscured:true,hazard:false,difficultTerrain:false,label:"Private fog label"};
const view=(x,y=.5,darkvisionFeet=0)=>({position:p(x,y),darkvisionFeet});
const hero={id:"hero",sheetId:"sheet",map,x:.2,y:.5,size:1},inside={id:"inside",map,x:.5,y:.5,size:1},behind={id:"behind",map,x:.8,y:.5,size:1},clear={id:"clear",map,x:.2,y:.8,size:1};
const tokens=[hero,inside,behind,clear],viewer={heroId:"sheet",darkvisionFeet:120};
test("heavy obscuration hides its interior and far side, but not clear routes around it; it never stops movement",()=>{
 const e=Runtime.prepare(config(),grid,[fog]);
 assert.equal(e.classify(view(.2),p(.5,.5)),"unseen");
 assert.equal(e.classify(view(.2),p(.8,.5)),"unseen");
 assert.equal(e.classify(view(.2),p(.2,.8)),"bright");
 assert.equal(e.classify(view(.2,.1),p(.8,.1)),"bright");
 assert.equal(e.lineOfSight(p(.2,.5),p(.8,.5)),false);
 assert.equal(e.canMove(p(.2,.5),p(.8,.5)),true);
 const s=Shape.sightShape({engine:e,grid,viewers:[view(.2)],ambient:"bright"});
 assert.ok(s.see.length);
 assert.ok(e.visibility(view(.2)).losPolygon.some(q=>q.x<.4));
 assert.ok(e.visibility(view(.2)).losPolygon.every(q=>q.y<.3-1e-7||q.y>.7+1e-7||q.x<=.6+1e-7||Math.abs(q.y-.3)<1e-7||Math.abs(q.y-.7)<1e-7));
 assert.doesNotMatch(JSON.stringify(s),/Private fog label|obscured|terrain|walls/);
});
test("inside and on an obscured boundary are blind, including darkvision and lights",()=>{
 for(const ambient of ["bright","dim","dark"]){
  const e=Runtime.prepare(config(ambient,{lights:[{position:p(.5,.5),brightFeet:100,dimFeet:100}]}),grid,[fog]);
  for(const x of [.4,.5,.6]){
   const v=view(x,.5,120),s=e.visibility(v);
   assert.equal(e.classify(v,p(.55,.5)),"unseen");
   assert.equal(e.classify(v,p(.8,.5)),"unseen");
   assert.deepEqual(s.losPolygon,[]);assert.equal(s.rayTests,0);
   assert.ok(Shape.sightShape({engine:e,grid,viewers:[v],ambient}).see.every(q=>Array.isArray(q)&&!q.length));
  }
 }
});
test("DM and vision-off token views are unchanged; players keep their own hero but not obscured enemies",()=>{
 const c=config(),e=Runtime.prepare(c,grid,[fog]);
 const args={config:c,grid,tokens,viewer,engine:e};
 assert.deepEqual(Runtime.visibleTokensFor({...args,enabled:true,isDM:false}).map(t=>t.id),["hero","clear"]);
 assert.deepEqual(Runtime.visibleTokensFor({...args,enabled:false,isDM:false}),tokens);
 assert.deepEqual(Runtime.visibleTokensFor({...args,enabled:true,isDM:true}),tokens);
 const moved=[{...hero,x:.5},inside,behind,clear];
 assert.deepEqual(Runtime.visibleTokensFor({...args,tokens:moved,enabled:true,isDM:false}).map(t=>t.id),["hero"]);
 const plain=Runtime.prepare(c,grid,[{...fog,obscured:false,hazard:true}]);
 const data=v=>JSON.parse(JSON.stringify(v));
 assert.deepEqual(data(plain.visibility(view(.2))),data(Runtime.prepare(c,grid).visibility(view(.2))));
});
test("preview uses the same prepared engine, including obscuration-only rooms",()=>{
 const c=config(),engine=Runtime.prepare(c,grid,[fog]),args={config:c,grid,tokens,heroes:[{heroId:"sheet",name:"Hero",darkvisionFeet:120}],heroId:"sheet",enabled:true,map,engine,obscured:true};
 const result=Preview.preview(args);assert.equal(result.ok,true);
 assert.deepEqual(result.tokenIds,["hero","clear"]);
 assert.deepEqual(result.sight,Shape.sightShape({engine,grid,viewers:[view(.2,.5,120)],ambient:"bright"}));
 assert.equal(Preview.preview({...args,enabled:false}).ok,false);
});
test("30 lights and six viewers keep the original work when no fog is active; fog uses only the existing bounded ray pass",()=>{
 const lights=Array.from({length:30},(_,i)=>({position:p(.05+.1*(i%10),.1+.3*Math.floor(i/10)),brightFeet:5,dimFeet:10}));
 const walls=[{a:p(.15,.1),b:p(.15,.25)}],c=config("dark",{walls,lights});
 const viewers=Array.from({length:6},(_,i)=>view(.05+i*.03,.5,30));
 const run=e=>viewers.map(v=>e.visibility(v).rayTests);
 const plain=Vision.createVision(c,grid);
 assert.deepEqual(run(Runtime.prepare(c,grid)),run(plain));
 const prepared=Runtime.obscuredConfig(c,[fog]).config,stats=Vision.complexity(prepared);
 const actual=run(Runtime.prepare(c,grid,[fog])),reference=run(Vision.createVision(prepared,grid));
 assert.deepEqual(actual,reference);
 assert.ok(actual.every(n=>n<=Vision.LIMITS.rayTests));
 assert.ok(actual.reduce((a,b)=>a+b,0)<=stats.rayTests*viewers.length);
 const carried=Carried.merge({config:prepared,lights:[{position:p(.2,.5),brightFeet:20,dimFeet:40}]});
 assert.ok(Vision.complexity(carried.config).rayTests<=Vision.LIMITS.rayTests);
});
test("obscuration cannot bypass segment and work limits",()=>{
 const walls=Array.from({length:499},(_,i)=>({a:p(i/500,0),b:p(i/500,.01),blocksSight:false}));
 assert.throws(()=>Runtime.prepare(config("bright",{walls}),grid,[fog]),/at most 500 entries/);
});
test("server connects obscuration to enabled sight, preview, carried-light budget and no player geometry",()=>{
 const source=fs.readFileSync(path.join(__dirname,"../server.js"),"utf8");
 assert.match(source,/state\.visionEnabled\[url\] === true/);
 assert.match(source,/config\.terrain\?\.some\(a=>a\.obscured\)/);
 assert.match(source,/VisionRuntime\.prepare\(r\.configuration\.vision, grid, r\.configuration\.terrain\?\.filter/);
 assert.match(source,/VisionRuntime\.obscuredConfig\(v\.config,v\.obscured\)\.config/);
 assert.match(source,/engine: v&&!v\.failed\?v\.engine:undefined/);
 const at=source.indexOf("function sightShapeFor("),end=source.indexOf("function areasFor(",at);
 assert.ok(at>=0&&end>at);
 assert.doesNotMatch(source.slice(at,end),/\.obscured|\.terrain/);
});
