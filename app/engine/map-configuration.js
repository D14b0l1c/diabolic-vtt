"use strict";
const Vision = require("./vision.js");
const OneWay = require("./one-way.js");
const Terrain = require("./terrain.js");
const MAX_BYTES = 128 * 1024;
function object(v, required, optional, label) {
  if (!v || typeof v !== "object" || Array.isArray(v) || ![Object.prototype,null].includes(Object.getPrototypeOf(v))) throw new TypeError(label+" must be an object");
  for (const k of Reflect.ownKeys(v)) if (!required.includes(k) && !optional.includes(k)) throw new TypeError(label+": unknown field "+String(k));
  for (const k of required) if (!Object.hasOwn(v,k)) throw new TypeError(label+": missing "+k);
}
function mapURL(v) {
  if (typeof v !== "string" || v.length > 1024 || !/^\/(?:content\/Lairs\/images\/|map-uploads\/)[^/]+$/i.test(v)) throw new TypeError("Invalid map URL");
  let name;
  try { name = decodeURIComponent(v.slice(v.lastIndexOf("/")+1)); } catch { throw new TypeError("Invalid map URL encoding"); }
  if (/[/\\\x00-\x1f\x7f]/.test(name) || !/\.(png|jpe?g|webp|gif)$/i.test(name) || name === "." || name === "..") throw new TypeError("Invalid map filename");
  return v;
}
function ids(v, count, label, seen) {
  if (!Array.isArray(v) || v.length !== count) throw new TypeError(label+" must have one id per corresponding element");
  return Array.from(v, id => {
    if (typeof id !== "string" || !/^[a-z0-9][a-z0-9-]{0,59}$/.test(id) || seen.has(id)) throw new TypeError(label+": invalid or duplicate id");
    seen.add(id); return id;
  });
}
function finite(v,min,max,label) {
  if (typeof v !== "number" || !Number.isFinite(v) || v < min || v > max) throw new RangeError("Invalid "+label);
  return v;
}
function validateEnvelope(v, expectedMap) {
  object(v,["version","map","vision","doorIds","lightIds"],["grid","terrain"],"map configuration");
  if (v.version !== 1) throw new RangeError("Unsupported map configuration version");
  const map = mapURL(v.map);
  if (expectedMap !== undefined && map !== expectedMap) throw new Error("Configuration map URL does not match selected map");
  const vision = Vision.validateConfig(v.vision), seen = new Set();
  const oneWay = vision.walls.filter(w => w.blocks);
  if (oneWay.length) OneWay.validate(oneWay); // a room with none is not looked at
  const doorIds = ids(v.doorIds,vision.doors.length,"doorIds",seen), lightIds = ids(v.lightIds,vision.lights.length,"lightIds",seen);
  const out = {version:1,map,vision,doorIds,lightIds};
  if (Object.hasOwn(v,"grid")) {
    object(v.grid,["squareSizePx","offsetXPx","offsetYPx"],[],"grid");
    const squareSizePx=finite(v.grid.squareSizePx,1,100000,"grid.squareSizePx");
    const offsetXPx=finite(v.grid.offsetXPx,0,squareSizePx,"grid.offsetXPx"), offsetYPx=finite(v.grid.offsetYPx,0,squareSizePx,"grid.offsetYPx");
    if(offsetXPx===squareSizePx||offsetYPx===squareSizePx) throw new RangeError("Grid offsets must be smaller than one square");
    out.grid={squareSizePx,offsetXPx,offsetYPx};
  }
  if (Object.hasOwn(v,"terrain")) {
    const terrain=Terrain.validate(v.terrain);
    if(terrain.length)out.terrain=terrain;
  }
  return out;
}
// Structural validity and playability are separate: old setups must remain
// readable even when their effective sight geometry is too detailed.
function validatePlay(config) {
  return Vision.effectiveGeometry(config.vision,(config.terrain||[]).filter(a=>a.obscured).map(a=>a.points));
}
function campaignFilename(map) {
  mapURL(map);
  if (!map.startsWith("/content/Lairs/images/")) return null;
  // The envelope URL remains authoritative, even if two slugs would collide.
  const stem=decodeURIComponent(map.slice(map.lastIndexOf("/")+1)).replace(/ map\.[^.]+$/i,"").replace(/\.[^.]+$/,"");
  const slug=stem.toLowerCase().replace(/[^a-z0-9]+/g,"-").replace(/^-+|-+$/g,"");
  if (!slug || slug.length>180) throw new Error("Invalid campaign map configuration filename");
  return slug+".json";
}
function resolveConfiguration(map, readOverride, readCampaign) {
  const warnings=[];
  for(const [source,read] of [["override",readOverride],["campaign",readCampaign]]) {
    try {
      const raw=read(map);
      if(raw===null||raw===undefined) continue;
      if(typeof raw!=="string"||Buffer.byteLength(raw)>MAX_BYTES) throw new Error("Configuration exceeds size limit");
      const configuration=validateEnvelope(JSON.parse(raw),map);
      try { validatePlay(configuration); } catch(e) { warnings.push(source+": "+e.message); }
      return {configuration,source,warnings};
    } catch(e) { warnings.push(source+": "+e.message); }
  }
  return {configuration:null,source:null,warnings};
}
module.exports={MAX_BYTES,validateEnvelope,validatePlay,campaignFilename,resolveConfiguration};
