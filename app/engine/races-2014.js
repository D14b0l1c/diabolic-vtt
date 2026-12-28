"use strict";
// SRD 5.1 racial mechanics, adapted as data; see LICENSE-SRD.md.
const ABIL = ["str","dex","con","int","wis","cha"];
const SKILLS = ["Acrobatics","Animal Handling","Arcana","Athletics","Deception","History","Insight","Intimidation","Investigation","Medicine","Nature","Perception","Performance","Persuasion","Religion","Sleight of Hand","Stealth","Survival"];
const LANG = ["Common","Dwarvish","Elvish","Giant","Gnomish","Goblin","Halfling","Orc","Abyssal","Celestial","Draconic","Deep Speech","Infernal","Primordial","Sylvan","Undercommon"];
const ancestry = Object.fromEntries([
 ["black","acid","line","dex"],["blue","lightning","line","dex"],["brass","fire","line","dex"],["bronze","lightning","line","dex"],["copper","acid","line","dex"],
 ["gold","fire","cone","dex"],["green","poison","cone","con"],["red","fire","cone","dex"],["silver","cold","cone","con"],["white","cold","cone","con"]
].map(([id,damage,shape,save])=>[id,{damage,shape,save,range:shape==="line"?30:15,width:shape==="line"?5:null}]));
const races = {
 dragonborn:{name:"Dragonborn",size:"medium",speed:30,bonuses:{str:2,cha:1},languages:["Common","Draconic"],traits:["draconic-ancestry","breath-weapon","damage-resistance"],choices:{ancestry:1}},
 dwarf:{name:"Dwarf",size:"medium",speed:25,darkvision:60,bonuses:{con:2},languages:["Common","Dwarvish"],weapons:["battleaxe","handaxe","light-hammer","warhammer"],resistances:["poison"],traits:["dwarven-resilience","stonecunning","heavy-armor-speed"],choices:{tool:1},subraces:{"hill-dwarf":{name:"Hill Dwarf",bonuses:{wis:1},traits:["dwarven-toughness"],hpPerLevel:1}}},
 elf:{name:"Elf",size:"medium",speed:30,darkvision:60,bonuses:{dex:2},languages:["Common","Elvish"],skills:["Perception"],traits:["fey-ancestry","trance"],subraces:{"high-elf":{name:"High Elf",bonuses:{int:1},weapons:["longsword","shortsword","shortbow","longbow"],choices:{language:1,wizardCantrip:1},traits:["high-elf-cantrip"]}}},
 gnome:{name:"Gnome",size:"small",speed:25,darkvision:60,bonuses:{int:2},languages:["Common","Gnomish"],traits:["gnome-cunning"],subraces:{"rock-gnome":{name:"Rock Gnome",bonuses:{con:1},tools:["tinkers-tools"],traits:["artificers-lore","tinker"]}}},
 "half-elf":{name:"Half-Elf",size:"medium",speed:30,darkvision:60,bonuses:{cha:2},languages:["Common","Elvish"],traits:["fey-ancestry","skill-versatility"],choices:{ability:2,skill:2,language:1}},
 "half-orc":{name:"Half-Orc",size:"medium",speed:30,darkvision:60,bonuses:{str:2,con:1},languages:["Common","Orc"],skills:["Intimidation"],traits:["relentless-endurance","savage-attacks"]},
 halfling:{name:"Halfling",size:"small",speed:25,bonuses:{dex:2},languages:["Common","Halfling"],traits:["lucky","brave","halfling-nimbleness"],subraces:{"lightfoot-halfling":{name:"Lightfoot Halfling",bonuses:{cha:1},traits:["naturally-stealthy"]}}},
 human:{name:"Human",size:"medium",speed:30,bonuses:Object.fromEntries(ABIL.map(k=>[k,1])),languages:["Common"],choices:{language:1}},
 tiefling:{name:"Tiefling",size:"medium",speed:30,darkvision:60,bonuses:{int:1,cha:2},languages:["Common","Infernal"],resistances:["fire"],traits:["infernal-legacy"],innateSpells:[{id:"thaumaturgy",level:1},{id:"hellish-rebuke",level:3,slotLevel:2,uses:1,recovery:"long-rest"},{id:"darkness",level:5,slotLevel:2,uses:1,recovery:"long-rest"}],spellAbility:"cha"}
};
// every race with its subraces, as it is written above
function raceData(){return structuredClone(races);}
function resolveRace(selection, options={}) {
 if (!selection || !Object.hasOwn(races,selection.id)) throw new RangeError("Unknown race");
 const r=races[selection.id];
 const s=r.subraces && Object.hasOwn(r.subraces,selection.subraceId) ? r.subraces[selection.subraceId] : null;
 if (r.subraces ? !s : selection.subraceId != null) throw new RangeError("Invalid subrace");
 const requirements={...r.choices,...s?.choices};
 const bonuses={...r.bonuses};
 for(const [k,v] of Object.entries(s?.bonuses||{})) bonuses[k]=(bonuses[k]||0)+v;
 const languages=[...r.languages],skills=[...(r.skills||[]),...(s?.skills||[])],tools=[...(r.tools||[]),...(s?.tools||[])];
 function choose(key,allowed) {
   const values=options[key]??[];
   if(!Array.isArray(values)||values.length!==(requirements[key]||0)||new Set(values).size!==values.length||values.some(v=>!allowed.includes(v))) throw new RangeError("Invalid racial choice: "+key);
   return values;
 }
 for(const k of choose("ability",ABIL.filter(k=>k!=="cha"))) bonuses[k]=(bonuses[k]||0)+1;
 skills.push(...choose("skill",SKILLS.filter(k=>!skills.includes(k))));
 languages.push(...choose("language",LANG.filter(k=>!languages.includes(k))));
 tools.push(...choose("tool",["smiths-tools","brewers-supplies","masons-tools"]));
 const a=choose("ancestry",Object.keys(ancestry))[0];
 // The spell catalog is injected by the caller; no unverified spell is accepted.
 const cantrip=choose("wizardCantrip",Array.isArray(options.allowedWizardCantrips)?options.allowedWizardCantrips:[])[0];
 return structuredClone({id:selection.id,subraceId:selection.subraceId??null,name:s?.name||r.name,size:r.size,speed:r.speed,darkvision:r.darkvision||0,bonuses,languages,skills,tools,weapons:[...(r.weapons||[]),...(s?.weapons||[])],traits:[...(r.traits||[]),...(s?.traits||[])],hpPerLevel:s?.hpPerLevel||0,resistances:[...(r.resistances||[]),...(a?[ancestry[a].damage]:[])],breathWeapon:a?ancestry[a]:null,ancestry:a||null,wizardCantrip:cantrip||null,innateSpells:r.innateSpells||[],spellAbility:cantrip?"int":r.spellAbility||null});
}
function listRaces(){return Object.entries(races).map(([id,r])=>({id,name:r.name,subraces:Object.entries(r.subraces||{}).map(([id,s])=>({id,name:s.name}))}));}
function applyRaceAbilities(base, resolved){
 return Object.fromEntries(ABIL.map(k=>{if(!Number.isInteger(base?.[k])||base[k]<1||base[k]>20)throw new RangeError("Invalid base ability: "+k);return [k,base[k]+(resolved.bonuses[k]||0)];}));
}
module.exports={listRaces,raceData,resolveRace,applyRaceAbilities};
