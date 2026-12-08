"use strict";
const test=require("node:test");
const assert=require("node:assert/strict");
const {slotsFor,pactSlots,knownLimits,spellListFor,cantripTier,spellcastingAbility,spellSaveDc,spellAttackBonus,proficiencyBonus,ritualCasting,spellcastingFocus}=require("../engine/spellcasting-2014");
const {listClasses}=require("../engine/classes-2014");
const spells=require("../catalogs/srd-5.1/spells.json");
const classIds=listClasses().map(c=>c.id);
const L=[1,5,11,20];
const col=(id,key,levels=L)=>levels.map(l=>knownLimits(id,l)[key]);
test("cantrips known at 1, 5, 11, 20",()=>{
 assert.deepEqual(col("bard","cantrips"),[2,3,4,4]);
 assert.deepEqual(col("cleric","cantrips"),[3,4,5,5]);
 assert.deepEqual(col("druid","cantrips"),[2,3,4,4]);
 assert.deepEqual(col("sorcerer","cantrips"),[4,5,6,6]);
 assert.deepEqual(col("warlock","cantrips"),[2,3,4,4]);
 assert.deepEqual(col("wizard","cantrips"),[3,4,5,5]);
 assert.deepEqual(col("wizard","cantrips",[3,4,9,10]),[3,4,4,5]);
 for(const id of ["barbarian","fighter","monk","rogue","paladin","ranger"])assert.deepEqual(col(id,"cantrips"),[0,0,0,0]);
});
test("spells known at 1, 5, 11, 20",()=>{
 assert.deepEqual(col("bard","spellsKnown"),[4,8,15,22]);
 assert.deepEqual(col("ranger","spellsKnown"),[0,4,7,11]);
 assert.deepEqual(col("sorcerer","spellsKnown"),[2,6,12,15]);
 assert.deepEqual(col("warlock","spellsKnown"),[2,6,11,15]);
 assert.deepEqual(col("bard","spellsKnown",[10,13,14,18]),[14,16,18,22]);
 assert.deepEqual(col("ranger","spellsKnown",[2,3,19]),[2,3,11]);
 assert.deepEqual(col("sorcerer","spellsKnown",[12,13,17]),[12,13,15]);
 assert.deepEqual(col("warlock","spellsKnown",[9,10,19]),[10,10,15]);
 for(const id of ["cleric","druid","paladin","wizard","fighter"])assert.equal(knownLimits(id,5).spellsKnown,null);
});
test("prepared formulas and the wizard spellbook",()=>{
 assert.equal(knownLimits("cleric",3,3).prepared,6);
 assert.equal(knownLimits("druid",3,3).prepared,6);
 assert.equal(knownLimits("wizard",3,3).prepared,6);
 assert.equal(knownLimits("paladin",5,2).prepared,4);
 assert.equal(knownLimits("paladin",1,3).prepared,null);
 assert.equal(knownLimits("paladin",2,-1).prepared,1);
 assert.equal(knownLimits("cleric",1,-2).prepared,1);
 assert.deepEqual(L.map(l=>knownLimits("cleric",l,5).prepared),[6,10,16,25]);
 assert.deepEqual(L.map(l=>knownLimits("druid",l,0).prepared),[1,5,11,20]);
 assert.deepEqual(L.map(l=>knownLimits("paladin",l,4).prepared),[null,6,9,14]);
 assert.deepEqual(col("wizard","spellbook"),[6,14,26,44]);
 assert.equal(knownLimits("wizard",3).spellbook,10);
 assert.equal(knownLimits("bard",5,3).prepared,null);
});
test("modes, abilities and highest spell level",()=>{
 assert.deepEqual(Object.fromEntries(classIds.map(id=>[id,knownLimits(id,1).mode])),{barbarian:"none",bard:"known",cleric:"prepared",druid:"prepared",fighter:"none",monk:"none",paladin:"prepared",ranger:"known",rogue:"none",sorcerer:"known",warlock:"known",wizard:"spellbook"});
 assert.deepEqual(Object.fromEntries(classIds.map(id=>[id,spellcastingAbility(id)])),{barbarian:null,bard:"cha",cleric:"wis",druid:"wis",fighter:null,monk:null,paladin:"cha",ranger:"wis",rogue:null,sorcerer:"cha",warlock:"cha",wizard:"int"});
 for(const id of ["bard","cleric","druid","sorcerer","wizard"])assert.deepEqual(col(id,"maxSpellLevel"),[1,3,6,9]);
 for(const id of ["paladin","ranger"])assert.deepEqual(col(id,"maxSpellLevel"),[0,2,3,5]);
 assert.deepEqual(col("warlock","maxSpellLevel"),[1,3,5,5]);
 assert.deepEqual(col("warlock","arcanum"),[[],[],[6],[6,7,8,9]]);
 assert.deepEqual(classIds.filter(id=>knownLimits(id,1).swapOnLevelUp),["bard","ranger","sorcerer","warlock"]);
 assert.throws(()=>knownLimits("wizard",0),RangeError);
 assert.throws(()=>knownLimits("wizard",1,1.5),RangeError);
 assert.throws(()=>knownLimits("artificer",1),RangeError);
});
test("single class slot tables at 1, 5, 11, 20",()=>{
 const full=[[2],[4,3,2],[4,3,3,3,2,1],[4,3,3,3,3,2,2,1,1]];
 for(const id of ["bard","cleric","druid","sorcerer","wizard"])assert.deepEqual(L.map(l=>slotsFor({[id]:l}).slots),full,id);
 const half=[[],[4,2],[4,3,3],[4,3,3,3,2]];
 for(const id of ["paladin","ranger"])assert.deepEqual(L.map(l=>slotsFor({[id]:l}).slots),half,id);
 for(const id of ["barbarian","fighter","monk","rogue"])for(const l of L)assert.deepEqual(slotsFor({[id]:l}),{casterLevel:0,table:"none",tableClassId:null,slots:[],pact:null,maxSlotLevel:0});
 assert.deepEqual(slotsFor({paladin:2}).slots,[2]);
 assert.deepEqual(slotsFor({wizard:17}).slots,[4,3,3,3,2,1,1,1,1]);
 assert.deepEqual(slotsFor({wizard:18}).slots,[4,3,3,3,3,1,1,1,1]);
});
test("pact magic slots at 1, 5, 11, 20",()=>{
 assert.deepEqual(L.map(l=>[pactSlots(l).count,pactSlots(l).slotLevel]),[[1,1],[2,3],[3,5],[4,5]]);
 assert.deepEqual([2,3,7,9,10,16,17].map(l=>[pactSlots(l).count,pactSlots(l).slotLevel]),[[2,1],[2,2],[2,4],[2,5],[2,5],[3,5],[4,5]]);
 assert.equal(pactSlots(3).recovery,"short-or-long-rest");
 assert.equal(pactSlots(0),null);
 assert.throws(()=>pactSlots(21),RangeError);
 const w=slotsFor({warlock:5});
 assert.deepEqual(w.slots,[]);assert.equal(w.table,"none");assert.equal(w.casterLevel,0);assert.equal(w.maxSlotLevel,3);
});
test("multiclass spellcaster level and combined slots",()=>{
 const a=slotsFor([{classId:"cleric",level:2},{classId:"druid",level:2}]);
 assert.equal(a.casterLevel,4);assert.equal(a.table,"multiclass");assert.deepEqual(a.slots,[4,3]);
 const b=slotsFor({paladin:4,sorcerer:3});
 assert.equal(b.casterLevel,5);assert.deepEqual(b.slots,[4,3,2]);
 // The SRD's own example.
 const c=slotsFor({ranger:4,wizard:3});
 assert.equal(c.casterLevel,5);assert.deepEqual(c.slots,[4,3,2]);
 assert.equal(slotsFor({paladin:5,wizard:1}).casterLevel,3);
 assert.deepEqual(slotsFor({bard:10,cleric:10}).slots,[4,3,3,3,3,2,2,1,1]);
 assert.deepEqual(slotsFor({paladin:2,ranger:2}).slots,[3]);
 assert.equal(slotsFor({paladin:3,ranger:3,wizard:1}).casterLevel,4);
});
test("one spellcasting class among several uses its own table",()=>{
 const f=slotsFor({fighter:2,wizard:2});
 assert.deepEqual(f,{casterLevel:2,table:"class",tableClassId:"wizard",slots:[3],pact:null,maxSlotLevel:1});
 assert.deepEqual(slotsFor({rogue:3,paladin:5}).slots,[4,2]);
 // A paladin or ranger below level 2 has no Spellcasting feature yet.
 const p=slotsFor({paladin:3,ranger:1});
 assert.equal(p.table,"class");assert.equal(p.tableClassId,"paladin");assert.deepEqual(p.slots,[3]);
 assert.deepEqual(slotsFor({paladin:1,wizard:3}).slots,[4,2]);
 assert.deepEqual(slotsFor({paladin:1,ranger:1}).slots,[]);
});
test("pact magic stays separate from spell slots",()=>{
 const x=slotsFor({warlock:3,wizard:5});
 assert.equal(x.casterLevel,5);assert.equal(x.table,"class");assert.deepEqual(x.slots,[4,3,2]);
 assert.deepEqual(x.pact,{count:2,slotLevel:2,recovery:"short-or-long-rest"});assert.equal(x.maxSlotLevel,3);
 const y=slotsFor({warlock:5,cleric:1,druid:1});
 assert.equal(y.casterLevel,2);assert.deepEqual(y.slots,[3]);assert.equal(y.pact.slotLevel,3);assert.equal(y.maxSlotLevel,3);
 const z=slotsFor({warlock:2,fighter:3});
 assert.deepEqual(z.slots,[]);assert.equal(z.pact.count,2);
});
test("class level input checks",()=>{
 assert.throws(()=>slotsFor([]),TypeError);
 assert.throws(()=>slotsFor(null),TypeError);
 assert.throws(()=>slotsFor({wizard:0}),RangeError);
 assert.throws(()=>slotsFor({wizard:11,cleric:10}),RangeError);
 assert.throws(()=>slotsFor({artificer:1}),RangeError);
 assert.throws(()=>slotsFor([{classId:"wizard",level:1},{classId:"wizard",level:1}]),RangeError);
});
test("save DC, attack bonus and proficiency",()=>{
 assert.deepEqual([1,4,5,8,9,12,13,16,17,20].map(proficiencyBonus),[2,2,3,3,4,4,5,5,6,6]);
 assert.equal(spellSaveDc(2,3),13);assert.equal(spellAttackBonus(2,3),5);
 assert.equal(spellSaveDc(6,5),19);assert.equal(spellAttackBonus(6,5),11);
 assert.equal(spellSaveDc(3,-1),10);
 assert.throws(()=>spellSaveDc(1,3),RangeError);
 assert.throws(()=>spellAttackBonus(2,"3"),RangeError);
});
test("cantrip tiers step at 5, 11 and 17",()=>{
 assert.deepEqual([1,4,5,10,11,16,17,20].map(cantripTier),[1,1,2,2,3,3,4,4]);
 assert.throws(()=>cantripTier(0),RangeError);
 // Every scaling cantrip in the catalog names those three levels.
 const scaling=spells.filter(s=>s.level===0&&/5th level/.test(JSON.stringify(s)));
 assert.ok(scaling.length>=10);
 for(const s of scaling){const t=JSON.stringify(s);assert.match(t,/11th level/,s.id);assert.match(t,/17th level/,s.id);}
});
test("ritual casting and focus per class",()=>{
 assert.deepEqual(Object.fromEntries(classIds.map(id=>[id,ritualCasting(id).requires])),{barbarian:null,bard:"known",cleric:"prepared",druid:"prepared",fighter:null,monk:null,paladin:null,ranger:null,rogue:null,sorcerer:null,warlock:null,wizard:"spellbook"});
 assert.equal(ritualCasting("wizard").ritual,true);assert.equal(ritualCasting("sorcerer").ritual,false);
 assert.deepEqual(Object.fromEntries(classIds.map(id=>[id,spellcastingFocus(id)])),{barbarian:null,bard:"musical-instrument",cleric:"holy-symbol",druid:"druidic-focus",fighter:null,monk:null,paladin:"holy-symbol",ranger:null,rogue:null,sorcerer:"arcane-focus",warlock:"arcane-focus",wizard:"arcane-focus"});
});
test("class spell lists come from the catalog",()=>{
 const count=id=>spellListFor(id,9,spells).length;
 assert.deepEqual(Object.fromEntries(classIds.map(id=>[id,count(id)])),{barbarian:0,bard:112,cleric:105,druid:105,fighter:0,monk:0,paladin:31,ranger:37,rogue:0,sorcerer:120,warlock:64,wizard:204});
 const cantrips=spellListFor("wizard",0,spells);
 assert.ok(cantrips.length>0);assert.ok(cantrips.every(s=>s.level===0&&s.classes.includes("wizard")));
 assert.ok(cantrips.some(s=>s.id==="fire-bolt"));
 const two=spellListFor("cleric",2,spells);
 assert.ok(two.every(s=>s.level<=2));assert.ok(two.some(s=>s.id==="spiritual-weapon"));assert.ok(!two.some(s=>s.id==="revivify"));
 assert.deepEqual(two.map(s=>s.level),[...two.map(s=>s.level)].sort((a,b)=>a-b));
 assert.equal(spellListFor("paladin",0,spells).length,0);
 // Each class's highest spell level at 20 reaches the top of its list.
 for(const id of ["bard","cleric","druid","sorcerer","warlock","wizard"])assert.equal(Math.max(...spellListFor(id,9,spells).map(s=>s.level)),9,id);
 for(const id of ["paladin","ranger"])assert.equal(Math.max(...spellListFor(id,9,spells).map(s=>s.level)),knownLimits(id,20).maxSpellLevel,id);
 assert.throws(()=>spellListFor("wizard",10,spells),RangeError);
 assert.throws(()=>spellListFor("wizard",1,null),TypeError);
});
test("expanded lists add to a class list",()=>{
 const {subclassSpells}=require("../engine/class-options-2014");
 const extra=subclassSpells("warlock","fiend",5).spells.map(s=>s.id);
 assert.deepEqual(extra,["burning-hands","command","blindness-deafness","scorching-ray","fireball","stinking-cloud"]);
 const base=spellListFor("warlock",3,spells),wide=spellListFor("warlock",3,spells,extra);
 assert.ok(!base.some(s=>s.id==="fireball"));assert.ok(wide.some(s=>s.id==="fireball"));
 assert.equal(wide.length,base.length+extra.filter(id=>!base.some(s=>s.id===id)).length);
});
