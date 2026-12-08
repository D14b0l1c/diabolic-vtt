"use strict";
const test=require("node:test"), assert=require("node:assert/strict"), fs=require("node:fs"), os=require("node:os"), path=require("node:path");
const {FEATURES,normalizeManifest,loadManifest}=require("../engine/campaign-manifest");
const sample=()=>({version:1,ruleset:"5e-2014",id:"custom-dungeon",title:"Custom Dungeon",features:{individualFog:true}});
test("custom manifest defaults all omitted capabilities off",()=>{
 const m=normalizeManifest(sample()); assert.equal(m.features.individualFog,true);
 for(const k of FEATURES.filter(k=>k!=="individualFog")) assert.equal(m.features[k],false);
});
test("rejects unknown features, wrong types, versions and invalid ids",()=>{
 for(const patch of [{version:2},{id:"../bad"},{features:{unknown:true}},{features:{essence:"true"}},{features:JSON.parse('{"__proto__":true}')},{title:" "}]){
  assert.throws(()=>normalizeManifest({...sample(),...patch}),TypeError);
 }
});
test("loader distinguishes legacy packs from invalid manifests",()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),"dvtt-manifest-"));
 try { assert.equal(loadManifest(dir),null); const f=path.join(dir,"campaign.json");
 fs.writeFileSync(f,JSON.stringify(sample())); assert.deepEqual(loadManifest(dir),normalizeManifest(sample()));
 fs.writeFileSync(f,"{"); assert.throws(()=>loadManifest(dir),SyntaxError);
 } finally {fs.rmSync(dir,{recursive:true,force:true});}
});
