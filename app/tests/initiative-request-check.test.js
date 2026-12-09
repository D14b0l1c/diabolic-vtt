"use strict";
const test=require("node:test"),assert=require("node:assert/strict");
const {HALL,OTHER,fixture}=require("./darkness-kit");
const Cues=require("../client/hero-cues");
const waiting=(s)=>s.state().init[HALL];
const cues=(s,name,id)=>Cues.askCues(s.state(),name,id).map(c=>c.hero.id);
const pending=s=>waiting(s).order.filter(o=>o.pending).map(o=>o.tokenId);
async function setup(t){
 const f=await fixture(t,{configuration:null});
 const {one,two,table}=await f.players();
 const a=f.token("Hero A").id,b=f.token("Hero B").id;
 await f.dm({type:"initAsk",map:HALL});await f.sync(one,two,table,f.watcher);
 return {f,one,two,table,a,b};
}
test("public waiting marks remain visible but each player receives their own roll control",async t=>{
 const {f,one,two,table,a,b}=await setup(t);
 assert.equal(waiting(f.watcher).waiting,true);
 assert.deepEqual(new Set(pending(f.watcher)),new Set([a,b]));
 for(const screen of [one,two,table])assert.deepEqual(new Set(pending(screen)),new Set([a,b]));
 assert.deepEqual(cues(one,"Player One","hero-00a"),["hero-00a"]);
 assert.deepEqual(cues(two,"Player Two","hero-00b"),["hero-00b"]);
 assert.deepEqual(new Set(cues(one,"Player One","hero-00b")),new Set(["hero-00a","hero-00b"]));
 for(const screen of [one,two,table,f.watcher])assert.ok(screen.said("Roll initiative! Waiting for: Hero A, Hero B."));
 const before=waiting(f.watcher);
 const [status,body]=await f.action({type:"initMine",sheetId:"hero-00b",connection:one.id},"Player One","player");
 assert.equal(status,200);assert.equal(JSON.parse(body).message,"Choose that hero before rolling initiative.");
 await f.sync(f.watcher);assert.deepEqual(waiting(f.watcher),before);
 await f.dm({type:"initNext",map:HALL});await f.sync(f.watcher);assert.equal(waiting(f.watcher).turn,0);
 await f.action({type:"initMine",sheetId:"hero-00a"},"Player One","player");
 await f.sync(one,two,f.watcher);
 assert.deepEqual(pending(f.watcher),[b]);assert.equal(waiting(f.watcher).waiting,true);
 assert.deepEqual(Cues.turns(one.state()),[]);
 const again=await f.screen("player","Player Two","hero-00b");
 assert.deepEqual(pending(again),[b]);assert.deepEqual(cues(again,"Player Two","hero-00b"),["hero-00b"]);
 assert.ok(again.said("Roll initiative! Waiting for: Hero A, Hero B."));
 await f.action({type:"initMine",sheetId:"hero-00b"},"Player Two","player");
 await f.sync(one,two,again,f.watcher);
 assert.equal(waiting(f.watcher).waiting,undefined);assert.deepEqual(pending(f.watcher),[]);
 assert.equal(waiting(f.watcher).turn,0);assert.equal(waiting(f.watcher).round,1);
 assert.equal(Cues.turns(one.state()).length,1);
 assert.deepEqual(cues(again,"Player Two","hero-00b"),[]);
 const finished=waiting(f.watcher);
 await f.action({type:"initMine",sheetId:"hero-00b"},"Player Two","player");await f.sync(f.watcher);
 assert.deepEqual(waiting(f.watcher),finished);
});
test("DM can roll the remaining initiative without replacing completed rolls",async t=>{
 const {f,one,two,a,b}=await setup(t);
 await f.action({type:"initMine",sheetId:"hero-00a"},"Player One","player");await f.sync(f.watcher);
 const done=waiting(f.watcher).order.find(o=>o.tokenId===a);
 await f.dm({type:"initFill",map:HALL});await f.sync(one,two,f.watcher);
 const it=waiting(f.watcher);
 assert.equal(it.waiting,undefined);assert.deepEqual(it.order.find(o=>o.tokenId===a),done);
 assert.ok(Number.isFinite(it.order.find(o=>o.tokenId===b).value));assert.equal(it.turn,0);
 assert.deepEqual(cues(two,"Player Two","hero-00b"),[]);
});
test("departing pending hero is removed and privately told; last remaining roll starts the fight",async t=>{
 const {f,one,two,a,b}=await setup(t);
 await f.dm({type:"room",id:"hero-00b",url:OTHER});await f.sync(one,two,f.watcher);
 assert.deepEqual(pending(f.watcher),[a]);assert.equal(waiting(f.watcher).waiting,true);
 assert.ok(!waiting(f.watcher).order.some(o=>o.tokenId===b));
 assert.deepEqual(cues(two,"Player Two","hero-00b"),[]);
 const line="Hero B left the room and no longer needs to roll initiative there.";
 assert.ok(two.said(line));assert.ok(f.watcher.said(line));assert.ok(!one.said(line));
 await f.action({type:"initMine",sheetId:"hero-00a"},"Player One","player");await f.sync(one,two,f.watcher);
 assert.equal(waiting(f.watcher).waiting,undefined);assert.equal(waiting(f.watcher).order[0].tokenId,a);
});

test("shared tablet may roll a hero selected on its own connection, but not on another screen's connection",async t=>{
 const {f,one,two,a,b}=await setup(t);
 const guest=await f.screen("player","Shared Tablet","hero-00a");
 const other=await f.screen("player","Shared Tablet","hero-00b");
 const ask=(sheetId,connection,who="Shared Tablet",role="player")=>f.action({type:"initMine",sheetId,connection},who,role);
 for(const [id,connection,who] of [["hero-00b",guest.id,"Shared Tablet"],["hero-00b",two.id,"Shared Tablet"],["hero-00a",guest.id,"Other"]]){
  const [status,body]=await ask(id,connection,who);assert.equal(status,200);assert.equal(JSON.parse(body).message,"Choose that hero before rolling initiative.");
 }
 assert.deepEqual(cues(guest,"Shared Tablet","hero-00a"),["hero-00a"]);
 assert.deepEqual(await ask("hero-00a",guest.id),[204,""]);
 await f.sync(f.watcher);assert.deepEqual(pending(f.watcher),[b]);
 await guest.play("hero-00b");
 assert.deepEqual(await ask("hero-00b",guest.id),[204,""]);
 await f.sync(f.watcher);assert.equal(waiting(f.watcher).waiting,undefined);
 await f.dm({type:"initAsk",map:HALL});await f.sync(f.watcher);
 assert.deepEqual(await ask("hero-00a",undefined,"Test DM","dm"),[204,""]);
 assert.deepEqual(await ask("hero-00b",other.id),[204,""]);
 await f.sync(f.watcher);assert.equal(waiting(f.watcher).waiting,undefined);
});
