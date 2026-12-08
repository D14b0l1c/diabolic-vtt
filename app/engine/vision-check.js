"use strict";
const Vision=require("./vision");
const EPS=1e-10;
const cross=(a,b)=>a.x*b.y-a.y*b.x;
const sub=(a,b)=>({x:a.x-b.x,y:a.y-b.y});
const finitePoint=p=>p&&Number.isFinite(p.x)&&Number.isFinite(p.y);
const inside=p=>finitePoint(p)&&p.x>=0&&p.x<=1&&p.y>=0&&p.y<=1;
const copy=p=>({x:p.x,y:p.y});
function check({config,grid,picture,arrival=[]}){
  const findings=[];
  const add=(level,code,text,where={})=>findings.push({level,code,text,where});
  const result=()=>({ok:!findings.some(f=>f.level==="problem"),findings});
  let g;
  try{g=Vision.validateGrid(grid);}catch{add("problem","grid","Set up a valid grid before checking this room.");return result();}
  const width=picture?.width??g.width,height=picture?.height??g.height;
  if(width!==g.width||height!==g.height){add("problem","picture","The grid and picture sizes do not match.");return result();}
  const square=g.squareSizePx??width/g.squaresAcross;
  const distance=(a,b)=>Math.hypot((a.x-b.x)*width,(a.y-b.y)*height)/square;
  const on=(p,s)=>{
    const a=sub(p,s.a),b=sub(s.b,s.a),len=Math.hypot(b.x,b.y);
    return len>0&&Math.abs(cross(a,b))<=EPS*len&&a.x*b.x+a.y*b.y>=-EPS*len&&a.x*b.x+a.y*b.y<=len*len+EPS*len;
  };
  if(!config){add("advice","empty","Nothing has been set up for this room.");return result();}
  const segments=[];
  for(const [kind,list] of [["wall",config.walls],["door",config.doors],["window",config.windows]]){
    if(!Array.isArray(list)){add("problem","configuration","The room setup is incomplete.");return result();}
    list.forEach((s,index)=>{
      const where={kind,index};
      if(!inside(s?.a)||!inside(s?.b)){add("problem","outside","A "+kind+" end is outside the picture.",{...where,points:[s?.a,s?.b].filter(finitePoint).map(copy)});return;}
      const entry={kind,index,a:copy(s.a),b:copy(s.b),state:s.state};
      segments.push(entry);
      if(distance(s.a,s.b)<.25)add("problem","short","This "+kind+" is shorter than a quarter square.",{...where,points:[copy(s.a),copy(s.b)]});
    });
  }
  const walls=segments.filter(s=>s.kind==="wall");
  const blockers=segments.filter(s=>s.kind==="wall"||s.kind==="door"&&s.state==="closed");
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
  // Detect fully closed simple wall loops using endpoint-connected components.
  // Door and window edges are not treated as walls for the trapped-arrival
  // check. Junctions and crossings are conservatively not called closed loops.
  const nodes=new Map(),edges=[];
  const node=p=>{const k=p.x+","+p.y;if(!nodes.has(k))nodes.set(k,{p,edges:[]});return nodes.get(k);};
  for(const w of walls){
    if(distance(w.a,w.b)===0)continue;
    const a=node(w.a),b=node(w.b),e={a,b,wall:w};a.edges.push(e);b.edges.push(e);edges.push(e);
  }
  const visited=new Set(),loops=[];
  // A loop whose every wall runs along a picture edge (within half a square,
  // as in map-setup-status.js) and which has a wall on all four edges is the
  // boundary of the whole picture. Arriving inside it is not being trapped.
  const tx=square/(2*width),ty=square/(2*height),near=(x,y,t)=>Math.max(x,y)<=t+8*Number.EPSILON;
  const sides=({a:{p:a},b:{p:b}})=>[near(a.y,b.y,ty),near(1-a.x,1-b.x,tx),near(1-a.y,1-b.y,ty),near(a.x,b.x,tx)];
  for(const first of edges){
    if(visited.has(first))continue;
    const component=[],pending=[first],ns=new Set();
    while(pending.length){const e=pending.pop();if(visited.has(e))continue;visited.add(e);component.push(e);
      for(const n of [e.a,e.b]){ns.add(n);for(const next of n.edges)if(!visited.has(next))pending.push(next);}}
    if(component.length<3||[...ns].some(n=>n.edges.length!==2))continue;
    const poly=[],start=first.a;let cur=start,prev=null;
    do{poly.push(cur.p);const e=cur.edges.find(e=>e!==prev);prev=e;cur=e.a===cur?e.b:e.a;}while(cur!==start&&poly.length<=component.length);
    if(cur!==start||poly.length!==component.length)continue;
    // A door meeting the boundary is an escape option; don't declare trapped.
    const door=segments.some(s=>s.kind==="door"&&ends(s).some(p=>component.some(e=>on(p,{a:e.a.p,b:e.b.p}))));
    let area=0;for(let i=0;i<poly.length;i++)area+=cross(poly[i],poly[(i+1)%poly.length]);
    const along=component.map(sides),whole=along.every(s=>s.includes(true))&&[0,1,2,3].every(i=>along.some(s=>s[i]));
    loops.push({poly,door,whole,area:Math.abs(area)*width*height/(2*square*square),wall:first.wall});
  }
  function contains(poly,p){
    let hit=false;
    for(let i=0,j=poly.length-1;i<poly.length;j=i++){
      const a=poly[i],b=poly[j];
      if((a.y>p.y)!==(b.y>p.y)&&p.x<(b.x-a.x)*(p.y-a.y)/(b.y-a.y)+a.x)hit=!hit;
    }
    return hit;
  }
  lights.forEach((l,index)=>{
    const p=l?.position;if(!inside(p)){add("problem","light-outside","A light is outside the picture.",{kind:"light",index,...(finitePoint(p)?{point:copy(p)}:{})});return;}
    if(walls.some(w=>on(p,w)))add("problem","light-on-wall","Move this light off the wall.",{kind:"light",index,point:copy(p)});
    else if(loops.some(l=>!l.door&&l.area<1&&contains(l.poly,p)))add("problem","light-small-room","This light is inside a closed space smaller than one square.",{kind:"light",index,point:copy(p)});
  });
  const positions=Array.isArray(arrival)?arrival:[];
  const trappedLoops=new Set();
  positions.forEach((p,index)=>{
    if(!inside(p)){add("problem","arrival-outside","A hero arrival point is outside the picture.",{index});return;}
    if(blockers.some(s=>on(p,s)))add("problem","arrival-on-wall","A hero would arrive on a wall or closed door.",{index,point:copy(p)});
    else{
      const trapped=loops.filter(l=>!l.door&&!l.whole&&contains(l.poly,p));
      if(trapped.length){
        add("problem","arrival-trapped","A hero would arrive inside walls with no door.",{index,point:copy(p)});
        for(const l of trapped)trappedLoops.add(l);
      }
    }
  });
  // The existing view can select one wall and mark every corner of a loop.
  // A trapped arrival is already a stronger finding for that same loop.
  for(const l of loops){
    if(!l.door&&!l.whole&&l.area>=1-EPS&&!trappedLoops.has(l))
      add("advice","room-no-door","A closed room has no door. Nobody can see into it or walk in.",{...ref(l.wall),points:l.poly.map(copy)});
  }
  if(config.ambient==="dark"&&!lights.some(l=>l?.dimFeet>0))
    add("advice","dark","This room has no light. Only heroes with darkvision can see.");
  const empty=!segments.length&&!lights.length&&config.ambient==="bright";
  if(empty)add("advice","empty","Nothing has been set up for this room.");
  // The engine owns the budget for valid configurations. Only estimate it
  // locally when the engine refuses the setup, so the DM still gets guidance.
  function refusedBudget(){
    const sight=segments.filter(s=>s.kind!=="window");let crossings=0;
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
  try { measured=Vision.complexity(config); }
  catch { measured=refusedBudget(); }
  const budget={...measured,remainingLights:Math.max(0,measured.maxLights-measured.lights)};
  const {crossings,rayTests}=budget;
  // Keep a clean room free of findings; budget details are a separate
  // optional report field, and are also attached to any budget finding.
  if(crossings>Vision.LIMITS.crossings)add("problem","crossings","Too many lines cross. Simplify the walls and doors.",budget);
  else if(crossings)add("advice","crossings","Some walls or doors cross. Check that these joins are intentional.",budget);
  if(rayTests>Vision.LIMITS.rayTests||lights.length>Vision.LIMITS.lights)
    add("problem","budget","This room is too detailed. Reduce the number of lights or walls.",budget);
  let engine;
  try{engine=Vision.createVision(config,g);}catch{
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
module.exports=Object.freeze({check});
