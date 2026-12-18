"use strict";
// Shared committed grid controls gameplay; the local draft only changes the painted overlay.
let alignmentMap=null, alignmentDraft=null, alignmentStamp=null;
// The last programmatically displayed value and its exact source, per field.
// A typed edit invalidates only that field's retained precision.
let alignmentExact={};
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
  endClickAlign(false);clearClickMarks();
  const g=currentMapGrid();
  writeAlignmentFields(g);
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
  const [squareSizePx,offsetXPx,offsetYPx]=fields.map(k=>{
    const held=alignmentExact[k],text=$(k).value;
    return held&&held.text===text?held.number:Number(text);
  });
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
  const headers={"X-Role":me.role,"X-Name":me.name,"X-Connection":connection,"Content-Type":"application/json"};
  $("#gridAlignmentSave").disabled=$("#gridAlignmentReset").disabled=true;
  const editor=typeof MapEditorPanel==="object"?MapEditorPanel:null;
  const ownAlignment=editor?.beginAlignment?.(url);
  try{
    let action={type:"resetGrid",url};
    if(!reset){
      const grid=readAlignment();
      const r=await fetch("/api/map-configuration?map="+encodeURIComponent(url),{headers});
      if(!r.ok)throw Error(await (typeof refusalText==="function"?refusalText:x=>x.text())(r));
      const data=await r.json();
      const configuration=data.configuration||{version:1,map:url,vision:{ambient:"bright",walls:[],doors:[],windows:[],lights:[]},doorIds:[],lightIds:[]};
      action={type:"save",url,configuration:{...configuration,grid},...(typeof data.revision==="string"?{revision:data.revision}:{})};
    }
    const r=await fetch("/api/map-configuration",{method:"POST",headers,body:JSON.stringify(action)});
    if(!r.ok)throw Error(await (typeof refusalText==="function"?refusalText:x=>x.text())(r));
    const response=await r.json(),m=catalog.maps.find(x=>x.url===url);
    if(ownAlignment)editor.finishAlignment(ownAlignment,response);
    if(m){if(response.configuration?.grid)m.calibration=response.configuration.grid;else delete m.calibration;}
    if(viewMap()===url){alignmentDraft=null;alignmentStamp=null;refreshGridAlignment(url);renderTokens();status.textContent=reset?"Alignment reset.":"Alignment saved.";}
  }catch(e){if(viewMap()===url)status.textContent=e.message;}
  finally{if(ownAlignment)editor.finishAlignment(ownAlignment,null);$("#gridAlignmentSave").disabled=$("#gridAlignmentReset").disabled=false;}
}
// ----- click two crossings, and small steps -----
// The DM clicks two places where grid lines cross in the art. GridClickAlign turns them into the three values above, which are
// then previewed and saved exactly like typed ones: nothing leaves this screen before Save alignment.
const alignmentFields=["#gridSquarePx","#gridOffsetX","#gridOffsetY"];
function writeAlignmentFields(grid){
  alignmentExact={};
  for(const [i,key] of ["squareSizePx","offsetXPx","offsetYPx"].entries()){
    const id=alignmentFields[i],number=grid[key];
    // Keep old script-only fallback working when the optional click helper
    // is not present; the real page loads it before this panel.
    $(id).value=typeof GridClickAlign==="object"&&typeof GridClickAlign.formatField==="function"?GridClickAlign.formatField(number):number;
    alignmentExact[id]={number,text:$(id).value};
  }
}
let clickAlign=null, clickMarks=[]; // clickAlign while choosing: the clicks so far and what the panel showed before
function clickControls(){
  return alignmentControls()&&typeof GridClickAlign==="object"&&
    ["#gridClickSquares","#gridClickStart","#gridClickCancel","#stage","#board","#map"].every(k=>$(k));
}
function clearClickMarks(){for(const m of clickMarks.splice(0))m.remove();}
// a small ring on the picture; scale is screen pixels per picture pixel, so it is drawn the same size at any zoom
function markClick(p,scale){
  const m=document.createElement("div");
  m.className="grid-click-mark";
  Object.assign(m.style,{left:p.x+"px",top:p.y+"px",transform:"translate(-50%,-50%) scale("+1/scale+")"});
  $("#board").appendChild(m);clickMarks.push(m);
}
function startClickAlign(){
  if(!clickControls()||clickAlign)return;
  if(typeof dismissMonsterPanel==="function")dismissMonsterPanel();
  clearClickMarks();
  clickAlign={points:[],values:alignmentFields.map(k=>$(k).value),exact:{...alignmentExact},draft:alignmentDraft,status:$("#gridAlignmentStatus").textContent};
  $("#gridClickStart").disabled=true;$("#gridClickCancel").hidden=false;$("#stage").style.cursor="crosshair";
  $("#gridAlignmentStatus").textContent="Click the first crossing on the map. Esc cancels.";
  if($("#gridClickCancel").focus)$("#gridClickCancel").focus();
}
// restore: put back what the panel showed when the mode began (Cancel, Esc)
function endClickAlign(restore){
  if(!clickAlign)return;
  const old=clickAlign;clickAlign=null;
  $("#gridClickStart").disabled=false;$("#gridClickCancel").hidden=true;$("#stage").style.cursor="";
  if($("#gridClickStart").focus)$("#gridClickStart").focus();
  if(!restore)return;
  clearClickMarks();
  alignmentFields.forEach((k,i)=>{$(k).value=old.values[i];});
  alignmentExact=old.exact;alignmentDraft=old.draft;$("#gridAlignmentStatus").textContent=old.status;
  drawGrid();
}
function setAlignment(grid,note){
  writeAlignmentFields(grid);
  previewAlignment();
  if(note&&alignmentDraft)$("#gridAlignmentStatus").textContent=note;
}
// A press on the map while choosing. It stops here: no token is picked up, the map is not dragged, nothing is sent.
function clickAlignPoint(e){
  if(!clickAlign)return;
  if(e.target&&e.target.closest&&e.target.closest("#initBar,#tokCard,#roomJump,#drawerBtn"))return;
  e.preventDefault();e.stopImmediatePropagation();
  if(e.type!=="pointerdown"||(e.pointerType==="mouse"&&e.button!==0))return;
  // as for moving a token: the picture's box on screen already has the zoom and the pan in it
  const r=$("#map").getBoundingClientRect(),width=W(),height=Hh(),status=$("#gridAlignmentStatus");
  if(!(r.width>0&&r.height>0))return;
  const p={x:(e.clientX-r.left)/r.width*width,y:(e.clientY-r.top)/r.height*height};
  if(p.x<0||p.x>width||p.y<0||p.y>height){status.textContent="That click was outside the map picture. Click on the picture.";return;}
  clickAlign.points.push(p);markClick(p,r.width/width);
  if(clickAlign.points.length<2){status.textContent="Now click the second crossing.";return;}
  const [a,b]=clickAlign.points;
  let grid;
  try{grid=GridClickAlign.fromTwoPoints({a,b,squaresBetween:Number($("#gridClickSquares").value),width,height});}
  catch(error){
    clickAlign.points=[];clearClickMarks();
    status.textContent=error.message+". Nothing was changed. Click the first crossing again, or Cancel.";
    return;
  }
  endClickAlign(false);
  setAlignment(grid,"Grid set from your two clicks. Check the blue lines, then Save alignment to share with players.");
}
function nudgeAlignment(change){
  if(!alignmentControls()||typeof GridClickAlign!=="object")return;
  try{
    if(alignmentFields.some(k=>$(k).value.trim()===""))throw Error("Enter all three grid values.");
    // Read exact numbers for untouched fields, not their rounded labels.
    const [squareSizePx,offsetXPx,offsetYPx]=alignmentFields.map(k=>{
      const held=alignmentExact[k],text=$(k).value;
      return held&&held.text===text?held.number:Number(text);
    });
    setAlignment(GridClickAlign.nudge({squareSizePx,offsetXPx,offsetYPx},change));
  }catch(e){$("#gridAlignmentStatus").textContent=e.message;}
}
if(typeof $==="function"){
  for(const id of alignmentFields)if($(id))$(id).oninput=()=>{
    delete alignmentExact[id];
    previewAlignment();
  };
  if($("#gridAlignmentSave"))$("#gridAlignmentSave").onclick=()=>saveGridAlignment(false);
  if($("#gridAlignmentReset"))$("#gridAlignmentReset").onclick=()=>saveGridAlignment(true);
  if($("#gridClickStart"))$("#gridClickStart").onclick=startClickAlign;
  if($("#gridClickCancel"))$("#gridClickCancel").onclick=()=>endClickAlign(true);
  // moves are 1 picture pixel, a quarter with Shift held; the square size always changes by a quarter
  for(const [id,dx,dy] of [["#gridNudgeLeft",-1,0],["#gridNudgeRight",1,0],["#gridNudgeUp",0,-1],["#gridNudgeDown",0,1]])
    if($(id))$(id).onclick=e=>{const step=e&&e.shiftKey?.25:1;nudgeAlignment({dx:dx*step,dy:dy*step});};
  if($("#gridNudgeSmaller"))$("#gridNudgeSmaller").onclick=()=>nudgeAlignment({dSize:-.25});
  if($("#gridNudgeBigger"))$("#gridNudgeBigger").onclick=()=>nudgeAlignment({dSize:.25});
  // before the map's own handlers and the tokens': while choosing, a press belongs to the alignment alone
  if($("#stage")&&$("#stage").addEventListener)for(const type of ["pointerdown","dblclick"])$("#stage").addEventListener(type,clickAlignPoint,true);
  if(typeof document==="object"&&document.addEventListener)document.addEventListener("keydown",e=>{
    if(!clickAlign||e.key!=="Escape")return;
    e.preventDefault();e.stopPropagation();endClickAlign(true);
  },true);
}
