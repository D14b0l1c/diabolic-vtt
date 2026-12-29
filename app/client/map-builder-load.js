"use strict";
// Brings in the room drawing page (map-builder.js) for the DM of a server that has it switched on (MAP_BUILDER=1; the hello's
// game.mapBuilder says so). Everybody else's page loads this file and nothing more.
const MapBuilderLoad = (() => {
  const FILES = ["/engine/scene-geometry.js", "/engine/scene-model.js", "/engine/scene-commands.js", "/engine/environment.js", "/engine/map-noise.js", "/engine/map-reach.js", "/engine/map-generators.js", "scene-draw.js", "map-builder-core.js", "map-builder.js", "/engine/atlas.js", "region-builder.js"];
  let loading = null;
  const script = src => new Promise((done, failed) => { const s = document.createElement("script"); s.src = ContentKey.src(src); s.onload = done; s.onerror = () => failed(new Error(src)); document.head.append(s); });
  function load() {
    return loading = loading || (async () => {
      const css = document.createElement("link"); css.rel = "stylesheet"; css.href = "map-builder.css"; document.head.append(css);
      for (const f of FILES) await script(f);
    })().catch(e => { loading = null; throw e; });
  }
  function offered(game) { const box = document.getElementById("mapDraw"); if (box) box.hidden = !(game && game.mapBuilder); }
  const button = document.getElementById("mapDrawOpen"), note = document.getElementById("mapDrawNote");
  if (button) button.addEventListener("click", async () => {
    note.textContent = "";
    try { await load(); MapBuilder.open(); } catch (e) { note.textContent = "The drawing page could not be loaded. Try again."; }
  });
  return { offered, load };
})();
