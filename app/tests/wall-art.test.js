"use strict";
// The painted walls behind the traced ones (engine/wall-art.js), on its own and as a player's screen is sent them.
const test=require("node:test"),assert=require("node:assert/strict");
const WallArt=require("../engine/wall-art"),Runtime=require("../engine/vision-runtime"),Exploration=require("../engine/exploration"),DarknessDraw=require("../client/darkness-draw");
const {HALL,envelope,seg,fixture}=require("./darkness-kit");

// 20 x 20 squares. A hall from 0.2 to 0.8, its walls painted all round it, and behind a closed door in its right wall a
// second room from 0.6 to 0.75 inside the hall.
const grid={squaresAcross:20,width:1000,height:1000};
const vision=(ambient,lights=[])=>({ambient,windows:[],lights,
  walls:[seg(.2,.2,.8,.2),seg(.8,.2,.8,.8),seg(.8,.8,.2,.8),seg(.2,.8,.2,.2),
    seg(.6,.4,.75,.4),seg(.75,.4,.75,.6),seg(.75,.6,.6,.6),seg(.6,.4,.6,.45),seg(.6,.55,.6,.6)],
  doors:[{...seg(.6,.45,.6,.55),state:"closed"}]});
const covers=(rects,x,y)=>rects.some(([x0,y0,x1,y1])=>x>=x0&&x<=x1&&y>=y0&&y<=y1);
const look=(config,x,y,darkvisionFeet=0)=>{
  const art=WallArt.build(config,grid),engine=Runtime.prepare(config,grid),viewer={position:{x,y},darkvisionFeet};
  return {art,engine,viewer,rects:WallArt.seen(art,engine,[viewer])};
};

test("a hero in a lit hall is shown its painted walls all round, to the picture's edge, and nothing of a closed room",()=>{
  for(const [x,y] of [[.4,.5],[.22,.22],[.5,.78]]){
    const {rects}=look(vision("bright"),x,y);
    for(const [px,py] of [[.5,.1],[.5,.9],[.1,.5],[.9,.5],[.01,.01],[.99,.99],[.17,.5]])assert.ok(covers(rects,px,py),"art at "+[px,py]+" from "+[x,y]);
    for(const [px,py] of [[.65,.5],[.7,.45],[.72,.57]])assert.ok(!covers(rects,px,py),"closed room at "+[px,py]+" from "+[x,y]);
  }
});

test("in a dark room the art comes into sight with the walls it belongs to, and stays remembered",()=>{
  const config=vision("dark");
  const middle=look(config,.4,.5,15);
  assert.deepEqual(middle.rects,[],"15 ft of darkvision reaches no wall from the middle");
  const near=look(config,.23,.5,15);
  assert.ok(covers(near.rects,.15,.5),"the art behind the wall beside the hero");
  assert.ok(!covers(near.rects,.9,.5),"not the art of the far wall");
  const grown=Exploration.add(Exploration.empty(grid),Exploration.squaresSeen({engine:near.engine,grid,viewer:near.viewer}));
  const kept=WallArt.remembered(near.art,grown);
  assert.ok(Exploration.has(kept,10*20+2),"the square behind the near wall");
  assert.ok(!Exploration.has(kept,10*20+18),"not the square behind the far wall");
  assert.ok(!Exploration.has(kept,10*20+13),"not a square of the closed room");
});

test("a shadow behind an open-ended wall in the middle of a room stays dark",()=>{
  const config={ambient:"bright",walls:[seg(.2,.2,.8,.2),seg(.8,.2,.8,.8),seg(.8,.8,.2,.8),seg(.2,.8,.2,.2),seg(.5,.4,.5,.6)],doors:[],windows:[],lights:[]};
  const {rects}=look(config,.3,.5);
  assert.ok(!covers(rects,.62,.5));
  assert.ok(covers(rects,.85,.3));
});

test("the drawing leaves the wall art clear and refuses art it cannot read",()=>{
  const calls=[],ctx=new Proxy({},{get:(o,k)=>k in o?o[k]:(...a)=>calls.push([k,...a]),set:(o,k,v)=>{o[k]=v;return true;}});
  const shape={ambient:"lit",see:[[{x:.2,y:.2},{x:.8,y:.2},{x:.8,y:.8}]],art:[[0,0,.1,1]]};
  DarknessDraw.draw(ctx,{shape,width:100,height:100});
  assert.ok(calls.some(c=>c[0]==="rect"&&c[3]===10&&c[4]===100));
  assert.throws(()=>DarknessDraw.draw(ctx,{shape:{...shape,art:[[0,0,2,1]]},width:100,height:100}),TypeError);
});

test("a player is sent the wall art of the room, but never a token standing in it",async t=>{
  const f=await fixture(t,{configuration:envelope(HALL,{ambient:"bright",walls:vision("bright").walls,doors:vision("bright").doors},{doorIds:["side-door"]})});
  await f.move("Hero A",.4,.5);await f.move("Hero B",.9,.5); // Hero B stands in the painted wall
  const {one}=await f.players(),state=one.state();
  assert.ok(covers(state.sight.art,.9,.5),"the art is shown");
  assert.ok(!covers(state.sight.art,.65,.5),"the closed room is not");
  assert.deepEqual(state.tokens.map(k=>k.name),["Hero A"]);
});

test("a drawn room or a map file has thin walls: the open ground behind them stays dark, and is not remembered",()=>{
  for(const ambient of ["bright","dark"]){
    const config=vision(ambient,[{position:{x:.3,y:.5},brightFeet:60,dimFeet:120}]),art=WallArt.build(config,grid,.5);
    const engine=Runtime.prepare(config,grid),viewer={position:{x:.3,y:.5},darkvisionFeet:0},rects=WallArt.seen(art,engine,[viewer]);
    for(const [x,y] of [[.19,.5],[.5,.19],[.81,.3]])assert.ok(covers(rects,x,y),"the outer half of the wall at "+[x,y]);
    for(const [x,y] of [[.17,.5],[.1,.5],[.5,.1],[.9,.3],[.65,.5]])assert.ok(!covers(rects,x,y),"nothing further out at "+[x,y]);
    const grown=Exploration.add(Exploration.empty(grid),Exploration.squaresSeen({engine,grid,viewer}));
    const kept=WallArt.remembered(art,grown);
    assert.ok(Exploration.has(kept,10*20+5));
    assert.ok(!Exploration.has(kept,10*20+3),"the square outside the wall");
  }
});

test("a room setup keeps how far its painted walls reach, and refuses a reach that is none",()=>{
  const MapConfiguration=require("../engine/map-configuration"),setup=envelope(HALL,{ambient:"bright",walls:vision("bright").walls});
  assert.equal(MapConfiguration.validateEnvelope({...setup,wallArt:.5}).wallArt,.5);
  assert.ok(!("wallArt" in MapConfiguration.validateEnvelope(setup)));
  for(const wallArt of [-1,11,"1",null])assert.throws(()=>MapConfiguration.validateEnvelope({...setup,wallArt}),RangeError);
});
