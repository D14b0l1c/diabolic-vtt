"use strict";
const test=require("node:test"),assert=require("node:assert/strict");
const M=require("../engine/movement"),G=require("../engine/map-grid");
const p=(x,y)=>({x,y}),seg=(a,b)=>({a,b}),grid={width:1000,height:1000,squaresAcross:10};
const config=(extra={})=>({ambient:"bright",walls:[],doors:[],windows:[],lights:[],...extra});
const wall=seg(p(.5,0),p(.5,1)),from=p(.15,.55),to=p(.85,.55);
const args=(extra={})=>({config:config({walls:[wall]}),grid,from,to,size:1,...extra});
const deny=(kind,index,stop)=>({blocked:true,by:{kind,index},stop}),clear=stop=>({blocked:false,by:null,stop});
function same(actual,expected){
 assert.equal(actual.blocked,expected.blocked);assert.deepEqual(actual.by,expected.by);
 assert.ok(Math.abs(actual.stop.x-expected.stop.x)<1e-10&&Math.abs(actual.stop.y-expected.stop.y)<1e-10,JSON.stringify(actual));
}
const both=(a,expected)=>{for(const f of [M.blocked,M.path])same(f(a),expected);};
test("wall window and closed door block, open door does not",()=>{
 both(args(),deny("wall",0,p(.45,.55)));
 both(args({config:config({windows:[wall]})}),deny("window",0,p(.45,.55)));
 both(args({config:config({doors:[{...wall,state:"open"},{...wall,state:"closed"}]})}),deny("door",1,p(.45,.55)));
 both(args({config:config({doors:[{...wall,state:"open"}]})}),clear(to));
 both(args({config:null}),clear(to));
});
test("first barrier is selected by travel order not array order",()=>{
 const c=config({walls:[seg(p(.7,0),p(.7,1))],windows:[seg(p(.3,0),p(.3,1))]});
 both(args({config:c}),deny("window",0,p(.25,.55)));
 both(args({config:c,from:to,to:from}),deny("wall",0,p(.75,.55)));
});
test("free endpoint touch is allowed and a closed corner blocks",()=>{
 const a=seg(p(.5,.55),p(.65,.85)),b=seg(p(.5,.55),p(.65,.25));
 both(args({config:config({walls:[a]})}),clear(to));
 both(args({config:config({walls:[a,b]})}),deny("wall",0,p(.45,.55)));
 both(args({config:config({walls:[a],doors:[{...b,state:"open"}]})}),clear(to));
 both(args({config:config({walls:[a],doors:[{...b,state:"closed"}]})}),deny("wall",0,p(.45,.55)));
 const tangent=seg(p(.5,.55),p(.35,.85));
 both(args({config:config({walls:[a,tangent]})}),clear(to));
});
test("large token corner tracks cross while boundary contact remains allowed",()=>{
 const c=config({walls:[seg(p(.5,.62),p(.5,.8))]});
 both(args({config:c,from:p(.2,.5),to:p(.8,.5),size:1}),clear(p(.8,.5)));
 both(args({config:c,from:p(.2,.6),to:p(.8,.6),size:2}),deny("wall",0,p(.4,.6)));
 const tangent=config({walls:[seg(p(.1,.7),p(.9,.7))]});
 both(args({config:tangent,from:p(.2,.6),to:p(.8,.6),size:2}),clear(p(.8,.6)));
});
test("large token uses the specified one hundredth square corner inset",()=>{
 const a={from:p(.2,.6),to:p(.8,.6),size:2};
 both(args({...a,config:config({walls:[seg(p(.5,.6995),p(.5,.8))]})}),clear(a.to));
 both(args({...a,config:config({walls:[seg(p(.5,.698),p(.5,.8))]})}),deny("wall",0,p(.4,.6)));
});
test("a token starting exactly on a wall may leave either side",()=>{
 for(const target of [p(.15,.55),p(.85,.55)])both(args({from:p(.5,.55),to:target}),clear(target));
 both(args({to:p(.5,.55)}),clear(p(.5,.55)));
});
test("sliding along a wall and stationary movement are allowed",()=>{
 const a=p(.5,.25),b=p(.5,.75);
 both(args({from:a,to:b}),clear(b));
 both(args({from:a,to:a}),clear(a));
 both(args({from:p(.45,.25),to:p(.45,.75)}),clear(p(.45,.75)));
});
test("blocked first step stops at the original square",()=>{
 both(args({from:p(.45,.55),to:p(.55,.55)}),deny("wall",0,p(.45,.55)));
});
test("intermediate centre contact cannot tunnel through a wall",()=>{
 const c=config({walls:[seg(p(.45,0),p(.45,1))]});
 both(args({config:c}),deny("wall",0,p(.35,.55)));
});
test("calibrated grid stopping respects offsets",()=>{
 const g={width:1000,height:800,squareSizePx:50,offsetXPx:10,offsetYPx:20};
 const map=G.createGrid(1000,800,20,{squareSizePx:50,offsetXPx:10,offsetYPx:20});
 const a=map.arrivalSquareToPoint(2,4),b=map.arrivalSquareToPoint(15,4);
 both(args({grid:g,from:a,to:b}),deny("wall",0,map.arrivalSquareToPoint(9,4)));
});
test("00 Start 524 by 495 scripted walk through a door and past a window",()=>{
 const g={width:524,height:495,squaresAcross:30},map=G.createGrid(524,495,30),at=(c,r)=>map.arrivalSquareToPoint(c,r);
 const x=.5,y0=at(0,10).y-.5*map.squareSizePx/g.height,y1=y0+map.squareSizePx/g.height;
 const c=config({walls:[seg(p(x,0),p(x,y0)),seg(p(x,y1),p(x,1))],doors:[{...seg(p(x,y0),p(x,y1)),state:"closed"}],windows:[seg(p(.7,0),p(.7,1))]});
 const a={grid:g,config:c,from:at(10,10),to:at(18,10),size:1};
 both(a,deny("door",0,at(14,10)));
 const opened={...c,doors:[{...c.doors[0],state:"open"}]};
 both({...a,config:opened},clear(a.to));
 both({...a,config:opened,from:a.to,to:at(25,10)},deny("window",0,at(20,10)));
});
test("multi-square path tests its actual adjacent steps rather than just a chord",()=>{
 const a=args({from:p(.15,.15),to:p(.45,.35),config:config({walls:[seg(p(.245,.216),p(.255,.216))]})});
 same(M.blocked(a),deny("wall",0,a.from));
 same(M.path(a),clear(a.to));
 const b={...a,config:config({walls:[seg(p(.22,.23),p(.24,.23))]})};
 same(M.blocked(b),clear(b.to));
 same(M.path(b),deny("wall",0,b.from));
});
test("a turn through a barrier at an intermediate centre blocks, free end does not",()=>{
 const a=args({from:p(.15,.15),to:p(.45,.35),config:config({walls:[seg(p(.25,.24),p(.25,.26))]})});
 same(M.path(a),deny("wall",0,a.from));
 const b={...a,config:config({walls:[seg(p(.25,.25),p(.25,.4))]})};
 same(M.path(b),clear(b.to));
});
test("deep frozen inputs are unchanged and output is deterministic",()=>{
 const freeze=o=>{if(o&&typeof o==="object"){Object.values(o).forEach(freeze);Object.freeze(o);}return o;};
 const a=freeze(args()),before=JSON.stringify(a);
 for(const f of [M.blocked,M.path]){
   const result=f(a);assert.deepEqual(result,f(a));result.stop.x=0;
   assert.equal(JSON.stringify(a),before);
 }
});
