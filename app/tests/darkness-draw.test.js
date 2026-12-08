"use strict";
const test=require("node:test"),assert=require("node:assert/strict");
const {draw}=require("../client/darkness-draw");
const p=(x,y)=>({x,y}),box=(x,y,w,h)=>[p(x,y),p(x+w,y),p(x+w,y+h),p(x,y+h)];
// Recording context with a sampled pixel model of path clipping. Test points
// lie strictly inside/outside edges, so no antialiasing assumptions are made.
function context(){
 const calls=[],paint=new Map(),stack=[],samples=[];
 for(let y=5;y<100;y+=10)for(let x=5;x<100;x+=10)samples.push({x,y});
 let allowed=new Set(samples),paths=[],current=null,color;
 const inPoly=(q,poly)=>{let hit=false;for(let i=0,j=poly.length-1;i<poly.length;j=i++){const a=poly[i],b=poly[j];if((a.y>q.y)!==(b.y>q.y)&&q.x<(b.x-a.x)*(q.y-a.y)/(b.y-a.y)+a.x)hit=!hit;}return hit;};
 const ctx={
  save(){calls.push("save");stack.push({allowed,color});},restore(){calls.push("restore");({allowed,color}=stack.pop());},
  beginPath(){calls.push("beginPath");paths=[];current=null;},
  rect(x,y,w,h){calls.push("rect");paths.push(box(x,y,w,h));},
  moveTo(x,y){calls.push("moveTo");current=[p(x,y)];paths.push(current);},
  lineTo(x,y){calls.push("lineTo");current.push(p(x,y));},closePath(){calls.push("closePath");},
  clip(rule){calls.push("clip:"+rule);allowed=new Set([...allowed].filter(q=>{const n=paths.filter(poly=>inPoly(q,poly)).length;return rule==="evenodd"?n%2:n>0;}));},
  set fillStyle(v){color=v;calls.push("style:"+v);},get fillStyle(){return color;},
  fillRect(){calls.push("fillRect");for(const q of allowed){const key=q.x+","+q.y;assert.ok(!paint.has(key),"overlapping veil at "+key);paint.set(key,color);}}
 };
 return {ctx,calls,paint,stack};
}
const run=(see,extra={})=>{const r=context();draw(r.ctx,{shape:{ambient:"dark",see},width:100,height:100,style:{dark:"dark",explored:"veil"},...extra});assert.equal(r.stack.length,0);return r;};
test("empty shape covers entire map with one flat fill",()=>{
 const r=run([]);assert.equal(r.paint.size,100);assert.deepEqual(r.calls,["save","style:dark","fillRect","restore"]);
});
test("one visible polygon clips darkness and leaves visible pixels untouched",()=>{
 const r=run([box(0,0,.5,1)]);assert.equal(r.paint.size,50);assert.ok(!r.paint.has("25,55"));assert.equal(r.paint.get("75,55"),"dark");
 assert.deepEqual(r.calls.slice(0,5),["save","save","beginPath","rect","moveTo"]);
 assert.ok(r.calls.indexOf("clip:evenodd")<r.calls.indexOf("fillRect"));
});
test("overlapping table polygons are unioned, not XORed",()=>{
 const r=run([box(0,0,.6,1),box(.4,0,.6,1)]);assert.equal(r.paint.size,0);
});
test("LOS intersect union of overlapping masks leaves only exact visible pixels",()=>{
 const r=run([{los:box(0,0,.6,1),lit:[box(.2,.2,.5,.4),box(.3,.3,.5,.5)]}]);
 assert.ok(!r.paint.has("45,45"));assert.equal(r.paint.get("75,45"),"dark");assert.equal(r.paint.get("15,45"),"dark");
});
test("multiple compound viewers and simple regions leave union untouched",()=>{
 const r=run([{los:box(0,0,.5,1),lit:[box(0,0,.5,.5)]},{los:box(.5,0,.5,1),lit:[box(.5,.5,.5,.5)]},box(.4,.4,.2,.2)]);
 assert.ok(!r.paint.has("25,25"));assert.ok(!r.paint.has("75,75"));assert.ok(!r.paint.has("45,55"));assert.equal(r.paint.get("25,75"),"dark");
});
test("explored squares receive lighter veil only outside sight, including calibrated offsets",()=>{
 const grid={width:100,height:100,squareSizePx:20,offsetXPx:10,offsetYPx:10};
 const r=run([box(0,0,.2,1)],{grid,explored:{visibleNow:[],exploredNotVisible:[0,1,1],neverSeen:[]}});
 assert.ok(!r.paint.has("15,15"));assert.equal(r.paint.get("25,15"),"veil");assert.equal(r.paint.get("35,15"),"veil");assert.equal(r.paint.get("55,15"),"dark");
});
test("squares hidden by hand are never left clear: dark, or the lighter veil where also explored, each painted once",()=>{
 const grid={width:100,height:100,squareSizePx:20,offsetXPx:0,offsetYPx:0};
 // seen: the left 60 pixels. Hidden: squares 0 and 1 inside it, 4 and 9 outside it. Explored: 1, 9 and 6.
 const r=run([box(0,0,.6,1)],{grid,hidden:[0,1,4,9,9],explored:{visibleNow:[],exploredNotVisible:[1,9,6],neverSeen:[]}});
 assert.equal(r.paint.get("5,5"),"dark");assert.equal(r.paint.get("15,15"),"dark");
 assert.equal(r.paint.get("25,5"),"veil");assert.equal(r.paint.get("35,15"),"veil");
 assert.equal(r.paint.get("85,5"),"dark");assert.equal(r.paint.get("85,25"),"veil");
 assert.ok(!r.paint.has("25,25"),"an explored square in sight stays clear");assert.ok(!r.paint.has("45,5"));assert.ok(!r.paint.has("5,25"));
 assert.equal(r.paint.get("65,5"),"dark");assert.equal(r.paint.get("85,85"),"dark");
 // with nothing explored, and with no sight at all
 const plain=run([box(0,0,.6,1)],{grid,hidden:[0]});
 assert.equal(plain.paint.get("5,5"),"dark");assert.ok(!plain.paint.has("25,5"));assert.equal(plain.paint.size,44);
 assert.equal(run([],{grid,hidden:[0,7]}).paint.size,100);
 assert.throws(()=>run([],{hidden:[0]}),/Grid required/);
 assert.throws(()=>run([],{grid,hidden:[25]}),/Invalid explored square/);
});
