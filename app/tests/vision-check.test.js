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
 assert.equal(trapped(run(config({walls:rectangle(.06,.06,.88,.88)}),hall)).length,0);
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

// The rooms below share walls, as rooms drawn with the Room tool inside one outer wall do.
const count=(r,code)=>r.findings.filter(f=>f.code===code).length;
const part=(a,b,t)=>p(a.x+(b.x-a.x)*t,a.y+(b.y-a.y)*t);
const closed=a=>({...a,state:"closed"});
// An outer wall one square inside the picture and six rooms against it or each other: A B C along the top, D E in the
// bottom left corner, F on the middle of the right wall. Each room named in doored has a door in its first wall.
const boxes={A:[.1,.1],B:[.3,.1],C:[.5,.1],D:[.1,.7],E:[.3,.7],F:[.7,.4]};
function building(doored){
 const walls=rectangle(.1,.1,.8,.8),doors=[];
 const room=(name,...sides)=>sides.forEach(([a,b],i)=>{
   if(i||!doored.includes(name))return walls.push(s(a,b));
   walls.push(s(a,part(a,b,.25)),s(part(a,b,.75),b));doors.push(closed(s(part(a,b,.25),part(a,b,.75))));
 });
 room("A",[p(.1,.3),p(.3,.3)],[p(.3,.1),p(.3,.3)]);
 room("B",[p(.3,.3),p(.5,.3)],[p(.5,.1),p(.5,.3)]);
 room("C",[p(.5,.3),p(.7,.3)],[p(.7,.1),p(.7,.3)]);
 room("D",[p(.1,.7),p(.3,.7)],[p(.3,.7),p(.3,.9)]);
 room("E",[p(.3,.7),p(.5,.7)],[p(.5,.7),p(.5,.9)]);
 room("F",[p(.7,.4),p(.7,.6)],[p(.7,.4),p(.9,.4)],[p(.7,.6),p(.9,.6)]);
 return config({walls,doors});
}
// The advice for one of those rooms: a wall of the room itself (not the outer wall) and the room's four corners.
function pointsAt(f,c,name){
 const [x,y]=boxes[name],w=c.walls[f.where.index],inBox=q=>q.x>x-1e-9&&q.x<x+.2+1e-9&&q.y>y-1e-9&&q.y<y+.2+1e-9;
 assert.equal(f.where.kind,"wall");assert.ok(f.where.index>=4&&inBox(w.a)&&inBox(w.b),name+" wall");
 const key=q=>q.x.toFixed(6)+","+q.y.toFixed(6);
 assert.deepEqual(f.where.points.map(key).sort(),[p(x,y),p(x+.2,y),p(x+.2,y+.2),p(x,y+.2)].map(key).sort(),name+" corners");
}
const advice=r=>r.findings.filter(f=>f.code==="room-no-door");
test("rooms sharing walls: each sealed room gets its own advice and a door ends it for that room only",()=>{
 const c=building(["A","B","D","F"]),r=run(c,[p(.5,.5)]);
 assert.equal(r.ok,true);assert.equal(advice(r).length,2);assert.equal(r.findings.length,2);
 pointsAt(advice(r)[0],c,"C");pointsAt(advice(r)[1],c,"E");
 const more=building(["A","B","C","D","F"]),one=run(more);
 assert.equal(advice(one).length,1);pointsAt(advice(one)[0],more,"E");
 assert.equal(run(building(["A","B","C","D","E","F"])).findings.length,0);
 const View=require("../client/vision-check-view"),marks=View.highlights(r,{...grid,vision:c});
 assert.equal(marks.filter(x=>x.shape==="line").length,2);assert.equal(marks.filter(x=>x.shape==="circle").length,8);
});
test("rooms sharing walls: a hero arriving in a sealed room is trapped; in the hall or a room with a door is not",()=>{
 const c=building(["A","B","D","F"]),r=run(c,[p(.4,.8),p(.5,.5),p(.2,.2)]);
 assert.deepEqual(r.findings.filter(f=>f.code==="arrival-trapped").map(f=>f.where.index),[0]);
 assert.equal(advice(r).length,1);pointsAt(advice(r)[0],c,"C");
 assert.equal(count(run(c,[p(.5,.5),p(.2,.2),p(.8,.5)]),"arrival-trapped"),0);
 // no door anywhere: the hall is shut as well, and a room with an arrival in it gives no advice
 const sealed=run(building([]),[p(.5,.5),p(.2,.2)]);
 assert.equal(count(sealed,"arrival-trapped"),2);assert.equal(advice(sealed).length,5);
});
test("a room ending on the middle of the outer wall is a region of its own, and so is the hall around it",()=>{
 const walls=[...rectangle(.1,.1,.8,.8),s(p(.7,.4),p(.7,.6)),s(p(.7,.4),p(.9,.4)),s(p(.7,.6),p(.9,.6))];
 const c=config({walls}),a=advice(run(c));
 assert.equal(a.length,2);
 assert.deepEqual(a.map(f=>f.where.points.length).sort(),[4,8]);
 pointsAt(a.find(f=>f.where.points.length===4),c,"F");
 assert.equal(a.find(f=>f.where.points.length===8).where.index,0);
 const door=closed(s(p(.4,.1),p(.5,.1))),open=config({walls:[s(p(.1,.1),p(.4,.1)),s(p(.5,.1),p(.9,.1)),...walls.slice(1)],doors:[door]});
 const r=run(open,[p(.8,.5),p(.3,.5)]);
 assert.deepEqual(r.findings.filter(f=>f.code==="arrival-trapped").map(f=>f.where.index),[0]);assert.equal(advice(r).length,0);
});
test("a door in the wall two rooms share counts for both, open or closed",()=>{
 const walls=[...rectangle(.2,.2,.2,.2).filter((_,i)=>i!==1),s(p(.4,.2),p(.4,.25)),s(p(.4,.35),p(.4,.4)),s(p(.4,.2),p(.6,.2)),s(p(.6,.2),p(.6,.4)),s(p(.6,.4),p(.4,.4))];
 for(const state of ["open","closed"]){
   const r=run(config({walls,doors:[{...s(p(.4,.25),p(.4,.35)),state}]}),[p(.3,.3),p(.5,.3)]);
   assert.equal(advice(r).length,0);assert.equal(count(r,"arrival-trapped"),0);
 }
 assert.equal(advice(run(config({walls:[...walls,s(p(.4,.25),p(.4,.35))]}))).length,2);
});
test("rooms with diagonal walls, one cut in two by a wall ending on two of them",()=>{
 const diamond=[s(p(.5,.2),p(.8,.5)),s(p(.8,.5),p(.5,.8)),s(p(.5,.8),p(.2,.5)),s(p(.2,.5),p(.5,.2))];
 const whole=run(config({walls:diamond}));
 assert.equal(advice(whole).length,1);assert.deepEqual(advice(whole)[0].where,{kind:"wall",index:0,points:diamond.map(w=>w.a)});
 const cut=config({walls:[...diamond,s(p(.35,.35),p(.65,.65))]}),r=run(cut,[p(.6,.4)]);
 assert.equal(count(r,"arrival-trapped"),1);assert.equal(advice(r).length,1);
 assert.deepEqual(advice(r)[0].where.points.map(q=>[q.x,q.y]).sort(),[[.2,.5],[.35,.35],[.5,.8],[.65,.65]]);
 assert.equal(advice(run(cut)).length,2);
 // two walls crossing inside a box make four rooms
 const crossed=run(config({walls:[...rectangle(.2,.2,.4,.4),s(p(.2,.2),p(.6,.6)),s(p(.6,.2),p(.2,.6))]}),[p(.4,.3)]);
 assert.equal(count(crossed,"arrival-trapped"),1);assert.equal(advice(crossed).length,3);
});
test("walls around the whole picture with sealed rooms inside: the rooms are reported, the hall is not",()=>{
 const walls=[...rectangle(0,0,1,1),s(p(0,.2),p(.2,.2)),s(p(.2,0),p(.2,.2)),...rectangle(.5,.5,.2,.2)];
 const r=run(config({walls}),[p(.8,.2),p(.3,.6)]);
 assert.equal(count(r,"arrival-trapped"),0);
 assert.deepEqual(advice(r).map(f=>f.where.points),[[p(0,0),p(.2,0),p(.2,.2),p(0,.2)],walls.slice(6).map(w=>w.a)]);
 assert.deepEqual(run(config({walls}),[p(.1,.1)]).findings.filter(f=>f.code==="arrival-trapped").map(f=>f.where.index),[0]);
});
test("a door on a room standing free inside the hall is a door on the hall's boundary",()=>{
 const shell=rectangle(.1,.1,.8,.8),room=[s(p(.4,.4),p(.45,.4)),s(p(.55,.4),p(.6,.4)),s(p(.6,.4),p(.6,.6)),s(p(.6,.6),p(.4,.6)),s(p(.4,.6),p(.4,.4))];
 const r=run(config({walls:[...shell,...room],doors:[closed(s(p(.45,.4),p(.55,.4)))]}),[p(.2,.2),p(.5,.5)]);
 assert.deepEqual(r.findings.filter(f=>f.code!=="arrival-separated"),[]);
 const sealed=run(config({walls:[...shell,...room,s(p(.45,.4),p(.55,.4))]}),[p(.2,.2)]);
 // The freestanding inner room belongs to a different group; the hall
 // is its own largest face, so the main-area exemption still applies.
 assert.equal(count(sealed,"arrival-trapped"),0);assert.equal(advice(sealed).length,1);
});
test("a light in a sealed cell smaller than a square that shares a wall",()=>{
 const walls=[...rectangle(.2,.2,.3,.3),s(p(.5,.2),p(.58,.2)),s(p(.58,.2),p(.58,.28)),s(p(.58,.28),p(.5,.28))];
 const r=run(config({walls,lights:[light(p(.54,.24)),light(p(.35,.35))]}));
 assert.deepEqual(r.findings.filter(f=>f.code==="light-small-room").map(f=>f.where.index),[0]);
 assert.equal(advice(r).length,1);
});
test("regions: corners, areas, doors and the outline of joined walls, without changing the input",()=>{
 const {regions}=require("../engine/vision-check"),c=building(["A"]),before=JSON.stringify(c);
 const list=regions(c.walls,c.doors);
 assert.equal(JSON.stringify(c),before);assert.equal(list.length,7);
 assert.ok(list.every(r=>Math.abs(r.outline-.64)<1e-9));
 assert.ok(Math.abs(list.reduce((n,r)=>n+r.area,0)-.64)<1e-9);
 assert.equal(list.filter(r=>Math.abs(r.area-.04)<1e-9).length,6);
 assert.equal(list.filter(r=>r.door).length,2);
 assert.deepEqual(regions([s(p(.1,.1),p(.9,.1)),s(p(.5,.1),p(.5,.9)),s(p(.2,.2),p(.2,.2))],[]),[]);
});

test("a doorless building with a margin and 21 arrivals together exempts only their region",()=>{
 const c=building([]),arrival=Array.from({length:21},(_,i)=>p(.25+(i%7)*.05,.4+Math.floor(i/7)*.05));
 const r=run(c,arrival);
 assert.equal(r.ok,true);assert.equal(count(r,"arrival-trapped"),0);
 assert.equal(advice(r).length,6);
 for(const f of advice(r))assert.equal(f.where.points.length,4);
 assert.equal(run(config({walls:rectangle(.1,.1,.8,.8)}),arrival).findings.length,0);
});
test("main arrival area uses outline at least half the picture, not the size of a single face",()=>{
 const half=config({walls:rectangle(0,.25,1,.5)});
 const less=config({walls:rectangle(0,.25,1,.499)});
 assert.equal(run(half,[p(.5,.5)]).findings.length,0);
 assert.equal(count(run(less,[p(.5,.5)]),"arrival-trapped"),1);
 // Both faces have the same outline, but arrivals belong to only one face.
 const c=config({walls:[...rectangle(.1,.1,.8,.8),s(p(.5,.1),p(.5,.9))]});
 const together=run(c,[p(.2,.3),p(.3,.4)]);
 assert.equal(count(together,"arrival-trapped"),0);assert.equal(advice(together).length,1);
 const split=run(c,[p(.2,.3),p(.7,.4)]);
 assert.equal(count(split,"arrival-trapped"),2);assert.equal(advice(split).length,0);
});
test("outside and blocked arrivals are not votes for a region and still get their Fix findings",()=>{
 const c=config({walls:rectangle(.1,.1,.8,.8)});
 const r=run(c,[p(.3,.3),p(.1,.4),p(-.1,.5)]);
 assert.equal(count(r,"arrival-trapped"),0);assert.equal(advice(r).length,0);
 assert.equal(count(r,"arrival-outside"),1);assert.equal(count(r,"arrival-on-wall"),1);
 assert.equal(r.ok,false);
 // A valid point in the margin does count, even if it has no region.
 assert.equal(count(run(c,[p(.3,.3),p(.05,.5)]),"arrival-trapped"),1);
 assert.equal(advice(run(c)).length,1);
 assert.equal(advice(run(c,[p(-.1,.5),p(.1,.4)])).length,1);
});
test("a sealed closet with one arrival and a sealed inner room inside a doored building still trap",()=>{
 const c=config({walls:[...rectangle(.1,.1,.8,.8),...rectangle(.3,.3,.2,.2)]});
 const r=run(c,[p(.4,.4),p(.6,.6)]);
 assert.equal(count(r,"arrival-trapped"),2);
 const shell=rectangle(.1,.1,.8,.8),door=closed(s(p(.4,.1),p(.5,.1)));
 const walls=[s(p(.1,.1),p(.4,.1)),s(p(.5,.1),p(.9,.1)),...shell.slice(1),...rectangle(.3,.3,.2,.2)];
 const alone=run(config({walls,doors:[door]}),[p(.4,.4)]);
 assert.equal(count(alone,"arrival-trapped"),1);assert.equal(advice(alone).length,0);
 const shared=run(building(["A"]),[p(.4,.2),p(.5,.5)]);
 assert.deepEqual(shared.findings.filter(f=>f.code==="arrival-trapped").map(f=>f.where.index),[0]);
});

test("the main arrival area must be a largest face of its connected group",()=>{
 const c=building([]),{regions}=require("../engine/vision-check"),faces=regions(c.walls,c.doors);
 assert.equal(new Set(faces.map(r=>r.group)).size,1);
 assert.equal(faces.length,7);
 const small=run(c,[p(.2,.2)]);
 assert.deepEqual(small.findings.filter(f=>f.code==="arrival-trapped").map(f=>f.where.index),[0]);
 assert.equal(small.ok,false);
 const together=run(c,[p(.4,.4),p(.5,.5),p(.6,.6)]);
 assert.equal(together.ok,true);assert.equal(count(together,"arrival-trapped"),0);
 assert.equal(advice(together).length,6);
 for(const name of Object.keys(boxes))assert.ok(advice(together).some(f=>{
   const [x,y]=boxes[name];return f.where.points.every(q=>q.x>=x-1e-9&&q.x<=x+.2+1e-9&&q.y>=y-1e-9&&q.y<=y+.2+1e-9);
 }),name);
});
test("region groups distinguish separate outlines, even with equal outline areas",()=>{
 const {regions}=require("../engine/vision-check");
 const walls=[...rectangle(.05,.05,.4,.4),...rectangle(.55,.55,.4,.4),s(p(.25,.05),p(.25,.45))];
 const r=regions(walls,[]);
 assert.equal(r.length,3);assert.equal(new Set(r.map(f=>f.group)).size,2);
 assert.ok(r.every(f=>Number.isInteger(f.group)&&Math.abs(f.outline-.16)<1e-9));
 assert.deepEqual(regions(walls,[]),r);
});

test("windows close movement regions without becoming doors or changing regions without windows",()=>{
 const {regions}=require("../engine/vision-check");
 const walls=rectangle(.2,.2,.4,.4),window=walls[0],rest=walls.slice(1);
 const original=regions(walls,[]);
 assert.deepEqual(regions(walls,[],[]),original);
 assert.equal(original[0].window,false);
 assert.deepEqual(regions(rest,[]),[]);
 const input=JSON.stringify([rest,window]),r=regions(rest,[],[window]);
 assert.equal(JSON.stringify([rest,window]),input);
 assert.equal(r.length,1);assert.equal(r[0].window,true);assert.equal(r[0].door,false);
 assert.ok(Math.abs(r[0].area-.16)<1e-9);
 assert.deepEqual(r[0].poly.map(q=>[q.x,q.y]).sort(),original[0].poly.map(q=>[q.x,q.y]).sort());
});
test("a sealed room with a window gets selectable advice, or a trapped arrival instead",()=>{
 const box=rectangle(.2,.2,.4,.4),c=config({walls:box.slice(1),windows:[box[0]]});
 const r=run(c),f=r.findings[0];
 assert.equal(r.ok,true);assert.equal(r.findings.length,1);
 assert.equal(f.code,"room-windows-only");assert.equal(f.level,"advice");
 assert.equal(f.text,"A closed room has windows but no door. Heroes can see in, but nobody can walk in.");
 assert.equal(f.where.kind,"wall");assert.equal(f.where.points.length,4);
 assert.equal(V.lineOfSight(c,p(.4,.1),p(.4,.3)),true);
 const trapped=run(c,[p(.4,.4)]);
 assert.equal(trapped.ok,false);assert.equal(count(trapped,"arrival-trapped"),1);
 assert.equal(count(trapped,"room-windows-only"),0);
 assert.equal(count(run(config({walls:box})),"room-no-door"),1);
});
test("a window in the wall shared by two rooms belongs to both, and a door still permits entry",()=>{
 const walls=[s(p(.2,.2),p(.6,.2)),s(p(.6,.2),p(.6,.4)),s(p(.6,.4),p(.2,.4)),s(p(.2,.4),p(.2,.2)),s(p(.4,.2),p(.4,.25)),s(p(.4,.35),p(.4,.4))];
 const windows=[s(p(.4,.25),p(.4,.35))],{regions}=require("../engine/vision-check");
 const faces=regions(walls,[],windows);
 assert.equal(faces.length,2);assert.ok(faces.every(r=>r.window&&!r.door));
 const r=run(config({walls,windows}));
 assert.equal(count(r,"room-windows-only"),2);assert.equal(advice(r).length,0);
 for(const state of ["open","closed"]){
   // Put the door in a different part of the shared partition, not over the window.
   const partition=[...walls.slice(0,4),s(p(.4,.35),p(.4,.4))];
   const d=[{...s(p(.4,.2),p(.4,.25)),state}];
   const both=regions(partition,d,windows);
   assert.equal(both.length,2);assert.ok(both.every(r=>r.window&&r.door));
   const check=run(config({walls:partition,doors:d,windows}),[p(.3,.3),p(.5,.3)]);
   assert.equal(count(check,"room-windows-only"),0);assert.equal(advice(check).length,0);assert.equal(count(check,"arrival-trapped"),0);
 }
});
test("window boundaries keep whole-picture and main arrival exemptions, but not a small shared room",()=>{
 for(const [x,y,w,h] of [[0,0,1,1],[.1,.1,.8,.8]]){
   const box=rectangle(x,y,w,h),c=config({walls:box.slice(1),windows:[box[0]]});
   const r=run(c,[p(.4,.4),p(.6,.6)]);
   assert.equal(r.ok,true);assert.deepEqual(r.findings,[]);
 }
 const shell=rectangle(.1,.1,.8,.8),walls=[...shell,s(p(.1,.3),p(.3,.3)),s(p(.3,.1),p(.3,.15)),s(p(.3,.25),p(.3,.3))];
 const c=config({walls,windows:[s(p(.3,.15),p(.3,.25))]});
 assert.equal(count(run(c,[p(.2,.2)]),"arrival-trapped"),1);
 const hall=run(c,[p(.5,.5),p(.6,.6)]);
 assert.equal(hall.ok,true);assert.equal(count(hall,"room-windows-only"),1);
});
test("window boundaries on inner islands are marked on the surrounding region too",()=>{
 const {regions}=require("../engine/vision-check"),box=rectangle(.4,.4,.2,.2);
 const faces=regions([...rectangle(.1,.1,.8,.8),...box.slice(1)],[],[box[0]]);
 assert.equal(faces.length,2);assert.ok(faces.every(r=>r.window&&!r.door));
});
test("a small room open to sight through a window does not acquire a light-small-room finding",()=>{
 const box=rectangle(.2,.2,.08,.08),lights=[light(p(.24,.24))];
 assert.equal(count(run(config({walls:box,lights})),"light-small-room"),1);
 assert.equal(count(run(config({walls:box.slice(1),windows:[box[0]],lights})),"light-small-room"),0);
});

test("sealed room advice names windows, see-through walls, or both without changing its code",()=>{
 const box=rectangle(.2,.2,.4,.4),fence=w=>({...w,blocksSight:false});
 const suffix=" but no door. Heroes can see in, but nobody can walk in.";
 for(const [c,cause] of [
  [config({walls:box.map(fence)}),"see-through walls"],
  [config({walls:[fence(box[0]),...box.slice(1)]}),"see-through walls"],
  [config({walls:box.slice(1),windows:[box[0]]}),"windows"],
  [config({walls:[fence(box[1]),...box.slice(2)],windows:[box[0]]}),"windows and see-through walls"]
 ]){
  const r=run(c),a=r.findings.filter(f=>f.code==="room-windows-only");
  assert.equal(r.ok,true);assert.equal(a.length,1);assert.equal(a[0].level,"advice");
  assert.equal(a[0].text,"A closed room has "+cause+suffix);
  assert.equal(a[0].where.points.length,4);
  assert.equal(count(run(c,[p(.4,.4)]),"room-windows-only"),0);
 }
});
test("see-through island boundaries propagate their cause to the surrounding room",()=>{
 const shell=rectangle(.1,.1,.8,.8),box=rectangle(.4,.4,.2,.2);
 const r=run(config({walls:[...shell,{...box[1],blocksSight:false},...box.slice(2)],windows:[box[0]]}));
 const findings=r.findings.filter(f=>f.code==="room-windows-only");
 assert.equal(findings.length,2);
 assert.ok(findings.every(f=>f.text==="A closed room has windows and see-through walls but no door. Heroes can see in, but nobody can walk in."));
});
