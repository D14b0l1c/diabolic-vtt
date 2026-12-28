"use strict";
// SRD 5.1 class resource numbers, option lists and starting equipment, as
// structured data; see LICENSE-SRD.md. Names and numbers only, no rules text.
// Cantrips known, spells known and spell slots live in spellcasting-2014.js.
const {classProgress,local}=require("./classes-2014");
const classIds=["barbarian","bard","cleric","druid","fighter","monk","paladin","ranger","rogue","sorcerer","warlock","wizard"];
const srdSubclass={barbarian:"berserker",bard:"lore",cleric:"life",druid:"land",fighter:"champion",monk:"open-hand",paladin:"devotion",ranger:"hunter",rogue:"thief",sorcerer:"draconic-bloodline",warlock:"fiend",wizard:"evocation"};
const slug=s=>s.toLowerCase().replace(/'/g,"").replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"");
// step([[level,value],...],otherwise) -> value of the last entry at or below level.
const step=(pairs,otherwise=0)=>level=>{let v=otherwise;for(const [n,x] of pairs)if(level>=n)v=x;return v;};
function checkClass(id){if(!classIds.includes(id)&&!local(id))throw new RangeError("Unknown class");}
function checkLevel(level){if(!Number.isInteger(level)||level<1||level>20)throw new RangeError("Invalid class level");}

// ---- Per-level resource numbers (class tables and the features they cite).
const twoAttacks=step([[5,2]],1);
const resources={
 barbarian:l=>({rages:step([[1,2],[3,3],[6,4],[12,5],[17,6],[20,"unlimited"]])(l),rageDamage:step([[1,2],[9,3],[16,4]])(l),brutalCriticalDice:step([[9,1],[13,2],[17,3]])(l),fastMovement:l>=5?10:0,attacks:twoAttacks(l)}),
 bard:l=>({bardicInspirationDie:step([[1,6],[5,8],[10,10],[15,12]])(l),bardicInspirationUses:"cha-mod-min-1",bardicInspirationRecovery:l>=5?"short-or-long-rest":"long-rest",songOfRestDie:step([[2,6],[9,8],[13,10],[17,12]],null)(l),expertise:step([[3,2],[10,4]])(l),magicalSecrets:step([[10,2],[14,4],[18,6]])(l),jackOfAllTrades:l>=2}),
 cleric:l=>({channelDivinityUses:step([[2,1],[6,2],[18,3]])(l),channelDivinityRecovery:"short-or-long-rest",destroyUndeadCr:step([[5,0.5],[8,1],[11,2],[14,3],[17,4]],null)(l),divineIntervention:l>=10}),
 druid:l=>({wildShapeUses:l<2?0:l<20?2:"unlimited",wildShapeRecovery:"short-or-long-rest",wildShapeMaxCr:step([[2,0.25],[4,0.5],[8,1]],null)(l),wildShapeLimits:l<2?[]:l<4?["no-flying-speed","no-swimming-speed"]:l<8?["no-flying-speed"]:[],wildShapeHours:l<2?0:Math.floor(l/2)}),
 fighter:l=>({fightingStyles:1,secondWindUses:1,actionSurgeUses:step([[2,1],[17,2]])(l),indomitableUses:step([[9,1],[13,2],[17,3]])(l),attacks:step([[5,2],[11,3],[20,4]],1)(l)}),
 monk:l=>({martialArtsDie:step([[1,4],[5,6],[11,8],[17,10]])(l),kiPoints:l<2?0:l,unarmoredMovement:step([[2,10],[6,15],[10,20],[14,25],[18,30]])(l),attacks:twoAttacks(l)}),
 paladin:l=>({layOnHandsPool:l*5,divineSenseUses:"1+cha-mod",fightingStyles:l>=2?1:0,channelDivinityUses:l>=3?1:0,channelDivinityRecovery:"short-or-long-rest",auraRange:step([[6,10],[18,30]])(l),improvedDivineSmite:l>=11,cleansingTouchUses:l>=14?"cha-mod-min-1":0,attacks:twoAttacks(l)}),
 ranger:l=>({favoredEnemies:step([[1,1],[6,2],[14,3]])(l),favoredTerrains:step([[1,1],[6,2],[10,3]])(l),fightingStyles:l>=2?1:0,attacks:twoAttacks(l)}),
 rogue:l=>({sneakAttackDice:Math.ceil(l/2),expertise:step([[1,2],[6,4]])(l)}),
 sorcerer:l=>({sorceryPoints:l<2?0:l,metamagicKnown:step([[3,2],[10,3],[17,4]])(l),slotCreationCost:l<2?null:{1:2,2:3,3:5,4:6,5:7}}),
 warlock:l=>{const p=classProgress("warlock",l).pactSlots;return {pactSlots:p.count,pactSlotLevel:p.slotLevel,pactSlotRecovery:p.recovery,invocationsKnown:step([[2,2],[5,3],[7,4],[9,5],[12,6],[15,7],[18,8]])(l),pactBoon:l>=3,mysticArcanum:[6,7,8,9].filter((s,i)=>l>=11+2*i)};},
 wizard:l=>({arcaneRecoveryLevels:Math.ceil(l/2),arcaneRecoveryMaxSlotLevel:5,spellbookSpells:6+2*(l-1),spellMastery:l>=18,signatureSpells:l>=20?2:0})
};
// Numbers that come from the one SRD subclass of a class.
const subclassResources={
 "cleric:life":l=>({preserveLifePool:l>=2?l*5:0,divineStrikeDice:step([[8,1],[14,2]])(l)}),
 "druid:land":l=>({naturalRecoveryLevels:l>=2?Math.ceil(l/2):0,naturalRecoveryMaxSlotLevel:5}),
 "fighter:champion":l=>({criticalRange:step([[3,19],[15,18]],20)(l),fightingStyles:l>=10?2:1}),
 "monk:open-hand":l=>({wholenessOfBodyHeal:l>=6?l*3:0}),
 "paladin:devotion":l=>({auraOfDevotionRange:step([[7,10],[18,30]])(l)}),
 "sorcerer:draconic-bloodline":()=>({hpPerLevel:1})
};
function classResources(classId,level,subclassId=null){
 checkClass(classId);checkLevel(level);
 const extra=subclassResources[classId+":"+subclassId];
 return structuredClone({classId,level,...(local(classId)?{}:resources[classId](level)),...(extra?extra(level):{})});
}

// ---- Option lists. Every entry: id, name, level (class level it opens at).
const named=(names,level,more={})=>names.split("|").map(name=>({id:slug(name),name,level,...more}));
const styleClasses={archery:"fighter ranger",defense:"fighter paladin ranger",dueling:"fighter paladin ranger","great-weapon-fighting":"fighter paladin",protection:"fighter paladin","two-weapon-fighting":"fighter ranger"};
const styleLevel={fighter:1,paladin:2,ranger:2};
// Metamagic: sorcery point cost.
const metamagic=[["Careful Spell",1],["Distant Spell",1],["Empowered Spell",1],["Extended Spell",1],["Heightened Spell",3],["Quickened Spell",2],["Subtle Spell",1],["Twinned Spell","spell-level"]];
// Invocations: name, warlock level, pact boon, needs eldritch blast, spell used.
const invocations=[
 ["Agonizing Blast",0,null,1],["Armor of Shadows",0,null,0,"mage-armor"],["Ascendant Step",9,null,0,"levitate"],["Beast Speech",0,null,0,"speak-with-animals"],
 ["Beguiling Influence"],["Bewitching Whispers",7,null,0,"compulsion"],["Book of Ancient Secrets",0,"tome"],["Chains of Carceri",15,"chain",0,"hold-monster"],
 ["Devil's Sight"],["Dreadful Word",7,null,0,"confusion"],["Eldritch Sight",0,null,0,"detect-magic"],["Eldritch Spear",0,null,1],
 ["Eyes of the Rune Keeper"],["Fiendish Vigor",0,null,0,"false-life"],["Gaze of Two Minds"],["Lifedrinker",12,"blade"],
 ["Mask of Many Faces",0,null,0,"disguise-self"],["Master of Myriad Forms",15,null,0,"alter-self"],["Minions of Chaos",9,null,0,"conjure-elemental"],["Mire the Mind",5,null,0,"slow"],
 ["Misty Visions",0,null,0,"silent-image"],["One with Shadows",5],["Otherworldly Leap",9,null,0,"jump"],["Repelling Blast",0,null,1],
 ["Sculptor of Flesh",7,null,0,"polymorph"],["Sign of Ill Omen",5,null,0,"bestow-curse"],["Thief of Five Fates",0,null,0,"bane"],["Thirsting Blade",5,"blade"],
 ["Visions of Distant Realms",15,null,0,"arcane-eye"],["Voice of the Chain Master",0,"chain"],["Whispers of the Grave",9,null,0,"speak-with-dead"],["Witch Sight",15]
];
const boons=[["chain","Pact of the Chain",{spells:["find-familiar"]}],["blade","Pact of the Blade",{}],["tome","Pact of the Tome",{choices:[{kind:"cantrip",count:3,from:"any-class"}]}]];
// Circle of the Land: circle spells at druid levels 3, 5, 7 and 9.
const lands={
 arctic:"hold-person spike-growth|sleet-storm slow|freedom-of-movement ice-storm|commune-with-nature cone-of-cold",
 coast:"mirror-image misty-step|water-breathing water-walk|control-water freedom-of-movement|conjure-elemental scrying",
 desert:"blur silence|create-food-and-water protection-from-energy|blight hallucinatory-terrain|insect-plague wall-of-stone",
 forest:"barkskin spider-climb|call-lightning plant-growth|divination freedom-of-movement|commune-with-nature tree-stride",
 grassland:"invisibility pass-without-trace|daylight haste|divination freedom-of-movement|dream insect-plague",
 mountain:"spider-climb spike-growth|lightning-bolt meld-into-stone|stone-shape stoneskin|passwall wall-of-stone",
 swamp:"acid-arrow darkness|water-walk stinking-cloud|freedom-of-movement locate-creature|insect-plague scrying"
};
const landSpells=id=>Object.fromEntries(lands[id].split("|").map((s,i)=>[3+2*i,s.split(" ")]));
const title=id=>id[0].toUpperCase()+id.slice(1);
const enemies="Aberrations|Beasts|Celestials|Constructs|Dragons|Elementals|Fey|Fiends|Giants|Monstrosities|Oozes|Plants|Undead";
const ancestors={black:"acid",blue:"lightning",brass:"fire",bronze:"lightning",copper:"acid",gold:"fire",green:"poison",red:"fire",silver:"cold",white:"cold"};
const lists={
 "fighting-style":c=>{
  if(c.classId!=null&&!Object.hasOwn(styleLevel,c.classId))throw new RangeError("Class has no fighting styles");
  return named("Archery|Defense|Dueling|Great Weapon Fighting|Protection|Two-Weapon Fighting",1).map(e=>({...e,classes:styleClasses[e.id].split(" ")})).filter(e=>c.classId==null||e.classes.includes(c.classId)).map(e=>({...e,level:c.classId==null?Math.min(...e.classes.map(k=>styleLevel[k])):styleLevel[c.classId]}));
 },
 metamagic:()=>metamagic.map(([name,cost])=>({id:slug(name),name,level:3,cost})),
 "eldritch-invocation":()=>invocations.map(([name,level=0,pactBoon=null,blast=0,spell=null])=>({id:slug(name),name,level:Math.max(2,level),prerequisites:{level:level||null,pactBoon,cantrip:blast?"eldritch-blast":null},spell,...(name==="Book of Ancient Secrets"?{choices:[{kind:"ritual-spell",count:2,spellLevel:1,from:"any-class"}]}:{})})),
 "pact-boon":()=>boons.map(([id,name,more])=>({id,name,level:3,...more})),
 land:()=>Object.keys(lands).map(id=>({id,name:title(id),level:3,spells:landSpells(id)})),
 "hunters-prey":()=>named("Colossus Slayer|Giant Killer|Horde Breaker",3),
 "defensive-tactics":()=>named("Escape the Horde|Multiattack Defense|Steel Will",7),
 multiattack:()=>named("Volley|Whirlwind Attack",11),
 "superior-hunters-defense":()=>named("Evasion|Stand Against the Tide|Uncanny Dodge",15),
 // Humanoids are picked as two races instead of one creature type.
 "favored-enemy":()=>[...named(enemies,1),{id:"humanoids",name:"Humanoids (two races)",level:1,pick:{count:2,of:"humanoid-race"}}],
 "favored-terrain":()=>Object.keys(lands).map(id=>({id,name:title(id),level:1})),
 "dragon-ancestor":()=>Object.entries(ancestors).map(([id,damage])=>({id,name:title(id),level:1,damage}))
};
const optionKinds=Object.keys(lists);
// context: {classId, level, pactBoon, cantrips, taken}. A numeric level turns
// on eligibility filtering: entries above that class level, and invocations
// whose pact boon or cantrip prerequisite is not in the context, are dropped.
// Ids in `taken` are always dropped (no option can be taken twice).
function optionList(kind,context={}){
 if(!Object.hasOwn(lists,kind))throw new RangeError("Unknown option kind");
 if(!context||typeof context!=="object")throw new TypeError("Invalid option context");
 let out=lists[kind](context);
 if(context.level!=null){
  checkLevel(context.level);
  const cantrips=Array.isArray(context.cantrips)?context.cantrips:[];
  out=out.filter(e=>e.level<=context.level&&(!e.prerequisites||((!e.prerequisites.pactBoon||e.prerequisites.pactBoon===context.pactBoon)&&(!e.prerequisites.cantrip||cantrips.includes(e.prerequisites.cantrip)))));
 }
 if(context.taken!=null){
  if(!Array.isArray(context.taken))throw new TypeError("Invalid taken list");
  out=out.filter(e=>!context.taken.includes(e.id));
 }
 return structuredClone(out);
}

// ---- Spells granted by the SRD subclasses, keyed by class level.
const grantedSpells={
 "cleric:life":["always-prepared",{1:"bless cure-wounds",3:"lesser-restoration spiritual-weapon",5:"beacon-of-hope revivify",7:"death-ward guardian-of-faith",9:"mass-cure-wounds raise-dead"}],
 "paladin:devotion":["always-prepared",{3:"protection-from-evil-and-good sanctuary",5:"lesser-restoration zone-of-truth",9:"beacon-of-hope dispel-magic",13:"freedom-of-movement guardian-of-faith",17:"commune flame-strike"}],
 // Listed by spell level 1-5 in the SRD; a pact slot of that level arrives at
 // warlock level 1, 3, 5, 7, 9. These join the list to pick from, no more.
 "warlock:fiend":["expanded-list",{1:"burning-hands command",3:"blindness-deafness scorching-ray",5:"fireball stinking-cloud",7:"fire-shield wall-of-fire",9:"flame-strike hallow"}]
};
function subclassSpells(classId,subclassId,level=20,choice=null){
 checkClass(classId);checkLevel(level);
 let mode,table;
 if(classId==="druid"&&subclassId==="land"){
  if(!Object.hasOwn(lands,choice))throw new RangeError("Unknown land");
  mode="always-prepared";table=landSpells(choice);
 }else{
  const g=grantedSpells[classId+":"+subclassId];
  if(!g)return null;
  mode=g[0];table=Object.fromEntries(Object.entries(g[1]).map(([n,s])=>[n,s.split(" ")]));
 }
 const spells=Object.entries(table).flatMap(([n,ids])=>ids.map(id=>({id,classLevel:Number(n),...(mode==="expanded-list"?{spellLevel:(Number(n)+1)/2}:{})}))).filter(s=>s.classLevel<=level);
 return {classId,subclassId,mode,spells};
}

// ---- Choices that fall due on reaching exactly this class level. `kind`
// names an optionList kind where one exists; expertise, skill, language,
// cantrip and spell are free picks described by `from`. Skill, tool, subclass
// and ability score choices stay in classes-2014.js; spells learned per level
// stay in spellcasting-2014.js.
const pick=(kind,count,feature,more={})=>({kind,count,feature,...more});
const enemyPick=[pick("favored-enemy",1,"Favored Enemy"),pick("language",1,"Favored Enemy",{from:"favored-enemy"})];
const terrainPick=pick("favored-terrain",1,"Natural Explorer");
const secrets=f=>pick("spell",2,f,{from:"any-class"});
const invocationPick=n=>pick("eldritch-invocation",n,"Eldritch Invocations");
const arcanum=n=>pick("spell",1,"Mystic Arcanum",{from:"warlock",spellLevel:n});
const due={
 bard:{3:[pick("expertise",2,"Expertise",{from:["skill-proficiency"]})],10:[pick("expertise",2,"Expertise",{from:["skill-proficiency"]}),secrets("Magical Secrets")],14:[secrets("Magical Secrets")],18:[secrets("Magical Secrets")]},
 fighter:{1:[pick("fighting-style",1,"Fighting Style")]},
 paladin:{2:[pick("fighting-style",1,"Fighting Style")]},
 ranger:{1:[...enemyPick,terrainPick],2:[pick("fighting-style",1,"Fighting Style")],6:[...enemyPick,terrainPick],10:[terrainPick],14:[...enemyPick]},
 rogue:{1:[pick("expertise",2,"Expertise",{from:["skill-proficiency","thieves-tools"]})],6:[pick("expertise",2,"Expertise",{from:["skill-proficiency","thieves-tools"]})]},
 sorcerer:{3:[pick("metamagic",2,"Metamagic")],10:[pick("metamagic",1,"Metamagic")],17:[pick("metamagic",1,"Metamagic")]},
 warlock:{2:[invocationPick(2)],3:[pick("pact-boon",1,"Pact Boon")],5:[invocationPick(1)],7:[invocationPick(1)],9:[invocationPick(1)],11:[arcanum(6)],12:[invocationPick(1)],13:[arcanum(7)],15:[invocationPick(1),arcanum(8)],17:[arcanum(9)],18:[invocationPick(1)]},
 wizard:{18:[pick("spell",1,"Spell Mastery",{from:"spellbook",spellLevel:1}),pick("spell",1,"Spell Mastery",{from:"spellbook",spellLevel:2})],20:[pick("spell",2,"Signature Spells",{from:"spellbook",spellLevel:3})]},
 "bard:lore":{3:[pick("skill",3,"Bonus Proficiencies",{from:"any"})],6:[secrets("Additional Magical Secrets")]},
 "druid:land":{2:[pick("cantrip",1,"Bonus Cantrip",{from:"druid"})],3:[pick("land",1,"Circle Spells")]},
 "fighter:champion":{10:[pick("fighting-style",1,"Additional Fighting Style")]},
 "ranger:hunter":{3:[pick("hunters-prey",1,"Hunter's Prey")],7:[pick("defensive-tactics",1,"Defensive Tactics")],11:[pick("multiattack",1,"Multiattack")],15:[pick("superior-hunters-defense",1,"Superior Hunter's Defense")]},
 "sorcerer:draconic-bloodline":{1:[pick("dragon-ancestor",1,"Dragon Ancestor")]}
};
// A subclass id that is not the class's SRD subclass adds nothing here.
function optionsDueAt(classId,level,subclassId=null){
 checkClass(classId);checkLevel(level);
 return structuredClone([...(due[classId]?.[level]||[]),...(due[classId+":"+subclassId]?.[level]||[])]);
}

// ---- Starting equipment. One string per SRD bullet: options split by "|",
// items by "+", "N*" is a quantity, "@" a category token, a trailing "?"
// marks an option the SRD offers only if proficient, "=" a fixed grant.
const packIds=["burglars-pack","diplomats-pack","dungeoneers-pack","entertainers-pack","explorers-pack","priests-pack","scholars-pack"];
const equipmentCategories={
 "simple-weapon":{catalog:"weapons",match:{category:"simple"}},
 "simple-melee-weapon":{catalog:"weapons",match:{category:"simple",kind:"melee"}},
 "martial-weapon":{catalog:"weapons",match:{category:"martial"}},
 "martial-melee-weapon":{catalog:"weapons",match:{category:"martial",kind:"melee"}},
 "musical-instrument":{catalog:"tools",match:{group:"Musical instrument"}},
 "arcane-focus":{catalog:"gear",match:{group:"Arcane focus"}},
 "druidic-focus":{catalog:"gear",match:{group:"Druidic focus"}},
 "holy-symbol":{catalog:"gear",match:{group:"Holy symbol"}}
};
const bolts="crossbow-light+ammunition-crossbow-bolts-20",martial="@martial-weapon+shield|2*@martial-weapon",focus="component-pouch|@arcane-focus";
const equipment={
 barbarian:["greataxe|@martial-melee-weapon","2*handaxe|@simple-weapon","=explorers-pack+4*javelin"],
 bard:["rapier|longsword|@simple-weapon","diplomats-pack|entertainers-pack","lute|@musical-instrument","=leather+dagger"],
 cleric:["mace|warhammer?","scale-mail|leather|chain-mail?",bolts+"|@simple-weapon","priests-pack|explorers-pack","=shield+@holy-symbol"],
 druid:["shield|@simple-weapon","scimitar|@simple-melee-weapon","=leather+explorers-pack+@druidic-focus"],
 fighter:["chain-mail|leather+longbow+ammunition-arrows-20",martial,bolts+"|2*handaxe","dungeoneers-pack|explorers-pack"],
 monk:["shortsword|@simple-weapon","dungeoneers-pack|explorers-pack","=10*dart"],
 paladin:[martial,"5*javelin|@simple-melee-weapon","priests-pack|explorers-pack","=chain-mail+@holy-symbol"],
 ranger:["scale-mail|leather","2*shortsword|2*@simple-melee-weapon","dungeoneers-pack|explorers-pack","=longbow+quiver+ammunition-arrows-20"],
 rogue:["rapier|shortsword","shortbow+quiver+ammunition-arrows-20|shortsword","burglars-pack|dungeoneers-pack|explorers-pack","=leather+2*dagger+thieves-tools"],
 sorcerer:[bolts+"|@simple-weapon",focus,"dungeoneers-pack|explorers-pack","=2*dagger"],
 warlock:[bolts+"|@simple-weapon",focus,"scholars-pack|dungeoneers-pack","=leather+@simple-weapon+2*dagger"],
 wizard:["quarterstaff|dagger",focus,"scholars-pack|explorers-pack","=spellbook"]
};
function parseItems(text){
 return text.split("+").map(t=>{
  const m=/^(?:(\d+)\*)?(@?)(.+)$/.exec(t), qty=m[1]?Number(m[1]):1;
  return m[2]?{category:m[3],qty}:{id:m[3],qty};
 });
}
// startingGold is null: the SRD 5.1 gives no gold alternative for classes.
function startingEquipment(classId){
 checkClass(classId);
 const choices=[],fixed=[],own=local(classId);
 if(own)return {classId,choices,fixed:(own.gear||[]).map(g=>({id:g.id.split(":").pop(),qty:g.quantity})),startingGold:null};
 for(const line of equipment[classId]){
  if(line[0]==="=")fixed.push(...parseItems(line.slice(1)));
  else choices.push({options:line.split("|").map((o,i)=>{const p=o.endsWith("?");return {key:"abc"[i],items:parseItems(p?o.slice(0,-1):o),ifProficient:p};})});
 }
 return {classId,choices,fixed,startingGold:null};
}
module.exports={classResources,optionList,optionKinds,optionsDueAt,subclassSpells,startingEquipment,equipmentCategories,packIds,srdSubclasses:srdSubclass};
