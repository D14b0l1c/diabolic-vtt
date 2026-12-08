// Run from repository root: node --test app/tests/catalog-ids.test.js
// Ids used by the rules engine and the new-hero kits must resolve in the System Reference Document 5.1 catalogs (CC BY 4.0, see LICENSE-SRD.md).
const test=require("node:test"),assert=require("node:assert"),fs=require("node:fs"),path=require("node:path"),vm=require("node:vm");
const dir=path.join(__dirname,"../catalogs/srd-5.1");
const load=f=>JSON.parse(fs.readFileSync(path.join(dir,f+".json"),"utf8"));
const weapons=load("weapons"),armor=load("armor"),gear=load("gear"),tools=load("tools"),packs=load("packs"),mv=load("mounts-vehicles"),items=load("magic-items");
const ids=a=>new Set(a.map(e=>e.id));
const W=ids(weapons),A=ids(armor),G=ids(gear),T=ids(tools);
const {listClasses}=require("../engine/classes-2014.js");
const {multiclassGrant}=require("../engine/multiclass-2014.js");
const {listRaces,resolveRace}=require("../engine/races-2014.js");
const {createBackgroundCatalog}=require("../engine/backgrounds-2014.js");
const weaponOk=w=>["simple","martial"].includes(w)||W.has(w);
const armorOk=a=>a==="shields"?A.has("shield"):armor.some(e=>e.category===a);
const whole=n=>Number.isInteger(n)&&n>0;
const price=c=>whole(c.amount)&&["cp","sp","gp"].includes(c.unit);
test("class proficiencies use catalog ids",()=>{
 for(const c of listClasses()){
  for(const w of c.weapons)assert.ok(weaponOk(w),c.id+": "+w);
  for(const a of c.armor)assert.ok(armorOk(a),c.id+": "+a);
  for(const t of c.tools)assert.ok(T.has(t),c.id+": "+t);
  const g=multiclassGrant(c.id);
  for(const w of g.weapons||[])assert.ok(weaponOk(w),c.id+": "+w);
  for(const a of g.armor||[])assert.ok(armorOk(a),c.id+": "+a);
  for(const t of g.tools||[])assert.ok(T.has(t),c.id+": "+t);
 }
 assert.ok(listClasses().find(c=>c.id==="bard").weapons.includes("crossbow-hand"));
 assert.ok(listClasses().find(c=>c.id==="wizard").weapons.includes("crossbow-light"));
});
test("race proficiencies use catalog ids",()=>{
 const options={dwarf:{tool:["smiths-tools"]},elf:{language:["Orc"],wizardCantrip:["fire-bolt"],allowedWizardCantrips:["fire-bolt"]},"half-elf":{ability:["str","dex"],skill:["Arcana","Stealth"],language:["Orc"]},human:{language:["Elvish"]},dragonborn:{ancestry:["red"]}};
 let seenTools=0,seenWeapons=0;
 for(const r of listRaces())for(const s of r.subraces.length?r.subraces:[{id:null}]){
  const x=resolveRace(s.id?{id:r.id,subraceId:s.id}:{id:r.id},options[r.id]||{});
  for(const t of x.tools){assert.ok(T.has(t),x.name+": "+t);seenTools++;}
  for(const w of x.weapons){assert.ok(W.has(w),x.name+": "+w);seenWeapons++;}
 }
 assert.equal(seenTools,2);assert.equal(seenWeapons,8);
 for(const t of ["smiths-tools","brewers-supplies","masons-tools"]){assert.ok(T.has(t),t);assert.deepEqual(resolveRace({id:"dwarf",subraceId:"hill-dwarf"},{tool:[t]}).tools,[t]);}
 for(const t of ["smith","carpenters-tools"])assert.throws(()=>resolveRace({id:"dwarf",subraceId:"hill-dwarf"},{tool:[t]}));
 assert.deepEqual(resolveRace({id:"gnome",subraceId:"rock-gnome"}).tools,["tinkers-tools"]);
});
test("background equipment uses gear ids",()=>{
 const list=createBackgroundCatalog().list();
 assert.ok(list.length>=1);
 for(const b of list){
  assert.ok(b.equipment.length,b.id);
  for(const e of b.equipment){assert.ok(G.has(e.id),b.id+": "+e.id);assert.ok(whole(e.quantity),b.id+": "+e.id);}
  for(const t of b.tools)assert.ok(T.has(t),b.id+": "+t);
 }
 assert.deepEqual(list.find(b=>b.id==="acolyte").equipment.map(e=>e.id+" "+e.quantity),["holy-symbol-amulet 1","prayer-book 1","incense-stick 5","vestments 1","clothes-common 1","pouch 1"]);
});
test("new-hero kits name weapons and packs from the catalog",()=>{
 const src=fs.readFileSync(path.join(__dirname,"../client/player.js"),"utf8");
 const KITS=vm.runInNewContext("("+src.slice(src.indexOf("{",src.indexOf("const KITS =")),src.indexOf("\n};",src.indexOf("const KITS ="))+2)+")");
 const weaponNames=new Set(weapons.map(w=>w.name)),packNames=new Set(packs.map(p=>p.name.toLowerCase()));
 let named=0;
 for(const [cls,k] of Object.entries(KITS)){
  for(const [name,abil] of k.attacks)if(abil!=="cast"&&name!=="Unarmed strike")assert.ok(weaponNames.has(name),cls+": "+name);
  for(const p of k.gear.toLowerCase().match(/[a-z]+'s pack/g)||[]){assert.ok(packNames.has(p),cls+": "+p);named++;}
 }
 assert.ok(named>=1);
});
test("equipment packs list gear with quantities",()=>{
 assert.deepEqual(packs.map(p=>p.name),["Burglar's pack","Diplomat's pack","Dungeoneer's pack","Entertainer's pack","Explorer's pack","Priest's pack","Scholar's pack"]);
 assert.deepEqual(packs.map(p=>p.cost.amount),[16,39,12,40,10,19,40]);
 assert.deepEqual(packs.map(p=>p.contents.length),[14,11,9,7,8,10,7]);
 for(const p of packs){
  assert.equal(p.group,"Equipment pack");assert.equal(p.cost.unit,"gp");assert.equal(p.page,70);
  assert.equal(new Set(p.contents.map(c=>c.kind+":"+c.id)).size,p.contents.length,p.id);
  for(const c of p.contents){
   assert.deepEqual(Object.keys(c),["kind","id","quantity"],p.id);
   assert.ok(c.kind==="gear"?G.has(c.id):c.kind==="tool"&&T.has(c.id),p.id+": "+c.id);
   assert.ok(whole(c.quantity),p.id+": "+c.id);
  }
 }
 const qty=(pack,id)=>packs.find(p=>p.id===pack).contents.find(c=>c.id===id).quantity;
 assert.equal(qty("burglars-pack","piton"),10);assert.equal(qty("burglars-pack","rations-1-day"),5);assert.equal(qty("explorers-pack","torch"),10);
 assert.equal(qty("priests-pack","incense-block"),2);assert.equal(qty("scholars-pack","parchment-one-sheet"),10);assert.equal(qty("diplomats-pack","case-map-or-scroll"),2);
 assert.equal(packs.find(p=>p.id==="entertainers-pack").contents.find(c=>c.id==="disguise-kit").kind,"tool");
});
test("gear named by packs and backgrounds but not priced",()=>{
 const unpriced=gear.filter(g=>g.cost===null);
 assert.deepEqual(unpriced.map(g=>g.id),["alms-box","censer","incense-block","incense-stick","knife-small","prayer-book","prayer-wheel","sand-little-bag","string-10-feet","vestments"]);
 for(const g of unpriced)assert.equal(g.weight,null,g.id);
 assert.equal(gear.length,109);
 for(const g of gear)assert.ok(g.cost===null||price(g.cost),g.id);
});
test("mounts and vehicles",()=>{
 const by=g=>mv.filter(e=>e.group===g);
 const mounts=by("Mounts and other animals"),tack=by("Tack, harness, and drawn vehicles"),ships=by("Waterborne vehicles");
 assert.equal(mounts.length,8);assert.equal(tack.length,14);assert.equal(ships.length,6);assert.equal(mv.length,28);
 for(const m of mounts){assert.ok(price(m.cost),m.id);assert.ok(whole(m.speed.amount)&&m.speed.unit==="ft.",m.id);assert.ok(whole(m.capacity),m.id);}
 for(const s of ships){assert.ok(price(s.cost),s.id);assert.ok(s.speed.amount>0&&s.speed.unit==="mph",s.id);}
 for(const t of tack){
  if(t.id==="barding"){assert.equal(t.cost,null);assert.equal(t.costMultiplier,4);assert.equal(t.weightMultiplier,2);continue;}
  assert.ok(price(t.cost),t.id);assert.ok(t.weight===null||whole(t.weight),t.id);
 }
 const e=id=>mv.find(x=>x.id===id);
 assert.deepEqual([e("warhorse").cost.amount,e("warhorse").speed.amount,e("warhorse").capacity],[400,60,540]);
 assert.deepEqual([e("elephant").cost.amount,e("elephant").capacity],[200,1320]);
 assert.deepEqual([e("saddle-military").cost.amount,e("saddle-military").weight],[20,30]);
 assert.deepEqual(e("feed-per-day").cost,{amount:5,unit:"cp"});assert.equal(e("stabling-per-day").weight,null);
 assert.deepEqual([e("galley").cost.amount,e("galley").speed.amount],[30000,4]);
 assert.deepEqual([e("rowboat").cost.amount,e("rowboat").speed.amount,e("rowboat").weight],[50,1.5,100]);
});
test("magic item structured fields are well formed",()=>{
 const base=["id","name","category","type","rarity","attunement","page","description"],extra=["baseItem","attunementBy","bonus","bonusChoices","bonusTo","bonusRarity","charges","consumable"];
 const bonusKeys=["attack","damage","ac","saves","abilityChecks","spellAttack","spellDc"],rarities=["common","uncommon","rare","very rare","legendary"];
 const classes=new Set(listClasses().map(c=>c.id)),categories=["light","medium","heavy"],dice=/^\d+d\d+( [+-] \d+)?$/;
 const only=(o,keys,label)=>{for(const k of Object.keys(o))assert.ok(keys.includes(k),label+": "+k);};
 const count={};
 for(const e of items){
  assert.deepEqual(Object.keys(e).slice(0,base.length),base,e.id);
  only(e,[...base,...extra],e.id);
  for(const k of extra)if(k in e)count[k]=(count[k]||0)+1;
  if(e.baseItem){
   const b=e.baseItem;only(b,["kind","ids","categories","exclude","restriction"],e.id);
   assert.ok(["weapon","armor","shield","ammunition"].includes(b.kind),e.id);
   assert.ok(e.type.startsWith(b.kind==="weapon"||b.kind==="ammunition"?"Weapon (":"Armor ("),e.id);
   assert.ok(b.ids||b.restriction,e.id);
   const pool=b.kind==="weapon"?W:A;
   for(const i of [...(b.ids||[]),...(b.exclude||[])])assert.ok(pool.has(i),e.id+": "+i);
   if(b.kind==="ammunition")assert.ok(!b.ids,e.id);
   for(const c of b.categories||[])assert.ok(b.kind==="armor"&&categories.includes(c),e.id);
   if(b.restriction!==undefined)assert.ok(typeof b.restriction==="string"&&e.type.includes("("+b.restriction+")"),e.id);
  }
  if(e.attunementBy){
   const a=e.attunementBy;only(a,["kind","values"],e.id);
   assert.equal(e.attunement,true,e.id);assert.ok(e.type.includes("requires attunement by"),e.id);
   assert.ok(["class","race","alignment","spellcaster"].includes(a.kind),e.id);
   if(a.kind==="spellcaster")assert.equal(a.values,undefined,e.id);else assert.ok(Array.isArray(a.values)&&a.values.length,e.id);
   for(const v of a.values||[]){assert.ok(e.type.includes(v),e.id+": "+v);if(a.kind==="class")assert.ok(classes.has(v),e.id+": "+v);}
  }
  if(e.bonus){
   only(e.bonus,bonusKeys,e.id);assert.ok(Object.keys(e.bonus).length,e.id);assert.ok(!e.bonusChoices,e.id);
   for(const v of Object.values(e.bonus))assert.ok(Number.isInteger(v)&&v>=1&&v<=3,e.id);
  }
  if(e.bonusChoices){
   assert.deepEqual(e.bonusChoices,[1,2,3],e.id);
   assert.ok(e.bonusTo.length&&e.bonusTo.every(k=>bonusKeys.includes(k)),e.id);
   assert.deepEqual(Object.keys(e.bonusRarity),["1","2","3"],e.id);
   for(const r of Object.values(e.bonusRarity))assert.ok(rarities.includes(r)&&e.rarity.includes(r),e.id);
  }else assert.ok(!e.bonusTo&&!e.bonusRarity,e.id);
  if(e.charges){
   const c=e.charges;only(c,["max","roll","recharge"],e.id);
   assert.ok(("max" in c)!==("roll" in c),e.id);
   if("max" in c)assert.ok(whole(c.max),e.id);else assert.match(c.roll,dice,e.id);
   if("recharge" in c)assert.match(c.recharge,/^(all|\d+d\d+( \+ \d+)?) daily at dawn$/,e.id);
  }
  if("consumable" in e)assert.equal(e.consumable,true,e.id);
  if(e.category==="potion")assert.equal(e.consumable,true,e.id);
 }
 assert.deepEqual(count,{baseItem:46,bonusChoices:5,bonusTo:5,bonusRarity:5,consumable:28,bonus:30,charges:47,attunementBy:25});
 const by=id=>items.find(e=>e.id===id);
 assert.deepEqual(by("weapon-1-2-or-3").bonusTo,["attack","damage"]);assert.deepEqual(by("armor-1-2-or-3").bonusRarity,{1:"rare",2:"very rare",3:"legendary"});
 assert.deepEqual(by("staff-of-power").bonus,{attack:2,damage:2,ac:2,saves:2,spellAttack:2});assert.deepEqual(by("staff-of-power").charges,{max:20,recharge:"2d8 + 4 daily at dawn"});
 assert.deepEqual(by("holy-avenger").attunementBy,{kind:"class",values:["paladin"]});assert.deepEqual(by("holy-avenger").baseItem,{kind:"weapon",restriction:"any sword"});
 assert.deepEqual(by("adamantine-armor").baseItem,{kind:"armor",categories:["medium","heavy"],exclude:["hide"],restriction:"medium or heavy, but not hide"});
 assert.deepEqual(by("wand-of-magic-missiles").charges,{max:7,recharge:"1d6 + 1 daily at dawn"});assert.deepEqual(by("luck-blade").charges,{roll:"1d4 - 1"});
 assert.deepEqual(by("ring-of-protection").bonus,{ac:1,saves:1});assert.equal(by("bag-of-holding").bonus,undefined);
});
test("ids are unique within each kind",()=>{
 const unique=(a,label)=>{const seen=new Set();for(const e of a){assert.match(e.id,/^[a-z0-9][a-z0-9-]{0,79}$/,label);assert.ok(!seen.has(e.id),label+": "+e.id);seen.add(e.id);}};
 unique([...weapons,...armor,...gear,...tools,...packs,...mv],"equipment");
 unique(items,"magic items");
 for(const f of ["spells","monsters","conditions","feats"])unique(load(f),f);
});
