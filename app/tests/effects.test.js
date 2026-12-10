"use strict";
const test=require("node:test");
const assert=require("node:assert/strict");
const {createLedger,applyEffect,advanceRound,processEvent,removeEffect,spendUse,summarizeEffects,normalizeDefinition}=require("../engine/effects");
const def=(extra={})=>({id:"bonus",operations:[{kind:"add",stat:"ability.str",value:1}],...extra});
const apply=(l,d,i,target="hero",source="item",round=0)=>applyEffect(l,d,{instanceId:i,targetId:target,sourceId:source,round});
test("cumulative modifiers isolate targets and preserve inputs",()=>{
 const empty=createLedger();let l=apply(empty,def(),"one").ledger;
 l=apply(l,def(),"two").ledger;l=apply(l,def(),"three","other").ledger;
 assert.equal(summarizeEffects(l,"hero").additions["ability.str"],2);
 assert.equal(summarizeEffects(l,"other").additions["ability.str"],1);
 assert.equal(empty.effects.length,0);
});
test("instance replay cannot restore removed effects",()=>{
 let l=apply(createLedger(),def(),"one").ledger;l=removeEffect(l,"one");
 assert.equal(apply(l,def(),"one").status,"duplicate");assert.equal(l.effects.length,0);
});
test("unique and replacement groups are target-specific",()=>{
 let l=apply(createLedger(),def({stack:"unique",group:"g"}),"one").ledger;
 const blocked=apply(l,def({stack:"unique",group:"g"}),"two");assert.equal(blocked.status,"blocked");
 l=apply(blocked.ledger,def({stack:"replace",group:"g"}),"three").ledger;
 assert.deepEqual(l.effects.map(e=>e.instanceId),["three"]);
 assert.equal(apply(l,def({stack:"unique",group:"g"}),"four","other").status,"applied");
});
test("round duration expires at exclusive end",()=>{
 const l=apply(createLedger(),def({duration:{kind:"rounds",rounds:2}}),"one","hero","item",5).ledger;
 assert.equal(advanceRound(l,6).effects.length,1);assert.equal(advanceRound(l,7).effects.length,0);
});
test("event removal respects target and source",()=>{
 let l=apply(createLedger(),def({removeOn:["unequip"]}),"one","hero","sword").ledger;
 l=apply(l,def({duration:{kind:"event",event:"death"}}),"two","hero","candy").ledger;
 l=processEvent(l,{event:"unequip",targetId:"hero",sourceId:"sword"});
 assert.deepEqual(l.effects.map(e=>e.instanceId),["two"]);
 assert.equal(processEvent(l,{event:"death",targetId:"hero"}).effects.length,0);
});
test("limited resources do not apply passive bonuses",()=>{
 let l=apply(createLedger(),def({resource:{max:1,recovery:"short-rest"}}),"one").ledger;
 assert.deepEqual(summarizeEffects(l,"hero").additions,{});
 l=spendUse(l,"one");assert.equal(summarizeEffects(l,"hero").limited[0].remaining,0);
 assert.throws(()=>spendUse(l,"one"));
 l=processEvent(l,{event:"long-rest",targetId:"hero"});assert.equal(l.effects[0].remaining,1);
});
test("advantage and disadvantage cancel; defenses and grants deduplicate",()=>{
 const ops=[{kind:"roll-mode",roll:"attack",mode:"advantage"},{kind:"roll-mode",roll:"attack",mode:"disadvantage"},{kind:"defense",damage:"fire",mode:"resistance"},{kind:"grant",category:"spell",id:"fear"}];
 let l=apply(createLedger(),def({operations:ops}),"one").ledger;l=apply(l,def({operations:ops}),"two").ledger;
 const s=summarizeEffects(l,"hero");assert.equal(s.rollModes.attack,"normal");assert.deepEqual(s.defenses.fire,["resistance"]);assert.equal(s.grants.length,1);
});
test("fixed values and incompatible bounds fail explicitly",()=>{
 const d=def({operations:[{kind:"set",stat:"ability.str",value:19},{kind:"set",stat:"ability.str",value:21}]});
 assert.throws(()=>summarizeEffects(apply(createLedger(),d,"one").ledger,"hero"));
 const bounds=def({operations:[{kind:"minimum",stat:"ac",value:20},{kind:"maximum",stat:"ac",value:10}]});
 assert.throws(()=>summarizeEffects(apply(createLedger(),bounds,"one").ledger,"hero"));
});
test("reject unsupported operations and malformed definitions",()=>{
 for(const d of [def({operations:[]}),def({operations:[{kind:"script",code:"anything"}]}),def({operations:[{kind:"add",stat:"__proto__",value:1}]}),def({duration:{kind:"rounds",rounds:0}})])assert.throws(()=>normalizeDefinition(d));
});
test("ledger JSON round trip retains resource and replay state",()=>{
 const l=apply(createLedger(),def({resource:{max:2,recovery:"long-rest"}}),"one").ledger;
 const copy=JSON.parse(JSON.stringify(spendUse(l,"one")));
 assert.equal(copy.effects[0].remaining,1);assert.equal(apply(copy,def(),"one").status,"duplicate");
});
test("saves, ability checks, spell attack, spell DC, hit point maximum and initiative are stats",()=>{
 const stats=["saves","abilityChecks","spellAttack","spellDc","hpMax","initiative"];
 const d=def({operations:stats.map(stat=>({kind:"add",stat,value:1}))});
 const s=summarizeEffects(apply(apply(createLedger(),d,"one").ledger,d,"two").ledger,"hero");
 for(const stat of stats)assert.equal(s.additions[stat],2);
 assert.equal(summarizeEffects(apply(createLedger(),def({operations:[{kind:"minimum",stat:"saves",value:3}]}),"one").ledger,"hero").minimums.saves,3);
 assert.throws(()=>normalizeDefinition(def({operations:[{kind:"add",stat:"save",value:1}]})));
});
// ---------- live play: names, notes, clocks per room, roll changes, saved ledgers (server.js active effects) ----------
const E=require("../engine/effects");
test("a definition may carry a display name; it is plain text of 1 to 60 characters",()=>{
 assert.equal(normalizeDefinition(def({name:"  Bless <i>  "})).name,"Bless i");
 assert.equal("name" in normalizeDefinition(def()),false,"no name: none is made up");
 for(const name of ["","   ",7,"x".repeat(61)])assert.throws(()=>normalizeDefinition(def({name})));
});
test("an instance keeps its clock, the round it was put on and a checked note; replace says what it took off",()=>{
 let r=applyEffect(createLedger(),def({stack:"replace",group:"g"}),{instanceId:"one",targetId:"hero",sourceId:"dm",round:4,clock:"room-a",note:{source:"Cleric",target:"Hero",secret:false}});
 assert.deepEqual([r.ledger.effects[0].clock,r.ledger.effects[0].appliedAt,r.ledger.effects[0].note,r.replaced],["room-a",4,{source:"Cleric",target:"Hero"},[]]);
 r=applyEffect(r.ledger,def({stack:"replace",group:"g"}),{instanceId:"two",targetId:"hero",sourceId:"dm",note:{secret:true}});
 assert.deepEqual([r.replaced.map(e=>e.instanceId),r.ledger.effects.map(e=>e.instanceId),r.ledger.effects[0].note],[["one"],["two"],{secret:true}]);
 for(const note of [{secret:"yes"},{source:""},[]])assert.throws(()=>applyEffect(createLedger(),def(),{instanceId:"x",targetId:"hero",sourceId:"dm",note}));
 assert.throws(()=>applyEffect(createLedger(),def(),{instanceId:"x",targetId:"hero",sourceId:"dm",clock:"/a room"}));
});
test("rounds count per clock: a room's round expires only the instances counting on it; rebase keeps the rounds left",()=>{
 const rounds=n=>def({duration:{kind:"rounds",rounds:n}});
 let l=applyEffect(createLedger(),rounds(2),{instanceId:"a",targetId:"hero",sourceId:"dm",round:0,clock:"room-a"}).ledger;
 l=applyEffect(l,rounds(2),{instanceId:"b",targetId:"other",sourceId:"dm",round:5,clock:"room-b"}).ledger;
 l=advanceRound(l,2,"room-a");
 assert.deepEqual(l.effects.map(e=>e.instanceId),["b"],"room b's round 5 + 2 is not room a's round 2");
 // the creature on b goes to room a (now at round 2) with its room at round 6: one round left
 l=E.rebase(l,"b",{clock:"room-a",round:2,fromRound:6});
 assert.deepEqual([l.effects[0].clock,l.effects[0].expiresAt],["room-a",3]);
 assert.equal(advanceRound(l,3,"room-b").effects.length,1);
 assert.equal(advanceRound(l,3,"room-a").effects.length,0);
 // without a clock, every instance counts on the one round (as before clocks existed)
 assert.equal(advanceRound(l,3).effects.length,0);
});
test("rollEffects: advantage, disadvantage and additions for one roll, by name; initiative counts check effects, a death save save effects",()=>{
 let l=createLedger();
 const on=(id,name,operations,extra={})=>{l=applyEffect(l,{id,name,operations,...extra},{instanceId:id,targetId:"hero",sourceId:"dm"}).ledger;};
 on("bless","Bless",[{kind:"add",stat:"attack",value:1},{kind:"add",stat:"saves",value:1}]);
 on("guidance","Guidance",[{kind:"add",stat:"abilityChecks",value:2},{kind:"roll-mode",roll:"check",mode:"advantage"}]);
 on("alert",null,[{kind:"add",stat:"initiative",value:5}]);
 on("bane","Bane",[{kind:"roll-mode",roll:"save",mode:"disadvantage"}]);
 on("charges","Charges",[{kind:"add",stat:"attack",value:9}],{resource:{max:1,recovery:"long-rest"}});
 assert.deepEqual(E.rollEffects(l,"hero","attack"),{advantage:[],disadvantage:[],bonus:1,parts:[{name:"Bless",value:1}]},"limited uses are not passive");
 assert.deepEqual(E.rollEffects(l,"hero","initiative"),{advantage:["Guidance"],disadvantage:[],bonus:7,parts:[{name:"Guidance",value:2},{name:"alert",value:5}]});
 assert.deepEqual(E.rollEffects(l,"hero","death-save"),{advantage:[],disadvantage:["Bane"],bonus:1,parts:[{name:"Bless",value:1}]});
 assert.deepEqual(E.rollEffects(l,"other","save"),{advantage:[],disadvantage:[],bonus:0,parts:[]});
 assert.throws(()=>E.rollEffects(l,"hero","damage"));
});
test("applyStat: add, then set, then minimum and maximum",()=>{
 const s=summarizeEffects(apply(createLedger(),def({operations:[{kind:"add",stat:"ac",value:2},{kind:"minimum",stat:"ac",value:18}]}),"one").ledger,"hero");
 assert.equal(E.applyStat(s,"ac",14),18);assert.equal(E.applyStat(s,"ac",17),19);assert.equal(E.applyStat(s,"speed",30),30);
 const set=summarizeEffects(apply(createLedger(),def({operations:[{kind:"set",stat:"speed",value:0},{kind:"add",stat:"speed",value:10}]}),"one").ledger,"hero");
 assert.equal(E.applyStat(set,"speed",30),0,"a fixed value replaces the sum");
});
test("restoreLedger: a saved ledger is checked instance by instance; what fails is left out and named",()=>{
 let l=applyEffect(createLedger(),def({duration:{kind:"rounds",rounds:3}}),{instanceId:"good",targetId:"hero",sourceId:"dm",round:2,clock:"room-a",note:{target:"Hero"}}).ledger;
 l=removeEffect(apply(l,def(),"gone").ledger,"gone");
 const saved=JSON.parse(JSON.stringify(l));
 saved.effects.push({instanceId:"bad-op",targetId:"hero",sourceId:"dm",definition:{id:"x",operations:[{kind:"script"}]},expiresAt:null,remaining:null},
  {instanceId:"bad-expiry",targetId:"hero",sourceId:"dm",definition:def(),expiresAt:4,remaining:null},
  {...saved.effects[0]},{instanceId:"bad-note",targetId:"hero",sourceId:"dm",definition:def(),expiresAt:null,remaining:null,note:{secret:1}},"junk");
 const {ledger,dropped}=E.restoreLedger(saved);
 assert.deepEqual(ledger.effects,l.effects);
 assert.deepEqual(ledger.seen,["good","gone"],"replay ids stay recorded");
 assert.equal(dropped.length,5);
 assert.deepEqual(E.restoreLedger(undefined),{ledger:createLedger(),dropped:[]});
 assert.equal(E.restoreLedger([]).dropped.length,1);
 assert.equal(apply(ledger,def(),"gone").status,"duplicate");
});
test("turn-timed instances end at the start or the end of the named creature's next turn",()=>{
 const E=require("../engine/effects");
 const turn=(at,of)=>({id:"t-"+at+"-"+of,operations:[{kind:"add",stat:"ac",value:1}],duration:{kind:"turn",at,of}});
 let l=createLedger();
 l=applyEffect(l,turn("start","source"),{instanceId:"a",targetId:"hero",sourceId:"mage"}).ledger;
 l=applyEffect(l,turn("end","target"),{instanceId:"b",targetId:"hero",sourceId:"mage"}).ledger;
 assert.deepEqual(l.effects.map(e=>e.turnOf),["mage","hero"]);
 assert.throws(()=>normalizeDefinition(turn("middle","source")),/Unsupported value/);
 assert.throws(()=>normalizeDefinition(turn("start","caster")),/Unsupported value/);
 // the end of the hero's turn in progress does not end "b": its next turn has not started yet
 let r=E.processTurn(l,{creature:"hero",at:"end"});assert.deepEqual(r.expired,[]);l=r.ledger;
 r=E.processTurn(l,{creature:"mage",at:"start"});assert.deepEqual(r.expired.map(e=>e.instanceId),["a"]);l=r.ledger;
 r=E.processTurn(l,{creature:"hero",at:"start"});assert.deepEqual(r.expired,[]);assert.equal(r.ledger.effects[0].armed,true);l=r.ledger;
 r=E.processTurn(l,{creature:"hero",at:"end"});assert.deepEqual(r.expired.map(e=>e.instanceId),["b"]);assert.deepEqual(r.ledger.effects,[]);
 // saved and read back: the turn and the arming come back; a turn that does not match its duration is left out
 const saved=JSON.parse(JSON.stringify(E.processTurn(applyEffect(createLedger(),turn("end","target"),{instanceId:"c",targetId:"hero",sourceId:"dm"}).ledger,{creature:"hero",at:"start"}).ledger));
 assert.deepEqual(E.restoreLedger(saved).ledger.effects.map(e=>[e.turnOf,e.armed]),[["hero",true]]);
 saved.effects[0].turnOf="someone-else";
 assert.equal(E.restoreLedger(saved).dropped.length,1);
});
test("linked instances are taken off together, on every target, and the link is kept when saved",()=>{
 const E=require("../engine/effects");
 let l=createLedger();
 for(const [i,t] of [["b1","hero"],["b2","friend"]])l=applyEffect(l,def({id:"bless"}),{instanceId:i,targetId:t,sourceId:"cleric",link:"conc-1"}).ledger;
 l=applyEffect(l,def({id:"other"}),{instanceId:"o",targetId:"hero",sourceId:"cleric"}).ledger;
 assert.deepEqual(E.restoreLedger(JSON.parse(JSON.stringify(l))).ledger.effects.map(e=>e.link??null),["conc-1","conc-1",null]);
 const r=E.removeLinked(l,"conc-1");
 assert.deepEqual([r.removed.map(e=>e.instanceId),r.ledger.effects.map(e=>e.instanceId)],[["b1","b2"],["o"]]);
 assert.throws(()=>applyEffect(l,def(),{instanceId:"x",targetId:"hero",sourceId:"cleric",link:"<bad>"}),/Invalid identifier/);
});
// ---------- limited uses: bonus dice and uses spent once (useEffect) ----------
const inspiration=(extra={})=>({id:"inspiration",name:"Inspiration",resource:{max:1,recovery:"never"},operations:[{kind:"bonus-die",die:"d6",rolls:["save","attack","check","save"]}],...extra});
test("a bonus die is validated, needs limited uses and is never a passive modifier",()=>{
 const E=require("../engine/effects");
 assert.deepEqual(normalizeDefinition(inspiration()).operations,[{kind:"bonus-die",die:"d6",rolls:["attack","check","save"]}],"the rolls once each, in order");
 assert.equal(normalizeDefinition(inspiration()).resource.max,1);
 for(const bad of [{die:"d20",rolls:["save"]},{die:"d6",rolls:[]},{die:"d6",rolls:["damage"]},{die:"d6",rolls:"save"},{die:"2d6",rolls:["save"]}])
  assert.throws(()=>normalizeDefinition(inspiration({operations:[{kind:"bonus-die",...bad}]})),JSON.stringify(bad));
 assert.throws(()=>normalizeDefinition(inspiration({resource:undefined})),/needs limited uses/);
 assert.throws(()=>normalizeDefinition(inspiration({operations:[{kind:"bonus-die",die:"d6",rolls:["save"]},{kind:"bonus-die",die:"d4",rolls:["check"]}]})),/one bonus die at most/);
 assert.throws(()=>normalizeDefinition(inspiration({resource:{max:0,recovery:"never"}})));
 assert.throws(()=>normalizeDefinition(inspiration({resource:{max:2,recovery:"dawn"}})));
 const l=apply(createLedger(),inspiration(),"one").ledger;
 assert.deepEqual(E.rollEffects(l,"hero","save"),{advantage:[],disadvantage:[],bonus:0,parts:[]},"nothing added to every roll");
 assert.equal(summarizeEffects(l,"hero").limited[0].remaining,1);
});
test("a use is spent once per useId; none left, ended, unlimited and wrong-roll uses are refused; a repeat changes nothing",()=>{
 const E=require("../engine/effects");
 let l=apply(createLedger(),inspiration({resource:{max:2,recovery:"long-rest"}}),"one").ledger;
 l=apply(l,def(),"plain").ledger;
 const r=E.useEffect(l,"one",{useId:"u1",roll:"save"});
 assert.deepEqual([r.status,r.effect.remaining,r.ledger.spent],["spent",1,[{useId:"u1",instanceId:"one",by:"dm"}]]);
 const again=E.useEffect(r.ledger,"one",{useId:"u1",roll:"save"});
 assert.equal(again.status,"duplicate");assert.equal(again.ledger,r.ledger,"the same ledger: nothing spent");
 // the same useId for another effect or from someone else is refused, not taken for a repeat
 assert.throws(()=>E.useEffect(r.ledger,"plain",{useId:"u1"}),/already used for another request/);
 assert.throws(()=>E.useEffect(r.ledger,"one",{useId:"u1",by:"Player One"}),/already used for another request/);
 assert.equal(E.bonusDie(r.effect,"initiative"),"d6","initiative is a check");assert.equal(E.bonusDie(r.effect,"death-save"),"d6","a death save is a save");
 assert.throws(()=>E.useEffect(r.ledger,"one",{useId:"u2",roll:"damage"}),/no bonus die/);
 assert.throws(()=>E.useEffect(r.ledger,"plain",{useId:"u2"}),/no limited uses/);
 assert.throws(()=>E.useEffect(r.ledger,"gone",{useId:"u2"}),/ended/);
 assert.throws(()=>E.useEffect(r.ledger,"one",{useId:"bad id"}),/Invalid identifier/);
 l=E.useEffect(r.ledger,"one",{useId:"u2"}).ledger;
 assert.throws(()=>E.useEffect(l,"one",{useId:"u3"}),/No uses left/);
 assert.deepEqual(E.bonusDice(l,"hero","save"),[],"no die offered with none left");
 // a later application keeps the uses spent; a rest gives them back; the ledger keeps the newest 2000 ids
 l=apply(l,def(),"later").ledger;assert.deepEqual(l.spent.map(s=>s.useId),["u1","u2"]);
 l=processEvent(l,{event:"long-rest",targetId:"hero"});assert.equal(l.effects.find(e=>e.instanceId==="one").remaining,2);
 assert.deepEqual(E.bonusDice(l,"hero","attack"),[{instanceId:"one",die:"d6",remaining:2}]);
 for(let i=0;i<2005;i++)l=E.useEffect(processEvent(l,{event:"long-rest",targetId:"hero"}),"one",{useId:"n"+i}).ledger;
 assert.equal(l.spent.length,2000);assert.equal(l.spent[0].useId,"n5");
});
test("short-rest uses come back on a short or long rest, encounter-end ones at the end of a fight, never ones not at all",()=>{
 const E=require("../engine/effects");
 const back=(recovery,event)=>{let l=apply(createLedger(),inspiration({resource:{max:3,recovery}}),"one").ledger;l=E.useEffect(l,"one",{useId:"u"}).ledger;return processEvent(l,{event,targetId:"hero"}).effects[0].remaining;};
 assert.deepEqual([back("short-rest","short-rest"),back("short-rest","long-rest"),back("long-rest","short-rest"),back("encounter-end","encounter-end"),back("never","long-rest")],[3,3,2,3,2]);
});
test("remaining uses and spent ids survive a saved ledger; a bad count is dropped, not trusted",()=>{
 const E=require("../engine/effects");
 let l=apply(createLedger(),inspiration({resource:{max:3,recovery:"long-rest"}}),"one").ledger;l=E.useEffect(l,"one",{useId:"u1",by:"Player One"}).ledger;
 const back=E.restoreLedger(JSON.parse(JSON.stringify(l)));
 assert.deepEqual([back.dropped,back.ledger.effects[0].remaining,back.ledger.spent],[[],2,[{useId:"u1",instanceId:"one",by:"Player One"}]]);
 assert.equal(E.useEffect(back.ledger,"one",{useId:"u1",by:"Player One"}).status,"duplicate","a repeat after a restart spends nothing");
 const raw=JSON.parse(JSON.stringify(l));raw.effects[0].remaining=7;raw.spent=[{useId:"ok",instanceId:"one",by:"dm"},"old",5,{useId:"bad id",instanceId:"one",by:"dm"},{useId:"ok",instanceId:"two",by:"dm"}];
 const bad=E.restoreLedger(raw);
 assert.equal(bad.ledger.effects.length,0);assert.match(bad.dropped[0],/Invalid integer/);assert.deepEqual(bad.ledger.spent,[{useId:"ok",instanceId:"one",by:"dm"}]);
 assert.equal("spent" in E.restoreLedger(JSON.parse(JSON.stringify(createLedger()))).ledger,false,"an old ledger stays as it was");
});
test("ending the effect, or the concentration holding it, takes its uses with it",()=>{
 const E=require("../engine/effects");
 let l=applyEffect(createLedger(),inspiration(),{instanceId:"one",targetId:"hero",sourceId:"bard",link:"conc-1"}).ledger;
 l=E.removeLinked(l,"conc-1").ledger;
 assert.throws(()=>E.useEffect(l,"one",{useId:"u"}),/ended/);
});
