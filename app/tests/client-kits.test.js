// Run from repository root: node --test app/tests/client-kits.test.js
// The new-hero kits in the player panel must agree with the class catalog, and the trap table with the campaign rule.
const test=require("node:test"),assert=require("node:assert"),fs=require("node:fs"),path=require("node:path"),vm=require("node:vm");
const root=path.join(__dirname,"../..");
const {getClass,listClasses}=require("../engine/classes-2014.js");
const Scaling=require("../client/scaling.js");
const Legacy=require("../engine/legacy-level.js"),Options=require("../engine/class-options-2014.js"),Growth=require("../engine/hero-growth.js"),{subclassUnlocks}=require("../engine/subclasses-2014.js");
const {createBackgroundCatalog}=require("../engine/backgrounds-2014.js");
const src=fs.readFileSync(path.join(root,"app/client/player.js"),"utf8");
const KITS=vm.runInNewContext("("+src.slice(src.indexOf("{",src.indexOf("const KITS =")),src.indexOf("\n};",src.indexOf("const KITS ="))+2)+")");
test("one kit per class",()=>assert.deepEqual(Object.keys(KITS).map(k=>k.toLowerCase()).sort(),listClasses().map(c=>c.id||c).sort()));
for(const [name,k] of Object.entries(KITS))test(name+" kit matches the class catalog",()=>{
 const c=getClass(name.toLowerCase());
 assert.equal(k.die,c.hitDie);assert.deepEqual([...k.saves].sort(),[...c.saves].sort());assert.equal(k.skills.length,c.skillCount);assert.equal(new Set(k.skills).size,k.skills.length);
 for(const n of k.skills){assert.ok(c.skills.includes(n),name+": "+n+" is on the class's own list");assert.ok(!Legacy.KIT_BACKGROUND.skills.includes(n),name+": "+n+" is not the background's");}
 assert.deepEqual([...k.skills],[...Legacy.KIT_SKILLS[name.toLowerCase()]]);assert.deepEqual([...k.ac],[...Legacy.KIT_AC[name.toLowerCase()]]);
 assert.equal(k.cast||null,c.spellAbility||null);
 assert.deepEqual([...k.order].sort(),["cha","con","dex","int","str","wis"]);
});
test("scaled trap difficulties follow Lair Scaling",()=>{
 assert.deepEqual(Scaling.traps(1),[{name:"Easy",dc:10,dmg:"1d6"},{name:"Medium",dc:12,dmg:"1d8"},{name:"Hard",dc:14,dmg:"1d10"}]);
 assert.deepEqual(Scaling.traps(4).map(t=>t.dc+" "+t.dmg),["11 2d6","13 2d8","16 2d10"]);
 assert.deepEqual(Scaling.traps(9).map(t=>t.dc+" "+t.dmg),["12 5d6","15 5d8","18 5d10"]);
});
// ---- a quick-made hero is whole at level 1: race, background, skills and everything its class chooses at level 1
const page=vm.runInNewContext("const mod = s => Math.floor((s - 10) / 2), sg = n => (n >= 0 ? '+' : '') + n;\n"+src.replace(/\r/g,"").slice(src.replace(/\r/g,"").indexOf("const KITS ="),src.replace(/\r/g,"").indexOf("let mhSave"))+"\n({ KITS, kitSheet })");
const made=cls=>JSON.parse(JSON.stringify(page.kitSheet("Test Hero",cls)));
const mod=n=>Math.floor((n-10)/2);
test("the kit's background is one the game has, with its two skills",()=>{
 const b=createBackgroundCatalog().list().find(x=>x.name===Legacy.KIT_BACKGROUND.name);
 assert.ok(b,"the background is in the game's free rules data");
 assert.deepEqual([...Legacy.KIT_BACKGROUND.skills].sort(),[...b.skills].sort());
});
for(const name of Object.keys(KITS))test(name+": a new quick hero has its skills, its race and its level 1 choices, and nothing is left to finish",()=>{
 const s=made(name),id=name.toLowerCase(),c=getClass(id),k=KITS[name];
 // skills: the class's count from its list and the background's two, all ticked; a rogue's expertise counts double
 assert.deepEqual(Object.keys(s.skills).sort(),[...k.skills,"Insight","Religion"].sort());
 assert.ok(Object.values(s.skills).every(v=>v===1||v===2));
 assert.doesNotMatch(s.features,/To finish your hero/);assert.match(s.features,/Skills: the filled dots/);
 // a human: the standard scores with 1 added to each
 assert.equal(s.race,"Human");assert.deepEqual(Object.values(s.abil).sort((a,b)=>a-b),[9,11,13,14,15,16]);assert.equal(s.abil[k.order[0]],16);
 // the numbers follow those scores
 assert.equal(s.hpMax,c.hitDie+mod(s.abil.con)+(id==="sorcerer"?1:0),"the hit die and Constitution (and a draconic sorcerer's one more)");
 assert.equal(s.ac,Legacy.kitAc(id,s.abil)+(id==="fighter"?1:0),"Armor Class from the kit's armour (and the fighter's Defense style)");
 for(const a of s.attacks){const key=Legacy.KIT_ATTACKS[a.name],m=mod(s.abil[key==="cast"?s.spellAbil:key]);
  assert.equal(a.hit,2+m,a.name);if(key!=="cast")assert.match(a.dmg,new RegExp("^1d\\d+"+(m?"\\"+(m>0?"+":"-")+Math.abs(m):"")+" [a-z]+$"),a.name+" "+a.dmg);}
 // everything the class chooses at level 1 is chosen, with ids the game knows
 const growth=Growth.clean(s.growth);assert.deepEqual(growth,s.growth,"the choices are in the shape the game keeps");
 if(subclassUnlocks[id]===1)assert.equal((s.growth.subclasses||{})[id],Options.srdSubclasses[id]);else assert.equal(s.growth.subclasses,undefined);
 for(const o of Options.optionsDueAt(id,1,Options.srdSubclasses[id])){
  if(o.kind==="language")continue; // a favored enemy's language: beasts speak none
  const got=((s.growth.options||{})[id]||{})[o.kind]||[];assert.equal(got.length,o.count,name+": "+o.kind);
  if(o.kind==="expertise")for(const n of got)assert.equal(s.skills[n],2);
  else for(const x of got)assert.ok(Options.optionList(o.kind,o.kind==="fighting-style"?{classId:id}:{}).some(y=>y.id===x),x);
 }
});
