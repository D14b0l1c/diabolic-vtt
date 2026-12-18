"use strict";
// "Room setups" in the Map tab: every saved room setup of this game in one file, and such a file loaded into this game.
// Two layers, the first free of the page so it runs in tests as it does in the browser:
//   MapSetupsUI            the words: what a chosen file would do, the question before a setup is replaced, the result
//   the block at the end   the page itself: the two buttons, the file field and the lines of text
// Below both, "Check room setups": a table of how far each room's setup is, as GET /api/map-setups/status answers it
// ({maps:[{map,name,steps:[{key,done,count,note}],findings}], summary:{maps:[{map,done,total}],done,total}}), made again only by its button.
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
  // ----- Check room setups: the columns, the words of one cell, of a row's last cell and of the line under the table -----
  const STEPS=Object.freeze([["grid","Grid"],["outerWalls","Outer walls"],["innerWalls","Inner walls"],["doors","Doors"],["lights","Lights"],
    ["ambient","Room light"],["oneWay","One-way"],["vision","Vision"],["pins","Pins"],["areas","Areas"],["terrain","Terrain"]].map(Object.freeze));
  const SHORT_HEADINGS=Object.freeze(["Grid","Outer","Inner","Doors","Lights","Light","1-way","Vision","Pins","Areas","Terrain"]);
  const COUNTED=["innerWalls","doors","lights","oneWay","pins","areas","terrain"];
  const whole=n=>Number.isInteger(n)&&n>=0;
  // A tick or a dash, with the count where the step has one; "?" for a step that could not be judged. title: the step's note.
  function cell(step){
    const title=step&&typeof step.note==="string"?step.note:"";
    if(!step||!whole(step.count))return {text:"?",title};
    const mark=step.done===true?"✓":"–",n=step.count;
    if(step.key==="outerWalls"&&n)return {text:mark+" "+n+" of 4",title};
    return {text:COUNTED.includes(step.key)&&n?mark+" "+n:mark,title};
  }
  function stepState(step){
    if(!step||!whole(step.count)||typeof step.done!=="boolean")return "Unknown";
    return step.notNeeded===true?"Not needed":step.done?"Done":"Not done";
  }
  function stepSummary(answer){
    const maps=list(answer&&answer.maps).filter(m=>m&&typeof m==="object");
    const lines=STEPS.map(([key,label])=>{
      const counts={"Done":0,"Not done":0,"Not needed":0,"Unknown":0};
      for(const room of maps)counts[stepState(list(room.steps).find(s=>s&&s.key===key))]++;
      return label+": "+counts.Done+" done, "+counts["Not done"]+" not done, "+counts["Not needed"]+" not needed, "+counts.Unknown+" unknown.";
    });
    return ["Step summary (all rooms):",...lines].join("\n");
  }
  // First failing condition only; effective-geometry is the server's
  // sight-blocking finding, unlike the advisory wall/door findings.
  function readinessReason(room){
    if(room?.setupState==="missing")return "No saved setup.";
    if(room?.setupState==="unreadable")return "Saved setup is unreadable.";
    if(room?.setupState!=="readable")return "Saved setup state is unknown.";
    const steps=list(room.steps),grid=steps.find(s=>s&&s.key==="grid");
    if(grid?.done!==true||!whole(grid.count)||grid.count===0)return "No usable grid.";
    const blocking=list(room.findings).find(f=>f&&f.code==="effective-geometry");
    if(blocking)return "Sight cannot work: "+(typeof blocking.message==="string"&&blocking.message?blocking.message:"Effective geometry is too detailed.");
    const vision=steps.find(s=>s&&s.key==="vision");
    if(vision?.notNeeded!==true&&(vision?.done!==true||!whole(vision.count)||vision.count===0))
      return "Vision is not ready."+(typeof vision?.note==="string"&&vision.note?" "+vision.note:"");
    if(!Array.isArray(room.findings)||room.findings.some(f=>!f||typeof f.code!=="string"))return "Sight-blocking findings could not be checked.";
    return "";
  }
  function readiness(answer){
    const maps=list(answer&&answer.maps).filter(m=>m&&typeof m==="object");
    const notReady=maps.map(room=>({room,reason:readinessReason(room)})).filter(x=>x.reason);
    return {total:maps.length,ready:maps.length-notReady.length,notReady};
  }
  function readinessLine(result){return result.ready+" of "+result.total+" rooms ready to play.";}
  function readinessReport(answer){
    const result=readiness(answer);
    return [readinessLine(result),...result.notReady.map(({room,reason})=>String(room.name||"")+": Not ready — "+reason)].join("\n");
  }
  function findingsCell(findings,setupState){
    if(setupState==="missing")return {text:"?",title:"Not set up yet."};
    if(!Array.isArray(findings)||findings.some(f=>!f||typeof f.message!=="string"))return {text:"?",title:"No readable room setup."};
    const n=findings.length;
    return n?{text:String(n),title:n+(n===1?" finding":" findings")+"; select to read."}:{text:"–",title:"No likely mistakes found"};
  }
  const progress=entry=>entry&&whole(entry.done)&&whole(entry.total)?entry.done+" of "+entry.total:"";
  // Suggested workflow, not a readiness gate; a room may intentionally
  // omit partitions, doors or lights.
  const NEXT=[
    ["grid","Grid","Open the Map tab and set Squares across or use Click two crossings to align the grid.","Open the Map tab, verify Squares across or Click two crossings, then check again."],
    ["outerWalls","Outer walls","Open Edit walls and lights and use Room (R) or Walls around the whole picture if the room needs an outer boundary.","Verify the grid and saved setup, then choose Check room setups again."],
    ["innerWalls","Inner walls","Open Edit walls and lights and use Wall (W) if the room needs interior partitions.","Verify the grid and saved setup, then choose Check room setups again."],
    ["doors","Doors","Open Edit walls and lights and use Door (D) where the room needs an opening.","Verify the saved setup in Edit walls and lights, then choose Check room setups again."],
    ["lights","Lights","Open Edit walls and lights and use Light (L) where the room needs a light source.","Verify the saved setup in Edit walls and lights, then choose Check room setups again."],
    ["ambient","Room light","Open Edit walls and lights and choose Light in the room, then save the setup.","Verify Light in the room in Edit walls and lights, then choose Check room setups again."],
    ["vision","Vision","In the Map tab, tick Switch vision on for this map if you want vision enabled.","Verify Switch vision on for this map in the Map tab, then choose Check room setups again."]
  ];
  function nextStep(steps){
    for(const [key,label,action,unchecked] of NEXT){
      const s=list(steps).find(x=>x&&x.key===key);
      if(s&&s.notNeeded===true)continue;
      if(!s||!whole(s.count)||typeof s.done!=="boolean")
        return label+" could not be checked; "+unchecked[0].toLowerCase()+unchecked.slice(1);
      if(!s.done)return action;
    }
    return "The basic setup steps are complete; review any findings and optional features as needed.";
  }
  const FILTERS=Object.freeze([["all","All rooms"],["work","Needs work"],["findings","With findings"],["unreadable","Unreadable"],["missing","Not set up yet"],["readable","Set up"],["notReady","Not ready to play"],["override","This game’s saved setup"],["campaign","The campaign’s shipped setup"],["hiddenDoors","Has hidden doors"],["withoutSealedExits","Without sealed exits"],["visionOff","Vision switched off"]].map(Object.freeze));
  function matchesRoom(room,filter){
    if(filter==="work")return NEXT.some(([key])=>{
      const s=list(room&&room.steps).find(x=>x&&x.key===key);
      return !s||(s.notNeeded!==true&&(s.done!==true||!whole(s.count)));
    });
    if(filter==="findings")return Array.isArray(room&&room.findings)&&room.findings.length>0;
    if(filter==="unreadable")return room?.setupState==="unreadable";
    if(filter==="missing")return room?.setupState==="missing";
    if(filter==="readable")return room?.setupState==="readable";
    if(filter==="notReady")return !!readinessReason(room);
    if(filter==="hiddenDoors")return whole(room?.doorDetails?.secret)&&room.doorDetails.secret>0;
    if(filter==="withoutSealedExits")return room?.setupState==="readable"&&Array.isArray(room.sealedExits)&&room.sealedExits.length===0;
    if(filter==="visionOff")return room?.setupState==="readable"&&room.visionEnabled===false;
    if(filter==="override"||filter==="campaign")return room?.setupState==="readable"&&room.setupSource===filter;
    return true;
  }
  // Navigate in the full checked map order, independent of the visible filter.
  function workRoom(answer,current,direction,filter="work"){
    const maps=list(answer&&answer.maps).filter(m=>m&&typeof m.map==="string");
    const n=maps.length,at=maps.findIndex(m=>m.map===current),delta=direction<0?-1:1;
    const start=at<0?(delta>0?-1:0):at;
    for(let i=1;i<=n;i++){
      const room=maps[(start+delta*i+n)%n];
      if(matchesRoom(room,filter))return room;
    }
    return null;
  }
  function filterNote(answer,filter){
    if(filter==="all")return "";
    const maps=list(answer&&answer.maps).filter(m=>m&&typeof m==="object");
    return "Showing "+maps.filter(m=>matchesRoom(m,filter)).length+" of "+maps.length+" rooms; totals and reports cover every room.";
  }
  function setupStateLabel(room){
    switch(room?.setupState){
      case "readable":return "Set up";
      case "missing":return "Not set up yet";
      case "unreadable":return "Unreadable";
      default:return "Setup state unknown";
    }
  }
  function setupSourceLabel(room){
    if(room?.setupState!=="readable")return "";
    return room.setupSource==="override"?"This game’s saved setup":room.setupSource==="campaign"?"The campaign’s shipped setup":"Setup source unknown";
  }
  const COVERAGE=Object.freeze([["readable","set up"],["missing","not set up yet"],["unreadable","unreadable"],["override","using this game’s saved setup"],["campaign","using the campaign’s shipped setup"]].map(Object.freeze));
  function coverage(answer){
    const maps=list(answer&&answer.maps).filter(m=>m&&typeof m==="object");
    const entries=COVERAGE.map(([filter,label])=>{
      const count=maps.filter(m=>matchesRoom(m,filter)).length;
      return {filter,count,text:rooms(count)+" "+label};
    });
    const unknown=maps.length-entries.slice(0,3).reduce((sum,e)=>sum+e.count,0);
    return {entries,unknownText:unknown?rooms(unknown)+" with unknown setup state":""};
  }
  function coverageLine(answer){
    const {entries,unknownText}=coverage(answer);
    return "Coverage: "+[...entries.map(e=>e.text),unknownText].filter(Boolean).join("; ")+".";
  }
  // A null sort value is unknown and stays last in either direction.
  function sortedRooms(answer,key,reverse=false){
    const maps=list(answer&&answer.maps).filter(m=>m&&typeof m==="object");
    if(key==="room")return maps.slice();
    const sums=list(answer&&answer.summary&&answer.summary.maps);
    function value(room){
      if(key==="done"){
        const s=sums.find(x=>x&&x.map===room.map);
        return s&&whole(s.done)&&whole(s.total)&&s.total>0?s.done/s.total:null;
      }
      if(key==="findings")return findingsCell(room.findings,room.setupState).text==="?"?null:room.findings.length;
      if(key==="setupState"){
        const n=["readable","missing","unreadable"].indexOf(room.setupState);
        return n<0?null:n;
      }
      const s=list(room.steps).find(x=>x&&x.key===key);
      if(!s||!whole(s.count)||typeof s.done!=="boolean")return null;
      return s.notNeeded===true?2:s.done?0:1;
    }
    const direction=(key==="done"||key==="findings"?-1:1)*(reverse?-1:1);
    return maps.map((room,index)=>({room,index,value:value(room)})).sort((a,b)=>{
      if(a.value===null||b.value===null)return a.value===b.value?a.index-b.index:a.value===null?1:-1;
      return direction*(a.value-b.value)||a.index-b.index;
    }).map(x=>x.room);
  }
  function sortDescription(key,reverse){
    if(key==="room")return "Room — map order";
    if(key==="done")return "Done — "+(reverse?"lowest":"highest")+" completion first";
    if(key==="findings")return "Findings — "+(reverse?"fewest":"most")+" findings first";
    if(key==="setupState")return "Setup state — "+(reverse?"unreadable, not set up yet, set up":"set up, not set up yet, unreadable");
    const label=STEPS.find(([k])=>k===key)?.[1]||key;
    return label+" — "+(reverse?"not needed, not done, done":"done, not done, not needed")+", unknown last";
  }
  const FINDINGS_EXPLANATION="Findings are likely mistakes in the saved setup; Check this room in the editor gives fuller advice for one room.";
  const REPORT_WARNING="DM only: reports may contain secret-door information; review before sharing.";
  function doorCountLine(room){
    const d=room?.doorDetails;
    return "Secret doors: "+(whole(d?.secret)?d.secret:"?")+"; Locked doors: "+(whole(d?.locked)?d.locked:"?")+".";
  }
  function lightsOutLine(room){return "Lights currently put out: "+(whole(room?.lightsOut)?room.lightsOut:"unknown")+".";}
  function squareLocation(p){return whole(p?.col)&&p.col>0&&whole(p?.row)&&p.row>0?"column "+p.col+", row "+p.row:"grid location unavailable";}
  function lowObstacleLine(room){return "Low obstacles (block movement, not sight): "+(Array.isArray(room?.lowObstacles)?room.lowObstacles.length:"unknown");}
  function sealedExitLine(room){return "Sealed exits: "+(Array.isArray(room?.sealedExits)?room.sealedExits.length:"unknown");}
  function doorLocation(d){return (Number.isInteger(d.between)&&Number.isInteger(d.from)&&Number.isInteger(d.to)&&(d.axis==="vertical"||d.axis==="horizontal")?"between "+(d.axis==="vertical"?"column ":"row ")+d.between+" and "+(d.axis==="vertical"?"column ":"row ")+(d.between+1)+", "+(d.axis==="vertical"?"rows ":"columns ")+d.from+" to "+d.to+".":"grid location unavailable.");}
  function visionSwitchLine(room){return "Vision: "+(room?.visionEnabled===true?"switched on":room?.visionEnabled===false?"switched off":"switch state unknown");}
  function roomReport(room,entry,includeWarning=true){
    const steps=list(room&&room.steps),lines=["Room setup report: "+String(room&&room.name||"")];
    if(includeWarning)lines.push(REPORT_WARNING,FINDINGS_EXPLANATION);
    const reason=readinessReason(room);
    lines.push("Setup state: "+setupStateLabel(room));
    const source=setupSourceLabel(room);if(source)lines.push("Setup source: "+source);
    lines.push(visionSwitchLine(room));
    lines.push("Readiness: "+(reason?"Not ready — "+reason:"Ready to play."),"Done: "+(progress(entry)||"?"),"Next: "+nextStep(steps));
    for(const [key,label] of STEPS){
      const c=cell(steps.find(s=>s&&s.key===key));
      lines.push(label+": "+c.text+(c.title?" — "+c.title:""));
      if(key==="innerWalls"){
        lines.push(lowObstacleLine(room));
        for(const w of list(room?.lowObstacles))if(w&&whole(w.wall)&&w.wall>0)
          lines.push("- Wall "+w.wall+": "+squareLocation(w.a)+" to "+squareLocation(w.b)+".");
      }
      if(key==="doors"){
        lines.push(doorCountLine(room));
        for(const d of list(room?.doorDetails?.hidden))if(d&&typeof d.id==="string")
          lines.push("- "+d.id+": "+doorLocation(d));
        lines.push(sealedExitLine(room));
        for(const d of list(room?.sealedExits))if(d&&typeof d.id==="string")
          lines.push("- "+d.id+": "+doorLocation(d));
        if(list(room?.sealedExits).length)lines.push("Exit seal: "+(room.exitSealLifted===true?"lifted by the DM":room.exitSealLifted===false?"in force":"unknown"));
      }
      if(key==="lights"){
        lines.push(lightsOutLine(room));
        for(const l of list(room?.lightDetails))if(l&&typeof l.id==="string"){
          const location=squareLocation(l);
          lines.push("- "+l.id+": "+location+"; bright "+l.brightFeet+" ft; dim "+l.dimFeet+" ft.");
        }
      }
    }
    const f=findingsCell(room&&room.findings,room&&room.setupState);
    lines.push("Findings: "+(f.text==="?"||f.text==="–"?f.title:f.text));
    if(f.text!=="?"&&f.text!=="–")for(const item of room.findings)lines.push("- "+item.message);
    return lines.join("\n");
  }
  function allRoomsReport(answer,filter="all"){
    const maps=list(answer&&answer.maps).filter(m=>m&&typeof m==="object"),sums=list(answer&&answer.summary&&answer.summary.maps);
    const readable=maps.filter(m=>m.setupState==="readable");
    const sealed=readable.filter(m=>Array.isArray(m.sealedExits)&&m.sealedExits.length>0).length;
    const exitCoverage="Rooms with sealed exits: "+sealed+" of "+readable.length+" readable rooms";
    const visionCoverage="Vision switched on: "+readable.filter(m=>m.visionEnabled===true).length+" of "+readable.length+" readable rooms";
    return [[overall(answer),REPORT_WARNING,coverageLine(answer),exitCoverage,visionCoverage,stepSummary(answer),readinessReport(answer),FINDINGS_EXPLANATION,filterNote(answer,filter)].filter(Boolean).join("\n"),...maps.map(m=>m.findings===null||m.findings===undefined?
      String(m.name||"")+": "+findingsCell(m.findings,m.setupState).title+(m.setupState==="unreadable"?" (Unreadable)":m.setupState==="missing"?"":" (Setup state unknown)")+"\n"+doorCountLine(m)+"\n"+lightsOutLine(m)+"\n"+lowObstacleLine(m)+"\n"+sealedExitLine(m)+"\n"+visionSwitchLine(m):
      roomReport(m,sums.find(s=>s&&s.map===m.map),false))].join("\n\n");
  }
  function overall(answer){
    const maps=list(answer&&answer.maps),sum=answer&&answer.summary;
    if(!maps.length)return "This game has no maps.";
    const unsure=maps.some(m=>STEPS.some(([key])=>cell(list(m&&m.steps).find(s=>s&&s.key===key)).text==="?"));
    return "Overall: "+(progress(sum)||"?")+" steps done in "+rooms(maps.length)+"."+(unsure?" A ? is a step that could not be checked; it is not counted.":"");
  }
  return Object.freeze({MAX_BYTES,FILE:"map-setups.json",summary,canLoad,question,result,blocked,tooBig,STEPS,SHORT_HEADINGS,cell,stepState,stepSummary,readinessReason,readiness,readinessLine,readinessReport,findingsCell,FINDINGS_EXPLANATION,setupStateLabel,setupSourceLabel,coverage,coverageLine,sortedRooms,sortDescription,progress,nextStep,FILTERS,matchesRoom,workRoom,filterNote,doorCountLine,roomReport,allRoomsReport,overall});
});

// ---------- the page ----------
(function(){
  if(typeof document!=="object"||typeof $!=="function"||typeof MapSetupsUI!=="object")return;
  const save=$("#mapSetupsSave"),pick=$("#mapSetupsFile"),summary=$("#mapSetupsSummary"),load=$("#mapSetupsLoad"),status=$("#mapSetupsStatus");
  if(!save||!pick||!summary||!load||!status)return;
  const dm=()=>typeof isDM==="function"&&isDM();
  const headers=()=>({"X-Role":me.role,"X-Name":me.name,"X-Connection":connection});
  const editor=()=>{const p=typeof MapEditorPanel==="object"&&MapEditorPanel;return {open:!!(p&&p.session),dirty:!!(p&&typeof p.dirty==="function"&&p.dirty())};};
  let chosen=null,turn=0; // chosen: {text, check} of the file whose summary is shown, when it has something to load
  function show(text,check){
    chosen=check&&MapSetupsUI.canLoad(check)?{text,check}:null;
    summary.textContent=check?MapSetupsUI.summary(check):"";
    load.hidden=!chosen;
  }
  async function ask(step,text){
    const r=await fetch("/api/map-setups/import?step="+step,{method:"POST",headers:{...headers(),"Content-Type":"text/plain; charset=utf-8"},body:text});
    if(!r.ok)throw Error(await (typeof refusalText==="function"?refusalText:x=>x.text())(r));
    return r.json();
  }
  save.onclick=async()=>{
    if(!dm())return;
    status.textContent="";
    try{
      const r=await fetch("/api/map-setups/export",{headers:headers()});
      if(!r.ok)throw Error(await (typeof refusalText==="function"?refusalText:x=>x.text())(r));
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

// ---------- the page: Check room setups ----------
(function(){
  if(typeof document!=="object"||typeof $!=="function"||typeof MapSetupsUI!=="object")return;
  const check=$("#mapSetupsCheck"),table=$("#mapSetupsTable"),total=$("#mapSetupsTotal");
  if(!check||!table||!total)return;
  const make=(tag,text,title)=>{const e=document.createElement(tag);e.textContent=text;if(title)e.title=title;return e;};
  const row=cells=>{const tr=document.createElement("tr");tr.append(...cells);return tr;};
  const dm=()=>typeof isDM==="function"&&isDM();
  const panel=document.createElement("div"),allButton=make("button","Report for every room"),allField=document.createElement("textarea");
  allButton.type="button";allButton.className="mini";allButton.setAttribute("aria-expanded","false");
  allField.readOnly=true;allField.rows=20;allField.cols=60;allField.setAttribute("aria-label","Setup report for every room");
  panel.append(allButton,allField);total.parentNode.insertBefore(panel,total.nextSibling);
  const control=document.createElement("div"),label=make("label","Show "),select=document.createElement("select"),empty=make("small","No rooms match this filter.");
  select.setAttribute("aria-label","Show rooms");
  for(const [value,text] of MapSetupsUI.FILTERS){const option=make("option",text);option.value=value;select.append(option);}
  select.value="all";label.append(select);
  const nav=document.createElement("div"),previous=make("button","Previous room needing work"),next=make("button","Next room needing work"),navNote=make("small","");
  for(const b of [previous,next]){b.type="button";b.className="mini";}
  navNote.setAttribute("role","status");
  const previousReady=make("button","Previous room not ready"),nextReady=make("button","Next room not ready"),readyNavNote=make("small","");
  for(const b of [previousReady,nextReady]){b.type="button";b.className="mini";}
  readyNavNote.setAttribute("role","status");nav.append(previous,next,navNote,previousReady,nextReady,readyNavNote);
  const sortNote=make("small","");sortNote.setAttribute("role","status");sortNote.hidden=true;
  const coverageBar=document.createElement("div"),coverageTitle=make("span","Coverage: "),coverageUnknown=make("span","");
  coverageBar.hidden=true;coverageBar.setAttribute("aria-label","Room setup coverage");
  const coverageButtons=MapSetupsUI.coverage(null).entries.map(({filter})=>{
    const b=make("button","");b.type="button";b.className="mini";b.disabled=true;
    b.onclick=()=>{if(dm()&&!check.disabled&&reportAnswer){select.value=filter;applyFilter();}};
    return b;
  });
  coverageBar.append(coverageTitle,...coverageButtons,coverageUnknown);
  const stepNote=make("small","");stepNote.id="mapSetupsStepNote";stepNote.setAttribute("role","status");stepNote.hidden=true;
  const stepSummaryBox=document.createElement("div"),stepSummaryToggle=make("button","Step summary for every room"),stepSummaryBody=make("div","");
  stepSummaryToggle.type="button";stepSummaryToggle.className="mini";stepSummaryToggle.setAttribute("aria-expanded","false");
  stepSummaryBody.id="mapSetupsStepSummary";stepSummaryToggle.setAttribute("aria-controls",stepSummaryBody.id);
  stepSummaryBox.append(stepSummaryToggle,stepSummaryBody);
  // Keep each group in reading and keyboard order; only the table scrolls sideways.
  control.id="mapSetupsControls";
  function group(id,title,...children){
    const g=document.createElement("div");g.id=id;g.className="setup-control-group";
    g.setAttribute("role","group");g.setAttribute("aria-label",title);
    const heading=make("b",title);heading.className="setup-control-heading";
    g.append(heading,...children);return g;
  }
  nav.className=coverageBar.className="setup-control-actions";
  const readinessBox=document.createElement("div"),readyLine=make("button",""),notReadyList=document.createElement("ul");
  readyLine.type="button";readyLine.className="mini";readyLine.disabled=true;
  readyLine.onclick=()=>{if(dm()&&!check.disabled&&reportAnswer){select.value="notReady";applyFilter();}};
  readinessBox.append(readyLine,notReadyList);readinessBox.hidden=true;
  const overviewGroup=group("mapSetupsOverviewGroup","Overview",readinessBox,coverageBar,stepSummaryBox),
    filterGroup=group("mapSetupsFilterGroup","Table view",label,empty,sortNote),
    navigationGroup=group("mapSetupsNavigationGroup","Room navigation",nav),
    noteGroup=group("mapSetupsNoteGroup","Step note",stepNote);
  control.append(overviewGroup,filterGroup,navigationGroup,noteGroup);
  // Keep the controls outside the sideways-scrolling table in the real page.
  const tableBox=table.parentNode===total.parentNode?table:table.parentNode;
  total.parentNode.insertBefore(control,tableBox);
  label.hidden=true;empty.hidden=true;control.hidden=false;
  let reportAnswer=null,roomRows=[],checkedAnswer=null,sortKey="room",sortReverse=false,sortHeaders=[],openNote=null;
  function resetStepSummary(){
    stepSummaryBox.hidden=true;stepSummaryBody.hidden=true;stepSummaryBody.textContent="";
    stepSummaryToggle.setAttribute("aria-expanded","false");
  }
  stepSummaryToggle.onclick=()=>{
    if(!dm()||check.disabled||!checkedAnswer)return;
    const show=stepSummaryBody.hidden;
    stepSummaryBody.hidden=!show;
    stepSummaryBody.textContent=show?MapSetupsUI.stepSummary(checkedAnswer):"";
    stepSummaryToggle.setAttribute("aria-expanded",String(show));
  };
  function closeStepNote(){
    if(openNote)openNote.button.setAttribute("aria-expanded","false");
    openNote=null;stepNote.textContent="";stepNote.hidden=true;noteGroup.hidden=true;
  }
  function bindNote(b,td,room,text){
    b.setAttribute("aria-expanded","false");b.setAttribute("aria-controls",stepNote.id);
    b.onclick=()=>{
      if(!dm()||check.disabled||!roomRows.some(x=>x.tr===td.parentNode)||td.parentNode.hidden)return;
      const same=openNote?.button===b;closeStepNote();if(same)return;
      openNote={room,button:b};b.setAttribute("aria-expanded","true");
      stepNote.textContent=text;stepNote.hidden=false;noteGroup.hidden=false;
    };
  }
  function stepCell(room,step,label){
    const c=MapSetupsUI.cell(step),state=MapSetupsUI.stepState(step),td=make("td","",c.title);
    const b=make("button",c.text,c.title);b.type="button";b.className="mini";
    b.setAttribute("aria-label",String(room.name)+": "+label+" — "+state+"; show note");
    bindNote(b,td,room,String(room.name)+" — "+label+": "+state+". "+(c.title||"No note recorded."));
    td.append(b);
    if(label==="Doors")td.append(make("small",MapSetupsUI.doorCountLine(room)));
    return td;
  }
  function markViewed(){
    const current=dm()&&typeof viewMap==="function"?viewMap():null;
    for(const {room,tr} of roomRows){
      const [link,,marker]=tr.children[0].children;
      const viewing=current!==null&&current===room.map;
      marker.hidden=!viewing;
      link.setAttribute("aria-current",viewing?"location":"false");
    }
  }
  // Every rendered map switch updates this image's src, including external
  // navigation and catalog/state changes; read the actual view, not its URL text.
  const mapImage=$("#map");
  if(mapImage&&typeof MutationObserver==="function"){
    const observer=new MutationObserver(markViewed);
    observer.observe(mapImage,{attributes:true,attributeFilter:["src"]});
  }
  function updateNavigation(){
    nav.hidden=!dm();navigationGroup.hidden=nav.hidden;
    const available=typeof jumpTo==="function"&&typeof viewMap==="function";
    for(const [filter,prev,following,note,none] of [
      ["work",previous,next,navNote,"No room needs work in the last check."],
      ["notReady",previousReady,nextReady,readyNavNote,"No room is not ready to play in the last check."]
    ]){
      const hasMatch=!!MapSetupsUI.workRoom(checkedAnswer,null,1,filter);
      prev.disabled=following.disabled=!dm()||!available||!hasMatch;
      note.textContent=!checkedAnswer?"Room list not checked; choose Check room setups to get up-to-date results.":
        !hasMatch?none:!available?"Room navigation is unavailable.":
        "Using the last check; choose Check room setups again after saving changes.";
    }
  }
  function navigate(direction,filter="work"){
    if(!dm()||check.disabled||typeof jumpTo!=="function"||typeof viewMap!=="function")return;
    const target=MapSetupsUI.workRoom(checkedAnswer,viewMap(),direction,filter);
    if(target&&target.map!==viewMap()){jumpTo(target.map);markViewed();}
  }
  previous.onclick=()=>navigate(-1);next.onclick=()=>navigate(1);
  previousReady.onclick=()=>navigate(-1,"notReady");nextReady.onclick=()=>navigate(1,"notReady");
  updateNavigation();
  function applySort(){
    if(!reportAnswer)return;
    const ordered=MapSetupsUI.sortedRooms(reportAnswer,sortKey,sortReverse);
    // Move room/detail groups together; keep the existing buttons and open text.
    const rows=[table.children[0]];
    for(const room of ordered){
      const tr=roomRows.find(x=>x.room===room).tr;
      rows.push(tr);
      let detail=tr.nextSibling;
      while(detail&&!roomRows.some(x=>x.tr===detail)){rows.push(detail);detail=detail.nextSibling;}
    }
    table.replaceChildren(...rows);
    for(const {th,keys} of sortHeaders){
      const active=keys.includes(sortKey);
      th.setAttribute("aria-sort",!active?"none":sortKey==="room"?"other":
        (sortKey==="done"||sortKey==="findings")?(sortReverse?"ascending":"descending"):
        sortReverse?"descending":"ascending");
    }
    sortNote.textContent="Sort: "+MapSetupsUI.sortDescription(sortKey,sortReverse)+".";
    sortNote.hidden=false;
    markViewed();
  }
  function sortHeading(key,short,title){
    const th=make("th","",title);
    const keys=key==="room"?["room","setupState"]:[key];
    for(const k of keys){
      const text=k==="setupState"?"Setup state":short;
      const b=make("button",text,k==="findings"?title:"Sort by "+(k==="setupState"?text:title));
      b.type="button";b.className="mini";
      b.setAttribute("aria-label","Sort by "+(k==="setupState"?text:key==="findings"?"Findings":title));
      b.onclick=()=>{
        if(!dm()||check.disabled||!reportAnswer)return;
        sortReverse=k!=="room"&&sortKey===k?!sortReverse:false;
        sortKey=k;applySort();
      };
      th.append(b);
    }
    sortHeaders.push({th,keys});return th;
  }
  function updateReadiness(){
    readinessBox.hidden=!dm()||!checkedAnswer;
    readyLine.textContent="";readyLine.disabled=true;readyLine.setAttribute("aria-pressed","false");notReadyList.replaceChildren();
    if(readinessBox.hidden)return;
    const checked=checkedAnswer,result=MapSetupsUI.readiness(checked);
    readyLine.textContent=MapSetupsUI.readinessLine(result);readyLine.disabled=!reportAnswer;
    readyLine.setAttribute("aria-pressed",String(select.value==="notReady"));
    for(const {room,reason} of result.notReady){
      const li=document.createElement("li"),b=make("button",String(room.name||"")+": Not ready — "+reason);
      b.type="button";b.className="mini";b.disabled=typeof jumpTo!=="function"||typeof room.map!=="string";
      b.onclick=()=>{if(dm()&&!check.disabled&&checkedAnswer===checked&&!b.disabled){jumpTo(room.map);markViewed();}};
      li.append(b);notReadyList.append(li);
    }
  }
  function updateCoverage(){
    coverageBar.hidden=!dm()||!checkedAnswer;overviewGroup.hidden=coverageBar.hidden;
    if(!checkedAnswer){
      for(const b of coverageButtons){b.textContent="";b.disabled=true;b.setAttribute("aria-pressed","false");}
      coverageUnknown.textContent="";return;
    }
    const {entries,unknownText}=MapSetupsUI.coverage(checkedAnswer);
    entries.forEach(({filter,text},i)=>{
      const b=coverageButtons[i];b.textContent=text;b.disabled=!reportAnswer||!dm();
      b.setAttribute("aria-pressed",String(select.value===filter));
    });
    coverageUnknown.textContent=unknownText?"; "+unknownText:"";
  }
  function applyFilter(){
    if(!reportAnswer)return;
    let visible=0;
    for(const {room,tr} of roomRows){
      const show=MapSetupsUI.matchesRoom(room,select.value);
      if(!show)for(const cell of tr.children)if(cell.closeDetails)cell.closeDetails();
      tr.hidden=!show;if(show)visible++;
    }
    if(openNote&&!MapSetupsUI.matchesRoom(openNote.room,select.value))closeStepNote();
    empty.hidden=visible!==0;
    const note=MapSetupsUI.filterNote(reportAnswer,select.value);
    total.textContent=MapSetupsUI.overall(reportAnswer)+(note?" "+note:"");
    if(!allField.hidden)allField.value=MapSetupsUI.allRoomsReport(reportAnswer,select.value);
    markViewed();updateCoverage();readyLine.setAttribute("aria-pressed",String(select.value==="notReady"));
  }
  select.onchange=()=>{if(dm()&&!check.disabled)applyFilter();};
  function closeAll(){
    allField.hidden=true;allField.value="";allButton.setAttribute("aria-expanded","false");
  }
  function clearAll(){resetStepSummary();closeStepNote();reportAnswer=null;checkedAnswer=null;roomRows=[];sortHeaders=[];sortNote.hidden=true;panel.hidden=true;label.hidden=true;filterGroup.hidden=true;control.hidden=!dm();empty.hidden=true;closeAll();updateNavigation();updateCoverage();updateReadiness();}
  clearAll();
  allButton.onclick=()=>{
    if(!dm()||check.disabled||!reportAnswer)return;
    if(!allField.hidden){closeAll();return;}
    allField.value=MapSetupsUI.allRoomsReport(reportAnswer,select.value);allField.hidden=false;allButton.setAttribute("aria-expanded","true");
  };
  // A room's name views that map the way the map list does (jumpTo in app.js): the heroes stay where they are.
  function name(room){
    const td=document.createElement("td"),full=String(room.name);
    const b=make(typeof jumpTo==="function"?"button":"span",full,full);
    b.setAttribute("aria-label",full);
    if(typeof jumpTo==="function"){
      b.type="button";b.className="mini";
      b.onclick=()=>{if(dm()){jumpTo(room.map);markViewed();}};
    }
    const state=make("small",MapSetupsUI.setupStateLabel(room));
    const marker=make("small","Viewing");marker.hidden=true;
    const reason=MapSetupsUI.readinessReason(room),ready=make(reason?"button":"small",reason?"Not ready to play":"Ready to play",reason);
    if(reason){ready.type="button";ready.className="mini";ready.setAttribute("aria-label",full+": Not ready to play; show reason");bindNote(ready,td,room,full+" — Readiness: "+reason); }
    const source=make("small",MapSetupsUI.setupSourceLabel(room));source.hidden=!source.textContent;
    td.append(b,state,marker,ready,source);
    return td;
  }
  function findings(room){
    const c=MapSetupsUI.findingsCell(room.findings,room.setupState),td=make("td",c.text,c.title);
    if(c.text==="?"||c.text==="–")return td;
    td.textContent="";
    const b=make("button",c.text,c.title);
    b.type="button";b.className="mini";
    b.setAttribute("aria-expanded","false");
    b.setAttribute("aria-label",String(room.name)+": "+c.title);
    td.append(b);
    let details=null;
    td.closeDetails=()=>{
      if(details){table.removeChild(details);details=null;b.setAttribute("aria-expanded","false");}
    };
    b.onclick=()=>{
      if(!dm()||check.disabled||td.parentNode?.parentNode!==table||td.parentNode.hidden)return;
      if(details){td.closeDetails();return;}
      const cell=make("td","");
      cell.colSpan=MapSetupsUI.STEPS.length+3;
      const ul=make("ul","");
      for(const f of room.findings)ul.append(make("li",f.message));
      for(const [i,f] of room.findings.entries()){
        const li=ul.children[i];
        if(typeof MapEditorPanel==="object"&&typeof MapEditorPanel.findFinding==="function"&&typeof jumpTo==="function"&&["wall","door","window","light","area"].includes(f.kind)&&Number.isSafeInteger(f.index)&&f.index>=0){
          const go=make("button","Find "+f.kind+" "+(f.index+1)+" in editor");
          go.type="button";go.className="mini";
          const note=make("small","");
          go.onclick=async()=>{
            if(!dm()||check.disabled||go.disabled||!details||td.parentNode?.parentNode!==table||td.parentNode.hidden)return;
            const p=MapEditorPanel;
            if(p.dirty()||p.session?.external||p.session?.saving||p.session?.alignment||p.busy){note.textContent="Finish or close the current editor before finding a saved item.";return;}
            go.disabled=true;note.textContent="";
            try{
              // Findings are positional references: recheck before using one.
              const r=await fetch("/api/map-setups/status",{headers:{"X-Role":me.role,"X-Name":me.name,"X-Connection":connection}});
              if(!r.ok)throw Error(await (typeof refusalText==="function"?refusalText:x=>x.text())(r));
              const answer=await r.json(),current=answer.maps?.find(m=>m.map===room.map);
              if(!current?.findings?.some(x=>x.code===f.code&&x.kind===f.kind&&x.index===f.index&&x.message===f.message)){
                note.textContent="This finding changed; check room setups again.";return;
              }
              if(!dm()||!details||td.parentNode?.parentNode!==table||td.parentNode.hidden||check.disabled)return;
              if(!await p.findFinding(room.map,f.kind,f.index,jumpTo))note.textContent="Could not find the saved item; close the editor and check room setups again.";
            }catch(e){note.textContent="Could not recheck the finding: "+e.message;}
            finally{go.disabled=false;}
          };
          li.append(go,note);
        }
      }
      cell.append(ul);
      details=row([cell]);
      table.insertBefore(details,td.parentNode.nextSibling);
      b.setAttribute("aria-expanded","true");
    };
    return td;
  }
  function done(room,entry){
    const hint="Next: "+MapSetupsUI.nextStep(room.steps),td=make("td","",hint),value=make("span",MapSetupsUI.progress(entry),hint);
    const b=make("button","Report","View a copyable room setup report");
    b.type="button";b.className="mini";
    b.setAttribute("aria-label","Room setup report for "+String(room.name));
    b.setAttribute("aria-expanded","false");
    td.append(value,b);
    let details=null;
    td.closeDetails=()=>{
      if(details){table.removeChild(details);details=null;b.setAttribute("aria-expanded","false");}
    };
    b.onclick=()=>{
      if(!dm()||check.disabled||td.parentNode?.parentNode!==table||td.parentNode.hidden)return;
      if(details){td.closeDetails();return;}
      const cell=make("td",""),field=document.createElement("textarea");
      cell.colSpan=MapSetupsUI.STEPS.length+3;
      field.readOnly=true;field.rows=12;field.cols=60;
      field.value=MapSetupsUI.roomReport(room,entry);
      field.setAttribute("aria-label","Room setup report for "+String(room.name));
      cell.append(field);
      details=row([cell]);table.insertBefore(details,td.parentNode.nextSibling);
      b.setAttribute("aria-expanded","true");
    };
    return td;
  }
  function draw(answer){
    const maps=(Array.isArray(answer&&answer.maps)?answer.maps:[]).filter(m=>m&&typeof m==="object");
    const sums=answer&&answer.summary&&Array.isArray(answer.summary.maps)?answer.summary.maps:[];
    const rows=maps.length?[row([sortHeading("room","Room","Room"),...MapSetupsUI.STEPS.map(([key,heading],i)=>sortHeading(key,MapSetupsUI.SHORT_HEADINGS[i],heading)),sortHeading("findings","Findings",MapSetupsUI.FINDINGS_EXPLANATION),sortHeading("done","Done","Done")])]:[];
    for(const m of maps){
      const steps=Array.isArray(m.steps)?m.steps:[];
      const tr=row([name(m),...MapSetupsUI.STEPS.map(([key,label])=>stepCell(m,steps.find(s=>s&&s.key===key),label)),
        findings(m),done(m,sums.find(s=>s&&s.map===m.map))]);
      rows.push(tr);roomRows.push({room:m,tr});
    }
    table.replaceChildren(...rows);
    total.textContent=MapSetupsUI.overall(answer);
    checkedAnswer=answer;updateNavigation();stepSummaryBox.hidden=!dm()||!checkedAnswer;
    if(maps.length){reportAnswer=answer;panel.hidden=false;control.hidden=false;label.hidden=false;filterGroup.hidden=false;applyFilter();applySort();}
    updateCoverage();updateReadiness();
  }
  check.onclick=async()=>{
    if(!(typeof isDM==="function"&&isDM())||check.disabled)return;
    check.disabled=true;clearAll();table.replaceChildren();total.textContent="";
    try{
      const r=await fetch("/api/map-setups/status",{headers:{"X-Role":me.role,"X-Name":me.name,"X-Connection":connection}});
      if(!r.ok)throw Error(await (typeof refusalText==="function"?refusalText:x=>x.text())(r));
      draw(await r.json());
    }catch(e){table.replaceChildren();total.textContent="Could not check the room setups: "+e.message;}
    check.disabled=false;
  };
})();
