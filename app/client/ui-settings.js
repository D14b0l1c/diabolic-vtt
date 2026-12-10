"use strict";
// Settings for this screen, under the menu header: text size, reduce motion, how the grid lines look on a map the DM has
// not styled, and for the DM a link to who is online. Everything is kept in this browser only; nothing is sent.
(function(root,factory){
  if(typeof module==="object"&&module.exports)module.exports=factory();
  else root.UiSettings=factory();
})(typeof globalThis==="object"?globalThis:this,function(){
  const KEYS=Object.freeze({text:"dvtt-text",motion:"dvtt-motion",grid:"dvtt-grid",gridDefault:"dvtt-grid-default"});
  const get=(store,k)=>{try{return store.getItem(k);}catch{return null;}};
  const put=(store,k,v)=>{try{if(v==null)store.removeItem(k);else store.setItem(k,v);}catch{}};
  // What is stored, read safely. osReduce: the system's own "reduce motion", used until a choice is made here.
  function read(store,{osReduce=false,gridStyle=null}={}){
    const motion=get(store,KEYS.motion);
    return {
      textSize:get(store,KEYS.text)==="large"?"large":"normal",
      reduceMotion:motion==null?!!osReduce:motion==="reduce",
      gridOn:get(store,KEYS.grid)!=="0", // the same value the Grid box in the map tab has always kept
      gridDefault:gridDefault(store,gridStyle)
    };
  }
  // The grid look for a map the DM has given none: the one chosen here, if it is still a valid grid style; otherwise null
  // and the map keeps the ordinary lines.
  function gridDefault(store,gridStyle){
    const raw=get(store,KEYS.gridDefault);if(!raw)return null;
    try{const v=JSON.parse(raw);return gridStyle?gridStyle.validate(v):v&&typeof v==="object"?v:null;}catch{return null;}
  }
  function write(store,setting,value,gridStyle){
    if(setting==="textSize")put(store,KEYS.text,value==="large"?"large":null);
    else if(setting==="reduceMotion")put(store,KEYS.motion,value?"reduce":"normal");
    else if(setting==="gridOn")put(store,KEYS.grid,value?"1":"0");
    else if(setting==="gridDefault"){
      if(value==null)return put(store,KEYS.gridDefault,null);
      const v=gridStyle?gridStyle.validate(value):value;put(store,KEYS.gridDefault,JSON.stringify(v));
    }
  }
  // The classes on the page that carry the text size and reduce motion (style.css).
  function bodyClasses(s){return {"text-large":s.textSize==="large","reduce-motion":!!s.reduceMotion};}
  // ---------- in the page ----------
  function attach(doc,win,hooks){
    const $=s=>doc.querySelector(s),box=$("#settingsBox");if(!box)return null;
    const store=win.localStorage,GS=hooks.gridStyle;
    const osReduce=()=>{try{return win.matchMedia("(prefers-reduced-motion: reduce)").matches;}catch{return false;}};
    const now=()=>read(store,{osReduce:osReduce(),gridStyle:GS});
    // the grid choices are the map tab's own: the same colours and strengths, copied from its lists
    for(const [from,to] of [["#gridColour","#setGridColour"],["#gridStrength","#setGridStrength"]]){
      const a=$(from),b=$(to);if(a&&b&&!b.options.length)for(const o of a.options)b.add(new Option(o.textContent,o.value));
    }
    const look=()=>{const s=now();for(const [c,on] of Object.entries(bodyClasses(s)))doc.body.classList.toggle(c,on);return s;};
    const show=()=>{
      const s=look(),d=s.gridDefault||(GS?GS.defaults():{colour:"black",strength:"normal"});
      $("#setTextSize").value=s.textSize;$("#setReduceMotion").checked=s.reduceMotion;$("#setGridOn").checked=s.gridOn;
      $("#setGridColour").value=d.colour;$("#setGridStrength").value=d.strength;$("#setGridCustom").checked=!!s.gridDefault;
      $("#setGridColour").disabled=$("#setGridStrength").disabled=!s.gridDefault;
    };
    box.addEventListener("change",e=>{
      const id=e.target.id;
      if(id==="setTextSize")write(store,"textSize",e.target.value);
      if(id==="setReduceMotion")write(store,"reduceMotion",e.target.checked);
      if(id==="setGridOn")write(store,"gridOn",e.target.checked);
      if(["setGridCustom","setGridColour","setGridStrength"].includes(id))
        write(store,"gridDefault",$("#setGridCustom").checked?{colour:$("#setGridColour").value,strength:$("#setGridStrength").value}:null,GS);
      show();
      if(id.startsWith("setGrid")&&hooks.redrawGrid)hooks.redrawGrid();
    });
    // the Grid box in the map tab and this one keep the same value
    const gridOn=$("#gridOn");if(gridOn)gridOn.addEventListener("change",show);
    box.addEventListener("toggle",()=>{if(box.open)show();});
    const online=$("#setOnline");
    if(online)online.addEventListener("click",()=>{box.open=false;if(hooks.openOnline)hooks.openOnline();});
    show();
    return {show};
  }
  return Object.freeze({KEYS,read,write,gridDefault,bodyClasses,attach});
});
// In the page: after app.js and grid-style.js.
if(typeof document==="object"&&typeof window==="object"&&typeof module!=="object")
  UiSettings.attach(document,window,{
    gridStyle:typeof GridStyle==="object"?GridStyle:null,
    redrawGrid:()=>{if(typeof drawGrid==="function"&&typeof state==="object"&&state.map)drawGrid();},
    // the Online list, in whichever tab holds it
    openOnline:()=>{const list=document.querySelector("#online"),tab=list&&list.closest(".tab");if(!list)return;if(tab&&typeof showTab==="function")showTab(tab.dataset.tab);list.scrollIntoView({block:"start"});}
  });
