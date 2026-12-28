"use strict";
// SRD 5.1 multiclass mechanics; see LICENSE-SRD.md.
// Independent of the character catalog until the foundation branches merge.
const requirements={barbarian:[["str"]],bard:[["cha"]],cleric:[["wis"]],druid:[["wis"]],fighter:[["str"],["dex"]],monk:[["dex","wis"]],paladin:[["str","cha"]],ranger:[["dex","wis"]],rogue:[["dex"]],sorcerer:[["cha"]],warlock:[["cha"]],wizard:[["int"]]};
const Homebrew=require("./homebrew-class");
const dice={barbarian:12,bard:8,cleric:8,druid:8,fighter:10,monk:8,paladin:10,ranger:10,rogue:8,sorcerer:6,warlock:8,wizard:6};
// Later-class grants only; never starting equipment or saving throws.
const grants={
 barbarian:{armor:["shields"],weapons:["simple","martial"]},
 bard:{armor:["light"],skillChoices:1,skillPool:"any",instrumentChoices:1},
 cleric:{armor:["light","medium","shields"]},
 druid:{armor:["light","medium","shields"],restrictions:["nonmetal-armor-and-shields"]},
 fighter:{armor:["light","medium","shields"],weapons:["simple","martial"]},
 monk:{weapons:["simple","shortsword"]},
 paladin:{armor:["light","medium","shields"],weapons:["simple","martial"]},
 ranger:{armor:["light","medium","shields"],weapons:["simple","martial"],skillChoices:1,skillPool:"ranger"},
 rogue:{armor:["light"],skillChoices:1,skillPool:"rogue",tools:["thieves-tools"]},
 sorcerer:{},warlock:{armor:["light"],weapons:["simple"]},wizard:{}
};
const dieOf=id=>{const own=Homebrew.local(id);return own?own.hitDie:dice[id];};
function checkClass(id){if(!Object.hasOwn(requirements,id)&&!Homebrew.local(id))throw new RangeError("Unknown class");}
function checkScores(scores){for(const k of ["str","dex","con","int","wis","cha"])if(!Number.isInteger(scores?.[k])||scores[k]<1||scores[k]>30)throw new RangeError("Invalid ability score: "+k);}
function qualifies(id,scores){checkClass(id);checkScores(scores);return !!Homebrew.local(id)||requirements[id].some(group=>group.every(k=>scores[k]>=13));}
function multiclassGrant(id){checkClass(id);return structuredClone(grants[id]||{});}
function validateHistory(history,{enabled=false}={}){
 if(!Array.isArray(history)||history.length<1||history.length>20)throw new RangeError("Invalid advancement history");
 const levels=new Map(), newClassGrants=[], issues=[];
 const hitDice={};
 for(const [index,e] of history.entries()){
  if(!e||typeof e!=="object")throw new TypeError("Invalid advancement entry");
  const id=e.classId;checkClass(id);
  const isNew=!levels.has(id);
  if(index>0&&isNew){
   if(!enabled)issues.push({level:index+1,code:"multiclass-disabled"});
   // Snapshots must be trusted pre-advancement effective ability scores.
   // Revisit eligibility only when entering a previously unheld class.
   if(!e.abilitiesBefore)issues.push({level:index+1,code:"missing-ability-snapshot"});
   else {
    checkScores(e.abilitiesBefore);
    for(const required of [...levels.keys(),id])if(!qualifies(required,e.abilitiesBefore))issues.push({level:index+1,code:"prerequisite",classId:required});
   }
   newClassGrants.push({characterLevel:index+1,classId:id,grant:multiclassGrant(id)});
  }
  levels.set(id,(levels.get(id)||0)+1);
  const die=dieOf(id);hitDice[die]=(hitDice[die]||0)+1;
  if(e.hpRoll!=null&&(!Number.isInteger(e.hpRoll)||e.hpRoll<1||e.hpRoll>die||(index===0&&e.hpRoll!==die)))issues.push({level:index+1,code:"invalid-hp-roll"});
 }
 return {valid:issues.length===0,issues,totalLevel:history.length,startingClass:history[0].classId,classes:Array.from(levels,([classId,level])=>({classId,level})),proficiencyBonus:2+Math.floor((history.length-1)/4),hitDice,newClassGrants};
}
function baseMaxHp(history,constitution){
 if(!Number.isInteger(constitution)||constitution<1||constitution>30)throw new RangeError("Invalid Constitution");
 if(!Array.isArray(history)||history.length<1||history.length>20)throw new RangeError("Invalid advancement history");
 const mod=Math.floor((constitution-10)/2);
 return history.reduce((hp,e,i)=>{
  checkClass(e.classId);const die=dieOf(e.classId);
  const roll=i===0?die:(e.hpRoll??die/2+1);
  if(!Number.isInteger(roll)||roll<1||roll>die||(i===0&&e.hpRoll!=null&&e.hpRoll!==die))throw new RangeError("Invalid HP roll");
  return hp+Math.max(1,roll+mod);
 },0);
}
// Extra Attack sources do not sum. This handles base-class attack counts only;
// subclass and spell exceptions are resolved separately.
function baseAttackCount(classes){
 if(!Array.isArray(classes))throw new TypeError("Invalid classes");
 let max=1;
 for(const c of classes){checkClass(c.classId);if(!Number.isInteger(c.level)||c.level<1||c.level>20)throw new RangeError("Invalid class level");
  const own=Homebrew.local(c.classId);
  if(own)max=Math.max(max,Homebrew.at(own.attacksByLevel,c.level,1));
  else if(c.classId==="fighter")max=Math.max(max,c.level>=20?4:c.level>=11?3:c.level>=5?2:1);
  else if(["barbarian","monk","paladin","ranger"].includes(c.classId)&&c.level>=5)max=Math.max(max,2);
 }
 return max;
}
module.exports={qualifies,multiclassGrant,validateHistory,baseMaxHp,baseAttackCount};
