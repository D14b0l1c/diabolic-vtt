"use strict";
const test=require("node:test"),assert=require("node:assert/strict");
const P=require("../engine/hero-preview"),R=require("../engine/vision-runtime"),E=require("../engine/exploration"),S=require("../engine/exploration-store");
const map="/content/Lairs/images/00%20Start%20map.jpg",grid={width:1000,height:1000,squaresAcross:20};
const p=(x,y)=>({x,y}),line=(a,b)=>({a,b});
const heroes=[{heroId:"hero-2",name:"Hero 2",darkvisionFeet:0},{heroId:"hero-1",name:"Hero 1",darkvisionFeet:0,companionIds:["companion"]}];
const tok=(id,x,y,extra={})=>({id,x,y,map,size:1,...extra});
const tokens=[tok("left",.25,.5,{sheetId:"hero-1"}),tok("right",.75,.5,{sheetId:"hero-2"}),tok("left-monster",.2,.5),tok("right-monster",.8,.5),tok("pet",.8,.6,{sheetId:"companion"}),tok("secret",.2,.4,{hidden:true}),tok("elsewhere",.2,.5,{map:"other"})];
const wall=line(p(.5,0),p(.5,1));
const config=(extra={})=>({ambient:"bright",walls:[wall],doors:[],windows:[],lights:[],...extra});
const doorway=state=>config({walls:[line(p(.5,0),p(.5,.4)),line(p(.5,.6),p(.5,1))],doors:[{...line(p(.5,.4),p(.5,.6)),state}]});
const args=(extra={})=>({config:config(),grid,tokens,heroes,heroId:"hero-1",enabled:true,store:S.create(),map,...extra});
const preview=extra=>P.preview(args(extra));
test("two heroes on opposite sides get different token IDs and sight",()=>{
 const a=preview(),b=preview({heroId:"hero-2"});
 assert.ok(a.ok&&b.ok);assert.deepEqual(a.tokenIds,["left","left-monster","pet"]);assert.deepEqual(b.tokenIds,["right","right-monster","pet"]);
 assert.notDeepEqual(a.sight,b.sight);assert.deepEqual(a.viewers,[{position:p(.25,.5),darkvisionFeet:0}]);
 assert.ok(a.sight.see[0].every(q=>q.x<=.5));assert.ok(b.sight.see[0].every(q=>q.x>=.5));
});
test("closed then open door changes sight and tokens",()=>{
 const a=preview({config:doorway("closed")}),b=preview({config:doorway("open")});
 assert.ok(a.ok&&b.ok);assert.ok(!a.tokenIds.includes("right"));assert.ok(b.tokenIds.includes("right"));assert.notDeepEqual(a.sight,b.sight);
});
test("hidden tokens and other maps never appear; first public hero token is origin",()=>{
 const list=[tok("hidden-hero",.8,.5,{sheetId:"hero-1",hidden:true}),...tokens,tok("second",.8,.5,{sheetId:"hero-1"})];
 const a=preview({tokens:list});assert.ok(a.ok);assert.deepEqual(a.viewers,[{position:p(.25,.5),darkvisionFeet:0}]);
 for(const id of ["hidden-hero","secret","elsewhere"])assert.ok(!a.tokenIds.includes(id));
});
test("darkvision reveals nearby tokens in darkness",()=>{
 const c=config({ambient:"dark",walls:[]}),a=preview({config:c}),b=preview({config:c,darkvisionFeet:10});
 assert.ok(a.ok&&b.ok);assert.deepEqual(a.sight.see,[]);assert.ok(!a.tokenIds.includes("left-monster"));assert.ok(b.tokenIds.includes("left-monster"));assert.ok(!b.tokenIds.includes("right-monster"));assert.ok(b.sight.see.length);
});
test("plain reasons for off, absent setup, absent hero and absent token",()=>{
 const cases=[[{enabled:false},/off/],[{config:null},/no vision setup/],[{config:config({walls:[]})},/no vision setup/],[{heroId:"absent"},/does not exist/],[{tokens:tokens.filter(t=>t.sheetId!=="hero-1")},/no visible token/],[{tokens:tokens.map(t=>t.sheetId==="hero-1"?{...t,hidden:true}:t)},/no visible token/]];
 for(const [extra,re] of cases){const a=preview(extra);assert.equal(a.ok,false);assert.match(a.reason,re);assert.deepEqual(a.tokenIds,[]);assert.deepEqual(a.viewers,[]);assert.equal(a.sight,null);assert.equal(a.explored,null);assert.equal(a.exploredCount,0);}
});
test("engine and exploration errors fail closed without partial data",()=>{
 for(const extra of [{grid:{...grid,width:0}},{darkvisionFeet:-1},{store:{}},{config:config({walls:[line(p(-1,0),p(1,1))]})}]){
   const a=preview(extra);assert.equal(a.ok,false);assert.match(a.reason,/could not be previewed/);assert.deepEqual(a.tokenIds,[]);assert.deepEqual(a.viewers,[]);assert.equal(a.sight,null);assert.equal(a.explored,null);assert.equal(a.exploredCount,0);
 }
});
test("deep frozen history is read only and scoped to one hero and room",()=>{
 const freeze=o=>{if(o&&typeof o==="object"){Object.values(o).forEach(freeze);Object.freeze(o);}return o;};
 let store=S.record(S.create(),{map,heroId:"hero-1",grid,squares:[1,2,3]});
 store=S.record(store,{map,heroId:"hero-2",grid,squares:[4,5]});
 store=S.record(store,{map:"other",heroId:"hero-1",grid,squares:[8]});
 const input=freeze(args({store})),before=JSON.stringify(input),a=P.preview(input);
 assert.ok(a.ok);assert.equal(a.exploredCount,3);assert.deepEqual(a.explored,S.get(store,{map,heroId:"hero-1",grid}));assert.equal(E.count(a.explored),3);
 assert.equal(JSON.stringify(input),before);assert.deepEqual(P.preview(input),a);
});
test("choices are stable, map scoped, public and heroes only",()=>{
 const list=[...heroes,{id:"npc",name:"NPC",role:"npc"},{id:"absent",name:"Absent"},{id:"hidden",name:"Hidden"}];
 const ts=[...tokens,tok("npc",.2,.2,{sheetId:"npc"}),tok("absent",.2,.2,{sheetId:"absent",map:"other"}),tok("hidden",.2,.2,{sheetId:"hidden",hidden:true})];
 const expected=[{id:"hero-1",name:"Hero 1"},{id:"hero-2",name:"Hero 2"}];
 assert.deepEqual(P.choices({tokens:ts,heroes:list,map}),expected);assert.deepEqual(P.choices({tokens:ts,heroes:list.slice().reverse(),map}),expected);
});
test("token IDs match non-DM runtime for five fixtures",()=>{
 const fixtures=[{config:config()},{config:doorway("closed")},{config:doorway("open")},{config:config({ambient:"dark",walls:[]}),darkvisionFeet:10},{config:config({ambient:"dim",walls:[]}),tokens:[...tokens,tok("large",.9,.5,{size:3})]}];
 for(const f of fixtures)for(const hero of heroes){
   const a=args({...f,heroId:hero.heroId}),result=P.preview(a);
   const expected=R.visibleTokensFor({config:a.config,grid:a.grid,tokens:a.tokens.filter(t=>t.map===map),viewer:{heroId:hero.heroId,companionIds:hero.companionIds??[],darkvisionFeet:a.darkvisionFeet??hero.darkvisionFeet},isDM:false,enabled:true}).map(t=>t.id);
   assert.ok(result.ok);assert.deepEqual(result.tokenIds,expected);
 }
});
