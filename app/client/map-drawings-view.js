"use strict";
// Sketches on the map: the lines, arrows, freehand strokes, boxes, circles and labels the DM draws during play. The server
// sends each screen the sketches it may know of (state.drawings: map -> list; the DM all of them, a player only those shown
// to players that touch a square their hero has seen). Everyone has them drawn in one SVG layer that lies on the map picture,
// under the grid lines, a player's darkness and the tokens, and never takes a press itself.
// The DM's tools are in the Map tab ("Sketch on the map"): with a tool chosen, press, drag and let go on the map makes one
// sketch (Label: one click, then the text is typed in the panel). With no tool chosen a click on a sketch selects it.
// A label's text is only ever put on the page as text (textContent, a field's value), never as HTML.
(function(){
  if(typeof document!=="object"||typeof $!=="function"||typeof GridStyle!=="object"||typeof MapDrawings!=="object")return;
  const TOOLS={line:"Line",arrow:"Arrow",path:"Freehand",rect:"Box",circle:"Circle",text:"Label"};
  const stage=$("#stage"),board=$("#board"),picture=$("#map"),part=k=>$("#sketch"+k);
  const buttons=Object.fromEntries(Object.keys(TOOLS).map(k=>[k,part(TOOLS[k])]));
  const colour=part("Colour"),shownBox=part("Shown"),undo=part("Undo"),wipe=part("Clear"),removeButton=part("Remove"),status=part("Status"),
    form=part("LabelForm"),labelText=part("LabelText"),labelCancel=part("LabelCancel");
  if(!stage||!board||!picture||!stage.addEventListener||[...Object.values(buttons),colour,shownBox,undo,wipe,removeButton,status,form,labelText,labelCancel].some(el=>!el))return;
  const NS="http://www.w3.org/2000/svg",REFUSED="Close the wall editor or finish lining up the grid first.";
  const OWN="#initBar,#tokCard,#roomJump,#drawerBtn,#heroPreviewBanner,.door-marker"; // these keep their own presses while a tool is chosen
  const dm=()=>typeof isDM==="function"&&isDM();
  // The wall editor and the two-click grid alignment own every press on the map while they are open (as for the ruler and the pins).
  const busy=()=>(typeof MapEditorPanel==="object"&&!!MapEditorPanel&&!!MapEditorPanel.session)||(typeof clickAlign!=="undefined"&&!!clickAlign);
  const measuring=()=>typeof Ruler==="object"&&!!Ruler&&Ruler.isOn();
  let layer=null,tool=null,selected=null,showNew=true,note="",press=null;
  let drag=null;    // the stroke being drawn: { pointer, kind, map, points, far, tolerance, at }
  let pending=null; // the label that was placed and has no text yet: { map, point }
  function list(){
    const of=typeof state==="object"&&state?state.drawings:null,map=viewMap();
    const l=of&&typeof of==="object"&&typeof map==="string"&&Object.hasOwn(of,map)?of[map]:null;
    return Array.isArray(l)?l.filter(d=>d&&typeof d==="object"&&typeof d.id==="string"):[];
  }
  const current=()=>selected===null?null:list().find(d=>d.id===selected)||null;
  const hex=name=>{const c=GridStyle.colours().find(c=>c.name===name);return c?c.hex:null;};
  const ok=p=>!!p&&Number.isFinite(p.x)&&Number.isFinite(p.y);
  const unit=()=>typeof cell==="function"&&cell()>0?cell():30; // a grid square, in picture pixels
  const labelSize=()=>Math.max(12,unit()*.6);
  const n=v=>Math.round(v*100)/100;
  const fine=v=>Math.round(v*1e4)/1e4; // a place is kept to a ten-thousandth of the picture: less to send, and nothing to see

  // ----- drawing -----
  function make(tag,attrs){
    const el=document.createElementNS(NS,tag);
    for(const [k,v] of Object.entries(attrs))el.setAttribute(k,String(v));
    return el;
  }
  // One sketch as an SVG element in picture pixels (w x h), or nothing for one that cannot be drawn. Flat strokes in one of
  // the six named colours, as thick on screen at any zoom; dashed: not shown to players (the DM's screen only).
  function shape(d,w,h,{dashed=false,chosen=false}={}){
    const ink=hex(d.colour);
    if(!ink)return null;
    const X=p=>n(p.x*w),Y=p=>n(p.y*h),points=Array.isArray(d.points)&&d.points.length>=2&&d.points.every(ok)?d.points:null;
    const stroke={fill:"none",stroke:ink,"stroke-width":chosen?6:3,"stroke-linecap":"round","stroke-linejoin":"round","vector-effect":"non-scaling-stroke",...(dashed?{"stroke-dasharray":"8 6"}:{})};
    if(d.kind==="text"){
      if(!ok(d.point)||typeof d.text!=="string")return null;
      // Keep private labels readable: the same filled letters, with a
      // separate dashed line below them. Use the selection width estimate.
      const x=X(d.point),y=Y(d.point),size=labelSize();
      const el=make("text",{x,y,"font-size":n(size),"text-anchor":"middle","dominant-baseline":"central",
        fill:ink,stroke:"none",...(chosen?{"text-decoration":"underline"}:{})});
      el.textContent=d.text;
      if(!dashed)return el;
      const group=make("g",{}),half=Math.max(size*.3,[...d.text].length*size*.3),below=n(y+size*.8);
      group.appendChild(el);
      group.appendChild(make("line",{x1:n(x-half),y1:below,x2:n(x+half),y2:below,...stroke,"stroke-width":3}));
      return group;
    }
    if(d.kind==="mark"){ // where a label is about to go: a small cross
      if(!ok(d.point))return null;
      const x=X(d.point),y=Y(d.point),s=n(unit()*.25);
      return make("path",{d:`M ${n(x-s)} ${y} L ${n(x+s)} ${y} M ${x} ${n(y-s)} L ${x} ${n(y+s)}`,...stroke});
    }
    if(d.kind==="circle")return ok(d.centre)&&d.radius>0?make("circle",{cx:X(d.centre),cy:Y(d.centre),r:n(d.radius*w),...stroke}):null;
    if(!points)return null;
    const [a,b]=points;
    if(d.kind==="line")return make("line",{x1:X(a),y1:Y(a),x2:X(b),y2:Y(b),...stroke});
    if(d.kind==="rect")return make("rect",{x:Math.min(X(a),X(b)),y:Math.min(Y(a),Y(b)),width:n(Math.abs(X(b)-X(a))),height:n(Math.abs(Y(b)-Y(a))),...stroke});
    if(d.kind==="path")return make("polyline",{points:points.map(p=>X(p)+","+Y(p)).join(" "),...stroke});
    if(d.kind!=="arrow")return null;
    // the head: two flat lines back from the tip, half a square long and never more than half the arrow
    const ax=X(a),ay=Y(a),bx=X(b),by=Y(b),head=Math.min(unit()*.5,Math.hypot(bx-ax,by-ay)/2),turn=Math.atan2(by-ay,bx-ax);
    const wing=side=>n(bx-head*Math.cos(turn+side*.5))+" "+n(by-head*Math.sin(turn+side*.5));
    return make("path",{d:`M ${ax} ${ay} L ${bx} ${by} M ${wing(1)} L ${bx} ${by} L ${wing(-1)}`,...stroke});
  }
  const draft=()=>drag?{kind:drag.kind,colour:colour.value,...(drag.kind==="circle"?{centre:drag.points[0],radius:radiusOf(drag)}:{points:drag.kind==="path"?drag.points:[drag.points[0],drag.points.at(-1)]})}
    :pending?{kind:"mark",point:pending.point,colour:colour.value}:null;
  const radiusOf=d=>{const a=d.points[0],b=d.points.at(-1);return fine(Math.min(1,Math.hypot((b.x-a.x)*W(),(b.y-a.y)*Hh())/W()));}; // in widths of the picture
  // Called whenever the tokens are drawn again (app.js renderTokens): a new view from the server, another map, the picture loaded.
  function render(){
    if(!layer)layer=make("svg",{id:"mapSketches",preserveAspectRatio:"none"});
    if(layer.parentNode!==board){
      const tokens=$("#tokens"); // before the tokens' layer: under the grid lines, the darkness and every token
      if(tokens&&tokens.parentNode===board&&board.insertBefore)board.insertBefore(layer,tokens);else board.appendChild(layer);
    }
    const on=dm(),map=viewMap();
    if(!on||(drag&&drag.map!==map)||(pending&&pending.map!==map)){drag=null;pending=null;if(!on)tool=null;}
    if(selected!==null&&(!on||!current()))selected=null; // another map, or the sketch is gone
    const w=W(),h=Hh(),out=[];
    if(w>0&&h>0){
      layer.setAttribute("viewBox","0 0 "+w+" "+h);
      for(const d of list()){const el=shape(d,w,h,{dashed:d.shown===false,chosen:d.id===selected});if(el)out.push(el);}
      const now=draft(),el=now&&shape(now,w,h,{dashed:!showNew});
      if(el)out.push(el);
    }
    layer.replaceChildren(...out);
    controls();
  }
  const NAMES={line:"line",arrow:"arrow",path:"freehand stroke",rect:"box",circle:"circle",text:"label"};
  function controls(){
    const on=dm(),cur=current(),some=list().length>0;
    for(const k of Object.keys(buttons)){buttons[k].setAttribute("aria-pressed",String(tool===k));buttons[k].classList.toggle("on",tool===k);}
    stage.classList.toggle("sketching",!!tool);
    undo.disabled=wipe.disabled=!on||!some;
    removeButton.disabled=!cur;
    shownBox.checked=cur?cur.shown!==false:showNew; // with a sketch selected the box is that sketch's own
    form.hidden=!pending;
    status.textContent=note||(pending?"Type the label, then select Add label. Esc cancels."
      :tool==="text"?"Label: click the map where the label goes. Esc stops."
      :tool?TOOLS[tool]+": press on the map, drag and let go. Esc stops."
      :cur?"Selected: "+cur.colour+" "+(NAMES[cur.kind]||"sketch")+(cur.shown===false?", not shown to players":"")+". Show to players and Remove selected now act on it.":"");
  }

  // ----- the tools -----
  function setTool(next){
    if(next&&(!dm()||busy())){
      if(dm()&&typeof toast==="function")toast(REFUSED);
      return;
    }
    tool=next||null;drag=null;pending=null;note="";labelText.value="";
    if(tool){
      if(typeof dismissMonsterPanel==="function")dismissMonsterPanel();
      selected=null;
      if(measuring())Ruler.set(false); // one way of pressing on the map at a time
      if(typeof RevealAreasPanel==="object"&&RevealAreasPanel)RevealAreasPanel.cancel();
      if(typeof MapPinsView==="object"&&MapPinsView&&MapPinsView.isPlacing())MapPinsView.setPlacing(false);
    }
    render();
  }
  for(const k of Object.keys(buttons))buttons[k].onclick=()=>setTool(tool===k?null:k);
  // Opening the wall editor or the two-click alignment, switching Measure on, starting an area by hand or a pin ends sketching.
  for(const id of ["#mapEditorOpen","#gridClickStart","#rulerBtn","#areaReveal","#areaHide","#mapPinAdd"])if($(id)&&$(id).addEventListener)$(id).addEventListener("click",()=>{if(tool)setTool(null);});
  const add=drawing=>sendTold({type:"drawingAdd",map:viewMap(),drawing});
  const place=e=>{const r=picture.getBoundingClientRect();return r.width>0&&r.height>0?{x:fine((e.clientX-r.left)/r.width),y:fine((e.clientY-r.top)/r.height),width:r.width}:null;};
  const inside=v=>Math.min(Math.max(v,0),1);
  // The finished stroke as the drawing to send, or nothing when it is too small to be one.
  function finished(d){
    const a=d.points[0],b=d.points.at(-1),look={colour:colour.value,shown:showNew};
    if(d.far<4)return null; // screen pixels: a click, not a drag
    if(d.kind==="path"){
      // thinned by the module's own rule, to its 64 points at most; a stroke left with two gets its middle back
      let points=MapDrawings.simplify(d.points,d.tolerance);
      if(points.length<2)return null;
      if(points.length===2)points=[points[0],{x:(points[0].x+points[1].x)/2,y:(points[0].y+points[1].y)/2},points[1]];
      return {kind:"path",points,...look};
    }
    if(d.kind==="circle"){const radius=radiusOf(d);return radius>0?{kind:"circle",centre:a,radius,...look}:null;}
    return a.x===b.x&&a.y===b.y?null:{kind:d.kind,points:[a,b],...look};
  }
  // Before the map's own handlers and the tokens': while a tool is chosen, a press starts a sketch and nothing else.
  stage.addEventListener("pointerdown",e=>{
    press={x:e.clientX,y:e.clientY};
    if(!tool)return;
    if(!dm()||busy()){setTool(null);return;}
    if(e.pointerType==="mouse"&&e.button!==0)return;
    if(e.target&&e.target.closest&&e.target.closest(OWN))return;
    e.preventDefault();e.stopImmediatePropagation();
    if(drag)return; // a second finger does nothing
    const p=place(e);
    if(!p)return;
    if(!(p.x>=0&&p.x<=1&&p.y>=0&&p.y<=1)){note="That press was outside the map picture. Start on the picture.";return controls();}
    note="";
    if(tool==="text"){
      pending={map:viewMap(),point:{x:p.x,y:p.y}};labelText.value="";
      render();
      if(labelText.focus)labelText.focus();
      return;
    }
    drag={pointer:e.pointerId,kind:tool,map:viewMap(),points:[{x:p.x,y:p.y}],far:0,tolerance:1.5/p.width,at:[e.clientX,e.clientY],from:[e.clientX,e.clientY]};
    try{stage.setPointerCapture(e.pointerId);}catch{}
    render();
  },true);
  function follow(e){
    const p=place(e);
    if(!p)return;
    const q={x:inside(p.x),y:inside(p.y)};
    drag.far=Math.max(drag.far,Math.hypot(e.clientX-drag.from[0],e.clientY-drag.from[1]));
    if(drag.kind!=="path")drag.points[1]=q;
    else if(Math.hypot(e.clientX-drag.at[0],e.clientY-drag.at[1])>=2&&drag.points.length<4000){drag.points.push(q);drag.at=[e.clientX,e.clientY];}
  }
  stage.addEventListener("pointermove",e=>{
    if(!drag||e.pointerId!==drag.pointer)return;
    follow(e);render();
  },true);
  stage.addEventListener("pointerup",e=>{
    if(!drag||e.pointerId!==drag.pointer)return;
    follow(e);
    const d=drag,made=d.map===viewMap()&&dm()?finished(d):null;
    drag=null;
    if(made)add(made).catch(()=>{}); // a refusal is said by sendTold; the sketch comes back from the server
    else note="That was too short to be a sketch. Press, drag and let go.";
    render();
  },true);
  stage.addEventListener("pointercancel",e=>{if(drag&&e.pointerId===drag.pointer){drag=null;render();}},true);

  // ----- the label's text: typed in the panel -----
  form.addEventListener("submit",e=>{
    e.preventDefault();
    if(!pending||!dm())return;
    const text=String(labelText.value).trim(),was=pending;
    if(!text||[...text].length>40||/[\x00-\x1f\x7f-\x9f]/.test(text)){note="A label needs 1 to 40 characters.";return controls();}
    note="";
    sendTold({type:"drawingAdd",map:was.map,drawing:{kind:"text",point:was.point,text,colour:colour.value,shown:showNew}})
      .then(r=>{if(r.ok&&pending===was){pending=null;labelText.value="";render();}}).catch(()=>{});
  });
  labelCancel.onclick=()=>{pending=null;labelText.value="";note="";render();};

  // ----- the list: remove the last, all, or the selected one; show or stop showing the selected one -----
  const remove=id=>sendTold({type:"drawingRemove",map:viewMap(),id}).catch(()=>{});
  undo.onclick=()=>{const l=list();if(dm()&&l.length)remove(l.at(-1).id);};
  wipe.onclick=()=>{
    if(!dm()||!list().length||!confirm("Clear all sketches on this map?"))return;
    sendTold({type:"drawingsClear",map:viewMap()}).catch(()=>{});
  };
  removeButton.onclick=()=>{const cur=current();if(dm()&&cur)remove(cur.id);};
  shownBox.addEventListener("change",()=>{
    const cur=current(),shown=!!shownBox.checked;
    if(!cur){showNew=shown;return render();} // for the sketches made from now on
    if(dm())sendTold({type:"drawingUpdate",map:viewMap(),id:cur.id,changes:{shown}}).then(r=>{if(!r.ok)controls();}).catch(()=>{});
  });
  colour.addEventListener("change",()=>{if(drag||pending)render();});

  // ----- selecting: with no tool chosen, the DM's click on a sketch -----
  // The layer takes no press (it lies under the tokens), so the sketch under a click is worked out here, in screen pixels.
  function sketchAt(e){
    const r=picture.getBoundingClientRect();
    if(!(r.width>0&&r.height>0))return null;
    const px=e.clientX-r.left,py=e.clientY-r.top,S=p=>({x:p.x*r.width,y:p.y*r.height}),l=list();
    const toLine=(a,b)=>{
      const dx=b.x-a.x,dy=b.y-a.y,len=dx*dx+dy*dy,t=len?Math.max(0,Math.min(1,((px-a.x)*dx+(py-a.y)*dy)/len)):0;
      return Math.hypot(px-a.x-t*dx,py-a.y-t*dy);
    };
    const along=points=>Math.min(...points.slice(1).map((p,i)=>toLine(points[i],p)));
    for(let i=l.length-1;i>=0;i--){ // the one drawn last lies on top
      const d=l[i];
      let away=Infinity;
      if(!hex(d.colour))continue;
      if(d.kind==="circle"){if(ok(d.centre)&&d.radius>0){const c=S(d.centre);away=Math.abs(Math.hypot(px-c.x,py-c.y)-d.radius*r.width);}}
      else if(d.kind==="text"){
        if(ok(d.point)&&typeof d.text==="string"){const c=S(d.point),high=labelSize()*r.width/W(),wide=[...d.text].length*high*.6;away=Math.max(Math.abs(px-c.x)-wide/2,Math.abs(py-c.y)-high/2,0);}
      }else if(Array.isArray(d.points)&&d.points.length>=2&&d.points.every(ok)){
        const [a,b]=d.points.map(S);
        away=d.kind==="rect"?along([a,{x:b.x,y:a.y},b,{x:a.x,y:b.y},a]):along(d.points.map(S));
      }
      if(away<=8)return d.id;
    }
    return null;
  }
  stage.addEventListener("click",e=>{
    if(tool||!dm()||busy()||measuring())return;
    if((typeof RevealAreasPanel==="object"&&RevealAreasPanel&&typeof RevealAreasPanel.mode==="function"&&RevealAreasPanel.mode())||(typeof MapPinsView==="object"&&MapPinsView&&MapPinsView.isPlacing()))return;
    if(press&&Math.hypot(e.clientX-press.x,e.clientY-press.y)>6)return; // the map was dragged
    if(e.target&&e.target.closest&&e.target.closest(OWN+",.token,.map-pin"))return;
    if(typeof sel!=="undefined"&&sel)return; // with a token selected, a click on the map sends that token there
    const id=sketchAt(e);
    if(id===selected)return;
    selected=id;note="";render();
  });
  document.addEventListener("keydown",e=>{
    if(tool){
      if(e.key==="Escape"){e.preventDefault();e.stopImmediatePropagation();setTool(null);}
      else if(measuring())setTool(null); // M switched Measure on
      return;
    }
    if(selected===null)return;
    if(e.key==="Escape"){selected=null;render();return;}
    if(e.key!=="Delete"||!dm())return;
    const at=document.activeElement;
    if(at&&(/INPUT|TEXTAREA|SELECT/.test(at.tagName||"")||at.isContentEditable))return;
    if($("#sheet")&&!$("#sheet").hidden)return;
    const cur=current();
    if(cur){e.preventDefault();remove(cur.id);}
  },true);
  globalThis.MapDrawingsView={render,tool:()=>tool,setTool,selected:()=>selected};
})();
