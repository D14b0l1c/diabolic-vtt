"use strict";
const test=require("node:test");
const assert=require("node:assert/strict");
const {createCatalog,normalizePack}=require("../engine/content-catalog");
const entry=(id,kind="item",extra={})=>({id,kind,name:id,visibility:"player",data:{},...extra});
const pack=(namespace,source,entries,campaignId)=>({version:1,ruleset:"5e-2014",namespace,source,entries,...(campaignId?{campaignId}:{})});
test("core, local and active campaign content remain separate",()=>{
 const packs=[pack("srd-5-1","core",[entry("sword","weapon")]),pack("private","local",[entry("sword","weapon")]),pack("autumn","campaign",[entry("sword","weapon")],"autumn"),pack("winter","campaign",[entry("sword","weapon")],"winter")];
 const c=createCatalog(packs,{campaignId:"autumn",includeLocal:true});
 assert.equal(c.list({kind:"weapon"}).length,3);
 assert.equal(c.get("winter:weapon:sword"),null);
 assert.equal(createCatalog(packs).list().length,1);
});
test("DM-only entries hidden from player catalog",()=>{
 const c=createCatalog([pack("autumn","campaign",[entry("secret","ability",{visibility:"dm"}),entry("public")],"autumn")],{campaignId:"autumn"});
 assert.equal(c.list().length,1);
 assert.equal(c.get("autumn:ability:secret"),null);
 assert.equal(c.get("autumn:ability:secret",{role:"dm"}).id,"secret");
});
test("duplicate keys and namespaces rejected",()=>{
 const p=pack("private","local",[entry("a")]);
 assert.throws(()=>createCatalog([p,p]));
 assert.throws(()=>createCatalog([pack("private","local",[entry("a"),entry("a")])],{includeLocal:true}));
});
test("references resolve across enabled sources",()=>{
 const p=pack("srd-5-1","core",[entry("fear","spell")]);
 const q=pack("autumn","campaign",[entry("charm","item",{references:[{namespace:"srd-5-1",kind:"spell",id:"fear"}]})],"autumn");
 assert.equal(createCatalog([p,q],{campaignId:"autumn"}).list().length,2);
 assert.throws(()=>createCatalog([q],{campaignId:"autumn"}));
});
test("public entries cannot explicitly reference hidden entries",()=>{
 const p=pack("private","local",[entry("secret","ability",{visibility:"dm"}),entry("item","item",{references:[{namespace:"private",kind:"ability",id:"secret"}]})]);
 assert.throws(()=>createCatalog([p],{includeLocal:true}));
});
test("trusted kind validators run and invalid data rejected",()=>{
 const p=pack("private","local",[entry("sword","weapon",{data:{damage:8}})]);
 const c=createCatalog([p],{includeLocal:true,validators:{weapon:d=>assert.equal(d.damage,8)}});
 assert.equal(c.list()[0].validation,"kind-validated");
 assert.throws(()=>createCatalog([p],{includeLocal:true,validators:{weapon:()=>{throw Error("invalid");}}}));
});
test("reserved namespace and version checks",()=>{
 assert.throws(()=>normalizePack(pack("srd-5-1","local",[])));
 assert.throws(()=>normalizePack({...pack("private","local",[]),ruleset:"5e-2024"}));
});
test("non-JSON and unsafe keys rejected",()=>{
 assert.throws(()=>normalizePack(pack("private","local",[entry("a","item",{data:{fn:()=>1}})])));
 assert.throws(()=>normalizePack(JSON.parse('{"version":1,"ruleset":"5e-2014","namespace":"private","source":"local","entries":[{"kind":"item","id":"a","name":"a","data":{"__proto__":{}}}]}')));
});
test("catalog results are isolated and searchable",()=>{
 const c=createCatalog([pack("private","local",[entry("Lantern".toLowerCase(),"item",{data:{charges:2}})])],{includeLocal:true});
 const result=c.list({query:"LANTERN"});result[0].data.charges=0;
 assert.equal(c.get("private:item:lantern").data.charges,2);
 assert.equal(c.list({kind:"spell"}).length,0);
});
