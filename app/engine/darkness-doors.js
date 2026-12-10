"use strict";
// Discovery and subsequent open/closed state are game data, not setup edits.
function entry(state,map,id){return state?.[map]?.doors?.[id];}
function effective(config,state){
 if(!config)return config;
 const doors=config.vision.doors.map((d,i)=>{
  const live=entry(state,config.map,config.doorIds[i]);
  if(!d.darknessOnly||!live||!["open","closed"].includes(live.state))return d;
  const {darknessOnly,...ordinary}=d;return {...ordinary,state:live.state};
 });
 return {...config,vision:{...config.vision,doors}};
}
function change(state,map,id,value){
 if(!["open","closed"].includes(value))throw Error("Choose open or closed.");
 return {...state,[map]:{doors:{...state?.[map]?.doors,[id]:{state:value}}}};
}
function reconcile(state,map,config){
 const doors={};
 for(const [i,d] of (config?.vision.doors||[]).entries()){
  const id=config.doorIds[i],live=entry(state,map,id);
  if(d.darknessOnly&&live&&["open","closed"].includes(live.state))doors[id]={state:live.state};
 }
 const next={...state};if(Object.keys(doors).length)next[map]={doors};else delete next[map];return next;
}
function revealed({enabled,vision,point,origins,hidden}){
 if(!enabled||hidden||!vision||vision.failed||vision.incompleteLighting||vision.config.ambient!=="dark")return false;
 try{return vision.engine.illuminationAt(point)==="dark"&&origins.some(p=>vision.engine.lineOfSight(p,point));}catch{return false;}
}
module.exports=Object.freeze({entry,effective,change,reconcile,revealed});
