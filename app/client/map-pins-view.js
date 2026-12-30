"use strict";
// Map pins: the notes the DM sticks on a map. The server sends each screen the pins it may know of (state.pins: map ->
// list; the DM all of them, a player only those shown to players on squares their hero has seen). Each is a small round
// marker in a layer over the map picture; the layer itself takes no press, only a marker does. A click on a marker opens the
// card: for a player the title and the note to read, for the DM the fields to change them. The DM's "Add a pin" button
// makes the next press on the map place a new pin, and the DM can drag a marker to another spot.
// Titles and notes are only ever put on the page as text (textContent, a field's value), never as HTML.
(function(){
  if(typeof document!=="object"||typeof $!=="function")return;
  const stage=$("#stage"),board=$("#board"),picture=$("#map"),card=$("#pinCard"),addButton=$("#mapPinAdd");
  const part=k=>$("#pinCard"+k),field={title:$("#pinTitle"),note:$("#pinNote"),shown:$("#pinShown")};
  if(!stage||!board||!picture||!card||!addButton||!stage.addEventListener||["Read","Title","Note","Edit","Status","Delete","Close"].some(k=>!part(k))||!field.title||!field.note||!field.shown)return;
  const dm=()=>typeof isDM==="function"&&isDM();
  // The wall editor and the two-click grid alignment own every press on the map while they are open (as for the ruler).
  const busy=()=>(typeof MapEditorPanel==="object"&&!!MapEditorPanel&&!!MapEditorPanel.session)||(typeof clickAlign!=="undefined"&&!!clickAlign);
  let layer=null,placing=false,drag=null;
  let open=null; // the pin whose card is shown: { id }, or { draft: { map, x, y } } for one the DM placed and has not saved yet
  function pins(){
    const of=typeof state==="object"&&state?state.pins:null,map=viewMap();
    const list=of&&typeof of==="object"&&typeof map==="string"&&Object.hasOwn(of,map)?of[map]:null;
    return Array.isArray(list)?list.filter(p=>p&&typeof p==="object"):[];
  }
  const current=()=>!open?null:open.draft?{...open.draft,title:"",note:"",shown:false}:pins().find(p=>p.id===open.id)||null;
  const say=text=>{$("#mapPinStatus")&&($("#mapPinStatus").textContent=text);};

  // ----- the markers -----
  function marker(p){
    const el=document.createElement("div"),draft=p.id===undefined,die=p.mark==="die",d=Math.max(10,(typeof cell==="function"?cell():30)*(die?.9:.5));
    let moved=false;
    el.className="map-pin"+(draft||p.shown===false?" unshown":"")+(open&&(draft||open.id===p.id)?" open":"")+(die?" die":"");
    el.setAttribute("role","button");el.setAttribute("tabindex","0");
    el.setAttribute("aria-label",draft?"New pin":"Pin: "+p.title+(p.shown===false?" (not shown to players)":""));
    if(!draft)el.title=String(p.title);
    Object.assign(el.style,{left:p.x*100+"%",top:p.y*100+"%",width:d+"px",height:d+"px"});
    if(draft)return el;
    if(die){ // the campaign's die, seen from across the room: a face of five, with its name under it
      const part=(cls,text)=>{const s=document.createElement("span");s.className=cls;s.textContent=text;el.appendChild(s);return s;};
      for(const [x,y] of [[25,25],[75,25],[50,50],[25,75],[75,75]])Object.assign(part("map-pin-pip","").style,{left:x+"%",top:y+"%"});
      part("map-pin-name",String(p.title));
    }
    // A press on a marker is the marker's: the map is not dragged and no token is picked up. The DM's press may become a drag.
    el.addEventListener("pointerdown",e=>{
      if(e.pointerType==="mouse"&&e.button!==0)return;
      e.stopPropagation();
      if(!dm()||drag)return;
      drag={id:p.id,pointer:e.pointerId,sx:e.clientX,sy:e.clientY,x:p.x,y:p.y};
      try{el.setPointerCapture(e.pointerId);}catch{}
    });
    el.addEventListener("pointermove",e=>{
      if(!drag||drag.id!==p.id||e.pointerId!==drag.pointer)return;
      if(!moved&&Math.hypot(e.clientX-drag.sx,e.clientY-drag.sy)<6)return;
      const r=picture.getBoundingClientRect();
      if(!(r.width>0&&r.height>0))return;
      moved=true;
      drag.x=Math.min(Math.max((e.clientX-r.left)/r.width,0),1);drag.y=Math.min(Math.max((e.clientY-r.top)/r.height,0),1);
      el.style.left=drag.x*100+"%";el.style.top=drag.y*100+"%";
    });
    const end=drop=>e=>{
      if(!drag||drag.id!==p.id||(e.pointerId!==undefined&&e.pointerId!==drag.pointer))return;
      const d=drag;drag=null;
      if(!moved)return; // a click: the card opens
      if(drop){const now=pins().find(q=>q.id===d.id)||p;now.x=d.x;now.y=d.y;sendTold({type:"pinMove",map:viewMap(),id:d.id,x:d.x,y:d.y}).catch(()=>{});} // shown where it was dropped until the server's answer comes
      render();
    };
    el.addEventListener("pointerup",end(true));
    for(const type of ["pointercancel","lostpointercapture"])el.addEventListener(type,end(false));
    el.addEventListener("click",e=>{e.stopPropagation();if(!moved)press(p);});
    el.addEventListener("keydown",e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();e.stopPropagation();press(p);}});
    return el;
  }
  // a player reads a pinned note over the screen and keeps it (interact.js); the small card is the DM's, to change it
  function press(p){if(!dm()&&p.note&&typeof Interact==="object"&&Interact.pin)Interact.pin(p.id);else show(p.id);}
  // Called whenever the tokens are drawn again (app.js renderTokens): a new view from the server, another map, the picture loaded.
  function render(){
    if(drag)return; // drawn again when the marker is let go
    if(!layer){layer=document.createElement("div");layer.setAttribute("id","mapPins");}
    if(layer.parentNode!==board)board.appendChild(layer);
    if(open&&(open.draft?open.draft.map!==viewMap()||!dm():!current()))close(false); // another map, or the pin is gone
    if(placing&&!dm())setPlacing(false);
    const list=pins().filter(p=>typeof p.id==="string"&&Number.isFinite(p.x)&&Number.isFinite(p.y));
    layer.replaceChildren(...list.map(marker),...(open&&open.draft?[marker(open.draft)]:[]));
    if(open&&!open.draft&&!dm())read(current()); // a player's open card follows what the DM changes
  }

  // ----- the card -----
  function read(p){part("Title").textContent=String(p.title);part("Note").textContent=String(p.note);}
  function fill(){
    const p=current();
    if(!p)return close(false);
    const edit=dm();
    part("Read").hidden=edit;part("Edit").hidden=!edit;
    if(edit){
      field.title.value=String(p.title);field.note.value=String(p.note);field.shown.checked=p.shown===true;
      part("Delete").textContent=open.draft?"Discard":"Delete";part("Status").textContent="";
    }else read(p);
    card.hidden=false;
  }
  function close(redraw=true){
    open=null;card.hidden=true;
    part("Title").textContent=part("Note").textContent="";field.title.value=field.note.value="";
    if(redraw)render();
  }
  function show(id){
    if(open&&open.id===id)return close();
    open={id};fill();render();
  }
  part("Close").onclick=()=>close();
  part("Edit").addEventListener("submit",e=>{
    e.preventDefault();
    if(!open||!dm())return;
    const title=field.title.value,note=field.note.value,shown=!!field.shown.checked,was=open;
    if(!title.trim()){part("Status").textContent="Give the pin a title first.";return;}
    const action=was.draft?{type:"pinAdd",map:was.draft.map,x:was.draft.x,y:was.draft.y,title,note,shown}:{type:"pinUpdate",map:viewMap(),id:was.id,changes:{title,note,shown}};
    // a refusal is said by sendTold and the card stays as it is
    sendTold(action).then(r=>{if(r.ok&&open===was)close();}).catch(()=>{});
  });
  part("Delete").onclick=()=>{
    if(!open||!dm())return;
    if(open.draft)return close();
    if(typeof confirm==="function"&&!confirm("Delete this pin?"))return;
    const was=open;
    sendTold({type:"pinRemove",map:viewMap(),id:was.id}).then(r=>{if(r.ok&&open===was)close();}).catch(()=>{});
  };
  card.addEventListener("keydown",e=>{if(e.key==="Escape"){e.preventDefault();e.stopPropagation();close();}});

  // ----- Add a pin: the DM's next press on the map places it -----
  function setPlacing(next){
    if(next&&(!dm()||busy())){
      if(dm()&&typeof toast==="function")toast("Close the wall editor or finish lining up the grid first.");
      return;
    }
    placing=!!next;
    if(placing&&typeof dismissMonsterPanel==="function")dismissMonsterPanel();
    if(placing&&typeof Ruler==="object"&&Ruler&&Ruler.isOn())Ruler.set(false); // measuring and placing both want the next press
    if(placing&&typeof RevealAreasPanel==="object"&&RevealAreasPanel)RevealAreasPanel.cancel(); // and so does an area drawn by hand (reveal-areas.js)
    addButton.setAttribute("aria-pressed",String(placing));
    addButton.classList.toggle("on",placing);
    stage.classList.toggle("pinning",placing);
    say(placing?"Click the map where the pin goes. Esc cancels.":"");
  }
  addButton.onclick=()=>setPlacing(!placing);
  // Opening the wall editor or the two-click alignment, switching Measure on or starting an area by hand ends placing.
  for(const id of ["#mapEditorOpen","#gridClickStart","#rulerBtn","#areaReveal","#areaHide"])if($(id)&&$(id).addEventListener)$(id).addEventListener("click",()=>{if(placing)setPlacing(false);});
  // Before the map's own handlers and the tokens': while placing, a press on the picture puts the pin there and nothing else.
  stage.addEventListener("pointerdown",e=>{
    if(!placing)return;
    if(!dm()||busy()){setPlacing(false);return;}
    if(e.pointerType==="mouse"&&e.button!==0)return;
    if(e.target&&e.target.closest&&e.target.closest("#initBar,#tokCard,#roomJump,#drawerBtn,#heroPreviewBanner,.map-pin"))return;
    e.preventDefault();e.stopImmediatePropagation();
    const r=picture.getBoundingClientRect();
    if(!(r.width>0&&r.height>0))return;
    const x=(e.clientX-r.left)/r.width,y=(e.clientY-r.top)/r.height;
    if(!(x>=0&&x<=1&&y>=0&&y<=1)){say("That click was outside the map picture. Click on the picture.");return;}
    setPlacing(false);
    open={draft:{map:viewMap(),x,y}};fill();render();
    if(field.title.focus)field.title.focus();
  },true);
  document.addEventListener("keydown",e=>{
    if(!placing)return;
    if(e.key==="Escape"){e.preventDefault();e.stopImmediatePropagation();setPlacing(false);}
    else if(typeof Ruler==="object"&&Ruler&&Ruler.isOn())setPlacing(false); // M switched Measure on
  },true);
  globalThis.MapPinsView={render,isPlacing:()=>placing,setPlacing};
})();
