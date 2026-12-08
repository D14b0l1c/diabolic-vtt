"use strict";
// No I/O or third-party dependencies. The existing envelope validator is
// the single authority for saved room configuration. Browser hosts must
// supply that same validator as MapConfiguration; Node uses the local module.
(function(root,factory){
  if(typeof module==="object"&&module.exports)module.exports=factory(require("./map-configuration"));
  else root.MapSetupBundle=factory(root.MapConfiguration);
})(typeof globalThis==="object"?globalThis:this,function(M){
  "use strict";
  const FORMAT="diabolic-vtt-map-setup",VERSION=1,MAX_ENTRIES=200,MAX_BYTES=5*1024*1024;
  const own=(o,k)=>Object.hasOwn(o,k);
  function record(v,keys){
    return !!v&&typeof v==="object"&&!Array.isArray(v)&&
      [Object.prototype,null].includes(Object.getPrototypeOf(v))&&
      Reflect.ownKeys(v).length===keys.length&&keys.every(k=>own(v,k));
  }
  // Count UTF-8 bytes without Buffer or a browser API, including replacement
  // bytes for lone surrogates. Stop as soon as the limit is crossed.
  function oversized(s){
    if(s.length>MAX_BYTES)return true;
    let n=0;
    for(const c of s){
      const k=c.codePointAt(0);
      n+=k<=0x7f?1:k<=0x7ff?2:k<=0xffff?3:4;
      if(n>MAX_BYTES)return true;
    }
    return false;
  }
  function mapKey(map){
    if(typeof map!=="string"||map==="__proto__"||map==="constructor"||map==="prototype")
      throw new TypeError("Invalid map URL");
    return map;
  }
  function entry(v){
    if(!record(v,["map","configuration"]))throw new TypeError("Invalid entry fields");
    const map=mapKey(v.map);
    return {map,configuration:M.validateEnvelope(v.configuration,map)};
  }
  function listCheck(entries){
    if(!Array.isArray(entries))throw new TypeError("Entries must be an array");
    if(entries.length>MAX_ENTRIES)throw new RangeError("At most 200 entries are allowed");
  }
  const byMap=(a,b)=>a.map<b.map?-1:a.map>b.map?1:0;
  function checked(entries){
    listCheck(entries);
    const seen=new Set(),out=[];
    for(let i=0;i<entries.length;i++){
      if(!own(entries,i))throw new TypeError("Missing entry");
      const e=entry(entries[i]);
      if(seen.has(e.map))throw new RangeError("Duplicate map URL");
      seen.add(e.map);out.push(e);
    }
    return out;
  }
  function pack(entries){
    const text=JSON.stringify({format:FORMAT,version:VERSION,entries:checked(entries).sort(byMap)});
    if(oversized(text))throw new RangeError("Bundle exceeds 5 MB");
    return text;
  }
  const refuse=sentence=>({entries:[],problems:[sentence]});
  function label(v,i){
    // JSON quoting escapes control characters; truncate hostile labels.
    return "Entry "+(i+1)+(v&&typeof v.map==="string"?" ("+JSON.stringify(v.map.slice(0,1024))+")":"");
  }
  function unpack(text){
    if(typeof text!=="string")return refuse("The map setup bundle must be JSON text.");
    if(oversized(text))return refuse("The map setup bundle exceeds 5 MB.");
    let raw;
    try{raw=JSON.parse(text);}catch{return refuse("The map setup bundle is not valid JSON.");}
    if(!record(raw,["format","version","entries"])||!Array.isArray(raw.entries))
      return refuse("This is not a map setup bundle.");
    if(raw.format!==FORMAT)return refuse("Unknown map setup bundle format.");
    if(raw.version!==VERSION)return refuse("Unsupported map setup bundle version.");
    if(raw.entries.length>MAX_ENTRIES)return refuse("The map setup bundle exceeds 200 entries.");
    const entries=[],problems=[],seen=new Set();
    for(let i=0;i<raw.entries.length;i++){
      const v=raw.entries[i],name=label(v,i);
      try{
        // First occurrence reserves the URL, even if its configuration
        // is invalid; later duplicates never silently replace it.
        if(v&&typeof v.map==="string"){
          const map=mapKey(v.map);
          if(seen.has(map)){problems.push(name+" was omitted because its map URL is duplicated.");continue;}
          seen.add(map);
        }
        entries.push(entry(v));
      }catch(e){
        // Do not reflect arbitrary validator text from the uploaded file.
        problems.push(name+" was omitted because its map setup is invalid.");
      }
    }
    return {entries,problems};
  }
  function plan(entries,knownMapUrls){
    const list=checked(entries);
    if(!Array.isArray(knownMapUrls)&&!(knownMapUrls instanceof Set))
      throw new TypeError("Known map URLs must be an array or set");
    const known=new Set(knownMapUrls),applicable=[],missing=[];
    for(const e of list)(known.has(e.map)?applicable:missing).push(e);
    return {applicable,missing};
  }
  return Object.freeze({FORMAT,VERSION,MAX_ENTRIES,MAX_BYTES,pack,unpack,plan});
});
