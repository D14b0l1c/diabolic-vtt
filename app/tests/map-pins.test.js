"use strict";
const test=require("node:test"),assert=require("node:assert/strict");
const P=require("../engine/map-pins"),E=require("../engine/exploration");
const grid={width:100,height:100,squaresAcross:10};
const pin=(id="a",extra={})=>({id,x:.05,y:.05,title:"Door",note:"A wooden door.",shown:true,...extra});
const set=(indices=[],g=grid)=>E.add(E.empty(g),indices);
const player=(pins,seen=[],explored=[],g=grid)=>P.forPlayer({pins,seen,explored:set(explored,g),grid:g});
const publicPin=({id,x,y,title,note})=>({id,x,y,title,note});
test("pin validation refuses malformed fields, coordinates, text, flags and duplicate ids",()=>{
 const a=pin();
 const bad=[null,{},[null],new Array(1),[a,a],[pin("")],[pin(3)],[pin("a\nb")],
  [pin("a",{x:-.1})],[pin("a",{y:1.1})],[pin("a",{x:NaN})],[pin("a",{y:"0"})],
  [pin("a",{title:""})],[pin("a",{title:" "})],[pin("a",{title:"x".repeat(61)})],
  [pin("a",{note:"x".repeat(2001)})],[pin("a",{note:null})],[pin("a",{note:"\0"})],
  [pin("a",{shown:1})],[{...a,secret:true}],[{id:"a",x:0,y:0,title:"x",shown:true}]];
 for(const list of bad)assert.throws(()=>P.validate(list));
 const edge=pin("edge",{x:1,y:0,title:"x".repeat(60),note:"x".repeat(2000),shown:false});
 assert.deepEqual(P.validate([edge]),[edge]);
});
test("validate and forDM return detached copies of every pin",()=>{
 const list=[pin(),pin("secret",{shown:false})];
 const a=P.validate(list),b=P.forDM(list);
 assert.deepEqual(a,list);assert.deepEqual(b,list);
 assert.notEqual(a,list);assert.notEqual(a[0],list[0]);assert.notEqual(b[1],list[1]);
 b[1].note="changed";assert.equal(list[1].note,"A wooden door.");
});
test("add update move and remove preserve order and leave original pins unchanged",()=>{
 const a=pin(),b=pin("b"),old=[a];
 const added=P.add(old,b);assert.deepEqual(added,[a,b]);
 const edited=P.update(added,"a",{title:"Chest",note:"A clue",shown:false});
 assert.deepEqual(edited,[{...a,title:"Chest",note:"A clue",shown:false},b]);
 const moved=P.move(edited,"b",.3,.7);
 assert.deepEqual(moved,[edited[0],{...b,x:.3,y:.7}]);
 assert.deepEqual(P.remove(moved,"a"),[moved[1]]);
 assert.deepEqual(old,[a]);assert.deepEqual(added,[a,b]);assert.deepEqual(edited[1],b);
});
test("edits refuse unknown ids, id changes, unknown fields and invalid values",()=>{
 const list=[pin()];
 for(const f of [()=>P.add(list,pin()),()=>P.update(list,"missing",{title:"x"}),
  ()=>P.move(list,"missing",0,0),()=>P.remove(list,"missing"),()=>P.update(list,"a",{id:"b"}),
  ()=>P.update(list,"a",{extra:1}),()=>P.update(list,"a",{shown:"true"}),
  ()=>P.update(list,"a",{title:""}),()=>P.update(list,"a",null),()=>P.move(list,"a",2,0)])
   assert.throws(f);
});
test("hidden pin never appears in player output even in a seen or explored square",()=>{
 const shown=pin(),hidden=pin("SECRET-ID",{title:"SECRET-TITLE",note:"SECRET-NOTE",shown:false});
 const expected=[publicPin(shown)];
 const only=player([shown],[0],[0]),withHidden=player([hidden,shown],[0],[0]);
 assert.deepEqual(only,expected);assert.deepEqual(withHidden,expected);
 assert.equal(JSON.stringify(only),JSON.stringify(withHidden));
 assert.deepEqual(player([hidden],[0],[0]),[]);
 assert.ok(!JSON.stringify(withHidden).includes("SECRET"));
 assert.deepEqual(Object.keys(withHidden[0]),["id","x","y","title","note"]);
});
test("shown pins require current sight or remembered exploration and retain pin order",()=>{
 const remembered=pin("memory",{x:.25}),unknown=pin("unknown",{x:.35}),visible=pin("now");
 const list=[remembered,unknown,visible];
 assert.deepEqual(player(list,[0],[2]),[publicPin(remembered),publicPin(visible)]);
 assert.deepEqual(player(list),[]);
 const bits=P.forPlayer({pins:list,seen:set([0]),explored:set([2]),grid});
 assert.deepEqual(bits,[publicPin(remembered),publicPin(visible)]);
});
test("calibrated grid offsets and partial strips are respected",()=>{
 const g={width:105,height:87,squareSizePx:20,offsetXPx:7,offsetYPx:8};
 const centre=(col,row)=>({x:(7+(col+.5)*20)/105,y:(8+(row+.5)*20)/87});
 const known=pin("known",centre(1,1)),visible=pin("visible",centre(3,2)),unknown=pin("unknown",centre(0,0));
 const left=pin("left",{x:3/105,y:38/87}),top=pin("top",{x:37/105,y:4/87});
 const right=pin("right",{x:95/105,y:38/87}),bottom=pin("bottom",{x:37/105,y:77/87});
 const list=[left,known,top,right,unknown,visible,bottom];
 assert.deepEqual(player(list,[11],[5],g),[publicPin(known),publicPin(visible)]);
 const all=Array.from({length:12},(_,i)=>i);
 assert.deepEqual(player(list,all,[],g),[publicPin(known),publicPin(unknown),publicPin(visible)]);
});
test("grid lines select the square to the right or below and complete outer edge is included",()=>{
 const a=pin("line",{x:.1,y:.1}),b=pin("edge",{x:1,y:1});
 assert.deepEqual(player([a,b],[0,10],[]),[]);
 assert.deepEqual(player([a,b],[11,99],[]),[publicPin(a),publicPin(b)]);
 const g={width:100,height:85,squaresAcross:10};
 assert.deepEqual(player([b],[],[79],g),[]);
});
test("empty lists and mismatched exploration grids",()=>{
 assert.deepEqual(P.forDM([]),[]);assert.deepEqual(player([]),[]);
 assert.throws(()=>P.forPlayer({pins:[pin()],seen:[],explored:set([],{...grid,squaresAcross:11}),grid}),/grid/);
 assert.throws(()=>player([pin()],[100]),/outside/);
});
test("100 pins accepted and the next pin refused",()=>{
 const list=Array.from({length:100},(_,i)=>pin("pin-"+i));
 assert.equal(P.validate(list).length,100);assert.equal(P.forDM(list).length,100);
 assert.throws(()=>P.add(list,pin("extra")),/100/);
 assert.throws(()=>P.validate([...list,pin("extra")]),/100/);
});
test("deep frozen inputs stay unchanged and literal text is preserved",()=>{
 const freeze=o=>{if(o&&typeof o==="object"){Object.values(o).forEach(freeze);Object.freeze(o);}return o;};
 const a=pin("a",{note:"A clue: <door> & key.\nDo not touch."}),list=freeze([a]);
 const args=freeze({pins:list,seen:[0],explored:set([0]),grid:{...grid}}),before=JSON.stringify(args);
 P.add(list,pin("b"));P.update(list,"a",freeze({title:"New title"}));P.move(list,"a",.5,.5);P.remove(list,"a");
 const result=P.forPlayer(args);assert.deepEqual(result,[publicPin(a)]);
 result[0].note="changed";
 assert.equal(JSON.stringify(args),before);assert.deepEqual(P.forPlayer(args),[publicPin(a)]);
});
