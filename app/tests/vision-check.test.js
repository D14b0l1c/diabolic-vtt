"use strict";
const test=require("node:test"),assert=require("node:assert/strict"),{check}=require("../engine/vision-check"),V=require("../engine/vision");
const p=(x,y)=>({x,y}),s=(a,b)=>({a,b}),grid={width:1000,height:1000,squaresAcross:10};
const config=(extra={})=>({ambient:"bright",walls:[],doors:[],windows:[],lights:[],...extra});
const run=(c,arrival=[])=>check({config:c,grid,picture:{width:1000,height:1000},arrival});
const finding=(r,code,level="problem")=>assert.ok(r.findings.some(f=>f.code===code&&f.level===level),code);
const rectangle=(x,y,w,h)=>{const a=p(x,y),b=p(x+w,y),c=p(x+w,y+h),d=p(x,y+h);return [s(a,b),s(b,c),s(c,d),s(d,a)];};
const light=position=>({position,brightFeet:5,dimFeet:10});
test("outside wall door and window ends reported",()=>{
 const bad=s(p(-.1,.2),p(.4,.2)),r=run(config({walls:[bad],doors:[{...bad,state:"closed"}],windows:[bad]}));
 assert.equal(r.findings.filter(f=>f.code==="outside").length,3);assert.equal(r.ok,false);
});
test("short segments and exact or near reversed duplicates reported",()=>{
 const a=s(p(.1,.1),p(.12,.1)),b=s(p(.2,.2),p(.8,.2));
 const r=run(config({walls:[a,b,s(b.b,b.a),s(p(.2001,.2001),p(.8001,.2001))]}));finding(r,"short");finding(r,"duplicate");
});
test("detached door and window reported",()=>{
 const r=run(config({walls:[s(p(.1,.1),p(.4,.1))],doors:[{...s(p(.2,.5),p(.4,.5)),state:"closed"}],windows:[s(p(.2,.7),p(.4,.7))]}));
 assert.equal(r.findings.filter(f=>f.code==="detached").length,2);
});
test("near wall ends report crack with both points; intentional door gap does not",()=>{
 const a=s(p(.1,.2),p(.4,.2)),b=s(p(.42,.2),p(.8,.2));
 const r=run(config({walls:[a,b]}));finding(r,"gap");assert.deepEqual(r.findings.find(f=>f.code==="gap").where.points,[a.b,b.a]);
 assert.ok(!run(config({walls:[a,b],doors:[{...s(a.b,b.a),state:"closed"}]})).findings.some(f=>f.code==="gap"));
});
test("crossings and budget match vision validator",()=>{
 const c=config({walls:[s(p(.2,0),p(.2,1)),s(p(0,.5),p(1,.5))],lights:[light(p(.3,.3))]}),r=run(c);finding(r,"crossings","advice");
 const {remainingLights,...actual}=r.budget;assert.deepEqual(actual,V.complexity(c));assert.equal(remainingLights,actual.maxLights-1);
 const many=Array.from({length:500},(_,i)=>s(p(0,(i+1)/501),p(1,(i+1)/501)));
 finding(run(config({walls:many,lights:[light(p(.5,.5))]})),"budget");
 const crossing=[];for(let i=1;i<=12;i++){crossing.push(s(p(i/13,0),p(i/13,1)),s(p(0,i/13),p(1,i/13)));}
 const over=run(config({walls:crossing}));finding(over,"crossings");assert.equal(over.budget.crossings,144);
});
test("light on wall and light inside tiny closed loop",()=>{
 const r=run(config({walls:rectangle(.1,.1,.08,.08),lights:[light(p(.1,.14)),light(p(.14,.14))]}));finding(r,"light-on-wall");finding(r,"light-small-room");
});
test("dark without light and empty setup are advice only",()=>{
 const r=run(config({ambient:"dark"}));finding(r,"dark","advice");assert.equal(r.ok,true);
 finding(run(config()),"empty","advice");finding(run(null),"empty","advice");
});
test("arrival on wall, trapped inside closed loop, or separated from another hero",()=>{
 const r=run(config({walls:rectangle(.2,.2,.4,.4)}),[p(.2,.4),p(.4,.4),p(.8,.8)]);
 finding(r,"arrival-on-wall");finding(r,"arrival-trapped");finding(r,"arrival-separated","advice");
 const open=config({walls:[s(p(.2,.2),p(.6,.2)),s(p(.6,.2),p(.6,.6)),s(p(.6,.6),p(.2,.6)),s(p(.2,.6),p(.2,.45)),s(p(.2,.35),p(.2,.2))],doors:[{...s(p(.2,.45),p(.2,.35)),state:"closed"}]});
 assert.ok(!run(open,[p(.4,.4)]).findings.some(f=>f.code==="arrival-trapped"));
});
test("walls around the whole picture do not trap arriving heroes; walls inside it still do",()=>{
 const trapped=r=>r.findings.filter(f=>f.code==="arrival-trapped"),hall=[p(.35,.35),p(.45,.35),p(.8,.8)];
 const whole=run(config({walls:rectangle(0,0,1,1)}),hall);assert.deepEqual(whole.findings,[]);assert.equal(whole.ok,true);
 assert.equal(trapped(run(config({walls:rectangle(.04,.04,.92,.92)}),hall)).length,0);
 assert.equal(trapped(run(config({walls:rectangle(.06,.06,.88,.88)}),hall)).length,3);
 assert.equal(trapped(run(config({walls:rectangle(.2,.2,.6,.6)}),[p(.4,.4)])).length,1);
 assert.equal(trapped(run(config({walls:rectangle(0,0,1,.04)}),[p(.5,.02)])).length,1);
 const closet=trapped(run(config({walls:[...rectangle(0,0,1,1),...rectangle(.3,.3,.1,.1)]}),hall));
 assert.deepEqual(closet.map(f=>f.where.index),[0]);
 const door=[{...s(p(.4,0),p(.5,0)),state:"closed"}];
 assert.equal(trapped(run(config({walls:rectangle(0,0,1,1),doors:door}),hall)).length,0);
 assert.equal(trapped(run(config({walls:rectangle(.2,0,.6,.6),doors:door}),[p(.4,.4)])).length,0);
 const lit=run(config({walls:rectangle(0,0,.08,.08),lights:[light(p(.04,.04))]}));finding(lit,"light-small-room");
});
test("clean room has no findings and valid budget",()=>{
 const r=run(config({walls:[s(p(.1,.1),p(.9,.1))],lights:[light(p(.5,.5))]}),[p(.3,.5),p(.7,.5)]);
 assert.equal(r.ok,true);assert.deepEqual(r.findings,[]);assert.equal(r.budget.lights,1);
});
test("synthetic 00 Start outline with twelve walls two doors three lights passes",()=>{
 // Synthetic outline with two genuine door openings, not traced artwork.
 const points=[[.1,.1],[.3,.1],[.4,.1],[.6,.1],[.7,.1],[.9,.1],[.9,.9],[.7,.9],[.6,.9],[.4,.9],[.3,.9],[.1,.9],[.1,.6],[.1,.4]];
 const walls=[],doors=[];
 for(let i=0;i<points.length;i++){const edge=s(p(...points[i]),p(...points[(i+1)%points.length]));if(i===2||i===8)doors.push({...edge,state:"closed"});else walls.push(edge);}
 assert.equal(walls.length,12);assert.equal(doors.length,2);
 const r=run(config({walls,doors,lights:[light(p(.25,.5)),light(p(.5,.5)),light(p(.75,.5))]}),[p(.4,.5),p(.6,.5)]);
 assert.equal(r.ok,true);assert.deepEqual(r.findings,[]);
});
test("deep frozen input remains unchanged and findings deterministic",()=>{
 const freeze=o=>{if(o&&typeof o==="object"){Object.values(o).forEach(freeze);Object.freeze(o);}return o;};
 const args=freeze({config:config({walls:[s(p(.1,.1),p(.4,.1)),s(p(.42,.1),p(.8,.1))]}),grid:{...grid},picture:{width:1000,height:1000},arrival:[p(.3,.4)]});
 const before=JSON.stringify(args),a=check(args),b=check(args);assert.deepEqual(a,b);assert.equal(JSON.stringify(args),before);
});

test("checker budget agrees with engine on five valid fixtures",()=>{
 const fixtures=[
   config(),
   config({walls:[s(p(.2,0),p(.2,1))]}),
   config({walls:[s(p(.2,0),p(.2,1)),s(p(0,.5),p(1,.5))],lights:[light(p(.3,.3))]}),
   config({walls:rectangle(.1,.1,.6,.6),windows:[s(p(.7,.7),p(.9,.7))],lights:[light(p(.3,.3)),light(p(.5,.5))]}),
   config({ambient:"dark",walls:[s(p(.1,.1),p(.4,.1)),s(p(.6,.1),p(.9,.1))],doors:[{...s(p(.4,.1),p(.6,.1)),state:"open"}],lights:[light(p(.5,.5))]})
 ];
 for(const c of fixtures){
   const expected=V.complexity(c),{remainingLights,...actual}=run(c).budget;
   assert.deepEqual(actual,expected);
   assert.equal(remainingLights,Math.max(0,expected.maxLights-expected.lights));
 }
});

test("arrival separation is reported once for the room with every affected point",()=>{
 const arrival=[p(.2,.2),p(.2,.4),p(.2,.6),p(.2,.8),p(.8,.3),p(.8,.7)];
 const c=config({walls:[s(p(.5,0),p(.5,1))]});
 const r=run(c,arrival),findings=r.findings.filter(f=>f.code==="arrival-separated");
 assert.equal(findings.length,1);
 assert.deepEqual(findings[0],{level:"advice",code:"arrival-separated",text:"Some heroes would arrive out of sight of each other.",where:{indices:[0,1,2,3,4,5],points:arrival}});
 assert.equal(run(c,arrival.slice(0,4)).findings.filter(f=>f.code==="arrival-separated").length,0);
 const invalid=run(c,[...arrival,p(-1,.5)]).findings.find(f=>f.code==="arrival-separated");assert.deepEqual(invalid.where.points,arrival);
});

test("doorless rooms each give one selectable advice and remain ready",()=>{
 const walls=[...rectangle(.1,.1,.2,.2),...rectangle(.6,.6,.2,.2)];
 const r=run(config({walls})),advice=r.findings.filter(f=>f.code==="room-no-door");
 assert.equal(r.ok,true);assert.equal(r.findings.length,2);
 assert.deepEqual(advice,walls.filter((_,i)=>i===0||i===4).map((w,i)=>({
   level:"advice",code:"room-no-door",text:"A closed room has no door. Nobody can see into it or walk in.",
   where:{kind:"wall",index:i*4,points:walls.slice(i*4,i*4+4).map(s=>s.a)}
 })));
 const View=require("../client/vision-check-view");
 assert.equal(View.summary(r),"Ready to switch vision on, with 2 pieces of advice.");
 assert.deepEqual(View.rows(r).map(x=>x.target),[{kind:"wall",index:0},{kind:"wall",index:4}]);
 const marks=View.highlights(r,{...grid,vision:config({walls})});
 assert.equal(marks.filter(x=>x.shape==="line").length,2);
 assert.equal(marks.filter(x=>x.shape==="circle").length,8);
});
test("whole-picture loops, door-connected loops and sub-square loops give no doorless advice",()=>{
 const none=(walls,doors=[])=>assert.equal(run(config({walls,doors})).findings.filter(f=>f.code==="room-no-door").length,0);
 none(rectangle(0,0,1,1));none(rectangle(.04,.04,.92,.92));
 none(rectangle(.2,.2,.08,.08));
 const walls=rectangle(.2,.2,.4,.4);
 for(const state of ["open","closed"])none(walls,[{...s(p(.3,.2),p(.4,.2)),state}]);
 none(walls.slice(0,3));
});
test("one square qualifies and area uses the physical grid on a rectangular picture",()=>{
 const count=r=>r.findings.filter(f=>f.code==="room-no-door").length;
 assert.equal(count(run(config({walls:rectangle(.3,.3,.1,.1)}))),1);
 assert.equal(count(run(config({walls:rectangle(.3,.3,.099,.1)}))),0);
 const g={width:1000,height:500,squaresAcross:10};
 assert.equal(count(check({config:config({walls:rectangle(.3,.3,.1,.2)}),grid:g})),1);
 assert.equal(count(check({config:config({walls:rectangle(.3,.3,.1,.19)}),grid:g})),0);
});
test("trapped arrival suppresses advice only for its own loop, including nested loops",()=>{
 const walls=[...rectangle(.1,.1,.3,.3),...rectangle(.6,.6,.2,.2)];
 const r=run(config({walls}),[p(.2,.2),p(.25,.25)]);
 assert.equal(r.ok,false);
 assert.equal(r.findings.filter(f=>f.code==="arrival-trapped").length,2);
 assert.deepEqual(r.findings.filter(f=>f.code==="room-no-door").map(f=>f.where.index),[4]);
 const nested=run(config({walls:[...rectangle(.1,.1,.7,.7),...rectangle(.3,.3,.2,.2)]}),[p(.4,.4)]);
 assert.equal(nested.findings.filter(f=>f.code==="arrival-trapped").length,1);
 assert.equal(nested.findings.filter(f=>f.code==="room-no-door").length,0);
});
