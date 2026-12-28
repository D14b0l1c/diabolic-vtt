"use strict";
// Source-aware registry for declarative content. Kind-specific validation is
// injected by trusted application code, never supplied by a content pack.
const Rulesets=require("./rulesets");
const KINDS=Object.freeze(["race","subrace","class","subclass","background","feat","spell","weapon","armor","item","ability","effect","creature","companion","condition"]);
const slug=/^[a-z0-9][a-z0-9-]{0,79}$/;
function key(v){if(typeof v!=="string"||!slug.test(v))throw new TypeError("Invalid content identifier");return v;}
function obj(v){if(!v||typeof v!=="object"||Array.isArray(v))throw new TypeError("Expected object");return v;}
function string(v,max){if(typeof v!=="string"||!v.trim()||v.length>max)throw new TypeError("Invalid text");return v;}
function array(v,max){if(!Array.isArray(v)||v.length>max)throw new TypeError("Invalid array");return v;}
function kind(v){if(!KINDS.includes(v))throw new RangeError("Unsupported content kind");return v;}
function safeData(v,depth=0,budget={nodes:0}){
 if(++budget.nodes>20000||depth>20)throw new RangeError("Content exceeds structural limits");
 if(v===null||typeof v==="boolean")return v;
 if(typeof v==="number"&&Number.isFinite(v))return v;
 if(typeof v==="string"&&v.length<=16000)return v;
 if(Array.isArray(v))return array(v,2000).map(x=>safeData(x,depth+1,budget));
 if(v&&typeof v==="object"&&(Object.getPrototypeOf(v)===Object.prototype||Object.getPrototypeOf(v)===null)){
  const entries=Object.entries(v);if(entries.length>500)throw new RangeError("Too many properties");
  return Object.fromEntries(entries.map(([k,x])=>{
   if(["__proto__","prototype","constructor"].includes(k)||k.length>120)throw new TypeError("Unsafe data key");
   return [k,safeData(x,depth+1,budget)];
  }));
 }
 throw new TypeError("Only bounded JSON data is allowed");
}
function normalizePack(input){
 const p=obj(safeData(input));
 if(p.version!==1||!Rulesets.isSupported(p.ruleset))throw new RangeError("Unsupported pack version or ruleset");
 const namespace=key(p.namespace);
 if(!["core","local","campaign"].includes(p.source))throw new RangeError("Invalid source");
 if((p.source==="core")!==(namespace===Rulesets.get(p.ruleset).coreNamespace))throw new RangeError("Reserved core namespace");
 const campaignId=p.source==="campaign"?key(p.campaignId):null;
 if(p.source!=="campaign"&&p.campaignId!=null)throw new RangeError("Unexpected campaign association");
 const entries=array(p.entries,2000).map(e=>{
  obj(e);const k=kind(e.kind),i=key(e.id);
  const visibility=e.visibility??"dm";
  if(!["player","dm"].includes(visibility))throw new RangeError("Invalid visibility");
  const refs=array(e.references??[],100).map(r=>{
   obj(r);return {namespace:key(r.namespace),kind:kind(r.kind),id:key(r.id)};
  });
  return {key:[namespace,k,i].join(":"),namespace,kind:k,id:i,name:string(e.name,120),visibility,source:p.source,campaignId,
    references:refs,data:obj(e.data)};
 });
 return {namespace,source:p.source,campaignId,license:p.license==null?null:string(p.license,300),entries};
}
function createCatalog(packs,{campaignId=null,includeLocal=false,validators={}}={}){
 if(campaignId!==null)key(campaignId);
 if(typeof includeLocal!=="boolean")throw new TypeError("Invalid local policy");
 const namespaces=new Set(),index=new Map();
 for(const raw of array(packs,100)){
  const p=normalizePack(raw);
  if(namespaces.has(p.namespace))throw new RangeError("Duplicate namespace");
  namespaces.add(p.namespace);
  if(p.source==="local"&&!includeLocal)continue;
  if(p.source==="campaign"&&p.campaignId!==campaignId)continue;
  for(const e of p.entries){
   if(index.has(e.key))throw new RangeError("Duplicate content key: "+e.key);
   const validator=Object.hasOwn(validators,e.kind)?validators[e.kind]:null;
   if(validator!==null&&typeof validator!=="function")throw new TypeError("Invalid validator");
   if(validator)validator(structuredClone(e.data),structuredClone(e));
   index.set(e.key,{...e,license:p.license,validation:validator?"kind-validated":"structural-only"});
  }
 }
 for(const e of index.values())for(const r of e.references){
  const target=index.get([r.namespace,r.kind,r.id].join(":"));
  if(!target)throw new RangeError("Unresolved content reference: "+e.key);
  if(e.visibility==="player"&&target.visibility==="dm")throw new RangeError("Player content references DM-only content");
 }
 function visible(e,role){if(!["dm","player"].includes(role))throw new RangeError("Invalid catalog role");return role==="dm"||e.visibility==="player";}
 function get(contentKey,{role="player"}={}){
  const e=index.get(contentKey);return e&&visible(e,role)?structuredClone(e):null;
 }
 function list({kind:filter=null,role="player",query=""}={}){
  if(filter!==null)kind(filter);
  if(typeof query!=="string"||query.length>120)throw new TypeError("Invalid query");
  if(!["dm","player"].includes(role))throw new RangeError("Invalid catalog role");
  const q=query.toLowerCase();
  return Array.from(index.values()).filter(e=>visible(e,role)&&(!filter||e.kind===filter)&&e.name.toLowerCase().includes(q)).sort((a,b)=>a.name.localeCompare(b.name)||a.key.localeCompare(b.key)).map(e=>structuredClone(e));
 }
 return {get,list};
}
module.exports={KINDS,normalizePack,createCatalog};
