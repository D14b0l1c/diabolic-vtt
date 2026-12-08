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
 assert.throws(()=>sightShape({engine:fake,grid,viewers:[viewer,viewer]}),/2000/);
 assert.throws(()=>sightShape({...args,ambient:"dark"}),/does not match/);
 assert.deepEqual(sightShape({engine,grid,viewers:[],ambient:"bright"}),{ambient:"bright",see:[]});
});

const pointsInShape=s=>s.see.reduce((n,r)=>n+(Array.isArray(r)?r.length:r.los.length+r.lit.reduce((m,p)=>m+p.length,0)),0);
function insidePoly(poly,p){
 let inside=false;
 for(let i=0,j=poly.length-1;i<poly.length;j=i++){
   const a=poly[i],b=poly[j];if((a.y>p.y)!==(b.y>p.y)&&p.x<(b.x-a.x)*(p.y-a.y)/(b.y-a.y)+a.x)inside=!inside;
 }
 return inside;
}
const sees=(s,p)=>s.see.some(r=>Array.isArray(r)?insidePoly(r,p):insidePoly(r.los,p)&&r.lit.some(q=>insidePoly(q,p)));
const manyLights=()=>Array.from({length:64},(_,i)=>({position:p((i%8+.5)/8,(Math.floor(i/8)+.5)/8),brightFeet:3,dimFeet:9}));
const six=Array.from({length:6},(_,i)=>({position:p(.1+i*.15,.5),darkvisionFeet:i%2?10:0}));
test("64 legal lights for one hero and six heroes fit the point cap",()=>{
 const c=config("dark",{lights:manyLights()});
 for(const viewers of [[viewer],six]){
   const s=shape(c,viewers);assert.ok(pointsInShape(s)<=MAX_POINTS);assert.ok(pointsInShape(s)>0);assert.ok(["dropped","simplified","minimal"].includes(s.reduced));
   assert.deepEqual(s,shape(c,viewers));
 }
});
test("reduced shape never reveals a dark sample in exact geometry",()=>{
 const c=config("dark",{walls:[wall],lights:manyLights()}),engine=prepare(c,grid);
 const s=sightShape({engine,grid,viewers:six,ambient:"dark"});
 const exact={see:six.map(v=>{const r=engine.visibility(v);return {los:r.losPolygon,lit:r.illuminationMasks};})};
 let lit=0,dark=0;
 for(let i=0;i<200;i++){
   const q=p(((i*73)%997+.5)/997,((i*131)%991+.5)/991);
   if(sees(s,q)){lit++;assert.ok(sees(exact,q));assert.ok(six.some(v=>["bright","dim"].includes(engine.classify(v,q))));}else dark++;
 }
 assert.ok(lit>0);assert.ok(dark>0);
});
test("small room JSON stays byte-for-byte identical",()=>{
 for(const c of [config(),config("dim",{walls:[wall]}),config("dark",{lights:[{position:p(.4,.5),brightFeet:5,dimFeet:10}]}),config("dark")]){
   const engine=prepare(c,grid),v=engine.visibility(viewer),round=p=>p.map(q=>({x:Math.round(q.x*10000)/10000,y:Math.round(q.y*10000)/10000}));
   const see=v.illuminationMasks===null?[round(v.losPolygon)]:v.singlePolygon?v.polygon.length>=3?[round(v.polygon)]:[]:[{los:round(v.losPolygon),lit:v.illuminationMasks.map(round)}];
   assert.equal(JSON.stringify(shape(c)),JSON.stringify({ambient:c.ambient,see}));
 }
});
