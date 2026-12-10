"use strict";
// The shared behaviour of the side panels and cards (docs/ui-design-system.md):
// - every button that hides or shows a panel says whether that panel is open (aria-expanded): the Scene panel's, the menu's
//   and, on a phone, the Menu button of the drawer;
// - the fold-outs of the DM's Scene panel stay open or closed as the DM left them, in this browser only;
// - Escape, after any open window (ui-dialogs.js): a card with the focus in it closes (token card, pin card, monster card);
//   then the map tools and the selected token have it (ruler.js, reveal-areas.js, map-pins-view.js, map-drawings-view.js,
//   app.js); last, on a phone, the open drawer closes;
// - the roll and health pop-up over the map is also read out by screen readers.
// Nothing here is sent to the server.
(function(root,factory){
  if(typeof module==="object"&&module.exports)module.exports=factory();
  else root.UiPanels=factory();
})(typeof globalThis==="object"?globalThis:this,function(){
  const KEY="dvtt-scene-open";
  // which hide/show button says "open": the Scene panel's two, the menu's two, the drawer's Menu button
  function expanded({sceneHidden,menuClosed,drawerOpen,phone}){
    const scene=!sceneHidden,menu=phone?!!drawerOpen:!menuClosed;
    return {sceneHide:scene,sceneShow:scene,menuHide:menu,menuShow:menu,drawerBtn:!!drawerOpen};
  }
  // ---------- the Scene panel's fold-outs ----------
  // A fold-out's name: its own id, or the id of the nearest element above it that has one and its place among that
  // element's fold-outs ("monsterCombat/0").
  function foldKey(d){
    if(d.id)return d.id;
    const owner=d.parentElement&&d.parentElement.closest?d.parentElement.closest("[id]"):null;if(!owner)return null;
    const i=[...owner.querySelectorAll("details")].filter(x=>(x.parentElement.closest("[id]")||null)===owner).indexOf(d);
    return i<0?null:owner.id+"/"+i;
  }
  function read(store){
    try{const v=JSON.parse(store.getItem(KEY)||"{}");return v&&typeof v==="object"&&!Array.isArray(v)?v:{};}catch{return {};}
  }
  function write(store,key,open){
    const v=read(store);v[key]=!!open;
    try{store.setItem(KEY,JSON.stringify(v));}catch{}
    return v;
  }
  // the fold-outs as they were left; the page's own default where nothing was stored
  function restore(folds,saved){
    for(const d of folds){const k=foldKey(d);if(k&&Object.prototype.hasOwnProperty.call(saved,k))d.open=!!saved[k];}
  }
  // ---------- Escape for the cards ----------
  // the card the focus is in, and the button that closes it; null when the focus is in none
  const CARDS=Object.freeze([["#tokCard",'[data-a="close"]'],["#pinCard","#pinCardClose"],["#mpanel","#mClose"]]);
  function cardOf(at){
    if(!at||!at.closest)return null;
    for(const [card,close] of CARDS){const el=at.closest(card);if(el&&!el.hidden)return {el,close};}
    return null;
  }
  // the roll pop-up's words, in one line
  const toastText=el=>String((el&&el.textContent)||"").replace(/\s+/g," ").trim();
  // ---------- in the page ----------
  function attach(doc,win,hooks){
    const $=s=>doc.querySelector(s),body=doc.body;
    const sync=()=>{
      const s=$("#scene"),on=expanded({sceneHidden:!s||s.hidden,menuClosed:body.classList.contains("menu-closed"),drawerOpen:body.classList.contains("drawer-open"),phone:hooks.phone()});
      for(const [id,v] of Object.entries(on)){const b=$("#"+id);if(b)b.setAttribute("aria-expanded",String(v));}
      return on;
    };
    const store=win.localStorage,scene=$("#scene");
    // only the fold-outs written in the page: those drawn by the scripts (notes, the tracker) keep their own memory
    const folds=scene?[...scene.querySelectorAll("details")]:[];
    restore(folds,read(store));
    for(const d of folds){const k=foldKey(d);if(k)d.addEventListener("toggle",()=>write(store,k,d.open));}
    let hadSel=false;
    win.addEventListener("keydown",e=>{
      if(e.key!=="Escape")return;
      hadSel=!!hooks.selected();
      const card=cardOf(doc.activeElement);if(!card)return;
      e.preventDefault();if(e.stopImmediatePropagation)e.stopImmediatePropagation();
      const b=card.el.querySelector(card.close);if(b)b.click();else if(card.el.id==="mpanel"&&hooks.closeMonster)hooks.closeMonster();
      const back=$("#dock button:not([hidden])");if(back&&back.focus)back.focus(); // the focus stays near the map, not lost
    },true);
    // last: nothing else took the key (no tool stopped, no token let go of) and the drawer is open on a phone
    win.addEventListener("keydown",e=>{
      if(e.key!=="Escape"||e.defaultPrevented||hadSel||!hooks.phone()||!body.classList.contains("drawer-open"))return;
      hooks.drawer(false);const b=$("#drawerBtn");if(b&&b.focus)b.focus();
    });
    const MO=win.MutationObserver;
    if(MO){
      new MO(sync).observe(body,{attributes:true,attributeFilter:["class"]});
      if(scene)new MO(sync).observe(scene,{attributes:true,attributeFilter:["hidden"]});
      const toast=$("#toast"),line=$("#toastAnnounce");
      if(toast&&line)new MO(()=>{if(!toast.hidden){const t=toastText(toast);if(t&&line.textContent!==t)line.textContent=t;}}).observe(toast,{attributes:true,childList:true,subtree:true,characterData:true});
    }
    sync();
    return {sync};
  }
  return Object.freeze({KEY,expanded,foldKey,read,write,restore,cardOf,toastText,attach});
});
// In the page: after app.js (phone, drawer, sel) and monsters.js.
if(typeof document==="object"&&typeof window==="object"&&typeof module!=="object")
  UiPanels.attach(document,window,{phone:()=>phone(),drawer:o=>drawer(o),selected:()=>sel,closeMonster:()=>{if(typeof dismissMonsterPanel==="function")dismissMonsterPanel();}});
