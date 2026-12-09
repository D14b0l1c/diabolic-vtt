"use strict";
// Pure reporting over saved per-map inputs; never resolve defaults or write
// configuration. Browser hosts supply the same engine modules as Node.
(function(root,factory){
  if(typeof module==="object"&&module.exports)module.exports=factory(
    require("./vision"),require("./map-grid"),require("./map-configuration"),
    require("./map-pins"),require("./reveal-areas"),require("./vision-check"));
  else root.MapSetupStatus=factory(root.Vision,root.MapGrid,root.MapConfiguration,root.MapPins,root.RevealAreas,root.VisionCheck);
})(typeof globalThis==="object"?globalThis:this,function(Vision,MapGrid,Configuration,Pins,Areas,Check){
  "use strict";
  const KEYS=Object.freeze(["grid","outerWalls","innerWalls","doors","lights","ambient","oneWay","vision","pins","areas","terrain"]);
  const own=(v,k)=>Object.hasOwn(v,k);
  const plain=v=>!!v&&typeof v==="object"&&!Array.isArray(v)&&[Object.prototype,null].includes(Object.getPrototypeOf(v));
  const mapName=v=>typeof v==="string"&&v.length&&!/[\x00-\x1f\x7f]/.test(v)&&!own(Object.prototype,v)&&v!=="prototype"?v:null;
  const step=(key,done,count,note)=>({key,done,count,note});
  const notSet=map=>({map,steps:KEYS.map(k=>step(k,false,0,"Not set up yet"))});
  // null count means the step cannot be judged, not that zero features exist.
  const unknown=(key,note)=>step(key,false,null,note);
  const amount=(key,n,singular,plural=singular+"s")=>step(key,n>0,n,n+" "+(n===1?singular:plural)+" recorded.");
  function readConfig(config,map){
    if(!plain(config))throw Error("Invalid configuration");
    // Support the saved envelope (preferred) or its exact vision member.
    // No synthetic ambient value is supplied: validateConfig requires it.
    if(own(config,"vision")||own(config,"version")){
      const saved=Configuration.validateEnvelope(config,map);
      return {vision:saved.vision,calibration:saved.grid,terrain:saved.terrain??[]};
    }
    const vision=Vision.validateConfig(config);
    return {vision,calibration:undefined,terrain:[]};
  }
  function readGrid(grid,calibration){
    if(!plain(grid))throw Error("Missing grid dimensions");
    // grid is the caller's recorded per-map geometry, not a fallback
    // assembled from the catalog. The saved calibration takes precedence.
    const input=calibration?{width:grid.width,height:grid.height,...calibration}:grid;
    const g=Vision.validateGrid(input);
    const m=MapGrid.createGrid(g.width,g.height,g.squaresAcross??30,
      g.squareSizePx===undefined?undefined:{squareSizePx:g.squareSizePx,offsetXPx:g.offsetXPx,offsetYPx:g.offsetYPx});
    if(m.lastCol<0||m.lastRow<0||g.height<m.squareSizePx+ m.offsetYPx||g.width<m.squareSizePx+m.offsetXPx)
      throw Error("No complete square");
    return m;
  }
  function edgeNames(w,g){
    const {a,b}=w,tx=g.squareSizePx/(2*g.width),ty=g.squareSizePx/(2*g.height);
    // Both endpoints must be in the same edge strip, with the line
    // running along that edge in picture pixels. At 45 degrees prefer
    // a qualifying horizontal edge so one corner line cannot count twice.
    // Count represented sides, not closed perimeter coverage.
    const near=(x,y,t)=>Math.max(x,y)<=t+8*Number.EPSILON;
    const dx=Math.abs(b.x-a.x)*g.width,dy=Math.abs(b.y-a.y)*g.height;
    const edges=[];
    if(!dx&&!dy)return edges;
    if(dx>=dy){
      if(near(a.y,b.y,ty))edges.push("top");
      if(near(1-a.y,1-b.y,ty))edges.push("bottom");
    }
    if(dy>=dx&&!edges.length){
      if(near(1-a.x,1-b.x,tx))edges.push("right");
      if(near(a.x,b.x,tx))edges.push("left");
    }
    return edges;
  }
  // Match the 1e-9 normalized-coordinate node tolerance of regions().
  // Project collinear outer pieces onto the wall and merge their intervals;
  // touching at an endpoint alone, or covering only part, is insufficient.
  function coveredByOutline(w,pieces){
    const EPS=1e-9,dx=w.b.x-w.a.x,dy=w.b.y-w.a.y,len=Math.hypot(dx,dy);
    if(!len)return false;
    const ux=dx/len,uy=dy/len,along=p=>(p.x-w.a.x)*ux+(p.y-w.a.y)*uy,
      away=p=>Math.abs((p.x-w.a.x)*uy-(p.y-w.a.y)*ux);
    const spans=[];
    for(const e of pieces){
      if(away(e.a)>EPS||away(e.b)>EPS)continue;
      const a=along(e.a),b=along(e.b),lo=Math.max(0,Math.min(a,b)),hi=Math.min(len,Math.max(a,b));
      if(hi>lo)spans.push([lo,hi]);
    }
    spans.sort((a,b)=>a[0]-b[0]);
    let end=0;
    for(const [lo,hi] of spans){
      if(lo>end+EPS)return false;
      end=Math.max(end,hi);
      if(end>=len-EPS)return true;
    }
    return false;
  }
  // Use the group's exterior pieces, not a bounding box or just the
  // endpoints of a saved line: a line can cross a concave outline twice.
  function insideOutline(w,pieces,g){
    const EPS=1e-10,dx=w.b.x-w.a.x,dy=w.b.y-w.a.y,len=Math.hypot(dx,dy);
    // Return boundary separately from strictly interior points.
    const location=p=>{
      let hit=false;
      for(const {a,b} of pieces){
        const ex=b.x-a.x,ey=b.y-a.y,l=Math.hypot(ex,ey);
        if(!l)continue;
        const x=p.x-a.x,y=p.y-a.y,dot=x*ex+y*ey;
        if(Math.abs(x*ey-y*ex)<=EPS*l&&dot>=-EPS*l&&dot<=l*l+EPS*l)return 0;
        if((a.y>p.y)!==(b.y>p.y)&&p.x<(b.x-a.x)*(p.y-a.y)/(b.y-a.y)+a.x)hit=!hit;
      }
      return hit?1:-1;
    };
    if(coveredByOutline(w,pieces))return true;
    if(!g&&(location(w.a)<0||location(w.b)<0))return false;
    if(!len)return location(w.a)>=0;
    const ux=dx/len,uy=dy/len,cuts=[0,len];
    const cut=t=>{if(t>0&&t<len)cuts.push(t);};
    for(const {a,b} of pieces){
      const ex=b.x-a.x,ey=b.y-a.y,l=Math.hypot(ex,ey);
      if(!l)continue;
      const x=a.x-w.a.x,y=a.y-w.a.y,det=ux*ey-uy*ex;
      // Include collinear endpoints and intersections with the outline.
      for(const p of [a,b]){
        const px=p.x-w.a.x,py=p.y-w.a.y;
        if(Math.abs(px*uy-py*ux)<=EPS)cut(px*ux+py*uy);
      }
      if(Math.abs(det)<=EPS*l)continue;
      const t=(x*ey-y*ex)/det,u=(x*uy-y*ux)/det;
      if(u>=-EPS/l&&u<=1+EPS/l)cut(t);
    }
    cuts.sort((a,b)=>a-b);
    // Only terminal overshoots of a real partition are allowed. A
    // boundary extension or an outside-only line is not a partition.
    const intervals=[];
    for(let i=1;i<cuts.length;i++){
      const lo=cuts[i-1],hi=cuts[i];
      if(hi-lo<=EPS)continue;
      const t=(lo+hi)/2,where=location({x:w.a.x+t*ux,y:w.a.y+t*uy});
      const last=intervals[intervals.length-1];
      if(last&&last.where===where)last.hi=hi;
      else intervals.push({lo,hi,where});
    }
    if(intervals.every(x=>x.where>=0))return location(w.a)>=0&&location(w.b)>=0;
    if(!g||!intervals.some(x=>x.where===1))return false;
    const pixelsPerUnit=Math.hypot(ux*g.width,uy*g.height);
    return intervals.every((x,i)=>x.where>=0||
      ((i===0||i===intervals.length-1)&&(x.hi-x.lo)<=g.squareSizePx/pixelsPerUnit+EPS));
  }
  function countList(key,list,validator,label){
    if(list===undefined)return amount(key,0,label);
    try{return amount(key,validator(list).length,label);}
    catch{return unknown(key,"The saved "+label+" list cannot be read.");}
  }
  function status(input){
    let map=null;
    try{
      if(!plain(input))return notSet(map);
      map=mapName(input.map);
      if(map===null)return notSet(map);
      let v,calibration,terrain;
      try{({vision:v,calibration,terrain}=readConfig(input.config,map));}catch{}
      let g=null;
      try{g=readGrid(input.grid,calibration);}catch{}
      const gridStep=step("grid",!!g,g?1:0,g?"A usable grid size is recorded.":"No usable grid size is recorded.");
      const enabled=input.visionEnabled;
      const vision=enabled===undefined||typeof enabled==="boolean"?step("vision",enabled===true,enabled===true?1:0,enabled===true?"Vision is on.":"Vision is not on."):unknown("vision","The saved vision switch cannot be read.");
      const pins=countList("pins",input.pins,x=>Pins.validate(x),"pin"),areas=countList("areas",input.areas,x=>Areas.validate(x),"hand-made area");
      if(!v){
        const independent={grid:gridStep,vision,pins,areas,terrain:unknown("terrain","The saved terrain cannot be checked without a readable room setup.")};
        return {map,steps:notSet(map).steps.map(s=>independent[s.key]||s)};
      }
      // Physical boundaries stop movement. Keep sight-only lines for notes
      // and the independent One-way step, never for perimeter completion.
      const walls=v.walls.filter(w=>w.blocksMovement!==false);
      const sightOnly=v.walls.filter(w=>w.blocksMovement===false);
      let outer,inner;
      if(!g){
        const boundaries=walls.length||v.windows.length;
        outer=boundaries?unknown("outerWalls","A usable grid is needed to judge picture edges."):step("outerWalls",false,0,"No outer walls are recorded.");
        inner=boundaries?unknown("innerWalls","A usable grid is needed to distinguish inner walls."):amount("innerWalls",0,"inner wall");
      }else{
        const edges=new Set(),outerWalls=new Set(),outerWindowSet=new Set();
        const outerSight=new Set(sightOnly.filter(w=>edgeNames(w,g).length));
        for(const w of walls){
          const sides=edgeNames(w,g);
          if(sides.length)outerWalls.add(w);
          for(const side of sides)edges.add(side);
        }
        for(const w of v.windows)if(edgeNames(w,g).length)outerWindowSet.add(w);
        // A building drawn inside the picture's margin: its joined walls,
        // doors and windows close an outline around at least half of the picture.
        let closed=false;
        if(edges.size<4)try{
          // Windows are movement boundaries too. Pass them as wall lines
          // here only, so each outer piece retains its original segment.
          const regions=Check.regions([...walls,...v.windows],v.doors);
          const AREA_EPS=1e-10;
          const outlinePieces=r=>regions.filter(x=>x.group===r.group).flatMap(x=>x.edges.filter(e=>e.outer));
          const contained=pieces=>walls.every(w=>insideOutline(w,pieces,g))&&v.windows.every(w=>insideOutline(w,pieces));
          let shell=regions.filter(r=>r.outline>=.5-AREA_EPS).reduce((best,r)=>!best||r.outline>best.outline?r:best,null);
          if(shell){
            if(!contained(outlinePieces(shell)))shell=null;
          }
          // With no picture-edge walls, a smaller island can be the main
          // outline. Compare connected groups, not their individual rooms.
          if(!shell&&edges.size===0){
            const groups=new Map();
            for(const r of regions)if(!groups.has(r.group))groups.set(r.group,r);
            const [largest,next]=[...groups.values()].sort((a,b)=>b.outline-a.outline);
            if(largest&&largest.outline>=.1-AREA_EPS&&(!next||largest.outline>=2*next.outline)){
              // A closed inner room must not hide a gap in a larger shell.
              if(contained(outlinePieces(largest)))shell=largest;
            }
          }
          if(shell){
            closed=true;
            const pieces=outlinePieces(shell);
            const boundary=new Set(pieces.map(e=>e.wall));
            // The selected outline replaces picture-edge attribution.
            // A line inside the outline can also lie in an edge strip.
            outerWalls.clear();
            outerWindowSet.clear();
            outerSight.clear();
            for(const w of sightOnly)if(coveredByOutline(w,pieces))outerSight.add(w);
            // A merged piece names only its first source wall. Keep the old
            // attribution rule, and also recognize any fully covered overlap.
            for(const w of walls)if(boundary.has(w)||coveredByOutline(w,pieces))outerWalls.add(w);
            for(const w of v.windows)if(boundary.has(w)||coveredByOutline(w,pieces))outerWindowSet.add(w);
          }
        }catch{}
        outer=closed?step("outerWalls",true,4,"A closed outer wall is drawn inside the picture edge."):
          step("outerWalls",edges.size===4,edges.size,edges.size+" of 4 picture edges have walls.");
        inner=amount("innerWalls",walls.length-outerWalls.size,"inner wall");
        for(const [result,group,nSight,where] of [[outer,walls.filter(w=>outerWalls.has(w)),outerSight.size," near the boundary"],[inner,walls.filter(w=>!outerWalls.has(w)),sightOnly.length-outerSight.size,""]]){
          const n=group.filter(w=>w.blocksSight===false).length;
          if(n)result.note+=" "+n+(n===1?" wall stops ":" walls stop ")+"movement only.";
          if(nSight)result.note+=" "+nSight+(nSight===1?" sight-only wall":" sight-only walls")+where+" (not counted).";
        }
        const outerWindows=outerWindowSet.size;
        const innerWindows=v.windows.length-outerWindows;
        for(const [result,n,where] of [[outer,outerWindows,"outer"],[inner,innerWindows,"inner"]]){
          if(n)result.note+=" "+n+(n===1?" window is":" windows are")+" in the "+where+" walls.";
        }
      }
      if(!g&&sightOnly.length)inner.note+=" "+sightOnly.length+(sightOnly.length===1?" sight-only wall":" sight-only walls")+" recorded; location cannot be checked without a usable grid (not counted).";
      const locked=v.doors.filter(d=>d.locked===true).length,secret=v.doors.filter(d=>d.secret===true).length;
      const doors=step("doors",v.doors.length>0,v.doors.length,v.doors.length+(v.doors.length===1?" door":" doors")+" recorded, including "+locked+" locked and "+secret+" secret.");
      const lights=amount("lights",v.lights.length,"light");
      const ambient=step("ambient",true,1,"Light in the room is set to "+v.ambient+".");
      const oneWay=v.walls.length?amount("oneWay",v.walls.filter(w=>w.blocks==="left"||w.blocks==="right").length,"one-way wall"):
        {...step("oneWay",false,0,"Not needed for this room"),notNeeded:true};
      // The saved envelope has already validated terrain and its flags.
      const terrainStep=terrain.length?step("terrain",true,terrain.length,
        terrain.length+(terrain.length===1?" terrain area recorded: ":" terrain areas recorded: ")+
        terrain.filter(a=>a.difficultTerrain).length+" difficult terrain, "+
        terrain.filter(a=>a.hazard).length+" hazard"+(terrain.filter(a=>a.hazard).length===1?"":"s")+", "+
        terrain.filter(a=>a.obscured).length+" obscured."):
        {...step("terrain",false,0,"Not needed for this room"),notNeeded:true};
      return {map,steps:[gridStep,outer,inner,doors,lights,ambient,oneWay,vision,pins,areas,terrainStep]};
    }catch{return notSet(map);}
  }
  function summary(list){
    const maps=[];
    let done=0,total=0;
    try{
      if(Array.isArray(list))for(const s of list){
        try{
          if(!plain(s)||mapName(s.map)===null||!Array.isArray(s.steps))continue;
          let d=0,t=0;
          const seen=new Set();
          for(const x of s.steps){
            if(!plain(x)||!KEYS.includes(x.key)||seen.has(x.key)||typeof x.done!=="boolean")continue;
            seen.add(x.key);
            if(x.notNeeded===true||!Number.isInteger(x.count)||x.count<0)continue;
            t++;if(x.done)d++;
          }
          maps.push({map:s.map,done:d,total:t});done+=d;total+=t;
        }catch{}
      }
    }catch{}
    return {maps,done,total};
  }
  return Object.freeze({status,summary});
});
