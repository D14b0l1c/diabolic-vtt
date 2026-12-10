"use strict";
const test=require("node:test"),assert=require("node:assert/strict");
const {lint}=require("../engine/map-setup-lint"),Configuration=require("../engine/map-configuration");
const p=(x,y)=>({x,y}),wall=(a,b,more={})=>({a,b,...more});
const map="/map-uploads/room.png",grid={width:300,height:300,squaresAcross:30};
const setup=(more={},extra={})=>Configuration.validateEnvelope({
 version:1,map,vision:{ambient:"bright",walls:[],doors:[],windows:[],lights:[],...more},
 doorIds:(more.doors||[]).map((_,i)=>"door-"+i),lightIds:(more.lights||[]).map((_,i)=>"light-"+i),...extra
},map);
const read=(walls)=>lint({configuration:setup({walls}),grid});
const duplicate=(index,other)=>({code:"duplicate-wall",kind:"wall",index,message:"Remove wall "+(index+1)+" if you want to keep identical wall "+(other+1)+" instead."});
const covered=(index,other)=>({code:"covered-wall",kind:"wall",index,message:"Remove wall "+(index+1)+" because wall "+(other+1)+" already covers it with the same blocking properties."});
test("identical walls are reported once each, keeping the first saved wall",()=>{
 const a=wall(p(.125,.25),p(.875,.25)),reverse=wall(a.b,a.a);
 assert.deepEqual(read([a,reverse,{...a,blocksSight:true,blocksMovement:true}]),[duplicate(1,0),duplicate(2,0)]);
 assert.deepEqual(read([a]),[]);
});
test("covered walls report the shorter wall regardless of saved order",()=>{
 const a=wall(p(.125,.25),p(.875,.25)),b=wall(p(.25,.25),p(.5,.25));
 assert.deepEqual(read([a,b]),[covered(1,0)]);
 assert.deepEqual(read([b,a]),[covered(0,1)]);
 const diagonal=wall(p(.125,.125),p(.875,.875)),part=wall(p(.25,.25),p(.5,.5));
 assert.deepEqual(read([diagonal,part]),[covered(1,0)]);
 assert.deepEqual(read([a,b,b]),[covered(1,0),covered(2,0)]);
});
test("partial overlaps, touching ends, crossings and close parallel walls are not redundant",()=>{
 const a=wall(p(.125,.25),p(.5,.25));
 for(const b of [wall(p(.25,.25),p(.75,.25)),wall(p(.5,.25),p(.75,.25)),
   wall(p(.25,.125),p(.25,.5)),wall(p(.25,.25+1e-11),p(.375,.25+1e-11)),
   wall(p(.25,.25),p(.375,.25+1e-11)),wall(p(.125-1e-11,.25),p(.375,.25))])
   assert.deepEqual(read([a,b]),[]);
});
test("blocking properties and physical one-way direction must agree",()=>{
 const a=wall(p(.125,.25),p(.875,.25)),b=wall(p(.25,.25),p(.5,.25));
 for(const flags of [{blocksSight:false},{blocksMovement:false},{blocks:"left"}]){
   assert.deepEqual(read([a,{...a,...flags}]),[]);
   assert.deepEqual(read([a,{...b,...flags}]),[]);
 }
 const left={...a,blocks:"left"},same=wall(a.b,a.a,{blocks:"right"}),opposite=wall(a.b,a.a,{blocks:"left"});
 assert.deepEqual(read([left,same]),[duplicate(1,0)]);
 assert.deepEqual(read([left,opposite]),[]);
 assert.deepEqual(read([left,wall(b.b,b.a,{blocks:"right"})]),[covered(1,0)]);
 assert.deepEqual(read([{...a,blocksSight:false},{...a,blocksSight:false}]),[duplicate(1,0)]);
 assert.deepEqual(read([{...a,blocksMovement:false},{...a,blocksMovement:false}]),[duplicate(1,0)]);
});
test("open secret doors are reported but open locked and closed secret doors are not",()=>{
 const door=(y,more)=>({a:p(.25,y),b:p(.5,y),state:"open",...more});
 const configuration=setup({doors:[door(.125,{locked:true}),door(.25,{secret:true}),door(.375,{secret:true,state:"closed"}),door(.5,{secret:true,locked:true})]});
 const finding=index=>({code:"open-secret-door",kind:"door",index,message:"Close door "+(index+1)+" or clear its Secret setting because an open door cannot be secret."});
 assert.deepEqual(lint({configuration,grid}),[finding(1),finding(3)]);
});
test("intentional small features, detached openings, wall lights and outside terrain are not findings",()=>{
 const configuration=setup({walls:[
   wall(p(.25,.25),p(.75,.25)),wall(p(.75,.25),p(.75,.75)),wall(p(.75,.75),p(.25,.75)),wall(p(.25,.75),p(.25,.25)),
   wall(p(.1,.1),p(.1001,.1))],
   doors:[{a:p(.1,.2),b:p(.2,.2),state:"closed"}],windows:[wall(p(.8,.2),p(.9,.2))],
   lights:[{position:p(.5,.25),brightFeet:5,dimFeet:10},{position:p(.9,.9),brightFeet:5,dimFeet:10}]
 },{terrain:[{points:[p(.8,.8),p(.9,.8),p(.9,.9)],hazard:true,obscured:false,difficultTerrain:false}]});
 assert.deepEqual(lint({configuration,grid}),[]);
 assert.deepEqual(lint({configuration:setup(),grid}),[]);
});
test("findings are deterministic, indexed in saved order and do not mutate inputs",()=>{
 const a=wall(p(.125,.25),p(.875,.25)),configuration=setup({walls:[a,a],doors:[{a:p(.2,.5),b:p(.4,.5),state:"open",secret:true}]});
 const freeze=o=>{if(o&&typeof o==="object"){Object.values(o).forEach(freeze);Object.freeze(o);}return o;};
 const input=freeze({configuration,grid:{...grid}}),before=JSON.stringify(input);
 const findings=lint(input);
 assert.deepEqual(findings.map(({code,kind,index})=>({code,kind,index})),[
   {code:"duplicate-wall",kind:"wall",index:1},{code:"open-secret-door",kind:"door",index:0}]);
 assert.deepEqual(lint(input),findings);
 findings[0].message="changed";
 assert.notEqual(lint(input)[0].message,"changed");
 assert.equal(JSON.stringify(input),before);
 assert.throws(()=>lint({configuration:null,grid}));
});

test("darkness door lint reports ambient, locked, covered and obscured conditions",()=>{
 const d={a:p(.25,.5),b:p(.5,.5),state:"closed",darknessOnly:true};
 const configuration=setup({doors:[{...d,locked:true}],walls:[wall(p(.125,.5),p(.875,.5))]},
 {terrain:[{points:[p(.25,.375),p(.5,.375),p(.5,.625),p(.25,.625)],difficultTerrain:false,obscured:true,hazard:false}]});
 assert.deepEqual(lint({configuration,grid}).map(({code,kind,index})=>({code,kind,index})),
 ["ambient","locked","covered","obscured"].map(s=>({code:"darkness-door-"+s,kind:"door",index:0})));
 assert.deepEqual(lint({configuration:setup({ambient:"dark",doors:[d]}),grid}),[]);
});
