"use strict";
// The measuring ruler, for the DM and the players. While Measure is on, a press on the map starts a line and dragging
// stretches it to the square under the pointer; letting go clears it. It is drawn on this screen only: nothing is sent.
// The arithmetic is in ruler-core.js. With terrain elevation (Phase 16C) each end has a height: a token's flying height, else
// the ground under it; for the DM the ground under an empty square is asked of the server (GET /api/elevation-ground, DM
// only). A player's screen knows only its own tokens' ground and any token's flying height, and never asks for more.
(function(){
  if(typeof document!=="object"||typeof $!=="function"||typeof RulerCore!=="object")return;
  const stage=$("#stage"),button=$("#rulerBtn"),picture=$("#map");
  if(!stage||!button||!picture||!stage.addEventListener)return;
  const NS="http://www.w3.org/2000/svg";
  let on=false,drag=null,svg=null,line=null,dots=[],text=null;
  // The wall editor and the two-click grid alignment own every press on the map while they are open.
  const busy=()=>(typeof MapEditorPanel==="object"&&!!MapEditorPanel&&!!MapEditorPanel.session)||(typeof clickAlign!=="undefined"&&!!clickAlign);
  function build(){
    svg=document.createElementNS(NS,"svg");svg.setAttribute("id","rulerOverlay");
    line=document.createElementNS(NS,"line");svg.appendChild(line);
    for(let i=0;i<2;i++){const c=document.createElementNS(NS,"circle");c.setAttribute("r","4");svg.appendChild(c);dots.push(c);}
    text=document.createElement("div");text.setAttribute("id","rulerLabel");
    svg.style.display=text.style.display="none";
    stage.appendChild(svg);stage.appendChild(text);
  }
  function clear(){
    drag=null;
    if(svg)svg.style.display=text.style.display="none";
  }
  const box=()=>({r:picture.getBoundingClientRect(),width:W(),height:Hh()});
  // ----- heights of the two ends (Phase 16C) -----
  const dm=()=>typeof isDM==="function"&&!!isDM();
  const here=()=>typeof state==="object"&&state&&Array.isArray(state.tokens)&&typeof viewMap==="function"?state.tokens.filter(t=>t&&t.map===viewMap()):[];
  // the token drawn on a square (the last one drawn when several are), or null
  function tokenOn(sq,size,width,height){
    let found=null;
    for(const t of here()){
      const r=(Number(t.size)>0?Number(t.size):1)*size/2;
      if(Math.abs(t.x*width-sq.x)<r&&Math.abs(t.y*height-sq.y)<r)found=t;
    }
    return found;
  }
  const mine=t=>typeof flyOwner==="function"&&!!flyOwner(t);
  // the DM's ground under empty squares: map -> {key: feet} (feet null: the map has no elevation), asked a few at a time
  let ground={map:null,flat:false,feet:new Map(),asking:new Set(),timer:null};
  const forget=()=>{if(ground.timer&&typeof clearTimeout==="function")clearTimeout(ground.timer);ground={map:null,flat:false,feet:new Map(),asking:new Set(),timer:null};};
  function ask(){
    ground.timer=null;
    const map=ground.map,keys=[...ground.asking].filter(k=>!ground.feet.has(k)).slice(0,64);
    if(!map||!keys.length||typeof fetch!=="function")return;
    const headers={"X-Role":me.role,"X-Name":me.name,...(typeof connection==="string"?{"X-Connection":connection}:{})};
    fetch("/api/elevation-ground?map="+encodeURIComponent(map)+"&points="+encodeURIComponent(keys.join(";")),{headers})
      .then(r=>r.ok?r.json():null).then(data=>{
        if(!data||ground.map!==map)return;
        if(data.feet===null)ground.flat=true;else if(!Array.isArray(data.feet))return;
        else keys.forEach((k,i)=>{if(Number.isFinite(data.feet[i]))ground.feet.set(k,data.feet[i]);});
        keys.forEach(k=>ground.asking.delete(k));
        draw();
      }).catch(()=>{});
  }
  function groundAt(sq,width,height){
    const map=typeof viewMap==="function"?viewMap():null;
    if(ground.map!==map){forget();ground.map=map;}
    if(ground.flat)return 0;
    const key=(Math.min(1,Math.max(0,sq.x/width))).toFixed(5)+","+(Math.min(1,Math.max(0,sq.y/height))).toFixed(5);
    if(ground.feet.has(key))return ground.feet.get(key);
    if(!ground.asking.has(key)){ground.asking.add(key);if(!ground.timer)ground.timer=typeof setTimeout==="function"?setTimeout(ask,60):(Promise.resolve().then(ask),true);}
    return undefined; // not known yet: the line is flat until the answer comes
  }
  // A number when known, null when this screen may not know it, undefined while the DM's screen is still asking.
  function heightAt(sq,size,width,height){
    const t=tokenOn(sq,size,width,height);
    if(t&&Number.isInteger(t.fly))return t.fly;
    if(t&&(dm()||mine(t)))return Number.isFinite(t.ground)?t.ground:0;
    return dm()?groundAt(sq,width,height):null;
  }
  // Drawn in screen pixels over the stage, so the line is the same thickness at any zoom.
  function draw(){
    if(!drag)return;
    const {r,width,height}=box(),s=stage.getBoundingClientRect(),grid=currentMapGrid();
    const g={width,height,squareSizePx:grid.squareSizePx,offsetXPx:grid.offsetXPx,offsetYPx:grid.offsetYPx};
    const flat=RulerCore.measure(g,drag.from,RulerCore.picturePoint(r,width,height,drag.to.clientX,drag.to.clientY));
    if(!flat){if(svg)svg.style.display=text.style.display="none";return;}
    const m=RulerCore.measure3d(g,flat.from,flat.to,{fromFt:heightAt(flat.from,g.squareSizePx,width,height),toFt:heightAt(flat.to,g.squareSizePx,width,height)})||flat;
    if(!svg)build();
    const screen=p=>({x:r.left-s.left+p.x/width*r.width,y:r.top-s.top+p.y/height*r.height});
    const a=screen(m.from),b=screen(m.to);
    line.setAttribute("x1",a.x);line.setAttribute("y1",a.y);line.setAttribute("x2",b.x);line.setAttribute("y2",b.y);
    [a,b].forEach((p,i)=>{dots[i].setAttribute("cx",p.x);dots[i].setAttribute("cy",p.y);});
    text.textContent=m.heightFeet?m.label.split(" · ").join("\n"):m.label;text.style.whiteSpace=m.heightFeet?"pre-line":""; // heights: one fact a row
    svg.style.display=text.style.display="";
    // beside the far end, and kept inside the stage near its top and right edges (a longer label by its own width)
    const wide=Math.max(150,Math.ceil(text.offsetWidth||0)+2);
    text.style.left=Math.max(0,Math.min(b.x+12,s.width-wide))+"px";text.style.top=Math.max(0,b.y-36)+"px";
  }
  function set(next){
    if(next&&busy()){
      if(typeof toast==="function")toast("Close the wall editor or finish lining up the grid first.");
      return;
    }
    if(next&&typeof RevealAreasPanel==="object")RevealAreasPanel.cancel(); // drawing an area by hand ends where measuring starts (reveal-areas.js)
    on=!!next;clear();if(on)forget(); // the DM's ground is asked afresh each time measuring starts
    button.setAttribute("aria-pressed",String(on));
    button.classList.toggle("on",on);
    stage.classList.toggle("measuring",on);
  }
  button.onclick=()=>set(!on);
  // Opening the wall editor or the two-click alignment ends measuring.
  for(const id of ["#mapEditorOpen","#gridClickStart"])if($(id)&&$(id).addEventListener)$(id).addEventListener("click",()=>{if(on)set(false);});

  // Before the map's own handlers and the tokens': while measuring, a press starts a line and nothing else.
  stage.addEventListener("pointerdown",e=>{
    if(!on)return;
    if(busy()){set(false);return;}
    if(e.pointerType==="mouse"&&e.button!==0)return;
    if(e.target&&e.target.closest&&e.target.closest("#initBar,#tokCard,#roomJump,#drawerBtn,#heroPreviewBanner,.door-marker"))return;
    e.preventDefault();e.stopImmediatePropagation();
    if(drag)return; // a second finger does nothing
    // the start is kept as a place in the picture, so it stays on its square if the map is zoomed meanwhile
    const {r,width,height}=box(),from=RulerCore.picturePoint(r,width,height,e.clientX,e.clientY);
    if(!from)return;
    drag={id:e.pointerId,from,to:{clientX:e.clientX,clientY:e.clientY}};
    try{stage.setPointerCapture(e.pointerId);}catch{}
    draw();
  },true);
  stage.addEventListener("pointermove",e=>{
    if(!drag||e.pointerId!==drag.id)return;
    drag.to={clientX:e.clientX,clientY:e.clientY};draw();
  },true);
  for(const type of ["pointerup","pointercancel"])stage.addEventListener(type,e=>{if(drag&&e.pointerId===drag.id)clear();},true);
  stage.addEventListener("wheel",draw); // zooming in the middle of a measurement keeps the line on its squares

  // M switches measuring on and off, Esc leaves it; never while typing in a field or with a character sheet open.
  document.addEventListener("keydown",e=>{
    if(on&&e.key==="Escape"){e.preventDefault();e.stopImmediatePropagation();set(false);return;}
    if((e.key!=="m"&&e.key!=="M")||e.ctrlKey||e.metaKey||e.altKey||e.repeat)return;
    const at=document.activeElement;
    if(at&&(/INPUT|TEXTAREA|SELECT/.test(at.tagName||"")||at.isContentEditable))return;
    if($("#sheet")&&!$("#sheet").hidden)return;
    e.preventDefault();set(!on);
  },true);
  globalThis.Ruler={isOn:()=>on,set};
})();
