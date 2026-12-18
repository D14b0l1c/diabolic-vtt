"use strict";
// Live controls are separate from the wall editor and never write a room setup.
(function(root,factory){
  if(typeof module==="object"&&module.exports)module.exports=factory();
  else root.RoomLightControls=factory();
})(typeof globalThis==="object"?globalThis:this,function(){
  function rows(configuration,live){
    if(!configuration)return [];
    const off=new Set(live?.[configuration.map]?.extinguished||[]);
    return configuration.vision.lights.map((l,i)=>({id:configuration.lightIds[i],number:i+1,x:l.position.x,y:l.position.y,lit:!off.has(configuration.lightIds[i])}));
  }
  function controller(host){
    let map=null,configuration=null,selection=new Set(),busy=false,message="";
    const c={};
    c.rows=()=>host.isDM()&&host.viewMap()===map?rows(configuration,host.live()):[];
    c.selected=id=>selection.has(id);
    c.busy=()=>busy;
    c.message=()=>message;
    c.configurationLoaded=(url,value)=>{
      if(!host.isDM()||host.viewMap()!==url)return;
      if(map!==url){selection.clear();message="";}
      map=url;configuration=value?.configuration||null;
      const ids=new Set(c.rows().map(r=>r.id));selection=new Set([...selection].filter(id=>ids.has(id)));
      host.render();
    };
    c.roomShown=url=>{
      if(!host.isDM()||url!==map){map=null;configuration=null;selection.clear();message="";}
      host.render();
    };
    c.select=(id,on)=>{
      if(busy||!c.rows().some(r=>r.id===id))return;
      if(on)selection.add(id);else selection.delete(id);
      host.render();
    };
    c.change=async(mode,ids,lit)=>{
      if(busy||!host.isDM()||host.editing()||!c.rows().length)return false;
      const url=map;
      if(mode==="set"&&(!ids?.length||ids.some(id=>!c.rows().some(r=>r.id===id))))return false;
      busy=true;message="";host.render();
      try{
        const action={map:url,mode,...(mode==="set"?{ids,lit}:{})};
        const r=await host.fetch("/api/room-light-state",{method:"POST",headers:{...host.headers(),"Content-Type":"application/json"},body:JSON.stringify(action)});
        if(!r.ok)throw Error((await (typeof refusalText==="function"?refusalText:x=>x.text())(r)).trim()||"The lighting did not change.");
        // The server broadcasts the authoritative state before answering.
        if(host.isDM()&&host.viewMap()===url&&map===url)message="Room lighting updated.";
        return true;
      }catch(e){if(host.isDM()&&host.viewMap()===url&&map===url)message=String(e.message||e);return false;}
      finally{busy=false;host.render();}
    };
    c.selectedChange=lit=>c.change("set",[...selection],lit);
    c.toggle=id=>{const row=c.rows().find(r=>r.id===id);return row?c.change("set",[id],!row.lit):false;};
    return c;
  }
  return Object.freeze({rows,controller});
});
(function(){
  if(typeof document!=="object"||typeof $!=="function"||typeof RoomLightControls!=="object")return;
  const panel=$("#roomLightPanel"),list=$("#roomLightList"),status=$("#roomLightStatus"),board=$("#board");
  if(!panel||!list||!status||!board)return;
  const dm=()=>typeof isDM==="function"&&isDM();
  const editing=()=>!!(typeof MapEditorPanel==="object"&&MapEditorPanel.session);
  const blocked=()=>editing()||(typeof clickAlign!=="undefined"&&!!clickAlign)||(typeof Ruler==="object"&&Ruler.isOn())||(typeof MapPinsView==="object"&&MapPinsView.isPlacing());
  let layer=null,drawn=null;
  const c=RoomLightControls.controller({isDM:dm,viewMap:()=>viewMap(),live:()=>state.roomLightState||{},editing,
    headers:()=>({"X-Role":me.role,"X-Name":me.name,"X-Connection":connection}),fetch:(url,options)=>fetch(url,options),render});
  function render(){
    const rows=c.rows(),hide=!dm()||editing()||!rows.length;
    panel.hidden=hide;
    if(!layer){layer=document.createElement("div");layer.id="roomLightMarkers";board.appendChild(layer);}
    layer.hidden=hide||blocked()||!!(typeof HeroPreviewPanel==="object"&&HeroPreviewPanel.heroId);
    const key=JSON.stringify([viewMap(),hide,rows,rows.map(r=>c.selected(r.id)),c.busy(),c.message(),typeof MapCards==="object"&&MapCards?MapCards.pickedKey():""]);
    if(key===drawn)return;drawn=key;
    list.replaceChildren();layer.replaceChildren();
    if(hide)return;
    status.textContent=rows.filter(r=>r.lit).length+" of "+rows.length+" lit. "+c.message();
    for(const r of rows){
      const row=document.createElement("div"),label=document.createElement("label"),check=document.createElement("input"),toggle=document.createElement("button");
      check.type="checkbox";check.checked=c.selected(r.id);check.disabled=c.busy();check.onchange=()=>c.select(r.id,check.checked);
      label.append(check," Light "+r.number+" — "+(r.lit?"Lit":"Unlit"));
      toggle.type="button";toggle.className="mini";toggle.textContent=r.lit?"Put out":"Relight";toggle.disabled=c.busy();toggle.onclick=()=>c.toggle(r.id);
      row.append(label,toggle);list.appendChild(row);
      const marker=document.createElement("button");
      marker.type="button";marker.className="room-light-marker "+(r.lit?"lit":"unlit");
      marker.textContent=String(r.number);marker.title=marker.ariaLabel="Light "+r.number+" — "+(r.lit?"Lit. Put out":"Unlit. Relight");
      marker.style.left=r.x*100+"%";marker.style.top=r.y*100+"%";marker.disabled=c.busy();
      marker.onpointerdown=e=>e.stopPropagation();
      if(typeof MapCards==="object"&&MapCards&&MapCards.picked("light",r.id))marker.classList.add("picked");
      // Phase 3 modes: a click opens the light's card (map-cards.js), where it is put out or relit
      marker.onclick=e=>{e.stopPropagation();if(blocked())return;if(typeof MapCards==="object"&&MapCards)MapCards.open("light",r.id);else c.toggle(r.id);};
      layer.appendChild(marker);
    }
    for(const b of panel.querySelectorAll("[data-light-mode]"))b.disabled=c.busy()||(b.dataset.lightMode==="selected"&&!rows.some(r=>c.selected(r.id)));
  }
  for(const b of panel.querySelectorAll("[data-light-mode]"))b.onclick=()=>b.dataset.lightMode==="selected"?c.selectedChange(b.dataset.lit==="true"):c.change(b.dataset.lightMode);
  // Phase 3 modes: the light card (map-cards.js) reads the rows and uses the same requests as this panel
  globalThis.RoomLightPanel={render,roomShown:c.roomShown,configurationLoaded:c.configurationLoaded,rows:c.rows,toggle:c.toggle,reset:()=>c.change("reset"),busy:c.busy,message:c.message};
})();
