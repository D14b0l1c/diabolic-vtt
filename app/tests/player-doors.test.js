"use strict";
const test=require("node:test"),assert=require("node:assert/strict");
const fs=require("node:fs"),path=require("node:path"),crypto=require("node:crypto");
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
test("closing requires positive interior overlap, not edge or corner contact",()=>{
  assert.equal(D.occupied(door,[token(.4,.3,2)],grid),false);
  assert.equal(D.occupied(door,[token(.45,.5)],grid),false);
  assert.equal(D.occupied(door,[token(.451,.5)],grid),true);
  assert.equal(D.occupied(door,[token(.39,.3,2)],grid),false);
  assert.equal(D.occupied(door,[token(.5,.5)],grid),true);
});
function setup({doors=[door],walls=[],ambient="bright",lights=[],enabled=false,failed=false,hidden=false,heroX=.35,features=null,owner="Mover",selected="hero",tokens=[],companion=false,unreadable=false,unseen=[]}={}){
  const hero={id:"hero",owner,room:map},npc={id:"comp",role:"npc",companionOf:"hero",room:map};
  const state={map,sheets:[hero,npc],tokens:[{id:"hero-token",sheetId:hero.id,map,x:heroX,y:.5,size:1},...tokens],grid:{[map]:10},visionEnabled:{[map]:enabled}};
  if(companion)state.tokens.push({id:"comp-token",sheetId:npc.id,map,x:.35,y:.5,size:1});
  const c={id:"connection",name:"Mover",heroId:selected,dm:false},clients=new Set([c]),events=[];
  let saved=C.validateEnvelope({version:1,map,vision:{ambient,walls,doors,windows:[],lights},doorIds:doors.map((_,i)=>"door-"+i),lightIds:lights.map((_,i)=>"light-"+i)});
  const resolve=()=>({configuration:saved,warnings:unreadable?["bad setup"]:[]});
  const vision=()=>failed?{failed:true}:{config:saved.vision,grid,engine:Runtime.prepare(saved.vision,grid)};
  const api=new Function("state","clients","crypto","sightFor","DoorInteraction","resolvedMapConfig","catalog","placementGrid","companionOwner","companionHero","carriedVision","mapVision","inHiddenArea","areasFor","darkvisionFeet","mapGridText","writeMapConfiguration","checkedMapSave","mapConfigChanged","broadcastCatalog","broadcast","broadcastState","MANIFEST",
    between("function doorHero(","function viewFor(")+"\nreturn {playerDoorsFor,playerDoorAction,doorHandle};")(
    state,clients,crypto,()=>({unseen:new Set(unseen)}),D,resolve,()=>({maps:[{url:map,width:1000,height:1000,cols:10}]}),(r,n)=>Grid.createGrid(r.width,r.height,n),
    t=>t.sheetId===npc.id?hero.owner:null,s=>s===npc?hero:null,(url,v)=>v,vision,()=>hidden,()=>null,()=>0,()=>"",
    (url,next)=>{saved=C.validateEnvelope(next,url);events.push("save");},(url,next)=>C.validateEnvelope(next,url),
    ()=>events.push("refresh"),()=>events.push("catalog"),(msg,dmOnly)=>events.push([msg,dmOnly]),()=>events.push("state"),features&&{features});
  const action=(extra={},who="Mover")=>api.playerDoorAction({connection:c.id,map,handle:api.doorHandle(map,"door-0"),tokenId:"hero-token",state:"open",...extra},who);
  return {c,state,events,action,markers:()=>api.playerDoorsFor(c),saved:()=>saved,handle:(url,id)=>api.doorHandle(url,id)};
}
test("visible nonsecret doors only expose midpoint, state, opaque handle and an eligible token",()=>{
  const h=setup({doors:[door,{...door,a:p(.8,.4),b:p(.8,.6),locked:true},{...door,a:p(.2,.4),b:p(.2,.6),secret:true}]});
  assert.deepEqual(h.markers(),{playerDoors:{map,markers:[{handle:h.handle(map,"door-0"),x:.5,y:.5,state:"closed",tokenId:"hero-token"},{handle:h.handle(map,"door-1"),x:.8,y:.5,state:"closed"}]}});
  assert.ok(!JSON.stringify(h.markers()).includes("secret"));
  assert.ok(!JSON.stringify(h.markers()).includes("locked"));
});
test("a campaign with its doors switched off shows them to the players, with nothing to open them with",()=>{
  assert.equal(setup({features:{interactiveDoors:true}}).markers().playerDoors.markers[0].tokenId,"hero-token");
  const off=setup({features:{interactiveDoors:false}}).markers().playerDoors.markers;
  assert.equal(off.length,1);assert.equal(off[0].tokenId,undefined);
});
test("vision on withholds doors behind walls, in darkness or hidden by the DM, and fails closed",()=>{
  for(const opts of [{walls:[{a:p(.42,0),b:p(.42,1)}]},{ambient:"dark"},{hidden:true},{failed:true}]){
    const h=setup({enabled:true,...opts});
    assert.deepEqual(h.markers(),{});assert.equal(h.action(),undefined);assert.deepEqual(h.events,[]);
  }
  const h=setup({enabled:true});assert.equal(h.markers().playerDoors.markers.length,1);
  const lit=setup({enabled:true,ambient:"dark",lights:[{position:p(.35,.5),brightFeet:20,dimFeet:40}]});
  assert.equal(lit.markers().playerDoors.markers.length,1);
  const off=setup({enabled:false,ambient:"dark",walls:[{a:p(.42,0),b:p(.42,1)}]});
  assert.equal(off.markers().playerDoors.markers.length,1);
});
test("only the owning connection and hero or owned companion in reach may act",()=>{
  for(const opts of [{owner:"Other"},{heroX:.2},{unreadable:true},{selected:"not-hero"}]){
    const h=setup(opts);assert.equal(h.action(),undefined);assert.deepEqual(h.events,[]);
  }
  const h=setup();
  for(const extra of [{connection:"bad"},{map:other},{tokenId:"other-token"},{handle:"unknown"},{state:"toggle"}]){
    assert.equal(h.action(extra),undefined);assert.deepEqual(h.events,[]);
  }
  assert.equal(h.action({},"Other"),undefined);assert.deepEqual(h.events,[]);
  const companion=setup({heroX:.2,companion:true});
  assert.equal(companion.markers().playerDoors.markers[0].tokenId,"comp-token");
  companion.action({tokenId:"comp-token"});assert.equal(companion.saved().vision.doors[0].state,"open");
  const remote=setup({heroX:.2,tokens:[{id:"remote",sheetId:"comp",map:other,x:.35,y:.5,size:1}]});
  remote.action({tokenId:"remote"});assert.deepEqual(remote.events,[]);
});
test("locked doors reply privately while secret doors and unknown ids are indistinguishable",()=>{
  const locked=setup({doors:[{...door,locked:true}]});
  assert.deepEqual(locked.action(),{message:"This door is locked."});assert.deepEqual(locked.events,[]);
  const secret=setup({doors:[{...door,secret:true}]});
  assert.deepEqual(secret.markers(),{});assert.equal(secret.action(),secret.action({handle:"missing"}));assert.deepEqual(secret.events,[]);
  const far=setup({doors:[{...door,locked:true}],heroX:.2});
  assert.equal(far.action(),undefined);assert.deepEqual(far.events,[]);
});
test("opening and closing update the saved door and refresh all views; same state is inert",()=>{
  const h=setup({enabled:true});
  h.action();assert.equal(h.saved().vision.doors[0].state,"open");
  assert.deepEqual(h.events,["save","refresh","catalog",[{type:"mapConfiguration"},true],"state"]);
  assert.equal(h.markers().playerDoors.markers[0].state,"open");
  assert.equal(V.lineOfSight(h.saved().vision,p(.35,.5),p(.65,.5)),true);
  assert.equal(Movement.blocked({config:h.saved().vision,grid,from:p(.35,.5),to:p(.65,.5)}).blocked,false);
  h.events.length=0;h.action();assert.deepEqual(h.events,[]);
  h.action({state:"closed"});assert.equal(h.saved().vision.doors[0].state,"closed");
  assert.equal(V.lineOfSight(h.saved().vision,p(.35,.5),p(.65,.5)),false);
  assert.equal(Movement.blocked({config:h.saved().vision,grid,from:p(.35,.5),to:p(.65,.5)}).blocked,true);
});
test("closing ignores hidden and unseen tokens but refuses visible interior occupancy",()=>{
  const occupant={id:"monster",map,x:.5,y:.5,size:1,hidden:true};
  const h=setup({doors:[{...door,state:"open"}],tokens:[occupant]});
  h.action({state:"closed"});assert.equal(h.saved().vision.doors[0].state,"closed");
  const visible=setup({doors:[{...door,state:"open"}],tokens:[{...occupant,hidden:false}]});
  assert.deepEqual(visible.action({state:"closed"}),{message:"The doorway is occupied."});assert.deepEqual(visible.events,[]);
  const unseen=setup({doors:[{...door,state:"open"}],tokens:[{...occupant,hidden:false}],unseen:["monster"]});
  unseen.action({state:"closed"});assert.equal(unseen.saved().vision.doors[0].state,"closed");
  const adjacent=setup({doors:[{...door,state:"open"}],heroX:.45});
  adjacent.action({state:"closed"});assert.equal(adjacent.saved().vision.doors[0].state,"closed");
  const otherRoom=setup({doors:[{...door,state:"open"}],tokens:[{...occupant,map:other}]});
  otherRoom.action({state:"closed"});assert.equal(otherRoom.saved().vision.doors[0].state,"closed");
});
test("player door markers are room scoped and clickable only with an authorized token",()=>{
  const h=setup({heroX:.2});assert.equal(h.markers().playerDoors.markers[0].tokenId,undefined);
  h.c.dm=true;assert.deepEqual(h.markers(),{});
  assert.match(client,/marker.disabled=!d.tokenId/);
  assert.match(client,/data.map!==viewMap\(\)/);
  assert.match(client,/type:"playerDoor",connection,map:data.map/);
  assert.match(source,/case "playerDoor": \{ if\(!dm\)return playerDoorAction/);
  assert.match(source,/if \(!mapDM\(req\)\) return fail\(res, 403, "DM_REQUIRED"/);
});

test("handles are opaque, room scoped and saved ids cannot be submitted",()=>{
  const h=setup(),handle=h.markers().playerDoors.markers[0].handle;
  assert.match(handle,/^[a-f0-9]{32}$/);
  assert.notEqual(handle,h.handle(other,"door-0"));
  assert.doesNotMatch(JSON.stringify(h.markers()),/"(walls|doors|windows|lights|doorIds|lightIds|brightFeet|dimFeet|position|vision|configuration|locked|secret)"|door-0/);
  h.action({handle:"door-0"});h.action({handle:h.handle(other,"door-0")});assert.deepEqual(h.events,[]);
});
test("table view sees markers but cannot act without selecting its own hero",()=>{
  for(const selected of ["","missing"]){
    const h=setup({selected,enabled:true});
    assert.equal(h.markers().playerDoors.markers.length,1);
    assert.equal(h.markers().playerDoors.markers[0].tokenId,undefined);
    h.action();assert.deepEqual(h.events,[]);
  }
  const other=setup({owner:"Other",enabled:true});
  assert.equal(other.markers().playerDoors.markers[0].tokenId,undefined);
  other.action();assert.deepEqual(other.events,[]);
});
test("hero selection retains original broadcast guard and marker refresh is explicit",()=>{
  const player=fs.readFileSync(path.join(__dirname,"../client/player.js"),"utf8");
  const playing=between('case "playing":','// ----- expedition groups');
  assert.match(playing,/if \(maps.size\) \{ explore\(maps\); send\(c,/);
  assert.match(player,/type:"playerDoorMarkers",connection:screen/);
  assert.match(source,/case "playerDoorMarkers":/);
});

test("marker-only refresh sends changed projections only, including removal, without a state broadcast",()=>{
  const one={name:"One",heroId:"hero"},two={name:"Two"},dm={dm:true},away={heroId:"away"};
  const state={map,sheets:[{id:"hero",room:map},{id:"away",room:other}]},clients=[one,two,dm,away],sent=[];
  const projections=new Map([[one,{}],[two,{}]]);
  const api=new Function("state","clients","viewedRoom","playerDoorsFor","send",
    between("function doorMarkerSnapshot(","function playerDoorAction(")+"\nreturn {doorMarkerSnapshot,refreshDoorMarkers};")(
    state,clients,c=>(state.sheets.find(h=>h.id===c.heroId)||{}).room||state.map,c=>projections.get(c)||{},(c,msg)=>sent.push([c,msg]));
  const change=next=>{const before=api.doorMarkerSnapshot([map]);projections.set(one,next);api.refreshDoorMarkers(before);};
  const marker=state=>({playerDoors:{map,markers:[{handle:"0123456789abcdef0123456789abcdef",x:.5,y:.5,state}]}});
  change({});assert.deepEqual(sent,[]);
  change(marker("closed"));assert.deepEqual(sent.pop(),[one,{type:"playerDoorMarkers",...marker("closed")}]);
  change(marker("open"));assert.deepEqual(sent.pop(),[one,{type:"playerDoorMarkers",...marker("open")}]);
  change(marker("open"));assert.deepEqual(sent,[]);
  change({});assert.deepEqual(sent.pop(),[one,{type:"playerDoorMarkers"}]);assert.deepEqual(sent,[]);
});
test("setup save clear and restore share the marker refresh path; imports refresh only after apply",()=>{
  const route=between('  if (p === "/api/map-configuration"','  if (p === "/api/map-setups/export"');
  const imports=between('  if (p === "/api/map-setups/import"','  if (p === "/api/map-manage"');
  assert.match(route,/doorMarkerSnapshot\(\[a\?\.url\]\)/);
  assert.match(route,/mapConfigAction\(a\)/);
  assert.match(route,/if\(was \|\| visionMaps\(\).has\(a.url\)\) broadcastState\(\);\s*else refreshDoorMarkers\(markers\)/);
  assert.match(imports,/const markers=write\?doorMarkerSnapshot/);
  assert.match(imports,/if\(!write\) return;/);
  assert.match(imports,/else refreshDoorMarkers\(markers\)/);
  assert.match(client,/m.type === "playerDoorMarkers"/);
  assert.match(client,/delete state.playerDoors;\s*if\(m.playerDoors\)state.playerDoors=m.playerDoors;/);
});
