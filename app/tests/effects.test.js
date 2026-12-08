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
