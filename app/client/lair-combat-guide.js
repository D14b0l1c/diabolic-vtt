// Room-local preparation checklist and live initiative guidance.
// Checklist is advisory; the existing initiative tracker owns combat state.
const lcPrep=new Map();
let lcView=null;
const lcFields=["lcSurprise","lcPosition","lcReady"];
function lcRoom(){return (catalog.maps||[]).find(m=>m.url===viewMap());}
function lcFight(){return state.init?.[viewMap()];}
// Is the room on screen guided by its monsters and events (fight-guide.js) rather than as one of the campaign's lair groups?
function lcRoomMode(){return typeof FightGuide==="object"&&FightGuide.mode(catalog,state,viewMap())==="room";}
function lcOn(name){return typeof CampaignFeatures!=="object"||CampaignFeatures.on(catalog,name);}
function renderLairCombatGuide(){
 if(!isDM())return;
 const room=lcRoom(), panel=$("#lairCombatGuide");
 const linked=room&&(catalog.monsters||[]).some(m=>m.lair&&m.lair===room.note);
 if(typeof FightGuide==="object")lcNoLairs();
 if(lcRoomMode())return renderRoomFight(room,panel);
 // in a lair, while its fight runs: what counts as winning it (the lair note's "victory")
 const lairMon=room&&(catalog.monsters||[]).find(m=>!m.villain&&m.lair&&m.lair===room.note);
 lcRoomParts(null,lcFight()?.order?.length&&lairMon?afWon(lairMon.victory):"");
 const after=Expedition.afterFight(state,catalog,viewMap());
 panel.hidden=!room||(!linked&&!lcFight()&&!after);if(panel.hidden)return;
 const key=room.url, fight=lcFight(), active=!!fight?.order?.length;
 renderAfterFight(after);
 lcOpenRoom(room);
 // after a fight has ended here, "1. Before combat" stays away until the group has left the lair
 $("#lcSetup").hidden=active||!linked||!!(after&&after.here&&after.here.fightOver&&!after.here.back);$("#lcBattle").hidden=!active;
 const here=(state.tokens||[]).filter(t=>t.map===key),count=here.length;
 // a lair whose monsters are not on the map yet: a fight started now would have nobody to fight, and the checklist would count it as fought
 const empty=count>0&&!here.some(t=>t.kind!=="player"&&t.kind!=="npc");
 $("#lcStart").disabled=$("#lcAsk").disabled=!count||empty||!lcFields.every(id=>$("#"+id).checked);
 $("#lcWhy").textContent=active?"":empty?"The buttons are off: no monster is on this map yet. Press Build the encounter in the Campaign tracker above, or place them from the Tokens tab.":lcWhy(count,lcFields.filter(id=>!$("#"+id).checked).length);
 lcTurn(fight,active);
}
// the ticks of the room that came on screen, and its name
function lcOpenRoom(room){
 if(lcView!==room.url){lcView=room.url;for(const id of lcFields)$("#"+id).checked=!!lcPrep.get(room.url)?.[id];$("#lcStatus").textContent="";}
 $("#lcRoom").textContent=room.name;
}
// "2. Current turn": whose turn it is, or whose initiative roll is still missing
function lcTurn(fight,active){
 $("#lcNext").hidden=!!fight?.waiting;
 if(active){
  const current=fight.order[fight.turn], missing=fight.order.filter(o=>o.pending).map(o=>o.name);
  $("#lcCurrent").textContent=fight.waiting?"Waiting for initiative rolls: "+missing.join(", ")+". Each player taps Roll initiative; use \"Roll for those still waiting\" above the map for anyone who is missing.":"Round "+fight.round+" · Turn "+(fight.turn+1)+"/"+fight.order.length+" · "+(current?.name||"Unknown");
  $("#lcTime").textContent="Completed rounds: "+Math.max(0,fight.round-1)+" · Approximate elapsed combat time: "+Math.max(0,fight.round-1)*6+" seconds."+(lcOn("campaignClock")?" Expedition clock is separate.":"");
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
 if(!isDM()||!confirm("End the fight in this room? Rewards "+(lcOn("campaignClock")?"and campaign clock ":"")+"remain separate."))return;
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
 if(!lcOn("essence"))return "";
 if(!l.essence)return '<small>This lair has no Essence listed. Follow the lair note.</small>';
 return '<label><input type="checkbox" data-af-ess="'+esc(l.essence)+'" '+(l.essenceDone?"checked":"")+'> '+esc(l.essence)+' is bottled</label>';
}
// what counts as winning this fight when not every monster is down (a lair note's "victory", an event's "victory")
const afWon=v=>v?'<p class="lc-line af-won"><b>Won when:</b> '+esc(v)+'</p>':"";
function renderAfterFight(af){
 const box=$("#afterFight");
 const key=JSON.stringify([af,viewMap(),afBottleRow()>=0]);
 if(key===afterKey)return;
 afterKey=key;
 if(!af){box.innerHTML='<p class="hint">After the fight a short checklist appears here: end the fight, '+(lcOn("essence")?"the Essence, ":"")+'send the group back, next round.</p>';return;}
 const ess=lcOn("essence"),l=af.here,bottle=ess&&afBottleRow()>=0?'<button class="mini" data-af="bottle" title="Fills in the roll request below for the room you are viewing. Pick the hero who rolls.">Bottle the Essence check</button>':"";
 const next='<div class="af-step">'+afMark(false).replace("○ to do",af.ready?"● ready":"○ not yet")+' <b>'+(l?(ess?"4. ":"3. "):"")+'All groups back: next round</b><br>'+
  (af.ready?'<button class="mini enc" data-af="next">Next round (clock strikes)</button>':'<small>'+(af.waiting.length?"Still busy: "+af.waiting.map(esc).join(", ")+".":"The last round is played.")+'</small>')+'</div>';
 let h='<h4>After the fight</h4>';
 if(l){
  h+='<div class="af-step">'+afMark(l.fightOver)+' <b>1. End the fight</b><br>'+afWon(l.victory)+(l.fightOver?"":'<button class="mini" data-af="end">End the fight</button> ')+
   (l.defeated?'<button class="mini" data-af="clear">Remove defeated ('+l.defeated+')</button>':"")+'</div>'+
   (ess?'<div class="af-step">'+afMark(l.essenceDone)+' <b>2. The Essence appears</b><br><small>The lair note says who rolls to bottle it, and where. Tick it once it is bottled.</small><br>'+bottle+' '+afEssence(l)+'</div>':"")+
   '<div class="af-step">'+afMark(l.back)+' <b>'+(ess?3:2)+'. Send the group back'+(af.hall?" to "+esc(af.hall.name):"")+'</b><br>'+
   (l.back?(af.hall?'<button class="mini" data-af="hall">Go to '+esc(af.hall.name)+'</button>':""):af.hall?'<button class="mini enc" data-af="back">Send back: '+l.heroes.map(x=>esc(x.name)).join(", ")+'</button>':"")+'</div>'+next;
 } else {
  h+=af.lairs.map(x=>'<div class="af-step"><b>'+esc(x.name)+'</b> <button class="mini" data-af-go="'+esc(x.map)+'">Go there</button><br><small>Fight: '+(x.fightOver?"over":"still running")+' · Group: '+(x.back?"back":"still inside ("+x.heroes.map(y=>esc(y.name)).join(", ")+")")+'</small><br>'+afEssence(x)+'</div>').join("")+
   (bottle?'<div class="af-step">'+bottle+'</div>':"")+next;
 }
 box.innerHTML=h;
}
$("#afterFight").addEventListener("click",e=>{
 if(!isDM())return;
 if(lcRoomMode())return roomFightClick(e.target.dataset);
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
// ----- a room of a campaign without lair groups: the same steps from its monsters and events (FightGuide.room) -----
// Which events and creatures a room's fight was about, kept while it runs: the defeated monsters may be off the map when the
// checklist needs them. Per browser tab, so a reload in the middle keeps it.
const lcFoughtKey=()=>"dvtt-last-fights"+(typeof game==="object"&&game&&game.id?":"+game.id:"");
function lcFought(){try{return JSON.parse(sessionStorage.getItem(lcFoughtKey()))||{};}catch{return {};}}
function lcKeepFight(url,plan){
 const all=lcFought(),old=all[url]||{names:[],events:[]},start=lcFight()?.encounter??null,same=old.start===start;
 const add=(a,b)=>[...new Set([...(same?a:[]),...b])];
 const now={start,names:add(old.names,plan.foes.flatMap(f=>[f.creature,f.name])),events:add(old.events,plan.here.map(e=>e.id))};
 if(JSON.stringify(now)===JSON.stringify(old))return now;
 try{sessionStorage.setItem(lcFoughtKey(),JSON.stringify({...all,[url]:now}));}catch{}
 return now;
}
const lcEventButton=(e,words)=>'<button type="button" class="mini" data-fg-event="'+esc(e.id)+'">'+esc(words||e.title)+'</button>';
const lcNoteLink=(url,words)=>'<a class="wl" href="'+esc(url)+'" data-note="'+esc(url)+'">'+esc(words)+'</a>';
// "On this map", the event the fight belongs to and what to do with hidden monsters, above the three ticks of "Before combat"
function lcPlanHtml(p){
 const foes=p.foes.map(f=>'<li>'+(f.note?lcNoteLink(f.note,f.name):esc(f.name))+(f.count>1?" × "+f.count:"")+(f.hidden?' <small>('+(f.hidden===f.count?"hidden":f.hidden+" hidden")+')</small>':"")+'</li>').join("");
 const fight=e=>'<div class="af-step"><b>'+esc(e.title)+'</b>'+(e.status==="resolved"?' <small>(resolved)</small>':"")+(e.trigger?'<p class="lc-line"><b>It starts when:</b> '+esc(e.trigger)+'</p>':"")+
  e.encounters.map(x=>'<p class="lc-line">'+(x.name===e.title?"":'<b>'+esc(x.name)+':</b> ')+(new Set(x.sizes.map(z=>z.creatures)).size===1?[{size:"Any party size",creatures:x.sizes[0].creatures}]:x.sizes).map(z=>z.fits?'<b>'+esc(z.size)+': '+esc(z.creatures)+' (your party)</b>':esc(z.size)+': '+esc(z.creatures)).join(" · ")+'</p>').join("")+
  lcEventButton(e,"Open this event")+'</div>';
 return (foes?'<p class="lc-line"><b>Monsters on this map:</b></p><ul class="lc-foes">'+foes+'</ul>':'<p class="lc-line">No monster is on this map yet. If a fight starts here, place its monsters from the Tokens tab.</p>')+
  (p.hidden?'<p class="hint">Hidden monsters are yours alone. Take off the map any that this party does not meet: everything on it rolls initiative (right-click its token, or press and hold it on a touch screen, then Remove). When the heroes notice a hidden one, click its token, then Reveal to players.</p>':"")+
  p.here.map(fight).join("")+
  (p.area.length?'<details class="af-step"'+(p.here.length?"":" open")+'><summary>'+(p.here.length?"Other fights of this area":"Fights of this area")+'</summary>'+p.area.map(e=>lcEventButton(e,(e.status==="resolved"?"✓ ":"")+e.title)).join(" ")+'</details>':"")+
  (p.note?'<p class="lc-line"><button type="button" class="mini" data-fg="note">Read this room\'s note</button></p>':"");
}
// "Won when" for each of these events that says it, under its title when there is more than one
const lcWonHtml=evs=>{const w=evs.filter(e=>e.victory);return w.length===1&&evs.length===1?afWon(w[0].victory):w.map(e=>'<p class="lc-line af-won"><b>'+esc(e.title)+', won when:</b> '+esc(e.victory)+'</p>').join("");};
const lcNextHtml=p=>p.next.length?'<p class="lc-line"><b>Next in this area\'s events:</b></p>'+p.next.map(e=>lcEventButton(e)).join(" "):"";
// The parts only such a room has: emptied when a lair comes on screen. Redrawn only when their words change.
const lcDrawn={};
function lcRoomParts(p,lairWon=""){
 for(const [id,html] of [["lcPlan",p?lcPlanHtml(p):""],["lcFight",p?lcWonHtml(p.here)+p.here.map(e=>lcEventButton(e,"Open this event: "+e.title)).join(" ")+lcNextHtml(p):lairWon]]){
  if((lcDrawn[id]||"")===html)continue;
  lcDrawn[id]=html;$("#"+id).innerHTML=html;$("#"+id).hidden=!html;
 }
}
let lcAgain=""; // the room whose next fight the DM is preparing while the last one's checklist is still up
function renderRoomFight(room,panel){
 const fight=lcFight(),active=!!fight?.order?.length;
 let kept=lcFought()[viewMap()];
 if(active&&kept&&kept.start!==(fight.encounter??null))kept=undefined; // the record of an earlier fight here
 let p=room&&FightGuide.room(catalog,state,viewMap(),kept);
 if(p&&active){kept=lcKeepFight(viewMap(),p);p=FightGuide.room(catalog,state,viewMap(),kept);}
 panel.hidden=!p||(!p.setup&&!active&&!p.after);if(panel.hidden){lcRoomParts(null);return;}
 lcOpenRoom(room);
 if(active)lcAgain="";
 // monsters left after a fight: "After the fight" first, and "Before combat" again when the DM asks for it
 $("#lcSetup").hidden=active||!p.setup||!!(p.after&&lcAgain!==viewMap());$("#lcBattle").hidden=!active;
 lcRoomParts(p);
 $("#lcStart").disabled=$("#lcAsk").disabled=!p.tokens||!lcFields.every(id=>$("#"+id).checked);
 $("#lcWhy").textContent=active?"":lcWhy(p.tokens,lcFields.filter(id=>!$("#"+id).checked).length);
 lcTurn(fight,active);
 renderAfterRoom(p);
}
// "After the fight" in such a room: end it, look after the heroes, the reward and what to record, and where the story goes on
function renderAfterRoom(p){
 const a=p.after,key=JSON.stringify(["room",viewMap(),a,p.note]);
 if(key===afterKey)return;
 afterKey=key;
 const box=$("#afterFight");
 if(!a){box.innerHTML='<p class="hint">After the fight a short checklist appears here: end the fight, look after the heroes, the reward, what comes next.</p>';return;}
 let n=1;const step=(mark,title,body)=>'<div class="af-step">'+mark+' <b>'+(n++)+'. '+title+'</b><br>'+body+'</div>';
 let h='<h4>After the fight</h4>'+step(afMark(a.fightOver),"End the fight",lcWonHtml(a.events)+(a.fightOver?"":'<button type="button" class="mini" data-af="end">End the fight</button> ')+
   (a.defeated?'<button type="button" class="mini" data-af="clear">Remove defeated ('+a.defeated+')</button>':"")+
   (a.fightOver&&a.standing?'<small>'+a.standing+(a.standing>1?" monsters are":" monster is")+' still on this map. Take off the map what has no part in the story any more: right-click the token (touch: press and hold), then Remove.</small> <button type="button" class="mini" data-fg="again">Prepare another fight here</button>':""))+
  step(afMark(a.fightOver&&!a.hurt.length),"Look after the heroes",(a.hurt.length?'<small>'+a.hurt.map(s=>esc(s.name)+(s.hp<=0?" is down":"")+" ("+s.hp+"/"+s.hpMax+")").join(", ")+'.</small><br>':'<small>'+(a.heroes.length?"Every hero here is at full health.":"No hero is in this room.")+'</small><br>')+
   '<button type="button" class="mini" data-af="heal">Damage and healing</button> <small>Say whether they can rest here.</small>');
 const told=a.events.map(e=>'<div class="lc-event"><b>'+esc(e.title)+'</b>'+(e.reward?'<p class="lc-line"><b>Reward:</b> '+esc(e.reward)+'</p>':"")+(e.record?'<p class="lc-line"><b>Write down:</b> '+esc(e.record)+'</p>':"")+
   lcEventButton(e,"Open this event")+' '+(e.status==="resolved"?'<small>Marked resolved.</small>':'<button type="button" class="mini" data-fg-done="'+esc(e.id)+'">Mark resolved</button>'+(e.fights>1?' <small>It has '+e.fights+' fights: mark it when the last one is over.</small>':""))+'</div>').join("");
 h+=step(a.events.length||a.essence?afMark(!a.open):"","The reward and what to write down",(told||'<small>The room\'s note and the monster\'s page say what the heroes win or find.</small> ')+(a.essence?afEssence(a.essence):"")+
   (p.note?'<button type="button" class="mini" data-fg="note">Read this room\'s note</button>':""));
 h+=step("","What comes next",lcNextHtml(a)+'<p class="lc-line"><small>To move on, choose the next map in the Map tab, then press Send all heroes here.</small></p><button type="button" class="mini" data-af="map">Open the Map tab</button>');
 box.innerHTML=h;
}
function roomFightClick(d){
 if(d.fgEvent!==undefined)return typeof AreaEventsPanel==="object"?AreaEventsPanel.open(d.fgEvent):undefined;
 if(d.fgDone!==undefined)return send({type:"areaEvent",event:d.fgDone,status:"resolved"});
 if(d.fg==="note")return $("#roomNotes").parentElement.scrollIntoView({block:"start"});
 if(d.fg==="again"){lcAgain=viewMap();renderLairCombatGuide();$("#lairCombatGuide").scrollIntoView({block:"start"});return;}
 if(d.af==="end"){if(lcFight())$("#lcEnd").onclick();return;}
 if(d.af==="clear")return $("#removeDefeated").onclick();
 if(d.af==="heal"){ // at the healing itself, with the hero who needs it most already chosen
  const p=FightGuide.room(catalog,state,viewMap(),lcFought()[viewMap()]),worst=[...(p&&p.after?p.after.hurt:[])].sort((a,b)=>a.hp/a.hpMax-b.hp/b.hpMax)[0];
  if(worst)$("#encounterHPTarget").value="sheet:"+worst.id;
  return UiNav.openScene("encounterHPBox");
 }
 if(d.af==="map"){showTab("map");if(phone())drawer(true);}
}
for(const id of ["lcPlan","lcFight"])$("#"+id).onclick=e=>{if(isDM())roomFightClick(e.target.dataset||{});};
// A campaign without a single lair: nothing can be sent into one, so the Groups box says how its heroes move instead.
let lcNone=false;
function lcNoLairs(){
 const none=!FightGuide.hasLairs(catalog);
 if(!none){if(lcNone)$("#lairGroupCreate").hidden=false;lcNone=false;return;}
 lcNone=true;
 $("#lairGroupCreate").hidden=true;
 $("#lairGroupContext").textContent="This campaign has no lair groups. To move the party, choose the map in the Map tab, then press Send all heroes here."+(lcOn("splitParty")?" A group: give its heroes a group number and send it under Send a group in the Campaign tracker. One hero alone: the room list on their card in the Characters tab.":"");
 $("#dmStart").textContent="Start here: 1. wait for players to make heroes · 2. read 'This room' below"+(catalog.areaEvents?" and open its first event under Events":"")+" · 3. when a fight is near, follow 'Run this encounter'.";
}
