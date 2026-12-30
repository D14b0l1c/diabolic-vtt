"use strict";
// SRD 5.1 class mechanics, represented as original structured data.
// Attribution: LICENSE-SRD.md. Feature labels are not executable effects.
// A class made at home is known here only inside within(build, ...): homebrew-class.js.
const Homebrew=require("./homebrew-class");
const asi=[4,8,12,16,19];
const allSkills=["Acrobatics","Animal Handling","Arcana","Athletics","Deception","History","Insight","Intimidation","Investigation","Medicine","Nature","Perception","Performance","Persuasion","Religion","Sleight of Hand","Stealth","Survival"];
// Entries: hit die, saves, armor, weapons, skill count/options, subclass
// unlocks, spellcasting classification and ability, ASI levels.
const specs={
 barbarian:[12,"str con","light medium shields","simple martial",2,"Animal Handling|Athletics|Intimidation|Nature|Perception|Survival",[3,6,10,14],"none",null,asi],
 bard:[8,"dex cha","light","simple crossbow-hand longsword rapier shortsword",3,allSkills,[3,6,14],"full","cha",asi],
 cleric:[8,"wis cha","light medium shields","simple",2,"History|Insight|Medicine|Persuasion|Religion",[1,2,6,8,17],"full","wis",asi],
 druid:[8,"int wis","light medium shields","club dagger dart javelin mace quarterstaff scimitar sickle sling spear",2,"Arcana|Animal Handling|Insight|Medicine|Nature|Perception|Religion|Survival",[2,6,10,14],"full","wis",asi],
 fighter:[10,"str con","light medium heavy shields","simple martial",2,"Acrobatics|Animal Handling|Athletics|History|Insight|Intimidation|Perception|Survival",[3,7,10,15,18],"none",null,[4,6,8,12,14,16,19]],
 monk:[8,"str dex","","simple shortsword",2,"Acrobatics|Athletics|History|Insight|Religion|Stealth",[3,6,11,17],"none",null,asi],
 paladin:[10,"wis cha","light medium heavy shields","simple martial",2,"Athletics|Insight|Intimidation|Medicine|Persuasion|Religion",[3,7,15,20],"half","cha",asi],
 ranger:[10,"str dex","light medium shields","simple martial",3,"Animal Handling|Athletics|Insight|Investigation|Nature|Perception|Stealth|Survival",[3,7,11,15],"half","wis",asi],
 rogue:[8,"dex int","light","simple crossbow-hand longsword rapier shortsword",4,"Acrobatics|Athletics|Deception|Insight|Intimidation|Investigation|Perception|Performance|Persuasion|Sleight of Hand|Stealth",[3,9,13,17],"none",null,[4,8,10,12,16,19]],
 sorcerer:[6,"con cha","","dagger dart sling quarterstaff crossbow-light",2,"Arcana|Deception|Insight|Intimidation|Persuasion|Religion",[1,6,14,18],"full","cha",asi],
 warlock:[8,"wis cha","light","simple",2,"Arcana|Deception|History|Intimidation|Investigation|Nature|Religion",[1,6,10,14],"pact","cha",asi],
 wizard:[6,"int wis","","dagger dart sling quarterstaff crossbow-light",2,"Arcana|History|Insight|Investigation|Medicine|Religion",[2,6,10,14],"full","int",asi]
};
const features={
 barbarian:{1:"Rage|Unarmored Defense",2:"Reckless Attack|Danger Sense",5:"Extra Attack|Fast Movement",7:"Feral Instinct",9:"Brutal Critical",11:"Relentless Rage",13:"Brutal Critical improvement",15:"Persistent Rage",17:"Brutal Critical improvement",18:"Indomitable Might",20:"Primal Champion"},
 bard:{1:"Spellcasting|Bardic Inspiration",2:"Jack of All Trades|Song of Rest",3:"Expertise",5:"Bardic Inspiration improvement|Font of Inspiration",6:"Countercharm",9:"Song of Rest improvement",10:"Bardic Inspiration improvement|Expertise|Magical Secrets",13:"Song of Rest improvement",14:"Magical Secrets",15:"Bardic Inspiration improvement",17:"Song of Rest improvement",18:"Magical Secrets",20:"Superior Inspiration"},
 cleric:{1:"Spellcasting",2:"Channel Divinity|Turn Undead",5:"Destroy Undead",6:"Channel Divinity improvement",8:"Destroy Undead improvement",10:"Divine Intervention",11:"Destroy Undead improvement",14:"Destroy Undead improvement",17:"Destroy Undead improvement",18:"Channel Divinity improvement",20:"Divine Intervention improvement"},
 druid:{1:"Druidic|Spellcasting",2:"Wild Shape",4:"Wild Shape improvement",8:"Wild Shape improvement",18:"Timeless Body|Beast Spells",20:"Archdruid"},
 fighter:{1:"Fighting Style|Second Wind",2:"Action Surge",5:"Extra Attack",9:"Indomitable",11:"Extra Attack improvement",13:"Indomitable improvement",17:"Action Surge improvement|Indomitable improvement",20:"Extra Attack improvement"},
 monk:{1:"Unarmored Defense|Martial Arts",2:"Ki|Unarmored Movement",3:"Deflect Missiles",4:"Slow Fall",5:"Extra Attack|Stunning Strike",6:"Ki-Empowered Strikes",7:"Evasion|Stillness of Mind",9:"Unarmored Movement improvement",10:"Purity of Body",13:"Tongue of the Sun and Moon",14:"Diamond Soul",15:"Timeless Body",18:"Empty Body",20:"Perfect Self"},
 paladin:{1:"Divine Sense|Lay on Hands",2:"Fighting Style|Spellcasting|Divine Smite",3:"Divine Health",5:"Extra Attack",6:"Aura of Protection",10:"Aura of Courage",11:"Improved Divine Smite",14:"Cleansing Touch",18:"Aura improvements"},
 ranger:{1:"Favored Enemy|Natural Explorer",2:"Fighting Style|Spellcasting",3:"Primeval Awareness",5:"Extra Attack",6:"Favored Enemy improvement|Natural Explorer improvement",8:"Land's Stride",10:"Natural Explorer improvement|Hide in Plain Sight",14:"Favored Enemy improvement|Vanish",18:"Feral Senses",20:"Foe Slayer"},
 rogue:{1:"Expertise|Sneak Attack|Thieves' Cant",2:"Cunning Action",5:"Uncanny Dodge",6:"Expertise",7:"Evasion",11:"Reliable Talent",14:"Blindsense",15:"Slippery Mind",18:"Elusive",20:"Stroke of Luck"},
 sorcerer:{1:"Spellcasting",2:"Font of Magic",3:"Metamagic",10:"Metamagic improvement",17:"Metamagic improvement",20:"Sorcerous Restoration"},
 warlock:{1:"Pact Magic",2:"Eldritch Invocations",3:"Pact Boon",11:"Mystic Arcanum (6th)",13:"Mystic Arcanum (7th)",15:"Mystic Arcanum (8th)",17:"Mystic Arcanum (9th)",20:"Eldritch Master"},
 wizard:{1:"Spellcasting|Arcane Recovery",18:"Spell Mastery",20:"Signature Spells"}
};
const fullSlots=[[],[2],[3],[4,2],[4,3],[4,3,2],[4,3,3],[4,3,3,1],[4,3,3,2],[4,3,3,3,1],[4,3,3,3,2],[4,3,3,3,2,1],[4,3,3,3,2,1],[4,3,3,3,2,1,1],[4,3,3,3,2,1,1],[4,3,3,3,2,1,1,1],[4,3,3,3,2,1,1,1],[4,3,3,3,2,1,1,1,1],[4,3,3,3,3,1,1,1,1],[4,3,3,3,3,2,1,1,1],[4,3,3,3,3,2,2,1,1]];
const halfSlots=[[],[],[2],[3],[3],[4,2],[4,2],[4,3],[4,3],[4,3,2],[4,3,2],[4,3,3],[4,3,3],[4,3,3,1],[4,3,3,1],[4,3,3,2],[4,3,3,2],[4,3,3,3,1],[4,3,3,3,1],[4,3,3,3,2],[4,3,3,3,2]];
function getClass(id){
 const own=Homebrew.local(id);if(own)return Homebrew.record(own);
 if(!Object.hasOwn(specs,id))throw new RangeError("Unknown class");
 const [hitDie,saves,armor,weapons,skillCount,skills,subclassLevels,casting,spellAbility,asiLevels]=specs[id];
 const words=s=>s?s.split(" "):[];
 return structuredClone({id,name:id[0].toUpperCase()+id.slice(1),hitDie,averageHp:hitDie/2+1,saves:words(saves),armor:words(armor),weapons:words(weapons),skillCount,skills:Array.isArray(skills)?skills:skills.split("|"),subclassLevels,casting,spellAbility,asiLevels,
 tools:id==="rogue"?["thieves-tools"]:id==="druid"?["herbalism-kit"]:[],
 toolChoice:id==="bard"?{count:3,category:"musical-instrument"}:id==="monk"?{count:1,category:"artisan-tool-or-musical-instrument"}:null,
 restrictions:id==="druid"?["nonmetal-armor-and-shields"]:[]});
}
function classProgress(id,level){
 if(!Number.isInteger(level)||level<1||level>20)throw new RangeError("Invalid class level");
 const c=getClass(id),own=Homebrew.local(id),names=own?Homebrew.byLevel(own.featuresByLevel):null;
 const progression=Array.from({length:level},(_,i)=>{
 const n=i+1;return {level:n,features:names?names[n]||[]:(features[id][n]||"").split("|").filter(Boolean),asi:c.asiLevels.includes(n),subclassFeature:c.subclassLevels.includes(n),subclassChoice:n===c.subclassLevels[0]};
 });
 const slots=c.casting==="full"?fullSlots[level]:c.casting==="half"?halfSlots[level]:[];
 const pact=c.casting==="pact"?{count:level===1?1:level<11?2:level<17?3:4,slotLevel:Math.min(5,Math.ceil(level/2)),recovery:"short-or-long-rest"}:null;
 return {...c,level,progression,spellSlots:[...slots],pactSlots:pact};
}
function listClasses(){return Object.keys(specs).map(getClass);}
const isClass=id=>typeof id==="string"&&(Object.hasOwn(specs,id)||!!Homebrew.local(id));
module.exports={getClass,listClasses,classProgress,isClass,within:Homebrew.within,local:Homebrew.local,fromEntry:Homebrew.fromEntry};
