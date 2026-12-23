"use strict";
const test=require("node:test"),assert=require("node:assert/strict");
const {HALL,envelope,fixture,until}=require("./darkness-kit");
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
   assert.equal(s.losPolygon.length,4);assert.equal(s.rayTests,0);
   const xs=s.losPolygon.map(q=>q.x),ys=s.losPolygon.map(q=>q.y);
   assert.ok(Math.abs(Math.max(...xs)-Math.min(...xs)-.05)<1e-9);
   assert.ok(Math.abs(Math.max(...ys)-Math.min(...ys)-.05)<1e-9);
   assert.deepEqual(Shape.sightShape({engine:e,grid,viewers:[v],ambient}).see,[s.losPolygon.map(q=>({x:Math.round(q.x*10000)/10000,y:Math.round(q.y*10000)/10000}))]);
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
 const data=({classify,...rest})=>rest;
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
 assert.throws(()=>Runtime.prepare(config("bright",{walls}),grid,[fog]),/This room has 3 too many pieces for sight; use fewer or simpler obscured areas or walls\./);
});
const liveFog=(ambient="bright")=>envelope(HALL,{ambient},{terrain:[fog]});
const names=screen=>screen.state().tokens.map(t=>t.name).sort();
const privateSetup=/"(?:terrain|obscured|walls|doors|windows|lights|doorIds|lightIds|brightFeet|dimFeet|position|configuration|vision)"|Private fog label/;
function noSetup(screen){
 assert.doesNotMatch(screen.raw,privateSetup);
 // The only permissible location information is the derived sight shape.
 // Check every state/hello outside that shape for the authored polygon.
 for(const m of screen.messages){
  if(!m.state)continue;
  const {sight,...rest}=m.state;
  assert.ok(!JSON.stringify(rest).includes(JSON.stringify(fog.points)));
 }
}
test("running server hides fog occupants and far-side tokens, DM sees all, vision off restores the ordinary payload",async t=>{
 const f=await fixture(t,{configuration:liveFog(),enabled:false});
 await f.dm({type:"add",map:HALL,name:"Fog occupant",kind:"monster",x:.5,y:.525});
 await f.dm({type:"add",map:HALL,name:"Clear occupant",kind:"monster",x:.225,y:.775});
 await f.sync(f.watcher);
 const one=await f.screen("player","Player One","hero-00a");
 const before=one.state();
 assert.deepEqual(names(one),["Clear occupant","Hero A","Hero B"],"fog of war off: still nobody sees into the fog");
 assert.equal("sight" in before,false);
 await f.config({type:"toggle",url:HALL,enabled:true});
 await until("fog hides occupants",()=>one.state().sight&&!names(one).includes("Fog occupant"));
 assert.deepEqual(names(one),["Clear occupant","Hero A"]);
 assert.deepEqual(Object.keys(one.state().sight).sort(),["ambient","map","see"]);
 assert.deepEqual(names(f.watcher),["Clear occupant","Fog occupant","Hero A","Hero B"]);
 assert.equal("sight" in f.watcher.state(),false);
 const fresh=await f.screen("player","Player One","hero-00a");
 assert.deepEqual(names(fresh),["Clear occupant","Hero A"]);
 assert.doesNotMatch(fresh.raw,/Fog occupant/);
 noSetup(fresh);noSetup(one);
 await f.config({type:"toggle",url:HALL,enabled:false});
 await until("vision off restores token view",()=>!("sight" in one.state())&&names(one).includes("Hero B"));
 assert.deepEqual(one.state().tokens,before.tokens);
 assert.equal("sight" in one.state(),false);
});
test("running server keeps torch light and fog occlusion in the same sight computation",async t=>{
 const f=await fixture(t,{configuration:liveFog("dark")});
 await f.dm({type:"add",map:HALL,name:"Near torch",kind:"monster",x:.325,y:.525});
 await f.dm({type:"add",map:HALL,name:"Inside fog",kind:"monster",x:.475,y:.525});
 await f.sync(f.watcher);
 const one=await f.screen("player","Player One","hero-00a");
 assert.deepEqual(names(one),["Hero A"]);
 await f.dm({type:"carryLight",id:"hero-00a",source:"torch"});
 await until("torch lights near token",()=>names(one).includes("Near torch"));
 assert.deepEqual(names(one),["Hero A","Near torch"]);
 assert.equal(one.state().sight.ambient,"dark");
 assert.ok(one.state().sight.see.length>0);
 assert.doesNotMatch(one.raw,/Inside fog/);
 noSetup(one);
 assert.ok(names(f.watcher).includes("Inside fog"));
 await f.dm({type:"carryLight",id:"hero-00a",source:null});
 await until("torch extinguished",()=>!names(one).includes("Near torch"));
 assert.deepEqual(names(one),["Hero A"]);
});
