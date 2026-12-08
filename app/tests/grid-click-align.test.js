"use strict";
const test=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path"),vm=require("node:vm");
const G=require("../client/grid-click-align");
const align=(a,b,extra={})=>G.fromTwoPoints({a,b,width:1000,height:800,...extra});
const p=(x,y)=>({x,y});
test("clean horizontal and vertical clicks recover exact calibration",()=>{
  const expected={squareSizePx:50,offsetXPx:12,offsetYPx:17};
  assert.deepEqual(align(p(112,117),p(162,117)),expected);
  assert.deepEqual(align(p(112,117),p(112,167)),expected);
  assert.deepEqual(align(p(150,100),p(100,100)),{squareSizePx:50,offsetXPx:0,offsetYPx:0});
});
test("diagonal clicks use the dominant axis rather than Euclidean length",()=>{
  const expected={squareSizePx:50,offsetXPx:12,offsetYPx:17};
  assert.deepEqual(align(p(112,117),p(162,142)),expected);
  assert.deepEqual(align(p(112,117),p(137,67)),expected);
});
test("several squares apart and reversed clicks recover the grid",()=>{
  const expected={squareSizePx:32.5,offsetXPx:12.5,offsetYPx:8.25};
  assert.deepEqual(align(p(110,105.75),p(240,105.75),{squaresBetween:4}),expected);
  assert.deepEqual(align(p(240,105.75),p(110,105.75),{squaresBetween:4}),expected);
});
test("nudge wraps positive and negative offsets and size changes",()=>{
  const c=Object.freeze({squareSizePx:50,offsetXPx:48,offsetYPx:2});
  assert.deepEqual(G.nudge(c,{dx:5,dy:-5}),{squareSizePx:50,offsetXPx:3,offsetYPx:47});
  assert.deepEqual(G.nudge(c,{dSize:-10,dx:80,dy:-82}),{squareSizePx:40,offsetXPx:8,offsetYPx:0});
  assert.deepEqual(G.nudge(c),c);
});
test("invalid clicks, dimensions, counts, sizes and nudge inputs are refused",()=>{
  assert.throws(()=>align(p(10,10),p(13,13)),/too close/);
  for(const a of [p(-1,10),p(1001,10),p(10,801),p(10,-1),p(NaN,10),p(10,Infinity),null])assert.throws(()=>align(a,p(100,100)),/inside/);
  assert.throws(()=>align(p(0,0),p(1001,0)),/inside/);
  for(const squaresBetween of [0,-1,1.5,Infinity,NaN,"2"])assert.throws(()=>align(p(0,0),p(100,0),{squaresBetween}),/positive integer/);
  assert.throws(()=>align(p(0,0),p(4,0),{squaresBetween:5}),/Square size/);
  assert.throws(()=>align(p(0,0),p(201,0)),/5 and 120/);
  assert.throws(()=>align(p(0,0),p(8,0)),/5 and 120/);
  for(const width of [0,-1,NaN,Infinity])assert.throws(()=>align(p(0,0),p(50,0),{width}),/width|dimensions/);
  assert.throws(()=>align(p(0,0),p(50,0),{height:0}),/dimensions/);
  assert.throws(()=>G.nudge({squareSizePx:50,offsetXPx:50,offsetYPx:0}),/inside/);
  assert.throws(()=>G.nudge({squareSizePx:50,offsetXPx:0,offsetYPx:0},{dSize:-50}),/Square size/);
  assert.throws(()=>G.nudge({squareSizePx:50,offsetXPx:0,offsetYPx:0},{dx:Infinity}),/finite/);
});
test("inclusive 5 and 120 columns and picture-edge crossings",()=>{
  assert.equal(align(p(1000,800),p(800,800)).squareSizePx,200);
  assert.equal(align(p(0,0),p(100,0),{width:1200,squaresBetween:10}).squareSizePx,10);
});
test("plain browser script exposes the same calculation",()=>{
  const ctx=vm.createContext({});
  vm.runInContext(fs.readFileSync(path.join(__dirname,"../client/grid-click-align.js"),"utf8"),ctx);
  const c=ctx.GridClickAlign.fromTwoPoints({a:p(112,117),b:p(162,117),width:1000,height:800});
  assert.deepEqual(JSON.parse(JSON.stringify(c)),{squareSizePx:50,offsetXPx:12,offsetYPx:17});
});
test("all 21 campaign pictures recover a generated calibration to 0.01 pixel",()=>{
  const app=path.resolve(__dirname,".."),root=path.resolve(app,"../campaigns/halloween-haunted-mansion/Lairs/images");
  const source=fs.readFileSync(path.join(app,"server.js"),"utf8");
  const start=source.indexOf("function imageDimensions("),end=source.indexOf("const mapDimensionCache",start);
  assert.ok(start>=0&&end>start);
  const ctx=vm.createContext({Buffer});
  vm.runInContext(source.slice(start,end),ctx);
  const files=fs.readdirSync(root).filter(f=>/ map\./i.test(f));
  assert.equal(files.length,21);
  for(const file of files){
    const dims=ctx.imageDimensions(fs.readFileSync(path.join(root,file)));
    assert.ok(dims&&dims.width>5&&dims.height>5,file);
    const {width,height}=dims,size=width/30;
    const expected={squareSizePx:size,offsetXPx:size*.23,offsetYPx:size*.17};
    const a=p(expected.offsetXPx+size*2,expected.offsetYPx),b=p(a.x+size*5,a.y);
    const actual=G.fromTwoPoints({a,b,squaresBetween:5,width,height});
    for(const k of Object.keys(expected))assert.ok(Math.abs(actual[k]-expected[k])<.01,file+" "+k);
  }
});
