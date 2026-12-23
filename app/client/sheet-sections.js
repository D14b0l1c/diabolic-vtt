"use strict";
// The pages of the character sheet (standard-sheet.js draws them, with one row of buttons at the top): Sheet, Story and, for a
// hero that casts spells, Spells. Only the chosen page shows. Every page stays in the document while another one shows, so
// nothing typed is lost by switching. The page last chosen is remembered for each sheet in this browser only.
(function(root,factory){
  if(typeof module==="object"&&module.exports)module.exports=factory();
  else root.SheetSections=factory();
})(typeof globalThis==="object"?globalThis:this,function(){
  const LIST=Object.freeze([
    Object.freeze({id:"sheet",label:"Sheet"}),
    Object.freeze({id:"story",label:"Story"}),
    Object.freeze({id:"spells",label:"Spells"})
  ]);
  const KEY="dvtt-sheet-section",KEEP=200,FIRST=LIST[0].id;
  const known=id=>LIST.some(s=>s.id===id);
  function read(store){
    try{const v=JSON.parse(store.getItem(KEY)||"{}");return v&&typeof v==="object"&&!Array.isArray(v)?v:{};}catch{return {};}
  }
  // The page to show for a sheet: the one last chosen for it, or Sheet.
  function pick(store,sheetId){
    const v=store?read(store)[sheetId]:null;
    return known(v)?v:FIRST;
  }
  // Remember a choice. Only the most recent sheets are kept, so the stored list cannot grow without end.
  function remember(store,sheetId,section){
    if(!store||!known(section)||typeof sheetId!=="string"||!sheetId)return pick(store,sheetId);
    const all=read(store);delete all[sheetId];all[sheetId]=section;
    const ids=Object.keys(all);for(const id of ids.slice(0,Math.max(0,ids.length-KEEP)))delete all[id];
    try{store.setItem(KEY,JSON.stringify(all));}catch{}
    return section;
  }
  // Show one page: every block of the sheet that belongs to another page is hidden, and the buttons say which is on.
  function show(body,section){
    if(!body||typeof body.querySelectorAll!=="function")return;
    const sec=known(section)?section:FIRST;
    body.querySelectorAll("[data-sec]").forEach(el=>{el.hidden=!String(el.dataset.sec).split(" ").includes(sec);});
    body.querySelectorAll("[data-sec-pick]").forEach(b=>{const on=b.dataset.secPick===sec;b.classList.toggle("on",on);b.setAttribute("aria-pressed",String(on));});
    if(body.dataset)body.dataset.section=sec;
  }
  return Object.freeze({LIST,KEY,pick,remember,show,known});
});
