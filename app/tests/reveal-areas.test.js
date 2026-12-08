"use strict";
const test=require("node:test"),assert=require("node:assert/strict");
const R=require("../engine/reveal-areas"),E=require("../engine/exploration");
const grid={width:100,height:100,squaresAcross:10};
const patch=(kind,x=0,y=0,w=1,h=1)=>({kind,rect:{x,y,w,h}});
const set=(indices=[],g=grid)=>E.add(E.empty(g),indices);
const indices=(e,g=grid)=>E.fogFor({explored:e,visibleNow:[],grid:g}).exploredNotVisible;
const run=(patches,seen=[],explored=[],g=grid)=>R.apply({patches,seen,explored:set(explored,g),grid:g});
test("validation refuses malformed patches and rectangles outside the picture",()=>{
 for(const list of [null,{},[null],[{kind:"other",rect:{x:0,y:0,w:1,h:1}}],
  [patch("hide",-.1,0,1,1)],[patch("hide",0,0,0,1)],[patch("hide",0,0,1,-1)],
  [patch("hide",.9,0,.2,1)],[patch("hide",0,.9,1,.2)],[patch("hide",NaN)],
  [patch("hide",0,0,Infinity,1)],[patch("hide","0")],[{...patch("hide"),extra:true}],
  [{kind:"reveal",rect:{x:0,y:0,w:1}}],new Array(1)])
   assert.throws(()=>R.validate(list));
});
test("validation and list edits detach patch rectangles and preserve order",()=>{
 const a=patch("hide"),b=patch("reveal",.1,.2,.3,.4),old=[a];
 const copy=R.validate(old);assert.deepEqual(copy,old);assert.notEqual(copy,old);assert.notEqual(copy[0].rect,a.rect);
 const next=R.add(old,b);assert.deepEqual(next,[a,b]);assert.deepEqual(old,[a]);
 assert.deepEqual(R.remove(next,0),[b]);assert.deepEqual(R.clear(next),[]);
 assert.deepEqual(next,[a,b]);assert.throws(()=>R.remove(next,-1));assert.throws(()=>R.remove(next,2));
});
test("hide removes current sight and exploration; reveal adds only exploration",()=>{
 const r=run([patch("hide",0,0,.2,.1),patch("reveal",.3,0,.2,.1)],[0,1,2,9],[0,1,2,8]);
 assert.deepEqual(r.seen,[2,9]);assert.deepEqual(indices(r.explored),[2,3,4,8]);
});
test("later hide wins over reveal",()=>{
 const r=run([patch("reveal",0,0,.3,.1),patch("hide",.1,0,.1,.1)],[1,2],[1,2]);
 assert.deepEqual(r.seen,[2]);assert.deepEqual(indices(r.explored),[0,2]);
});
test("later reveal wins over hide for memory but never restores current sight",()=>{
 const r=run([patch("hide",0,0,.3,.1),patch("reveal",.1,0,.1,.1)],[0,1,2],[0,1,2]);
 assert.deepEqual(r.seen,[]);assert.deepEqual(indices(r.explored),[1]);
});
test("ordered overlapping patches preserve untouched squares",()=>{
 const r=run([patch("reveal",0,0,.4,.1),patch("hide",.1,0,.2,.1),patch("reveal",.2,0,.1,.1)],[0,1,2,3,99],[99]);
 assert.deepEqual(r.seen,[0,3,99]);assert.deepEqual(indices(r.explored),[0,2,3,99]);
});
test("calibrated grid uses offset square centres and excludes partial strips",()=>{
 const g={width:105,height:87,squareSizePx:20,offsetXPx:7,offsetYPx:8};
 const all=Array.from({length:12},(_,i)=>i);
 const r=run([patch("hide",0,0,.3,.5),patch("reveal",.3,.2,.1,.3)],all,[],g);
 assert.deepEqual(r.seen,[1,2,3,5,6,7,8,9,10,11]);
 assert.deepEqual(indices(r.explored,g),[1,5]);
 const full=run([patch("reveal")],[],[],g);assert.deepEqual(indices(full.explored,g),all);
});
test("centre on a patch boundary is included",()=>{
 const r=run([patch("reveal",.05,.05,.1,.1)]);
 assert.deepEqual(indices(r.explored),[0,1,10,11]);
});
test("empty patches and empty square sets preserve contents and representation",()=>{
 const r=run([],[3,9],[1,9]);assert.deepEqual(r.seen,[3,9]);assert.deepEqual(indices(r.explored),[1,9]);
 const empty=run([]);assert.deepEqual(empty.seen,[]);assert.equal(E.count(empty.explored),0);
 const bits=R.apply({patches:[patch("hide",0,0,.1,.1)],seen:set([0,1]),explored:set([0,1,2]),grid});
 assert.deepEqual(bits.seen,set([1]));assert.deepEqual(bits.explored,set([1,2]));
});
test("200 patches accepted and 201 refused",()=>{
 const list=Array.from({length:200},(_,i)=>patch(i%2?"hide":"reveal"));
 assert.equal(R.validate(list).length,200);assert.throws(()=>R.add(list,patch("reveal")),/200/);
 assert.throws(()=>R.validate([...list,patch("hide")]),/200/);
 assert.equal(E.count(run(list).explored),0);
});
test("mismatched square-set grids and invalid indices refused",()=>{
 assert.throws(()=>R.apply({patches:[],seen:[],explored:set([],{...grid,squaresAcross:11}),grid}),/grid/);
 assert.throws(()=>run([],[100]),/outside/);
 assert.throws(()=>R.apply({patches:[],seen:set([],{...grid,squaresAcross:11}),explored:set(),grid}),/grid/);
});
test("deep frozen inputs remain unchanged and result is deterministic",()=>{
 const freeze=o=>{if(o&&typeof o==="object"){Object.values(o).forEach(freeze);Object.freeze(o);}return o;};
 const list=freeze([patch("hide",0,0,.2,.2),patch("reveal",.3,.3,.2,.2)]);
 const args=freeze({patches:list,seen:[0,1,2,99],explored:set([0,1,3,99]),grid:{...grid}});
 const before=JSON.stringify(args);
 R.validate(list);R.add(list,patch("reveal"));R.remove(list,0);R.clear(list);
 assert.deepEqual(R.apply(args),R.apply(args));assert.equal(JSON.stringify(args),before);
});
