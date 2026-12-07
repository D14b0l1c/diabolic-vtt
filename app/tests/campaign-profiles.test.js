// Run from repository root: node --test app/tests/campaign-profiles.test.js
const {test}=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const Scaling=require("../client/scaling.js");
const root=path.resolve(__dirname,"../..");
const pack=path.join(root,"campaigns/halloween-haunted-mansion");
const profiles=fs.readdirSync(path.join(root,"app/monster-profiles")).filter(f=>f.endsWith(".json")).map(f=>JSON.parse(fs.readFileSync(path.join(root,"app/monster-profiles",f),"utf8")));
const read=(...p)=>fs.readFileSync(path.join(pack,...p),"utf8");
const doors=[...read("Handouts","Monster-List.md").matchAll(/^\|\s*(\d+)\s*\|\s*\[\[(.*?)\]\]\s*\|/gm)];
const keys=["str","dex","con","int","wis","cha"];
const cell=s=>s.split("|").slice(1,-1).map(x=>x.trim());
test("20 unique profiles and 20 doors",()=>{
 assert.equal(profiles.length,20);assert.equal(new Set(profiles.map(p=>Scaling.key(p.name))).size,20);
 assert.deepEqual(doors.map(x=>Number(x[1])),Array.from({length:20},(_,i)=>i+1));
});
for(const p of profiles)test(p.name+" levels 1–20",()=>{
 assert.equal(p.baseLevel,1);assert.equal(p.maxLevel,20);
 for(const k of keys)assert.ok(Number.isInteger(p.baseAttributes[k])&&p.baseAttributes[k]>=1&&p.baseAttributes[k]<=20);
 for(const a of p.attributeIncreases){assert.ok(Number.isInteger(a.level)&&a.level>=1&&a.level<=20);for(const k of keys)if(k in a)assert.ok(Number.isInteger(a[k])&&a[k]>=0);}
 for(const a of p.abilities)assert.ok(Number.isInteger(a.level)&&a.level>=1&&a.level<=20&&a.name&&a.description);
 for(const k of [...Object.values(p.skills),...p.saves])assert.ok(keys.includes(k));
 const md=read("Monsters",p.name+".md"),lines=md.split("\n"),header=cell(lines.find(l=>/^\|\s*L\s*\|/.test(l)));
 const rows=lines.filter(l=>/^\|\s*\d+\s*\|/.test(l)&&cell(l).length===header.length).map(cell);
 assert.equal(rows.length,20);
 for(let L=1;L<=20;L++){
  const s=Scaling.build(p,L),H=Math.ceil(L/2),sc=p.scaling||{},pb=2+Math.floor((L-1)/4);
  assert.equal(s.hp,sc.hp?sc.hp.base+sc.hp.perLevel*L:15+10*L);
  assert.equal(s.ac,(sc.ac?.base??12)+Math.floor(L/(sc.ac?.levelDivisor??3)));
  assert.equal(s.dc,(sc.dc?.base??10)+Math.floor(L/(sc.dc?.levelDivisor??2)));
  assert.equal(s.atk,3+H);assert.equal(s.pb,pb);
  assert.equal(s.dmg,(1+Math.floor(L/4))+"d"+(sc.damage?.dieSides??8)+"+"+H);
  assert.equal(s.attacks,sc.attacks?.fixed??(L<=4?1:L<=10?2:3));
  for(const k of keys){
   const expected=Math.min(20,p.baseAttributes[k]+p.attributeIncreases.filter(a=>a.level<=L).reduce((sum,a)=>sum+(a[k]||0),0));
   assert.equal(s.abil[k],expected);assert.equal(s.saves[k],Math.floor((expected-10)/2)+(p.saves.includes(k)?pb:0));
  }
  for(const [name,k] of Object.entries(p.skills))assert.equal(s.skills.find(x=>x.name===name).bonus,Math.floor((s.abil[k]-10)/2)+pb);
  assert.deepEqual(s.abilities,p.abilities.filter(a=>a.level<=L));assert.deepEqual(s.next,p.abilities.filter(a=>a.level>L));
  const row=rows.find(r=>Number(r[0])===L);assert.ok(row);
  for(const [key,value] of Object.entries({...Object.fromEntries(keys.map(k=>[k.toUpperCase(),s.abil[k]])),HP:s.hp,AC:s.ac,DC:s.dc,PB:s.pb}))if(header.includes(key))assert.equal(Number(row[header.indexOf(key)]),value,key+" L"+L);
  if(p.spellcasting){const b=p.spellcasting.budget.filter(x=>x.level<=L).at(-1);assert.equal(s.spells.uses,b.uses);assert.equal(s.spells.maxSpellLevel,b.maxSpellLevel);assert.deepEqual(s.spells.list,p.spellcasting.spells.filter(x=>x.level<=L&&x.spellLevel<=b.maxSpellLevel));}
 }
});
test("door links, essence identity, map assets and three twist rows",()=>{
 const essence=read("Handouts","Essence.md");
 for(const [,n,lair] of doors){
  const md=read("Lairs",lair+".md");
  const name=md.match(/^monster:\s*"\[\[(.*?)\]\]"/m)?.[1];
  assert.ok(profiles.some(p=>p.name===name),"door "+n);
  const mon=read("Monsters",name+".md");
  assert.ok(mon.includes('lair: "[['+lair+']]"'));
  const e=md.match(/Essence of [^"\n]+/)?.[0];assert.ok(e&&mon.includes(e)&&essence.includes("### "+n+". "+e),"essence door "+n);
  const map=md.match(/!\[\[(.*?)\]\]/)?.[1];assert.ok(map&&fs.existsSync(path.join(pack,"Lairs/images",map)),lair);
  assert.equal(md.split("\n").filter(l=>/^\|\s*[1-6][–-]/.test(l)).length,3);
  assert.doesNotMatch(md,/heroes present ÷|1d4\+2|1d6\+4|## Scene \(to write\)/i);
 }
});
