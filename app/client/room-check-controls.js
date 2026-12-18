// Structured room checks are optional campaign data, not hardcoded room rules.
let roomCheckPack=null, roomCheckLoad="idle", roomCheckKey="";
const roomCheckAbilities=["str","dex","con","int","wis","cha"];
const roomCheckDC=(tier,L)=>Number.isInteger(tier)?tier:({easy:10+Math.floor(L/4),medium:12+Math.floor(L/3),hard:14+Math.floor(L/2)})[tier];
// dc "monster": the save DC of the room's lair monster at the campaign's level, by the monster's own profile (Scaling.saveDC),
// or a pack profile's stat line. { dc, formula }, or { error } on a map with no lair monster or while its profile loads.
const roomCheckProfileAsked=new Set();
function roomCheckMonsterDC(L){
 const m=typeof lairMonster==="function"?lairMonster(viewMap()):null;
 if(!m)return {error:"This map has no lair monster, so a monster DC cannot be worked out; use the room notes."};
 if(m.pack){const st=typeof packStats==="function"?packStats(m):null;return st&&Number.isFinite(st.dc)?{dc:st.dc,formula:m.name+"'s stat line at L "+st.L}:{error:"Loading "+m.name+"'s profile…"};}
 if(m.profile&&!profCache[m.name]){
  if(!roomCheckProfileAsked.has(m.name)){roomCheckProfileAsked.add(m.name);fetch(m.profile).then(r=>r.json()).then(p=>{profCache[m.name]=p;}).catch(()=>{}).finally(()=>{roomCheckProfileAsked.delete(m.name);renderRoomCheckDetail();});}
  return {error:"Loading "+m.name+"'s profile…"};
 }
 const r=Scaling.saveDC(profCache[m.name],L);
 return {dc:r.dc,formula:m.name+"'s save DC "+r.formula+", L "+r.L};
}
function roomCheckValid(r){
 return r&&typeof r.label==="string"&&r.label.length<=90&&["check","save"].includes(r.kind)&&roomCheckAbilities.includes(r.ability)&&Array.isArray(r.skills)&&r.skills.length<=18&&r.skills.every(s=>s===""||SKILLS.some(([name])=>name===s))&&(["easy","medium","hard","monster"].includes(r.dc)||(Number.isInteger(r.dc)&&r.dc>=1&&r.dc<=30))&&["trigger","success","failure"].every(k=>typeof r[k]==="string"&&r[k].length<=2000)&&(r.fixedAbility===undefined||typeof r.fixedAbility==="boolean")&&(r.kind!=="save"||!r.skills.length);
}
function loadRoomChecks(){
 if(roomCheckLoad!=="idle")return;
 roomCheckLoad="loading";
 fetch("/content/content/room-checks.json").then(async r=>{
  if(r.status===404){roomCheckLoad="missing";return;}
  if(!r.ok)throw Error("Room check catalog unavailable");
  const p=await r.json();
  if(p.version!==1||!p.rooms||typeof p.rooms!=="object"||Array.isArray(p.rooms)||Object.keys(p.rooms).length>200)throw Error("Unsupported room check catalog");
  if(Object.values(p.rooms).some(rows=>!Array.isArray(rows)||rows.length>100||!rows.every(roomCheckValid)))throw Error("Invalid room check definition");
  roomCheckPack=p;roomCheckLoad="ready";
 }).catch(()=>{roomCheckLoad="error";}).finally(()=>{if(isDM())renderRoomChecks();});
}
function roomCheckRows(){
 const m=(catalog.maps||[]).find(m=>m.url===viewMap());
 if(!m||!roomCheckPack)return [];
 const own=Object.hasOwn(roomCheckPack.rooms,m.name)?roomCheckPack.rooms[m.name]:[];
 // rows under "*" apply in every room, also one with no rows of its own: Essences are bottled back in the hall
 return Object.hasOwn(roomCheckPack.rooms,"*")?[...own,...roomCheckPack.rooms["*"]]:own;
}
function roomCheckLevel(){return Math.max(1,Math.min(20,Number(state.campaign?.L)||1));}
function roomCheckSelected(){const v=$("#roomCheckPick").value;return v===""?null:roomCheckRows()[Number(v)];}
function renderRoomChecks(){
 if(!isDM())return;
 loadRoomChecks();
 const rows=roomCheckRows(), L=roomCheckLevel();
 const key=String(viewMap())+"|"+roomCheckLoad;
 if(key!==roomCheckKey){
  roomCheckKey=key;
  const p=$("#roomCheckPick");
  p.replaceChildren(new Option("Select a room check",""),...rows.map((r,i)=>new Option(r.label,String(i))));
  $("#roomCheckSkill").replaceChildren(new Option("None",""));
 }
 $("#roomCheckStatus").textContent=roomCheckLoad==="loading"?"Loading campaign checks…":roomCheckLoad==="missing"?"No structured checks supplied by this campaign.":roomCheckLoad==="error"?"Catalog invalid or unavailable; use room notes.":rows.length?rows.length+(rows.length===1?" available check":" available checks")+" · L "+L+(state.campaign?.lockL?" (locked)":" (not locked)"):"No structured checks for this room; use room notes.";
 renderRoomCheckDetail();
}
function renderRoomCheckDetail(){
 const r=roomCheckSelected(), box=$("#roomCheckDetail"), pick=$("#roomCheckSkill"), L=roomCheckLevel();
 const md=r&&r.dc==="monster"?roomCheckMonsterDC(L):null;
 $("#roomCheckUse").disabled=!r||!!(md&&md.error);
 if(!r){box.replaceChildren();pick.replaceChildren(new Option("None",""));return;}
 const skills=r.skills.length?r.skills:[""];
 encounterOptions(pick,skills.map(s=>[s,s||"Ability only"]));
 const H=Math.ceil(L/2), fmt=s=>s.replace(/\bH\s*d(4|6|8|10|12)\b/gi,(_,d)=>H+"d"+d);
 box.replaceChildren();
 for(const [label,value] of [["Trigger",r.trigger],["DC",md?(md.error||md.dc+" ("+md.formula+")"):String(roomCheckDC(r.dc,L))],["Success",fmt(r.success)],["Failure",fmt(r.failure)]]){
  const p=document.createElement("p"),b=document.createElement("b");b.textContent=label+": ";p.append(b,document.createTextNode(value));box.append(p);
 }
}
$("#roomCheckPick").onchange=()=>{delete $("#roomCheckSkill").dataset.options;renderRoomCheckDetail();};
$("#roomCheckUse").onclick=()=>{
 if(!isDM())return;
 const r=roomCheckSelected();if(!r)return;
 const md=r.dc==="monster"?roomCheckMonsterDC(roomCheckLevel()):null;
 if(md&&md.error){$("#encounterStatus").textContent=md.error;return;}
 const skill=$("#roomCheckSkill").value;
 const ability=r.fixedAbility?r.ability:(SKILLS.find(([s])=>s===skill)?.[1]||r.ability);
 $("#encounterKind").value=r.kind;$("#encounterAbility").value=ability;
 $("#encounterSkill").value=r.kind==="check"?skill:"";
 $("#encounterTargetDC").value=md?md.dc:roomCheckDC(r.dc,roomCheckLevel());
 $("#encounterLabel").value=r.label;
 $("#encounterAdv").value="";
 encounterBonus();
 $("#encounterStatus").textContent="Request prepared. Confirm hero, modifiers and roll mode before sending.";
};
