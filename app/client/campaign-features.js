"use strict";
// The campaign's feature switches (campaign.json, engine/campaign-manifest.js), as the server sends them in the catalog.
// A campaign without campaign.json sends none: then every part shows, as it always has. With a manifest, a part whose
// switch is off is hidden: in the page it is marked data-feature="<switch>" (the campaign tracker) or asked about by name
// (the clock after the room's name, the Devil's Die buttons).
(function(root,factory){
  if(typeof module==="object"&&module.exports)module.exports=factory();
  else root.CampaignFeatures=factory();
})(typeof globalThis==="object"?globalThis:this,function(){
  const record=v=>v!==null&&typeof v==="object"&&!Array.isArray(v);
  // Is this part of the campaign switched on? No switches sent: yes.
  function on(catalog,name){
    const f=catalog&&catalog.features;
    return !record(f)||f[name]===true;
  }
  // Hide every marked part under root whose switch is off, and show the others.
  function apply(root,catalog){
    if(!root||typeof root.querySelectorAll!=="function")return;
    root.querySelectorAll("[data-feature]").forEach(el=>{el.hidden=!on(catalog,el.dataset.feature);});
  }
  return Object.freeze({on,apply});
});
