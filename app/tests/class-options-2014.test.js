"use strict";
const test=require("node:test");
const assert=require("node:assert/strict");
const {classResources,optionList,optionKinds,optionsDueAt,subclassSpells,startingEquipment,equipmentCategories,packIds,srdSubclasses}=require("../engine/class-options-2014");
const catalog=name=>require("../catalogs/srd-5.1/"+name+".json");
const spellIds=new Set(catalog("spells").map(s=>s.id));
const classIds=Object.keys(srdSubclasses);
const at=(id,levels,key)=>levels.map(l=>classResources(id,l)[key]);
const L=[1,5,11,20];
test("barbarian table at 1, 5, 11, 20",()=>{
 assert.deepEqual(at("barbarian",L,"rages"),[2,3,4,"unlimited"]);
 assert.deepEqual(at("barbarian",L,"rageDamage"),[2,2,3,4]);
 assert.deepEqual(at("barbarian",L,"brutalCriticalDice"),[0,0,1,3]);
 assert.deepEqual(at("barbarian",L,"attacks"),[1,2,2,2]);
 assert.deepEqual(at("barbarian",[2,3,6,12,16,17,19],"rages"),[2,3,4,5,5,6,6]);
 assert.deepEqual(at("barbarian",[8,9,15,16],"rageDamage"),[2,3,3,4]);
 assert.deepEqual(at("barbarian",[4,5],"fastMovement"),[0,10]);
});
test("bard table at 1, 5, 11, 20",()=>{
 assert.deepEqual(at("bard",L,"bardicInspirationDie"),[6,8,10,12]);
 assert.deepEqual(at("bard",L,"songOfRestDie"),[null,6,8,12]);
 assert.deepEqual(at("bard",L,"expertise"),[0,2,4,4]);
 assert.deepEqual(at("bard",L,"magicalSecrets"),[0,0,2,6]);
 assert.deepEqual(at("bard",[4,5],"bardicInspirationRecovery"),["long-rest","short-or-long-rest"]);
 assert.deepEqual(at("bard",[2,9,13,17],"songOfRestDie"),[6,8,10,12]);
 assert.deepEqual(at("bard",[10,15],"bardicInspirationDie"),[10,12]);
});
test("cleric table at 1, 5, 11, 20",()=>{
 assert.deepEqual(at("cleric",L,"channelDivinityUses"),[0,1,2,3]);
 assert.deepEqual(at("cleric",L,"destroyUndeadCr"),[null,0.5,2,4]);
 assert.deepEqual(at("cleric",[4,5,8,11,14,17],"destroyUndeadCr"),[null,0.5,1,2,3,4]);
 assert.deepEqual(at("cleric",[2,6,17,18],"channelDivinityUses"),[1,2,2,3]);
 assert.deepEqual(at("cleric",[9,10],"divineIntervention"),[false,true]);
});
test("druid table at 1, 5, 11, 20",()=>{
 assert.deepEqual(at("druid",L,"wildShapeUses"),[0,2,2,"unlimited"]);
 assert.deepEqual(at("druid",L,"wildShapeMaxCr"),[null,0.5,1,1]);
 assert.deepEqual(at("druid",[2,4,8],"wildShapeMaxCr"),[0.25,0.5,1]);
 assert.deepEqual(at("druid",[2,4,8],"wildShapeLimits"),[["no-flying-speed","no-swimming-speed"],["no-flying-speed"],[]]);
 assert.deepEqual(at("druid",L,"wildShapeHours"),[0,2,5,10]);
});
test("fighter table at 1, 5, 11, 20",()=>{
 assert.deepEqual(at("fighter",L,"attacks"),[1,2,3,4]);
 assert.deepEqual(at("fighter",L,"actionSurgeUses"),[0,1,1,2]);
 assert.deepEqual(at("fighter",L,"indomitableUses"),[0,0,1,3]);
 assert.deepEqual(at("fighter",[2,9,13,16,17,19],"indomitableUses"),[0,1,2,2,3,3]);
 assert.deepEqual(at("fighter",[2,16,17],"actionSurgeUses"),[1,1,2]);
 assert.equal(classResources("fighter",1).fightingStyles,1);
});
test("monk table at 1, 5, 11, 20",()=>{
 assert.deepEqual(at("monk",L,"martialArtsDie"),[4,6,8,10]);
 assert.deepEqual(at("monk",L,"kiPoints"),[0,5,11,20]);
 assert.deepEqual(at("monk",L,"unarmoredMovement"),[0,10,20,30]);
 assert.deepEqual(at("monk",[2,6,10,14,18],"unarmoredMovement"),[10,15,20,25,30]);
 assert.deepEqual(at("monk",[4,10,16,17],"martialArtsDie"),[4,6,8,10]);
 assert.equal(classResources("monk",2).kiPoints,2);
});
test("paladin table at 1, 5, 11, 20",()=>{
 assert.deepEqual(at("paladin",L,"layOnHandsPool"),[5,25,55,100]);
 assert.deepEqual(at("paladin",L,"auraRange"),[0,0,10,30]);
 assert.deepEqual(at("paladin",[5,6,17,18],"auraRange"),[0,10,10,30]);
 assert.deepEqual(at("paladin",L,"attacks"),[1,2,2,2]);
 assert.deepEqual(at("paladin",L,"channelDivinityUses"),[0,1,1,1]);
 assert.deepEqual(at("paladin",[1,2],"fightingStyles"),[0,1]);
});
test("ranger table at 1, 5, 11, 20",()=>{
 assert.deepEqual(at("ranger",L,"favoredEnemies"),[1,1,2,3]);
 assert.deepEqual(at("ranger",L,"favoredTerrains"),[1,1,3,3]);
 assert.deepEqual(at("ranger",[6,10,13,14],"favoredEnemies"),[2,2,2,3]);
 assert.deepEqual(at("ranger",[6,9,10],"favoredTerrains"),[2,2,3]);
 assert.deepEqual(at("ranger",L,"attacks"),[1,2,2,2]);
});
test("rogue table at 1, 5, 11, 20",()=>{
 assert.deepEqual(at("rogue",L,"sneakAttackDice"),[1,3,6,10]);
 assert.deepEqual(at("rogue",[2,3,4,19],"sneakAttackDice"),[1,2,2,10]);
 assert.deepEqual(at("rogue",L,"expertise"),[2,2,4,4]);
});
test("sorcerer table at 1, 5, 11, 20",()=>{
 assert.deepEqual(at("sorcerer",L,"sorceryPoints"),[0,5,11,20]);
 assert.deepEqual(at("sorcerer",L,"metamagicKnown"),[0,2,3,4]);
 assert.deepEqual(at("sorcerer",[2,3,10,17],"metamagicKnown"),[0,2,3,4]);
 assert.equal(classResources("sorcerer",1).slotCreationCost,null);
 assert.deepEqual(classResources("sorcerer",2).slotCreationCost,{1:2,2:3,3:5,4:6,5:7});
});
test("warlock table at 1, 5, 11, 20",()=>{
 assert.deepEqual(at("warlock",L,"invocationsKnown"),[0,3,5,8]);
 assert.deepEqual(at("warlock",L,"pactSlots"),[1,2,3,4]);
 assert.deepEqual(at("warlock",L,"pactSlotLevel"),[1,3,5,5]);
 assert.deepEqual(at("warlock",[2,4,5,7,9,12,15,18],"invocationsKnown"),[2,2,3,4,5,6,7,8]);
 assert.deepEqual(at("warlock",[10,11,13,15,17],"mysticArcanum"),[[],[6],[6,7],[6,7,8],[6,7,8,9]]);
 assert.deepEqual(at("warlock",[2,3],"pactBoon"),[false,true]);
});
test("wizard table at 1, 5, 11, 20",()=>{
 assert.deepEqual(at("wizard",L,"arcaneRecoveryLevels"),[1,3,6,10]);
 assert.deepEqual(at("wizard",L,"spellbookSpells"),[6,14,26,44]);
 assert.equal(classResources("wizard",4).arcaneRecoveryLevels,2);
 assert.equal(classResources("wizard",20).arcaneRecoveryMaxSlotLevel,5);
 assert.deepEqual(at("wizard",[17,18,20],"spellMastery"),[false,true,true]);
 assert.deepEqual(at("wizard",[19,20],"signatureSpells"),[0,2]);
});
test("subclass numbers and input checks",()=>{
 assert.equal(classResources("cleric",8,"life").divineStrikeDice,1);
 assert.equal(classResources("cleric",14,"life").divineStrikeDice,2);
 assert.equal(classResources("cleric",2,"life").preserveLifePool,10);
 assert.equal(classResources("druid",5,"land").naturalRecoveryLevels,3);
 assert.deepEqual([2,3,15].map(l=>classResources("fighter",l,"champion").criticalRange),[20,19,18]);
 assert.equal(classResources("fighter",10,"champion").fightingStyles,2);
 assert.equal(classResources("monk",6,"open-hand").wholenessOfBodyHeal,18);
 assert.deepEqual([6,7,18].map(l=>classResources("paladin",l,"devotion").auraOfDevotionRange),[0,10,30]);
 assert.equal(classResources("sorcerer",1,"draconic-bloodline").hpPerLevel,1);
 assert.equal(classResources("fighter",3,"unknown").criticalRange,undefined);
 assert.throws(()=>classResources("artificer",1),RangeError);
 assert.throws(()=>classResources("bard",0),RangeError);
 assert.throws(()=>classResources("bard",21),RangeError);
 for(const id of classIds)for(let l=1;l<=20;l++)assert.equal(classResources(id,l).level,l);
});
test("every option list count",()=>{
 const counts={"fighting-style":6,metamagic:8,"eldritch-invocation":32,"pact-boon":3,land:7,"hunters-prey":3,"defensive-tactics":3,multiattack:2,"superior-hunters-defense":3,"favored-enemy":14,"favored-terrain":7,"dragon-ancestor":10};
 assert.deepEqual([...optionKinds].sort(),Object.keys(counts).sort());
 for(const [kind,n] of Object.entries(counts)){
  const list=optionList(kind);
  assert.equal(list.length,n,kind);
  assert.equal(new Set(list.map(e=>e.id)).size,n,kind);
  for(const e of list){assert.match(e.id,/^[a-z0-9-]+$/);assert.ok(e.name);assert.ok(Number.isInteger(e.level));}
 }
 assert.throws(()=>optionList("feat"),RangeError);
});
test("fighting styles per class",()=>{
 const ids=c=>optionList("fighting-style",{classId:c}).map(e=>e.id);
 assert.deepEqual(ids("fighter"),["archery","defense","dueling","great-weapon-fighting","protection","two-weapon-fighting"]);
 assert.deepEqual(ids("paladin"),["defense","dueling","great-weapon-fighting","protection"]);
 assert.deepEqual(ids("ranger"),["archery","defense","dueling","two-weapon-fighting"]);
 assert.equal(optionList("fighting-style",{classId:"fighter"})[0].level,1);
 assert.equal(optionList("fighting-style",{classId:"paladin"})[0].level,2);
 assert.deepEqual(optionList("fighting-style",{classId:"paladin",level:1}),[]);
 assert.deepEqual(optionList("fighting-style",{classId:"fighter",level:10,taken:["defense"]}).length,5);
 assert.throws(()=>optionList("fighting-style",{classId:"wizard"}),RangeError);
});
test("metamagic costs",()=>{
 const m=Object.fromEntries(optionList("metamagic").map(e=>[e.id,e.cost]));
 assert.deepEqual(m,{"careful-spell":1,"distant-spell":1,"empowered-spell":1,"extended-spell":1,"heightened-spell":3,"quickened-spell":2,"subtle-spell":1,"twinned-spell":"spell-level"});
 assert.deepEqual(optionList("metamagic",{level:2}),[]);
 assert.equal(optionList("metamagic",{level:3}).length,8);
});
test("invocation prerequisites",()=>{
 const all=optionList("eldritch-invocation");
 const by=Object.fromEntries(all.map(e=>[e.id,e]));
 assert.deepEqual(by["chains-of-carceri"].prerequisites,{level:15,pactBoon:"chain",cantrip:null});
 assert.deepEqual(by["lifedrinker"].prerequisites,{level:12,pactBoon:"blade",cantrip:null});
 assert.deepEqual(by["thirsting-blade"].prerequisites,{level:5,pactBoon:"blade",cantrip:null});
 assert.deepEqual(by["agonizing-blast"].prerequisites,{level:null,pactBoon:null,cantrip:"eldritch-blast"});
 assert.equal(by["devils-sight"].level,2);
 const count=(level,key)=>all.filter(e=>e.prerequisites[key]===level).length;
 assert.deepEqual([5,7,9,12,15].map(l=>count(l,"level")),[4,3,4,1,4]);
 assert.equal(all.filter(e=>e.prerequisites.cantrip).length,3);
 assert.deepEqual(["chain","blade","tome"].map(b=>count(b,"pactBoon")),[2,2,1]);
 assert.deepEqual(optionList("eldritch-invocation",{level:1}),[]);
 // No level, boon or cantrip prerequisite: 11 open at warlock 2.
 assert.equal(optionList("eldritch-invocation",{level:2}).length,11);
 assert.equal(optionList("eldritch-invocation",{level:2,cantrips:["eldritch-blast"]}).length,14);
 const five=optionList("eldritch-invocation",{level:5,pactBoon:"blade",cantrips:["eldritch-blast"]}).map(e=>e.id);
 assert.ok(five.includes("thirsting-blade"));assert.ok(five.includes("mire-the-mind"));
 assert.ok(!five.includes("lifedrinker"));assert.ok(!five.includes("book-of-ancient-secrets"));assert.ok(!five.includes("ascendant-step"));
 assert.equal(five.length,14+4);
 assert.equal(optionList("eldritch-invocation",{level:20,pactBoon:"chain",cantrips:["eldritch-blast"]}).length,32-3);
 assert.equal(optionList("eldritch-invocation",{level:20,pactBoon:"tome",cantrips:["eldritch-blast"],taken:["witch-sight"]}).length,32-4-1);
 assert.throws(()=>optionList("eldritch-invocation",{level:21}),RangeError);
});
test("pact boons, hunter options, enemies, terrains, ancestors",()=>{
 assert.deepEqual(optionList("pact-boon").map(e=>e.id),["chain","blade","tome"]);
 assert.deepEqual(optionList("pact-boon",{level:2}),[]);
 assert.equal(optionList("pact-boon")[2].choices[0].count,3);
 assert.deepEqual(optionList("hunters-prey").map(e=>e.id),["colossus-slayer","giant-killer","horde-breaker"]);
 assert.deepEqual(optionList("defensive-tactics").map(e=>e.id),["escape-the-horde","multiattack-defense","steel-will"]);
 assert.deepEqual(optionList("multiattack").map(e=>e.id),["volley","whirlwind-attack"]);
 assert.deepEqual(optionList("superior-hunters-defense").map(e=>e.id),["evasion","stand-against-the-tide","uncanny-dodge"]);
 assert.deepEqual(["hunters-prey","defensive-tactics","multiattack","superior-hunters-defense"].map(k=>optionList(k)[0].level),[3,7,11,15]);
 assert.deepEqual(optionList("multiattack",{level:10}),[]);
 const enemies=optionList("favored-enemy");
 assert.deepEqual(enemies.at(-1).pick,{count:2,of:"humanoid-race"});
 assert.ok(enemies.some(e=>e.id==="monstrosities"));
 assert.deepEqual(optionList("favored-terrain").map(e=>e.id),["arctic","coast","desert","forest","grassland","mountain","swamp"]);
 assert.deepEqual(Object.fromEntries(optionList("dragon-ancestor").map(e=>[e.id,e.damage])),{black:"acid",blue:"lightning",brass:"fire",bronze:"lightning",copper:"acid",gold:"fire",green:"poison",red:"fire",silver:"cold",white:"cold"});
});
test("land circle spells",()=>{
 for(const land of optionList("land")){
  assert.deepEqual(Object.keys(land.spells),["3","5","7","9"]);
  for(const ids of Object.values(land.spells))assert.equal(ids.length,2);
 }
 assert.deepEqual(optionList("land").find(l=>l.id==="swamp").spells[3],["acid-arrow","darkness"]);
 assert.deepEqual(subclassSpells("druid","land",5,"forest").spells.map(s=>s.id),["barkskin","spider-climb","call-lightning","plant-growth"]);
 assert.equal(subclassSpells("druid","land",20,"arctic").spells.length,8);
 assert.throws(()=>subclassSpells("druid","land",5,"underdark"),RangeError);
 assert.throws(()=>subclassSpells("druid","land",5),RangeError);
});
test("domain, oath and patron spells",()=>{
 const life=subclassSpells("cleric","life");
 assert.equal(life.mode,"always-prepared");assert.equal(life.spells.length,10);
 assert.deepEqual(subclassSpells("cleric","life",1).spells,[{id:"bless",classLevel:1},{id:"cure-wounds",classLevel:1}]);
 assert.deepEqual(subclassSpells("cleric","life",4).spells.map(s=>s.id),["bless","cure-wounds","lesser-restoration","spiritual-weapon"]);
 const oath=subclassSpells("paladin","devotion");
 assert.deepEqual([...new Set(oath.spells.map(s=>s.classLevel))],[3,5,9,13,17]);assert.equal(oath.spells.length,10);
 assert.deepEqual(subclassSpells("paladin","devotion",2).spells,[]);
 const fiend=subclassSpells("warlock","fiend");
 assert.equal(fiend.mode,"expanded-list");assert.equal(fiend.spells.length,10);
 assert.deepEqual(fiend.spells.find(s=>s.id==="fireball"),{id:"fireball",classLevel:5,spellLevel:3});
 assert.deepEqual(fiend.spells.map(s=>s.spellLevel),[1,1,2,2,3,3,4,4,5,5]);
 assert.equal(subclassSpells("fighter","champion"),null);
 assert.equal(subclassSpells("cleric","unknown"),null);
});
test("every referenced spell id exists in the catalog",()=>{
 const ids=[];
 for(const [classId,subclassId] of Object.entries(srdSubclasses)){
  if(classId==="druid")continue;
  const g=subclassSpells(classId,subclassId);if(g)ids.push(...g.spells.map(s=>s.id));
 }
 for(const land of optionList("land"))ids.push(...Object.values(land.spells).flat());
 for(const e of optionList("eldritch-invocation")){if(e.spell)ids.push(e.spell);if(e.prerequisites.cantrip)ids.push(e.prerequisites.cantrip);}
 for(const e of optionList("pact-boon"))ids.push(...(e.spells||[]));
 assert.equal(ids.length,30+56+19+3+1);
 for(const id of ids)assert.ok(spellIds.has(id),id);
 const level=Object.fromEntries(catalog("spells").map(s=>[s.id,s.level]));
 for(const s of subclassSpells("warlock","fiend").spells)assert.equal(level[s.id],s.spellLevel,s.id);
 for(const land of optionList("land"))for(const [n,spells] of Object.entries(land.spells))for(const id of spells)assert.equal(level[id],(Number(n)+1)/2,id);
});
test("choices due by level",()=>{
 const kinds=(c,l,s)=>optionsDueAt(c,l,s).map(x=>x.kind+":"+x.count);
 assert.deepEqual(kinds("fighter",1),["fighting-style:1"]);
 assert.deepEqual(kinds("fighter",10),[]);
 assert.deepEqual(kinds("fighter",10,"champion"),["fighting-style:1"]);
 assert.deepEqual(kinds("paladin",2),["fighting-style:1"]);
 assert.deepEqual(kinds("ranger",1),["favored-enemy:1","language:1","favored-terrain:1"]);
 assert.deepEqual(kinds("ranger",6),["favored-enemy:1","language:1","favored-terrain:1"]);
 assert.deepEqual(kinds("ranger",10),["favored-terrain:1"]);
 assert.deepEqual(kinds("ranger",14),["favored-enemy:1","language:1"]);
 assert.deepEqual([3,7,11,15].map(l=>kinds("ranger",l,"hunter")[0]),["hunters-prey:1","defensive-tactics:1","multiattack:1","superior-hunters-defense:1"]);
 assert.deepEqual(optionsDueAt("rogue",1)[0].from,["skill-proficiency","thieves-tools"]);
 assert.deepEqual(kinds("rogue",6),["expertise:2"]);
 assert.deepEqual(kinds("bard",3,"lore"),["expertise:2","skill:3"]);
 assert.deepEqual(kinds("bard",10),["expertise:2","spell:2"]);
 assert.deepEqual(kinds("bard",6,"lore"),["spell:2"]);
 assert.deepEqual(kinds("sorcerer",1,"draconic-bloodline"),["dragon-ancestor:1"]);
 assert.deepEqual(kinds("sorcerer",3),["metamagic:2"]);
 assert.deepEqual(kinds("warlock",3),["pact-boon:1"]);
 assert.deepEqual(optionsDueAt("warlock",15).map(x=>x.spellLevel||x.kind),["eldritch-invocation",8]);
 assert.deepEqual(kinds("druid",2,"land"),["cantrip:1"]);
 assert.deepEqual(kinds("druid",3,"land"),["land:1"]);
 assert.deepEqual(optionsDueAt("wizard",18).map(x=>x.spellLevel),[1,2]);
 assert.deepEqual(optionsDueAt("wizard",20),[{kind:"spell",count:2,feature:"Signature Spells",from:"spellbook",spellLevel:3}]);
 for(const id of ["barbarian","cleric","monk"])for(let l=1;l<=20;l++)assert.deepEqual(optionsDueAt(id,l,srdSubclasses[id]),[]);
 assert.throws(()=>optionsDueAt("bard",0),RangeError);
});
test("choices due add up to the resource tables",()=>{
 const total=(c,kind,upTo,s)=>{let n=0;for(let l=1;l<=upTo;l++)for(const x of optionsDueAt(c,l,s))if(x.kind===kind)n+=x.count;return n;};
 for(let l=1;l<=20;l++){
  assert.equal(total("warlock","eldritch-invocation",l),classResources("warlock",l).invocationsKnown,"invocations "+l);
  assert.equal(total("sorcerer","metamagic",l),classResources("sorcerer",l).metamagicKnown,"metamagic "+l);
  assert.equal(total("ranger","favored-enemy",l),classResources("ranger",l).favoredEnemies);
  assert.equal(total("ranger","favored-terrain",l),classResources("ranger",l).favoredTerrains);
  assert.equal(total("rogue","expertise",l),classResources("rogue",l).expertise);
  assert.equal(total("bard","expertise",l),classResources("bard",l).expertise);
  assert.equal(total("bard","spell",l),classResources("bard",l).magicalSecrets);
  assert.equal(total("fighter","fighting-style",l,"champion"),classResources("fighter",l,"champion").fightingStyles);
  assert.equal(total("paladin","fighting-style",l),classResources("paladin",l).fightingStyles);
  assert.equal(total("warlock","spell",l),classResources("warlock",l).mysticArcanum.length);
 }
 for(const id of classIds)for(let l=1;l<=20;l++)for(const x of optionsDueAt(id,l,srdSubclasses[id]))
  if(!["expertise","skill","language","cantrip","spell"].includes(x.kind))assert.ok(optionKinds.includes(x.kind),x.kind);
});
test("starting equipment structure",()=>{
 const b=startingEquipment("barbarian");
 assert.deepEqual(b.choices[0].options,[{key:"a",items:[{id:"greataxe",qty:1}],ifProficient:false},{key:"b",items:[{category:"martial-melee-weapon",qty:1}],ifProficient:false}]);
 assert.deepEqual(b.choices[1].options[0].items,[{id:"handaxe",qty:2}]);
 assert.deepEqual(b.fixed,[{id:"explorers-pack",qty:1},{id:"javelin",qty:4}]);
 assert.equal(b.startingGold,null);
 const counts=Object.fromEntries(classIds.map(id=>{const e=startingEquipment(id);return [id,[e.choices.length,e.fixed.length]];}));
 assert.deepEqual(counts,{barbarian:[2,2],bard:[3,2],cleric:[4,2],druid:[2,3],fighter:[4,0],monk:[2,1],paladin:[3,2],ranger:[3,3],rogue:[3,3],sorcerer:[3,1],warlock:[3,3],wizard:[3,1]});
 const c=startingEquipment("cleric");
 assert.deepEqual(c.choices[0].options.map(o=>o.ifProficient),[false,true]);
 assert.deepEqual(c.choices[1].options.map(o=>[o.key,o.items[0].id,o.ifProficient]),[["a","scale-mail",false],["b","leather",false],["c","chain-mail",true]]);
 assert.deepEqual(startingEquipment("fighter").choices[0].options[1].items,[{id:"leather",qty:1},{id:"longbow",qty:1},{id:"ammunition-arrows-20",qty:1}]);
 assert.deepEqual(startingEquipment("fighter").choices[1].options.map(o=>o.items),[[{category:"martial-weapon",qty:1},{id:"shield",qty:1}],[{category:"martial-weapon",qty:2}]]);
 assert.deepEqual(startingEquipment("monk").fixed,[{id:"dart",qty:10}]);
 assert.deepEqual(startingEquipment("rogue").choices[2].options.map(o=>o.items[0].id),["burglars-pack","dungeoneers-pack","explorers-pack"]);
 assert.deepEqual(startingEquipment("wizard").fixed,[{id:"spellbook",qty:1}]);
 assert.throws(()=>startingEquipment("artificer"),RangeError);
});
test("starting equipment ids and categories resolve against the catalogs",()=>{
 const files=["weapons","armor","gear","tools"];
 const ids=new Set(files.flatMap(f=>catalog(f).map(x=>x.id)));
 assert.equal(packIds.length,7);
 const usedPacks=new Set(),usedCategories=new Set();
 for(const id of classIds){
  const e=startingEquipment(id);
  for(const item of [...e.fixed,...e.choices.flatMap(c=>c.options.flatMap(o=>o.items))]){
   assert.ok(Number.isInteger(item.qty)&&item.qty>=1);
   if(item.category){assert.ok(Object.hasOwn(equipmentCategories,item.category),item.category);usedCategories.add(item.category);}
   else if(packIds.includes(item.id))usedPacks.add(item.id);
   else assert.ok(ids.has(item.id),id+": "+item.id);
  }
  assert.equal(e.choices.filter(c=>c.options.some(o=>o.items.some(i=>packIds.includes(i.id)))).length+e.fixed.filter(i=>packIds.includes(i.id)).length,1,id+" gets one pack");
 }
 assert.deepEqual([...usedPacks].sort(),[...packIds].sort());
 assert.deepEqual([...usedCategories].sort(),Object.keys(equipmentCategories).sort());
 const size={};
 for(const [token,{catalog:file,match}] of Object.entries(equipmentCategories))
  size[token]=catalog(file).filter(x=>Object.entries(match).every(([k,v])=>x[k]===v)).length;
 assert.deepEqual(size,{"simple-weapon":14,"simple-melee-weapon":10,"martial-weapon":23,"martial-melee-weapon":18,"musical-instrument":10,"arcane-focus":5,"druidic-focus":4,"holy-symbol":3});
});
test("returned data is a copy",()=>{
 optionList("land")[0].spells[3].push("x");startingEquipment("bard").fixed.length=0;optionsDueAt("ranger",1)[0].count=9;
 assert.equal(optionList("land")[0].spells[3].length,2);assert.equal(startingEquipment("bard").fixed.length,2);assert.equal(optionsDueAt("ranger",1)[0].count,1);
});
