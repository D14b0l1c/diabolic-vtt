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
  // ----- height (Phase 16C, the 3D ruler) -----
  // Game rule (2014 grid): the rules distance is the longer of the flat grid distance and the height difference, the same
  // "longer side" rule as a diagonal on the flat. Reach and range checks use it, unrounded. The geometric distance is the
  // straight line through the air between the two square centres, shown for information, rounded to the nearest foot.
  const rulesFeet=(flatFeet,heightFeet)=>Math.max(flatFeet,Math.abs(heightFeet));
  const geometricFeet=(flatFeetX,flatFeetY,heightFeet)=>Math.hypot(flatFeetX,flatFeetY,heightFeet);
  const knownFt=v=>typeof v==="number"&&Number.isFinite(v);
  // measure, with the heights of its two ends in feet. A height is a number when this screen knows it, null when it does not
  // (a player never learns the ground away from their own tokens), undefined while it is still being asked for. When both are
  // known and differ the line says the flat distance, the height difference, the rules distance and the geometric one. When a
  // height is not known and the other end is known to be off the 0 ft ground, it says "height unknown". Otherwise (no height
  // anywhere, or both ends level) the line is exactly the flat one.
  function measure3d(grid,a,b,heights){
    const m=measure(grid,a,b);
    if(!m)return null;
    const fromFt=heights?heights.fromFt:undefined,toFt=heights?heights.toFt:undefined;
    const flat={...m,flatFeet:m.feet,heightFeet:null,rulesFeet:m.feet,geometricFeet:null};
    if(knownFt(fromFt)&&knownFt(toFt)){
      const rise=Math.round(toFt)-Math.round(fromFt);
      if(rise===0)return {...flat,heightFeet:0};
      const dx=(m.to.col-m.from.col)*FEET_PER_SQUARE,dy=(m.to.row-m.from.row)*FEET_PER_SQUARE;
      const rules=rulesFeet(m.feet,rise),geo=geometricFeet(dx,dy,rise);
      return {...flat,heightFeet:rise,rulesFeet:rules,geometricFeet:geo,
        label:m.feet+" ft flat ("+m.squares+(m.squares===1?" square)":" squares)")+" · "+Math.abs(rise)+" ft "+(rise>0?"up":"down")+
          " · "+rules+" ft rules · "+Math.round(geo)+" ft geometric"};
    }
    const unknown=[fromFt,toFt].some(v=>v===null),offGround=[fromFt,toFt].some(v=>knownFt(v)&&Math.round(v)!==0);
    return unknown&&offGround?{...flat,label:m.label+" · height unknown"}:flat;
  }
  return Object.freeze({FEET_PER_SQUARE,picturePoint,squareAt,measure,label,rulesFeet,geometricFeet,measure3d});
});
