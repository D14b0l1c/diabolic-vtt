"use strict";
const test=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs");
const {DM,HALL,OTHER,seg,envelope,fixture,until}=require("./darkness-kit");
const V=require("../engine/vision"),Runtime=require("../engine/vision-runtime"),C=require("../engine/map-configuration"),Check=require("../engine/vision-check"),View=require("../client/vision-check-view"),Bundle=require("../engine/map-setup-bundle");
const p=(x,y)=>({x,y}),grid={width:1000,height:1000,squaresAcross:20};
const fog={points:[p(.4,.3),p(.6,.3),p(.6,.7),p(.4,.7)],obscured:true,hazard:false,difficultTerrain:false};
const sentence="This room has 1 too many pieces for sight; use fewer or simpler obscured areas or walls.";
// Movement-only walls count against the total piece cap but not the ray
// budget. Leave enough sight budget for the fog and one door at 500 pieces.
function setup(map=HALL,over=0){
 const walls=Array.from({length:494+over},(_,i)=>({...seg((i+1)/500,.02,(i+1)/500,.04),blocksSight:false}));
 return envelope(map,{walls,doors:[{...seg(.7,.4,.7,.6),state:"open"}],windows:[seg(.8,.4,.8,.6)]},{doorIds:["one-door"],terrain:[fog]});
}
const check=c=>Check.check({config:c.vision,terrain:c.terrain,grid});
const save=(f,c,extra={})=>fetch(f.base+"/api/map-configuration",{method:"POST",headers:DM,body:JSON.stringify({type:"save",url:c.map,configuration:c,...extra})});
const read=async(f,map=HALL)=>{const r=await fetch(f.base+"/api/map-configuration?map="+encodeURIComponent(map),{headers:DM});assert.equal(r.status,200);return r.json();};
const toggle=(f,enabled)=>fetch(f.base+"/api/map-configuration",{method:"POST",headers:DM,body:JSON.stringify({type:"toggle",url:HALL,enabled})});
const total=v=>v.walls.length+v.doors.length+v.windows.length;
test("play, save validation and room check agree at 500 pieces and refuse 501",()=>{
 const good=setup(),bad=setup(HALL,1);
 const effective=C.validatePlay(C.validateEnvelope(good));
 assert.equal(total(effective),V.LIMITS.segments);
 assert.deepEqual(Runtime.obscuredConfig(good.vision,good.terrain).config,effective);
 assert.doesNotThrow(()=>Runtime.prepare(good.vision,grid,good.terrain));
 const measured=V.complexity(effective),r=check(good);
 assert.equal(r.budget.totalPieces,500);assert.equal(r.budget.obscuredEdges,4);
 assert.equal(r.budget.segments,measured.segments);assert.equal(r.budget.remainingLights,measured.maxLights-measured.lights);
 const refused=check(bad);assert.equal(refused.ok,false);assert.equal(refused.budget.totalPieces,501);assert.equal(refused.budget.remainingLights,0);
 assert.ok(View.rows(refused).some(row=>row.level==="problem"&&row.code==="budget"&&row.text===sentence));
 assert.throws(()=>C.validatePlay(C.validateEnvelope(bad)),{message:sentence});
 assert.throws(()=>Runtime.prepare(bad.vision,grid,bad.terrain),{message:sentence});
});
test("live save accepts the exact cap and rejects one over without replacing the file",async t=>{
 const f=await fixture(t,{configuration:null});
 const good=setup(),bad=setup(HALL,1);
 const r=await save(f,good);assert.equal(r.status,200,await r.clone().text());
 const raw=fs.readFileSync(f.configFile(HALL),"utf8");
 const denied=await save(f,bad);assert.equal(denied.status,400);assert.deepEqual(await denied.json(),{error:{code:"BAD_REQUEST",message:sentence}});
 assert.equal(fs.readFileSync(f.configFile(HALL),"utf8"),raw);
});
test("bundle check and apply name the rejected room and load the other",async t=>{
 const f=await fixture(t,{configuration:null});
 const body=Bundle.pack([HALL,OTHER].map(map=>({map,configuration:setup(map,map===HALL?1:0)})));
 for(const step of ["check","apply"]){
  const r=await fetch(f.base+"/api/map-setups/import?step="+step,{method:"POST",headers:DM,body});
  assert.equal(r.status,200,await r.clone().text());const answer=await r.json();
  assert.deepEqual(answer.rooms.map(x=>x.map),[OTHER]);
  assert.equal(answer.problems.length,1);assert.match(answer.problems[0],/00 Start/);assert.ok(answer.problems[0].endsWith(sentence));
  assert.equal(answer.loaded,step==="apply");
  assert.equal(fs.existsSync(f.configFile(HALL)),false);
  assert.equal(fs.existsSync(f.configFile(OTHER)),step==="apply");
 }
});
test("stored invalid room stays editable, reports its problem, fails closed and can be repaired",async t=>{
 const f=await fixture(t,{configuration:setup()});
 await f.config({type:"save",url:OTHER,configuration:envelope(OTHER,{ambient:"dark"})});
 const bad=setup(HALL,1),raw=JSON.stringify(bad);
 fs.writeFileSync(f.configFile(HALL),raw);
 const initial=await read(f);
 assert.deepEqual(initial.configuration,C.validateEnvelope(bad));assert.equal(initial.runtimeActive,false);
 assert.ok(initial.warnings.some(x=>x.endsWith(sentence)));
 const report=await (await fetch(f.base+"/api/map-setups/status",{headers:DM})).json();
 const room=report.maps.find(m=>m.map===HALL),step=room.steps.find(s=>s.key==="vision");
 assert.equal(step.done,false);assert.ok(step.note.endsWith(sentence));assert.ok(room.findings.some(x=>x.message.endsWith(sentence)));
 assert.ok(report.maps.find(m=>m.map===OTHER).steps.find(s=>s.key==="ambient").done);
 const one=await f.screen("player","Player One","hero-00a");
 assert.deepEqual(one.state().tokens.map(t=>t.name),["Hero A"]);assert.equal(one.state().playerDoors,undefined);
 assert.doesNotMatch(one.raw,/too many pieces|obscured areas/);
 const denied=await toggle(f,true);assert.equal(denied.status,400);assert.deepEqual(await denied.json(),{error:{code:"BAD_REQUEST",message:sentence}});
 assert.equal(fs.readFileSync(f.configFile(HALL),"utf8"),raw);
 const off=await toggle(f,false);assert.equal(off.status,200);
 const revision=(await read(f)).revision;
 const repaired=await save(f,setup(),{revision});assert.equal(repaired.status,200,await repaired.clone().text());
 assert.deepEqual((await read(f)).warnings,[]);
 const on=await toggle(f,true);assert.equal(on.status,200);assert.equal((await read(f)).runtimeActive,true);
});
