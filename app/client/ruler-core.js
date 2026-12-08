"use strict";
// The arithmetic of the measuring ruler. No page, no drawing: ruler.js does those.
(function(root,factory){
  if(typeof module==="object" && module.exports) module.exports=factory();
  else root.RulerCore=factory();
})(typeof globalThis==="object"?globalThis:this,function(){
  "use strict";
  const FEET_PER_SQUARE=5;
  const finite=n=>typeof n==="number"&&Number.isFinite(n);
  const clamp=(v,min,max)=>Math.max(min,Math.min(max,v));
  // A place on screen as a place in the picture, in picture pixels. rect is the picture's box on screen: the zoom and the
  // pan are already in it.
  function picturePoint(rect,width,height,clientX,clientY){
    if(!rect||!(rect.width>0)||!(rect.height>0)||![rect.left,rect.top,width,height,clientX,clientY].every(finite))return null;
    return {x:(clientX-rect.left)/rect.width*width,y:(clientY-rect.top)/rect.height*height};
  }
  // The square a picture point is in. A point outside the picture counts as the nearest square whose centre is inside it.
  function axisSquare(px,size,offset,length){
    const first=Math.ceil(-offset/size-.5)+0,last=Math.max(first,Math.floor((length-offset)/size-.5));
    return clamp(Math.floor((clamp(px,0,length)-offset)/size),first,last);
  }
  function squareAt(grid,p){
    if(!grid||!p||![grid.width,grid.height,grid.squareSizePx,grid.offsetXPx,grid.offsetYPx,p.x,p.y].every(finite))return null;
    if(!(grid.width>0)||!(grid.height>0)||!(grid.squareSizePx>0))return null;
    const size=grid.squareSizePx;
    const col=axisSquare(p.x,size,grid.offsetXPx,grid.width),row=axisSquare(p.y,size,grid.offsetYPx,grid.height);
    return {col,row,x:grid.offsetXPx+(col+.5)*size,y:grid.offsetYPx+(row+.5)*size};
  }
  const label=squares=>squares*FEET_PER_SQUARE+" ft ("+squares+(squares===1?" square)":" squares)");
  // From the square under a to the square under b. A diagonal step counts as one square, so the distance is the longer of
  // the two sides. from and to are square centres in picture pixels.
  function measure(grid,a,b){
    const from=squareAt(grid,a),to=squareAt(grid,b);
    if(!from||!to)return null;
    const squares=Math.max(Math.abs(to.col-from.col),Math.abs(to.row-from.row));
    return {from,to,squares,feet:squares*FEET_PER_SQUARE,label:label(squares)};
  }
  return Object.freeze({FEET_PER_SQUARE,picturePoint,squareAt,measure,label});
});
