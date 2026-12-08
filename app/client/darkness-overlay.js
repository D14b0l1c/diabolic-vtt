"use strict";
// What a player's screen draws over the map picture where vision is applied to the room: darkness outside what its hero
// sees (state.sight from the server) and a lighter shade over the squares the hero has explored before (state.explored).
// One canvas, the first thing inside #tokens: above the picture and the grid lines, below every token, marker and overlay.
// It is as large as the picture and lives in the board, so it follows zoom and pan by itself. The drawing itself is
// darkness-draw.js: flat fills only. The DM's screen draws nothing, and neither does a room that was sent no sight.
// The one exception is the DM's own preview of a hero (hero-preview-panel.js): preview({sight, explored}) hands this screen
// what that hero's player has, and it is drawn the same way. Only a DM's screen ever looks at it; a player's is as before.
const DarknessOverlay=(function(){
  const MAX_SIDE=4096; // the canvas is never larger than this on its long side; a larger picture is drawn at a reduced scale
  let canvas=null,drawn=null,shown=null;
  // the grid the server counted the explored squares in: the room's size from the catalog, its alignment, or squares across
  function roomGrid(){
    const m=catalog.maps.find(m=>m.url===viewMap());
    const g=MapGrid.createGrid(m.width,m.height,cols(),m.calibration);
    return g.calibrated?{width:g.width,height:g.height,squareSizePx:g.squareSizePx,offsetXPx:g.offsetXPx,offsetYPx:g.offsetYPx}:{squaresAcross:cols(),width:g.width,height:g.height};
  }
  // the squares explored before, for DarknessDraw; nothing when there are none or they cannot be read (then all of it is dark)
  function remembered(text){
    if(typeof text!=="string"||typeof Exploration!=="object")return null;
    try{
      const grid=roomGrid(),fog=Exploration.fogFor({explored:Exploration.decode(text,grid),visibleNow:[],grid});
      return {grid,fog};
    }catch{return null;}
  }
  function hide(){
    drawn=null;
    if(!canvas)return;
    canvas.hidden=true;canvas.width=canvas.height=0; // nothing is left in it
    if(canvas.parentNode)canvas.parentNode.removeChild(canvas);
  }
  // box: #tokens, just emptied by renderTokens. Called on every redraw of the tokens: a new view, another map, the picture loaded.
  function render(box){
    const dm=typeof isDM!=="function"||isDM(),from=dm?shown:state; // the DM: the preview it was handed, if any
    const sight=from?from.sight:null;
    if(!box||!sight||sight.map!==viewMap()||typeof DarknessDraw!=="object")return hide();
    const size=mapSize(),width=size.w,height=size.h;
    if(!(width>0&&height>0))return hide();
    if(!canvas){canvas=document.createElement("canvas");canvas.id="darkness";canvas.setAttribute("aria-hidden","true");}
    box.insertBefore(canvas,box.firstChild); // before the tokens, which are added after it
    canvas.hidden=false;
    const m=catalog.maps.find(m=>m.url===viewMap());
    const key=JSON.stringify([sight,from.explored,width,height,cols(),m&&m.calibration,m&&m.width,m&&m.height]);
    if(key===drawn)return;
    const scale=Math.min(1,MAX_SIDE/Math.max(width,height));
    canvas.width=Math.max(1,Math.round(width*scale));canvas.height=Math.max(1,Math.round(height*scale)); // also clears it
    const ctx=canvas.getContext("2d");
    ctx.setTransform(canvas.width/width,0,0,canvas.height/height,0,0); // drawn in picture pixels
    ctx.clearRect(0,0,width,height);
    const seen=remembered(from.explored);
    try{
      // sight.hide: the squares the DM hid by hand, written like the explored ones. If they cannot be read nothing is shown.
      let hid=null;
      if(sight.hide!==undefined){hid=remembered(sight.hide);if(!hid)throw new Error("The hidden areas could not be read");}
      DarknessDraw.draw(ctx,{shape:sight,width,height,explored:seen?seen.fog:undefined,grid:seen?seen.grid:hid?hid.grid:undefined,hidden:hid?hid.fog.exploredNotVisible:undefined});
    }
    catch(e){
      // a shape that cannot be drawn shows nothing of the room, never all of it
      ctx.setTransform(canvas.width/width,0,0,canvas.height/height,0,0);
      ctx.fillStyle="#111318";ctx.fillRect(0,0,width,height);
      if(typeof console==="object")console.error("Darkness could not be drawn",e);
    }
    drawn=key;
  }
  // v: {sight, explored} as a player's state has them, or nothing to end the preview. The next render draws it.
  function preview(v){shown=v&&v.sight?{sight:v.sight,explored:v.explored}:null;}
  return Object.freeze({MAX_SIDE,render,preview});
})();
