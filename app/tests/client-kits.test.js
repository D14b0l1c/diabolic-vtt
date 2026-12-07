// Run from repository root: node --test app/tests/client-kits.test.js
// The new-hero kits in the player panel must agree with the class catalog, and the trap table with the campaign rule.
const test=require("node:test"),assert=require("node:assert"),fs=require("node:fs"),path=require("node:path"),vm=require("node:vm");
const root=path.join(__dirname,"../..");
const {getClass,listClasses}=require("../engine/classes-2014.js");
const Scaling=require("../client/scaling.js");
const src=fs.readFileSync(path.join(root,"app/client/player.js"),"utf8");
const KITS=vm.runInNewContext("("+src.slice(src.indexOf("{",src.indexOf("const KITS =")),src.indexOf("\n};",src.indexOf("const KITS ="))+2)+")");
test("one kit per class",()=>assert.deepEqual(Object.keys(KITS).map(k=>k.toLowerCase()).sort(),listClasses().map(c=>c.id||c).sort()));
for(const [name,k] of Object.entries(KITS))test(name+" kit matches the class catalog",()=>{
 const c=getClass(name.toLowerCase());
 assert.equal(k.die,c.hitDie);assert.deepEqual([...k.saves].sort(),[...c.saves].sort());assert.equal(k.skills,c.skillCount);
 assert.equal(k.cast||null,c.spellAbility||null);
 assert.deepEqual([...k.order].sort(),["cha","con","dex","int","str","wis"]);
});
test("scaled trap difficulties follow Lair Scaling",()=>{
 assert.deepEqual(Scaling.traps(1),[{name:"Easy",dc:10,dmg:"1d6"},{name:"Medium",dc:12,dmg:"1d8"},{name:"Hard",dc:14,dmg:"1d10"}]);
 assert.deepEqual(Scaling.traps(4).map(t=>t.dc+" "+t.dmg),["11 2d6","13 2d8","16 2d10"]);
 assert.deepEqual(Scaling.traps(9).map(t=>t.dc+" "+t.dmg),["12 5d6","15 5d8","18 5d10"]);
});
