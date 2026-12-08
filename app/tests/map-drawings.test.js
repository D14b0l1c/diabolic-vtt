"use strict";
const test=require("node:test"),assert=require("node:assert/strict");
const D=require("../engine/map-drawings"),E=require("../engine/exploration"),G=require("../client/grid-style"),P=require("../engine/map-pins");
const p=(x,y)=>({x,y}),grid={width:100,height:100,squaresAcross:10};
const line=(id="a",extra={})=>({id,kind:"line",points:[p(.05,.05),p(.25,.05)],colour:"white",shown:true,...extra});
const shapes=()=>[line(),line("arrow",{kind:"arrow"}),line("path",{kind:"path",points:[p(.05,.05),p(.15,.15),p(.25,.05)]}),
 line("rect",{kind:"rect"}),{id:"circle",kind:"circle",centre:p(.15,.15),radius:.1,colour:"cyan",shown:true},
 {id:"text",kind:"text",point:p(.15,.15),text:"<clue>",colour:"green",shown:true}];
const set=(a=[],g=grid)=>E.add(E.empty(g),a);
const player=(drawings,seen=[],explored=[],g=grid)=>D.forPlayer({drawings,seen,explored:set(explored,g),grid:g});
test("all six kinds and existing palette names validate and detach",()=>{
 const all=shapes();assert.deepEqual(D.validate(all),all);assert.deepEqual(D.forDM(all),all);
 for(const c of G.colours())assert.deepEqual(D.validate([line("a",{colour:c.name})]),[line("a",{colour:c.name})]);
 assert.notEqual(D.validate(all)[0].points[0],all[0].points[0]);
 assert.deepEqual(D.validate([]),[]);assert.deepEqual(D.clear([]),[]);
});
test("validation refuses invalid lists ids kinds fields flags and colours",()=>{
 const a=line();
 for(const bad of [null,{},[null],new Array(1),[a,a],[line("")],[line("x".repeat(65))],
  [line("__proto__")],[line("constructor")],[line("prototype")],[line("toString")],[line("a\nb")],
  [line(1)],[line("a",{kind:"other"})],[line("a",{colour:"#fff"})],[line("a",{colour:"White"})],
  [line("a",{colour:"constructor"})],[line("a",{shown:1})],[{...a,extra:1}],
  [{...a,[Symbol("bad")]:1}], [JSON.parse(JSON.stringify(a).replace('"shown":','"__proto__":{},"shown":'))]])
   assert.throws(()=>D.validate(bad));
 assert.equal(D.validate([line("x".repeat(64))]).length,1);
});
test("geometry validation enforces point counts bounds radius and text limits",()=>{
 const a=line(),circle=shapes()[4],text=shapes()[5];
 for(const points of [[],[p(0,0)],[p(0,0),p(1,1),p(.5,.5)],[p(-1,0),p(1,1)],
  [p(0,0),p(1,1.1)],[p(NaN,0),p(1,1)],[p("0",0),p(1,1)],[p(0,0),{x:1,y:1,z:0}],
  [p(0,0),null],[p(0,0),,]])
   assert.throws(()=>D.validate([{...a,points}]));
 for(const kind of ["arrow","rect"])assert.throws(()=>D.validate([{...a,kind,points:[]}]));
 for(const n of [2,65])assert.throws(()=>D.validate([{...a,kind:"path",points:Array.from({length:n},()=>p(0,0))}]));
 assert.equal(D.validate([{...a,kind:"path",points:Array.from({length:64},(_,i)=>p(i/64,0))}])[0].points.length,64);
 for(const radius of [0,-1,1.1,NaN,Infinity,".1"])assert.throws(()=>D.validate([{...circle,radius}]));
 assert.throws(()=>D.validate([{...circle,centre:p(2,0)}]));
 for(const s of ["","x".repeat(41),"a\nb","a\tb","a\u0085b",null])assert.throws(()=>D.validate([{...text,text:s}]));
 assert.equal(D.validate([{...text,text:"x".repeat(40)}])[0].text.length,40);
});
test("add update remove clear and forDM preserve order and detached data",()=>{
 const all=shapes(),added=D.add([all[0]],all[1]);
 assert.deepEqual(added,all.slice(0,2));
 const updated=D.update(added,"a",{colour:"orange",shown:false,points:[p(0,0),p(1,1)]});
 assert.deepEqual(updated,[line("a",{colour:"orange",shown:false,points:[p(0,0),p(1,1)]}),all[1]]);
 assert.deepEqual(D.remove(updated,"arrow"),[updated[0]]);assert.deepEqual(D.clear(updated),[]);
 assert.deepEqual(added,all.slice(0,2));assert.deepEqual(D.forDM(updated),updated);
 assert.deepEqual(D.update([all[4]],"circle",{radius:.2})[0],{...all[4],radius:.2});
 assert.deepEqual(D.update([all[5]],"text",{text:"New"})[0],{...all[5],text:"New"});
});
test("edits refuse unknown ids unknown fields kind or id changes and invalid geometry",()=>{
 const list=[line()];
 for(const f of [()=>D.add(list,line()),()=>D.update(list,"missing",{}),()=>D.remove(list,"missing"),
  ()=>D.move(list,"missing",0,0),()=>D.update(list,"a",{id:"b"}),()=>D.update(list,"a",{kind:"arrow"}),
  ()=>D.update(list,"a",{extra:1}),()=>D.update(list,"a",{radius:.2}),()=>D.update(list,"a",null),
  ()=>D.update(list,"a",{shown:1}),()=>D.update(list,"a",JSON.parse('{"__proto__":{}}')),
  ()=>D.clear([null]),()=>D.forDM([null])])assert.throws(f);
});
test("move translates every anchor for all kinds and refuses out of bounds atomically",()=>{
 const all=shapes();
 for(const d of all){
   const moved=D.move(all,d.id,.125,.125),next=moved.find(x=>x.id===d.id);
   const shift=q=>p(q.x+.125,q.y+.125);
   const expected=d.points?{...d,points:d.points.map(shift)}:d.kind==="circle"?{...d,centre:shift(d.centre)}:{...d,point:shift(d.point)};
   assert.deepEqual(next,expected);
   assert.throws(()=>D.move(all,d.id,1,0));assert.throws(()=>D.move(all,d.id,0,-1));
 }
 for(const n of [NaN,Infinity,".1",null])assert.throws(()=>D.move(all,"a",n,0));
 assert.deepEqual(all,shapes());
});
test("200 drawings accepted and 201 refused",()=>{
 const list=Array.from({length:200},(_,i)=>line("draw-"+i));
 assert.equal(D.validate(list).length,200);assert.throws(()=>D.add(list,line("extra")),/200/);
 assert.throws(()=>D.validate([...list,line("extra")]),/200/);
});
test("player receives no hidden drawing or metadata even without vision sets",()=>{
 const shown=line(),hidden={...shapes()[5],id:"secret-id",text:"secret-note",shown:false};
 const list=[hidden,shown];
 assert.deepEqual(D.forPlayer({drawings:list}),[shown]);
 assert.deepEqual(player(list,[0,11],[]),[shown]);
 assert.equal(JSON.stringify(player(list,[0,11],[])),JSON.stringify(player([shown],[0,11],[])));
 assert.deepEqual(D.forPlayer({drawings:[hidden]}),[]);
 assert.ok(!JSON.stringify(D.forPlayer({drawings:list})).includes("secret"));
});
test("only drawings with at least one known anchor are sent when vision applies",()=>{
 const all=shapes();
 assert.deepEqual(player(all),[]);
 assert.deepEqual(player(all,[0],[]),all.slice(0,4));
 assert.deepEqual(player(all,[],[11]),[all[2],all[4],all[5]]);
 assert.deepEqual(player(all,[2],[11]),all);
 assert.deepEqual(D.forPlayer({drawings:all,seen:set([0]),grid}),all.slice(0,4));
 assert.deepEqual(D.forPlayer({drawings:all,explored:set([11]),grid}),[all[2],all[4],all[5]]);
 assert.throws(()=>D.forPlayer({drawings:all,seen:[],grid:{...grid,squaresAcross:4}}));
 assert.throws(()=>D.forPlayer({drawings:all,seen:set([],{...grid,squaresAcross:11}),grid}));
 assert.throws(()=>player(all,[100]));
});
test("anchor visibility agrees with pins on calibrated offsets partial strips and picture edges",()=>{
 const g={width:105,height:87,squareSizePx:20,offsetXPx:7,offsetYPx:8};
 const pts=[p(17/105,18/87),p(37/105,38/87),p(3/105,38/87),p(95/105,38/87),p(37/105,77/87),p(1,1)];
 for(const [layout,positions,known] of [[g,pts,[0,5,11]],[grid,[p(0,0),p(.1,.1),p(1,1)],[0,11,99]]]){
   const drawings=positions.map((q,i)=>({id:String(i),kind:"text",point:q,text:"Note",colour:"white",shown:true}));
   const pins=positions.map((q,i)=>({id:String(i),...q,title:"Note",note:"",shown:true}));
   const args={seen:known,explored:set([],layout),grid:layout};
   assert.deepEqual(D.forPlayer({drawings,...args}).map(d=>d.id),P.forPlayer({pins,...args}).map(d=>d.id));
 }
});
test("simplify keeps endpoints removes redundant points and is deterministic at 64 point cap",()=>{
 const straight=[p(0,0),p(.25,.25),p(.5,.5),p(1,1)];
 assert.deepEqual(D.simplify(straight,1e-6),[straight[0],straight[3]]);
 const bend=[p(0,0),p(.5,1),p(1,0)];
 assert.deepEqual(D.simplify(bend,.1),bend);assert.deepEqual(D.simplify(bend,2),[bend[0],bend[2]]);
 const stroke=Array.from({length:1000},(_,i)=>p(i/999,i%2));
 const result=D.simplify(stroke,0);
 assert.equal(result.length,64);assert.deepEqual(result[0],stroke[0]);assert.deepEqual(result.at(-1),stroke.at(-1));
 assert.deepEqual(result,D.simplify(stroke,0));
 assert.ok(result.every((q,i)=>i===0||q.x>result[i-1].x));
 assert.deepEqual(D.simplify([p(.2,.2)],0),[p(.2,.2)]);
 assert.deepEqual(D.simplify([p(0,0),p(1,1)],0),[p(0,0),p(1,1)]);
});
test("simplify refuses bad strokes and tolerances",()=>{
 for(const points of [null,{},[],[p(2,0)],[p(0,0),,p(1,1)],[p(NaN,0)]])assert.throws(()=>D.simplify(points,0));
 for(const t of [-1,NaN,Infinity,".1",undefined])assert.throws(()=>D.simplify([p(0,0)],t));
});
test("deep-frozen input survives every operation and results are detached",()=>{
 const freeze=o=>{if(o&&typeof o==="object"){Object.values(o).forEach(freeze);Object.freeze(o);}return o;};
 const all=freeze(shapes()),args=freeze({drawings:all,seen:[0,11],explored:set([2]),grid:{...grid}});
 const before=JSON.stringify(args);
 D.validate(all);D.add(all,line("new"));D.update(all,"a",freeze({colour:"blue"}));
 D.move(all,"a",.1,.1);D.remove(all,"a");D.clear(all);D.forDM(all);
 const result=D.forPlayer(args);result[0].points[0].x=1;
 const simplified=D.simplify(all[2].points,.01);simplified[0].x=1;
 assert.equal(JSON.stringify(args),before);
});
