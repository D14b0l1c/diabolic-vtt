"use strict";
const test=require("node:test"),assert=require("node:assert/strict");
const {pathCost}=require("../engine/terrain-cost");
const p=(x,y)=>({x,y}),grid={width:1000,height:1000,squaresAcross:10};
const box=(x,y,w,h)=>[p(x,y),p(x+w,y),p(x+w,y+h),p(x,y+h)];
const area=(points,extra={})=>({points,difficultTerrain:true,hazard:false,obscured:false,...extra});
const read=(areas,path,g=grid)=>pathCost({areas,path,grid:g});
function cost(actual,distance,difficult){
 for(const [key,value] of Object.entries({distanceFeet:distance,difficultFeet:difficult,costFeet:distance+difficult}))
   assert.ok(Math.abs(actual[key]-value)<1e-8,key+": "+actual[key]+" != "+value);
}
test("ordinary distance and difficult portions are priced in feet",()=>{
 const a=area(box(.4,.4,.2,.2));
 cost(read([], [p(.1,.5),p(.9,.5)]),40,0);
 cost(read([a],[p(.1,.5),p(.9,.5)]),40,10);
 cost(read([a],[p(.45,.5),p(.55,.5)]),5,5);
 cost(read([a],[p(.5,.5),p(.9,.5)]),20,5);
 cost(read([a],[p(.9,.5),p(.5,.5)]),20,5);
});
test("overlapping terrain never stacks and hazard or obscured alone does not cost extra",()=>{
 const a=area(box(.2,.4,.4,.2)),b=area(box(.4,.4,.4,.2));
 cost(read([a,b,a],[p(0,.5),p(1,.5)]),50,30);
 cost(read([area(box(.2,.4,.4,.2),{difficultTerrain:false,hazard:true,obscured:true})],[p(0,.5),p(1,.5)]),50,0);
});
test("concave areas, boundary travel, point contact and repeated path legs",()=>{
 const u=area([p(.2,.2),p(.8,.2),p(.8,.8),p(.6,.8),p(.6,.4),p(.4,.4),p(.4,.8),p(.2,.8)]);
 cost(read([u],[p(.1,.6),p(.9,.6)]),40,20);
 cost(read([u],[p(.1,.2),p(.9,.2)]),40,30);
 const a=area(box(.4,.4,.2,.2));
 cost(read([a],[p(.1,.7),p(.7,.1)]),30*Math.SQRT2,0);
 cost(read([a],[p(.1,.5),p(.9,.5),p(.1,.5)]),80,20);
 cost(read([a],[p(.5,.5),p(.5,.5)]),0,0);
 cost(read([a],[p(.5,.5)]),0,0);
});
test("physical scale handles rectangular pictures and calibration without snapping",()=>{
 const g={width:1000,height:500,squaresAcross:10};
 cost(read([], [p(.1,.1),p(.5,.9)],g),20*Math.SQRT2,0);
 const calibrated={width:1000,height:500,squareSizePx:50,offsetXPx:10,offsetYPx:20};
 cost(read([area(box(.4,.4,.2,.2))],[p(.1,.5),p(.9,.5)],calibrated),80,20);
});
test("validation and immutable inputs",()=>{
 for(const path of [[],null,[null],[p(-.1,0)],[p(NaN,0)], [{x:0,y:0,z:0}],new Array(2),Array(257).fill(p(0,0))])
   assert.throws(()=>read([],path));
 assert.throws(()=>read([area([])],[p(0,0)]));
 assert.throws(()=>read([],[p(0,0)],{...grid,squaresAcross:0}));
 const input={areas:[area(box(.4,.4,.2,.2))],path:[p(.1,.5),p(.9,.5)],grid:{...grid}};
 const freeze=o=>{if(o&&typeof o==="object"){Object.values(o).forEach(freeze);Object.freeze(o);}return o;};
 const before=JSON.stringify(input);freeze(input);
 assert.deepEqual(pathCost(input),pathCost(input));assert.equal(JSON.stringify(input),before);
});
