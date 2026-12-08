"use strict";
const test=require("node:test"), assert=require("node:assert/strict");
const M=require("../engine/map-configuration"), V=require("../engine/vision");
const map="/content/Lairs/images/00%20Start%20map.jpg";
const p=(x,y)=>({x,y});
const config=()=>({version:1,map,vision:{ambient:"dark",walls:[],doors:[{a:p(.3,.3),b:p(.3,.4),state:"closed"}],windows:[],lights:[{position:p(.2,.2),brightFeet:10,dimFeet:20}]},doorIds:["door-1"],lightIds:["light-1"]});
test("strict envelope preserves the vision schema and exact map URL",()=>{
 const x=config(), y=M.validateEnvelope(x,map);
 assert.deepEqual(y.vision,V.validateConfig(x.vision)); assert.deepEqual(y,x);
 assert.equal(M.campaignFilename(map),"00-start.json");
 assert.equal(M.campaignFilename("/map-uploads/abcdef-Hall.png"),null);
 assert.deepEqual(M.validateEnvelope({...x,grid:{squareSizePx:31.25,offsetXPx:2.5,offsetYPx:0}}).grid,{squareSizePx:31.25,offsetXPx:2.5,offsetYPx:0});
});
test("rejects unknown fields, version, map mismatch, traversal, ids and invalid grid",()=>{
 const x=config();
 for(const bad of [{...x,extra:1},{...x,version:2},{...x,map:"/content/Lairs/images/../x.jpg"},{...x,map:"/content/Lairs/images/a%2Fb.jpg"},{...x,doorIds:[]},{...x,lightIds:["door-1"]},{...x,doorIds:["BAD"]},{...x,vision:{...x.vision,doorIds:[]}},{...x,grid:{squareSizePx:20,offsetXPx:20,offsetYPx:0}},{...x,grid:{squareSizePx:NaN,offsetXPx:0,offsetYPx:0}}]) assert.throws(()=>M.validateEnvelope(bad));
 assert.throws(()=>M.validateEnvelope(x,"/map-uploads/other.jpg"),/does not match/);
});
test("resolution precedence and malformed/oversized fallback",()=>{
 const x=config(), y={...x,vision:{...x.vision,ambient:"bright"}};
 const raw=v=>()=>JSON.stringify(v), none=()=>null;
 assert.equal(M.resolveConfiguration(map,raw(y),raw(x)).source,"override");
 assert.equal(M.resolveConfiguration(map,none,raw(x)).source,"campaign");
 const fallback=M.resolveConfiguration(map,()=>"{",raw(x));
 assert.equal(fallback.source,"campaign"); assert.equal(fallback.warnings.length,1);
 const oversize=M.resolveConfiguration(map,()=> " ".repeat(M.MAX_BYTES+1),none);
 assert.equal(oversize.configuration,null); assert.match(oversize.warnings[0],/size limit/);
 assert.deepEqual(M.resolveConfiguration(map,none,none),{configuration:null,source:null,warnings:[]});
});
