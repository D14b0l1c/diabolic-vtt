"use strict";
const test=require("node:test"),assert=require("node:assert/strict");
const {sightShape,MAX_POINTS}=require("../engine/sight-shape"),{prepare}=require("../engine/vision-runtime");
const grid={width:1000,height:1000,squaresAcross:20},p=(x,y)=>({x,y}),viewer={position:p(.25,.5),darkvisionFeet:0};
const config=(ambient="bright",extra={})=>({ambient,walls:[],doors:[],windows:[],lights:[],...extra});
const shape=(c,viewers=[viewer])=>sightShape({engine:prepare(c,grid),grid,viewers,ambient:c.ambient});
const area=poly=>Math.abs(poly.reduce((n,a,i)=>{const b=poly[(i+1)%poly.length];return n+a.x*b.y-a.y*b.x;},0))/2;
const wall={a:p(.5,0),b:p(.5,1)};
test("bright open room covers map; dim has same geometry",()=>{
 const s=shape(config());assert.equal(s.ambient,"bright");assert.equal(s.see.length,1);assert.ok(Math.abs(area(s.see[0])-1)<.0001);
 assert.deepEqual(shape(config("dim")).see,s.see);
});
test("wall cuts the LOS polygon",()=>{
 const s=shape(config("bright",{walls:[wall]}));assert.ok(Math.abs(area(s.see[0])-.5)<.0001);assert.ok(s.see[0].every(p=>p.x<=.5));
});
test("torch uses LOS intersect union of illumination masks, not envelope",()=>{
 const c=config("dark",{walls:[wall],lights:[{position:p(.4,.5),brightFeet:5,dimFeet:20}]});
 const s=shape(c);assert.equal(s.ambient,"dark");assert.equal(s.see.length,1);
 assert.deepEqual(Object.keys(s.see[0]),["los","lit"]);assert.equal(s.see[0].lit.length,1);
 assert.ok(area(s.see[0].lit[0])<area(s.see[0].los));
 assert.ok(!JSON.stringify(s).includes('"position"'));assert.ok(!JSON.stringify(s).includes('"brightFeet"'));
 assert.notDeepEqual(s.see[0].los,[wall.a,wall.b]);
});
test("darkvision alone uses exact engine single polygon; no light is empty",()=>{
 assert.deepEqual(shape(config("dark")).see,[]);
 const s=shape(config("dark"),[{...viewer,darkvisionFeet:20}]);
 assert.equal(s.see.length,1);assert.ok(Array.isArray(s.see[0]));assert.ok(area(s.see[0])>.12&&area(s.see[0])<.13);
});
test("table view retains both viewer regions",()=>{
 const s=shape(config("bright",{walls:[wall]}),[viewer,{position:p(.75,.5),darkvisionFeet:0}]);
 assert.equal(s.see.length,2);assert.ok(Math.abs(s.see.reduce((n,p)=>n+area(p),0)-1)<.0001);
});
test("rounding, stable output, point cap and ambient inference",()=>{
 const c=config("bright"),engine=prepare(c,grid),args={engine,grid,viewers:[viewer]};
 assert.deepEqual(sightShape(args),sightShape(args));assert.equal(sightShape(args).ambient,"lit");
 const poly=Array.from({length:MAX_POINTS},()=>p(.123456,.987654));
 const fake={visibility:()=>({losPolygon:poly,illuminationMasks:null})};
 const s=sightShape({engine:fake,grid,viewers:[viewer]});
 assert.deepEqual(s.see[0][0],p(.1235,.9877));assert.equal(s.see[0].length,MAX_POINTS);
 // more points than the plain form holds: the packed form, where 2000 times the same point is no area
 assert.deepEqual(sightShape({engine:fake,grid,viewers:[viewer,viewer]}),{ambient:"lit",see:[],areas:[]});
 assert.throws(()=>sightShape({...args,ambient:"dark"}),/does not match/);
 assert.deepEqual(sightShape({engine,grid,viewers:[],ambient:"bright"}),{ambient:"bright",see:[]});
});
