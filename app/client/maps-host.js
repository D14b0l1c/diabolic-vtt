// Diabolic VTT - what the drawing page (map-builder.js) needs around it on the Map Builder's own page (maps.html, docs/map-library.md): where
// its maps are, and the keys this browser holds. On the table there is no such file, and the drawing page works on the running game.
"use strict";
const MapBuilderHost = (() => {
  // this page's name for itself, the same after a reload: it holds the room that is being edited
  const make = () => [...crypto.getRandomValues(new Uint32Array(4))].map(n => n.toString(16).padStart(8, "0")).join("");
  let screen = ""; try { screen = sessionStorage.getItem("dvtt-map-page") || make(); sessionStorage.setItem("dvtt-map-page", screen); } catch { screen = screen || make(); }
  return { own: true, base: "/api/v1/builder/map", headers: () => ({ ...AddTo.headers(), "x-screen": screen }), add: null, closed: null };
})();
globalThis.MapBuilderHost = MapBuilderHost;
