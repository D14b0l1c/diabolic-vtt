"use strict";
const test=require("node:test"),assert=require("node:assert/strict");
const S=require("../engine/map-setup-status");
const map="/map-uploads/room.png",grid={width:300,height:300,squaresAcross:30};
const p=(x,y)=>({x,y}),wall=(a,b,extra={})=>({a,b,...extra});
const outline=[wall(p(0,0),p(1,0)),wall(p(1,0),p(1,1)),wall(p(1,1),p(0,1)),wall(p(0,1),p(0,0))];
const config=(extra={})=>({ambient:"dark",walls:[],doors:[],windows:[],lights:[],...extra});
const door={a:p(.4,.4),b:p(.5,.4),state:"closed",locked:true,secret:true};
const light={position:p(.5,.5),brightFeet:20,dimFeet:40};
const pin={id:"pin-1",x:.5,y:.5,title:"Clue",note:"",shown:false};
const area={kind:"hide",rect:{x:.2,y:.2,w:.3,h:.3}};
const envelope=(vision,extra={})=>({version:1,map,vision,doorIds:vision.doors.map((_,i)=>"door-"+i),lightIds:vision.lights.map((_,i)=>"light-"+i),...extra});
const status=extra=>S.status({map,config:config(),...extra});
const byKey=s=>Object.fromEntries(s.steps.map(x=>[x.key,x]));
const keys=["grid","outerWalls","innerWalls","doors","lights","ambient","oneWay","vision","pins","areas","terrain"];
test("missing or broken config leaves dependent steps not set up and reports independent saved inputs",()=>{
 for(const bad of [undefined,null,{},[],{ambient:"dark"},config({ambient:"invalid"}),config({walls:[null]})]){
   const r=status({config:bad,grid,visionEnabled:true,pins:[pin],areas:[area]});
   const independent={
     grid:{key:"grid",done:true,count:1,note:"A usable grid size is recorded."},
     vision:{key:"vision",done:true,count:1,note:"Vision is on."},
     pins:{key:"pins",done:true,count:1,note:"1 pin recorded."},
     areas:{key:"areas",done:true,count:1,note:"1 hand-made area recorded."},
     terrain:{key:"terrain",done:false,count:null,note:"The saved terrain cannot be checked without a readable room setup."}
   };
   assert.equal(r.map,map);assert.deepEqual(r.steps,keys.map(key=>independent[key]||{key,done:false,count:0,note:"Not set up yet"}));
   assert.deepEqual(S.summary([r]),{maps:[{map,done:4,total:10}],done:4,total:10});
 }
});
test("fully set up saved envelope counts all ten steps and actual door flags",()=>{
 const v=config({walls:[...outline,wall(p(.3,.3),p(.3,.7),{blocks:"left"})],doors:[door],lights:[light]});
 const r=status({config:envelope(v,{grid:{squareSizePx:10,offsetXPx:0,offsetYPx:0}}),grid:{width:300,height:300},visionEnabled:true,pins:[pin],areas:[area]});
 assert.deepEqual(r.steps.map(x=>x.key),keys);
 assert.ok(r.steps.filter(x=>x.key!=="terrain").every(x=>x.done));
 assert.deepEqual(r.steps.map(x=>x.count),[1,4,1,1,1,1,1,1,1,1,0]);
 assert.deepEqual(byKey(r).terrain,{key:"terrain",done:false,count:0,note:"Not needed for this room",notNeeded:true});
 assert.equal(byKey(r).doors.note,"1 door recorded, including 1 locked and 1 secret.");
 assert.deepEqual(S.summary([r]),{maps:[{map,done:10,total:10}],done:10,total:10});
});
test("each independent step is counted without inventing other features",()=>{
 const empty=byKey(status({grid}));
 assert.equal(empty.grid.done,true);assert.equal(empty.ambient.done,true);
 for(const key of keys.filter(k=>k!=="grid"&&k!=="ambient"))assert.equal(empty[key].done,false);
 const cases=[
 ["outerWalls",{config:config({walls:outline}),grid},4],
 ["innerWalls",{config:config({walls:[wall(p(.2,.2),p(.8,.2))]}),grid},1],
 ["doors",{config:config({doors:[door]}),grid},1],
 ["lights",{config:config({lights:[light]})},1],
 ["oneWay",{config:config({walls:[wall(p(.2,.2),p(.8,.2),{blocks:"right"})]}),grid},1],
 ["vision",{visionEnabled:true},1],["pins",{pins:[pin]},1],["areas",{areas:[area]},1]
 ];
 for(const [key,extra,count] of cases){const s=byKey(status(extra));assert.equal(s[key].done,true);assert.equal(s[key].count,count);}
 for(const ambient of ["dark","dim","bright"])assert.equal(byKey(status({config:config({ambient})})).ambient.done,true);
 const noAmbient=config();delete noAmbient.ambient;
 assert.equal(byKey(status({config:noAmbient})).ambient.done,false);
});
test("edge tolerance is half a physical square on both axes and counts represented sides",()=>{
 const inset=d=>[wall(p(.1,d),p(.9,d)),wall(p(1-d,.1),p(1-d,.9)),wall(p(.9,1-d),p(.1,1-d)),wall(p(d,.9),p(d,.1))];
 for(const [delta,count] of [[1/60-1e-6,4],[1/60,4],[1/60+1e-6,0]]){
   const s=byKey(status({grid,config:config({walls:inset(delta)})}));
   assert.equal(s.outerWalls.count,count);assert.equal(s.outerWalls.done,count===4);assert.equal(s.innerWalls.count,4-count);
 }
 const r=byKey(status({grid:{width:600,height:300,squaresAcross:30},config:config({walls:[wall(p(.1,.03),p(.9,.03)),wall(p(.03,.1),p(.03,.9))]})}));
 assert.equal(r.outerWalls.count,1);assert.equal(r.innerWalls.count,1);
});
test("doors and windows are not counted as walls, but close the outline, and door flags are counted separately",()=>{
 const v=config({walls:outline.slice(0,3),doors:[door,{...door,a:p(.6,.6),b:p(.7,.6),secret:false},{...door,a:p(.2,.2),b:p(.3,.2),locked:false}],windows:[wall(p(0,0),p(0,1))]});
 const r=byKey(status({grid,config:v}));
 assert.equal(r.outerWalls.count,4);assert.equal(r.innerWalls.count,0);assert.equal(r.doors.count,3);
 assert.equal(r.outerWalls.done,true);
 assert.equal(r.outerWalls.note,"A closed outer wall is drawn inside the picture edge. 1 window is in the outer walls.");
 assert.equal(r.doors.note,"3 doors recorded, including 2 locked and 2 secret.");
 assert.equal(byKey(status({config:config({doors:[door,{...door,a:p(.6,.6),b:p(.7,.6),secret:false}]})})).doors.note,"2 doors recorded, including 2 locked and 1 secret.");
 assert.equal(byKey(status({})).doors.note,"0 doors recorded, including 0 locked and 0 secret.");
});
test("missing or invalid grid leaves non-geometric steps usable and unknown geometry excluded from totals",()=>{
 const v=config({walls:[wall(p(.2,.2),p(.8,.2))]});
 for(const bad of [undefined,null,{},[],30,{...grid,squaresAcross:0},{...grid,width:NaN},{width:300,height:300,squareSizePx:400,offsetXPx:0,offsetYPx:0}]){
   const r=status({config:v,grid:bad}),s=byKey(r);
   assert.equal(s.grid.done,false);assert.equal(s.outerWalls.count,null);assert.equal(s.innerWalls.count,null);
   assert.equal(s.ambient.done,true);assert.equal(S.summary([r]).total,8);
 }
});
test("malformed lists switch envelope and map are handled without throwing",()=>{
 for(const bad of [null,{},[null],new Array(1)])for(const key of ["pins","areas"]){
   const s=byKey(status({[key]:bad}));assert.equal(s[key].done,false);assert.equal(s[key].count,null);
 }
 assert.equal(byKey(status({visionEnabled:"true"})).vision.count,null);
 for(const bad of [envelope(config(),{map:"/map-uploads/other.png"}),envelope(config(),{version:2}),config({doors:[{...door,locked:"yes"}]}),config({walls:[wall(p(0,0),p(1,1),{blocks:"both"})]}),config({lights:[{...light,dimFeet:1}]})])
   assert.ok(status({config:bad}).steps.every(x=>!x.done));
 for(const input of [null,undefined,[],1,{map:"__proto__"},{map:"constructor"},{map:1},{get map(){throw Error("bad");}}, {map, get config(){throw Error("bad");}}])
   assert.ok(S.status(input).steps.every(x=>!x.done));
});
test("summary preserves map order and totals only judgeable steps and handles bad input",()=>{
 const a=status({grid,visionEnabled:true}),b=S.status({map:"/map-uploads/other.png",config:config(),pins:null});
 assert.deepEqual(S.summary([a,b,null,{}, {map:"bad",steps:null}]),{maps:[{map,done:3,total:9},{map:b.map,done:1,total:8}],done:4,total:17});
 for(const bad of [null,undefined,{},1])assert.deepEqual(S.summary(bad),{maps:[],done:0,total:0});
});
test("frozen inputs remain unchanged and reporting is deterministic",()=>{
 const freeze=o=>{if(o&&typeof o==="object"){Object.values(o).forEach(freeze);Object.freeze(o);}return o;};
 const input=freeze({map,config:envelope(config({walls:outline,doors:[door],lights:[light]})),grid,pins:[pin],areas:[area],visionEnabled:true});
 const before=JSON.stringify(input),a=S.status(input),b=S.status(input);
 assert.deepEqual(a,b);assert.deepEqual(S.summary(freeze([a])),S.summary([b]));
 b.steps[0].note="changed";assert.equal(JSON.stringify(input),before);
 assert.notEqual(a.steps[0].note,b.steps[0].note);
});
test("a closed outer wall inside the picture edge completes the outer walls step",()=>{
 const box=(x,y,w,h)=>[wall(p(x,y),p(x+w,y)),wall(p(x+w,y),p(x+w,y+h)),wall(p(x+w,y+h),p(x,y+h)),wall(p(x,y+h),p(x,y))];
 const outer=walls=>byKey(status({grid,config:config(walls.walls?walls:{walls})})).outerWalls;
 const closed={key:"outerWalls",done:true,count:4,note:"A closed outer wall is drawn inside the picture edge."};
 const shell=box(.1,.1,.8,.8);
 assert.deepEqual(outer(shell),closed);
 assert.deepEqual(outer(box(1/60+1e-6,1/60+1e-6,1-2/60-2e-6,1-2/60-2e-6)),closed);
 // rooms against the shell and a door in it: the outline is still closed, though the hall alone is under half the picture
 const rooms=[wall(p(.1,.5),p(.9,.5)),wall(p(.5,.1),p(.5,.5))];
 assert.deepEqual(outer([...shell,...rooms]),closed);
 const gap={walls:[wall(p(.1,.1),p(.4,.1)),wall(p(.5,.1),p(.9,.1)),...shell.slice(1),...rooms],doors:[{a:p(.4,.1),b:p(.5,.1),state:"open"}]};
 assert.deepEqual(outer(gap),closed);
 assert.deepEqual(outer({...gap,doors:[]}),{key:"outerWalls",done:false,count:0,note:"0 of 4 picture edges have walls."});
 assert.equal(outer(shell.slice(0,3)).done,false);
 assert.deepEqual(outer(box(.1,.1,.7,.7)),closed);
 assert.equal(outer([...box(.1,.1,.4,.8),...box(.55,.1,.35,.8)]).done,false);
 // judged by the picture edges as before where they have walls
 assert.deepEqual(outer(outline),{key:"outerWalls",done:true,count:4,note:"4 of 4 picture edges have walls."});
 assert.deepEqual(outer([...box(0,.1,.8,.8)]),closed);
 assert.deepEqual(outer([...box(0,.1,.6,.8)]),{key:"outerWalls",done:false,count:1,note:"1 of 4 picture edges have walls."});
 const s=status({grid,config:config({walls:shell})});
 assert.equal(byKey(s).innerWalls.count,0);
 assert.equal(byKey(s).innerWalls.done,false);
 assert.deepEqual(require("../client/map-setups").cell(closed),{text:"✓ 4 of 4",title:closed.note});
 assert.equal(byKey(status({config:config({walls:shell})})).outerWalls.count,null);
});

test("window notes use the same picture-edge rule as walls without changing wall counts or progress",()=>{
 const walls=[...outline,wall(p(.3,.3),p(.3,.7))];
 const edge=wall(p(.2,1/60),p(.3,1/60)),otherEdge=wall(p(.7,0),p(.8,0));
 const inside=wall(p(.2,1/60+1e-6),p(.3,1/60+1e-6)),otherInside=wall(p(.4,.4),p(.5,.4));
 const base=status({grid,config:config({walls})}),b=byKey(base);
 for(const [windows,outerNote,innerNote] of [
   [[edge,otherEdge]," 2 windows are in the outer walls.",""],
   [[inside],""," 1 window is in the inner walls."],
   [[edge,inside,otherInside]," 1 window is in the outer walls."," 2 windows are in the inner walls."],
   [[],"",""]
 ]){
   const r=status({grid,config:config({walls,windows})}),s=byKey(r);
   assert.deepEqual(s.outerWalls,{...b.outerWalls,note:b.outerWalls.note+outerNote});
   assert.deepEqual(s.innerWalls,{...b.innerWalls,note:b.innerWalls.note+innerNote});
   assert.deepEqual(r.steps.map(x=>[x.key,x.done,x.count]),base.steps.map(x=>[x.key,x.done,x.count]));
   assert.deepEqual(S.summary([r]),S.summary([base]));
   assert.deepEqual(require("../client/map-setups").cell(s.outerWalls),{text:"✓ 4 of 4",title:s.outerWalls.note});
   assert.deepEqual(require("../client/map-setups").cell(s.innerWalls),{text:"✓ 1",title:s.innerWalls.note});
 }
});
test("an inset building with a window cut into its shell still completes the outer walls step",()=>{
 const walls=[wall(p(.1,.1),p(.4,.1)),wall(p(.5,.1),p(.9,.1)),wall(p(.9,.1),p(.9,.9)),wall(p(.9,.9),p(.1,.9)),wall(p(.1,.9),p(.1,.1))];
 const windows=[wall(p(.4,.1),p(.5,.1))];
 const without=byKey(status({grid,config:config({walls})}));
 assert.equal(without.outerWalls.done,false);
 const r=status({grid,config:config({walls,windows})}),s=byKey(r);
 assert.deepEqual(s.outerWalls,{key:"outerWalls",done:true,count:4,note:"A closed outer wall is drawn inside the picture edge. 1 window is in the outer walls."});
 assert.deepEqual(s.innerWalls,{key:"innerWalls",done:false,count:0,note:"0 inner walls recorded."});
 assert.equal(s.doors.count,0);
 assert.deepEqual(require("../client/map-setups").cell(s.outerWalls),{text:"✓ 4 of 4",title:s.outerWalls.note});
 assert.deepEqual(S.summary([r]),{maps:[{map,done:3,total:10}],done:3,total:10});
});
test("a window alone does not complete a wall or any other feature step",()=>{
 const base=status({grid}),r=status({grid,config:config({windows:[wall(p(.2,0),p(.3,0))]})}),s=byKey(r);
 assert.deepEqual(r.steps.map(x=>[x.key,x.done,x.count]),base.steps.map(x=>[x.key,x.done,x.count]));
 assert.deepEqual(s.outerWalls,{key:"outerWalls",done:false,count:0,note:"0 of 4 picture edges have walls. 1 window is in the outer walls."});
 assert.equal(s.innerWalls.done,false);
 assert.deepEqual(S.summary([r]),{maps:[{map,done:2,total:9}],done:2,total:9});
});

test("inset courtyard with two doors and a diagonal wall counts only the diagonal as inner",()=>{
 const walls=[wall(p(.1,.1),p(.4,.1)),wall(p(.5,.1),p(.9,.1)),wall(p(.9,.1),p(.9,.9)),wall(p(.9,.9),p(.6,.9)),wall(p(.5,.9),p(.1,.9)),wall(p(.1,.9),p(.1,.1)),wall(p(.25,.3),p(.7,.65))];
 const doors=[{...wall(p(.4,.1),p(.5,.1)),state:"closed"},{...wall(p(.6,.9),p(.5,.9)),state:"open"}];
 const r=status({grid,config:config({walls,doors})}),s=byKey(r);
 assert.deepEqual(s.outerWalls,{key:"outerWalls",done:true,count:4,note:"A closed outer wall is drawn inside the picture edge."});
 assert.deepEqual(s.innerWalls,{key:"innerWalls",done:true,count:1,note:"1 inner wall recorded."});
 assert.equal(s.doors.count,2);
 assert.deepEqual(S.summary([r]),{maps:[{map,done:5,total:10}],done:5,total:10});
});
test("shared inset shell walls are counted once as outer even when split into many region edges",()=>{
 const shell=[wall(p(.1,.1),p(.9,.1)),wall(p(.9,.1),p(.9,.9)),wall(p(.9,.9),p(.1,.9)),wall(p(.1,.9),p(.1,.1))];
 const rooms=[wall(p(.1,.5),p(.9,.5)),wall(p(.5,.1),p(.5,.5))];
 const s=byKey(status({grid,config:config({walls:[...shell,...rooms]})}));
 assert.equal(s.outerWalls.count,4);
 assert.deepEqual(s.innerWalls,{key:"innerWalls",done:true,count:2,note:"2 inner walls recorded."});
 // The same original wall can have an outer piece and a piece within
 // the shell: its outer piece is sufficient to exclude it from Inner.
 const stepped=[wall(p(.1,.1),p(.9,.1)),wall(p(.9,.1),p(.9,.9)),wall(p(.9,.9),p(.5,.9)),wall(p(.5,.7),p(.1,.7)),wall(p(.1,.7),p(.1,.1)),wall(p(.5,.1),p(.5,.9))];
 const shared=byKey(status({grid,config:config({walls:stepped})}));
 assert.equal(shared.outerWalls.count,4);
 assert.equal(shared.innerWalls.count,0);
});
test("inset boundary windows and partition windows get separate notes",()=>{
 const walls=[wall(p(.1,.1),p(.4,.1)),wall(p(.5,.1),p(.9,.1)),wall(p(.9,.1),p(.9,.9)),wall(p(.9,.9),p(.1,.9)),wall(p(.1,.9),p(.1,.1)),wall(p(.1,.5),p(.4,.5)),wall(p(.5,.5),p(.9,.5))];
 const windows=[wall(p(.4,.1),p(.5,.1)),wall(p(.4,.5),p(.5,.5))];
 const s=byKey(status({grid,config:config({walls,windows})}));
 assert.deepEqual(s.outerWalls,{key:"outerWalls",done:true,count:4,note:"A closed outer wall is drawn inside the picture edge. 1 window is in the outer walls."});
 assert.deepEqual(s.innerWalls,{key:"innerWalls",done:true,count:2,note:"2 inner walls recorded. 1 window is in the inner walls."});
});

test("overlapping corner rooms in an inset barracks do not add their outline walls to Inner",t=>{
 // Building first, then the corner rooms, then cut doors: the original
 // outline pieces precede the overlapping room sides in the saved list.
 const walls=[
   wall(p(.1,.1),p(.5-.05,.1)),wall(p(.5,.1),p(.9,.1)), // top around outline door
   wall(p(.9,.1),p(.9,.9)),wall(p(.9,.9),p(.1,.9)),wall(p(.1,.9),p(.1,.1)),
   wall(p(.1,.1),p(.3,.1)),wall(p(.1,.3),p(.1,.1)), // left room outline overlap
   wall(p(.3,.1),p(.3,.3)),wall(p(.3,.3),p(.25,.3)),wall(p(.2,.3),p(.1,.3)), // left room inner
   wall(p(.7,.1),p(.9,.1)),wall(p(.9,.1),p(.9,.3)), // right room outline overlap
   wall(p(.7,.3),p(.7,.1)),wall(p(.9,.3),p(.8,.3)),wall(p(.75,.3),p(.7,.3)) // right room inner
 ];
 const doors=[wall(p(.45,.1),p(.5,.1),{state:"closed"}),wall(p(.25,.3),p(.2,.3),{state:"closed"}),wall(p(.8,.3),p(.75,.3),{state:"closed"})];
 const regions=require("../engine/vision-check").regions(walls,doors),shell=regions.find(r=>r.outline>=.5);
 assert.ok(shell);
 const attributed=new Set(regions.filter(r=>r.group===shell.group).flatMap(r=>r.edges.filter(e=>e.outer).map(e=>e.wall)));
 const oldInner=walls.map((w,i)=>({wall:i+1,...w})).filter((_,i)=>!attributed.has(walls[i]));
 t.diagnostic("Previously counted Inner: "+JSON.stringify(oldInner));
 // Ten old inner pieces: four overlapping outline walls and six genuine
 // partitions (two uncut sides, four pieces on the sides with door gaps).
 assert.deepEqual(oldInner.map(w=>w.wall),[6,7,8,9,10,11,12,13,14,15]);
 const s=byKey(status({grid,config:config({walls,doors})}));
 assert.deepEqual(s.outerWalls,{key:"outerWalls",done:true,count:4,note:"A closed outer wall is drawn inside the picture edge."});
 assert.deepEqual(s.innerWalls,{key:"innerWalls",done:true,count:6,note:"6 inner walls recorded."});
 assert.equal(s.doors.count,3);
});
test("a half-side overlap is outer, while a separate wall turning inside remains inner",()=>{
 const shell=[wall(p(.1,.1),p(.9,.1)),wall(p(.9,.1),p(.9,.9)),wall(p(.9,.9),p(.1,.9)),wall(p(.1,.9),p(.1,.1))];
 const overlap=wall(p(.5,.1),p(.1,.1)),turn=wall(p(.5,.1),p(.5,.4));
 const inner=walls=>byKey(status({grid,config:config({walls})})).innerWalls;
 assert.equal(inner([...shell,overlap]).count,0);
 assert.equal(inner([...shell,overlap,turn]).count,1);
 assert.equal(inner([...shell,overlap,wall(p(.2,.1+1e-6),p(.4,.1+1e-6))]).count,1,"nearby parallel wall is not on the outline");
});
test("a wall not attributed to outer pieces is excluded only when fully covered",()=>{
 const shell=[wall(p(.1,.1),p(.9,.1)),wall(p(.9,.1),p(.9,.9)),wall(p(.9,.9),p(.5,.9)),wall(p(.5,.7),p(.1,.7)),wall(p(.1,.7),p(.1,.1)),wall(p(.5,.1),p(.5,.9))];
 // The long vertical wall is already outer by attribution; a shorter
 // overlap spans both its outer and inner portions and must stay inner.
 const partial=wall(p(.5,.5),p(.5,.8));
 const s=byKey(status({grid,config:config({walls:[...shell,partial]})}));
 assert.equal(s.outerWalls.count,4);
 assert.equal(s.innerWalls.count,1);
});

test("a smaller island with two doors uses its outline as Outer and counts only inner walls",()=>{
 const walls=[wall(p(.2,.2),p(.4,.2)),wall(p(.5,.2),p(.8,.2)),wall(p(.8,.2),p(.8,.75)),wall(p(.8,.75),p(.55,.75)),wall(p(.45,.75),p(.2,.75)),wall(p(.2,.75),p(.2,.2))];
 const doors=[wall(p(.4,.2),p(.5,.2),{state:"closed"}),wall(p(.55,.75),p(.45,.75),{state:"open"})];
 const closed={key:"outerWalls",done:true,count:4,note:"A closed outer wall is drawn inside the picture edge."};
 const read=(extra={})=>byKey(status({grid,config:config({walls,doors,...extra})}));
 const s=read();
 assert.deepEqual(s.outerWalls,closed);
 assert.deepEqual(s.innerWalls,{key:"innerWalls",done:false,count:0,note:"0 inner walls recorded."});
 assert.equal(s.doors.count,2);
 // A partition splits the island into two faces, not two closed groups.
 const partition=wall(p(.6,.2),p(.6,.75));
 const divided=read({walls:[...walls,partition]});
 assert.deepEqual(divided.outerWalls,closed);
 assert.deepEqual(divided.innerWalls,{key:"innerWalls",done:true,count:1,note:"1 inner wall recorded."});
 const overlap=wall(p(.2,.3),p(.2,.6));
 assert.deepEqual(read({walls:[...walls,overlap,partition]}).innerWalls,divided.innerWalls);
 const window=wall(p(.8,.4),p(.8,.5));
 const windowed=read({walls:[...walls.slice(0,2),wall(p(.8,.2),p(.8,.4)),wall(p(.8,.5),p(.8,.75)),...walls.slice(3)],windows:[window]});
 assert.deepEqual(windowed.outerWalls,{...closed,note:closed.note+" 1 window is in the outer walls."});
 assert.deepEqual(windowed.innerWalls,s.innerWalls);
});
test("smaller inset outlines require a dominant closed group of at least a tenth of the picture and no edge walls",()=>{
 const box=(x,y,w,h)=>[wall(p(x,y),p(x+w,y)),wall(p(x+w,y),p(x+w,y+h)),wall(p(x+w,y+h),p(x,y+h)),wall(p(x,y+h),p(x,y))];
 const read=walls=>byKey(status({grid,config:config({walls})}));
 const absent={key:"outerWalls",done:false,count:0,note:"0 of 4 picture edges have walls."};
 const large=box(.125,.125,.5,.5),small=box(.75,.125,.125,.5);
 const dominant=read([...small,...large]);
 assert.deepEqual(dominant.outerWalls,absent);
 assert.equal(dominant.innerWalls.count,8);
 const half=box(.75,.125,.125,.75);
 const exactlyTwice=read([...half,...box(.125,.125,.375,.5)]);
 assert.deepEqual(exactlyTwice.outerWalls,absent);
 assert.equal(exactlyTwice.innerWalls.count,8);
 const similar=read([...large,...box(.675,.125,.25,.75)]);
 assert.deepEqual(similar.outerWalls,absent);
 assert.equal(similar.innerWalls.count,8);
 const closet=read(box(.125,.125,.25,.25));
 assert.deepEqual(closet.outerWalls,absent);
 assert.equal(closet.innerWalls.count,4);
 const edged=read([...large,wall(p(0,.2),p(0,.8))]);
 assert.deepEqual(edged.outerWalls,{...absent,count:1,note:"1 of 4 picture edges have walls."});
 assert.equal(edged.innerWalls.count,4);
});

test("a broken building cannot use closed inner rooms as its outer outline",()=>{
 const shell=[wall(p(.1,.1),p(.4,.1)),wall(p(.5,.1),p(.9,.1)),wall(p(.9,.1),p(.9,.9)),wall(p(.9,.9),p(.1,.9)),wall(p(.1,.9),p(.1,.1))];
 const partition=wall(p(.1,.5),p(.9,.5)),quarter=wall(p(.5,.1),p(.5,.5));
 const absent={key:"outerWalls",done:false,count:0,note:"0 of 4 picture edges have walls."};
 for(const walls of [[...shell,partition,quarter],[...shell,partition]]){
   const s=byKey(status({grid,config:config({walls})}));
   assert.deepEqual(s.outerWalls,absent);
   assert.equal(s.innerWalls.count,walls.length);
 }
});
test("a smaller island can enclose another closed room but not stray outside lines",()=>{
 const box=(x,y,w,h)=>[wall(p(x,y),p(x+w,y)),wall(p(x+w,y),p(x+w,y+h)),wall(p(x+w,y+h),p(x,y+h)),wall(p(x,y+h),p(x,y))];
 const island=box(.125,.125,.5,.5),room=box(.25,.25,.25,.25);
 const read=(walls,windows=[])=>byKey(status({grid,config:config({walls,windows})}));
 const closed={key:"outerWalls",done:true,count:4,note:"A closed outer wall is drawn inside the picture edge."};
 const absent={key:"outerWalls",done:false,count:0,note:"0 of 4 picture edges have walls."};
 const nested=read([...island,...room]);
 assert.deepEqual(nested.outerWalls,closed);
 assert.deepEqual(nested.innerWalls,{key:"innerWalls",done:true,count:4,note:"4 inner walls recorded."});
 // The nested room must also satisfy the existing dominance ratio.
 assert.deepEqual(read([...island,...box(.1875,.1875,.375,.375)]).outerWalls,absent);
 const stray=wall(p(.75,.25),p(.875,.25));
 assert.deepEqual(read([...island,stray]).outerWalls,absent);
 assert.deepEqual(read(island,[stray]).outerWalls,{...absent});
 assert.equal(read(island,[stray]).innerWalls.note,"4 inner walls recorded. 1 window is in the inner walls.");
 // A line attached to the outline can still extend outside it.
 assert.deepEqual(read([...island,wall(p(.625,.375),p(.875,.375))]).outerWalls,absent);
});

test("a large closed inner room cannot conceal a broken building perimeter",()=>{
 const walls=[wall(p(.1,.1),p(.9,.1)),wall(p(.9,.1),p(.9,.8)),wall(p(.9,.8),p(.1,.8)),wall(p(.1,.8),p(.1,.1)),
   wall(p(.1,.8),p(.1,.9)),wall(p(.1,.9),p(.4,.9)),wall(p(.9,.8),p(.9,.9))];
 const absent={key:"outerWalls",done:false,count:0,note:"0 of 4 picture edges have walls."};
 const read=(walls,windows=[])=>byKey(status({grid,config:config({walls,windows})}));
 assert.deepEqual(read(walls).outerWalls,absent);
 assert.equal(read(walls).innerWalls.count,7);
 assert.deepEqual(read(walls.slice(0,4),[wall(p(.2,.85),p(.4,.85))]).outerWalls,absent);
 assert.equal(read(walls.slice(0,4)).outerWalls.done,true);
});
test("picture edge walls must run along the edge in physical picture coordinates",()=>{
 const read=(walls,g=grid)=>byKey(status({grid:g,config:config({walls})}));
 const corners=[wall(p(0,.015),p(.015,0)),wall(p(.985,1),p(1,.985))];
 assert.equal(read(corners).outerWalls.count,2);
 assert.equal(read(corners).outerWalls.done,false);
 assert.equal(read([wall(p(.4,0),p(.401,.015))]).outerWalls.count,0);
 assert.equal(read([wall(p(0,.4),p(.015,.401))]).outerWalls.count,0);
 assert.equal(read([wall(p(.4,0),p(.42,.015))]).outerWalls.count,1);
 // A 45-degree line away from a corner still counts along its sole edge.
 assert.equal(read([wall(p(0,.5),p(.015625,.515625))]).outerWalls.count,1);
 assert.equal(read([wall(p(.5,0),p(.515625,.015625))]).outerWalls.count,1);
 assert.equal(read([wall(p(.4,0),p(.41,.02))],{width:900,height:300,squaresAcross:30}).outerWalls.count,1);
});
test("a fully covered window on an inset outline is outer even over a saved wall",()=>{
 const walls=[wall(p(.1,.1),p(.9,.1)),wall(p(.9,.1),p(.9,.9)),wall(p(.9,.9),p(.1,.9)),wall(p(.1,.9),p(.1,.1))];
 const windows=[wall(p(.2,.1),p(.4,.1)),wall(p(.2,.4),p(.4,.4))];
 const s=byKey(status({grid,config:config({walls,windows})}));
 assert.deepEqual(s.outerWalls,{key:"outerWalls",done:true,count:4,note:"A closed outer wall is drawn inside the picture edge. 1 window is in the outer walls."});
 assert.deepEqual(s.innerWalls,{key:"innerWalls",done:false,count:0,note:"0 inner walls recorded. 1 window is in the inner walls."});
});
test("windows without a usable grid make both wall steps unknown",()=>{
 const r=status({config:config({windows:[wall(p(.2,.2),p(.4,.2))]})}),s=byKey(r);
 for(const key of ["outerWalls","innerWalls"]){
   assert.equal(s[key].done,false);
   assert.equal(s[key].count,null);
   assert.equal(require("../client/map-setups").cell(s[key]).text,"?");
 }
 assert.equal(S.summary([r]).total,7);
});
test("outline thresholds tolerate floating point area roundoff",()=>{
 const ring=points=>points.map((a,i)=>wall(a,points[(i+1)%points.length]));
 // Mathematically half the picture; this edge order rounds the exterior
 // area down. The nested group prevents the smaller-outline fallback.
 const diamond=ring([p(1,.6),p(.2,1),p(0,.6),p(.1,0)]);
 const inner=ring([p(.83125,.5875),p(.23125,.8875),p(.08125,.5875),p(.15625,.1375)]);
 const read=walls=>byKey(status({grid,config:config({walls})}));
 assert.equal(read([...diamond,...inner]).outerWalls.done,true);
 const tenth=ring([p(.1,.1),p(.3,.1),p(.3,.6),p(.1,.6)]);
 assert.equal(read(tenth).outerWalls.done,true);
 const below=ring([p(.1,.1),p(.29999,.1),p(.29999,.6),p(.1,.6)]);
 assert.equal(read(below).outerWalls.done,false);
});
test("full outline cover uses the same tolerance as merged region nodes",()=>{
 const walls=[wall(p(.1,.1),p(.9,.1)),wall(p(.9,.1),p(.9,.9)),wall(p(.9,.9),p(.1,.9)),wall(p(.1,.9),p(.1,.1))];
 const overlap=wall(p(.1,.1+4e-10),p(.9,.1+4e-10));
 const s=byKey(status({grid,config:config({walls:[...walls,overlap],windows:[overlap]})}));
 assert.equal(s.outerWalls.done,true);
 assert.equal(s.innerWalls.count,0);
 assert.equal(s.outerWalls.note,"A closed outer wall is drawn inside the picture edge. 1 window is in the outer walls.");
});

test("a selected closed outline does not let the picture-edge strip claim inner walls or windows",()=>{
 const shell=[wall(p(.1,.005),p(.9,.005)),wall(p(.9,.005),p(.9,.9)),wall(p(.9,.9),p(.1,.9)),wall(p(.1,.9),p(.1,.005))];
 const inner=[wall(p(.2,.012),p(.4,.012)),wall(p(.2,.2),p(.4,.2)),wall(p(.2,.3),p(.4,.3)),wall(p(.2,.4),p(.4,.4)),wall(p(.2,.5),p(.4,.5))];
 const windows=[wall(p(.5,.012),p(.7,.012)),wall(p(.5,.005),p(.7,.005))];
 const read=(walls,windows=[])=>byKey(status({grid,config:config({walls,windows})}));
 const s=read([...shell,...inner],windows);
 assert.deepEqual(s.outerWalls,{key:"outerWalls",done:true,count:4,note:"A closed outer wall is drawn inside the picture edge. 1 window is in the outer walls."});
 assert.deepEqual(s.innerWalls,{key:"innerWalls",done:true,count:5,note:"5 inner walls recorded. 1 window is in the inner walls."});
 const single=read([...shell,inner[0]]);
 assert.equal(single.outerWalls.done,true);
 assert.deepEqual(single.innerWalls,{key:"innerWalls",done:true,count:1,note:"1 inner wall recorded."});
 // The picture-edge path still classifies the same near-edge lines as outer.
 const edge=read([...outline,...inner],windows.slice(0,1));
 assert.deepEqual(edge.outerWalls,{key:"outerWalls",done:true,count:4,note:"4 of 4 picture edges have walls. 1 window is in the outer walls."});
 assert.deepEqual(edge.innerWalls,{key:"innerWalls",done:true,count:4,note:"4 inner walls recorded."});
 // An island has no edge walls, but may have a window in the edge strip.
 const island=[wall(p(.1,.005),p(.9,.02)),wall(p(.9,.02),p(.9,.4)),wall(p(.9,.4),p(.1,.4)),wall(p(.1,.4),p(.1,.005))];
 const islandWindow=wall(p(.15,.014),p(.25,.014));
 const i=read(island,[islandWindow]);
 assert.deepEqual(i.outerWalls,{key:"outerWalls",done:true,count:4,note:"A closed outer wall is drawn inside the picture edge."});
 assert.deepEqual(i.innerWalls,{key:"innerWalls",done:false,count:0,note:"0 inner walls recorded. 1 window is in the inner walls."});
});

test("closed outlines tolerate partition ends overshooting by at most one physical grid square",()=>{
 const box=(x,y,w,h)=>[wall(p(x,y),p(x+w,y)),wall(p(x+w,y),p(x+w,y+h)),wall(p(x+w,y+h),p(x,y+h)),wall(p(x,y+h),p(x,y))];
 const read=(walls,g=grid,windows=[])=>byKey(status({grid:g,config:config({walls,windows})}));
 const closed={key:"outerWalls",done:true,count:4,note:"A closed outer wall is drawn inside the picture edge."};
 const building=box(1/30,0,28/30,1);
 const across=wall(p(0,.5),p(1,.5));
 const b=read([...building,across]);
 assert.deepEqual(b.outerWalls,closed);
 assert.deepEqual(b.innerWalls,{key:"innerWalls",done:true,count:1,note:"1 inner wall recorded."});
 const island=box(.2,.2,.5,.5);
 const short=wall(p(.2-1/30,.4),p(.7+1/30,.4));
 const i=read([...island,short]);
 assert.deepEqual(i.outerWalls,closed);
 assert.deepEqual(i.innerWalls,b.innerWalls);
 for(const bad of [
   wall(p(.2-1/30-1e-6,.4),p(.7,.4)),
   wall(p(.2,.4),p(.2-1/60,.4)),
   wall(p(.2-1/60,.4),p(.2-1/120,.4)),
   wall(p(.2-1/60,.2),p(.4,.2))
 ])assert.equal(read([...island,bad]).outerWalls.done,false);
 assert.equal(read(island,grid,[short]).outerWalls.done,false);
 const rectangular={width:600,height:300,squaresAcross:30};
 assert.deepEqual(read([...island,wall(p(.4,.2-1/15),p(.4,.7+1/15))],rectangular).outerWalls,closed);
 assert.equal(read([...island,wall(p(.4,.2-1/15-1e-6),p(.4,.7))],rectangular).outerWalls.done,false);
});

test("one-way is not needed only when a readable room has no walls",()=>{
 const r=status({grid}),s=byKey(r),cell=require("../client/map-setups").cell;
 assert.deepEqual(s.oneWay,{key:"oneWay",done:false,count:0,note:"Not needed for this room",notNeeded:true});
 assert.deepEqual(cell(s.oneWay),{text:"–",title:"Not needed for this room"});
 assert.deepEqual(S.summary([r]),{maps:[{map,done:2,total:9}],done:2,total:9});
 for(const key of ["innerWalls","doors","lights","pins","areas"])assert.equal(s[key].notNeeded,undefined);
 const ordinary=status({grid,config:config({walls:[wall(p(.2,.2),p(.8,.2))]})});
 assert.deepEqual(byKey(ordinary).oneWay,{key:"oneWay",done:false,count:0,note:"0 one-way walls recorded."});
 assert.equal(S.summary([ordinary]).total,10);
 const directional=status({grid,config:config({walls:[wall(p(.2,.2),p(.8,.2),{blocks:"left"})]})});
 assert.equal(byKey(directional).oneWay.done,true);
 assert.equal(S.summary([directional]).total,10);
 assert.equal(byKey(status({grid,config:null})).oneWay.note,"Not set up yet");
 assert.equal(S.summary([status({grid,config:null})]).total,10);
 const onlyWindow=status({grid,config:config({windows:[wall(p(.2,.2),p(.4,.2))]})});
 assert.equal(byKey(onlyWindow).oneWay.notNeeded,true);
});

test("independent steps use their own validation without a readable vision setup",()=>{
 const r=status({config:null,grid:{...grid,squaresAcross:0},visionEnabled:"true",pins:null,areas:[area]}),s=byKey(r);
 assert.deepEqual(s.grid,{key:"grid",done:false,count:0,note:"No usable grid size is recorded."});
 assert.equal(s.vision.count,null);
 assert.equal(s.pins.count,null);
 assert.equal(s.areas.done,true);
 assert.deepEqual(S.summary([r]),{maps:[{map,done:1,total:8}],done:1,total:8});
 const empty=byKey(status({config:null}));
 assert.equal(empty.vision.note,"Vision is not on.");
 assert.equal(empty.pins.note,"0 pins recorded.");
 assert.equal(empty.areas.note,"0 hand-made areas recorded.");
 assert.equal(empty.oneWay.note,"Not set up yet");
});

test("wall notes distinguish sight-only and movement-only walls without changing classification",()=>{
 const outer=outline.map((w,i)=>({...w,...(i===0?{blocksSight:false}:i===1?{blocksMovement:false}:{})}));
 const inner=[wall(p(.2,.2),p(.4,.2),{blocksSight:false}),wall(p(.2,.3),p(.4,.3),{blocksSight:false}),wall(p(.2,.4),p(.4,.4),{blocksMovement:false})];
 const s=byKey(status({grid,config:config({walls:[...outer,...inner]})}));
 assert.deepEqual(s.outerWalls,{key:"outerWalls",done:false,count:3,note:"3 of 4 picture edges have walls. 1 wall stops movement only. 1 sight-only wall near the boundary (not counted)."});
 assert.deepEqual(s.innerWalls,{key:"innerWalls",done:true,count:2,note:"2 inner walls recorded. 2 walls stop movement only. 1 sight-only wall (not counted)."});
 const inset=outer.map(w=>({...w,a:p(.1+.8*w.a.x,.1+.8*w.a.y),b:p(.1+.8*w.b.x,.1+.8*w.b.y)}));
 const t=byKey(status({grid,config:config({walls:[...inset,...inner]})}));
 assert.deepEqual(t.outerWalls,{key:"outerWalls",done:false,count:0,note:"0 of 4 picture edges have walls."});
 assert.deepEqual(t.innerWalls,{key:"innerWalls",done:true,count:5,note:"5 inner walls recorded. 3 walls stop movement only. 2 sight-only walls (not counted)."});
 // A real physical shell still closes, even with a curtain over its edge
 // and another curtain entirely outside the building.
 const shell=inset.map(w=>({...w,blocksMovement:true}));
 const curtain={...inset[1],blocksMovement:false};
 const outside=wall(p(.02,.2),p(.02,.4),{blocksMovement:false});
 const closed=byKey(status({grid,config:config({walls:[...shell,...inner,curtain,outside]})}));
 assert.deepEqual(closed.outerWalls,{key:"outerWalls",done:true,count:4,note:"A closed outer wall is drawn inside the picture edge. 1 wall stops movement only. 1 sight-only wall near the boundary (not counted)."});
 assert.deepEqual(closed.innerWalls,{key:"innerWalls",done:true,count:2,note:"2 inner walls recorded. 2 walls stop movement only. 2 sight-only walls (not counted)."});
 const only=byKey(status({grid,config:config({walls:[inner[2]]})}));
 assert.equal(only.innerWalls.done,false);
 assert.equal(only.innerWalls.count,0);
 assert.equal(only.innerWalls.note,"0 inner walls recorded. 1 sight-only wall (not counted).");
 const unknown=byKey(status({config:config({walls:inner})}));
 assert.equal(unknown.innerWalls.count,null);
 assert.equal(unknown.outerWalls.count,null);
});
test("terrain counts distinct areas and overlapping properties, not needed when empty",()=>{
 const first={points:[p(.1,.1),p(.3,.1),p(.2,.3)],difficultTerrain:true,hazard:true,obscured:false,label:"Mud"};
 const second={points:[p(.5,.5),p(.7,.5),p(.6,.7)],difficultTerrain:true,hazard:false,obscured:true};
 const r=status({grid,config:envelope(config(),{terrain:[first,second]})});
 assert.deepEqual(byKey(r).terrain,{key:"terrain",done:true,count:2,note:"2 terrain areas recorded: 2 difficult terrain, 1 hazard, 1 obscured."});
 assert.deepEqual(S.summary([r]),{maps:[{map,done:3,total:10}],done:3,total:10});
 for(const extra of [{},{terrain:[]}]){
   const empty=status({grid,config:envelope(config(),extra)});
   assert.deepEqual(byKey(empty).terrain,{key:"terrain",done:false,count:0,note:"Not needed for this room",notNeeded:true});
   assert.equal(S.summary([empty]).total,9);
 }
 const bad=status({grid,config:envelope(config(),{terrain:[{...first,hazard:"yes"}]})});
 assert.equal(byKey(bad).terrain.count,null);
 assert.equal(byKey(bad).grid.done,true);
 assert.equal(byKey(bad).ambient.note,"Not set up yet");
 assert.equal(S.summary([bad]).total,10);
});
