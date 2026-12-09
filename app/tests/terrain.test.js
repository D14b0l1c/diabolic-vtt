"use strict";
const test=require("node:test"),assert=require("node:assert/strict");
const fs=require("node:fs"),path=require("node:path");
const T=require("../engine/terrain"),C=require("../engine/map-configuration"),B=require("../engine/map-setup-bundle");
const TerrainCost=require("../engine/terrain-cost");
const Movement=require("../engine/movement"),MapGrid=require("../engine/map-grid");
const p=(x,y)=>({x,y}),grid={width:1000,height:1000,squaresAcross:10};
const box=(x=.4,y=.4,w=.2,h=.2)=>[p(x,y),p(x+w,y),p(x+w,y+h),p(x,y+h)];
const area=(points=box(),extra={})=>({points,difficultTerrain:true,obscured:false,hazard:false,...extra});
const move=(areas,from,to,size=1,g=grid)=>T.movement({areas,from,to,size,grid:g});
const map="/map-uploads/room.png";
const config=()=>({version:1,map,vision:{ambient:"bright",walls:[],doors:[],windows:[],lights:[]},doorIds:[],lightIds:[]});
const source=fs.readFileSync(path.join(__dirname,"../server.js"),"utf8");
function between(start,end){
  const a=source.indexOf(start),b=source.indexOf(end,a+start.length);
  assert.ok(a>=0&&b>a,start);return source.slice(a,b);
}
test("terrain validation preserves independent properties and optional labels",()=>{
  const a=area(box(),{label:"Lava",difficultTerrain:false,obscured:true,hazard:true});
  assert.deepEqual(T.validate([a]),[a]);
  assert.notEqual(T.validate([a])[0].points,a.points);
  assert.deepEqual(T.validate([]),[]);
  assert.deepEqual(T.validate([area(box(),{label:"  "})]),[area()]);
  assert.equal(T.validate(Array(64).fill(a)).length,64);
});
test("terrain rejects invalid polygons, flags, labels, unknown fields and caps",()=>{
  const a=area();
  const invalid=[null,[null],new Array(1),Array(65).fill(a),
    [area([p(0,0),p(1,1)])],
    [area(Array.from({length:33},(_,i)=>p(i/33,.2)))],
    [area([p(0,0),p(1,1),p(0,1),p(1,0)])],
    [area([p(0,0),p(.5,0),p(1,0)])],
    [area([p(0,0),p(1,0),p(0,0),p(0,1)])],
    [area([p(0,0),p(1,0),p(.5,0),p(0,1)])],
    [area([p(-.1,0),p(1,0),p(0,1)])],
    [area([p(0,0),p(NaN,0),p(0,1)])],
    [{...a,difficultTerrain:false}], [{...a,hazard:"true"}],
    [{...a,label:"a".repeat(61)}],[{...a,label:"two\nlines"}],[{...a,extra:true}]];
  for(const v of invalid)assert.throws(()=>T.validate(v));
});
test("concave polygons contain their edges and corners but not their notch",()=>{
  const l=area([p(.2,.2),p(.8,.2),p(.8,.4),p(.4,.4),p(.4,.8),p(.2,.8)]);
  for(const q of [p(.3,.7),p(.7,.3),p(.4,.4),p(.2,.5),p(.2,.2)])assert.deepEqual(T.areasAt([l],q),[0]);
  assert.deepEqual(T.areasAt([l],p(.7,.7)),[]);
  assert.deepEqual(T.areasAt([l,area()],p(.4,.4)),[0,1]);
  assert.deepEqual(move([l],p(.6,.65),p(.8,.65)),[]);
});
test("straight sweep reports entry, departure, crossing and remaining inside",()=>{
  const a=[area()],hit=(starts,ends,enters,leaves,crosses)=>[{index:0,starts,ends,enters,leaves,crosses}];
  assert.deepEqual(move(a,p(.1,.5),p(.5,.5)),hit(false,true,true,false,false));
  assert.deepEqual(move(a,p(.5,.5),p(.9,.5)),hit(true,false,false,true,false));
  assert.deepEqual(move(a,p(.1,.5),p(.9,.5)),hit(false,false,false,false,true));
  assert.deepEqual(move(a,p(.45,.5),p(.55,.5)),hit(true,true,false,false,false));
  assert.deepEqual(move(a,p(.1,.1),p(.9,.1)),[]);
});
test("footprint detects edge and corner touches, corner clipping and true diagonal sweep",()=>{
  const a=[area()];
  assert.equal(move(a,p(.1,.35),p(.9,.35))[0].crosses,true);
  assert.equal(move(a,p(.1,.35),p(.35,.35))[0].enters,true);
  assert.equal(move(a,p(.1,.34),p(.9,.34)).length,0);
  assert.equal(move(a,p(.1,.34),p(.9,.34),2)[0].crosses,true);
  // A diagonal whose axis-aligned bounding box covers the area but whose sweep misses.
  assert.deepEqual(move([area(box(.1,.75,.1,.1))],p(.1,.1),p(.9,.9)),[]);
  assert.equal(move(a,p(.1,.35),p(.9,.35),.5).length,0);
  const rectangular={width:1000,height:500,squaresAcross:10};
  assert.equal(move(a,p(.1,.3),p(.9,.3),1,rectangular)[0].crosses,true);
});
test("advice combines properties into one sentence and ignores obscured alone or departures",()=>{
  const from=p(.1,.5),to=p(.9,.5);
  const msg=areas=>T.message({areas,grid,from,to});
  assert.equal(msg([area()]),"This ground is difficult terrain.");
  assert.equal(msg([area(box(),{difficultTerrain:false,hazard:true,label:"lava"})]),"You have encountered a hazard: lava.");
  assert.equal(msg([area(box(),{hazard:true,label:"lava"}),area()]),"You have encountered a hazard: lava; this ground is difficult terrain.");
  assert.equal(msg([area(box(),{difficultTerrain:false,obscured:true})]),null);
  assert.equal(T.message({areas:[area()],grid,from:p(.5,.5),to}),null);
});
function setup({terrain=[area()],walls=[],role="player",kind="player",who="Mover",start=p(.15,.5),size=1,calibration=null,dimensions={width:1000,height:1000},warnings=[],noGrid=false}={}){
  const token={id:"token",map,kind,size,...start},state={tokens:[token],grid:{[map]:10}},broadcasts=[];
  const saved={...config(),vision:{...config().vision,walls},terrain};
  const within=source.split("\n").find(s=>s.startsWith("function within("));
  const act=new Function("state","Movement","Terrain","TerrainCost","resolvedMapConfig","catalog","placementGrid","companionOwner","broadcastState","clean",
    within+"\n"+between("function playerMoveBlocked(","// ---------- actions ----------")+"\n"+
    'function act(a){const who=clean(a.who),dm=a.role==="dm";let reply;switch(a.type){'+
    between('    case "move": {','    case "update": {')+'}broadcastState();return reply;}return act;')(
    state,Movement,T,TerrainCost,()=>({configuration:saved,warnings}),()=>({maps:[{url:map,...dimensions,cols:10,calibration}]}),
    (room,cols)=>noGrid?null:MapGrid.createGrid(room.width,room.height,cols,room.calibration),()=>kind==="companion"?"Mover":null,
    ()=>broadcasts.push(JSON.parse(JSON.stringify(state))),v=>v);
  return {token,broadcasts,act,request:{type:"move",id:token.id,role,who,x:.85,y:.5}};
}
test("accepted player and companion moves receive private advice, blocked or DM moves do not",()=>{
  for(const kind of ["player","companion"]){
    const h=setup({kind}),reply=h.act(h.request);
    assert.deepEqual(reply,{message:"You moved 35 feet (45 feet of movement through difficult terrain); this ground is difficult terrain."});
    assert.equal(h.token.x,.85);
    assert.ok(!JSON.stringify(h.broadcasts).includes("difficultTerrain"));
    assert.ok(!JSON.stringify(h.broadcasts).includes(reply.message));
  }
  const dm=setup({role:"dm"});assert.equal(dm.act(dm.request),undefined);assert.equal(dm.token.x,.85);
  const denied=setup({walls:[{a:p(.5,0),b:p(.5,1)}]});
  assert.deepEqual(denied.act(denied.request),{message:"A wall is in the way."});assert.equal(denied.token.x,.15);
  const other=setup({kind:"companion",who:"Other"});assert.equal(other.act(other.request),undefined);assert.equal(other.token.x,.15);
  const obscured=setup({terrain:[area(box(),{difficultTerrain:false,obscured:true})]});
  assert.deepEqual(obscured.act(obscured.request),undefined);assert.equal(obscured.token.x,.85);
});
test("HTTP action response carries advice only to the requester",()=>{
  const h=setup(),route=between('  if (p === "/api/action"','  if (p === "/api/hero-preview"');
  const dispatch=new Function("p","req","res","act","body",route);
  const response=()=>({status:null,data:null,writeHead(status){this.status=status;},end(data){this.data=data;}});
  const mover=response(),other=response();
  dispatch("/api/action",{method:"POST"},mover,h.act,(req,limit,cb)=>cb(JSON.stringify(h.request)));
  assert.equal(mover.status,200);
  assert.deepEqual(JSON.parse(mover.data),{message:"You moved 35 feet (45 feet of movement through difficult terrain); this ground is difficult terrain."});
  assert.equal(other.data,null);
  assert.ok(!JSON.stringify(h.broadcasts).includes("This ground is difficult terrain."));
});
test("canonical old rooms and empty lists serialize exactly as before",()=>{
  const old=config(),bytes=JSON.stringify(old);
  const loaded=C.resolveConfiguration(map,()=>bytes,()=>null);
  assert.deepEqual(loaded.warnings,[]);
  assert.equal(JSON.stringify(C.validateEnvelope(loaded.configuration,map)),bytes);
  assert.equal(JSON.stringify(C.validateEnvelope({...old,terrain:[]},map)),bytes);
});
test("saved terrain survives export, import and canonical serialization",()=>{
  const saved=C.validateEnvelope({...config(),terrain:[area(box(),{label:"Lava",hazard:true})]},map);
  let raw;
  const write=new Function("MapConfiguration","mapConfigFile","fs","Buffer",between("function writeMapConfiguration(","// The checks of a save")+"\nreturn writeMapConfiguration;")(C,()=>"/room.json",{
    writeFileSync(file,text){raw=text;},renameSync(){},unlinkSync(){}
  },Buffer);
  write(map,saved);assert.equal(raw,JSON.stringify(saved));
  const loaded=C.resolveConfiguration(map,()=>raw,()=>null).configuration;
  const bundle=B.pack([{map,configuration:loaded}]),unpacked=B.unpack(bundle);
  assert.deepEqual(unpacked,{entries:[{map,configuration:saved}],problems:[]});
  write(map,B.plan(unpacked.entries,[map]).applicable[0].configuration);
  assert.equal(raw,JSON.stringify(saved));assert.equal(B.pack(unpacked.entries),bundle);
});

test("legacy geometry saves preserve terrain, explicit empty lists remove it, and grid reset preserves terrain",()=>{
  const saved={...config(),terrain:[area()]};
  let current=saved, writes=0, deletes=0;
  const act=new Function("validMap","mapGridText","resolvedMapConfig","checkedMapSave","writeMapConfiguration","mapConfigChanged","MapConfiguration","mapConfigFile","fs","state","hasVisionSetup","save",
    between("function mapConfigAction(","// ----- room setups carried")+"\nreturn mapConfigAction;")(
    ()=>true,()=>"",()=>({source:"override",configuration:current}),
    (url,c)=>C.validateEnvelope(c,url),(url,c)=>{current=c;writes++;},()=>({}),
    C,()=>"/room.json",{unlinkSync(){deletes++;}},{visionEnabled:{}},()=>false,()=>{});
  act({type:"save",url:map,configuration:config()});
  assert.deepEqual(current.terrain,saved.terrain);
  act({type:"resetGrid",url:map});
  assert.deepEqual(current.terrain,saved.terrain);
  assert.equal(deletes,0);
  act({type:"save",url:map,configuration:{...config(),terrain:[]}});
  assert.equal(Object.hasOwn(current,"terrain"),false);
  assert.equal(writes,3);
});

test("each terrain validation refusal has its plain sentence",()=>{
  const a=area(),circle=n=>Array.from({length:n},(_,i)=>p(.5+.4*Math.cos(i*2*Math.PI/n),.5+.4*Math.sin(i*2*Math.PI/n)));
  for(const n of [3,32])assert.equal(T.validate([area(circle(n))])[0].points.length,n);
  const cases=[
    [null,"A room holds at most 64 terrain areas."],
    [Array(65).fill(a),"A room holds at most 64 terrain areas."],
    [[{...a,extra:true}],"Invalid terrain fields."],
    [[area(circle(33))],"A terrain area needs 3 to 32 points."],
    [[area(circle(2))],"A terrain area needs 3 to 32 points."],
    [[area([p(-.1,0),p(1,0),p(0,1)])],"Terrain points must be inside the picture."],
    [[area([p(0,0),p(1,0),p(0,0)])],"Terrain points must be distinct."],
    [[area([p(0,0),p(1,0),p(.5,0),p(0,1)])],"Terrain edges must not overlap."],
    [[area([p(0,0),p(1,1),p(0,1),p(1,0)])],"Terrain edges must not cross or touch each other."],
    [[area([p(0,0),p(1,0),p(1,1),p(.5,0),p(0,1)])],"Terrain edges must not cross or touch each other."],
    [[area([p(.1,.1),p(.100001,.1),p(.1,.100001)])],"A terrain area must have a nonzero area."],
    [[{...a,label:"x".repeat(61)}],"A terrain label must be at most 60 characters on one line."],
    [[{...a,label:"x\ny"}],"A terrain label must be at most 60 characters on one line."],
    [[{...a,hazard:1}],"Terrain properties must be true or false."],
    [[{...a,difficultTerrain:false}],"A terrain area needs at least one property."]
  ];
  for(const [input,message] of cases)assert.throws(()=>T.validate(input),{message});
  assert.throws(()=>move([a],p(.1,.1),p(.2,.2),.49),{message:"Invalid terrain token size."});
  assert.equal(T.validate([area(box(),{label:"  lava  "})])[0].label,"lava");
  assert.equal(T.validate([area(box(),{label:"x".repeat(60)})])[0].label.length,60);
});
test("diagonal clip without endpoint contact and a large token corner alone",()=>{
  const a=[area()];
  assert.deepEqual(move(a,p(.15,.65),p(.65,.15)),[{index:0,starts:false,ends:false,enters:false,leaves:false,crosses:true}]);
  assert.deepEqual(T.areasAt(a,p(.3,.3)),[]);
  assert.deepEqual(move(a,p(.1,.1),p(.3,.3),2),[{index:0,starts:false,ends:true,enters:true,leaves:false,crosses:false}]);
  assert.deepEqual(move(a,p(.1,.1),p(.3,.3),1),[]);
});
test("unnamed hazards and several distinct labels produce one advisory",()=>{
  const msg=areas=>T.message({areas,grid,from:p(.1,.5),to:p(.9,.5)});
  const hazard=label=>area(box(),{difficultTerrain:false,hazard:true,...(label?{label}:{})});
  assert.equal(msg([hazard()]),"You have encountered a hazard.");
  assert.equal(msg([hazard("lava"),hazard("spikes"),hazard("lava")]),"You have encountered a hazard: lava, spikes.");
  assert.equal(msg([hazard("lava"),hazard()]),"You have encountered a hazard: lava (and an unnamed hazard).");
});
test("accepted hazard entry is private and wall refusal takes precedence",()=>{
  const terrain=[area(box(),{difficultTerrain:false,hazard:true,label:"lava"})];
  const h=setup({terrain}),route=between('  if (p === "/api/action"','  if (p === "/api/hero-preview"');
  const dispatch=new Function("p","req","res","act","body",route);
  const response=()=>({status:null,data:null,writeHead(status){this.status=status;},end(data){this.data=data;}});
  const send=(h,res)=>dispatch("/api/action",{method:"POST"},res,h.act,(req,limit,cb)=>cb(JSON.stringify({...h.request,x:.55})));
  const mover=response(),other=response();send(h,mover);
  assert.equal(mover.status,200);assert.deepEqual(JSON.parse(mover.data),{message:"You moved 20 feet; you have encountered a hazard: lava."});
  assert.equal(h.token.x,.55);assert.equal(other.data,null);
  assert.ok(!JSON.stringify(h.broadcasts).includes("lava"));
  const dm=setup({terrain,role:"dm"}),dmReply=response();send(dm,dmReply);
  assert.equal(dmReply.status,204);assert.equal(dm.token.x,.55);
  const blocked=setup({terrain,walls:[{a:p(.35,0),b:p(.35,1)}]}),refusal=response();send(blocked,refusal);
  assert.deepEqual(JSON.parse(refusal.data),{message:"A wall is in the way."});assert.equal(blocked.token.x,.15);
});
test("player state and catalog omit stored terrain definitions",()=>{
  const terrain=[area(box(),{hazard:true,label:"private lava marker"})];
  const saved={...config(),terrain};
  const state={map,terrain,configuration:saved,sheets:[],grid:{},gridStyle:{},groups:[],tokens:[],init:{},encounterRolls:[],campaign:{round:1},sent:[]};
  const catalog=()=>({maps:[{url:map,name:"Room",width:1000,height:1000}],doors:[]});
  const empty=()=>({}),list=()=>[];
  const view=new Function("state","playerSheets","teamsView","carriedLightsFor","pinsFor","drawingsFor","isMonster","playerInit","playerExpedition","playerDoorsFor",
    between("function viewFor(","function send(c,")+"\nreturn viewFor;")(state,list,empty,empty,empty,empty,()=>false,empty,empty,empty);
  const cat=new Function("catalog",between("function catalogFor(","function broadcastCatalog(")+"\nreturn catalogFor;")(catalog);
  for(const payload of [view({name:"Mover",dm:false},null),cat({dm:false})]){
    const raw=JSON.stringify(payload);
    for(const key of ["terrain","difficultTerrain","obscured","hazard","private lava marker"])assert.ok(!raw.includes(key),key);
  }
});
test("server export and import apply terrain through ordinary save validation",()=>{
  const saved=C.validateEnvelope({...config(),terrain:[area(box(),{hazard:true,label:"lava"})]});
  let raw=JSON.stringify(saved),writes=0;
  const io={existsSync:()=>true,readFileSync:()=>Buffer.from(raw)};
  const api=new Function("catalog","MapConfiguration","MapSetupBundle","readMapConfigFile","mapConfigFile","checkedMapSave","fs","mapGridText","writeMapConfiguration","mapConfigChanged",
    between("function mapSetupsExport(","// ----- how far")+"\nreturn {mapSetupsExport,mapSetupsPlan,mapSetupsApply};")(
    ()=>({maps:[{url:map,name:"Room"}]}),C,B,()=>raw,()=>"/room.json",(url,c)=>C.validateEnvelope(c,url),io,()=>"",
    (url,c)=>{raw=JSON.stringify(C.validateEnvelope(c,url));writes++;},()=>{});
  const exported=api.mapSetupsExport();
  raw=JSON.stringify(config());
  const plan=api.mapSetupsPlan(exported);
  assert.deepEqual(plan.answer.problems,[]);assert.equal(plan.jobs.length,1);
  api.mapSetupsApply(plan.jobs);
  assert.equal(writes,1);assert.equal(raw,JSON.stringify(saved));assert.equal(api.mapSetupsExport(),exported);
});
test("ordinary room uses the actual save serializer without changing old bytes",()=>{
  const old=config(),bytes=JSON.stringify(old);let raw;
  const write=new Function("MapConfiguration","mapConfigFile","fs","Buffer",between("function writeMapConfiguration(","// The checks of a save")+"\nreturn writeMapConfiguration;")(C,()=>"/room.json",{
    writeFileSync(file,text){raw=text;},renameSync(){},unlinkSync(){}
  },Buffer);
  write(map,C.resolveConfiguration(map,()=>bytes,()=>null).configuration);
  assert.equal(raw,bytes);write(map,{...old,terrain:[]});assert.equal(raw,bytes);
});

test("accepted moves report continuous centre cost, including departures and overlapping areas",()=>{
  const ordinary=setup({terrain:[]});assert.equal(ordinary.act(ordinary.request),undefined);
  const overlap=setup({terrain:[area(),area()]});assert.deepEqual(overlap.act(overlap.request),{message:"You moved 35 feet (45 feet of movement through difficult terrain); this ground is difficult terrain."});
  const departure=setup({start:p(.5,.5)});assert.deepEqual(departure.act(departure.request),{message:"You moved 17.5 feet (22.5 feet of movement through difficult terrain)."});
  const clip=setup({start:p(.15,.35),size:2});assert.deepEqual(clip.act({...clip.request,y:.35}),{message:"You moved 35 feet; this ground is difficult terrain."});
  const hazard=setup({terrain:[area(box(),{hazard:true,label:"lava"})]});
  assert.deepEqual(hazard.act(hazard.request),{message:"You moved 35 feet (45 feet of movement through difficult terrain); you have encountered a hazard: lava; this ground is difficult terrain."});
});
test("movement cost uses calibration and physical aspect, rounds for display and never refuses",()=>{
  const calibrated=setup({terrain:[area(box(.2,.4,.1,.5),{hazard:true,difficultTerrain:false,label:"lava"})],calibration:{squareSizePx:50,offsetXPx:0,offsetYPx:0},dimensions:{width:1000,height:500}});
  assert.deepEqual(calibrated.act({...calibrated.request,x:.45,y:.9}),{message:"You moved 36.06 feet; you have encountered a hazard: lava."});
  assert.equal(calibrated.token.x,.45);assert.equal(calibrated.token.y,.9);
  const zero=setup();assert.equal(zero.act({...zero.request,x:.15,y:.5}),undefined);
  for(const options of [{warnings:["bad setup"]},{noGrid:true}]){
    const h=setup(options);assert.equal(h.act(h.request),undefined);assert.equal(h.token.x,.85);
  }
});
