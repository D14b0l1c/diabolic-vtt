"use strict";
const test = require("node:test"), assert = require("node:assert/strict");
const {visibleTokensFor, prepare, tokenRadius} = require("../engine/vision-runtime");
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
test("disabled or missing configuration preserves public tokens",()=>{
  for(const x of [{enabled:false},{config:null}])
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

test("selected hero missing or hidden fails closed to public allies only",()=>{
  const c=config("bright");
  assert.deepEqual(ids(filter({config:c,tokens:tokens.filter(t=>t!==hero)})),["pet-token"]);
  assert.deepEqual(ids(filter({config:c,tokens:tokens.map(t=>t===hero?{...t,hidden:true}:t)})),["pet-token"]);
  assert.deepEqual(filter({viewer:{heroId:"absent"}}),[]);
});
test("table view unions separate hero sight and darkvision, not full public view",()=>{
  const second={id:"second-token",sheetId:"second",x:.8,y:.5};
  const middle={id:"middle",x:.65,y:.5};
  const all=[...tokens,second,middle];
  const heroes=[{...viewer,darkvisionFeet:20},{heroId:"second",darkvisionFeet:5}];
  const c=config("dark",{walls:[wall]});
  assert.deepEqual(ids(filter({config:c,tokens:all,viewer:null,heroes})),["hero-token","pet-token","near","far","second-token"]);
  assert.deepEqual(ids(filter({config:c,tokens:all,viewer:{heroId:null},heroes})),["hero-token","pet-token","near","far","second-token"]);
  assert.deepEqual(filter({config:c,tokens:all,viewer:null,heroes:[]}),[]);
});
test("table view excludes contributions of absent and hidden heroes",()=>{
  const heroes=[viewer,{heroId:"absent",companionIds:["pet"]}];
  assert.deepEqual(filter({viewer:null,heroes,tokens:tokens.filter(t=>t!==hero)}),[]);
  assert.deepEqual(filter({viewer:null,heroes,tokens:tokens.map(t=>t===hero?{...t,hidden:true}:t)}),[]);
});
test("prepared engine can be reused without rebuilding or altering results",()=>{
  const c=config("bright",{walls:[wall]}),engine=prepare(c,grid);
  assert.deepEqual(filter({config:c,engine}),filter({config:c}));
  let calls=0;
  const counted={classify:(...args)=>{calls++;return engine.classify(...args);}};
  assert.deepEqual(filter({config:c,engine:counted}),filter({config:c}));
  assert.ok(calls>0);
  assert.deepEqual(filter({config:c,engine:counted,enabled:false}),tokens.slice(0,-1));
});
test("size two token partly behind wall is visible by its axial edge",()=>{
  const partial={id:"partial",size:2,x:.53,y:.5},small={...partial,id:"small",size:1},occluded={id:"occluded",size:2,x:.6,y:.5};
  assert.deepEqual(tokenRadius(2,grid),{x:.05,y:.05});
  assert.deepEqual(tokenRadius(2,{width:1000,height:500,squareSizePx:32.5,offsetXPx:12.5,offsetYPx:8.25}),{x:.0325,y:.065});
  assert.deepEqual(ids(filter({config:config("bright",{walls:[wall]}),tokens:[hero,partial,small,occluded]})),["hero-token","partial"]);
});
test("deep-frozen input survives filtering and output contains original token objects only",()=>{
  const freeze=o=>{if(o&&typeof o==="object"&&!Object.isFrozen(o)){Object.values(o).forEach(freeze);Object.freeze(o);}return o;};
  const args=freeze({config:config("bright",{walls:[wall]}),grid:{...grid},tokens:tokens.map(t=>({...t})),viewer:{...viewer,companionIds:["pet"]},heroes:[{...viewer,companionIds:["pet"]}],isDM:false,enabled:true});
  const before=JSON.stringify(args),out=visibleTokensFor(args);
  assert.deepEqual(ids(out),["hero-token","pet-token","near"]);
  for(const token of out)assert.ok(args.tokens.includes(token));
  assert.equal(JSON.stringify(args),before);
});
