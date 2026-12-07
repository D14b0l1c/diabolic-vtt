"use strict";
const test=require("node:test");
const assert=require("node:assert/strict");
const {pointCost,rollArray,validateBase,modifier,derivePermanent,deriveEffective}=require("../engine/abilities-2014");
const base={str:15,dex:14,con:13,int:12,wis:10,cha:8};
test("standard array accepts permutations but not duplicate replacements",()=>{
 assert.deepEqual(validateBase(base,{method:"standard"}),base);
 assert.throws(()=>validateBase({...base,cha:10},{method:"standard"}));
});
test("point buy calculates cost and rejects invalid scores and budgets",()=>{
 assert.equal(pointCost(base),27);
 assert.deepEqual(validateBase(base,{method:"point-buy"}),base);
 assert.throws(()=>validateBase({...base,cha:9},{method:"point-buy"}));
 assert.throws(()=>pointCost({...base,str:16}));
});
test("rolled generation drops lowest die and validates assigned totals",()=>{
 const dice=[6,5,4,1,6,4,4,2,5,4,4,1,5,4,3,2,4,3,3,1,3,3,2,1];
 const rolls=rollArray(()=>dice.shift());
 assert.deepEqual(rolls.map(r=>r.total),[15,14,13,12,10,8]);
 assert.deepEqual(validateBase(base,{method:"rolled",rolls}),base);
 assert.throws(()=>validateBase({...base,cha:9},{method:"rolled",rolls}));
 assert.throws(()=>rollArray(()=>7));
});
test("manual creation requires approval",()=>{
 assert.throws(()=>validateBase(base,{method:"manual"}));
 assert.deepEqual(validateBase(base,{method:"manual",allowManual:true}),base);
});
test("racial bonuses and ASI are independent from input",()=>{
 const p=derivePermanent(base,{str:2},[{str:2},{dex:1,con:1}]);
 assert.deepEqual(p,{str:19,dex:15,con:14,int:12,wis:10,cha:8});
 assert.equal(base.str,15);
});
test("ASI allocation and cap are enforced",()=>{
 for(const a of [{str:3},{str:2,dex:1},{str:-1,dex:3},{foo:2}])assert.throws(()=>derivePermanent(base,{},[a]));
 assert.throws(()=>derivePermanent(base,{str:4},[{str:2}]));
});
test("effective effects stack without mutating permanent scores",()=>{
 const p=derivePermanent(base,{str:2},[{str:2}]);
 const e=deriveEffective(p,[{id:"reward-1",adjustments:{str:1}},{id:"reward-2",adjustments:{str:1,dex:-1}}]);
 assert.equal(e.effective.str,21);assert.equal(e.modifiers.str,5);assert.equal(p.str,19);
 assert.equal(deriveEffective(p).effective.str,19);
});
test("duplicate effects and unknown adjustments rejected",()=>{
 assert.throws(()=>deriveEffective(base,[{id:"x",adjustments:{str:1}},{id:"x",adjustments:{str:1}}]));
 assert.throws(()=>deriveEffective(base,[{id:"x",adjustments:{foo:1}}]));
});
test("overflow policy preserves raw totals and permits explicit clamping",()=>{
 const e=[{id:"x",adjustments:{str:30,cha:-30}}];
 assert.throws(()=>deriveEffective(base,e));
 const result=deriveEffective(base,e,{overflow:"clamp"});
 assert.equal(result.raw.str,45);assert.equal(result.effective.str,30);assert.equal(result.effective.cha,1);
});
test("modifier uses floor for negative odd scores",()=>{
 assert.deepEqual([1,8,9,10,11,12,19,20,30].map(modifier),[-5,-1,-1,0,0,1,4,5,10]);
});
