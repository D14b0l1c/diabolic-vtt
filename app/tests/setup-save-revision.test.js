"use strict";
const test=require("node:test"),assert=require("node:assert/strict"),crypto=require("node:crypto"),fs=require("node:fs"),path=require("node:path");
const C=require("../engine/map-configuration");
const source=fs.readFileSync(path.join(__dirname,"../server.js"),"utf8");
const map="/map-uploads/room.png";
const config=()=>({version:1,map,vision:{ambient:"bright",walls:[],doors:[{a:{x:.5,y:.4},b:{x:.5,y:.6},state:"closed"}],windows:[],lights:[]},doorIds:["private-door"],lightIds:[]});
function between(a,b){const i=source.indexOf(a),j=source.indexOf(b,i+a.length);assert.ok(i>=0&&j>i,a);return source.slice(i,j);}
function setup(){
 let current={configuration:C.validateEnvelope(config()),source:"override",warnings:[]},writes=0;
 const state={visionEnabled:{}};
 const api=new Function("crypto","state","resolvedMapConfig","validMap","mapGridText","checkedMapSave","writeMapConfiguration","mapConfigChanged","mapVision","mapConfigFile","fs","MapConfiguration","save",
 between("function hasVisionSetup(","function writeMapConfiguration(")+between("function mapConfigAction(","// ----- room setups carried")+"\nreturn {mapConfigStatus,mapConfigAction,mapConfigRevision};")(
 crypto,state,()=>current,u=>u===map,()=>"", (u,c)=>C.validateEnvelope(c,u),
 (u,c)=>{writes++;current={configuration:c,source:"override",warnings:[]};},()=>api.mapConfigStatus(map),()=>null,()=>"/room",
 {unlinkSync(){current={configuration:null,source:null,warnings:[]};}},C,()=>{});
 const save=(configuration,extra={})=>api.mapConfigAction({type:"save",url:map,configuration,...extra});
 return {api,save,current:()=>current,writes:()=>writes};
}
test("read and save revisions are stable canonical hashes, change with door state and are not stored",()=>{
 const h=setup(),first=h.api.mapConfigStatus(map);
 assert.match(first.revision,/^[a-f0-9]{64}$/);
 assert.equal(h.api.mapConfigStatus(map).revision,first.revision);
 const next=config();next.vision.doors[0].state="open";
 const result=h.save(next,{revision:first.revision});
 assert.notEqual(result.revision,first.revision);
 assert.equal(result.revision,h.api.mapConfigStatus(map).revision);
 assert.equal(Object.hasOwn(h.current().configuration,"revision"),false);
 assert.equal(h.save(next,{revision:result.revision}).revision,result.revision);
});
test("stale save refuses without writing; legacy saves still work; clear needs no revision",()=>{
 const h=setup(),first=h.api.mapConfigStatus(map).revision,next=config();next.vision.doors[0].state="open";
 h.save(next);
 assert.throws(()=>h.save(config(),{revision:first}),{code:"ROOM_REVISION_CONFLICT",message:"This room was changed elsewhere. Reopen the editor before saving."});
 assert.equal(h.writes(),1);assert.equal(h.current().configuration.vision.doors[0].state,"open");
 assert.throws(()=>h.save(config(),{revision:null}),/Invalid room revision/);
 assert.equal(h.writes(),1);
 h.save(config());assert.equal(h.writes(),2);
 const cleared=h.api.mapConfigAction({type:"clear",url:map});assert.match(cleared.revision,/^[a-f0-9]{64}$/);
 assert.equal(cleared.configuration,null);
 assert.notEqual(cleared.revision,first);
});
test("source, missing setup and warnings affect revision; imports do not require revision",()=>{
 const h=setup(),r=h.current(),hash=h.api.mapConfigRevision(r);
 assert.notEqual(hash,h.api.mapConfigRevision({...r,source:"campaign"}));
 assert.notEqual(hash,h.api.mapConfigRevision({...r,warnings:["bad"]}));
 assert.notEqual(hash,h.api.mapConfigRevision({source:null,configuration:null,warnings:[]}));
 const route=between('  if (p === "/api/map-setups/import"','  if (p === "/api/map-manage"');
 assert.doesNotMatch(route,/revision|ROOM_REVISION_CONFLICT/);
});
test("HTTP stale save returns 409 ROOM_REVISION_CONFLICT with no publication, legacy save succeeds, read includes revision",()=>{
 const h=setup(),route=between('  if (p === "/api/map-configuration"','  if (p === "/api/map-setups/export"'),events=[];
 const dispatch=new Function("p","req","res","mapDM","validMap","mapConfigStatus","mapBody","MapConfiguration","visionMaps","doorMarkerSnapshot","mapConfigAction","catCache","broadcastCatalog","broadcast","broadcastState","refreshDoorMarkers","fail",route);
 function request(method,body){
  const res={status:null,headers:null,data:null,writeHead(s,h){this.status=s;this.headers=h;},end(d){this.data=d;}};
  dispatch("/api/map-configuration",{method,url:"/api/map-configuration?map="+encodeURIComponent(map)},res,()=>true,()=>true,h.api.mapConfigStatus,
    (req,res,limit,cb)=>cb(JSON.stringify(body)),C,()=>new Map(),()=>new Map(),h.api.mapConfigAction,null,
    ()=>events.push("catalog"),()=>events.push("broadcast"),()=>events.push("state"),()=>events.push("markers"),
    (res,status,code,message)=>{res.writeHead(status,{"Content-Type":"application/json"});res.end(JSON.stringify({error:{code,message}}));});
  return res;
 }
 const read=request("GET");assert.equal(read.status,200);const revision=JSON.parse(read.data).revision;
 const next=config();next.vision.doors[0].state="open";
 assert.equal(request("POST",{type:"save",url:map,configuration:next}).status,200);
 events.length=0;
 const stale=request("POST",{type:"save",url:map,configuration:config(),revision});
 assert.equal(stale.status,409);assert.match(stale.headers["Content-Type"],/^application\/json/);
 assert.deepEqual(JSON.parse(stale.data),{error:{code:"ROOM_REVISION_CONFLICT",message:"This room was changed elsewhere. Reopen the editor before saving."}});assert.deepEqual(events,[]);
 assert.equal(h.current().configuration.vision.doors[0].state,"open");
});
