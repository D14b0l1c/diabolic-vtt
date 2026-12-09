"use strict";
const Runtime=require("./vision-runtime");
const {sightShape}=require("./sight-shape");
const Exploration=require("./exploration");
const Store=require("./exploration-store");

// Accept runtime hero descriptors (heroId, companionIds, darkvisionFeet,
// name) or named hero sheets (id, name, optional role and companionIds).
// The caller resolves companions and senses from sheets, as in sightFor.
// Only the first public token of the chosen hero is a sight origin.
const idOf=h=>h?.heroId??h?.id;
const isHero=h=>h&&!h.role&&typeof idOf(h)==="string"&&idOf(h).length>0;
const inRoom=(tokens,map)=>tokens.filter(t=>t.map===map);
const origin=(tokens,id)=>tokens.find(t=>!t.hidden&&t.sheetId===id);
function choices({tokens,heroes,map}){
  const room=inRoom(tokens,map),seen=new Set(),out=[];
  for(const h of heroes){
    if(!isHero(h))continue;
    const id=idOf(h);
    if(seen.has(id)||!origin(room,id))continue;
    seen.add(id);out.push({id,name:typeof h.name==="string"?h.name:id});
  }
  // Code-unit ordering rather than locale-sensitive ordering.
  const cmp=(a,b)=>a<b?-1:a>b?1:0;
  return out.sort((a,b)=>cmp(a.name,b.name)||cmp(a.id,b.id));
}
function preview({config,grid,tokens,heroes,heroId,darkvisionFeet,enabled,store,map,engine:prepared,obscured=false}){
  const fail=reason=>({ok:false,reason,heroId:heroId??null,viewers:[],tokenIds:[],sight:null,explored:null,exploredCount:0});
  try{
    if(!enabled)return fail("Vision is off for this room.");
    if(!config||!obscured&&config.ambient==="bright"&&["walls","doors","windows","lights"].every(k=>Array.isArray(config[k])&&config[k].length===0))
      return fail("This room has no vision setup.");
    const hero=heroes.find(h=>isHero(h)&&idOf(h)===heroId);
    if(!hero)return fail("This hero does not exist.");
    const room=inRoom(tokens,map),token=origin(room,heroId);
    if(!token)return fail("This hero has no visible token in this room.");
    const viewer={heroId,darkvisionFeet:darkvisionFeet??hero.darkvisionFeet??0,companionIds:hero.companionIds??[]};
    const viewers=[{position:{x:token.x,y:token.y},darkvisionFeet:viewer.darkvisionFeet}];
    const engine=prepared||Runtime.prepare(config,grid);
    const tokenIds=Runtime.visibleTokensFor({config,grid,tokens:room,viewer,isDM:false,enabled:true,engine}).map(t=>t.id);
    const sight=sightShape({engine,grid,viewers,ambient:config.ambient});
    const explored=store==null?Exploration.empty(grid):Store.get(store,{map,heroId,grid});
    const exploredCount=Exploration.count(explored);
    return {ok:true,reason:null,heroId,viewers,tokenIds,sight,explored,exploredCount};
  }catch{
    // No geometry, token IDs or history escape if any stage fails.
    return fail("This room's vision could not be previewed. Check its setup and grid.");
  }
}
module.exports=Object.freeze({preview,choices});
