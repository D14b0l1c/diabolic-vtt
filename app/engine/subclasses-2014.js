"use strict";
// SRD 5.1 mechanics represented as feature metadata. See LICENSE-SRD.md.
const unlocks=Object.freeze({barbarian:3,bard:3,cleric:1,druid:2,fighter:3,monk:3,paladin:3,ranger:3,rogue:3,sorcerer:1,warlock:1,wizard:2});
const Homebrew=require("./homebrew-class");
// the class level at which a subclass is chosen; a homebrew class without paths has none
const unlockOf=id=>{const own=Homebrew.local(id);return own?own.pathLevel||Infinity:unlocks[id];};
const knows=id=>Object.hasOwn(unlocks,id)||!!Homebrew.local(id);
const core=[
 ["berserker","barbarian","Path of the Berserker",{3:["Frenzy"],6:["Mindless Rage"],10:["Intimidating Presence"],14:["Retaliation"]}],
 ["lore","bard","College of Lore",{3:["Bonus Proficiencies","Cutting Words"],6:["Additional Magical Secrets"],14:["Peerless Skill"]}],
 ["life","cleric","Life Domain",{1:["Bonus Proficiency","Disciple of Life"],2:["Preserve Life"],6:["Blessed Healer"],8:["Divine Strike"],17:["Supreme Healing"]}],
 ["land","druid","Circle of the Land",{2:["Bonus Cantrip","Natural Recovery"],3:["Circle Spells"],5:["Circle Spells"],6:["Land's Stride"],7:["Circle Spells"],9:["Circle Spells"],10:["Nature's Ward"],14:["Nature's Sanctuary"]}],
 ["champion","fighter","Champion",{3:["Improved Critical"],7:["Remarkable Athlete"],10:["Additional Fighting Style"],15:["Superior Critical"],18:["Survivor"]}],
 ["open-hand","monk","Way of the Open Hand",{3:["Open Hand Technique"],6:["Wholeness of Body"],11:["Tranquility"],17:["Quivering Palm"]}],
 ["devotion","paladin","Oath of Devotion",{3:["Oath Spells","Sacred Weapon","Turn the Unholy"],5:["Oath Spells"],7:["Aura of Devotion"],9:["Oath Spells"],13:["Oath Spells"],15:["Purity of Spirit"],17:["Oath Spells"],20:["Holy Nimbus"]}],
 ["hunter","ranger","Hunter",{3:["Hunter's Prey"],7:["Defensive Tactics"],11:["Multiattack"],15:["Superior Hunter's Defense"]}],
 ["thief","rogue","Thief",{3:["Fast Hands","Second-Story Work"],9:["Supreme Sneak"],13:["Use Magic Device"],17:["Thief's Reflexes"]}],
 ["draconic-bloodline","sorcerer","Draconic Bloodline",{1:["Dragon Ancestor","Draconic Resilience"],6:["Elemental Affinity"],14:["Dragon Wings"],18:["Draconic Presence"]}],
 ["fiend","warlock","The Fiend",{1:["Expanded Spell List","Dark One's Blessing"],6:["Dark One's Own Luck"],10:["Fiendish Resilience"],14:["Hurl Through Hell"]}],
 ["evocation","wizard","School of Evocation",{2:["Evocation Savant","Sculpt Spells"],6:["Potent Cantrip"],10:["Empowered Evocation"],14:["Overchannel"]}]
].map(([id,classId,name,features])=>({id,classId,name,features,source:"srd-5.1",casting:null,companionSources:[]}));
const slug=/^[a-z0-9][a-z0-9-]{0,79}$/;
function normalizeDefinition(d){
 if(!d||typeof d!=="object"||!knows(d.classId)||typeof d.id!=="string"||!slug.test(d.id)||typeof d.name!=="string"||!d.name.trim()||d.name.length>100)throw new TypeError("Invalid subclass definition");
 const unlock=unlockOf(d.classId), features={};
 if(!d.features||typeof d.features!=="object"||Array.isArray(d.features))throw new TypeError("Invalid feature map");
 for(const [key,value] of Object.entries(d.features)){
  const n=Number(key);
  if(!Number.isInteger(n)||String(n)!==key||n<unlock||n>20||!Array.isArray(value)||value.length>30||value.some(x=>typeof x!=="string"||!x.trim()||x.length>120))throw new RangeError("Invalid subclass feature level");
  features[n]=[...value];
 }
 if(!features[unlock]?.length)throw new RangeError("Missing selection-level features");
 const casting=d.casting??null;
 if(casting!==null&&(!["fighter","rogue"].includes(d.classId)||casting!=="third"))throw new RangeError("Unsupported subclass casting");
 const companionSources=d.companionSources??[];
 if(!Array.isArray(companionSources)||companionSources.length>10||companionSources.some(x=>!x||typeof x.id!=="string"||!slug.test(x.id)||!Number.isInteger(x.level)||x.level<unlock||x.level>20))throw new RangeError("Invalid companion source");
 return {id:d.id,classId:d.classId,name:d.name,unlock,features,source:d.source==="srd-5.1"?"srd-5.1":"local",casting,companionSources:companionSources.map(({id,level})=>({id,level}))};
}
function createCatalog(local=[]){
 if(!Array.isArray(local))throw new TypeError("Invalid local catalog");
 const entries=[...core.map(normalizeDefinition),...Homebrew.allPaths().map(normalizeDefinition),...local.map(d=>normalizeDefinition({...d,source:"local"}))];
 const map=new Map();
 for(const d of entries){const key=d.classId+":"+d.id;if(map.has(key))throw new RangeError("Duplicate subclass");map.set(key,d);}
 function list(classId){if(!knows(classId))throw new RangeError("Unknown class");return structuredClone(entries.filter(d=>d.classId===classId));}
 function resolve(classId,subclassId,level){
  if(!knows(classId)||!Number.isInteger(level)||level<1||level>20)throw new RangeError("Invalid class or level");
  if(subclassId==null)return {status:level<unlockOf(classId)?"locked":"choice-required",unlock:unlockOf(classId),features:[],casting:null,companionSources:[]};
  if(level<unlockOf(classId))throw new RangeError("Subclass not unlocked");
  const d=map.get(classId+":"+subclassId);
  if(!d)throw new RangeError("Unknown subclass for class");
  return structuredClone({...d,status:"selected",features:Object.entries(d.features).filter(([n])=>Number(n)<=level).map(([n,names])=>({level:Number(n),names})),companionSources:d.companionSources.filter(x=>x.level<=level)});
 }
 return {list,resolve};
}
module.exports={createCatalog,subclassUnlocks:unlocks,unlockOf};
