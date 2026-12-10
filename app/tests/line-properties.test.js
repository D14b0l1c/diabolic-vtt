"use strict";
const test=require("node:test"),assert=require("node:assert/strict");
const fs=require("node:fs"),path=require("node:path");
const V=require("../engine/vision"),Runtime=require("../engine/vision-runtime"),Movement=require("../engine/movement");
const O=require("../engine/one-way"),C=require("../engine/map-configuration"),B=require("../engine/map-setup-bundle");
const Check=require("../engine/vision-check"),Status=require("../engine/map-setup-status");
const p=(x,y)=>({x,y}),left=p(.25,.5),right=p(.75,.5),wall={a:p(.5,0),b:p(.5,1)};
const grid={width:1000,height:1000,squaresAcross:10};
const config=(extra={})=>({ambient:"bright",walls:[],doors:[],windows:[],lights:[],...extra});
const viewer=position=>({position,darkvisionFeet:0});
const map="/map-uploads/room.png";
const envelope=vision=>({version:1,map,vision,doorIds:vision.doors.map((_,i)=>"door-"+i),lightIds:vision.lights.map((_,i)=>"light-"+i)});
const source=fs.readFileSync(path.join(__dirname,"../server.js"),"utf8");
function between(start,end){
  const a=source.indexOf(start),b=source.indexOf(end,a+start.length);
  assert.ok(a>=0&&b>a,start);
  return source.slice(a,b);
}
test("ordinary walls retain default blocking and canonical fields",()=>{
  for(const props of [{},{blocksSight:true},{blocksMovement:true},{blocksSight:true,blocksMovement:true}]){
    const c=config({walls:[{...wall,...props}]});
    assert.deepEqual(V.validateConfig(c).walls,[wall]);
    assert.equal(V.lineOfSight(c,left,right),false);
    assert.equal(V.canMove(c,left,right),false);
    assert.equal(Movement.blocked({config:c,grid,from:left,to:right}).blocked,true);
  }
});
test("fence passes sight and light but stops movement",()=>{
  const c=config({walls:[{...wall,blocksSight:false}],ambient:"dark",lights:[{position:left,brightFeet:30,dimFeet:40}]});
  const e=Runtime.prepare(c,grid);
  assert.equal(V.lineOfSight(c,left,right),true);
  assert.equal(e.lineOfSight(left,right),true);
  assert.equal(e.classify(viewer(right),right),"bright");
  assert.equal(e.visibility(viewer(left)).classify(right),"bright");
  assert.ok(e.visibility(viewer(left)).losPolygon.some(q=>q.x>.99));
  assert.equal(V.canMove(c,left,right),false);
  assert.equal(e.canMove(left,right),false);
  for(const f of [Movement.blocked,Movement.path])assert.equal(f({config:c,grid,from:left,to:right}).blocked,true);
  assert.equal(V.complexity(c).segments,0);
});
test("curtain stops sight and light but permits movement",()=>{
  const c=config({walls:[{...wall,blocksMovement:false}],ambient:"dark",lights:[{position:left,brightFeet:30,dimFeet:40}]});
  const e=Runtime.prepare(c,grid);
  assert.equal(V.lineOfSight(c,left,right),false);
  assert.equal(e.lineOfSight(left,right),false);
  assert.equal(e.classify(viewer(right),right),"dark");
  assert.equal(e.visibility(viewer(left)).classify(right),"unseen");
  assert.ok(e.visibility(viewer(left)).losPolygon.every(q=>q.x<=.500001));
  assert.equal(V.canMove(c,left,right),true);
  assert.equal(e.canMove(left,right),true);
  for(const f of [Movement.blocked,Movement.path])assert.equal(f({config:c,grid,from:left,to:right,size:2}).blocked,false);
  assert.equal(V.complexity(c).segments,1);
});
test("validation refuses inert lines, non-booleans and properties on doors or windows",()=>{
  const invalid={...wall,blocksSight:false,blocksMovement:false};
  assert.throws(()=>V.validateConfig(config({walls:[invalid]})),/A wall must stop sight or movement/);
  assert.throws(()=>C.validateEnvelope(envelope(config({walls:[invalid]}))),/A wall must stop sight or movement/);
  for(const k of ["blocksSight","blocksMovement"]){
    for(const value of [null,0,"false",undefined])assert.throws(()=>V.validateConfig(config({walls:[{...wall,[k]:value}]})),/must be true or false/);
    assert.throws(()=>V.validateConfig(config({doors:[{...wall,state:"closed",[k]:false}]})),/unknown field/);
    assert.throws(()=>V.validateConfig(config({windows:[{...wall,[k]:false}]})),/unknown field/);
  }
});
test("one-way wall properties compose with sight direction and symmetric movement",()=>{
  for(const side of ["left","right"]){
    const blockedFrom=side==="left"?right:left,clearFrom=side==="left"?left:right;
    for(const props of [{},{blocksSight:false},{blocksMovement:false}]){
      const w={...wall,blocks:side,...props};
      const c=config({walls:[w]});
      assert.deepEqual(C.validateEnvelope(envelope(c)).vision.walls,[w]);
      assert.deepEqual(O.flip(w),{...w,blocks:side==="left"?"right":"left"});
      const e=Runtime.prepare(c,grid);
      assert.equal(e.lineOfSight(blockedFrom,clearFrom),props.blocksSight===false);
      assert.equal(e.lineOfSight(clearFrom,blockedFrom),true);
      for(const [from,to] of [[left,right],[right,left]]){
        assert.equal(e.canMove(from,to),props.blocksMovement===false);
        assert.equal(Movement.blocked({config:c,grid,from,to}).blocked,props.blocksMovement!==false);
        const dark=config({walls:[w],ambient:"dark",lights:[{position:from,brightFeet:30,dimFeet:40}]});
        assert.equal(Runtime.prepare(dark,grid).classify(viewer(to),to),props.blocksSight===false||from===clearFrom?"bright":"dark");
      }
    }
  }
});
test("room boundaries use movement while light checks use sight",()=>{
  const a=p(.2,.2),b=p(.8,.2),c=p(.8,.8),d=p(.2,.8);
  const box=[{a,b},{a:b,b:c},{a:c,b:d},{a:d,b:a}];
  const fence={...box[0],blocksSight:false},curtain={...box[0],blocksMovement:false};
  const solid=box.slice(1);
  assert.equal(Check.regions([fence,...solid],[]).length,1);
  assert.equal(Check.regions([fence,...solid],[])[0].window,true);
  assert.equal(Check.regions([curtain,...solid],[]).length,0);
  const run=(walls,arrival=[],lights=[])=>Check.check({config:config({walls,lights}),grid,arrival});
  assert.ok(run([fence,...solid]).findings.some(f=>f.code==="room-windows-only"));
  assert.ok(!run([curtain,...solid]).findings.some(f=>f.code==="room-no-door"||f.code==="room-windows-only"));
  assert.ok(!run([curtain], [p(.5,.2)]).findings.some(f=>f.code==="arrival-on-wall"));
  const light={position:p(.5,.2),brightFeet:5,dimFeet:10};
  assert.ok(!run([fence],[],[light]).findings.some(f=>f.code==="light-on-wall"));
  assert.ok(run([curtain],[],[light]).findings.some(f=>f.code==="light-on-wall"));
});
test("save and bundle round trip retains false properties and omits redundant true fields",()=>{
  const input=envelope(config({walls:[{...wall,blocksSight:false,blocksMovement:true},{a:p(.6,0),b:p(.6,1),blocks:"right",blocksMovement:false,blocksSight:true}]}));
  const saved=C.validateEnvelope(input,map);
  assert.deepEqual(saved.vision.walls,[{...wall,blocksSight:false},{a:p(.6,0),b:p(.6,1),blocks:"right",blocksMovement:false}]);
  let raw;
  const write=new Function("MapConfiguration","mapConfigFile","fs","Buffer",between("function writeMapConfiguration(","// The checks of a save")+"\nreturn writeMapConfiguration;")(C,()=>"/room.json",{
    writeFileSync(file,text){raw=text;},renameSync(){},unlinkSync(){}
  },Buffer);
  write(map,input);
  assert.equal(raw,JSON.stringify(saved));
  const loaded=C.resolveConfiguration(map,()=>raw,()=>null).configuration;
  const bundle=B.pack([{map,configuration:loaded}]),unpacked=B.unpack(bundle);
  assert.deepEqual(unpacked,{entries:[{map,configuration:saved}],problems:[]});
  const plan=B.plan(unpacked.entries,[map]);
  write(map,plan.applicable[0].configuration);
  assert.equal(raw,JSON.stringify(saved));
  assert.equal(B.pack(unpacked.entries),bundle);
});
test("old canonical saved room survives load and save byte for byte",()=>{
  const old=envelope(config({walls:[wall,{a:p(.6,0),b:p(.6,1),blocks:"left"}],doors:[{...wall,state:"closed",locked:true}],windows:[{a:p(.7,0),b:p(.7,1)}]}));
  const bytes=JSON.stringify(old);
  const loaded=C.resolveConfiguration(map,()=>bytes,()=>null);
  assert.equal(loaded.source,"override");
  assert.deepEqual(loaded.warnings,[]);
  assert.equal(JSON.stringify(C.validateEnvelope(loaded.configuration,map)),bytes);
});
test("server room setup table counts only movement boundaries without losing other steps",()=>{
  const outline=[{a:p(0,0),b:p(1,0)},{a:p(1,0),b:p(1,1)},{a:p(1,1),b:p(0,1)},{a:p(0,1),b:p(0,0)}];
  const walls=[{...outline[0],blocksSight:false},{...outline[1],blocksMovement:false,blocks:"left"},...outline.slice(2)];
  const saved=envelope(config({walls}));
  const status=new Function("catalog","resolvedMapConfig","MapConfiguration","state","knownGridDimensions","MapSetupStatus","MapSetupLint","MapGrid","RoomLightState",between("function mapSetupsStatus()","function mapDM(")+"\nreturn mapSetupsStatus;")(
    ()=>({maps:[{url:map,name:"Room",width:1000,height:1000,cols:10}]}),()=>C.resolveConfiguration(map,()=>JSON.stringify(saved),()=>null),C,
    {grid:{},visionEnabled:{},revealAreas:{}},()=>true,Status,require("../engine/map-setup-lint"),require("../engine/map-grid"),require("../engine/room-light-state"));
  const result=status(),steps=Object.fromEntries(result.maps[0].steps.map(s=>[s.key,s]));
  assert.equal(steps.outerWalls.count,3);
  assert.equal(steps.outerWalls.done,false);
  assert.equal(steps.innerWalls.count,0);
  assert.equal(steps.oneWay.count,1);
  assert.ok(Array.isArray(result.maps[0].findings));
  assert.equal(result.maps[0].setupSource,"override");
  assert.deepEqual(result.maps[0].doorDetails,{secret:0,locked:0,hidden:[]});
  assert.equal(result.maps[0].lightsOut,0);assert.deepEqual(result.maps[0].lightDetails,[]);
  assert.deepEqual(result.maps[0].lowObstacles,[{wall:1,a:{col:1,row:1},b:{col:null,row:null}}]);
  assert.deepEqual(result.maps[0].sealedExits,[]);assert.equal(result.maps[0].exitSealLifted,false);
  assert.equal(result.maps[0].visionEnabled,false);
});
