"use strict";
const test=require("node:test"),assert=require("node:assert/strict");
const V=require("../engine/vision"),D=require("../engine/darkness-doors");
const {HALL,envelope,seg}=require("./darkness-kit");
const point={x:.5,y:.525},origin={x:.425,y:.525},grid={width:1000,height:1000,squaresAcross:20};
const door={...seg(.5,.4,.5,.6),state:"closed",darknessOnly:true};
const config=(extra={})=>envelope(HALL,{ambient:"dark",doors:[door],...extra},{doorIds:["hidden-path"]});
function visible(extra={},opts={}){
 const c=config(extra).vision,vision={config:c,engine:V.createVision(c,grid)};
 return D.revealed({enabled:true,vision,point,origins:[origin],hidden:false,...opts});
}
test("physical illumination ignores darkvision; actual darkness reveals to a hero with line of sight",()=>{
 const c=config().vision,v=V.createVision(c,grid);
 assert.equal(v.illuminationAt(point),"dark");
 assert.equal(v.classify({position:origin,darkvisionFeet:60},point),"dim");
 assert.equal(v.classify({position:origin,darkvisionFeet:0},point),"dark");
 assert.equal(visible(),true);
 assert.equal(visible({ambient:"dim"}),false);
 assert.equal(visible({ambient:"bright"}),false);
 assert.equal(visible({walls:[seg(.45,.3,.45,.7)]}),false);
 assert.equal(visible({}, {enabled:false}),false);
 assert.equal(visible({}, {hidden:true}),false);
 assert.equal(visible({}, {origins:[]}),false);
});
test("bright and dim light conceal the door; walls and range limit physical light",()=>{
 const light={position:{x:.3,y:.525},brightFeet:10,dimFeet:25};
 assert.equal(visible({lights:[light]}),false);
 assert.equal(visible({lights:[{...light,brightFeet:30,dimFeet:30}]}),false);
 assert.equal(visible({lights:[light],walls:[seg(.35,.3,.35,.7)]}),true);
 assert.equal(visible({lights:[{...light,brightFeet:0,dimFeet:5}]}),true);
 assert.equal(visible({}, {vision:{failed:true}}),false);
 const c=config().vision;
 assert.equal(visible({}, {vision:{config:c,engine:V.createVision(c,grid),incompleteLighting:true}}),false);
});
test("validated optional mark and persistent discovery leave authored configuration unchanged",()=>{
 const c=config(),before=JSON.stringify(c);
 assert.equal(V.validateConfig(c.vision).doors[0].darknessOnly,true);
 assert.throws(()=>V.validateConfig({...c.vision,doors:[{...door,secret:true}]}));
 assert.throws(()=>V.validateConfig({...c.vision,doors:[{...door,state:"open"}]}));
 assert.throws(()=>V.validateConfig({...c.vision,doors:[{...door,darknessOnly:"yes"}]}));
 assert.equal(V.validateConfig({...c.vision,doors:[{...door,locked:true}]}).doors[0].locked,true);
 let state=D.change({},HALL,"hidden-path","open");
 assert.equal(D.effective(c,state).vision.doors[0].state,"open");
 assert.equal(D.effective(c,state).vision.doors[0].darknessOnly,undefined);
 state=D.change(JSON.parse(JSON.stringify(state)),HALL,"hidden-path","closed");
 assert.equal(D.effective(c,state).vision.doors[0].state,"closed");
 assert.equal(D.effective(c,state).vision.doors[0].darknessOnly,undefined);
 assert.equal(JSON.stringify(c),before);
 assert.deepEqual(D.reconcile(state,HALL,config({doors:[]})),{});
});
