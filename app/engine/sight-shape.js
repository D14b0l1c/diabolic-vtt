"use strict";
const MAX_POINTS=2000;
// The prepared engine exposes illuminationMasks but not the ambient level.
// Supply ambient from the same configuration when available. Otherwise
// "lit" means bright OR dim (identical geometry); empty viewers need ambient
// explicitly if the caller wants the actual level. No geometry is invented.
function sightShape({engine,grid,viewers,ambient}){
  if(!Array.isArray(viewers))throw new TypeError("Viewers must be an array");
  if(ambient!==undefined&&!["bright","dim","dark"].includes(ambient))throw new RangeError("Invalid ambient");
  let points=0,observed;
  const round=n=>Math.round(n*10000)/10000;
  function polygon(poly){
    if(!Array.isArray(poly))throw new TypeError("Invalid visibility polygon");
    points+=poly.length;
    if(points>MAX_POINTS)throw new RangeError("Sight shape exceeds 2000 points");
    return poly.map(p=>{
      if(!Number.isFinite(p.x)||!Number.isFinite(p.y)||p.x<0||p.x>1||p.y<0||p.y>1)throw new RangeError("Invalid visibility coordinate");
      return {x:round(p.x),y:round(p.y)};
    });
  }
  const see=[];
  for(const viewer of viewers){
    const v=engine.visibility(viewer),dark=v.illuminationMasks!==null;
    const level=dark?"dark":"lit";
    if(observed&&observed!==level)throw new Error("Inconsistent visibility ambient");
    observed=level;
    if(ambient!==undefined&&(ambient==="dark")!==dark)throw new Error("Ambient does not match prepared engine");
    if(!dark)see.push(polygon(v.losPolygon));
    else if(v.singlePolygon) {
      if(v.polygon.length>=3)see.push(polygon(v.polygon));
    } else if(v.illuminationMasks.length){
      // Exact representation of the engine's sampled region: LOS intersect
      // union of lit masks. Do not use the LOS envelope alone as visibility.
      see.push({los:polygon(v.losPolygon),lit:v.illuminationMasks.map(polygon)});
    }
  }
  return {ambient:ambient??observed??"unknown",see};
}
module.exports=Object.freeze({MAX_POINTS,sightShape});
