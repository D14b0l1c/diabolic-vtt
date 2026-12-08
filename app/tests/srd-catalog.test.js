// Run from repository root: node --test app/tests/srd-catalog.test.js
// Shape and count checks for the System Reference Document 5.1 catalogs (CC BY 4.0, see LICENSE-SRD.md).
const test=require("node:test"),assert=require("node:assert"),fs=require("node:fs"),path=require("node:path"),vm=require("node:vm");
const dir=path.join(__dirname,"../catalogs/srd-5.1");
const load=f=>JSON.parse(fs.readFileSync(path.join(dir,f+".json"),"utf8"));
const spells=load("spells"),monsters=load("monsters"),items=load("magic-items"),armor=load("armor"),weapons=load("weapons"),gear=load("gear"),tools=load("tools"),conditions=load("conditions"),feats=load("feats");
const unique=a=>assert.equal(new Set(a.map(e=>e.id)).size,a.length);
test("counts match the document",()=>{
 assert.equal(spells.length,319);assert.equal(monsters.length,317);assert.equal(items.length,238);assert.equal(armor.length,13);
 assert.equal(weapons.length,37);assert.equal(gear.length,109);assert.equal(tools.length,35);assert.equal(conditions.length,15);assert.equal(feats.length,1);
});
test("ids are unique",()=>{for(const a of [spells,monsters,items,armor,weapons,gear,tools,conditions])unique(a);});
test("every spell is complete",()=>{
 for(const s of spells){
  assert.ok(s.level>=0&&s.level<=9,s.name);assert.ok(s.castingTime&&s.range&&s.duration,s.name);assert.ok(s.components.length,s.name);
  assert.ok(s.classes.length,s.name);assert.ok(s.description.length&&s.description[0].length>20,s.name);
  assert.equal(s.concentration,s.duration.startsWith("Concentration"),s.name);
 }
 const fb=spells.find(s=>s.id==="fireball");assert.equal(fb.level,3);assert.equal(fb.school,"evocation");assert.deepEqual(fb.classes,["sorcerer","wizard"]);assert.equal(fb.range,"150 feet");
});
test("every monster has a full stat block",()=>{
 for(const m of monsters){
  assert.ok(m.ac>0&&m.hp>0&&m.speed,m.name);assert.equal(Object.keys(m.abilities).length,6,m.name);assert.ok(m.cr!==null&&m.xp>=0,m.name);
  for(const k of ["traits","actions","reactions","legendaryActions"])for(const e of m[k]||[])assert.ok(e.name&&e.text.length>5,m.name+": "+e.name);
 }
 const g=monsters.find(m=>m.id==="goblin");assert.equal(g.ac,15);assert.equal(g.hp,7);assert.equal(g.cr,"1/4");assert.equal(g.traits[0].name,"Nimble Escape");
 const d=monsters.find(m=>m.id==="adult-red-dragon");assert.equal(d.cr,"17");assert.equal(d.legendaryActions.length,3);
});
test("equipment tables",()=>{
 const by=(a,id)=>a.find(e=>e.id===id);
 assert.equal(by(armor,"chain-mail").baseAc,16);assert.equal(by(armor,"chain-mail").strength,13);assert.equal(by(armor,"shield").baseAc,2);
 assert.equal(by(weapons,"longsword").damage,"1d8");assert.equal(by(weapons,"longsword").versatile,"1d10");assert.deepEqual(by(weapons,"longbow").range,[150,600]);
 for(const w of weapons)assert.ok(w.id==="net"||w.damage,w.name);
});
test("new-hero kits use weapons and armor from the catalog",()=>{
 const src=fs.readFileSync(path.join(__dirname,"../client/player.js"),"utf8");
 const KITS=vm.runInNewContext("("+src.slice(src.indexOf("{",src.indexOf("const KITS =")),src.indexOf("\n};",src.indexOf("const KITS ="))+2)+")");
 const names=new Set(weapons.map(w=>w.name)),sp=new Set(spells.map(s=>s.name));
 for(const [cls,k] of Object.entries(KITS))for(const [name,abil,die] of k.attacks){
  if(abil==="cast"){assert.ok(sp.has(name.replace(" (spell)","")),cls+": "+name);continue;}
  if(name==="Unarmed strike")continue;
  assert.ok(names.has(name),cls+": "+name);assert.equal(weapons.find(w=>w.name===name).damage,die,cls+": "+name);
 }
});
