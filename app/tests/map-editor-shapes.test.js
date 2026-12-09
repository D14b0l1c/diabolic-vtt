"use strict";
const test=require("node:test"),assert=require("node:assert/strict");
const fs=require("node:fs"),path=require("node:path"),vm=require("node:vm");
const S=require("../client/map-editor-shapes"),V=require("../engine/vision"),Check=require("../engine/vision-check");
const p=(x,y)=>({x,y}),wall=(a,b)=>({a,b}),reverse=s=>wall(s.b,s.a);
const config=walls=>({ambient:"bright",walls,doors:[],windows:[],lights:[]});
const valid=walls=>{assert.deepEqual(V.validateConfig(config(walls)).walls,walls);return walls;};
const near=(actual,expected)=>assert.ok(Math.abs(actual-expected)<1e-12,actual+" != "+expected);
test("rectangle starts at the top and runs clockwise for every corner order",()=>{
 const a=p(.2,.3),b=p(.8,.7);
 const expected=[wall(p(.2,.3),p(.8,.3)),wall(p(.8,.3),p(.8,.7)),
   wall(p(.8,.7),p(.2,.7)),wall(p(.2,.7),p(.2,.3))];
 for(const [first,second] of [[a,b],[b,a],[p(.2,.7),p(.8,.3)],[p(.8,.3),p(.2,.7)]])
   assert.deepEqual(valid(S.rectangle(first,second)),expected);
});
test("outline follows all picture edges or the requested inset",()=>{
 assert.deepEqual(valid(S.outline(0)),[wall(p(0,0),p(1,0)),wall(p(1,0),p(1,1)),wall(p(1,1),p(0,1)),wall(p(0,1),p(0,0))]);
 assert.deepEqual(valid(S.outline(.125)),S.rectangle(p(.125,.125),p(.875,.875)));
 assert.equal(valid(S.outline(.499)).length,4);
});
test("rectangle and outline refuse zero dimensions and invalid coordinates or margins",()=>{
 for(const f of [()=>S.rectangle(p(.2,.3),p(.2,.7)),()=>S.rectangle(p(.2,.3),p(.8,.3)),
  ()=>S.rectangle(p(.2,.3),p(.2,.3)),()=>S.rectangle(null,p(1,1)),
  ()=>S.rectangle(p(-1,0),p(1,1)),()=>S.rectangle(p(0,NaN),p(1,1)),
  ()=>S.rectangle(p("0",0),p(1,1)),()=>S.rectangle(p(0,0),p(1,Infinity))])assert.throws(f);
 for(const n of [-.1,.5,.6,NaN,Infinity,"0",null,undefined])assert.throws(()=>S.outline(n));
});
test("withDoor replaces a wall in place with two solid pieces and a separate gap",()=>{
 const walls=S.outline(0),result=S.withDoor(walls,1,.5,.25);
 const expected=[walls[0],wall(p(1,0),p(1,.375)),wall(p(1,.625),p(1,1)),walls[2],walls[3]];
 assert.deepEqual(valid(result.walls),expected);
 assert.deepEqual(result.gap,wall(p(1,.375),p(1,.625)));
 valid([result.gap]);valid([...result.walls,result.gap]);
 assert.equal(walls.length,4);
});
test("door gap has absolute normalized width on short diagonal and reversed walls",()=>{
 const original=wall(p(.2,.2),p(.6,.6)),width=.1;
 for(const s of [original,reverse(original)]){
   const result=S.withDoor([s],0,.35,width),{a,b}=result.gap;
   valid(result.walls);valid([result.gap]);valid([...result.walls,result.gap]);
   near(Math.hypot(b.x-a.x,b.y-a.y),width);
   near((a.x+b.x)/2,s.a.x+(s.b.x-s.a.x)*.35);
   near((a.y+b.y)/2,s.a.y+(s.b.y-s.a.y)*.35);
   assert.deepEqual(result.walls[0],wall(s.a,a));assert.deepEqual(result.walls[1],wall(b,s.b));
 }
});
test("door splitting refuses invalid widths positions indices and too-short pieces",()=>{
 const walls=[wall(p(0,0),p(1,0))];
 for(const [index,at,width] of [[-1,.5,.1],[1,.5,.1],[.5,.5,.1],[0,-.1,.1],[0,1.1,.1],
  [0,.5,0],[0,.5,-.1],[0,.5,1.1],[0,.5,1],[0,.0005,.0001],[0,.9995,.0001],
  [0,.5,NaN],[0,Infinity,.1],[0,".5",.1],[0,.5,".1"]])
   assert.throws(()=>S.withDoor(walls,index,at,width));
 assert.throws(()=>S.withDoor([],0,.5,.1));
 assert.throws(()=>S.withDoor([wall(p(0,0),p(0,0))],0,.5,.1));
 const short=[wall(p(0,0),p(.1,0))];
 assert.throws(()=>S.withDoor(short,0,.5,.099));
 assert.throws(()=>S.withDoor(short,0,.5,.11));
 const exact=S.withDoor(walls,0,.5,.998);
 valid(exact.walls);near(exact.walls[0].b.x,.001);near(1-exact.walls[1].a.x,.001);
});
test("polygon preserves supplied order and closes last point to first",()=>{
 const points=[p(.1,.1),p(.8,.2),p(.7,.7),p(.4,.4),p(.1,.8)];
 assert.deepEqual(valid(S.polygon(points)),points.map((a,i)=>wall(a,points[(i+1)%points.length])));
 const triangle=points.slice(0,3).reverse();
 assert.deepEqual(valid(S.polygon(triangle)),triangle.map((a,i)=>wall(a,triangle[(i+1)%triangle.length])));
});
test("polygon refuses too few points repeated neighbours including closure and invalid points",()=>{
 const a=p(0,0),b=p(1,0),c=p(1,1);
 for(const points of [null,{},[],[a,b],[a,a,c],[a,b,b],[a,b,c,a],
   [a,b,p(2,0)],[a,b,null],[a,b,p(NaN,0)],[a,,c]])
   assert.throws(()=>S.polygon(points));
});
test("dedupe removes a shared room wall in either direction preserving added order",()=>{
 const left=S.rectangle(p(0,0),p(.5,.5)),right=S.rectangle(p(.5,0),p(1,.5));
 const expected=right.slice(0,3);
 assert.deepEqual(valid(S.dedupe(left,right)),expected);
 assert.deepEqual(valid(S.dedupe(left,right.map(reverse))),expected.map(reverse));
 valid([...left,...S.dedupe(left,right)]);
 assert.deepEqual(valid(S.dedupe(left,left)),[]);
});
test("dedupe uses one millionth endpoint distance and does not remove partial overlaps",()=>{
 const a=wall(p(.1,.2),p(.6,.2));
 const close=wall(p(.1+.5e-6,.2),p(.6,.2+.5e-6));
 const far=wall(p(.1+2e-6,.2),p(.6,.2));
 const overlap=wall(p(.2,.2),p(.7,.2));
 assert.deepEqual(valid(S.dedupe([a],[close,reverse(close),far,overlap,reverse(far)])),[far,overlap]);
 assert.deepEqual(valid(S.dedupe([],[a,reverse(a)])),[a]);
 assert.deepEqual(valid(S.dedupe([],[])),[]);
 for(const args of [[null,[]],[[],null],[[null],[]],[[],[wall(p(0,0),p(0,0))]],[new Array(1),[]]])
   assert.throws(()=>S.dedupe(...args));
});
test("every helper leaves deep-frozen inputs unchanged and outputs detached endpoints",()=>{
 const freeze=o=>{if(o&&typeof o==="object"){Object.values(o).forEach(freeze);Object.freeze(o);}return o;};
 const points=freeze([p(.2,.2),p(.8,.2),p(.8,.8)]),walls=freeze(S.outline(.1)),before=JSON.stringify({points,walls});
 const rect=valid(S.rectangle(points[0],points[2])),poly=valid(S.polygon(points));
 const door=S.withDoor(walls,0,.5,.2),deduped=valid(S.dedupe([],walls));
 valid(door.walls);valid([door.gap]);
 rect[0].a.x=0;poly[0].a.x=0;door.walls[0].a.x=0;door.gap.a.y=0;deduped[0].a.x=0;
 assert.equal(JSON.stringify({points,walls}),before);
});
test("split door closes and opens a passage in the real vision engine",()=>{
 const split=S.withDoor([wall(p(.5,0),p(.5,1))],0,.5,.2);
 const c={...config(valid(split.walls)),doors:[{...split.gap,state:"closed"}]};
 assert.equal(V.lineOfSight(c,p(.25,.5),p(.75,.5)),false);
 const opened={...c,doors:[{...split.gap,state:"open"}]};
 assert.equal(V.lineOfSight(opened,p(.25,.5),p(.75,.5)),true);
 assert.equal(V.lineOfSight(opened,p(.25,.2),p(.75,.2)),false);
});
test("plain browser script exports the same standalone geometry helpers",()=>{
 const ctx=vm.createContext({});
 vm.runInContext(fs.readFileSync(path.join(__dirname,"../client/map-editor-shapes.js"),"utf8"),ctx);
 const result=ctx.MapEditorShapes.outline(.125);
 assert.deepEqual(JSON.parse(JSON.stringify(result)),S.outline(.125));
});

test("uncovered sides retain only the uncovered intervals in either direction",()=>{
 const side=wall(p(0,.5),p(1,.5)),middle=wall(p(.25,.5),p(.75,.5)),left=wall(p(0,.5),p(.5,.5));
 const cut=(existing,added=[side])=>valid(S.uncovered(existing,added,Check.collinear));
 const ends=[wall(p(0,.5),p(.25,.5)),wall(p(.75,.5),p(1,.5))];
 assert.deepEqual(cut([middle]),ends);
 assert.deepEqual(cut([reverse(middle)],[reverse(side)]),ends.slice().reverse().map(reverse));
 assert.deepEqual(cut([left]),[wall(p(.5,.5),p(1,.5))]);
 assert.deepEqual(cut([ends[0],ends[1]]),[middle]);
 assert.deepEqual(cut([left,wall(p(.5,.5),p(1,.5))]),[]);
 assert.deepEqual(cut([wall(p(.25,.5-1e-6),p(.75,.5-1e-6))]),[side]);
 assert.deepEqual(cut([wall(p(.25,.5+5e-11),p(.75,.5+5e-11))]),ends);
 assert.deepEqual(cut([wall(p(.5,0),p(.5,1))]),[side]);
});
