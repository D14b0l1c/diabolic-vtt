"use strict";
const test=require("node:test"),assert=require("node:assert/strict");
const fs=require("node:fs"),path=require("node:path");
const O=require("../engine/one-way"),V=require("../engine/vision");
const p=(x,y)=>({x,y}),wall=(a,b,blocks="left")=>({a,b,blocks});
const plain=({a,b})=>({a,b});
const reverse=s=>({...s,a:s.b,b:s.a});
const config=(extra={})=>({ambient:"bright",walls:[],doors:[],windows:[],lights:[],...extra});
const grid={width:1000,height:1000,squaresAcross:10};
test("horizontal wall left is above when facing right and below when facing left",()=>{
 const s=wall(p(.2,.5),p(.8,.5));
 for(const [point,side] of [[p(.5,.2),"left"],[p(.5,.8),"right"]]){
   assert.equal(O.sideOf(s,point),side);
   assert.equal(O.sideOf(reverse(s),point),side==="left"?"right":"left");
 }
});
test("vertical wall left is east when facing down and west when facing up",()=>{
 const s=wall(p(.5,.2),p(.5,.8));
 for(const [point,side] of [[p(.8,.5),"left"],[p(.2,.5),"right"]]){
   assert.equal(O.sideOf(s,point),side);
   assert.equal(O.sideOf(reverse(s),point),side==="left"?"right":"left");
 }
});
test("both diagonal orientations and reversed directions use picture left and right",()=>{
 for(const [s,left,right] of [
   [wall(p(.2,.2),p(.8,.8)),p(.7,.3),p(.3,.7)],
   [wall(p(.2,.8),p(.8,.2)),p(.3,.3),p(.7,.7)]
 ]){
   assert.equal(O.sideOf(s,left),"left");assert.equal(O.sideOf(s,right),"right");
   assert.equal(O.sideOf(reverse(s),left),"right");assert.equal(O.sideOf(reverse(s),right),"left");
 }
});
test("points on endpoints, the line and either extension never activate a wall",()=>{
 const s=wall(p(.25,.5),p(.75,.5));
 for(const point of [s.a,s.b,p(.5,.5),p(0,.5),p(1,.5),p(-1,.5)]){
   assert.equal(O.sideOf(s,point),"on");
   assert.equal(O.sideOf(reverse(s),point),"on");
   assert.deepEqual(O.wallsFor({oneWay:[s,O.flip(s)],point}),[]);
 }
});
test("perpendicular tolerance matches vision engine for long and tiny segments",()=>{
 const text=fs.readFileSync(path.join(__dirname,"../engine/vision.js"),"utf8");
 assert.equal(Number(text.match(/const EPS = ([^,]+)/)[1]),1e-10);
 for(const length of [.5,1e-6,1e-12]){
   const s=wall(p(.25,.5),p(.25+length,.5));
   for(const delta of [-.5e-10,.5e-10]){
     const point=p(.25,.5+delta);
     assert.equal(O.sideOf(s,point),"on");
     assert.deepEqual(O.wallsFor({oneWay:[s,O.flip(s)],point}),[]);
   }
   assert.equal(O.sideOf(s,p(.25,.5-2e-10)),"left");
   assert.equal(O.sideOf(s,p(.25,.5+2e-10)),"right");
 }
});
test("active walls retain input order and return detached ordinary segments",()=>{
 const a=wall(p(.1,.4),p(.9,.4),"right"),b=wall(p(.1,.6),p(.9,.6),"right");
 const c=wall(p(.2,.6),p(.8,.6),"left"),d=wall(p(.1,.5),p(.9,.5),"left");
 const list=[a,b,c,d],point=p(.5,.5);
 const active=O.wallsFor({oneWay:list,point});
 assert.deepEqual(active,[plain(a),plain(c)]);
 assert.deepEqual(V.validateConfig(config({walls:active})).walls,active);
 assert.notEqual(active[0].a,a.a);assert.deepEqual(O.wallsFor({oneWay:[],point}),[]);
});
test("validation refuses malformed walls, coordinates, zero length and invalid blocks",()=>{
 const s=wall(p(.2,.2),p(.8,.8));
 const bad=[null,{},[null],new Array(1),[{...s,blocks:"both"}],[{...s,blocks:true}],
  [plain(s)],[{...s,extra:1}],[{...s,[Symbol("extra")]:true}],
  [{...s,a:null}],[{...s,a:p(-.1,.2)}],[{...s,b:p(.5,1.1)}],
  [{...s,a:p(NaN,0)}],[{...s,b:p(0,Infinity)}],[{...s,a:p("0",0)}],
  [{...s,a:{x:0,y:0,z:0}}],[{...s,b:s.a}]];
 for(const list of bad)assert.throws(()=>O.validate(list));
 for(const point of [null,{},p(NaN,0),p(0,Infinity),{x:0,y:0,z:0}]){
   assert.throws(()=>O.sideOf(s,point));assert.throws(()=>O.wallsFor({oneWay:[s],point}));
 }
 const accepted=O.validate([s,wall(p(0,0),p(1,1),"right")]);
 assert.deepEqual(accepted,[s,wall(p(0,0),p(1,1),"right")]);
 assert.notEqual(accepted[0].a,s.a);
});
test("100 directional segments accepted and 101 refused",()=>{
 const list=Array.from({length:100},(_,i)=>wall(p(0,i/100),p(1,1-i/100),i%2?"left":"right"));
 assert.equal(O.validate(list).length,100);
 assert.throws(()=>O.validate([...list,list[0]]),/100/);
});
test("flip changes only the blocking side and all operations preserve frozen input",()=>{
 const freeze=o=>{if(o&&typeof o==="object"){Object.values(o).forEach(freeze);Object.freeze(o);}return o;};
 const list=freeze([wall(p(.2,.2),p(.8,.2))]),point=freeze(p(.5,.1)),before=JSON.stringify({list,point});
 const flipped=O.flip(list[0]);assert.deepEqual(flipped,{...list[0],blocks:"right"});
 assert.deepEqual(O.flip(flipped),list[0]);assert.notEqual(flipped.a,list[0].a);
 O.validate(list);O.sideOf(list[0],point);const result=O.wallsFor({oneWay:list,point});
 result[0].a.x=0;flipped.b.y=1;
 assert.equal(JSON.stringify({list,point}),before);
});
test("real vision engine sees through the open side but not the blocked side",()=>{
 const oneWay=[wall(p(.5,0),p(.5,1),"left")];
 const room=config({walls:[{a:p(.1,.1),b:p(.2,.1)}]});
 const west=p(.25,.55),east=p(.75,.55);
 function engine(position){
   return V.createVision({...room,walls:room.walls.concat(O.wallsFor({oneWay,point:position}))},grid);
 }
 assert.equal(engine(west).lineOfSight(west,east),true);
 assert.equal(engine(east).lineOfSight(east,west),false);
 assert.equal(engine(west).classify({position:west,darkvisionFeet:0},east),"bright");
 assert.equal(engine(east).classify({position:east,darkvisionFeet:0},west),"unseen");
 // A light origin uses the same side filtering, independent of the viewer.
 function lit(position,target){
   const c=config({ambient:"dark",walls:room.walls.concat(O.wallsFor({oneWay,point:position})),lights:[{position,brightFeet:40,dimFeet:40}]});
   return V.createVision(c,grid).classify({position:target,darkvisionFeet:0},target);
 }
 assert.equal(lit(west,east),"bright");assert.equal(lit(east,west),"dark");
});
