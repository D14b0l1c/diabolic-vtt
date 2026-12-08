"use strict";
// Shared committed grid controls gameplay; the local draft only changes the painted overlay.
let alignmentMap=null, alignmentDraft=null, alignmentStamp=null;
function currentMapGrid(){
  const map=catalog.maps.find(m=>m.url===viewMap());
  const width=W(),height=Hh(),columns=cols();
  try { return MapGrid.createGrid(width,height,columns,map?.calibration); }
  catch {
    // Legacy campaign notes can specify columns outside the editor's supported range.
    const squareSizePx=width/columns;
    const snap=(px,size)=>Math.max(1,Math.round(size))%2?(Math.floor(px/squareSizePx)+.5)*squareSizePx:Math.round(px/squareSizePx)*squareSizePx;
    const clamp=n=>Math.min(1,Math.max(0,n));
    return {squareSizePx,offsetXPx:0,offsetYPx:0,tokenSize:size=>squareSizePx*size,
      snapNormalized:(p,size=1)=>({x:clamp(snap(p.x,size)/width),y:clamp(snap(p.y,size)/height)})};
  }
}
function alignmentControls(){
  return typeof isDM==="function"&&isDM()&&typeof $==="function"&&
    ["#gridSquarePx","#gridOffsetX","#gridOffsetY","#gridAlignmentSave","#gridAlignmentReset","#gridAlignmentStatus"].every(k=>$(k));
}
function refreshGridAlignment(url){
  if(!alignmentControls())return;
  const m=catalog.maps.find(x=>x.url===url), stamp=JSON.stringify(m?.calibration||null)+":"+cols();
  if(alignmentMap===url&&alignmentStamp===stamp)return;
  alignmentMap=url;alignmentStamp=stamp;alignmentDraft=null;
  const g=currentMapGrid();
  $("#gridSquarePx").value=g.squareSizePx;
  $("#gridOffsetX").value=g.offsetXPx;
  $("#gridOffsetY").value=g.offsetYPx;
  $("#gridAlignmentStatus").textContent="Preview changes are only visible to you until saved.";
  drawGrid();
}
function paintGridAlignment(on){
  const g=alignmentDraft&&alignmentMap===viewMap()&&typeof isDM==="function"&&isDM()?alignmentDraft:currentMapGrid();
  const style=$("#tokens").style;
  style.backgroundSize=g.squareSizePx+"px "+g.squareSizePx+"px";
  style.backgroundPosition=g.offsetXPx+"px "+g.offsetYPx+"px";
  if(alignmentDraft&&alignmentMap===viewMap()&&typeof isDM==="function"&&isDM())style.backgroundImage="linear-gradient(#64dfff 1px, transparent 1px), linear-gradient(90deg, #64dfff 1px, transparent 1px)";
}
function readAlignment(){
  const fields=["#gridSquarePx","#gridOffsetX","#gridOffsetY"];
  if(fields.some(k=>$(k).value.trim()===""))throw Error("Enter all three grid values.");
  const [squareSizePx,offsetXPx,offsetYPx]=fields.map(k=>Number($(k).value));
  const grid={squareSizePx,offsetXPx,offsetYPx},g=MapGrid.createGrid(W(),Hh(),cols(),grid);
  if(g.lastCol<0||g.lastRow<0)throw Error("The map must contain at least one complete square.");
  return grid;
}
function previewAlignment(){
  if(!alignmentControls())return;
  try{
    alignmentDraft=MapGrid.createGrid(W(),Hh(),cols(),readAlignment());
    $("#gridAlignmentStatus").textContent="Preview only — Save alignment to share with players.";
  }catch(e){alignmentDraft=null;$("#gridAlignmentStatus").textContent=e.message;}
  drawGrid();
}
async function saveGridAlignment(reset){
  if(!alignmentControls())return;
  const url=viewMap(), status=$("#gridAlignmentStatus");
  const headers={"X-Role":me.role,"X-Name":me.name,"Content-Type":"application/json"};
  $("#gridAlignmentSave").disabled=$("#gridAlignmentReset").disabled=true;
  try{
    let action={type:"resetGrid",url};
    if(!reset){
      const grid=readAlignment();
      const r=await fetch("/api/map-configuration?map="+encodeURIComponent(url),{headers});
      if(!r.ok)throw Error(await r.text());
      const data=await r.json();
      const configuration=data.configuration||{version:1,map:url,vision:{ambient:"bright",walls:[],doors:[],windows:[],lights:[]},doorIds:[],lightIds:[]};
      action={type:"save",url,configuration:{...configuration,grid}};
    }
    const r=await fetch("/api/map-configuration",{method:"POST",headers,body:JSON.stringify(action)});
    if(!r.ok)throw Error(await r.text());
    const response=await r.json(),m=catalog.maps.find(x=>x.url===url);
    if(m){if(response.configuration?.grid)m.calibration=response.configuration.grid;else delete m.calibration;}
    if(viewMap()===url){alignmentDraft=null;alignmentStamp=null;refreshGridAlignment(url);renderTokens();status.textContent=reset?"Alignment reset.":"Alignment saved.";}
  }catch(e){if(viewMap()===url)status.textContent=e.message;}
  finally{$("#gridAlignmentSave").disabled=$("#gridAlignmentReset").disabled=false;}
}
if(typeof $==="function"){
  for(const id of ["#gridSquarePx","#gridOffsetX","#gridOffsetY"])if($(id))$(id).oninput=previewAlignment;
  if($("#gridAlignmentSave"))$("#gridAlignmentSave").onclick=()=>saveGridAlignment(false);
  if($("#gridAlignmentReset"))$("#gridAlignmentReset").onclick=()=>saveGridAlignment(true);
}
