"use strict";
const test = require("node:test"), assert = require("node:assert/strict");
const fs = require("node:fs"), path = require("node:path"), vm = require("node:vm");
const Movement = require("../engine/movement.js"), MapGrid = require("../engine/map-grid.js");
const Terrain = require("../engine/terrain"), TerrainCost = require("../engine/terrain-cost");
const source = fs.readFileSync(path.join(__dirname, "../server.js"), "utf8");
const client = fs.readFileSync(path.join(__dirname, "../client/app.js"), "utf8");
function between(s, start, end) {
  const a = s.indexOf(start), b = s.indexOf(end, a + start.length);
  assert.ok(a >= 0 && b > a, start);
  return s.slice(a, b);
}
const map = "/map-uploads/room.png", p = (x,y) => ({x,y});
const wall = {a:p(.5,0),b:p(.5,1)}, from = p(.15,.55), to = p(.85,.55);
const config = (extra={}) => ({ambient:"bright",walls:[],doors:[],windows:[],lights:[],...extra});
function setup(options={}) {
  const token = {id:"token",map,kind:options.kind || "player",size:options.size ?? 1,...(options.from || from)};
  const state = {tokens:[token],grid:{[map]:10},visionEnabled:{}};
  const broadcasts = [];
  const context = {
    state, Terrain: {message: args=>Terrain.message(JSON.parse(JSON.stringify(args)))}, TerrainCost: {pathCost: args=>TerrainCost.pathCost(JSON.parse(JSON.stringify(args)))}, Movement: { blocked: args => Movement.blocked(JSON.parse(JSON.stringify(args))) }, MapGrid, Math,
    catalog: () => ({maps:[{url:map,width:1000,height:1000,cols:10,custom:true}]}),
    resolvedMapConfig: url => {
      assert.equal(url,map);
      if (options.unreadable) throw Error("unreadable");
      return {configuration:options.config === null ? null : {vision:options.config || config({walls:[wall]})},warnings:options.warnings || []};
    },
    placementGrid: (room,cols) => options.noGrid ? null : MapGrid.createGrid(room.width,room.height,cols),
    companionOwner: t => t.kind === "companion" ? "Mover" : null,
    broadcastState: () => broadcasts.push(JSON.parse(JSON.stringify(state.tokens))),
    clean: v => v
  };
  vm.createContext(context);
  const within = source.split("\n").find(s => s.startsWith("function within("));
  assert.ok(within);
  vm.runInContext(within + "\n" + between(source,"function playerMoveBlocked(", "// ---------- actions ----------") + "\n" +
    "function act(a) { const who=clean(a.who), dm=a.role===\"dm\"; let reply; switch(a.type) {\n" +
    between(source,'    case "move": {','    case "update": {') +
    "} broadcastState(); return reply; }",context);
  const move = (role="player", who="Mover", target=to) => context.act({type:"move",id:token.id,role,who,...target});
  return {token,move,broadcasts};
}
const pos = t => ({x:t.x,y:t.y});
function refused(options={}) {
  const h=setup(options), initial=pos(h.token), reply=h.move();
  assert.equal(reply.message,"A wall is in the way.");
  assert.deepEqual(pos(h.token),initial);
  assert.deepEqual(pos(h.broadcasts[0][0]),initial);
  assert.equal(h.broadcasts[0][0].message,undefined);
}
function allowed(options={},role="player",target=to) {
  const h=setup(options);
  const start=pos(h.token), reply=h.move(role,"Mover",target);
  if(role==="dm"||options.unreadable||options.warnings?.length||options.noGrid||start.x===target.x&&start.y===target.y)assert.equal(reply,undefined);
  else assert.equal(reply.message,"You moved "+Number((Math.hypot(target.x-start.x,target.y-start.y)*50).toFixed(2))+" feet.");
  assert.deepEqual(pos(h.token),target);
}
test("player cannot cross a wall; refusal broadcasts unchanged position even with vision off",()=>refused());
test("open doors allow movement regardless of flags",()=>allowed({config:config({doors:[{...wall,state:"open",locked:true,secret:true}]})}));
test("closed ordinary, locked and secret doors stop movement",()=>{
  for(const flags of [{},{locked:true},{secret:true}])refused({config:config({doors:[{...wall,state:"closed",...flags}]})});
});
test("windows stop movement",()=>refused({config:config({windows:[wall]})}));
test("one-way walls stop movement in both directions",()=>{
  const c=config({walls:[{...wall,blocks:"left"}]});
  refused({config:c});
  const h=setup({config:c,from:to});
  assert.equal(h.move("player","Mover",from).message,"A wall is in the way.");
  assert.deepEqual(pos(h.token),to);
});
test("DM moves freely through walls",()=>allowed({},"dm"));
test("companion owner obeys walls and can use an open door",()=>{
  refused({kind:"companion"});
  allowed({kind:"companion",config:config({doors:[{...wall,state:"open"}]})});
  const h=setup({kind:"companion",config:null});
  assert.equal(h.move("player","Other"),undefined);
  assert.deepEqual(pos(h.token),from);
});
test("missing setup, unreadable setup and unusable grid fail open",()=>{
  allowed({config:null});allowed({unreadable:true});allowed({warnings:["bad setup"]});allowed({noGrid:true});
});
test("large token corners are checked and small tokens use the one-square minimum",()=>{
  refused({size:2,from:p(.2,.6),config:config({walls:[{a:p(.5,.62),b:p(.5,.8)}]})});
  refused({size:.5});
});
test("tokens already on or overlapping a wall can leave either side",()=>{
  for(const target of [from,to]){
    allowed({from:p(.5,.55)},"player",target);
    allowed({from:p(.48,.55),size:2},"player",target);
  }
});
test("escaping one overlapping wall does not bypass another wall",()=>{
  refused({size:2,from:p(.48,.55),config:config({walls:[wall,{a:p(.7,0),b:p(.7,1)}]})});
});
test("private refusal is returned in the action HTTP response, not in a state broadcast",()=>{
  const h=setup();
  const route=between(source,'  if (p === "/api/action"','  if (p === "/api/hero-preview"');
  const makeResponse=()=>({status:null,data:null,writeHead(status){this.status=status;},end(data){this.data=data;}});
  const mover=makeResponse(),other=makeResponse();
  const dispatch=(res,who,target)=>vm.runInNewContext("(function(){"+route+"})()",{
    p:"/api/action",req:{method:"POST"},res,act:a=>h.move(a.role,a.who,{x:a.x,y:a.y}),
    body:(req,limit,cb)=>cb(JSON.stringify({type:"move",role:"player",who,...target})),JSON,console
  });
  dispatch(mover,"Mover",to);
  assert.equal(mover.status,200);
  assert.deepEqual(JSON.parse(mover.data),{message:"A wall is in the way."});
  assert.equal(other.data,null);
  dispatch(other,"Other",from);
  assert.equal(other.status,204);
  assert.equal(other.data,undefined);
  assert.ok(h.broadcasts.every(tokens=>tokens.every(t=>!Object.hasOwn(t,"message"))));
});
test("client sends player drags on release, keeps DM live updates and displays refusal locally",()=>{
  const drag=between(client,"function dragToken(","function tokenMenu(");
  const place=between(client,"function placeAt(","function drawGrid(");
  assert.match(drag,/if \(isDM\(\) && Date\.now\(\) - last > 80\)/);
  assert.match(drag,/if \(moved\) \{ sel = t\.id; placeAt\(/);
  assert.match(place,/alertLog\(result\.message\)/);
  assert.match(client,/if \(m\.type === "state"\).*state = m\.state; renderState\(changed\)/);
});
