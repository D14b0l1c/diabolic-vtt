"use strict";
const test=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path");
const Terrain=require("../engine/terrain"),TerrainCost=require("../engine/terrain-cost"),Movement=require("../engine/movement"),Grid=require("../engine/map-grid");
const source=fs.readFileSync(path.join(__dirname,"../server.js"),"utf8");
const p=(x,y)=>({x,y}),map="/map-uploads/room.png";
const area=(label,x=.4,w=.2)=>({points:[p(x,.4),p(x+w,.4),p(x+w,.6),p(x,.6)],difficultTerrain:false,obscured:false,hazard:true,...(label?{label}:{})});
function between(a,b){const i=source.indexOf(a),j=source.indexOf(b,i+a.length);assert.ok(i>=0&&j>i,a);return source.slice(i,j);}
function setup({areas=[area("Rubble pit")],from=.1,hidden=false,walls=[],kind="player",warnings=[],noGrid=false}={}){
 const token={id:"hero",sheetId:"sheet",name:"Hero name",kind,map,x:from,y:.5,size:1,hidden};
 const state={tokens:[token],sheets:[{id:"sheet",hp:20}],grid:{[map]:10},chat:[],groups:[],init:{}};
 const clients=[{dm:true,name:"DM1"},{dm:true,name:"DM2"},{dm:false,name:"Mover"},{dm:false,name:"Other"},{dm:false,name:"DM1"}],sent=[];
 const chatApi=new Function("state","clients","send","chatNamed","visionMaps","sightFor","chatFor",between("function canSee(","// A line the server writes")+between("function chat(entry, named, met)","function channel(")+"\nreturn {chat,chatHistory};")(
 state,clients,(c,msg)=>sent.push([c,msg]),new WeakMap(),()=>null,()=>null,e=>e);
 const within=source.split("\n").find(s=>s.startsWith("function within("));
 const config={vision:{ambient:"bright",walls,doors:[],windows:[],lights:[]},terrain:areas};
 const act=new Function("state","Terrain","TerrainCost","Movement","resolvedMapConfig","catalog","placementGrid","companionOwner","chat","broadcastState","clean",
 within+"\n"+between("function playerMoveBlocked(","// ---------- actions ----------")+
 '\nfunction act(a){const who=clean(a.who),dm=a.role==="dm";let reply;switch(a.type){'+between('    case "move": {','    case "update": {')+'}broadcastState();return reply;}return act;')(
 state,Terrain,TerrainCost,Movement,()=>({configuration:config,warnings}),()=>({maps:[{url:map,width:1000,height:1000,cols:10}]}),
 (room,cols)=>noGrid?null:Grid.createGrid(room.width,room.height,cols),()=>kind==="npc"?"Mover":null,chatApi.chat,()=>{},v=>v);
 return {token,state,clients,sent,history:c=>chatApi.chatHistory(c,null),move:(x,role="player",who="Mover")=>act({type:"move",id:"hero",role,who,x,y:.5})};
}
test("hazard destination and crossing send one prompt to every DM and retain only the old mover advice",()=>{
 for(const x of [.5,.9]){
  const h=setup();const reply=h.move(x);
  assert.deepEqual(reply,{message:"You moved "+(x===.5?20:40)+" feet; this ground is hazardous."});
  assert.equal(h.token.x,x);assert.equal(h.state.sheets[0].hp,20);
  assert.equal(h.sent.length,2);
  for(const [c,msg] of h.sent){assert.equal(c.dm,true);assert.equal(msg.type,"chat");assert.equal(msg.entry.text,"Hero name entered a hazard: Rubble pit. Call for a save if you wish.");assert.equal(msg.entry.secret,true);assert.equal(msg.entry.roll,undefined);assert.equal(msg.entry.who,undefined);}
  for(const c of h.clients){assert.equal(h.history(c).length,c.dm?1:0);if(!c.dm)assert.doesNotMatch(JSON.stringify(h.history(c)),/Rubble pit/);}
  assert.doesNotMatch(JSON.stringify(reply),/Rubble pit/);
 }
});
test("several hazards including unnamed and duplicate labels produce a single line",()=>{
 const h=setup({areas:[area("Rubble pit",.2,.1),area("Rubble pit",.4,.1),area("Fire",.6,.1),area(null,.8,.05)]});
 h.move(.95);assert.equal(h.state.chat.length,1);assert.equal(h.state.chat[0].text,"Hero name entered a hazard: Rubble pit, Fire, Unnamed hazard. Call for a save if you wish.");
});
test("no prompt for leaving alone, a stationary token, hidden token, DM move, blocked move or unauthorized companion move",()=>{
 for(const [options,x,role,who] of [
 [{from:.5},.9,"player","Mover"],[{from:.5},.5,"player","Mover"],
 [{hidden:true},.9,"player","Mover"],[{},.9,"dm","Mover"],
 [{walls:[{a:p(.3,0),b:p(.3,1)}]},.9,"player","Mover"],[{kind:"npc"},.9,"player","Other"],
 [{warnings:["bad"]},.9,"player","Mover"],[{noGrid:true},.9,"player","Mover"],
 [{areas:[{...area("Not a hazard"),hazard:false,obscured:true}]},.9,"player","Mover"]
 ]){const h=setup(options);h.move(x,role,who);assert.deepEqual(h.sent,[]);assert.deepEqual(h.state.chat,[]);}
});
test("movement within a hazard is silent; leaving and re-entering prompts again, initiative does not",()=>{
 const h=setup({from:.45});assert.equal(h.move(.55),undefined);assert.equal(h.state.chat.length,0);
 assert.equal(h.move(.9),undefined);assert.equal(h.state.chat.length,0);
 assert.match(h.move(.55).message,/this ground is hazardous\./);
 assert.equal(h.state.chat.length,1);assert.equal(h.move(.5),undefined);assert.equal(h.state.chat.length,1);
 const initiative=between('    case "initRoll":','    // take the defeated');
 assert.doesNotMatch(initiative,/promptHazards|entered a hazard/);
});
