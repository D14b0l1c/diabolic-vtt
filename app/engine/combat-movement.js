"use strict";
// A process-local ledger. Only the currently active entry in each room can
// have a total. Object identity distinguishes restarted fights and new entries.
function create(){
  const totals=new Map();
  function active(state,map){
    const tracker=state.init?.[map],entry=tracker&&!tracker.waiting&&tracker.order?.[tracker.turn];
    const token=entry&&state.tokens.find(t=>t.id===entry.tokenId&&t.map===map);
    return token?{tracker,entry,token,round:tracker.round}:null;
  }
  function reconcile(state){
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
    const speed=Number.isFinite(sheet.speed)&&sheet.speed>=0&&sheet.speed<=200?sheet.speed:30;
    return {...now,speed};
  }
  function add(state,token,who,companionOwner,costFeet){
    reconcile(state);
    const now=allowance(state,token,who,companionOwner);
    if(!now||!Number.isFinite(costFeet)||costFeet<=0)return null;
    const feet=(totals.get(token.map)?.feet||0)+costFeet;
    if(!Number.isFinite(feet))return null;
    totals.set(token.map,{...now,feet});
    if(feet<=now.speed+1e-8)return null;
    const display=n=>String(Number(n.toFixed(2)));
    return "You have moved "+display(feet)+" of your "+display(now.speed)+" feet this turn.";
  }
  // An observation, not a move or a turn change. Ignore a stale ledger
  // entry without creating or modifying any record.
  function remaining(state,token,who,companionOwner){
    const now=allowance(state,token,who,companionOwner);
    if(!now)return null;
    const old=totals.get(token.map);
    const feet=old&&old.tracker===now.tracker&&old.entry===now.entry&&old.token===now.token&&old.round===now.round?old.feet:0;
    return Math.max(0,now.speed-feet);
  }
  return Object.freeze({reconcile,allowance,add,remaining});
}
module.exports=Object.freeze({create});
