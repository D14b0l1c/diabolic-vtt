"use strict";
const test=require("node:test"),assert=require("node:assert/strict");
const fs=require("node:fs"),path=require("node:path"),vm=require("node:vm");
const G=require("../client/grid-style");
const client=path.join(__dirname,"../client");
const read=name=>fs.readFileSync(path.join(client,name),"utf8");
test("six named colours use existing stylesheet hex values and are deeply frozen",()=>{
 const expected=[{name:"white",hex:"#fff"},{name:"black",hex:"#000"},{name:"cyan",hex:"#64dfff"},{name:"orange",hex:"#ff7a1a"},{name:"blue",hex:"#6d8cff"},{name:"green",hex:"#4cff7a"}];
 assert.deepEqual(G.colours(),expected);
 assert.ok(Object.isFrozen(G.colours()));
 // the app's own style sheet, or the shipped Halloween theme whose accent the orange is (the app's default colours are the banner's)
 const stylesheet=read("style.css")+fs.readFileSync(path.join(__dirname,"..","..","campaigns","halloween-haunted-mansion","content","theme.json"),"utf8");
 for(const c of G.colours()){
   assert.ok(Object.isFrozen(c));
   assert.ok(new RegExp(c.hex+"(?![0-9a-f])","i").test(stylesheet),c.name);
 }
});
test("all six colours and all three strengths produce two plain gradient strings",()=>{
 for(const c of G.colours())for(const [strength,alpha,thickness] of [["faint","3",.5],["normal","6",1],["strong","c",2]]){
   const style={colour:c.name,strength};
   assert.deepEqual(G.validate(style),style);
   const ink=c.hex+(c.hex.length===4?alpha:alpha.repeat(2)),stop=ink+" "+thickness+"px, transparent "+thickness+"px";
   const gradients=["linear-gradient("+stop+")","linear-gradient(90deg, "+stop+")"];
   assert.deepEqual(G.css(style,50),{gradients,thickness,backgroundImage:gradients.join(", ")});
 }
});
test("unknown names, literal hex, extra or missing fields and non-objects are refused",()=>{
 for(const style of [null,undefined,[],true,1,"black",{},new Date(),
   {colour:"black"},{strength:"normal"},{colour:"#000",strength:"normal"},
   {colour:"Black",strength:"normal"},{colour:"purple",strength:"normal"},
   {colour:"black",strength:"constructor"},{colour:"white",strength:"bold"},
   {colour:"white",strength:1},{colour:"white",strength:"normal",extra:true},
   {colour:"white",strength:"normal",[Symbol("extra")]:true}])
   assert.throws(()=>G.validate(style));
});
test("defaults reproduce the current committed grid, not the temporary cyan alignment draft",()=>{
 const style=G.defaults();
 assert.deepEqual(style,{colour:"black",strength:"normal"});
 const actual=G.css(style,50);
 const app=read("app.js"),alignment=read("grid-alignment.js");
 const drawing=app.slice(app.indexOf("function drawGrid()"),app.indexOf("// ---------- tokens ----------"));
 const draft=alignment.slice(alignment.indexOf("function paintGridAlignment"),alignment.indexOf("function readAlignment"));
 const match=drawing.match(/backgroundImage = on \? "([^"]+)" : "none"/);
 assert.ok(match);
 assert.equal(actual.backgroundImage,match[1]);assert.equal(actual.thickness,1);
 assert.ok(draft.includes("linear-gradient(#64dfff 1px, transparent 1px)"));
 assert.ok(!actual.backgroundImage.includes("#64dfff"));
});
test("small square sizes keep lines bounded and invalid sizes are refused",()=>{
 assert.equal(G.css({colour:"black",strength:"strong"},2).thickness,1);
 assert.equal(G.css(G.defaults(),.5).thickness,.25);
 for(const n of [0,-1,NaN,Infinity,"50",null])assert.throws(()=>G.css(G.defaults(),n));
});
test("deep frozen inputs are unchanged and returned data is detached",()=>{
 const style=Object.freeze({colour:"cyan",strength:"strong"}),before=JSON.stringify(style);
 const validated=G.validate(style);assert.notEqual(validated,style);validated.colour="white";
 const first=G.css(style,20),second=G.css(style,20);assert.deepEqual(first,second);
 first.gradients[0]="changed";assert.notEqual(first.gradients[0],second.gradients[0]);
 const defaults=G.defaults();defaults.colour="white";assert.equal(G.defaults().colour,"black");
 assert.equal(JSON.stringify(style),before);
});
test("plain browser script exposes the same pure helper",()=>{
 const ctx=vm.createContext({});vm.runInContext(read("grid-style.js"),ctx);
 const result=ctx.GridStyle.css(ctx.GridStyle.defaults(),50);
 assert.deepEqual(JSON.parse(JSON.stringify(result)),G.css(G.defaults(),50));
});
