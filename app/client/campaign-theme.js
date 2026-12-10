"use strict";
// The campaign's colour scheme (content/theme.json, engine/campaign-theme.js), as the server sends it in the catalog:
// its colours are set on <body> as the page's CSS variables (--accent, --bg, ...) once a screen has joined the game. The
// join screen keeps the app's own colours. A catalog without a theme clears any colours set before, so the app's own show.
(function(root,factory){
  if(typeof module==="object"&&module.exports)module.exports=factory();
  else root.CampaignTheme=factory();
})(typeof globalThis==="object"?globalThis:this,function(){
  const NAMES=Object.freeze(["bg","panel","line","ink","dim","accent","accent-ink","accent-soft","accent-faint","gold","blood","control","overlay","overlay-soft"]);
  const HEX=/^#(?:[0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i;
  function apply(el,catalog){
    if(!el||!el.style)return;
    const colors=(catalog&&catalog.theme&&catalog.theme.colors)||{};
    for(const n of NAMES){
      const v=colors[n];
      if(typeof v==="string"&&HEX.test(v))el.style.setProperty("--"+n,v);else el.style.removeProperty("--"+n);
    }
  }
  return Object.freeze({NAMES,apply});
});
