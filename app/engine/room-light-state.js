"use strict";
const Vision=require("./vision");
const own=(o,k)=>Object.hasOwn(o,k);
const record=o=>!!o&&typeof o==="object"&&!Array.isArray(o)&&[Object.prototype,null].includes(Object.getPrototypeOf(o));
const id=v=>typeof v==="string"&&/^[a-z0-9][a-z0-9-]{0,59}$/.test(v);
function cleanStored(raw){
 const out=Object.create(null);
 if(!record(raw))return out;
 for(const [map,value] of Object.entries(raw)){
  if(!/^\/(?:content\/Lairs\/images\/|map-uploads\/)[^/]+$/i.test(map)||map.length>1024||!record(value)||!Array.isArray(value.extinguished))continue;
  const extinguished=[...new Set(value.extinguished.filter(id))].slice(0,Vision.LIMITS.lights);
  if(extinguished.length)out[map]={extinguished};
 }
 return out;
}
function extinguished(state,map,config){
 const entry=state&&own(state,map)?state[map]:null;
 const off=new Set(Array.isArray(entry?.extinguished)?entry.extinguished:[]);
 return (config?.lightIds||[]).filter(id=>off.has(id));
}
function replace(state,map,off){
 const next=Object.assign(Object.create(null),state);
 if(off.length)next[map]={extinguished:off};else delete next[map];
 return next;
}
function reconcile(state,map,config){return replace(state,map,extinguished(state,map,config));}
function effective(config,state){
 const off=new Set(extinguished(state,config.map,config));
 return off.size?{...config.vision,lights:config.vision.lights.filter((_,i)=>!off.has(config.lightIds[i]))}:config.vision;
}
function change(state,map,config,action){
 const ids=config?.lightIds||[];
 if(!config)throw Error("This room has no saved lighting setup.");
 const mode=action.mode;
 const allowed=mode==="set"?["map","mode","ids","lit"]:["map","mode"];
 if(Object.keys(action).some(k=>!allowed.includes(k)))throw Error("Unknown lighting action field.");
 if(mode==="reset"||mode==="relightAll")return replace(state,map,[]);
 if(mode==="allOut")return replace(state,map,ids.slice());
 if(mode!=="set"||typeof action.lit!=="boolean"||!Array.isArray(action.ids)||!action.ids.length||action.ids.length>Vision.LIMITS.lights)throw Error("Choose lights to put out or relight.");
 if(new Set(action.ids).size!==action.ids.length||action.ids.some(v=>!id(v)||!ids.includes(v)))throw Error("One of those lights is no longer in this room.");
 const off=new Set(extinguished(state,map,config));
 for(const light of action.ids)if(action.lit)off.delete(light);else off.add(light);
 return replace(state,map,ids.filter(v=>off.has(v)));
}
module.exports=Object.freeze({cleanStored,extinguished,reconcile,effective,change});
