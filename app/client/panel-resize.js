"use strict";
// Drag the inner edge of the DM's Scene panel or of the menu to make it wider or narrower (also with the arrow keys when the
// edge has the focus; a double-click or Home puts the panel back to its normal width). The edge tells a screen reader the
// width in pixels (aria-valuenow, between aria-valuemin and aria-valuemax). The width is remembered for each panel in this
// browser. It is at least 240 pixels and at most 45% of the window. Phones ignore it: there the panels are drawers.
(function(root,factory){
  if(typeof module==="object"&&module.exports)module.exports=factory();
  else root.PanelResize=factory();
})(typeof globalThis==="object"?globalThis:this,function(){
  const MIN=240,MAX_SHARE=.45,STEP=16;
  const PANELS=Object.freeze({scene:"dvtt-width-scene",menu:"dvtt-width-menu"});
  // the width a panel may have in a window this wide; null when nothing usable was given
  function clamp(width,viewport){
    const w=Number(width),v=Number(viewport);
    if(!Number.isFinite(w)||!Number.isFinite(v)||v<=0)return null;
    return Math.round(Math.max(MIN,Math.min(w,Math.max(MIN,v*MAX_SHARE))));
  }
  function stored(store,panel){
    try{const v=Number(store.getItem(PANELS[panel]));return Number.isFinite(v)&&v>0?v:null;}catch{return null;}
  }
  function store(storage,panel,width){
    try{if(width==null)storage.removeItem(PANELS[panel]);else storage.setItem(PANELS[panel],String(Math.round(width)));}catch{}
  }
  // The inline width a panel gets: none on a phone or when nothing is remembered (the style sheet's own width then holds).
  function widthFor(storage,panel,viewport,phone){
    if(phone)return "";
    const w=stored(storage,panel);
    return w==null?"":clamp(w,viewport)+"px";
  }
  // The width a drag gives: from the panel's outer edge to the pointer.
  function dragWidth(panel,rect,clientX){
    return panel==="scene"?clientX-rect.left:rect.right-clientX;
  }
  // What the edge tells a screen reader: the width now and the range it may take in a window this wide.
  function values(width,viewport){
    const max=Math.round(Math.max(MIN,Number(viewport)*MAX_SHARE))||MIN;
    return {now:Math.round(Number(width))||0,min:MIN,max};
  }
  // ---------- in the page ----------
  function attach(doc,win,hooks){
    const app=doc.querySelector("#app");if(!app)return null;
    const panels={scene:doc.querySelector("#scene"),menu:app.querySelector(":scope > aside:not(#scene)")};
    const phone=()=>hooks.phone();
    // the monster card keeps clear of the menu: its distance from the right edge follows the menu's width (style.css)
    const share=()=>{const w=panels.menu&&panels.menu.style.width;if(w)doc.documentElement.style.setProperty("--menu-width",w);else doc.documentElement.style.removeProperty("--menu-width");};
    const grips={};
    const tell=()=>{for(const [name,el] of Object.entries(panels)){const g=grips[name];if(!el||!g)continue;const v=values(el.getBoundingClientRect().width,win.innerWidth);
      g.setAttribute("aria-valuenow",String(v.now));g.setAttribute("aria-valuemin",String(v.min));g.setAttribute("aria-valuemax",String(v.max));}};
    const apply=()=>{for(const [name,el] of Object.entries(panels))if(el)el.style.width=widthFor(win.localStorage,name,win.innerWidth,phone());share();tell();};
    const refit=()=>{if(hooks.refit)hooks.refit();};
    for(const [name,el] of Object.entries(panels)){
      if(!el)continue;
      const grip=doc.createElement("div");
      grip.className="panel-grip "+name+(name==="scene"?" dm-only":"");
      grip.tabIndex=0;grip.setAttribute("role","separator");grip.setAttribute("aria-orientation","vertical");
      grip.setAttribute("aria-label",(name==="scene"?"Scene panel":"Menu")+" width: drag, or use the arrow keys; Home for the normal width");grips[name]=grip;
      grip.title="Drag to change the width. Double-click for the normal width.";
      // the Scene panel's grip sits on its right edge, the menu's on its left: both face the map
      if(name==="scene")el.after(grip);else el.before(grip);
      const set=w=>{const c=clamp(w,win.innerWidth);if(c==null)return;el.style.width=c+"px";store(win.localStorage,name,c);share();tell();};
      const normal=()=>{store(win.localStorage,name,null);el.style.width="";share();tell();refit();};
      grip.addEventListener("pointerdown",e=>{
        if(phone()||(e.pointerType==="mouse"&&e.button!==0))return;
        e.preventDefault();grip.setPointerCapture(e.pointerId);grip.classList.add("on");
        const move=ev=>set(dragWidth(name,el.getBoundingClientRect(),ev.clientX));
        const up=()=>{grip.removeEventListener("pointermove",move);grip.removeEventListener("pointerup",up);grip.removeEventListener("pointercancel",up);grip.classList.remove("on");refit();};
        grip.addEventListener("pointermove",move);grip.addEventListener("pointerup",up);grip.addEventListener("pointercancel",up);
      });
      grip.addEventListener("keydown",e=>{
        if(phone())return;
        if(e.key==="Home"){e.preventDefault();return normal();}
        const d={ArrowLeft:-STEP,ArrowRight:STEP}[e.key];if(!d)return;
        e.preventDefault();set(el.getBoundingClientRect().width+(name==="scene"?d:-d));refit();
      });
      grip.addEventListener("dblclick",normal);
    }
    apply();
    // a window made narrower keeps each panel within its share; crossing into phone width drops the widths
    win.addEventListener("resize",apply);
    return {apply};
  }
  return Object.freeze({MIN,MAX_SHARE,PANELS,clamp,stored,store,widthFor,dragWidth,values,attach});
});
// In the page: after app.js, which has phone() and fit().
if(typeof document==="object"&&typeof window==="object"&&typeof module!=="object")
  PanelResize.attach(document,window,{phone:()=>phone(),refit:()=>{if(document.querySelector("#map").naturalWidth&&!phone())fit();}});
