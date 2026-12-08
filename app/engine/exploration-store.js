"use strict";
const E=require("./exploration");
const LIMITS=Object.freeze({maps:200,heroesPerMap:40,text:4096});
const own=(o,k)=>Object.hasOwn(o,k);
const plain=o=>!!o&&typeof o==="object"&&!Array.isArray(o)&&[Object.prototype,null].includes(Object.getPrototypeOf(o));
const dict=o=>Object.assign(Object.create(null),o);
function key(v,label){if(typeof v!=="string"||!v.length||v.length>1024||/[\x00-\x1f\x7f]/.test(v))throw new TypeError("Invalid "+label);return v;}
function finish(maps,warnings=[],replaced=false){
  for(const m of Object.values(maps))Object.freeze(m);
  return Object.freeze({maps:Object.freeze(maps),warnings:Object.freeze(warnings),replaced});
}
function validateText(text){
  if(typeof text!=="string"||text.length>LIMITS.text)throw new RangeError("Exploration text must be at most 4096 characters");
  const m=/^E1:(\d{1,3}):(\d{1,3}):(\[[^\]]+\]):([A-Za-z0-9+/=]*)$/.exec(text);
  if(!m)throw new TypeError("Malformed exploration text");
  const k=JSON.parse(m[3]);
  if(!Array.isArray(k)||k.length!==5||!k.every(Number.isFinite))throw new TypeError("Invalid exploration grid header");
  const [width,height,squareSizePx,offsetXPx,offsetYPx]=k;
  // Legacy grids can have a subpixel square size; recover the legacy
  // representation when possible, otherwise use the calibrated shape.
  const cols=width/squareSizePx;
  const legacy=offsetXPx===0&&offsetYPx===0&&Math.round(cols)>=5&&Math.round(cols)<=120&&width/Math.round(cols)===squareSizePx;
  const grid=legacy?{width,height,squaresAcross:Math.round(cols)}:{width,height,squareSizePx,offsetXPx,offsetYPx};
  const e=E.decode(text,grid);
  if(E.encode(e)!==text)throw new TypeError("Noncanonical exploration text");
  return e;
}
// create(saved,{maps,heroIds}) uses optional allowlists of exact strings.
// Invalid entries are dropped with warnings; capacity overflow throws.
// Warnings and replacement status are transient, never serialized.
function create(saved,allowed={}){
  const maps=dict(),warnings=[];
  const allowedMaps=allowed.maps===undefined?null:new Set(allowed.maps);
  const allowedHeroes=allowed.heroIds===undefined?null:new Set(allowed.heroIds);
  if(saved===undefined||saved===null)return finish(maps);
  if(!plain(saved)||saved.version!==1||!plain(saved.maps))return finish(maps,["Invalid exploration store version or structure"]);
  for(const [map,entries] of Object.entries(saved.maps)){
    try{key(map,"map");if(allowedMaps&&!allowedMaps.has(map))throw new Error("Unknown map");if(!plain(entries))throw new Error("Malformed hero entries");}
    catch(e){warnings.push(map+": "+e.message);continue;}
    const kept=dict();
    for(const [id,text] of Object.entries(entries)){
      try{key(id,"hero id");if(allowedHeroes&&!allowedHeroes.has(id))throw new Error("Unknown hero");validateText(text);}
      catch(e){warnings.push(map+" / "+id+": "+e.message);continue;}
      if(Object.keys(kept).length>=LIMITS.heroesPerMap)throw new RangeError("Exploration limit: 40 heroes per map");
      kept[id]=text;
    }
    if(Object.keys(kept).length){
      if(Object.keys(maps).length>=LIMITS.maps)throw new RangeError("Exploration limit: 200 maps");
      maps[map]=kept;
    }
  }
  return finish(maps,warnings);
}
function lookup(store,map,id){return own(store.maps,map)&&own(store.maps[map],id)?store.maps[map][id]:undefined;}
function get(store,{map,heroId,grid}){
  key(map,"map");key(heroId,"hero id");const blank=E.empty(grid),text=lookup(store,map,heroId);
  if(text===undefined)return blank;
  try{return E.decode(text,grid);}catch{return blank;}
}
function record(store,{map,heroId,grid,squares}){
  key(map,"map");key(heroId,"hero id");
  let e=E.empty(grid),replaced=false;
  const old=lookup(store,map,heroId);
  if(old!==undefined){try{e=E.decode(old,grid);}catch{replaced=true;}}
  const text=E.encode(E.add(e,squares));
  if(text.length>LIMITS.text)throw new RangeError("Exploration text exceeds 4096 characters");
  if(old===text)return finish(dict(store.maps));
  if(!own(store.maps,map)&&Object.keys(store.maps).length>=LIMITS.maps)throw new RangeError("Exploration limit: 200 maps");
  const entries=dict(store.maps[map]);
  if(!own(entries,heroId)&&Object.keys(entries).length>=LIMITS.heroesPerMap)throw new RangeError("Exploration limit: 40 heroes per map");
  entries[heroId]=text;const maps=dict(store.maps);maps[map]=entries;
  return finish(maps,replaced?[map+" / "+heroId+": exploration replaced after grid change"]:[],replaced);
}
function table(store,{map,heroIds,grid}){
  let e=E.empty(grid);
  for(const heroId of new Set(heroIds))e=E.union(e,get(store,{map,heroId,grid}));
  return e;
}
function forgetMap(store,map){key(map,"map");const maps=dict(store.maps);delete maps[map];return finish(maps);}
function forgetHero(store,heroId){
  key(heroId,"hero id");const maps=dict();
  for(const [map,entries] of Object.entries(store.maps)){
    const next=dict(entries);delete next[heroId];if(Object.keys(next).length)maps[map]=next;
  }
  return finish(maps);
}
function reset(){return finish(dict());}
function toJSON(store){
  return {version:1,maps:Object.fromEntries(Object.entries(store.maps).map(([map,entries])=>[map,Object.fromEntries(Object.entries(entries))]))};
}
function changed(a,b){
  if(a===b)return false;
  const keys=Object.keys(a.maps);if(keys.length!==Object.keys(b.maps).length)return true;
  for(const map of keys){
    if(!own(b.maps,map))return true;
    const x=a.maps[map],y=b.maps[map],ids=Object.keys(x);
    if(ids.length!==Object.keys(y).length||ids.some(id=>!own(y,id)||x[id]!==y[id]))return true;
  }
  return false;
}
module.exports=Object.freeze({LIMITS,create,record,get,table,forgetMap,forgetHero,reset,toJSON,changed});
