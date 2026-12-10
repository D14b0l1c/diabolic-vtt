"use strict";
const test=require("node:test"),assert=require("node:assert/strict");
const E=require("../client/map-editor-core"),M=require("../engine/map-configuration"),V=require("../engine/vision");
const url="/content/Lairs/images/00%20Start%20map.jpg",p=(x,y)=>({x,y});
const blank=()=>({version:1,map:url,vision:{ambient:"bright",walls:[],doors:[],windows:[],lights:[]},doorIds:[],lightIds:[]});
const grid={width:1000,height:500,squaresAcross:20};
const ref=(kind,index)=>({kind,index});
const valid=d=>{const e=E.toEnvelope(d,url);assert.deepEqual(M.validateEnvelope(e,url),e);return d;};
const start=()=>valid(E.create(blank()));
const apply=(d,f,...args)=>valid(f(d,...args));
test("create copies envelope and preserves calibration",()=>{
 const e={...blank(),grid:{squareSizePx:32.5,offsetXPx:12.5,offsetYPx:8.25}};
 const d=E.create(e);assert.deepEqual(E.toEnvelope(d),e);assert.notEqual(d.current.vision,e.vision);
 e.vision.ambient="dark";assert.equal(d.current.vision.ambient,"bright");
});
test("add all segment types and light; IDs valid and unique across history",()=>{
 let d=start();for(const kind of ["wall","door","window"])d=apply(d,E.addSegment,kind,p(.1,.2),p(.3,.2));
 d=apply(d,E.addLight,p(.2,.3),10,20);assert.equal(d.current.vision.doors[0].state,"closed");
 const id=d.current.lightIds[0];d=E.undo(d);d=apply(d,E.addLight,p(.3,.3),5,10);
 assert.notEqual(d.current.lightIds[0],id);assert.equal(new Set([...d.current.doorIds,...d.current.lightIds]).size,2);
 assert.ok([...d.current.doorIds,...d.current.lightIds].every(id=>/^[a-z0-9][a-z0-9-]{0,59}$/.test(id)));
});
test("move endpoint, whole segment, light and remove preserve IDs and validate",()=>{
 let d=apply(start(),E.addSegment,"door",p(.125,.25),p(.5,.25)),id=d.current.doorIds[0];
 d=apply(d,E.moveEndpoint,{kind:"door",id},"b",p(.625,.25));
 d=apply(d,E.moveSegment,{kind:"door",id},{dx:.125,dy:.25});
 assert.deepEqual(d.current.vision.doors[0],{a:p(.25,.5),b:p(.75,.5),state:"closed"});
 d=apply(d,E.addLight,p(.25,.25),10,20);const lid=d.current.lightIds[0];
 d=apply(d,E.moveLight,{kind:"light",id:lid},p(.5,.5));
 assert.deepEqual(d.current.vision.lights[0].position,p(.5,.5));
 d=apply(d,E.remove,{kind:"light",id:lid});assert.deepEqual(d.current.lightIds,[]);
 d=apply(d,E.remove,{kind:"door",id});assert.deepEqual(d.current.doorIds,[]);
});
test("ambient, door state by id or index and conversion preserve endpoints",()=>{
 let d=apply(start(),E.addSegment,"wall",p(.25,0),p(.25,1));
 d=apply(d,E.convertSegment,ref("wall",0),"door");const id=d.current.doorIds[0];
 d=apply(d,E.setDoorState,id,"open");assert.equal(d.current.vision.doors[0].state,"open");
 d=apply(d,E.setDoorState,0,"closed");d=apply(d,E.setAmbient,"dim");
 d=apply(d,E.convertSegment,{kind:"door",id},"window");
 assert.deepEqual(d.current.vision.windows,[{a:p(.25,0),b:p(.25,1)}]);assert.deepEqual(d.current.doorIds,[]);
 d=apply(d,E.convertSegment,ref("window",0),"wall");assert.equal(d.current.vision.ambient,"dim");
});
test("split wall into wall door wall and test actual vision",()=>{
 let d=apply(start(),E.addSegment,"wall",p(.5,0),p(.5,1));
 d=apply(d,E.splitSegment,ref("wall",0),.25);
 d=apply(d,E.splitSegment,ref("wall",1),2/3);
 d=apply(d,E.convertSegment,ref("wall",1),"door");
 assert.equal(d.current.vision.walls.length,2);assert.equal(d.current.vision.doors.length,1);
 assert.equal(V.createVision(d.current.vision,grid).lineOfSight(p(.25,.5),p(.75,.5)),false);
 d=apply(d,E.setDoorState,0,"open");
 assert.equal(V.createVision(d.current.vision,grid).lineOfSight(p(.25,.5),p(.75,.5)),true);
 assert.equal(V.createVision(d.current.vision,grid).lineOfSight(p(.25,.1),p(.75,.1)),false);
 d=apply(d,E.splitSegment,ref("door",0),.5);assert.equal(new Set(d.current.doorIds).size,2);assert.ok(d.current.vision.doors.every(x=>x.state==="open"));
});
test("grid snapping legacy and calibrated offsets and endpoint tolerance",()=>{
 assert.deepEqual(E.snap(p(.12,.21),grid,"crossing"),p(.1,.2));
 assert.deepEqual(E.snap(p(.12,.21),grid,"centre"),p(.125,.25));
 assert.deepEqual(E.snap(p(.12,.21),grid,"half"),p(.125,.2));
 const g={width:1000,height:500,squareSizePx:40,offsetXPx:10,offsetYPx:5};
 assert.deepEqual(E.snap(p(.095,.1),g,"crossing"),p(.09,.09));
 assert.deepEqual(E.snap(p(.095,.1),g,"centre"),p(.11,.13));
 assert.deepEqual(E.snap(p(.095,.1),g,"half"),p(.09,.09));
 const d=apply(start(),E.addSegment,"wall",p(.094,.101),p(.4,.4));
 assert.deepEqual(E.snap(p(.095,.1),g,"crossing",{doc:d,tolerancePx:2}),p(.094,.101));
 assert.deepEqual(E.snap(p(.095,.1),g,"none"),p(.095,.1));
});
test("hit test uses pixel distances and returns nearest endpoint segment or light",()=>{
 let d=apply(start(),E.addSegment,"wall",p(.2,.2),p(.8,.2));
 d=apply(d,E.addLight,p(.5,.4),5,10);
 assert.equal(E.hitTest(d,p(.2,.2),8,grid).part,"a");
 assert.equal(E.hitTest(d,p(.4,.21),8,grid).part,"segment");
 assert.equal(E.hitTest(d,p(.5,.41),8,grid).kind,"light");
 assert.equal(E.hitTest(d,p(.5,.8),8,grid),null);
 assert.equal(E.hitTest(d,p(.4,.21),4,grid),null);
});
test("undo redo round trip, branching clears redo, history capped at 100",()=>{
 const a=start(),b=apply(a,E.addSegment,"door",p(.1,.2),p(.3,.2)),c=apply(b,E.setDoorState,0,"open");
 assert.deepEqual(E.toEnvelope(E.undo(c)),E.toEnvelope(b));
 assert.deepEqual(E.toEnvelope(E.redo(E.undo(c))),E.toEnvelope(c));
 assert.deepEqual(E.toEnvelope(E.undo(E.undo(c))),E.toEnvelope(a));
 assert.equal(E.undo(a),a);assert.equal(E.redo(c),c);
 let d=apply(E.undo(c),E.setAmbient,"dark");assert.equal(d.future.length,0);
 for(let i=0;i<110;i++)d=apply(d,E.setAmbient,i%2?"dark":"dim");
 assert.equal(d.past.length,100);for(let i=0;i<100;i++)d=valid(E.undo(d));
 assert.equal(d.past.length,0);assert.equal(d.future.length,100);
});
test("invalid geometry, references and enum values are refused",()=>{
 const d=apply(start(),E.addSegment,"wall",p(.1,.1),p(.4,.1));
 for(const f of [()=>E.addSegment(d,"wall",p(.1,.1),p(.1,.1)),()=>E.addSegment(d,"bad",p(0,0),p(1,1)),()=>E.moveEndpoint(d,ref("wall",0),"a",p(.4,.1)),()=>E.moveSegment(d,ref("wall",0),{dx:1,dy:0}),()=>E.remove(d,ref("wall",9)),()=>E.splitSegment(d,ref("wall",0),0),()=>E.splitSegment(d,ref("wall",0),1),()=>E.setAmbient(d,"black"),()=>E.setDoorState(d,0,"ajar"),()=>E.addLight(d,p(.1,.2),20,10),()=>E.snap(p(2,0),grid),()=>E.hitTest(d,p(.1,.1),-1,grid)])assert.throws(f);
});
test("deep-frozen inputs remain unchanged; exported envelope is independent",()=>{
 const deep=o=>{if(o&&typeof o==="object"){Object.values(o).forEach(deep);Object.freeze(o);}return o;};
 const e=deep(blank()),a=deep(p(.1,.1)),b=deep(p(.5,.1)),d=E.create(e),before=JSON.stringify(d);
 const next=apply(d,E.addSegment,"door",a,b);assert.equal(JSON.stringify(d),before);
 const exported=E.toEnvelope(next);exported.vision.doors[0].a.x=.9;assert.equal(next.current.vision.doors[0].a.x,.1);
 assert.ok(Object.isFrozen(next.current.vision.doors[0].a));
});
test("budget returns actual vision complexity numbers",()=>{
 let d=apply(start(),E.addSegment,"wall",p(.5,0),p(.5,1));d=apply(d,E.addLight,p(.25,.5),5,10);
 assert.deepEqual(E.budget(d),{...V.complexity(d.current.vision),pieces:1,maxPieces:V.LIMITS.segments});assert.equal(E.budget(d).maxLights,64);
});
test("scripted 00 Start editor session saves twelve walls two doors three lights",()=>{
 // Synthetic outline fixture, not an assertion about the original artwork.
 let d=start();
 const outline=[[.1,.1],[.3,.1],[.3,.05],[.7,.05],[.7,.1],[.9,.1],[.9,.9],[.7,.9],[.7,.95],[.3,.95],[.3,.9],[.1,.9]];
 for(let i=0;i<outline.length;i++)d=apply(d,E.addSegment,"wall",p(...outline[i]),p(...outline[(i+1)%outline.length]));
 for(const y of [.3,.7])d=apply(d,E.addSegment,"door",p(.4,y),p(.6,y));
 for(const x of [.25,.5,.75])d=apply(d,E.addLight,p(x,.5),10,20);
 const e=E.toEnvelope(d);assert.equal(e.map,url);assert.deepEqual([e.vision.walls.length,e.vision.doors.length,e.vision.lights.length],[12,2,3]);assert.deepEqual(M.validateEnvelope(e,url),e);
});

test("00 Start partial bottom square and calibrated picture edges are snap targets",()=>{
 const g={width:524,height:495,squaresAcross:30};
 const calibrated={width:524,height:495,squareSizePx:17.5,offsetXPx:3,offsetYPx:5};
 for(const grid of [g,calibrated])for(const mode of ["crossing","half","centre"]){
   assert.deepEqual(E.snap(p(1,1),grid,mode),p(1,1));
   assert.deepEqual(E.snap(p(0,0),grid,mode),p(0,0));
   assert.equal(E.snap(p(.99999,.99999),grid,mode).y,1);
   assert.equal(E.snap(p(.99999,.99999),grid,mode).x,1);
   assert.equal(E.snap(p(.00001,.00001),grid,mode).x,0);
   assert.equal(E.snap(p(.00001,.00001),grid,mode).y,0);
 }
 const end=E.snap(p(.5,.999),g,"crossing");
 assert.equal(end.y,1);
 assert.equal(E.snap(p(.5,.988),g,"crossing").y,28*(524/30)/495);
 assert.deepEqual(E.snap(p(.999,.999),g,"none"),p(.999,.999));
 const d=apply(start(),E.addSegment,"wall",p(.5,.988),p(.5,.4));
 assert.equal(E.snap(p(.5,1),g,"crossing",{doc:d,tolerancePx:8}).y,1);
 const wall=apply(start(),E.addSegment,"wall",E.snap(p(.5,0),g),end);
 assert.equal(V.createVision(wall.current.vision,g).lineOfSight(p(.4,.999),p(.6,.999)),false);
});
test("addSegments adds a whole shape as one undo step, or nothing at all",()=>{
 const box=[[p(.2,.2),p(.6,.2)],[p(.6,.2),p(.6,.8)],[p(.6,.8),p(.2,.8)],[p(.2,.8),p(.2,.2)]].map(([a,b])=>({a,b}));
 let d=apply(start(),E.addSegment,"wall",p(.1,.1),p(.9,.1));
 const before=d;d=apply(d,E.addSegments,"wall",box);
 assert.deepEqual(d.current.vision.walls,[{a:p(.1,.1),b:p(.9,.1)},...box]);
 assert.equal(d.past.length,before.past.length+1);assert.equal(E.undo(d).current,before.current);
 assert.deepEqual(E.redo(E.undo(d)).current.vision.walls,d.current.vision.walls);
 assert.equal(E.addSegments(d,"wall",[]),d,"nothing to add is no undo step");
 // doors start closed with an id each; the caller's list is copied, not kept
 const doors=apply(d,E.addSegments,"door",box.slice(0,2));
 assert.deepEqual(doors.current.vision.doors.map(x=>x.state),["closed","closed"]);
 assert.equal(new Set(doors.current.doorIds).size,2);
 box[0].a.x=.3;assert.equal(d.current.vision.walls[1].a.x,.2);
 // one bad line, or one line too many, refuses the whole list
 for(const f of [()=>E.addSegments(d,"wall",[box[1],{a:p(.5,.5),b:p(.5,.5)}]),()=>E.addSegments(d,"wall",[box[1],null]),
  ()=>E.addSegments(d,"wall",[box[1],{a:p(.5,.5),b:p(1.5,.5)}]),()=>E.addSegments(d,"light",box),()=>E.addSegments(d,"wall",{length:1}),
  ()=>E.addSegments(d,"wall",Array.from({length:V.LIMITS.segments},(_,i)=>({a:p(i/1000,.3),b:p(i/1000,.4)})))])assert.throws(f);
 assert.equal(d.current.vision.walls.length,5);
});

test("wall-body snap is a fallback behind existing endpoints and grid points",()=>{
  let d=apply(start(),E.addSegment,"wall",p(.1,.23),p(.9,.23));
  const opts={doc:d,tolerancePx:8,wallBodies:true};
  const body=E.snap(p(.326,.24),grid,"crossing",opts);
  assert.ok(Math.abs(body.x-.326)<1e-12);assert.equal(body.y,.23);
  const close=apply(start(),E.addSegment,"wall",p(.1,.216),p(.9,.216));
  assert.deepEqual(E.snap(p(.3,.208),grid,"crossing",{...opts,doc:close}),p(.3,.2));
  assert.deepEqual(E.snap(p(.105,.24),grid,"crossing",opts),p(.1,.23));
  assert.deepEqual(E.snap(p(.326,.24),grid,"none",opts),p(.326,.24));
  assert.deepEqual(E.snap(p(.326,.24),grid,"crossing",{...opts,excludeWall:0}),p(.35,.2));
  assert.deepEqual(E.snap(p(.326,.24),grid,"crossing",{...opts,tolerancePx:4}),p(.35,.2));
});

test("wall properties load canonically, survive copies and history, and drop on conversion",()=>{
 for(const flag of ["blocksSight","blocksMovement"]){
  const other=flag==="blocksSight"?"blocksMovement":"blocksSight";
  const e=blank();e.vision.walls=[{a:p(.25,.25),b:p(.75,.25),blocks:"right",[flag]:false,[other]:true}];
  const d=valid(E.create(e)),w=d.current.vision.walls[0];
  assert.equal(w[flag],false);assert.equal(Object.hasOwn(w,other),false);
  assert.throws(()=>E.setWallFlag(d,0,other,false),{message:"A wall must stop sight or movement."});
  assert.equal(E.setWallFlag(d,0,flag,false),d);
  const restored=apply(d,E.setWallFlag,0,flag,true);
  assert.equal(Object.hasOwn(restored.current.vision.walls[0],flag),false);
  assert.equal(E.undo(restored).current,d.current);
  assert.equal(E.redo(E.undo(restored)).current,restored.current);
  let moved=apply(d,E.moveEndpoint,ref("wall",0),"b",p(.875,.25));
  moved=apply(moved,E.moveSegment,ref("wall",0),{dx:0,dy:.25});
  const split=apply(moved,E.splitSegment,ref("wall",0),.5);
  assert.ok(split.current.vision.walls.every(w=>w[flag]===false&&w.blocks==="right"));
  for(const kind of ["door","window"]){
   const converted=apply(split,E.convertSegment,ref("wall",0),kind);
   const item=converted.current.vision[kind+"s"][0];
   assert.equal(Object.hasOwn(item,flag),false);assert.equal(Object.hasOwn(item,"blocks"),false);
   assert.equal(E.undo(converted).current,split.current);
   assert.equal(E.redo(E.undo(converted)).current,converted.current);
  }
 }
});

test("terrain area edits validate, preserve history, and match the engine",()=>{
 const Terrain=require("../engine/terrain");
 const points=[p(.2,.2),p(.6,.2),p(.6,.6),p(.2,.6)];
 const d=E.addArea(start(),points);
 assert.deepEqual(d.current.terrain,Terrain.validate(d.current.terrain));
 assert.deepEqual(E.toEnvelope(d).terrain,d.current.terrain);
 const flagged=E.changeArea(d,0,{hazard:true,obscured:true,label:"  Marsh  "});
 assert.equal(flagged.current.terrain[0].label,"Marsh");
 assert.throws(()=>E.changeArea(d,0,{difficultTerrain:false}),{message:"A terrain area needs at least one property."});
 assert.throws(()=>E.addArea(d,[points[0],points[1]]),{message:"A terrain area needs 3 to 32 points."});
 const crossed=[points[0],points[2],points[1],points[3]];
 assert.throws(()=>E.addArea(d,crossed),{message:"Terrain edges must not cross or touch each other."});
 const moved=E.moveArea(flagged,0,{dx:.1,dy:0});
 const corner=E.moveCorner(moved,0,0,p(.25,.25));
 assert.deepEqual(E.undo(corner).current,moved.current);
 assert.deepEqual(E.redo(E.undo(corner)).current,corner.current);
 const removed=E.remove(corner,{kind:"area",index:0});
 assert.equal(removed.current.terrain,undefined);
 assert.deepEqual(E.undo(removed).current,corner.current);
});

test("browser terrain validation agrees with engine on bounds and invalid areas",()=>{
 const local=require("../client/map-editor-shapes").terrain,engine=require("../engine/terrain");
 const a={points:[p(.2,.2),p(.6,.2),p(.6,.6),p(.2,.6)],difficultTerrain:true,obscured:false,hazard:false};
 const cases=[
  Array.from({length:65},()=>a),
  [{...a,points:[p(.2,.2),p(.6,.2)]}],
  [{...a,points:Array.from({length:33},(_,i)=>p(.5+.2*Math.cos(i*2*Math.PI/33),.5+.2*Math.sin(i*2*Math.PI/33)))}],
  [{...a,points:[a.points[0],a.points[2],a.points[1],a.points[3]]}],
  [{...a,points:[a.points[0],a.points[1],a.points[0]]}],
  [{...a,label:"x".repeat(61)}],
  [{...a,label:"one\ntwo"}],
  [{...a,difficultTerrain:false}],
  [{...a,obscured:"yes"}]
 ];
 for(const input of cases){
  let message;try{engine.validate(input);}catch(e){message=e.message;}
  assert.ok(message);assert.throws(()=>local.validate(input),{message});
 }
 assert.deepEqual(local.validate([{...a,label:" Marsh "}]),engine.validate([{...a,label:" Marsh "}]));
 const d=E.addArea(start(),a.points),moved=E.moveArea(d,0,{dx:1,dy:-1});
 assert.ok(moved.current.terrain[0].points.every(p=>p.x>=0&&p.x<=1&&p.y>=0&&p.y<=1));
 assert.ok(Math.abs(moved.current.terrain[0].points[1].x-moved.current.terrain[0].points[0].x-.4)<1e-9);
});

test("duplicate clamps the whole shape and preserves all properties and one undo step",()=>{
 const e=blank();e.vision.walls=[{a:p(.7,.8),b:p(.9,.95),blocksMovement:false,blocks:"right"}];
 e.vision.windows=[{a:p(.8,.7),b:p(.98,.9)}];
 e.vision.lights=[{position:p(.98,.97),brightFeet:5,dimFeet:10}];e.lightIds=["lamp"];
 e.terrain=[{points:[p(.7,.8),p(.95,.8),p(.95,.98)],label:"Pit",difficultTerrain:false,obscured:true,hazard:true}];
 const d=valid(E.create(e));
 for(const kind of ["wall","window","light","area"]){
  const next=apply(d,E.duplicate,ref(kind,0),{dx:.05,dy:.1});
  const list=kind==="area"?next.current.terrain:next.current.vision[kind+"s"];
  const [a,b]=list,points=s=>s.points||(s.position?[s.position]:[s.a,s.b]);
  const before=points(a),after=points(b);
  for(let i=0;i<before.length;i++){
   assert.ok(after[i].x<=1&&after[i].y<=1);
   assert.ok(Math.abs((after[i].x-before[i].x)-(after[0].x-before[0].x))<1e-9);
   assert.ok(Math.abs((after[i].y-before[i].y)-(after[0].y-before[0].y))<1e-9);
  }
  const props=({a,b,points,position,...rest})=>rest;assert.deepEqual(props(b),props(a));
  assert.equal(next.past.length,1);assert.equal(E.undo(next).current,d.current);
  if(kind==="light")assert.notEqual(next.current.lightIds[0],next.current.lightIds[1]);
 }
 const full=E.create({...e,terrain:Array(64).fill(e.terrain[0])});
 assert.throws(()=>E.duplicate(full,ref("area",0),{dx:.05,dy:.1}),{message:"A room holds at most 64 terrain areas."});
 const door=E.addSegment(d,"door",p(.1,.1),p(.2,.1));
 assert.throws(()=>E.duplicate(door,ref("door",0),{dx:.05,dy:.1}),{message:"Doors cannot be duplicated."});
});

test("group moves and removes mixed items atomically, preserving door ids and properties",()=>{
 const e=blank();e.vision.walls=[{a:p(.1,.1),b:p(.2,.1),blocksSight:false},{a:p(.8,.8),b:p(.95,.8)}];
 e.vision.doors=[{a:p(.3,.3),b:p(.4,.3),state:"open"}];e.doorIds=["front"];
 e.vision.windows=[{a:p(.5,.5),b:p(.6,.5)}];
 e.vision.lights=[{position:p(.4,.4),brightFeet:10,dimFeet:20}];e.lightIds=["lamp"];
 e.terrain=[{points:[p(.6,.6),p(.7,.6),p(.7,.95)],label:"Pit",hazard:true,obscured:false,difficultTerrain:false}];
 const d=valid(E.create(e)),refs=[ref("wall",0),ref("wall",1),{kind:"door",id:"front"},ref("window",0),{kind:"light",id:"lamp"},ref("area",0)];
 const moved=apply(d,E.moveGroup,refs,{dx:.2,dy:.2});
 assert.equal(moved.past.length,1);assert.deepEqual(moved.current.doorIds,["front"]);assert.deepEqual(moved.current.lightIds,["lamp"]);
 assert.equal(moved.current.vision.doors[0].state,"open");assert.equal(moved.current.vision.walls[0].blocksSight,false);assert.equal(moved.current.terrain[0].label,"Pit");
 for(const [a,b] of [[d.current.vision.walls[0].a,moved.current.vision.walls[0].a],[d.current.vision.doors[0].a,moved.current.vision.doors[0].a],[d.current.vision.lights[0].position,moved.current.vision.lights[0].position],[d.current.terrain[0].points[0],moved.current.terrain[0].points[0]]]){
  assert.ok(Math.abs(b.x-a.x-.05)<1e-9);assert.ok(Math.abs(b.y-a.y-.05)<1e-9);
 }
 const removed=apply(moved,E.removeGroup,refs);
 assert.equal(removed.past.length,2);assert.deepEqual(removed.current.vision,blank().vision);assert.equal(removed.current.terrain,undefined);
 assert.deepEqual(removed.current.doorIds,[]);assert.deepEqual(removed.current.lightIds,[]);
 assert.equal(E.undo(removed).current,moved.current);assert.equal(E.undo(moved).current,d.current);
});

test("bulk properties validate atomically and preserve identities and unrelated fields",()=>{
 const e=blank();e.vision.walls=[{a:p(.1,.1),b:p(.2,.1),blocksSight:false,blocks:"left"},{a:p(.3,.1),b:p(.4,.1),blocksMovement:false}];
 e.vision.doors=[{a:p(.1,.3),b:p(.2,.3),state:"closed"},{a:p(.3,.3),b:p(.4,.3),state:"open"}];e.doorIds=["front","back"];
 e.vision.lights=[{position:p(.2,.5),brightFeet:5,dimFeet:10},{position:p(.4,.5),brightFeet:20,dimFeet:40}];e.lightIds=["first","second"];
 e.terrain=[{points:[p(.1,.6),p(.2,.6),p(.2,.8)],label:"Mud",difficultTerrain:true,obscured:false,hazard:false},{points:[p(.3,.6),p(.4,.6),p(.4,.8)],label:"Fire",difficultTerrain:false,obscured:false,hazard:true}];
 const d=valid(E.create(e)),refs=k=>[ref(k,0),ref(k,1)];
 assert.throws(()=>E.setGroupProperties(d,refs("wall"),"wall",{blocksSight:false}),{message:"A wall must stop sight or movement."});
 assert.throws(()=>E.setGroupProperties(d,refs("area"),"area",{hazard:false}),{message:"A terrain area needs at least one property."});
 assert.throws(()=>E.setGroupProperties(d,refs("door"),"door",{secret:true}),{message:"Close this door before making it secret"});
 const w=apply(d,E.setGroupProperties,refs("wall"),"wall",{blocksSight:true,blocksMovement:false});
 assert.ok(w.current.vision.walls.every(w=>w.blocksMovement===false&&!Object.hasOwn(w,"blocksSight")));assert.equal(w.current.vision.walls[0].blocks,"left");
 const a=apply(d,E.setGroupProperties,refs("area"),"area",{obscured:true});assert.deepEqual(a.current.terrain.map(x=>x.label),["Mud","Fire"]);
 const l=apply(d,E.setGroupProperties,refs("light"),"light",{brightFeet:15,dimFeet:30});assert.deepEqual(l.current.lightIds,e.lightIds);
 const door=apply(d,E.setGroupProperties,refs("door"),"door",{locked:true});assert.deepEqual(door.current.doorIds,e.doorIds);assert.deepEqual(door.current.vision.doors.map(x=>x.state),["closed","open"]);
 for(const next of [w,a,l,door]){assert.equal(next.past.length,1);assert.equal(E.undo(next).current,d.current);}
});
test("group duplication shares one bounded offset, skips doors and refuses the whole group at limits",()=>{
 const e=blank();e.vision.walls=[{a:p(.7,.7),b:p(.98,.7),blocksSight:false}];e.vision.windows=[{a:p(.6,.6),b:p(.8,.6)}];
 e.vision.doors=[{a:p(.1,.1),b:p(.2,.1),state:"open"}];e.doorIds=["front"];
 e.vision.lights=[{position:p(.7,.98),brightFeet:5,dimFeet:10}];e.lightIds=["lamp"];
 e.terrain=[{points:[p(.2,.2),p(.4,.2),p(.4,.4)],label:"Pit",hazard:true,difficultTerrain:false,obscured:false}];
 const d=valid(E.create(e)),refs=["wall","window","door","light","area"].map(k=>ref(k,0));
 const next=apply(d,E.duplicateGroup,refs,{dx:.05,dy:.1});
 assert.equal(next.past.length,1);assert.deepEqual(next.current.doorIds,["front"]);
 for(const [a,b] of [[next.current.vision.walls[0].a,next.current.vision.walls[1].a],[next.current.vision.windows[0].a,next.current.vision.windows[1].a],[next.current.vision.lights[0].position,next.current.vision.lights[1].position],[next.current.terrain[0].points[0],next.current.terrain[1].points[0]]]){
  assert.ok(Math.abs(b.x-a.x-.02)<1e-9);assert.ok(Math.abs(b.y-a.y-.02)<1e-9);
 }
 assert.equal(next.current.terrain[1].label,"Pit");assert.equal(next.current.vision.walls[1].blocksSight,false);assert.notEqual(next.current.lightIds[0],next.current.lightIds[1]);
 const full=E.create({...e,terrain:Array(64).fill(e.terrain[0])});
 assert.throws(()=>E.duplicateGroup(full,refs,{dx:.05,dy:.1}),{message:"A room holds at most 64 terrain areas."});
 assert.equal(full.current.vision.walls.length,1);assert.equal(E.undo(next).current,d.current);
});

test("obscured edges count exactly as sight-only walls in the vision budget and cannot exceed limits",()=>{
 const e=blank();e.vision.walls=Array.from({length:300},(_,i)=>({a:p(.01+i/400,.1),b:p(.01+i/400,.2)}));
 const points=[p(.1,.5),p(.2,.5),p(.2,.6),p(.1,.6)];
 let d=E.create(e);const clear=E.addArea(d,points,{difficultTerrain:true,obscured:false,hazard:false});
 assert.deepEqual(E.budget(clear),E.budget(d));
 const fog=E.changeArea(clear,0,{obscured:true});
 const edges=points.map((a,i)=>({a,b:points[(i+1)%points.length],blocksMovement:false}));
 assert.deepEqual(E.budget(fog),{...V.complexity({...e.vision,walls:e.vision.walls.concat(edges)}),pieces:304,maxPieces:V.LIMITS.segments});
 assert.equal(E.budget(fog).segments,304);assert.equal(E.toEnvelope(fog).vision.walls.length,300);
 const limit=blank();limit.vision.walls=Array.from({length:498},(_,i)=>({a:p(.001+i/1000,.1),b:p(.001+i/1000,.2),blocksSight:false}));
 const full=E.addArea(E.create(limit),points,{difficultTerrain:true,obscured:false,hazard:false});
 assert.throws(()=>E.changeArea(full,0,{obscured:true}),/at most 500/);
 const stored=E.create({...limit,terrain:[{points,difficultTerrain:false,obscured:true,hazard:false}]});
 assert.throws(()=>E.toEnvelope(stored),/at most 500/);
 assert.equal(full.current.terrain[0].obscured,false);
});

test("split at T and X crossings preserves direction and flags, and never changes door or light ids",()=>{
 const e=blank();
 e.vision.walls=[{a:p(.9,.5),b:p(.1,.5),blocks:"left",blocksMovement:false},{a:p(.3,.2),b:p(.3,.5)}];
 e.vision.windows=[{a:p(.6,.2),b:p(.6,.8)}];
 e.vision.doors=[{a:p(.8,.5),b:p(.8,.7),state:"open"}];e.doorIds=["front"];
 e.vision.lights=[{position:p(.2,.8),brightFeet:5,dimFeet:10}];e.lightIds=["lamp"];
 const d=E.create(e),result=E.splitAtCrossings(d,[ref("wall",0),ref("window",0),ref("door",0),ref("light",0)],grid,8),next=valid(result.doc);
 const pieces=next.current.vision.walls.slice(0,4);
 assert.equal(pieces.length,4);
 assert.deepEqual(pieces.map(x=>Math.round(x.b.x*1000)),[800,600,300,100]);
 assert.ok(pieces.every(x=>x.a.x>x.b.x&&x.blocks==="left"&&x.blocksMovement===false));
 assert.deepEqual(next.current.vision.walls[4],e.vision.walls[1]);
 assert.equal(next.current.vision.windows.length,2);
 assert.deepEqual(next.current.vision.doors,e.vision.doors);assert.deepEqual(next.current.doorIds,e.doorIds);
 assert.deepEqual(next.current.vision.lights,e.vision.lights);assert.deepEqual(next.current.lightIds,e.lightIds);
 assert.equal(next.nextId,d.nextId);assert.equal(next.past.length,1);assert.equal(E.undo(next).current,d.current);
});
test("collinear overlap cuts only at interior overlap ends and skips short pieces without gaps",()=>{
 const e=blank();e.vision.walls=[{a:p(.1,.5),b:p(.9,.5),blocksSight:false},{a:p(.3,.5),b:p(.6,.5)},{a:p(.305,.2),b:p(.305,.5)},{a:p(.895,.3),b:p(.895,.5)},{a:p(.1,.5),b:p(.9,.5)}];
 const d=E.create(e),next=valid(E.splitAtCrossings(d,[ref("wall",0)],grid,8).doc);
 const pieces=next.current.vision.walls.slice(0,3);
 assert.deepEqual(pieces.map(x=>Math.round(x.b.x*1000)),[300,600,900]);
 assert.ok(pieces.every(x=>x.blocksSight===false));
 assert.deepEqual(pieces[0].a,e.vision.walls[0].a);assert.deepEqual(pieces[2].b,e.vision.walls[0].b);
 assert.deepEqual(pieces[0].b,pieces[1].a);assert.deepEqual(pieces[1].b,pieces[2].a);
 assert.deepEqual(next.current.vision.walls.slice(3),e.vision.walls.slice(1));
 assert.equal(E.splitAtCrossings(d,[ref("wall",1)],grid,1000).doc,d);
});
test("crossing split refuses entire result when new pieces exceed the engine limit",()=>{
 const e=blank();e.vision.walls=Array.from({length:499},(_,i)=>({a:p(.001+i/1000,.1),b:p(.001+i/1000,.3),blocksSight:false}));
 e.vision.windows=[{a:p(0,.2),b:p(.7,.2)}];
 const d=E.create(e);
 assert.throws(()=>E.splitAtCrossings(d,[ref("wall",0),ref("wall",1)],grid,8),/at most 500/);
 assert.equal(d.current.vision.walls.length,499);assert.equal(d.past.length,0);
});
