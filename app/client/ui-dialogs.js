"use strict";
// The pop-up windows that cover the page (docs/ui-design-system.md, Dialogs): the character sheet, the guided builder and its
// small forms, the new-hero wizard and the token maker. Each, while open, is a dialog for screen readers (role, aria-modal and
// a name), takes the focus, keeps Tab and Shift+Tab inside, closes with Escape through its own Close or Cancel button (so the
// builder asks first, as its Close button does) and gives the focus back to the control that opened it.
// The windows are made by their own files (sheet.js, builder.js, player.js, tokenmaker.js, dashboard.js); this file only watches the page
// for them and changes nothing in them but these attributes.
(function(root,factory){
  if(typeof module==="object"&&module.exports)module.exports=factory();
  else root.UiDialogs=factory();
})(typeof globalThis==="object"?globalThis:this,function(){
  // topmost first: a builder form opens over the builder; close holds the buttons Escape uses, in order
  const KINDS=Object.freeze([
    {id:"healAsk",name:"",close:["#healCancel"]}, // "Who do you want to heal?" (heal-ask.js)
    {id:"dashAsk",name:"",close:["#askCancel"]}, // the DM dashboard's questions (dashboard.js)
    {id:"addTo",name:"",close:["#addToCancel"]}, // "Add to a campaign or game" (add-to.js)
    {id:"bdForm",name:"",close:['[data-form="cancel"]',"button.go"]},
    {id:"tmaker",name:"Make a token",close:["#tmCancel"]},
    {id:"wiz",name:"",close:["#wzCancel",'[data-how="cancel"]']}, // the new-hero wizard, and the builder's Quick or Guided question
    {id:"savedHeroes",name:"Saved heroes",close:["#shClose"]},
    {id:"bd",name:"Character builder",close:["#bdClose"]},
    {id:"regionMap",name:"Region map",close:["#rmClose"]}, // the places the party has found (region-map.js)
    {id:"regionBuilder",name:"Region map",close:["#rbClose"]}, // where the DM draws it (region-builder.js)
    {id:"mapBuilder",name:"Draw a room",close:["#mbClose"]}, // the room drawing page (map-builder.js)
    {id:"sheet",name:"Character sheet",close:["#closeSheet"]},
  ]);
  const FOCUSABLE='button:not([disabled]), [href], input:not([disabled]):not([type=hidden]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';
  const shown=el=>!!el&&el.isConnected!==false&&!el.hidden;
  // the controls of a window the keyboard can reach: not hidden, nor inside something hidden
  const focusables=el=>[...el.querySelectorAll(FOCUSABLE)].filter(e=>!e.hidden&&!(e.closest&&e.closest("[hidden]")));
  // the open window on top, or null
  function top(doc){
    for(const kind of KINDS){const el=doc.getElementById(kind.id);if(shown(el))return {kind,el};}
    return null;
  }
  function label(kind,el){
    el.setAttribute("role","dialog");el.setAttribute("aria-modal","true");
    const h=el.querySelector("h2"),name=kind.name||(h&&h.textContent.trim())||"Window";
    el.setAttribute("aria-label",name);
    return name;
  }
  // Tab and Shift+Tab go round the window's own controls
  function trap(e,el,doc){
    const list=focusables(el);if(!list.length){e.preventDefault();return null;}
    const first=list[0],last=list[list.length-1],at=doc.activeElement,inside=!!at&&el.contains(at);
    let to=null;
    if(e.shiftKey&&(at===first||!inside))to=last;
    else if(!e.shiftKey&&(at===last||!inside))to=first;
    if(to){e.preventDefault();to.focus();}
    return to;
  }
  // Escape: the window's own Close or Cancel button, as a click would
  function escape(kind,el){
    for(const s of kind.close){const b=el.querySelector(s);if(b&&!b.disabled){b.click();return true;}}
    return false;
  }
  // where the focus goes in a window that has just opened: its first field, else its first control
  function firstFocus(el){
    const list=focusables(el);
    return list.find(e=>/^(INPUT|SELECT|TEXTAREA)$/.test(e.tagName))||list[0]||null;
  }
  // ---------- in the page ----------
  function attach(doc,win){
    // open: id -> the element open under that id (a window made again under the same id is a new window)
    const openers=new Map();let open=new Map();
    const usable=e=>!!e&&!!e.focus&&e.isConnected!==false&&!e.hidden&&!(e.closest&&e.closest("[hidden]"));
    function check(){
      const now=new Map();
      for(const k of KINDS){const el=doc.getElementById(k.id);if(shown(el))now.set(k.id,el);}
      // closed first: the focus goes back to the control that opened the window (when it is still there). When another
      // window took its place at once (Quick in the New character question opens the sheet or the hero wizard), that control
      // is handed on as the new window's opener, so closing the new one comes back to it.
      let handOn=null;
      for(const [id,el] of open)if(now.get(id)!==el){
        const was=openers.get(id)||{};openers.delete(id);
        // the opener itself, or when it was redrawn away (the hero panel after a new hero), the first control of its panel
        const back=usable(was.el)?was.el:usable(was.home)?focusables(was.home)[0]:null;
        if(!back)continue;
        const t=top(doc);
        if(!t||t.el.contains(back))back.focus();else handOn=back;
      }
      for(const [id,el] of now)if(open.get(id)!==el){
        const kind=KINDS.find(k=>k.id===id);
        const from=handOn||doc.activeElement;
        label(kind,el);openers.set(id,{el:from,home:from&&from.parentElement&&from.parentElement.closest?from.parentElement.closest("[id]"):null});
        const go=()=>{if(shown(el)&&!el.contains(doc.activeElement)){const f=firstFocus(el);if(f)f.focus();}};
        if(win&&win.setTimeout)win.setTimeout(go,0);else go();
      }
      open=now;
      return [...now.keys()];
    }
    // first in the Escape order: this runs before every other key handler of the page (window, capture)
    const onKey=e=>{
      const t=top(doc);if(!t)return;
      if(e.key==="Tab"){trap(e,t.el,doc);return;}
      if(e.key==="Escape"){e.preventDefault();if(e.stopImmediatePropagation)e.stopImmediatePropagation();escape(t.kind,t.el);check();}
    };
    if(win&&win.addEventListener)win.addEventListener("keydown",onKey,true);
    const MO=win&&win.MutationObserver;
    if(MO){
      const mo=new MO(check);
      mo.observe(doc.body,{childList:true,subtree:true});
      const sheet=doc.getElementById("sheet");if(sheet)mo.observe(sheet,{attributes:true,attributeFilter:["hidden"]});
    }
    check();
    return {check,onKey};
  }
  return Object.freeze({KINDS,FOCUSABLE,top,label,trap,escape,firstFocus,attach});
});
// In the page: after the files that make the windows.
if(typeof document==="object"&&typeof window==="object"&&typeof module!=="object")UiDialogs.attach(document,window);
