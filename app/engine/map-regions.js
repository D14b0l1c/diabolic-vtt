"use strict";
// Named regions of a map: areas of whole squares the DM marks in the Map Builder, each with a tag (an element such as "fire").
// They are kept in the map's room setup (map-configs, "regions"), never sent to players, and read by the server alone: a
// creature with forms (engine/creature-forms.js) that ends a move in a region whose tag names another of its forms changes
// form. A region is a rectangle in fractions of the picture, { name, tag, x, y, w, h }, drawn as whole squares by the page.
(function(root,factory){
  if(typeof module==="object"&&module.exports)module.exports=factory();
  else root.MapRegions=factory();
})(typeof globalThis==="object"?globalThis:this,function(){
  const MAX_REGIONS=64,MAX_NAME=60,EPS=1e-9;
  const TAG=/^[a-z][a-z0-9-]{0,39}$/;
  const plain=(s,max)=>typeof s==="string"&&s.trim().length>0&&s.length<=max&&!/[\x00-\x1f\x7f<>]/.test(s);
  const unit=n=>typeof n==="number"&&Number.isFinite(n)&&n>=0&&n<=1;
  function record(o){
    if(!o||typeof o!=="object"||Array.isArray(o)||![Object.prototype,null].includes(Object.getPrototypeOf(o)))throw new TypeError("A region must be an object.");
    for(const k of Reflect.ownKeys(o))if(!["name","tag","x","y","w","h"].includes(k))throw new TypeError("region: unknown field "+String(k));
  }
  // One region as it is kept. Throws on anything else.
  function region(o){
    record(o);
    if(!plain(o.name,MAX_NAME))throw new TypeError("A region needs a name of at most 60 characters on one line.");
    if(typeof o.tag!=="string"||!TAG.test(o.tag))throw new TypeError("A region's tag is a short lower-case word (letters, digits, -), such as fire.");
    if(![o.x,o.y,o.w,o.h].every(unit)||!(o.w>0)||!(o.h>0)||o.x+o.w>1+EPS||o.y+o.h>1+EPS)throw new RangeError("A region must be a rectangle inside the picture.");
    return {name:o.name.trim(),tag:o.tag,x:o.x,y:o.y,w:o.w,h:o.h};
  }
  function validate(list){
    if(!Array.isArray(list)||list.length>MAX_REGIONS)throw new RangeError("A room holds at most 64 regions.");
    return Array.from(list,region);
  }
  // The regions whose inside holds the point p (fractions of the picture): strictly inside, so a point on an edge is in neither
  // region the edge divides. The token's centre is the point (a token standing on a boundary line keeps its form).
  function at(list,p){
    if(!Array.isArray(list)||!p||!unit(p.x)||!unit(p.y))return [];
    return list.filter(r=>r&&p.x>r.x+EPS&&p.x<r.x+r.w-EPS&&p.y>r.y+EPS&&p.y<r.y+r.h-EPS);
  }
  // The one tag at p: null outside every region, and null where regions with different tags overlap (the DM is told).
  function tagAt(list,p){
    const tags=[...new Set(at(list,p).map(r=>r.tag))];
    return tags.length===1?tags[0]:null;
  }
  function overlapAt(list,p){return new Set(at(list,p).map(r=>r.tag)).size>1;}
  return Object.freeze({MAX_REGIONS,TAG,region,validate,at,tagAt,overlapAt});
});
