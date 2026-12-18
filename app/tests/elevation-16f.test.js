"use strict";
// Phase 16F: several levels on one map. A level surface (a bridge, a balcony) is flat terrain with an underside; a token
// stands on one surface of the stack at its place. The engine (engine/elevation.js, engine/vision.js with
// engine/vision-elevation.js), the Map Builder core and a server of its own: a bridge over a path (walked under, walked onto
// from its ramp, fallen off), a balcony over a hall (its floor hides what is on it, its open edge does not), walls on a level,
// level-aware ruler, reach, cover and areas, players sent no area data, old rooms unchanged and a room of many floors fast.
const test=require("node:test"),assert=require("node:assert/strict");
const crypto=require("node:crypto");
const Terrain=require("../engine/terrain");
const Elevation=require("../engine/elevation");
const Vision=require("../engine/vision");
const VisionRuntime=require("../engine/vision-runtime");
const VisionElevation=require("../engine/vision-elevation");
const Shapes=require("../client/map-editor-shapes");
const Core=require("../client/map-editor-core");
const {DM,HALL,envelope,fixture}=require("./darkness-kit");
const {fetchTimed:fetch}=require("./server-test-kit");

const p=(x,y)=>({x,y}),s=(ax,ay,bx,by,x={})=>({a:p(ax,ay),b:p(bx,by),...x});
const box=(x,y,w,h)=>[p(x,y),p(x+w,y),p(x+w,y+h),p(x,y+h)];
const flat={difficultTerrain:false,obscured:false,hazard:false};
const GRID={squaresAcross:20,width:1000,height:1000}; // a square is .05 of the picture and 5 ft
const room=(walls,extra={})=>({ambient:"bright",walls,doors:[],windows:[],lights:[],...extra});
// A bridge 10 ft up (underside 8 ft) running top to bottom over a path that runs left to right at y .5, reached by a ramp
// rising from 0 ft at y .05 to 10 ft where the bridge starts (y .2).
const RAMP={points:box(.4,.05,.2,.15),...flat,label:"Bridge ramp",slope:{toward:"down",fromFt:0,toFt:10}};
const BRIDGE={points:box(.4,.2,.2,.6),...flat,label:"Rope bridge",elevation:10,underFt:8,levelId:"bridge"};
const AREAS=[RAMP,BRIDGE];

test("a level surface is flat with an underside below its top; its level id is unique; a wall names the level it stands on",()=>{
  for(const v of [Terrain,Shapes.terrain]){
    assert.deepEqual(v.validate([BRIDGE])[0],BRIDGE);
    assert.throws(()=>v.validate([{...BRIDGE,underFt:10}]),/underside/);
    assert.throws(()=>v.validate([{...BRIDGE,underFt:2.5}]),/underside/);
    assert.throws(()=>v.validate([{...RAMP,underFt:0}]),/flat/);
    assert.throws(()=>v.validate([{...BRIDGE,underFt:undefined,levelId:"x"}].map(({underFt,...a})=>a)),/level id/i);
    assert.throws(()=>v.validate([{...BRIDGE,levelId:"no spaces"}]),/level id/);
    assert.throws(()=>v.validate([BRIDGE,{...BRIDGE,points:box(.1,.1,.1,.1)}]),/same level id/);
  }
  assert.equal(Vision.validateConfig(room([s(.4,.3,.6,.3,{height:3,onLevel:"bridge"})])).walls[0].onLevel,"bridge");
  assert.throws(()=>Vision.validateConfig(room([s(.4,.3,.6,.3,{onLevel:true})])),/level id/);
  assert.throws(()=>Vision.validateConfig(room([s(.4,.3,.6,.3,{onLevel:"bridge",blocks:"left"})])),/one-way/);
});

test("a bridge over a path: walked under, walked onto from its ramp, a drop off its edge; the stack at a place",()=>{
  assert.deepEqual(Elevation.stackAt(AREAS,p(.5,.5)),[{ft:0},{ft:10,underFt:8,levelId:"bridge"}]);
  assert.deepEqual(Elevation.stackAt(AREAS,p(.2,.5)),[{ft:0}]);
  // along the path, under the bridge and out the other side: no climb, no drop
  let w=Elevation.walk({areas:AREAS,from:p(.1,.5),to:p(.9,.5)});
  assert.deepEqual([w.fromFt,w.toFt,w.steps.length,w.level],[0,0,0,undefined]);
  w=Elevation.walk({areas:AREAS,from:p(.1,.5),to:p(.5,.5)});
  assert.deepEqual([w.toFt,w.steps.length,w.level,w.levelId],[0,0,0,undefined],"under the bridge it stays on the path");
  // up the ramp and onto the bridge: walked, no climb
  w=Elevation.walk({areas:AREAS,from:p(.5,.02),to:p(.5,.5)});
  assert.deepEqual([w.toFt,w.climbFeet,w.drops.length,w.level,w.levelId],[10,0,0,10,"bridge"]);
  // along the bridge it stays up; off its side edge it drops 10 ft
  w=Elevation.walk({areas:AREAS,from:p(.5,.3),to:p(.5,.7),levelFt:10,levelId:"bridge"});
  assert.deepEqual([w.toFt,w.steps.length],[10,0]);
  w=Elevation.walk({areas:AREAS,from:p(.5,.5),to:p(.8,.5),levelFt:10,levelId:"bridge"});
  assert.deepEqual([w.toFt,w.drops],[0,[10]]);
  assert.equal(Elevation.fallDice(w.drops),1);
  // from the path under it, the bridge is reached only by a climb (here: the ramp's high end is a sheer face)
  w=Elevation.walk({areas:AREAS,from:p(.5,.5),to:p(.5,.15),levelFt:0});
  assert.ok(w.climbFeet>5,"climbed "+w.climbFeet);
  // the surface a token stands on: its level id, else the highest at or below its recorded height, else the top one
  assert.equal(Elevation.groundAt(AREAS,p(.5,.5)),10);
  assert.equal(Elevation.groundAt(AREAS,p(.5,.5),0),0);
  const raised=[RAMP,{...BRIDGE,elevation:15,underFt:12}];
  assert.equal(Elevation.groundAt(raised,p(.5,.5),10,"bridge"),15,"the level id keeps it on the bridge when the DM raises it");
  assert.equal(Elevation.groundAt(raised,p(.5,.5),10),0,"without the id it stands on what is at or below 10 ft");
  // a flyer: under the underside it flies under the bridge; at the floor's height it runs into it
  assert.equal(Elevation.highest({areas:[BRIDGE],from:p(.1,.5),to:p(.9,.5),flyFt:2,tallFt:5}),0);
  assert.equal(Elevation.highest({areas:[BRIDGE],from:p(.1,.5),to:p(.9,.5),flyFt:5,tallFt:5}),10);
});

// A balcony 10 ft up (underside 9 ft) over the left part of a hall (x .1 to .5); the hall is open to its right.
const BALCONY={points:box(.1,.1,.4,.8),...flat,label:"Gallery",elevation:10,underFt:9,levelId:"gallery"};
const eyeOn=(e,t)=>e.tokenEye(t);
const sees=(e,a,b)=>{const v={position:p(a.x,a.y),darkvisionFeet:0,eyeFt:eyeOn(e,a)};return e.classify(v,p(b.x,b.y),eyeOn(e,b))!=="unseen";};

test("a balcony over a hall: its floor hides what is on it from below and what is below from on it, except over its open edge",()=>{
  const e=VisionRuntime.prepare(room([]),GRID,[],[BALCONY]);
  assert.equal(e.heights,true);
  const under={x:.3,y:.5,level:0},deep={x:.2,y:.5},edge={x:.47,y:.5},hallFar={x:.9,y:.5},hallNear={x:.55,y:.5};
  assert.equal(e.tokenEye(under),5);assert.equal(e.tokenEye(deep),15);
  assert.equal(sees(e,under,deep),false,"under the balcony it does not see one standing on it");
  assert.equal(sees(e,deep,under),false,"and is not seen from it");
  assert.equal(sees(e,hallFar,edge),true,"from the open hall a creature at the balcony's edge is seen");
  assert.equal(sees(e,edge,hallFar),true);
  assert.equal(sees(e,hallNear,deep),false,"from close under the edge, one standing back on the balcony is hidden by the floor");
  assert.equal(sees(e,hallFar,deep),true,"from far across the hall the line clears the edge: its head is seen");
  assert.equal(sees(e,edge,hallNear),true,"from the edge it looks down into the hall");
  assert.equal(sees(e,deep,{x:.25,y:.5,level:0}),false,"from the balcony nothing under its floor is seen");
  assert.equal(sees(e,under,{x:.4,y:.5,level:0}),true,"under the balcony the hall below is open");
  // light: a lamp in the hall below does not light the balcony through its floor; a lamp on the balcony does
  const dark=(lights)=>VisionRuntime.prepare(room([],{ambient:"dark",lights}),GRID,[],[BALCONY]);
  const lit=(engine,t)=>engine.illuminationAt(p(t.x,t.y),engine.tokenEye(t));
  assert.equal(lit(dark([{position:p(.3,.5),brightFeet:20,dimFeet:30}]),deep),"dark");
  assert.equal(lit(dark([{position:p(.3,.5),brightFeet:20,dimFeet:30}]),under),"bright");
  assert.equal(lit(dark([{position:p(.3,.5),brightFeet:20,dimFeet:30,heightFt:13}]),deep),"bright","a lamp hung above the floor");
});

test("walls on a level: a railing on the balcony does not block the hall below; an unmarked wall blocks every level",()=>{
  const railing=s(.45,.1,.45,.9,{height:3,onLevel:"gallery"});
  const e=VisionRuntime.prepare(room([railing]),GRID,[],[BALCONY]);
  const band=VisionElevation.wallBands([BALCONY]);
  assert.deepEqual(band(railing),{top:13,bottom:10});
  assert.deepEqual(band(s(.45,.1,.45,.9,{height:3})),{top:3,bottom:undefined});
  assert.equal(sees(e,{x:.3,y:.5,level:0},{x:.48,y:.5,level:0}),true,"under the balcony the railing above is not in the way");
  // a Small creature (eye 3 ft above the floor, at 13 ft) behind the railing on the balcony does not see past its top (13 ft)
  assert.equal(sees(e,{x:.4,y:.5,size:.5},{x:.49,y:.5,size:.5}),false);
  assert.equal(sees(e,{x:.4,y:.5},{x:.49,y:.5}),true,"a Medium one sees over it");
  const full=VisionRuntime.prepare(room([s(.45,.1,.45,.9)]),GRID,[],[BALCONY]);
  assert.equal(sees(full,{x:.3,y:.5,level:0},{x:.48,y:.5,level:0}),false);
  assert.equal(sees(full,{x:.3,y:.5},{x:.48,y:.5}),false);
  // the shape shown to a viewer below leaves out the railing above it
  const v=e.visibility({position:p(.3,.5),darkvisionFeet:0,eyeFt:5});
  assert.ok(v.losPolygon.some(q=>q.x>.9),"the hall beyond the railing is in the shape");
});

test("cover: from the balcony onto a creature under its floor is total cover from the floor; level-aware areas of effect",()=>{
  const c=VisionElevation.coverBetween({config:room([]),areas:[BALCONY],grid:GRID,attacker:{x:.2,y:.5},target:{x:.3,y:.5,level:0}});
  assert.equal(c.level,"total");assert.deepEqual(c.from,["floors"]);assert.match(c.words,/a floor between levels/);
  const open=VisionElevation.coverBetween({config:room([]),areas:[BALCONY],grid:GRID,attacker:{x:.47,y:.5},target:{x:.8,y:.5}});
  assert.equal(open.level,"none");
  assert.equal(VisionElevation.tokenFt({x:.3,y:.5,level:0},Elevation.ground([BALCONY])),0);
  assert.equal(VisionElevation.tokenFt({x:.3,y:.5},Elevation.ground([BALCONY])),10);
});

test("rooms without level surfaces are worked out as before: no floors, no wall bottoms, walks and ground unchanged",()=>{
  const ledge={points:box(.05,.3,.2,.5),...flat,elevation:30},ramp={points:box(.3,.3,.1,.2),...flat,slope:{toward:"right",fromFt:0,toFt:30}};
  const config=room([s(.5,0,.5,1,{height:5}),s(.1,.1,.9,.1)],{lights:[{position:p(.7,.5),brightFeet:10,dimFeet:20,heightFt:3}]});
  const g=VisionElevation.geometry(config,[ledge,ramp]);
  assert.deepEqual(Object.keys(g.elevation).sort(),["eyeAt","lightFt","tops"]);
  assert.deepEqual(g.elevation.tops.slice(0,2),[5,Infinity]);
  const w=Elevation.walk({areas:[ledge,ramp],from:p(.5,.4),to:p(.1,.4)});
  assert.equal(Object.hasOwn(w,"level"),false);
  assert.deepEqual(w.drops,[]);assert.ok(w.climbFeet>0);
  const out=[];
  const e=VisionRuntime.prepare(config,GRID,[],[ledge,ramp]);
  for(let i=1;i<6;i++)for(let k=1;k<6;k++){
    const t={x:i/6,y:k/6},viewer={position:p(t.x,t.y),darkvisionFeet:0,eyeFt:e.tokenEye(t)},v=e.visibility(viewer);
    out.push(JSON.stringify({...v,classify:undefined}));
    for(let x=1;x<7;x++)for(let y=1;y<7;y++){const q={x:x/7,y:y/7};out.push(v.classify(p(q.x,q.y),e.tokenEye(q)));}
  }
  // the same bytes as the Phase 16D engine gave for this room
  assert.equal(crypto.createHash("sha256").update(out.join("\n")).digest("hex"),"4cce678f2c93a683c89cb22ce2e70d934bb9e5a78c284a16cf75ac26f8a23fb1");
});

test("the Map Builder marks an area as a level surface with its underside and a wall as standing on it, in one undo step each",()=>{
  let doc=Core.create(envelope(HALL,{walls:[s(.45,.1,.45,.9,{height:3})]},{terrain:[{points:box(.1,.1,.4,.8),...flat,elevation:10}]}));
  doc=Core.setAreaLevel(doc,0,9);
  assert.deepEqual([doc.current.terrain[0].underFt,doc.current.terrain[0].levelId],[9,"level-1"]);
  assert.throws(()=>Core.setAreaLevel(doc,0,10),/underside/);
  doc=Core.setWallLevel(doc,0,"level-1");
  assert.equal(doc.current.vision.walls[0].onLevel,"level-1");
  assert.throws(()=>Core.setWallLevel(doc,0,"level-9"),/No level surface/);
  doc=Core.undo(doc);assert.equal(Object.hasOwn(doc.current.vision.walls[0],"onLevel"),false);
  doc=Core.redo(doc);
  // taking the underside off takes the wall back to the ground below; a ramp is never a level surface
  const solid=Core.setAreaLevel(doc,0,null);
  assert.equal(Object.hasOwn(solid.current.terrain[0],"levelId"),false);
  assert.equal(Object.hasOwn(solid.current.vision.walls[0],"onLevel"),false);
  const ramp=Core.setAreaHeight(doc,0,{slope:{toward:"right",fromFt:0,toFt:10}});
  assert.equal(Object.hasOwn(ramp.current.terrain[0],"underFt"),false);
});

test("performance: a room of 200 low walls, 20 level surfaces and walls on them stays within the old time budget",()=>{
  const areas=[],walls=[];
  for(let i=0;i<20;i++){const x=.02+(i%5)*.19,y=.02+Math.floor(i/5)*.24;areas.push({points:box(x,y,.15,.2),...flat,elevation:10+i,underFt:8+i,levelId:"l"+i});}
  for(let i=0;i<200;i++){const x=.03+(i%20)*.047,y=.03+Math.floor(i/20)*.095;walls.push(s(x,y,x+.03,y+(i%3)*.01,{height:1+(i*7)%20,...(i%4===0?{onLevel:"l"+(i%20)}:{})}));}
  const lights=[{position:p(.5,.5),brightFeet:20,dimFeet:40},{position:p(.2,.2),brightFeet:20,dimFeet:40}];
  const t0=performance.now();
  const e=VisionRuntime.prepare(room(walls,{ambient:"dark",lights}),GRID,[],areas);
  const times=[];
  for(const level of [0,undefined])for(const at of [p(.11,.11),p(.51,.47),p(.88,.83)]){
    const t=performance.now(),tok={x:at.x,y:at.y,level};
    const v=e.visibility({position:at,darkvisionFeet:60,eyeFt:e.tokenEye(tok)});
    assert.ok(v.polygon.length>=3);
    for(let i=0;i<60;i++){const q={x:(i%8)/8+.06,y:Math.floor(i/8)/8+.07};v.classify(p(q.x,q.y),e.tokenEye(q));}
    times.push(performance.now()-t);
  }
  const total=performance.now()-t0,worst=Math.max(...times);
  test.diagnostic?.("200 walls, 20 levels: total "+total.toFixed(0)+" ms, worst viewer "+worst.toFixed(0)+" ms");
  assert.ok(worst<1500,"one viewer took "+worst+" ms");
  assert.ok(total<10000,"the room took "+total+" ms");
});

// ---------- on a server of its own ----------
// Under the bridge a 4 ft partition across the path; on the bridge a 3 ft railing across it.
const PARTITION={...s(.45,.6,.55,.6),height:4},RAILING={...s(.4,.7,.6,.7),height:3,onLevel:"bridge"};
const bridgeRoom=()=>envelope(HALL,{walls:[PARTITION,RAILING]},{terrain:AREAS});
const player=async(f,name,a)=>f.action(a,name,"player");

test("in play: walking under the bridge, up its ramp and onto it, off its edge; walls by level; the DM picks a level; players get no area data",async t=>{
  const f=await fixture(t,{configuration:bridgeRoom(),enabled:true});
  const tok=n=>f.token(n);
  // Hero A walks the path under the bridge: on the path, its level recorded
  await f.move("Hero A",.5,.5);await f.sync(f.watcher);
  assert.equal(tok("Hero A").ground,undefined);assert.equal(tok("Hero A").level,0);assert.deepEqual(tok("Hero A").levels,[0,10]);
  // Hero B up the ramp and onto the bridge, then along it
  await f.move("Hero B",.9,.02);await f.move("Hero B",.5,.02);await f.move("Hero B",.5,.3);await f.sync(f.watcher);
  assert.equal(tok("Hero B").ground,10);assert.equal(tok("Hero B").levelId,"bridge");
  await f.move("Hero B",.5,.5);await f.sync(f.watcher);
  assert.equal(tok("Hero B").ground,10,"on the bridge right over Hero A");
  // walls by level, as players move: the partition stops the hero on the path, not the one on the bridge; the railing the other way round
  let [status,text]=await player(f,"Player One",{type:"move",id:tok("Hero A").id,x:.5,y:.65});
  assert.match(status+" "+text,/A wall is in the way/);
  [status,text]=await player(f,"Player Two",{type:"move",id:tok("Hero B").id,x:.5,y:.65});
  assert.doesNotMatch(text,/A wall is in the way/);await f.sync(f.watcher);
  assert.equal(tok("Hero B").ground,10);
  [status,text]=await player(f,"Player Two",{type:"move",id:tok("Hero B").id,x:.5,y:.75});
  assert.match(text,/A wall is in the way/,"the railing on the bridge");
  await f.move("Hero A",.3,.75);await f.sync(f.watcher);
  [status,text]=await player(f,"Player One",{type:"move",id:tok("Hero A").id,x:.5,y:.75});
  assert.doesNotMatch(text,/A wall is in the way/,"under the bridge the railing above is not in the way");
  await f.move("Hero A",.5,.5);await f.move("Hero B",.5,.5);await f.sync(f.watcher);
  // ruler and reach use each token's own level: 10 ft apart in height
  assert.deepEqual([tok("Hero A").ground,tok("Hero B").ground],[undefined,10]);
  // an area of effect at Hero A's height: a 5 ft sphere does not reach the bridge, a 15 ft one does
  const area=async size=>(await (await fetch(f.base+"/api/area?shape=sphere&size="+size+"&origin="+encodeURIComponent(tok("Hero A").id),{headers:DM})).json()).tokens.map(k=>k.name);
  assert.deepEqual(await area(5),["Hero A"]);
  assert.ok((await area(15)).includes("Hero B"));
  // cover: the floor between them
  let r=await fetch(f.base+"/api/cover?attacker="+encodeURIComponent(tok("Hero B").id)+"&target="+encodeURIComponent(tok("Hero A").id),{headers:DM});
  assert.equal((await r.json()).cover.level,"total");
  // players: Player One sees no one on the bridge above (its floor), and is sent no area data nor another token's level
  const {one,two}=await f.players();
  assert.equal(one.state().tokens.some(k=>k.name==="Hero B"),true,"a hero's ally is always shown");
  for(const screen of [one,two]){
    assert.doesNotMatch(screen.raw,/"levels"|"underFt"|Rope bridge|Bridge ramp|"elevation"/);
    const other=screen.state().tokens.find(k=>k.name===(screen===one?"Hero B":"Hero A"));
    assert.equal(other&&Object.hasOwn(other,"level"),false,"never another token's level");
  }
  assert.equal(one.state().tokens.find(k=>k.name==="Hero A").level,0,"its own level");
  // the DM puts Hero A on the bridge; a player cannot
  [status]=await player(f,"Player One",{type:"tokenLevel",id:tok("Hero A").id,feet:10});
  assert.equal(status,403);
  [status,text]=await f.action({type:"tokenLevel",id:tok("Hero A").id,feet:7});
  assert.equal(status,400);assert.match(text,/0 ft, 10 ft/);
  await f.dm({type:"tokenLevel",id:tok("Hero A").id,feet:10});await f.sync(f.watcher);
  assert.equal(tok("Hero A").ground,10);
  // walking off the bridge's edge is a drop: a fall request for the DM
  await f.move("Hero A",.8,.5);await f.sync(f.watcher);
  assert.equal(tok("Hero A").ground,undefined);assert.equal(Object.hasOwn(tok("Hero A"),"level"),false);
  const fall=f.watcher.messages.filter(m=>m.type==="chat"&&m.entry.fall).at(-1);
  assert.ok(fall&&fall.entry.secret&&fall.entry.fall.feet===10,"a fall request for 10 ft");
  // the level is kept with the game
  const saved=await f.saved();
  assert.equal(saved.tokens.find(k=>k.name==="Hero B").levelId,"bridge");
});

test("in play: under the bridge a hero does not see the ghoul on it; out on the path it sees the ghoul at the open edge",async t=>{
  const f=await fixture(t,{configuration:bridgeRoom(),enabled:true});
  await f.dm({type:"add",name:"Ghoul",kind:"monster",map:HALL,x:.5,y:.3,hpMax:22,url:""});
  await f.sync(f.watcher);
  if(f.token("Ghoul").hidden)await f.dm({type:"update",id:f.token("Ghoul").id,hidden:false});
  assert.equal(f.token("Ghoul").ground,10,"put down on the bridge: the top level");
  await f.move("Hero B",.95,.95);
  await f.move("Hero A",.5,.5);
  const {one}=await f.players();
  const seen=()=>one.state().tokens.some(k=>k.name==="Ghoul");
  await f.sync(one,f.watcher);
  assert.equal(seen(),false,"under the bridge's floor");
  await f.move("Hero A",.25,.5);await f.sync(one,f.watcher);
  assert.equal(seen(),true,"from the path, over the bridge's open edge");
});
