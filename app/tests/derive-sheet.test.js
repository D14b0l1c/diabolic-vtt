"use strict";
// Expected numbers in this file were worked out by hand from the SRD 5.1 and
// are written as literals; none is copied from the module's output.
const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const vm=require("node:vm");
const {deriveSheet,deriveLevelUp,toLegacySheet,effectTemplates}=require("../engine/derive-sheet");
const {baseMaxHp}=require("../engine/multiclass-2014");
const {createLedger,applyEffect}=require("../engine/effects");
const srd=f=>require("../catalogs/srd-5.1/"+f);
const catalogs={weapons:srd("weapons.json"),armor:srd("armor.json"),gear:srd("gear.json"),tools:srd("tools.json"),packs:srd("packs.json"),magicItems:srd("magic-items.json"),spells:srd("spells.json"),feats:srd("feats.json"),conditions:srd("conditions.json")};

// levels("fighter",5,{4:{asi:{str:2}}}) -> five fighter entries, extras by class level.
const levels=(classId,n,extra={})=>Array.from({length:n},(_,i)=>({classId,...(extra[i+1]||{})}));
const build=(over={})=>({version:1,ruleset:"5e-2014",race:{id:"human",choices:{language:["Elvish"]}},backgroundId:"acolyte",background:{languages:["Giant","Dwarvish"]},baseAbilities:{str:10,dex:10,con:10,int:10,wis:10,cha:10},advancement:levels("fighter",1),subclasses:{},...over});
const built=new WeakMap(); // derived sheet -> the build it came from, for atHeld
const derive=(b,options)=>{const s=deriveSheet(b,catalogs,options);built.set(s,b);return s;};
// Dotted path; inside attacks, features and spells a segment matches name or id.
function at(sheet,dotted){
 let v=sheet;
 for(const key of dotted.split(".")){
  if(Array.isArray(v))v=v.find(x=>x.name===key||x.id===key);
  else v=v==null?undefined:v[key];
 }
 return v;
}
function check(sheet,expected){
 for(const [key,value] of Object.entries(expected))assert.deepEqual(atHeld(sheet,key),value,key);
}
const codes=sheet=>sheet.warnings.map(w=>w.code);
// A hero has two hands (derive-sheet.js, fitHands): a build holds what fits and carries the rest. An attack line of a weapon
// the build carries (or of a versatile weapon held in both hands) is read with that weapon taken in hand and every other
// weapon and shield put away, the way a player switches weapons in the builder.
function grip(b,name){
 const s=deriveSheet(b,catalogs);
 const equipment=b.equipment.map((e,i)=>{
  const x=typeof e==="string"?{id:e}:{...e},d=s.equipment[i];
  if(d.kind==="weapon"||d.kind==="shield"){if(d.name===name)delete x.equipped;else x.equipped=false;}
  return x;
 });
 return derive({...b,equipment});
}
function atHeld(sheet,key){
 const m=/^attacks\.(.+)\.[^.]+$/.exec(key),b=built.get(sheet);
 if(!m||!b||atHeld(sheet,"attacks."+m[1])!==undefined)return at(sheet,key);
 const name=m[1].replace(/ \(two-handed\)$/,"");
 return sheet.equipment.some(e=>e.name===name&&e.kind==="weapon")?at(grip(b,name),key):undefined;
}

// ---------------------------------------------------------------- one hero per class
const heroes={
 // Half-orc: STR 17, DEX 14, CON 14, WIS 12. No armour.
 barbarian:n=>build({race:{id:"half-orc"},baseAbilities:{str:15,dex:14,con:13,int:8,wis:12,cha:10},
  advancement:levels("barbarian",n,{4:{asi:{str:1,con:1}},8:{asi:{str:2}}}),subclasses:n>=3?{barbarian:"berserker"}:{},
  choices:{skills:{barbarian:["Athletics","Perception"]}},equipment:["greataxe",{id:"handaxe",quantity:2,equipped:false},{id:"javelin",equipped:false}]}),
 // Half-elf: DEX 15, CON 14, CHA 17.
 bard:n=>build({race:{id:"half-elf",choices:{ability:["dex","con"],skill:["Perception","Stealth"],language:["Dwarvish"]}},baseAbilities:{str:8,dex:14,con:13,int:12,wis:10,cha:15},
  advancement:levels("bard",n,{4:{asi:{cha:2}},8:{asi:{cha:1,dex:1}}}),subclasses:n>=3?{bard:"lore"}:{},
  choices:{skills:{bard:["Deception","Performance","Persuasion"]},tools:{bard:["lute","flute","drum"]},options:n>=3?{bard:{expertise:n>=10?["Persuasion","Deception","Perception","Stealth"]:["Persuasion","Deception"],skill:["Arcana","History","Nature"]}}:{}},
  equipment:["leather","rapier","dagger"],spells:["vicious-mockery","light","cure-wounds","healing-word","thunderwave","charm-person"]}),
 // Hill dwarf: CON 15, WIS 16. Chain mail and shield through the Life domain.
 cleric:n=>build({race:{id:"dwarf",subraceId:"hill-dwarf",choices:{tool:["smiths-tools"]}},baseAbilities:{str:14,dex:8,con:13,int:10,wis:15,cha:12},
  advancement:levels("cleric",n,{4:{asi:{wis:2}},8:{asi:{wis:2}}}),subclasses:{cleric:"life"},
  choices:{skills:{cleric:["Medicine","Persuasion"]}},equipment:["chain-mail","shield","mace"],spells:["sacred-flame","guidance","light",{id:"guiding-bolt",prepared:true}]}),
 // High elf: DEX 16, INT 13. Circle of the Land (forest).
 druid:n=>build({race:{id:"elf",subraceId:"high-elf",choices:{language:["Sylvan"],wizardCantrip:["fire-bolt"]}},baseAbilities:{str:8,dex:14,con:13,int:12,wis:15,cha:10},
  advancement:levels("druid",n,{4:{asi:{wis:1,con:1}},8:{asi:{wis:2}}}),subclasses:n>=2?{druid:"land"}:{},
  choices:{skills:{druid:["Nature","Survival"]},options:n>=3?{druid:{land:["forest"]}}:{}},equipment:["leather","shield","scimitar"],spells:["produce-flame","druidcraft"]}),
 // Human: STR 16, DEX 14, CON 15, INT 9, WIS 13, CHA 11. Champion.
 fighter:n=>build({baseAbilities:{str:15,dex:13,con:14,int:8,wis:12,cha:10},
  advancement:levels("fighter",n,{4:{asi:{str:2}},6:{asi:{str:2}},8:{asi:{con:1,wis:1}}}),subclasses:n>=3?{fighter:"champion"}:{},
  choices:{skills:{fighter:["Athletics","Intimidation"]},options:{fighter:{"fighting-style":n>=10?["dueling","defense"]:["dueling"]}}},equipment:["chain-mail","shield","longsword",{id:"longbow",equipped:false}]}),
 // Lightfoot halfling: DEX 17, CHA 9. Way of the Open Hand.
 monk:n=>build({race:{id:"halfling",subraceId:"lightfoot-halfling"},baseAbilities:{str:12,dex:15,con:13,int:10,wis:14,cha:8},
  advancement:levels("monk",n,{4:{asi:{dex:1,wis:1}},8:{asi:{dex:2}}}),subclasses:n>=3?{monk:"open-hand"}:{},
  choices:{skills:{monk:["Acrobatics","Stealth"]},tools:{monk:["flute"]}},equipment:["shortsword","quarterstaff",{id:"dart",quantity:10,equipped:false}]}),
 // Red dragonborn: STR 17, CHA 15. Oath of Devotion.
 paladin:n=>build({race:{id:"dragonborn",choices:{ancestry:["red"]}},baseAbilities:{str:15,dex:10,con:13,int:8,wis:12,cha:14},
  advancement:levels("paladin",n,{4:{asi:{str:1,cha:1}},8:{asi:{str:2}}}),subclasses:n>=3?{paladin:"devotion"}:{},
  choices:{skills:{paladin:["Athletics","Persuasion"]},options:n>=2?{paladin:{"fighting-style":["defense"]}}:{}},equipment:["chain-mail","shield","longsword"]}),
 // Human: STR 13, DEX 16, CON 14, WIS 15. Hunter.
 ranger:n=>build({baseAbilities:{str:12,dex:15,con:13,int:8,wis:14,cha:10},
  advancement:levels("ranger",n,{4:{asi:{dex:2}},8:{asi:{dex:2}}}),subclasses:n>=3?{ranger:"hunter"}:{},
  choices:{skills:{ranger:["Perception","Stealth","Survival"]},options:{ranger:{"favored-enemy":["beasts","undead"].slice(0,n>=6?2:1),language:["Sylvan","Abyssal"].slice(0,n>=6?2:1),"favored-terrain":["forest","mountain","swamp"].slice(0,n>=10?3:n>=6?2:1),...(n>=2?{"fighting-style":["archery"]}:{}),...(n>=3?{"hunters-prey":["colossus-slayer"]}:{}),...(n>=7?{"defensive-tactics":["steel-will"]}:{}),...(n>=11?{multiattack:["volley"]}:{})}}},
  equipment:["studded-leather","longbow",{id:"shortsword",equipped:false},{id:"shortsword",name:"Shortsword (off hand)",offHand:true,equipped:false}]}),
 // Tiefling: INT 14, CHA 12. Thief.
 rogue:n=>build({race:{id:"tiefling"},baseAbilities:{str:8,dex:15,con:14,int:13,wis:12,cha:10},
  advancement:levels("rogue",n,{4:{asi:{dex:2}},8:{asi:{dex:2}},10:{asi:{dex:1,con:1}}}),subclasses:n>=3?{rogue:"thief"}:{},
  choices:{skills:{rogue:["Acrobatics","Stealth","Sleight of Hand","Perception"]},options:{rogue:{expertise:n>=6?["Stealth","thieves-tools","Perception","Acrobatics"]:["Stealth","thieves-tools"]}}},
  equipment:["leather","rapier",{id:"shortbow",equipped:false},"dagger"]}),
 // Human: DEX 15, CON 14, CHA 16. Draconic Bloodline (red).
 sorcerer:n=>build({baseAbilities:{str:8,dex:14,con:13,int:10,wis:12,cha:15},
  advancement:levels("sorcerer",n,{4:{asi:{cha:2}},8:{asi:{cha:2}}}),subclasses:{sorcerer:"draconic-bloodline"},
  choices:{skills:{sorcerer:["Arcana","Persuasion"]},options:{sorcerer:{"dragon-ancestor":["red"],...(n>=3?{metamagic:n>=10?["quickened-spell","twinned-spell","subtle-spell"]:["quickened-spell","twinned-spell"]}:{})}}},
  equipment:["dagger",{id:"crossbow-light",equipped:false}],spells:["fire-bolt","light","mage-hand","prestidigitation","magic-missile","shield"]}),
 // Tiefling: INT 13, CHA 17. The Fiend.
 warlock:n=>build({race:{id:"tiefling"},baseAbilities:{str:8,dex:14,con:13,int:12,wis:10,cha:15},
  advancement:levels("warlock",n,{4:{asi:{cha:2}},8:{asi:{cha:1,con:1}}}),subclasses:{warlock:"fiend"},
  choices:{skills:{warlock:["Arcana","Deception"]},options:n>=2?{warlock:{"eldritch-invocation":["agonizing-blast","devils-sight","armor-of-shadows","eldritch-sight","repelling-blast"].slice(0,n>=9?5:n>=7?4:n>=5?3:2),...(n>=3?{"pact-boon":["tome"]}:{})}}:{}},
  equipment:["leather","dagger"],spells:["eldritch-blast","chill-touch","burning-hands","charm-person"]}),
 // Rock gnome: INT 17, CON 14. School of Evocation.
 wizard:n=>build({race:{id:"gnome",subraceId:"rock-gnome"},baseAbilities:{str:8,dex:14,con:13,int:15,wis:12,cha:10},
  advancement:levels("wizard",n,{4:{asi:{int:2}},8:{asi:{int:1,dex:1}}}),subclasses:n>=2?{wizard:"evocation"}:{},
  choices:{skills:{wizard:["Arcana","Investigation"]}},equipment:["quarterstaff","dagger"],
  spells:["fire-bolt","light","mage-hand",{id:"magic-missile",prepared:true},{id:"shield",prepared:true},"detect-magic"]})
};
const expected={
 barbarian:{
  1:{level:1,proficiencyBonus:2,"abilities.str.score":17,"abilities.con.score":14,"hp.max":14,"ac.value":14,speed:30,initiative:2,"proficiencies.saves.str.bonus":5,"proficiencies.saves.con.bonus":4,"proficiencies.saves.dex.bonus":2,"proficiencies.skills.Athletics.bonus":5,"proficiencies.skills.Intimidation.proficient":true,"passive.perception":13,"attacks.Greataxe.toHit":5,"attacks.Greataxe.damage":"1d12+3","attacks.Handaxe.damage":"1d6+3","attacks.Handaxe.range":"5 ft. or 20/60 ft.","attacks.Unarmed strike.damage":"4",attacksPerAction:1,"features.rage.uses.max":2,"features.rage.values.damage":2,"senses.darkvision":60,"hp.hitDiceText":"1d12"},
  5:{level:5,proficiencyBonus:3,"abilities.str.score":18,"abilities.con.score":15,"hp.max":50,"ac.value":14,speed:40,"proficiencies.saves.str.bonus":7,"proficiencies.saves.con.bonus":5,"attacks.Greataxe.toHit":7,"attacks.Greataxe.damage":"1d12+4",attacksPerAction:2,"features.rage.uses.max":3,"features.rage.values.damage":2,"features.frenzy.level":3},
  11:{level:11,proficiencyBonus:4,"abilities.str.score":20,"hp.max":104,"ac.value":14,speed:40,"attacks.Greataxe.toHit":9,"attacks.Greataxe.damage":"1d12+5",attacksPerAction:2,"features.rage.uses.max":4,"features.rage.values.damage":3,"features.brutal-critical.values.dice":1,"hp.hitDiceText":"11d12"}
 },
 bard:{
  1:{"abilities.dex.score":15,"abilities.cha.score":17,"hp.max":10,"ac.value":13,initiative:2,"proficiencies.saves.dex.bonus":4,"proficiencies.saves.cha.bonus":5,"attacks.Rapier.toHit":4,"attacks.Rapier.damage":"1d8+2","attacks.Rapier.ability":"dex","spellcasting.classes.bard.saveDc":13,"spellcasting.classes.bard.attackBonus":5,"spellcasting.classes.bard.cantripsKnown":2,"spellcasting.classes.bard.spellsKnown":4,"spellcasting.slots":[2],"features.bardic-inspiration.uses":{max:3,recharge:"long-rest"},"features.bardic-inspiration.values.die":"d6","proficiencies.skills.Persuasion.bonus":5,"passive.perception":12,"attacks.Vicious Mockery.saveDc":13,"attacks.Vicious Mockery.save":"wis","attacks.Vicious Mockery.damage":"1d4","attacks.Vicious Mockery.toHit":null},
  5:{"abilities.cha.score":19,"hp.max":38,"ac.value":13,initiative:3,"spellcasting.classes.bard.saveDc":15,"spellcasting.classes.bard.attackBonus":7,"spellcasting.classes.bard.cantripsKnown":3,"spellcasting.classes.bard.spellsKnown":8,"spellcasting.slots":[4,3,2],"features.bardic-inspiration.uses":{max:4,recharge:"short-or-long-rest"},"features.bardic-inspiration.values.die":"d8","proficiencies.skills.Persuasion.bonus":10,"proficiencies.skills.Persuasion.expertise":true,"proficiencies.skills.Arcana.proficient":true,"proficiencies.skills.Athletics.bonus":0,"attacks.Vicious Mockery.damage":"2d4","attacks.Rapier.toHit":5},
  11:{"abilities.cha.score":20,"abilities.dex.score":16,"hp.max":80,"ac.value":14,initiative:5,"spellcasting.classes.bard.saveDc":17,"spellcasting.classes.bard.attackBonus":9,"spellcasting.classes.bard.cantripsKnown":4,"spellcasting.classes.bard.spellsKnown":15,"spellcasting.slots":[4,3,3,3,2,1],"features.bardic-inspiration.uses.max":5,"features.bardic-inspiration.values.die":"d10","proficiencies.skills.Perception.bonus":8,"passive.perception":18,"attacks.Vicious Mockery.damage":"3d4","attacks.Rapier.toHit":7,"attacks.Rapier.damage":"1d8+3"}
 },
 cleric:{
  1:{"abilities.wis.score":16,"abilities.con.score":15,"hp.max":11,"ac.value":18,speed:25,"proficiencies.saves.wis.bonus":5,"proficiencies.saves.cha.bonus":3,"attacks.Mace.toHit":4,"attacks.Mace.damage":"1d6+2","spellcasting.classes.cleric.saveDc":13,"spellcasting.classes.cleric.attackBonus":5,"spellcasting.classes.cleric.cantripsKnown":3,"spellcasting.classes.cleric.prepared":4,"spellcasting.slots":[2],"spells.bless.alwaysPrepared":true,"spells.cure-wounds.alwaysPrepared":true,"attacks.Sacred Flame.saveDc":13,"attacks.Sacred Flame.save":"dex","attacks.Sacred Flame.damage":"1d8",resistances:["poison"]},
  5:{"abilities.wis.score":18,"hp.max":43,"ac.value":18,"spellcasting.classes.cleric.saveDc":15,"spellcasting.classes.cleric.attackBonus":7,"spellcasting.classes.cleric.cantripsKnown":4,"spellcasting.classes.cleric.prepared":9,"spellcasting.slots":[4,3,2],"features.channel-divinity.uses":{max:1,recharge:"short-or-long-rest"},"features.destroy-undead.values.challengeRating":0.5,"spells.revivify.alwaysPrepared":true,"attacks.Sacred Flame.damage":"2d8","attacks.Mace.toHit":5},
  11:{"abilities.wis.score":20,"hp.max":91,"spellcasting.classes.cleric.saveDc":17,"spellcasting.classes.cleric.attackBonus":9,"spellcasting.classes.cleric.cantripsKnown":5,"spellcasting.classes.cleric.prepared":16,"spellcasting.slots":[4,3,3,3,2,1],"features.channel-divinity.uses.max":2,"features.divine-intervention.uses.max":1,"features.divine-strike.values.dice":"1d8","spells.raise-dead.alwaysPrepared":true,"attacks.Sacred Flame.damage":"3d8","attacks.Mace.toHit":6}
 },
 druid:{
  1:{"abilities.dex.score":16,"abilities.int.score":13,"hp.max":9,"ac.value":16,"proficiencies.saves.int.bonus":3,"proficiencies.saves.wis.bonus":4,"attacks.Scimitar.toHit":5,"attacks.Scimitar.damage":"1d6+3","spellcasting.classes.druid.saveDc":12,"spellcasting.classes.druid.attackBonus":4,"spellcasting.classes.druid.cantripsKnown":2,"spellcasting.classes.druid.prepared":3,"spellcasting.slots":[2],"attacks.Fire Bolt.toHit":3,"attacks.Fire Bolt.damage":"1d10","attacks.Produce Flame.toHit":4,"attacks.Produce Flame.damage":"1d8","passive.perception":14,languages:["Common","Elvish","Sylvan","Giant","Dwarvish","Druidic"]},
  5:{"abilities.wis.score":16,"abilities.con.score":14,"hp.max":38,"ac.value":16,"spellcasting.classes.druid.saveDc":14,"spellcasting.classes.druid.attackBonus":6,"spellcasting.classes.druid.cantripsKnown":4,"spellcasting.classes.druid.prepared":8,"spellcasting.slots":[4,3,2],"features.wild-shape.uses":{max:2,recharge:"short-or-long-rest"},"features.wild-shape.values.maxChallengeRating":0.5,"spells.barkskin.alwaysPrepared":true,"spells.call-lightning.alwaysPrepared":true,"attacks.Fire Bolt.toHit":4,"attacks.Fire Bolt.damage":"2d10","attacks.Produce Flame.toHit":6,"attacks.Produce Flame.damage":"2d8","attacks.Scimitar.toHit":6},
  11:{"abilities.wis.score":18,"hp.max":80,"spellcasting.classes.druid.saveDc":16,"spellcasting.classes.druid.attackBonus":8,"spellcasting.classes.druid.cantripsKnown":5,"spellcasting.classes.druid.prepared":15,"spellcasting.slots":[4,3,3,3,2,1],"spells.tree-stride.alwaysPrepared":true,"attacks.Scimitar.toHit":7,"attacks.Fire Bolt.toHit":5,"attacks.Fire Bolt.damage":"3d10",immunities:["poison"]}
 },
 fighter:{
  1:{"abilities.str.score":16,"hp.max":12,"ac.value":18,speed:30,"proficiencies.saves.str.bonus":5,"proficiencies.saves.con.bonus":4,"attacks.Longsword.toHit":5,"attacks.Longsword.damage":"1d8+5","attacks.Longbow.toHit":4,"attacks.Longbow.damage":"1d8+2",attacksPerAction:1,"features.second-wind.uses.max":1,criticalRange:20},
  5:{"abilities.str.score":18,"hp.max":44,"ac.value":18,"attacks.Longsword.toHit":7,"attacks.Longsword.damage":"1d8+6","attacks.Longbow.toHit":5,attacksPerAction:2,"features.action-surge.uses":{max:1,recharge:"short-or-long-rest"},criticalRange:19},
  11:{"abilities.str.score":20,"abilities.con.score":16,"abilities.wis.score":14,"hp.max":103,"ac.value":19,initiative:4,"attacks.Longsword.toHit":9,"attacks.Longsword.damage":"1d8+7","attacks.Longbow.toHit":6,attacksPerAction:3,"features.indomitable.uses":{max:1,recharge:"long-rest"},"proficiencies.skills.Acrobatics.bonus":4,"proficiencies.skills.Arcana.bonus":-1,"proficiencies.skills.Athletics.bonus":9}
 },
 monk:{
  1:{"abilities.dex.score":17,"hp.max":9,"ac.value":15,speed:25,size:"small","proficiencies.saves.str.bonus":3,"proficiencies.saves.dex.bonus":5,"attacks.Shortsword.toHit":5,"attacks.Shortsword.damage":"1d6+3","attacks.Quarterstaff.ability":"dex","attacks.Quarterstaff.damage":"1d6+3","attacks.Quarterstaff (two-handed).damage":"1d8+3","attacks.Dart.toHit":5,"attacks.Dart.damage":"1d4+3","attacks.Unarmed strike.toHit":5,"attacks.Unarmed strike.damage":"1d4+3","features.martial-arts.values.die":"d4"},
  5:{"abilities.dex.score":18,"abilities.wis.score":15,"hp.max":33,"ac.value":16,speed:35,"attacks.Shortsword.toHit":7,"attacks.Shortsword.damage":"1d6+4","attacks.Unarmed strike.damage":"1d6+4","features.ki.uses":{max:5,recharge:"short-or-long-rest"},"features.ki.values.saveDc":13,attacksPerAction:2},
  11:{"abilities.dex.score":20,"hp.max":69,"ac.value":17,speed:45,"attacks.Unarmed strike.toHit":9,"attacks.Unarmed strike.damage":"1d8+5","attacks.Shortsword.damage":"1d8+5","attacks.Quarterstaff.damage":"1d8+5","attacks.Dart.damage":"1d4+5","features.ki.uses.max":11,"features.ki.values.saveDc":14,immunities:["poison"]}
 },
 paladin:{
  1:{"abilities.str.score":17,"abilities.cha.score":15,"hp.max":11,"ac.value":18,"proficiencies.saves.wis.bonus":3,"proficiencies.saves.cha.bonus":4,"attacks.Longsword.toHit":5,"attacks.Longsword.damage":"1d8+3","features.lay-on-hands.uses.max":5,"features.divine-sense.uses.max":3,"spellcasting.classes":{},"features.breath-weapon.values":{damage:"2d6",damageType:"fire",save:"dex",saveDc:11,shape:"cone",range:15},resistances:["fire"]},
  5:{"abilities.str.score":18,"abilities.cha.score":16,"hp.max":39,"ac.value":19,"attacks.Longsword.toHit":7,"attacks.Longsword.damage":"1d8+4","spellcasting.classes.paladin.saveDc":14,"spellcasting.classes.paladin.attackBonus":6,"spellcasting.classes.paladin.prepared":5,"spellcasting.slots":[4,2],"features.lay-on-hands.uses.max":25,"features.divine-sense.uses.max":4,"features.channel-divinity.uses.max":1,attacksPerAction:2,"spells.sanctuary.alwaysPrepared":true,"spells.zone-of-truth.alwaysPrepared":true,"features.breath-weapon.values.saveDc":12},
  11:{"abilities.str.score":20,"hp.max":81,"ac.value":19,"attacks.Longsword.toHit":9,"attacks.Longsword.damage":"1d8+5","spellcasting.classes.paladin.saveDc":15,"spellcasting.classes.paladin.attackBonus":7,"spellcasting.classes.paladin.prepared":8,"spellcasting.slots":[4,3,3],"features.lay-on-hands.uses.max":55,"proficiencies.saves.wis.bonus":8,"proficiencies.saves.cha.bonus":10,"proficiencies.saves.str.bonus":8,"proficiencies.saves.dex.bonus":3,"features.breath-weapon.values.damage":"4d6","features.breath-weapon.values.saveDc":13,"spells.dispel-magic.alwaysPrepared":true,"features.aura-of-protection.values":{bonus:3,range:10}}
 },
 ranger:{
  1:{"abilities.dex.score":16,"hp.max":12,"ac.value":15,"proficiencies.saves.str.bonus":3,"proficiencies.saves.dex.bonus":5,"attacks.Longbow.toHit":5,"attacks.Longbow.damage":"1d8+3","attacks.Shortsword.toHit":5,"attacks.Shortsword.damage":"1d6+3","attacks.Shortsword (off hand).damage":"1d6","spellcasting.classes":{},"spellcasting.slots":[]},
  5:{"abilities.dex.score":18,"hp.max":44,"ac.value":16,"attacks.Longbow.toHit":9,"attacks.Longbow.damage":"1d8+4","attacks.Shortsword.toHit":7,"attacks.Shortsword.damage":"1d6+4","attacks.Shortsword (off hand).damage":"1d6","spellcasting.classes.ranger.saveDc":13,"spellcasting.classes.ranger.attackBonus":5,"spellcasting.classes.ranger.spellsKnown":4,"spellcasting.slots":[4,2],attacksPerAction:2},
  11:{"abilities.dex.score":20,"hp.max":92,"ac.value":17,"attacks.Longbow.toHit":11,"attacks.Longbow.damage":"1d8+5","spellcasting.classes.ranger.saveDc":14,"spellcasting.classes.ranger.attackBonus":6,"spellcasting.classes.ranger.spellsKnown":7,"spellcasting.slots":[4,3,3],"passive.perception":16,attacksPerAction:2}
 },
 rogue:{
  1:{"abilities.dex.score":15,"abilities.int.score":14,"abilities.cha.score":12,"hp.max":10,"ac.value":13,"proficiencies.saves.dex.bonus":4,"proficiencies.saves.int.bonus":4,"attacks.Rapier.toHit":4,"attacks.Rapier.damage":"1d8+2","attacks.Shortbow.toHit":4,"attacks.Shortbow.damage":"1d6+2","proficiencies.skills.Stealth.bonus":6,"features.sneak-attack.values.dice":"1d6","spellcasting.racial.saveDc":11,"spells.thaumaturgy.source":"race",resistances:["fire"],attacksPerAction:1},
  5:{"abilities.dex.score":17,"hp.max":38,"ac.value":14,"attacks.Rapier.toHit":6,"attacks.Rapier.damage":"1d8+3","proficiencies.skills.Stealth.bonus":9,"features.sneak-attack.values.dice":"3d6","spells.hellish-rebuke.uses":{max:1,recharge:"long-rest"},"spells.darkness.source":"race","spellcasting.racial.saveDc":12},
  11:{"abilities.dex.score":20,"abilities.con.score":15,"hp.max":80,"ac.value":16,"attacks.Rapier.toHit":9,"attacks.Rapier.damage":"1d8+5","proficiencies.skills.Stealth.bonus":13,"proficiencies.skills.Acrobatics.bonus":13,"passive.perception":19,"features.sneak-attack.values.dice":"6d6",attacksPerAction:1}
 },
 sorcerer:{
  1:{"abilities.cha.score":16,"hp.max":9,"ac.value":15,"proficiencies.saves.con.bonus":4,"proficiencies.saves.cha.bonus":5,"attacks.Dagger.toHit":4,"attacks.Dagger.damage":"1d4+2","attacks.Crossbow, light.toHit":4,"attacks.Crossbow, light.damage":"1d8+2","spellcasting.classes.sorcerer.saveDc":13,"spellcasting.classes.sorcerer.attackBonus":5,"spellcasting.classes.sorcerer.cantripsKnown":4,"spellcasting.classes.sorcerer.spellsKnown":2,"spellcasting.slots":[2],"attacks.Fire Bolt.toHit":5,"attacks.Fire Bolt.damage":"1d10"},
  5:{"abilities.cha.score":18,"hp.max":37,"ac.value":15,"spellcasting.classes.sorcerer.saveDc":15,"spellcasting.classes.sorcerer.attackBonus":7,"spellcasting.classes.sorcerer.cantripsKnown":5,"spellcasting.classes.sorcerer.spellsKnown":6,"spellcasting.slots":[4,3,2],"features.font-of-magic.uses.max":5,"attacks.Fire Bolt.toHit":7,"attacks.Fire Bolt.damage":"2d10"},
  11:{"abilities.cha.score":20,"hp.max":79,"spellcasting.classes.sorcerer.saveDc":17,"spellcasting.classes.sorcerer.attackBonus":9,"spellcasting.classes.sorcerer.cantripsKnown":6,"spellcasting.classes.sorcerer.spellsKnown":12,"spellcasting.slots":[4,3,3,3,2,1],"features.font-of-magic.uses.max":11,"attacks.Fire Bolt.damage":"3d10"}
 },
 warlock:{
  1:{"abilities.cha.score":17,"hp.max":9,"ac.value":13,"proficiencies.saves.wis.bonus":2,"proficiencies.saves.cha.bonus":5,"spellcasting.classes.warlock.saveDc":13,"spellcasting.classes.warlock.attackBonus":5,"spellcasting.classes.warlock.cantripsKnown":2,"spellcasting.classes.warlock.spellsKnown":2,"spellcasting.slots":[],"spellcasting.pact":{count:1,slotLevel:1,recovery:"short-or-long-rest"},"attacks.Eldritch Blast.toHit":5,"attacks.Eldritch Blast.damage":"1d10","attacks.Eldritch Blast.notes":["1 beam"],"attacks.Chill Touch.damage":"1d8"},
  5:{"abilities.cha.score":19,"hp.max":33,"spellcasting.classes.warlock.saveDc":15,"spellcasting.classes.warlock.attackBonus":7,"spellcasting.classes.warlock.cantripsKnown":3,"spellcasting.classes.warlock.spellsKnown":6,"spellcasting.pact":{count:2,slotLevel:3,recovery:"short-or-long-rest"},"attacks.Eldritch Blast.toHit":7,"attacks.Eldritch Blast.damage":"1d10+4","attacks.Eldritch Blast.notes":["Agonizing Blast","2 beams"],"attacks.Chill Touch.damage":"2d8","senses.devilsSight":120,"features.eldritch-invocations.values.known":3},
  11:{"abilities.cha.score":20,"abilities.con.score":14,"hp.max":80,"spellcasting.classes.warlock.saveDc":17,"spellcasting.classes.warlock.attackBonus":9,"spellcasting.classes.warlock.cantripsKnown":4,"spellcasting.classes.warlock.spellsKnown":11,"spellcasting.pact":{count:3,slotLevel:5,recovery:"short-or-long-rest"},"attacks.Eldritch Blast.toHit":9,"attacks.Eldritch Blast.damage":"1d10+5","attacks.Eldritch Blast.notes":["Agonizing Blast","3 beams"],"features.mystic-arcanum-6th.uses":{max:1,recharge:"long-rest"},"features.dark-ones-own-luck.uses":{max:1,recharge:"short-or-long-rest"},"features.eldritch-invocations.values.known":5}
 },
 wizard:{
  1:{"abilities.int.score":17,"abilities.con.score":14,"hp.max":8,"ac.value":12,speed:25,size:"small","proficiencies.saves.int.bonus":5,"proficiencies.saves.wis.bonus":3,"spellcasting.classes.wizard.saveDc":13,"spellcasting.classes.wizard.attackBonus":5,"spellcasting.classes.wizard.cantripsKnown":3,"spellcasting.classes.wizard.prepared":4,"spellcasting.classes.wizard.spellbook":6,"spellcasting.slots":[2],"attacks.Fire Bolt.toHit":5,"attacks.Fire Bolt.damage":"1d10","attacks.Quarterstaff.toHit":1,"attacks.Quarterstaff.damage":"1d6-1","attacks.Quarterstaff (two-handed).damage":"1d8-1","attacks.Dagger.toHit":4,"attacks.Dagger.damage":"1d4+2","features.arcane-recovery.uses":{max:1,recharge:"long-rest"},"features.arcane-recovery.values.slotLevels":1},
  5:{"abilities.int.score":19,"hp.max":32,"spellcasting.classes.wizard.saveDc":15,"spellcasting.classes.wizard.attackBonus":7,"spellcasting.classes.wizard.cantripsKnown":4,"spellcasting.classes.wizard.prepared":9,"spellcasting.classes.wizard.spellbook":14,"spellcasting.slots":[4,3,2],"attacks.Fire Bolt.damage":"2d10","passive.investigation":17},
  11:{"abilities.int.score":20,"abilities.dex.score":15,"hp.max":68,"spellcasting.classes.wizard.saveDc":17,"spellcasting.classes.wizard.attackBonus":9,"spellcasting.classes.wizard.cantripsKnown":5,"spellcasting.classes.wizard.prepared":16,"spellcasting.classes.wizard.spellbook":26,"spellcasting.slots":[4,3,3,3,2,1],"attacks.Fire Bolt.damage":"3d10","features.arcane-recovery.values.slotLevels":6}
 }
};
// Warnings a correct hero still carries (armour that hampers Stealth).
const allowedWarnings={cleric:["armor-stealth"],fighter:["armor-stealth"],paladin:["armor-stealth"]};
for(const classId of Object.keys(heroes))for(const n of [1,5,11])test(classId+" level "+n+" worked by hand",()=>{
 const b=heroes[classId](n),copy=structuredClone(b),s=derive(b);
 assert.deepEqual(b,copy,"build not mutated");
 check(s,{level:n,proficiencyBonus:{1:2,5:3,11:4}[n],...expected[classId][n]});
 assert.ok(s.hands.used<=2,"no more than two hands held");
 assert.deepEqual(codes(s),allowedWarnings[classId]||[],"warnings");
 assert.deepEqual(s.pending,[],"pending");
 assert.equal(s.hp.max,baseMaxHp(b.advancement,s.abilities.con.score)+s.hp.sources.slice(1).reduce((t,x)=>t+x.value,0),"same base as multiclass-2014");
 assert.deepEqual(derive(b),s,"deterministic");
});

// ---------------------------------------------------------------- races
test("every race and subrace",()=>{
 const fighter=race=>derive(build({race,choices:{skills:{fighter:["Athletics","Survival"]}}}));
 const scores=s=>["str","dex","con","int","wis","cha"].map(k=>s.abilities[k].score);
 let s=fighter({id:"dragonborn",choices:{ancestry:["blue"]}});
 check(s,{size:"medium",speed:30,languages:["Common","Draconic","Giant","Dwarvish"],resistances:["lightning"],"features.breath-weapon.values.shape":"line","features.breath-weapon.values.range":30,"features.breath-weapon.values.save":"dex","hp.max":10});
 assert.deepEqual(scores(s),[12,10,10,10,10,11]);assert.equal(s.senses.darkvision,undefined);
 s=fighter({id:"dragonborn",choices:{ancestry:["green"]}});
 check(s,{resistances:["poison"],"features.breath-weapon.values.shape":"cone","features.breath-weapon.values.save":"con","features.breath-weapon.values.range":15});
 s=fighter({id:"dwarf",subraceId:"hill-dwarf",choices:{tool:["brewers-supplies"]}});
 check(s,{speed:25,"senses.darkvision":60,resistances:["poison"],"hp.max":12});
 assert.deepEqual(scores(s),[10,10,12,10,11,10]);
 assert.ok(s.proficiencies.weapons.includes("warhammer"));assert.ok(s.proficiencies.tools.some(t=>t.id==="brewers-supplies"));
 s=fighter({id:"elf",subraceId:"high-elf",choices:{language:["Orc"],wizardCantrip:["ray-of-frost"]}});
 check(s,{speed:30,"senses.darkvision":60,"proficiencies.skills.Perception.proficient":true,"spells.ray-of-frost.source":"race","spells.ray-of-frost.ability":"int","attacks.Ray of Frost.toHit":2,"attacks.Ray of Frost.damage":"1d8"});
 assert.deepEqual(scores(s),[10,12,10,11,10,10]);assert.ok(s.languages.includes("Orc"));
 s=fighter({id:"gnome",subraceId:"rock-gnome"});
 check(s,{size:"small",speed:25,"senses.darkvision":60});
 assert.deepEqual(scores(s),[10,10,11,12,10,10]);assert.ok(s.proficiencies.tools.some(t=>t.id==="tinkers-tools"));
 s=fighter({id:"half-elf",choices:{ability:["str","wis"],skill:["Stealth","Arcana"],language:["Goblin"]}});
 check(s,{speed:30,"senses.darkvision":60,"proficiencies.skills.Stealth.proficient":true,"proficiencies.skills.Arcana.proficient":true});
 assert.deepEqual(scores(s),[11,10,10,10,11,12]);
 s=fighter({id:"half-orc"});
 check(s,{"senses.darkvision":60,"proficiencies.skills.Intimidation.proficient":true,"features.relentless-endurance.uses":{max:1,recharge:"long-rest"}});
 assert.deepEqual(scores(s),[12,10,11,10,10,10]);
 s=fighter({id:"halfling",subraceId:"lightfoot-halfling"});
 check(s,{size:"small",speed:25});
 assert.deepEqual(scores(s),[10,12,10,10,10,11]);assert.ok(s.features.some(f=>f.id==="naturally-stealthy"));
 s=fighter({id:"human",choices:{language:["Halfling"]}});
 check(s,{speed:30,size:"medium"});assert.deepEqual(scores(s),[11,11,11,11,11,11]);
 s=fighter({id:"tiefling"});
 check(s,{"senses.darkvision":60,resistances:["fire"],"spells.thaumaturgy.ability":"cha","spellcasting.racial.saveDc":11});
 assert.deepEqual(scores(s),[10,10,10,11,10,12]);
 assert.equal(at(s,"spells.hellish-rebuke"),undefined,"hellish rebuke arrives at level 3");
});
test("missing race choices are pending, never fatal; unknown races are neutral",()=>{
 let s=derive(build({race:{id:"half-elf"}}));
 assert.deepEqual(s.pending.filter(p=>p.source==="race"),[{source:"race",kind:"ability",count:2},{source:"race",kind:"skill",count:2},{source:"race",kind:"language",count:1}]);
 assert.equal(s.abilities.cha.score,12);assert.equal(s.abilities.str.score,10);
 assert.deepEqual(s.languages.slice(0,2),["Common","Elvish"]);
 assert.equal(Object.values(s.proficiencies.skills).filter(x=>x.sources.includes("race")).length,0);
 s=derive(build({race:{id:"dragonborn"}}));
 assert.deepEqual(s.resistances,[]);assert.deepEqual(s.pending.find(p=>p.source==="race"),{source:"race",kind:"ancestry",count:1});
 s=derive(build({race:{id:"human",choices:{language:["Elvish","Orc"]}}}));
 assert.ok(codes(s).includes("race-choice-surplus"));assert.ok(!s.languages.includes("Orc"));
 s=derive(build({race:{id:"unspecified"}}));
 assert.ok(codes(s).includes("race-unresolved"));check(s,{speed:30,size:"medium","hp.max":10});
 s=derive(build({race:{id:"moon-fox",custom:{name:"Moon Fox",size:"small",speed:35,darkvision:90,bonuses:{dex:2},languages:["Common","Sylvan"],resistances:["cold"]}}}));
 check(s,{"race.name":"Moon Fox",speed:35,size:"small","senses.darkvision":90,"abilities.dex.score":12,resistances:["cold"]});
});

// ---------------------------------------------------------------- multiclass
test("Fighter 2 / Wizard 2 (evocation)",()=>{
 const b=build({baseAbilities:{str:15,dex:12,con:13,int:14,wis:10,cha:8},advancement:[...levels("fighter",2),...levels("wizard",2)],subclasses:{wizard:"evocation"},
  choices:{skills:{fighter:["Athletics","Perception"]},options:{fighter:{"fighting-style":["defense"]}}},equipment:["chain-mail","longsword"],spells:["fire-bolt",{id:"magic-missile",prepared:true}]});
 const s=derive(b);
 // STR 16, DEX 13, CON 14, INT 15. HP 10+2, 6+2, 4+2, 4+2.
 check(s,{level:4,proficiencyBonus:2,"hp.max":32,"hp.hitDice":{10:2,6:2},"hp.hitDiceText":"2d10 + 2d6","ac.value":17,"proficiencies.saves.str.bonus":5,"proficiencies.saves.con.bonus":4,"proficiencies.saves.int.bonus":2,"proficiencies.saves.int.proficient":false,"proficiencies.saves.wis.proficient":false,
  "spellcasting.table":"class","spellcasting.slots":[3],"spellcasting.classes.wizard.saveDc":12,"spellcasting.classes.wizard.attackBonus":4,"spellcasting.classes.wizard.cantripsKnown":3,"spellcasting.classes.wizard.prepared":4,"attacks.Fire Bolt.damage":"1d10","attacks.Fire Bolt.toHit":4,attacksPerAction:1,"features.action-surge.uses.max":1,"features.arcane-recovery.values.slotLevels":1,"features.sculpt-spells.source":"subclass:wizard:evocation","attacks.Longsword.toHit":5,"attacks.Longsword (two-handed).damage":"1d10+3"});
 assert.deepEqual(codes(s),["armor-stealth"]);
});
test("Cleric 2 (life) / Druid 2 (land)",()=>{
 const b=build({race:{id:"dwarf",subraceId:"hill-dwarf",choices:{tool:["masons-tools"]}},baseAbilities:{str:10,dex:12,con:13,int:8,wis:15,cha:14},advancement:[...levels("cleric",2),...levels("druid",2)],subclasses:{cleric:"life",druid:"land"},
  choices:{skills:{cleric:["Medicine","History"]}},equipment:["chain-mail","shield","mace"],spells:[{id:"guiding-bolt",classId:"cleric",prepared:true},{id:"entangle",classId:"druid",prepared:true},{id:"guidance",classId:"cleric"}]});
 const s=derive(b);
 // CON 15, WIS 16. HP 8+2 + 3x(5+2) + 4 (hill dwarf).
 check(s,{level:4,"hp.max":35,"hp.hitDice":{8:4},"ac.value":18,speed:25,"proficiencies.saves.wis.proficient":true,"proficiencies.saves.cha.proficient":true,"proficiencies.saves.int.proficient":false,
  "spellcasting.table":"multiclass","spellcasting.casterLevel":4,"spellcasting.slots":[4,3],"spellcasting.classes.cleric.saveDc":13,"spellcasting.classes.cleric.prepared":5,"spellcasting.classes.cleric.cantripsKnown":3,"spellcasting.classes.druid.prepared":5,"spellcasting.classes.druid.cantripsKnown":3,"spellcasting.classes.druid.maxSpellLevel":1,
  "spells.bless.alwaysPrepared":true,"spells.cure-wounds.classId":"cleric","features.wild-shape.uses.max":2,"features.preserve-life.values.pool":10});
 assert.equal(s.features.filter(f=>f.id==="channel-divinity").length,1);assert.equal(at(s,"features.channel-divinity.uses.max"),1);
 assert.ok(s.proficiencies.armor.includes("heavy"),"life domain");assert.ok(s.languages.includes("Druidic"));
 // Chain mail asks for Strength 13: a warning, but a dwarf keeps its speed.
 assert.deepEqual(codes(s),["armor-strength","armor-stealth"]);
});
test("Paladin 6 / Warlock 3",()=>{
 const b=build({race:{id:"dragonborn",choices:{ancestry:["gold"]}},baseAbilities:{str:15,dex:10,con:13,int:8,wis:12,cha:14},advancement:[...levels("paladin",6,{4:{asi:{cha:2}}}),...levels("warlock",3)],subclasses:{paladin:"devotion",warlock:"fiend"},
  choices:{skills:{paladin:["Athletics","Persuasion"]},options:{paladin:{"fighting-style":["dueling"]},warlock:{"eldritch-invocation":["agonizing-blast","devils-sight"],"pact-boon":["blade"]}}},
  equipment:["chain-mail","shield","longsword"],spells:[{id:"eldritch-blast",classId:"warlock"},{id:"bless",classId:"paladin",prepared:true},{id:"charm-person",classId:"warlock"}]});
 const s=derive(b);
 // STR 17, CON 13, CHA 17. HP 10+1 + 5x(6+1) + 3x(5+1). Aura +3 on every save.
 check(s,{level:9,proficiencyBonus:4,"hp.max":64,"hp.hitDiceText":"6d10 + 3d8","ac.value":18,"proficiencies.saves.wis.bonus":8,"proficiencies.saves.cha.bonus":10,"proficiencies.saves.str.bonus":6,
  "spellcasting.table":"class","spellcasting.slots":[4,2],"spellcasting.pact":{count:2,slotLevel:2,recovery:"short-or-long-rest"},"spellcasting.classes.paladin.saveDc":15,"spellcasting.classes.paladin.prepared":6,"spellcasting.classes.warlock.saveDc":15,"spellcasting.classes.warlock.spellsKnown":4,"spellcasting.classes.warlock.cantripsKnown":2,
  "attacks.Eldritch Blast.toHit":7,"attacks.Eldritch Blast.damage":"1d10+3","attacks.Eldritch Blast.notes":["Agonizing Blast","2 beams"],attacksPerAction:2,"features.lay-on-hands.uses.max":30,"features.channel-divinity.uses.max":1,"attacks.Longsword.toHit":7,"attacks.Longsword.damage":"1d8+5",
  "spells.zone-of-truth.alwaysPrepared":true,"features.pact-boon.choices":["blade"]});
 assert.deepEqual(codes(s),["armor-stealth"]);
});
test("Barbarian 5 / Fighter 11: Extra Attack does not stack",()=>{
 const b=build({race:{id:"half-orc"},baseAbilities:{str:15,dex:14,con:13,int:8,wis:12,cha:10},advancement:[...levels("barbarian",5,{4:{asi:{str:2}}}),...levels("fighter",11,{4:{asi:{str:1,con:1}},6:{asi:{con:1,wis:1}},8:{asi:{dex:2}}})],subclasses:{barbarian:"berserker",fighter:"champion"},
  choices:{skills:{barbarian:["Athletics","Survival"]},options:{fighter:{"fighting-style":["great-weapon-fighting","defense"]}}},equipment:["greataxe"]});
 const s=derive(b);
 // STR 20, DEX 16, CON 16, WIS 13. HP 12+3 + 4x(7+3) + 11x(6+3).
 check(s,{level:16,proficiencyBonus:5,"abilities.str.score":20,"abilities.dex.score":16,"abilities.con.score":16,"hp.max":154,"hp.hitDiceText":"5d12 + 11d10","ac.value":16,speed:40,attacksPerAction:3,"features.rage.uses.max":3,"features.rage.values.damage":2,
  "proficiencies.saves.str.bonus":10,"proficiencies.saves.con.bonus":8,"proficiencies.saves.dex.proficient":false,"attacks.Greataxe.toHit":10,"attacks.Greataxe.damage":"1d12+5",criticalRange:19,initiative:6});
 assert.ok(atHeld(s,"attacks.Greataxe.notes").includes("Great Weapon Fighting: reroll 1-2"));
 assert.ok(!s.proficiencies.armor.includes("heavy"),"a second class never brings heavy armour");
 assert.deepEqual(codes(s),[]);
 // Raging: +2 on melee Strength attacks, and three resistances from the effect.
 const raging=derive({...b,effects:[effectTemplates.rage()]});
 check(raging,{"attacks.Greataxe.damage":"1d12+7",resistances:["bludgeoning","piercing","slashing"]});
});
test("Rogue 3 / Ranger 5",()=>{
 const b=build({baseAbilities:{str:10,dex:15,con:13,int:8,wis:14,cha:12},advancement:[...levels("rogue",3),...levels("ranger",5,{4:{asi:{dex:2}}})],subclasses:{rogue:"thief",ranger:"hunter"},
  choices:{skills:{rogue:["Stealth","Acrobatics","Deception","Sleight of Hand"],ranger:["Survival"]},options:{rogue:{expertise:["Stealth","thieves-tools"]},ranger:{"fighting-style":["archery"],"favored-enemy":["undead"],"favored-terrain":["forest"],language:["Abyssal"],"hunters-prey":["colossus-slayer"]}}},
  equipment:["leather","shortsword",{id:"longbow",equipped:false}]});
 const s=derive(b);
 // DEX 18, CON 14, WIS 15. HP 8+2 + 2x(5+2) + 5x(6+2).
 check(s,{level:8,proficiencyBonus:3,"hp.max":64,"hp.hitDiceText":"5d10 + 3d8","ac.value":15,"proficiencies.saves.dex.proficient":true,"proficiencies.saves.int.proficient":true,"proficiencies.saves.str.proficient":false,
  "spellcasting.table":"class","spellcasting.slots":[4,2],"spellcasting.classes.ranger.saveDc":13,"spellcasting.classes.ranger.spellsKnown":4,attacksPerAction:2,"features.sneak-attack.values.dice":"2d6",
  "attacks.Shortsword.toHit":7,"attacks.Shortsword.damage":"1d6+4","attacks.Longbow.toHit":9,"proficiencies.skills.Stealth.bonus":10,"proficiencies.skills.Survival.proficient":true,"features.hunters-prey.choices":["colossus-slayer"]});
 assert.ok(atHeld(s,"attacks.Shortsword.notes").includes("Sneak Attack +2d6"));
 assert.ok(s.proficiencies.armor.includes("medium")&&s.proficiencies.weapons.includes("martial")&&s.languages.includes("Abyssal")&&s.languages.includes("Thieves' Cant"));
 assert.deepEqual(s.proficiencies.tools,[{id:"thieves-tools",expertise:true}]);
 assert.deepEqual(codes(s),[]);
});
test("Bard 2 / Sorcerer 2 / Warlock 2",()=>{
 const b=build({race:{id:"half-elf",choices:{ability:["dex","con"],skill:["Perception","Insight"],language:["Dwarvish"]}},baseAbilities:{str:8,dex:14,con:13,int:12,wis:10,cha:15},advancement:[...levels("bard",2),...levels("sorcerer",2),...levels("warlock",2)],subclasses:{sorcerer:"draconic-bloodline",warlock:"fiend"},
  background:{languages:["Giant","Orc"],skillReplacements:["Medicine"]},
  choices:{skills:{bard:["Deception","Performance","Persuasion"]},tools:{bard:["lute","flute","drum"]},options:{sorcerer:{"dragon-ancestor":["silver"]},warlock:{"eldritch-invocation":["agonizing-blast","eldritch-sight"]}}},
  spells:[{id:"eldritch-blast",classId:"warlock"},{id:"vicious-mockery",classId:"bard"},{id:"fire-bolt",classId:"sorcerer"},{id:"healing-word",classId:"bard"},{id:"shield",classId:"sorcerer"}]});
 const s=derive(b);
 // DEX 15, CON 14, CHA 17. HP 8+2, 5+2, 2x(4+2), 2x(5+2), +2 draconic.
 check(s,{level:6,proficiencyBonus:3,"hp.max":45,"hp.hitDiceText":"4d8 + 2d6","ac.value":15,initiative:3,"proficiencies.saves.dex.proficient":true,"proficiencies.saves.cha.proficient":true,"proficiencies.saves.con.proficient":false,"proficiencies.saves.wis.proficient":false,
  "spellcasting.table":"multiclass","spellcasting.casterLevel":4,"spellcasting.slots":[4,3],"spellcasting.pact":{count:2,slotLevel:1,recovery:"short-or-long-rest"},
  "spellcasting.classes.bard.saveDc":14,"spellcasting.classes.bard.cantripsKnown":2,"spellcasting.classes.bard.spellsKnown":5,"spellcasting.classes.sorcerer.cantripsKnown":4,"spellcasting.classes.sorcerer.spellsKnown":3,"spellcasting.classes.warlock.cantripsKnown":2,"spellcasting.classes.warlock.spellsKnown":3,"spellcasting.classes.warlock.attackBonus":6,
  "attacks.Eldritch Blast.damage":"1d10+3","attacks.Eldritch Blast.notes":["Agonizing Blast","2 beams"],"attacks.Fire Bolt.damage":"2d10","attacks.Vicious Mockery.damage":"2d4","features.font-of-magic.uses.max":2,"features.bardic-inspiration.uses":{max:3,recharge:"long-rest"},
  "proficiencies.skills.Insight.sources":["race"],"proficiencies.skills.Medicine.sources":["background"],"proficiencies.skills.Athletics.bonus":0});
 assert.deepEqual(codes(s),[]);assert.deepEqual(s.pending,[]);
});
test("multiclass prerequisite not met is a warning",()=>{
 const s=derive(build({baseAbilities:{str:15,dex:10,con:10,int:10,wis:10,cha:10},advancement:[...levels("fighter",1),...levels("wizard",1)],choices:{skills:{fighter:["Athletics","Survival"]},options:{fighter:{"fighting-style":["defense"]}}}}));
 assert.deepEqual(s.warnings.filter(w=>w.code==="multiclass-prerequisite").map(w=>w.classId),["wizard"]);
 assert.equal(s.level,2);
});

// ---------------------------------------------------------------- armour class
const wearer=(classId,equipment,over={})=>build({race:{id:"human",choices:{language:["Elvish"]}},baseAbilities:{str:14,dex:15,con:13,int:10,wis:13,cha:10},advancement:levels(classId,1),equipment,...over});
test("armour cases",()=>{
 // Human: STR 15, DEX 16 (+3), CON 14 (+2), WIS 14 (+2).
 const ac=(classId,equipment,over)=>derive(wearer(classId,equipment,over)).ac;
 assert.equal(ac("fighter",[]).value,13);assert.equal(ac("fighter",[]).formula,"10 (Unarmored) + 3 (Dexterity)");
 assert.equal(ac("fighter",["leather"]).value,14);
 assert.equal(ac("fighter",["studded-leather","shield"]).value,17);
 assert.equal(ac("fighter",["half-plate"]).value,17,"medium armour caps Dexterity at +2");
 assert.equal(ac("fighter",["scale-mail"]).value,16);
 assert.equal(ac("fighter",["plate"]).value,18,"heavy armour ignores Dexterity");
 assert.equal(ac("fighter",["plate","shield"]).formula,"18 (Plate) + 2 (Shield)");
 assert.equal(ac("fighter",["plate",{id:"shield",equipped:false}]).value,18,"a carried shield does nothing");
 assert.equal(ac("barbarian",[]).value,15,"10 + DEX + CON");
 assert.equal(ac("barbarian",["shield"]).value,17,"a barbarian keeps it with a shield");
 assert.equal(ac("barbarian",["leather"]).value,14,"not while armoured");
 assert.equal(ac("monk",[]).value,15,"10 + DEX + WIS");
 assert.equal(ac("monk",["shield"]).value,15,"a monk loses it with a shield: 10 + 3 + 2");
 assert.equal(ac("sorcerer",[],{subclasses:{sorcerer:"draconic-bloodline"}}).value,16,"13 + DEX");
 assert.equal(ac("sorcerer",["leather"],{subclasses:{sorcerer:"draconic-bloodline"}}).value,14,"armour replaces Draconic Resilience");
 assert.equal(ac("wizard",[],{effects:[effectTemplates.mageArmor()]}).value,16,"Mage Armor 13 + DEX");
 assert.equal(ac("wizard",["leather"],{effects:[effectTemplates.mageArmor()]}).value,14,"Mage Armor needs no armour");
 assert.equal(ac("sorcerer",[],{subclasses:{sorcerer:"draconic-bloodline"},effects:[effectTemplates.mageArmor()]}).value,16,"13 + DEX does not stack with 13 + DEX");
 assert.equal(ac("monk",[],{effects:[effectTemplates.mageArmor()]}).value,16,"the better of Mage Armor (16) and Unarmored Defense (15)");
 assert.equal(ac("fighter",["chain-mail"],{choices:{options:{fighter:{"fighting-style":["defense"]}}}}).value,17,"Defense style in armour");
 assert.equal(ac("fighter",[],{choices:{options:{fighter:{"fighting-style":["defense"]}}}}).value,13,"Defense style needs armour");
});
test("Unarmored Defense comes from the first class that has it",()=>{
 // DEX +3, CON +2, WIS +2 either way; a shield tells them apart.
 const mix=order=>derive(wearer("barbarian",["shield"],{advancement:order.map(classId=>({classId}))}));
 assert.equal(mix(["barbarian","monk"]).ac.value,17,"barbarian first: 10 + 3 + 2 + shield");
 assert.equal(mix(["monk","barbarian"]).ac.value,15,"monk first: shield drops it to 10 + 3 + 2");
 assert.equal(derive(wearer("barbarian",[],{advancement:[{classId:"barbarian"},{classId:"monk"}],baseAbilities:{str:14,dex:15,con:10,int:10,wis:17,cha:10}})).ac.value,13,"not the monk formula: 10 + 3 + 0");
});
test("magic armour, shield and a ring of protection with attunement",()=>{
 const s=derive(wearer("fighter",[{id:"armor-1-2-or-3",baseItemId:"chain-mail",bonus:1,name:"Chain mail +1"},{id:"shield-1-2-or-3",bonus:2,name:"Shield +2"},{id:"ring-of-protection",attuned:true}]));
 check(s,{"ac.value":22,"ac.formula":"16 (Chain mail +1) + 1 (Chain mail +1 bonus) + 4 (Shield +2) + 1 (Ring of Protection)","proficiencies.saves.str.bonus":5,"proficiencies.saves.wis.bonus":3,"attunement.used":1,"attunement.max":3,"attunement.items":["ring-of-protection"]});
 const loose=derive(wearer("fighter",["chain-mail",{id:"ring-of-protection"}]));
 check(loose,{"ac.value":16,"proficiencies.saves.wis.bonus":2,"attunement.used":0});
 assert.deepEqual(loose.attunement.warnings.map(w=>w.code),["not-attuned"]);
 assert.equal(derive(wearer("fighter",[{id:"dwarven-plate"}])).ac.value,20,"plate 18 + 2");
 assert.equal(derive(wearer("wizard",[{id:"bracers-of-defense",attuned:true}])).ac.value,15,"10 + 3 + 2");
 assert.equal(derive(wearer("wizard",["shield",{id:"bracers-of-defense",attuned:true}])).ac.value,15,"bracers do nothing with a shield");
 const vague=derive(wearer("fighter",[{id:"armor-1-2-or-3",bonus:1}]));
 assert.ok(codes(vague).includes("item-base-missing"));assert.equal(vague.ac.value,13);
});
test("four attuned items give a warning and still count",()=>{
 const s=derive(wearer("wizard",[{id:"ring-of-protection",attuned:true},{id:"cloak-of-protection",attuned:true},{id:"stone-of-good-luck-luckstone",attuned:true},{id:"robe-of-the-archmagi",attuned:true}],{spells:["fire-bolt"]}));
 check(s,{"attunement.used":4,"ac.value":15,"proficiencies.saves.int.bonus":5,"proficiencies.skills.Arcana.bonus":1,initiative:4,"spellcasting.classes.wizard.saveDc":12,"spellcasting.classes.wizard.attackBonus":4,"attacks.Fire Bolt.toHit":4});
 assert.deepEqual(s.attunement.warnings.map(w=>w.code),["too-many-attuned"]);assert.ok(codes(s).includes("too-many-attuned"));
 const wrongClass=derive(wearer("fighter",[{id:"robe-of-the-archmagi",attuned:true},{id:"wand-of-the-war-mage-1-2-or-3",bonus:2,attuned:true}]));
 assert.deepEqual(wrongClass.attunement.warnings.map(w=>w.code),["attunement-prerequisite","attunement-prerequisite"]);
});
test("armour without proficiency, Strength requirement and Stealth",()=>{
 let s=derive(wearer("wizard",["plate","shield"],{baseAbilities:{str:10,dex:15,con:13,int:10,wis:13,cha:10}}));
 assert.deepEqual(codes(s),["armor-not-proficient","armor-not-proficient","armor-strength","armor-stealth"]);
 check(s,{"ac.value":20,speed:20});
 assert.ok(s.rollNotes.some(n=>n.roll==="attack:str-dex"&&n.mode==="disadvantage"));assert.ok(s.rollNotes.some(n=>n.roll==="spellcasting"&&n.mode==="blocked"));
 assert.ok(s.rollNotes.some(n=>n.roll==="skill:Stealth"&&n.mode==="disadvantage"));
 s=derive(wearer("fighter",["plate"],{baseAbilities:{str:14,dex:15,con:13,int:10,wis:13,cha:10}}));
 check(s,{speed:30});assert.deepEqual(codes(s),["armor-stealth"]);
 s=derive(wearer("fighter",["plate"],{race:{id:"dwarf",subraceId:"hill-dwarf",choices:{tool:["smiths-tools"]}},baseAbilities:{str:12,dex:15,con:13,int:10,wis:13,cha:10}}));
 check(s,{speed:25});assert.ok(codes(s).includes("armor-strength"));
});

// ---------------------------------------------------------------- speed
test("Fast Movement and Unarmored Movement follow their armour conditions",()=>{
 const barbarian=equipment=>derive(wearer("barbarian",equipment,{advancement:levels("barbarian",5)})).speed;
 assert.equal(barbarian([]),40);assert.equal(barbarian(["half-plate"]),40);assert.equal(barbarian(["plate"]),30,"STR 15 meets plate; heavy armour stops Fast Movement");
 const monk=(n,equipment)=>derive(wearer("monk",equipment,{advancement:levels("monk",n)})).speed;
 assert.equal(monk(1,[]),30);assert.equal(monk(2,[]),40);assert.equal(monk(6,[]),45);assert.equal(monk(10,[]),50);assert.equal(monk(18,[]),60);
 assert.equal(monk(6,["leather"]),30);assert.equal(monk(6,["shield"]),30);
 const s=derive(wearer("monk",["leather"],{advancement:levels("monk",2)}));
 assert.ok(codes(s).includes("monk-armor"));
});

// ---------------------------------------------------------------- hit points
test("hit points: rolls, average, retroactive Constitution, per-level bonuses",()=>{
 // Wizard, CON 14 (+2): 6+2, rolls 1+2 and 6+2, then the average 4+2.
 const rolled=build({baseAbilities:{str:8,dex:10,con:13,int:15,wis:10,cha:10},advancement:[{classId:"wizard"},{classId:"wizard",hpRoll:1},{classId:"wizard",hpRoll:6},{classId:"wizard"}],subclasses:{wizard:"evocation"}});
 assert.equal(derive(rolled).hp.max,25);
 // Amulet of Health sets CON 19 (+4): two more per level, for all four levels.
 const amulet=derive({...rolled,equipment:[{id:"amulet-of-health",attuned:true}]});
 check(amulet,{"abilities.con.score":19,"abilities.con.permanent":14,"hp.max":33});
 assert.equal(derive({...rolled,equipment:[{id:"amulet-of-health"}]}).hp.max,25,"no attunement, no effect");
 // A Constitution improvement at level 4 is retroactive: CON 16 (+3).
 const improved=structuredClone(rolled);improved.advancement[3].asi={con:2};
 assert.equal(derive(improved).hp.max,29);
 // Each level adds at least 1: d6 roll of 1 with CON 6 (-2).
 const frail=build({baseAbilities:{str:8,dex:10,con:5,int:15,wis:10,cha:10},advancement:[{classId:"wizard"},{classId:"wizard",hpRoll:1}]});
 assert.equal(derive(frail).hp.max,5,"6-2, then 1");
 const badRoll=derive(build({advancement:[{classId:"wizard"},{classId:"wizard",hpRoll:9}]}));
 assert.ok(codes(badRoll).includes("hp-roll-invalid"));assert.equal(badRoll.hp.max,12,"CON 11: 6, and the roll capped at 6");
 // Hill dwarf +1 per level and Draconic Resilience +1 per sorcerer level.
 const both=derive(build({race:{id:"dwarf",subraceId:"hill-dwarf",choices:{tool:["smiths-tools"]}},baseAbilities:{str:10,dex:10,con:10,int:10,wis:10,cha:13},advancement:levels("sorcerer",3),subclasses:{sorcerer:"draconic-bloodline"}}));
 assert.equal(both.hp.max,23,"CON 12: 6+1 + 2x(4+1) + 3 + 3");
 assert.deepEqual(both.hp.sources.map(x=>x.value),[17,3,3]);
});

// ---------------------------------------------------------------- attacks
test("weapons: ability, proficiency, versatile, thrown, magic bonus",()=>{
 // Fighter 1: STR 15 (+2), DEX 16 (+3), proficiency +2.
 let s=derive(wearer("fighter",["longsword","rapier","javelin","dagger","longbow","dart","net","blowgun",{id:"weapon-1-2-or-3",baseItemId:"longsword",bonus:1,name:"Longsword +1"},{id:"flame-tongue",baseItemId:"greatsword",attuned:true},{id:"staff-of-power",attuned:false}]));
 check(s,{"attacks.Longsword.ability":"str","attacks.Longsword.toHit":4,"attacks.Longsword.damage":"1d8+2","attacks.Longsword (two-handed).damage":"1d10+2","attacks.Rapier.ability":"dex","attacks.Rapier.toHit":5,"attacks.Rapier.damage":"1d8+3",
  "attacks.Javelin.ability":"str","attacks.Javelin.range":"5 ft. or 30/120 ft.","attacks.Dagger.ability":"dex","attacks.Dagger.damage":"1d4+3","attacks.Longbow.ability":"dex","attacks.Longbow.range":"150/600 ft.","attacks.Dart.toHit":5,"attacks.Net.damage":"","attacks.Blowgun.damage":"4",
  "attacks.Longsword +1.toHit":5,"attacks.Longsword +1.damage":"1d8+3","attacks.Longsword +1 (two-handed).damage":"1d10+3","attacks.Longsword +1.itemId":"weapon-1-2-or-3","attacks.Flame Tongue.damage":"2d6+2","attacks.Staff of Power.toHit":4,"attacks.Staff of Power.damage":"1d6+2","attacks.Unarmed strike.toHit":4,"attacks.Unarmed strike.damage":"3"});
 // Attuned, the staff is a +2 quarterstaff and adds 2 to AC and saves.
 s=derive(wearer("wizard",[{id:"staff-of-power",attuned:true}],{spells:["fire-bolt"]}));
 check(s,{"attacks.Staff of Power.toHit":6,"attacks.Staff of Power.damage":"1d6+4","attacks.Staff of Power (two-handed).damage":"1d8+4","ac.value":15,"proficiencies.saves.int.bonus":4,"attacks.Fire Bolt.toHit":4,"spellcasting.classes.wizard.saveDc":10});
 // A wizard is not proficient with a longsword: no proficiency bonus.
 s=derive(wearer("wizard",["longsword"]));
 check(s,{"attacks.Longsword.toHit":2,"attacks.Longsword.proficient":false,"attacks.Longsword.notes":["not proficient"]});
 // An elf is, by race.
 s=derive(wearer("wizard",["longsword"],{race:{id:"elf",subraceId:"high-elf",choices:{language:["Orc"],wizardCantrip:["light"]}}}));
 check(s,{"attacks.Longsword.toHit":4,"attacks.Longsword.proficient":true});
});
test("fighting styles on attack lines",()=>{
 const styled=(style,equipment,classId="fighter")=>derive(wearer(classId,equipment,{choices:{options:{[classId]:{"fighting-style":[style]}}}}));
 check(styled("archery",["longbow","dart","javelin"]),{"attacks.Longbow.toHit":7,"attacks.Dart.toHit":7,"attacks.Javelin.toHit":4});
 let s=styled("dueling",["longsword","greatsword","longbow"]);
 check(s,{"attacks.Longsword.damage":"1d8+4","attacks.Longsword (two-handed).damage":"1d10+2","attacks.Greatsword.damage":"2d6+2","attacks.Longbow.damage":"1d8+3"});
 s=styled("dueling",["shortsword",{id:"dagger",offHand:true}]);
 check(s,{"attacks.Shortsword.damage":"1d6+3","attacks.Dagger.damage":"1d4","attacks.Dagger.notes":["off hand"]});
 s=styled("two-weapon-fighting",["shortsword",{id:"dagger",offHand:true}]);
 check(s,{"attacks.Dagger.damage":"1d4+3"});
 s=styled("great-weapon-fighting",["greatsword","longsword","rapier"]);
 assert.deepEqual(atHeld(s,"attacks.Greatsword.notes"),["Great Weapon Fighting: reroll 1-2"]);assert.deepEqual(atHeld(s,"attacks.Longsword (two-handed).notes"),["Great Weapon Fighting: reroll 1-2"]);
 assert.deepEqual(atHeld(s,"attacks.Longsword.notes"),[]);assert.deepEqual(atHeld(s,"attacks.Rapier.notes"),[]);
 // An off-hand weapon with a negative modifier keeps the penalty.
 s=derive(wearer("fighter",["club",{id:"club",name:"Club (off hand)",offHand:true}],{baseAbilities:{str:7,dex:10,con:10,int:10,wis:10,cha:10}}));
 check(s,{"attacks.Club (off hand).damage":"1d4-1"});
 assert.ok(codes(derive(wearer("fighter",[],{choices:{options:{fighter:{"fighting-style":["two-weapon-fighting","archery"]}}}}))).includes("too-many-options"));
 assert.ok(codes(derive(wearer("paladin",[],{advancement:levels("paladin",2),choices:{options:{paladin:{"fighting-style":["archery"]}}}}))).includes("option-unknown"));
});
test("monk weapons, rage, sneak attack and smite notes",()=>{
 // Monk 5, STR 15 (+2), DEX 16 (+3): Dexterity and the d6 only without armour.
 const monk=equipment=>derive(wearer("monk",equipment,{advancement:levels("monk",5)}));
 check(monk(["club","longsword","greatclub"]),{"attacks.Club.ability":"dex","attacks.Club.damage":"1d6+3","attacks.Club.toHit":6,"attacks.Longsword.ability":"str","attacks.Longsword.proficient":false,"attacks.Greatclub.ability":"str","attacks.Greatclub.damage":"1d8+2","attacks.Unarmed strike.damage":"1d6+3"});
 check(monk(["club","leather"]),{"attacks.Club.ability":"str","attacks.Club.damage":"1d4+2","attacks.Unarmed strike.damage":"3"});
 // Barbarian 9 (rage damage +3): only melee attacks that use Strength.
 const b=wearer("barbarian",["greataxe","rapier","longbow"],{advancement:levels("barbarian",9),subclasses:{barbarian:"berserker"},effects:[effectTemplates.rage()]});
 let s=derive(b);
 check(s,{"attacks.Greataxe.damage":"1d12+5","attacks.Rapier.damage":"1d8+3","attacks.Longbow.damage":"1d8+3","attacks.Unarmed strike.damage":"6"});
 assert.deepEqual(atHeld(s,"attacks.Greataxe.notes"),["Rage +3"]);
 s=derive({...b,equipment:["greataxe","plate"]});
 check(s,{"attacks.Greataxe.damage":"1d12+2",resistances:[]});assert.ok(codes(s).includes("barbarian-heavy-armor"));
 assert.ok(codes(derive(wearer("fighter",[],{effects:[effectTemplates.rage()]}))).includes("rage-without-class"));
 s=derive(wearer("rogue",["rapier","mace","shortbow"],{advancement:levels("rogue",7),subclasses:{rogue:"thief"}}));
 assert.deepEqual(atHeld(s,"attacks.Rapier.notes"),["Sneak Attack +4d6"]);assert.deepEqual(atHeld(s,"attacks.Shortbow.notes"),["Sneak Attack +4d6"]);assert.deepEqual(atHeld(s,"attacks.Mace.notes"),[]);
 s=derive(wearer("paladin",["longsword","longbow"],{advancement:levels("paladin",11),subclasses:{paladin:"devotion"},baseAbilities:{str:14,dex:15,con:13,int:10,wis:13,cha:14}}));
 assert.deepEqual(atHeld(s,"attacks.Longsword.notes"),["Improved Divine Smite +1d8 radiant"]);assert.deepEqual(atHeld(s,"attacks.Longbow.notes"),[]);
});
test("damage cantrips scale with total level, from the catalog's own numbers",()=>{
 const lines=n=>Object.fromEntries(derive(wearer("wizard",[],{advancement:[...levels("wizard",1),...levels("fighter",n-1)],spells:[{id:"acid-splash",classId:"wizard"},{id:"chill-touch",classId:"wizard"},{id:"poison-spray",classId:"wizard"},{id:"ray-of-frost",classId:"wizard"},{id:"shocking-grasp",classId:"wizard"},{id:"light",classId:"wizard"}]})).attacks.filter(a=>a.kind==="spell").map(a=>[a.name,[a.damage,a.damageType,a.save]]));
 assert.deepEqual(lines(1),{"Acid Splash":["1d6","acid","dex"],"Chill Touch":["1d8","necrotic",null],"Poison Spray":["1d12","poison","con"],"Ray of Frost":["1d8","cold",null],"Shocking Grasp":["1d8","lightning",null]});
 assert.equal(lines(4)["Acid Splash"][0],"1d6");assert.equal(lines(5)["Acid Splash"][0],"2d6");assert.equal(lines(11)["Poison Spray"][0],"3d12");assert.equal(lines(17)["Shocking Grasp"][0],"4d8");
 // Eldritch Blast adds beams, not dice.
 const beams=n=>at(derive(wearer("warlock",[],{advancement:levels("warlock",n),subclasses:{warlock:"fiend"},spells:["eldritch-blast"]})),"attacks.Eldritch Blast");
 assert.deepEqual([1,5,11,17].map(n=>[beams(n).damage,beams(n).notes[0]]),[["1d10","1 beam"],["1d10","2 beams"],["1d10","3 beams"],["1d10","4 beams"]]);
});

// ---------------------------------------------------------------- saves, skills
test("background skills are replaced when already proficient",()=>{
 // Cleric picks Insight and Religion; Acolyte grants the same two.
 const b=wearer("cleric",[],{subclasses:{cleric:"life"},choices:{skills:{cleric:["Insight","Religion"]}}});
 let s=derive(b);
 assert.deepEqual(s.pending.filter(p=>p.source==="background"),[{source:"background",kind:"skill",count:1,replaces:"Insight"},{source:"background",kind:"skill",count:1,replaces:"Religion"}]);
 assert.deepEqual(codes(s),[]);
 s=derive({...b,background:{languages:["Giant","Dwarvish"],skillReplacements:["History","Stealth"]}});
 check(s,{"proficiencies.skills.History.sources":["background"],"proficiencies.skills.Stealth.sources":["background"],"proficiencies.skills.Insight.sources":["class:cleric"],pending:[]});
 // The same skill twice from race and class is reported.
 s=derive(wearer("ranger",[],{race:{id:"elf",subraceId:"high-elf",choices:{language:["Orc"],wizardCantrip:["light"]}},choices:{skills:{ranger:["Perception","Stealth","Survival"]}}}));
 assert.deepEqual(s.warnings.filter(w=>w.code==="skill-duplicate").map(w=>w.skill),["Perception"]);
 s=derive(wearer("fighter",[],{choices:{skills:{fighter:["Athletics","Survival","Perception"]}}}));
 assert.deepEqual(codes(s),["too-many-skills"]);
 s=derive(wearer("fighter",[],{choices:{skills:{fighter:["Athletics","Arcana"]}}}));
 assert.deepEqual(codes(s),["skill-not-on-list"]);
 s=derive(build({backgroundId:"hermit"}));assert.ok(codes(s).includes("background-unknown"));
 s=deriveSheet(build({backgroundId:"sailor",background:{}}),{...catalogs,backgrounds:[{id:"sailor",name:"Sailor",skills:["Athletics","Perception"],tools:["navigators-tools"],toolChoices:1,languageChoices:0,feature:{id:"ships-passage",name:"Ship's Passage"},equipment:[],gold:10}]});
 check(s,{"background.name":"Sailor","proficiencies.skills.Perception.sources":["background"],"features.ships-passage.source":"background"});
 assert.ok(s.proficiencies.tools.some(t=>t.id==="navigators-tools"));assert.deepEqual(s.pending.filter(p=>p.source==="background"),[{source:"background",kind:"tool",count:1}]);
});
test("expertise, Jack of All Trades and Remarkable Athlete",()=>{
 // Bard 2 + Fighter 7 (champion), level 9, proficiency +4: DEX 16 (+3), INT 11 (+0).
 const b=build({baseAbilities:{str:14,dex:15,con:13,int:10,wis:13,cha:13},advancement:[...levels("bard",2),...levels("fighter",7)],subclasses:{fighter:"champion"},choices:{skills:{bard:["Stealth","Arcana","History"]},tools:{bard:["lute","drum","flute"]},options:{fighter:{"fighting-style":["defense"]}}}});
 const s=derive(b);
 check(s,{proficiencyBonus:4,"proficiencies.skills.Stealth.bonus":7,"proficiencies.skills.Acrobatics.bonus":5,"proficiencies.skills.Athletics.bonus":4,"proficiencies.skills.Investigation.bonus":2,"proficiencies.skills.Perception.bonus":4,initiative:5,"passive.perception":14});
 // Fighter 7 alone: half proficiency (rounded up) on STR, DEX and CON checks only.
 const f=derive(build({baseAbilities:{str:14,dex:15,con:13,int:10,wis:13,cha:13},advancement:levels("fighter",7),subclasses:{fighter:"champion"}}));
 check(f,{proficiencyBonus:3,"proficiencies.skills.Acrobatics.bonus":5,"proficiencies.skills.Investigation.bonus":0,initiative:5});
 const e=derive(wearer("rogue",[],{choices:{skills:{rogue:["Stealth","Acrobatics","Deception","Insight"]},options:{rogue:{expertise:["Stealth","Arcana"]}}}}));
 check(e,{"proficiencies.skills.Stealth.bonus":7,"proficiencies.skills.Stealth.expertise":true,"proficiencies.skills.Arcana.expertise":false});
 assert.ok(codes(e).includes("expertise-without-proficiency"));
 // Monk 14 is proficient in every save; a rogue 15 adds Wisdom.
 assert.ok(Object.values(derive(wearer("monk",[],{advancement:levels("monk",14)})).proficiencies.saves).every(x=>x.proficient));
 assert.equal(derive(wearer("rogue",[],{advancement:levels("rogue",15)})).proficiencies.saves.wis.proficient,true);
 assert.equal(derive(wearer("rogue",[],{advancement:levels("rogue",14)})).proficiencies.saves.wis.proficient,false);
});

// ---------------------------------------------------------------- spells
test("known and prepared limits, spell level and list warnings",()=>{
 const sorcerer=spells=>derive(wearer("sorcerer",[],{subclasses:{sorcerer:"draconic-bloodline"},spells}));
 assert.deepEqual(codes(sorcerer(["fire-bolt","light","mage-hand","prestidigitation","magic-missile","shield"])),[]);
 assert.deepEqual(codes(sorcerer(["fire-bolt","light","mage-hand","prestidigitation","message","magic-missile","shield","sleep"])),["too-many-cantrips","too-many-spells"]);
 assert.deepEqual(codes(sorcerer(["fireball"])),["spell-level-too-high"]);
 assert.deepEqual(codes(sorcerer(["cure-wounds"])),["spell-not-on-list"]);
 assert.deepEqual(codes(sorcerer(["no-such-spell"])),["spell-unknown"]);
 // Cleric 1, WIS 14 (+2): three prepared. Domain spells never count.
 const cleric=spells=>derive(wearer("cleric",[],{subclasses:{cleric:"life"},spells}));
 const p=id=>({id,prepared:true});
 assert.deepEqual(codes(cleric([p("guiding-bolt"),p("shield-of-faith"),p("sanctuary"),p("bless"),p("cure-wounds"),"command"])),[]);
 assert.deepEqual(codes(cleric([p("guiding-bolt"),p("shield-of-faith"),p("sanctuary"),p("command")])),["too-many-spells"]);
 const s=cleric([p("guiding-bolt"),"command",p("bless")]);
 check(s,{"spells.guiding-bolt.prepared":true,"spells.command.prepared":false,"spells.bless.source":"subclass","spells.guiding-bolt.level":1,"spells.guiding-bolt.school":"evocation"});
 assert.equal(s.spells.filter(x=>x.id==="bless").length,1);
 // Warlock: the Fiend's list is open, and an arcanum does not count as known.
 const w=derive(wearer("warlock",[],{advancement:levels("warlock",11),subclasses:{warlock:"fiend"},spells:["fireball","burning-hands","circle-of-death"]}));
 assert.deepEqual(w.warnings.filter(x=>x.code.startsWith("spell")),[]);
 check(w,{"spells.circle-of-death.uses":{max:1,recharge:"long-rest"},"spellcasting.classes.warlock.listSource.extraIds":["burning-hands","command","blindness-deafness","scorching-ray","fireball","stinking-cloud","fire-shield","wall-of-fire","flame-strike","hallow"]});
 // Two casting classes: the entry must say whose spell it is when both lists have it.
 const two=derive(build({baseAbilities:{str:10,dex:10,con:10,int:10,wis:14,cha:14},advancement:[...levels("cleric",1),...levels("druid",1)],subclasses:{cleric:"life"},spells:["entangle","guidance","bless"]}));
 assert.deepEqual(two.warnings.filter(x=>x.code==="spell-without-class").map(x=>x.spellId),["guidance"]);
 check(two,{"spells.entangle.classId":"druid"});
});

// ---------------------------------------------------------------- effects, conditions
test("effects from the ledger: add, set, minimum, maximum and roll modes",()=>{
 const b=wearer("fighter",["longsword"]);
 const ops=operations=>({id:"x"+JSON.stringify(operations).length,operations});
 let s=derive({...b,effects:[ops([{kind:"add",stat:"ac",value:2},{kind:"add",stat:"attack",value:1},{kind:"add",stat:"damage",value:2},{kind:"add",stat:"saves",value:1},{kind:"add",stat:"abilityChecks",value:1},{kind:"add",stat:"initiative",value:5},{kind:"add",stat:"speed",value:10},{kind:"add",stat:"hpMax",value:5},{kind:"add",stat:"ability.str",value:2}])]});
 // STR 17 (+3) now. AC 13+2, attack 3+2+1, damage 1d8+3+2.
 check(s,{"abilities.str.score":17,"abilities.str.permanent":15,"ac.value":15,"attacks.Longsword.toHit":6,"attacks.Longsword.damage":"1d8+5","proficiencies.saves.str.bonus":6,"proficiencies.saves.wis.bonus":3,"proficiencies.skills.Athletics.bonus":4,initiative:9,speed:40,"hp.max":17});
 s=derive({...b,effects:[ops([{kind:"set",stat:"ability.str",value:21},{kind:"minimum",stat:"ac",value:16},{kind:"maximum",stat:"speed",value:15},{kind:"roll-mode",roll:"attack",mode:"advantage"},{kind:"defense",damage:"cold",mode:"immunity"},{kind:"defense",damage:"fire",mode:"vulnerability"}])]});
 check(s,{"abilities.str.score":21,"ac.value":16,speed:15,immunities:["cold"],vulnerabilities:["fire"],"attacks.Longsword.toHit":7});
 assert.ok(s.ac.formula.endsWith("; minimum 16 (effects)"));assert.deepEqual(s.rollNotes,[{roll:"attack",mode:"advantage",source:"effects"}]);
 s=derive({...b,effects:[ops([{kind:"set",stat:"ac",value:12},{kind:"add",stat:"criticalThreshold",value:-1}])]});
 check(s,{"ac.value":12,criticalRange:19});
 // Only a list of definitions is read, each one checked by effects.js. A ready-made ledger is not: its entries were never
 // checked here, so it is ignored with a warning and left untouched.
 let ledger=applyEffect(createLedger(),{id:"shield-of-faith",duration:{kind:"rounds",rounds:100},operations:[{kind:"add",stat:"ac",value:2}]},{instanceId:"a",targetId:"hero",sourceId:"cleric",round:3}).ledger;
 ledger=applyEffect(ledger,{id:"potion",resource:{max:1,recovery:"never"},operations:[{kind:"add",stat:"ac",value:5}]},{instanceId:"c",targetId:"hero",sourceId:"x"}).ledger;
 const frozen=JSON.stringify(ledger);
 s=deriveSheet({...b,effects:ledger},catalogs);
 check(s,{"ac.value":13});assert.equal(JSON.stringify(ledger),frozen);assert.deepEqual(codes(s),["effect-invalid"]);
 const forged={version:1,seen:[],effects:[{instanceId:"a",targetId:"hero",sourceId:"x",expiresAt:null,remaining:null,definition:{id:"x",operations:[{kind:"set",stat:"ac",value:"<img src=x>"},{kind:"set",stat:"initiative",value:"<img src=x>"},{kind:"set",stat:"ability.str",value:"<img src=x>"}]}}]};
 s=deriveSheet({...b,effects:forged},catalogs);
 check(s,{"ac.value":13,initiative:3,"abilities.str.score":15});assert.ok(!JSON.stringify(s).includes("<img"));
 // the same definitions given as a list are read, and a limited one is only listed
 s=derive({...b,effects:ledger.effects.map(e=>e.definition)});
 check(s,{"ac.value":15});assert.equal(s.limitedEffects.length,1);
 // Conflicting fixed values are a warning, not a crash.
 s=derive({...b,effects:[ops([{kind:"set",stat:"ac",value:12}]),ops([{kind:"set",stat:"ac",value:15},{kind:"add",stat:"speed",value:5}])]});
 assert.deepEqual(codes(s),["effects-conflict"]);check(s,{"ac.value":13});
 s=derive({...b,effects:[{id:"bad",operations:[{kind:"script"}]}]});
 assert.deepEqual(codes(s),["effect-invalid"]);
});
// The live table works out AC and speed under the active effects in play with effects.js applyStat; the sheet's build effects
// go through the same function, so a number is the same whether an effect comes from the build or is put on at the table.
test("build effects and effects in play work a number out the same way (effects.js applyStat)",()=>{
 const E=require("../engine/effects");
 const b=wearer("fighter",["longsword"]);
 const plain=derive(b);
 for(const operations of [[{kind:"add",stat:"ac",value:2},{kind:"minimum",stat:"ac",value:18}],[{kind:"add",stat:"ac",value:3},{kind:"maximum",stat:"ac",value:14}],[{kind:"set",stat:"ac",value:11},{kind:"add",stat:"ac",value:4}],
  [{kind:"add",stat:"speed",value:10},{kind:"maximum",stat:"speed",value:35}],[{kind:"set",stat:"speed",value:0}]]){
  const definition={id:"x",operations},stat=operations[0].stat;
  const summary=E.summarizeEffects(applyEffect(createLedger(),definition,{instanceId:"live",targetId:"hero",sourceId:"dm"}).ledger,"hero");
  const built=derive({...b,effects:[definition]});
  assert.equal(stat==="ac"?built.ac.value:built.speed,E.applyStat(summary,stat,stat==="ac"?plain.ac.value:plain.speed),JSON.stringify(operations));
 }
 // an effect put on at the table changes nothing stored with the build: the derived sheet without it is unchanged
 assert.deepEqual(derive(b),plain);
});
test("conditions: roll notes and the numbers the SRD gives",()=>{
 const b=wearer("fighter",[],{advancement:levels("fighter",3)});
 // HP 10+2 + 2x(6+2) = 28, speed 30.
 const sheet=conditions=>derive({...b,conditions});
 check(sheet([]),{"hp.max":28,speed:30,rollNotes:[],conditions:[]});
 let s=sheet(["poisoned"]);
 assert.deepEqual(s.rollNotes,[{roll:"attack",mode:"disadvantage",source:"poisoned"},{roll:"check",mode:"disadvantage",source:"poisoned"}]);
 check(s,{"conditions.poisoned.name":"Poisoned"});assert.equal(s.conditions[0].effects.length,1);
 check(sheet(["grappled"]),{speed:0});
 s=sheet(["restrained"]);
 check(s,{speed:0});assert.ok(s.rollNotes.some(n=>n.roll==="save:dex"&&n.mode==="disadvantage"));assert.ok(s.rollNotes.some(n=>n.roll==="attack-against"&&n.mode==="advantage"));
 s=sheet(["paralyzed"]);
 assert.ok(s.rollNotes.some(n=>n.roll==="save:str"&&n.mode==="automatic-failure"));assert.ok(s.rollNotes.some(n=>n.roll==="actions"&&n.mode==="blocked"));
 const ex=n=>sheet([{id:"exhaustion",level:n}]);
 check(ex(1),{speed:30,"hp.max":28,rollNotes:[{roll:"check",mode:"disadvantage",source:"exhaustion"}]});
 check(ex(2),{speed:15,"hp.max":28});
 check(ex(3),{speed:15,"hp.max":28});assert.equal(ex(3).rollNotes.length,3);
 check(ex(4),{speed:15,"hp.max":14});
 check(ex(5),{speed:0,"hp.max":14});
 assert.equal(ex(4).conditions[0].effects.length,4);
 assert.deepEqual(codes(sheet(["sleepy"])),["condition-unknown"]);
});

// ---------------------------------------------------------------- campaign entries
test("custom campaign weapon, armour, item, feat, feature and spell work like SRD ones",()=>{
 const b=wearer("fighter",[
  {name:"Pumpkin Flail",damage:"2d4",damageType:"bludgeoning",category:"martial",kind:"melee",properties:["versatile","reach"],versatile:"2d6",attackBonus:1,damageBonus:2},
  {id:"bone-bow",attuned:true,equipped:false},
  {name:"Cobweb Mail",baseAc:15,dex:"max3",category:"medium",acBonus:1,stealthDisadvantage:false},
  {name:"Lantern Charm",acBonus:1,saveBonus:2,attackBonus:1,damageBonus:1,abilityBonus:{con:2},resistances:["necrotic"],senses:{darkvision:30},speedBonus:5}
 ],{custom:{weapons:[{id:"bone-bow",name:"Bone Bow",damage:"1d10",damageType:"necrotic",category:"martial",kind:"ranged",properties:["ammunition","two-handed"],range:[100,400],attackBonus:2,damageBonus:2,attunement:true}],
   feats:[{id:"ghost-touched",name:"Ghost Touched",hpPerLevel:2,initiativeBonus:3,proficiencies:{skills:["Arcana"],saves:["wis"],languages:["Ghostly"]},uses:{max:2,recharge:"short-rest"}}],
   features:[{id:"candy-rush",name:"Candy Rush",uses:{max:1,recharge:"long-rest"},speedBonus:10}],
   spells:[{id:"wisp-bolt",name:"Wisp Bolt",level:0,school:"evocation",range:"90 feet",damage:"1d6",damageType:"radiant",attack:"ranged",classes:["wizard"]}]},
  advancement:[...levels("fighter",4,{4:{feat:"ghost-touched"}}),{classId:"wizard"}],baseAbilities:{str:14,dex:15,con:13,int:12,wis:13,cha:10},
  features:["candy-rush",{name:"Night Eyes",senses:{darkvision:60},source:"campaign"}],spells:["wisp-bolt"]});
 const s=derive(b);
 // Level 5 (+3). STR 15 (+2), DEX 16 (+3), CON 14+2 = 16 (+3), INT 13 (+1).
 // Lantern Charm: +1 attack and +1 damage on every weapon.
 check(s,{"attacks.Pumpkin Flail.toHit":7,"attacks.Pumpkin Flail.damage":"2d4+5","attacks.Pumpkin Flail (two-handed).damage":"2d6+5","attacks.Pumpkin Flail.range":"10 ft.","attacks.Bone Bow.toHit":9,"attacks.Bone Bow.damage":"1d10+6","attacks.Bone Bow.damageType":"necrotic","attacks.Bone Bow.range":"100/400 ft.",
  "ac.value":20,"ac.formula":"15 (Cobweb Mail) + 3 (Dexterity) + 1 (Cobweb Mail bonus) + 1 (Lantern Charm)","proficiencies.saves.wis.bonus":7,"proficiencies.saves.wis.proficient":true,"proficiencies.saves.dex.bonus":5,
  // HP: 10+3, 3x(6+3), 4+3 = 47, +2 per level from the feat.
  "hp.max":57,initiative:6,speed:45,"senses.darkvision":60,resistances:["necrotic"],"proficiencies.skills.Arcana.proficient":true,
  "features.ghost-touched.uses":{max:2,recharge:"short-rest"},"features.candy-rush.uses":{max:1,recharge:"long-rest"},"features.night-eyes.source":"campaign",
  "attacks.Wisp Bolt.toHit":4,"attacks.Wisp Bolt.damage":"2d6","attacks.Wisp Bolt.damageType":"radiant","attunement.used":1});
 assert.ok(s.languages.includes("Ghostly"));assert.deepEqual(codes(s),[]);
 // The same weapon given inline, without the catalog entry.
 const inline=derive(wearer("fighter",[{name:"Bone Bow",damage:"1d10",damageType:"necrotic",category:"martial",kind:"ranged",properties:["ammunition","two-handed"],range:[100,400],attackBonus:2,damageBonus:2}]));
 check(inline,{"attacks.Bone Bow.toHit":7,"attacks.Bone Bow.damage":"1d10+5"});
 // The SRD feat checks its prerequisite.
 const grappler=n=>derive(build({baseAbilities:{str:n,dex:10,con:10,int:10,wis:10,cha:10},advancement:levels("fighter",4,{4:{feat:"grappler"}})}));
 assert.ok(codes(grappler(11)).includes("feat-prerequisite"));assert.ok(!codes(grappler(12)).includes("feat-prerequisite"));
 assert.equal(at(grappler(12),"features.grappler.source"),"feat:fighter:4");
});

// ---------------------------------------------------------------- improvements, overrides
test("ability score improvements: due levels, the cap of 20, Primal Champion",()=>{
 let s=derive(build({baseAbilities:{str:15,dex:10,con:10,int:10,wis:10,cha:10},advancement:levels("fighter",8,{4:{asi:{str:2}},6:{asi:{str:2}},8:{asi:{str:2}}})}));
 check(s,{"abilities.str.score":20});assert.ok(codes(s).includes("asi-above-20"));
 s=derive(build({advancement:levels("fighter",4,{3:{asi:{str:2}},4:{asi:{str:3}}})}));
 assert.deepEqual(codes(s).filter(c=>c.startsWith("asi")),["asi-not-due","asi-invalid"]);check(s,{"abilities.str.score":13});
 s=derive(build({advancement:levels("fighter",4)}));
 assert.ok(s.pending.some(p=>p.kind==="asi-or-feat"&&p.classLevel===4));
 s=derive(build({race:{id:"half-orc"},baseAbilities:{str:15,dex:10,con:15,int:10,wis:10,cha:10},advancement:levels("barbarian",20,{4:{asi:{str:2}},8:{asi:{str:1,con:1}},12:{asi:{con:2}},16:{asi:{con:2}},19:{asi:{dex:2}}}),subclasses:{barbarian:"berserker"}}));
 // STR 17+2+1 = 20, CON 16+1+2 = 19 then capped at 20; +4 each at level 20, to at most 24.
 check(s,{"abilities.str.score":24,"abilities.con.score":24,"features.rage.uses.max":"unlimited","ac.value":18});
});
test("manual overrides win and are reported",()=>{
 const b=wearer("fighter",["longsword"]);
 const s=derive({...b,overrides:{ac:19,hpMax:40,speed:35,"abilities.str":20,"nonsense.field":1}});
 // STR 20 (+5) flows into the attack line; the other overrides are final values.
 check(s,{"ac.value":19,"hp.max":40,speed:35,"speeds.walk":35,"abilities.str.score":20,"abilities.str.mod":5,"attacks.Longsword.toHit":7,"attacks.Longsword.damage":"1d8+5"});
 assert.deepEqual(s.overridden,[{field:"abilities.str",derived:15,value:20},{field:"ac",derived:13,value:19},{field:"hpMax",derived:12,value:40},{field:"speed",derived:30,value:35}]);
 assert.deepEqual(codes(s),["override-unknown"]);
 assert.deepEqual(derive(b).overridden,[]);
});

// ---------------------------------------------------------------- level up
test("level-up choices: fighter 3 to 4, wizard 1 to 2, warlock 2 to 3",()=>{
 let up=deriveLevelUp(heroes.fighter(3),"fighter",catalogs);
 check(up,{classId:"fighter",classLevel:4,characterLevel:4,newClass:false,proficiencyBonus:2,features:[]});
 assert.deepEqual(up.choices,[{kind:"hp",die:10,average:6,methods:["average","roll"],constitutionMod:2},{kind:"asi-or-feat",points:2,maximum:20,feats:[{id:"grappler",name:"Grappler"}]}]);
 up=deriveLevelUp(heroes.wizard(1),"wizard",catalogs);
 check(up,{classLevel:2,features:[],subclassFeature:true,slots:[3]});
 assert.deepEqual(up.choices,[{kind:"hp",die:6,average:4,methods:["average","roll"],constitutionMod:2},{kind:"subclass",options:[{id:"evocation",name:"School of Evocation"}]},{kind:"spell",count:2,from:"wizard",into:"spellbook",maxSpellLevel:1},{kind:"prepared-spells",limit:5,maxSpellLevel:1,from:"wizard"}]);
 up=deriveLevelUp(heroes.warlock(2),"warlock",catalogs);
 check(up,{classLevel:3,features:["Pact Boon"],pact:{count:2,slotLevel:2,recovery:"short-or-long-rest"}});
 assert.deepEqual(up.choices,[{kind:"hp",die:8,average:5,methods:["average","roll"],constitutionMod:1},{kind:"spell",count:1,from:"warlock",maxSpellLevel:2},{kind:"spell-swap",count:1,optional:true,from:"warlock",maxSpellLevel:2},{kind:"pact-boon",count:1,feature:"Pact Boon"}]);
});
test("level-up choices: cantrips, subclass options and a new class",()=>{
 let up=deriveLevelUp(heroes.sorcerer(3),"sorcerer",catalogs);
 assert.deepEqual(up.choices.map(c=>c.kind),["hp","asi-or-feat","cantrip","spell","spell-swap"]);
 assert.deepEqual(up.choices[2],{kind:"cantrip",count:1,from:"sorcerer"});
 up=deriveLevelUp(heroes.druid(1),"druid",catalogs);
 assert.deepEqual(up.choices.map(c=>c.kind),["hp","subclass","cantrip","prepared-spells"]);
 assert.deepEqual(up.choices[2],{kind:"cantrip",count:1,feature:"Bonus Cantrip",from:"druid",ifSubclass:"land"});
 up=deriveLevelUp(heroes.ranger(2),"ranger",catalogs);
 assert.deepEqual(up.choices.map(c=>c.kind),["hp","subclass","hunters-prey","spell","spell-swap"]);
 // A fighter (STR 16, DEX 14, WIS 13, CHA 11) taking a level of rogue, then of bard.
 up=deriveLevelUp(heroes.fighter(5),"rogue",catalogs);
 check(up,{classId:"rogue",classLevel:1,characterLevel:6,newClass:true,warnings:[]});
 assert.deepEqual(up.choices.map(c=>c.kind),["hp","multiclass","skill","expertise"]);
 assert.deepEqual(up.choices[1],{kind:"multiclass",prerequisitesMet:true,grant:{armor:["light"],skillChoices:1,skillPool:"rogue",tools:["thieves-tools"]}});
 up=deriveLevelUp(heroes.fighter(5),"bard",catalogs);
 assert.deepEqual(up.warnings.map(w=>w.classId),["bard"]);assert.equal(up.choices[1].prerequisitesMet,false);
 assert.deepEqual(up.choices.map(c=>c.kind),["hp","multiclass","skill","tool","cantrip","spell"]);
 check(up,{slots:[2]});
 assert.throws(()=>deriveLevelUp(build({advancement:levels("fighter",20)}),"fighter",catalogs),RangeError);
 assert.throws(()=>deriveLevelUp(build(),"artificer",catalogs),RangeError);
});

// ---------------------------------------------------------------- legacy sheet
test("legacy mapping gives the flat fields the current sheet stores",()=>{
 const b=build({race:{id:"dragonborn",choices:{ancestry:["gold"]}},baseAbilities:{str:15,dex:10,con:13,int:8,wis:12,cha:14},advancement:[...levels("paladin",6,{4:{asi:{cha:2}}}),...levels("warlock",3)],subclasses:{paladin:"devotion",warlock:"fiend"},
  choices:{skills:{paladin:["Athletics","Persuasion"]},options:{paladin:{"fighting-style":["dueling"]},warlock:{"eldritch-invocation":["agonizing-blast","devils-sight"],"pact-boon":["blade"]}}},
  equipment:["chain-mail","shield","longsword",{id:"javelin",quantity:5},{id:"rope-hempen-50-feet",equipped:false}],spells:[{id:"eldritch-blast",classId:"warlock"},{id:"bless",classId:"paladin",prepared:true},{id:"command",classId:"paladin"}]});
 const legacy=toLegacySheet(derive(b),b);
 assert.deepEqual(Object.keys(legacy),["background","profs","cls","race","level","ac","hpMax","speed","hitDice","abil","saves","skills","spellAbil","attacks","rolls","features","spells","inventory"]);
 assert.equal(legacy.background,"Acolyte");
 const profLines=legacy.profs.split("\n");
 assert.match(profLines[0],/^Languages: Common, Draconic\b.*Giant.*Dwarvish/);assert.match(profLines[1],/^Armor: .*heavy armor.*shields/);assert.equal(profLines[2],"Weapons: simple weapons, martial weapons");
 assert.equal(legacy.cls,"Paladin 6 / Warlock 3");assert.equal(legacy.race,"Dragonborn");assert.equal(legacy.level,9);assert.equal(legacy.ac,18);assert.equal(legacy.hpMax,64);assert.equal(legacy.speed,30);assert.equal(legacy.hitDice,"6d10 + 3d8");
 assert.deepEqual(legacy.abil,{str:17,dex:10,con:13,int:8,wis:12,cha:17});
 assert.deepEqual(legacy.saves,{str:false,dex:false,con:false,int:false,wis:true,cha:true});
 assert.equal(Object.keys(legacy.skills).length,18);assert.equal(legacy.skills.Athletics,1);assert.equal(legacy.skills.Stealth,0);assert.equal(legacy.skills.Insight,1);
 assert.equal(legacy.spellAbil,"cha");
 // a sheet saved holding more than two hands: the shield and the longsword fill both, the javelins are carried and say why
 assert.deepEqual(legacy.attacks,[{name:"Longsword",hit:7,dmg:"1d8+5 slashing"},{name:"Unarmed strike",hit:7,dmg:"4 bludgeoning"},{name:"Eldritch Blast",hit:7,dmg:"1d10+3 force"}]);
 assert.ok(legacy.features.split("\n").includes("Lay on Hands (30 hit points / long rest)"));assert.ok(legacy.features.split("\n").includes("Channel Divinity (1 / short or long rest)"));
 assert.deepEqual(legacy.spells.split("\n"),["Paladin: save DC 15, attack +7","Warlock: save DC 15, attack +7","Slots: 1st 4, 2nd 2","Pact slots: 2 at 2nd level","Cantrips: Eldritch Blast","1st level: Bless, Command (unprepared), Protection from Evil and Good*, Sanctuary*","2nd level: Lesser Restoration*, Zone of Truth*"]);
 assert.deepEqual(legacy.inventory.split("\n"),["Chain mail","Shield","Longsword","5 x Javelin (carried: no free hand)","Rope, hempen (50 feet) (carried)"]);
 // A rogue with expertise maps to 2, and at most twelve attack lines are kept.
 const rogue=toLegacySheet(derive(heroes.rogue(11)),heroes.rogue(11));
 assert.equal(rogue.skills.Stealth,2);assert.equal(rogue.spellAbil,"cha");
 const lines=derive(wearer("fighter",["longsword"]));lines.attacks=Array.from({length:20},(_,i)=>({...lines.attacks[0],name:"Line "+i}));
 const many=toLegacySheet(lines,{});
 assert.equal(many.attacks.length,12);assert.ok(many.attacks.every(a=>a.name.length<=40&&a.dmg.length<=40&&Number.isInteger(a.hit)));
 // A save cantrip has no attack roll: the row carries the saving throw, and the damage text is dice and type.
 assert.deepEqual(toLegacySheet(derive(heroes.cleric(1)),{}).attacks.find(a=>a.name==="Sacred Flame"),{name:"Sacred Flame",hit:0,dmg:"1d8 radiant",save:{dc:13,abil:"dex"}});
});

test("invocation prerequisites are checked against level, pact boon and cantrips",()=>{
 const warlock=(n,invocations,more={})=>derive(wearer("warlock",[],{advancement:levels("warlock",n),subclasses:{warlock:"fiend"},choices:{options:{warlock:{"eldritch-invocation":invocations,...more}}},spells:["chill-touch"]}));
 const missing=s=>s.warnings.filter(w=>w.code==="invocation-prerequisite").map(w=>w.id);
 assert.deepEqual(missing(warlock(2,["agonizing-blast","devils-sight"])),["agonizing-blast"],"needs the eldritch blast cantrip");
 assert.deepEqual(missing(warlock(5,["mire-the-mind","thirsting-blade","one-with-shadows"],{"pact-boon":["tome"]})),["thirsting-blade"],"needs Pact of the Blade");
 assert.deepEqual(missing(warlock(5,["mire-the-mind","thirsting-blade","one-with-shadows"],{"pact-boon":["blade"]})),[]);
 assert.deepEqual(missing(warlock(2,["mire-the-mind","devils-sight"])),["mire-the-mind"],"needs warlock level 5");
 // Invocation and pact boon spells are listed without counting as known.
 const s=warlock(3,["armor-of-shadows","misty-visions"],{"pact-boon":["chain"]});
 assert.deepEqual(s.spells.filter(x=>x.source==="invocation").map(x=>x.id),["find-familiar","mage-armor","silent-image"]);
 assert.ok(!codes(s).includes("too-many-spells"));
});
test("every class, level and race derives without failing, and can level up",()=>{
 const {srdSubclasses}=require("../engine/class-options-2014");
 const {subclassUnlocks}=require("../engine/subclasses-2014");
 const races=[{id:"dragonborn"},{id:"dwarf",subraceId:"hill-dwarf"},{id:"elf",subraceId:"high-elf"},{id:"gnome",subraceId:"rock-gnome"},{id:"half-elf"},{id:"half-orc"},{id:"halfling",subraceId:"lightfoot-halfling"},{id:"human"},{id:"tiefling"}];
 let count=0;
 for(const [i,classId] of Object.keys(heroes).entries())for(let n=1;n<=20;n++){
  const b=build({race:races[(i+n)%races.length],baseAbilities:{str:15,dex:14,con:13,int:12,wis:10,cha:8},advancement:levels(classId,n),subclasses:n>=subclassUnlocks[classId]?{[classId]:srdSubclasses[classId]}:{},equipment:["leather","dagger","shield"]});
  const s=derive(b);
  assert.equal(s.level,n);assert.equal(s.proficiencyBonus,2+Math.floor((n-1)/4));
  assert.ok(Number.isInteger(s.hp.max)&&s.hp.max>=n,classId+" "+n+" hp");assert.ok(Number.isInteger(s.ac.value)&&s.ac.value>=10);
  assert.ok(s.features.every(f=>f.id&&f.name&&f.source&&(f.uses===null||f.uses.max!==undefined)));
  assert.equal(Object.values(s.hp.hitDice).reduce((a,x)=>a+x,0),n);
  assert.doesNotThrow(()=>JSON.stringify(s));assert.ok(toLegacySheet(s,b).cls.endsWith(" "+n));
  if(n<20)for(const next of Object.keys(heroes)){const up=deriveLevelUp(b,next,catalogs);assert.equal(up.characterLevel,n+1);assert.equal(up.choices[0].kind,"hp");}
  count++;
 }
 assert.equal(count,240);
});

// ---------------------------------------------------------------- record, purity, browser
test("the record extends character-build.js and nothing is mutated",()=>{
 const {normalizeBuild}=require("../engine/character-build");
 for(const classId of Object.keys(heroes)){
  const b=heroes[classId](11);
  assert.equal(normalizeBuild(b).advancement.length,11);
 }
 assert.throws(()=>derive({...build(),version:2}),RangeError);
 assert.throws(()=>derive({...build(),advancement:[{classId:"artificer"}]}),RangeError);
 const bare=derive({version:1,ruleset:"5e-2014",race:{id:"human"},baseAbilities:{str:10,dex:10,con:10,int:10,wis:10,cha:10},advancement:[{classId:"fighter"}]});
 check(bare,{level:1,"hp.max":10,"ac.value":10,speed:30,background:null});
 assert.deepEqual(bare.pending,[{source:"class:fighter",kind:"fighting-style",count:1},{source:"race",kind:"language",count:1},{source:"background",kind:"background",count:1},{source:"class:fighter",kind:"skill",count:2}]);
 const empty=deriveSheet(build({equipment:["longsword","no-such-thing"],spells:[]}),{});
 check(empty,{"ac.value":10,"attacks.Unarmed strike.toHit":2});assert.equal(at(empty,"equipment.longsword.kind"),"item");
 const frozenCatalogs=JSON.stringify(catalogs);
 derive(heroes.warlock(11));derive(heroes.cleric(11));
 assert.equal(JSON.stringify(catalogs),frozenCatalogs);
});
test("loads in a browser-like context as a plain script",()=>{
 const dir=path.join(__dirname,"..","engine");
 const names={races:"races-2014",classes:"classes-2014",subclasses:"subclasses-2014",backgrounds:"backgrounds-2014",multiclass:"multiclass-2014",build:"character-build",options:"class-options-2014",spellcasting:"spellcasting-2014",effects:"effects",itemEffects:"item-effects"};
 // No require, module or process in this context: only what a page has.
 const context=vm.createContext({structuredClone});
 const cache={};
 // The loader docs/derive-sheet.md describes: each CommonJS engine file is
 // wrapped in a function, as a page would do after fetching its text.
 const load=name=>{
  if(cache[name])return cache[name].exports;
  const module=cache[name]={exports:{}};
  const source=fs.readFileSync(path.join(dir,name+".js"),"utf8");
  vm.runInContext("(function(module,exports,require){"+source+"\n})",context)(module,module.exports,request=>{
   assert.match(request,/^\.\/[a-z0-9-]+$/,"only sibling engine modules are needed");
   return load(request.slice(2));
  });
  return module.exports;
 };
 context.DiabolicEngine=Object.fromEntries(Object.entries(names).map(([key,name])=>[key,load(name)]));
 vm.runInContext(fs.readFileSync(path.join(dir,"derive-sheet.js"),"utf8"),context);
 assert.equal(typeof context.DeriveSheet.deriveSheet,"function");
 const b=heroes.paladin(11);
 context.input=JSON.stringify([b,catalogs]);
 const fromBrowser=vm.runInContext("(function(){const [b,c]=JSON.parse(input);const s=DeriveSheet.deriveSheet(b,c);return JSON.stringify([s,DeriveSheet.toLegacySheet(s,b),DeriveSheet.deriveLevelUp(b,'paladin',c)]);})()",context);
 const s=derive(b);
 assert.equal(fromBrowser,JSON.stringify([s,toLegacySheet(s,b),deriveLevelUp(b,"paladin",catalogs)]));
 // Without the engine modules it says what is missing.
 assert.throws(()=>vm.runInContext(fs.readFileSync(path.join(dir,"derive-sheet.js"),"utf8"),vm.createContext({})),/missing engine module races/);
});
