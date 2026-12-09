"use strict";
const test=require("node:test"),assert=require("node:assert/strict");
const fs=require("node:fs"),path=require("node:path");
const D=require("../engine/door-interaction"),V=require("../engine/vision"),Runtime=require("../engine/vision-runtime"),Movement=require("../engine/movement"),C=require("../engine/map-configuration"),Grid=require("../engine/map-grid");
const source=fs.readFileSync(path.join(__dirname,"../server.js"),"utf8");
const client=fs.readFileSync(path.join(__dirname,"../client/app.js"),"utf8");
const p=(x,y)=>({x,y}),grid={width:1000,height:1000,squaresAcross:10},map="/map-uploads/room.png",other="/map-uploads/other.png";
const door={a:p(.5,.4),b:p(.5,.6),state:"closed"};
const token=(x,y,size=1)=>({x,y,size});
function between(a,b){const i=source.indexOf(a),j=source.indexOf(b,i+a.length);assert.ok(i>=0&&j>i,a);return source.slice(i,j);}
test("reach measures the nearest door point from the whole token footprint in physical feet",()=>{
  assert.equal(D.inReach(door,token(.35,.5),grid),true);
  assert.equal(D.inReach(door,token(.349,.5),grid),false);
  assert.equal(D.inReach(door,token(.3,.5,2),grid),true);
  assert.equal(D.inReach(door,token(.35,.5,.5),grid),false);
  assert.equal(D.inReach(door,token(.35,.35),grid),true);
  assert.equal(D.inReach(door,token(.35,.3),grid),false);
  assert.equal(D.inReach(door,token(.35,.5),{width:1000,height:500,squareSizePx:100,offsetXPx:7,offsetYPx:9}),true);
  assert.equal(D.inReach(door,token(.35,.5),{width:1000,height:500,squareSizePx:50,offsetXPx:7,offsetYPx:9}),false);
});
test("closing refuses any footprint contact, including a large token corner",()=>{
  assert.equal(D.occupied(door,[token(.4,.3,2)],grid),true);
  assert.equal(D.occupied(door,[token(.39,.3,2)],grid),false);
  assert.equal(D.occupied(door,[token(.5,.5)],grid),true);
});
function setup({doors=[door],walls=[],ambient="bright",lights=[],enabled=false,failed=false,hidden=false,heroX=.35,owner="Mover",selected="hero",tokens=[],companion=false,unreadable=false}={}){
  const hero={id:"hero",owner,room:map},npc={id:"comp",role:"npc",companionOf:"hero",room:map};
  const state={map,sheets:[hero,npc],tokens:[{id:"hero-token",sheetId:hero.id,map,x:heroX,y:.5,size:1},...tokens],grid:{[map]:10},visionEnabled:{[map]:enabled}};
  if(companion)state.tokens.push({id:"comp-token",sheetId:npc.id,map,x:.35,y:.5,size:1});
  const c={id:"connection",name:"Mover",heroId:selected,dm:false},clients=new Set([c]),events=[];
  let saved=C.validateEnvelope({version:1,map,vision:{ambient,walls,doors,windows:[],lights},doorIds:doors.map((_,i)=>"door-"+i),lightIds:lights.map((_,i)=>"light-"+i)});
  const resolve=()=>({configuration:saved,warnings:unreadable?["bad setup"]:[]});
  const vision=()=>failed?{failed:true}:{config:saved.vision,grid,engine:Runtime.prepare(saved.vision,grid)};
  const api=new Function("state","clients","DoorInteraction","resolvedMapConfig","catalog","placementGrid","companionOwner","companionHero","carriedVision","mapVision","inHiddenArea","areasFor","darkvisionFeet","mapGridText","writeMapConfiguration","checkedMapSave","mapConfigChanged","broadcastCatalog","broadcast","broadcastState",
    between("function doorHero(","function viewFor(")+"\nreturn {playerDoorsFor,playerDoorAction};")(
    state,clients,D,resolve,()=>({maps:[{url:map,width:1000,height:1000,cols:10}]}),(r,n)=>Grid.createGrid(r.width,r.height,n),
    t=>t.sheetId===npc.id?hero.owner:null,s=>s===npc?hero:null,(url,v)=>v,vision,()=>hidden,()=>null,()=>0,()=>"",
    (url,next)=>{saved=C.validateEnvelope(next,url);events.push("save");},(url,next)=>C.validateEnvelope(next,url),
    ()=>events.push("refresh"),()=>events.push("catalog"),(msg,dmOnly)=>events.push([msg,dmOnly]),()=>events.push("state"));
  const action=(extra={},who="Mover")=>api.playerDoorAction({connection:c.id,map,id:"door-0",tokenId:"hero-token",state:"open",...extra},who);
  return {c,state,events,action,markers:()=>api.playerDoorsFor(c),saved:()=>saved};
}
test("visible nonsecret doors only expose midpoint, state, id and an eligible token",()=>{
  const h=setup({doors:[door,{...door,a:p(.8,.4),b:p(.8,.6),locked:true},{...door,a:p(.2,.4),b:p(.2,.6),secret:true}]});
  assert.deepEqual(h.markers(),{playerDoors:{map,doors:[{id:"door-0",x:.5,y:.5,state:"closed",tokenId:"hero-token"},{id:"door-1",x:.8,y:.5,state:"closed"}]}});
  assert.ok(!JSON.stringify(h.markers()).includes("secret"));
  assert.ok(!JSON.stringify(h.markers()).includes("locked"));
});
test("vision on withholds doors behind walls, in darkness or hidden by the DM, and fails closed",()=>{
  for(const opts of [{walls:[{a:p(.42,0),b:p(.42,1)}]},{ambient:"dark"},{hidden:true},{failed:true}]){
    const h=setup({enabled:true,...opts});
    assert.deepEqual(h.markers(),{});assert.equal(h.action(),undefined);assert.deepEqual(h.events,[]);
  }
  const h=setup({enabled:true});assert.equal(h.markers().playerDoors.doors.length,1);
  const lit=setup({enabled:true,ambient:"dark",lights:[{position:p(.35,.5),brightFeet:20,dimFeet:40}]});
  assert.equal(lit.markers().playerDoors.doors.length,1);
  const off=setup({enabled:false,ambient:"dark",walls:[{a:p(.42,0),b:p(.42,1)}]});
  assert.equal(off.markers().playerDoors.doors.length,1);
});
test("only the owning connection and hero or owned companion in reach may act",()=>{
  for(const opts of [{owner:"Other"},{heroX:.2},{unreadable:true},{selected:"not-hero"}]){
    const h=setup(opts);assert.equal(h.action(),undefined);assert.deepEqual(h.events,[]);
  }
  const h=setup();
  for(const extra of [{connection:"bad"},{map:other},{tokenId:"other-token"},{id:"unknown"},{state:"toggle"}]){
    assert.equal(h.action(extra),undefined);assert.deepEqual(h.events,[]);
  }
  assert.equal(h.action({},"Other"),undefined);assert.deepEqual(h.events,[]);
  const companion=setup({heroX:.2,companion:true});
  assert.equal(companion.markers().playerDoors.doors[0].tokenId,"comp-token");
  companion.action({tokenId:"comp-token"});assert.equal(companion.saved().vision.doors[0].state,"open");
  const remote=setup({heroX:.2,tokens:[{id:"remote",sheetId:"comp",map:other,x:.35,y:.5,size:1}]});
  remote.action({tokenId:"remote"});assert.deepEqual(remote.events,[]);
});
test("locked doors reply privately while secret doors and unknown ids are indistinguishable",()=>{
  const locked=setup({doors:[{...door,locked:true}]});
  assert.deepEqual(locked.action(),{message:"This door is locked."});assert.deepEqual(locked.events,[]);
  const secret=setup({doors:[{...door,secret:true}]});
  assert.deepEqual(secret.markers(),{});assert.equal(secret.action(),secret.action({id:"missing"}));assert.deepEqual(secret.events,[]);
  const far=setup({doors:[{...door,locked:true}],heroX:.2});
  assert.equal(far.action(),undefined);assert.deepEqual(far.events,[]);
});
test("opening and closing update the saved door and refresh all views; same state is inert",()=>{
  const h=setup({enabled:true});
  h.action();assert.equal(h.saved().vision.doors[0].state,"open");
  assert.deepEqual(h.events,["save","refresh","catalog",[{type:"mapConfiguration"},true],"state"]);
  assert.equal(h.markers().playerDoors.doors[0].state,"open");
  assert.equal(V.lineOfSight(h.saved().vision,p(.35,.5),p(.65,.5)),true);
  assert.equal(Movement.blocked({config:h.saved().vision,grid,from:p(.35,.5),to:p(.65,.5)}).blocked,false);
  h.events.length=0;h.action();assert.deepEqual(h.events,[]);
  h.action({state:"closed"});assert.equal(h.saved().vision.doors[0].state,"closed");
  assert.equal(V.lineOfSight(h.saved().vision,p(.35,.5),p(.65,.5)),false);
  assert.equal(Movement.blocked({config:h.saved().vision,grid,from:p(.35,.5),to:p(.65,.5)}).blocked,true);
});
test("closing through even a hidden token is refused privately, other rooms do not count",()=>{
  const occupant={id:"monster",map,x:.5,y:.5,size:1,hidden:true};
  const h=setup({doors:[{...door,state:"open"}],tokens:[occupant]});
  assert.deepEqual(h.action({state:"closed"}),{message:"The doorway is occupied."});assert.deepEqual(h.events,[]);
  const otherRoom=setup({doors:[{...door,state:"open"}],tokens:[{...occupant,map:other}]});
  otherRoom.action({state:"closed"});assert.equal(otherRoom.saved().vision.doors[0].state,"closed");
});
test("player door markers are room scoped and clickable only with an authorized token",()=>{
  const h=setup({heroX:.2});assert.equal(h.markers().playerDoors.doors[0].tokenId,undefined);
  h.c.dm=true;assert.deepEqual(h.markers(),{});
  assert.match(client,/marker.disabled=!d.tokenId/);
  assert.match(client,/data.map!==viewMap\(\)/);
  assert.match(client,/type:"playerDoor",connection,map:data.map/);
  assert.match(source,/case "playerDoor": \{ if\(!dm\)return playerDoorAction/);
  assert.match(source,/if \(!mapDM\(req\)\) \{ res.writeHead\(403\)/);
});
