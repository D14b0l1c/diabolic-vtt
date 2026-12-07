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
  const hero=playing();
  const roomRecords=records.filter(r=>r.sheetId===hero?.id);
  const vampire=catalog.maps.find(m=>m.url===viewMap())?.name==="01 Vampire Lair";
  const werewolf=catalog.maps.find(m=>m.url===viewMap())?.name==="02 Werewolf Hunting Grounds";
  playerBox.hidden=!vampire&&!werewolf&&!roomRecords.length;
  playerBox.replaceChildren();
  if(roomRecords.length>encounterSeen&&typeof toast==="function")toast("The DM asks you to roll!","good");
  encounterSeen=roomRecords.length;
  if(vampire){
   const heading=document.createElement("h3");heading.textContent="Vampire Lair";playerBox.append(heading);
   const intro=document.createElement("p");intro.textContent="A faint waltz echoes through the chamber. Candlelight illuminates an ornate banquet table. Tell the DM what you want to investigate, touch or attempt.";playerBox.append(intro);
  }
  if(werewolf){
   const heading=document.createElement("h3");heading.textContent="Werewolf Hunting Grounds";playerBox.append(heading);
   const intro=document.createElement("p");intro.textContent="A moonlit clearing surrounds a wooden hunting lodge. Bloodstained grass and scattered debris lie ahead. Tell the DM whether you move quietly, investigate, hide, set a trap or explore.";playerBox.append(intro);
  }
  for(const r of roomRecords){
   const row=document.createElement("div");
   row.className="enc-ask";
   const txt=document.createElement("div");txt.innerHTML="<b>The DM asks you to roll</b>";
   const what=document.createElement("div");what.textContent=r.label+(r.adv?" ("+(r.adv==="adv"?"advantage":"disadvantage")+")":"");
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
 const heroes=(state.sheets||[]).filter(s=>s.room===room);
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
 renderVampireControls(map,L);
 renderWerewolfControls(map,L);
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

 // Map-specific DM presets. All checks use the existing room-scoped roll request.
 function renderVampireControls(map,L){
  let box=$("#vampireControls");
  if(!box){box=document.createElement("section");box.id="vampireControls";$("#encounterQuick").after(box);}
  const active=map?.name==="01 Vampire Lair";
  box.hidden=!active;
  if(!active)return;
  const repeat=(state.visits?.[map.name]?.count||0)>1;
  const key=L+":"+repeat;
  if(box.dataset.key===key)return;
  box.dataset.key=key;box.replaceChildren();
  const heading=document.createElement("h3");heading.textContent="Vampire Lair — DM runbook";box.append(heading);
  const note=document.createElement("p");note.textContent="South entrance; banquet in center; Blood Waltz north; coffins northwest and northeast. Use expedition dice once per group. Reveal vampires manually. Essence of Corruption after all required vampires are defeated.";box.append(note);
  const H=Math.ceil(L/2),medium=12+Math.floor(L/3),hard=14+Math.floor(L/2);
  const checks=[
   ["Blood Waltz — Acrobatics","dex","Acrobatics","check",medium,repeat],
   ["Blood Waltz — Performance","dex","Performance","check",medium,repeat],
   ["Observe the music","wis","Perception","check",medium,false],
   ["Essence of Corruption — bottling","wis","","save",15,false],
   ...(L>=3?[["Vampire Charm","wis","","save",10+Math.floor(L/2),false]]:[]),
   ...(repeat?[["Coffin Grasp","dex","","save",hard,false]]:[])
  ];
  for(const [label,ability,skill,kind,dc,adv] of checks){
   const b=document.createElement("button");b.className="mini";b.textContent=label+" · DC "+dc;
   b.onclick=()=>{
    $("#encounterKind").value=kind;$("#encounterAbility").value=ability;$("#encounterSkill").value=skill;
    $("#encounterTargetDC").value=dc;$("#encounterAdv").value=adv?"adv":"";$("#encounterLabel").value=label;encounterBonus();
   };box.append(b," ");
  }
  const p=document.createElement("p");p.textContent="Blood Waltz failure: necrotic damage and pull 10 ft. Sheet music AC 10 / 5 HP; destroy to end trap and award bonus Tricks-or-Treats roll. Coffin Grasp (repeat): half damage on successful save. Dawn Draught only when selected. Apply damage after defenses using existing HP controls.";box.append(p);
  const rolls=[["Blood Waltz",H+"d8"],["Dawn Draught",H+"d6"],["Sunlight weakness",H+"d10"],["Running water",H+"d10"],["Vampire attack","1d20+"+(3+H)],["Vampire normal damage",(1+Math.floor(L/4))+"d8+"+H],...(repeat?[["Coffin Grasp",H+"d10"]]:[])];
  for(const [label,expr] of rolls){
   const b=document.createElement("button");b.className="mini";b.textContent=label+" · "+expr;b.onclick=()=>send({type:"roll",expr,label,secret:true});box.append(b," ");
  }
 }

function renderWerewolfControls(map,L){
 let box=$("#werewolfControls");
 if(!box){box=document.createElement("section");box.id="werewolfControls";$("#encounterQuick").after(box);}
 box.hidden=map?.name!=="02 Werewolf Hunting Grounds";
 if(box.hidden)return;
 const repeat=(state.visits?.[map.name]?.count||0)>1;
 const key=L+":"+repeat;
 if(box.dataset.key===key)return;
 box.dataset.key=key;box.replaceChildren();
 const H=Math.ceil(L/2),medium=12+Math.floor(L/3),hard=14+Math.floor(L/2),easy=10+Math.floor(L/4),dc=10+Math.floor(L/2);
 const add=(tag,value)=>{const el=document.createElement(tag);el.textContent=value;box.append(el);};
 add("h3","Werewolf Hunting Grounds — DM runbook");
 add("p","South dirt path entry; northwest lodge clue; bloodstained clearing and surrounding trees. Each precombat round: move quietly or set a trap. Stealth failure: one werewolf rakes one hero and vanishes. Successful trap setup restrains one werewolf for one round at combat start. Bear trap: piercing damage and stuck until freed. Once per encounter, first surviving werewolf below half HP may retreat into accessible trees and return one round later.");
 add("p","Twists: 1–2 Full Moon (first attack per round advantage); 3–4 Lost Child's Mitten (easy Perception, one lure); 5–6 Hunt Is On (surround using existing monsters). Do not reroll committed expedition dice or add minions.");
 const checks=[
 ["Move quietly","dex","Stealth","check",medium,repeat],
 ["Set a hunting trap","wis","Survival","check",medium,repeat],
 ["Set a trap — Wisdom","wis","","check",medium,repeat],
 ["Track the werewolf","wis","Survival","check",medium,false],
 ["Search surroundings","wis","Perception","check",hard,repeat],
 ["Pull free","str","","check",medium,false],
 ["Investigate blood and remains","int","Investigation","check",medium,false],
 ["Search for mitten (twist only)","wis","Perception","check",easy,false],
 ["Search hunting lodge","int","Investigation","check",medium,false],
 ["Bottle Essence of Frenzy","wis","","save",15,false],
 ...(L>=7?[["Howl of Terror","wis","","save",dc,false]]:[]),
 ...(L>=9?[["Pounce","str","","save",dc,false]]:[]),
 ...(L>=10?[["Cursed Bite","con","","save",dc,false]]:[])
 ];
 for(const [label,ability,skill,kind,target,adv] of checks){
  const b=document.createElement("button");b.className="mini";b.textContent=label+" · DC "+target;
  b.onclick=()=>{$("#encounterKind").value=kind;$("#encounterAbility").value=ability;$("#encounterSkill").value=skill;$("#encounterTargetDC").value=target;$("#encounterAdv").value=adv?"adv":"";$("#encounterLabel").value=label;encounterBonus();};box.append(b," ");
 }
 add("p","Silver or fire suppresses regeneration; magical and silvered weapons bypass resistance at L6+. Resolve damage, restraint and other consequences manually. Stick distraction: werewolf Wisdom save DC 10. Award Essence only after all required monsters are defeated.");
 const rolls=[["Failed stealth — slashing",H+"d8"],["Bear trap — piercing",H+"d10"],["Werewolf attack","1d20+"+(3+H)],["Bite / Claws / Spear",(1+Math.floor(L/4))+"d8+"+H],...(L>=7?[["Howl recharge (6)","1d6"]]:[]),...(L>=13?[["Moon Frenzy recharge ("+(L>=20?"4–6":"5–6")+")","1d6"]]:[])];
 for(const [label,expr] of rolls){const b=document.createElement("button");b.className="mini";b.textContent=label+" · "+expr;b.onclick=()=>send({type:"roll",expr,label,secret:true});box.append(b," ");}
}
