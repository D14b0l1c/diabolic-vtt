"use strict";
(function(root,factory){
  if(typeof module==="object"&&module.exports)module.exports=factory(require("../engine/vision"),require("../engine/map-configuration"),()=>require("./map-editor-shapes").terrain);
  else root.MapEditorCore=factory(()=>root.Vision,null,()=>root.MapEditorShapes.terrain);
})(typeof globalThis==="object"?globalThis:this,function(visionSource,MapConfiguration,terrainSource){
  const LIMIT=100, kinds={wall:"walls",door:"doors",window:"windows",light:"lights"};
  const engine=()=>typeof visionSource==="function"?visionSource():visionSource;
  const copy=x=>JSON.parse(JSON.stringify(x));
  function freeze(x){if(x&&typeof x==="object"&&!Object.isFrozen(x)){Object.values(x).forEach(freeze);Object.freeze(x);}return x;}
  function number(n,min,max,label){if(typeof n!=="number"||!Number.isFinite(n)||n<min||n>max)throw new RangeError("Invalid "+label);return n;}
  function point(p){if(!p)throw new TypeError("Point required");return {x:number(p.x,0,1,"x"),y:number(p.y,0,1,"y")};}
  function segment(a,b){a=point(a);b=point(b);if(a.x===b.x&&a.y===b.y)throw new RangeError("Zero-length segment");return {a,b};}
  function light(position,brightFeet,dimFeet){return {position:point(position),brightFeet:number(brightFeet,0,100000,"bright radius"),dimFeet:number(dimFeet,brightFeet,100000,"dim radius")};}
  function state(envelope){
    const e=copy(envelope);
    if(e.version!==1)throw new RangeError("Unsupported map configuration version");
    if(engine())e.vision=engine().validateConfig(e.vision);
    const seen=new Set();
    for(const kind of ["door","light"]){
      const ids=e[kind+"Ids"];
      if(!Array.isArray(ids)||ids.length!==e.vision[kinds[kind]].length)throw new TypeError("Missing "+kind+" ids");
      for(const id of ids){if(typeof id!=="string"||!/^[a-z0-9][a-z0-9-]{0,59}$/.test(id)||seen.has(id))throw new TypeError("Invalid or duplicate id");seen.add(id);}
    }
    const terrain=e.terrain===undefined?[]:terrainSource().validate(e.terrain);
    return freeze({vision:e.vision,doorIds:e.doorIds,lightIds:e.lightIds,...(e.grid?{grid:e.grid}:{}),...(terrain.length?{terrain}:{})});
  }
  function create(envelope){
    const current=state(envelope);
    return freeze({map:envelope.map,current,past:[],future:[],nextId:1});
  }
  // Every successful edit is one undo step. IDs are never recycled on undo
  // or on a new branch of history. References use current indices or IDs.
  // Mirror vision-runtime obscuredConfig: every obscured polygon edge is a sight-only wall.
  function effectiveVision(cur){
    const edges=(cur.terrain||[]).filter(a=>a.obscured).flatMap(({points})=>points.map((a,i)=>({a,b:points[(i+1)%points.length],blocksMovement:false})));
    return edges.length?{...cur.vision,walls:cur.vision.walls.concat(edges)}:cur.vision;
  }
  function edit(doc,fn){
    const next=copy(doc.current);let serial=doc.nextId;
    const fresh=kind=>{let id;do{id=kind+"-"+serial++;}while(next.doorIds.includes(id)||next.lightIds.includes(id));return id;};
    fn(next,fresh);
    if(next.terrain){next.terrain=terrainSource().validate(next.terrain);if(!next.terrain.length)delete next.terrain;}
    if(engine())engine().validateConfig(effectiveVision(next));
    return freeze({map:doc.map,current:freeze(next),past:[...doc.past,doc.current].slice(-LIMIT),future:[],nextId:serial});
  }
  // A recovered drawing is one validated edit of the freshly loaded setup.
  function restoreDraft(doc,envelope,nextId){
    if(envelope.map!==doc.map)throw new RangeError("Draft belongs to another room.");
    const recovered=state(envelope);
    number(nextId,1,Number.MAX_SAFE_INTEGER,"draft ID counter");
    if(!Number.isSafeInteger(nextId))throw new RangeError("Invalid draft ID counter.");
    const next=edit(doc,s=>{
      s.vision=copy(recovered.vision);s.doorIds=copy(recovered.doorIds);s.lightIds=copy(recovered.lightIds);
      if(recovered.terrain)s.terrain=copy(recovered.terrain);else delete s.terrain;
    });
    return freeze({...next,nextId:Math.max(next.nextId,nextId)});
  }
  function refOf(s,ref){
    if(!ref||!Object.hasOwn(kinds,ref.kind))throw new TypeError("Unknown element kind");
    const list=s.vision[kinds[ref.kind]];
    const index=typeof ref.id==="string"&&["door","light"].includes(ref.kind)?s[ref.kind+"Ids"].indexOf(ref.id):ref.index;
    if(!Number.isInteger(index)||index<0||index>=list.length)throw new RangeError("Unknown element");
    return {kind:ref.kind,index,list,item:list[index]};
  }
  function segmentRef(s,ref){const r=refOf(s,ref);if(r.kind==="light")throw new TypeError("Segment required");return r;}
  function append(s,kind,item,fresh){
    s.vision[kinds[kind]].push(item);
    if(kind==="door"||kind==="light")s[kind+"Ids"].push(fresh(kind));
  }
  function erase(s,r){r.list.splice(r.index,1);if(r.kind==="door"||r.kind==="light")s[r.kind+"Ids"].splice(r.index,1);}
  function newLine(kind,a,b,flags){
    const item=segment(a,b);
    if(kind==="door")return {...item,state:"closed"};
    if(kind==="wall")for(const k of ["blocksSight","blocksMovement"])if(flags?.[k]===false)item[k]=false;
    return item;
  }
  function addSegment(doc,kind,a,b,flags){
    if(!Object.hasOwn(kinds,kind)||kind==="light")throw new TypeError("Unknown segment kind");
    const item=newLine(kind,a,b,flags);
    return edit(doc,(s,fresh)=>append(s,kind,item,fresh));
  }
  // Several lines of one kind as ONE undo step (a whole room). An empty list leaves the document as it is.
  function addSegments(doc,kind,segments,flags){
    if(!Object.hasOwn(kinds,kind)||kind==="light")throw new TypeError("Unknown segment kind");
    if(!Array.isArray(segments))throw new TypeError("Segments must be an array");
    const items=Array.from(segments,s=>{if(!s)throw new TypeError("Segment required");return newLine(kind,s.a,s.b,flags);});
    if(!items.length)return doc;
    return edit(doc,(s,fresh)=>{for(const item of items)append(s,kind,item,fresh);});
  }
  function addLight(doc,position,brightFeet,dimFeet){const item=light(position,brightFeet,dimFeet);return edit(doc,(s,fresh)=>append(s,"light",item,fresh));}
  function moveEndpoint(doc,ref,end,p){
    if(end!=="a"&&end!=="b")throw new TypeError("Endpoint must be a or b");
    return edit(doc,s=>{const r=segmentRef(s,ref),next=segment(end==="a"?p:r.item.a,end==="b"?p:r.item.b);r.list[r.index]={...r.item,...next};});
  }
  function moveSegment(doc,ref,{dx,dy}){
    number(dx,-1,1,"dx");number(dy,-1,1,"dy");
    return edit(doc,s=>{const r=segmentRef(s,ref),shift=p=>({x:p.x+dx,y:p.y+dy});r.list[r.index]={...r.item,...segment(shift(r.item.a),shift(r.item.b))};});
  }
  function moveLight(doc,ref,p){return edit(doc,s=>{const r=refOf(s,ref);if(r.kind!=="light")throw new TypeError("Light required");r.list[r.index]={...r.item,position:point(p)};});}
  function areaAt(doc,index){
    const area=doc.current.terrain?.[index];
    if(!Number.isInteger(index)||!area)throw new RangeError("Unknown terrain area.");
    return area;
  }
  function addArea(doc,points,properties={difficultTerrain:true,obscured:false,hazard:false}){
    const {difficultTerrain,obscured,hazard,label,elevation,slope}=properties;
    return edit(doc,s=>{(s.terrain??=[]).push({points,difficultTerrain,obscured,hazard,...(label===undefined?{}:{label}),
      ...(elevation===undefined?{}:{elevation}),...(slope===undefined?{}:{slope:{...slope}})});});
  }
  // An area's height (Phase 16A): {elevation} for flat ground, {slope:{toward,fromFt,toFt}} for stairs or a ramp, null for none.
  function setAreaHeight(doc,index,height){
    const before=areaAt(doc,index),next={...before};
    delete next.elevation;delete next.slope;
    if(height&&Object.hasOwn(height,"elevation"))next.elevation=height.elevation;
    else if(height&&height.slope)next.slope={...height.slope};
    if(!Object.hasOwn(next,"elevation")){delete next.underFt;delete next.levelId;} // Phase 16F: only flat ground is a level surface
    const validated=terrainSource().validate([next])[0];
    if(JSON.stringify(before)===JSON.stringify(validated))return doc;
    return edit(doc,s=>{s.terrain[index]=validated;});
  }
  function changeArea(doc,index,patch){
    const before=areaAt(doc,index),next={...before,...patch};
    const validated=terrainSource().validate([next])[0];
    if(JSON.stringify(before)===JSON.stringify(validated))return doc;
    return edit(doc,s=>{s.terrain[index]=validated;});
  }
  function moveArea(doc,index,{dx,dy}){
    const points=areaAt(doc,index).points;
    number(dx,-1,1,"dx");number(dy,-1,1,"dy");
    const bounded=(k,d)=>Math.min(1-Math.max(...points.map(p=>p[k])),Math.max(-Math.min(...points.map(p=>p[k])),d));
    const x=bounded("x",dx),y=bounded("y",dy);
    return changeArea(doc,index,{points:points.map(p=>({x:Math.max(0,Math.min(1,p.x+x)),y:Math.max(0,Math.min(1,p.y+y))}))});
  }
  // Copy the entire shape with one bounded translation and one history entry.
  function duplicate(doc,ref,{dx,dy}){
    if(ref.kind==="door")throw new RangeError("Doors cannot be duplicated.");
    number(dx,0,1,"dx");number(dy,0,1,"dy");
    const item=ref.kind==="area"?areaAt(doc,ref.index):refOf(doc.current,ref).item;
    const points=ref.kind==="area"?item.points:ref.kind==="light"?[item.position]:[item.a,item.b];
    const x=Math.min(dx,1-Math.max(...points.map(p=>p.x))),y=Math.min(dy,1-Math.max(...points.map(p=>p.y)));
    const shift=p=>({x:Math.min(1,p.x+x),y:Math.min(1,p.y+y)});
    return edit(doc,(s,fresh)=>{
      if(ref.kind==="area")(s.terrain??=[]).push({...item,points:item.points.map(shift)});
      else append(s,ref.kind,ref.kind==="light"?{...item,position:shift(item.position)}:{...item,a:shift(item.a),b:shift(item.b)},fresh);
    });
  }
  function groupItems(doc,refs){
    const seen=new Set();
    return refs.map(ref=>{
      const r=ref.kind==="area"?{kind:"area",index:ref.index,item:areaAt(doc,ref.index)}:refOf(doc.current,ref);
      const key=r.kind+":"+r.index;
      if(seen.has(key))throw new RangeError("Duplicate group item.");
      seen.add(key);return r;
    });
  }
  // Validate the entire proposed group before committing one history entry.
  function setGroupProperties(doc,refs,kind,patch){
    const items=groupItems(doc,refs);
    const allowed={wall:["blocksSight","blocksMovement"],area:["difficultTerrain","obscured","hazard"],door:["locked","secret","exitSealed","darknessOnly"],light:["brightFeet","dimFeet"]};
    if(!Object.hasOwn(allowed,kind)||!items.length||items.some(r=>r.kind!==kind)||!Object.keys(patch).length||Object.keys(patch).some(k=>!allowed[kind].includes(k)))throw new TypeError("Invalid group properties.");
    if(kind==="light"){
      number(patch.brightFeet,0,100000,"bright radius");number(patch.dimFeet,patch.brightFeet,100000,"dim radius");
    }else if(Object.values(patch).some(v=>typeof v!=="boolean"))throw new TypeError("Group properties must be on or off.");
    const changed=items.map(r=>{
      const next={...r.item};
      for(const [k,v] of Object.entries(patch)){
        if(kind==="wall"){if(v)delete next[k];else next[k]=false;}
        else if(kind==="door"){if(v)next[k]=true;else delete next[k];}
        else next[k]=v;
      }
      if(kind==="wall"&&next.blocksSight===false&&next.blocksMovement===false)throw new RangeError("A wall must stop sight or movement.");
      if(kind==="door"&&patch.secret===true&&next.state!=="closed")throw new RangeError("Close this door before making it secret");
      return {...r,next};
    });
    if(changed.every(r=>JSON.stringify(r.item)===JSON.stringify(r.next)))return doc;
    return edit(doc,s=>{for(const {kind,index,next} of changed){
      if(kind==="area")s.terrain[index]=next;else s.vision[kinds[kind]][index]=next;
    }});
  }
  function duplicateGroup(doc,refs,{dx,dy}){
    number(dx,0,1,"dx");number(dy,0,1,"dy");
    const items=groupItems(doc,refs).filter(r=>r.kind!=="door");
    if(!items.length)return doc;
    const points=items.flatMap(({item})=>item.points||(item.position?[item.position]:[item.a,item.b]));
    const x=Math.min(dx,1-Math.max(...points.map(p=>p.x))),y=Math.min(dy,1-Math.max(...points.map(p=>p.y)));
    const shift=p=>({x:Math.min(1,p.x+x),y:Math.min(1,p.y+y)});
    return edit(doc,(s,fresh)=>{
      for(const {kind,item} of items){
        if(kind==="area")(s.terrain??=[]).push({...item,points:item.points.map(shift)});
        else append(s,kind,kind==="light"?{...item,position:shift(item.position)}:{...item,a:shift(item.a),b:shift(item.b)},fresh);
      }
    });
  }
  function moveGroup(doc,refs,{dx,dy}){
    number(dx,-1,1,"dx");number(dy,-1,1,"dy");
    const items=groupItems(doc,refs);
    if(!items.length)return doc;
    const points=items.flatMap(({item})=>item.points||(item.position?[item.position]:[item.a,item.b]));
    const bound=(k,d)=>Math.min(1-Math.max(...points.map(p=>p[k])),Math.max(-Math.min(...points.map(p=>p[k])),d));
    const x=bound("x",dx),y=bound("y",dy);
    if(!x&&!y)return doc;
    const shift=p=>({x:Math.max(0,Math.min(1,p.x+x)),y:Math.max(0,Math.min(1,p.y+y))});
    return edit(doc,s=>{
      for(const {kind,index,item} of items){
        if(kind==="area")s.terrain[index]={...item,points:item.points.map(shift)};
        else s.vision[kinds[kind]][index]=kind==="light"?{...item,position:shift(item.position)}:{...item,a:shift(item.a),b:shift(item.b)};
      }
    });
  }
  function removeGroup(doc,refs){
    const items=groupItems(doc,refs);
    if(!items.length)return doc;
    return edit(doc,s=>{
      for(const r of items.sort((a,b)=>b.index-a.index)){
        if(r.kind==="area")s.terrain.splice(r.index,1);
        else erase(s,{...r,list:s.vision[kinds[r.kind]]});
      }
    });
  }
  function moveCorner(doc,index,corner,p){
    const points=areaAt(doc,index).points.slice();
    if(!Number.isInteger(corner)||corner<0||corner>=points.length)throw new RangeError("Unknown terrain corner.");
    points[corner]=p;
    return changeArea(doc,index,{points});
  }
  function remove(doc,ref){
    if(ref.kind==="area"){areaAt(doc,ref.index);return edit(doc,s=>s.terrain.splice(ref.index,1));}
    return edit(doc,s=>erase(s,refOf(s,ref)));
  }
  const doorRef=(s,indexOrId)=>refOf(s,{kind:"door",...(typeof indexOrId==="string"?{id:indexOrId}:{index:indexOrId})});
  function setDoorState(doc,indexOrId,value){
    if(!["open","closed"].includes(value))throw new TypeError("Door must be open or closed");
    // An opened door is no longer secret: everybody can see the way through.
    return edit(doc,s=>{const r=doorRef(s,indexOrId),{secret,darknessOnly,...item}=r.item;r.list[r.index]={...(value==="open"?item:r.item),state:value};});
  }
  // flag: "locked" or "secret". Stored only when true. A door has to be closed to be made secret.
  function setDoorFlag(doc,indexOrId,flag,value){
    if(!["locked","secret","exitSealed","darknessOnly"].includes(flag))throw new TypeError("Unknown door setting");
    if(typeof value!=="boolean")throw new TypeError("Door setting must be on or off");
    return edit(doc,s=>{
      const r=doorRef(s,indexOrId),{[flag]:was,...item}=r.item;
      if(flag==="secret"&&value&&r.item.state!=="closed")throw new RangeError("Close this door before making it secret");
      r.list[r.index]=value?{...item,[flag]:true}:item;
    });
  }
  // A one-way wall blocks sight and light from one side only: blocks is "left" or "right" of the way from a to b, as
  // engine/one-way.js reads it. Stored only on a one-way wall. A wall made one-way blocks from its left until it is flipped.
  function setOneWay(doc,index,value){
    if(typeof value!=="boolean")throw new TypeError("One-way must be on or off");
    return edit(doc,s=>{const r=refOf(s,{kind:"wall",index}),{blocks,...item}=r.item;r.list[r.index]=value?{...item,blocks:blocks||"left"}:item;});
  }
  // Wall properties default to true; only false is stored, as in the engine.
  function setWallFlag(doc,index,flag,value){
    if(!["blocksSight","blocksMovement"].includes(flag))throw new TypeError("Unknown wall setting");
    if(typeof value!=="boolean")throw new TypeError("Wall setting must be on or off");
    const wall=refOf(doc.current,{kind:"wall",index}).item;
    if((wall[flag]!==false)===value)return doc;
    if(!value&&wall[flag==="blocksSight"?"blocksMovement":"blocksSight"]===false)throw new RangeError("A wall must stop sight or movement.");
    return edit(doc,s=>{
      const r=refOf(s,{kind:"wall",index}),{[flag]:was,...item}=r.item;
      r.list[r.index]=value?item:{...item,[flag]:false};
    });
  }
  // ----- Phase 16F: level surfaces and walls on them -----
  // An area's underside (a bridge, a balcony): whole feet below its top, or null for solid ground. A new level surface gets
  // the first free level id ("level-1", "level-2", ...); it keeps it while it stays a level surface. Taking the underside off
  // also takes the walls that stood on it back to the ground below.
  function setAreaLevel(doc,index,underFt){
    const before=areaAt(doc,index),next={...before};
    if(underFt===null||underFt===undefined){
      if(!Object.hasOwn(before,"underFt"))return doc;
      delete next.underFt;delete next.levelId;
    }else{
      if(!Object.hasOwn(before,"elevation"))throw new RangeError("A level surface is flat: give it a height first, not a ramp.");
      next.underFt=underFt;
      if(!next.levelId){const used=new Set((doc.current.terrain||[]).map(a=>a.levelId));let n=1;while(used.has("level-"+n))n++;next.levelId="level-"+n;}
    }
    const validated=terrainSource().validate([next])[0];
    if(JSON.stringify(before)===JSON.stringify(validated))return doc;
    const gone=before.levelId&&!validated.levelId?before.levelId:null;
    return edit(doc,s=>{s.terrain[index]=validated;if(gone)s.vision.walls=s.vision.walls.map(w=>w.onLevel===gone?(({onLevel,...rest})=>rest)(w):w);});
  }
  // A wall standing on a level surface (its level id), or null for one on the ground below.
  function setWallLevel(doc,index,levelId){
    const wall=refOf(doc.current,{kind:"wall",index}).item;
    if(levelId===null||levelId===undefined||levelId===""){if(!Object.hasOwn(wall,"onLevel"))return doc;}
    else{
      if(!(doc.current.terrain||[]).some(a=>a.levelId===levelId))throw new RangeError("No level surface has that level id.");
      if(wall.blocks)throw new RangeError("A one-way wall cannot stand on a level.");
      if(wall.onLevel===levelId)return doc;
    }
    return edit(doc,s=>{const r=refOf(s,{kind:"wall",index}),{onLevel:was,...item}=r.item;r.list[r.index]=levelId?{...item,onLevel:levelId}:item;});
  }
  // ----- end Phase 16F -----
  // A wall's height (Phase 16D): whole feet from 1 to 500 above the ground under it, or null for a full-height wall (stored
  // only when set). A one-way wall is always full height.
  function setWallHeight(doc,index,height){
    const wall=refOf(doc.current,{kind:"wall",index}).item;
    if(height===null||height===undefined){if(!Object.hasOwn(wall,"height"))return doc;}
    else{
      if(!Number.isInteger(height)||height<1||height>500)throw new RangeError("A wall height is a whole number of feet from 1 to 500.");
      if(wall.blocks)throw new RangeError("A one-way wall is always full height.");
      if(wall.height===height)return doc;
    }
    return edit(doc,s=>{const r=refOf(s,{kind:"wall",index}),{height:was,...item}=r.item;r.list[r.index]=height==null?item:{...item,height};});
  }
  function flipOneWay(doc,index){
    return edit(doc,s=>{
      const r=refOf(s,{kind:"wall",index});
      if(!r.item.blocks)throw new RangeError("This wall is not one-way");
      r.list[r.index]={...r.item,blocks:r.item.blocks==="left"?"right":"left"};
    });
  }
  function setAmbient(doc,value){if(!["bright","dim","dark"].includes(value))throw new TypeError("Invalid ambient");return edit(doc,s=>{s.vision.ambient=value;});}
  function convertSegment(doc,ref,kind){
    if(!Object.hasOwn(kinds,kind)||kind==="light")throw new TypeError("Unknown segment kind");
    return edit(doc,(s,fresh)=>{const r=segmentRef(s,ref);if(r.kind===kind)return;const item=segment(r.item.a,r.item.b);erase(s,r);append(s,kind,kind==="door"?{...item,state:"closed"}:item,fresh);});
  }
  // Split at a fraction strictly inside the segment. Both pieces retain
  // kind and state; the first door keeps its ID, the second gets a new ID.
  // Two splits followed by convertSegment create a wall-door-wall opening.
  // Compute every cut against the original geometry, in picture pixels.
  function splitAtCrossings(doc,refs,grid,minPx){
    const w=number(grid.width,1,100000,"picture width"),h=number(grid.height,1,100000,"picture height");
    number(minPx,0,Number.MAX_VALUE,"minimum piece length");
    const eps=1e-7,sub=(a,b)=>({x:a.x-b.x,y:a.y-b.y}),cross=(a,b)=>a.x*b.y-a.y*b.x,dot=(a,b)=>a.x*b.x+a.y*b.y;
    const px=p=>({x:p.x*w,y:p.y*h});
    const selected=groupItems(doc,refs),keys=new Set(selected.filter(r=>r.kind==="wall"||r.kind==="window").map(r=>r.kind+":"+r.index));
    const lines=["wall","window","door"].flatMap(kind=>doc.current.vision[kinds[kind]].map((item,index)=>({kind,index,item})));
    const plans=new Map();
    for(const r of lines){
      const key=r.kind+":"+r.index;
      if(!keys.has(key))continue;
      const a=px(r.item.a),d=sub(px(r.item.b),a),len=Math.hypot(d.x,d.y),unit={x:d.x/len,y:d.y/len},cuts=[];
      const add=t=>{if(t>eps&&t<len-eps)cuts.push(t);};
      for(const other of lines){
        if(other===r)continue;
        const b=px(other.item.a),v=sub(px(other.item.b),b),offset=sub(b,a),vlen=Math.hypot(v.x,v.y);
        const denom=cross(unit,v);
        if(Math.abs(denom)<=eps*vlen){
          if(Math.abs(cross(unit,offset))<=eps){add(dot(offset,unit));add(dot(sub(px(other.item.b),a),unit));}
        }else{
          const t=cross(offset,v)/denom,u=cross(offset,unit)/denom;
          if(u>=-eps/vlen&&u<=1+eps/vlen)add(t);
        }
      }
      const accepted=[0],minimum=Math.max(minPx,eps);
      for(const t of cuts.sort((a,b)=>a-b)){
        if(t-accepted.at(-1)>=minimum&&len-t>=minimum)accepted.push(t);
      }
      if(accepted.length===1)continue;
      accepted.push(len);
      const at=t=>t===0?r.item.a:t===len?r.item.b:{x:Math.max(0,Math.min(1,(a.x+unit.x*t)/w)),y:Math.max(0,Math.min(1,(a.y+unit.y*t)/h))};
      plans.set(key,accepted.slice(1).map((t,i)=>({...r.item,a:at(accepted[i]),b:at(t)})));
    }
    if(!plans.size)return {doc,refs};
    const resultRefs=[];
    const next=edit(doc,s=>{
      for(const kind of ["wall","window"]){
        const out=[];
        for(const [index,item] of s.vision[kinds[kind]].entries()){
          const key=kind+":"+index,pieces=plans.get(key)||[item];
          if(keys.has(key))for(let i=0;i<pieces.length;i++)resultRefs.push({kind,index:out.length+i});
          out.push(...pieces);
        }
        s.vision[kinds[kind]]=out;
      }
    });
    for(const r of refs)if(r.kind!=="wall"&&r.kind!=="window")resultRefs.push(r);
    return {doc:next,refs:resultRefs};
  }
  // Join exactly one pair of distinct selected wall ends, without changing wall direction.
  function joinEndpoints(doc,refs,grid,minPx){
    const w=number(grid.width,1,100000,"picture width"),h=number(grid.height,1,100000,"picture height");
    const square=number(grid.squareSizePx,Number.MIN_VALUE,100000,"square size");
    number(minPx,0,Number.MAX_VALUE,"minimum wall length");
    const selected=groupItems(doc,refs);
    if(selected.length<2||selected.some(r=>r.kind!=="wall"))throw new RangeError("Select at least two walls only.");
    const distance=(a,b)=>Math.hypot((a.x-b.x)*w,(a.y-b.y)*h);
    const eps=1e-7,ends=selected.flatMap(r=>["a","b"].map(end=>({r,end,p:r.item[end]})));
    let pair=null;
    for(let i=0;i<ends.length;i++)for(let j=i+1;j<ends.length;j++){
      const a=ends[i],b=ends[j];
      if(a.r.index===b.r.index)continue;
      const d=distance(a.p,b.p);
      if(d<=eps||d>square+eps)continue;
      if(pair)throw new RangeError("More than one pair of wall ends is within one square.");
      pair=[a,b];
    }
    if(!pair)throw new RangeError("No distinct pair of wall ends is within one square.");
    const [a,b]=pair,mid={x:(a.p.x+b.p.x)/2,y:(a.p.y+b.p.y)/2};
    // Protect opening ends even when the opening is hidden or unselected:
    // neither moving endpoint may touch or pass through one on its way to the midpoint.
    const onJoin=p=>{
      const dx=(b.p.x-a.p.x)*w,dy=(b.p.y-a.p.y)*h;
      const x=(p.x-a.p.x)*w,y=(p.y-a.p.y)*h,len=Math.hypot(dx,dy);
      const t=(x*dx+y*dy)/len;
      return Math.abs(x*dy-y*dx)<=eps*len&&t>=-eps&&t<=len+eps;
    };
    if([...doc.current.vision.doors,...doc.current.vision.windows].some(s=>onJoin(s.a)||onJoin(s.b)))
      throw new RangeError("A door or window end is in the way of this join.");
    for(const e of pair){
      const other=e.r.item[e.end==="a"?"b":"a"],len=distance(mid,other);
      if(len<=eps||len+eps<minPx)throw new RangeError("Joining would make a wall shorter than the minimum length.");
    }
    return edit(doc,s=>{
      for(const e of pair)s.vision.walls[e.r.index][e.end]=mid;
    });
  }
  function splitSegment(doc,ref,t){
    number(t,0,1,"split fraction");if(t===0||t===1)throw new RangeError("Split must be inside segment");
    return edit(doc,(s,fresh)=>{const r=segmentRef(s,ref),{a,b}=r.item,p={x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t};
      r.list.splice(r.index,1,{...r.item,...segment(a,p)},{...r.item,...segment(p,b)});
      if(r.kind==="door")s.doorIds.splice(r.index+1,0,fresh("door"));
    });
  }
  function undo(doc){
    if(!doc.past.length)return doc;
    return freeze({...doc,current:doc.past.at(-1),past:doc.past.slice(0,-1),future:[doc.current,...doc.future].slice(0,LIMIT)});
  }
  function redo(doc){
    if(!doc.future.length)return doc;
    return freeze({...doc,current:doc.future[0],past:[...doc.past,doc.current].slice(-LIMIT),future:doc.future.slice(1)});
  }
  function sizeOf(picture){return {width:number(picture.width,1,100000,"picture width"),height:number(picture.height,1,100000,"picture height")};}
  function endpoints(doc){
    const out=[];
    for(const kind of ["wall","door","window"])doc.current.vision[kinds[kind]].forEach((s,index)=>{for(const end of ["a","b"])out.push({kind,index,end,point:s[end]});});
    return out;
  }
  function snap(p,grid,mode="crossing",options={}){
    p=point(p);
    const {width,height}=sizeOf(grid);
    let endpoint=null;
    if(options.doc){
      const tolerance=number(options.tolerancePx??0,0,100000,"snap tolerance");
      let best=null;
      for(const e of endpoints(options.doc)){
        const d=Math.hypot((p.x-e.point.x)*width,(p.y-e.point.y)*height);
        if(d<=tolerance&&(!best||d<best.d))best={d,point:e.point};
      }
      if(best)endpoint=best.point;
    }
    if(mode==="none")return endpoint?{...endpoint}:p;
    if(!["crossing","centre","half"].includes(mode))throw new TypeError("Unknown snap mode");
    const size=number(grid.squareSizePx??width/grid.squaresAcross,Number.MIN_VALUE,100000,"square size");
    const ox=number(grid.offsetXPx??0,0,size,"x offset"),oy=number(grid.offsetYPx??0,0,size,"y offset");
    if(ox===size||oy===size)throw new RangeError("Grid offsets must be smaller than a square");
    const step=mode==="half"?size/2:size,phase=mode==="centre"?size/2:0;
    function axis(v,limit,offset,joined){
      const origin=offset+phase,min=Math.ceil(-origin/step),max=Math.floor((limit-origin)/step);
      const pixel=v*limit;
      const n=Math.min(max,Math.max(min,Math.round((pixel-origin)/step)));
      const lattice=max>=min?Math.max(0,Math.min(limit,origin+n*step)):null;
      const edge=pixel<=limit/2?0:limit,edgeDistance=Math.abs(pixel-edge);
      // The picture boundary is an additional snap target, even when the
      // final square is incomplete. Exact edge clicks stay on that edge.
      if(edgeDistance<=size/2&&(edgeDistance===0||lattice===null||edgeDistance<Math.abs(pixel-lattice)))
        return edge/limit;
      if(joined!==undefined)return joined;
      if(lattice===null)return edge/limit;
      return lattice/limit;
    }
    const snapped={x:axis(p.x,width,ox,endpoint?.x),y:axis(p.y,height,oy,endpoint?.y)};
    // Preserve endpoint and grid joins, including the picture edge.
    // A wall body is only a fallback when neither is within reach.
    if(!options.wallBodies||!options.doc||endpoint)return snapped;
    const tolerance=options.tolerancePx??0;
    const distance=q=>Math.hypot((p.x-q.x)*width,(p.y-q.y)*height);
    if(distance(snapped)<=tolerance)return snapped;
    let best=null;
    options.doc.current.vision.walls.forEach((s,index)=>{
      if(options.excludeWall===index)return;
      const dx=(s.b.x-s.a.x)*width,dy=(s.b.y-s.a.y)*height;
      const t=((p.x-s.a.x)*width*dx+(p.y-s.a.y)*height*dy)/(dx*dx+dy*dy);
      if(t<=0||t>=1)return; // endpoints already had their chance
      const q={x:s.a.x+(s.b.x-s.a.x)*t,y:s.a.y+(s.b.y-s.a.y)*t},d=distance(q);
      if(d<=tolerance&&(!best||d<best.d))best={point:q,d};
    });
    return best?best.point:snapped;
  }
  // Distances are measured in picture pixels, not normalized coordinates.
  // Nearest candidate wins; at equal distance prefer endpoint over light
  // over segment body. IDs are included for doors and lights.
  function hitTest(doc,p,tolerancePx,pictureSize,visible=()=>true){
    p=point(p);const {width,height}=sizeOf(pictureSize);
    number(tolerancePx,0,100000,"hit tolerance");
    const xy=q=>({x:q.x*width,y:q.y*height}),q=xy(p);
    let best=null;
    function candidate(kind,index,part,pos,rank){
      if(!visible(kind))return;
      const r=xy(pos),distancePx=Math.hypot(q.x-r.x,q.y-r.y);
      if(distancePx<=tolerancePx&&(!best||distancePx<best.distancePx-1e-9||(Math.abs(distancePx-best.distancePx)<=1e-9&&rank<best.rank))){
        best={kind,index,part,point:{...pos},distancePx,rank};
        if(kind==="door"||kind==="light")best.id=doc.current[kind+"Ids"][index];
      }
    }
    for(const e of endpoints(doc))candidate(e.kind,e.index,e.end,e.point,0);
    for(const kind of ["wall","door","window"])doc.current.vision[kinds[kind]].forEach((s,index)=>{
      const a=xy(s.a),b=xy(s.b),dx=b.x-a.x,dy=b.y-a.y;
      const t=Math.max(0,Math.min(1,((q.x-a.x)*dx+(q.y-a.y)*dy)/(dx*dx+dy*dy)));
      candidate(kind,index,"segment",{x:s.a.x+(s.b.x-s.a.x)*t,y:s.a.y+(s.b.y-s.a.y)*t},2);
    });
    doc.current.vision.lights.forEach((l,index)=>candidate("light",index,"light",l.position,1));
    // Existing lines and lights retain priority over area interiors.
    if(!best){const areas=doc.current.terrain||[];
      for(let i=areas.length-1;i>=0;i--){const a=areas[i];a.points.forEach((p,j)=>candidate("area",i,j,p,0));}
      if(!best)for(let i=areas.length-1;i>=0;i--)if(terrainSource().contains(areas[i].points,p)){candidate("area",i,"area",p,3);break;}
    }
    if(!best)return null;const {rank,...result}=best;return result;
  }
  function toEnvelope(doc,url=doc.map){
    if(engine())engine().validateConfig(effectiveVision(doc.current));
    const e={version:1,map:url,...copy(doc.current)};
    return MapConfiguration?MapConfiguration.validateEnvelope(e,url):e;
  }
  // Refresh saved door states without adding an edit, including the snapshots used by undo and redo.
  function refreshDoorStates(doc,saved,states){
    const memo=new Map();
    const snapshot=cur=>{
      if(memo.has(cur))return memo.get(cur);
      let changed=false;
      const doors=cur.vision.doors.map((d,i)=>{
        const next=states.get(cur.doorIds[i]);
        if(!next||d.state===next.state&&!(next.state==="open"&&d.secret))return d;
        changed=true;const {secret,...rest}=d;
        return {...(next.state==="open"?rest:d),state:next.state};
      });
      const next=changed?freeze({...cur,vision:{...cur.vision,doors}}):cur;
      memo.set(cur,next);return next;
    };
    const document=d=>{
      const current=snapshot(d.current),past=d.past.map(snapshot),future=d.future.map(snapshot);
      return current===d.current&&past.every((s,i)=>s===d.past[i])&&future.every((s,i)=>s===d.future[i])?d:freeze({...d,current,past,future});
    };
    return {doc:document(doc),saved:snapshot(saved),document,snapshot};
  }
  // The vision engine's own numbers for the room, plus how many wall, door and window pieces it has (obscured area edges
  // count as walls, as in play) and how many the engine allows at most.
  function budget(doc){
    const V=engine();if(!V)return null;
    const eff=effectiveVision(doc.current);
    return {...V.complexity(eff),pieces:eff.walls.length+eff.doors.length+eff.windows.length,maxPieces:V.LIMITS.segments};
  }
  return Object.freeze({create,addSegment,addSegments,addLight,addArea,changeArea,setAreaHeight,setAreaLevel,setWallLevel,moveArea,moveCorner,moveEndpoint,moveSegment,moveLight,remove,setDoorState,setDoorFlag,setOneWay,setWallFlag,setWallHeight,flipOneWay,setAmbient,convertSegment,splitSegment,snap,hitTest,undo,redo,toEnvelope,budget,refreshDoorStates,duplicate,moveGroup,removeGroup,setGroupProperties,duplicateGroup,splitAtCrossings,joinEndpoints,restoreDraft});
});
