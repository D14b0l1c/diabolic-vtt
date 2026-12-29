"use strict";
// The DM's wall, door, window and light editor for the map being shown, and the door markers the DM clicks during play.
// Three layers, the first two free of the page so they run in tests as they do in the browser:
//   MapEditor            pure functions: picture coordinates, the tool state machine (step), the draw list and its SVG text
//                        (whole rooms come from map-editor-shapes.js: the Room tool and "Walls around the whole picture")
//   MapEditor.controller loads, saves, asks before leaving and toggles doors through a host object (fetch, confirm, isDM...)
//   the block at the end the page itself: the overlay on the map, the buttons of the Map tab and the keyboard
// "Check this room" is the server's own engine/vision-check.js (sent to the page as /engine/vision-check.js) and
// vision-check-view.js, run here on the editor's unsaved document and on the saved setup. It advises; it never stops a save.
// Nothing here runs for a player: every path that asks the server or draws is behind the host's isDM().
(function(root,factory){
  if(typeof module==="object"&&module.exports)module.exports=factory(require("./map-editor-core"),require("./map-editor-shapes"),()=>({check:require("../engine/vision-check"),view:require("./vision-check-view")}));
  else root.MapEditor=factory(root.MapEditorCore,root.MapEditorShapes,()=>({check:root.VisionCheck,view:root.VisionCheckView}));
})(typeof globalThis==="object"?globalThis:this,function(Core,Shapes,checkers){
  const KINDS={wall:"walls",door:"doors",window:"windows",light:"lights",area:"terrain"};
  const HIT_PX=8, LIGHT_PICK_PX=20, SNAP_PX=8, DRAG_PX=4, TICK_PX=14, HISTORY=100; // screen pixels; HISTORY is the core's undo depth
  const COLOURS=Object.freeze({wall:"#ff4d4d",door:"#ffb020",window:"#4cc9f0",light:"#ffe866",selected:"#ffffff",under:"#000000"});
  const NAMES={wall:"Wall",door:"Door",window:"Window",light:"Light",area:"Area"};
  const AREA_WORDS={difficultTerrain:"difficult terrain",obscured:"obscured",hazard:"hazard"};
  const WALL_PRESETS=Object.freeze({wall:Object.freeze({}),fence:Object.freeze({blocksSight:false}),curtain:Object.freeze({blocksMovement:false})});
  const AREA_PRESETS=Object.freeze({
    difficult:Object.freeze({label:"Difficult ground",difficultTerrain:true,obscured:false,hazard:false}),
    hazard:Object.freeze({label:"Hazard",difficultTerrain:false,obscured:false,hazard:true}),
    obscured:Object.freeze({label:"Obscured",difficultTerrain:false,obscured:true,hazard:false}),
    // Phase 16A: raised or sunken ground, and stairs or a ramp; the height is changed on the selected area
    raised:Object.freeze({label:"Raised ground",difficultTerrain:false,obscured:false,hazard:false,elevation:10}),
    ramp:Object.freeze({label:"Stairs or ramp",difficultTerrain:false,obscured:false,hazard:false,slope:Object.freeze({toward:"right",fromFt:0,toFt:10})})
  });
  const TOWARD_WORDS={up:"up",down:"down",left:"left",right:"right"};
  // Phase 16F: the level surfaces a selected wall can stand on, only in a room that has one (or for a wall that names one)
  function wallLevels(cur,wall){
    const levels=(cur.terrain||[]).filter(a=>a.levelId).map(a=>({id:a.levelId,words:(a.label||a.levelId)+", "+a.elevation+" ft"}));
    return levels.length||wall.onLevel?{onLevel:wall.onLevel||"",levels}:{};
  }
  // an area's height in words: "30 ft", or "ramp 0 to 30 ft (rises right)"; "" for an area without one
  function heightWords(a){
    if(Object.hasOwn(a,"underFt"))return a.elevation+" ft level, open under it to "+a.underFt+" ft"; // Phase 16F
    if(Object.hasOwn(a,"elevation"))return a.elevation+" ft";
    if(a.slope)return "ramp "+a.slope.fromFt+" to "+a.slope.toFt+" ft (rises "+TOWARD_WORDS[a.slope.toward]+")";
    return "";
  }
  function selectionWords(r){
    const item=r.item;
    if(r.kind==="wall")return (item.blocksSight===false?"Fence selected":item.blocksMovement===false?"Curtain selected"+(item.blocks?" (one-way)":""):"Wall selected"+(item.blocks?" (one-way)":""))+(Number.isInteger(item.height)?" ("+item.height+" ft high)":"");
    if(r.kind==="area"){
      const flags=Object.keys(AREA_WORDS),height=heightWords(item),words=[...flags.filter(k=>item[k]).map(k=>AREA_WORDS[k]),...(height?[height]:[])];
      const preset=!height&&Object.values(AREA_PRESETS).find(p=>flags.every(k=>p[k]===item[k]));
      return preset?preset.label+" selected":"Area selected ("+words.join(", ")+")";
    }
    return NAMES[r.kind]+" selected"+(r.kind==="door"?" ("+doorWords(item)+")":"");
  }
  const areas=doc=>doc.current.terrain||[];
  const empty=url=>({version:1,map:url,vision:{ambient:"bright",walls:[],doors:[],windows:[],lights:[]},doorIds:[],lightIds:[]});
  const clamp=n=>Math.min(1,Math.max(0,n));
  const same=(a,b)=>a.x===b.x&&a.y===b.y;

  // ---------- coordinates ----------
  // The map picture's rectangle on screen already holds zoom and pan: it is what the tokens use (app.js takes the same
  // fraction of the picture's getBoundingClientRect). rectFromView gives that rectangle from the board's transform.
  function rectFromView(view,stage,size){return {left:stage.left+view.x,top:stage.top+view.y,width:size.width*view.z,height:size.height*view.z};}
  function toPicture(rect,clientX,clientY){return {x:clamp((clientX-rect.left)/rect.width),y:clamp((clientY-rect.top)/rect.height)};}
  const scale=env=>env.rect.width/env.grid.width; // screen pixels per picture pixel
  const feetToPx=(feet,grid)=>feet/5*grid.squareSizePx; // 5 ft per square

  function snapPoint(S,p,env,alt,endpoints,options={}){
    if(alt)return p;
    try{return Core.snap(p,env.grid,S.ui.snapMode,endpoints?{doc:S.doc,tolerancePx:SNAP_PX/scale(env),...options}:{});}
    catch{return p;}
  }

  // Lights use the centre of the visible part of the square under the
  // pointer, including incomplete squares along the picture edges.
  function snapLight(S,p,env,alt){
    if(alt||!["crossing","centre"].includes(S.ui.snapMode))return snapPoint(S,p,env,alt,false);
    const {width,height,squareSizePx:size,offsetXPx=0,offsetYPx=0}=env.grid;
    if(!Number.isFinite(size)||size<=0)return p;
    function axis(v,limit,offset){
      const pixel=v*limit;
      // At the far edge choose the last square with positive visible width.
      const n=Math.min(Math.floor((pixel-offset)/size),Math.ceil((limit-offset)/size)-1);
      const start=offset+n*size,end=start+size;
      return (Math.max(0,start)+Math.min(limit,end))/2/limit;
    }
    return {x:axis(p.x,width,offsetXPx),y:axis(p.y,height,offsetYPx)};
  }

  // ---------- selection ----------
  function resolve(doc,sel){
    if(!sel||!Object.hasOwn(KINDS,sel.kind))return null;
    const cur=doc.current,list=sel.kind==="area"?areas(doc):cur.vision[KINDS[sel.kind]];
    const index=sel.id!==undefined?cur[sel.kind+"Ids"].indexOf(sel.id):sel.index;
    if(!Number.isInteger(index)||index<0||index>=list.length)return null;
    return {kind:sel.kind,index,item:list[index],...(sel.id!==undefined?{id:sel.id}:{})};
  }
  const pick=r=>r&&({kind:r.kind,index:r.index,...(r.id!==undefined?{id:r.id}:{})});
  const coreRef=sel=>sel.id!==undefined?{kind:sel.kind,id:sel.id}:{kind:sel.kind,index:sel.index};
  const visible=(ui,kind)=>!ui.hiddenKinds?.includes(kind);
  const showKind=(ui,kind)=>(ui.hiddenKinds||[]).filter(k=>k!==kind);
  const groupRefs=ui=>ui.selection?.kind==="group"?ui.selection.refs:[];
  const sameRef=(a,b)=>a.kind===b.kind&&(a.id!==undefined? a.id===b.id:a.index===b.index);
  function allRefs(doc,inside=()=>true){
    const out=[];
    for(const [kind,key] of Object.entries(KINDS)){
      const list=kind==="area"?areas(doc):doc.current.vision[key];
      list.forEach((item,index)=>{
        const points=item.points||(item.position?[item.position]:[item.a,item.b]);
        if(points.every(inside))out.push({kind,index,...(["door","light"].includes(kind)?{id:doc.current[kind+"Ids"][index]}:{})});
      });
    }
    return out;
  }
  function boxBounds(a,b){return {left:Math.min(a.x,b.x),right:Math.max(a.x,b.x),top:Math.min(a.y,b.y),bottom:Math.max(a.y,b.y)};}
  function boxUpdate(box,ev,env){
    return {...box,to:toPicture(env.rect,ev.clientX,ev.clientY),moved:box.moved||Math.hypot(ev.clientX-box.client.x,ev.clientY-box.client.y)>=DRAG_PX};
  }
  function groupSelection(refs){return refs.length>1?{kind:"group",refs}:refs[0]||null;}
  function normalizeSelection(doc,selection){
    if(selection?.kind!=="group")return pick(resolve(doc,selection));
    return groupSelection(selection.refs.map(r=>pick(resolve(doc,r))).filter(Boolean));
  }
  function groupLabel(refs){
    const counts=Object.keys(KINDS).flatMap(kind=>{
      const n=refs.filter(r=>r.kind===kind).length;
      return n?[n+" "+kind+(n===1?"":"s")]:[];
    });
    return refs.length+" items selected ("+counts.join(", ")+")";
  }
  // Selection records are editor-only history metadata, keyed by the immutable
  // snapshot references. They travel with the history when live doors refresh.
  function groupHistory(S,before,after,selection,afterSelection=selection){
    if(before===after)return S.ui;
    const entries=(S.ui.groupHistory||[]).filter(e=>before.past.includes(e.before)&&before.past.includes(e.after)||e.after===before.current);
    return {...S.ui,groupHistory:[...entries,{before:before.current,after:after.current,selection,afterSelection}].slice(-HISTORY)};
  }
  function groupUndoSelection(S,next,type){
    const entries=S.ui.groupHistory||[],e=entries.find(e=>type==="undo"?e.after===S.doc.current&&e.before===next.current:e.before===S.doc.current&&e.after===next.current);
    if(e)return normalizeSelection(next,type==="redo"?e.afterSelection:e.selection);
    if(S.ui.selection?.kind==="group")return null;
    return historySelection(S.doc,next,S.ui.selection);
  }
  function lastOf(doc,kind){
    const n=(kind==="area"?areas(doc):doc.current.vision[KINDS[kind]]).length-1;
    return kind==="door"||kind==="light"?{kind,index:n,id:doc.current[kind+"Ids"][n]}:{kind,index:n};
  }
  // Several core edits that are one thing to the DM (a door put into a wall) undo in one step.
  function oneStep(before,after){
    if(after===before)return before;
    return Object.freeze({...after,past:Object.freeze([...before.past,before.current].slice(-HISTORY))});
  }

  // ---------- wording ----------
  function plain(e){
    const m=String(e&&e.message||e);
    if(/^vision: (combined|too many|at most)|vision\.(walls|doors|windows|lights) must be an array/.test(m))return "That does not fit in this room. "+m;
    if(/Zero-length|zero-length/.test(m))return "A wall needs two different points.";
    if(/dim radius/.test(m))return "Dim light must reach at least as far as bright light.";
    if(/bright radius/.test(m))return "Bright light must be 0 feet or more.";
    return m;
  }
  function feet(v,label){
    if(typeof v!=="number"||!Number.isFinite(v)||v<0||v>100000)throw new RangeError("Invalid "+label+" radius");
    return v;
  }

  // ---------- the editor's state ----------
  // S = {doc, ui}. doc is a MapEditorCore document; ui is what the screen remembers between events.
  const PREFERENCE_KEY="diabolic-vtt.map-editor.preferences";
  function preferences(value){
    const p=value&&typeof value==="object"?value:{};
    const snapMode=["crossing","half","centre","none"].includes(p.snapMode)?p.snapMode:"crossing";
    const openingSquares=[0.5,1,2,3].includes(p.openingSquares)?p.openingSquares:1;
    let brightFeet=20,dimFeet=40;
    try{feet(p.brightFeet,"bright");feet(p.dimFeet,"dim");if(p.dimFeet>=p.brightFeet){brightFeet=p.brightFeet;dimFeet=p.dimFeet;}}catch{}
    const wallKind=typeof p.wallKind==="string"&&Object.hasOwn(WALL_PRESETS,p.wallKind)?p.wallKind:"wall";
    const areaKind=typeof p.areaKind==="string"&&Object.hasOwn(AREA_PRESETS,p.areaKind)?p.areaKind:"difficult";
    return {snapMode,openingSquares,brightFeet,dimFeet,wallKind,areaKind};
  }
  function start(configuration,url,remembered){
    const doc=Core.create(configuration||empty(url));
    return {doc,ui:{tool:"select",openingKind:"door",...preferences(remembered),chain:null,hover:null,selection:null,grab:null,drag:null,message:"",saved:doc.current}};
  }
  const dirty=S=>S.doc.current!==S.ui.saved;
  const saved=S=>({doc:S.doc,ui:{...S.ui,saved:S.doc.current,hasSaved:true,message:""}});

  function keyEvent(key,mods={}){
    const k=String(key).length===1?String(key).toLowerCase():String(key);
    if(mods.ctrl)return k==="z"?{type:mods.shift?"redo":"undo"}:k==="y"?{type:"redo"}:k==="d"&&!mods.alt&&!mods.shift?{type:"duplicate"}:k==="a"&&!mods.alt&&!mods.shift?{type:"selectAll"}:null;
    const tools={v:"select",w:"wall",r:"room",d:"door",n:"window",l:"light",a:"area",x:"delete",o:"opening"};
    if(Object.hasOwn(tools,k))return mods.alt?null:{type:"tool",tool:tools[k]};
    if(k==="Escape")return {type:"escape"};
    if(k==="Enter")return {type:"finishArea"};
    if(k==="Delete"||k==="Backspace")return {type:"delete"};
    const arrows={ArrowUp:[0,-1],ArrowDown:[0,1],ArrowLeft:[-1,0],ArrowRight:[1,0]};
    if(Object.hasOwn(arrows,k))return {type:"nudge",dx:arrows[k][0],dy:arrows[k][1],alt:!!mods.alt};
    return null;
  }

  // Keep a segment inside the picture when it is moved as a whole.
  function shiftInside(item,dx,dy){
    const points=item.points||[item.a,item.b];
    const lo=k=>-Math.min(...points.map(p=>p[k])),hi=k=>1-Math.max(...points.map(p=>p[k]));
    return {dx:Math.min(Math.max(dx,lo("x")),hi("x")),dy:Math.min(Math.max(dy,lo("y")),hi("y"))};
  }
  function dragTo(S,ev,env){
    const drag=S.ui.drag,p=toPicture(env.rect,ev.clientX,ev.clientY);
    if(!drag.moved&&Math.hypot(ev.clientX-drag.client.x,ev.clientY-drag.client.y)<DRAG_PX)return S;
    // every move starts again from the document at pointer-down, so one drag is one undo step
    const from={doc:drag.doc,ui:S.ui};
    if(drag.group){
      const g=env.grid,size=S.ui.snapMode==="half"?g.squareSizePx/2:g.squareSizePx;
      const snap=(d,axis)=>ev.alt||S.ui.snapMode==="none"?d:Math.round(d*axis/size)*size/axis;
      const dx=snap(p.x-drag.from.x,g.width),dy=snap(p.y-drag.from.y,g.height);
      const doc=Core.moveGroup(drag.doc,groupRefs(S.ui),{dx,dy});
      return {doc,ui:{...S.ui,drag:{...drag,moved:true},message:""}};
    }
    const r=resolve(drag.doc,S.ui.selection),ref=coreRef(S.ui.selection);
    let doc=drag.doc;
    if(ev.clientX===drag.client.x&&ev.clientY===drag.client.y)
      return {doc,ui:{...S.ui,drag:{...drag,moved:true},message:""}};
    if(r.kind==="area"){
      if(Number.isInteger(drag.part)){
        const to=snapPoint(from,p,env,ev.alt,true,{wallBodies:true});
        if(!same(r.item.points[drag.part],to))doc=Core.moveCorner(doc,r.index,drag.part,to);
      }else{
        const a=r.item.points[0],to=snapPoint(from,{x:clamp(a.x+p.x-drag.from.x),y:clamp(a.y+p.y-drag.from.y)},env,ev.alt,true);
        const d=shiftInside(r.item,to.x-a.x,to.y-a.y);
        if(d.dx||d.dy)doc=Core.moveArea(doc,r.index,d);
      }
    }else if(drag.part==="a"||drag.part==="b"){
      const to=snapPoint(from,p,env,ev.alt,true,{wallBodies:true,excludeWall:r.kind==="wall"?r.index:undefined});
      if(!same(r.item[drag.part],to))doc=Core.moveEndpoint(doc,ref,drag.part,to);
    }
    else if(drag.part==="light"){
      const start=r.item.position;
      // Keep the grab offset even when the pointer leaves the picture.
      const target={x:clamp(start.x+(ev.clientX-drag.client.x)/env.rect.width),
        y:clamp(start.y+(ev.clientY-drag.client.y)/env.rect.height)};
      const to=snapLight(from,target,env,ev.alt);
      if(!same(start,to))doc=Core.moveLight(doc,ref,to);
    }
    else {
      const a=r.item.a,to=snapPoint(from,{x:clamp(a.x+p.x-drag.from.x),y:clamp(a.y+p.y-drag.from.y)},env,ev.alt,true);
      const d=shiftInside(r.item,to.x-a.x,to.y-a.y);
      if(d.dx||d.dy)doc=Core.moveSegment(doc,ref,d);
    }
    return {doc,ui:{...S.ui,drag:{...drag,moved:true},message:""}};
  }
  // Cut the same opening through every overlapping wall, as one edit.
  function splitOpening(S,env,kind){
    const r=resolve(S.doc,S.ui.selection);
    if(!r||r.kind==="light"||r.kind==="area"||r.kind==="door"||r.kind===kind)return S;
    if(r.kind!=="wall")return openingRefused(S);
    return cutOpening(S,env,kind,r.item,true);
  }
  const openingRefused=S=>({...S,ui:{...S.ui,message:"An existing door or window is in the way of this opening."}});
  // The buttons choose a configured span and may widen it. The drawing
  // tools supply the exact two snapped endpoints and discard short remnants.
  function cutOpening(S,env,kind,line,widen){
    const {a,b}=line,w=env.grid.width,h=env.grid.height,opening=env.grid.squareSizePx*S.ui.openingSquares;
    const ax=a.x*w,ay=a.y*h,dx=b.x*w-ax,dy=b.y*h-ay,len=Math.hypot(dx,dy);
    const along=p=>((p.x*w-ax)*dx+(p.y*h-ay)*dy)/len;
    const pointAt=t=>t===0?a:t===len?b:{x:clamp((ax+dx*t/len)/w),y:clamp((ay+dy*t/len)/h)};
    const collinear=checkers().check.collinear;
    const span=(s,index)=>{
      if(!collinear(s.a,line)||!collinear(s.b,line))return null;
      const u=along(s.a),v=along(s.b);
      return {s,index,u,v,lo:Math.min(u,v),hi:Math.max(u,v)};
    };
    const vision=S.doc.current.vision,walls=vision.walls.map(span).filter(Boolean);
    // Roundoff only, in picture pixels, for interval comparisons.
    const eps=32*Number.EPSILON*Math.max(w,h),overlaps=(s,lo,hi)=>s.lo<hi-eps&&s.hi>lo+eps;
    let lo=0,hi=len;
    if(widen&&len>opening*1.001){
      lo=Math.min(Math.max(along(S.ui.grab||{x:(a.x+b.x)/2,y:(a.y+b.y)/2})-opening/2,0),len-opening);
      if(S.ui.snapMode!=="none"){
        const q=snapPoint(S,pointAt(lo),env,false,false),s=along(q),p=pointAt(s);
        if(Math.hypot((q.x-p.x)*w,(q.y-p.y)*h)<.01)lo=Math.min(Math.max(s,0),len-opening);
      }
      hi=lo+opening;
    }
    // A sliver on any overlapping wall widens the common span. Repeat
    // because the widened span can encounter a further overlapping wall.
    const min=env.grid.squareSizePx/4;
    if(widen){
      let changed;
      do{
        changed=false;
        for(const s of walls)if(overlaps(s,lo,hi)){
          if(s.lo<lo&&lo-s.lo<min-eps){lo=s.lo;changed=true;}
          if(s.hi>hi&&s.hi-hi<min-eps){hi=s.hi;changed=true;}
        }
      }while(changed);
    }
    if([...vision.doors,...vision.windows].map(span).filter(Boolean).some(s=>overlaps(s,lo,hi)))return openingRefused(S);
    const cuts=walls.filter(s=>overlaps(s,lo,hi)),first=pointAt(lo),last=pointAt(hi);
    // Remove affected walls before adding remnants so intermediate counts
    // cannot exceed the final count. Core edits preserve normal validation.
    let doc=S.doc;
    for(const s of cuts.slice().reverse())doc=Core.remove(doc,{kind:"wall",index:s.index});
    for(const {s,u,v,lo:start,hi:end} of cuts){
      const forward=u<v;
      const parts=[];
      const keep=length=>length>eps&&(widen||length>=min-eps);
      if(keep(lo-start))parts.push(forward?[s.a,first]:[first,s.b]);
      if(keep(end-hi))parts.push(forward?[last,s.b]:[s.a,last]);
      if(!forward)parts.reverse();
      for(const [p,q] of parts){
        doc=Core.addSegment(doc,"wall",p,q);
        const index=doc.current.vision.walls.length-1;
        for(const flag of ["blocksSight","blocksMovement"])if(s[flag]===false)doc=Core.setWallFlag(doc,index,flag,false);
        if(s.blocks){
          doc=Core.setOneWay(doc,index,true);
          if(s.blocks==="right")doc=Core.flipOneWay(doc,index);
        }
      }
    }
    doc=Core.addSegment(doc,kind,first,last);
    return {doc:oneStep(S.doc,doc),ui:{...S.ui,selection:widen?lastOf(doc,kind):null,grab:null}};
  }
  // A whole shape (a room, the walls around the picture) as one undo step, without the walls that are already there.
  // More than the room can hold is refused whole, in the same words as one wall too many.
  function uncoveredWalls(S,walls){
    const v=S.doc.current.vision;
    return Shapes.uncovered([...v.walls,...v.doors,...v.windows],walls,checkers().check.collinear);
  }
  function addWalls(S,walls,already){
    const ui={...S.ui,chain:null,hover:null,selection:null,grab:null},fresh=uncoveredWalls(S,walls);
    if(!fresh.length)return {doc:S.doc,ui:{...ui,message:already}};
    try{return {doc:Core.addSegments(S.doc,"wall",fresh,WALL_PRESETS[S.ui.wallKind]),ui};}
    catch(e){return {doc:S.doc,ui:{...ui,message:plain(e)}};}
  }
  // The Room tool's pointer was let go. Where it was pressed: that was a click, and the box waits for its other corner.
  function roomUp(S,ev,env){
    const from=S.ui.chain,r=env.rect,p=snapPoint(S,toPicture(r,ev.clientX,ev.clientY),env,ev.alt,true);
    if(same(p,from)||Math.hypot(ev.clientX-r.left-from.x*r.width,ev.clientY-r.top-from.y*r.height)<DRAG_PX)return S;
    if(p.x===from.x||p.y===from.y)return {doc:S.doc,ui:{...S.ui,chain:null,hover:null,message:"A room needs some width and some height."}};
    return addWalls(S,Shapes.rectangle(from,p),"Those walls are already there.");
  }
  function nudge(S,ev,env){
    const r=resolve(S.doc,S.ui.selection),refs=groupRefs(S.ui);
    if(!r&&!refs.length)return S;
    const size=env.grid.squareSizePx,px=ev.alt||S.ui.snapMode==="none"?1:S.ui.snapMode==="half"?size/2:size;
    const dx=ev.dx*px/env.grid.width,dy=ev.dy*px/env.grid.height,ref=coreRef(S.ui.selection);
    if(refs.length){
      const next=Core.moveGroup(S.doc,refs,{dx:Math.max(-1,Math.min(1,dx)),dy:Math.max(-1,Math.min(1,dy))});
      return next===S.doc?S:{doc:next,ui:groupHistory(S,S.doc,next,S.ui.selection)};
    }
    if(r.kind==="light"){
      const to={x:clamp(r.item.position.x+dx),y:clamp(r.item.position.y+dy)};
      return same(to,r.item.position)?S:{doc:Core.moveLight(S.doc,ref,to),ui:S.ui};
    }
    const d=shiftInside(r.item,dx,dy);
    return d.dx||d.dy?{doc:r.kind==="area"?Core.moveArea(S.doc,r.index,d):Core.moveSegment(S.doc,ref,d),ui:S.ui}:S;
  }

  function historySelection(before,after,selection){
    const old=resolve(before,selection);
    if(!old)return null;
    const next=resolve(after,selection);
    if(old.id!==undefined&&next)return pick(next); // a stable ID survives moves and index shifts
    if(old.kind==="area"){
      if(!next||areas(before).length!==areas(after).length)return null;
      return pick(next);
    }
    if(old.id===undefined){
      if(!next)return null;
      const at=(a,b)=>old.kind==="light"?same(a.position,b.position):same(a.a,b.a)&&same(a.b,b.b);
      // An index is not an identity. Refuse coincident items as ambiguous.
      const a=before.current.vision[KINDS[old.kind]],b=after.current.vision[KINDS[old.kind]];
      return at(old.item,next.item)&&a.filter(x=>at(x,old.item)).length===1&&b.filter(x=>at(x,old.item)).length===1?pick(next):null;
    }
    if(old.kind!=="light")return null;
    // lightRadii removes the old light and appends a new ID as one step.
    // Only that one-for-one replacement at the same position can follow
    // selection across a missing ID; a placement/deletion cannot.
    const a=before.current,b=after.current,removed=a.lightIds.filter(id=>!b.lightIds.includes(id)),
      added=b.lightIds.filter(id=>!a.lightIds.includes(id));
    if(a.lightIds.length!==b.lightIds.length||removed.length!==1||removed[0]!==old.id||added.length!==1)return null;
    if(JSON.stringify(a.lightIds.filter(id=>id!==old.id))!==JSON.stringify(b.lightIds.filter(id=>id!==added[0])))return null;
    const index=b.lightIds.indexOf(added[0]),item=b.vision.lights[index];
    if(!same(old.item.position,item.position)||old.item.brightFeet===item.brightFeet&&old.item.dimFeet===item.dimFeet)return null;
    if(a.vision.lights.filter(l=>same(l.position,old.item.position)).length!==1||b.vision.lights.filter(l=>same(l.position,item.position)).length!==1)return null;
    // No other geometry or light may change in a radius replacement.
    const unchanged=cur=>({...cur,lightIds:cur.lightIds.filter(id=>id!==(cur===a?old.id:added[0])),
      vision:{...cur.vision,lights:cur.vision.lights.filter((_,i)=>cur.lightIds[i]!==(cur===a?old.id:added[0]))}});
    if(JSON.stringify(unchanged(a))!==JSON.stringify(unchanged(b)))return null;
    return {kind:"light",index,id:added[0]};
  }
  function hitItem(doc,raw,env,selection,show=()=>true){
    const selected=resolve(doc,selection);
    if(selected?.kind==="area"){
      const {width,height}=env.grid,tolerance=HIT_PX/scale(env);
      let nearest=null;
      selected.item.points.forEach((p,part)=>{
        const distancePx=Math.hypot((p.x-raw.x)*width,(p.y-raw.y)*height);
        if(distancePx<=tolerance&&(!nearest||distancePx<nearest.distancePx))nearest={kind:"area",index:selected.index,part,point:p,distancePx};
      });
      if(nearest)return nearest;
    }
    const hit=Core.hitTest(doc,raw,HIT_PX/scale(env),env.grid,show);
    if(hit&&hit.kind!=="area")return hit;
    // Keep the ordinary hit test first; only light centres get a wider target.
    const best=lightsAt(doc,raw,env,show)[0];
    return best?{kind:"light",index:best.index,id:best.id,part:"light",point:{...doc.current.vision.lights[best.index].position},distancePx:best.distancePx}:hit;
  }
  // Every visible light whose centre is within LIGHT_PICK_PX of the press, nearest first (the lower number on a tie).
  function lightsAt(doc,raw,env,show){
    if(!show("light"))return [];
    const {width,height}=env.grid,tolerance=LIGHT_PICK_PX/scale(env);
    return doc.current.vision.lights.map((l,index)=>({index,id:doc.current.lightIds[index],distancePx:Math.hypot((raw.x-l.position.x)*width,(raw.y-l.position.y)*height)}))
      .filter(c=>c.distancePx<=tolerance).sort((a,b)=>a.distancePx-b.distancePx||a.index-b.index);
  }
  // A light as the chooser lists it: its number, its kind and the grid square it stands in (squares cut by the
  // picture's edge count, as for snapping lights).
  function lightLabel(doc,index,env){
    const l=doc.current.vision.lights[index],{width,height,squareSizePx:size,offsetXPx=0,offsetYPx=0}=env.grid;
    const kind=lightKind(l.brightFeet,l.dimFeet),words=kind==="custom"?"custom "+l.brightFeet+"/"+l.dimFeet+" ft":kind;
    let where;
    if(Number.isFinite(size)&&size>0){
      const square=(v,limit,offset)=>{
        const first=offset>0?2:1,last=Math.ceil((limit-offset)/size)+first-1;
        return Math.min(last,Math.max(1,Math.floor((v*limit-offset)/size)+first));
      };
      where="column "+square(l.position.x,width,offsetXPx)+", row "+square(l.position.y,height,offsetYPx);
    }else where=Math.round(l.position.x*100)+"% across, "+Math.round(l.position.y*100)+"% down";
    return NAMES.light+" "+(index+1)+": "+words+", "+where;
  }
  // A geometric endpoint diagnostic, not a claim that a room must be enclosed.
  // T joins and connections to either kind of opening count even mid-span.
  function looseWallEnds(doc){
    const v=doc.current.vision,lines=["wall","door","window"].flatMap(kind=>v[KINDS[kind]].map((item,index)=>({kind,index,item})));
    const on=(p,s)=>{
      const dx=s.b.x-s.a.x,dy=s.b.y-s.a.y,len=Math.hypot(dx,dy);
      const x=p.x-s.a.x,y=p.y-s.a.y,t=(x*dx+y*dy)/(len*len);
      return Math.abs(dx*y-dy*x)<=1e-9*len&&t>=-1e-9&&t<=1+1e-9;
    };
    return lines.filter(r=>r.kind==="wall").flatMap(r=>["a","b"].filter(end=>!lines.some(other=>other!==r&&on(r.item[end],other.item))).map(end=>({kind:"wall",index:r.index,end,point:r.item[end]})));
  }
  const canCloseChain=ui=>ui.tool==="wall"&&ui.chain&&ui.wallStart&&ui.wallCorners>=3&&!same(ui.chain,ui.wallStart);
  function closeChain(S,env){
    const ui=S.ui;
    if(!canCloseChain(ui))return S;
    const a=ui.chain,b=ui.wallStart;
    if(Math.hypot((a.x-b.x)*env.rect.width,(a.y-b.y)*env.rect.height)<SNAP_PX)throw new RangeError("The closing wall would be shorter than the snap distance.");
    const fresh=uncoveredWalls(S,[{a,b}]);
    if(!fresh.length)return {doc:S.doc,ui:{...ui,chain:null,hover:null,wallStart:null,wallCorners:0,message:"The closing wall is already there."}};
    const next=Core.addSegments(S.doc,"wall",fresh,WALL_PRESETS[ui.wallKind]);
    return {doc:next,ui:{...ui,chain:null,hover:null,wallStart:null,wallCorners:0}};
  }
  function finishArea(S){
    if(S.ui.tool!=="area"||!S.ui.chain)return S;
    const doc=Core.addArea(S.doc,S.ui.chain,AREA_PRESETS[S.ui.areaKind]);
    return {doc,ui:{...S.ui,tool:"select",chain:null,hover:null,selection:lastOf(doc,"area"),grab:null}};
  }
  function bulkKind(refs){return refs.length&&refs.every(r=>r.kind===refs[0].kind)?refs[0].kind:null;}
  function bulkProperties(S){
    const refs=groupRefs(S.ui),kind=bulkKind(refs);
    if(!kind)return null;
    const items=refs.map(r=>resolve(S.doc,r).item);
    const shared=f=>{const values=items.map(f);return values.every(v=>v===values[0])?values[0]:null;};
    if(kind==="wall")return {kind,blocksSight:shared(w=>w.blocksSight!==false),blocksMovement:shared(w=>w.blocksMovement!==false),preset:shared(w=>w.blocksSight===false?"fence":w.blocksMovement===false?"curtain":"wall")};
    if(kind==="area")return {kind,...Object.fromEntries(Object.keys(AREA_WORDS).map(k=>[k,shared(a=>a[k])]))};
    if(kind==="door")return {kind,locked:shared(d=>d.locked===true),secret:shared(d=>isSecret(d)),exitSealed:shared(d=>d.exitSealed===true)};
    if(kind==="light")return {kind,preset:shared(l=>lightKind(l.brightFeet,l.dimFeet))};
    return null;
  }
  function reduce(S,ev,env){
    const ui=S.ui,doc=S.doc;
    if(ui.box&&!["move","up","escape"].includes(ev.type))return reduce({doc,ui:{...ui,box:null}},ev,env);
    // The overlapping-lights chooser stays open until a light is chosen; Escape only closes it, anything else closes it first.
    if(ui.lightChoice&&!["chooseLight","move","up","dblclick"].includes(ev.type)){
      if(ev.type==="escape")return {doc,ui:{...ui,lightChoice:null}};
      return reduce({doc,ui:{...ui,lightChoice:null}},ev,env);
    }
    switch(ev.type){
      case "chooseLight": { // a light from the chooser: selected as a click on it alone would
        const choice=ui.lightChoice,c=choice&&choice.lights.find(c=>c.id===ev.id),r=c&&resolve(doc,{kind:"light",id:c.id});
        if(!c)return S;
        if(!r)return {doc,ui:{...ui,lightChoice:null}}; // gone since the chooser opened
        const ref=pick(r);
        if(choice.shift){
          const refs=groupRefs(ui),selected=refs.length?refs:ui.selection?[ui.selection]:[],included=selected.some(x=>sameRef(x,ref));
          return {doc,ui:{...ui,lightChoice:null,selection:groupSelection(included?selected.filter(x=>!sameRef(x,ref)):[...selected,ref]),grab:null,drag:null}};
        }
        return {doc,ui:{...ui,lightChoice:null,selection:ref,grab:{...r.item.position},drag:null}};
      }
      case "visibility": {
        if(!Object.hasOwn(KINDS,ev.kind)||typeof ev.show!=="boolean"||ui.drag)return S;
        const hiddenKinds=ev.show?showKind(ui,ev.kind):[...new Set([...(ui.hiddenKinds||[]),ev.kind])];
        const refs=groupRefs(ui).length?groupRefs(ui):ui.selection?[ui.selection]:[];
        return {doc,ui:{...ui,hiddenKinds,tool:"select",chain:null,hover:null,grab:null,drag:null,selection:groupSelection(refs.filter(r=>!hiddenKinds.includes(r.kind)))}};
      }
      case "showAll": return {doc,ui:{...ui,hiddenKinds:[]}};
      case "selectAll":
        return {doc,ui:{...ui,tool:"select",chain:null,hover:null,grab:null,drag:null,selection:groupSelection(allRefs(doc).filter(r=>visible(ui,r.kind)))}};
      case "tool":
        if(!["select","wall","room","door","window","light","area","delete","opening"].includes(ev.tool))return S;
        if(ev.tool==="opening")return {doc,ui:{...ui,tool:"opening",hiddenKinds:showKind(ui,"wall"),chain:null,hover:null,selection:null,grab:null,drag:null,box:null}};
        return {doc,ui:{...ui,hiddenKinds:showKind(ui,ev.tool==="room"?"wall":ev.tool),tool:ev.tool,chain:null,hover:null,drag:null,...(ui.selection?.kind==="group"&&ev.tool!=="select"?{selection:null,grab:null}:{})}};
      case "snap":
        if(!["crossing","half","centre","none"].includes(ev.mode))return S;
        return {doc,ui:{...ui,snapMode:ev.mode}};
      case "wallKind":
        return typeof ev.value==="string"&&Object.hasOwn(WALL_PRESETS,ev.value)?{doc,ui:{...ui,wallKind:ev.value}}:S;
      case "areaKind":
        return typeof ev.value==="string"&&Object.hasOwn(AREA_PRESETS,ev.value)?{doc,ui:{...ui,areaKind:ev.value}}:S;
      case "openingKind":
        return ["door","window"].includes(ev.value)?{doc,ui:{...ui,openingKind:ev.value}}:S;
      case "openingWidth":
        if(![0.5,1,2,3].includes(ev.squares))return S;
        return {doc,ui:{...ui,openingSquares:ev.squares}};
      case "radii": // the two fields for the next light
        feet(ev.brightFeet,"bright");feet(ev.dimFeet,"dim");
        if(ev.dimFeet<ev.brightFeet)throw new RangeError("Invalid dim radius");
        return {doc,ui:{...ui,brightFeet:ev.brightFeet,dimFeet:ev.dimFeet}};
      case "ambient":
        return ev.value===doc.current.vision.ambient?S:{doc:Core.setAmbient(doc,ev.value),ui};
      case "undo":
      case "redo": {
        const next=ev.type==="undo"?Core.undo(doc):Core.redo(doc);
        return {doc:next,ui:{...ui,chain:null,drag:null,selection:groupUndoSelection(S,next,ev.type),grab:null}};
      }
      case "escape":
        if(ui.tool==="opening")return {doc,ui:{...ui,tool:"select",selection:null,grab:null,drag:null,chain:null,hover:null}};
        if(ui.box)return {doc,ui:{...ui,box:null,selection:null,grab:null,drag:null}};
        if(ui.chain)return {doc,ui:{...ui,chain:null,hover:null}};
        return {doc,ui:{...ui,selection:null,grab:null,drag:null}};
      case "finishArea": return finishArea(S);
      case "dblclick": if(ui.tool==="area")return finishArea(S);return ui.chain?{doc,ui:{...ui,chain:null,hover:null}}:S;
      case "bulkFlag":
      case "bulkPreset": {
        const refs=groupRefs(ui),kind=bulkKind(refs);
        if(!kind||kind!==ev.kind)return S;
        let patch;
        if(ev.type==="bulkFlag"){
          const fields={wall:["blocksSight","blocksMovement"],area:Object.keys(AREA_WORDS),door:["locked","secret","exitSealed","darknessOnly"]};
          if(!fields[kind]?.includes(ev.flag)||typeof ev.value!=="boolean")return S;
          patch={[ev.flag]:ev.value};
        }else if(kind==="wall"&&Object.hasOwn(WALL_PRESETS,ev.value)){
          const p=WALL_PRESETS[ev.value];patch={blocksSight:p.blocksSight!==false,blocksMovement:p.blocksMovement!==false};
        }else if(kind==="light"&&Object.hasOwn(LIGHT_KINDS,ev.value))patch=LIGHT_KINDS[ev.value];
        else return S;
        const next=Core.setGroupProperties(doc,refs,kind,patch);
        return next===doc?S:{doc:next,ui:groupHistory(S,doc,next,ui.selection)};
      }
      case "duplicate": {
        const refs=groupRefs(ui);
        if(refs.length){
          const skipped=refs.filter(r=>r.kind==="door").length;
          const message=skipped?skipped+" "+(skipped===1?"door skipped.":"doors skipped."):"";
          if(skipped===refs.length)return {doc,ui:{...ui,message}};
          const g=env.grid,next=Core.duplicateGroup(doc,refs,{dx:Math.min(1,g.squareSizePx/g.width),dy:Math.min(1,g.squareSizePx/g.height)});
          const old=allRefs(doc),copies=allRefs(next).filter(r=>!old.some(p=>sameRef(p,r)));
          const selection=groupSelection(copies);
          return {doc:next,ui:{...groupHistory(S,doc,next,ui.selection,selection),tool:"select",chain:null,hover:null,grab:null,drag:null,selection,message}};
        }
        const r=resolve(doc,ui.selection);
        if(!r)return S;
        if(r.kind==="door")return {...S,ui:{...ui,message:"Doors cannot be duplicated."}};
        const g=env.grid,next=Core.duplicate(doc,coreRef(ui.selection),{dx:Math.min(1,g.squareSizePx/g.width),dy:Math.min(1,g.squareSizePx/g.height)});
        return {doc:next,ui:{...ui,tool:"select",chain:null,hover:null,drag:null,grab:null,selection:lastOf(next,r.kind)}};
      }
      case "delete":
        if(groupRefs(ui).length){const next=Core.removeGroup(doc,groupRefs(ui));return {doc:next,ui:{...groupHistory(S,doc,next,ui.selection),selection:null,grab:null,drag:null}};}
        if(!resolve(doc,ui.selection))return S;
        return {doc:Core.remove(doc,coreRef(ui.selection)),ui:{...ui,selection:null,grab:null,drag:null}};
      case "convert": {
        const r=resolve(doc,ui.selection);
        if(!r||r.kind==="light"||r.kind==="area"||r.kind===ev.kind||ev.kind==="area")return S;
        const next=Core.convertSegment(doc,coreRef(ui.selection),ev.kind);
        return {doc:next,ui:{...ui,selection:lastOf(next,ev.kind),grab:null}};
      }
      case "joinEndpoints": {
        const refs=groupRefs(ui).length?groupRefs(ui):ui.selection?[ui.selection]:[];
        const next=Core.joinEndpoints(doc,refs,env.grid,SNAP_PX/scale(env));
        return {doc:next,ui:{...groupHistory(S,doc,next,ui.selection),grab:null,drag:null,chain:null,hover:null}};
      }
      case "splitCrossings": {
        const refs=groupRefs(ui).length?groupRefs(ui):ui.selection?[ui.selection]:[];
        if(!refs.some(r=>r.kind==="wall"||r.kind==="window"))return S;
        const result=Core.splitAtCrossings(doc,refs,env.grid,SNAP_PX/scale(env));
        if(result.doc===doc)return {doc,ui:{...ui,message:"No crossings far enough apart to split."}};
        const selection=groupSelection(result.refs);
        return {doc:result.doc,ui:{...groupHistory(S,doc,result.doc,ui.selection,selection),selection,grab:null,drag:null,chain:null,hover:null}};
      }
      case "split": return splitOpening(S,env,"door");
      case "splitWindow": return splitOpening(S,env,"window");
      case "closeChain": return closeChain(S,env);
      case "endpointDiagnostics": return {doc,ui:{...ui,endpointDiagnostics:ev.show===true}};
      case "outline": return addWalls(S,Shapes.outline(0),"The walls around the whole picture are already there.");
      case "door": { // open or close the selected door
        const r=resolve(doc,ui.selection);
        if(!r||r.kind!=="door")return S;
        return {doc:Core.setDoorState(doc,r.id,r.item.state==="open"?"closed":"open"),ui};
      }
      case "doorFlag": { // the selected door's Locked or Secret box
        const r=resolve(doc,ui.selection);
        if(!r||r.kind!=="door"||!["locked","secret","exitSealed","darknessOnly"].includes(ev.flag)||(r.item[ev.flag]===true)===(ev.value===true))return S;
        return {doc:Core.setDoorFlag(doc,r.id,ev.flag,ev.value===true),ui};
      }
      // the selected wall's height (Phase 16D): "" for a full-height wall, else whole feet from 1 to 500
      case "wallHeight": {
        const r=resolve(doc,ui.selection);
        if(!r||r.kind!=="wall")return S;
        const h=ev.height===""||ev.height===null||ev.height===undefined?null:Number(ev.height);
        const next=Core.setWallHeight(doc,r.index,h);
        return next===doc?S:{doc:next,ui};
      }
      // the selected area's height (Phase 16A): height "" for none; toward "" for flat ground, else a ramp rising that way
      // from lowFt ("" is 0) up to height
      case "areaHeight": {
        const r=resolve(doc,ui.selection);
        if(!r||r.kind!=="area")return S;
        const number=v=>v===""||v===null||v===undefined?null:Number(v);
        const h=number(ev.height),toward=typeof ev.toward==="string"&&Object.hasOwn(TOWARD_WORDS,ev.toward)?ev.toward:"";
        const height=toward?{slope:{toward,fromFt:number(ev.lowFt)??0,toFt:h??0}}:h===null?null:{elevation:h};
        const next=Core.setAreaHeight(doc,r.index,height);
        return next===doc?S:{doc:next,ui};
      }
      // Phase 16F: the selected area's underside ("" for solid ground) and the selected wall's level ("" for the ground below)
      case "areaLevel": {
        const r=resolve(doc,ui.selection);
        if(!r||r.kind!=="area")return S;
        const next=Core.setAreaLevel(doc,r.index,ev.underFt===""||ev.underFt==null?null:Number(ev.underFt));
        return next===doc?S:{doc:next,ui};
      }
      case "wallLevel": {
        const r=resolve(doc,ui.selection);
        if(!r||r.kind!=="wall")return S;
        const next=Core.setWallLevel(doc,r.index,ev.levelId||null);
        return next===doc?S:{doc:next,ui};
      }
      case "areaFlag":
      case "areaLabel": {
        const r=resolve(doc,ui.selection);
        if(!r||r.kind!=="area")return S;
        if(ev.type==="areaFlag"&&!Object.hasOwn(AREA_WORDS,ev.flag))return S;
        const next=Core.changeArea(doc,r.index,ev.type==="areaLabel"?{label:ev.value}:{[ev.flag]:ev.value});
        return next===doc?S:{doc:next,ui};
      }
      case "wallFlag": {
        const r=resolve(doc,ui.selection);
        if(!r||r.kind!=="wall")return S;
        const next=Core.setWallFlag(doc,r.index,ev.flag,ev.value);
        return next===doc?S:{doc:next,ui};
      }
      case "oneWay": { // the selected wall's One-way box
        const r=resolve(doc,ui.selection);
        if(!r||r.kind!=="wall"||r.item.blocksSight===false||!!r.item.blocks===(ev.value===true))return S;
        return {doc:Core.setOneWay(doc,r.index,ev.value===true),ui};
      }
      case "flip": { // the side the selected one-way wall blocks from
        const r=resolve(doc,ui.selection);
        if(!r||r.kind!=="wall"||r.item.blocksSight===false||!r.item.blocks)return S;
        return {doc:Core.flipOneWay(doc,r.index),ui};
      }
      case "lightRadii": { // the core has no radius edit: the light is put back with its new reach, as one undo step
        const r=resolve(doc,ui.selection);
        if(!r||r.kind!=="light")return S;
        feet(ev.brightFeet,"bright");feet(ev.dimFeet,"dim");
        if(ev.brightFeet===r.item.brightFeet&&ev.dimFeet===r.item.dimFeet)return S;
        const next=Core.addLight(Core.remove(doc,coreRef(ui.selection)),r.item.position,ev.brightFeet,ev.dimFeet);
        return {doc:oneStep(doc,next),ui:{...ui,selection:lastOf(next,"light")}};
      }
      case "nudge": return nudge(S,ev,env);
      case "find": {
        const match=/^(wall|door|window|light|area)\s+([1-9][0-9]*)$/i.exec(typeof ev.value==="string"?ev.value.trim():"");
        if(!match)throw new Error("Enter an item name and number, for example Wall 3.");
        const kind=match[1].toLowerCase(),index=Number(match[2])-1;
        if(!Number.isSafeInteger(index)||!resolve(doc,{kind,index}))throw new RangeError(NAMES[kind]+" "+match[2]+" does not exist in this drawing.");
        return reduce(S,{type:"pick",kind,index},env);
      }
      case "pick": { // a line of the room check was clicked: its wall, door, window or light becomes the selection
        const r=resolve(doc,{kind:ev.kind,index:ev.index});
        if(!r)return S;
        const id=r.kind==="door"||r.kind==="light"?doc.current[r.kind+"Ids"][r.index]:undefined;
        return {doc,ui:{...ui,hiddenKinds:showKind(ui,r.kind),tool:"select",chain:null,hover:null,drag:null,grab:null,selection:{kind:r.kind,index:r.index,...(id!==undefined?{id}:{})}}};
      }
      case "down": {
        const raw=toPicture(env.rect,ev.clientX,ev.clientY);
        if(ui.tool==="opening"){
          // Use the normal wall hit and projected click, then the same cut as the selected-wall buttons.
          const hit=Core.hitTest(doc,raw,HIT_PX/scale(env),env.grid,kind=>kind==="wall"&&visible(ui,kind));
          if(!hit)return {doc,ui:{...ui,message:"Click an existing wall to cut an opening."}};
          const next=splitOpening({doc,ui:{...ui,selection:pick(hit),grab:hit.point}},env,ui.openingKind);
          // Keep the tool active, without selecting or dragging the new opening.
          return {doc:next.doc,ui:{...next.ui,hiddenKinds:showKind(next.ui,ui.openingKind),selection:null,grab:null,drag:null}};
        }
        if(ui.tool==="area"){
          const p=snapPoint(S,raw,env,ev.alt,true,{wallBodies:true}),points=ui.chain||[];
          if(points.length>1&&Math.hypot((p.x-points[0].x)*env.rect.width,(p.y-points[0].y)*env.rect.height)<=HIT_PX)return finishArea(S);
          if(points.length&&same(p,points.at(-1)))return S;
          if(points.length>=32)throw new RangeError("A terrain area needs 3 to 32 points.");
          return {doc,ui:{...ui,chain:[...points,p],hover:p,selection:null,grab:null}};
        }
        if(ui.tool==="wall"||ui.tool==="door"||ui.tool==="window"){
          const p=snapPoint(S,raw,env,ev.alt,true,{wallBodies:true});
          if(!ui.chain)return {doc,ui:{...ui,chain:p,hover:p,selection:null,grab:null,...(ui.tool==="wall"?{wallStart:p,wallCorners:1}:{})}};
          if(same(p,ui.chain))return S; // the second press of a double-click
          if(ui.tool!=="wall"){
            const next=cutOpening(S,env,ui.tool,{a:ui.chain,b:p},false);
            return {doc:next.doc,ui:{...next.ui,chain:null,hover:p}};
          }
          const next=Core.addSegment(doc,"wall",ui.chain,p,WALL_PRESETS[ui.wallKind]);
          return {doc:next,ui:{...ui,chain:p,hover:p,wallCorners:(ui.wallCorners||1)+1}}; // only walls go on from their last corner
        }
        if(ui.tool==="room"){ // the first corner; a later press only moves the preview, the walls are added on letting go
          const p=snapPoint(S,raw,env,ev.alt,true);
          return ui.chain?{doc,ui:{...ui,hover:p}}:{doc,ui:{...ui,chain:p,hover:p,selection:null,grab:null}};
        }
        if(ui.tool==="light"){
          const p=snapLight(S,raw,env,ev.alt),on=resolve(doc,ui.selection);
          if(on&&on.kind==="light"&&same(on.item.position,p))return S; // a double-click is one light, not two
          const next=Core.addLight(doc,p,ui.brightFeet,ui.dimFeet);
          return {doc:next,ui:{...ui,selection:lastOf(next,"light"),grab:null}};
        }
        const show=kind=>visible(ui,kind);
        const hit=ui.tool==="delete"?Core.hitTest(doc,raw,HIT_PX/scale(env),env.grid,show):hitItem(doc,raw,env,ui.selection,show);
        if(ui.tool==="delete")return hit?{doc:Core.remove(doc,coreRef(hit)),ui:{...ui,selection:null,grab:null}}:S;
        if(!hit){
          if(ui.tool==="select")return {doc,ui:{...ui,selection:null,grab:null,drag:null,box:{from:raw,to:raw,client:{x:ev.clientX,y:ev.clientY},moved:false,add:!!ev.shift,prior:groupRefs(ui).length?groupRefs(ui):ui.selection?[ui.selection]:[]}}};
          return {doc,ui:{...ui,selection:null,grab:null,drag:null}};
        }
        // Two or more lights within reach of the press: the DM chooses. A press on the selected light, or on the selected
        // group, still drags it; let go without moving and the chooser opens.
        const near=ui.tool==="select"&&hit.kind==="light"?lightsAt(doc,raw,env,show):[];
        if(near.length>1){
          const choice={client:{x:ev.clientX,y:ev.clientY},shift:!!ev.shift,lights:near.map(c=>({id:c.id,index:c.index,label:lightLabel(doc,c.index,env)}))};
          const refs=groupRefs(ui),client={x:ev.clientX,y:ev.clientY},isNear=r=>r.kind==="light"&&near.some(c=>c.id===r.id);
          if(!ev.shift&&refs.some(isNear))return {doc,ui:{...ui,drag:{group:true,clicked:pick(hit),from:raw,client,doc,moved:false,choice},grab:null}};
          const on=!ev.shift&&!refs.length&&ui.selection&&isNear(ui.selection)&&resolve(doc,ui.selection);
          if(on)return {doc,ui:{...ui,selection:pick(on),grab:{...on.item.position},drag:{part:"light",from:raw,client,doc,moved:false,choice}}};
          return {doc,ui:{...ui,lightChoice:choice,grab:null,drag:null}};
        }
        if(ui.tool==="select"){
          const refs=groupRefs(ui),selected=refs.length?refs:ui.selection?[ui.selection]:[],ref=pick(hit),included=selected.some(r=>sameRef(r,ref));
          if(ev.shift){const next=included?selected.filter(r=>!sameRef(r,ref)):[...selected,ref];return {doc,ui:{...ui,selection:groupSelection(next),grab:null,drag:null}};}
          if(refs.length&&included)return {doc,ui:{...ui,drag:{group:true,clicked:ref,from:raw,client:{x:ev.clientX,y:ev.clientY},doc,moved:false},grab:null}};
        }
        return {doc,ui:{...ui,selection:pick(hit),grab:hit.point,
          drag:{part:hit.part,from:raw,client:{x:ev.clientX,y:ev.clientY},doc,moved:false}}};
      }
      case "move":
        if(ui.box)return {doc,ui:{...ui,box:boxUpdate(ui.box,ev,env)}};
        if(ui.drag)return dragTo(S,ev,env);
        if(!ui.chain)return S;
        return {doc,ui:{...ui,hover:snapPoint(S,toPicture(env.rect,ev.clientX,ev.clientY),env,ev.alt,true,{wallBodies:["wall","door","window","area"].includes(ui.tool)})}};
      case "up":
        if(ui.box){
          const box=boxUpdate(ui.box,ev,env),bounds=boxBounds(box.from,box.to);
          const refs=box.moved?allRefs(doc,p=>p.x>=bounds.left&&p.x<=bounds.right&&p.y>=bounds.top&&p.y<=bounds.bottom).filter(r=>visible(ui,r.kind)):[];
          const selected=box.moved&&box.add?[...box.prior,...refs.filter(r=>!box.prior.some(p=>sameRef(p,r)))]:refs;
          const {box:discard,...rest}=ui;
          return {doc,ui:{...rest,selection:groupSelection(selected),grab:null,drag:null}};
        }
        if(ui.drag?.group){
          const drag=ui.drag;
          if(!drag.moved&&drag.choice)return {doc,ui:{...ui,drag:null,grab:null,lightChoice:drag.choice}};
          return {doc,ui:{...groupHistory(S,drag.doc,doc,ui.selection),selection:drag.moved?ui.selection:drag.clicked,drag:null,grab:null}};
        }
        if(ui.drag)return {doc,ui:{...ui,drag:null,...(!ui.drag.moved&&ui.drag.choice?{lightChoice:ui.drag.choice}:{})}};
        return ui.tool==="room"&&ui.chain?roomUp(S,ev,env):S;
      default: return S;
    }
  }
  // One event in, the next state out. A refused edit (the engine's limits, a zero-length wall) leaves the document as it
  // was and puts the reason in ui.message.
  function step(S,ev,env){
    let next;
    try{
      next=reduce(ev.type==="move"||ev.type==="up"||!S.ui.message?S:{doc:S.doc,ui:{...S.ui,message:""}},ev,env);
    }catch(e){return {doc:S.doc,ui:{...S.ui,message:plain(e)}};}
    if(next===S)return S;
    const normalized=normalizeSelection(next.doc,next.ui.selection);
    const refs=normalized?.kind==="group"?normalized.refs:normalized?[normalized]:[];
    const selection=groupSelection(refs.filter(r=>visible(next.ui,r.kind)));
    return {doc:next.doc,ui:{...next.ui,selection,...(selection?{}:{grab:null,drag:null})}};
  }

  // ---------- what the panel shows ----------
  function status(S){
    const v=S.doc.current.vision,count=(n,one)=>n+" "+one+(n===1?"":"s");
    let fits=null,wallsFit=null,warning=S.ui.message||"";
    try{const b=Core.budget(S.doc);if(b){fits=Math.max(0,b.maxLights-b.lights);wallsFit=Math.max(0,b.maxPieces-b.pieces);}}
    catch(e){warning=plain(e);}
    const unsaved=dirty(S);
    return {walls:v.walls.length,doors:v.doors.length,windows:v.windows.length,lights:v.lights.length,areas:areas(S.doc).length,fits,wallsFit,warning,dirty:unsaved,
      text:[count(v.walls.length,"wall"),count(v.doors.length,"door"),count(v.windows.length,"window"),count(v.lights.length,"light"),count(areas(S.doc).length,"area")].join(", ")+
        " · walls, doors or windows that still fit: "+(wallsFit===null?"not known":wallsFit)+" · lights that still fit: "+(fits===null?"not known":fits)+" · "+(unsaved?"unsaved changes":S.ui.hasSaved?"saved":"no unsaved changes")};
  }
  function hint(S){
    const ui=S.ui;
    if(ui.lightChoice)return "Several lights are here. Choose one from the list, or press Escape.";
    if(ui.tool==="opening")return "Click an existing wall to cut a "+ui.openingKind+". Escape or another tool stops cutting.";
    if(ui.tool==="wall")return ui.chain?"Click the next corner. Double-click or press Escape to stop.":"Click where the wall starts.";
    if(ui.tool==="room")return ui.chain?"Let go, or click, at the opposite corner. Press Escape to cancel.":"Press at one corner of the room and drag to the opposite corner.";
    if(ui.tool==="door"||ui.tool==="window")return ui.chain?"Click where the "+ui.tool+" ends.":"Click where the "+ui.tool+" starts.";
    if(ui.tool==="area")return "Click each corner. Double-click, Enter or click the first corner to close. Escape cancels.";
    if(ui.tool==="light")return "Click the map to put a light there.";
    if(ui.tool==="delete")return "Click a wall, door, window, light or area to remove it.";
    if(ui.selection?.kind==="group")return "Shift+click to add or remove items. Drag or use arrow keys to move the group; Delete removes it. Duplicate (Ctrl+D) skips doors.";
    if(ui.selection?.kind==="door")return "Drag it to move it, or drag one end. Arrow keys move it one step. Doors cannot be duplicated.";
    if(ui.selection?.kind==="area")return "Drag the area or one corner. Arrow keys move the area one step. Duplicate (Ctrl+D) copies it.";
    return ui.selection?"Drag it to move it, or drag one end. Arrow keys move it one step. Duplicate (Ctrl+D) copies it.":"Click a wall, door, window, light or area to select it.";
  }
  // A secret door is one that is closed: once opened it is a door like any other.
  const isSecret=d=>d.secret===true&&d.state==="closed";
  const doorWords=d=>[d.state,...(d.locked===true?["locked"]:[]),...(isSecret(d)?["secret"]:[]),...(d.exitSealed?["sealed exit"]:[]),...(d.darknessOnly?["shows only in darkness"]:[])].join(", ");
  const LIGHT_KINDS=Object.freeze({
    candle:Object.freeze({brightFeet:5,dimFeet:10}),
    lamp:Object.freeze({brightFeet:15,dimFeet:45}),
    torch:Object.freeze({brightFeet:20,dimFeet:40}),
    lantern:Object.freeze({brightFeet:30,dimFeet:60})
  });
  const lightKind=(brightFeet,dimFeet)=>Object.keys(LIGHT_KINDS).find(k=>LIGHT_KINDS[k].brightFeet===brightFeet&&LIGHT_KINDS[k].dimFeet===dimFeet)||"custom";
  function panelModel(S){
    const r=resolve(S.doc,S.ui.selection);
    let selection=null;
    if(groupRefs(S.ui).length)selection={kind:"group",label:groupLabel(groupRefs(S.ui)),wall:null,door:null,light:null,convert:[],canSplit:false,canSplitWindow:false,bulk:bulkProperties(S),canJoinEndpoints:bulkKind(groupRefs(S.ui))==="wall",canSplitCrossings:groupRefs(S.ui).some(r=>r.kind==="wall"||r.kind==="window")};
    else if(r){
      const segment=r.kind!=="light"&&r.kind!=="area";
      selection={kind:r.kind,canSplitCrossings:r.kind==="wall"||r.kind==="window",label:selectionWords(r),number:r.index+1,itemName:NAMES[r.kind]+" "+(r.index+1),
        ...(r.kind==="area"?{area:{label:r.item.label||"",difficultTerrain:r.item.difficultTerrain,obscured:r.item.obscured,hazard:r.item.hazard,
          ...(Object.hasOwn(r.item,"elevation")?{elevation:r.item.elevation}:{}),...(r.item.slope?{slope:{...r.item.slope}}:{}),
          ...(Object.hasOwn(r.item,"underFt")?{underFt:r.item.underFt,levelId:r.item.levelId}:{})}}:{}), // underFt: Phase 16F
        wall:r.kind==="wall"?{oneWay:!!r.item.blocks,blocksSight:r.item.blocksSight!==false,blocksMovement:r.item.blocksMovement!==false,...(Number.isInteger(r.item.height)?{height:r.item.height}:{}),
          ...wallLevels(S.doc.current,r.item)}:null, // wallLevels: Phase 16F
        convert:segment?["wall","door","window"].filter(k=>k!==r.kind):[],canSplit:r.kind==="wall",canSplitWindow:r.kind==="wall",
        door:r.kind==="door"?{state:r.item.state,label:r.item.state==="open"?"Close this door":"Open this door",
          locked:r.item.locked===true,secret:isSecret(r.item),...(r.item.exitSealed?{exitSealed:true}:{}),...(r.item.darknessOnly?{darknessOnly:true}:{}),canSecret:r.item.state==="closed"&&!r.item.darknessOnly, ...(r.item.state==="closed"&&!r.item.secret?{canDarkness:true}:{})}:null,
        light:r.kind==="light"?{brightFeet:r.item.brightFeet,dimFeet:r.item.dimFeet,kind:lightKind(r.item.brightFeet,r.item.dimFeet)}:null};
    }
    return {tool:S.ui.tool,openingKind:S.ui.openingKind,snapMode:S.ui.snapMode,openingSquares:S.ui.openingSquares,wallKind:S.ui.wallKind,areaKind:S.ui.areaKind,ambient:S.doc.current.vision.ambient,brightFeet:S.ui.brightFeet,dimFeet:S.ui.dimFeet,lightKind:lightKind(S.ui.brightFeet,S.ui.dimFeet),
      canUndo:S.doc.past.length>0,canRedo:S.doc.future.length>0,
      canOutline:uncoveredWalls(S,Shapes.outline(0)).length>0,canCloseChain:!!canCloseChain(S.ui),looseEnds:S.ui.endpointDiagnostics?looseWallEnds(S.doc).length:null,selection,
      lightChoice:S.ui.lightChoice?S.ui.lightChoice.lights.map(({id,label})=>({id,label})):null,hint:hint(S),status:status(S)};
  }

  // ---------- the room check ----------
  // the same rule as the server's: anything but a bright room with no lines and no lights is a vision setup
  const hasSetup=v=>!!v&&(v.ambient!=="bright"||v.walls.length+v.doors.length+v.windows.length+v.lights.length>0);
  // Where arriving heroes would stand, as the server places them: the room's scene and the grid tokens snap to.
  function arrivalFor(scene,grid){
    try{return checkers().view.arrivalPoints(scene,grid);}catch{return [];}
  }
  // vision: the walls, doors, windows and lights to check · grid: the room's picture size and grid · arrival: arrivalFor's
  // points. Gives the checker's result, the panel's rows and one-line summary, how many things there are to fix and the
  // marks for the map; null where the checker was not loaded.
  function roomCheck(vision,grid,arrival,terrain=[]){
    try{
      const L=checkers();
      if(!L||!L.check||!L.view)return null;
      const g={width:grid.width,height:grid.height,squareSizePx:grid.squareSizePx,offsetXPx:grid.offsetXPx,offsetYPx:grid.offsetYPx};
      const result=L.check.check({config:vision,grid:g,terrain,arrival:Array.isArray(arrival)?arrival:[]}),rows=L.view.rows(result);
      let highlights=[];
      try{highlights=L.view.highlights(result,{width:g.width,height:g.height,vision});}catch{}
      return {result,rows,summary:L.view.summary(result),highlights,problems:rows.filter(r=>r.level==="problem").reduce((n,r)=>n+r.count,0)};
    }catch{return null;}
  }
  // the editor event for a clicked row: its target, for a pair the first of the two; nothing for a row about no single item
  function checkPick(row){
    const t=row&&(Array.isArray(row.target)?row.target[0]:row.target);
    return t?{type:"pick",kind:t.kind,index:t.index}:null;
  }
  const rowText=r=>(r.level==="problem"?"Fix: ":"Advice: ")+r.text+(r.count>1?" ("+r.count+" times)":"");
  // the list in the panel: a row with something to select is a button
  function checkMarkup(rows){
    return rows.map((r,i)=>'<li class="check-'+(r.level==="problem"?"problem":"advice")+'">'+
      (checkPick(r)?'<button class="mini" type="button" data-row="'+i+'">'+esc(rowText(r))+"</button>":esc(rowText(r)))+"</li>").join("");
  }
  // the overlapping-lights chooser: one button per light, then Cancel
  function lightChoiceMarkup(lights){
    if(!Array.isArray(lights)||!lights.length)return "";
    return lights.map(c=>'<button type="button" role="menuitem" data-light="'+esc(c.id)+'">'+esc(c.label)+"</button>").join("")+
      '<button type="button" role="menuitem" data-light-cancel="">Cancel</button>';
  }
  const fixQuestion=n=>"This room has "+n+" "+(n===1?"thing":"things")+" to fix. Switch vision on anyway?";

  // ---------- drawing ----------
  // The draw list is in picture pixels. Line widths, dashes and handle sizes are in screen pixels (handles are divided by
  // the zoom here; strokes keep their width through vector-effect). Flat strokes and fills only.
  function segmentShapes(out,vision,g,selection,z=1){
    const line=(kind,s,index,extra)=>out.push({shape:"line",role:kind,index,x1:s.a.x*g.width,y1:s.a.y*g.height,x2:s.b.x*g.width,y2:s.b.y*g.height,
      stroke:COLOURS[kind],width:kind==="door"?4:3,dash:"",selected:!!selection&&selection.kind===kind&&selection.index===index,...extra});
    vision.walls.forEach((s,i)=>{
      line("wall",s,i,{dash:s.blocksSight===false?"14 5":s.blocksMovement===false?"1 5":""});
      // a low wall's height, written at its middle (Phase 16D; the DM's own view)
      if(Number.isInteger(s.height))out.push({shape:"text",role:"wall-height",index:i,x:(s.a.x+s.b.x)/2*g.width,y:(s.a.y+s.b.y)/2*g.height,text:s.height+" ft",size:12/z});
      if(!s.blocks||s.blocksSight===false)return;
      // a one-way wall: a short tick from its middle, on the side it cannot be seen through from (engine/one-way.js: left
      // and right of the way from a to b, in the picture, where y grows downwards)
      const dx=(s.b.x-s.a.x)*g.width,dy=(s.b.y-s.a.y)*g.height,len=Math.hypot(dx,dy)||1,side=(s.blocks==="left"?1:-1)*TICK_PX/z;
      const x=(s.a.x+s.b.x)/2*g.width,y=(s.a.y+s.b.y)/2*g.height;
      out.push({shape:"line",role:"one-way",index:i,blocks:s.blocks,x1:x,y1:y,x2:x+dy/len*side,y2:y-dx/len*side,stroke:COLOURS.wall,width:3,dash:"",selected:false});
    });
    vision.windows.forEach((s,i)=>line("window",s,i,{dash:"3 6"}));
    vision.doors.forEach((s,i)=>line("door",s,i,{open:s.state==="open",locked:s.locked===true,secret:isSecret(s),dash:s.state==="open"?"10 7":isSecret(s)?"2 7":""}));
  }
  function drawList(S,env){
    const g=env.grid,z=scale(env),v=S.doc.current.vision,ui=S.ui,out=[],sel=resolve(S.doc,ui.selection);
    areas(S.doc).forEach((a,index)=>{
      const colour=a.hazard?"#ff4d4d":a.obscured?"#64748b":"#ffb020",selected=sel?.kind==="area"&&sel.index===index;
      out.push({shape:"polygon",role:"area",index,points:a.points.map(p=>({x:p.x*g.width,y:p.y*g.height})),stroke:colour,fill:colour,width:selected?4:2,dash:a.obscured?"9 4":"",selected});
    });
    // each area's height, written in its middle (the DM's own view: players are never sent areas)
    areas(S.doc).forEach((a,index)=>{
      const text=heightWords(a);if(!text)return;
      const x=a.points.reduce((n,p)=>n+p.x,0)/a.points.length*g.width,y=a.points.reduce((n,p)=>n+p.y,0)/a.points.length*g.height;
      out.push({shape:"text",role:"area-height",index,x,y,text,size:13/z});
    });
    v.lights.forEach((l,index)=>{
      const cx=l.position.x*g.width,cy=l.position.y*g.height,selected=!!sel&&sel.kind==="light"&&sel.index===index;
      out.push({shape:"circle",role:"dim",index,cx,cy,r:feetToPx(l.dimFeet,g),stroke:COLOURS.light,width:1.5,dash:"8 6",fill:"none"});
      out.push({shape:"circle",role:"bright",index,cx,cy,r:feetToPx(l.brightFeet,g),stroke:COLOURS.light,width:1.5,dash:"",fill:"none"});
      out.push({shape:"circle",role:"light",index,cx,cy,r:6/z,stroke:selected?COLOURS.selected:COLOURS.under,width:selected?3:1.5,dash:"",fill:COLOURS.light,selected});
    });
    segmentShapes(out,v,g,sel,z);
    if(groupRefs(ui).length)for(const d of out){
      if(!groupRefs(ui).some(r=>r.kind===d.role&&r.index===d.index))continue;
      d.selected=true;
      if(d.role==="area")d.width=4;
      if(d.role==="light"){d.stroke=COLOURS.selected;d.width=3;}
    }
    if(sel?.kind==="area")sel.item.points.forEach((p,end)=>out.push({shape:"circle",role:"handle",end,cx:p.x*g.width,cy:p.y*g.height,r:5/z,stroke:COLOURS.under,width:1.5,dash:"",fill:COLOURS.selected}));
    if(sel&&sel.kind!=="light"&&sel.kind!=="area")for(const end of ["a","b"])
      out.push({shape:"circle",role:"handle",end,cx:sel.item[end].x*g.width,cy:sel.item[end].y*g.height,r:5/z,stroke:COLOURS.under,width:1.5,dash:"",fill:COLOURS.selected});
    if(ui.box?.moved){
      const b=boxBounds(ui.box.from,ui.box.to),left=b.left*g.width,right=b.right*g.width,top=b.top*g.height,bottom=b.bottom*g.height;
      const corners=[[left,top],[right,top],[right,bottom],[left,bottom]];
      corners.forEach(([x1,y1],i)=>{const [x2,y2]=corners[(i+1)%4];out.push({shape:"line",role:"selection-box",x1,y1,x2,y2,stroke:COLOURS.selected,width:1.5,dash:"6 4",selected:false});});
    }
    if(ui.chain&&ui.tool==="area"){
      const pts=ui.hover?[...ui.chain,ui.hover]:ui.chain;
      for(let i=1;i<pts.length;i++)out.push({shape:"line",role:"area-preview",x1:pts[i-1].x*g.width,y1:pts[i-1].y*g.height,x2:pts[i].x*g.width,y2:pts[i].y*g.height,stroke:COLOURS.door,width:2,dash:"6 6"});
      for(const p of ui.chain)out.push({shape:"circle",role:"area-corner",cx:p.x*g.width,cy:p.y*g.height,r:4/z,stroke:COLOURS.under,width:1.5,dash:"",fill:COLOURS.door});
    }else if(ui.chain){
      const x=ui.chain.x*g.width,y=ui.chain.y*g.height,room=ui.tool==="room",colour=COLOURS[room?"wall":ui.tool]||COLOURS.selected;
      const preview=(a,b)=>out.push({shape:"line",role:"preview",x1:a.x*g.width,y1:a.y*g.height,x2:b.x*g.width,y2:b.y*g.height,stroke:colour,width:2,dash:"6 6",selected:false});
      if(ui.hover&&!same(ui.hover,ui.chain)){ // the Room tool shows all four walls of the box
        if(room&&ui.hover.x!==ui.chain.x&&ui.hover.y!==ui.chain.y)for(const s of Shapes.rectangle(ui.chain,ui.hover))preview(s.a,s.b);
        else preview(ui.chain,ui.hover);
      }
      out.push({shape:"circle",role:"start",cx:x,cy:y,r:4/z,stroke:COLOURS.under,width:1.5,dash:"",fill:colour});
    }
    if(ui.endpointDiagnostics&&visible(ui,"wall"))for(const e of looseWallEnds(S.doc)){
      out.push({shape:"circle",role:"loose-end",index:e.index,cx:e.point.x*g.width,cy:e.point.y*g.height,r:7/z,stroke:COLOURS.door,width:2,dash:"",fill:"none"});
    }
    return out.filter(d=>visible(ui,d.role==="one-way"?"wall":["bright","dim"].includes(d.role)?"light":d.role));
  }
  // During play: each door as its line and a small round marker the DM clicks. Closed: filled, open: dark centre. A locked
  // door has a ring in the wall colour, a secret one a white centre. Flat fills and strokes in the editor's own colours.
  function doorMarkers(configuration,env){
    const out=[];
    if(!configuration||!configuration.vision)return out;
    const g=env.grid,z=scale(env),v=configuration.vision;
    segmentShapes(out,{walls:[],windows:[],doors:v.doors},g,null);
    v.doors.forEach((d,index)=>{
      const open=d.state==="open",locked=d.locked===true,secret=isSecret(d);
      out.push({shape:"circle",role:"marker",index,id:configuration.doorIds[index],open,locked,secret,cx:(d.a.x+d.b.x)/2*g.width,cy:(d.a.y+d.b.y)/2*g.height,r:7/z,
        stroke:locked?COLOURS.wall:open?COLOURS.door:COLOURS.under,width:locked?3:2,dash:d.darknessOnly?"2 2":"",fill:open?COLOURS.under:secret?COLOURS.selected:COLOURS.door,
        label:"Door "+(index+1)+(d.darknessOnly?" (shows only in darkness)":"")+" is "+(open?"open":"closed")+(locked?" and locked":"")+(secret?". It is secret: players see a wall":"")+
          ". Click to "+(open?"close":"open")+" it."+(secret?" Opening it shows it to the players.":"")+" Shift+click or press L to "+(locked?"unlock":"lock")+" it."});
    });
    return out;
  }
  const esc=s=>String(s).replace(/[&<>"']/g,c=>"&#"+c.charCodeAt(0)+";");
  function svgMarkup(list){
    const n=v=>Math.round(v*100)/100, fixed=' vector-effect="non-scaling-stroke"';
    const stroke=(colour,width,dash)=>' fill="none" stroke="'+colour+'" stroke-width="'+width+'"'+(dash?' stroke-dasharray="'+dash+'"':"")+' stroke-linecap="round"'+fixed;
    return list.map(d=>{
      if(d.shape==="text")return '<text class="area-height" x="'+n(d.x)+'" y="'+n(d.y)+'" font-size="'+n(d.size)+'" text-anchor="middle" dominant-baseline="middle" fill="#ffffff" stroke="#000000" stroke-width="3" paint-order="stroke" vector-effect="non-scaling-stroke" pointer-events="none">'+esc(d.text)+"</text>";
      if(d.shape==="polygon")return '<polygon points="'+d.points.map(p=>n(p.x)+","+n(p.y)).join(" ")+'" fill="'+d.fill+'" fill-opacity="0.22" stroke="'+d.stroke+'" stroke-width="'+d.width+'"'+(d.dash?' stroke-dasharray="'+d.dash+'"':"")+fixed+"/>";
      if(d.shape==="line"){
        const at=' x1="'+n(d.x1)+'" y1="'+n(d.y1)+'" x2="'+n(d.x2)+'" y2="'+n(d.y2)+'"',width=d.width+(d.selected?2:0);
        return "<line"+at+stroke(d.selected?COLOURS.selected:COLOURS.under,width+3,"")+"/><line"+at+stroke(d.stroke,width,d.dash)+"/>";
      }
      const at=' cx="'+n(d.cx)+'" cy="'+n(d.cy)+'" r="'+n(d.r)+'"',paint=' fill="'+d.fill+'" stroke="'+d.stroke+'" stroke-width="'+d.width+'"'+(d.dash?' stroke-dasharray="'+d.dash+'"':"")+fixed;
      if(d.role==="marker")return '<circle class="door-marker" data-door="'+esc(d.id)+'" tabindex="0" role="button" aria-label="'+esc(d.label)+'"'+at+paint+"><title>"+esc(d.label)+"</title></circle>";
      return "<circle"+at+paint+"/>";
    }).join("");
  }

  // ---------- loading, saving, leaving, doors in play ----------
  // host: {isDM(), viewMap(), headers(), fetch(url, options), confirm(text), env(), render(), refreshPanel(url), opened(on)}
  //   and, for the room check, arrival(): the points where heroes arrive in the room being shown (arrivalFor)
  function controller(host){
    const c={session:null,latest:null,busy:false,notice:"",shown:undefined};
    const externalNotice="This room was changed elsewhere; use Copy my drawing before you close and reopen the editor to save again.";
    const kept={edit:null,saved:null}; // the last room check of the editor's document and of the saved setup
    const dm=()=>{try{return host.isDM()===true;}catch{return false;}};
    const draw=()=>{try{host.render();}catch(e){if(typeof console==="object")console.error(e);}};
    // One local recovery record per DM and room. Never send these records to the server.
    const draftKey=url=>"map-editor-draft-v1:"+encodeURIComponent(host.headers()["X-Name"]||"")+":"+encodeURIComponent(url);
    function readDraft(s){
      try{
        const raw=host.readDraft(draftKey(s.url));
        if(!raw)return null;
        const d=JSON.parse(raw);
        if(d.version!==1||d.configuration?.map!==s.url||!d.baseline||!Array.isArray(d.touched))throw Error("Invalid local drawing.");
        return d;
      }catch{return null;}
    }
    function clearDraft(s){
      if(typeof host.removeDraft!=="function"){s.recovery=null;s.draftNote="";return;}
      try{host.removeDraft(draftKey(s.url));s.recovery=null;s.draftNote="";}catch{s.draftNote="Could not remove the local draft.";}
    }
    function keepDraft(s){
      if(!dm()||typeof host.writeDraft!=="function"||s.recovery||s.S.ui.drag)return;
      if(!dirty(s.S)){clearDraft(s);return;}
      try{
        const configuration=envelope(s);
        host.writeDraft(draftKey(s.url),JSON.stringify({version:1,configuration,baseline:s.draftBaseline,touched:[...s.touched],nextId:s.S.doc.nextId}));
        s.draftNote="Unsaved drawing kept in this browser.";
      }catch{s.draftNote="Could not keep a local draft in this browser.";}
    }
    c.restoreDraft=()=>{
      const s=c.session,d=s?.recovery;
      if(!dm()||!d||s.saving||s.alignment||s.external||dirty(s.S))return false;
      try{
        const baseline=Core.create({version:1,map:s.url,...d.baseline}).current;
        if(!doorOnly(baseline,s.remote)){
          s.draftNote="The saved room has changed since this draft; copy the draft before discarding it.";
          draw();return false;
        }
        let next=Core.restoreDraft(s.S.doc,d.configuration,d.nextId);
        const touched=new Set(d.touched.filter(id=>typeof id==="string"));
        const states=new Map([...doorMap(s.remote)].filter(([id])=>!touched.has(id)));
        const updated=Core.refreshDoorStates(next,s.S.ui.saved,states);
        next=updated.doc;
        s.S={doc:next,ui:{...s.S.ui,saved:updated.saved,selection:null,grab:null,chain:null,hover:null,drag:null}};
        s.touched=touched;s.recovery=null;s.draftBaseline=s.remote;keepDraft(s);draw();return true;
      }catch(e){s.draftNote="Could not restore the local draft: "+plain(e);draw();return false;}
    };
    c.discardDraft=()=>{
      const s=c.session;
      if(!dm()||!s?.recovery||!host.confirm("Discard the local unsaved drawing?"))return false;
      clearDraft(s);draw();return true;
    };
    c.copyDraft=async()=>{
      const s=c.session;
      if(!dm()||!s?.recovery)return false;
      try{
        const d=s.recovery;
        const doc=Core.create(d.configuration),configuration=Core.toEnvelope(doc,s.url);
        await host.copyText(JSON.stringify({format:"diabolic-vtt-map-setup",version:1,entries:[{map:s.url,configuration}]}));
        if(c.session===s)s.draftNote="Local draft copied as a room setup JSON file.";draw();return true;
      }catch(e){if(c.session===s)s.draftNote="Could not copy the local draft: "+plain(e);draw();return false;}
    };
    function readPreferences(){
      try{return preferences(JSON.parse(host.readPreference(PREFERENCE_KEY)));}catch{return preferences();}
    }
    function remember(before,after){
      const previous=JSON.stringify(preferences(before)),next=JSON.stringify(preferences(after));
      if(previous!==next)try{host.writePreference(PREFERENCE_KEY,next);}catch{}
    }
    async function load(url){
      const r=await host.fetch("/api/map-configuration?map="+encodeURIComponent(url),{headers:host.headers()});
      if(!r.ok)throw Error((await (typeof refusalText==="function"?refusalText:x=>x.text())(r)).trim()||"The room's setup could not be read.");
      return r.json();
    }
    const revisionOf=v=>typeof v?.revision==="string"&&/^[a-f0-9]{64}$/i.test(v.revision)?v.revision:undefined;
    async function post(url,configuration,revision){
      const r=await host.fetch("/api/map-configuration",{method:"POST",headers:{"Content-Type":"application/json",...host.headers()},body:JSON.stringify({type:"save",url,configuration,revision})});
      if(!r.ok){const e=Error((await (typeof refusalText==="function"?refusalText:x=>x.text())(r)).trim()||"The server refused the save.");e.status=r.status;throw e;}
      return r.json();
    }
    // Compare canonical saved snapshots, not the working drawing. Door state and the
    // disappearance of a secret flag on opening are the only live changes.
    const equal=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
    const doorMap=cur=>new Map(cur.doorIds.map((id,i)=>[id,cur.vision.doors[i]]));
    const shape=cur=>({...cur,vision:{...cur.vision,doors:cur.vision.doors.map(({state,...d})=>d)}});
    function doorOnly(before,after){
      const a=shape(before),b=shape(after);
      if(equal(a,b))return true;
      // Opening a secret door reveals it, so the engine removes the secret flag.
      if(!equal(before.doorIds,after.doorIds))return false;
      a.vision.doors=a.vision.doors.map((d,i)=>{
        if(before.vision.doors[i].state==="closed"&&after.vision.doors[i].state==="open"&&d.secret&&!b.vision.doors[i].secret){const {secret,...rest}=d;return rest;}
        return d;
      });
      return equal(a,b);
    }
    function applyStates(s,states){
      if(!states.size)return;
      const {doc,saved:baseline,document,snapshot}=Core.refreshDoorStates(s.S.doc,s.S.ui.saved,states);
      const drag=s.S.ui.drag;
      const history=s.S.ui.groupHistory;
      s.S={doc,ui:{...s.S.ui,saved:baseline,drag:drag?{...drag,doc:document(drag.doc)}:drag,...(history?{groupHistory:history.map(e=>({...e,before:snapshot(e.before),after:snapshot(e.after)}))}:{})}};
    }
    const withoutGrid=({grid,...rest})=>rest;
    function receive(s,configuration,preparing=false,ownAlignment=false){
      const next=Core.create(configuration||empty(s.url)).current,previous=s.remote;
      const live=doorOnly(ownAlignment?withoutGrid(previous):previous,ownAlignment?withoutGrid(next):next);
      const before=doorMap(previous),after=doorMap(next),states=new Map();
      if(!live)s.external=true;
      if(live&&!s.external)s.draftBaseline=next;
      if(s.external&&c.session===s)c.notice=externalNotice;
      if(live&&!s.external){
        for(const [id,d] of after)if(!s.touched.has(id)&&(preparing||before.get(id)?.state!==d.state))states.set(id,d);
        applyStates(s,states);
      }
      s.remote=next;keepDraft(s);
    }
    function noteDoorEdits(s,before,after){
      const old=doorMap(before);
      for(const [id,d] of doorMap(after))if(!old.has(id)||old.get(id).state!==d.state||old.get(id).secret!==d.secret)s.touched.add(id);
      for(const id of old.keys())if(!after.doorIds.includes(id))s.touched.add(id);
    }
    async function prepare(s){
      if(s.external)throw Error(externalNotice);
      const v=await load(s.url);
      receive(s,v.configuration||null,true);
      s.revision=revisionOf(v);
      if(c.session===s)c.latest={url:s.url,configuration:v.configuration||null,revision:revisionOf(v)};
      if(s.external)throw Error(externalNotice);
      return {configuration:envelope(s),revision:s.revision};
    }
    // What is saved: the editor's walls, doors, windows and lights, and the grid calibration exactly as the server holds
    // it now (the alignment tools own it; the editor never changes it).
    function envelope(s){
      const out={...Core.toEnvelope(s.S.doc,s.url),terrain:areas(s.S.doc)};
      const grid=s.remote.grid;
      delete out.grid;
      if(grid)out.grid={squareSizePx:grid.squareSizePx,offsetXPx:grid.offsetXPx,offsetYPx:grid.offsetYPx};
      return out;
    }
    // A notification can arrive before the response to this screen\'s grid save.
    // Defer reads only for that session, and authorize only the returned grid change.
    c.beginAlignment=url=>{
      const s=c.session;
      if(!dm()||!s||s.url!==url||s.saving||s.alignment)return null;
      const ticket={session:s,reads:[],originalGrid:s.remote.grid};s.alignment=ticket;return ticket;
    };
    c.finishAlignment=(ticket,v)=>{
      const s=ticket.session;
      if(s.alignment!==ticket)return;
      delete s.alignment;
      if(!dm()||c.session!==s)return;
      try{
        if(v){receive(s,v.configuration||null,true,true);s.revision=revisionOf(v);c.latest={url:s.url,configuration:v.configuration||null,revision:s.revision};}
        for(const read of ticket.reads){
          // An earlier read of the original grid may arrive while the POST is pending.
          // Never dismiss a different drawing, even if its grid resembles ours.
          const next=Core.create(read.configuration||empty(s.url)).current;
          if(v&&doorOnly(withoutGrid(s.remote),withoutGrid(next))&&equal(next.grid,ticket.originalGrid))continue;
          receive(s,read.configuration||null);s.revision=revisionOf(read);
        }
      }catch(e){if(!s.external)c.notice="The changed room could not be read. "+plain(e);}
      draw();
    };
    c.dirty=()=>!!c.session&&dirty(c.session.S);
    // Use campaign map-list order, not the sorted or filtered setup report.
    c.roomNavigation=()=>{
      const empty={previous:null,next:null,position:0,total:0,blocked:true};
      if(!dm())return empty;
      const maps=typeof host.rooms==="function"?host.rooms():[];
      const list=Array.isArray(maps)?maps.filter(m=>m&&typeof m.url==="string"&&m.url):[];
      const i=list.findIndex(m=>m.url===host.viewMap()),s=c.session;
      return {previous:i>0?list[i-1]:null,next:i>=0&&i+1<list.length?list[i+1]:null,
        position:i+1,total:list.length,blocked:!!(c.busy||s?.saving||s?.alignment||s?.external||s?.recovery||c.dirty())};
    };
    c.navigateRoom=direction=>{
      if(!dm()||!["previous","next"].includes(direction)||typeof host.navigate!=="function")return false;
      const nav=c.roomNavigation(),target=nav[direction];
      if(nav.blocked||!target)return false;
      // Close a clean editor before jumping, so the existing room-change flow cannot ask again.
      if(c.session)c.close();
      host.navigate(target.url);
      draw();
      return dm()&&host.viewMap()===target.url;
    };
    c.open=async()=>{
      if(!dm()||c.session||c.busy)return false;
      const url=host.viewMap();
      if(!url)return false;
      c.busy=true;c.notice="";draw();
      try{
        const v=await load(url);
        if(host.viewMap()!==url||!dm())return false;
        c.latest={url,configuration:v.configuration||null,revision:revisionOf(v)};
        const S=start(v.configuration,url,readPreferences());
        c.session={url,S,saving:false,remote:S.doc.current,draftBaseline:S.doc.current,touched:new Set(),external:false,revision:revisionOf(v),draftNote:""};
        c.session.recovery=readDraft(c.session);
        if(c.session.recovery)c.session.draftNote="A local unsaved drawing is available. Restore it, copy it, or discard it before editing.";
        host.opened(true);
        return true;
      }catch(e){c.notice="The editor could not open. "+plain(e);return false;}
      finally{c.busy=false;draw();}
    };
    // Saved finding indices are meaningful only in a clean editor for the named room.
    c.findFinding=async(url,kind,index,navigate)=>{
      if(!dm()||!["wall","door","window","light","area"].includes(kind)||!Number.isSafeInteger(index)||index<0||c.busy||c.dirty()||c.session?.external||c.session?.saving||c.session?.alignment)return false;
      if(host.viewMap()!==url){
        if(typeof navigate!=="function")return false;
        if(c.session)c.close();
        navigate(url);
        if(host.viewMap()!==url)return false;
      }
      if(!c.session&&!await c.open())return false;
      const s=c.session;
      if(!dm()||!s||s.url!==url||host.viewMap()!==url||c.dirty()||s.external||s.saving||s.alignment)return false;
      try{
        const v=await load(url);
        if(!dm()||c.session!==s||host.viewMap()!==url||c.dirty()||s.external||s.saving||s.alignment)return false;
        receive(s,v.configuration||null);s.revision=revisionOf(v);
        if(s.external||!resolve(s.S.doc,{kind,index})){draw();return false;}
        c.dispatch({type:"pick",kind,index});return true;
      }catch(e){return false;}
    };
    c.dispatch=ev=>{
      const s=c.session;
      if(!dm()||!s||s.saving||s.recovery)return;
      const next=step(s.S,ev,host.env());
      if(next!==s.S){noteDoorEdits(s,s.S.doc.current,next.doc.current);remember(s.S.ui,next.ui);s.S=next;keepDraft(s);draw();}
    };
    c.copyDrawing=async()=>{
      const s=c.session;
      if(!dm()||!s||!s.external)return false;
      try{
        const configuration=envelope(s);
        const text=JSON.stringify({format:"diabolic-vtt-map-setup",version:1,entries:[{map:s.url,configuration}]});
        await host.copyText(text);
        if(c.session===s&&dm())s.S={doc:s.S.doc,ui:{...s.S.ui,message:"Drawing copied as a room setup; save the text in a JSON file to keep it."}};
        draw();return true;
      }catch(e){if(c.session===s&&dm())s.S={doc:s.S.doc,ui:{...s.S.ui,message:"Could not copy the drawing. "+plain(e)}};draw();return false;}
    };
    c.close=()=>{if(!c.session)return;if(c.notice===externalNotice)c.notice="";c.session=null;host.opened(false);draw();};
    c.save=async(keepEditing=false)=>{
      const s=c.session;
      if(!dm()||!s||s.saving||s.alignment||s.recovery)return false;
      s.saving=true;draw();
      try{
        const {configuration,revision}=await prepare(s);
        const v=await post(s.url,configuration,revision);
        s.revision=revisionOf(v);
        c.latest={url:s.url,configuration:v&&v.configuration||configuration,revision:revisionOf(v)};
        s.S=saved(s.S);s.saving=false;
        s.remote=Core.create(v&&v.configuration||configuration).current;s.touched.clear();s.external=false;s.draftBaseline=s.remote;clearDraft(s);
        if(c.session===s)c.notice="";
        if(c.session===s){
          if(keepEditing)draw();
          else{c.notice="Walls and lights saved.";c.close();}
        }
        if(host.viewMap()===s.url)host.refreshPanel(s.url);
        return true;
      }catch(e){ // refused: stay in the editor with the server's words
        s.saving=false;s.S={doc:s.S.doc,ui:{...s.S.ui,message:e.status===409||s.external?plain(e):"Not saved. "+plain(e)}};draw();
        return false;
      }
    };
    // Save using the ordinary conflict-aware path, then navigate only from the same session.
    c.saveNext=async()=>{
      const s=c.session;
      if(!dm()||!s||c.busy||s.saving||s.alignment||s.recovery)return false;
      const target=c.roomNavigation().next;
      if(!target){
        s.S={doc:s.S.doc,ui:{...s.S.ui,message:"There is no next room in the map list."}};draw();return false;
      }
      if(typeof host.navigate!=="function"||typeof host.waitForPicture!=="function")return false;
      if(!await c.save(true))return false;
      if(!dm()||c.session!==s||host.viewMap()!==s.url||c.dirty())return false;
      c.busy=true;c.close();
      try{
        host.navigate(target.url);
        if(!dm()||host.viewMap()!==target.url)throw Error("The next room could not be viewed.");
        c.notice="Walls and lights saved. Waiting for the next room's picture.";draw();
        await host.waitForPicture(target.url);
        if(!dm()||host.viewMap()!==target.url)return false;
      }catch(e){
        c.notice="Walls and lights saved, but the next editor could not open. "+plain(e);return false;
      }finally{c.busy=false;draw();}
      return c.open();
    };
    c.cancel=()=>{
      if(!c.session)return true;
      if(c.dirty()&&!host.confirm("Throw away your unsaved wall and light changes?"))return false;
      if(!c.session.recovery)clearDraft(c.session);
      c.notice="";c.close();return true;
    };
    // Asked before the DM's own screen goes to another room.
    c.mayLeave=url=>{
      if(!c.session||url===c.session.url||!c.dirty())return true;
      if(!host.confirm("You have unsaved wall and light changes for this room. Leave the room and throw them away?"))return false;
      clearDraft(c.session);c.notice="";c.close();return true;
    };
    // Called whenever the map being shown is drawn. A room change nobody could ask about first (the party was moved, the
    // map was deleted) still does not lose work silently: the DM chooses between saving and throwing away.
    c.roomShown=url=>{
      if(!dm()){ // no longer the DM: everything goes, and nothing is asked of the server
        const was=c.session||c.latest;
        if(c.session){c.session=null;host.opened(false);}
        c.latest=null;c.shown=undefined;if(c.notice===externalNotice)c.notice="";
        if(was)draw();
        return;
      }
      const s=c.session;
      let left=false;
      if(s&&s.url!==url){
        const keep=c.dirty()&&host.confirm("The room changed while you were editing walls and lights. OK: save your changes for the room you were editing. Cancel: throw them away.");
        c.notice="";left=true;
        if(!keep&&!s.recovery)clearDraft(s);
        c.close();
        if(keep)prepare(s).then(({configuration,revision})=>post(s.url,configuration,revision)).then(()=>{clearDraft(s);c.notice="Walls and lights saved for the room you left.";},e=>{c.notice="Your changes for the room you left were not saved. "+plain(e);}).then(draw);
      }
      if(c.shown===url)return;
      c.shown=url;
      if(c.latest&&c.latest.url!==url)c.latest=null;
      if(!c.session&&!left)c.notice="";
      draw();
    };
    // The vision panel hands over what it just read (null when it could not), so the door markers need no request of
    // their own.
    c.configurationLoaded=(url,v)=>{
      if(!dm())return;
      c.latest=v?{url,configuration:v.configuration||null,revision:revisionOf(v)}:null;
      const s=c.session;
      if(v&&s&&s.url===url&&!s.saving){
        if(s.alignment)s.alignment.reads.push(v);
        else try{receive(s,v.configuration||null);s.revision=revisionOf(v);}catch(e){if(!s.external)c.notice="The changed room could not be read. "+plain(e);}
      }
      if(s?.external)c.notice=externalNotice;
      draw();
    };
    // The room check is worked out again only when what it looked at changed: the document, the grid or the arrival points.
    function checked(slot,ref,vision,env){
      let arrival=[];
      try{arrival=typeof host.arrival==="function"&&host.arrival()||[];}catch{}
      const key=JSON.stringify([env.grid,arrival]),was=kept[slot];
      if(was&&was.ref===ref&&was.key===key)return was.value;
      const value=roomCheck(vision,env.grid,arrival,ref.terrain??[]);
      kept[slot]={ref,key,value};
      return value;
    }
    // the editor's current, unsaved document; while something is being dragged the last check stays until it is let go
    c.check=env=>{
      const s=c.session;
      if(!dm()||!s)return null;
      if(s.S.ui.drag&&kept.edit)return kept.edit.value;
      return checked("edit",s.S.doc.current,s.S.doc.current.vision,env);
    };
    // the saved setup of the room being shown; null when it has none
    c.savedCheck=env=>{
      const held=c.latest;
      if(!dm()||!held||held.url!==host.viewMap()||!held.configuration||!(hasSetup(held.configuration.vision)||held.configuration.terrain?.some(a=>a.obscured)))return null;
      return checked("saved",held.configuration,held.configuration.vision,env);
    };
    c.savedProblems=()=>{try{const k=c.savedCheck(host.env());return k?k.problems:0;}catch{return 0;}};
    // What the overlay draws: in the editor its lines and lights with the check's marks after them, in play the door markers.
    // Nothing is drawn before the editor has a size: a picture not yet laid out has no width, and handle and marker radii
    // divided by a zero scale would be Infinity (finding C1).
    c.drawList=env=>{
      if(!dm())return [];
      const z=env&&env.grid&&env.grid.width>0?scale(env):0;
      if(!(z>0)||!Number.isFinite(z))return [];
      const s=c.session;
      if(!s)return c.playList(env);
      const k=c.check(env);
      return k?[...drawList(s.S,env),...k.highlights]:drawList(s.S,env);
    };
    c.playList=env=>{
      try{
      if(!dm()||c.session||!c.latest||c.latest.url!==host.viewMap())return [];
      const config=c.latest.configuration,live=host.darknessState?.()?.[c.latest.url]?.doors||{};
      if(!config)return [];
      const effective={...config,vision:{...config.vision,doors:config.vision.doors.map((d,i)=>{
        if(!d.darknessOnly||!live[config.doorIds[i]])return d;
        const {darknessOnly,...ordinary}=d;return {...ordinary,state:live[config.doorIds[i]].state};
      })}};
      return doorMarkers(effective,env);
      }catch{return [];}
    };
    // The game state changed: a darkness door of the room shown was opened, closed or found (by a player, or the DM's own
    // click) without the room setup changing, so the door markers are drawn again when that room's live state moved.
    let darkSeen;
    c.stateChanged=()=>{
      if(!dm()||!host.darknessState)return false;
      const url=host.viewMap(),seen=JSON.stringify([url,host.darknessState()?.[url]||null]);
      if(seen===darkSeen)return false;
      darkSeen=seen;draw();return true;
    };
    // One request: the stored setup with this one door changed, through the same save as the editor.
    c.toggleDoor=id=>{
      const config=c.latest?.configuration,i=config?.doorIds.indexOf(id);
      if(dm()&&!c.session&&!c.busy&&c.latest?.url===host.viewMap()&&config?.vision.doors[i]?.darknessOnly&&host.darknessState){
        const url=c.latest.url,live=host.darknessState()?.[url]?.doors?.[id],state=live?.state==="open"?"closed":"open";
        c.busy=true;
        return host.fetch("/api/darkness-door",{method:"POST",headers:{...host.headers(),"Content-Type":"application/json"},body:JSON.stringify({map:url,id,state})}).then(async r=>{
          if(!r.ok)throw Error(await (typeof refusalText==="function"?refusalText:x=>x.text())(r));c.notice="";return true;
        }).catch(e=>{c.notice="The door did not move. "+plain(e);return false;}).finally(()=>{c.busy=false;draw();});
      }
      return changeDoor(id,(doc,door)=>Core.setDoorState(doc,id,door.state==="open"?"closed":"open"),"The door did not move. ");
    };
    c.lockDoor=id=>changeDoor(id,(doc,door)=>Core.setDoorFlag(doc,id,"locked",door.locked!==true),"The door's lock did not change. ");
    // ----- Phase 3 modes: what the DM's door and area cards show (map-cards.js) -----
    // A saved secret door made an ordinary one: players see it as a door from now on. The same save as the editor's.
    c.revealDoor=id=>changeDoor(id,doc=>Core.setDoorFlag(doc,id,"secret",false),"The door was not revealed. ");
    // one door of the room on screen as it is now (a darkness door's live state), or null
    c.doorInfo=id=>{
      if(!dm()||c.session||!c.latest||!c.latest.configuration||c.latest.url!==host.viewMap())return null;
      const config=c.latest.configuration,i=config.doorIds.indexOf(id),d=i<0?null:config.vision.doors[i];
      if(!d)return null;
      const live=d.darknessOnly&&host.darknessState?host.darknessState()?.[c.latest.url]?.doors?.[id]:null;
      return {id,number:i+1,open:(live?live.state:d.state)==="open",locked:d.locked===true,secret:isSecret(d),darknessOnly:d.darknessOnly===true,exitSealed:d.exitSealed===true};
    };
    // the saved terrain areas of the room on screen (none while the editor is open: it shows its own)
    c.areas=()=>dm()&&!c.session&&c.latest&&c.latest.configuration&&c.latest.url===host.viewMap()?(c.latest.configuration.terrain||[]):[];
    c.busyNow=()=>c.busy;
    // ----- end Phase 3 modes -----
    async function changeDoor(id,change,refused){
      if(!dm()||c.session||c.busy||!c.latest||!c.latest.configuration||c.latest.url!==host.viewMap())return false;
      const {url,configuration}=c.latest;
      c.busy=true;
      try{
        let doc=Core.create(configuration);
        const i=doc.current.doorIds.indexOf(id);
        if(i<0)return false;
        doc=change(doc,doc.current.vision.doors[i]);
        const sent={...Core.toEnvelope(doc,url)},v=await post(url,sent,c.latest.revision);
        c.latest={url,configuration:v&&v.configuration||sent,revision:revisionOf(v)};c.notice="";
        return true;
      }catch(e){c.notice=refused+plain(e);return false;}
      finally{c.busy=false;draw();}
    }
    return c;
  }

  return Object.freeze({COLOURS,LIGHT_KINDS,HIT_PX,LIGHT_PICK_PX,SNAP_PX,empty,rectFromView,toPicture,scale,feetToPx,start,step,keyEvent,dirty,status,panelModel,drawList,doorMarkers,svgMarkup,controller,
    hasSetup,arrivalFor,roomCheck,checkPick,checkMarkup,lightChoiceMarkup,fixQuestion});
});

// ---------- the page ----------
(function(){
  if(typeof document!=="object"||typeof $!=="function"||typeof MapEditor!=="object")return;
  const part=k=>$("#mapEditor"+k);
  if(!$("#board")||!$("#map")||!$("#stage")||["Open","RoomNav","PreviousRoom","NextRoom","RoomPosition","RoomNavNote","Panel","Tools","ShowWall","ShowDoor","ShowWindow","ShowLight","ShowArea","ShowAll","Outline","CloseChain","OpeningKind","EndpointDiagnostics","EndpointCount","Undo","Redo","Snap","OpeningWidth","WallKind","WallPreset","AreaKind","AreaPreset","Ambient","Bright","Dim","LightKind","Hint","Selection","Selected","SelectedNumber","FindItem","FindButton","SelBright","SelDim","SelLightKind","LightFields","DoorKinds","Locked","Secret","WallKinds","OneWay","Flip","StopsSight","StopsMovement","AreaFields","AreaLabel","DifficultTerrain","Obscured","Hazard","BulkWall","BulkArea","BulkDoor","BulkLight","BulkSight","BulkMovement","BulkWallKind","BulkDifficult","BulkObscured","BulkHazard","BulkLocked","BulkSecret","BulkExitSealed","BulkLightKind","Status","Message","Notice","CopyDrawing","DraftNote","RestoreDraft","DiscardDraft","CopyDraft","Save","SaveKeep","SaveNext","Cancel","CheckSummary","CheckRows","LightChoice"].some(k=>!part(k)))return;
  const svg=document.createElementNS("http://www.w3.org/2000/svg","svg");
  svg.setAttribute("id","mapEditorOverlay");svg.setAttribute("preserveAspectRatio","none");
  $("#board").appendChild(svg);
  let space=false,queued=false,focus=null,listed="",chosen="";
  const dm=()=>typeof isDM==="function"&&isDM();
  // The grid the alignment overlay paints (calibrated or not) and the picture's rectangle on screen, zoom and pan included.
  function env(){
    const g=currentMapGrid(),r=$("#map").getBoundingClientRect();
    return {grid:{width:W(),height:Hh(),squareSizePx:g.squareSizePx,offsetXPx:g.offsetXPx,offsetYPx:g.offsetYPx},rect:{left:r.left,top:r.top,width:r.width,height:r.height}};
  }
  const panel=MapEditor.controller({
    isDM:dm, darknessState:()=>typeof state==='object'&&state?state.darknessDoorState||{}:{}, viewMap:()=>viewMap(), rooms:()=>typeof catalog==="object"?catalog.maps:[], navigate:url=>{if(typeof jumpTo==="function")jumpTo(url);}, headers:()=>({"X-Role":me.role,"X-Name":me.name,"X-Connection":connection}),
    // The image element may still display the previous picture while the new source loads.
    // Polling also detects a changed view/role even if the abandoned image never fires an event.
    waitForPicture:url=>new Promise((resolve,reject)=>{
      const img=$("#map");
      const check=()=>{
        if(!dm()||viewMap()!==url){reject(Error("The room view changed."));return;}
        if(img.getAttribute("src")===(typeof mapPicture==="function"?mapPicture(url):typeof ContentKey==="object"?ContentKey.src(url):url)&&img.complete){
          if(img.naturalWidth>0&&img.naturalHeight>0)resolve();
          else reject(Error("The next room's picture could not be loaded."));
          return;
        }
        setTimeout(check,50);
      };
      check();
    }),
    fetch:(url,options)=>fetch(url,options), confirm:text=>confirm(text), env, render,
    copyText:text=>{if(typeof navigator==="undefined"||!navigator.clipboard?.writeText)throw Error("Clipboard access is unavailable in this browser.");return navigator.clipboard.writeText(text);},
    readDraft:key=>window.localStorage.getItem(key),writeDraft:(key,value)=>window.localStorage.setItem(key,value),removeDraft:key=>window.localStorage.removeItem(key),
    readPreference:key=>window.localStorage.getItem(key),writePreference:(key,value)=>window.localStorage.setItem(key,value),
    // where heroes arrive in this room: the campaign's room scene (encounter-controls.js reads it) on the grid tokens snap to
    arrival:()=>MapEditor.arrivalFor(typeof roomScene==="function"?roomScene():null,currentMapGrid()),
    refreshPanel:url=>{if(typeof refreshMapConfiguration==="function")refreshMapConfiguration(url,true);},
    opened(on){ // while editing nothing on the map is selected, so no click or arrow key can move a token
      $("#board").classList.toggle("map-editing",on);
      if(typeof HeroPreviewPanel==="object")HeroPreviewPanel.editing(on); // the DM's preview of a hero ends where the editor starts
      if(on&&typeof dismissMonsterPanel==="function")dismissMonsterPanel();
      // the button that was pressed is about to be hidden: the keyboard goes on to the tools, or back to the Open button
      const at=document.activeElement,root=$("#mapEditor");
      if(at&&root&&typeof root.contains==="function"&&root.contains(at))focus=on?"tools":"open";
      if(on&&typeof sel!=="undefined"&&sel!==null){sel=null;if(typeof renderTokens==="function")renderTokens();}
    }
  });
  globalThis.MapEditorPanel=panel;

  const put=(field,value)=>{if(document.activeElement!==field&&field.value!==String(value))field.value=String(value);};
  const able=(button,on)=>button.setAttribute("aria-disabled",String(!on));
  function render(){
    const s=dm()?panel.session:null,url=dm()?viewMap():null;
    let markup="";
    const sized=url?env():null;
    if(url&&sized.rect.width>0&&sized.rect.height>0&&sized.grid.width>0&&sized.grid.height>0){ // no size yet: draw on the picture's load or a resize
      const e=sized,door=document.activeElement&&document.activeElement.dataset?document.activeElement.dataset.door:undefined;
      svg.setAttribute("viewBox","0 0 "+e.grid.width+" "+e.grid.height);
      markup=MapEditor.svgMarkup(panel.drawList(e));
      svg.innerHTML=markup;
      if(door!==undefined&&!s)for(const m of svg.querySelectorAll(".door-marker"))if(m.dataset.door===door)m.focus(); // a redraw keeps the keyboard on the door
      if(!s&&typeof MapCards==="object"&&MapCards)MapCards.decorate(svg); // Phase 3 modes: the door whose card is open is marked
    }else svg.innerHTML="";
    if(typeof MapCards==="object"&&MapCards)MapCards.render(); // Phase 3 modes: a door or area card follows the saved setup
    part("Open").hidden=!!s;part("Open").disabled=!url||panel.busy;
    const nav=panel.roomNavigation();
    part("RoomNav").hidden=!url||!nav.position;
    part("RoomPosition").textContent=nav.position?"Room "+nav.position+" of "+nav.total:"";
    for(const [key,field] of [["previous","PreviousRoom"],["next","NextRoom"]]){
      const b=part(field),target=nav[key];
      b.disabled=nav.blocked||!target;
      b.title=target?String(target.name||target.url):"";
    }
    part("RoomNavNote").textContent=nav.blocked&&s?"Finish or close the current drawing before moving to another room.":"";
    const opened=!!s&&part("Panel").hidden;
    part("Panel").hidden=!s;part("Notice").textContent=panel.notice;
    if(opened&&typeof MapTabMode==="object"&&MapTabMode)MapTabMode.editorShown(); // the Map tab turns to Build, however the editor was opened
    part("CopyDrawing").hidden=!s?.external||!dm();
    part("DraftNote").textContent=s?.draftNote||"";
    for(const k of ["RestoreDraft","DiscardDraft","CopyDraft"])part(k).hidden=!s?.recovery||!dm();
    // next to the vision switch: the check of the saved setup, in one line
    const beside=$("#mapVisionCheck"),stored=url?panel.savedCheck(env()):null;
    if(beside)beside.textContent=stored?"Room check: "+stored.summary:"";
    const to=focus;focus=null;
    if(to==="open"&&!s)part("Open").focus();
    if(!s){part("LightChoice").hidden=true;part("LightChoice").innerHTML=chosen="";return;}
    // Check this room: the unsaved drawing as it is now. The list is written again only when it changed, so the keyboard stays on a row.
    const found=panel.check(env()),rows=found?MapEditor.checkMarkup(found.rows):"";
    part("CheckSummary").textContent=found?found.summary:"The room check could not be loaded.";
    if(rows!==listed){listed=rows;part("CheckRows").innerHTML=rows;}
    part("CheckRows").hidden=!rows;
    const m=MapEditor.panelModel(s.S);
    for(const kind of ["Wall","Door","Window","Light","Area"])part("Show"+kind).checked=!s.S.ui.hiddenKinds?.includes(kind.toLowerCase());
    for(const b of part("Tools").querySelectorAll("[data-tool]"))b.setAttribute("aria-pressed",String(b.dataset.tool===m.tool));
    part("CloseChain").hidden=!m.canCloseChain;
    part("EndpointDiagnostics").checked=!!s.S.ui.endpointDiagnostics;
    part("EndpointCount").textContent=m.looseEnds===null?"":m.looseEnds+" unconnected wall ends (may be intentional).";
    able(part("Undo"),m.canUndo);able(part("Redo"),m.canRedo);able(part("Outline"),m.canOutline);
    put(part("OpeningKind"),m.openingKind);
    put(part("Snap"),m.snapMode);put(part("OpeningWidth"),m.openingSquares);put(part("Ambient"),m.ambient);put(part("Bright"),m.brightFeet);put(part("Dim"),m.dimFeet);part("LightKind").value=m.lightKind;
    part("WallPreset").hidden=!(m.tool==="wall"||m.tool==="room");
    part("AreaPreset").hidden=m.tool!=="area";
    put(part("WallKind"),m.wallKind);put(part("AreaKind"),m.areaKind);
    part("Hint").textContent=m.hint;
    part("Selection").hidden=!m.selection;
    if(m.selection){
      part("Selected").textContent=m.selection.label;
      part("SelectedNumber").textContent=m.selection.itemName||"";
      part("SelectedNumber").hidden=!m.selection.itemName;
      for(const b of part("Selection").querySelectorAll("[data-action]")){
        const a=b.dataset.action;
        b.hidden=a==="convert"?!m.selection.convert.includes(b.dataset.kind):a==="split"?!m.selection.canSplit:a==="splitWindow"?!m.selection.canSplitWindow:a==="splitCrossings"?!m.selection.canSplitCrossings:a==="joinEndpoints"?!m.selection.canJoinEndpoints:a==="door"?!m.selection.door:a==="duplicate"?m.selection.kind==="door":a==="flip"?m.selection.kind==="group":false;
        if(a==="door"&&m.selection.door)b.textContent=m.selection.door.label;
      }
      const bulk=m.selection.bulk;
      for(const [field,kind] of [["BulkWall","wall"],["BulkArea","area"],["BulkDoor","door"],["BulkLight","light"]])part(field).hidden=bulk?.kind!==kind;
      if(bulk){
        for(const [field,key] of [["BulkSight","blocksSight"],["BulkMovement","blocksMovement"],["BulkDifficult","difficultTerrain"],["BulkObscured","obscured"],["BulkHazard","hazard"],["BulkLocked","locked"],["BulkSecret","secret"],["BulkExitSealed","exitSealed"]]){
          const input=part(field);input.indeterminate=bulk[key]===null;input.checked=bulk[key]===true;
        }
        if(bulk.kind==="wall")part("BulkWallKind").value=bulk.preset||"";
        if(bulk.kind==="light")part("BulkLightKind").value=bulk.preset==="custom"||!bulk.preset?"":bulk.preset;
      }
      const kinds=part("DoorKinds"),door=m.selection.door; // the selected door's Locked and Secret boxes
      kinds.hidden=!door;
      if(door){if(part("DarknessOnly")){part("DarknessOnly").checked=door.darknessOnly===true;part("DarknessOnly").disabled=!door.canDarkness;}if(part("ExitSealed"))part("ExitSealed").checked=door.exitSealed===true;part("Locked").checked=door.locked;part("Secret").checked=door.secret;part("Secret").disabled=!door.canSecret;}
      const wall=m.selection.wall; // the selected wall's One-way box and its Flip side button
      part("WallKinds").hidden=!wall;
      if(wall){
        part("StopsSight").checked=wall.blocksSight;part("StopsMovement").checked=wall.blocksMovement;
        part("OneWay").checked=wall.oneWay;part("OneWay").disabled=!wall.blocksSight||wall.height!==null&&wall.height!==undefined;
        if(part("WallHeight")){put(part("WallHeight"),wall.height??"");part("WallHeight").disabled=wall.oneWay;} // Phase 16D
        if(part("WallLevel")&&part("WallLevelRow")){ // Phase 16F: the level surface the wall stands on
          const levels=wall.levels||[],sel=part("WallLevel"),want=levels.map(l=>l.id+"="+l.words).join("|");
          part("WallLevelRow").hidden=!levels.length&&!wall.onLevel;
          if(!part("WallLevelRow").hidden){
            const esc=s=>String(s).replace(/[&<>"']/g,c=>"&#"+c.charCodeAt(0)+";");
            if(sel.dataset.ids!==want){sel.dataset.ids=want;sel.innerHTML='<option value="">The ground below</option>'+levels.map(l=>'<option value="'+esc(l.id)+'">'+esc(l.words)+"</option>").join("");}
            sel.value=wall.onLevel||"";sel.disabled=wall.oneWay||!levels.length;
          }
        }
        part("Flip").disabled=!wall.blocksSight||!wall.oneWay;
      }
      const area=m.selection.area;
      part("AreaFields").hidden=!area;
      if(area){put(part("AreaLabel"),area.label);part("DifficultTerrain").checked=area.difficultTerrain;part("Obscured").checked=area.obscured;part("Hazard").checked=area.hazard;
        if(part("AreaHeight")){ // Phase 16A: height, ramp direction and the ramp's low end
          put(part("AreaHeight"),area.slope?area.slope.toFt:Object.hasOwn(area,"elevation")?area.elevation:"");
          put(part("AreaRamp"),area.slope?area.slope.toward:"");put(part("AreaRampLow"),area.slope?area.slope.fromFt:"");
          part("AreaRampLowRow").hidden=!area.slope;
        }
        if(part("AreaUnder")){put(part("AreaUnder"),area.underFt??"");part("AreaUnder").disabled=!Object.hasOwn(area,"elevation");} // Phase 16F
        }
      part("LightFields").hidden=!m.selection.light;
      if(m.selection.light){put(part("SelBright"),m.selection.light.brightFeet);put(part("SelDim"),m.selection.light.dimFeet);part("SelLightKind").value=m.selection.light.kind;}
    }
    part("Status").textContent=m.status.text;part("Message").textContent=m.status.warning;
    // Overlapping lights: the chooser opens beside the press, kept inside the window, with the keyboard on its first light.
    const choice=MapEditor.lightChoiceMarkup(m.lightChoice),box=part("LightChoice");
    box.hidden=!choice;
    if(choice!==chosen){
      chosen=choice;box.innerHTML=choice;
      if(choice){
        const at=s.S.ui.lightChoice.client,w=box.offsetWidth||0,h=box.offsetHeight||0,vw=window.innerWidth||0,vh=window.innerHeight||0;
        box.style.left=Math.max(8,Math.min(at.x+8,vw-w-8))+"px";box.style.top=Math.max(8,Math.min(at.y+8,vh-h-8))+"px";
        const first=box.querySelector("button");if(first)first.focus();
      }
    }
    part("SaveNext").disabled=panel.busy||s.saving||!!s.alignment||!!s.recovery;
    part("SaveKeep").disabled=s.saving||!!s.alignment||!!s.recovery;
    part("Save").disabled=s.saving||!!s.alignment||!!s.recovery;part("Save").textContent=s.saving?"Saving…":"Save walls and lights";
    if(to==="tools")for(const b of part("Tools").querySelectorAll("[data-tool]"))if(b.dataset.tool===m.tool)b.focus();
  }
  // zoom, a new picture or a resized window change the screen size of handles and markers: draw again once things settle
  function later(){if(queued)return;queued=true;setTimeout(()=>{queued=false;if(dm())render();},0);}

  // the overlay: in the editor every press belongs to the tool; in play only a door marker takes a press
  const point=e=>({clientX:e.clientX,clientY:e.clientY,alt:!!e.altKey,shift:!!e.shiftKey});
  svg.addEventListener("pointerdown",e=>{
    if(!panel.session){if(e.target.closest&&e.target.closest(".door-marker"))e.stopPropagation();return;}
    if(space&&e.button===0)return; // Space held: the map underneath pans as usual
    e.stopPropagation();
    if(e.pointerType==="mouse"&&e.button!==0)return;
    e.preventDefault();
    try{svg.setPointerCapture(e.pointerId);}catch{}
    panel.dispatch({type:"down",...point(e)});
  });
  svg.addEventListener("pointermove",e=>{if(panel.session)panel.dispatch({type:"move",...point(e)});});
  for(const type of ["pointerup","pointercancel"])svg.addEventListener(type,e=>{if(panel.session)panel.dispatch({type:type==="pointercancel"&&panel.session.S.ui.box?"escape":"up",...point(e)});});
  svg.addEventListener("dblclick",e=>{if(panel.session){e.stopPropagation();panel.dispatch({type:"dblclick"});}});
  svg.addEventListener("click",e=>{
    const m=!panel.session&&e.target.closest&&e.target.closest(".door-marker");
    // Phase 3 modes: a click opens the door's card (map-cards.js); Shift+click still locks or unlocks at once
    if(m){e.stopPropagation();if(e.shiftKey)panel.lockDoor(m.dataset.door);else if(typeof MapCards==="object"&&MapCards)MapCards.open("door",m.dataset.door);else panel.toggleDoor(m.dataset.door);}
  });
  svg.addEventListener("keydown",e=>{
    const m=!panel.session&&e.target.closest&&e.target.closest(".door-marker");
    if(m&&(e.key==="Enter"||e.key===" ")){e.preventDefault();e.stopPropagation();panel.toggleDoor(m.dataset.door);}
    else if(m&&(e.key==="l"||e.key==="L")&&!e.ctrlKey&&!e.metaKey&&!e.altKey){e.preventDefault();e.stopPropagation();panel.lockDoor(m.dataset.door);}
  });

  // the panel in the Map tab
  part("RestoreDraft").onclick=()=>panel.restoreDraft();
  part("DiscardDraft").onclick=()=>panel.discardDraft();
  part("CopyDraft").onclick=()=>panel.copyDraft();
  part("CopyDrawing").onclick=()=>panel.copyDrawing();
  part("PreviousRoom").onclick=()=>panel.navigateRoom("previous");
  part("NextRoom").onclick=()=>panel.navigateRoom("next");
  part("Open").onclick=()=>panel.open();
  part("Save").onclick=()=>panel.save();
  part("SaveKeep").onclick=()=>panel.save(true);
  part("SaveNext").onclick=()=>panel.saveNext();
  part("Cancel").onclick=()=>panel.cancel();
  part("Tools").addEventListener("click",e=>{const b=e.target.closest("[data-tool]");if(b)panel.dispatch({type:"tool",tool:b.dataset.tool});});
  part("CloseChain").onclick=()=>panel.dispatch({type:"closeChain"});
  part("EndpointDiagnostics").onchange=e=>panel.dispatch({type:"endpointDiagnostics",show:!!e.target.checked});
  part("Outline").onclick=()=>panel.dispatch({type:"outline"});
  part("Undo").onclick=()=>panel.dispatch({type:"undo"});
  part("Redo").onclick=()=>panel.dispatch({type:"redo"});
  for(const kind of ["Wall","Door","Window","Light","Area"])part("Show"+kind).onchange=e=>panel.dispatch({type:"visibility",kind:kind.toLowerCase(),show:!!e.target.checked});
  part("ShowAll").onclick=()=>panel.dispatch({type:"showAll"});
  part("Snap").onchange=e=>panel.dispatch({type:"snap",mode:e.target.value});
  part("WallKind").onchange=e=>panel.dispatch({type:"wallKind",value:e.target.value});
  part("AreaKind").onchange=e=>panel.dispatch({type:"areaKind",value:e.target.value});
  part("OpeningWidth").onchange=e=>panel.dispatch({type:"openingWidth",squares:Number(e.target.value)});
  part("OpeningKind").onchange=e=>panel.dispatch({type:"openingKind",value:e.target.value});
  part("Ambient").onchange=e=>panel.dispatch({type:"ambient",value:e.target.value});
  const number=field=>field.value.trim()===""?NaN:Number(field.value);
  part("Bright").onchange=part("Dim").onchange=()=>panel.dispatch({type:"radii",brightFeet:number(part("Bright")),dimFeet:number(part("Dim"))});
  part("SelBright").onchange=part("SelDim").onchange=()=>panel.dispatch({type:"lightRadii",brightFeet:number(part("SelBright")),dimFeet:number(part("SelDim"))});
  function chooseLightKind(field,bright,dim){
    const kind=part(field).value,preset=Object.hasOwn(MapEditor.LIGHT_KINDS,kind)?MapEditor.LIGHT_KINDS[kind]:null;
    if(!preset)return; // Custom leaves the numbers alone, ready for manual editing.
    part(bright).value=String(preset.brightFeet);part(dim).value=String(preset.dimFeet);
    part(bright).onchange();
  }
  part("LightKind").onchange=()=>chooseLightKind("LightKind","Bright","Dim");
  part("SelLightKind").onchange=()=>chooseLightKind("SelLightKind","SelBright","SelDim");
  part("Locked").onchange=e=>panel.dispatch({type:"doorFlag",flag:"locked",value:!!e.target.checked});
  part("Secret").onchange=e=>panel.dispatch({type:"doorFlag",flag:"secret",value:!!e.target.checked});
  if(part("DarknessOnly"))part("DarknessOnly").onchange=e=>panel.dispatch({type:"doorFlag",flag:"darknessOnly",value:!!e.target.checked});
  if(part("ExitSealed"))part("ExitSealed").onchange=e=>panel.dispatch({type:"doorFlag",flag:"exitSealed",value:!!e.target.checked});
  part("AreaLabel").onchange=e=>panel.dispatch({type:"areaLabel",value:e.target.value});
  if(part("AreaHeight"))for(const field of ["AreaHeight","AreaRamp","AreaRampLow"])part(field).onchange=()=>panel.dispatch({type:"areaHeight",height:part("AreaHeight").value.trim(),toward:part("AreaRamp").value,lowFt:part("AreaRampLow").value.trim()});
  for(const [field,flag] of [["DifficultTerrain","difficultTerrain"],["Obscured","obscured"],["Hazard","hazard"]])part(field).onchange=e=>panel.dispatch({type:"areaFlag",flag,value:!!e.target.checked});
  for(const [field,kind,flag] of [["BulkSight","wall","blocksSight"],["BulkMovement","wall","blocksMovement"],["BulkDifficult","area","difficultTerrain"],["BulkObscured","area","obscured"],["BulkHazard","area","hazard"],["BulkLocked","door","locked"],["BulkSecret","door","secret"],["BulkExitSealed","door","exitSealed"]])part(field).onchange=e=>panel.dispatch({type:"bulkFlag",kind,flag,value:!!e.target.checked});
  for(const [field,kind] of [["BulkWallKind","wall"],["BulkLightKind","light"]])part(field).onchange=e=>panel.dispatch({type:"bulkPreset",kind,value:e.target.value});
  part("StopsSight").onchange=e=>panel.dispatch({type:"wallFlag",flag:"blocksSight",value:!!e.target.checked});
  if(part("WallHeight"))part("WallHeight").onchange=e=>panel.dispatch({type:"wallHeight",height:e.target.value.trim()}); // Phase 16D
  if(part("AreaUnder"))part("AreaUnder").onchange=e=>panel.dispatch({type:"areaLevel",underFt:e.target.value.trim()}); // Phase 16F
  if(part("WallLevel"))part("WallLevel").onchange=e=>panel.dispatch({type:"wallLevel",levelId:e.target.value}); // Phase 16F
  part("StopsMovement").onchange=e=>panel.dispatch({type:"wallFlag",flag:"blocksMovement",value:!!e.target.checked});
  part("OneWay").onchange=e=>panel.dispatch({type:"oneWay",value:!!e.target.checked});
  part("Selection").addEventListener("click",e=>{
    const b=e.target.closest("[data-action]");
    if(b)panel.dispatch(b.dataset.action==="convert"?{type:"convert",kind:b.dataset.kind}:{type:b.dataset.action});
  });

  const findItem=()=>panel.dispatch({type:"find",value:part("FindItem").value});
  part("FindButton").onclick=findItem;
  part("FindItem").addEventListener("keydown",e=>{
    if(e.key==="Enter"){e.preventDefault();e.stopPropagation();findItem();}
  });

  // a line of the room check: select what it is about
  part("CheckRows").addEventListener("click",e=>{
    const b=e.target.closest&&e.target.closest("[data-row]"),found=b&&panel.session?panel.check(env()):null;
    const ev=found&&MapEditor.checkPick(found.rows[Number(b.dataset.row)]);
    if(ev)panel.dispatch(ev);
  });

  // the overlapping-lights chooser: a light, or Cancel; the arrow keys, Home and End move between them (and never nudge the selection), Escape closes it
  part("LightChoice").addEventListener("click",e=>{
    const b=e.target.closest&&e.target.closest("button");
    if(!b||!panel.session)return;
    panel.dispatch(b.dataset.light!==undefined?{type:"chooseLight",id:b.dataset.light}:{type:"escape"});
  });
  part("LightChoice").addEventListener("keydown",e=>{
    if(e.key==="Escape"){e.preventDefault();e.stopPropagation();panel.dispatch({type:"escape"});return;}
    const items=[...part("LightChoice").querySelectorAll("button")],i=items.indexOf(document.activeElement);
    const to={ArrowDown:i+1,ArrowRight:i+1,ArrowUp:i<0?items.length-1:i-1,ArrowLeft:i<0?items.length-1:i-1,Home:0,End:items.length-1}[e.key];
    if(to===undefined||!items.length)return;
    e.preventDefault();e.stopPropagation(); // the arrow keys would otherwise nudge the selection
    items[(to+items.length)%items.length].focus();
  });

  // the keyboard: tool letters, undo and redo, Delete, Escape and the arrow keys, but never while typing in a field
  document.addEventListener("keydown",e=>{
    if(!panel.session)return;
    if(dm()&&(e.ctrlKey||e.metaKey)&&!e.altKey&&!e.shiftKey&&String(e.key).toLowerCase()==="s"){
      e.preventDefault();panel.save(true);return;
    }
    const at=document.activeElement,tag=at&&at.tagName||"",typing=/INPUT|TEXTAREA|SELECT/.test(tag);
    if($("#sheet")&&!$("#sheet").hidden)return;
    if(e.key===" "){if(!typing&&tag!=="BUTTON"){space=true;e.preventDefault();}return;}
    if(e.key==="Alt"){e.preventDefault();return;} // Alt only switches snapping off; it must not open the browser's menu
    if(typing&&e.key!=="Escape")return;
    const ev=MapEditor.keyEvent(e.key,{ctrl:e.ctrlKey||e.metaKey,shift:e.shiftKey,alt:e.altKey});
    if(!ev||ev.type==="finishArea"&&panel.session.S.ui.tool!=="area")return;
    e.preventDefault();panel.dispatch(ev);
  });
  document.addEventListener("keyup",e=>{
    if(e.key===" ")space=false;
    if(e.key==="Alt"&&panel.session)e.preventDefault();
  });
  if(typeof window==="object"&&window.addEventListener){
    window.addEventListener("blur",()=>{space=false;});
    window.addEventListener("resize",later);
    window.addEventListener("beforeunload",e=>{if(panel.dirty()){e.preventDefault();e.returnValue="";}}); // closing the page asks too
  }
  $("#stage").addEventListener("wheel",later);
  $("#stage").addEventListener("pointerup",later);
  $("#map").addEventListener("load",later);
  $("#map").addEventListener("error",later);
  render();
})();
