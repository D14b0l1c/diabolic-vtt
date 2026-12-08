"use strict";
(function(root,factory){
  if(typeof module==="object" && module.exports) module.exports=factory();
  else root.GridClickAlign=factory();
})(typeof globalThis==="object"?globalThis:this,function(){
  "use strict";
  function finite(n,label){
    if(typeof n!=="number"||!Number.isFinite(n))throw new RangeError(label+" must be finite");
    return n;
  }
  function wrap(n,size){
    const r=n%size;
    const q=r<0?r+size:r;
    return q===size||q===0?0:q;
  }
  function sizeCheck(size){
    finite(size,"Square size");
    if(size<1||size>100000)throw new RangeError("Square size must be between 1 and 100000 pixels");
    return size;
  }
  function fromTwoPoints({a,b,squaresBetween=1,width,height}){
    finite(width,"Picture width");finite(height,"Picture height");
    if(width<=0||height<=0)throw new RangeError("Picture dimensions must be positive");
    if(!Number.isSafeInteger(squaresBetween)||squaresBetween<1)throw new RangeError("Squares between must be a positive integer");
    for(const p of [a,b]){
      if(!p||!Number.isFinite(p.x)||!Number.isFinite(p.y)||p.x<0||p.x>width||p.y<0||p.y>height)
        throw new RangeError("Both grid crossings must be inside the picture");
    }
    const distance=Math.max(Math.abs(a.x-b.x),Math.abs(a.y-b.y));
    if(distance<4)throw new RangeError("Grid crossings are too close: use at least 4 pixels along the dominant axis");
    const squareSizePx=sizeCheck(distance/squaresBetween);
    const columns=width/squareSizePx;
    const tolerance=8*Number.EPSILON*Math.max(1,columns);
    if(columns<5-tolerance||columns>120+tolerance)throw new RangeError("Alignment must have between 5 and 120 squares across the picture");
    return {squareSizePx,offsetXPx:wrap(a.x,squareSizePx),offsetYPx:wrap(a.y,squareSizePx)};
  }
  function nudge(calibration,{dx=0,dy=0,dSize=0}={}){
    const old=sizeCheck(calibration.squareSizePx);
    for(const key of ["offsetXPx","offsetYPx"]){
      const n=finite(calibration[key],key);
      if(n<0||n>=old)throw new RangeError(key+" must be inside one square");
    }
    const squareSizePx=sizeCheck(old+finite(dSize,"Size adjustment"));
    return {squareSizePx,offsetXPx:wrap(finite(calibration.offsetXPx+finite(dx,"Horizontal adjustment"),"Horizontal offset"),squareSizePx),
      offsetYPx:wrap(finite(calibration.offsetYPx+finite(dy,"Vertical adjustment"),"Vertical offset"),squareSizePx)};
  }
  // Display only. Never use this string as the calibration itself.
  function formatField(value){
    finite(value,"Alignment value");
    return String(Number(value.toFixed(2)));
  }
  return Object.freeze({fromTwoPoints,nudge,formatField});
});
