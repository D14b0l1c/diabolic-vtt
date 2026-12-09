"use strict";
(function(root,factory){
  if(typeof module==="object"&&module.exports)module.exports=factory(require("../engine/map-grid"));
  else root.VisionCheckView=factory(root.MapGrid);
})(typeof globalThis==="object"?globalThis:this,function(MapGrid){
  const colours=Object.freeze({problem:"#ff4d4d",advice:"#ffb020"});
  const kinds=["wall","door","window","light"];
  const ref=w=>w&&kinds.includes(w.kind)&&Number.isInteger(w.index)&&w.index>=0?{kind:w.kind,index:w.index}:null;
  const point=p=>p&&Number.isFinite(p.x)&&Number.isFinite(p.y)?{x:p.x,y:p.y}:null;
  const ordered=result=>[...result.findings.filter(f=>f.level==="problem"),...result.findings.filter(f=>f.level==="advice")];
  function target(w){
    const pair=Array.isArray(w.segments)?w.segments.map(ref).filter(Boolean):[];
    if(pair.length===2)return pair;
    return ref(w);
  }
  // Merge identical panel messages with the same selection target; keep
  // different targets separate so clicking a row never loses its location.
  function rows(result){
    const grouped=new Map();
    for(const f of ordered(result)){
      const t=target(f.where||{}),key=JSON.stringify([f.level,f.code,f.text,t]);
      if(grouped.has(key))grouped.get(key).count++;
      else grouped.set(key,{level:f.level,code:f.code,text:f.text,target:t,count:1});
    }
    return [...grouped.values()];
  }
  function summary(result){
    if(!result.findings.some(f=>f.level==="problem")&&result.findings.some(f=>f.code==="empty"))return "Nothing is set up for this room yet.";
    const list=rows(result),n=list.filter(r=>r.level==="problem").reduce((a,r)=>a+r.count,0),
      advice=list.filter(r=>r.level==="advice").reduce((a,r)=>a+r.count,0);
    return (n?n+" "+(n===1?"thing":"things")+" to fix before switching vision on":"Ready to switch vision on")+
      ", with "+advice+" "+(advice===1?"piece":"pieces")+" of advice.";
  }
  // The checker provides references but not every segment's ends. The
  // caller may supply the current vision object as pictureSize.vision to
  // mark whole named segments, particularly the two walls beside a crack.
  // Without it, draw only geometry actually present in the finding.
  function highlights(result,{width,height,vision}){
    if(!Number.isFinite(width)||width<=0||!Number.isFinite(height)||height<=0)throw new RangeError("Invalid picture size");
    const out=[],seen=new Set();
    function append(item){const key=JSON.stringify(item);if(!seen.has(key)){seen.add(key);out.push(item);}}
    for(const f of ordered(result)){
      const w=f.where||{},stroke=colours[f.level],pts=(Array.isArray(w.points)?w.points:[]).map(point).filter(Boolean);
      const single=point(w.point);if(single)pts.push(single);
      const t=target(w),refs=Array.isArray(t)?t:t?[t]:[];
      const line=(a,b)=>append({shape:"line",role:"vision-check-"+f.level,x1:a.x*width,y1:a.y*height,x2:b.x*width,y2:b.y*height,stroke,width:3,dash:"5 3"});
      refs.forEach((r,i)=>{
        if(r.kind==="light")return;
        const s=vision?.[r.kind+"s"]?.[r.index];
        if(point(s?.a)&&point(s?.b))line(s.a,s.b);
        else if(refs.length===1&&pts.length===2)line(pts[0],pts[1]);
        else if(refs.length===2&&pts.length===4)line(pts[i*2],pts[i*2+1]);
      });
      for(const p of pts)append({shape:"circle",role:"vision-check-"+f.level,cx:p.x*width,cy:p.y*height,r:8,stroke,width:2,dash:"",fill:"none"});
    }
    return out;
  }
  // Match putSheetToken's authored arrival candidates, in placement order.
  // A missing scene has no authored candidates; the server then uses
  // freeSquare near the centre, depending on current token occupancy.
  function arrivalPoints(scene,grid){
    const arr=scene?.arrival;
    if(!arr||!Array.isArray(arr.x)||!Array.isArray(arr.y)||!arr.x.length||arr.y.length!==2||
       ![...arr.x,...arr.y].every(v=>typeof v==="number"&&v>=0&&v<=1))return [];
    const g=typeof grid.arrivalCandidates==="function"?grid:MapGrid.createGrid(grid.width,grid.height,grid.squaresAcross??30,
      grid.calibration??(grid.squareSizePx===undefined?undefined:{squareSizePx:grid.squareSizePx,offsetXPx:grid.offsetXPx,offsetYPx:grid.offsetYPx}));
    const seen=new Set(),out=[];
    for(const p of g.arrivalCandidates(arr)){
      const k=p.x+","+p.y;
      if(!seen.has(k)){seen.add(k);out.push({x:p.x,y:p.y});}
    }
    return out;
  }
  return Object.freeze({rows,summary,highlights,arrivalPoints});
});
