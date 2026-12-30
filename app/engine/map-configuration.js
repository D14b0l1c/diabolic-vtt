"use strict";
const Vision = require("./vision.js");
const OneWay = require("./one-way.js");
const Terrain = require("./terrain.js");
const MapRegions = require("./map-regions.js");
const ImprovisedActions = require("./improvised-actions.js");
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
  object(v,["version","map","vision","doorIds","lightIds"],["grid","terrain","regions","wallArt","usable"],"map configuration");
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
  if (Object.hasOwn(v,"regions")) { // named regions for creature forms (engine/map-regions.js); the DM's only
    const regions=MapRegions.validate(v.regions);
    if(regions.length)out.regions=regions;
  }
  // how far, in squares, the painted walls reach behind the traced ones (engine/wall-art.js). Missing: as far as a lair's
  // picture may paint them. A drawn room and a map file have thin walls, with floor or open ground right behind them.
  if (Object.hasOwn(v,"wallArt")) out.wallArt=finite(v.wallArt,0,10,"wallArt");
  if (Object.hasOwn(v,"usable")) { // what is drawn in the room and can be used in an improvised action (docs/improvised-actions.md); the DM's only
    const usable=ImprovisedActions.readUsable(v.usable);
    if(usable.length)out.usable=usable;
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
// Rooms a campaign pack renumbered. A campaign room is named "NN Title" by its picture Lairs/images/NN Title map.<ext>
// (the Halloween lairs took their Devil's Die door numbers: "01 Vampire Lair" became "02 Vampire Lair"). maps: the catalog's
// rooms now ({ name, url, note? }); saved: strings from a saved game. Answers a Map from each saved room name, picture address
// (map url) or note address (/content/Lairs/NN Title.md) that the pack no longer has to the same thing of the one campaign
// room it has now with the same title (the name without its number). A name or address the pack still has, one whose title
// no room or more than one room has, and an uploaded map are left alone, so a save already up to date and a pack that kept
// its numbers are never changed, and running it again changes nothing.
const CAMPAIGN_PICTURE=/^\/content\/Lairs\/images\/([^/?#]+)$/, CAMPAIGN_NOTE=/^\/content\/Lairs\/([^/?#]+)\.md$/;
const decoded=s=>{ try { return decodeURIComponent(s); } catch { return null; } };
const roomTitle=name=>{ const m=/^\d{1,3} (\S.*)$/.exec(name); return m ? m[1] : null; };
function campaignRoomName(url) {
  const m=CAMPAIGN_PICTURE.exec(url), file=m && decoded(m[1]);
  if (!file) return null;
  const name=file.replace(/ map\.(png|jpe?g|webp|gif)$/i,"");
  return name===file ? null : name;
}
function renumberedRooms(maps, saved) {
  const rooms=(Array.isArray(maps)?maps:[]).filter(m=>m && typeof m.name==="string" && typeof m.url==="string" && campaignRoomName(m.url)===m.name);
  const names=new Set((maps||[]).map(m=>m && m.name)), urls=new Set((maps||[]).map(m=>m && m.url)), byTitle=new Map();
  for (const m of rooms) { const t=roomTitle(m.name); if (t) byTitle.set(t, byTitle.has(t) ? null : m); }
  const now=name=>{ if (typeof name!=="string" || names.has(name)) return null; const t=roomTitle(name); return t ? byTitle.get(t) || null : null; };
  const out=new Map();
  for (const s of saved || []) {
    if (typeof s!=="string" || s.length>1024 || out.has(s) || urls.has(s)) continue;
    if (s.startsWith("/content/Lairs/")) {
      const picture=campaignRoomName(s);
      if (picture!==null) { const m=now(picture); if (m) out.set(s, m.url); continue; }
      const note=CAMPAIGN_NOTE.exec(s), name=note && decoded(note[1]), m=name && now(name);
      if (m) out.set(s, typeof m.note==="string" && m.note ? m.note : "/content/"+encodeURI("Lairs/"+m.name+".md"));
      continue;
    }
    const m=now(s);
    if (m) out.set(s, m.name);
  }
  return out;
}
module.exports={MAX_BYTES,validateEnvelope,validatePlay,campaignFilename,resolveConfiguration,campaignRoomName,renumberedRooms};
