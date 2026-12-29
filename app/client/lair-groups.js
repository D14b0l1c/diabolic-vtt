// Encounter groups are derived from server-owned hero room assignments.
let lairFormKey="",lairTabKey="",lairContextKey="",lairFormRound="";
function lairMonster(url){const room=(catalog.maps||[]).find(m=>m.url===url);return room&&room.note&&(catalog.monsters||[]).find(m=>!m.villain&&m.lair===room.note);} // a map without a room note (a navigation map) is nobody's lair
function lairGroups(){return (catalog.maps||[]).filter(m=>lairMonster(m.url)).map(m=>({map:m,monster:lairMonster(m.url),heroes:SheetRoles.present(state.sheets).filter(s=>s.room===m.url)})).filter(g=>g.heroes.length);}
function renderLairGroups(){
 if(typeof VillageTravelPanel==="object")VillageTravelPanel.render();
 if(!isDM())return;
 const heroes=SheetRoles.present(state.sheets),ex=state.expedition,maps=(catalog.maps||[]).filter(m=>lairMonster(m.url));
 const available=ex?maps.filter(m=>ex.dest.some(d=>d.map===m.url)):maps;
 // which expedition the form was filled in for: when the round changes or the expedition is gone (the clock struck, a campaign
 // reset), the ticks and the lair chosen for the previous one are dropped
 const round=JSON.stringify([state.campaign?.round||0,ex?ex.round:null]);
 const key=JSON.stringify([round,heroes.map(h=>[h.id,h.name,h.owner]),available.map(m=>[m.url,m.name]),ex?.dest?.map(d=>[d.map,d.groups])]);
 if(key!==lairFormKey){
  lairFormKey=key;
  const fresh=round!==lairFormRound;lairFormRound=round;
  const box=$("#lairGroupMembers"),old=new Set(fresh?[]:[...box.querySelectorAll("input:checked")].map(c=>c.value));
  if(fresh)$("#lairGroupStatus").textContent="";
  box.replaceChildren();
  for(const h of heroes){const label=document.createElement("label"),c=document.createElement("input");c.type="checkbox";c.value=h.id;c.checked=old.has(h.id);label.append(c,document.createTextNode(" "+h.name+(h.owner?" ("+h.owner+")":"")));box.append(label,document.createElement("br"));}
  encounterOptions($("#lairGroupMap"),available.map(m=>[m.url,m.name]));
  if(fresh)$("#lairGroupMap").selectedIndex=0;
  lairSelectCommitted();
 }
 // every group on any map: the heroes by the map they are on. Each opens that map for the DM (nobody is moved), here or in a
 // window beside this one.
 const groups=lairGroups(),places=new Map();
 for(const h of heroes){const url=h.room||state.map;if(!places.has(url))places.set(url,[]);places.get(url).push(h);}
 const back=typeof dmBack!=="undefined"&&!!dmBack,teams=state.teams||{};
 const tabkey=JSON.stringify([viewMap(),back,[...places].map(([url,hs])=>[url,hs.map(h=>[h.id,h.name,teams[h.id]]),state.init?.[url]?.round])]);
 if(tabkey!==lairTabKey){
  lairTabKey=tabkey;const tabs=$("#lairGroupTabs");tabs.replaceChildren();
  const button=(title,sub,on,act)=>{const b=document.createElement("button");b.type="button";b.className="mini"+(on?" on":"");b.setAttribute("aria-pressed",String(!!on));b.textContent=title;if(sub){const sm=document.createElement("small");sm.textContent=sub;b.append(sm);}b.onclick=act;return b;};
  if(back)tabs.append(button("Back to my view","",false,()=>backToMyView()));
  const hall=(catalog.maps||[]).find(m=>!lairMonster(m.url));
  if(hall&&!places.has(hall.url))tabs.append(button(hall.name,"Overview",hall.url===viewMap(),()=>jumpTo(hall.url)));
  for(const [url,hs] of places){
   const map=(catalog.maps||[]).find(m=>m.url===url);if(!map)continue;
   const numbers=[...new Set(hs.map(h=>teams[h.id]).filter(Boolean))].sort((x,y)=>x-y);
   const sub=(numbers.length?"Group "+numbers.join(" and ")+": ":"")+hs.map(h=>h.name).join(", ")+(state.init?.[url]?" · Combat round "+state.init[url].round:"");
   const row=document.createElement("div");row.className="group-view";
   const beside=button("New window","",false,()=>openGroupWindow(hs[0].id));beside.title="Watch this group in a second DM window";
   row.append(button(map.name,sub,url===viewMap(),()=>lookAtGroup(url,hs[0].id)),beside);tabs.append(row);
  }
 }
 const m=lairMonster(viewMap()),group=groups.find(g=>g.map.url===viewMap());
 const context=$("#lairGroupContext");
 // a campaign whose campaign.json switches the Devil's Die off is not told to roll it
 const dieOn=typeof CampaignFeatures!=="object"||CampaignFeatures.on(catalog,"devilsDie");
 const splitOn=typeof CampaignFeatures!=="object"||CampaignFeatures.on(catalog,"splitParty");
 const hallHere=typeof RoomMaterials!=="object"||RoomMaterials.of("tools","devilsDie"); // rolling is the entrance hall's
 context.textContent=group?"In this lair: "+group.heroes.map(h=>h.name).join(", ")+" · "+group.monster.name:groups.length?"Click a group to open its lair.":dieOn?"No groups yet. Roll the Devil's Die in the Expedition box below.":splitOn?"No groups yet. Send a group in by hand below.":"No hero is in a lair yet.";
 if(dieOn&&!hallHere&&!group&&!groups.length)context.textContent="No groups yet.";
 const start=$("#dmStart");if(start)start.style.display=dieOn&&!hallHere?"none":"";if(start)start.textContent="Start here: 1. wait for players to make heroes · 2. read 'This room' below · 3. "+(splitOn?"set groups and ":"")+(dieOn?"roll the Devil's Die.":splitOn?"send them in by hand.":"move the party from room to room.");
 const mapped=typeof RoomMaterials==="object"&&RoomMaterials.mapped(); // the map says what belongs to it (room-materials.js)
 const ck=JSON.stringify([viewMap(),m?.name,mapped,mapped&&RoomMaterials.active()]);
 if(ck!==lairContextKey){
  lairContextKey=ck;
  const picker=$("#monsters");
  if(mapped){delete picker.dataset.options;picker.value="";renderMonsterPick();} // every creature of the map, not the lair monster alone
  else{encounterOptions(picker,m?[[m.name,m.name]]:[["","Pick a monster"],...(catalog.monsters||[]).map(x=>[x.name,x.name])]);
   if(typeof homebrewOptions==="function"){picker.querySelectorAll("optgroup").forEach(g=>g.remove());picker.insertAdjacentHTML("beforeend",homebrewOptions());}} // homebrew goes in any room
  // The room's monster panel opens with the room, unless the DM closed it in this room before (remembered for the session):
  // then it stays closed until the DM picks the monster again.
  picker.value=m&&!monsterPanelClosedIn(viewMap())?m.name:"";
  picker.dispatchEvent(new Event("change"));
  for(const b of $("#palette").querySelectorAll(".pal"))b.hidden=!mapped&&!!m&&b.title!==m.name; // the palette buttons (app.js renderCatalog)
 }
}
function lairSelectCommitted(){
 const ex=state.expedition, dest=ex?.dest.find(d=>d.map===$("#lairGroupMap").value);
 if(!ex)return;
 const ids=new Set((dest?.groups||[]).flatMap(g=>g.heroes||[]));
 for(const c of $("#lairGroupMembers").querySelectorAll("input"))c.checked=ids.has(c.value);
}
$("#lairGroupMap").onchange=lairSelectCommitted;
$("#lairGroupOpen").onclick=async()=>{
 if(!isDM())return;
 const map=$("#lairGroupMap").value,m=lairMonster(map),members=[...$("#lairGroupMembers").querySelectorAll("input:checked")].map(c=>c.value),status=$("#lairGroupStatus"),button=$("#lairGroupOpen");
 if(!m||!members.length){status.textContent="Select a lair and at least one hero.";return;}
 const manual=!state.expedition;
 if(!confirm(manual?"Send these characters into this lair and place its monsters (hidden)? Use this when the door was chosen at the table instead of with the Devil's Die button.":"Send this round's Devil's Die group into its lair and place its monsters (hidden)?"))return;
 button.disabled=true;
 try{const response=await send({type:"lairGroupOpen",map,monster:m.name,members,manual});if(!response.ok)throw Error((await refusalText(response)).trim() || "Could not open the lair group. Please try again.");jumpTo(map);$("#lairGroupCreate").open=false;status.textContent="Group created. Their players now see this lair.";}catch(e){status.textContent=e.message;}finally{button.disabled=false;}
};
