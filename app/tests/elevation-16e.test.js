"use strict";
// Phase 16E: flying, hovering, climbing and areas of effect in three dimensions. The engines on their own (engine/flight.js,
// engine/area-3d.js, the climbing cost in engine/elevation.js), then in play on a server of its own: the hall of
// elevation-play.test.js (1000 x 1000, 20 squares of 5 feet) with a 30 ft ledge.
const test=require("node:test"),assert=require("node:assert/strict");
const fs=require("node:fs"),path=require("node:path");
const Flight=require("../engine/flight.js"),Area=require("../engine/area-3d.js"),Elevation=require("../engine/elevation.js");
const {DM,HALL,envelope,fixture,sheet}=require("./darkness-kit");
const {fetchTimed:fetch}=require("./server-test-kit");
const p=(x,y)=>({x,y}),box=(x,y,w,h)=>[p(x,y),p(x+w,y),p(x+w,y+h),p(x,y+h)];
const flat={difficultTerrain:false,obscured:false,hazard:false};
const LEDGE={points:box(.5,.3,.2,.5),...flat,label:"Secret balcony",elevation:30};
const message=([status,body])=>{assert.equal(status,200,body);return JSON.parse(body).message;};
const falls=f=>f.watcher.messages.filter(m=>m.type==="chat"&&m.entry.fall).map(m=>m.entry);
// a hero with a build: a human fighter, with winged boots (a flying speed) or climbing gloves (a climbing speed) if asked
const build=extra=>({version:1,ruleset:"5e-2014",race:{id:"human",choices:{language:["Elvish"]}},backgroundId:"acolyte",background:{languages:["Dwarvish","Giant"]},
 baseAbilities:{str:15,dex:13,con:14,int:10,wis:12,cha:8},advancement:[{classId:"fighter"}],
 choices:{skills:{fighter:["Athletics","Perception"]},options:{fighter:{"fighting-style":["defense"]}}},equipment:["chain-mail","shield","longsword",...(extra||[])]});
const WINGS={name:"Winged Boots",speeds:{fly:30}},GLOVES={name:"Climbing Gloves",speeds:{climb:30}};
const built=(f,id,name,owner,extra)=>f.dm({type:"sheet",owner,sheet:sheet(id,name,{build:build(extra)})});

// ---------------------------------------------------------------- engines
test("speed lines: fly, climb and hover read from a stat block; a sheet's derived speeds; no speed means none",()=>{
 assert.deepEqual(Flight.speedsFromText("30 ft., fly 40 ft. (hover)"),{walk:30,fly:40,climb:0,swim:0,burrow:0,hover:true});
 assert.deepEqual(Flight.speedsFromText("25 ft., fly 30 ft."),{walk:25,fly:30,climb:0,swim:0,burrow:0,hover:false});
 assert.equal(Flight.speedsFromText("30 ft., fly 40 ft. (hover; fly 30 ft. once restored)").fly,40);
 assert.equal(Flight.speedsFromText("20 ft., climb 10 ft.").climb,10);
 assert.deepEqual(Flight.modes({text:"30 ft. (no flying)"}),{fly:0,climb:0,hover:false,known:true});
 assert.deepEqual(Flight.modes({speeds:{walk:30,fly:30}}),{fly:30,climb:0,hover:false,known:true});
 assert.deepEqual(Flight.modes({}),{fly:0,climb:0,hover:false,known:false});
 assert.equal(Flight.modes({text:"30 ft. (hover)"}).hover,false); // hover without a flying speed is nothing
});

test("a flyer loses its flight when prone, at speed 0 or at 0 hit points; incapacitated alone does not; hovering keeps it up",()=>{
 const ok={speed:30,reasons:[]};
 assert.equal(Flight.flightLost({speed:ok,conds:[]}),null);
 assert.equal(Flight.flightLost({speed:ok,conds:["incapacitated"]}),null);
 assert.equal(Flight.flightLost({speed:ok,conds:["prone"]}),"prone");
 assert.equal(Flight.flightLost({speed:{speed:0,reasons:["stunned"]},conds:["stunned"]}),"speed 0 (stunned)");
 assert.equal(Flight.flightLost({speed:ok,conds:[],down:true}),"0 hit points");
 assert.equal(Flight.staysAloft({hover:true}),true);
 assert.equal(Flight.staysAloft({held:true}),true);
 assert.equal(Flight.staysAloft({}),false);
 assert.equal(Flight.verticalFeet(0,40),40);assert.equal(Flight.verticalFeet(40,10),30);
});

test("a climbing speed removes the extra climbing cost; without one each foot climbed costs one more",()=>{
 assert.equal(Elevation.climbCost(30),60);
 assert.equal(Elevation.climbCost(30,true),30);
 assert.equal(Elevation.climbCost(0,true),0);
});

// creatures in feet: a medium one is a 5 ft square, 5 ft tall
const at=(id,x,y,z=0,size=1)=>({id,x,y,z,size,tall:5});
const ids=a=>Area.within(a);
test("sphere: true distance in three dimensions from the point of origin to the nearest part of a creature",()=>{
 const o={x:50,y:50,z:0},shape={kind:"sphere",size:20};
 const crowd=[at("near",60,50),at("edge",70,50),at("out",75,50),at("diag",65,65),at("corner",70,70),at("up",50,50,15),at("high",50,50,20)];
 // "edge": its near side is 17.5 ft away; "out": 22.5; "diag": 17.7; "corner": 24.7 (a cube of squares would take it in);
 // "high": its feet are exactly 20 ft up, only touching the sphere, so not in it
 assert.deepEqual(ids({shape,origin:o,creatures:crowd}),["near","edge","diag","up"]);
 // raised 26 ft, it only reaches creatures whose bodies come within 20 ft of that point
 assert.deepEqual(ids({shape,origin:{...o,z:26},creatures:crowd}),["up","high"]);
});

test("cylinder: the flat radius and a height band from its base; touching its top or bottom is not in it",()=>{
 const shape={kind:"cylinder",size:10,height:40},o={x:50,y:50,z:0};
 const crowd=[at("in",55,50),at("top",55,50,39),at("lid",55,50,40),at("wide",70,50),at("under",50,50,-10)];
 assert.deepEqual(ids({shape,origin:o,creatures:crowd}),["in","top"]); // "under": its 5 ft body reaches -5, not the base at 0
 assert.deepEqual(ids({shape,origin:o,creatures:crowd.map(c=>c.id==="under"?{...c,tall:11}:c)}),["in","top","under"]);
 assert.deepEqual(ids({shape,origin:o,creatures:[{...at("under",50,50,-10),tall:10}]}),[]);
});

test("cone: within its length along its aim, inside its spread around the aim, in three dimensions",()=>{
 const shape={kind:"cone",size:30},o={x:0,y:50,z:2.5};
 const crowd=[at("caster",0,50),at("ahead",20,50),at("far",40,50),at("side",15,70),at("flyer",20,50,20),at("behind",-10,50)];
 assert.deepEqual(ids({shape,origin:o,toward:{x:30,y:50,z:2.5},creatures:crowd,exclude:["caster"]}),["ahead"]);
 // aimed up at the flyer: the flyer is in, the creature on the ground below it is not
 assert.deepEqual(ids({shape,origin:o,toward:{x:20,y:50,z:22.5},creatures:crowd,exclude:["caster"]}),["flyer"]);
 assert.throws(()=>ids({shape,origin:o,toward:o,creatures:crowd}),/aim/);
});

test("line: its width and thickness around the line toward the aim and its length, in three dimensions",()=>{
 const shape={kind:"line",size:60},o={x:0,y:50,z:2.5};
 const crowd=[at("one",20,50),at("two",55,50),at("past",70,50),at("beside",30,60),at("flyer",30,50,15)];
 assert.deepEqual(ids({shape,origin:o,toward:{x:60,y:50,z:2.5},creatures:crowd}),["one","two"]);
 // a line slanting up to the flyer passes over the creatures on the ground beyond the first few feet
 assert.deepEqual(ids({shape,origin:o,toward:{x:30,y:50,z:17.5},creatures:crowd}),["flyer"]);
 assert.deepEqual(ids({shape:{...shape,width:30},origin:o,toward:{x:60,y:50,z:2.5},creatures:crowd}),["one","two","beside","flyer"]);
});

test("with no heights anywhere a sphere and a cylinder touch the same creatures: a circle on the grid",()=>{
 const crowd=[];for(let x=0;x<=100;x+=5)for(let y=0;y<=100;y+=5)crowd.push(at(x+","+y,x,y));
 const flatSphere=ids({shape:{kind:"sphere",size:20},origin:{x:50,y:50,z:0},creatures:crowd});
 const flatCylinder=ids({shape:{kind:"cylinder",size:20,height:20},origin:{x:50,y:50,z:0},creatures:crowd});
 assert.deepEqual(flatSphere,flatCylinder);
 const near=c=>Math.hypot(Math.max(0,Math.abs(c.x-50)-2.5),Math.max(0,Math.abs(c.y-50)-2.5))<20;
 assert.deepEqual(flatSphere,crowd.filter(near).map(c=>c.id));
 assert.ok(!flatSphere.includes("70,70")&&flatSphere.includes("65,65")&&flatSphere.includes("70,50"));
 for(const bad of [{kind:"cube",size:10},{kind:"sphere",size:0},{kind:"sphere",size:2.5},{kind:"cylinder",size:10}])
  assert.throws(()=>Area.check(bad),RangeError,JSON.stringify(bad));
});

// ---------------------------------------------------------------- in play
test("only a creature with a flying speed may be lifted by its player; the DM may lift anything; landing is always allowed",async t=>{
 const f=await fixture(t,{configuration:envelope(HALL,{},{terrain:[LEDGE]}),enabled:false});
 const {one,two}=await f.players();
 const a=f.token("Hero A").id,b=f.token("Hero B").id;
 const fly=(id,feet,who)=>f.action({type:"tokenFly",id,feet},who,"player");
 let [status,body]=await fly(a,20,"Player One");
 assert.equal(status,409);assert.match(body,/NO_FLY_SPEED/);assert.match(body,/Hero A has no flying speed/);
 // winged boots give Hero A a flying speed
 await built(f,"hero-00a","Hero A","Player One",[WINGS]);
 assert.equal(message(await fly(a,20,"Player One")),"Hero A flies at 20 ft.");
 // Hero B has none; the DM lifts it anyway, and its player may bring it down but not move it up or down in the air
 assert.equal((await fly(b,20,"Player Two"))[0],409);
 assert.equal(message(await f.action({type:"tokenFly",id:b,feet:20})),"Hero B flies at 20 ft.");
 assert.equal((await fly(b,30,"Player Two"))[0],409);
 assert.equal(message(await fly(b,null,"Player Two")),"Hero B is on the ground (0 ft).");
 await f.sync(one,two,f.watcher);
 assert.equal(f.token("Hero A").fly,20);assert.ok(!("fly" in f.token("Hero B")));
});

test("a flyer without hover that goes prone or down falls: the DM's fall request, its player told; a hoverer stays up",async t=>{
 const f=await fixture(t,{configuration:envelope(HALL,{},{terrain:[LEDGE]}),enabled:false});
 await f.dm({type:"autoFight",on:false}); // these tests place their own monsters and run their own turns: nothing comes or starts by itself
 // a campaign creature that hovers (its profile's speed line), read when the server starts
 const dir=path.join(path.dirname(f.data),"content","content","monster-profiles");fs.mkdirSync(dir,{recursive:true});
 fs.writeFileSync(path.join(dir,"ember-wisp.json"),JSON.stringify({version:1,name:"Ember Wisp",speed:"20 ft., fly 40 ft. (hover)",attacks:[{name:"Touch",kind:"melee",damage:"touch"}],statLines:[{levels:"1-20",hp:10,ac:12,attack:3,damage:{touch:"1d6"}}]}));
 await f.restart();
 await built(f,"hero-00a","Hero A","Player One",[WINGS]);
 const {one,two,table}=await f.players();
 const a=f.token("Hero A").id;
 await f.dm({type:"add",map:HALL,name:"Ember Wisp",kind:"monster",x:.3,y:.7,hpMax:10});
 await f.dm({type:"add",map:HALL,name:"Bat",kind:"monster",x:.35,y:.7,hpMax:5});
 await f.sync(f.watcher);
 const wisp=f.token("Ember Wisp").id,bat=f.token("Bat").id;
 assert.equal(message(await f.action({type:"tokenFly",id:a,feet:40},"Player One","player")),"Hero A flies at 40 ft.");
 for(const id of [wisp,bat])await f.dm({type:"tokenFly",id,feet:25});
 // incapacitated alone: still flying
 await f.dm({type:"update",id:a,conds:["incapacitated"]});await f.sync(f.watcher);
 assert.equal(f.token("Hero A").fly,40);assert.equal(falls(f).length,0);
 // prone: Hero A falls 40 ft, lands at once; the DM gets the fall request, its player a line without the distance
 await f.dm({type:"update",id:a,conds:["prone"]});await f.sync(one,two,table,f.watcher);
 assert.ok(!("fly" in f.token("Hero A")));
 const [fall]=falls(f);
 assert.equal(fall.fall.feet,40);assert.equal(fall.fall.dice,4);assert.equal(fall.fall.tokenId,a);
 assert.match(fall.text,/^Hero A falls 40 ft out of the air \(prone\): a fall of 4d6 bludgeoning/);
 assert.ok(one.said("Hero A cannot stay in the air (prone) and falls: the DM decides the fall."));
 for(const screen of [one,two,table])assert.doesNotMatch(screen.raw,/"fall":|falls 40 ft|Secret balcony|"flyHeld"/);
 assert.match(message(await f.action({type:"fallResolve",fallId:fall.fall.id,apply:false})),/dismissed/);
 // a prone hero cannot take off again by its player; standing up first, it can
 assert.equal((await f.action({type:"tokenFly",id:a,feet:10},"Player One","player"))[0],409);
 // the hovering wisp at 0 hit points stays up; the bat (no speed line: no hover) at 0 falls 25 ft
 await f.dm({type:"update",id:wisp,hp:0});await f.dm({type:"update",id:bat,hp:0});await f.sync(f.watcher);
 assert.equal(f.token("Ember Wisp").fly,25);
 assert.ok(!("fly" in f.token("Bat")));
 assert.match(falls(f).at(-1).text,/^Bat falls 25 ft out of the air \(0 hit points\): a fall of 2d6/);
 // the DM may hold a creature aloft that cannot fly only by saying so (held): it does not fall until it lands; players never see the ruling
 const noHold=await f.action({type:"tokenFly",id:bat,feet:15});assert.equal(noHold[0],409);assert.match(noHold[1],/cannot fly now: 0 hit points\. Tick Held aloft/);
 assert.equal((await f.action({type:"tokenFly",id:a,feet:15,held:true},"Player One","player"))[0],403);
 await f.dm({type:"tokenFly",id:bat,feet:15,held:true});await f.dm({type:"chat",text:"next"});await f.sync(one,f.watcher);
 assert.equal(f.token("Bat").fly,15);assert.equal(f.token("Bat").flyHeld,true);
 assert.equal(falls(f).length,2);
 assert.ok(!one.state().tokens.some(x=>"flyHeld" in x));
 // healed, the bat flies on its own: the hold ends, and at 0 hit points again it falls
 await f.dm({type:"update",id:bat,hp:5});await f.sync(f.watcher);
 assert.ok(!("flyHeld" in f.token("Bat")));assert.equal(f.token("Bat").fly,15);
 await f.dm({type:"update",id:bat,hp:0});await f.sync(f.watcher);
 assert.ok(!("fly" in f.token("Bat")));assert.equal(falls(f).length,3);
 // a short drop is a note, not a request: the hero stands, flies 5 ft up and is stunned
 await f.dm({type:"update",id:a,conds:[]});
 assert.equal(message(await f.action({type:"tokenFly",id:a,feet:5},"Player One","player")),"Hero A flies at 5 ft.");
 await f.dm({type:"update",id:a,conds:["stunned"]});await f.sync(f.watcher);
 assert.ok(!("fly" in f.token("Hero A")));assert.equal(falls(f).length,3);
 assert.ok(f.watcher.said("Hero A drops 5 ft out of the air (speed 0 (stunned)) and lands: too short a fall to hurt."));
});

test("a climbing speed waives the extra climbing cost, and moving up or down in the air spends the turn's movement",async t=>{
 const f=await fixture(t,{configuration:envelope(HALL,{},{terrain:[LEDGE]}),enabled:false});
 await built(f,"hero-00a","Hero A","Player One",[WINGS,GLOVES]);
 const {one}=await f.players();
 const a=f.token("Hero A").id;
 const move=(x,y)=>f.action({type:"move",id:a,x,y},"Player One","player");
 await f.dm({type:"move",id:a,x:.4,y:.5});
 // up the ledge's sheer side, 10 ft across: 10 + 30 climbed with a climbing speed (no extra)
 assert.equal(message(await move(.6,.5)),"You moved 20 feet (50 feet of movement, climbing 30 ft); climbed 30 ft with its climbing speed, the ground here is 30 ft.");
 await move(.6,.9);await f.dm({type:"move",id:a,x:.2,y:.5});await f.sync(f.watcher);
 // a fight, on Hero A's turn: flying up 25 ft is 25 feet of movement; down 15 is 15 more; up 30 goes past the 30 ft speed
 await f.dm({type:"initRoll",map:HALL});await f.sync(f.watcher);
 const current=()=>f.watcher.state().init[HALL];
 if(current().order[current().turn].tokenId!==a){await f.dm({type:"initNext",map:HALL});await f.sync(f.watcher);}
 const fly=feet=>f.action({type:"tokenFly",id:a,feet},"Player One","player");
 assert.equal(message(await fly(25)),"Hero A flies at 25 ft (25 feet of movement).");
 assert.equal(message(await fly(10)),"Hero A flies at 10 ft (15 feet of movement); you have moved 40 feet this turn. That is 10 more than your 30.");
 assert.equal(message(await f.action({type:"initMovementRemaining",map:HALL,tokenId:a,connection:one.id},"Player One","player")),"You have 0 feet of movement left this turn.");
 // the DM's changes of height are not counted
 assert.equal(message(await f.action({type:"tokenFly",id:a,feet:50})),"Hero A flies at 50 ft.");
});

test("the DM asks who an area touches (GET /api/area): heights count, players are refused, a flat map is the flat shape",async t=>{
 const f=await fixture(t,{configuration:envelope(HALL,{},{terrain:[LEDGE]}),enabled:false});
 const {one}=await f.players();
 // the picture is 100 ft across. Hero A at x .225 (22.5 ft) on the floor, a goblin 5 ft from it, Hero B at x .525 on the 30 ft
 // ledge (which starts at x .5, 50 ft)
 await f.dm({type:"move",id:f.token("Hero A").id,x:.225,y:.525});
 await f.dm({type:"move",id:f.token("Hero B").id,x:.525,y:.525});
 await f.dm({type:"add",map:HALL,name:"Goblin",kind:"monster",x:.275,y:.525,hpMax:7});
 await f.sync(f.watcher);
 const a=f.token("Hero A").id,b=f.token("Hero B").id;
 const ask=async(q,headers=DM)=>{const r=await fetch(f.base+"/api/area?"+new URLSearchParams(q),{headers});return [r.status,await r.text()];};
 const names=async q=>{const [status,body]=await ask(q);assert.equal(status,200,body);return JSON.parse(body).tokens.map(x=>x.name);};
 // a 10 ft sphere on Hero A: Hero A and the goblin beside it
 assert.deepEqual(await names({shape:"sphere",size:10,origin:a}),["Hero A","Goblin"]);
 // a 100 ft line from Hero A to the middle of Hero B's body up on the ledge: Hero B, and the goblin just in front; not the caster
 assert.deepEqual(await names({shape:"line",size:100,origin:a,toward:b}),["Hero B","Goblin"]);
 // a 10 ft sphere on the ledge (30 ft) beside Hero B reaches it; the same on the floor 2 ft from the ledge does not reach 30 ft up
 assert.deepEqual(await names({shape:"sphere",size:10,origin:"0.55,0.525",map:HALL}),["Hero B"]);
 assert.deepEqual(await names({shape:"sphere",size:10,origin:"0.48,0.525",map:HALL}),[]);
 // a cylinder 40 ft high from the floor beside the ledge reaches up to it
 assert.deepEqual(await names({shape:"cylinder",size:10,height:40,origin:"0.48,0.525",map:HALL}),["Hero B"]);
 // a hero flying 40 ft over the goblin is out of a 10 ft sphere on the goblin
 await f.dm({type:"tokenFly",id:a,feet:40});
 assert.deepEqual(await names({shape:"sphere",size:10,origin:f.token("Goblin").id}),["Goblin"]);
 // refused: a player, a bad shape, no aim
 const [status]=await fetch(f.base+"/api/area?shape=sphere&size=10&origin="+a,{headers:{"X-Connection":one.id}}).then(r=>[r.status]);
 assert.equal(status,403);
 assert.equal((await ask({shape:"cube",size:10,origin:a}))[0],400);
 assert.equal((await ask({shape:"cone",size:15,origin:a}))[0],400);
 // a map with no heights: the same questions answer as on flat ground
 await f.config({type:"save",url:HALL,configuration:envelope(HALL,{},{terrain:[]})});
 await f.dm({type:"tokenFly",id:a,feet:null});
 assert.deepEqual(await names({shape:"sphere",size:10,origin:"0.48,0.525",map:HALL}),["Hero B"]);
});
