"use strict";
const test=require("node:test"),assert=require("node:assert/strict");
const Seal=require("../engine/lair-exit-seal"),C=require("../engine/map-configuration"),E=require("../client/map-editor-core"),G=require("../engine/map-grid");
const {HALL,OTHER,envelope,seg}=require("./darkness-kit");
const door={...seg(.5,.4,.5,.6),state:"open",exitSealed:true};
const setup=()=>envelope(HALL,{doors:[door]},{doorIds:["exit-1"]});
test("optional flag validates, survives editing and opening, and false is omitted",()=>{
 const e=setup();assert.deepEqual(C.validateEnvelope(e),e);
 let d=E.create(e);d=E.setDoorState(d,0,"closed");d=E.setDoorFlag(d,0,"secret",true);d=E.setDoorState(d,0,"open");
 assert.equal(E.toEnvelope(d).vision.doors[0].exitSealed,true);
 assert.equal(E.toEnvelope(d).vision.doors[0].secret,undefined);
 d=E.setDoorFlag(d,0,"exitSealed",false);assert.equal(E.toEnvelope(d).vision.doors[0].exitSealed,undefined);
 assert.throws(()=>C.validateEnvelope({...e,vision:{...e.vision,doors:[{...door,exitSealed:"yes"}]}}));
});
test("only undefeated hostile tokens in this room keep the exit sealed",()=>{
 const foe={map:HALL,kind:"monster",hidden:true,hp:1};
 assert.equal(Seal.cleared(HALL,[foe],[]),false);
 assert.equal(Seal.cleared(HALL,[{...foe,hp:0}],[]),true);
 assert.equal(Seal.cleared(HALL,[{...foe,hp:undefined}],[]),false);
 assert.equal(Seal.cleared(HALL,[{...foe,map:OTHER}],[]),true);
 assert.equal(Seal.cleared(HALL,[],[]),true);
 const token={map:HALL,kind:"monster",sheetId:"m"};
 assert.equal(Seal.cleared(HALL,[token],[{id:"m",role:"monster",hp:3}]),false);
 assert.equal(Seal.cleared(HALL,[token],[{id:"m",role:"monster",hp:0}]),true);
 assert.equal(Seal.cleared(HALL,[token],[{id:"m",role:"npc",hp:3}]),true);
});
test("only crossing a marked open discovered door triggers the seal and returns to the approach side",()=>{
 const config=setup().vision,grid={width:1000,height:1000,squaresAcross:20},mapGrid=G.createGrid(1000,1000,20);
 const token={id:"hero",x:.225,y:.525,size:1},to={x:.775,y:.525};
 assert.equal(Seal.crossing(config,grid,token,to),door);
 assert.equal(Seal.crossing({...config,doors:[{...door,exitSealed:false}]},grid,token,to),null);
 assert.equal(Seal.crossing({...config,doors:[{...door,state:"closed",secret:true}]},grid,token,to),null);
 const returned=Seal.returnSquare({config,grid,mapGrid,door,token,tokens:[token]});
 assert.ok(returned.x<.5&&returned.x>=.425);
 assert.equal(Seal.crossing(config,grid,token,{x:.325,y:.525}),null);
});
