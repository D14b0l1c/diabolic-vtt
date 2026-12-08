"use strict";
const test = require("node:test"), assert = require("node:assert/strict");
const {visibleTokensFor} = require("../engine/vision-runtime");
const grid = {width:1000,height:1000,squaresAcross:20};
const config = (ambient="bright", extra={}) => ({ambient,walls:[],doors:[],windows:[],lights:[],...extra});
const hero = {id:"hero-token",sheetId:"hero",x:.2,y:.5};
const companion = {id:"pet-token",sheetId:"pet",x:.8,y:.5};
const near = {id:"near",x:.3,y:.5};
const far = {id:"far",x:.8,y:.5};
const hidden = {id:"hidden",x:.21,y:.5,hidden:true};
const tokens = [hero,companion,near,far,hidden];
const viewer = {heroId:"hero",darkvisionFeet:0,companionIds:["pet"]};
const wall = {a:{x:.5,y:0},b:{x:.5,y:1}};
const filter = (overrides={}) => visibleTokensFor({config:config(),grid,tokens,viewer,isDM:false,enabled:true,...overrides});
const ids = ts => ts.map(t=>t.id);
test("DM receives every token, including hidden tokens",()=>assert.deepEqual(filter({isDM:true}),tokens));
test("disabled, missing configuration or missing hero preserves public tokens",()=>{
  for(const x of [{enabled:false},{config:null},{viewer:null},{viewer:{heroId:"absent"}}])
    assert.deepEqual(filter(x),tokens.slice(0,-1));
});
test("bright room shows public tokens; hidden tokens never leak",()=>assert.deepEqual(filter(),tokens.slice(0,-1)));
test("wall blocks enemies but not own companion",()=>assert.deepEqual(ids(filter({config:config("bright",{walls:[wall]})})),["hero-token","pet-token","near"]));
test("dark room without darkvision retains own hero and companion only",()=>assert.deepEqual(ids(filter({config:config("dark")})),["hero-token","pet-token"]));
test("darkvision uses hero token centre and its range",()=>assert.deepEqual(ids(filter({config:config("dark"),viewer:{...viewer,darkvisionFeet:20,position:{x:.8,y:.5}}})),["hero-token","pet-token","near"]));
test("dim ambient and light footprints permit visibility",()=>{
  assert.deepEqual(filter({config:config("dim")}),tokens.slice(0,-1));
  assert.deepEqual(ids(filter({config:config("dark",{lights:[{position:{x:.3,y:.5},brightFeet:5,dimFeet:10}]})})),["hero-token","pet-token","near"]);
});
test("opening a door restores sight without moving tokens",()=>{
  assert.deepEqual(ids(filter({config:config("bright",{doors:[{...wall,state:"closed"}]})})),["hero-token","pet-token","near"]);
  assert.deepEqual(filter({config:config("bright",{doors:[{...wall,state:"open"}]})}),tokens.slice(0,-1));
});
test("two heroes see different sides without mutation or shared selection",()=>{
  const second={id:"second-token",sheetId:"second",x:.8,y:.5},all=[...tokens,second],before=JSON.stringify(all),c=config("bright",{walls:[wall]});
  assert.deepEqual(ids(filter({config:c,tokens:all})),["hero-token","pet-token","near"]);
  assert.deepEqual(ids(filter({config:c,tokens:all,viewer:{heroId:"second"}})),["pet-token","far","second-token"]);
  assert.equal(JSON.stringify(all),before);
});
test("hidden own and companion tokens are never returned to players",()=>{
  const all=tokens.map(t=>t.sheetId==="pet"?{...t,hidden:true}:t);
  assert.ok(!filter({tokens:all}).some(t=>t.sheetId==="pet"));
  assert.ok(!filter({tokens:all.map(t=>t.sheetId==="hero"?{...t,hidden:true}:t)}).some(t=>t.hidden));
});
