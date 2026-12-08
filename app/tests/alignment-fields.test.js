"use strict";
const test=require("node:test"),assert=require("node:assert/strict");
const {formatField}=require("../client/grid-click-align");
test("alignment field formatting rounds to two decimals and drops trailing zeros",()=>{
 for(const [number,text] of [[17.448888079395772,"17.45"],[12.34567,"12.35"],[12.3,"12.3"],[12,"12"],[0,"0"],[.004,"0"],[.006,"0.01"],[99.999,"100"],[100000,"100000"],[-0,"0"]])
   assert.equal(formatField(number),text);
});
test("alignment formatting refuses nonfinite or nonnumeric input",()=>{
 for(const n of [NaN,Infinity,-Infinity,"17.45",null,undefined])assert.throws(()=>formatField(n),/finite/);
});
