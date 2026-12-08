"use strict";
const test=require("node:test"),assert=require("node:assert/strict");
const C=require("../engine/carried-light"),V=require("../engine/vision");
const map="/content/Lairs/images/00%20Start%20map.jpg",other="/other";
const token=(id,x,y,room=map)=>({id,map:room,x,y});
const light=(x,y,brightFeet=20,dimFeet=40)=>({position:{x,y},brightFeet,dimFeet});
const room=(extra={})=>({ambient:"dark",walls:[],doors:[],windows:[],lights:[],...extra});
const freeze=o=>{if(o&&typeof o==="object"){Object.values(o).forEach(freeze);Object.freeze(o);}return o;};
test("SRD radial light sources have the correct total dim radius and are deeply frozen",()=>{
 const expected={candle:{brightFeet:5,dimFeet:10},torch:{brightFeet:20,dimFeet:40},lamp:{brightFeet:15,dimFeet:45},"hooded-lantern":{brightFeet:30,dimFeet:60},light:{brightFeet:20,dimFeet:40}};
 assert.deepEqual(C.sources(),expected);
 assert.ok(Object.isFrozen(C.sources()));
 for(const value of Object.values(C.sources()))assert.ok(Object.isFrozen(value));
 assert.equal(Object.hasOwn(C.sources(),"bullseye-lantern"),false);
 const tokens=Object.keys(expected).map((id,i)=>token(id,(i+1)/10,.5));
 const carried=Object.fromEntries(tokens.map(t=>[t.id,t.id]));
 const result=C.lights({tokens,carried,map});
 assert.deepEqual(result,tokens.map(t=>({position:{x:t.x,y:t.y},...expected[t.id]})));
 assert.deepEqual(V.validateConfig(room({lights:result})).lights,result);
});
test("carried lights follow token order, not assignment order",()=>{
 const tokens=[token("b",.2,.3),token("a",.4,.5),token("c",.6,.7)];
 const carried={a:"lamp",b:"torch",c:"candle"};
 assert.deepEqual(C.lights({tokens,carried,map}),[light(.2,.3),light(.4,.5,15,45),light(.6,.7,5,10)]);
});
test("other maps, unknown keys, missing or invalid positions and unassigned tokens are skipped",()=>{
 const tokens=[token("other",.1,.2,other),token("unknown",.2,.3),token("bad",NaN,.5),token("outside",1.1,.3),
  {id:"missing",map},token("none",.3,.3),token("prototype",.4,.4),token("valid",0,1)];
 const carried={other:"torch",unknown:"bullseye-lantern",bad:"lamp",outside:"torch",missing:"torch",prototype:"constructor",valid:"candle"};
 assert.deepEqual(C.lights({tokens,carried,map}),[light(0,1,5,10)]);
});
test("own-property assignments only, including null-prototype objects",()=>{
 const carried=Object.create(null);carried.__proto__="torch";carried.ok="lamp";
 assert.deepEqual(C.lights({tokens:[token("toString",.1,.1),token("__proto__",.2,.2),token("ok",.3,.3)],carried,map}),[light(.2,.2),light(.3,.3,15,45)]);
});
test("merge appends lights after authored lights and drops from the end at the maximum",()=>{
 const max=V.LIMITS.lights,own=Array.from({length:max-2},(_,i)=>light(i/max,.1,5,10));
 const extra=[light(.1,.8),light(.2,.8),light(.3,.8),light(.4,.8)];
 const c=room({lights:own}),result=C.merge({config:c,lights:extra});
 assert.equal(result.dropped,2);
 assert.deepEqual(result.config.lights,[...own,...extra.slice(0,2)]);
 assert.equal(result.config.lights.length,max);
 assert.deepEqual(V.validateConfig(result.config),result.config);
 const full=C.merge({config:result.config,lights:extra});
 assert.equal(full.dropped,4);assert.deepEqual(full.config,result.config);
});
test("room-specific ray budget is also respected",()=>{
 const walls=Array.from({length:120},(_,i)=>({a:{x:i/121,y:0},b:{x:i/121,y:.1}}));
 const config=room({walls,lights:[light(.1,.2)]});
 const max=V.complexity(config).maxLights;
 assert.ok(max<V.LIMITS.lights);
 const extra=Array.from({length:V.LIMITS.lights},(_,i)=>light(i/64,.5));
 const result=C.merge({config,lights:extra});
 assert.equal(result.config.lights.length,max);
 assert.equal(result.dropped,extra.length-max+1);
 assert.deepEqual(result.config.lights,[...config.lights,...extra.slice(0,max-1)]);
 assert.deepEqual(V.validateConfig(result.config),result.config);
});
test("deep frozen input is unchanged and merged geometry is detached",()=>{
 const tokens=freeze([token("a",.2,.3)]),carried=freeze({a:"torch"});
 const config=freeze(room({walls:[{a:{x:.1,y:.1},b:{x:.3,y:.3}}],lights:[light(.4,.5)]}));
 const extra=freeze(C.lights({tokens,carried,map}));
 const before=JSON.stringify({tokens,carried,config,extra});
 const result=C.merge({config,lights:extra});
 assert.equal(result.dropped,0);
 assert.deepEqual(result.config.lights,[...config.lights,...extra]);
 assert.deepEqual(V.validateConfig(result.config),result.config);
 result.config.lights[0].position.x=.9;result.config.lights[1].position.x=.8;
 result.config.walls[0].a.x=.7;
 assert.equal(JSON.stringify({tokens,carried,config,extra}),before);
});
test("no carried lights yields a valid detached room and zero dropped",()=>{
 const config=room(),result=C.merge({config,lights:[]});
 assert.equal(result.dropped,0);assert.deepEqual(result.config,config);
 assert.notEqual(result.config,config);
});
