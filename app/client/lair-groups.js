// Encounter groups are derived from server-owned hero room assignments.
let lairFormKey="",lairTabKey="",lairContextKey="";
function lairMonster(url){const room=(catalog.maps||[]).find(m=>m.url===url);return room&&(catalog.monsters||[]).find(m=>!m.villain&&m.lair===room.note);}
function lairGroups(){return (catalog.maps||[]).filter(m=>lairMonster(m.url)).map(m=>({map:m,monster:lairMonster(m.url),heroes:(state.sheets||[]).filter(s=>s.room===m.url)})).filter(g=>g.heroes.length);}
function renderLairGroups(){
 if(!isDM())return;
 const heroes=state.sheets||[],ex=state.expedition,maps=(catalog.maps||[]).filter(m=>lairMonster(m.url));
 const available=ex?maps.filter(m=>ex.dest.some(d=>d.map===m.url)):maps;
 const key=JSON.stringify([heroes.map(h=>[h.id,h.name]),available.map(m=>[m.url,m.name]),ex?.dest?.map(d=>[d.map,d.groups])]);
 if(key!==lairFormKey){
  lairFormKey=key;
  const box=$("#lairGroupMembers"),old=new Set([...box.querySelectorAll("input:checked")].map(c=>c.value));
  box.replaceChildren();
  for(const h of heroes){const label=document.createElement("label"),c=document.createElement("input");c.type="checkbox";c.value=h.id;c.checked=old.has(h.id);label.append(c,document.createTextNode(" "+h.name));box.append(label,document.createElement("br"));}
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
 context.textContent=group?"Members: "+group.heroes.map(h=>h.name).join(", ")+" · "+group.monster.name: "";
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
 if(!confirm(manual?"Open a manual encounter outside the Devil's Die? This does not award expedition credit.":"Open the committed group and generate its encounter?"))return;
 button.disabled=true;
 try{const response=await send({type:"lairGroupOpen",map,monster:m.name,members,manual});if(!response.ok)throw Error("Group rejected. Check committed membership, active combat and existing room tokens.");jumpTo(map);$("#lairGroupCreate").open=false;status.textContent="Group opened. Player maps update automatically.";}catch(e){status.textContent=e.message;}finally{button.disabled=false;}
};
