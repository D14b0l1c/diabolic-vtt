"use strict";
// Phase 16A and 16B in play, on a server of its own: a hall (1000 x 1000, 20 squares of 5 feet) with a 30 ft ledge and a ramp
// up to it. Saving checks heights; a player is told the ground under their own hero only; walking up the ramp, climbing the
// ledge's sheer side (its cost), dropping off it (a fall request the DM applies or dismisses) and flying (set by the DM or the
// token's own player only).
const test=require("node:test"),assert=require("node:assert/strict");
const fs=require("node:fs");
const {DM,HALL,envelope,fixture,until,sheet}=require("./darkness-kit");
const {fetchTimed:fetch}=require("./server-test-kit");
const p=(x,y)=>({x,y}),box=(x,y,w,h)=>[p(x,y),p(x+w,y),p(x+w,y+h),p(x,y+h)];
const flat={difficultTerrain:false,obscured:false,hazard:false};
// the ledge: x .5 to .7, y .3 to .8, 30 ft, named so a leak would show; the ramp: x .3 to .5, y .3 to .45, rising right 0 to 30
const LEDGE={points:box(.5,.3,.2,.5),...flat,label:"Secret balcony",elevation:30};
const RAMP={points:box(.3,.3,.2,.15),...flat,slope:{toward:"right",fromFt:0,toFt:30}};
const setup=()=>envelope(HALL,{},{terrain:[LEDGE,RAMP]});
const message=([status,body])=>{assert.equal(status,200,body);return JSON.parse(body).message;};
const own=(screen,name)=>screen.state().tokens.find(t=>t.name===name);
const falls=f=>f.watcher.messages.filter(m=>m.type==="chat"&&m.entry.fall).map(m=>m.entry);

test("saving a room checks every height and slope, and a room without heights saves as before",async t=>{
 const f=await fixture(t,{configuration:envelope(HALL,{},{terrain:[{points:box(.4,.4,.2,.2),...flat,hazard:true,label:"Pit"}]}),enabled:false});
 const save=async terrain=>{
  const r=await fetch(f.base+"/api/map-configuration",{method:"POST",headers:{...DM,"Content-Type":"application/json"},body:JSON.stringify({type:"save",url:HALL,configuration:envelope(HALL,{},{terrain})})});
  return [r.status,await r.text()];
 };
 for(const bad of [{...LEDGE,elevation:501},{...LEDGE,elevation:-600},{...LEDGE,elevation:12.5},{...LEDGE,elevation:"30"},{...LEDGE,slope:RAMP.slope},
   {...RAMP,slope:{toward:"north",fromFt:0,toFt:30}},{...RAMP,slope:{toward:"up",fromFt:0}},{points:box(.1,.1,.1,.1),...flat}]){
  const [status,text]=await save([bad]);
  assert.equal(status,400,JSON.stringify(bad)+" "+text);
 }
 // the room's setup is still the old one, with no height anywhere
 const kept=JSON.parse(fs.readFileSync(f.configFile(HALL),"utf8"));
 assert.deepEqual(kept.terrain,[{points:box(.4,.4,.2,.2),...flat,hazard:true,label:"Pit"}]);
 const [status]=await save([LEDGE,RAMP]);assert.equal(status,200);
 assert.deepEqual(JSON.parse(fs.readFileSync(f.configFile(HALL),"utf8")).terrain,[LEDGE,RAMP]);
});

test("an old game loads unchanged: no flying height, no ground on any token, and a stored height that cannot be read is dropped",async t=>{
 const f=await fixture(t,{configuration:envelope(HALL,{},{terrain:[{points:box(.4,.4,.2,.2),...flat,difficultTerrain:true}]}),enabled:false});
 const {one}=await f.players();
 for(const screen of [one,f.watcher])for(const tok of screen.state().tokens){assert.ok(!("ground" in tok),tok.name);assert.ok(!("fly" in tok),tok.name);}
 const saved=await f.saved();
 for(const tok of saved.tokens)assert.ok(!("fly" in tok)&&!("ground" in tok));
 // a save with a broken flying height: the token stands on the ground again
 saved.tokens[0].fly="high";saved.tokens[1].fly=40;
 fs.writeFileSync(f.file,JSON.stringify(saved));
 await f.stop();await f.start();f.watcher=await f.screen("dm","Test DM");
 const toks=f.watcher.state().tokens;
 assert.ok(!("fly" in toks.find(x=>x.id===saved.tokens[0].id)));
 assert.equal(toks.find(x=>x.id===saved.tokens[1].id).fly,40);
});

test("a player walks up the ramp, climbs the ledge at the climbing cost and drops off it; the DM applies or dismisses the fall",async t=>{
 const f=await fixture(t,{configuration:setup(),enabled:false});
 const {one,two,table}=await f.players();
 const id=f.token("Hero A").id;
 const move=(x,y,who="Player One")=>f.action({type:"move",id,x,y},who,"player");
 // up the ramp: walking, no climb
 assert.deepEqual(await move(.225,.375),[204,""]); // level ground: nothing to say
 let said=message(await move(.4,.375));
 assert.match(said,/^You moved \d+ feet; the ground here is 15 ft\.$/);assert.doesNotMatch(said,/climb/);
 said=message(await move(.6,.375));
 assert.match(said,/^You moved \d+ feet; the ground here is 30 ft\.$/);
 await f.sync(one,two,table,f.watcher);
 assert.equal(own(one,"Hero A").ground,30);          // the player sees the ground under their own hero
 assert.ok(!("ground" in own(two,"Hero A")));         // another player does not
 assert.ok(!("ground" in own(table,"Hero A")));       // nor does the table view
 assert.equal(own(f.watcher,"Hero A").ground,30);     // the DM sees every token's
 // off the ledge's far side: a drop of 30 ft and a fall request for the DM alone
 said=message(await move(.6,.9));
 assert.match(said,/dropped 30 ft \(the DM decides the fall\), the ground here is 0 ft\.$/);
 await f.sync(one,two,table,f.watcher);
 assert.equal(falls(f).length,1);
 const first=falls(f)[0];assert.equal(first.fall.dice,3);assert.equal(first.fall.feet,30);assert.equal(first.fall.tokenId,id);
 assert.match(first.text,/^Hero A dropped 30 ft: a fall of 3d6 bludgeoning/);
 for(const screen of [one,two,table])assert.doesNotMatch(screen.raw,/"fall":|Secret balcony|"elevation"|"slope"/);
 // climbing the sheer side back up: 20 feet across plus twice the 30 ft climbed
 said=message(await move(.6,.7));
 assert.match(said,/^You moved 20 feet \(80 feet of movement, climbing 30 ft\); climbed 30 ft, the ground here is 30 ft\.$/);
 // a player cannot answer a fall; the DM dismisses it, then it is gone
 assert.equal((await f.action({type:"fallResolve",fallId:first.fall.id,apply:true},"Player One","player"))[0],403);
 const before=f.watcher.state().sheets.find(s=>s.id==="hero-00a").hp;
 assert.match(message(await f.action({type:"fallResolve",fallId:first.fall.id,apply:false})),/dismissed/);
 assert.equal((await f.action({type:"fallResolve",fallId:first.fall.id,apply:true}))[0],400);
 await f.sync(f.watcher);
 assert.equal(f.watcher.state().sheets.find(s=>s.id==="hero-00a").hp,before);
 assert.ok(!(f.token("Hero A").conds||[]).includes("prone"));
 // a second drop; this time the DM applies it: rolled here, off the sheet, prone
 await move(.6,.9);await f.sync(f.watcher);
 const second=falls(f)[1];
 assert.match(message(await f.action({type:"fallResolve",fallId:second.fall.id,apply:true})),/^Hero A takes \d+ falling damage and lands prone\.$/);
 await f.sync(one,f.watcher);
 const entry=f.watcher.messages.filter(m=>m.type==="chat"&&/from the 30 ft fall \(3d6: /.test(m.entry.text)).at(-1).entry;
 const rolled=Number(/takes (\d+) bludgeoning/.exec(entry.text)[1]);
 assert.ok(rolled>=3&&rolled<=18);
 assert.equal(f.watcher.state().sheets.find(s=>s.id==="hero-00a").hp,before-rolled);
 assert.ok(f.token("Hero A").conds.includes("prone"));
 assert.ok(one.said(`Hero A: you take ${rolled} damage (${before-rolled} HP left).`)); // the player is told the damage
 assert.equal((await f.action({type:"fallResolve",fallId:second.fall.id,apply:false}))[0],400);
 // a drop under 10 ft is only a note: no request
 await f.config({type:"save",url:HALL,configuration:envelope(HALL,{},{terrain:[{...LEDGE,elevation:5}]})});
 await move(.6,.7);
 said=message(await move(.6,.9));
 assert.match(said,/dropped 5 ft, the ground here is 0 ft\.$/);
 await f.sync(f.watcher);assert.equal(falls(f).length,2);
});

test("a fall on a creature without a sheet takes its token's hit points; the DM's drag is measured once, from where it began",async t=>{
 const f=await fixture(t,{configuration:setup(),enabled:false});
 await f.dm({type:"add",map:HALL,name:"Gargoyle",kind:"monster",x:.6,y:.5,hpMax:30});
 await f.sync(f.watcher);
 const id=f.token("Gargoyle").id;
 // dragged off the ledge and back on in one drag: the steps on the way count for nothing; only start to finish
 for(const [x,y] of [[.6,.6],[.6,.85],[.6,.9],[.6,.7]])assert.equal((await f.action({type:"move",id,x,y,drag:true}))[0],204);
 assert.equal((await f.action({type:"move",id,x:.6,y:.65,dragged:true}))[0],204); // ledge to ledge: nothing to say
 await f.sync(f.watcher);assert.equal(falls(f).length,0);
 // dragged off: one fall request, and the DM is told the climb's cost or the drop
 await f.action({type:"move",id,x:.6,y:.85,drag:true});
 const said=message(await f.action({type:"move",id,x:.6,y:.9,dragged:true}));
 assert.equal(said,"Gargoyle: dropped 30 ft (the DM decides the fall), the ground here is 0 ft.");
 assert.equal(message(await f.action({type:"move",id,x:.6,y:.7})),"Gargoyle: climbed 30 ft (60 extra feet of movement), the ground here is 30 ft.");
 await f.sync(f.watcher);
 const [fall]=falls(f);
 assert.match(message(await f.action({type:"fallResolve",fallId:fall.fall.id,apply:true})),/^Gargoyle takes \d+ falling damage/);
 await f.sync(f.watcher);
 const g=f.token("Gargoyle"),line=f.watcher.messages.filter(m=>m.type==="chat"&&/^Gargoyle takes/.test(m.entry.text)).at(-1).entry.text;
 assert.equal(g.hp,30-Number(/takes (\d+) bludgeoning/.exec(line)[1]));
 assert.ok(g.conds.includes("prone"));
});

test("flying height: the DM for any token, a player for their own only; a flyer never climbs or falls and lands on ground as high",async t=>{
 const f=await fixture(t,{configuration:setup(),enabled:false});
 const {one,two}=await f.players();
 const a=f.token("Hero A").id,b=f.token("Hero B").id;
 // Phase 16E: a player lifts only a hero with a flying speed; Hero A is given one (winged boots in its build)
 await f.dm({type:"sheet",owner:"Player One",sheet:sheet("hero-00a","Hero A",{build:{version:1,ruleset:"5e-2014",race:{id:"human",choices:{language:["Elvish"]}},backgroundId:"acolyte",
  background:{languages:["Dwarvish","Giant"]},baseAbilities:{str:15,dex:13,con:14,int:10,wis:12,cha:8},advancement:[{classId:"fighter"}],
  choices:{skills:{fighter:["Athletics","Perception"]},options:{fighter:{"fighting-style":["defense"]}}},equipment:["chain-mail","shield","longsword",{name:"Winged Boots",speeds:{fly:30}}]}})});
 const fly=(id,feet,who,role="player")=>f.action({type:"tokenFly",id,feet},who,role);
 assert.equal((await fly(a,40,"Player Two"))[0],403);            // another player is refused
 assert.match((await fly(a,40,"Player Two"))[1],/NOT_YOUR_TOKEN/);
 assert.equal(message(await fly(a,40,"Player One")),"Hero A flies at 40 ft.");
 assert.equal(message(await f.action({type:"tokenFly",id:b,feet:20})),"Hero B flies at 20 ft."); // the DM
 for(const bad of [1001,-501,2.5,"high",true])assert.equal((await fly(a,bad,"Player One"))[0],400,String(bad));
 await f.sync(one,two,f.watcher);
 assert.equal(own(two,"Hero A").fly,40);assert.equal(own(one,"Hero B").fly,20); // anyone who sees a flyer sees its height
 // Hero A flies over the ledge and off it: no climb, no fall
 const move=(x,y)=>f.action({type:"move",id:a,x,y},"Player One","player");
 assert.deepEqual(await move(.6,.5),[204,""]);
 assert.deepEqual(await move(.6,.9),[204,""]);
 await f.sync(f.watcher);assert.equal(falls(f).length,0);
 // flying lower than the ledge: told the flight runs into higher ground, and landing on it ends the flight
 assert.equal(message(await fly(a,20,"Player One")),"Hero A flies at 20 ft.");
 assert.deepEqual(await move(.4,.9),[204,""]);
 assert.deepEqual(await move(.3,.6),[204,""]);
 assert.match(message(await move(.8,.6)),/flight runs into ground higher than 20 ft/); // across the ledge, still flying
 await f.sync(f.watcher);assert.equal(f.token("Hero A").fly,20);
 assert.match(message(await move(.6,.5)),/landed on ground 30 ft high/);
 await f.sync(one,f.watcher);
 assert.ok(!("fly" in f.token("Hero A")));assert.equal(own(one,"Hero A").ground,30);
 // a height at or below the ground lands it; Land (null) too
 assert.equal(message(await fly(a,25,"Player One")),"Hero A lands on the ground (30 ft).");
 assert.equal(message(await f.action({type:"tokenFly",id:b,feet:null})),"Hero B is on the ground (0 ft).");
 await f.sync(f.watcher);assert.ok(!("fly" in f.token("Hero B")));
 // the flying height is kept with the game
 await fly(a,60,"Player One");
 const saved=await f.saved();assert.equal(saved.tokens.find(x=>x.id===a).fly,60);
 for(const tok of saved.tokens)assert.ok(!("ground" in tok));
});
