"use strict";
// Declarative effect ledger. No executable content or campaign-specific rules.
const ABIL=["str","dex","con","int","wis","cha"];
const STATS=[...ABIL.map(k=>"ability."+k),"ac","speed","attack","damage","criticalThreshold","saves","abilityChecks","spellAttack","spellDc","hpMax","initiative"];
const EVENTS=["short-rest","long-rest","encounter-end","death","campaign-end","concentration-end","unequip","dismiss"];
const ROLLS=["attack","check","save","initiative","death-save"];
const DAMAGE=["acid","bludgeoning","cold","fire","force","lightning","necrotic","piercing","poison","psychic","radiant","slashing","thunder"];
const token=/^[a-zA-Z0-9][a-zA-Z0-9_.:-]{0,119}$/;
function id(v){if(typeof v!=="string"||!token.test(v))throw new TypeError("Invalid identifier");return v;}
function int(v,min,max){if(!Number.isInteger(v)||v<min||v>max)throw new RangeError("Invalid integer");return v;}
function choice(v,allowed){if(!allowed.includes(v))throw new RangeError("Unsupported value: "+v);return v;}
function list(v,max=32){if(!Array.isArray(v)||v.length>max)throw new TypeError("Invalid list");return v;}
function record(v){if(!v||typeof v!=="object"||Array.isArray(v))throw new TypeError("Invalid record");return v;}
function normalizeOperation(o){
 record(o);
 switch(o.kind){
 case "add":return {kind:o.kind,stat:choice(o.stat,STATS),value:int(o.value,-100,100)};
 case "minimum":case "maximum":case "set":return {kind:o.kind,stat:choice(o.stat,STATS),value:int(o.value,-100,200)};
 case "roll-mode":return {kind:o.kind,roll:choice(o.roll,ROLLS),mode:choice(o.mode,["advantage","disadvantage"])};
 case "defense":return {kind:o.kind,damage:choice(o.damage,DAMAGE),mode:choice(o.mode,["resistance","immunity","vulnerability"])};
 case "grant":return {kind:o.kind,category:choice(o.category,["spell","ability","condition"]),id:id(o.id)};
 default:throw new RangeError("Unsupported effect operation");
 }
}
function normalizeDefinition(d){
 record(d);
 const stack=choice(d.stack??"cumulative",["cumulative","unique","replace"]);
 const duration=record(d.duration??{kind:"permanent"});
 const kind=choice(duration.kind,["permanent","rounds","event"]);
 const normalizedDuration=kind==="rounds"?{kind,rounds:int(duration.rounds,1,10000)}:kind==="event"?{kind,event:choice(duration.event,EVENTS)}:{kind};
 const resource=d.resource==null?null:{max:int(d.resource.max,1,1000),recovery:choice(d.resource.recovery,["short-rest","long-rest","encounter-end","never"])};
 const operations=list(d.operations).map(normalizeOperation);
 if(!operations.length)throw new RangeError("No effect operations");
 return {id:id(d.id),stack,group:id(d.group??d.id),duration:normalizedDuration,removeOn:[...new Set(list(d.removeOn??[]).map(x=>choice(x,EVENTS)))],operations,resource};
}
function createLedger(){return {version:1,effects:[],seen:[]};}
function applyEffect(ledger,definition,{instanceId,targetId,sourceId,round=0}){
 const d=normalizeDefinition(definition);
 id(instanceId);id(targetId);id(sourceId);int(round,0,100000000);
 if(ledger.seen.includes(instanceId))return {ledger,status:"duplicate"};
 const matches=e=>e.targetId===targetId&&e.definition.group===d.group;
 if(d.stack==="unique"&&ledger.effects.some(matches))return {ledger:{...ledger,seen:[...ledger.seen,instanceId]},status:"blocked"};
 const effects=d.stack==="replace"?ledger.effects.filter(e=>!matches(e)):[...ledger.effects];
 effects.push({instanceId,targetId,sourceId,definition:d,expiresAt:d.duration.kind==="rounds"?round+d.duration.rounds:null,remaining:d.resource?.max??null});
 return {ledger:{version:1,effects,seen:[...ledger.seen,instanceId]},status:"applied"};
}
function advanceRound(ledger,round){
 int(round,0,100000000);
 return {...ledger,effects:ledger.effects.filter(e=>e.expiresAt===null||round<e.expiresAt)};
}
function processEvent(ledger,{event,targetId,sourceId}){
 choice(event,EVENTS);id(targetId);if(sourceId!=null)id(sourceId);
 const effects=[];
 for(const e of ledger.effects){
  if(e.targetId!==targetId||(sourceId!=null&&e.sourceId!==sourceId)){effects.push(e);continue;}
  const d=e.definition;
  if(d.removeOn.includes(event)||(d.duration.kind==="event"&&d.duration.event===event))continue;
  const recovery=d.resource?.recovery;
  const refresh=recovery===event||(recovery==="short-rest"&&event==="long-rest");
  effects.push(refresh?{...e,remaining:d.resource.max}:e);
 }
 return {...ledger,effects};
}
function removeEffect(ledger,instanceId){id(instanceId);return {...ledger,effects:ledger.effects.filter(e=>e.instanceId!==instanceId)};}
function spendUse(ledger,instanceId){
 id(instanceId);const e=ledger.effects.find(e=>e.instanceId===instanceId);
 if(!e||e.remaining===null||e.remaining<1)throw new RangeError("No available effect use");
 return {...ledger,effects:ledger.effects.map(x=>x===e?{...x,remaining:x.remaining-1}:x)};
}
// Aggregate passive modifiers; conflicts between fixed values are explicit.
// Resource-limited effects describe availability, not automatic activation.
function summarizeEffects(ledger,targetId){
 id(targetId);
 const additions={},minimums={},maximums={},fixed={},rolls={},defenses={},grants=[],limited=[];
 for(const e of ledger.effects.filter(e=>e.targetId===targetId)){
  if(e.definition.resource){limited.push({instanceId:e.instanceId,remaining:e.remaining,operations:structuredClone(e.definition.operations)});continue;}
  for(const o of e.definition.operations){
   if(o.kind==="add")additions[o.stat]=(additions[o.stat]??0)+o.value;
   else if(o.kind==="minimum")minimums[o.stat]=Math.max(minimums[o.stat]??-Infinity,o.value);
   else if(o.kind==="maximum")maximums[o.stat]=Math.min(maximums[o.stat]??Infinity,o.value);
   else if(o.kind==="set"){if(Object.hasOwn(fixed,o.stat)&&fixed[o.stat]!==o.value)throw new RangeError("Conflicting fixed values");fixed[o.stat]=o.value;}
   else if(o.kind==="roll-mode"){(rolls[o.roll]??=new Set()).add(o.mode);}
   else if(o.kind==="defense"){(defenses[o.damage]??=new Set()).add(o.mode);}
   else if(o.kind==="grant"&&!grants.some(g=>g.category===o.category&&g.id===o.id))grants.push({...o});
  }
 }
 for(const k of Object.keys(minimums))if(minimums[k]>(maximums[k]??Infinity))throw new RangeError("Conflicting bounds");
 return {additions,minimums,maximums,fixed,rollModes:Object.fromEntries(Object.entries(rolls).map(([k,v])=>[k,v.size===2?"normal":[...v][0]])),defenses:Object.fromEntries(Object.entries(defenses).map(([k,v])=>[k,[...v].sort()])),grants,limited};
}
module.exports={createLedger,normalizeDefinition,applyEffect,advanceRound,processEvent,removeEffect,spendUse,summarizeEffects};
