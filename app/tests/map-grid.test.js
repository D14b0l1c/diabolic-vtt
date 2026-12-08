"use strict";
const test=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path"),vm=require("node:vm");
const {createGrid}=require("../engine/map-grid");
for(const [width,height,cols] of [[1500,1500,30],[432,338,19],[835,892,14],[1000,333,120]]){
 test("legacy client and server arithmetic exactly matches "+[width,height,cols].join("x"),()=>{
  const g=createGrid(width,height,cols),c=width/cols,rows=cols*height/width;
  assert.equal(g.squareSizePx,c);assert.equal(g.offsetXPx,0);assert.equal(g.offsetYPx,0);
  assert.equal(g.cols,cols);assert.equal(g.rows,rows);
  assert.equal(g.lastCol,Math.max(0,Math.floor(cols)-1));assert.equal(g.lastRow,Math.max(0,Math.floor(rows)-1));
  const snap=(px,size)=>Math.max(1,Math.round(size))%2?(Math.floor(px/c)+.5)*c:Math.round(px/c)*c;
  for(const size of [1,2,3,4,1.5])for(const p of [{x:0,y:0},{x:width*.48,y:height*.72},{x:width,y:height}]){
   assert.deepEqual(g.snapPoint(p,size),{x:snap(p.x,size),y:snap(p.y,size)});
   assert.deepEqual(g.snapNormalized(p,size),{x:Math.min(Math.max(snap(p.x,size)/width,0),1),y:Math.min(Math.max(snap(p.y,size)/height,0),1)});
   assert.equal(g.tokenSize(size),c*size);
   assert.deepEqual(g.squareOf(p),{col:Math.floor(p.x/c),row:Math.floor(p.y/c)});
  }
  for(const arr of [{x:[.5,.48,.55],y:[.76,.72]},{x:[0,1],y:[0,1]},{x:[.4,.5],y:[.95,.77]}]){
   const row=y=>Math.max(0,Math.min(Math.max(0,Math.floor(rows)-1),Math.floor(rows*y)));
   const a=row(arr.y[0]),b=row(arr.y[1]),step=a>b?-1:1,expected=[];
   for(let r=a;step>0?r<=b:r>=b;r+=step)for(const x of arr.x)expected.push({x:(Math.floor(cols*x)+.5)/cols,y:(r+.5)/rows});
   assert.deepEqual(g.arrivalCandidates(arr),expected);
  }
  const q=g.arrivalSquare({x:.5,y:.5});
  assert.deepEqual(g.arrivalSquareToPoint(q.col,q.row),{x:(q.col+.5)/cols,y:(q.row+.5)/rows});
  assert.equal(g.isFree({x:.5,y:.5},[{x:.5,y:.5}]),false);
  assert.equal(g.distanceFeet({x:0,y:0},{x:width,y:0}),width/c*5);
 });
}
test("decimal calibration: origin, centres, corners, size, distance and arrival",()=>{
 const g=createGrid(1000,500,30,{squareSizePx:32.5,offsetXPx:12.5,offsetYPx:8.25});
 assert.equal(g.squareSizePx,32.5);assert.equal(g.offsetXPx,12.5);assert.equal(g.offsetYPx,8.25);
 assert.equal(g.cols,1000/32.5);assert.equal(g.rows,500/32.5);
 assert.deepEqual(g.squareOf({x:45,y:40.75}),{col:1,row:1});
 assert.deepEqual(g.snapPoint({x:50,y:42}),{x:61.25,y:57});
 assert.deepEqual(g.snapPoint({x:44,y:40},2),{x:45,y:40.75});
 assert.equal(g.tokenSize(2),65);
 assert.equal(g.distanceFeet({x:12.5,y:8.25},{x:110,y:138.25}),25);
 assert.deepEqual(g.arrivalSquareToPoint(1,1),{x:61.25/1000,y:57/500});
 const a=g.arrivalCandidates({x:[0,1],y:[1,0]});
 assert.ok(a.every(p=>p.x>0&&p.x<1&&p.y>0&&p.y<1));
 assert.deepEqual(g.arrivalSquare({x:0,y:0}),{col:0,row:0});
 assert.deepEqual(g.arrivalSquare({x:1,y:1}),{col:29,row:14});
});
test("reject invalid calibration without rounding; no complete square is explicit",()=>{
 for(const v of [{squareSizePx:NaN,offsetXPx:0,offsetYPx:0},{squareSizePx:20,offsetXPx:20,offsetYPx:0},{squareSizePx:20,offsetXPx:-1,offsetYPx:0},{squareSizePx:20,offsetXPx:0,offsetYPx:0,other:1}])assert.throws(()=>createGrid(100,100,10,v));
 const g=createGrid(100,100,10,{squareSizePx:200,offsetXPx:0,offsetYPx:0});
 assert.throws(()=>g.arrivalSquare({x:.5,y:.5}),/no complete square/);
});
test("plain browser script exposes the same grid API",()=>{
 const ctx=vm.createContext({});
 vm.runInContext(fs.readFileSync(path.join(__dirname,"../engine/map-grid.js"),"utf8"),ctx);
 assert.equal(vm.runInContext("MapGrid.createGrid(1000,500,20).tokenSize(2)",ctx),100);
});
