"use strict";
const Vision=require("./vision");

// SRD 5.1 light radii, in feet. dimFeet is the TOTAL radius, not
// the additional distance beyond bright light. A bullseye lantern
// projects a cone and is deliberately omitted from these radial sources.
const table=Object.freeze({
  candle:Object.freeze({brightFeet:5,dimFeet:10}),
  torch:Object.freeze({brightFeet:20,dimFeet:40}),
  lamp:Object.freeze({brightFeet:15,dimFeet:45}),
  "hooded-lantern":Object.freeze({brightFeet:30,dimFeet:60}),
  light:Object.freeze({brightFeet:20,dimFeet:40})
});
function sources(){return table;}
function lights({tokens,carried,map}){
  if(!Array.isArray(tokens))throw new TypeError("Tokens must be an array");
  if(!carried||typeof carried!=="object"||Array.isArray(carried)||
     ![Object.prototype,null].includes(Object.getPrototypeOf(carried)))
    throw new TypeError("Carried lights must be a plain object");
  const out=[];
  for(const t of tokens){
    if(!t||t.map!==map||typeof t.id!=="string"||!Object.hasOwn(carried,t.id))continue;
    const key=carried[t.id];
    if(typeof key!=="string"||!Object.hasOwn(table,key))continue;
    // Token coordinates are normalized x and y, not picture pixels.
    if(!Number.isFinite(t.x)||!Number.isFinite(t.y)||t.x<0||t.x>1||t.y<0||t.y>1)continue;
    out.push({position:{x:t.x,y:t.y},...table[key]});
  }
  return out;
}
function merge({config,lights}){
  // Validate the room before adding anything. Never discard authored
  // lights or try to repair an invalid room configuration here.
  const room=Vision.validateConfig(config);
  if(!Array.isArray(lights))throw new TypeError("Carried light entries must be an array");
  // The engine has an absolute light limit AND a room-specific ray
  // budget. Respect both so even a detailed, otherwise valid room
  // remains valid when heroes bring lights into it.
  const max=Math.min(Vision.LIMITS.lights,Vision.complexity(room).maxLights);
  const count=Math.min(lights.length,Math.max(0,max-room.lights.length));
  const combined=Vision.validateConfig({...room,lights:room.lights.concat(lights.slice(0,count))});
  return {config:combined,dropped:lights.length-count};
}
module.exports=Object.freeze({sources,lights,merge});
