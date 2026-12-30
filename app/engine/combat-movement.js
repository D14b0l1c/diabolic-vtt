"use strict";
const Conditions=require("./conditions-2014.js");
// A process-local ledger. Only the currently active entry in each room can
// have a total. Object identity distinguishes restarted fights and new entries.
// baseSpeed (optional): (token, speed) => the speed before conditions, for the active effects on the token (the server's
// effectSpeed); without it the sheet's speed is used as it is.
function create({baseSpeed}={}){
  const totals=new Map();
  const restoredUnknown=new Map();
  function active(state,map){
    const tracker=state.init?.[map],entry=tracker&&!tracker.waiting&&tracker.order?.[tracker.turn];
    const token=entry&&state.tokens.find(t=>t.id===entry.tokenId&&t.map===map);
    return token?{tracker,entry,token,round:tracker.round}:null;
  }
  function matches(now,old){return !!now&&now.tracker===old.tracker&&now.entry===old.entry&&now.token===old.token&&now.round===old.round;}
  // A legacy saved fight has no movement history. Do not invent a total
  // for its current turn; normal counting resumes on the next turn.
  function restore(state,saved){
    totals.clear();restoredUnknown.clear();
    for(const map of Object.keys(state.init||{})){
      const now=active(state,map);if(!now)continue;
      const old=Array.isArray(saved)?saved.find(x=>x&&x.map===map&&x.tokenId===now.token.id&&x.round===now.round):null;
      if(old&&Number.isFinite(old.feet)&&old.feet>=0&&(old.warnedAt===null||Number.isFinite(old.warnedAt)&&old.warnedAt>=0&&old.warnedAt<=old.feet))totals.set(map,{...now,feet:old.feet,warnedAt:old.warnedAt,dashed:old.dashed===true,dashes:old.dashes===2?2:1});
      else restoredUnknown.set(map,now);
    }
  }
  function snapshot(state){
    reconcile(state);
    return Object.keys(state.init||{}).flatMap(map=>{
      const now=active(state,map);if(!now||restoredUnknown.has(map))return [];
      const old=totals.get(map);return [{map,tokenId:now.token.id,round:now.round,feet:old?.feet??0,warnedAt:old?.warnedAt??null,...(old?.dashed?{dashed:true,...(old.dashes===2?{dashes:2}:{})}:{})}];
    });
  }
  function reconcile(state){
    for(const [map,old] of restoredUnknown)if(!matches(active(state,map),old))restoredUnknown.delete(map);
    for(const [map,old] of totals){
      const now=active(state,map);
      if(!now||now.tracker!==old.tracker||now.entry!==old.entry||now.token!==old.token||now.round!==old.round)totals.delete(map);
    }
  }
  function allowance(state,token,who,companionOwner){
    const now=active(state,token.map);
    if(!now||now.token!==token)return null;
    const sheet=state.sheets.find(s=>s.id===token.sheetId);
    if(!sheet)return null;
    if(sheet.role){
      if(companionOwner(token)!==who||!Number.isFinite(sheet.speed)||sheet.speed<0||sheet.speed>200)return null;
    }else if(sheet.owner!==who||token.kind!=="player")return null;
    // the token's conditions: speed 0 (grappled, restrained, exhaustion 5...) or halved (exhaustion 2), worked out each time
    const own=Number.isFinite(sheet.speed)&&sheet.speed>=0&&sheet.speed<=200?sheet.speed:30;
    const based=baseSpeed?baseSpeed(token,own):own;
    const speed=Conditions.speed(token.conds,Number.isFinite(based)&&based>=0?based:own).speed;
    const old=totals.get(token.map);
    return {...now,speed:matches(now,old||{})&&old.dashed?speed*(old.dashes===2?3:2):speed};
  }
  // again: a second Dash in the same turn, by an action and a bonus action (a rogue, a monk). Two at the most.
  function dash(state,token,who,companionOwner,dm=false,again=false){
    reconcile(state);
    const now=active(state,token.map);
    if(!now||now.token!==token||(!dm&&!allowance(state,token,who,companionOwner)))return "You can only Dash on your own turn.";
    if(restoredUnknown.has(token.map))return "Dash is not ready this turn. Try next turn.";
    const old=totals.get(token.map);
    if(old?.dashed&&(!again||old.dashes===2))return "You have already used Dash this turn.";
    totals.set(token.map,{...now,feet:old?.feet??0,warnedAt:null,dashed:true,dashes:old?.dashed?2:1});
    return "Dash used. You can move twice your speed this turn.";
  }
  // The turn helper's correction (engine/turn-guide.js): what "used" counts all the movement as spent, "free" none of it, and
  // "dash" takes a Dash back. False when it is not this token's turn.
  function correct(state,token,what,speed){
    reconcile(state);
    const now=active(state,token.map);
    if(!now||now.token!==token)return false;
    const old=totals.get(token.map);restoredUnknown.delete(token.map);
    const dashed=what!=="dash"&&old?.dashed===true;
    totals.set(token.map,{...now,feet:what==="used"?Math.max(old?.feet??0,Math.max(0,speed)):what==="free"?0:old?.feet??0,warnedAt:null,dashed,dashes:dashed&&old?.dashes===2?2:1});
    return true;
  }
  function dashed(state,token){
    const now=active(state,token.map);
    return !!now&&now.token===token&&matches(now,totals.get(token.map)||{})&&totals.get(token.map).dashed===true;
  }
  function add(state,token,who,companionOwner,costFeet){
    reconcile(state);
    const now=allowance(state,token,who,companionOwner);
    if(!now||!Number.isFinite(costFeet)||costFeet<=0)return null;
    if(restoredUnknown.has(token.map))return null;
    const old=totals.get(token.map),feet=(old?.feet||0)+costFeet;
    if(!Number.isFinite(feet))return null;
    const warnedAt=old?.warnedAt??null;
    const warn=feet>now.speed+1e-8&&(warnedAt===null||feet-warnedAt>=30-1e-8);
    totals.set(token.map,{...now,feet,warnedAt:warn?feet:warnedAt,dashed:old?.dashed===true,dashes:old?.dashes===2?2:1});
    if(!warn)return null;
    const display=n=>String(Math.ceil(n-1e-9));
    // never "26 of your 25": how far, and how much more than the turn allows
    return "You have moved "+display(feet)+" feet this turn. That is "+(Number(display(feet))-Number(display(now.speed)))+" more than your "+display(now.speed)+".";
  }
  // An observation, not a move or a turn change. Ignore a stale ledger
  // entry without creating or modifying any record.
  function remaining(state,token,who,companionOwner){
    const now=allowance(state,token,who,companionOwner);
    if(!now)return null;
    if(matches(now,restoredUnknown.get(token.map)||{}))return null;
    const old=totals.get(token.map);
    const feet=old&&old.tracker===now.tracker&&old.entry===now.entry&&old.token===now.token&&old.round===now.round?old.feet:0;
    return Math.max(0,now.speed-feet);
  }
  return Object.freeze({reconcile,allowance,add,remaining,restore,snapshot,dash,correct,dashed});
}
module.exports=Object.freeze({create});
