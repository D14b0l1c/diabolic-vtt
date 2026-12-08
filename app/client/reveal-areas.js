"use strict";
// Areas the DM reveals or hides by hand: "Reveal an area" and "Hide an area" in the Map tab.
// Two layers, the first free of the page so it runs in tests as it does in the browser:
//   RevealAreasUI          the arithmetic: a dragged rectangle as whole grid squares, in fractions of the picture
//   the block at the end   the page itself: the buttons, the drag on the map, the list and the outlines
// After one of the two buttons the next press and drag on the map makes one rectangle, which is sent to the server
// (revealAreaAdd); Esc cancels. The server keeps the list for each map and changes what the players are sent; this screen
// only draws the DM flat dashed outlines. Nothing here runs for a player: a player's state has no such list.
(function(root,factory){
  if(typeof module==="object"&&module.exports)module.exports=factory();
  else root.RevealAreasUI=factory();
})(typeof globalThis==="object"?globalThis:this,function(){
  const finite=n=>typeof n==="number"&&Number.isFinite(n);
  const whole=n=>Math.floor(n+8*Number.EPSILON*Math.max(1,Math.abs(n)));
  // grid: {width, height, squareSizePx, offsetXPx, offsetYPx} in picture pixels; a and b: two picture points, anywhere.
  // The rectangle of whole squares from the square under a to the square under b, as {x, y, w, h} in fractions of the
  // picture. A point outside the squares counts as the nearest one. Nothing when the picture holds no whole square.
  function rectFor(grid,a,b){
    if(!grid||!a||!b||![grid.width,grid.height,grid.squareSizePx,grid.offsetXPx,grid.offsetYPx,a.x,a.y,b.x,b.y].every(finite))return null;
    const {width,height,squareSizePx:s,offsetXPx:ox,offsetYPx:oy}=grid;
    if(!(width>0)||!(height>0)||!(s>0)||ox<0||oy<0)return null;
    const cols=whole((width-ox)/s),rows=whole((height-oy)/s);
    if(cols<1||rows<1)return null;
    const at=(p,o,n)=>Math.max(0,Math.min(n-1,Math.floor((p-o)/s)));
    const c0=Math.min(at(a.x,ox,cols),at(b.x,ox,cols)),c1=Math.max(at(a.x,ox,cols),at(b.x,ox,cols));
    const r0=Math.min(at(a.y,oy,rows),at(b.y,oy,rows)),r1=Math.max(at(a.y,oy,rows),at(b.y,oy,rows));
    const x=Math.min(1,(ox+c0*s)/width),y=Math.min(1,(oy+r0*s)/height);
    const w=Math.min((c1-c0+1)*s/width,1-x),h=Math.min((r1-r0+1)*s/height,1-y);
    return w>0&&h>0?{x,y,w,h}:null;
  }
  const countText=n=>"Hand-made areas: "+n;
  const NAMES={reveal:"Revealed",hide:"Hidden"};
  return Object.freeze({rectFor,countText,NAMES});
});

// ---------- the page ----------
(function(){
  if(typeof document!=="object"||typeof $!=="function"||typeof RevealAreasUI!=="object")return;
  const stage=$("#stage"),board=$("#board"),picture=$("#map");
  const buttons={reveal:$("#areaReveal"),hide:$("#areaHide")},count=$("#areaCount"),undo=$("#areaUndo"),wipe=$("#areaClear"),status=$("#areaStatus");
  if(!stage||!board||!picture||!buttons.reveal||!buttons.hide||!count||!undo||!wipe||!status||!stage.addEventListener)return;
  const dm=()=>typeof isDM==="function"&&isDM();
  let mode=null,drag=null,marks=null,drawn=null; // mode: "reveal" or "hide" while the next drag makes an area
  // The wall editor and the two-click grid alignment own every press on the map while they are open.
  const busy=()=>(typeof MapEditorPanel==="object"&&!!MapEditorPanel&&!!MapEditorPanel.session)||(typeof clickAlign!=="undefined"&&!!clickAlign);
  const list=()=>{const all=dm()&&state.revealAreas,l=all&&all[viewMap()];return Array.isArray(l)?l:[];};
  const point=e=>{const r=picture.getBoundingClientRect();return r.width>0&&r.height>0?{x:(e.clientX-r.left)/r.width*W(),y:(e.clientY-r.top)/r.height*Hh()}:null;};
  const draft=()=>{
    if(!drag)return null;
    const g=currentMapGrid();
    return RevealAreasUI.rectFor({width:W(),height:Hh(),squareSizePx:g.squareSizePx,offsetXPx:g.offsetXPx,offsetYPx:g.offsetYPx},drag.from,drag.to);
  };
  // The list's line and buttons, and the outlines over the map: made again only when something of them changed.
  function render(){
    const on=dm(),l=list(),rect=draft(),zoom=typeof view==="object"&&view.z>0?view.z:1;
    count.textContent=RevealAreasUI.countText(l.length);
    undo.disabled=wipe.disabled=!on||!l.length;
    for(const k of ["reveal","hide"]){buttons[k].setAttribute("aria-pressed",String(mode===k));buttons[k].classList.toggle("on",mode===k);}
    status.textContent=mode?"Drag a rectangle on the map. Esc cancels.":"";
    stage.classList.toggle("area-drawing",!!mode);
    const key=JSON.stringify([on?viewMap():null,l,rect,mode,W(),Hh(),zoom]);
    if(key===drawn)return;
    drawn=key;
    if(!marks&&!l.length&&!rect)return;
    if(!marks){marks=document.createElement("div");marks.setAttribute("id","areaMarks");board.appendChild(marks);}
    marks.textContent="";
    const add=(kind,r,more)=>{
      const el=document.createElement("div"),name=document.createElement("span");
      el.className=kind+(more||"");
      // the outline and the word keep their size on screen at any zoom
      Object.assign(el.style,{left:r.x*W()+"px",top:r.y*Hh()+"px",width:r.w*W()+"px",height:r.h*Hh()+"px",borderWidth:2/zoom+"px",fontSize:12/zoom+"px"});
      name.textContent=RevealAreasUI.NAMES[kind];
      el.appendChild(name);marks.appendChild(el);
    };
    for(const p of l)if(p&&p.rect&&RevealAreasUI.NAMES[p.kind])add(p.kind,p.rect);
    if(rect)add(mode,rect," draft");
  }
  function set(next){
    if(next&&!dm())return;
    if(next&&busy()){
      if(typeof toast==="function")toast("Close the wall editor or finish lining up the grid first.");
      return;
    }
    if(next&&typeof Ruler==="object"&&Ruler.isOn())Ruler.set(false); // one way of dragging on the map at a time
    mode=next||null;drag=null;
    if(mode&&typeof dismissMonsterPanel==="function")dismissMonsterPanel();
    render();
  }
  for(const k of ["reveal","hide"])buttons[k].onclick=()=>set(mode===k?null:k);
  undo.onclick=()=>{const n=list().length;if(n)sendTold({type:"revealAreaRemove",map:viewMap(),index:n-1});};
  wipe.onclick=()=>{
    if(!list().length||!confirm("Clear all hand-made areas on this map? Players see it again as their heroes do."))return;
    sendTold({type:"revealAreasClear",map:viewMap()});
  };
  // Opening the wall editor or the two-click alignment ends it. (Measure ends it from ruler.js.)
  for(const id of ["#mapEditorOpen","#gridClickStart"])if($(id)&&$(id).addEventListener)$(id).addEventListener("click",()=>{if(mode)set(null);});

  // Before the map's own handlers and the tokens': while an area is being made, a press starts the rectangle and nothing else.
  stage.addEventListener("pointerdown",e=>{
    if(!mode)return;
    if(busy()||!dm()){set(null);return;}
    if(e.pointerType==="mouse"&&e.button!==0)return;
    if(e.target&&e.target.closest&&e.target.closest("#initBar,#tokCard,#roomJump,#drawerBtn,#heroPreviewBanner,.door-marker"))return;
    e.preventDefault();e.stopImmediatePropagation();
    if(drag)return; // a second finger does nothing
    const from=point(e);
    if(!from)return;
    drag={id:e.pointerId,from,to:from,map:viewMap()};
    try{stage.setPointerCapture(e.pointerId);}catch{}
    render();
  },true);
  stage.addEventListener("pointermove",e=>{
    if(!drag||e.pointerId!==drag.id)return;
    drag.to=point(e)||drag.to;render();
  },true);
  stage.addEventListener("pointerup",e=>{
    if(!drag||e.pointerId!==drag.id)return;
    drag.to=point(e)||drag.to;
    const rect=draft(),kind=mode,map=drag.map;
    set(null);
    if(rect&&map===viewMap())sendTold({type:"revealAreaAdd",map,patch:{kind,rect}});
  },true);
  stage.addEventListener("pointercancel",e=>{if(drag&&e.pointerId===drag.id){drag=null;render();}},true);
  stage.addEventListener("wheel",()=>setTimeout(render,0)); // the outlines keep their thickness when the map is zoomed

  document.addEventListener("keydown",e=>{
    if(mode&&e.key==="Escape"){e.preventDefault();e.stopImmediatePropagation();set(null);}
  },true);
  globalThis.RevealAreasPanel={render,mode:()=>mode,cancel:()=>{if(mode)set(null);}};
  render();
})();
