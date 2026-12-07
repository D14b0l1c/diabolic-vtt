// Campaign-owned room check definitions. No campaign-specific names in the shared loader.
let roomChecksPromise=null, roomChecksKey=null;
function roomCheckDC(tier,L){
 if(!Number.isInteger(L)||L<1||L>20)throw Error("Invalid encounter level");
 if(tier==="easy")return 10+Math.floor(L/4);
 if(tier==="medium")return 12+Math.floor(L/3);
 if(tier==="hard")return 14+Math.floor(L/2);
 throw Error("Unknown difficulty");
}
function validRoomCheck(r){
 return r&&["check","save"].includes(r.kind)&&["str","dex","con","int","wis","cha"].includes(r.ability)&&["easy","medium","hard"].includes(r.dc)&&Array.isArray(r.skills)&&r.skills.length<=6&&r.skills.every(x=>typeof x==="string"&&x.length<=80)&&["label","trigger","success","failure"].every(k=>typeof r[k]==="string"&&r[k].length>0&&r[k].length<=2000);
}
async function renderStructuredRoomChecks(){
 if(!isDM())return;
 const box=$("#structuredRoomChecks");
 if(!box)return;
 const map=catalog.maps.find(m=>m.url===viewMap()),L=state.campaign?.L||1;
 const key=JSON.stringify([map?.name,L]);
 if(key===roomChecksKey)return;
 roomChecksKey=key;
 box.textContent="Loading structured room checks...";
 if(!roomChecksPromise)roomChecksPromise=fetch("/content/content/room-checks.json").then(r=>r.ok?r.json():null).catch(()=>null);
 const data=await roomChecksPromise;
 if(!isDM()||roomChecksKey!==key)return;
 const rows=data?.version===1&&map&&Object.hasOwn(data.rooms||{},map.name)?data.rooms[map.name]:null;
 box.replaceChildren();
 if(!Array.isArray(rows)){box.textContent="No structured checks supplied for this room. Consult the room note.";return;}
 const info=document.createElement("p");
 info.textContent="Confirm each trigger before rolling. L "+L+"; H "+Math.ceil(L/2)+".";
 box.append(info);
 for(const r of rows.filter(validRoomCheck).slice(0,100)){
  const d=document.createElement("details"), summary=document.createElement("summary");
  const dc=roomCheckDC(r.dc,L);
  summary.textContent=r.label+" — DC "+dc;
  d.append(summary);
  for(const [label,value] of [["When",r.trigger],["Roll",r.ability.toUpperCase()+" "+r.kind+(r.skills.length?" ("+r.skills.filter(Boolean).join(" / ")+")":"")],["Success",r.success],["Failure",r.failure]]){
   const p=document.createElement("p");p.textContent=label+": "+value;d.append(p);
  }
  const sel=document.createElement("select");
  for(const skill of r.skills.length?r.skills:[""])sel.add(new Option(skill||"Ability only",skill));
  if(r.skills.length>1)d.append(sel);
  const b=document.createElement("button");b.className="mini";b.textContent="Prepare check";
  b.onclick=()=>{
   const controls=$("#encounterControls");
   if(!controls){alert("Encounter controls are not installed. Use the dice roller.");return;}
   if(viewMap()!==map.url){alert("Room changed. Reopen this check.");return;}
   const skill=sel.value;
   const normal=SKILLS.find(x=>x[0]===skill)?.[1];
   const ability=r.fixedAbility===true?r.ability:(normal||r.ability);
   $("#encounterKind").value=r.kind;
   $("#encounterAbility").value=ability;
   $("#encounterSkill").value=skill;
   $("#encounterTargetDC").value=roomCheckDC(r.dc,state.campaign?.L||1);
   $("#encounterLabel").value=r.label;
   $("#encounterAdv").value="";
   encounterBonus();
   controls.querySelector("details").open=true;
   controls.scrollIntoView({block:"nearest"});
   $("#encounterStatus").textContent="Check prepared. Select hero, confirm modifiers and roll mode, then request roll.";
  };
  d.append(b);box.append(d);
 }
}
