"use strict";
// SRD 5.1 background metadata. See LICENSE-SRD.md.
const SKILLS=Object.freeze(["Acrobatics","Animal Handling","Arcana","Athletics","Deception","History","Insight","Intimidation","Investigation","Medicine","Nature","Perception","Performance","Persuasion","Religion","Sleight of Hand","Stealth","Survival"]);
const slug=/^[a-z0-9][a-z0-9-]{0,79}$/;
function id(v){if(typeof v!=="string"||!slug.test(v))throw new TypeError("Invalid identifier");return v;}
// A tool a campaign or the table made is named in full ("custom:item:tide-harp-x1y2z3").
function toolId(v){if(typeof v!=="string"||!/^[a-z0-9][a-z0-9:-]{0,199}$/.test(v))throw new TypeError("Invalid identifier");return v;}
function str(v,max=120){if(typeof v!=="string"||!v.trim()||v.length>max)throw new TypeError("Invalid text");return v;}
function unique(v,allowed,count){if(!Array.isArray(v)||v.length!==count||new Set(v).size!==count||v.some(x=>!allowed.includes(x)))throw new RangeError("Invalid selections");return [...v];}
const core={id:"acolyte",name:"Acolyte",skills:["Insight","Religion"],tools:[],toolChoices:0,languageChoices:2,feature:{id:"shelter-of-the-faithful",name:"Shelter of the Faithful"},equipment:[{id:"holy-symbol-amulet",quantity:1},{id:"prayer-book",quantity:1},{id:"incense-stick",quantity:5},{id:"vestments",quantity:1},{id:"clothes-common",quantity:1},{id:"pouch",quantity:1}],gold:15};
function normalize(d,tools){
 if(!d||typeof d!=="object")throw new TypeError("Invalid background");
 const skill=unique(d.skills,SKILLS,2);
 const fixed=d.tools??[];
 if(!Array.isArray(fixed)||fixed.length>2)throw new RangeError("Invalid tools");
 const chosen=unique(fixed,tools,fixed.length);
 const tc=d.toolChoices??0,lc=d.languageChoices??0;
 if(!Number.isInteger(tc)||tc<0||!Number.isInteger(lc)||lc<0||chosen.length+tc+lc!==2)throw new RangeError("Expected two tool or language grants");
 if(!Array.isArray(d.equipment)||d.equipment.length>100||!Number.isInteger(d.gold)||d.gold<0||d.gold>100000)throw new RangeError("Invalid equipment");
 const equipment=d.equipment.map(e=>{if(!e||!Number.isInteger(e.quantity)||e.quantity<1||e.quantity>1000)throw new RangeError("Invalid item quantity");return {id:id(e.id),quantity:e.quantity};});
 const feature={id:id(d.feature?.id),name:str(d.feature?.name)};
 return {id:id(d.id),name:str(d.name),skills:skill,tools:chosen,toolChoices:tc,languageChoices:lc,feature,equipment,gold:d.gold};
}
function createBackgroundCatalog({local=[],tools=[],languages=[]}={}){
 if(!Array.isArray(local)||!Array.isArray(tools)||!Array.isArray(languages))throw new TypeError("Invalid catalog");
 const pool=[...new Set(tools.map(x=>toolId(x)))],langs=[...new Set(languages.map(x=>str(x)))];
 const entries=new Map();
 for(const d of [core,...local]){const n=normalize(d,pool);if(entries.has(n.id))throw new RangeError("Duplicate background");entries.set(n.id,n);}
 function resolve(backgroundId,choices={},existing={}){
  const d=entries.get(backgroundId);if(!d)throw new RangeError("Unknown background");
  const skills=[],selectedTools=[];
  function fixedGrants(fixed,already,replacements,allowed,out){
   const used=new Set(already??[]);
   const collisions=fixed.filter(x=>used.has(x));
   for(const x of fixed)if(!used.has(x)){out.push(x);used.add(x);}
   out.push(...unique(replacements??[],allowed.filter(x=>!used.has(x)),collisions.length));
  }
  fixedGrants(d.skills,existing.skills,choices.skillReplacements,SKILLS,skills);
  fixedGrants(d.tools,existing.tools,choices.toolReplacements,pool,selectedTools);
  selectedTools.push(...unique(choices.tools??[],pool.filter(x=>!(existing.tools??[]).includes(x)&&!selectedTools.includes(x)),d.toolChoices));
  const selectedLanguages=unique(choices.languages??[],langs.filter(x=>!(existing.languages??[]).includes(x)),d.languageChoices);
  const mode=choices.equipmentMode??"package";
  if(!["package","wealth"].includes(mode))throw new RangeError("Invalid equipment mode");
  const p=choices.personality??{};
  const traits=p.traits??[];
  if(!Array.isArray(traits)||traits.length>2)throw new RangeError("Invalid personality traits");
  const personality={traits:traits.map(x=>str(x,1000)),ideal:p.ideal==null?"":str(p.ideal,1000),bond:p.bond==null?"":str(p.bond,1000),flaw:p.flaw==null?"":str(p.flaw,1000)};
  return structuredClone({id:d.id,name:d.name,skills,tools:selectedTools,languages:selectedLanguages,feature:d.feature,equipmentMode:mode,equipment:mode==="package"?d.equipment:[],gold:mode==="package"?d.gold:0,personality});
 }
 return {list:()=>Array.from(entries.values(),d=>structuredClone(d)),resolve};
}
module.exports={SKILLS,createBackgroundCatalog};
