"use strict";
// Phase 16D: vision, light and cover with height. The engine (engine/vision.js with engine/vision-elevation.js) and a server
// of its own: wall heights are checked, rooms without heights are worked out exactly as before, a creature sees over a low
// wall from a ledge and is hidden behind it on the floor, a ledge hides what is on it and beyond it from below, cover is
// advice for the DM alone, players are sent no height, and a room of many low walls stays fast.
const test=require("node:test"),assert=require("node:assert/strict");
const crypto=require("node:crypto");
const Vision=require("../engine/vision");
const VisionRuntime=require("../engine/vision-runtime");
const VisionElevation=require("../engine/vision-elevation");
const Core=require("../client/map-editor-core");
const {DM,HALL,envelope,fixture}=require("./darkness-kit");
const {fetchTimed:fetch}=require("./server-test-kit");

const p=(x,y)=>({x,y}),s=(ax,ay,bx,by,x={})=>({a:p(ax,ay),b:p(bx,by),...x});
const box=(x,y,w,h)=>[p(x,y),p(x+w,y),p(x+w,y+h),p(x,y+h)];
const flat={difficultTerrain:false,obscured:false,hazard:false};
const GRID={squaresAcross:20,width:1000,height:1000}; // a square is .05 of the picture and 5 ft
const room=(walls,extra={})=>({ambient:"bright",walls,doors:[],windows:[],lights:[],...extra});
function inside(poly,q){
  let hit=false;
  for(let i=0,j=poly.length-1;i<poly.length;j=i++){const a=poly[i],b=poly[j];if((a.y>q.y)!==(b.y>q.y)&&q.x<(b.x-a.x)*(q.y-a.y)/(b.y-a.y)+a.x)hit=!hit;}
  return hit;
}

test("a wall height is whole feet from 1 to 500, never on a one-way wall; a light height whole feet from 0 to 500",()=>{
  assert.deepEqual(Vision.validateConfig(room([s(.5,.2,.5,.8,{height:5})])).walls[0],{a:p(.5,.2),b:p(.5,.8),height:5});
  assert.deepEqual(Vision.validateConfig(room([s(.5,.2,.5,.8,{height:500,blocksSight:false})])).walls[0].height,500);
  for(const height of [0,501,2.5,"5",null,-5])assert.throws(()=>Vision.validateConfig(room([s(.5,.2,.5,.8,{height})])),/height/,String(height));
  assert.throws(()=>Vision.validateConfig(room([s(.5,.2,.5,.8,{height:5,blocks:"left"})])),/one-way wall is always full height/);
  const lit=Vision.validateConfig(room([],{lights:[{position:p(.5,.5),brightFeet:10,dimFeet:20,heightFt:8}]}));
  assert.equal(lit.lights[0].heightFt,8);
  for(const heightFt of [-1,501,1.5,"8"])assert.throws(()=>Vision.validateConfig(room([],{lights:[{position:p(.5,.5),brightFeet:10,dimFeet:20,heightFt}]})),/heightFt/);
  // a room without heights is stored and read exactly as before: no height key appears
  assert.ok(!("height" in Vision.validateConfig(room([s(.5,.2,.5,.8)])).walls[0]));
});

test("the Map Builder sets and clears a wall's height in one undo step, and refuses a bad one",()=>{
  let doc=Core.create({version:1,map:HALL,vision:room([s(.5,.2,.5,.8)]),doorIds:[],lightIds:[]});
  doc=Core.setWallHeight(doc,0,5);
  assert.equal(Core.toEnvelope(doc).vision.walls[0].height,5);
  assert.equal(Core.setWallHeight(doc,0,5),doc,"the same height changes nothing");
  assert.throws(()=>Core.setWallHeight(doc,0,0),/1 to 500/);
  assert.throws(()=>Core.setWallHeight(doc,0,2.5),/1 to 500/);
  doc=Core.setWallHeight(doc,0,null);
  assert.ok(!("height" in Core.toEnvelope(doc).vision.walls[0]));
  doc=Core.undo(doc);assert.equal(Core.toEnvelope(doc).vision.walls[0].height,5);
  // a one-way wall cannot be given a height, and a wall with a height cannot be made one-way
  let oneWay=Core.setOneWay(Core.create({version:1,map:HALL,vision:room([s(.5,.2,.5,.8)]),doorIds:[],lightIds:[]}),0,true);
  assert.throws(()=>Core.setWallHeight(oneWay,0,5),/full height/);
  assert.throws(()=>Core.setOneWay(doc,0,true),/full height/);
});

// The same rooms, viewers and targets were worked out with the engine before Phase 16D; the hash of every answer is kept here.
// Walls, doors, windows, one-way walls, see-through and walk-through walls, lights, darkvision, an obscured area, both grids.
test("rooms without heights are worked out exactly as before (the same bytes for every outline and answer)",()=>{
  const rooms=[
    {config:{ambient:"bright",walls:[s(.5,0,.5,.4),s(.5,.6,.5,1),s(.1,.2,.3,.25)],doors:[s(.5,.4,.5,.6,{state:"closed"})],windows:[s(.2,.7,.4,.7)],lights:[]},grid:{squaresAcross:20,width:1000,height:1000}},
    {config:{ambient:"dark",walls:[s(.3,.1,.3,.9),s(.3,.9,.8,.9),s(.6,.2,.9,.5,{blocksMovement:false}),s(.7,.6,.75,.8,{blocksSight:false})],doors:[s(.3,.1,.5,.1,{state:"open"})],windows:[],lights:[{position:p(.5,.5),brightFeet:20,dimFeet:40},{position:p(.15,.8),brightFeet:5,dimFeet:10}]},grid:{width:1400,height:1000,squareSizePx:47,offsetXPx:3,offsetYPx:5}},
    {config:{ambient:"dim",walls:[s(.4,.2,.4,.8,{blocks:"left"}),s(.6,.2,.6,.8),s(.4,.2,.6,.2)],doors:[],windows:[],lights:[{position:p(.7,.5),brightFeet:10,dimFeet:30}]},grid:{squaresAcross:30,width:1200,height:900}},
    {config:{ambient:"bright",walls:[s(.2,.2,.8,.2),s(.8,.2,.8,.8)],doors:[],windows:[],lights:[]},grid:{squaresAcross:20,width:1000,height:1000},terrain:[{points:box(.4,.4,.2,.2),...flat,obscured:true}]}
  ];
  const out=[];
  for(const r of rooms){
    const e=VisionRuntime.prepare(r.config,r.grid,r.terrain||[]);
    assert.equal(e.heights,false);
    for(let i=1;i<6;i++)for(let k=1;k<6;k++){
      const viewer={position:p(i/6,k/6),darkvisionFeet:(i+k)%2?60:0};
      out.push(JSON.stringify({...e.visibility(viewer),classify:undefined}));
      for(let x=1;x<7;x++)for(let y=1;y<7;y++){const t=p(x/7,y/7);out.push(e.classify(viewer,t)+e.lineOfSight(viewer.position,t));}
    }
  }
  assert.equal(crypto.createHash("sha256").update(out.join("\n")).digest("hex"),"a70f8a54c4a80d966776aec8dbc8e65b6d13cca2f953111eda10055f7d42b0ee");
});

test("a low wall: a Medium creature on the floor cannot see past a 5 ft wall, sees past a 4 ft one and sees a flyer above it",()=>{
  const at=height=>Vision.createVision(room([s(.5,.2,.5,.8,{height})]),GRID);
  const viewer={position:p(.4,.5),darkvisionFeet:0},target=p(.6,.5);
  assert.equal(at(5).classify(viewer,target),"unseen");
  assert.equal(at(5).lineOfSight(p(.4,.5),target),false);
  assert.equal(at(4).classify(viewer,target),"bright");
  assert.equal(at(5).classify(viewer,target,25),"bright","a target flying at 25 ft is seen over the wall");
  assert.equal(at(5).classify({...viewer,eyeFt:25},target),"bright","and a flying viewer sees over it");
  // symmetric: the target cannot see the viewer either
  assert.equal(at(5).lineOfSight(target,p(.4,.5)),false);
  // the outline drawn for the floor viewer stops at the wall; for a viewer above it, it does not
  const low=at(5).visibility(viewer).polygon,high=at(5).visibility({...viewer,eyeFt:25}).polygon;
  assert.ok(!inside(low,p(.7,.5)));assert.ok(inside(high,p(.7,.5)));
  // a full-height wall blocks whatever the heights
  const full=Vision.createVision(room([s(.5,.2,.5,.8)]),GRID);
  assert.equal(full.classify({...viewer,eyeFt:400},target,400),"unseen");
});

// A 30 ft ledge at x .7 to .9; a 5 ft wall on the floor at x .5.
const LEDGE={points:box(.7,.2,.2,.6),...flat,elevation:30};
const ledgeRoom=(extra={})=>VisionRuntime.prepare(room([s(.5,.1,.5,.9,{height:5})],extra),GRID,[],[LEDGE]);
test("a ledge: from its edge a creature sees over the low wall; from the floor nobody sees onto it or past it",()=>{
  const e=ledgeRoom(),floor=p(.3,.5);
  assert.equal(e.heights,true);
  assert.equal(e.tokenEye({x:.8,y:.5,size:1}),35);assert.equal(e.tokenEye({x:.3,y:.5,size:1}),5);
  assert.equal(e.tokenEye({x:.3,y:.5,size:2,fly:40}),50);
  const onEdge={position:p(.72,.5),darkvisionFeet:0,eyeFt:35};
  assert.equal(e.classify(onEdge,floor,5),"bright","from the ledge's edge, over the low wall");
  assert.equal(e.classify({position:p(.45,.5),darkvisionFeet:0,eyeFt:5},floor,5),"bright");
  assert.equal(e.classify({position:p(.55,.5),darkvisionFeet:0,eyeFt:5},floor,5),"unseen","the low wall hides it on the floor");
  // from the floor: a creature far back on the ledge is hidden by its edge; one at the edge shows its head over it
  const below={position:p(.3,.5),darkvisionFeet:0,eyeFt:5};
  assert.equal(e.classify(below,p(.85,.5),35),"unseen");
  assert.equal(e.classify(below,p(.72,.5),35),"bright");
  // the floor beyond the ledge is hidden from the floor in front of it, and the outline shows no part of the ledge's top
  assert.equal(e.classify({position:p(.6,.5),darkvisionFeet:0,eyeFt:5},p(.95,.5),5),"unseen");
  const shape=e.visibility({position:p(.6,.5),darkvisionFeet:0,eyeFt:5}).polygon;
  assert.ok(!inside(shape,p(.8,.5))&&!inside(shape,p(.95,.5)));assert.ok(inside(shape,p(.65,.5)));
  // the outline seen from the ledge reaches the floor over the low wall
  const seen=e.visibility({position:p(.8,.5),darkvisionFeet:0,eyeFt:35}).polygon;
  assert.ok(inside(seen,p(.3,.5)));
  // with no eye height given, a viewer stands on the ground under it with a Medium creature's eyes
  assert.equal(e.classify({position:p(.72,.5),darkvisionFeet:0},floor),"bright");
  assert.equal(e.classify({position:p(.55,.5),darkvisionFeet:0},floor),"unseen");
});

test("light with height: a room light shines from the ground, a carried light from its carrier's eyes",()=>{
  // a dark room; a light on the floor at x .4 behind a 3 ft wall at x .5; a creature at x .6
  const dark=lights=>VisionRuntime.prepare(room([s(.5,.1,.5,.9,{height:3})],{ambient:"dark",lights}),GRID,[],[]);
  const viewer={position:p(.6,.4),darkvisionFeet:0,eyeFt:5};
  assert.equal(dark([{position:p(.4,.5),brightFeet:30,dimFeet:60}]).illuminationAt(p(.6,.5),5),"dark","a light on the floor: the low wall's shadow");
  assert.equal(dark([{position:p(.4,.5),brightFeet:30,dimFeet:60,heightFt:5}]).illuminationAt(p(.6,.5),5),"bright","held at eye height it shines over");
  assert.equal(dark([{position:p(.4,.5),brightFeet:30,dimFeet:60,heightFt:5}]).classify(viewer,p(.6,.5),5),"bright");
  // a light on the ledge shines from the ledge: it lights the low ground in front of the edge only beyond its own height
  const up=VisionRuntime.prepare(room([],{ambient:"dark",lights:[{position:p(.8,.5),brightFeet:60,dimFeet:120}]}),GRID,[],[LEDGE]);
  assert.equal(up.illuminationAt(p(.85,.4),35),"bright");
  assert.equal(up.illuminationAt(p(.6,.5),0),"dark","the ledge's own floor hides the ground at its foot");
});

test("cover: none in the open, half behind a 3 ft wall, three-quarters at a wall's end, total behind a full wall, edges of higher ground count",()=>{
  const cover=(walls,attacker,target,areas=[],doors=[])=>VisionElevation.coverBetween({config:room(walls,{doors}),areas,grid:GRID,attacker,target});
  const ghoul={x:.8,y:.5,size:1},hero={x:.53,y:.5,size:1};
  assert.equal(cover([],ghoul,hero).level,"none");
  const half=cover([s(.5,.1,.5,.9,{height:3})],{x:.2,y:.5,size:1},hero);
  assert.deepEqual([half.level,half.acBonus,half.from],["half",2,["walls"]]);
  assert.equal(half.words,"half cover, +2 AC and Dexterity saves, from walls");
  const total=cover([s(.5,.1,.5,.9)],{x:.2,y:.5,size:1},hero);
  assert.deepEqual([total.level,total.acBonus,total.blocked],["total",null,12]);
  // a full wall that ends half way across the target's square
  const most=cover([s(.5,.1,.5,.505)],{x:.2,y:.6,size:1},{x:.53,y:.49,size:1});
  assert.ok(["half","three-quarters"].includes(most.level),most.level);
  // a flyer high above a low wall has no cover from it
  assert.equal(cover([s(.5,.1,.5,.9,{height:3})],{x:.2,y:.5,size:1},{...hero,fly:40}).level,"none");
  // a closed door counts
  assert.equal(cover([],{x:.2,y:.5,size:1},hero,[],[s(.5,.3,.5,.7,{state:"closed"})]).from[0],"doors");
  // a creature on the floor at the foot of a 30 ft ledge has total cover from one back on the ledge
  const edge=cover([],{x:.85,y:.5,size:1},{x:.6,y:.5,size:1},[LEDGE]);
  assert.deepEqual([edge.level,edge.from],["total",["edges"]]);
});

test("performance: a room of 300 low walls of many heights and 10 ledges stays within the old time budget",()=>{
  const walls=[];
  for(let i=0;i<300;i++){
    const x=.03+(i%20)*.047,y=.03+Math.floor(i/20)*.063;
    walls.push(s(x,y,x+.03,y+(i%3)*.01,{height:1+(i*7)%40}));
  }
  const areas=[];for(let i=0;i<10;i++)areas.push({points:box(.02+i*.095,.94,.05,.04),...flat,elevation:5+i*5});
  const lights=[{position:p(.5,.5),brightFeet:20,dimFeet:40},{position:p(.2,.2),brightFeet:20,dimFeet:40}];
  const t0=performance.now();
  const e=VisionRuntime.prepare(room(walls,{ambient:"dark",lights}),GRID,[],areas);
  const times=[];
  for(const eye of [5,15,25,35,45])for(const at of [p(.11,.11),p(.51,.47),p(.88,.83)]){
    const t=performance.now();
    const v=e.visibility({position:at,darkvisionFeet:60,eyeFt:eye});
    assert.ok(v.polygon.length>=3);
    for(let i=0;i<40;i++)e.classify({position:at,darkvisionFeet:60,eyeFt:eye},p((i%8)/8+.06,Math.floor(i/8)/5+.07),5);
    times.push(performance.now()-t);
  }
  const total=performance.now()-t0,worst=Math.max(...times);
  test.diagnostic?.("300 low walls, 10 ledges: total "+total.toFixed(0)+" ms, worst viewer "+worst.toFixed(0)+" ms");
  assert.ok(worst<1500,"one viewer took "+worst+" ms");
  assert.ok(total<10000,"the room took "+total+" ms");
});

// ---------- on a server of its own ----------
const WALL={...s(.5,0,.5,1),height:5};
const ROOM_LEDGE={points:box(.05,.3,.2,.5),...flat,label:"High gallery",elevation:30}; // x .05 to .25
const withHeights=(walls=[WALL])=>envelope(HALL,{walls},{terrain:[ROOM_LEDGE]});

test("saving checks wall heights; a bad one leaves the stored room as it was",async t=>{
  const f=await fixture(t,{configuration:withHeights(),enabled:false});
  const save=async walls=>{
    const r=await fetch(f.base+"/api/map-configuration",{method:"POST",headers:{...DM,"Content-Type":"application/json"},body:JSON.stringify({type:"save",url:HALL,configuration:withHeights(walls)})});
    return [r.status,await r.text()];
  };
  for(const height of [0,501,2.5,"5"]){const [status,text]=await save([{...WALL,height}]);assert.equal(status,400,height+" "+text);}
  assert.equal((await save([{...WALL,height:5,blocks:"left"}]))[0],400);
  const [status]=await save([{...WALL,height:12}]);assert.equal(status,200);
});

test("in play: behind the low wall a hero does not see the ghoul, from the ledge's edge it does; players get no heights and no cover",async t=>{
  const f=await fixture(t,{configuration:withHeights(),enabled:true});
  await f.dm({type:"add",name:"Ghoul",kind:"monster",map:HALL,x:.8,y:.5,hpMax:22,url:""});
  await f.sync(f.watcher);
  if(f.token("Ghoul").hidden)await f.dm({type:"update",id:f.token("Ghoul").id,hidden:false});
  await f.move("Hero B",.9,.9);
  const {one,two}=await f.players();
  const seen=screen=>screen.state().tokens.some(k=>k.name==="Ghoul");
  await f.move("Hero A",.3,.5);await f.sync(one,f.watcher);
  assert.equal(seen(one),false,"on the floor behind the 5 ft wall");
  await f.move("Hero A",.24,.5);await f.sync(one,f.watcher);
  assert.equal(seen(one),true,"on the ledge's edge, 30 ft up");
  assert.ok(one.state().sight&&one.state().sight.see.length,"the player is sent the shape it sees");
  // cover: the DM asks; a player is refused
  const ask=async(headers)=>fetch(f.base+"/api/cover?attacker="+encodeURIComponent(f.token("Ghoul").id)+"&target="+encodeURIComponent(f.token("Hero A").id),{headers});
  let r=await ask(DM);assert.equal(r.status,200);
  const body=await r.json();assert.ok(body.cover&&typeof body.cover.level==="string");
  r=await ask({"X-Role":"player","X-Name":"Player One"});assert.equal(r.status,403);
  for(const screen of [one,two])assert.doesNotMatch(screen.raw,/"height":(5|12)[,}]|"heightFt"|"elevation"|"top"|"eyeFt"|"cover"|High gallery|Cover \(advice\)/);
});

test("a monster's attack tells the DM the hero's cover as advice, and never changes the AC",async t=>{
  const f=await fixture(t,{configuration:envelope(HALL,{walls:[{...s(.5,.1,.5,.9),height:3}]}),enabled:true});
  await f.dm({type:"add",name:"Ghoul",kind:"monster",map:HALL,x:.2,y:.5,hpMax:22,url:""});
  await f.move("Hero B",.53,.5);
  await f.sync(f.watcher);
  const {two}=await f.players();
  await f.dm({type:"monsterCombatRoll",map:HALL,tokenId:f.token("Ghoul").id,sheetId:"hero-00b",ac:14});
  await f.sync(f.watcher,two);
  const roll=f.watcher.state().monsterCombatRolls.at(-1);
  assert.equal(roll.ac,14,"advice only: the AC is the one given");
  const line=f.watcher.messages.filter(m=>m.type==="chat"&&m.entry.roll&&/Ghoul vs Hero B/.test(m.entry.label)).at(-1).entry;
  assert.equal(line.secret,true);
  assert.match(line.why,/Cover \(advice\): half cover, \+2 AC and Dexterity saves, from walls/);
  assert.doesNotMatch(two.raw,/Cover \(advice\)/);
});
