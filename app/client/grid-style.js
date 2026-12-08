"use strict";
(function(root,factory){
  if(typeof module==="object" && module.exports) module.exports=factory();
  else root.GridStyle=factory();
})(typeof globalThis==="object"?globalThis:this,function(){
  "use strict";
  // All six base colours already occur in style.css. The ordinary grid
  // uses black at 40% opacity (#0006); the cyan alignment draft is a
  // separate, temporary editing indicator, not a saved grid style.
  const palette=Object.freeze([
    {name:"white",hex:"#fff"},
    {name:"black",hex:"#000"},
    {name:"cyan",hex:"#64dfff"},
    {name:"orange",hex:"#ff7a1a"},
    {name:"blue",hex:"#6d8cff"},
    {name:"green",hex:"#4cff7a"}
  ].map(Object.freeze));
  const strengths=Object.freeze({
    faint:Object.freeze({alpha:"3",thickness:.5}),
    normal:Object.freeze({alpha:"6",thickness:1}),
    strong:Object.freeze({alpha:"c",thickness:2})
  });
  function colours(){return palette;}
  function defaults(){return {colour:"black",strength:"normal"};}
  function validate(style){
    if(!style||typeof style!=="object"||Array.isArray(style)||
       ![Object.prototype,null].includes(Object.getPrototypeOf(style))||
       Reflect.ownKeys(style).length!==2||
       !Object.hasOwn(style,"colour")||!Object.hasOwn(style,"strength"))
      throw new TypeError("Grid style must contain only colour and strength");
    const {colour,strength}=style;
    if(!palette.some(c=>c.name===colour))throw new RangeError("Unknown grid colour");
    if(typeof strength!=="string"||!Object.hasOwn(strengths,strength))throw new RangeError("Unknown grid strength");
    return {colour,strength};
  }
  function css(style,squareSizePx){
    const s=validate(style);
    if(typeof squareSizePx!=="number"||!Number.isFinite(squareSizePx)||squareSizePx<=0)
      throw new RangeError("Grid square size must be positive and finite");
    const choice=palette.find(c=>c.name===s.colour),weight=strengths[s.strength];
    // Keep lines thinner than a square even on very fine grids. Otherwise
    // normal is the original one-picture-pixel line at exactly 40% alpha.
    const thickness=Math.min(weight.thickness,squareSizePx/2);
    const ink=choice.hex+ (choice.hex.length===4?weight.alpha:weight.alpha.repeat(2));
    const stop=ink+" "+thickness+"px, transparent "+thickness+"px";
    const gradients=["linear-gradient("+stop+")","linear-gradient(90deg, "+stop+")"];
    return {gradients,thickness,backgroundImage:gradients.join(", ")};
  }
  return Object.freeze({colours,validate,defaults,css});
});
