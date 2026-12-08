"use strict";
const test=require("node:test"),assert=require("node:assert/strict");
const S=require("../engine/exploration-store"),E=require("../engine/exploration"),V=require("../engine/vision");
const map="/content/Lairs/images/00%20Start%20map.jpg",grid={width:100,height:100,squaresAcross:10};
const args=(heroId="hero",squares=[1,2],extra={})=>({map,heroId,grid,squares,...extra});
const count=(s,a=args())=>E.count(S.get(s,a));
const freeze=o=>{if(o&&typeof o==="object"){Object.values(o).forEach(freeze);Object.freeze(o);}return o;};
test("create, record, get, changed and idempotent additions",()=>{
 const a=S.create(),b=S.record(a,args()),c=S.record(b,args());
 assert.equal(count(a),0);assert.equal(count(b),2);assert.ok(S.changed(a,b));assert.ok(!S.changed(b,c));
 assert.ok(!S.changed(b,S.create(S.toJSON(b))));
});
test("JSON round trip, detached plain output and filtering invalid entries",()=>{
 const b=S.record(S.create(),args()),saved=S.toJSON(b),round=JSON.parse(JSON.stringify(saved));
 assert.deepEqual(S.toJSON(S.create(round,{maps:[map],heroIds:["hero"]})),saved);
 round.maps[map].bad="broken";round.maps[map].long="x".repeat(4097);round.maps[map].other=saved.maps[map].hero;
 round.maps["unknown"]={hero:saved.maps[map].hero};
 const restored=S.create(round,{maps:[map],heroIds:["hero","bad","long"]});
 assert.equal(restored.warnings.length,4);assert.deepEqual(S.toJSON(restored),saved);
 saved.maps[map].hero="changed";assert.equal(count(b),2);
 assert.equal(S.create({version:2,maps:{}}).warnings.length,1);
});
test("malformed canonical header, bitset and padding dropped at load",()=>{
 const text=E.encode(E.empty(grid)),bad=[text.replace("E1:10:10","E1:9:10"),text+"A",text.replace(/[^:]+$/,"!!!!"),text.slice(0,text.lastIndexOf(":")+1)+Buffer.alloc(13,255).toString("base64")];
 const s=S.create({version:1,maps:{[map]:Object.fromEntries(bad.map((t,i)=>["h"+i,t]))}});
 assert.equal(s.warnings.length,4);assert.deepEqual(S.toJSON(s),{version:1,maps:{}});
});
test("different grid returns empty and record reports replacement",()=>{
 const a=S.record(S.create(),args()),g={...grid,squaresAcross:11},b=S.record(a,args("hero",[3],{grid:g}));
 assert.equal(count(a,args("hero",[],{grid:g})),0);assert.equal(count(b,args("hero",[],{grid:g})),1);
 assert.equal(b.replaced,true);assert.equal(b.warnings.length,1);assert.equal(count(a),2);
 assert.ok(!S.record(b,args("hero",[3],{grid:g})).replaced);
});
test("table unions selected heroes only, forgetting and reset",()=>{
 let s=S.record(S.create(),args("a",[1,2]));s=S.record(s,args("b",[2,3]));s=S.record(s,args("c",[4]));
 s=S.record(s,args("a",[5],{map:"other"}));
 assert.equal(E.count(S.table(s,{map,heroIds:["a","b","a"],grid})),3);
 assert.equal(E.count(S.table(s,{map,heroIds:[],grid})),0);
 const f=S.forgetHero(s,"a");assert.equal(count(f,args("a")),0);assert.equal(count(f,args("a",[],{map:"other"})),0);
 assert.equal(count(f,args("b")),2);assert.equal(count(S.forgetMap(s,map),args("b")),0);
 assert.deepEqual(S.toJSON(S.reset(s)),{version:1,maps:{}});assert.ok(!S.changed(s,S.forgetHero(s,"absent")));
});
test("capacity refusals at 40 heroes and 200 maps on record and restore",()=>{
 let s=S.create();for(let i=0;i<40;i++)s=S.record(s,args("h"+i));
 assert.throws(()=>S.record(s,args("extra")),/40 heroes/);
 assert.doesNotThrow(()=>S.record(s,args("h0",[5])));
 const saved=S.toJSON(s);saved.maps[map].extra=saved.maps[map].h0;
 assert.throws(()=>S.create(saved),/40 heroes/);
 s=S.create();for(let i=0;i<200;i++)s=S.record(s,args("h",[1],{map:"map-"+i}));
 assert.throws(()=>S.record(s,args("h",[1],{map:"extra"})),/200 maps/);
 const full=S.toJSON(s);full.maps.extra=full.maps["map-0"];assert.throws(()=>S.create(full),/200 maps/);
});
test("prototype-like keys are safe and deep-frozen inputs remain unchanged",()=>{
 const a=freeze(args("__proto__",[1,2],{map:"__proto__"})),s=freeze(S.create()),before=JSON.stringify(S.toJSON(s));
 const b=S.record(s,a);assert.equal(count(b,a),2);assert.equal(JSON.stringify(S.toJSON(s)),before);
 const saved=freeze(JSON.parse(JSON.stringify(S.toJSON(b))));assert.equal(count(S.create(saved),a),2);
 assert.ok(!S.changed(b,S.create(saved)));assert.equal(count(S.forgetHero(b,"__proto__"),a),0);
});
test("legacy subpixel grids round trip when whole-square counts are supported",()=>{
 const g={width:10,height:10,squaresAcross:20},s=S.record(S.create(),args("hero",[1,399],{grid:g}));
 assert.equal(count(S.create(S.toJSON(s)),args("hero",[],{grid:g})),2);
});
test("scripted 00 Start walk accumulates exploration in three steps",()=>{
 // Synthetic geometry on the 00 Start URL; no campaign artwork changes.
 const c={ambient:"dark",walls:[],doors:[],windows:[],lights:[]},engine=V.createVision(c,grid);
 let s=S.create(),prior=0;
 for(const x of [.15,.45,.75]){
   const squares=E.squaresSeen({engine,grid,viewer:{position:{x,y:.55},darkvisionFeet:10}});
   s=S.record(s,args("hero",squares));const n=count(s);assert.ok(n>prior);prior=n;
 }
 assert.equal(count(S.create(JSON.parse(JSON.stringify(S.toJSON(s))))),prior);
});
