"use strict";
const test=require("node:test");
const assert=require("node:assert/strict");
const {listRaces,resolveRace,applyRaceAbilities}=require("../engine/races-2014");
test("nine core races and four SRD subraces",()=>{
 const r=listRaces();assert.equal(r.length,9);assert.equal(r.reduce((n,x)=>n+x.subraces.length,0),4);
});
test("hill dwarf combines bonuses and toughness",()=>{
 const r=resolveRace({id:"dwarf",subraceId:"hill-dwarf"},{tool:["smiths-tools"]});
 assert.deepEqual(r.bonuses,{con:2,wis:1});assert.equal(r.hpPerLevel,1);assert.equal(r.speed,25);assert.equal(r.darkvision,60);
});
test("high elf combines proficiencies and validated cantrip choice",()=>{
 const r=resolveRace({id:"elf",subraceId:"high-elf"},{language:["Draconic"],wizardCantrip:["fire-bolt"],allowedWizardCantrips:["fire-bolt"]});
 assert.deepEqual(r.bonuses,{dex:2,int:1});assert.equal(r.spellAbility,"int");assert.ok(r.skills.includes("Perception"));assert.ok(r.weapons.includes("longbow"));
});
test("half elf requires distinct non-charisma ability choices",()=>{
 const opts={ability:["str","dex"],skill:["Arcana","Stealth"],language:["Orc"]};
 assert.deepEqual(resolveRace({id:"half-elf"},opts).bonuses,{cha:2,str:1,dex:1});
 for(const ability of [["cha","str"],["str","str"],["str"]])assert.throws(()=>resolveRace({id:"half-elf"},{...opts,ability}));
});
test("dragonborn ancestry determines resistance and breath geometry",()=>{
 const r=resolveRace({id:"dragonborn"},{ancestry:["blue"]});
 assert.deepEqual(r.resistances,["lightning"]);assert.deepEqual(r.breathWeapon,{damage:"lightning",shape:"line",save:"dex",range:30,width:5});
});
test("human increases all six scores without mutating base",()=>{
 const base={str:15,dex:14,con:13,int:12,wis:10,cha:8};
 const r=resolveRace({id:"human"},{language:["Elvish"]});
 assert.deepEqual(applyRaceAbilities(base,r),{str:16,dex:15,con:14,int:13,wis:11,cha:9});assert.equal(base.str,15);
});
test("invalid race, subrace and redundant choices rejected",()=>{
 for(const s of [{id:"constructor"},{id:"dwarf"},{id:"elf",subraceId:"hill-dwarf"},{id:"human",subraceId:"high-elf"}])assert.throws(()=>resolveRace(s));
 assert.throws(()=>resolveRace({id:"human"},{language:["Common"]}));
 assert.throws(()=>resolveRace({id:"elf",subraceId:"high-elf"},{language:["Orc"],wizardCantrip:["fireball"]}));
});
test("remaining SRD races resolve independently",()=>{
 assert.equal(resolveRace({id:"gnome",subraceId:"rock-gnome"}).bonuses.con,1);
 assert.equal(resolveRace({id:"halfling",subraceId:"lightfoot-halfling"}).size,"small");
 assert.deepEqual(resolveRace({id:"half-orc"}).bonuses,{str:2,con:1});
 assert.equal(resolveRace({id:"tiefling"}).innateSpells[2].level,5);
});
test("catalog cannot be changed through returned records",()=>{
 const r=resolveRace({id:"half-orc"});r.bonuses.str=99;r.traits.push("fake");
 assert.equal(resolveRace({id:"half-orc"}).bonuses.str,2);
 assert.ok(!resolveRace({id:"half-orc"}).traits.includes("fake"));
});
