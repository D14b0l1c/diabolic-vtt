"use strict";
// Every shipped Halloween lair keeps heroes inside until its monsters are
// cleared, which the engine enforces only through doors marked exitSealed.
// The starting hub is not a lair and must stay free to leave.
const test=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path");
const dir=path.join(__dirname,"..","..","campaigns","halloween-haunted-mansion","content","map-configs");
const files=fs.readdirSync(dir).filter(f=>/^\d\d-.*\.json$/.test(f)).sort();
const sealed=f=>(JSON.parse(fs.readFileSync(path.join(dir,f),"utf8")).vision?.doors||[]).filter(d=>d.exitSealed===true);

test("the Halloween campaign ships setups for the start hub and lairs 01-20",()=>{
 const numbers=files.map(f=>Number(f.slice(0,2)));
 for(let n=0;n<=20;n++)assert.equal(numbers.filter(x=>x===n).length,1,"one setup for room "+String(n).padStart(2,"0"));
});

test("every Halloween lair 01-20 has at least one sealed exit door",()=>{
 const lairs=files.filter(f=>{const n=Number(f.slice(0,2));return n>=1&&n<=20;});
 assert.equal(lairs.length,20);
 for(const f of lairs)assert.ok(sealed(f).length>=1,f+" has no door with exitSealed true");
});

test("the start hub has no sealed exit door",()=>{
 const start=files.filter(f=>f.startsWith("00-"));
 assert.equal(start.length,1);
 assert.equal(sealed(start[0]).length,0);
});
