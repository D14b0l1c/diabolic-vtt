// Derives a full 2014 character sheet from a build record. Pure: no I/O, no
// clock, no randomness; the same build and catalogs always give the same
// sheet. Rules numbers follow the SRD 5.1 (see LICENSE-SRD.md); this file holds
// numbers, ids and short names only, never rules text.
//
// Node: require("./derive-sheet"). Browser: load as a plain script after
// putting the ten engine modules it needs on globalThis.DiabolicEngine (see
// docs/derive-sheet.md); the API then appears as globalThis.DeriveSheet.
(function(root,factory){
 if(typeof module==="object"&&module&&module.exports){
  module.exports=factory({races:require("./races-2014"),classes:require("./classes-2014"),subclasses:require("./subclasses-2014"),backgrounds:require("./backgrounds-2014"),multiclass:require("./multiclass-2014"),build:require("./character-build"),options:require("./class-options-2014"),spellcasting:require("./spellcasting-2014"),effects:require("./effects"),itemEffects:require("./item-effects")});
 }else{
  const deps=root.DiabolicEngine;
  for(const k of ["races","classes","subclasses","backgrounds","multiclass","build","options","spellcasting","effects","itemEffects"])if(!deps||!deps[k])throw new Error("derive-sheet: missing engine module "+k);
  root.DeriveSheet=factory(deps);
 }
})(typeof globalThis!=="undefined"?globalThis:this,function(E){
"use strict";
const ABIL=["str","dex","con","int","wis","cha"];
const ABILITY_NAMES={Strength:"str",Dexterity:"dex",Constitution:"con",Intelligence:"int",Wisdom:"wis",Charisma:"cha"};
const SKILLS={Acrobatics:"dex","Animal Handling":"wis",Arcana:"int",Athletics:"str",Deception:"cha",History:"int",Insight:"wis",Intimidation:"cha",Investigation:"int",Medicine:"wis",Nature:"int",Perception:"wis",Performance:"cha",Persuasion:"cha",Religion:"int","Sleight of Hand":"dex",Stealth:"dex",Survival:"wis"};
const SKILL_NAMES=Object.keys(SKILLS);
const LANGUAGES=["Common","Dwarvish","Elvish","Giant","Gnomish","Goblin","Halfling","Orc","Abyssal","Celestial","Draconic","Deep Speech","Infernal","Primordial","Sylvan","Undercommon"];
const DWARF_TOOLS=["smiths-tools","brewers-supplies","masons-tools"];
const ANCESTRIES=["black","blue","brass","bronze","copper","gold","green","red","silver","white"];
const ARMOR_CATEGORIES=["light","medium","heavy","shield"];
const MAX_ATTUNED=3;
// Conditions as flags and numbers. Roll keys: attack, check, save, save:<ability>.
const CONDITIONS={
 blinded:{rolls:[["attack","disadvantage"]],attackers:"advantage"},
 charmed:{},deafened:{},
 frightened:{rolls:[["attack","disadvantage"],["check","disadvantage"]]},
 grappled:{speed:0},
 incapacitated:{incapacitated:true},
 invisible:{rolls:[["attack","advantage"]],attackers:"disadvantage"},
 paralyzed:{incapacitated:true,autoFail:["str","dex"],attackers:"advantage"},
 petrified:{incapacitated:true,autoFail:["str","dex"],attackers:"advantage"},
 poisoned:{rolls:[["attack","disadvantage"],["check","disadvantage"]]},
 prone:{rolls:[["attack","disadvantage"]]},
 restrained:{speed:0,rolls:[["attack","disadvantage"],["save:dex","disadvantage"]],attackers:"advantage"},
 stunned:{incapacitated:true,autoFail:["str","dex"],attackers:"advantage"},
 unconscious:{incapacitated:true,autoFail:["str","dex"],attackers:"advantage"}
};
// Magic items whose fixed numbers the catalog keeps only in its wording.
const ITEM_NUMBERS={
 "amulet-of-health":{abilitySet:{con:19}},
 "gauntlets-of-ogre-power":{abilitySet:{str:19}},
 "headband-of-intellect":{abilitySet:{int:19}},
 "bracers-of-defense":{acBonus:2,acBonusUnarmoredOnly:true},
 "bracers-of-archery":{damageBonus:2,damageBonusWeapons:["longbow","shortbow"],proficiencies:{weapons:["longbow","shortbow"]}}
};
const BAG_KEYS=["acBonus","acBonusUnarmoredOnly","attackBonus","damageBonus","damageBonusWeapons","saveBonus","abilityCheckBonus","initiativeBonus","speedBonus","hpMaxBonus","hpPerLevel","spellAttackBonus","spellDcBonus","abilityBonus","abilitySet","resistances","immunities","vulnerabilities","proficiencies","expertise","senses","speeds","unarmoredAc","spells"];

const mod=score=>Math.floor((score-10)/2);
const signed=n=>(n>=0?"+":"")+n;
const slug=s=>String(s).toLowerCase().replace(/['’`]/g,"").replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"");
const title=id=>String(id).split("-").map(w=>w?w[0].toUpperCase()+w.slice(1):w).join(" ");
const classTitle=id=>(E.classes.local(id)||{}).name||title(id); // (the id of a class made at home is no name)
const arr=v=>Array.isArray(v)?v:[];
const obj=v=>v&&typeof v==="object"&&!Array.isArray(v)?v:{};
// Every number read from a build or a catalog goes through num: a finite number, kept within a range no real sheet leaves, so
// that no sum of them can overflow. Anything else counts as 0.
const NUM_LIMIT=100000;
const num=v=>typeof v==="number"&&Number.isFinite(v)?Math.max(-NUM_LIMIT,Math.min(NUM_LIMIT,v)):0;
const uniq=list=>[...new Set(list)];
const sum=list=>list.reduce((n,x)=>n+x.value,0);
// n kept within lo..hi; what is not a finite number becomes the fallback.
const clamp=(n,lo,hi,fallback=lo)=>typeof n==="number"&&Number.isFinite(n)?Math.max(lo,Math.min(hi,n)):fallback;
const whole=(v,lo,hi)=>Number.isInteger(v)&&v>=lo&&v<=hi;
const strings=(v,count,max)=>arr(v).filter(x=>typeof x==="string"&&x.trim()).slice(0,count).map(x=>x.slice(0,max));
const ENTRY_ID=/^[A-Za-z0-9][A-Za-z0-9:_-]{0,119}$/;
const ordinal=n=>n+(["th","st","nd","rd"][n%100>10&&n%100<14?0:n%10]||"th");
function byId(...lists){
 const map=new Map();
 for(const list of lists)for(const x of arr(list))if(x&&typeof x.id==="string"&&!map.has(x.id))map.set(x.id,x);
 return map;
}
// Campaign entries (build.custom) are looked up before the SRD catalogs.
function indexCatalogs(catalogs,custom){
 return {
  weapons:byId(custom.weapons,catalogs.weapons),armor:byId(custom.armor,catalogs.armor),
  items:byId(custom.items,catalogs.magicItems),gear:byId(catalogs.gear,catalogs.tools,catalogs.packs),
  spells:byId(custom.spells,catalogs.spells),feats:byId(custom.feats,catalogs.feats),features:byId(custom.features),
  conditions:byId(catalogs.conditions),tools:byId(catalogs.tools),
  subclasses:[...arr(catalogs.subclasses),...arr(custom.subclasses)],backgrounds:[...arr(custom.backgrounds),...arr(catalogs.backgrounds)],
  languages:uniq([...LANGUAGES,...arr(catalogs.languages)])
 };
}
function pickBag(source){
 const out={};
 if(source)for(const k of BAG_KEYS)if(source[k]!==undefined)out[k]=source[k];
 return out;
}
function averageOf(dice){
 const m=/^(\d+)d(\d+)$/.exec(String(dice||""));
 return m?Number(m[1])*(Number(m[2])+1)/2:Number(dice)||0;
}
// "1d8"+3 -> "1d8+3"; "1"+3 -> "4"; ""+n -> "".
function damageText(dice,bonus){
 if(dice==null||dice==="")return "";
 if(/^\d+$/.test(String(dice)))return String(Math.max(0,Number(dice)+bonus));
 return dice+(bonus>0?"+"+bonus:bonus<0?String(bonus):"");
}

// ---- Manual overrides: the numbers a player may type over on the sheet and in
// the builder's review step. Whole numbers within these ranges; any other key
// or value is not an override.
const OVERRIDES=Object.freeze({ac:[0,40],hpMax:[1,999],speed:[0,200],...Object.fromEntries(ABIL.map(k=>["abilities."+k,[1,30]]))});
function cleanOverrides(raw){
 const out={};
 for(const [k,v] of Object.entries(obj(raw)))if(Object.hasOwn(OVERRIDES,k)&&whole(v,OVERRIDES[k][0],OVERRIDES[k][1]))out[k]=v;
 return out;
}
// ---- A campaign race (race.custom), reduced to the fields and ranges the
// rules catalog allows a race. What does not fit is left out.
const RACE_LISTS=[["languages",8,30],["skills",6,20],["tools",6,60],["weapons",12,60],["resistances",10,20],["traits",12,60]];
function cleanRaceCustom(raw){
 const d=obj(raw),out={};
 if(typeof d.name==="string"&&d.name.trim())out.name=d.name.trim().slice(0,80);
 if(["small","medium","large"].includes(d.size))out.size=d.size;
 if(whole(d.speed,0,120))out.speed=d.speed;
 if(whole(d.darkvision,0,300))out.darkvision=d.darkvision;
 const bonuses={};
 for(const k of ABIL)if(whole(obj(d.bonuses)[k],-4,4)&&obj(d.bonuses)[k]!==0)bonuses[k]=d.bonuses[k];
 if(Object.keys(bonuses).length)out.bonuses=bonuses;
 for(const [k,count,max] of RACE_LISTS){const list=strings(d[k],count,max);if(list.length)out[k]=list;}
 if(whole(d.hpPerLevel,1,5))out.hpPerLevel=d.hpPerLevel;
 const innate=arr(d.innateSpells).slice(0,20).map(x=>{
  const s=obj(x);
  if(typeof s.id!=="string"||!ENTRY_ID.test(s.id))return null;
  return {id:s.id,level:whole(s.level,1,20)?s.level:1,...(whole(s.slotLevel,1,9)?{slotLevel:s.slotLevel}:{}),...(whole(s.uses,1,20)?{uses:s.uses}:{}),...(s.recovery==="long-rest"||s.recovery==="short-or-long-rest"?{recovery:s.recovery}:{})};
 }).filter(Boolean);
 if(innate.length)out.innateSpells=innate;
 if(ABIL.includes(d.spellAbility))out.spellAbility=d.spellAbility;
 return out;
}
// what a player wrote beside something added by hand from a rulebook, and that it was added by hand
function handNote(x){const o=obj(x);return {...(typeof o.note==="string"&&o.note.trim()?{note:o.note.slice(0,400)}:{}),...(o.added===true?{added:true}:{})};}
// A limited use of a feat or feature: a whole number of uses, or none.
function cleanUses(u){
 const o=obj(u);
 if(!whole(o.max,1,999))return null;
 return {max:o.max,recharge:typeof o.recharge==="string"&&/^[a-z][a-z-]{0,29}$/.test(o.recharge)?o.recharge:"long-rest",...(typeof o.unit==="string"&&o.unit?{unit:o.unit.slice(0,30)}:{})};
}

// ---- Equipment. An entry is an id or an object: {id, name, equipped,
// attuned, quantity, bonus, baseItemId, offHand} plus any inline numbers.
function resolveItem(raw,cat,warn,level){
 const e=typeof raw==="string"?{id:raw}:raw;
 if(!e||typeof e!=="object"||Array.isArray(e))return null;
 const id=typeof e.id==="string"?e.id:null;
 const weaponDef=id?cat.weapons.get(id):null,armorDef=id?cat.armor.get(id):null,itemDef=id?cat.items.get(id):null,gearDef=id?cat.gear.get(id):null;
 const known=weaponDef||armorDef||itemDef||gearDef;
 const name=String(e.name||(known&&known.name)||(id?title(id):"Item"));
 const numbers={...(id&&ITEM_NUMBERS[id]||{}),...pickBag(armorDef),...pickBag(weaponDef),...pickBag(itemDef),...pickBag(e)};
 const stated=key=>{for(const s of [e,itemDef,weaponDef,armorDef])if(s&&s[key]!==undefined&&s[key]!==null)return s[key];return undefined;};
 const baseKind=itemDef&&itemDef.baseItem?itemDef.baseItem.kind:null;
 let baseId=typeof e.baseItemId==="string"?e.baseItemId:itemDef&&itemDef.baseItem&&arr(itemDef.baseItem.ids).length===1?itemDef.baseItem.ids[0]:null;
 const bonus={...obj(itemDef&&itemDef.bonus)};
 if(itemDef&&Array.isArray(itemDef.bonusChoices)){
  let n=e.bonus;
  if(!itemDef.bonusChoices.includes(n)){n=itemDef.bonusChoices[0];warn("item-bonus-not-chosen",name+": no bonus chosen, using +"+n,{itemId:id});}
  for(const k of arr(itemDef.bonusTo))bonus[k]=n;
 }
 // A staff with an attack bonus is wielded as a quarterstaff.
 if(!baseId&&itemDef&&itemDef.category==="staff"&&bonus.attack!=null)baseId="quarterstaff";
 const baseWeapon=weaponDef||(baseId?cat.weapons.get(baseId):null)||null;
 const baseArmor=armorDef||(baseId?cat.armor.get(baseId):null)||null;
 const first=(key,ok)=>{for(const s of [e,itemDef,baseWeapon,baseArmor])if(s&&s[key]!==undefined&&s[key]!==null&&(!ok||ok(s[key])))return s[key];return undefined;};
 const isWeapon=!!(baseWeapon||e.damage!==undefined||(itemDef&&itemDef.damage!==undefined)||e.kind==="weapon");
 const isArmor=!isWeapon&&!!(baseArmor||e.baseAc!==undefined||(itemDef&&itemDef.baseAc!==undefined)||e.kind==="armor"||e.kind==="shield");
 const baseMissing=!isWeapon&&!isArmor&&["weapon","armor","shield"].includes(baseKind);
 if(baseMissing)warn("item-base-missing",name+": name the base item with baseItemId to use it as "+baseKind,{itemId:id});
 const requiresAttunement=stated("attunement")===true;
 // What its effects list says (item-effects.js); a number the entry has in a field of its own is that field's.
 const inBonus={acBonus:"ac",attackBonus:"attack",damageBonus:"damage",saveBonus:"saves",abilityCheckBonus:"abilityChecks",spellAttackBonus:"spellAttack",spellDcBonus:"spellDc"};
 const gives=E.itemEffects.read({id,name,effects:stated("effects"),charges:stated("charges"),consumable:stated("consumable")},{level,weapon:isWeapon,has:k=>numbers[k]!==undefined||bonus[inBonus[k]]!=null});
 for(const [k,v] of Object.entries(gives.bag))numbers[k]=v;
 const out={id:id||slug(name),name,kind:"item",quantity:whole(e.quantity,1,9999)?e.quantity:1,equipped:e.equipped!==false,attuned:e.attuned===true,requiresAttunement,gives,attunementBy:stated("attunementBy")||null,offHand:e.offHand===true,weapon:null,armor:null,numbers,charges:stated("charges")||null,consumable:stated("consumable")===true,...(typeof e.note==="string"&&e.note.trim()?{note:e.note}:{})};
 out.active=out.equipped&&(!requiresAttunement||out.attuned);
 const own=key=>numbers[key]!==undefined?num(numbers[key]):null;
 out.saveBonus=own("saveBonus")??num(bonus.saves);
 out.abilityCheckBonus=own("abilityCheckBonus")??num(bonus.abilityChecks);
 out.spellAttackBonus=own("spellAttackBonus")??num(bonus.spellAttack);
 out.spellDcBonus=own("spellDcBonus")??num(bonus.spellDc);
 // A magic weapon or armour with no base item named grants nothing yet.
 const acBonus=baseMissing?0:own("acBonus")??num(bonus.ac);
 if(isWeapon){
  out.kind="weapon";
  const weaponKind=first("kind",v=>v==="melee"||v==="ranged")||"melee";
  out.weapon={baseId:baseWeapon?baseWeapon.id:out.id,category:first("category",v=>v==="simple"||v==="martial")||null,kind:weaponKind,damage:first("damage")===undefined?"":String(first("damage")),damageType:first("damageType")||"",properties:arr(first("properties")).map(String),range:Array.isArray(first("range"))?first("range"):null,versatile:first("versatile")||null,attackBonus:own("attackBonus")??num(bonus.attack),damageBonus:own("damageBonus")??num(bonus.damage),proficient:e.proficient===true};
  out.acBonus=acBonus;out.attackBonusAll=0;out.damageBonusAll=0;
 }else if(isArmor){
  const category=first("category",v=>ARMOR_CATEGORIES.includes(v))||(e.kind==="shield"?"shield":"light");
  out.kind=category==="shield"?"shield":"armor";
  out.armor={baseId:baseArmor?baseArmor.id:out.id,category,baseAc:num(first("baseAc")),dex:first("dex"),strength:Number.isInteger(first("strength"))?first("strength"):null,stealthDisadvantage:first("stealthDisadvantage")===true,acBonus,proficient:e.proficient===true};
  out.acBonus=0;out.attackBonusAll=num(own("attackBonus"));out.damageBonusAll=num(own("damageBonus"));
 }else{
  // A catalog bonus.attack on a non-weapon belongs to the item's own attack
  // form; only an explicit attackBonus/damageBonus applies to every weapon.
  out.acBonus=acBonus;out.attackBonusAll=num(own("attackBonus"));out.damageBonusAll=num(own("damageBonus"));
 }
 return out;
}

// ---- Hands (2014). A hero has two. A worn shield takes one; a weapon in hand takes one, or both when it has the two-handed
// property (a bow or crossbow counts as two hands while it is held ready, a table simplification of "two hands when you attack
// with it"). A versatile weapon held takes one; its two-handed attack is offered only while the other hand is empty. A counted
// row (five javelins) is one weapon in one hand; ammunition, armour and other items take none. When more is marked as held
// than two hands allow (a sheet saved before this rule, or a build sent by hand), worn shields keep their hand first, so Armor
// Class does not change, then weapons in list order; the rest are treated as carried, not held, and a warning names them.
// Nothing is removed from the list. Marks each item carried this way with handsFull; returns the hands used and the most.
const HANDS=2;
function handsFor(i){
 if(i.kind==="shield")return 1;
 if(i.kind==="weapon")return arr(i.weapon&&i.weapon.properties).includes("two-handed")?2:1;
 return 0;
}
function fitHands(items,warn){
 let used=0;const held=[],carried=[];
 const order=[...items.filter(i=>i.kind==="shield"),...items.filter(i=>i.kind==="weapon")];
 for(const i of order){
  if(!i.equipped)continue;
  const need=handsFor(i);
  if(used+need<=HANDS){used+=need;held.push(i);continue;}
  i.equipped=false;i.active=false;i.offHand=false;i.handsFull=true;carried.push(i);
 }
 if(carried.length)warn("hands-full","A hero has two hands: "+carried.map(i=>i.name).join(", ")+(carried.length>1?" are":" is")+" carried, not held (in hand: "+held.map(i=>i.name).join(", ")+")",{itemIds:carried.map(i=>i.id)});
 return {used,max:HANDS};
}

// The hands each equipment entry needs and which entries have no free hand, counted as deriveSheet counts them, for the
// builder and the server: {used, max, entries: [{name, need, held, over}]}, one entry per equipment entry in the same order.
function heldHands(equipment,catalogs,custom){
 const cat=indexCatalogs(obj(catalogs),obj(custom)),none=()=>{};
 const list=arr(equipment).map(e=>resolveItem(e,cat,none));
 const {used}=fitHands(list.filter(Boolean),none);
 return {used,max:HANDS,entries:list.map(i=>i?{name:i.name,need:handsFor(i),held:i.equipped&&handsFor(i)>0,over:i.handsFull===true}:{name:"",need:0,held:false,over:false})};
}

// ---- Race. resolveRace is strict; here missing or surplus choices become
// pending entries or warnings and the sheet is still derived.
function neutralRace(id,subraceId,data){
 const d=cleanRaceCustom(data);
 return {id,subraceId:subraceId||null,name:d.name||title(id),size:d.size||"medium",speed:d.speed===undefined?30:d.speed,darkvision:num(d.darkvision),bonuses:{...obj(d.bonuses)},languages:arr(d.languages).length?[...d.languages]:["Common"],skills:[...arr(d.skills)],tools:[...arr(d.tools)],weapons:[...arr(d.weapons)],traits:[...arr(d.traits)],hpPerLevel:num(d.hpPerLevel),resistances:[...arr(d.resistances)],breathWeapon:null,ancestry:null,wizardCantrip:null,innateSpells:[...arr(d.innateSpells)],spellAbility:d.spellAbility||null};
}
function resolveRace(core,build,cat,warn,pending){
 const sel={id:core.race.id,subraceId:core.race.subraceId};
 const rawRace=obj(build.race);
 if(rawRace.custom&&typeof rawRace.custom==="object")return neutralRace(sel.id,sel.subraceId,rawRace.custom);
 const raw=obj(rawRace.choices);
 const pools={ability:ABIL.filter(k=>k!=="cha"),skill:SKILL_NAMES,language:LANGUAGES,tool:DWARF_TOOLS,ancestry:ANCESTRIES,wizardCantrip:[...cat.spells.values()].filter(s=>s.level===0&&arr(s.classes).includes("wizard")).map(s=>s.id)};
 // Without a spell catalog the recorded cantrip cannot be checked; keep it.
 if(!pools.wizardCantrip.length)pools.wizardCantrip=uniq([...arr(raw.wizardCantrip).filter(v=>typeof v==="string"),"unknown-cantrip"]);
 const keys=Object.keys(pools),chosen={},fillers={};
 for(const k of keys){chosen[k]=uniq(arr(raw[k]).filter(v=>pools[k].includes(v)));fillers[k]=[];if(arr(raw[k]).length!==chosen[k].length)warn("race-choice-invalid","Race choice ignored: "+k,{kind:k});}
 const attempt=()=>E.races.resolveRace(sel,{...Object.fromEntries(keys.map(k=>[k,[...chosen[k],...fillers[k]]])),allowedWizardCantrips:pools.wizardCantrip});
 const failing=()=>{try{attempt();return null;}catch(err){const m=/^Invalid racial choice: (\w+)$/.exec(err.message);if(!m)throw err;return m[1];}};
 // Find a list for key k that the race accepts: keep as many given values as
 // possible, pad with placeholder values that are taken out again below.
 function repair(k,given){
  for(let count=2;count>=0;count--){
   const keep=given.slice(0,count),rest=pools[k].filter(v=>!keep.includes(v)),need=count-keep.length;
   const pads=need===0?[[]]:need===1?rest.map(v=>[v]):rest.flatMap((v,i)=>rest.slice(i+1).map(x=>[v,x]));
   for(const pad of pads){chosen[k]=keep;fillers[k]=pad;if(failing()!==k)return true;}
  }
  return false;
 }
 let resolved=null;
 try{
  for(let guard=0;guard<12&&!resolved;guard++){
   const k=failing();
   if(k===null){resolved=attempt();break;}
   const given=chosen[k];
   if(!repair(k,given)){
    if(given.length)warn("race-choice-invalid","Race choice ignored: "+k,{kind:k});
    if(!repair(k,[]))throw new RangeError("Invalid racial choice: "+k);
   }else if(chosen[k].length<given.length)warn("race-choice-surplus","Too many race choices: "+k,{kind:k});
  }
 }catch(err){
  warn("race-unresolved","Race not resolved ("+err.message+"); neutral values used",{raceId:sel.id});
  return neutralRace(sel.id,sel.subraceId,null);
 }
 if(!resolved){warn("race-unresolved","Race not resolved; neutral values used",{raceId:sel.id});return neutralRace(sel.id,sel.subraceId,null);}
 for(const k of keys)if(fillers[k].length)pending.push({source:"race",kind:k,count:fillers[k].length});
 for(const k of fillers.ability)resolved.bonuses[k]-=1;
 resolved.skills=resolved.skills.filter(x=>!fillers.skill.includes(x));
 resolved.languages=resolved.languages.filter(x=>!fillers.language.includes(x));
 resolved.tools=resolved.tools.filter(x=>!fillers.tool.includes(x));
 if(fillers.ancestry.length){resolved.resistances.pop();resolved.breathWeapon=null;resolved.ancestry=null;}
 if(fillers.wizardCantrip.length){resolved.wizardCantrip=null;resolved.spellAbility=arr(resolved.innateSpells).length?resolved.spellAbility:null;}
 return resolved;
}
function resolveBackground(core,build,cat,warn,pending){
 if(core.backgroundId==null){pending.push({source:"background",kind:"background",count:1});return null;}
 let list;
 try{list=E.backgrounds.createBackgroundCatalog({local:cat.backgrounds,tools:[...cat.tools.keys()],languages:cat.languages}).list();}
 catch(err){warn("background-catalog-invalid","Custom backgrounds ignored ("+err.message+")");list=E.backgrounds.createBackgroundCatalog({tools:[...cat.tools.keys()],languages:cat.languages}).list();}
 const def=list.find(d=>d.id===core.backgroundId);
 if(!def){warn("background-unknown","Unknown background: "+core.backgroundId,{backgroundId:core.backgroundId});return null;}
 return def;
}
// build.effects is a list of effect definitions. Each one is checked by
// effects.js (normalizeDefinition) before it counts, so every number an
// effect brings is a whole number in the range effects.js allows. Anything
// else, a ready-made ledger included, is not read.
const MAX_EFFECTS=32;
function effectSummary(build,warn){
 const empty={additions:{},minimums:{},maximums:{},fixed:{},rollModes:{},defenses:{},grants:[],limited:[]};
 if(build.effects==null)return empty;
 if(!Array.isArray(build.effects)){warn("effect-invalid","Effects ignored (a list of effect definitions is expected)");return empty;}
 const target="hero";
 let ledger=E.effects.createLedger();
 if(build.effects.length>MAX_EFFECTS)warn("effect-invalid","Only the first "+MAX_EFFECTS+" effects are read");
 build.effects.slice(0,MAX_EFFECTS).forEach((definition,i)=>{
  try{ledger=E.effects.applyEffect(ledger,definition,{instanceId:"build-"+i,targetId:target,sourceId:"build"}).ledger;}
  catch(err){warn("effect-invalid","Effect "+(i+1)+" ignored ("+err.message+")");}
 });
 try{return E.effects.summarizeEffects(ledger,target);}
 catch(err){warn("effects-conflict","Effects ignored ("+err.message+")");return empty;}
}
// add, then set, then minimum and maximum: the same order the live table uses for effects in play (effects.js applyStat).
function applyEffectStat(fx,stat,value){return E.effects.applyStat(fx,stat,value);}
function cantripNumbers(spell){
 const text=arr(spell.description).join(" ");
 const dmg=/takes? (\d+)d(\d+) ([a-z]+) damage/.exec(text),attack=/(ranged|melee) spell attack/.exec(text),save=/(Strength|Dexterity|Constitution|Intelligence|Wisdom|Charisma) saving throw/.exec(text);
 const damage=spell.damage!==undefined?String(spell.damage):dmg?dmg[1]+"d"+dmg[2]:null;
 if(!damage)return null;
 return {damage,damageType:spell.damageType||(dmg?dmg[3]:""),attack:spell.attack!==undefined?spell.attack:attack?attack[1]:null,save:spell.save!==undefined?spell.save:save&&!attack?ABILITY_NAMES[save[1]]:null,beams:spell.beams===true||spell.id==="eldritch-blast"};
}
const RECHARGE_BOTH="short-or-long-rest",LONG="long-rest";

function deriveSheet(input,catalogs){return E.classes.within(input,()=>derivedSheet(input,catalogs));}
function derivedSheet(input,catalogs){
 catalogs=obj(catalogs);
 const core=E.build.normalizeBuild(input),summary=E.build.summarizeBuild(input);
 const build=input,custom=obj(build.custom),choices=obj(build.choices),picks=obj(choices.options),overrides=cleanOverrides(build.overrides);
 const warnings=[],pending=[],rollNotes=[],overridden=[];
 const warn=(code,message,more)=>{warnings.push({code,message,...(more||{})});};
 const cat=indexCatalogs(catalogs,custom);
 const level=summary.totalLevel,pb=summary.proficiencyBonus;
 const unlockOf=E.subclasses.unlockOf;
 const classes=summary.classes.map(c=>{
  const early=c.subclassId!=null&&c.level<unlockOf(c.id);
  if(early)warn("subclass-early",classTitle(c.id)+" subclass is chosen at level "+unlockOf(c.id),{classId:c.id});
  return {id:c.id,level:c.level,subclassId:early?null:c.subclassId,def:E.classes.getClass(c.id)};
 });
 const firstClass=classes[0];
 const lv=id=>{const c=classes.find(x=>x.id===id);return c?c.level:0;};
 const sub=id=>{const c=classes.find(x=>x.id===id);return c?c.subclassId:null;};
 const picked=(classId,kind)=>arr(obj(picks[classId])[kind]).filter(x=>typeof x==="string");
 const resources=Object.fromEntries(classes.map(c=>[c.id,E.options.classResources(c.id,c.level,c.subclassId)]));
 const fx=effectSummary(build,warn);
 const granted=id=>fx.grants.some(g=>g.id===id);

 // ---- Options chosen against the options that have fallen due.
 const dueByClass={};
 for(const c of classes){
  const due={};
  for(let l=1;l<=c.level;l++)for(const p of E.options.optionsDueAt(c.id,l,c.subclassId))due[p.kind]=(due[p.kind]||0)+p.count;
  dueByClass[c.id]=due;
  for(const [kind,count] of Object.entries(due)){
   if(kind==="spell"||kind==="cantrip")continue;
   const got=picked(c.id,kind);
   if(got.length>count)warn("too-many-options",classTitle(c.id)+": "+got.length+" "+kind+" chosen, "+count+" allowed",{classId:c.id,kind});
   else if(got.length<count)pending.push({source:"class:"+c.id,kind,count:count-got.length});
   if(E.options.optionKinds.includes(kind)){
    const allowed=E.options.optionList(kind,kind==="fighting-style"?{classId:c.id}:{}).map(o=>o.id);
    for(const x of got)if(!allowed.includes(x))warn("option-unknown",classTitle(c.id)+": "+x+" is not a "+kind+" option",{classId:c.id,kind,id:x});
   }
  }
  for(const kind of Object.keys(obj(picks[c.id])))if(!due[kind]&&picked(c.id,kind).length)warn("option-not-due",classTitle(c.id)+": "+kind+" is not available at level "+c.level,{classId:c.id,kind});
 }
 const optionsOf=(classId,kind)=>picked(classId,kind).slice(0,(dueByClass[classId]||{})[kind]||0);
 const styles=new Set();
 for(const c of classes)for(const s of optionsOf(c.id,"fighting-style")){
  if(styles.has(s))warn("fighting-style-repeated","Fighting style taken twice: "+s,{id:s});
  styles.add(s);
 }
 const invocations=optionsOf("warlock","eldritch-invocation"),pactBoon=optionsOf("warlock","pact-boon")[0]||null;

 // ---- Race, background, equipment, feats, inline features.
 const race=resolveRace(core,build,cat,warn,pending);
 const background=resolveBackground(core,build,cat,warn,pending);
 const items=arr(build.equipment).map(e=>resolveItem(e,cat,warn,level)).filter(Boolean);
 const hands=fitHands(items,warn);
 const attunedItems=items.filter(i=>i.attuned);
 const attunementWarnings=[];
 if(attunedItems.length>MAX_ATTUNED)attunementWarnings.push({code:"too-many-attuned",message:attunedItems.length+" attuned items, at most "+MAX_ATTUNED+" allowed"});
 for(const i of items){
  if(i.requiresAttunement&&i.equipped&&!i.attuned)attunementWarnings.push({code:"not-attuned",message:i.name+" needs attunement; its magic is not applied",itemId:i.id});
  const by=i.attuned?i.attunementBy:null;
  if(by&&by.kind==="class"&&!arr(by.values).some(v=>lv(v)>0))attunementWarnings.push({code:"attunement-prerequisite",message:i.name+" attunes only to: "+arr(by.values).join(", "),itemId:i.id});
  if(by&&by.kind==="race"&&!arr(by.values).includes(race.id))attunementWarnings.push({code:"attunement-prerequisite",message:i.name+" attunes only to: "+arr(by.values).join(", "),itemId:i.id});
 }
 const feats=[];
 const addFeat=(ref,source)=>{
  const def=typeof ref==="string"?cat.feats.get(ref):ref&&typeof ref==="object"?{...(typeof ref.id==="string"&&cat.feats.get(ref.id)||{}),...ref}:null;
  if(!def){warn("feat-unknown","Unknown feat: "+String(ref));return;}
  feats.push({id:def.id||slug(def.name||"feat"),name:def.name||title(def.id),def,source});
 };
 const customFeatures=arr(build.features).map(ref=>{
  const def=typeof ref==="string"?cat.features.get(ref):ref&&typeof ref==="object"?{...(typeof ref.id==="string"&&cat.features.get(ref.id)||{}),...ref}:null;
  if(!def)warn("feature-unknown","Unknown feature: "+String(ref));
  return def;
 }).filter(Boolean);
 for(const f of arr(build.feats))addFeat(f,"feat");

 // ---- Modifier bags from active items, feats and inline features.
 const M={ac:[],acUnarmored:[],attack:[],damage:[],saves:[],checks:[],initiative:[],speed:[],hpMax:[],hpPerLevel:[],spellAttack:[],spellDc:[],abilityBonus:[],abilitySet:[],unarmoredAc:[],resistances:[],immunities:[],vulnerabilities:[],senses:{},speeds:{},expertise:[],spells:[],profs:{armor:[],weapons:[],tools:[],skills:[],saves:[],languages:[]}};
 const push=(list,source,value)=>{if(value)list.push({source,value});};
 // What an effects list gives beyond the bags: limits and fixed values, helps on a die, spells and counters of its own.
 const lasting=[],given={features:[],spells:[]};
 function addGives(g,source){
  for(const o of g.operations){
   if(o.kind==="add")fx.additions[o.stat]=num(fx.additions[o.stat])+o.value;
   else if(o.kind==="maximum")fx.maximums[o.stat]=Math.min(fx.maximums[o.stat]??Infinity,o.value);
   else if(o.kind==="minimum"||o.stat!=="criticalThreshold")fx.minimums[o.stat]=Math.max(fx.minimums[o.stat]??-Infinity,o.value); // two things that fix a number: the better one
   else fx.maximums[o.stat]=Math.min(fx.maximums[o.stat]??Infinity,o.value);
  }
  if(Object.keys(g.boon).length)lasting.push({name:source,lasting:true,until:"always",...g.boon});
  for(const f of g.features)if(!given.features.some(x=>x.id===f.id))given.features.push({...f,source:"item"});
  for(const s of g.spells)if(!given.spells.some(x=>x.id===s.id))given.spells.push(s);
 }
 // A feat or a feature with its effects list read into its own numbers.
 const withEffects=(def,feat)=>{
  if(!Array.isArray(def.effects))return def;
  const g=E.itemEffects.read({id:def.id,name:def.name,effects:def.effects},{level,feat,has:k=>def[k]!==undefined});
  addGives(g,def.name||title(def.id||"feature"));
  return {...def,...g.bag};
 };
 function addBag(bag,source,skip){
  const b=obj(bag),has=k=>b[k]!==undefined&&!(skip&&skip.includes(k));
  if(has("acBonus"))push(b.acBonusUnarmoredOnly?M.acUnarmored:M.ac,source,num(b.acBonus));
  if(has("attackBonus"))push(M.attack,source,num(b.attackBonus));
  if(has("damageBonus"))M.damage.push({source,value:num(b.damageBonus),weapons:Array.isArray(b.damageBonusWeapons)?b.damageBonusWeapons:null});
  for(const [key,list] of [["saveBonus",M.saves],["abilityCheckBonus",M.checks],["initiativeBonus",M.initiative],["speedBonus",M.speed],["hpMaxBonus",M.hpMax],["hpPerLevel",M.hpPerLevel],["spellAttackBonus",M.spellAttack],["spellDcBonus",M.spellDc]])if(has(key))push(list,source,num(b[key]));
  for(const k of ABIL){
   if(has("abilityBonus")&&num(obj(b.abilityBonus)[k]))M.abilityBonus.push({source,ability:k,value:num(obj(b.abilityBonus)[k])});
   if(num(obj(b.abilitySet)[k]))M.abilitySet.push({source,ability:k,value:num(obj(b.abilitySet)[k])});
  }
  for(const k of ["resistances","immunities","vulnerabilities","expertise","spells"])if(has(k))M[k].push(...arr(b[k]).filter(x=>typeof x==="string"));
  for(const [k,v] of Object.entries(obj(b.senses)))M.senses[k]=Math.max(M.senses[k]||0,num(v));
  for(const [k,v] of Object.entries(obj(b.speeds)))M.speeds[k]=Math.max(M.speeds[k]||0,num(v));
  if(has("unarmoredAc")&&b.unarmoredAc&&typeof b.unarmoredAc==="object")M.unarmoredAc.push({source,...b.unarmoredAc});
  for(const k of Object.keys(M.profs))M.profs[k].push(...arr(obj(b.proficiencies)[k]).filter(x=>typeof x==="string"));
 }
 for(const i of items.filter(x=>x.active)){
  addGives(i.gives,i.name);
  // The weapon's or armour's own bonus is applied where it is used.
  addBag(i.numbers,i.name,["attackBonus","damageBonus","acBonus","saveBonus","abilityCheckBonus","spellAttackBonus","spellDcBonus"]);
  const unarmoredOnly=i.numbers.acBonusUnarmoredOnly===true;
  if(i.kind!=="armor"&&i.kind!=="shield")push(unarmoredOnly?M.acUnarmored:M.ac,i.name,i.acBonus);
  push(M.attack,i.name,i.attackBonusAll);
  if(i.damageBonusAll)M.damage.push({source:i.name,value:i.damageBonusAll,weapons:Array.isArray(i.numbers.damageBonusWeapons)?i.numbers.damageBonusWeapons:null});
  push(M.saves,i.name,i.saveBonus);push(M.checks,i.name,i.abilityCheckBonus);push(M.spellAttack,i.name,i.spellAttackBonus);push(M.spellDc,i.name,i.spellDcBonus);
 }

 // ---- Ability scores: base, race, improvements, items, effects.
 const abilities={},permanent={};
 const improvements=Object.fromEntries(ABIL.map(k=>[k,0]));
 core.advancement.forEach((e,i)=>{
  const rawEntry=obj(build.advancement[i]),def=E.classes.getClass(e.classId),due=def.asiLevels.includes(e.classLevel);
  const where=classTitle(e.classId)+" "+e.classLevel;
  if(rawEntry.feat!=null)addFeat(rawEntry.feat,"feat:"+e.classId+":"+e.classLevel);
  if(rawEntry.asi!=null){
   const a=obj(rawEntry.asi),keys=Object.keys(a);
   const valid=keys.every(k=>ABIL.includes(k)&&Number.isInteger(a[k])&&a[k]>=0&&a[k]<=2)&&keys.reduce((n,k)=>n+a[k],0)===2;
   if(!valid)warn("asi-invalid","Ability score improvement at "+where+" must add two points",{characterLevel:e.characterLevel});
   else for(const k of keys)improvements[k]+=a[k];
   if(!due)warn("asi-not-due","No ability score improvement at "+where,{characterLevel:e.characterLevel});
   if(rawEntry.feat!=null)warn("asi-and-feat","Both an improvement and a feat recorded at "+where,{characterLevel:e.characterLevel});
  }else if(rawEntry.feat!=null){
   if(!due)warn("asi-not-due","No ability score improvement at "+where,{characterLevel:e.characterLevel});
  }else if(due)pending.push({source:"class:"+e.classId,kind:"asi-or-feat",count:1,classLevel:e.classLevel});
 });
 // A feat's ability score increase is part of the permanent score and stops
 // at 20 like an improvement; its other numbers go in the bags.
 const featBonus=Object.fromEntries(ABIL.map(k=>[k,0]));
 for(const f of feats){
  f.def=withEffects(f.def,true);
  addBag(f.def,f.name,["abilityBonus"]);
  for(const k of ABIL)featBonus[k]+=clamp(Math.round(num(obj(f.def.abilityBonus)[k])),-4,4,0);
 }
 for(const f of customFeatures)addBag(withEffects(f,false),f.name||f.id||"Feature");
 for(const k of ABIL){
  const cap=lv("barbarian")>=20&&(k==="str"||k==="con")?24:20;
  let score=core.baseAbilities[k]+num(race.bonuses[k]);
  if(score+improvements[k]>20&&improvements[k]>0){warn("asi-above-20",k.toUpperCase()+" cannot be improved above 20",{ability:k});score=Math.max(score,Math.min(20,score+improvements[k]));}
  else score+=improvements[k];
  if(featBonus[k]>0&&score+featBonus[k]>20){warn("feat-above-20",k.toUpperCase()+" cannot be raised above 20 by a feat",{ability:k});score=Math.max(score,20);}
  else score+=featBonus[k];
  if(cap===24)score=Math.min(24,score+4);
  permanent[k]=clamp(score,1,30,10);
  for(const x of M.abilityBonus)if(x.ability===k)score+=x.value;
  for(const x of M.abilitySet)if(x.ability===k)score=Math.max(score,x.value);
  score=clamp(Math.round(applyEffectStat(fx,"ability."+k,score)),1,30,10);
  if(Object.hasOwn(overrides,"abilities."+k)){const forced=overrides["abilities."+k];overridden.push({field:"abilities."+k,derived:score,value:forced});score=forced;}
  abilities[k]={score,mod:mod(score),permanent:permanent[k]};
 }
 const am=k=>abilities[k].mod;
 for(const f of feats){
  const m=/^(Strength|Dexterity|Constitution|Intelligence|Wisdom|Charisma) (\d+) or higher$/.exec(String(f.def.prerequisite||""));
  if(m&&permanent[ABILITY_NAMES[m[1]]]<Number(m[2]))warn("feat-prerequisite",f.name+" needs "+m[1]+" "+m[2],{featId:f.id});
 }
 if(classes.length>1)for(const c of classes)if(!E.multiclass.qualifies(c.id,permanent))warn("multiclass-prerequisite","Multiclass prerequisite not met for "+classTitle(c.id),{classId:c.id});

 // ---- Proficiencies.
 const armorProf=new Set(firstClass.def.armor),weaponProf=new Set([...firstClass.def.weapons,...race.weapons]),toolProf=new Set([...race.tools,...firstClass.def.tools]),saveProf=new Set(firstClass.def.saves);
 const languages=[...race.languages];
 const skills=Object.fromEntries(SKILL_NAMES.map(n=>[n,{ability:SKILLS[n],proficient:false,expertise:false,sources:[]}]));
 const grantSkill=(name,source,replaceable)=>{
  if(!Object.hasOwn(skills,name)){warn("skill-unknown","Unknown skill: "+name,{source});return false;}
  if(skills[name].proficient){if(!replaceable)warn("skill-duplicate",name+" proficiency gained twice ("+source+"); another skill may be chosen",{skill:name,source});return false;}
  skills[name].proficient=true;skills[name].sources.push(source);return true;
 };
 for(const s of race.skills)grantSkill(s,"race");
 classes.forEach((c,i)=>{
  const grant=i===0?null:E.multiclass.multiclassGrant(c.id);
  if(grant){for(const a of arr(grant.armor))armorProf.add(a);for(const w of arr(grant.weapons))weaponProf.add(w);for(const t of arr(grant.tools))toolProf.add(t);}
  const count=i===0?c.def.skillCount:num(grant.skillChoices);
  const pool=i===0||grant.skillPool!=="any"?c.def.skills:SKILL_NAMES;
  const got=arr(obj(choices.skills)[c.id]);
  if(got.length>count)warn("too-many-skills",classTitle(c.id)+": "+got.length+" skills chosen, "+count+" allowed",{classId:c.id});
  else if(got.length<count)pending.push({source:"class:"+c.id,kind:"skill",count:count-got.length});
  for(const s of got.slice(0,count)){
   if(!pool.includes(s))warn("skill-not-on-list",s+" is not a "+classTitle(c.id)+" skill",{classId:c.id,skill:s});
   grantSkill(s,"class:"+c.id);
  }
  const toolCount=i===0?(c.def.toolChoice?c.def.toolChoice.count:0):num(grant.instrumentChoices);
  const gotTools=arr(obj(choices.tools)[c.id]);
  if(gotTools.length>toolCount)warn("too-many-tools",classTitle(c.id)+": "+gotTools.length+" tools chosen, "+toolCount+" allowed",{classId:c.id});
  else if(gotTools.length<toolCount)pending.push({source:"class:"+c.id,kind:"tool",count:toolCount-gotTools.length});
  for(const t of gotTools.slice(0,toolCount))toolProf.add(t);
 });
 if(sub("cleric")==="life")armorProf.add("heavy");
 if(sub("bard")==="lore")for(const s of optionsOf("bard","skill"))grantSkill(s,"subclass:bard:lore");
 if(background){
  const bg=obj(build.background),replacements=arr(bg.skillReplacements).slice();
  for(const s of background.skills)if(!grantSkill(s,"background",true)){
   const r=replacements.shift();
   if(r===undefined)pending.push({source:"background",kind:"skill",count:1,replaces:s});
   else grantSkill(r,"background");
  }
  const toolReplacements=arr(bg.toolReplacements).slice();
  for(const t of background.tools){
   if(!toolProf.has(t))toolProf.add(t);
   else{const r=toolReplacements.shift();if(r===undefined)pending.push({source:"background",kind:"tool",count:1,replaces:t});else toolProf.add(r);}
  }
  const bgTools=arr(bg.tools),bgLanguages=arr(bg.languages);
  if(bgTools.length<background.toolChoices)pending.push({source:"background",kind:"tool",count:background.toolChoices-bgTools.length});
  if(bgLanguages.length<background.languageChoices)pending.push({source:"background",kind:"language",count:background.languageChoices-bgLanguages.length});
  if(bgTools.length>background.toolChoices||bgLanguages.length>background.languageChoices)warn("too-many-background-choices","Background grants "+background.toolChoices+" tools and "+background.languageChoices+" languages");
  for(const t of bgTools.slice(0,background.toolChoices))toolProf.add(t);
  languages.push(...bgLanguages.slice(0,background.languageChoices));
 }
 if(lv("druid"))languages.push("Druidic");
 if(lv("rogue"))languages.push("Thieves' Cant");
 if(sub("sorcerer")==="draconic-bloodline")languages.push("Draconic");
 for(const c of classes)languages.push(...optionsOf(c.id,"language"));
 languages.push(...arr(choices.languages),...M.profs.languages);
 for(const a of M.profs.armor)armorProf.add(a);
 for(const w of M.profs.weapons)weaponProf.add(w);
 for(const t of M.profs.tools)toolProf.add(t);
 for(const s of M.profs.saves)if(ABIL.includes(s))saveProf.add(s);
 for(const s of M.profs.skills)grantSkill(s,"custom",true);
 if(lv("monk")>=14)for(const k of ABIL)saveProf.add(k);
 if(lv("rogue")>=15)saveProf.add("wis");
 const toolExpertise=new Set();
 const expertisePicks=[...classes.flatMap(c=>optionsOf(c.id,"expertise")),...M.expertise];
 for(const x of expertisePicks){
  if(Object.hasOwn(skills,x)){if(!skills[x].proficient)warn("expertise-without-proficiency","Expertise needs proficiency: "+x,{skill:x});else skills[x].expertise=true;}
  else if(toolProf.has(x))toolExpertise.add(x);
  else warn("expertise-without-proficiency","Expertise needs proficiency: "+x,{skill:x});
 }

 // ---- Armour worn.
 const worn=items.filter(i=>i.kind==="armor"&&i.equipped),shields=items.filter(i=>i.kind==="shield"&&i.equipped);
 const armor=worn[0]||null,shield=shields[0]||null;
 if(worn.length>1)warn("armor-multiple","More than one suit of armour equipped; using "+armor.name);
 if(shields.length>1)warn("shield-multiple","More than one shield equipped; using "+shield.name);
 const heavy=!!armor&&armor.armor.category==="heavy";
 const armorProficient=!armor||armor.armor.proficient||armorProf.has(armor.armor.category)||armorProf.has(armor.armor.baseId);
 const shieldProficient=!shield||shield.armor.proficient||armorProf.has("shields")||armorProf.has("shield");
 if(!armorProficient)warn("armor-not-proficient","Not proficient with "+armor.name,{itemId:armor.id});
 if(!shieldProficient)warn("armor-not-proficient","Not proficient with "+shield.name,{itemId:shield.id});
 if(!armorProficient||!shieldProficient){
  for(const roll of ["attack","check","save"])rollNotes.push({roll:roll+":str-dex",mode:"disadvantage",source:"armor-not-proficient"});
  rollNotes.push({roll:"spellcasting",mode:"blocked",source:"armor-not-proficient"});
 }
 const strengthShort=!!armor&&armor.armor.strength!=null&&abilities.str.score<armor.armor.strength;
 if(strengthShort)warn("armor-strength",armor.name+" needs Strength "+armor.armor.strength+(race.traits.includes("heavy-armor-speed")?"":"; speed reduced by 10"),{itemId:armor.id});
 if(armor&&armor.armor.stealthDisadvantage){warn("armor-stealth",armor.name+" gives disadvantage on Stealth checks",{itemId:armor.id});rollNotes.push({roll:"skill:Stealth",mode:"disadvantage",source:armor.id});}
 if(lv("monk")&&(armor||shield))warn("monk-armor","Martial Arts, Unarmored Defense and Unarmored Movement do not apply in armour or with a shield");
 if(lv("barbarian")&&heavy)warn("barbarian-heavy-armor","Rage benefits and Fast Movement do not apply in heavy armour");

 // ---- Checks, saves, skills, initiative, passive scores.
 const jack=lv("bard")>=2?Math.floor(pb/2):0;
 const athlete=sub("fighter")==="champion"&&lv("fighter")>=7?Math.ceil(pb/2):0;
 const halfProf=k=>Math.max(jack,["str","dex","con"].includes(k)?athlete:0);
 const checkBonus=sum(M.checks)+num(fx.additions.abilityChecks),saveBonus=sum(M.saves)+num(fx.additions.saves);
 const aura=lv("paladin")>=6?Math.max(1,am("cha")):0;
 const saves=Object.fromEntries(ABIL.map(k=>[k,{proficient:saveProf.has(k),bonus:am(k)+(saveProf.has(k)?pb:0)+saveBonus+aura}]));
 for(const [name,s] of Object.entries(skills))s.bonus=am(s.ability)+(s.expertise?2*pb:s.proficient?pb:halfProf(s.ability))+checkBonus;
 // A plain ability check has no proficiency of its own, so half proficiency (Jack of All Trades, Remarkable Athlete) counts.
 const checks=Object.fromEntries(ABIL.map(k=>[k,am(k)+halfProf(k)+checkBonus]));
 const initiative=applyEffectStat(fx,"initiative",am("dex")+halfProf("dex")+checkBonus+sum(M.initiative));
 const passive={perception:10+skills.Perception.bonus,investigation:10+skills.Investigation.bonus,insight:10+skills.Insight.bonus};

 // ---- Conditions.
 const conditions=[];
 let exhaustion=0,conditionSpeedZero=false;
 for(const raw of arr(build.conditions)){
  const c=typeof raw==="string"?{id:raw}:obj(raw),def=cat.conditions.get(c.id),flags=CONDITIONS[c.id];
  if(c.id==="exhaustion"){
   exhaustion=clamp(Number.isInteger(c.level)?c.level:1,1,6);
   conditions.push({id:"exhaustion",name:"Exhaustion",level:exhaustion,effects:def?arr(def.levels).slice(0,exhaustion):[]});
   continue;
  }
  if(!def&&!flags){warn("condition-unknown","Unknown condition: "+String(c.id));continue;}
  conditions.push({id:c.id,name:def?def.name:title(c.id),effects:def?arr(def.effects).slice():[]});
  if(!flags)continue;
  for(const [roll,mode] of arr(flags.rolls))rollNotes.push({roll,mode,source:c.id});
  for(const k of arr(flags.autoFail))rollNotes.push({roll:"save:"+k,mode:"automatic-failure",source:c.id});
  if(flags.attackers)rollNotes.push({roll:"attack-against",mode:flags.attackers,source:c.id});
  if(flags.incapacitated)rollNotes.push({roll:"actions",mode:"blocked",source:c.id});
  if(flags.speed===0)conditionSpeedZero=true;
 }
 if(exhaustion>=1)rollNotes.push({roll:"check",mode:"disadvantage",source:"exhaustion"});
 if(exhaustion>=3)for(const roll of ["attack","save"])rollNotes.push({roll,mode:"disadvantage",source:"exhaustion"});
 for(const [roll,mode] of Object.entries(fx.rollModes))rollNotes.push({roll,mode,source:"effects"});

 // ---- Hit points.
 const hitDice={};
 let hpBase=0;
 core.advancement.forEach((e,i)=>{
  const die=E.classes.getClass(e.classId).hitDie;
  hitDice[die]=(hitDice[die]||0)+1;
  let roll=i===0?die:e.hpRoll==null?die/2+1:e.hpRoll;
  if(i===0&&e.hpRoll!=null&&e.hpRoll!==die)warn("hp-roll-invalid","Level 1 hit points are the full hit die",{characterLevel:1});
  if(roll>die){warn("hp-roll-invalid","Hit point roll above d"+die+" at level "+(i+1),{characterLevel:i+1});roll=die;}
  hpBase+=Math.max(1,roll+am("con"));
 });
 const hpSources=[{source:"hit dice and Constitution",value:hpBase}];
 push(hpSources,"race",race.hpPerLevel*level);
 if(sub("sorcerer")==="draconic-bloodline")push(hpSources,"Draconic Resilience",lv("sorcerer"));
 for(const x of M.hpPerLevel)push(hpSources,x.source,x.value*level);
 hpSources.push(...M.hpMax);
 let hpMax=Math.max(1,applyEffectStat(fx,"hpMax",sum(hpSources)));
 if(exhaustion>=4)hpMax=Math.max(1,Math.floor(hpMax/2));
 const hitDiceText=Object.entries(hitDice).sort((a,b)=>Number(b[0])-Number(a[0])).map(([die,count])=>count+"d"+die).join(" + ");

 // ---- Armor Class.
 const dexPart=a=>{
  const d=a.dex===undefined?(a.category==="medium"?"max2":a.category==="heavy"?"none":"full"):a.dex;
  if(d==="none"||d===false)return 0;
  const m=/^max(\d+)$/.exec(String(d)),cap=m?Number(m[1]):Number.isInteger(d)?d:null;
  return cap===null?am("dex"):Math.min(am("dex"),cap);
 };
 const acSources=[];
 const shieldValue=shield?shield.armor.baseAc+(shield.active?shield.armor.acBonus:0):0;
 if(armor){
  acSources.push({source:armor.name,value:armor.armor.baseAc});
  push(acSources,"Dexterity",dexPart(armor.armor));
  if(armor.active)push(acSources,armor.name+" bonus",armor.armor.acBonus);
 }else{
  // Base calculations do not stack: the best one that applies is used.
  const unarmoredDefense=classes.find(c=>c.id==="barbarian"||c.id==="monk");
  const bases=[{source:"Unarmored",base:10,abilities:["dex"],allowShield:true}];
  if(unarmoredDefense&&unarmoredDefense.id==="barbarian")bases.push({source:"Unarmored Defense (Barbarian)",base:10,abilities:["dex","con"],allowShield:true});
  if(unarmoredDefense&&unarmoredDefense.id==="monk")bases.push({source:"Unarmored Defense (Monk)",base:10,abilities:["dex","wis"],allowShield:false});
  if(sub("sorcerer")==="draconic-bloodline")bases.push({source:"Draconic Resilience",base:13,abilities:["dex"],allowShield:true});
  if(granted("mage-armor"))bases.push({source:"Mage Armor",base:13,abilities:["dex"],allowShield:true});
  for(const u of M.unarmoredAc)bases.push({source:u.source,base:num(u.base)||10,abilities:arr(u.abilities).filter(k=>ABIL.includes(k)),allowShield:u.allowShield!==false});
  let best=null;
  for(const c of bases){
   if(shield&&!c.allowShield)continue;
   const total=c.base+c.abilities.reduce((n,k)=>n+am(k),0);
   if(!best||total>best.total)best={...c,total};
  }
  acSources.push({source:best.source,value:best.base});
  for(const k of best.abilities)push(acSources,{dex:"Dexterity",con:"Constitution",wis:"Wisdom",str:"Strength",int:"Intelligence",cha:"Charisma"}[k],am(k));
 }
 if(shield)acSources.push({source:shield.name,value:shieldValue});
 acSources.push(...M.ac);
 if(!armor&&!shield)acSources.push(...M.acUnarmored);
 if(armor&&styles.has("defense"))acSources.push({source:"Defense fighting style",value:1});
 push(acSources,"effects",num(fx.additions.ac));
 let acValue=sum(acSources),acFormula=acSources.map((s,i)=>(i===0?String(s.value):(s.value<0?"- "+(-s.value):"+ "+s.value))+" ("+s.source+")").join(" ");
 for(const [kind,table] of [["set",fx.fixed],["minimum",fx.minimums],["maximum",fx.maximums]])if(Object.hasOwn(table,"ac")){
  const next=kind==="set"?table.ac:kind==="minimum"?Math.max(acValue,table.ac):Math.min(acValue,table.ac);
  if(next!==acValue){acValue=next;acFormula+="; "+kind+" "+table.ac+" (effects)";acSources.push({source:"effects "+kind,value:table.ac,kind});}
 }

 // ---- Speed.
 const speedSources=[{source:"race",value:race.speed}];
 if(strengthShort&&!race.traits.includes("heavy-armor-speed"))speedSources.push({source:armor.name,value:-10});
 if(lv("barbarian")>=5&&!heavy)speedSources.push({source:"Fast Movement",value:10});
 if(lv("monk")>=2&&!armor&&!shield)speedSources.push({source:"Unarmored Movement",value:resources.monk.unarmoredMovement});
 speedSources.push(...M.speed);
 let speed=Math.max(0,applyEffectStat(fx,"speed",sum(speedSources)));
 if(exhaustion>=2)speed=Math.floor(speed/2);
 if(exhaustion>=5||conditionSpeedZero)speed=0;
 const speeds={walk:speed,...M.speeds};
 if(sub("sorcerer")==="draconic-bloodline"&&lv("sorcerer")>=14&&!armor)speeds.fly=Math.max(num(speeds.fly),speed);

 // ---- Spellcasting.
 const SC=E.spellcasting;
 const spellAttackBonus=sum(M.spellAttack)+num(fx.additions.spellAttack)+num(fx.additions.attack),spellDcBonus=sum(M.spellDc)+num(fx.additions.spellDc);
 const casting={},alwaysPrepared={};
 for(const c of classes){
  if(!c.def.spellAbility)continue;
  const limits=SC.knownLimits(c.id,c.level,clamp(am(c.def.spellAbility),-5,10));
  if(c.def.casting==="half"&&c.level<2)continue;
  const land=c.id==="druid"&&c.subclassId==="land"?optionsOf("druid","land")[0]||null:null;
  const subclassList=c.subclassId&&!(c.id==="druid"&&c.subclassId==="land"&&!land)?E.options.subclassSpells(c.id,c.subclassId,c.level,land):null;
  const extraIds=subclassList&&subclassList.mode==="expanded-list"?subclassList.spells.map(s=>s.id):[];
  // Subclass spells that are always prepared and do not count against limits.
  alwaysPrepared[c.id]=subclassList&&subclassList.mode==="always-prepared"?subclassList.spells.map(s=>s.id):[];
  const bonusCantrips=c.id==="druid"&&c.subclassId==="land"?1:0;
  casting[c.id]={ability:limits.ability,mod:am(limits.ability),saveDc:8+pb+am(limits.ability)+spellDcBonus,attackBonus:pb+am(limits.ability)+spellAttackBonus,mode:limits.mode,cantripsKnown:limits.cantrips+bonusCantrips,spellsKnown:limits.spellsKnown,prepared:limits.prepared,spellbook:limits.spellbook,maxSpellLevel:limits.maxSpellLevel,arcanum:limits.arcanum,ritual:SC.ritualCasting(c.id).requires,focus:SC.spellcastingFocus(c.id),listSource:{classId:c.id,extraIds}};
 }
 const slotInfo=SC.slotsFor(classes.map(c=>({classId:c.id,level:c.level})));
 const racialCasting=race.spellAbility?{ability:race.spellAbility,mod:am(race.spellAbility),saveDc:8+pb+am(race.spellAbility)+spellDcBonus,attackBonus:pb+am(race.spellAbility)+spellAttackBonus}:null;
 const spells=[];
 const spellRecord=(def,more)=>({id:def.id,name:def.name||title(def.id),level:Number.isInteger(def.level)?def.level:0,school:def.school||null,ritual:def.ritual===true,concentration:def.concentration===true,castingTime:def.castingTime||null,range:def.range||null,components:arr(def.components),duration:def.duration||null,...more});
 const castingClasses=Object.keys(casting);
 const counts=Object.fromEntries(castingClasses.map(id=>[id,{cantrips:0,known:0,prepared:0}]));
 const seenSpells=new Set();
 for(const raw of arr(build.spells)){
  const e=typeof raw==="string"?{id:raw}:obj(raw);
  const def=typeof e.id==="string"&&cat.spells.get(e.id)?{...cat.spells.get(e.id),...e}:e.name||e.level!==undefined?{...e,id:e.id||slug(e.name||"spell")}:null;
  if(!def){warn("spell-unknown","Unknown spell: "+String(e.id));continue;}
  let classId=typeof e.classId==="string"?e.classId:null;
  if(!classId){
   const own=castingClasses.filter(id=>SC.onList(def,id)||casting[id].listSource.extraIds.includes(def.id));
   classId=castingClasses.length===1?castingClasses[0]:own.length===1?own[0]:null;
  }
  const source=typeof e.source==="string"?e.source:"class";
  if(source==="class"&&(!classId||!casting[classId])){warn("spell-without-class",(def.name||def.id)+": no spellcasting class for this spell",{spellId:def.id});continue;}
  const c=classId?casting[classId]:null,spellLevel=Number.isInteger(def.level)?def.level:0;
  if(source==="class"&&alwaysPrepared[classId].includes(def.id))continue;
  const key=def.id+"|"+(classId||source);
  if(seenSpells.has(key)){warn("spell-repeated",(def.name||def.id)+" listed twice",{spellId:def.id});continue;}
  seenSpells.add(key);
  const arcanum=e.arcanum===true||(classId==="warlock"&&c&&spellLevel>c.maxSpellLevel&&c.arcanum.includes(spellLevel));
  const prepared=spellLevel===0||!c||c.mode==="known"||arcanum||e.prepared===true;
  if(source==="class"){
   if(arr(def.classes).length&&!SC.onList(def,classId)&&!c.listSource.extraIds.includes(def.id)&&e.anyList!==true)warn("spell-not-on-list",(def.name||def.id)+" is not on the "+classTitle(classId)+" list",{spellId:def.id,classId});
   if(spellLevel===0)counts[classId].cantrips++;
   else if(!arcanum){
    counts[classId].known++;
    if(prepared)counts[classId].prepared++;
    if(spellLevel>c.maxSpellLevel)warn("spell-level-too-high",(def.name||def.id)+" is above the "+classTitle(classId)+" spell level available",{spellId:def.id,classId});
   }
  }
  spells.push(spellRecord(def,{classId,ability:c?c.ability:e.ability||null,source,prepared,alwaysPrepared:false,...(arcanum?{uses:{max:1,recharge:LONG}}:cleanUses(e.uses)?{uses:cleanUses(e.uses)}:{}),...handNote(e)}));
 }
 for(const id of castingClasses){
  const c=casting[id],n=counts[id];
  if(n.cantrips>c.cantripsKnown)warn("too-many-cantrips",classTitle(id)+": "+n.cantrips+" cantrips, "+c.cantripsKnown+" allowed",{classId:id});
  if(c.mode==="known"&&n.known>c.spellsKnown)warn("too-many-spells",classTitle(id)+": "+n.known+" spells known, "+c.spellsKnown+" allowed",{classId:id});
  if(c.mode!=="known"&&c.prepared!=null&&n.prepared>c.prepared)warn("too-many-spells",classTitle(id)+": "+n.prepared+" spells prepared, "+c.prepared+" allowed",{classId:id});
 }
 for(const [classId,ids] of Object.entries(alwaysPrepared))for(const id of ids){
  const def=cat.spells.get(id)||{id};
  spells.push(spellRecord(def,{classId,ability:casting[classId].ability,source:"subclass",prepared:true,alwaysPrepared:true}));
 }
 for(const s of arr(race.innateSpells)){
  if(level<s.level)continue;
  const def=cat.spells.get(s.id)||{id:s.id};
  spells.push(spellRecord(def,{classId:null,ability:race.spellAbility,source:"race",prepared:true,alwaysPrepared:true,...(s.slotLevel?{castAtLevel:s.slotLevel}:{}),...(s.uses?{uses:{max:s.uses,recharge:s.recovery||LONG}}:{})}));
 }
 if(race.wizardCantrip){const def=cat.spells.get(race.wizardCantrip)||{id:race.wizardCantrip};spells.push(spellRecord(def,{classId:null,ability:"int",source:"race",prepared:true,alwaysPrepared:true}));}
 if(lv("warlock")){
  const optionSpells=[...E.options.optionList("eldritch-invocation").filter(o=>invocations.includes(o.id)&&o.spell).map(o=>o.spell),...(pactBoon?arr((E.options.optionList("pact-boon").find(o=>o.id===pactBoon)||{}).spells):[])];
  for(const id of optionSpells){const def=cat.spells.get(id)||{id};spells.push(spellRecord(def,{classId:"warlock",ability:"cha",source:"invocation",prepared:true,alwaysPrepared:true}));}
 }
 if(lv("warlock")){
  const all=E.options.optionList("eldritch-invocation").map(o=>o.id);
  const open=E.options.optionList("eldritch-invocation",{level:lv("warlock"),pactBoon,cantrips:spells.filter(s=>s.level===0).map(s=>s.id)}).map(o=>o.id);
  for(const x of invocations)if(all.includes(x)&&!open.includes(x))warn("invocation-prerequisite","Invocation prerequisite not met: "+x,{id:x});
 }
 for(const id of M.spells){const def=cat.spells.get(id)||{id};spells.push(spellRecord(def,{classId:null,ability:null,source:"custom",prepared:true,alwaysPrepared:true}));}
 const usual=castingClasses.length?casting[castingClasses[0]].ability:race.spellAbility||null;
 for(const s of given.spells){const def=cat.spells.get(s.id)||{id:s.id};spells.push(spellRecord(def,{classId:null,ability:usual,source:"item",prepared:true,alwaysPrepared:true,uses:cleanUses(s.uses)}));}
 spells.sort((a,b)=>a.level-b.level||a.name.localeCompare(b.name));
 const isCaster=castingClasses.length>0||!!racialCasting;
 for(const i of attunedItems)if(i.attunementBy&&i.attunementBy.kind==="spellcaster"&&!isCaster)attunementWarnings.push({code:"attunement-prerequisite",message:i.name+" attunes only to a spellcaster",itemId:i.id});
 warnings.push(...attunementWarnings);

 // ---- Attacks.
 const attacks=[];
 const monkArts=lv("monk")>0&&!armor&&!shield;
 const raging=granted("rage")&&lv("barbarian")>0&&!heavy;
 if(granted("rage")&&!lv("barbarian"))warn("rage-without-class","Rage effect ignored: no barbarian levels");
 const critFloor=Math.min(resources.fighter&&sub("fighter")==="champion"?resources.fighter.criticalRange:20,Object.hasOwn(fx.fixed,"criticalThreshold")?fx.fixed.criticalThreshold:20,Object.hasOwn(fx.maximums,"criticalThreshold")?fx.maximums.criticalThreshold:20);
 const criticalRange=clamp(critFloor+num(fx.additions.criticalThreshold),2,20,20);
 const sneakDice=lv("rogue")?resources.rogue.sneakAttackDice:0;
 const offHandInUse=items.some(i=>i.kind==="weapon"&&i.equipped&&i.offHand);
 const armorPenalty=!armorProficient||!shieldProficient;
 const attackAll=sum(M.attack)+num(fx.additions.attack),damageAll=num(fx.additions.damage);
 function weaponLine({name,itemId,weapon,dice,twoHanded,offHand,unarmed,magicAttack,magicDamage}){
  const props=weapon.properties,ranged=weapon.kind==="ranged",finesse=props.includes("finesse");
  const monkWeapon=monkArts&&(unarmed||weapon.baseId==="shortsword"||(weapon.category==="simple"&&!ranged&&!props.includes("two-handed")&&!props.includes("heavy")));
  let ability=ranged?"dex":"str";
  if((finesse||monkWeapon)&&am(ability==="str"?"dex":"str")>am(ability))ability=ability==="str"?"dex":"str";
  const proficient=unarmed||weapon.proficient||weaponProf.has(weapon.category)||weaponProf.has(weapon.baseId)||weaponProf.has(itemId);
  const notes=[];
  let toHit=am(ability)+(proficient?pb:0)+magicAttack+attackAll,bonus=am(ability)+magicDamage+damageAll;
  if(!proficient)notes.push("not proficient");
  if(ranged&&!unarmed&&styles.has("archery")){toHit+=2;notes.push("Archery +2");}
  for(const d of M.damage)if(!d.weapons||d.weapons.includes(weapon.baseId)){bonus+=d.value;notes.push(d.source+" "+signed(d.value)+" damage");}
  if(offHand){
   notes.push("off hand");
   if(!styles.has("two-weapon-fighting")&&am(ability)>0)bonus-=am(ability);
  }
  if(!unarmed&&!ranged&&!twoHanded&&!props.includes("two-handed")&&!offHand&&!offHandInUse&&styles.has("dueling")){bonus+=2;notes.push("Dueling +2");}
  if(raging&&!ranged&&ability==="str"){bonus+=resources.barbarian.rageDamage;notes.push("Rage "+signed(resources.barbarian.rageDamage));}
  if(monkWeapon){const die="1d"+resources.monk.martialArtsDie;if(averageOf(die)>averageOf(dice)){dice=die;notes.push("Martial Arts die");}}
  if(!unarmed&&!ranged&&(twoHanded||props.includes("two-handed"))&&styles.has("great-weapon-fighting"))notes.push("Great Weapon Fighting: reroll 1-2");
  if(sneakDice&&!unarmed&&(finesse||ranged))notes.push("Sneak Attack +"+sneakDice+"d6");
  if(lv("paladin")>=11&&!ranged)notes.push("Improved Divine Smite +1d8 radiant");
  if(sub("cleric")==="life"&&resources.cleric.divineStrikeDice)notes.push("Divine Strike +"+resources.cleric.divineStrikeDice+"d8 radiant");
  if(criticalRange<20)notes.push("critical "+criticalRange+"-20");
  if(armorPenalty)notes.push("disadvantage: armour without proficiency");
  const reach=props.includes("reach")?"10 ft.":"5 ft.",far=weapon.range?weapon.range[0]+"/"+weapon.range[1]+" ft.":null;
  attacks.push({name,itemId,kind:"weapon",ability,proficient,toHit,damage:damageText(dice,bonus),damageType:weapon.damageType,properties:[...props],range:ranged?far||"":far?reach+" or "+far:reach,notes});
 }
 for(const i of items.filter(x=>x.kind==="weapon"&&x.equipped)){
  const w=i.weapon,magicAttack=i.active?w.attackBonus:0,magicDamage=i.active?w.damageBonus:0;
  weaponLine({name:i.name,itemId:i.id,weapon:w,dice:w.damage,twoHanded:false,offHand:i.offHand,unarmed:false,magicAttack,magicDamage});
  if(w.versatile&&hands.used===1&&!i.offHand)weaponLine({name:i.name+" (two-handed)",itemId:i.id,weapon:w,dice:w.versatile,twoHanded:true,offHand:false,unarmed:false,magicAttack,magicDamage});
 }
 weaponLine({name:"Unarmed strike",itemId:null,weapon:{baseId:"unarmed-strike",category:null,kind:"melee",properties:[],range:null,damageType:"bludgeoning"},dice:"1",twoHanded:false,offHand:false,unarmed:true,magicAttack:0,magicDamage:0});
 const tier=SC.cantripTier(level);
 for(const s of spells.filter(x=>x.level===0)){
  const def=cat.spells.get(s.id)||arr(build.spells).find(x=>x&&typeof x==="object"&&(x.id===s.id||slug(x.name||"")===s.id))||{};
  const n=cantripNumbers({...def,id:s.id}),c=s.classId?casting[s.classId]:s.source==="race"?racialCasting:s.source==="added"&&["int","wis","cha"].includes(s.ability)?{ability:s.ability,mod:am(s.ability),saveDc:8+pb+am(s.ability)+spellDcBonus,attackBonus:pb+am(s.ability)+spellAttackBonus}:null; // added from the rulebooks: cast with the ability the hero named
  if(!n||!c)continue;
  const m=/^(\d+)d(\d+)$/.exec(n.damage),notes=[];
  let bonus=0;
  if(s.id==="eldritch-blast"&&invocations.includes("agonizing-blast")){bonus=am("cha");notes.push("Agonizing Blast");}
  if(n.beams)notes.push(tier+(tier===1?" beam":" beams"));
  const dice=n.beams||!m?n.damage:Number(m[1])*tier+"d"+m[2];
  if(armorPenalty)notes.push("cannot cast: armour without proficiency");
  attacks.push({name:s.name,itemId:null,spellId:s.id,kind:"spell",ability:c.ability,proficient:true,toHit:n.attack?c.attackBonus:null,save:n.save||null,saveDc:n.attack?null:c.saveDc,damage:damageText(dice,bonus),damageType:n.damageType,properties:[],range:s.range||"",notes});
 }
 const attacksPerAction=E.multiclass.baseAttackCount(classes.map(c=>({classId:c.id,level:c.level})));

 // ---- Features.
 const features=[];
 const channelUses=Math.max(lv("cleric")?resources.cleric.channelDivinityUses:0,lv("paladin")?resources.paladin.channelDivinityUses:0);
 const classUses={
  "barbarian:rage":r=>({uses:{max:r.rages,recharge:LONG},values:{damage:r.rageDamage}}),
  "barbarian:brutal-critical":r=>({values:{dice:r.brutalCriticalDice}}),
  "barbarian:fast-movement":r=>({values:{speed:r.fastMovement}}),
  "bard:bardic-inspiration":r=>({uses:{max:Math.max(1,am("cha")),recharge:r.bardicInspirationRecovery},values:{die:"d"+r.bardicInspirationDie}}),
  "bard:song-of-rest":r=>({values:{die:"d"+r.songOfRestDie}}),
  "cleric:channel-divinity":r=>({uses:{max:channelUses,recharge:r.channelDivinityRecovery}}),
  "cleric:destroy-undead":r=>({values:{challengeRating:r.destroyUndeadCr}}),
  "cleric:divine-intervention":()=>({uses:{max:1,recharge:LONG}}),
  "druid:wild-shape":r=>({uses:{max:r.wildShapeUses,recharge:r.wildShapeRecovery},values:{maxChallengeRating:r.wildShapeMaxCr,hours:r.wildShapeHours}}),
  "fighter:second-wind":r=>({uses:{max:r.secondWindUses,recharge:RECHARGE_BOTH},values:{healing:"1d10+"+lv("fighter")}}),
  "fighter:action-surge":r=>({uses:{max:r.actionSurgeUses,recharge:RECHARGE_BOTH}}),
  "fighter:indomitable":r=>({uses:{max:r.indomitableUses,recharge:LONG}}),
  "fighter:extra-attack":r=>({values:{attacks:r.attacks}}),
  "monk:martial-arts":r=>({values:{die:"d"+r.martialArtsDie}}),
  "monk:ki":r=>({uses:{max:r.kiPoints,recharge:RECHARGE_BOTH},values:{saveDc:8+pb+am("wis")}}),
  "monk:unarmored-movement":r=>({values:{speed:r.unarmoredMovement}}),
  "paladin:divine-sense":()=>({uses:{max:Math.max(1,1+am("cha")),recharge:LONG}}),
  "paladin:lay-on-hands":r=>({uses:{max:r.layOnHandsPool,recharge:LONG,unit:"hit points"}}),
  "paladin:channel-divinity":r=>({uses:{max:channelUses,recharge:r.channelDivinityRecovery}}),
  "paladin:aura-of-protection":r=>({values:{bonus:aura,range:r.auraRange}}),
  "paladin:cleansing-touch":()=>({uses:{max:Math.max(1,am("cha")),recharge:LONG}}),
  "ranger:favored-enemy":r=>({values:{count:r.favoredEnemies}}),
  "ranger:natural-explorer":r=>({values:{count:r.favoredTerrains}}),
  "rogue:sneak-attack":r=>({values:{dice:r.sneakAttackDice+"d6"}}),
  "rogue:stroke-of-luck":()=>({uses:{max:1,recharge:RECHARGE_BOTH}}),
  "sorcerer:font-of-magic":r=>({uses:{max:r.sorceryPoints,recharge:LONG,unit:"sorcery points"}}),
  "sorcerer:metamagic":r=>({values:{known:r.metamagicKnown}}),
  "warlock:pact-magic":r=>({uses:{max:r.pactSlots,recharge:r.pactSlotRecovery,unit:"level "+r.pactSlotLevel+" slots"}}),
  "warlock:eldritch-invocations":r=>({values:{known:r.invocationsKnown}}),
  "warlock:eldritch-master":()=>({uses:{max:1,recharge:LONG}}),
  "wizard:arcane-recovery":r=>({uses:{max:1,recharge:LONG},values:{slotLevels:r.arcaneRecoveryLevels}}),
  "wizard:signature-spells":()=>({uses:{max:1,recharge:RECHARGE_BOTH,unit:"each spell"}}),
  "cleric:life:preserve-life":r=>({values:{pool:r.preserveLifePool}}),
  "cleric:life:divine-strike":r=>({values:{dice:r.divineStrikeDice+"d8"}}),
  "druid:land:natural-recovery":r=>({uses:{max:1,recharge:LONG},values:{slotLevels:r.naturalRecoveryLevels}}),
  "fighter:champion:improved-critical":r=>({values:{criticalRange:r.criticalRange}}),
  "fighter:champion:superior-critical":r=>({values:{criticalRange:r.criticalRange}}),
  "monk:open-hand:wholeness-of-body":r=>({uses:{max:1,recharge:LONG},values:{healing:r.wholenessOfBodyHeal}}),
  "paladin:devotion:holy-nimbus":()=>({uses:{max:1,recharge:LONG}}),
  "warlock:fiend:dark-ones-own-luck":()=>({uses:{max:1,recharge:RECHARGE_BOTH}}),
  "warlock:fiend:hurl-through-hell":()=>({uses:{max:1,recharge:LONG}})
 };
 const optionKindOf={"fighting-style":"fighting-style","additional-fighting-style":"fighting-style","metamagic":"metamagic","eldritch-invocations":"eldritch-invocation","pact-boon":"pact-boon","circle-spells":"land","hunters-prey":"hunters-prey","defensive-tactics":"defensive-tactics","multiattack":"multiattack","superior-hunters-defense":"superior-hunters-defense","favored-enemy":"favored-enemy","natural-explorer":"favored-terrain","dragon-ancestor":"dragon-ancestor","expertise":"expertise"};
 const addFeature=(f,table,key,r,classId)=>{
  const extra=table[key]?table[key](r):{};
  const kind=classId?optionKindOf[f.id]:null,chosen=kind?optionsOf(classId,kind):[];
  features.push({id:f.id,name:f.name,source:f.source,level:f.level,uses:extra.uses||null,...(extra.values?{values:extra.values}:{}),...(chosen.length?{choices:chosen}:{})});
 };
 let subclassCatalog;
 try{subclassCatalog=E.subclasses.createCatalog(cat.subclasses);}
 catch(err){warn("subclass-catalog-invalid","Custom subclasses ignored ("+err.message+")");subclassCatalog=E.subclasses.createCatalog();}
 const classOut=[];
 for(const c of classes){
  const progress=E.classes.classProgress(c.id,c.level),r=resources[c.id],seen=new Set();
  for(const step of progress.progression)for(const name of step.features){
   if(/ improvements?$/.test(name))continue;
   const id=slug(name);
   if(seen.has(id))continue;
   seen.add(id);
   addFeature({id,name,source:"class:"+c.id,level:step.level},classUses,c.id+":"+id,r,c.id);
  }
  if(c.id==="paladin"&&c.level>=3)addFeature({id:"channel-divinity",name:"Channel Divinity",source:"class:paladin",level:3},classUses,"paladin:channel-divinity",r,c.id);
  if(c.id==="warlock")for(const n of r.mysticArcanum){const f=features.find(x=>x.source==="class:warlock"&&x.id==="mystic-arcanum-"+ordinal(n));if(f)f.uses={max:1,recharge:LONG};}
  let subclassName=null;
  if(c.subclassId){
   try{
    const s=subclassCatalog.resolve(c.id,c.subclassId,c.level);
    subclassName=s.name;
    const seenSub=new Set();
    for(const group of s.features)for(const name of group.names){
     const id=slug(name);
     if(seenSub.has(id))continue;
     seenSub.add(id);
     addFeature({id,name,source:"subclass:"+c.id+":"+c.subclassId,level:group.level},classUses,c.id+":"+c.subclassId+":"+id,r,c.id);
    }
   }catch(err){warn("subclass-unknown","Unknown "+classTitle(c.id)+" subclass: "+c.subclassId,{classId:c.id,subclassId:c.subclassId});}
  }else if(c.level>=unlockOf(c.id))pending.push({source:"class:"+c.id,kind:"subclass",count:1});
  classOut.push({id:c.id,name:c.def.name,level:c.level,subclassId:c.subclassId,subclassName,hitDie:c.def.hitDie});
 }
 const breathDice=level>=16?5:level>=11?4:level>=6?3:2;
 for(const t of race.traits){
  const f={id:t,name:title(t),source:"race",level:1,uses:null};
  if(t==="breath-weapon"){f.uses={max:1,recharge:RECHARGE_BOTH};if(race.breathWeapon)f.values={damage:breathDice+"d6",damageType:race.breathWeapon.damage,save:race.breathWeapon.save,saveDc:8+am("con")+pb,shape:race.breathWeapon.shape,range:race.breathWeapon.range};}
  if(t==="relentless-endurance")f.uses={max:1,recharge:LONG};
  features.push(f);
 }
 if(background)features.push({id:background.feature.id,name:background.feature.name,source:"background",level:1,uses:null});
 for(const f of feats)features.push({id:f.id,name:f.name,source:f.source,level:null,uses:cleanUses(f.def.uses),...handNote(f.def)});
 for(const f of customFeatures)features.push({id:f.id||slug(f.name||"feature"),name:f.name||title(f.id),source:f.source||"custom",level:Number.isInteger(f.level)?f.level:null,uses:cleanUses(f.uses),...(f.values?{values:f.values}:{}),...handNote(f)});

 for(const f of given.features)features.push({id:f.id,name:f.name,source:f.source,level:null,uses:cleanUses(f.uses)});

 // ---- Defences and senses.
 const defenses={resistance:new Set([...race.resistances,...M.resistances]),immunity:new Set(M.immunities),vulnerability:new Set(M.vulnerabilities)};
 for(const [damage,modes] of Object.entries(fx.defenses))for(const m of modes)defenses[m].add(damage);
 if(lv("monk")>=10||(sub("druid")==="land"&&lv("druid")>=10))defenses.immunity.add("poison");
 if(granted("rage")&&lv("barbarian")&&heavy)for(const d of ["bludgeoning","piercing","slashing"])if(!race.resistances.includes(d)&&!M.resistances.includes(d))defenses.resistance.delete(d);
 const senses={...M.senses};
 if(race.darkvision)senses.darkvision=Math.max(num(senses.darkvision),race.darkvision);
 if(invocations.includes("devils-sight"))senses.devilsSight=120;
 if(lv("rogue")>=14)senses.blindsense=10;

 const sheet={
  version:1,level,proficiencyBonus:pb,
  classes:classOut,race:{id:race.id,subraceId:race.subraceId,name:race.name},background:background?{id:background.id,name:background.name}:null,
  size:race.size,abilities,
  hp:{max:hpMax,hitDice,hitDiceText,sources:hpSources},
  ac:{value:acValue,formula:acFormula,sources:acSources},
  speed,speeds,senses,passive,initiative,checks,
  languages:uniq(languages),
  proficiencies:{armor:[...armorProf],weapons:[...weaponProf],tools:[...toolProf].map(id=>({id,expertise:toolExpertise.has(id)})),saves,skills},
  attacks,attacksPerAction,criticalRange,
  spellcasting:{classes:casting,racial:racialCasting,casterLevel:slotInfo.casterLevel,table:slotInfo.table,slots:slotInfo.slots,pact:slotInfo.pact},
  spells,features,resources,
  resistances:[...defenses.resistance].sort(),immunities:[...defenses.immunity].sort(),vulnerabilities:[...defenses.vulnerability].sort(),
  conditions,rollNotes,
  attunement:{used:attunedItems.length,max:MAX_ATTUNED,items:attunedItems.map(i=>i.id),warnings:attunementWarnings},
  equipment:items.map(i=>({id:i.id,name:i.name,kind:i.kind,quantity:i.quantity,equipped:i.equipped,attuned:i.attuned,requiresAttunement:i.requiresAttunement,active:i.active,...(i.handsFull?{handsFull:true}:{}),...(i.charges?{charges:i.charges}:{}),...(i.consumable?{consumable:true}:{}),...(i.note?{note:i.note}:{})})),
  hands,
  grants:fx.grants,limitedEffects:fx.limited,...(lasting.length?{lasting}:{}),
  pending,warnings,overridden
 };

 // ---- Every number another screen reads is a finite number in a sane range,
 // whatever the build held.
 sheet.hp.max=clamp(Math.round(sheet.hp.max),1,9999,1);
 sheet.ac.value=clamp(Math.round(sheet.ac.value),0,99,10);
 sheet.speed=clamp(Math.round(sheet.speed),0,1000,0);
 for(const k of Object.keys(sheet.speeds))sheet.speeds[k]=clamp(Math.round(sheet.speeds[k]),0,1000,0);
 for(const k of Object.keys(sheet.senses))sheet.senses[k]=clamp(Math.round(sheet.senses[k]),0,1000,0);
 sheet.initiative=clamp(Math.round(sheet.initiative),-99,99,0);
 for(const k of Object.keys(passive))passive[k]=clamp(Math.round(passive[k]),0,99,10);
 for(const k of ABIL){checks[k]=clamp(Math.round(checks[k]),-99,99,0);saves[k].bonus=clamp(Math.round(saves[k].bonus),-99,99,0);}
 for(const s of Object.values(skills))s.bonus=clamp(Math.round(s.bonus),-99,99,0);

 // ---- Manual overrides win over derived values (ability scores were
 // applied above so that everything depending on them follows). Only the
 // fields of OVERRIDES can be overridden, each with a whole number in its range.
 for(const field of Object.keys(obj(build.overrides)))if(!Object.hasOwn(overrides,field))warn(Object.hasOwn(OVERRIDES,field)?"override-invalid":"override-unknown",Object.hasOwn(OVERRIDES,field)?"Override out of range, not used: "+field:"Unknown override field: "+String(field).slice(0,60),{field:String(field).slice(0,60)});
 for(const [field,value] of Object.entries(overrides)){
  if(field==="ac"){overridden.push({field,derived:sheet.ac.value,value});sheet.ac.value=value;}
  else if(field==="hpMax"){overridden.push({field,derived:sheet.hp.max,value});sheet.hp.max=value;}
  else if(field==="speed"){overridden.push({field,derived:sheet.speed,value});sheet.speed=value;sheet.speeds.walk=value;}
 }
 return sheet;
}

// ---- Choices that fall due when the build gains one level of classId.
function deriveLevelUp(input,classId,catalogs){return E.classes.within(input,()=>levelUpOf(input,classId,catalogs));}
function levelUpOf(input,classId,catalogs){
 const core=E.build.normalizeBuild(input);
 if(core.advancement.length>=20)throw new RangeError("Character is already level 20");
 const def=E.classes.getClass(classId),summary=E.build.summarizeBuild(input);
 const sheet=deriveSheet(input,catalogs);
 const current=summary.classes.find(c=>c.id===classId)||null;
 const classLevel=(current?current.level:0)+1,characterLevel=summary.totalLevel+1,newClass=!current;
 const step=E.classes.classProgress(classId,classLevel).progression[classLevel-1];
 const subclassId=obj(input.subclasses)[classId]||null;
 const choicesDue=[],warnings=[];
 choicesDue.push({kind:"hp",die:def.hitDie,average:def.averageHp,methods:["average","roll"],constitutionMod:sheet.abilities.con.mod});
 if(newClass){
  const scores=Object.fromEntries(ABIL.map(k=>[k,sheet.abilities[k].permanent]));
  const failing=[...summary.classes.map(c=>c.id),classId].filter(id=>!E.multiclass.qualifies(id,scores));
  for(const id of failing)warnings.push({code:"multiclass-prerequisite",message:"Multiclass prerequisite not met for "+classTitle(id),classId:id});
  const grant=E.multiclass.multiclassGrant(classId);
  choicesDue.push({kind:"multiclass",prerequisitesMet:failing.length===0,grant});
  if(grant.skillChoices)choicesDue.push({kind:"skill",count:grant.skillChoices,from:grant.skillPool==="any"?"any":def.skills});
  if(grant.instrumentChoices)choicesDue.push({kind:"tool",count:grant.instrumentChoices,from:"musical-instrument"});
 }
 if(step.asi)choicesDue.push({kind:"asi-or-feat",points:2,maximum:20,feats:[...byId(obj(input.custom).feats,obj(catalogs).feats).values()].map(f=>({id:f.id,name:f.name}))});
 if(step.subclassChoice&&!subclassId){
  let list;
  try{list=E.subclasses.createCatalog([...arr(obj(catalogs).subclasses),...arr(obj(input.custom).subclasses)]).list(classId);}
  catch(err){list=E.subclasses.createCatalog().list(classId);}
  choicesDue.push({kind:"subclass",options:list.map(s=>({id:s.id,name:s.name}))});
  const base=E.options.optionsDueAt(classId,classLevel,null).length;
  for(const s of list)for(const o of E.options.optionsDueAt(classId,classLevel,s.id).slice(base))choicesDue.push({...o,ifSubclass:s.id});
 }
 if(def.spellAbility){
  const abilityMod=clamp(sheet.abilities[def.spellAbility].mod,-5,10);
  const after=E.spellcasting.knownLimits(classId,classLevel,abilityMod),before=classLevel>1?E.spellcasting.knownLimits(classId,classLevel-1,abilityMod):null;
  const cantrips=after.cantrips-(before?before.cantrips:0);
  if(cantrips>0)choicesDue.push({kind:"cantrip",count:cantrips,from:classId});
  if(after.mode==="known"){
   const learned=after.spellsKnown-(before?before.spellsKnown:0);
   if(learned>0)choicesDue.push({kind:"spell",count:learned,from:classId,maxSpellLevel:after.maxSpellLevel});
   if(before&&before.spellsKnown>0)choicesDue.push({kind:"spell-swap",count:1,optional:true,from:classId,maxSpellLevel:after.maxSpellLevel});
  }else if(after.mode==="spellbook")choicesDue.push({kind:"spell",count:classLevel===1?6:2,from:classId,into:"spellbook",maxSpellLevel:after.maxSpellLevel});
  if(after.prepared!=null)choicesDue.push({kind:"prepared-spells",limit:after.prepared,maxSpellLevel:after.maxSpellLevel,from:classId});
 }
 choicesDue.push(...E.options.optionsDueAt(classId,classLevel,subclassId));
 const levels=summary.classes.map(c=>({classId:c.id,level:c.id===classId?classLevel:c.level}));
 if(newClass)levels.push({classId,level:1});
 const slots=E.spellcasting.slotsFor(levels);
 return {classId,classLevel,characterLevel,newClass,proficiencyBonus:2+Math.floor((characterLevel-1)/4),features:step.features,subclassFeature:step.subclassFeature,choices:choicesDue,slots:slots.slots,pact:slots.pact,warnings};
}

// ---- The bonus of every d20 roll the play screens offer, as plain numbers:
// {init, saves:{str..}, checks:{str..}, skills:{name..}, spell?}. Stored with
// the sheet (toLegacySheet) so the hero panel, the sheet and the initiative
// tracker all roll what the derived sheet says.
function rollBonuses(derived){
 const p=derived.proficiencies,first=Object.values(derived.spellcasting.classes)[0]||derived.spellcasting.racial;
 const bonus=v=>clamp(Math.round(num(v)),-99,99,0);
 const out={init:bonus(derived.initiative),saves:Object.fromEntries(ABIL.map(k=>[k,bonus(p.saves[k].bonus)])),checks:Object.fromEntries(ABIL.map(k=>[k,bonus(derived.checks[k])])),skills:Object.fromEntries(SKILL_NAMES.map(n=>[n,bonus(p.skills[n].bonus)]))};
 if(first)out.spell=bonus(first.attackBonus);
 return out;
}
// One row of the sheet's attack list. A spell that calls for a saving throw
// has no attack roll: the row carries save {dc, abil} and dmg holds only the
// dice and the damage type.
function attackRow(a,text){
 const saving=a.toHit==null&&a.saveDc;
 const row={name:text(a.name,40),hit:clamp(a.toHit==null?0:Math.round(a.toHit),-10,30,0)};
 if(saving&&ABIL.includes(a.save)){row.dmg=text(a.damage+(a.damageType?" "+a.damageType:""),40);row.save={dc:clamp(Math.round(a.saveDc),1,40,10),abil:a.save};}
 else row.dmg=text((saving?"DC "+a.saveDc+" ":"")+a.damage+(a.damageType?" "+a.damageType:""),40);
 return row;
}

// ---- The flat fields the current sheet stores (see cleanSheet in
// app/server.js), so the existing sheet can show derived numbers.
function toLegacySheet(derived,build){
 const b=obj(build),text=(v,n)=>String(v==null?"":v).slice(0,n);
 const uses=u=>u?" ("+u.max+(u.unit?" "+u.unit:"")+" / "+String(u.recharge).replace(/-/g," ")+")":"";
 const spellLines=[];
 const sc=derived.spellcasting;
 for(const [id,c] of Object.entries(sc.classes))spellLines.push((arr(derived.classes).find(x=>x.id===id)||{name:title(id)}).name+": save DC "+c.saveDc+", attack "+signed(c.attackBonus));
 if(sc.slots.length)spellLines.push("Slots: "+sc.slots.map((n,i)=>ordinal(i+1)+" "+n).join(", "));
 if(sc.pact)spellLines.push("Pact slots: "+sc.pact.count+" at "+ordinal(sc.pact.slotLevel)+" level");
 for(const lvl of uniq(derived.spells.map(s=>s.level))){
  const names=derived.spells.filter(s=>s.level===lvl).map(s=>s.name+(s.alwaysPrepared?"*":s.prepared?"":" (unprepared)"));
  spellLines.push((lvl===0?"Cantrips":ordinal(lvl)+" level")+": "+names.join(", "));
 }
 const first=Object.values(sc.classes)[0]||sc.racial;
 const inventory=derived.equipment.map(i=>(i.quantity>1?i.quantity+" x ":"")+i.name+(i.note?" - "+i.note:"")+(i.attuned?" (attuned)":i.equipped?"":i.handsFull?" (carried: no free hand)":" (carried)"));
 if(typeof b.inventoryNotes==="string")inventory.push(b.inventoryNotes);
 // the "other proficiencies and languages" box of the standard sheet layout, one line a kind
 const p=derived.proficiencies,trained=[["Languages",derived.languages],["Armor",p.armor.map(x=>/^shields?$/.test(x)?"shields":x+" armor")],["Weapons",p.weapons.map(x=>/^(simple|martial)$/.test(x)?x+" weapons":title(x).toLowerCase())],["Tools",p.tools.map(t=>title(t.id).toLowerCase()+(t.expertise?" (doubled)":""))]];
 return {
  background:text(derived.background?derived.background.name:"",40),
  profs:text(trained.filter(x=>x[1].length).map(x=>x[0]+": "+x[1].join(", ")).join("\n"),1500),
  cls:text(derived.classes.map(c=>c.name+" "+c.level).join(" / "),40),
  race:text(derived.race.name,40),
  level:clamp(Math.round(derived.level),1,20,1),ac:clamp(Math.round(derived.ac.value),0,40,10),hpMax:clamp(Math.round(derived.hp.max),1,999,1),speed:clamp(Math.round(derived.speed),0,200,30),
  hitDice:text(derived.hp.hitDiceText,40),
  abil:Object.fromEntries(ABIL.map(k=>[k,clamp(Math.round(derived.abilities[k].score),1,30,10)])),
  saves:Object.fromEntries(ABIL.map(k=>[k,derived.proficiencies.saves[k].proficient===true])),
  skills:Object.fromEntries(SKILL_NAMES.map(n=>[n,derived.proficiencies.skills[n].expertise?2:derived.proficiencies.skills[n].proficient?1:0])),
  spellAbil:first&&["int","wis","cha"].includes(first.ability)?first.ability:"",
  attacks:derived.attacks.slice(0,12).map(a=>attackRow(a,text)),
  rolls:rollBonuses(derived),
  features:text(derived.features.map(f=>f.name+uses(f.uses)+(f.note?": "+f.note:"")).join("\n"),6000),
  spells:text(spellLines.join("\n"),6000),
  inventory:text(inventory.join("\n"),6000)
 };
}

// Effect definitions for effects.js that deriveSheet recognises by their grant.
const effectTemplates={
 rage:()=>({id:"rage",stack:"unique",duration:{kind:"rounds",rounds:10},operations:[{kind:"grant",category:"ability",id:"rage"},...["bludgeoning","piercing","slashing"].map(damage=>({kind:"defense",damage,mode:"resistance"}))]}),
 mageArmor:()=>({id:"mage-armor",stack:"unique",duration:{kind:"event",event:"dismiss"},removeOn:["long-rest"],operations:[{kind:"grant",category:"spell",id:"mage-armor"}]})
};
return {deriveSheet,deriveLevelUp,toLegacySheet,heldHands,HANDS,rollBonuses,effectTemplates,OVERRIDES,cleanOverrides,cleanRaceCustom,cleanUses,SKILLS:{...SKILLS},CONDITIONS:Object.keys(CONDITIONS)};
});
