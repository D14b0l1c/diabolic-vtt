// Encounter controls use the current room and server-owned roll requests.
function encounterOptions(el,rows){
 const old=el.value;
 const values=JSON.stringify(rows);
 if(el.dataset.options===values)return;
 el.dataset.options=values;
 el.replaceChildren(...rows.map(([value,label])=>new Option(label,value)));
 if(rows.some(([v])=>v===old))el.value=old;
}
function encounterBonus(){
 const sh=(state.sheets||[]).find(s=>s.id===$("#encounterHero").value);
 if(!sh)return;
 const ability=$("#encounterAbility").value, kind=$("#encounterKind").value;
 const skill=$("#encounterSkill").value;
 const pb=2+Math.floor((sh.level-1)/4);
 $("#encounterBonus").value=Math.floor(((sh.abil?.[ability]??10)-10)/2)+pb*(kind==="save"?Number(!!sh.saves?.[ability]):(skill?Number(sh.skills?.[skill]||0):0));
}
async function encounterSend(action,button){
 if(button)button.disabled=true;
 try {
  const r=await send(action);
  if(!r.ok)throw Error("Request rejected; verify target and current room.");
  if(isDM())$("#encounterStatus").textContent="Action accepted.";
 }catch(e){
  if(isDM())$("#encounterStatus").textContent=e.message;
  else alert(e.message);
 }finally{if(button)button.disabled=false;}
}
let encounterSeen=0;
function renderEncounterControls(){
 const records=state.encounterRolls||[];
 const playerBox=$("#encounterRequests");
 if(!isDM()){
  const roomRecords=records, scene=roomScene();
  playerBox.hidden=!(scene&&scene.player)&&!roomRecords.length;
  playerBox.replaceChildren();
  if(roomRecords.length>encounterSeen&&typeof toast==="function")toast("The DM asks you to roll!","good");
  encounterSeen=roomRecords.length;
  if(scene&&scene.player){
   const heading=document.createElement("h3");heading.textContent=scene.title;playerBox.append(heading);
   const intro=document.createElement("p");intro.textContent=scene.player;playerBox.append(intro);
  }
  for(const r of roomRecords){
   const row=document.createElement("div");
   row.className="enc-ask";
   const txt=document.createElement("div");txt.innerHTML="<b>The DM asks you to roll</b>";
   const hn=(state.sheets||[]).find(s=>s.id===r.sheetId)?.name;const what=document.createElement("div");what.textContent=(hn?hn+": ":"")+r.label+(r.adv?" ("+(r.adv==="adv"?"advantage":"disadvantage")+")":"");
   txt.append(what);const dice=document.createElement("small");dice.textContent="Roll: "+r.expr;txt.append(dice);row.append(txt);
   const b=document.createElement("button");b.textContent="Roll";b.className="mh-big go";
   b.onclick=()=>encounterSend({type:"encounterRespond",id:r.id},b);
   row.append(b);playerBox.append(row);
  }
  return;
 }
 playerBox.hidden=true;
 const room=viewMap(), map=catalog.maps.find(m=>m.url===room);
 renderRoomChecks();
 const heroes=SheetRoles.heroes(state.sheets).filter(s=>s.room===room);
 const tokens=(state.tokens||[]).filter(t=>t.map===room&&!t.sheetId&&Number.isFinite(t.hp));
 $("#encounterRoom").textContent=map?.name||"No room selected";
 const L=state.campaign?.L||1;
 $("#encounterDC").textContent="Encounter level "+L+(state.campaign?.lockL?" (locked)":"");
 const oldHero=$("#encounterHero").value;
 encounterOptions($("#encounterHero"),heroes.map(s=>[s.id,s.name]));
 encounterOptions($("#encounterHPTarget"),[...heroes.map(s=>["sheet:"+s.id,s.name+" ("+s.hp+"/"+s.hpMax+" HP)"]),...tokens.map(t=>["token:"+t.id,t.name+" ("+t.hp+"/"+t.hpMax+" HP)"])]);
 if(oldHero!==$("#encounterHero").value)encounterBonus();
 const history=$("#encounterHistory");history.replaceChildren();
 for(const r of records.filter(x=>x.map===room).slice(-100).reverse()){
  const row=document.createElement("p");
  row.textContent=r.name+" — "+r.label+" | "+r.expr+" | DC "+r.dc+" | "+(r.status==="rolled"?r.result.total+" — "+(r.success?"Success":"Failure"):r.status);
  if(r.status==="pending"){
   for(const [type,label] of [["encounterRespond","Roll as DM"],["encounterCancel","Cancel"]]){
    const b=document.createElement("button");b.className="mini";b.textContent=label;
    b.onclick=()=>encounterSend({type,id:r.id},b);row.append(" ",b);
   }
  }
  history.append(row);
 }
 // this campaign's scaled difficulties for the locked encounter level: tap one to fill in the DC
 renderRoomScene(map,L);
 const quick=$("#encounterQuick"),key=String(L);
 if(quick.dataset.l!==key&&typeof Scaling!=="undefined"&&Scaling.traps){
  quick.dataset.l=key;
  quick.innerHTML='<div class="enc-quick">'+Scaling.traps(L).map(t=>'<span><button class="mini" data-dc="'+t.dc+'" data-name="'+t.name+'">'+t.name+' DC '+t.dc+'</button><button class="r" data-expr="'+t.dmg+'" data-label="'+t.name+' trap damage">'+t.dmg+'</button></span>').join("")+'</div><p class="hint">Trap and hazard difficulty for level '+L+'. Tap a DC to use it, or the dice to roll the damage on a failure. A room note that names its own DC or damage wins.</p>';
 }
}
$("#encounterQuick").addEventListener("click",e=>{
 const t=e.target;
 if(t.dataset.dc){$("#encounterTargetDC").value=t.dataset.dc;if(!$("#encounterLabel").value)$("#encounterLabel").placeholder=t.dataset.name+" trap or check";}
 if(t.dataset.expr)send({type:"roll",expr:t.dataset.expr,label:t.dataset.label,secret:true});
});
encounterOptions($("#encounterSkill"),[["","No skill"],...SKILLS.map(([name])=>[name,name])]);
for(const k of ["encounterHero","encounterAbility","encounterSkill","encounterKind"])$("#"+k).onchange=encounterBonus;
$("#encounterRequest").onclick=()=>encounterSend({type:"encounterRequest",map:viewMap(),sheetId:$("#encounterHero").value,dc:Number($("#encounterTargetDC").value),bonus:Number($("#encounterBonus").value),adv:$("#encounterAdv").value,label:$("#encounterLabel").value||($("#encounterAbility").value.toUpperCase()+" "+$("#encounterKind").value)},$("#encounterRequest"));
for(const [id,mode] of [["encounterDamage","damage"],["encounterHeal","heal"]]){
 $("#"+id).onclick=()=>{
  const [kind,target]=($("#encounterHPTarget").value||"").split(":");
  const amount=Number($("#encounterAmount").value);
  if(!target||!Number.isInteger(amount)||amount<1||amount>999)return;
  if(!confirm("Apply "+amount+" "+mode+" after all defenses and other modifiers?"))return;
  encounterSend({type:"encounterHP",map:viewMap(),[kind==="sheet"?"sheetId":"tokenId"]:target,mode,amount},$("#"+id));
 };
}
$("#encounterMonster").onclick=()=>{
 const map=catalog.maps.find(m=>m.url===viewMap());
 const m=catalog.monsters.find(m=>m.lair===map?.note);
 if(!m){$("#encounterStatus").textContent="No room-linked profile; choose a monster from Map.";return;}
 $("#monsters").value=m.name;$("#monsters").dispatchEvent(new Event("change"));
};

// Room scenes are optional campaign data (content/room-scenes.json): a short player-facing line, a DM summary,
// dice the room's own traps and twists use, and where arriving heroes stand. Nothing about a room is hardcoded here.
let roomScenePack=null, roomSceneLoad="idle";
function loadRoomScenes(){
 if(roomSceneLoad!=="idle")return;
 roomSceneLoad="loading";
 fetch("/content/content/room-scenes.json").then(r=>r.ok?r.json():null).then(p=>{
  if(p&&p.version===1&&p.rooms&&typeof p.rooms==="object")roomScenePack=p;
  roomSceneLoad="ready";
 }).catch(()=>{roomSceneLoad="ready";}).finally(()=>renderEncounterControls());
}
function roomScene(){
 loadRoomScenes();
 const m=(catalog.maps||[]).find(m=>m.url===viewMap());
 const s=m&&roomScenePack&&Object.hasOwn(roomScenePack.rooms,m.name)?roomScenePack.rooms[m.name]:null;
 return s?{...s,title:m.name.replace(/^\d+\s+/,"")}:null;
}
function renderRoomScene(map,L){
 let box=$("#roomSceneBox");
 if(!box){box=document.createElement("section");box.id="roomSceneBox";$("#encounterQuick").after(box);}
 const s=roomScene();
 box.hidden=!s;
 if(!s)return;
 const repeat=(state.visits?.[map.name]?.count||0)>1;
 const key=map.name+":"+L+":"+repeat;
 if(box.dataset.key===key)return;
 box.dataset.key=key;box.replaceChildren();
 const H=Math.ceil(L/2);
 const scaleDice=(text,showOriginal=false)=>String(text).replace(/\bH\s*d(\d+)\b/gi,(original,d)=>showOriginal?original+" ("+H+"d"+d+")":H+"d"+d);
 const add=(tag,text,cls)=>{const el=document.createElement(tag);el.textContent=text;if(cls)el.className=cls;box.append(el);return el;};
 add("h4",s.title+": this room at a glance");
 if(s.player)add("p","Players see: "+s.player);
 if(s.dm)add("p",scaleDice(s.dm,true));
 if(repeat)add("p","Repeat visit: familiar trap checks have advantage, and the repeat-only trap applies.","hint");
 for(const r of s.rolls||[]){
  if(r.repeat&&!repeat)continue;
  const expr=scaleDice(r.dice);
  if(!/^\d+d\d+([+-]\d+)?$/.test(expr))continue;
  const b=add("button",r.label+" · "+expr,"mini");
  b.onclick=()=>send({type:"roll",expr,label:r.label,secret:true});box.append(" ");
 }
 add("p","Checks and saves for this room are under Room-specific checks. Monster attacks and powers are under Monster combat.","hint");
}
