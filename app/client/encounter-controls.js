// The hazard log uses the same request and response flow as the encounter panel.
function hazardSaveControls(row,info){
 const ability=document.createElement("select");ability.setAttribute("aria-label","Saving throw ability");
 for(const [value,label] of [["str","Strength"],["dex","Dexterity"],["con","Constitution"],["int","Intelligence"],["wis","Wisdom"],["cha","Charisma"]])ability.append(new Option(label,value));
 ability.value="dex";
 const dc=document.createElement("input");dc.type="number";dc.min="1";dc.max="40";dc.placeholder="DC (optional)";dc.setAttribute("aria-label","Optional difficulty class");
 const button=document.createElement("button");button.className="mini";button.textContent="Ask for save";button.disabled=!!info.used;
 const status=document.createElement("small");
 button.onclick=async()=>{
  if(!isDM())return;
  button.disabled=true;
  try{
   const r=await send({type:"encounterRequest",hazardId:info.id,ability:ability.value,dc:dc.value});
   if(!r.ok)throw Error(await refusalText(r));
   status.textContent=" Save requested.";
  }catch(e){status.textContent=" "+e.message;button.disabled=false;}
 };
 row.append(" ",ability," ",dc," ",button,status);
}
// A fall request (Phase 16B: a token dropped 10 feet or more off a sheer edge) in the DM's log: Apply rolls the falling damage on
// the server, takes it off the creature and lays it prone; Dismiss (it climbed down, or the DM rules otherwise) changes nothing.
function fallControls(row,info){
 const status=document.createElement("small");
 const buttons=[["Apply "+info.dice+"d6",true,"mini danger"],["Dismiss",false,"mini"]].map(([text,apply,cls])=>{
  const b=document.createElement("button");b.className=cls;b.textContent=text;b.disabled=!!info.used;
  b.onclick=async()=>{
   if(!isDM())return;
   for(const x of buttons)x.disabled=true;
   try{
    const r=await send({type:"fallResolve",fallId:info.id,apply});
    if(!r.ok)throw Error(await refusalText(r));
    const m=r.status===200?(await r.json()).message:"";status.textContent=" "+(m||"Done.");
   }catch(e){status.textContent=" "+e.message;for(const x of buttons)x.disabled=false;}
  };
  return b;
 });
 row.append(" ",...buttons,status);
 if(info.used)status.textContent=info.used==="applied"?" Applied.":" Dismissed.";
}
// Encounter controls use the current room and server-owned roll requests.
function encounterOptions(el,rows){
 const old=el.value;
 const values=JSON.stringify(rows);
 if(el.dataset.options===values)return;
 el.dataset.options=values;
 el.replaceChildren(...rows.map(([value,label])=>new Option(label,value)));
 if(rows.some(([v])=>v===old))el.value=old;
}
// The modifier of the request: the hero's own number, with what its items, auras and half proficiency add (HeroCues.checkBonus).
// onlyIfMoved: after an update, when the hero's number has changed and the DM has not typed another one over it.
let encounterBonusShown="";
function encounterBonus(onlyIfMoved){
 const sh=(state.sheets||[]).find(s=>s.id===$("#encounterHero").value);
 if(!sh)return;
 const bonus=String(HeroCues.checkBonus(sh,$("#encounterKind").value,$("#encounterAbility").value,$("#encounterSkill").value));
 if(onlyIfMoved===true&&(bonus===encounterBonusShown||String($("#encounterBonus").value)!==encounterBonusShown))return;
 $("#encounterBonus").value=encounterBonusShown=bonus;
}
async function encounterSend(action,button){
 if(button)button.disabled=true;
 try {
  const r=await send(action);
  if(!r.ok)throw Error("Request rejected; verify target and current room.");
  if(isDM())$("#encounterStatus").textContent="Action accepted.";
 }catch(e){
  if(isDM())$("#encounterStatus").textContent=e.message;
  else toast(e.message,"bad"); // never a dialog: it would stop the page in the middle of a fight
 }finally{if(button)button.disabled=false;}
}
const encounterSeen=new Set(); // the requests this screen has told its player about
function renderEncounterControls(){
 const records=state.encounterRolls||[];
 const playerBox=$("#encounterRequests");
 if(!isDM()){
  const roomRecords=records, scene=roomScene();
  playerBox.hidden=!(scene&&scene.player)&&!roomRecords.length;
  playerBox.replaceChildren();
  const fresh=roomRecords.filter(r=>!encounterSeen.has(r.id));
  for(const r of fresh)encounterSeen.add(r.id);
  if(fresh.length&&typeof toast==="function")toast("The DM asks you to roll: "+fresh.at(-1).label,"good");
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
 const heroes=SheetRoles.present(state.sheets).filter(s=>s.room===room);
 const tokens=(state.tokens||[]).filter(t=>t.map===room&&!t.sheetId&&Number.isFinite(t.hp));
 $("#encounterRoom").textContent=map?.name||"No room selected";
 const L=state.campaign?.L||1;
 $("#encounterDC").textContent="Encounter level "+L+(state.campaign?.lockL?" (locked)":"");
 const oldHero=$("#encounterHero").value;
 encounterOptions($("#encounterHero"),heroes.map(s=>[s.id,s.name]));
 encounterOptions($("#encounterHPTarget"),[...heroes.map(s=>["sheet:"+s.id,s.name+" ("+s.hp+"/"+s.hpMax+" HP)"]),...tokens.map(t=>["token:"+t.id,t.name+" ("+t.hp+"/"+t.hpMax+" HP)"])]);
 encounterBonus(oldHero===$("#encounterHero").value);
 const history=$("#encounterHistory");history.replaceChildren();
 for(const r of records.filter(x=>x.map===room).slice(-100).reverse()){
  const row=document.createElement("p");
  row.textContent=r.name+" — "+r.label+" | "+r.expr+" | "+(r.dc===null?"No DC":"DC "+r.dc)+" | "+(r.status==="rolled"?r.result.total+(r.dc===null?"": " — "+(r.success?"Success":"Failure")):r.status);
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
  quick.innerHTML='<div class="enc-quick">'+Scaling.traps(L).map(t=>'<span><button class="mini" data-dc="'+t.dc+'" data-name="'+t.name+'">'+t.name+' DC '+t.dc+'</button><button class="r" data-expr="'+t.dmg+'" data-label="'+t.name+' trap damage" title="Roll the '+t.name.toLowerCase()+' trap damage: '+t.dmg+'">'+t.dmg+'</button></span>').join("")+'</div><p class="hint">Trap and hazard difficulty for level '+L+'. Tap a DC to use it, or the dice to roll the damage on a failure. A room note that names its own DC or damage wins.</p>';
 }
}
$("#encounterQuick").addEventListener("click",e=>{
 const t=e.target;
 if(t.dataset.dc){$("#encounterTargetDC").value=t.dataset.dc;if(!$("#encounterLabel").value)$("#encounterLabel").placeholder=t.dataset.name+" trap or check";}
 if(t.dataset.expr)send({type:"roll",expr:t.dataset.expr,label:t.dataset.label,secret:true});
});
encounterOptions($("#encounterSkill"),[["","No skill"],...SKILLS.map(([name])=>[name,name])]);
for(const k of ["encounterHero","encounterAbility","encounterSkill","encounterKind"])$("#"+k).onchange=()=>encounterBonus();
// what the player reads on the request when the DM types no purpose: "Dexterity (Stealth) check", "Wisdom saving throw"
function encounterAskLabel(){
 const ability=$("#encounterAbility").value,name=(ABILS.find(([k])=>k===ability)||["",ability.toUpperCase()])[1],skill=$("#encounterSkill").value;
 return $("#encounterKind").value==="save"?name+" saving throw":name+(skill?" ("+skill+")":"")+" check";
}
$("#encounterRequest").onclick=()=>encounterSend({type:"encounterRequest",map:viewMap(),sheetId:$("#encounterHero").value,dc:Number($("#encounterTargetDC").value),bonus:Number($("#encounterBonus").value),adv:$("#encounterAdv").value,kind:$("#encounterKind").value,ability:$("#encounterAbility").value,label:$("#encounterLabel").value||encounterAskLabel()},$("#encounterRequest"));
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
 // the file is the DM's: a player's screen is sent each shown room's player line with its catalog (map.scene) instead
 if(roomSceneLoad!=="idle"||!isDM())return;
 roomSceneLoad="loading";
 fetch("/content/content/room-scenes.json").then(r=>r.ok?r.json():null).then(p=>{
  if(p&&p.version===1&&p.rooms&&typeof p.rooms==="object")roomScenePack=p;
  roomSceneLoad="ready";
 }).catch(()=>{roomSceneLoad="ready";}).finally(()=>renderEncounterControls());
}
function roomScene(){
 loadRoomScenes();
 const m=(catalog.maps||[]).find(m=>m.url===viewMap());
 // with no DM, a closing line that asks the players to tell the table something is left out: nobody is there to tell
 const forTable=t=>state.selfRun?t.replace(/\s*\b(Say|Tell|Describe) (what|how|who|where)\b[^.!?]*[.!?]/g,""):t;
 if(!isDM())return m&&typeof m.scene==="string"?{player:forTable(m.scene),title:m.name.replace(/^\d+\s+/,"")}:null;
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
 const scaled=sceneScaledDC(map,L);
 const key=map.name+":"+L+":"+repeat+":"+scaled;
 if(box.dataset.key===key)return;
 box.dataset.key=key;box.replaceChildren();
 const H=Math.ceil(L/2);
 const scaleDice=text=>String(text).replace(/\bH\s*d(\d+)\b/gi,(original,d)=>H+"d"+d);
 const add=(tag,text,cls)=>{const el=document.createElement(tag);el.textContent=text;if(cls)el.className=cls;box.append(el);return el;};
 // text with its level-dependent parts worked out; each worked-out number keeps its formula as a tooltip
 const fill=(el,text)=>{
  for(const seg of sceneResolve(text,L,scaled)){
   if(!seg.tip){el.append(seg.text);continue;}
   const n=document.createElement("span");n.className="calc";n.title=seg.tip;n.textContent=seg.text;el.append(n);
  }
 };
 add("h4",s.title+": this room at a glance");
 if(s.player)add("p","Players see: "+s.player);
 if(s.dm){
  const parts=sceneParts(s.dm);
  if(parts.length<2)fill(add("p","","scene-dm"),String(s.dm));
  else{
   const list=add("ul","","scene-dm");
   for(const p of parts){
    const li=document.createElement("li");li.className="scene-"+p.kind;
    if(p.label){const b=document.createElement("b");fill(b,p.label);li.append(b);}
    fill(li,p.text);list.append(li);
   }
  }
 }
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

// ---------- the DM summary as a short list ----------
// A room's DM summary is one long paragraph. Its words are kept as written; it is only broken into lines, a new line at each
// sentence that opens another part of the room: the way in, staging, a named puzzle or twist, repeat visits, the Essence
// award, the clue and the way back to the hall. A part too long for one line carries on in the next.
const SCENE_LINE_MAX=320;
function sceneSentences(text){
 const out=[],src=String(text||"").trim(),re=/[.!?]["')\]]*\s+(?=[A-Z])/g;
 let from=0,m;
 while((m=re.exec(src))){out.push(src.slice(from,m.index+m[0].length).trim());from=m.index+m[0].length;}
 if(from<src.length)out.push(src.slice(from).trim());
 return out.filter(Boolean);
}
// which part of the room a sentence opens ("" = it carries on the part before it)
function sceneLineKind(s){
 if(/^(?:Enter|Heroes enter)\b/.test(s))return "entry";
 if(/^[^.:;]{1,60}\btwist(?: only)?:\s/i.test(s))return "twist";
 if(/^(?:On repeat visits|Repeat visits)\b/i.test(s))return "repeat";
 if(/^Award\b|^The Essence of [^.:;]{1,40} is awarded\b/.test(s))return "essence";
 if(/^(?:Deliver an earned|Earned)\b[^.:;]{0,20}\bclue\b/i.test(s))return "clue";
 if(/^Return (?:through|via)\b/.test(s)||(s.length<160&&/\b(?:returns?|opens|leads back|back) to the hall\b|\bhall passage reappears\b/.test(s)))return "exit";
 if(/^(?:Stage|Place|Mark)\b/.test(s))return "setup";
 if(/^[A-Z][\w'’-]*(?: [\w'’-]+){0,4}:\s/.test(s))return "part"; // a named puzzle, trap or twist: "Hide and Seek: ..."
 return "";
}
// [{ kind, label, text }]: label = the words that name the part ("Crossroads twist:", "On repeat visits"), text = the rest
function sceneParts(text){
 const parts=[];
 for(const s of sceneSentences(text)){
  const kind=sceneLineKind(s),last=parts[parts.length-1];
  if(!last||kind)parts.push({kind:kind||"setup",label:"",text:s});
  else if(last.text.length+s.length>SCENE_LINE_MAX)parts.push({kind:last.kind,label:"",text:s,more:true});
  else last.text+=" "+s;
 }
 for(const p of parts){
  if(p.more)continue;
  const m=p.kind==="repeat"?p.text.match(/^(On repeat visits|Repeat visits:?)(\s[\s\S]*)$/i):["twist","part"].includes(p.kind)?p.text.match(/^([^.:;]{1,70}:)(\s[\s\S]*)$/):null;
  if(m){p.label=m[1];p.text=m[2];}
 }
 return parts.map(({kind,label,text})=>({kind,label,text}));
}
// "scaled" saves and checks use the save DC of the room's own monster at the current level (campaign note: Lair Scaling)
function sceneScaledDC(map,L){
 if(typeof Scaling==="undefined"||typeof catalog==="undefined")return null;
 const m=map&&map.note&&(catalog.monsters||[]).find(m=>m.lair===map.note&&!m.villain);
 if(!m)return null;
 return Scaling.build((typeof profCache!=="undefined"&&profCache[m.name])||null,L).dc;
}
// Work out what depends on the encounter level L (H = half of L, rounded up), using the campaign's scaling helper:
// "medium DC" / "hard Dexterity save" / "scaled DC" -> the DC, "H d6" -> the dice, "HP 10 + 2L" and "H HP" -> the number.
// Returns [{ text, tip }]: tip (the formula) is set on the worked-out pieces only. scaled = the room monster's save DC, or null.
const SCENE_CALC=/\b(?:(an) )?([Ee]asy|[Mm]edium|[Hh]ard|[Ss]caled)(?:( escape)? DC\b(?! ?\d)|(?= [A-Z][a-z]))|\bHP ?(\d+) ?\+ ?(\d*) ?([LH])\b|\b(H) HP\b|\bH ?d(\d+)\b/g;
function sceneResolve(text,L,scaled){
 const src=String(text??"");
 if(typeof Scaling==="undefined")return [{text:src}];
 L=Scaling.clampL(L);
 const H=Math.ceil(L/2),dc={scaled},how={easy:"10 + L/4",medium:"12 + L/3",hard:"14 + L/2"},out=[],at=" at L "+L;
 for(const t of Scaling.traps(L))dc[t.name.toLowerCase()]=t.dc;
 const push=(text,tip)=>{const last=out[out.length-1];if(!text)return;if(!tip&&last&&!last.tip)last.text+=text;else out.push(tip?{text,tip}:{text});};
 let from=0;
 for(const m of src.matchAll(SCENE_CALC)){
  const [found,an,tier,escape,hp,mult,per,hHP,die]=m;
  let shown,tip;
  if(tier){
   const word=tier.toLowerCase(),n=dc[word];
   if(!Number.isFinite(n))continue; // no room monster to take a "scaled" DC from: the words stay as written
   shown=(an?"a ":"")+(escape?"escape ":"")+"DC "+n; // "an easy Acrobatics check" -> "a DC 10 Acrobatics check"
   tip=word==="scaled"?"scaled DC = the room monster's save DC"+at+" = "+n:word+" DC = "+how[word]+" (rounded down)"+at+" = "+n;
  }else if(per){
   const n=Number(hp)+(mult===""?1:Number(mult))*(per==="L"?L:H);
   shown="HP "+n;tip=found+(per==="H"?" (H = half of L, rounded up = "+H+")":"")+at+" = "+n;
  }else if(hHP){
   shown=H+" HP";tip="H HP: H = half of L, rounded up = "+H+at;
  }else{
   shown=H+"d"+die;tip=found+": H = half of L, rounded up = "+H+at;
  }
  push(src.slice(from,m.index));push(shown,tip);from=m.index+found.length;
 }
 push(src.slice(from));
 return out;
}
