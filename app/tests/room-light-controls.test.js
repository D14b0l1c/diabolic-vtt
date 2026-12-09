"use strict";
const test=require("node:test"),assert=require("node:assert/strict");
const UI=require("../client/room-light-controls");
const {HALL,OTHER,envelope}=require("./darkness-kit");
const config=map=>envelope(map,{ambient:"dark",lights:[{position:{x:.2,y:.3},brightFeet:10,dimFeet:20},{position:{x:.7,y:.6},brightFeet:15,dimFeet:25}]},{lightIds:["left","right"]});
function harness(){
 let map=HALL,dm=true,editing=false,live={},failure="",pending=null;
 const sent=[],c=UI.controller({isDM:()=>dm,viewMap:()=>map,editing:()=>editing,live:()=>live,headers:()=>({"X-Role":"dm","X-Name":"Test DM"}),render(){},fetch:async(url,options)=>{
  const action=JSON.parse(options.body);sent.push({url,method:options.method,headers:options.headers,action});
  if(pending)await pending;
  if(failure)return {ok:false,text:async()=>failure};
  const off=new Set(live[action.map]?.extinguished||[]);
  if(action.mode==="set")for(const id of action.ids)action.lit?off.delete(id):off.add(id);
  else if(action.mode==="allOut"){off.add("left");off.add("right");}else off.clear();
  live={...live,[action.map]:{extinguished:[...off]}};
  return {ok:true};
 }});
 c.configurationLoaded(map,{configuration:config(map)});
 return {c,sent,setMap:v=>{map=v;c.roomShown(v);},setDM:v=>{dm=v;c.roomShown(map);},setEditing:v=>editing=v,setLive:v=>live=v,fail:v=>failure=v,hold:v=>pending=v};
}
test("numbered markers and panel share saved IDs and authoritative lit status",()=>{
 const h=harness();
 assert.deepEqual(h.c.rows(),[{id:"left",number:1,x:.2,y:.3,lit:true},{id:"right",number:2,x:.7,y:.6,lit:true}]);
 h.setLive({[HALL]:{extinguished:["right"]}});
 assert.deepEqual(h.c.rows().map(r=>r.lit),[true,false]);
});
test("individual and selected controls use one atomic live request; all, relight and reset use their own modes",async()=>{
 const {c,sent}=harness();
 await c.toggle("left");await c.toggle("left");
 c.select("left",true);c.select("right",true);
 await c.selectedChange(false);await c.selectedChange(true);
 await c.change("allOut");await c.change("relightAll");await c.change("reset");
 assert.deepEqual(sent.map(r=>r.action),[
 {map:HALL,mode:"set",ids:["left"],lit:false},{map:HALL,mode:"set",ids:["left"],lit:true},
 {map:HALL,mode:"set",ids:["left","right"],lit:false},{map:HALL,mode:"set",ids:["left","right"],lit:true},
 {map:HALL,mode:"allOut"},{map:HALL,mode:"relightAll"},{map:HALL,mode:"reset"}]);
 for(const r of sent){assert.equal(r.url,"/api/room-light-state");assert.equal(r.method,"POST");assert.equal(r.headers["X-Role"],"dm");}
 assert.ok(c.rows().every(r=>r.lit));
});
test("player, editor, empty selection and stale fixture controls send nothing",async()=>{
 const h=harness(),{c,sent}=h;
 assert.equal(await c.selectedChange(false),false);
 assert.equal(await c.toggle("missing"),false);
 h.setEditing(true);assert.equal(await c.change("allOut"),false);
 h.setEditing(false);h.setDM(false);assert.deepEqual(c.rows(),[]);assert.equal(await c.change("allOut"),false);
 assert.deepEqual(sent,[]);
});
test("pending requests are serialized; late responses never overwrite another room or its selection",async()=>{
 const h=harness(),{c,sent}=h;let release;h.hold(new Promise(r=>release=r));
 c.select("left",true);const first=c.toggle("left");
 assert.equal(c.busy(),true);assert.equal(await c.change("allOut"),false);
 h.setMap(OTHER);assert.deepEqual(c.rows(),[]);
 c.configurationLoaded(HALL,{configuration:config(HALL)});assert.deepEqual(c.rows(),[]);
 c.configurationLoaded(OTHER,{configuration:config(OTHER)});assert.equal(c.selected("left"),false);
 release();assert.equal(await first,true);assert.equal(c.message(),"");assert.equal(sent.length,1);
 assert.ok(c.rows().every(r=>r.lit));
});
test("server refusal is shown without optimistic state change",async()=>{
 const h=harness();h.fail("That light is no longer in this room.");
 assert.equal(await h.c.toggle("left"),false);
 assert.equal(h.c.message(),"That light is no longer in this room.");
 assert.ok(h.c.rows().every(r=>r.lit));assert.equal(h.c.busy(),false);
});
