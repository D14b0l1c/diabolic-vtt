"use strict";
const test=require("node:test"),assert=require("node:assert/strict");
const {HALL,OTHER,envelope,seg,fixture}=require("./darkness-kit");
const light=(x)=>({position:{x,y:.525},brightFeet:10,dimFeet:15});
const setup=(ambient="dark")=>envelope(HALL,{ambient,walls:[seg(.5,0,.5,1)],lights:[light(.225),light(.775)]},{lightIds:["private-lamp-a","private-lamp-b"]});
const markers=s=>s.state().playerLights?.markers||[];
test("only visible fixtures are sent; nearby owning hero may put out a light, but a stale marker cannot relight in darkness",async t=>{
 const f=await fixture(t,{configuration:setup()});
 const {one,two,table}=await f.players();
 assert.equal(markers(one).length,1);assert.equal(markers(two).length,1);assert.equal(markers(table).length,2);
 const [a]=markers(one),[b]=markers(two);
 assert.equal(a.lit,true);assert.equal(a.tokenId,f.token("Hero A").id);assert.equal(b.tokenId,f.token("Hero B").id);
 assert.ok(markers(table).every(m=>!m.tokenId));
 const request={type:"playerLight",map:HALL,connection:one.id,handle:a.handle,tokenId:a.tokenId,lit:false};
 for(const [extra,who] of [[{connection:two.id},"Player One"],[{map:OTHER},"Player One"],[{handle:b.handle},"Player One"],[{tokenId:b.tokenId},"Player One"],[{},"Player Two"],[{connection:table.id},"Table"],[{lit:"false"},"Player One"]]){
   assert.deepEqual(await f.action({...request,...extra},who,"player"),[204,""]);
 }
 await f.sync(one,two,f.watcher);assert.equal(markers(one)[0].lit,true);
 assert.deepEqual(await f.action(request,"Player One","player"),[204,""]);
 await f.sync(one,two,table,f.watcher);
 assert.deepEqual(markers(one),[]);assert.equal(markers(two)[0].lit,true);
 assert.deepEqual((await f.saved()).roomLightState[HALL],{extinguished:["private-lamp-a"]});
 assert.deepEqual(await f.action({...request,lit:true},"Player One","player"),[204,""]);
 await f.sync(one,f.watcher);assert.deepEqual(markers(one),[]);
 await f.dm({type:"carryLight",id:"hero-00a",source:"torch"});await f.sync(one,f.watcher);
 assert.equal(markers(one)[0].lit,false);
 assert.deepEqual(await f.action({...request,lit:true},"Player One","player"),[204,""]);
 await f.sync(one,f.watcher);assert.equal(markers(one)[0].lit,true);
 for(const screen of [one,two,table])assert.doesNotMatch(screen.raw,/private-lamp-[ab]|roomLightState|brightFeet|dimFeet/);
});
test("out of reach, hidden and non-owning heroes cannot operate a fixture; reconnect sees current state",async t=>{
 const f=await fixture(t,{configuration:setup("bright")});
 const {one}=await f.players(),a=markers(one)[0];
 const request={type:"playerLight",map:HALL,connection:one.id,handle:a.handle,tokenId:a.tokenId,lit:false};
 await f.move("Hero A",.425,.525);await f.sync(one,f.watcher);
 assert.equal(markers(one)[0].tokenId,undefined);
 await f.action(request,"Player One","player");await f.sync(one);assert.equal(markers(one)[0].lit,true);
 await f.move("Hero A",.225,.525);await f.sync(one,f.watcher);
 await f.dm({type:"update",id:a.tokenId,hidden:true});await f.sync(one,f.watcher);
 await f.action(request,"Player One","player");await f.sync(f.watcher);assert.equal(f.watcher.state().roomLightState,undefined);
 await f.dm({type:"update",id:a.tokenId,hidden:false});await f.sync(one,f.watcher);
 const guest=await f.screen("player","Guest","hero-00a");assert.equal(markers(guest)[0].tokenId,undefined);
 await f.action({...request,connection:guest.id},"Guest","player");await f.sync(f.watcher);assert.equal(f.watcher.state().roomLightState,undefined);
 await f.action(request,"Player One","player");await f.sync(one,f.watcher);
 await f.restart();
 const again=await f.screen("player","Player One","hero-00a");assert.equal(markers(again)[0].lit,false);
 assert.notEqual(markers(again)[0].handle,a.handle);
});
