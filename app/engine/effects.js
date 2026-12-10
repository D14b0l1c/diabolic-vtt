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
// A display name: plain text, 1 to 60 characters, no control characters or angle brackets.
function label(v){if(typeof v!=="string")throw new TypeError("Invalid name");const s=v.replace(/[\u0000-\u001f\u007f<>]/g,"").trim();if(!s||s.length>60)throw new RangeError("Invalid name");return s;}
function normalizeOperation(o){
 record(o);
 switch(o.kind){
 case "add":return {kind:o.kind,stat:choice(o.stat,STATS),value:int(o.value,-100,100)};
 case "minimum":case "maximum":case "set":return {kind:o.kind,stat:choice(o.stat,STATS),value:int(o.value,-100,200)};
 case "roll-mode":return {kind:o.kind,roll:choice(o.roll,ROLLS),mode:choice(o.mode,["advantage","disadvantage"])};
 case "defense":return {kind:o.kind,damage:choice(o.damage,DAMAGE),mode:choice(o.mode,["resistance","immunity","vulnerability"])};
 case "grant":return {kind:o.kind,category:choice(o.category,["spell","ability","condition"]),id:id(o.id)};
 // a die one use adds to one d20 roll of those kinds (attack, check, save): only with limited uses (see useEffect)
 case "bonus-die":{
  const rolls=[...new Set(list(o.rolls,6).map(r=>choice(r,BONUS_ROLLS)))];
  if(!rolls.length)throw new RangeError("A bonus die names the rolls it is for");
  return {kind:o.kind,die:choice(o.die,DICE),rolls:BONUS_ROLLS.filter(r=>rolls.includes(r))};
 }
 default:throw new RangeError("Unsupported effect operation");
 }
}
const DICE=["d4","d6","d8","d10","d12"],BONUS_ROLLS=["attack","check","save"];
function normalizeDefinition(d){
 record(d);
 const stack=choice(d.stack??"cumulative",["cumulative","unique","replace"]);
 const duration=record(d.duration??{kind:"permanent"});
 const kind=choice(duration.kind,["permanent","rounds","event","turn"]);
 // turn: until the start or the end of the next turn of the effect's source or target (see processTurn)
 const normalizedDuration=kind==="rounds"?{kind,rounds:int(duration.rounds,1,10000)}:kind==="event"?{kind,event:choice(duration.event,EVENTS)}
  :kind==="turn"?{kind,at:choice(duration.at,["start","end"]),of:choice(duration.of,["source","target"])}:{kind};
 const resource=d.resource==null?null:{max:int(d.resource.max,1,1000),recovery:choice(d.resource.recovery,["short-rest","long-rest","encounter-end","never"])};
 const operations=list(d.operations).map(normalizeOperation);
 if(!operations.length)throw new RangeError("No effect operations");
 // without limited uses a bonus die would be added to every roll for ever
 if(!resource&&operations.some(o=>o.kind==="bonus-die"))throw new RangeError("A bonus die needs limited uses (resource)");
 // one use adds one die: a definition holds one bonus die at most
 if(operations.filter(o=>o.kind==="bonus-die").length>1)throw new RangeError("An effect holds one bonus die at most");
 return {id:id(d.id),...(d.name==null?{}:{name:label(d.name)}),stack,group:id(d.group??d.id),duration:normalizedDuration,removeOn:[...new Set(list(d.removeOn??[]).map(x=>choice(x,EVENTS)))],operations,resource};
}
function createLedger(){return {version:1,effects:[],seen:[]};}
// clock (optional): which round counter the instance counts on (the server keeps one per room); advanceRound with that clock
// expires it. note (optional): display data kept with the instance, { source, target } names (for when either is gone) and
// secret (announced to the DM only). replaced: the instances a "replace" application took off.
function normalizeNote(n){
 record(n);const out={};
 if(n.source!=null)out.source=label(n.source);
 if(n.target!=null)out.target=label(n.target);
 if(n.secret!=null){if(typeof n.secret!=="boolean")throw new TypeError("Invalid note");if(n.secret)out.secret=true;}
 return out;
}
// link (optional): the id of what holds the instance (a concentration, concentration-2014.js); removeLinked takes every
// instance it holds off. A turn-timed instance keeps turnOf, the creature (its source or target id) whose turn ends it.
function applyEffect(ledger,definition,{instanceId,targetId,sourceId,round=0,clock,note,link}){
 const d=normalizeDefinition(definition);
 id(instanceId);id(targetId);id(sourceId);int(round,0,100000000);if(clock!=null)id(clock);if(link!=null)id(link);
 const extra={...(clock!=null?{clock,appliedAt:round}:{}),...(note!=null?{note:normalizeNote(note)}:{}),...(link!=null?{link}:{}),
  ...(d.duration.kind==="turn"?{turnOf:d.duration.of==="source"?sourceId:targetId}:{})};
 if(ledger.seen.includes(instanceId))return {ledger,status:"duplicate",replaced:[]};
 const matches=e=>e.targetId===targetId&&e.definition.group===d.group;
 if(d.stack==="unique"&&ledger.effects.some(matches))return {ledger:{...ledger,seen:[...ledger.seen,instanceId]},status:"blocked",replaced:[]};
 const replaced=d.stack==="replace"?ledger.effects.filter(matches):[];
 const effects=ledger.effects.filter(e=>!replaced.includes(e));
 effects.push({instanceId,targetId,sourceId,definition:d,expiresAt:d.duration.kind==="rounds"?round+d.duration.rounds:null,remaining:d.resource?.max??null,...extra});
 return {ledger:{...ledger,version:1,effects,seen:[...ledger.seen,instanceId]},status:"applied",replaced};
}
// clock (optional): only the instances counting on that clock; without it, every instance (as before clocks existed).
function advanceRound(ledger,round,clock){
 int(round,0,100000000);if(clock!=null)id(clock);
 return {...ledger,effects:ledger.effects.filter(e=>e.expiresAt===null||(clock!=null&&e.clock!==clock)||round<e.expiresAt)};
}
// Moves an instance to another clock, keeping the rounds it has left: the creature it is on went to another room.
// fromRound: the old clock's round now; round: the new clock's round now.
function rebase(ledger,instanceId,{clock,round,fromRound}){
 id(instanceId);id(clock);int(round,0,100000000);int(fromRound,0,100000000);
 return {...ledger,effects:ledger.effects.map(e=>{
  if(e.instanceId!==instanceId||e.clock===clock)return e;
  return {...e,clock,...(e.expiresAt===null?{}:{expiresAt:round+Math.max(0,e.expiresAt-fromRound)})};
 })};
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
// A creature's turn starts or ends (creature: the ledger id whose turn it is). "start" instances of that creature's turn end
// at the start of its next turn; "end" instances are armed when one of its turns starts after they were put on and end at
// the end of that turn, so one put on during the creature's own turn lasts through its following turn ("until the end of
// your next turn"). The caller fires each start and end once (the server never fires one twice when the initiative tracker
// is stepped back). Answers { ledger, expired: [instances] }.
function processTurn(ledger,{creature,at}){
 id(creature);choice(at,["start","end"]);
 const effects=[],expired=[];
 for(const e of ledger.effects){
  const d=e.definition.duration;
  if(d.kind!=="turn"||e.turnOf!==creature){effects.push(e);continue;}
  if(at==="start"&&d.at==="start"){expired.push(e);continue;}
  if(at==="end"&&d.at==="end"&&e.armed){expired.push(e);continue;}
  effects.push(at==="start"&&d.at==="end"&&!e.armed?{...e,armed:true}:e);
 }
 return {ledger:{...ledger,effects},expired};
}
// Every instance a link holds (a concentration) taken off. Answers { ledger, removed: [instances] }.
function removeLinked(ledger,link){
 id(link);const removed=ledger.effects.filter(e=>e.link===link);
 return {ledger:{...ledger,effects:ledger.effects.filter(e=>e.link!==link)},removed};
}
function removeEffect(ledger,instanceId){id(instanceId);return {...ledger,effects:ledger.effects.filter(e=>e.instanceId!==instanceId)};}
function spendUse(ledger,instanceId){
 id(instanceId);const e=ledger.effects.find(e=>e.instanceId===instanceId);
 if(!e||e.remaining===null||e.remaining<1)throw new RangeError("No available effect use");
 return {...ledger,effects:ledger.effects.map(x=>x===e?{...x,remaining:x.remaining-1}:x)};
}
// Limited uses. An instance whose definition has a resource keeps remaining (0 to max). A use is spent once: each request
// carries its own useId, kept in ledger.spent (the newest SPENT) with the instance it spent and who spent it (by), so the
// same request repeated spends and applies nothing, and a useId sent again for another instance or by someone else is
// refused. The ledger has spent only once a use was spent. Spending and recording are one step (a new ledger). Answers
// { ledger, status: "spent" | "duplicate", effect } (effect: the instance after the use), or throws a RangeError naming why
// the use cannot be spent: the useId was used for another request, no such effect, no limited uses, none left, or (with
// roll) not a die for that kind of roll.
const SPENT=2000;
const USE_ROLLS={attack:"attack",check:"check",save:"save",initiative:"check","death-save":"save"};
function useEffect(ledger,instanceId,{useId,roll,by="dm"}={}){
 id(instanceId);id(useId);by=label(by);
 const before=(ledger.spent||[]).find(s=>s.useId===useId);
 if(before){
  if(before.instanceId!==instanceId||before.by!==by)throw new RangeError("That useId was already used for another request");
  return {ledger,status:"duplicate",effect:ledger.effects.find(e=>e.instanceId===instanceId)||null};
 }
 const e=ledger.effects.find(e=>e.instanceId===instanceId);
 if(!e)throw new RangeError("That effect has ended");
 if(!e.definition.resource||e.remaining===null)throw new RangeError("That effect has no limited uses");
 if(roll!=null&&!bonusDie(e,roll))throw new RangeError("That effect gives no bonus die for this roll");
 if(e.remaining<1)throw new RangeError("No uses left");
 const used={...e,remaining:e.remaining-1};
 return {ledger:{...ledger,effects:ledger.effects.map(x=>x===e?used:x),spent:[...(ledger.spent||[]),{useId,instanceId,by}].slice(-SPENT)},status:"spent",effect:used};
}
// The bonus die an instance adds to a d20 roll of that kind (initiative is a check, a death save a save), or null.
function bonusDie(e,roll){
 const k=USE_ROLLS[roll];if(!k||!e.definition.resource)return null;
 const o=e.definition.operations.find(o=>o.kind==="bonus-die"&&o.rolls.includes(k));
 return o?o.die:null;
}
// A target's limited-use instances with a use left and a bonus die for that kind of roll: [{ instanceId, die, remaining }].
function bonusDice(ledger,targetId,roll){
 id(targetId);
 return ledger.effects.filter(e=>e.targetId===targetId&&e.remaining>0).map(e=>({instanceId:e.instanceId,die:bonusDie(e,roll),remaining:e.remaining})).filter(x=>x.die);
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
// add, then set, then minimum and maximum: a stat's value under a summary.
function applyStat(summary,stat,value){
 const n=v=>Number.isFinite(v)?v:0;
 let v=value+n(summary.additions[stat]);
 if(Object.hasOwn(summary.fixed,stat))v=summary.fixed[stat];
 if(Object.hasOwn(summary.minimums,stat))v=Math.max(v,summary.minimums[stat]);
 if(Object.hasOwn(summary.maximums,stat))v=Math.min(v,summary.maximums[stat]);
 return v;
}
// What a target's passive effects do to one d20 roll, by name, for the plain-words reason a roll shows.
// kind: attack, check, save, initiative (a Dexterity check: check and ability-check effects count too) or death-save (a saving
// throw: save effects count too). Answers { advantage: [names], disadvantage: [names], bonus, parts: [{ name, value }] }.
// Names are each definition's name, else its id. Resource-limited instances are not passive and count for nothing.
const ROLL_STATS={attack:["attack"],check:["abilityChecks"],save:["saves"],initiative:["abilityChecks","initiative"],"death-save":["saves"]};
const ROLL_MODES={attack:["attack"],check:["check"],save:["save"],initiative:["check","initiative"],"death-save":["save","death-save"]};
function rollEffects(ledger,targetId,kind){
 id(targetId);const stats=ROLL_STATS[kind],modes=ROLL_MODES[kind];
 if(!stats)throw new RangeError("Unsupported roll kind: "+kind);
 const advantage=[],disadvantage=[],parts=[];
 for(const e of ledger.effects.filter(e=>e.targetId===targetId&&!e.definition.resource)){
  const name=e.definition.name||e.definition.id;let add=0;
  for(const o of e.definition.operations){
   if(o.kind==="roll-mode"&&modes.includes(o.roll))(o.mode==="advantage"?advantage:disadvantage).push(name);
   else if(o.kind==="add"&&stats.includes(o.stat))add+=o.value;
  }
  if(add)parts.push({name,value:add});
 }
 const uniq=a=>[...new Set(a)];
 return {advantage:uniq(advantage),disadvantage:uniq(disadvantage),bonus:parts.reduce((t,p)=>t+p.value,0),parts};
}
// A saved ledger read back: every instance checked the way applyEffect checks a new one. An instance that fails is left out
// and named in dropped; nothing else is changed. Answers { ledger, dropped: [reasons] }.
function restoreLedger(raw){
 const dropped=[];
 if(!raw||typeof raw!=="object"||Array.isArray(raw))return {ledger:createLedger(),dropped:raw==null?[]:["the ledger is not a record"]};
 const seen=Array.isArray(raw.seen)?[...new Set(raw.seen.filter(s=>typeof s==="string"&&token.test(s)))]:[];
 const effects=[];
 for(const [i,e] of (Array.isArray(raw.effects)?raw.effects:[]).entries()){
  try{
   record(e);const definition=normalizeDefinition(e.definition);
   id(e.instanceId);id(e.targetId);id(e.sourceId);
   if(effects.some(x=>x.instanceId===e.instanceId))throw new RangeError("Repeated instance");
   const expiresAt=e.expiresAt===null?null:int(e.expiresAt,0,100010000);
   if((definition.duration.kind==="rounds")!==(expiresAt!==null))throw new RangeError("Expiry does not match the duration");
   const remaining=definition.resource?int(e.remaining,0,definition.resource.max):null;
   const out={instanceId:e.instanceId,targetId:e.targetId,sourceId:e.sourceId,definition,expiresAt,remaining};
   if(e.clock!=null){out.clock=id(e.clock);out.appliedAt=int(e.appliedAt,0,100000000);}
   if(e.note!=null)out.note=normalizeNote(e.note);
   if(e.link!=null)out.link=id(e.link);
   if(definition.duration.kind==="turn"){
    out.turnOf=id(e.turnOf);
    if(out.turnOf!==(definition.duration.of==="source"?out.sourceId:out.targetId))throw new RangeError("The turn does not match the duration");
    if(e.armed===true)out.armed=true;
   }
   effects.push(out);if(!seen.includes(out.instanceId))seen.push(out.instanceId);
  }catch(err){dropped.push("effect "+(i+1)+": "+err.message);}
 }
 // the uses already spent (useEffect), so a request repeated after a restart spends nothing
 const spent=[];
 for(const s of Array.isArray(raw.spent)?raw.spent:[]){
  try{record(s);const r={useId:id(s.useId),instanceId:id(s.instanceId),by:label(s.by)};if(!spent.some(x=>x.useId===r.useId))spent.push(r);}catch{}
 }
 spent.splice(0,Math.max(0,spent.length-SPENT));
 return {ledger:{version:1,effects,seen,...(spent.length?{spent}:{})},dropped};
}
module.exports={createLedger,normalizeDefinition,applyEffect,advanceRound,rebase,processEvent,processTurn,removeLinked,removeEffect,spendUse,useEffect,bonusDie,bonusDice,summarizeEffects,applyStat,rollEffects,restoreLedger,EVENTS,STATS,ROLLS,DICE};
