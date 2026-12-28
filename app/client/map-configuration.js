let configMap = null, configRequest = 0;
async function refreshMapConfiguration(url, force = false) {
  if(typeof RoomLightPanel==="object") RoomLightPanel.roomShown(url);
  renderExitSeal(url);
  if(typeof MapEditorPanel==="object") MapEditorPanel.roomShown(url); // map-editor.js: the wall editor follows the room being shown
  if(typeof HeroPreviewPanel==="object") HeroPreviewPanel.roomShown(url,force); // hero-preview-panel.js: so does the DM's preview of a hero
  if(typeof isDM !== "function" || !isDM() || !$("#mapVisionStatus") || !$("#mapVisionToggle") || !$("#mapVisionClear")) return;
  if(!force && configMap===url) return;
  configMap=url; const seq=++configRequest;
  const status=$("#mapVisionStatus"), toggle=$("#mapVisionToggle"), clear=$("#mapVisionClear");
  toggle.disabled=true; clear.disabled=true; status.textContent="Vision: checking configuration…";
  if(!url) {status.textContent="Vision: no map"; return;}
  try {
    const r=await fetch("/api/map-configuration?map="+encodeURIComponent(url),{headers:{"X-Role":me.role,"X-Name":me.name,"X-Connection":connection}});
    if(!r.ok) throw Error(await (typeof refusalText==="function"?refusalText:x=>x.text())(r));
    const v=await r.json();
    if(seq!==configRequest||viewMap()!==url) return;
    exitSealSetup={url,marked:!!v.configuration?.vision.doors.some(d=>d.exitSealed)};renderExitSeal(url);
    if(typeof RoomLightPanel==="object") RoomLightPanel.configurationLoaded(url,v);
    if(typeof MapEffects==="object") MapEffects.configurationLoaded(url,v); // its lights and walls, for the lighting effects
    if(typeof MapEditorPanel==="object") MapEditorPanel.configurationLoaded(url,v); // the DM's door markers use what was just read
    status.textContent=(v.visionSetup ? (v.enabled?"Vision: switched on":"Vision: set up, switched off") : v.configuration?.grid ? "Grid aligned; vision not set up" : "Vision: not set up for this map")+(v.warnings.length?" · "+v.warnings.join("; "):"");
    toggle.checked=v.enabled; toggle.disabled=!v.visionSetup;
    clear.disabled=v.source!=="override"&&!v.warnings.some(w=>w.startsWith("override:"));
  } catch(e) { if(seq===configRequest) {configMap=null; exitSealSetup=null;renderExitSeal(url); status.textContent="Vision: "+e.message; if(typeof RoomLightPanel==="object") RoomLightPanel.configurationLoaded(url,null); if(typeof MapEditorPanel==="object") MapEditorPanel.configurationLoaded(url,null);} }
}
async function mapConfigurationAction(type) {
  if(typeof isDM !== "function" || !isDM() || !$("#mapVisionStatus") || !$("#mapVisionToggle") || !$("#mapVisionClear")) return;
  const url=viewMap(), toggle=$("#mapVisionToggle");
  const action={type,url}; if(type==="toggle") action.enabled=toggle.checked;
  // Switching vision on for a saved setup the room check finds fault with: asked once. Advice alone never asks.
  if(type==="toggle"&&toggle.checked&&typeof MapEditorPanel==="object"&&typeof MapEditorPanel.savedProblems==="function") {
    const n=MapEditorPanel.savedProblems();
    if(n>0&&!confirm(MapEditor.fixQuestion(n))) { toggle.checked=false; return; }
  }
  if(type==="clear"&&!confirm("Clear saved map configuration override? Campaign defaults will remain.")) return;
  toggle.disabled=true; $("#mapVisionClear").disabled=true;
  try {
    const r=await fetch("/api/map-configuration",{method:"POST",headers:{"Content-Type":"application/json","X-Role":me.role,"X-Name":me.name,"X-Connection":connection},body:JSON.stringify(action)});
    if(!r.ok) throw Error(await (typeof refusalText==="function"?refusalText:x=>x.text())(r));
    await refreshMapConfiguration(viewMap(),true);
  } catch(e) { await refreshMapConfiguration(viewMap(),true); if(viewMap()===url) $("#mapVisionStatus").textContent += " · "+e.message; }
}
if ($("#mapVisionToggle")) $("#mapVisionToggle").onchange=()=>mapConfigurationAction("toggle");
if ($("#mapVisionClear")) $("#mapVisionClear").onclick=()=>mapConfigurationAction("clear");
// the heroes' explored squares on the map being shown are forgotten (the server keeps what each hero sees right now)
if ($("#mapForgetExplored")) $("#mapForgetExplored").onclick=()=>{
  const url=viewMap();
  if(typeof isDM!=="function"||!isDM()||!url||!confirm("Forget what the heroes have explored on this map? Players will see it dark again, except what their heroes see now.")) return;
  sendTold({type:"forgetExploration",map:url});
};

let exitSealSetup=null,exitSealBusy=false;
function renderExitSeal(url){
  const box=$("#exitSealControls"),pick=$("#exitSealLift");
  if(!box||!pick)return;
  box.hidden=typeof isDM!=="function"||!isDM()||exitSealSetup?.url!==url||!exitSealSetup.marked;
  pick.checked=!box.hidden&&state.liftedExitSeals?.[url]===true;
  pick.disabled=exitSealBusy||box.hidden;
}
if($("#exitSealLift"))$("#exitSealLift").onchange=async()=>{
  const url=viewMap(),pick=$("#exitSealLift"),status=$("#exitSealStatus");
  if(!isDM()||exitSealBusy||exitSealSetup?.url!==url||!exitSealSetup.marked)return;
  const lifted=pick.checked;exitSealBusy=true;pick.disabled=true;status.textContent="";
  try{
    const r=await fetch("/api/exit-seal",{method:"POST",headers:{"Content-Type":"application/json","X-Role":me.role,"X-Name":me.name,"X-Connection":connection},body:JSON.stringify({map:url,lifted})});
    if(!r.ok)throw Error(await (typeof refusalText==="function"?refusalText:x=>x.text())(r));
  }catch(e){if(viewMap()===url)status.textContent=e.message;}
  finally{exitSealBusy=false;renderExitSeal(viewMap());}
};
