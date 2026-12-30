"use strict";
// SRD 5.1 spellcasting numbers, as structured data; see LICENSE-SRD.md.
// Slot tables are read from classes-2014.js, never repeated here. The SRD's
// Multiclass Spellcaster table is row for row the full-caster table, so the
// wizard progression stands in for it. The SRD has no third-caster subclass.
const {getClass,classProgress}=require("./classes-2014");
const Homebrew=require("./homebrew-class");
const step=(pairs,otherwise=0)=>level=>{let v=otherwise;for(const [n,x] of pairs)if(level>=n)v=x;return v;};
// Cantrips known: first value at level 1, then the levels 4 and 10 raises.
const cantrips={bard:2,cleric:3,druid:2,sorcerer:4,warlock:2,wizard:3};
// Spells known, index = class level - 1.
const known={
 bard:[4,5,6,7,8,9,10,11,12,14,15,15,16,18,19,19,20,22,22,22],
 ranger:[0,2,3,3,4,4,5,5,6,6,7,7,8,8,9,9,10,10,11,11],
 sorcerer:[2,3,4,5,6,7,8,9,10,11,12,12,13,13,14,14,15,15,15,15],
 warlock:[2,3,4,5,6,7,8,9,10,10,11,11,12,12,13,13,14,14,15,15]
};
// Prepared casters: ability modifier + this much of the class level, minimum 1.
const prepared={cleric:l=>l,druid:l=>l,wizard:l=>l,paladin:l=>Math.floor(l/2)};
const rituals={bard:"known",cleric:"prepared",druid:"prepared",wizard:"spellbook"};
const focuses={bard:"musical-instrument",cleric:"holy-symbol",druid:"druidic-focus",paladin:"holy-symbol",sorcerer:"arcane-focus",warlock:"arcane-focus",wizard:"arcane-focus"};
// the spellcasting of a homebrew class, or null for one of the twelve
const ownCasting=id=>{const d=Homebrew.local(id);return d?d.casting||{}:null;};
function checkLevel(level,what="class level"){if(!Number.isInteger(level)||level<1||level>20)throw new RangeError("Invalid "+what);}
function checkMod(mod){if(!Number.isInteger(mod)||mod<-5||mod>10)throw new RangeError("Invalid ability modifier");}
// A class has the Spellcasting feature from level 1 (full) or level 2 (half).
function hasSpellcasting(classId,level){const k=getClass(classId).casting;return k==="full"||(k==="half"&&level>=2);}
function spellcastingAbility(classId){return getClass(classId).spellAbility;}
function proficiencyBonus(totalLevel){checkLevel(totalLevel,"character level");return 2+Math.floor((totalLevel-1)/4);}
function spellSaveDc(proficiency,abilityMod){checkMod(abilityMod);if(!Number.isInteger(proficiency)||proficiency<2||proficiency>6)throw new RangeError("Invalid proficiency bonus");return 8+proficiency+abilityMod;}
function spellAttackBonus(proficiency,abilityMod){return spellSaveDc(proficiency,abilityMod)-8;}
// Damage cantrips step up at character levels 5, 11 and 17: tiers 1 to 4.
function cantripTier(totalLevel){checkLevel(totalLevel,"character level");return step([[1,1],[5,2],[11,3],[17,4]])(totalLevel);}
function pactSlots(warlockLevel){
 if(warlockLevel===0)return null;
 checkLevel(warlockLevel);
 return classProgress("warlock",warlockLevel).pactSlots;
}
function normalize(classLevels){
 const list=Array.isArray(classLevels)?classLevels.map(c=>[c?.classId,c?.level]):classLevels&&typeof classLevels==="object"?Object.entries(classLevels):null;
 if(!list||!list.length)throw new TypeError("Invalid class levels");
 const seen=new Set();let total=0;
 for(const [id,level] of list){
  getClass(id);checkLevel(level);
  if(seen.has(id))throw new RangeError("Duplicate class");
  seen.add(id);total+=level;
 }
 if(total>20)throw new RangeError("Invalid character level");
 return list.map(([classId,level])=>({classId,level}));
}
// classLevels: [{classId,level}] or {classId:level}. One class with the
// Spellcasting feature uses its own table. Two or more: all bard, cleric,
// druid, sorcerer and wizard levels plus half the paladin and ranger levels
// taken together, rounded down, on the multiclass table. Pact Magic never
// adds to that total; its slots are reported apart in `pact`.
function slotsFor(classLevels){
 const list=normalize(classLevels);
 const casters=list.filter(c=>hasSpellcasting(c.classId,c.level));
 let full=0,half=0,warlock=0;
 for(const c of list){const k=getClass(c.classId).casting;if(k==="full")full+=c.level;else if(k==="half")half+=c.level;else if(k==="pact")warlock=c.level;}
 let table="none",tableClassId=null,casterLevel=0,slots=[];
 if(casters.length===1){
  table="class";tableClassId=casters[0].classId;casterLevel=casters[0].level;
  slots=classProgress(tableClassId,casterLevel).spellSlots;
 }else if(casters.length>1){
  table="multiclass";casterLevel=full+Math.floor(half/2);
  slots=classProgress("wizard",casterLevel).spellSlots;
 }
 const pact=pactSlots(warlock);
 return {casterLevel,table,tableClassId,slots:[...slots],pact,maxSlotLevel:Math.max(slots.length,pact?pact.slotLevel:0)};
}
// Limits for one class on its own levels (multiclass characters call this per
// class). mode: known, prepared, spellbook or none. maxSpellLevel is the
// highest spell level that class level can learn or prepare.
function knownLimits(classId,level,abilityMod=0){
 const c=getClass(classId);checkLevel(level);checkMod(abilityMod);
 const p=classProgress(classId,level);
 const active=c.casting==="pact"||hasSpellcasting(classId,level);
 const own=ownCasting(classId),half=c.casting==="half";
 if(own)return {classId,level,ability:c.spellAbility,mode:own.mode||"none",cantrips:Homebrew.at(own.cantrips,level),spellsKnown:own.mode==="known"?Homebrew.at(own.known,level):null,
  prepared:active&&own.mode==="prepared"?Math.max(1,abilityMod+(half?Math.floor(level/2):level)):null,spellbook:null,maxSpellLevel:c.casting==="pact"?p.pactSlots.slotLevel:p.spellSlots.length,arcanum:[],swapOnLevelUp:own.mode==="known"};
 const mode=!c.spellAbility?"none":classId==="wizard"?"spellbook":Object.hasOwn(prepared,classId)?"prepared":"known";
 return {
  classId,level,ability:c.spellAbility,mode,
  cantrips:Object.hasOwn(cantrips,classId)?cantrips[classId]+step([[4,1],[10,2]])(level):0,
  spellsKnown:mode==="known"?known[classId][level-1]:null,
  prepared:active&&Object.hasOwn(prepared,classId)?Math.max(1,abilityMod+prepared[classId](level)):null,
  spellbook:classId==="wizard"?6+2*(level-1):null,
  maxSpellLevel:c.casting==="pact"?p.pactSlots.slotLevel:p.spellSlots.length,
  arcanum:classId==="warlock"?[6,7,8,9].filter((s,i)=>level>=11+2*i):[],
  swapOnLevelUp:mode==="known"
 };
}
// requires: what a spell with the ritual tag must be to cast it as a ritual.
function ritualCasting(classId){
 getClass(classId);
 return Object.hasOwn(rituals,classId)?{classId,ritual:true,requires:rituals[classId]}:{classId,ritual:false,requires:null};
}
function spellcastingFocus(classId){getClass(classId);return focuses[classId]||null;}
// whether a spell is on the list of a class
function onList(spell,classId){const own=Homebrew.local(classId);return own?Homebrew.onList(own,spell):Array.isArray(spell.classes)&&spell.classes.includes(classId);}
// spells: the injected catalog (spells.json). A class picks from the entries
// whose classes[] names it; extraIds adds an expanded list. Level 0 = cantrips.
function spellListFor(classId,maxSpellLevel,spells,extraIds=[]){
 getClass(classId);
 if(!Number.isInteger(maxSpellLevel)||maxSpellLevel<0||maxSpellLevel>9)throw new RangeError("Invalid spell level");
 if(!Array.isArray(spells)||!Array.isArray(extraIds))throw new TypeError("Invalid spell catalog");
 return spells.filter(s=>s&&Number.isInteger(s.level)&&s.level<=maxSpellLevel&&(onList(s,classId)||extraIds.includes(s.id)))
  .sort((a,b)=>a.level-b.level||String(a.name).localeCompare(String(b.name)));
}
module.exports={onList,slotsFor,pactSlots,knownLimits,spellListFor,cantripTier,spellcastingAbility,spellSaveDc,spellAttackBonus,proficiencyBonus,ritualCasting,spellcastingFocus};
