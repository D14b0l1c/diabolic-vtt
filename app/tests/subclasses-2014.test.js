"use strict";
const test=require("node:test");
const assert=require("node:assert/strict");
const {createCatalog,subclassUnlocks}=require("../engine/subclasses-2014");
test("each core class has one SRD subclass",()=>{
 const c=createCatalog();
 for(const id of Object.keys(subclassUnlocks)){const rows=c.list(id);assert.equal(rows.length,1);assert.equal(rows[0].source,"srd-5.1");}
});
test("selection depends on class level",()=>{
 const c=createCatalog();assert.equal(c.resolve("fighter",null,2).status,"locked");
 assert.equal(c.resolve("fighter",null,3).status,"choice-required");
 assert.throws(()=>c.resolve("fighter","champion",2));
 assert.throws(()=>c.resolve("wizard","champion",20));
});
test("features unlock incrementally",()=>{
 const c=createCatalog();
 assert.deepEqual(c.resolve("fighter","champion",3).features,[{level:3,names:["Improved Critical"]}]);
 assert.equal(c.resolve("fighter","champion",20).features.length,5);
 assert.equal(c.resolve("cleric","life",1).features.length,1);
});
test("local third caster is supported without bundling restricted content",()=>{
 const c=createCatalog([{id:"local-knight",classId:"fighter",name:"Local Knight",features:{3:["Spellcasting"]},casting:"third"}]);
 assert.equal(c.resolve("fighter","local-knight",3).casting,"third");
 assert.equal(c.resolve("fighter","local-knight",3).source,"local");
});
test("local companion sources unlock at their required class level",()=>{
 const c=createCatalog([{id:"local-ranger",classId:"ranger",name:"Local Ranger",features:{3:["Bond"]},companionSources:[{id:"animal-companion",level:3},{id:"additional-bond",level:7}]}]);
 assert.deepEqual(c.resolve("ranger","local-ranger",3).companionSources,[{id:"animal-companion",level:3}]);
 assert.equal(c.resolve("ranger","local-ranger",7).companionSources.length,2);
});
test("invalid catalogs and inputs fail",()=>{
 const d={id:"champion",classId:"fighter",name:"Example",features:{3:["Feature"]}};
 for(const row of [d,{...d,id:"new",features:{2:["Early"]}},{...d,id:"new",features:{4:["Late"]}},{...d,id:"new",casting:"full"}])assert.throws(()=>createCatalog([row]));
 for(const n of [0,21,1.5,"3"])assert.throws(()=>createCatalog().resolve("fighter",null,n));
});
test("catalog return values cannot mutate stored definitions",()=>{
 const c=createCatalog();c.list("fighter")[0].features[3].push("Fake");
 assert.deepEqual(c.resolve("fighter","champion",3).features[0].names,["Improved Critical"]);
});
