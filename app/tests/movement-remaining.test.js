"use strict";
const test=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path");
const Combat=require("../engine/combat-movement");
const source=fs.readFileSync(path.join(__dirname,"../server.js"),"utf8"),client=fs.readFileSync(path.join(__dirname,"../client/initiative.js"),"utf8");
const map="/map-uploads/room.png",other="/map-uploads/other.png";
function setup({companion=false,speed=30}={}){
 const hero={id:"hero",owner:"Mover",room:map,speed:30},sheet=companion?{id:"comp",role:"npc",companionOf:hero.id,speed}:hero;
 if(!companion)hero.speed=speed;
 const token={id:"token",sheetId:sheet.id,kind:companion?"npc":"player",map};
 const entry={tokenId:token.id},tracker={round:1,turn:0,order:[entry]},state={map,sheets:companion?[hero,sheet]:[hero],tokens:[token],init:{[map]:tracker}};
 const c={id:"screen",name:"Mover",heroId:hero.id,dm:false},clients=[c],ledger=Combat.create();
 const owner=t=>companion&&t===token?hero.owner:null;
 const a=source.indexOf('    case "initMovementRemaining":'),b=source.indexOf('    case "initDone":',a);
 assert.ok(a>=0&&b>a);
 const act=new Function("state","clientsForDoor","doorHero","companionHero","companionOwner","combatMovement",
 'return function(a,who="Mover",dm=false){switch(a.type){'+source.slice(a,b)+'}}')(
 state,(id,who)=>clients.find(c=>!c.dm&&c.id===id&&c.name===who),c=>state.sheets.find(s=>s.id===c.heroId&&!s.role),s=>s===sheet&&companion?hero:null,owner,ledger);
 const request={type:"initMovementRemaining",connection:c.id,map,tokenId:token.id};
 return {state,hero,sheet,token,tracker,c,ledger,owner,act,request,ask:(extra={},who="Mover",dm=false)=>act({...request,...extra},who,dm),add:feet=>ledger.add(state,token,"Mover",owner,feet)};
}
const line=feet=>({message:"You have "+feet+" feet of movement left this turn."});
test("remaining movement is on demand, includes the existing weighted cost, and never spends movement",()=>{
 const h=setup();assert.deepEqual(h.ask(),line(30));
 h.add(15);assert.deepEqual(h.ask(),line(15));assert.deepEqual(h.ask(),line(15));
 h.add(12.345);assert.deepEqual(h.ask(),line(3));
 h.add(10);assert.deepEqual(h.ask(),line(0));assert.equal(h.tracker.round,1);assert.equal(h.tracker.turn,0);
});
test("new turns and restarted fights report the full allowance",()=>{
 const h=setup();h.add(20);h.tracker.round++;assert.deepEqual(h.ask(),line(30));
 h.state.init[map]={...h.tracker,order:[{tokenId:h.token.id}]};assert.deepEqual(h.ask(),line(30));
 delete h.state.init[map];assert.equal(h.ask(),undefined);
});
test("no answer for wrong room, token, owner, connection, DM, hidden token, table or waiting turn",()=>{
 const h=setup();
 for(const extra of [{map:other},{tokenId:"other"},{connection:"wrong"}])assert.equal(h.ask(extra),undefined);
 assert.equal(h.ask({},"Other"),undefined);assert.equal(h.ask({},"Mover",true),undefined);
 h.c.heroId=null;assert.equal(h.ask(),undefined);h.c.heroId=h.hero.id;
 h.hero.owner="Other";assert.equal(h.ask(),undefined);h.hero.owner="Mover";
 h.token.hidden=true;assert.equal(h.ask(),undefined);h.token.hidden=false;
 h.tracker.waiting=true;assert.equal(h.ask(),undefined);h.tracker.waiting=false;
 h.tracker.order.push({tokenId:"other"});h.tracker.turn=1;assert.equal(h.ask(),undefined);
});
test("owned companion uses its own valid speed and cannot query another hero's turn",()=>{
 const h=setup({companion:true,speed:15});h.add(5);assert.deepEqual(h.ask(),line(10));
 delete h.sheet.speed;assert.equal(h.ask(),undefined);
 const z=setup({speed:0});assert.deepEqual(z.ask(),line(0));
});
test("private HTTP reply does not reach state or other screens; explicit UI query is separate from ending turn",()=>{
 const h=setup();h.add(10);
 const a=source.indexOf('  if (p === "/api/action"'),b=source.indexOf('  if (p === "/api/hero-preview"',a);
 const dispatch=new Function("p","req","res","act","body",source.slice(a,b));
 const res={writeHead(status){this.status=status;},end(data){this.data=data;}};
 dispatch("/api/action",{method:"POST"},res,h.act,(req,res,limit,cb)=>cb(JSON.stringify(h.request)));
 assert.equal(res.status,200);assert.deepEqual(JSON.parse(res.data),line(20));
 assert.doesNotMatch(JSON.stringify(h.state),/movement left|costFeet|combatMovement/);
 assert.match(client,/Movement left\?/);assert.match(client,/type:"initMovementRemaining",map,tokenId,connection/);
 assert.match(client,/alertLog\(result.message\)/);
 assert.match(client,/function endMyTurn\(map, sheetId\) \{ return send\(\{ type: "initDone"/);
});
