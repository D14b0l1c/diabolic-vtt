// Encounter groups are derived from server-owned hero room assignments.
let lairFormKey="",lairTabKey="",lairContextKey="";
function lairMonster(url){const room=(catalog.maps||[]).find(m=>m.url===url);return room&&(catalog.monsters||[]).find(m=>!m.villain&&m.lair===room.note);}
function lairGroups(){return (catalog.maps||[]).filter(m=>lairMonster(m.url)).map(m=>({map:m,monster:lairMonster(m.url),heroes:(state.sheets||[]).filter(s=>s.room===m.url)})).filter(g=>g.heroes.length);}
function renderLairGroups(){
 if(!isDM())return;
 const heroes=state.sheets||[],ex=state.expedition,maps=(catalog.maps||[]).filter(m=>lairMonster(m.url));
 const available=ex?maps.filter(m=>ex.dest.some(d=>d.map===m.url)):maps;
 const key=JSON.stringify([heroes.map(h=>[h.id,h.name,h.owner]),available.map(m=>[m.url,m.name]),ex?.dest?.map(d=>[d.map,d.groups])]);
 if(key!==lairFormKey){
  lairFormKey=key;
  const box=$("#lairGroupMembers"),old=new Set([...box.querySelectorAll("input:checked")].map(c=>c.value));
  box.replaceChildren();
  for(const h of heroes){const label=document.createElement("label"),c=document.createElement("input");c.type="checkbox";c.value=h.id;c.checked=old.has(h.id);label.append(c,document.createTextNode(" "+h.name+(h.owner?" ("+h.owner+")":"")));box.append(label,document.createElement("br"));}
  encounterOptions($("#lairGroupMap"),available.map(m=>[m.url,m.name]));
  lairSelectCommitted();
 }
 const groups=lairGroups(),tabkey=JSON.stringify([viewMap(),groups.map(g=>[g.map.url,g.heroes.map(h=>h.name),state.init?.[g.map.url]?.round])]);
 if(tabkey!==lairTabKey){
  lairTabKey=tabkey;const tabs=$("#lairGroupTabs");tabs.replaceChildren();
  const hall=(catalog.maps||[]).find(m=>!lairMonster(m.url));
  const add=(url,title,sub)=>{const b=document.createElement("button");b.className="mini"+(url===viewMap()?" on":"");b.setAttribute("aria-pressed",String(url===viewMap()));b.textContent=title;const sm=document.createElement("small");sm.textContent=sub;b.append(sm);b.onclick=()=>jumpTo(url);tabs.append(b);};
  if(hall)add(hall.url,hall.name,"Overview");
  for(const g of groups)add(g.map.url,g.map.name,g.heroes.map(h=>h.name).join(", ")+(state.init?.[g.map.url]?" · Combat round "+state.init[g.map.url].round:""));
 }
 const m=lairMonster(viewMap()),group=groups.find(g=>g.map.url===viewMap());
 const context=$("#lairGroupContext");
 context.textContent=group?"In this lair: "+group.heroes.map(h=>h.name).join(", ")+" · "+group.monster.name:groups.length?"Click a group to open its lair.":"No groups yet. Create one below, or roll the Devil's Die in the Expedition box.";
 const ck=JSON.stringify([viewMap(),m?.name]);
 if(ck!==lairContextKey){
  lairContextKey=ck;
  const picker=$("#monsters");
  encounterOptions(picker,m?[[m.name,m.name]]:[["","Pick a monster"],...(catalog.monsters||[]).map(x=>[x.name,x.name])]);
  if(m){picker.value=m.name;picker.dispatchEvent(new Event("change"));}
  else {picker.value="";picker.dispatchEvent(new Event("change"));}
  for(const img of $("#palette").querySelectorAll("img"))img.hidden=!!m&&img.title!==m.name;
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
 try{const response=await send({type:"lairGroupOpen",map,monster:m.name,members,manual});if(!response.ok)throw Error(manual?"Could not create the group. The lair must be empty (no other heroes, monsters or running fight), and none of these characters may be in a running fight.":"Could not open. After the Devil's Die is rolled, tick exactly the characters who rolled this door.");jumpTo(map);$("#lairGroupCreate").open=false;status.textContent="Group created. Their players now see this lair.";}catch(e){status.textContent=e.message;}finally{button.disabled=false;}
};
