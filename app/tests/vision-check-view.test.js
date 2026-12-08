"use strict";
const test=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path");
const V=require("../client/vision-check-view"),G=require("../engine/map-grid"),C=require("../engine/vision-check");
const p=(x,y)=>({x,y}),f=(level,code,where={},text=code)=>({level,code,text,where}),report=(...findings)=>({ok:!findings.some(f=>f.level==="problem"),findings});
const grid={width:1000,height:800,squaresAcross:20};
test("rows order problems first, preserve targets and merge identical findings",()=>{
 const a=f("advice","crossings"),b=f("problem","short",{kind:"wall",index:2}),c=f("problem","gap",{segments:[{kind:"wall",index:1},{kind:"door",index:0}]});
 const r=V.rows(report(a,b,a,c,b,f("problem","short",{kind:"wall",index:3})));
 assert.deepEqual(r.map(x=>[x.code,x.count]),[["short",2],["gap",1],["short",1],["crossings",2]]);
 assert.deepEqual(r[0].target,{kind:"wall",index:2});assert.deepEqual(r[1].target,c.where.segments);assert.equal(r[3].target,null);
});
test("summary counts original problems and advice",()=>{
 assert.equal(V.summary(report()),"Ready to switch vision on, with 0 pieces of advice.");
 assert.equal(V.summary(report(f("problem","short"),f("advice","dark"))),"1 thing to fix before switching vision on, with 1 piece of advice.");
 assert.equal(V.summary(report(f("problem","short"),f("problem","short"))),"2 things to fix before switching vision on, with 0 pieces of advice.");
});
test("highlights use picture pixels, rings and marked lines with fixed colours",()=>{
 const a=p(.1,.2),b=p(.3,.4),c=p(.5,.6),d=p(.7,.8);
 const r=report(f("problem","duplicate",{segments:[{kind:"wall",index:0},{kind:"wall",index:1}],points:[a,b,c,d]}),f("advice","arrival-separated",{points:[a,b]}));
 const h=V.highlights(r,{width:1000,height:500});
 assert.equal(h.filter(x=>x.shape==="line").length,2);assert.equal(h.filter(x=>x.shape==="circle").length,6);
 assert.deepEqual(h[0],{shape:"line",role:"vision-check-problem",x1:100,y1:100,x2:300,y2:200,stroke:"#ff4d4d",width:3,dash:"5 3"});
 assert.equal(h.at(-1).stroke,"#ffb020");
 const gap=report(f("problem","gap",{segments:[{kind:"wall",index:0},{kind:"wall",index:1}],points:[b,c]}));
 assert.equal(V.highlights(gap,{width:1000,height:500}).filter(x=>x.shape==="line").length,0);
 assert.equal(V.highlights(gap,{width:1000,height:500,vision:{walls:[{a,b},{a:c,b:d}]}}).filter(x=>x.shape==="line").length,2);
});
test("arrival candidates match placement grid for legacy and calibrated grids",()=>{
 const scene={arrival:{x:[.5,.48,.55],y:[.76,.72]}};
 for(const g of [grid,{width:1000,height:800,squareSizePx:40,offsetXPx:10,offsetYPx:5}]){
   const made=G.createGrid(g.width,g.height,g.squaresAcross??30,g.squareSizePx?{squareSizePx:g.squareSizePx,offsetXPx:g.offsetXPx,offsetYPx:g.offsetYPx}:undefined);
   const expected=made.arrivalCandidates(scene.arrival).filter((p,i,a)=>a.findIndex(q=>p.x===q.x&&p.y===q.y)===i);
   assert.deepEqual(V.arrivalPoints(scene,g),expected);
 }
 assert.deepEqual(V.arrivalPoints({},grid),[]);assert.deepEqual(V.arrivalPoints({arrival:{x:[2],y:[0,1]}},grid),[]);
});
test("every checker finding code produces a row",()=>{
 const source=fs.readFileSync(path.join(__dirname,"../engine/vision-check.js"),"utf8");
 const codes=[...new Set([...source.matchAll(/add\("(problem|advice)","([^"]+)"/g)].map(m=>m[2]))];
 assert.ok(codes.length>=16);
 for(const code of codes)assert.equal(V.rows(report(f("problem",code)))[0].code,code);
});
test("deep frozen input and deterministic output",()=>{
 const freeze=o=>{if(o&&typeof o==="object"){Object.values(o).forEach(freeze);Object.freeze(o);}return o;};
 const r=freeze(report(f("problem","short",{kind:"wall",index:0,points:[p(.1,.1),p(.2,.2)]}))),size=freeze({width:1000,height:800}),before=JSON.stringify(r);
 assert.deepEqual(V.rows(r),V.rows(r));assert.deepEqual(V.highlights(r,size),V.highlights(r,size));V.summary(r);assert.equal(JSON.stringify(r),before);
});
test("real 00 Start scene supplies authored arrival candidates to checker",()=>{
 const scenes=JSON.parse(fs.readFileSync(path.join(__dirname,"../../campaigns/halloween-haunted-mansion/content/room-scenes.json"),"utf8"));
 const scene=scenes.rooms["00 Start"];assert.ok(scene.arrival);
 const points=V.arrivalPoints(scene,grid);assert.ok(points.length>0);
 const made=G.createGrid(grid.width,grid.height,grid.squaresAcross);
 assert.deepEqual(points,made.arrivalCandidates(scene.arrival).filter((p,i,a)=>a.findIndex(q=>p.x===q.x&&p.y===q.y)===i));
 const result=C.check({config:{ambient:"bright",walls:[],doors:[],windows:[],lights:[]},grid,picture:grid,arrival:points});
 assert.equal(result.ok,true);assert.equal(V.rows(result)[0].code,"empty");
});

test("empty setup never says ready to switch on",()=>{
 const message="Nothing is set up for this room yet.";
 assert.equal(V.summary(report(f("advice","empty"))),message);
 assert.equal(V.summary(report(f("advice","empty"),f("advice","crossings"))),message);
 assert.equal(V.summary(C.check({config:null,grid})),message);
 assert.equal(V.summary(C.check({config:{ambient:"bright",walls:[],doors:[],windows:[],lights:[]},grid})),message);
});

test("room-wide arrival separation is one row and highlights every affected square",()=>{
 const arrival=[p(.2,.2),p(.2,.4),p(.2,.6),p(.2,.8),p(.8,.3),p(.8,.7)];
 const result=C.check({config:{ambient:"bright",walls:[{a:p(.5,0),b:p(.5,1)}],doors:[],windows:[],lights:[]},grid,arrival});
 assert.deepEqual(V.rows(result),[{level:"advice",code:"arrival-separated",text:"Some heroes would arrive out of sight of each other.",target:null,count:1}]);
 assert.equal(V.highlights(result,grid).filter(s=>s.shape==="circle").length,arrival.length);
});
