"use strict";
(function(root,factory){
  if(typeof module==="object"&&module.exports)module.exports=factory();
  else root.DarknessDraw=factory();
})(typeof globalThis==="object"?globalThis:this,function(){
  // Call on a dedicated, already-cleared map overlay context in picture
  // coordinates. No clearing, compositing, transforms or DOM access here.
  // explored is fogFor's result (only exploredNotVisible is used).
  // hidden: squares the DM hid by hand. They are never left clear, wherever
  // the sight polygons lie: dark, or the lighter shade where also explored.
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
  function draw(ctx,{shape,width,height,explored,grid,hidden,style={}}){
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
    const cells=explored?.exploredNotVisible??[],hid=[...new Set(hidden??[])];
    // the path of a list of squares, each named once
    let squares=()=>()=>{};
    if(cells.length||hid.length){
      if(!grid)throw new TypeError("Grid required for explored squares");
      const w=grid.width,h=grid.height,s=grid.squareSizePx??w/grid.squaresAcross,x=grid.offsetXPx??0,y=grid.offsetYPx??0;
      if(![w,h,s,x,y].every(Number.isFinite)||w<=0||h<=0||s<=0||x<0||y<0||x>=s||y>=s)throw new RangeError("Invalid exploration grid");
      const whole=n=>Math.floor(n+8*Number.EPSILON*Math.max(1,Math.abs(n)));
      const cols=whole((w-x)/s),rows=whole((h-y)/s);
      squares=list=>{
        for(const i of list)if(!Number.isInteger(i)||i<0||i>=cols*rows)throw new RangeError("Invalid explored square");
        return ()=>{for(const i of list)ctx.rect((x+(i%cols)*s)*width/w,(y+Math.floor(i/cols)*s)*height/h,s*width/w,s*height/h);};
      };
    }
    const known=new Set(cells),cellPath=squares([...known]);
    function fill(color){ctx.fillStyle=color;ctx.fillRect(0,0,width,height);}
    // shape.art: the painted walls seen with the room (engine/wall-art.js), rectangles [x0,y0,x1,y1] in fractions of the
    // picture that do not overlap. They are left clear like what the sight polygons hold.
    const art=shape.art??[];
    if(!Array.isArray(art)||art.some(r=>!Array.isArray(r)||r.length!==4||!r.every(n=>Number.isFinite(n)&&n>=0&&n<=1)))throw new TypeError("Invalid wall art");
    const shaded=()=>obscured(0,()=>{
      if(!cells.length)return fill(dark);
      clipped(()=>{rect();cellPath();},"evenodd",()=>fill(dark));
      clipped(cellPath,"nonzero",()=>fill(remembered));
    });
    const veil=()=>art.length?clipped(()=>{rect();for(const [x0,y0,x1,y1] of art)ctx.rect(x0*width,y0*height,(x1-x0)*width,(y1-y0)*height);},"evenodd",shaded):shaded();
    ctx.save();
    try{
      if(!hid.length)veil();
      else{
        // everything but the hidden squares as ever, then each hidden square whole: none is painted twice
        const lost=[],kept=[],all=squares(hid);
        for(const i of hid)(known.has(i)?kept:lost).push(i);
        clipped(()=>{rect();all();},"evenodd",veil);
        if(lost.length)clipped(squares(lost),"nonzero",()=>fill(dark));
        if(kept.length)clipped(squares(kept),"nonzero",()=>fill(remembered));
      }
    }finally{ctx.restore();}
  }
  // Does this point of the picture lie in what the shape shows? A hero whose own place does not stands in the dark.
  function shows(shape,x,y){
    const within=poly=>{
      let inside=false;
      for(let i=0,j=poly.length-1;i<poly.length;j=i++){
        const a=poly[i],b=poly[j];
        if((a.y>y)!==(b.y>y)&&x<(b.x-a.x)*(y-a.y)/(b.y-a.y)+a.x)inside=!inside;
      }
      return inside;
    };
    return regionsOf(shape).some(r=>Array.isArray(r)?within(r):r.lit.some(within));
  }
  return Object.freeze({draw,shows});
});
