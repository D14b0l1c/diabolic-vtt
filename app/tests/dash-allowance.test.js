"use strict";
const test=require("node:test"),assert=require("node:assert/strict");
const Combat=require("../engine/combat-movement");
const {HALL,fixture}=require("./darkness-kit");
const success="Dash used. You can move twice your speed this turn.";
const repeat="You have already used Dash this turn.";
const denied="You can only Dash on your own turn.";
function setup(){
 const token={id:"a",sheetId:"h",map:HALL,kind:"player"},foe={id:"b",map:HALL};
 const sheet={id:"h",owner:"P",speed:30},tracker={round:1,turn:0,order:[{tokenId:"a"},{tokenId:"b"}]};
 const state={tokens:[token,foe],sheets:[sheet],init:{[HALL]:tracker}},ledger=Combat.create(),owner=()=>null;
 return {state,token,foe,sheet,tracker,ledger,owner,dash:(t=token,who="P",dm=false)=>ledger.dash(state,t,who,owner,dm),add:n=>ledger.add(state,token,"P",owner,n),remaining:()=>ledger.remaining(state,token,"P",owner)};
}
test("Dash doubles allowance without changing sheet speed or spent movement; warnings use doubled allowance",()=>{
 const h=setup();h.add(20);assert.equal(h.remaining(),10);
 assert.equal(h.dash(),success);assert.equal(h.remaining(),40);assert.equal(h.sheet.speed,30);
 assert.equal(h.dash(),repeat);assert.equal(h.add(40),null);assert.equal(h.remaining(),0);
 assert.equal(h.add(5),"You have moved 65 feet this turn. That is 5 more than your 60.");
 assert.equal(h.add(5),null);assert.equal(h.add(25),"You have moved 95 feet this turn. That is 35 more than your 60.");
 h.tracker.turn=1;h.ledger.reconcile(h.state);h.tracker.turn=0;h.ledger.reconcile(h.state);
 assert.equal(h.remaining(),30);assert.equal(h.dash(),success);
});
test("only active owner or DM may Dash; DM may declare for any active token",()=>{
 const h=setup();assert.equal(h.dash(h.token,"Other"),denied);
 assert.equal(h.dash(h.foe,"DM",true),denied);
 h.tracker.waiting=true;assert.equal(h.dash(),denied);h.tracker.waiting=false;
 assert.equal(h.dash(h.token,"DM",true),success);assert.equal(h.remaining(),60);
 h.tracker.turn=1;h.ledger.reconcile(h.state);
 assert.equal(h.dash(),denied);assert.equal(h.dash(h.foe,"DM",true),success);
 assert.equal(h.dash(h.foe,"DM",true),repeat);
 delete h.state.init[HALL];assert.equal(h.dash(h.foe,"DM",true),denied);
});
test("Dash and exact spent feet survive serialization; next round and legacy turns behave safely",()=>{
 const h=setup();h.add(12.25);h.dash();
 const state=JSON.parse(JSON.stringify(h.state)),saved=JSON.parse(JSON.stringify(h.ledger.snapshot(h.state))),ledger=Combat.create(),token=state.tokens[0];
 ledger.restore(state,saved);
 assert.equal(ledger.remaining(state,token,"P",h.owner),47.75);
 assert.equal(ledger.dash(state,token,"P",h.owner),repeat);
 state.init[HALL].round++;ledger.reconcile(state);
 assert.equal(ledger.remaining(state,token,"P",h.owner),30);
 assert.equal(ledger.dash(state,token,"P",h.owner),success);
 ledger.restore(state,undefined);
 assert.equal(ledger.dash(state,token,"P",h.owner),"Dash is not ready this turn. Try next turn.");
});
test("running server Dash is private, survives restart, and resets on next turn",async t=>{
 const f=await fixture(t,{configuration:null});
 await f.dm({type:"initRoll",map:HALL});await f.sync(f.watcher);
 const id=f.token("Hero A").id,other=f.token("Hero B").id;
 const current=()=>f.watcher.state().init[HALL];
 if(current().order[current().turn].tokenId!==id){await f.dm({type:"initNext",map:HALL});await f.sync(f.watcher);}
 assert.equal(current().order[current().turn].tokenId,id);
 let {one,two,table}=await f.players();
 const request=(type="initDash",tokenId=id)=>({type,map:HALL,tokenId,connection:one.id});
 const ask=async(a,who="Player One",role="player")=>{const [status,body]=await f.action(a,who,role);assert.equal(status,200,body);return JSON.parse(body).message;};
 assert.equal(await ask(request("initDash",other)),denied);
 assert.equal(await ask({...request(),connection:two.id},"Player Two"),denied);
 assert.equal(await ask(request()),success);
 assert.equal(await ask(request()),repeat);
 assert.equal(await ask(request("initMovementRemaining")),"You have 60 feet of movement left this turn.");
 await f.sync(one,two,table,f.watcher);
 for(const screen of [one,two,table,f.watcher])assert.doesNotMatch(screen.raw,/Dash used|already used Dash|movementLedger|"dashed"/);
 await f.restart();one=await f.screen("player","Player One","hero-00a");
 assert.equal(await ask(request()),repeat);
 assert.equal(await ask(request("initMovementRemaining")),"You have 60 feet of movement left this turn.");
 await f.dm({type:"initNext",map:HALL});await f.sync(f.watcher);
 assert.equal(await ask(request()),denied);
 assert.equal(await ask(request("initDash",other),"Test DM","dm"),success);
 await f.dm({type:"initNext",map:HALL});await f.sync(f.watcher);
 assert.equal(await ask(request("initMovementRemaining")),"You have 30 feet of movement left this turn.");
});
