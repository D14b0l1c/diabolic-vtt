"use strict";
const Vision=require("./vision");
const VisionElevation=require("./vision-elevation");
const EPS=1e-10;
const cross=(a,b)=>a.x*b.y-a.y*b.x;
const sub=(a,b)=>({x:a.x-b.x,y:a.y-b.y});
const finitePoint=p=>p&&Number.isFinite(p.x)&&Number.isFinite(p.y);
const inside=p=>finitePoint(p)&&p.x>=0&&p.x<=1&&p.y>=0&&p.y<=1;
const copy=p=>({x:p.x,y:p.y});
// The room check and the editor use the same distance from the infinite line.
const collinear=(p,s)=>{
  const a=sub(p,s.a),b=sub(s.b,s.a),len=Math.hypot(b.x,b.y);
  return len>0&&Math.abs(cross(a,b))<=EPS*len;
};
const on=(p,s)=>{
  const a=sub(p,s.a),b=sub(s.b,s.a),len=Math.hypot(b.x,b.y);
  return collinear(p,s)&&a.x*b.x+a.y*b.y>=-EPS*len&&a.x*b.x+a.y*b.y<=len*len+EPS*len;
};
function contains(poly,p){
  let hit=false;
  for(let i=0,j=poly.length-1;i<poly.length;j=i++){
    const a=poly[i],b=poly[j];
    if((a.y>p.y)!==(b.y>p.y)&&p.x<(b.x-a.x)*(p.y-a.y)/(b.y-a.y)+a.x)hit=!hit;
  }
  return hit;
}
// Enclosed regions: the bounded faces of the planar arrangement of the wall
// door and window lines. Every line is cut where another ends on it or crosses it
// (T-junctions, shared and overlapping walls), equal pieces are merged, and
// each face is walked once with its inside on the left. This is exact for
// walls in any direction, diagonal ones included; a fill over squares is not.
// Coordinates and areas are fractions of the picture. Each region has its
// corners in order (poly), the area inside its outer boundary (area), the
// area inside the outline of the joined walls it belongs to (outline), the
// connected group number (group, stable for the same input order), its
// boundary pieces (edges: a, b, wall, door, and outer when the other side is
// not a region), door and window: whether either lies on its boundary, inner islands included.
function regions(walls,doors,windows=[]){
  const lines=[...walls.filter(w=>w.blocksMovement!==false).map(w=>({wall:w,a:w.a,b:w.b})),...doors.map(d=>({a:d.a,b:d.b,door:true})),...windows.map(w=>({a:w.a,b:w.b,window:true}))].filter(l=>l.a.x!==l.b.x||l.a.y!==l.b.y);
  for(const l of lines)l.cuts=[l.a,l.b];
  for(let i=0;i<lines.length;i++)for(let j=i+1;j<lines.length;j++){
    const s=lines[i],t=lines[j],u=sub(s.b,s.a),v=sub(t.b,t.a),det=cross(u,v);
    for(const p of [t.a,t.b])if(on(p,s))s.cuts.push(p);
    for(const p of [s.a,s.b])if(on(p,t))t.cuts.push(p);
    if(Math.abs(det)<=EPS*Math.hypot(u.x,u.y)*Math.hypot(v.x,v.y))continue;
    const q=sub(t.a,s.a),k=cross(q,v)/det,z=cross(q,u)/det;
    if(k>EPS&&k<1-EPS&&z>EPS&&z<1-EPS){const p={x:s.a.x+k*u.x,y:s.a.y+k*u.y};s.cuts.push(p);t.cuts.push(p);}
  }
  const nodes=new Map(),halves=new Map();
  const node=p=>{const k=Math.round(p.x*1e9)+","+Math.round(p.y*1e9);if(!nodes.has(k))nodes.set(k,{k,p,out:[]});return nodes.get(k);};
  for(const l of lines){
    const d=sub(l.b,l.a),at=p=>(p.x-l.a.x)*d.x+(p.y-l.a.y)*d.y,stops=l.cuts.slice().sort((p,q)=>at(p)-at(q)).map(node);
    for(let i=1;i<stops.length;i++){
      const from=stops[i-1],to=stops[i];
      if(from===to)continue;
      let h=halves.get(from.k+">"+to.k);
      if(!h){
        const piece={wall:l.wall,door:false,window:false,actualWindow:false,seeThrough:false},back={from:to,to:from,piece};
        h={from,to,piece,twin:back};back.twin=h;from.out.push(h);to.out.push(back);
        halves.set(from.k+">"+to.k,h);halves.set(to.k+">"+from.k,back);
      }
      h.piece.wall??=l.wall;if(l.door)h.piece.door=true;if(l.window||l.wall?.blocksSight===false)h.piece.window=true;
      if(l.window)h.piece.actualWindow=true;
      if(l.wall?.blocksSight===false)h.piece.seeThrough=true;
    }
  }
  let groups=0;
  for(const n of nodes.values()){
    const angle=h=>Math.atan2(h.to.p.y-n.p.y,h.to.p.x-n.p.x);
    n.out.sort((x,y)=>angle(x)-angle(y));
    if(n.group)continue;
    groups++;
    for(const todo=[n];todo.length;){const m=todo.pop();if(!m.group){m.group=groups;for(const h of m.out)todo.push(h.to);}}
  }
  const found=[],rest=[];
  for(const first of halves.values()){
    if(first.face)continue;
    const face={ring:[],area:0};let h=first;
    do{h.face=face;face.ring.push(h);face.area+=cross(h.from.p,h.to.p)/2;const o=h.to.out;h=o[(o.indexOf(h.twin)+o.length-1)%o.length];}while(h!==first);
    (face.area>EPS?found:rest).push(face);
  }
  for(const r of found){
    r.group=r.ring[0].from.group;r.poly=r.ring.map(h=>h.from.p);r.door=r.ring.some(h=>h.piece.door);r.window=r.ring.some(h=>h.piece.window);
    r.actualWindow=r.ring.some(h=>h.piece.actualWindow);r.seeThrough=r.ring.some(h=>h.piece.seeThrough);
    r.edges=r.ring.map(h=>({a:h.from.p,b:h.to.p,wall:h.piece.wall,door:h.piece.door,outer:!(h.twin.face.area>EPS)}));
  }
  // The other faces are the outlines of joined walls, seen from outside. One
  // lying inside a region of other walls is an island on that region's boundary.
  for(const o of rest){
    const group=o.ring[0].from.group,p=o.ring[0].from.p;
    for(const r of found)if(r.group===group)r.outline=-o.area;
    const around=found.filter(r=>r.group!==group&&contains(r.poly,p)).sort((x,y)=>x.area-y.area)[0];
    if(around&&o.ring.some(h=>h.piece.door))around.door=true;
    if(around&&o.ring.some(h=>h.piece.window))around.window=true;
    if(around&&o.ring.some(h=>h.piece.actualWindow))around.actualWindow=true;
    if(around&&o.ring.some(h=>h.piece.seeThrough))around.seeThrough=true;
  }
  return found.map(({poly,area,outline,edges,door,window,group,actualWindow,seeThrough})=>({poly,area,outline,edges,door,window,group,...(seeThrough?{seeThrough:true,actualWindow}: {})}));
}
function check({config,grid,picture,arrival=[],terrain=[]}){
  const findings=[];
  const add=(level,code,text,where={})=>findings.push({level,code,text,where});
  const result=()=>({ok:!findings.some(f=>f.level==="problem"),findings});
  let g;
  try{g=Vision.validateGrid(grid);}catch{add("problem","grid","Set up a valid grid before checking this room.");return result();}
  const width=picture?.width??g.width,height=picture?.height??g.height;
  if(width!==g.width||height!==g.height){add("problem","picture","The grid and picture sizes do not match.");return result();}
  const square=g.squareSizePx??width/g.squaresAcross;
  const distance=(a,b)=>Math.hypot((a.x-b.x)*width,(a.y-b.y)*height)/square;
  if(!config){add("advice","empty","Nothing has been set up for this room.");return result();}
  const segments=[];
  for(const [kind,list] of [["wall",config.walls],["door",config.doors],["window",config.windows]]){
    if(!Array.isArray(list)){add("problem","configuration","The room setup is incomplete.");return result();}
    list.forEach((s,index)=>{
      const where={kind,index};
      if(!inside(s?.a)||!inside(s?.b)){add("problem","outside","A "+kind+" end is outside the picture.",{...where,points:[s?.a,s?.b].filter(finitePoint).map(copy)});return;}
      const entry={kind,index,a:copy(s.a),b:copy(s.b),state:s.state,blocksSight:s.blocksSight,blocksMovement:s.blocksMovement};
      segments.push(entry);
      if(distance(s.a,s.b)<.25)add("problem","short","This "+kind+" is shorter than a quarter square.",{...where,points:[copy(s.a),copy(s.b)]});
    });
  }
  const walls=segments.filter(s=>s.kind==="wall");
  const blockers=segments.filter(s=>s.kind==="wall"&&s.blocksMovement!==false||s.kind==="door"&&s.state==="closed");
  const lights=Array.isArray(config.lights)?config.lights:[];
  const ref=s=>({kind:s.kind,index:s.index});
  const ends=s=>[s.a,s.b];
  for(let i=0;i<segments.length;i++)for(let j=i+1;j<segments.length;j++){
    const a=segments[i],b=segments[j];
    if(Math.min(Math.max(distance(a.a,b.a),distance(a.b,b.b)),Math.max(distance(a.a,b.b),distance(a.b,b.a)))<=.05)
      add("problem","duplicate","Two lines are on top of each other.",{segments:[ref(a),ref(b)],points:[...ends(a),...ends(b)]});
  }
  for(const s of segments.filter(s=>s.kind!=="wall")){
    if(ends(s).every(p=>!walls.some(w=>on(p,w))))
      add("problem","detached","This "+s.kind+" does not join a wall at either end.",{...ref(s),points:ends(s)});
  }
  // Only unconnected wall endpoints are crack candidates. A door or window
  // attached at either endpoint is an intentional connection, not a crack.
  const loose=[];
  for(const w of walls)for(const p of ends(w)){
    if(!segments.some(s=>s!==w&&on(p,s)))loose.push({wall:w,p});
  }
  for(let i=0;i<loose.length;i++)for(let j=i+1;j<loose.length;j++){
    const a=loose[i],b=loose[j],d=distance(a.p,b.p);
    if(a.wall!==b.wall&&d>EPS&&d<1/3)add("problem","gap","Two wall ends almost meet. Sight and light can leak through the gap.",{segments:[ref(a.wall),ref(b.wall)],points:[a.p,b.p]});
  }
  // A region is the whole picture when every boundary piece with no other
  // region behind it runs along a picture edge (within half a square, as in
  // map-setup-status.js) and all four edges have one. Arriving inside it is
  // not being trapped.
  const tx=square/(2*width),ty=square/(2*height),near=(x,y,t)=>Math.max(x,y)<=t+8*Number.EPSILON;
  const sides=({a,b})=>[near(a.y,b.y,ty),near(1-a.x,1-b.x,tx),near(1-a.y,1-b.y,ty),near(a.x,b.x,tx)];
  const rooms=regions(walls,segments.filter(s=>s.kind==="door"),segments.filter(s=>s.kind==="window")).map(r=>{
    const along=r.edges.filter(e=>e.outer).map(sides),share=e=>distance(e.a,e.b)/distance(e.wall.a,e.wall.b);
    // Point at the boundary wall most fully on this region's boundary.
    const wall=r.edges.filter(e=>e.wall).reduce((best,e)=>best&&share(best)>=share(e)?best:e,null)?.wall;
    const corners=r.poly.filter((p,i,l)=>Math.abs(cross(sub(p,l[(i||l.length)-1]),sub(l[(i+1)%l.length],p)))>EPS);
    return {...r,wall,corners,area:r.area*width*height/(square*square),
      whole:along.every(s=>s.includes(true))&&[0,1,2,3].every(i=>along.some(s=>s[i]))};
  });
  const around=p=>rooms.filter(r=>contains(r.poly,p)).sort((a,b)=>a.area-b.area);
  const lightWalls=walls.filter(w=>w.blocksSight!==false).map(w=>({...w,blocksMovement:true}));
  const lightRooms=regions(lightWalls,segments.filter(s=>s.kind==="door")).map(r=>({...r,area:r.area*width*height/(square*square)}));
  lights.forEach((l,index)=>{
    const p=l?.position;if(!inside(p)){add("problem","light-outside","A light is outside the picture.",{kind:"light",index,...(finitePoint(p)?{point:copy(p)}:{})});return;}
    if(lightWalls.some(w=>on(p,w)))add("problem","light-on-wall","Move this light off the wall.",{kind:"light",index,point:copy(p)});
    else if(lightRooms.filter(r=>contains(r.poly,p)).sort((a,b)=>a.area-b.area).slice(0,1).some(r=>!r.door&&r.area<1))add("problem","light-small-room","This light is inside a closed space smaller than one square.",{kind:"light",index,point:copy(p)});
  });
  const positions=Array.isArray(arrival)?arrival:[];
  // Compare innermost regions, not just containment in a larger outline.
  // Out-of-picture and blocked arrivals still get their own Fix findings.
  const arrivals=positions.map(p=>inside(p)&&!blockers.some(s=>on(p,s))?around(p):null);
  const eligible=arrivals.filter(Boolean),sealed=r=>r&&!r.door&&!r.whole;
  const candidate=eligible[0]?.[0];
  // The outline belongs to the whole connected group, not to each room.
  // Only its largest face can be the main arrival area. Compare picture
  // fractions (with the geometry epsilon), so equal halves both qualify.
  const largest=candidate&&rooms.every(r=>r.group!==candidate.group||
    (r.area-candidate.area)*square*square/(width*height)<=EPS);
  const main=sealed(candidate)&&candidate.outline>=.5&&largest&&eligible.every(a=>a[0]===candidate)?candidate:null;
  const shut=new Set();
  positions.forEach((p,index)=>{
    if(!inside(p)){add("problem","arrival-outside","A hero arrival point is outside the picture.",{index});return;}
    if(!arrivals[index])add("problem","arrival-on-wall","A hero would arrive on a wall or closed door.",{index,point:copy(p)});
    else{
      const [own,...outer]=arrivals[index];
      if(sealed(own)&&own!==main){
        add("problem","arrival-trapped","A hero would arrive inside walls with no door.",{index,point:copy(p)});
        for(const r of [own,...outer.filter(sealed)])shut.add(r);
      }
    }
  });
  // The existing view can select one wall and mark every corner of a region.
  // A trapped arrival is already a stronger finding for that same region.
  for(const r of rooms){
    if(sealed(r)&&r!==main&&r.area>=1-EPS&&!shut.has(r)){
      const where={...(r.wall?ref(r.wall):{}),points:r.corners.map(copy)};
      if(r.window){
        const cause=r.seeThrough?(r.actualWindow?"windows and see-through walls":"see-through walls"):"windows";
        add("advice","room-windows-only","A closed room has "+cause+" but no door. Heroes can see in, but nobody can walk in.",where);
      }
      else add("advice","room-no-door","A closed room has no door. Nobody can see into it or walk in.",where);
    }
  }
  const sealedExits=(config.doors||[]).filter(d=>d?.exitSealed===true);
  if(sealedExits.length&&!sealedExits.some(d=>d.state==="open"&&d.secret!==true))
    add("advice","sealed-exits-no-return","No sealed exit is an open, non-secret door. No hero can be returned through a sealed exit in this setup.");
  if(config.ambient==="dark"&&!lights.some(l=>l?.dimFeet>0))
    add("advice","dark","This room has no light. Only heroes with darkvision can see.");
  const empty=!segments.length&&!lights.length&&!terrain.some(a=>a.obscured)&&config.ambient==="bright";
  if(empty)add("advice","empty","Nothing has been set up for this room.");
  // The engine owns the budget for valid configurations. Only estimate it
  // locally when the engine refuses the setup, so the DM still gets guidance.
  const polygons=terrain.filter(a=>a.obscured).map(a=>a.points);
  // Phase 16D: the edges of raised and sunken areas stop sight too, and count toward the room's budget like walls
  let elevated=null;
  try{elevated=VisionElevation.geometry(Vision.effectiveGeometry(config,polygons,false),terrain);}catch{}
  const effective=elevated?elevated.config:Vision.effectiveGeometry(config,polygons,false);
  const totalPieces=effective.walls.length+effective.doors.length+effective.windows.length;
  function refusedBudget(){
    const sight=effective.walls.filter(s=>s.blocksSight!==false).concat(effective.doors);let crossings=0;
    for(let i=0;i<sight.length;i++)for(let j=i+1;j<sight.length;j++){
      const a=sight[i],b=sight[j],u=sub(a.b,a.a),v=sub(b.b,b.a),det=cross(u,v);
      if(Math.abs(det)<=EPS*Math.hypot(u.x,u.y)*Math.hypot(v.x,v.y))continue;
      const q=sub(b.a,a.a),t=cross(q,v)/det,z=cross(q,u)/det;
      if(t>EPS&&t<1-EPS&&z>EPS&&z<1-EPS)crossings++;
    }
    const n=sight.length,per=(8*n+156+2*crossings)*n,rayTests=per*(lights.length+2);
    const maxLights=per?Math.max(0,Math.min(Vision.LIMITS.lights,Math.floor(Vision.LIMITS.rayTests/per)-2)):Vision.LIMITS.lights;
    return {segments:n,crossings,lights:lights.length,maxLights,rayTests};
  }
  let measured;
  try { measured=Vision.complexity(effective); }
  catch { measured=refusedBudget(); }
  const invalidPieces=totalPieces>Vision.LIMITS.segments;
  const budget={...measured,remainingLights:invalidPieces||measured.crossings>Vision.LIMITS.crossings?0:Math.max(0,measured.maxLights-measured.lights)};
  if(elevated&&elevated.edges.length){budget.totalPieces=totalPieces;budget.heightEdges=elevated.edges.length;}
  if(polygons.length){budget.totalPieces=totalPieces;budget.obscuredEdges=effective.walls.length-config.walls.length-(elevated?elevated.edges.length:0);
    try{Vision.effectiveGeometry(config,polygons);}catch(e){add("problem","budget",e.message,budget);budget.remainingLights=0;}
  }
  const {crossings,rayTests}=budget;
  // Keep a clean room free of findings; budget details are a separate
  // optional report field, and are also attached to any budget finding.
  if(crossings>Vision.LIMITS.crossings)add("problem","crossings","Too many lines cross. Simplify the walls and doors.",budget);
  else if(crossings)add("advice","crossings","Some walls or doors cross. Check that these joins are intentional.",budget);
  if(rayTests>Vision.LIMITS.rayTests||lights.length>Vision.LIMITS.lights)
    add("problem","budget","This room is too detailed. Reduce the number of lights or walls.",budget);
  let engine;
  try{engine=Vision.createVision(effective,g,undefined,elevated?elevated.elevation:undefined);}catch{
    if(!findings.some(f=>f.level==="problem"))add("problem","configuration","Some room settings are invalid. Check the wall, door and light settings.");
  }
  if(engine){
    const affected=new Set();
    for(let i=0;i<positions.length;i++)for(let j=i+1;j<positions.length;j++){
      const a=positions[i],b=positions[j];
      if(inside(a)&&inside(b)&&!engine.lineOfSight(a,b)){affected.add(i);affected.add(j);}
    }
    if(affected.size){
      const indices=[...affected].sort((a,b)=>a-b);
      add("advice","arrival-separated","Some heroes would arrive out of sight of each other.",{indices,points:indices.map(i=>copy(positions[i]))});
    }
  }
  return {...result(),budget};
}
module.exports=Object.freeze({check,regions,collinear});
