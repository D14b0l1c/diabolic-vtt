"use strict";
const test=require("node:test");
const assert=require("node:assert/strict");
const {getClass,listClasses,classProgress}=require("../engine/classes-2014");
test("all twelve classes and correct hit dice",()=>{
 assert.deepEqual(listClasses().map(c=>c.hitDie),[12,8,8,8,10,8,10,10,8,6,8,6]);
});
test("starting proficiency metadata",()=>{
 const f=getClass("fighter");
 assert.deepEqual(f.saves,["str","con"]);assert.ok(f.armor.includes("heavy"));assert.equal(f.skillCount,2);
 assert.equal(getClass("rogue").skillCount,4);
 assert.equal(getClass("bard").skills.length,18);
 assert.equal(getClass("monk").toolChoice.count,1);
});
test("class-specific ASI and subclass timing",()=>{
 const f=classProgress("fighter",20);
 assert.deepEqual(f.progression.filter(x=>x.asi).map(x=>x.level),[4,6,8,12,14,16,19]);
 assert.equal(f.progression.find(x=>x.subclassChoice).level,3);
 assert.equal(classProgress("cleric",1).progression[0].subclassChoice,true);
 assert.equal(classProgress("wizard",2).progression[1].subclassChoice,true);
});
test("full spellcasting slots",()=>{
 assert.deepEqual(classProgress("wizard",5).spellSlots,[4,3,2]);
 assert.deepEqual(classProgress("cleric",20).spellSlots,[4,3,3,3,3,2,2,1,1]);
});
test("single class half-caster progression rounds differently from multiclass",()=>{
 assert.deepEqual(classProgress("paladin",1).spellSlots,[]);
 assert.deepEqual(classProgress("ranger",5).spellSlots,[4,2]);
 assert.deepEqual(classProgress("paladin",20).spellSlots,[4,3,3,3,2]);
});
test("pact slots remain independent",()=>{
 assert.deepEqual(classProgress("warlock",1).pactSlots,{count:1,slotLevel:1,recovery:"short-or-long-rest"});
 assert.equal(classProgress("warlock",11).pactSlots.count,3);
 assert.equal(classProgress("warlock",17).pactSlots.count,4);
 assert.equal(classProgress("warlock",20).pactSlots.slotLevel,5);
 assert.deepEqual(classProgress("warlock",20).spellSlots,[]);
});
test("feature gates and valid ranges",()=>{
 assert.ok(classProgress("fighter",5).progression[4].features.includes("Extra Attack"));
 assert.ok(!classProgress("fighter",4).progression.flatMap(x=>x.features).includes("Extra Attack"));
 for(const n of [0,21,1.5,"5"])assert.throws(()=>classProgress("fighter",n));
 assert.throws(()=>getClass("constructor"));
});
test("returned class data is isolated",()=>{
 const c=getClass("fighter");c.asiLevels.push(1);c.saves[0]="cha";
 assert.equal(getClass("fighter").saves[0],"str");assert.ok(!getClass("fighter").asiLevels.includes(1));
});
