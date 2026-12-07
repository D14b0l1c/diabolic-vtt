"use strict";
const test=require("node:test");
const assert=require("node:assert/strict");
const {qualifies,multiclassGrant,validateHistory,baseMaxHp,baseAttackCount}=require("../engine/multiclass-2014");
const scores={str:13,dex:10,con:14,int:13,wis:13,cha:13};
const f={classId:"fighter"},w={classId:"wizard",abilitiesBefore:scores};
test("fighter OR and monk AND prerequisites",()=>{
 assert.equal(qualifies("fighter",scores),true);
 assert.equal(qualifies("fighter",{...scores,str:12,dex:13}),true);
 assert.equal(qualifies("monk",scores),false);
 assert.equal(qualifies("monk",{...scores,dex:13}),true);
});
test("starting class has no multiclass prerequisite",()=>{
 assert.equal(validateHistory([f]).valid,true);
});
test("multiclass optional and snapshot required",()=>{
 assert.equal(validateHistory([f,w]).valid,false);
 assert.equal(validateHistory([f,w],{enabled:true}).valid,true);
 assert.equal(validateHistory([f,{classId:"wizard"}],{enabled:true}).issues[0].code,"missing-ability-snapshot");
});
test("both prior and incoming requirements checked",()=>{
 const x=validateHistory([f,{classId:"wizard",abilitiesBefore:{...scores,str:12,int:12}}],{enabled:true});
 assert.deepEqual(x.issues.map(i=>i.classId),["fighter","wizard"]);
});
test("class levels, mixed dice and proficiency derive from order",()=>{
 const x=validateHistory([f,f,w,w,f],{enabled:true});
 assert.equal(x.totalLevel,5);assert.equal(x.proficiencyBonus,3);
 assert.deepEqual(x.classes,[{classId:"fighter",level:3},{classId:"wizard",level:2}]);
 assert.deepEqual(x.hitDice,{6:2,10:3});assert.equal(x.newClassGrants.length,1);
});
test("later fighter does not gain heavy armor or saves",()=>{
 const g=multiclassGrant("fighter");assert.ok(!g.armor.includes("heavy"));assert.equal(g.saves,undefined);
 assert.equal(multiclassGrant("rogue").skillChoices,1);
 assert.deepEqual(multiclassGrant("wizard"),{});
});
test("first level maximum die and later average gains",()=>{
 assert.equal(baseMaxHp([f,w],14),18);
 assert.equal(baseMaxHp([w,f],14),16);
 assert.equal(baseMaxHp([f,{...w,hpRoll:6}],14),20);
 assert.throws(()=>baseMaxHp([f,{...w,hpRoll:7}],14));
});
test("Extra Attack does not stack",()=>{
 assert.equal(baseAttackCount([{classId:"fighter",level:5},{classId:"monk",level:5}]),2);
 assert.equal(baseAttackCount([{classId:"fighter",level:11},{classId:"ranger",level:5}]),3);
});
test("invalid history and die limits",()=>{
 assert.throws(()=>validateHistory([]));
 assert.throws(()=>validateHistory(Array(21).fill(f)));
 assert.throws(()=>validateHistory([{classId:"constructor"}]));
 assert.equal(validateHistory([f,{...w,hpRoll:7}],{enabled:true}).valid,false);
});
