"use strict";
const test=require("node:test");
const assert=require("node:assert/strict");
const {createBackgroundCatalog}=require("../engine/backgrounds-2014");
const local={id:"lantern-keeper",name:"Lantern Keeper",skills:["Perception","Survival"],tools:["smiths-tools"],toolChoices:1,languageChoices:0,feature:{id:"night-watch",name:"Night Watch"},equipment:[{id:"lantern-hooded",quantity:1}],gold:10};
const catalog=()=>createBackgroundCatalog({local:[local],tools:["smiths-tools","masons-tools","carpenters-tools"],languages:["Elvish","Dwarvish","Common"]});
test("SRD acolyte grants two skills and two languages",()=>{
 const b=catalog().resolve("acolyte",{languages:["Elvish","Dwarvish"]});
 assert.deepEqual(b.skills,["Insight","Religion"]);assert.equal(b.gold,15);assert.equal(b.languages.length,2);
});
test("duplicate skills require distinct replacements",()=>{
 const c=catalog(),choices={languages:["Elvish","Dwarvish"]};
 assert.throws(()=>c.resolve("acolyte",choices,{skills:["Insight"]}));
 assert.throws(()=>c.resolve("acolyte",{...choices,skillReplacements:["Religion"]},{skills:["Insight"]}));
 assert.deepEqual(c.resolve("acolyte",{...choices,skillReplacements:["History"]},{skills:["Insight"]}).skills,["Religion","History"]);
});
test("existing languages cannot be selected again",()=>{
 assert.throws(()=>catalog().resolve("acolyte",{languages:["Elvish","Common"]},{languages:["Common"]}));
});
test("local background supports tool grants and replacement",()=>{
 const b=catalog().resolve("lantern-keeper",{toolReplacements:["masons-tools"],tools:["carpenters-tools"]},{tools:["smiths-tools"]});
 assert.deepEqual(b.tools,["masons-tools","carpenters-tools"]);assert.equal(b.feature.id,"night-watch");
});
test("wealth mode excludes background package and coin",()=>{
 const b=catalog().resolve("acolyte",{languages:["Elvish","Dwarvish"],equipmentMode:"wealth"});
 assert.deepEqual(b.equipment,[]);assert.equal(b.gold,0);
});
test("personal characteristics retained",()=>{
 const personality={traits:["Curious","Patient"],ideal:"Duty",bond:"My village",flaw:"Pride"};
 assert.deepEqual(catalog().resolve("acolyte",{languages:["Elvish","Dwarvish"],personality}).personality,personality);
});
test("custom backgrounds validate proficiency budget and IDs",()=>{
 for(const d of [{...local,toolChoices:2},{...local,skills:["Perception","Perception"]},{...local,id:"acolyte"}])assert.throws(()=>createBackgroundCatalog({local:[d],tools:["smiths-tools"]}));
});
test("catalog copies protect stored definitions",()=>{
 const c=catalog();c.list()[0].equipment[0].quantity=99;
 assert.equal(c.list()[0].equipment[0].quantity,1);
});
