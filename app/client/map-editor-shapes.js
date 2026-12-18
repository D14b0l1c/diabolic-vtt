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
  // Browser-side terrain validation mirrors engine/terrain.js; the server remains authoritative.
  const terrain=(()=>{
    const MAX_AREAS=64,MAX_POINTS=32,MAX_LABEL=60,EPS=1e-10;
    const FLAGS=["difficultTerrain","obscured","hazard"];
    // Elevation (Phase 16A): a flat height or a slope (stairs, ramp), whole feet from -500 to 500.
    const MIN_FEET=-500,MAX_FEET=500,TOWARD=["up","down","left","right"];
    const own=(o,k)=>Object.hasOwn(o,k);
    function record(o,required,optional=[]){
      if(!o||typeof o!=="object"||Array.isArray(o)||![Object.prototype,null].includes(Object.getPrototypeOf(o))||
        required.some(k=>!own(o,k))||Reflect.ownKeys(o).some(k=>!required.includes(k)&&!optional.includes(k)))
        throw new TypeError("Invalid terrain fields.");
    }
    function point(p){
      record(p,["x","y"]);
      if(![p.x,p.y].every(n=>Number.isFinite(n)&&n>=0&&n<=1))throw new RangeError("Terrain points must be inside the picture.");
      return {x:p.x,y:p.y};
    }
    const cross=(a,b,c)=>(b.x-a.x)*(c.y-a.y)-(b.y-a.y)*(c.x-a.x);
    const same=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y)<=EPS;
    function on(p,a,b){
      return Math.abs(cross(a,b,p))<=EPS*Math.hypot(b.x-a.x,b.y-a.y)&&
        p.x>=Math.min(a.x,b.x)-EPS&&p.x<=Math.max(a.x,b.x)+EPS&&
        p.y>=Math.min(a.y,b.y)-EPS&&p.y<=Math.max(a.y,b.y)+EPS;
    }
    function intersects(a,b,c,d){
      if(on(a,c,d)||on(b,c,d)||on(c,a,b)||on(d,a,b))return true;
      return (cross(a,b,c)>0)!==(cross(a,b,d)>0)&&(cross(c,d,a)>0)!==(cross(c,d,b)>0);
    }
    function edges(poly){return poly.map((a,i)=>[a,poly[(i+1)%poly.length]]);}
    function polygon(points){
      if(!Array.isArray(points)||points.length<3||points.length>MAX_POINTS)throw new RangeError("A terrain area needs 3 to 32 points.");
      const poly=Array.from(points,point),n=poly.length;
      for(let i=0;i<n;i++)for(let j=i+1;j<n;j++)if(same(poly[i],poly[j]))throw new RangeError("Terrain points must be distinct.");
      const sides=edges(poly);
      for(let i=0;i<n;i++){
        const [a,b]=sides[i],c=poly[(i+2)%n];
        if(on(c,a,b)||on(a,b,c))throw new RangeError("Terrain edges must not overlap.");
        for(let j=i+1;j<n;j++){
          if(j===i+1||i===0&&j===n-1)continue;
          if(intersects(a,b,...sides[j]))throw new RangeError("Terrain edges must not cross or touch each other.");
        }
      }
      const area=sides.reduce((sum,[a,b])=>sum+a.x*b.y-a.y*b.x,0);
      if(Math.abs(area)<=EPS)throw new RangeError("A terrain area must have a nonzero area.");
      return poly;
    }
    function feet(v){
      if(!Number.isInteger(v)||v<MIN_FEET||v>MAX_FEET)throw new RangeError("A terrain height must be a whole number of feet from -500 to 500.");
      return v;
    }
    function validate(areas){
      if(!Array.isArray(areas)||areas.length>MAX_AREAS)throw new RangeError("A room holds at most 64 terrain areas.");
      const ids=new Set();
      return Array.from(areas,a=>{
        record(a,["points",...FLAGS],["label","elevation","slope","underFt","levelId"]);
        const out={points:polygon(a.points)};
        if(own(a,"label")){
          if(typeof a.label!=="string"||a.label.length>MAX_LABEL||/[\x00-\x1f\x7f]/.test(a.label))throw new TypeError("A terrain label must be at most 60 characters on one line.");
          if(a.label.trim())out.label=a.label.trim();
        }
        for(const k of FLAGS){
          if(typeof a[k]!=="boolean")throw new TypeError("Terrain properties must be true or false.");
          out[k]=a[k];
        }
        if(own(a,"elevation")&&own(a,"slope"))throw new TypeError("A terrain area has a height or a slope, not both.");
        if(own(a,"elevation"))out.elevation=feet(a.elevation);
        if(own(a,"slope")){
          record(a.slope,["toward","fromFt","toFt"]);
          if(!TOWARD.includes(a.slope.toward))throw new RangeError("A slope rises toward up, down, left or right.");
          out.slope={toward:a.slope.toward,fromFt:feet(a.slope.fromFt),toFt:feet(a.slope.toFt)};
        }
        // Phase 16F: a level surface (bridge, balcony) has an underside below its top
        if(own(a,"underFt")){
          if(!own(out,"elevation"))throw new TypeError("A level surface is flat: give it a height, not a slope.");
          if(!Number.isInteger(a.underFt)||a.underFt<MIN_FEET||a.underFt>=out.elevation)throw new RangeError("A level surface's underside is a whole number of feet below its top, from -500 up.");
          out.underFt=a.underFt;
        }
        // its levelId names it for the tokens standing on it and the walls standing on it, through edits of its height
        if(own(a,"levelId")){
          if(!own(out,"underFt"))throw new TypeError("Only a level surface has a level id.");
          if(typeof a.levelId!=="string"||!/^[A-Za-z0-9_-]{1,40}$/.test(a.levelId))throw new RangeError("A level id is 1 to 40 letters, digits, - or _.");
          out.levelId=a.levelId;
        }
        if(own(out,"levelId")){if(ids.has(out.levelId))throw new RangeError("Two level surfaces have the same level id.");ids.add(out.levelId);}
        if(!FLAGS.some(k=>out[k])&&!own(out,"elevation")&&!out.slope)throw new RangeError("A terrain area needs at least one property.");
        return out;
      });
    }
    function contains(poly,p){
      let inside=false;
      for(const [a,b] of edges(poly)){
        if(on(p,a,b))return true;
        if((a.y>p.y)!==(b.y>p.y)&&p.x<(b.x-a.x)*(p.y-a.y)/(b.y-a.y)+a.x)inside=!inside;
      }
      return inside;
    }
    function areasAt(areas,at){
      const p=point(at);
      return validate(areas).flatMap((a,index)=>contains(a.points,p)?[index]:[]);
    }
    return Object.freeze({validate,contains});
  })();
  return Object.freeze({rectangle,outline,withDoor,polygon,dedupe,uncovered,terrain});
});
