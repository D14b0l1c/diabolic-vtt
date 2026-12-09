"use strict";
(function(root,factory){
  if(typeof module==="object"&&module.exports)module.exports=factory();
  else root.MapEditorShapes=factory();
})(typeof globalThis==="object"?globalThis:this,function(){
  "use strict";
  // Match MapEditorCore: normalized picture points, y increases down,
  // and walls are plain {a,b} objects with distinct endpoints.
  const MIN_PIECE=.001, MATCH_DISTANCE=1e-6;
  function number(n,min,max,label){
    if(typeof n!=="number"||!Number.isFinite(n)||n<min||n>max)
      throw new RangeError("Invalid "+label);
    return n;
  }
  function point(p){
    if(!p)throw new TypeError("Point required");
    return {x:number(p.x,0,1,"x"),y:number(p.y,0,1,"y")};
  }
  function segment(a,b){
    a=point(a);b=point(b);
    if(a.x===b.x&&a.y===b.y)throw new RangeError("Zero-length segment");
    return {a,b};
  }
  function list(walls){
    if(!Array.isArray(walls))throw new TypeError("Walls must be an array");
    const out=[];
    for(let i=0;i<walls.length;i++){
      if(!Object.hasOwn(walls,i)||!walls[i])throw new TypeError("Missing wall");
      out.push(segment(walls[i].a,walls[i].b));
    }
    return out;
  }
  function rectangle(a,b){
    a=point(a);b=point(b);
    const left=Math.min(a.x,b.x),right=Math.max(a.x,b.x);
    const top=Math.min(a.y,b.y),bottom=Math.max(a.y,b.y);
    if(left===right||top===bottom)throw new RangeError("Rectangle needs positive width and height");
    return polygon([{x:left,y:top},{x:right,y:top},{x:right,y:bottom},{x:left,y:bottom}]);
  }
  function outline(margin){
    number(margin,0,.5,"outline margin");
    if(margin===.5)throw new RangeError("Outline margin must be less than one half");
    return rectangle({x:margin,y:margin},{x:1-margin,y:1-margin});
  }
  function polygon(points){
    if(!Array.isArray(points)||points.length<3)throw new RangeError("Polygon needs at least three points");
    const vertices=[];
    for(let i=0;i<points.length;i++){
      if(!Object.hasOwn(points,i))throw new TypeError("Missing polygon point");
      vertices.push(point(points[i]));
    }
    // Includes last-to-first; do not repeat the first point to close.
    return vertices.map((p,i)=>segment(p,vertices[(i+1)%vertices.length]));
  }
  // 'at' is the fraction along a -> b, as in MapEditorCore.splitSegment.
  // widthFraction is an absolute Euclidean length in picture fractions,
  // NOT a fraction of the selected wall. Return the two solid pieces
  // in their original wall's position, and the separate door gap.
  function withDoor(walls,index,at,widthFraction){
    const out=list(walls);
    if(!Number.isInteger(index)||index<0||index>=out.length)
      throw new RangeError("Unknown wall index");
    number(at,0,1,"door position");
    number(widthFraction,0,Math.SQRT2,"door width");
    if(widthFraction===0)throw new RangeError("Door width must be positive");
    const {a,b}=out[index],dx=b.x-a.x,dy=b.y-a.y,length=Math.hypot(dx,dy);
    if(widthFraction>length)throw new RangeError("Door gap is longer than the wall");
    const before=at*length-widthFraction/2,after=(1-at)*length-widthFraction/2;
    // Permit an exact minimum piece despite ordinary floating error.
    const tolerance=8*Number.EPSILON*Math.max(1,length);
    if(before<MIN_PIECE-tolerance||after<MIN_PIECE-tolerance)
      throw new RangeError("Door must leave at least 0.001 of the picture on each side");
    const start=at-widthFraction/(2*length),end=at+widthFraction/(2*length);
    const along=t=>({x:a.x+dx*t,y:a.y+dy*t});
    const gap=segment(along(start),along(end));
    out.splice(index,1,segment(a,gap.a),segment(gap.b,b));
    return {walls:out,gap};
  }
  const near=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y)<=MATCH_DISTANCE;
  const same=(a,b)=>(near(a.a,b.a)&&near(a.b,b.b))||(near(a.a,b.b)&&near(a.b,b.a));
  function dedupe(existing,added){
    const old=list(existing),fresh=list(added),out=[];
    // Compare whole endpoints, not collinear overlap. Preserve the first
    // occurrence and input order, also dropping repeats within this batch.
    for(const wall of fresh){
      if(old.some(s=>same(s,wall))||out.some(s=>same(s,wall)))continue;
      out.push(wall);
    }
    return out;
  }
  // Subtract covered intervals from a new side only. The existing lines
  // are never edited. Use the room check's collinearity test supplied by
  // the editor; the dominant axis preserves exact grid coordinates.
  function uncovered(existing,added,collinear){
    const old=list(existing),out=[];
    for(const side of dedupe(old,added)){
      const axis=Math.abs(side.b.x-side.a.x)>=Math.abs(side.b.y-side.a.y)?"x":"y";
      const other=axis==="x"?"y":"x",start=side.a[axis],end=side.b[axis],direction=Math.sign(end-start),
        length=Math.abs(end-start),at=p=>direction*(p[axis]-start);
      const spans=[];
      for(const s of [...old,...out]){
        if(!collinear(s.a,side)||!collinear(s.b,side))continue;
        const a=at(s.a),b=at(s.b),lo=Math.max(0,Math.min(a,b)),hi=Math.min(length,Math.max(a,b));
        if(hi>lo)spans.push({lo,hi,first:a<=b?s.a:s.b,last:a<=b?s.b:s.a});
      }
      spans.sort((a,b)=>a.lo-b.lo);
      // Use the actual covering endpoint's axis coordinate, not a
      // round trip through a fractional interpolation of that coordinate.
      const onSide=q=>{
        const v=q[axis],t=(v-start)/(end-start);
        return {[axis]:v,[other]:side.a[other]+(side.b[other]-side.a[other])*t};
      };
      let cursor=0,from=side.a;
      for(const span of spans){
        if(span.lo>cursor)out.push(segment(from,onSide(span.first)));
        if(span.hi>cursor){
          cursor=span.hi;
          from=cursor===length?side.b:onSide(span.last);
        }
      }
      if(cursor<length)out.push(segment(from,side.b));
    }
    return out;
  }
  return Object.freeze({rectangle,outline,withDoor,polygon,dedupe,uncovered});
});
