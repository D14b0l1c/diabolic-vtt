"use strict";
// "Room setups" in the Map tab: every saved room setup of this game in one file, and such a file loaded into this game.
// Two layers, the first free of the page so it runs in tests as it does in the browser:
//   MapSetupsUI            the words: what a chosen file would do, the question before a setup is replaced, the result
//   the block at the end   the page itself: the two buttons, the file field and the lines of text
// The server does all the checking (/api/map-setups/import): step=check changes nothing and answers
// {rooms:[{map,name,replaces}], missing:[map], problems:[sentence]}; step=apply, with the same text, writes the setups,
// all of them or none. Nothing here reads the file's contents, and every word is put on the page with textContent.
(function(root,factory){
  if(typeof module==="object"&&module.exports)module.exports=factory();
  else root.MapSetupsUI=factory();
})(typeof globalThis==="object"?globalThis:this,function(){
  const MAX_BYTES=5*1024*1024; // the server's limit (engine/map-setup-bundle.js)
  const list=v=>Array.isArray(v)?v:[];
  const names=rooms=>rooms.map(r=>String(r&&r.name)).join(", ");
  const rooms=n=>n+(n===1?" room":" rooms");
  // One line for the whole file, then one line for each thing the server could not use.
  function summary(check){
    const all=list(check&&check.rooms),old=all.filter(r=>r&&r.replaces),missing=list(check&&check.missing).length,problems=list(check&&check.problems);
    // a file that is not a room setup file at all comes back as one sentence and nothing else
    if(!all.length&&!missing&&problems.length===1&&!/^Entry /.test(problems[0]))return "This file cannot be used. "+problems[0];
    const parts=[all.length?rooms(all.length)+" will be set up: "+names(all):"Nothing in this file can be set up in this game"];
    if(old.length)parts.push(old.length+(old.length===1?" of them already has a setup and will be replaced: ":" of them already have a setup and will be replaced: ")+names(old));
    if(missing)parts.push(missing===1?"1 is for a map this game does not have":missing+" are for maps this game does not have");
    if(problems.length)parts.push(problems.length===1?"1 entry could not be read":problems.length+" entries could not be read");
    return [parts.join(" · "),...problems].join("\n");
  }
  const canLoad=check=>list(check&&check.rooms).length>0;
  // Asked only when a saved setup would be replaced; "" when there is nothing to ask.
  function question(check){
    const old=list(check&&check.rooms).filter(r=>r&&r.replaces);
    return old.length?"Replace the saved setup of "+rooms(old.length)+" ("+names(old)+") with the one from this file? The setup there now will be lost.":"";
  }
  const VISION="Vision was not switched on or off for any map.";
  function result(answer){
    const all=list(answer&&answer.rooms);
    return answer&&answer.loaded&&all.length?"Loaded: "+rooms(all.length)+" set up ("+names(all)+"). "+VISION:"Nothing was loaded.";
  }
  // Why a file cannot be loaded right now; "" when it can. editor: {open, dirty} of the wall editor.
  function blocked(editor){
    if(editor&&editor.dirty)return "You have unsaved wall and light changes. Save or cancel them first: loading could replace the room you are editing.";
    if(editor&&editor.open)return "Close the wall editor first: loading could replace the room you are editing.";
    return "";
  }
  const tooBig=bytes=>bytes>MAX_BYTES?"This file is too big: a room setup file may be 5 MB at most.":"";
  return Object.freeze({MAX_BYTES,FILE:"map-setups.json",summary,canLoad,question,result,blocked,tooBig});
});

// ---------- the page ----------
(function(){
  if(typeof document!=="object"||typeof $!=="function"||typeof MapSetupsUI!=="object")return;
  const save=$("#mapSetupsSave"),pick=$("#mapSetupsFile"),summary=$("#mapSetupsSummary"),load=$("#mapSetupsLoad"),status=$("#mapSetupsStatus");
  if(!save||!pick||!summary||!load||!status)return;
  const dm=()=>typeof isDM==="function"&&isDM();
  const headers=()=>({"X-Role":me.role,"X-Name":me.name});
  const editor=()=>{const p=typeof MapEditorPanel==="object"&&MapEditorPanel;return {open:!!(p&&p.session),dirty:!!(p&&typeof p.dirty==="function"&&p.dirty())};};
  let chosen=null,turn=0; // chosen: {text, check} of the file whose summary is shown, when it has something to load
  function show(text,check){
    chosen=check&&MapSetupsUI.canLoad(check)?{text,check}:null;
    summary.textContent=check?MapSetupsUI.summary(check):"";
    load.hidden=!chosen;
  }
  async function ask(step,text){
    const r=await fetch("/api/map-setups/import?step="+step,{method:"POST",headers:{...headers(),"Content-Type":"text/plain; charset=utf-8"},body:text});
    if(!r.ok)throw Error(await r.text());
    return r.json();
  }
  save.onclick=async()=>{
    if(!dm())return;
    status.textContent="";
    try{
      const r=await fetch("/api/map-setups/export",{headers:headers()});
      if(!r.ok)throw Error(await r.text());
      const link=document.createElement("a"),address=URL.createObjectURL(new Blob([await r.text()],{type:"application/json"}));
      link.href=address;link.download=MapSetupsUI.FILE;
      link.click();
      setTimeout(()=>URL.revokeObjectURL(address),1000);
      status.textContent="Saved to "+MapSetupsUI.FILE+" in your downloads.";
    }catch(e){status.textContent="Could not save the room setups: "+e.message;}
  };
  pick.onchange=async()=>{
    const file=pick.files&&pick.files[0],seq=++turn;
    show();status.textContent="";
    if(!dm()||!file)return;
    const no=MapSetupsUI.blocked(editor())||MapSetupsUI.tooBig(file.size);
    if(no){pick.value="";status.textContent=no;return;}
    try{
      const text=await file.text(),check=await ask("check",text);
      if(seq===turn)show(text,check);
    }catch(e){if(seq===turn){pick.value="";status.textContent="Could not read this file: "+e.message;}}
  };
  load.onclick=async()=>{
    if(!dm()||!chosen||load.disabled)return;
    const no=MapSetupsUI.blocked(editor());
    if(no){status.textContent=no;return;}
    const {text,check}=chosen,question=MapSetupsUI.question(check);
    if(question&&!confirm(question))return;
    load.disabled=true;
    try{
      const answer=await ask("apply",text);
      show();pick.value="";
      status.textContent=MapSetupsUI.result(answer);
    }catch(e){status.textContent=e.message;}
    load.disabled=false;
  };
})();
