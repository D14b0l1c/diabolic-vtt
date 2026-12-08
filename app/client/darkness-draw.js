"use strict";
(function(root,factory){
  if(typeof module==="object"&&module.exports)module.exports=factory();
  else root.DarknessDraw=factory();
})(typeof globalThis==="object"?globalThis:this,function(){
  // Call on a dedicated, already-cleared map overlay context in picture
  // coordinates. No clearing, compositing, transforms or DOM access here.
  // explored is fogFor's result (only exploredNotVisible is used).
  // A packed polygon (engine/sight-shape.js): five base-64 digits a point,
  // x*16384+y in integers of 1/10000. Anything else is refused.
  const DIGITS="ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
  function unpack(text){
    if(typeof text!=="string"||text.length%5)throw new TypeError("Invalid packed polygon");
    const poly=[];
    for(let i=0;i<text.length;i+=5){
      let v=0;
      for(let k=0;k<5;k++){
        const d=DIGITS.indexOf(text[i+k]);
        if(d<0)throw new TypeError("Invalid packed polygon");
        v=v*64+d;
      }
      const x=Math.floor(v/16384),y=v%16384;
      if(x>10000||y>10000)throw new RangeError("Invalid packed coordinate");
      poly.push({x:x/10000,y:y/10000});
    }
    return poly;
  }
  // The regions of either form of shape as polygons: a packed shape keeps
  // each lit area once in shape.areas and its regions name them by index.
  function regionsOf(shape){
    if(!Array.isArray(shape.see))throw new TypeError("Invalid sight shape");
    const areas=Array.isArray(shape.areas)?shape.areas.map(unpack):[];
    const poly=v=>{
      if(typeof v==="string")return unpack(v);
      if(!Array.isArray(v))throw new TypeError("Invalid sight polygon");
      return v;
    };
    const lit=m=>{
      if(typeof m!=="number")return poly(m);
      if(!Number.isInteger(m)||m<0||m>=areas.length)throw new RangeError("Invalid lit area");
      return areas[m];
    };
    return shape.see.map(r=>{
      if(typeof r==="string"||Array.isArray(r))return poly(r);
      if(!r||!Array.isArray(r.lit))throw new TypeError("Invalid sight region");
      return {los:poly(r.los),lit:r.lit.map(lit)};
    });
  }
  function draw(ctx,{shape,width,height,explored,grid,style={}}){
    if(!Number.isFinite(width)||width<=0||!Number.isFinite(height)||height<=0)throw new RangeError("Invalid canvas size");
    const regions=regionsOf(shape);
    const dark=style.dark??"#111318",remembered=style.explored??"rgba(17,19,24,0.55)";
    const rect=()=>ctx.rect(0,0,width,height);
    function path(poly){
      if(poly.length<3)return;
      ctx.moveTo(poly[0].x*width,poly[0].y*height);
      for(let i=1;i<poly.length;i++)ctx.lineTo(poly[i].x*width,poly[i].y*height);
      ctx.closePath();
    }
    function clipped(build,rule,fn){
      ctx.save();
      try{ctx.beginPath();build();ctx.clip(rule);fn();}finally{ctx.restore();}
    }
    const outside=(poly,fn)=>clipped(()=>{rect();path(poly);},"evenodd",fn);
    const inside=(poly,fn)=>clipped(()=>path(poly),"nonzero",fn);
    // Outside the union of masks = intersection of their complements.
    function outsideMasks(masks,i,fn){
      if(i===masks.length)return fn();
      outside(masks[i],()=>outsideMasks(masks,i+1,fn));
    }
    // Partition the complement of each visible region into disjoint clips:
    // outside LOS, OR inside LOS and outside every lit mask.
    // Recursing over viewers intersects their complements. This is exact
    // for overlapping polygons and never paints inside any visible region.
    function obscured(i,fn){
      if(i===regions.length)return fn();
      const r=regions[i],next=()=>obscured(i+1,fn);
      if(Array.isArray(r))return outside(r,next);
      if(!r.lit.length)return next();
      outside(r.los,next);
      inside(r.los,()=>outsideMasks(r.lit,0,next));
    }
    const cells=explored?.exploredNotVisible??[];
    let cellPath=()=>{};
    if(cells.length){
      if(!grid)throw new TypeError("Grid required for explored squares");
      const w=grid.width,h=grid.height,s=grid.squareSizePx??w/grid.squaresAcross,x=grid.offsetXPx??0,y=grid.offsetYPx??0;
      if(![w,h,s,x,y].every(Number.isFinite)||w<=0||h<=0||s<=0||x<0||y<0||x>=s||y>=s)throw new RangeError("Invalid exploration grid");
      const whole=n=>Math.floor(n+8*Number.EPSILON*Math.max(1,Math.abs(n)));
      const cols=whole((w-x)/s),rows=whole((h-y)/s),unique=[...new Set(cells)];
      for(const i of unique)if(!Number.isInteger(i)||i<0||i>=cols*rows)throw new RangeError("Invalid explored square");
      cellPath=()=>{for(const i of unique)ctx.rect((x+(i%cols)*s)*width/w,(y+Math.floor(i/cols)*s)*height/h,s*width/w,s*height/h);};
    }
    function fill(color){ctx.fillStyle=color;ctx.fillRect(0,0,width,height);}
    ctx.save();
    try{
      obscured(0,()=>{
        if(!cells.length)return fill(dark);
        clipped(()=>{rect();cellPath();},"evenodd",()=>fill(dark));
        clipped(cellPath,"nonzero",()=>fill(remembered));
      });
    }finally{ctx.restore();}
  }
  return Object.freeze({draw});
});
