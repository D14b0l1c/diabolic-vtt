"use strict";
// Phase 16A and 16B, the engine and the Map Builder: terrain areas with a height or a slope, the ground under a point, what a
// walk does in height (ramps, climbs, drops), falling dice and climbing cost.
const test=require("node:test"),assert=require("node:assert/strict");
const T=require("../engine/terrain"),E=require("../engine/elevation"),C=require("../engine/map-configuration");
const Shapes=require("../client/map-editor-shapes"),Core=require("../client/map-editor-core"),MapEditor=require("../client/map-editor");
const p=(x,y)=>({x,y}),box=(x,y,w,h)=>[p(x,y),p(x+w,y),p(x+w,y+h),p(x,y+h)];
const flat={difficultTerrain:false,obscured:false,hazard:false};
const ledge=(feet=30,points=box(.6,.2,.3,.6))=>({points,...flat,elevation:feet});
const ramp=(toward="right",fromFt=0,toFt=30,points=box(.3,.4,.3,.2))=>({points,...flat,slope:{toward,fromFt,toFt}});
const map="/map-uploads/room.png";
const config=terrain=>({version:1,map,vision:{ambient:"bright",walls:[],doors:[],windows:[],lights:[]},doorIds:[],lightIds:[],terrain});

test("an area may carry a height or a slope, checked the same in the engine and the Map Builder",()=>{
  for(const v of [ledge(),ledge(0),ledge(-20),ledge(500),ledge(-500),ramp(),ramp("up",-10,10),ramp("left",30,0),
    {...ledge(),difficultTerrain:true,label:"Balcony"}]){
    assert.deepEqual(T.validate([v]),[v]);
    assert.deepEqual(Shapes.terrain.validate([v]),[v]);
  }
  const bad=[ledge(501),ledge(-501),ledge(2.5),ledge("30"),ledge(NaN),{...ledge(),slope:ramp().slope},
    ramp("north"),ramp("right",0,600),ramp("right",0,1.5),{...ramp(),slope:{toward:"up",fromFt:0}},{...ramp(),slope:{toward:"up",fromFt:0,toFt:5,extra:1}},
    {...ramp(),slope:null},{points:box(.1,.1,.2,.2),...flat}];
  for(const v of bad){
    assert.throws(()=>T.validate([v]),JSON.stringify(v));
    assert.throws(()=>Shapes.terrain.validate([v]),JSON.stringify(v));
    assert.throws(()=>C.validateEnvelope(config([v]),map));
  }
  assert.throws(()=>T.validate([ledge(501)]),/whole number of feet from -500 to 500/);
});
test("old maps load unchanged: no height means 0 ft everywhere and no new fields",()=>{
  const old={points:box(.4,.4,.2,.2),difficultTerrain:true,obscured:false,hazard:true,label:"Pit"};
  const saved=C.validateEnvelope(config([old]),map);
  assert.deepEqual(saved.terrain,[old]);
  assert.ok(!("elevation" in saved.terrain[0])&&!("slope" in saved.terrain[0]));
  assert.equal(E.groundAt([old],p(.5,.5)),0);
  assert.equal(E.groundAt([],p(.5,.5)),0);
  assert.deepEqual(E.walk({areas:[old],from:p(.1,.5),to:p(.9,.5)}),{fromFt:0,toFt:0,steps:[],climbFeet:0,drops:[]});
});
test("ground lookup: flat heights, pits, ramps in four directions, and the topmost area wins where they overlap",()=>{
  assert.equal(E.groundAt([ledge()],p(.7,.5)),30);
  assert.equal(E.groundAt([ledge()],p(.6,.2)),30); // an edge or a corner is on the area
  assert.equal(E.groundAt([ledge()],p(.5,.5)),0);
  assert.equal(E.groundAt([ledge(-20)],p(.7,.5)),-20);
  const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-9,a+" != "+b);
  close(E.groundAt([ramp("right")],p(.3,.5)),0);close(E.groundAt([ramp("right")],p(.45,.5)),15);close(E.groundAt([ramp("right")],p(.6,.5)),30);
  close(E.groundAt([ramp("left")],p(.6,.5)),0);close(E.groundAt([ramp("left")],p(.3,.5)),30);
  close(E.groundAt([ramp("down",0,20)],p(.4,.4)),0);close(E.groundAt([ramp("down",0,20)],p(.4,.5)),10);
  close(E.groundAt([ramp("up",0,20)],p(.4,.6)),0);close(E.groundAt([ramp("up",0,20)],p(.4,.45)),15);
  close(E.groundAt([ramp("right",-10,10)],p(.45,.5)),0);
  // overlapping: the area drawn last decides; an area with no height does not change the ground
  const low=ledge(10,box(.2,.2,.6,.6)),high=ledge(40,box(.4,.4,.2,.2)),fog={points:box(.3,.3,.4,.4),...flat,obscured:true};
  assert.equal(E.groundAt([low,high],p(.5,.5)),40);
  assert.equal(E.groundAt([high,low],p(.5,.5)),10);
  assert.equal(E.groundAt([low,high,fog],p(.5,.5)),40);
  assert.equal(E.groundAt([low,high],p(.25,.25)),10);
  assert.throws(()=>E.groundAt([low],p(1.5,.5)));
});
test("a walk takes ramps and stairs as walking, climbs a sheer rise and drops off a sheer edge",()=>{
  const areas=[ledge(),ramp()]; // the ramp's high end meets the ledge's edge at x = .6
  let w=E.walk({areas,from:p(.2,.5),to:p(.7,.5)});
  assert.deepEqual(w.steps,[]);assert.equal(w.fromFt,0);assert.equal(w.toFt,30);assert.equal(w.climbFeet,0);
  w=E.walk({areas,from:p(.5,.3),to:p(.7,.3)});
  assert.deepEqual(w.steps.map(s=>[s.kind,s.feet]),[["climb",30]]);assert.equal(w.climbFeet,30);
  w=E.walk({areas,from:p(.7,.3),to:p(.5,.3)});
  assert.deepEqual(w.drops,[30]);assert.equal(w.climbFeet,0);
  // up the side of a ramp is a climb of the ramp's height there
  w=E.walk({areas,from:p(.45,.2),to:p(.45,.5)});
  assert.equal(w.steps.length,1);assert.ok(Math.abs(w.climbFeet-15)<1e-6);
  // over a ledge and down again: one climb and one drop, in order
  w=E.walk({areas:[ledge(20,box(.4,.4,.2,.2))],from:p(.1,.5),to:p(.9,.5)});
  assert.deepEqual(w.steps.map(s=>[s.kind,s.feet]),[["climb",20],["drop",20]]);
  // a pit: a drop in and a climb out
  w=E.walk({areas:[ledge(-15,box(.4,.4,.2,.2))],from:p(.1,.5),to:p(.5,.5)});
  assert.deepEqual(w.drops,[15]);
  // two ledges of the same height side by side: no step between them
  w=E.walk({areas:[ledge(30,box(.2,.2,.3,.6)),ledge(30,box(.5,.2,.3,.6))],from:p(.3,.5),to:p(.7,.5)});
  assert.deepEqual(w.steps,[]);
  // the highest ground along a line (a flying token's line)
  assert.equal(E.highest({areas,from:p(.1,.3),to:p(.95,.3)}),30);
  assert.equal(E.highest({areas,from:p(.1,.9),to:p(.5,.9)}),0);
});
test("falling dice and climbing cost follow the 2014 rules",()=>{
  assert.equal(E.fallDice([9]),0);assert.equal(E.fallDice([10]),1);assert.equal(E.fallDice([30]),3);assert.equal(E.fallDice([39]),3);
  assert.equal(E.fallDice([5,5]),0);assert.equal(E.fallDice([10,20]),3);assert.equal(E.fallDice([200]),20);assert.equal(E.fallDice([500]),20);
  assert.equal(E.fallDice([]),0);assert.equal(E.fallDice(40),4);
  assert.equal(E.climbCost(30),60);assert.equal(E.climbCost(0),0);assert.equal(E.climbCost(-5),0);
  assert.equal(E.feetText(14.6),"15");assert.equal(E.feetText(-0.2),"0");
});
test("the Map Builder draws raised ground and ramps, edits an area's height and writes each height on the map",()=>{
  let doc=Core.create(config([]));
  doc=Core.addArea(doc,box(.6,.2,.3,.6),{...flat,label:"Ledge",elevation:30});
  doc=Core.addArea(doc,box(.3,.4,.3,.2),{...flat,slope:{toward:"right",fromFt:0,toFt:30}});
  assert.equal(doc.current.terrain[0].elevation,30);assert.deepEqual(doc.current.terrain[1].slope,{toward:"right",fromFt:0,toFt:30});
  let next=Core.setAreaHeight(doc,0,{elevation:-10});
  assert.equal(next.current.terrain[0].elevation,-10);
  next=Core.setAreaHeight(next,0,{slope:{toward:"up",fromFt:0,toFt:20}});
  assert.ok(!("elevation" in next.current.terrain[0]));assert.equal(next.current.terrain[0].slope.toward,"up");
  assert.equal(Core.setAreaHeight(next,0,{slope:{toward:"up",fromFt:0,toFt:20}}),next); // no change, no undo step
  assert.throws(()=>Core.setAreaHeight(doc,0,null),/at least one property/); // nothing else on the area
  assert.throws(()=>Core.setAreaHeight(doc,0,{elevation:900}),/-500 to 500/);
  // the editor as the DM uses it: draw a ramp with the area kind "Stairs or ramp", then change heights as the panel fields do
  const env={grid:{width:1000,height:1000,squareSizePx:50,offsetXPx:0,offsetYPx:0},rect:{left:0,top:0,width:1000,height:1000}};
  let S=MapEditor.start(config([ledge()]),map);
  S=MapEditor.step(S,{type:"areaKind",value:"ramp"},env);
  S={...S,ui:{...S.ui,tool:"area",chain:box(.3,.4,.3,.2)}};
  S=MapEditor.step(S,MapEditor.keyEvent("Enter"),env);
  assert.deepEqual(S.doc.current.terrain[1].slope,{toward:"right",fromFt:0,toFt:10});
  assert.match(MapEditor.panelModel(S).selection.label,/ramp 0 to 10 ft \(rises right\)/);
  assert.deepEqual(MapEditor.panelModel(S).selection.area.slope,{toward:"right",fromFt:0,toFt:10});
  S=MapEditor.step(S,{type:"areaHeight",height:"30",toward:"down",lowFt:"5"},env);
  assert.deepEqual(S.doc.current.terrain[1].slope,{toward:"down",fromFt:5,toFt:30});
  S=MapEditor.step(S,{type:"areaHeight",height:"20",toward:"",lowFt:""},env);
  assert.equal(S.doc.current.terrain[1].elevation,20);assert.ok(!S.doc.current.terrain[1].slope);
  const kept=S.doc;
  S=MapEditor.step(S,{type:"areaHeight",height:"600",toward:"",lowFt:""},env);
  assert.equal(S.doc,kept);assert.match(MapEditor.status(S).warning,/-500 to 500/);
  // each height is written in the middle of its area, for the DM
  const list=MapEditor.drawList(MapEditor.start(config([ledge(),ramp()]),map),env);
  assert.deepEqual(list.filter(d=>d.shape==="text").map(d=>d.text),["30 ft","ramp 0 to 30 ft (rises right)"]);
  assert.match(MapEditor.svgMarkup(list),/<text class="area-height"[^>]*>30 ft<\/text>/);
});
