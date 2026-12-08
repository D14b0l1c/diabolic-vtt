"use strict";
(function(root,factory){
  if(typeof module==="object" && module.exports) module.exports=factory();
  else root.MapGrid=factory();
})(typeof globalThis==="object"?globalThis:this,function(){
  "use strict";
  function finite(v,min,max,label){
    if(typeof v!=="number"||!Number.isFinite(v)||v<min||v>max) throw new RangeError("Invalid "+label);
    return v;
  }
  const clamp=(v,min,max)=>Math.max(min,Math.min(max,v));
  function createGrid(width,height,squaresAcross,calibration){
    finite(width,1,100000,"image width"); finite(height,1,100000,"image height");
    finite(squaresAcross,5,120,"squares across");
    if(!Number.isInteger(squaresAcross)) throw new RangeError("Legacy squares across must be an integer");
    const calibrated=calibration!==undefined&&calibration!==null;
    let squareSizePx=width/squaresAcross, offsetXPx=0,offsetYPx=0;
    if(calibrated){
      if(typeof calibration!=="object"||Array.isArray(calibration)||Object.keys(calibration).length!==3||
        !["squareSizePx","offsetXPx","offsetYPx"].every(k=>Object.hasOwn(calibration,k))) throw new TypeError("Invalid grid calibration fields");
      squareSizePx=finite(calibration.squareSizePx,1,100000,"square size");
      offsetXPx=finite(calibration.offsetXPx,0,squareSizePx,"horizontal offset");
      offsetYPx=finite(calibration.offsetYPx,0,squareSizePx,"vertical offset");
      if(offsetXPx>=squareSizePx||offsetYPx>=squareSizePx) throw new RangeError("Offsets must be smaller than one square");
    }
    // Preserve the server's original arithmetic order on the legacy path.
    const cols=calibrated?width/squareSizePx:squaresAcross;
    const rows=calibrated?height/squareSizePx:cols*height/width;
    const whole=q=>Math.floor(q+8*Number.EPSILON*Math.max(1,Math.abs(q)));
    const lastCol=calibrated?whole((width-offsetXPx)/squareSizePx)-1:Math.max(0,Math.floor(cols)-1);
    const lastRow=calibrated?whole((height-offsetYPx)/squareSizePx)-1:Math.max(0,Math.floor(rows)-1);
    function axisSnap(px,size,offset,last){
      const n=Math.max(1,Math.round(size)), q=(px-offset)/squareSizePx;
      if(calibrated){
        requireFullSquares();
        const index=n%2?clamp(Math.floor(q),0,last)+.5:clamp(Math.round(q),0,last+1);
        return offset+index*squareSizePx;
      }
      return offset+(n%2?(Math.floor(q)+.5)*squareSizePx:Math.round(q)*squareSizePx);
    }
    // Pixel inputs and outputs; size is the existing token size in squares.
    function snapPoint(p,size=1){return {x:axisSnap(p.x,size,offsetXPx,lastCol),y:axisSnap(p.y,size,offsetYPx,lastRow)};}
    function snapNormalized(p,size=1){
      const q=snapPoint(p,size);return {x:clamp(q.x/width,0,1),y:clamp(q.y/height,0,1)};
    }
    function squareOf(p){
      return {col:Math.floor((p.x-offsetXPx)/squareSizePx),row:Math.floor((p.y-offsetYPx)/squareSizePx)};
    }
    function squareCenter(col,row){
      return {x:offsetXPx+(col+.5)*squareSizePx,y:offsetYPx+(row+.5)*squareSizePx};
    }
    function arrivalSquareToPoint(col,row){
      if(!calibrated)return {x:(col+.5)/cols,y:(row+.5)/rows};
      const p=squareCenter(col,row);return {x:p.x/width,y:p.y/height};
    }
    function requireFullSquares(){
      if(lastCol<0||lastRow<0)throw new RangeError("Calibration has no complete square inside the image");
    }
    function arrivalSquare(p,preferredColumn=false){
      requireFullSquares();
      const col=calibrated?Math.floor((p.x*width-offsetXPx)/squareSizePx):Math.floor(cols*p.x);
      const row=calibrated?Math.floor((p.y*height-offsetYPx)/squareSizePx):Math.floor(rows*p.y);
      // Existing authored arrival columns intentionally were not clamped; default
      // free-square placement and arrival rows were clamped. Preserve both paths.
      return {col:!calibrated&&preferredColumn?col:clamp(col,0,lastCol),row:clamp(row,0,lastRow)};
    }
    function arrivalCandidates(arr){
      const r0=arrivalSquare({x:0,y:arr.y[0]}).row,r1=arrivalSquare({x:0,y:arr.y[1]}).row;
      const step=r0>r1?-1:1,result=[];
      // Bound work even for unusually high resolution images and tiny squares.
      if(Math.abs(r1-r0)+1>100000)throw new RangeError("Too many arrival rows");
      for(let r=r0;step>0?r<=r1:r>=r1;r+=step)
        for(const x of arr.x.slice(0,12))result.push(arrivalSquareToPoint(arrivalSquare({x,y:0},true).col,r));
      return result;
    }
    const tokenSize=size=>squareSizePx*size;
    // Euclidean physical distance, not a movement-cost or diagonal-rule policy.
    const distanceFeet=(a,b)=>Math.hypot(b.x-a.x,b.y-a.y)/squareSizePx*5;
    const isFree=(p,taken)=>!taken.some(o=>Math.abs(o.x-p.x)<.9/cols&&Math.abs(o.y-p.y)<.9/rows);
    return Object.freeze({width,height,calibrated,squareSizePx,offsetXPx,offsetYPx,cols,rows,lastCol,lastRow,
      snapPoint,snapNormalized,squareOf,squareCenter,arrivalSquare,arrivalSquareToPoint,arrivalCandidates,tokenSize,distanceFeet,isFree});
  }
  return Object.freeze({createGrid});
});
