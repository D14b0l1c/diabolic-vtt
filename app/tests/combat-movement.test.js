"use strict";
const test=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path");
const Combat=require("../engine/combat-movement"),Terrain=require("../engine/terrain"),TerrainCost=require("../engine/terrain-cost"),Movement=require("../engine/movement"),Grid=require("../engine/map-grid");
const source=fs.readFileSync(path.join(__dirname,"../server.js"),"utf8");
const p=(x,y)=>({x,y}),map="/map-uploads/room.png",other="/map-uploads/other.png";
function between(a,b){const i=source.indexOf(a),j=source.indexOf(b,i+a.length);assert.ok(i>=0&&j>i,a);return source.slice(i,j);}
function fixture({speed=30,role,companion=false,waiting=false,combat=true,terrain=[],walls=[],warnings=[],noGrid=false}={}){
 const hero={id:"hero",owner:"Mover",speed},sheet=companion?{id:"companion",role:"npc",speed}:hero;
 if(role)sheet.role=role;
 const token={id:"token",map,kind:companion?"npc":"player",sheetId:sheet.id,size:1,x:.1,y:.5};
 const foe={id:"foe",map,x:.9,y:.9,size:1},entry={tokenId:token.id},next={tokenId:foe.id};
 const tracker={round:1,turn:0,order:[entry,next],waiting},state={tokens:[token,foe],sheets:companion?[hero,sheet]:[sheet],grid:{[map]:10,[other]:10},init:combat?{[map]:tracker}:{}};
 const ledger=Combat.create(),broadcasts=[],owner=t=>companion&&t===token?"Mover":null;
 const saved={vision:{ambient:"bright",walls,doors:[],windows:[],lights:[]},terrain};
 const within=source.split("\n").find(s=>s.startsWith("function within("));
 const act=new Function("state","Movement","Terrain","TerrainCost","combatMovement","resolvedMapConfig","catalog","placementGrid","companionOwner","broadcastState","clean",
 within+"\n"+between("function playerMoveBlocked(","// ---------- actions ----------")+"\n"+
 'function act(a){const who=clean(a.who),dm=a.role==="dm";let reply;switch(a.type){'+between('    case "move": {','    case "update": {')+'}broadcastState();return reply;}return act;')(
 state,Movement,Terrain,TerrainCost,ledger,()=>({configuration:saved,warnings}),()=>({maps:[{url:map,width:1000,height:1000,cols:10},{url:other,width:1000,height:1000,cols:10}]}),
 (room,cols)=>noGrid?null:Grid.createGrid(room.width,room.height,cols),owner,()=>{ledger.reconcile(state);broadcasts.push(JSON.stringify(state));},v=>v);
 const move=(x,y=.5,who="Mover",role="player")=>act({type:"move",id:token.id,who,role,x,y});
 return {state,token,sheet,tracker,entry,next,ledger,owner,move,broadcasts,act};
}
test("ordinary active moves accumulate silently until exceeding speed, then warn privately only after another thirty feet",()=>{
 const h=fixture();
 assert.equal(h.move(.3),undefined);assert.equal(h.move(.7),undefined);
 assert.deepEqual(h.move(.8),{message:"You have moved 35 feet this turn. That is 5 more than your 30."});
 assert.equal(h.move(.9),undefined);
 assert.equal(h.token.x,.9);assert.equal(h.move(.9),undefined);
 assert.equal(h.move(.5),undefined);
 assert.deepEqual(h.move(.4),{message:"You have moved 65 feet this turn. That is 35 more than your 30."});
 assert.equal(h.move(.3),undefined);
 for(const raw of h.broadcasts)assert.doesNotMatch(raw,/You have moved|costFeet|combatMovement/);
 assert.doesNotMatch(JSON.stringify(h.state),/You have moved|costFeet|combatMovement/);
});
test("difficult ground doubles only the covered distance and combines advice and allowance in one line",()=>{
 const terrain=[{points:[p(.3,.4),p(.5,.4),p(.5,.6),p(.3,.6)],difficultTerrain:true,obscured:false,hazard:false}];
 const h=fixture({terrain});
 assert.equal(h.move(.2),undefined);
 assert.deepEqual(h.move(.6),{message:"You moved 20 feet (30 feet of movement through difficult terrain); this ground is difficult terrain; you have moved 35 feet this turn. That is 5 more than your 30."});
 assert.equal(h.token.x,.6);
});
test("outside combat, waiting, out of turn, DM and another player's hero are not counted",()=>{
 for(const options of [{combat:false},{waiting:true}]){
  const h=fixture(options);assert.equal(h.move(.9),undefined);
 }
 const h=fixture();h.tracker.turn=1;
 assert.equal(h.move(.9),undefined);h.tracker.turn=0;h.ledger.reconcile(h.state);
 assert.equal(h.move(.5),undefined);
 assert.equal(h.move(.9,.5,"Mover","dm"),undefined);
 assert.equal(h.move(.7,.5,"Other"),undefined); // legacy movement permission unchanged
 assert.deepEqual(h.move(.4),{message:"You have moved 35 feet this turn. That is 5 more than your 30."});
});
test("wall refusals and unavailable estimates do not consume allowance",()=>{
 const h=fixture({walls:[{a:p(.5,0),b:p(.5,1)}]});
 assert.deepEqual(h.move(.9),{message:"A wall is in the way."});assert.equal(h.token.x,.1);
 assert.equal(h.move(.3),undefined);assert.equal(h.move(.1),undefined);assert.equal(h.move(.3),undefined);
 assert.deepEqual(h.move(.4),{message:"You have moved 35 feet this turn. That is 5 more than your 30."});
 for(const options of [{warnings:["bad"]},{noGrid:true}]){const h=fixture(options);assert.equal(h.move(.9),undefined);assert.equal(h.token.x,.9);}
});
test("turn transitions, round transitions, restarted fights, end and room transfer discard the old total",()=>{
 for(const transition of [
  h=>{h.tracker.turn=1;h.ledger.reconcile(h.state);h.tracker.turn=0;},
  h=>{h.tracker.round++;},
  h=>{h.state.init[map]={...h.tracker,order:[h.entry,h.next]};},
  h=>{delete h.state.init[map];h.ledger.reconcile(h.state);h.state.init[map]=h.tracker;},
  h=>{h.token.map=other;h.ledger.reconcile(h.state);h.token.map=map;}
 ]){
  const h=fixture();assert.equal(h.move(.7),undefined);transition(h);h.ledger.reconcile(h.state);
  assert.equal(h.move(.1),undefined);assert.deepEqual(h.move(.2),{message:"You have moved 35 feet this turn. That is 5 more than your 30."});
 }
});
test("reordering initiative without changing active entry retains the allowance; rooms are independent",()=>{
 const h=fixture();h.move(.7);h.tracker.order.reverse();h.tracker.turn=1;h.ledger.reconcile(h.state);
 assert.deepEqual(h.move(.8),{message:"You have moved 35 feet this turn. That is 5 more than your 30."});
 const t={...h.token,id:"other-token",map:other,x:.1};h.state.tokens.push(t);
 h.state.init[other]={round:1,turn:0,order:[{tokenId:t.id}]};
 assert.equal(h.ledger.add(h.state,t,"Mover",h.owner,30),null);
 assert.equal(h.ledger.add(h.state,t,"Mover",h.owner,5),"You have moved 35 feet this turn. That is 5 more than your 30.");
 assert.equal(h.move(.9),undefined);
});
test("hero default speed and zero speed; companions use their own speed or are untracked",()=>{
 const defaulted=fixture();delete defaulted.sheet.speed;assert.deepEqual(defaulted.move(.8),{message:"You have moved 35 feet this turn. That is 5 more than your 30."});
 const zero=fixture({speed:0});assert.deepEqual(zero.move(.2),{message:"You have moved 5 feet this turn. That is 5 more than your 0."});
 const c=fixture({companion:true,speed:10});assert.deepEqual(c.move(.4),{message:"You have moved 15 feet this turn. That is 5 more than your 10."});
 const missing=fixture({companion:true});delete missing.sheet.speed;assert.equal(missing.move(.9),undefined);
 const other=fixture({companion:true,speed:10});assert.equal(other.move(.9,.5,"Other"),undefined);assert.equal(other.token.x,.1);
});
test("HTTP action response is the only movement allowance disclosure",()=>{
 const h=fixture({speed:10}),route=between('  if (p === "/api/action"','  if (p === "/api/hero-preview"');
 const dispatch=new Function("p","req","res","act","body",route);
 const response=()=>({status:null,data:null,writeHead(status){this.status=status;},end(data){this.data=data;}});
 const mover=response(),other=response();
 dispatch("/api/action",{method:"POST"},mover,h.act,(req,res,limit,cb)=>cb(JSON.stringify({type:"move",id:"token",who:"Mover",role:"player",x:.4,y:.5})));
 assert.equal(mover.status,200);assert.deepEqual(JSON.parse(mover.data),{message:"You have moved 15 feet this turn. That is 5 more than your 10."});
 assert.equal(other.data,null);assert.ok(h.broadcasts.every(raw=>!raw.includes("You have moved")));
 assert.match(source,/function broadcastState\(\) \{ if\(typeof combatMovement!=="undefined"\)combatMovement.reconcile\(state\)/);
});

test("warning interval uses exact weighted feet, skips intermediate moves and resets next turn",()=>{
 const h=fixture(),add=n=>h.ledger.add(h.state,h.token,"Mover",h.owner,n);
 assert.equal(add(30),null);
 assert.equal(add(.25),"You have moved 31 feet this turn. That is 1 more than your 30.");
 assert.equal(add(29.75),null);
 assert.equal(add(.25),"You have moved 61 feet this turn. That is 31 more than your 30.");
 assert.equal(add(65),"You have moved 126 feet this turn. That is 96 more than your 30.");
 assert.equal(add(5),null);
 h.tracker.round++;h.ledger.reconcile(h.state);
 assert.equal(add(31),"You have moved 31 feet this turn. That is 1 more than your 30.");
});
test("saved exact movement and warning checkpoint survive a restart; stale records do not",()=>{
 const h=fixture(),add=n=>h.ledger.add(h.state,h.token,"Mover",h.owner,n);
 assert.equal(add(35.25),"You have moved 36 feet this turn. That is 6 more than your 30.");
 assert.equal(add(10),null);
 const saved=JSON.parse(JSON.stringify(h.ledger.snapshot(h.state)));
 const state=JSON.parse(JSON.stringify(h.state)),token=state.tokens[0],ledger=Combat.create();
 ledger.restore(state,saved);
 assert.equal(ledger.remaining(state,token,"Mover",()=>null),0);
 assert.equal(ledger.add(state,token,"Mover",()=>null,19.75),null);
 assert.equal(ledger.add(state,token,"Mover",()=>null,.25),"You have moved 66 feet this turn. That is 36 more than your 30.");
 assert.equal(ledger.snapshot(state)[0].feet,65.25);
 state.init[map].round++;ledger.reconcile(state);
 assert.equal(ledger.remaining(state,token,"Mover",()=>null),30);
});
test("legacy or mismatched saved turn is unknown until initiative advances",()=>{
 const h=fixture();
 for(const saved of [undefined,[],[{map,tokenId:"other",round:1,feet:10,warnedAt:null}]]){
  const state=JSON.parse(JSON.stringify(h.state)),token=state.tokens[0],ledger=Combat.create();
  ledger.restore(state,saved);
  assert.equal(ledger.remaining(state,token,"Mover",()=>null),null);
  assert.equal(ledger.add(state,token,"Mover",()=>null,100),null);
  assert.deepEqual(ledger.snapshot(state),[]);
  state.init[map].round++;ledger.reconcile(state);
  assert.equal(ledger.remaining(state,token,"Mover",()=>null),30);
 }
});
