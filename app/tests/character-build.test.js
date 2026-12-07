"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const {normalizeBuild, summarizeBuild, inspectSheet} = require("../engine/character-build");
const build = () => ({
 version: 1, ruleset: "5e-2014", race: {id:"elf",subraceId:"high-elf"},
 backgroundId:"sage", baseAbilities:{str:13,dex:14,con:12,int:15,wis:10,cha:8},
 advancement:[{classId:"fighter"},{classId:"wizard"},{classId:"fighter"},{classId:"wizard"},{classId:"fighter"}],
 subclasses:{fighter:"champion",wizard:"evocation"}
});
test("class history derives total level, starting class and proficiency",()=>{
 const s=summarizeBuild(build());
 assert.equal(s.totalLevel,5);assert.equal(s.startingClass,"fighter");
 assert.equal(s.proficiencyBonus,3);
 assert.deepEqual(s.classes,[{id:"fighter",level:3,subclassId:"champion"},{id:"wizard",level:2,subclassId:"evocation"}]);
});
test("normalization is idempotent and does not mutate input",()=>{
 const b=build(), copy=structuredClone(b), n=normalizeBuild(b);
 assert.deepEqual(normalizeBuild(n),n);assert.deepEqual(b,copy);
 assert.equal(n.advancement[2].classLevel,2);
});
test("legacy sheet remains manual",()=>{
 const s={cls:"Fighter / Wizard",race:"Elf",level:8,hp:23};
 assert.deepEqual(inspectSheet(s),{mode:"manual",build:null});
 assert.equal(s.hp,23);
});
test("unsupported versions and rulesets rejected",()=>{
 for(const b of [{...build(),version:2},{...build(),ruleset:"5e-2024"}])assert.throws(()=>normalizeBuild(b));
});
test("empty, over-level and unknown class histories rejected",()=>{
 for(const advancement of [[],Array.from({length:21},()=>({classId:"fighter"})),[{classId:"other"}]])assert.throws(()=>normalizeBuild({...build(),advancement}));
});
test("invalid abilities and unmatched subclass rejected",()=>{
 assert.throws(()=>normalizeBuild({...build(),baseAbilities:{...build().baseAbilities,str:21}}));
 assert.throws(()=>normalizeBuild({...build(),subclasses:{rogue:"thief"}}));
});
test("untrusted derived levels are ignored",()=>{
 const b=build();b.advancement[0].characterLevel=20;b.advancement[0].classLevel=20;
 assert.equal(normalizeBuild(b).advancement[0].characterLevel,1);
 assert.equal(normalizeBuild(b).advancement[0].classLevel,1);
});
test("build survives JSON round trip",()=>{
 const n=normalizeBuild(build());assert.deepEqual(inspectSheet(JSON.parse(JSON.stringify({build:n}))).build,n);
});
