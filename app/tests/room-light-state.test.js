"use strict";
const test=require("node:test"),assert=require("node:assert/strict");
const Lights=require("../engine/room-light-state");
const {HALL,OTHER,envelope}=require("./darkness-kit");
const light=(x)=>({position:{x,y:.5},brightFeet:10,dimFeet:20});
const config=envelope(HALL,{ambient:"dark",lights:[light(.2),light(.5),light(.8)]},{lightIds:["left","middle","right"]});
const change=(state,mode,extra={})=>Lights.change(state,HALL,config,{map:HALL,mode,...extra});
const off=(state)=>Lights.extinguished(state,HALL,config);
test("old games default to all lit; one or several lights change by stable ID without modifying the setup",()=>{
 const before=JSON.stringify(config);
 let state=Lights.cleanStored(undefined);
 assert.deepEqual(off(state),[]);assert.equal(Lights.effective(config,state),config.vision);
 state=change(state,"set",{ids:["middle"],lit:false});assert.deepEqual(off(state),["middle"]);
 assert.deepEqual(Lights.effective(config,state).lights,[light(.2),light(.8)]);
 state=change(state,"set",{ids:["right","left"],lit:false});assert.deepEqual(off(state),["left","middle","right"]);
 state=change(state,"set",{ids:["middle","left"],lit:true});assert.deepEqual(off(state),["right"]);
 assert.equal(JSON.stringify(config),before);
 assert.equal(Lights.effective(config,state).ambient,"dark");
});
test("all out, relight all and reset are room-scoped and remove empty entries",()=>{
 let state=Lights.cleanStored({[OTHER]:{extinguished:["other-lamp"]}});
 state=change(state,"allOut");assert.deepEqual(off(state),config.lightIds);
 assert.equal(Lights.effective(config,state).lights.length,0);
 state=change(state,"relightAll");assert.equal(Object.hasOwn(state,HALL),false);
 state=change(change(state,"allOut"),"reset");assert.equal(Object.hasOwn(state,HALL),false);
 assert.deepEqual(state[OTHER],{extinguished:["other-lamp"]});
});
test("unknown or duplicate IDs and malformed actions refuse the entire batch",()=>{
 const state=change({}, "set",{ids:["left"],lit:false}),before=JSON.stringify(state);
 for(const action of [{ids:["middle","missing"],lit:false},{ids:["middle","middle"],lit:false},{ids:[],lit:false},{ids:["right"],lit:"false"},{ids:["right"],lit:false,ambient:"dark"}]){
  assert.throws(()=>change(state,"set",action));
  assert.equal(JSON.stringify(state),before);
 }
 assert.throws(()=>change(state,"allOut",{lit:true}));
 assert.throws(()=>change(state,"unknown"));
});
test("stored overrides are sanitized, removed light IDs pruned and reordered IDs still identify the same fixture",()=>{
 let state=Lights.cleanStored({[HALL]:{extinguished:["left","left","right",123,"BAD"]},[OTHER]:{extinguished:"bad"},__proto__:null});
 assert.deepEqual(off(state),["left","right"]);
 const reduced=envelope(HALL,{ambient:"dark",lights:[light(.8),light(.5)]},{lightIds:["right","middle"]});
 state=Lights.reconcile(state,HALL,reduced);
 assert.deepEqual(state[HALL],{extinguished:["right"]});
 assert.deepEqual(Lights.effective(reduced,state).lights,[light(.5)]);
 state=Lights.reconcile(state,HALL,null);assert.equal(Object.hasOwn(state,HALL),false);
});
