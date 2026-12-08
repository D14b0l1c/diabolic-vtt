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
 const after=Expedition.afterFight(state,catalog,viewMap());
 panel.hidden=!room||(!linked&&!lcFight()&&!after);if(panel.hidden)return;
 const key=room.url, fight=lcFight(), active=!!fight?.order?.length;
 renderAfterFight(after);
 if(lcView!==key){lcView=key;for(const id of lcFields)$("#"+id).checked=!!lcPrep.get(key)?.[id];$("#lcStatus").textContent="";}
 $("#lcRoom").textContent=room.name;
 // after a fight has ended here, "1. Before combat" stays away until the group has left the lair
 $("#lcSetup").hidden=active||!linked||!!(after&&after.here&&after.here.fightOver&&!after.here.back);$("#lcBattle").hidden=!active;
 const count=(state.tokens||[]).filter(t=>t.map===key).length;
 $("#lcStart").disabled=$("#lcAsk").disabled=!count||!lcFields.every(id=>$("#"+id).checked);
 $("#lcWhy").textContent=active?"":lcWhy(count,lcFields.filter(id=>!$("#"+id).checked).length);
 $("#lcNext").hidden=!!fight?.waiting;
 if(active){
  const current=fight.order[fight.turn], missing=fight.order.filter(o=>o.pending).map(o=>o.name);
  $("#lcCurrent").textContent=fight.waiting?"Waiting for initiative rolls: "+missing.join(", ")+". Each player taps Roll initiative; use \"Roll for those still waiting\" above the map for anyone who is missing.":"Round "+fight.round+" · Turn "+(fight.turn+1)+"/"+fight.order.length+" · "+(current?.name||"Unknown");
  $("#lcTime").textContent="Completed rounds: "+Math.max(0,fight.round-1)+" · Approximate elapsed combat time: "+Math.max(0,fight.round-1)*6+" seconds. Expedition clock is separate.";
 }
}
// why "Roll initiative and begin combat" is switched off, in words; empty when it can be pressed
function lcWhy(tokens,unticked){
 if(!tokens)return "The buttons are off: there are no tokens in this room yet. Place the heroes and monsters first.";
 if(unticked)return "The buttons are off until all three steps above are ticked ("+unticked+" still to tick). They are reminders: tick each one when you have done it.";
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
$("#lcAsk").onclick=()=>{
 if(lcFight()?.order?.length||!lcFields.every(id=>$("#"+id).checked))return;
 lcAction("initAsk",$("#lcAsk"));
};
$("#lcNext").onclick=()=>lcAction("initNext",$("#lcNext"));
$("#lcEnd").onclick=async()=>{
 if(!isDM()||!confirm("End the fight in this room? Rewards and campaign clock remain separate."))return;
 const action=endCombatAction(viewMap()); // also offers to take the defeated monsters off the map
 lcPrep.delete(viewMap());for(const id of lcFields)$("#"+id).checked=false;
 await lcAction("initEnd",$("#lcEnd"),action);
};
// ----- after the fight: a short checklist, each step marked from the game state (Expedition.afterFight) -----
// In the lair on screen: 1 end the fight, 2 the Essence, 3 send the group back, 4 next round. In any other room, once a lair
// was fought in this round: one line per lair, the Essence ticks and step 4.
let afterKey="";
const afMark=done=>'<span class="af-mark '+(done?"ok":"")+'">'+(done?"✓ done":"○ to do")+'</span>';
function afBottleRow(){return typeof roomCheckRows==="function"?roomCheckRows().findIndex(r=>/essence/i.test(r.label)):-1;}
function afEssence(l){
 if(!l.essence)return '<small>This lair has no Essence listed. Follow the lair note.</small>';
 return '<label><input type="checkbox" data-af-ess="'+esc(l.essence)+'" '+(l.essenceDone?"checked":"")+'> '+esc(l.essence)+' is bottled</label>';
}
function renderAfterFight(af){
 const box=$("#afterFight");
 const key=JSON.stringify([af,viewMap(),afBottleRow()>=0]);
 if(key===afterKey)return;
 afterKey=key;
 if(!af){box.innerHTML='<p class="hint">After the fight a short checklist appears here: end the fight, the Essence, send the group back, next round.</p>';return;}
 const l=af.here,bottle=afBottleRow()>=0?'<button class="mini" data-af="bottle" title="Fills in the roll request below for the room you are viewing. Pick the hero who rolls.">Bottle the Essence check</button>':"";
 const next='<div class="af-step">'+afMark(false).replace("○ to do",af.ready?"● ready":"○ not yet")+' <b>'+(l?"4. ":"")+'All groups back: next round</b><br>'+
  (af.ready?'<button class="mini enc" data-af="next">Next round (clock strikes)</button>':'<small>'+(af.waiting.length?"Still busy: "+af.waiting.map(esc).join(", ")+".":"The last round is played.")+'</small>')+'</div>';
 let h='<h4>After the fight</h4>';
 if(l){
  h+='<div class="af-step">'+afMark(l.fightOver)+' <b>1. End the fight</b><br>'+(l.fightOver?"":'<button class="mini" data-af="end">End the fight</button> ')+
   (l.defeated?'<button class="mini" data-af="clear">Remove defeated ('+l.defeated+')</button>':"")+'</div>'+
   '<div class="af-step">'+afMark(l.essenceDone)+' <b>2. The Essence appears</b><br><small>The lair note says who rolls to bottle it, and where. Tick it once it is bottled.</small><br>'+bottle+' '+afEssence(l)+'</div>'+
   '<div class="af-step">'+afMark(l.back)+' <b>3. Send the group back'+(af.hall?" to "+esc(af.hall.name):"")+'</b><br>'+
   (l.back?(af.hall?'<button class="mini" data-af="hall">Go to '+esc(af.hall.name)+'</button>':""):af.hall?'<button class="mini enc" data-af="back">Send back: '+l.heroes.map(x=>esc(x.name)).join(", ")+'</button>':"")+'</div>'+next;
 } else {
  h+=af.lairs.map(x=>'<div class="af-step"><b>'+esc(x.name)+'</b> <button class="mini" data-af-go="'+esc(x.map)+'">Go there</button><br><small>Fight: '+(x.fightOver?"over":"still running")+' · Group: '+(x.back?"back":"still inside ("+x.heroes.map(y=>esc(y.name)).join(", ")+")")+'</small><br>'+afEssence(x)+'</div>').join("")+
   (bottle?'<div class="af-step">'+bottle+'</div>':"")+next;
 }
 box.innerHTML=h;
}
$("#afterFight").addEventListener("click",e=>{
 if(!isDM())return;
 const a=e.target.dataset.af,go=e.target.dataset.afGo,af=Expedition.afterFight(state,catalog,viewMap());
 if(go)return jumpTo(go);
 if(!a||!af)return;
 if(a==="end"){if(confirm("End the fight in this room?"))send(endCombatAction(viewMap()));return;}
 if(a==="clear")return $("#removeDefeated").onclick();
 if(a==="hall"&&af.hall)return jumpTo(af.hall.url);
 // the existing move, for exactly the heroes who are in this lair
 if(a==="back"&&af.here&&af.hall){for(const h of af.here.heroes)send({type:"room",id:h.id,url:af.hall.url});return;}
 if(a==="next"&&af.ready)return send({type:"campaign",round:((state.campaign||{}).round||0)+1,announce:true});
 if(a==="bottle"){
  const i=afBottleRow();if(i<0)return;
  $("#roomCheckPick").value=String(i);$("#roomCheckPick").onchange();$("#roomCheckUse").onclick();
  $("#roomCheckPanel").open=true;$("#encounterControls details").open=true;$("#encounterControls").scrollIntoView({block:"start"});
 }
});
$("#afterFight").addEventListener("change",e=>{
 const ess=e.target.dataset.afEss;if(!isDM()||ess===undefined)return;
 const set=new Set((state.campaign||{}).essences||[]);e.target.checked?set.add(ess):set.delete(ess);
 send({type:"campaign",essences:[...set]});
});
