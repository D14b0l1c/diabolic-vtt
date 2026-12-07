"use strict";
// Ability modifiers follow the SRD 5.1 (see LICENSE-SRD.md). The score generation methods here (fixed array, point
// budget, rolled scores) are not described in the SRD; they are general procedures a table can enable or replace.
const {randomInt}=require("node:crypto");
const KEYS=Object.freeze(["str","dex","con","int","wis","cha"]);
const STANDARD=Object.freeze([15,14,13,12,10,8]);
const COST=Object.freeze({8:0,9:1,10:2,11:3,12:4,13:5,14:7,15:9});
function integer(n,min,max,label){if(!Number.isInteger(n)||n<min||n>max)throw new RangeError("Invalid "+label);return n;}
function scores(input,min,max){
 if(!input||typeof input!=="object"||Array.isArray(input)||Object.keys(input).length!==6)throw new TypeError("Expected six ability scores");
 return Object.fromEntries(KEYS.map(k=>[k,integer(input[k],min,max,k)]));
}
function modifier(score){return Math.floor((integer(score,1,30,"ability score")-10)/2);}
function pointCost(input){const s=scores(input,8,15);return Object.values(s).reduce((n,v)=>n+COST[v],0);}
function rollArray(roll=()=>randomInt(1,7)){
 if(typeof roll!=="function")throw new TypeError("Invalid dice source");
 return Array.from({length:6},()=>{
  const dice=Array.from({length:4},()=>integer(roll(),1,6,"d6"));
  return {dice,total:dice.reduce((a,b)=>a+b,0)-Math.min(...dice)};
 });
}
function sameArray(a,b){return [...a].sort((x,y)=>x-y).join(",")===[...b].sort((x,y)=>x-y).join(",");}
function validateBase(input,{method,rolls,allowManual=false}={}){
 const s=scores(input,1,20),values=Object.values(s);
 if(method==="standard"){
  if(!sameArray(values,STANDARD))throw new RangeError("Invalid standard array");
 }else if(method==="point-buy"){
  if(pointCost(s)>27)throw new RangeError("Point buy exceeds 27 points");
 }else if(method==="rolled"){
  if(!Array.isArray(rolls)||rolls.length!==6)throw new RangeError("Six roll records required");
  const totals=rolls.map(r=>{
   if(!r||!Array.isArray(r.dice)||r.dice.length!==4)throw new RangeError("Four dice required");
   const d=r.dice.map(v=>integer(v,1,6,"d6"));
   return d.reduce((a,b)=>a+b,0)-Math.min(...d);
  });
  if(!sameArray(values,totals))throw new RangeError("Scores do not match recorded rolls");
 }else if(method==="manual"){
  if(!allowManual)throw new RangeError("Manual scores require DM approval");
 }else throw new RangeError("Unknown ability generation method");
 return s;
}
function adjustments(input={}){
 if(!input||typeof input!=="object"||Array.isArray(input))throw new TypeError("Invalid adjustments");
 for(const k of Object.keys(input))if(!KEYS.includes(k))throw new RangeError("Unknown ability: "+k);
 return Object.fromEntries(KEYS.map(k=>[k,integer(input[k]??0,-30,30,"adjustment")]));
}
function derivePermanent(base,racial={},improvements=[]){
 const result=scores(base,1,20),r=adjustments(racial);
 for(const k of KEYS)result[k]=integer(result[k]+r[k],1,30,k);
 if(!Array.isArray(improvements)||improvements.length>20)throw new RangeError("Invalid improvement history");
 for(const entry of improvements){
  const a=adjustments(entry);
  if(KEYS.some(k=>a[k]<0||a[k]>2)||Object.values(a).reduce((n,v)=>n+v,0)!==2)throw new RangeError("ASI must distribute two points");
  for(const k of KEYS)if(a[k]&&result[k]+a[k]>20)throw new RangeError("ASI exceeds 20");
  for(const k of KEYS)result[k]+=a[k];
 }
 return result;
}
// Additive effects only. The caller selects applicable, unexpired effects.
// Clamping is explicit policy, never an implicit campaign ruling.
function deriveEffective(permanent,effects=[],{min=1,max=30,overflow="reject"}={}){
 const p=scores(permanent,1,30);
 integer(min,1,30,"minimum");integer(max,min,30,"maximum");
 if(!["reject","clamp"].includes(overflow)||!Array.isArray(effects)||effects.length>1000)throw new RangeError("Invalid effect policy");
 const seen=new Set(),raw={...p};
 for(const e of effects){
  if(!e||typeof e.id!=="string"||!e.id.trim()||e.id.length>120||seen.has(e.id))throw new RangeError("Invalid or duplicate effect ID");
  seen.add(e.id);
  const a=adjustments(e.adjustments);
  for(const k of KEYS)raw[k]+=a[k];
 }
 const effective=Object.fromEntries(KEYS.map(k=>[k,overflow==="clamp"?Math.max(min,Math.min(max,raw[k])):integer(raw[k],min,max,k)]));
 return {permanent:p,raw,effective,modifiers:Object.fromEntries(KEYS.map(k=>[k,modifier(effective[k])]))};
}
module.exports={KEYS,STANDARD,pointCost,rollArray,validateBase,modifier,derivePermanent,deriveEffective};
