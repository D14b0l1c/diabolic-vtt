// Room-local preparation checklist and live initiative guidance.
// Checklist is advisory; the existing initiative tracker owns combat state.
const lcPrep=new Map();
let lcView=null;
const lcFields=["lcSurprise","lcPosition","lcReady"];
function lcRoom(){return (catalog.maps||[]).find(m=>m.url===viewMap());}
function lcFight(){return state.init?.[viewMap()];}
function renderLairCombatGuide(){
 if(!isDM())return;
 const room=lcRoom(), panel=$("#lairCombatGuide");
 const linked=room&&(catalog.monsters||[]).some(m=>m.lair&&m.lair===room.note);
 panel.hidden=!room||(!linked&&!lcFight());if(panel.hidden)return;
 const key=room.url, fight=lcFight(), active=!!fight?.order?.length;
 if(lcView!==key){lcView=key;for(const id of lcFields)$("#"+id).checked=!!lcPrep.get(key)?.[id];$("#lcStatus").textContent="";}
 $("#lcRoom").textContent=room.name;
 $("#lcSetup").hidden=active;$("#lcBattle").hidden=!active;
 const count=(state.tokens||[]).filter(t=>t.map===key).length;
 $("#lcStart").disabled=!count||!lcFields.every(id=>$("#"+id).checked);
 $("#lcWhy").textContent=active?"":lcWhy(count,lcFields.filter(id=>!$("#"+id).checked).length);
 $("#lcStart").title=$("#lcWhy").textContent;
 if(active){
  const current=fight.order[fight.turn];
  $("#lcCurrent").textContent="Round "+fight.round+" · Turn "+(fight.turn+1)+"/"+fight.order.length+" · "+(current?.name||"Unknown");
  $("#lcTime").textContent="Completed rounds: "+Math.max(0,fight.round-1)+" · Approximate elapsed combat time: "+Math.max(0,fight.round-1)*6+" seconds. Expedition clock is separate.";
 }
}
// why "Roll initiative and begin combat" is switched off, in words; empty when it can be pressed
function lcWhy(tokens,unticked){
 if(!tokens)return "The button is off: there are no tokens in this room yet. Place the heroes and monsters first.";
 if(unticked)return "The button is off until all three steps above are ticked ("+unticked+" still to tick). They are reminders: tick each one when you have done it.";
 return "";
}
for(const id of lcFields)$("#"+id).onchange=()=>{
 if(!isDM()||!lcView)return;
 lcPrep.set(lcView,Object.fromEntries(lcFields.map(k=>[k,$("#"+k).checked])));
 renderLairCombatGuide();
};
async function lcAction(type,button,extra){
 if(!isDM()||button.disabled)return;
 const room=viewMap();button.disabled=true;
 try{const response=await send({type,map:room,...extra});if(!response.ok)throw Error("Request rejected");}
 catch(e){$("#lcStatus").textContent=e.message;}
 finally{button.disabled=false;renderLairCombatGuide();}
}
$("#lcStart").onclick=()=>{
 if(lcFight()?.order?.length||!lcFields.every(id=>$("#"+id).checked))return;
 lcAction("initRoll",$("#lcStart"));
};
$("#lcNext").onclick=()=>lcAction("initNext",$("#lcNext"));
$("#lcEnd").onclick=async()=>{
 if(!isDM()||!confirm("End combat in this room? Rewards and campaign clock remain separate."))return;
 const action=endCombatAction(viewMap()); // also offers to take the defeated monsters off the map
 lcPrep.delete(viewMap());for(const id of lcFields)$("#"+id).checked=false;
 await lcAction("initEnd",$("#lcEnd"),action);
};
