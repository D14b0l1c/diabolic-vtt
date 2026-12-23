// Diabolic VTT - the DM's Map tab in two modes. Play shows what is used at the table (the map picker, vision, room lighting,
// reveal and hide, See the map as, pins, sketches); Build shows the grid, the wall editor, room setups and map uploads.
// Only what is shown changes (style.css hides by id): every control keeps its id and its handler, and switching never
// closes an open editor or drops what is drawn in it. The choice is remembered on this screen; Play is the default.
// When the editor opens by any way (its own button, Next room, Find in editor from Check room setups) the tab turns to Build.
// The DM's Play | Build | Combat switch above the map (dm-modes.js) and this toggle follow each other.
(function (root) {
  const KEY = "dvtt-maptab-mode", MODES = ["play", "build"];
  const valid = v => (MODES.includes(v) ? v : "play");
  const tab = () => document.querySelector('.tab[data-tab="map"]');
  function stored() { try { return valid(localStorage.getItem(KEY)); } catch (e) { return "play"; } }
  function current() { const t = tab(); return valid(t && t.dataset.mode); }
  // quiet: the DM's mode switch (dm-modes.js) asked for it, so it is not told back
  function set(mode, quiet) {
    mode = valid(mode);
    // a game being played has no Build (dm-modes.js); the stored choice stays for the next Create session
    if (mode === "build" && typeof DmModes === "object" && DmModes && DmModes.canBuild && !DmModes.canBuild()) return current();
    const was = current();
    const t = tab(); if (t) t.dataset.mode = mode;
    for (const [m, id] of [["play", "mapModePlay"], ["build", "mapModeBuild"]]) {
      const b = document.getElementById(id);
      if (b) { b.classList.toggle("on", m === mode); b.setAttribute("aria-pressed", String(m === mode)); }
    }
    try { localStorage.setItem(KEY, mode); } catch (e) {}
    if (was !== mode && typeof FormRegionsPanel === "object" && FormRegionsPanel) FormRegionsPanel.render(); // the region outlines are Build's (creature-forms.js)
    if (!quiet && was !== mode && typeof DmModes === "object" && DmModes) DmModes.mapModeChanged(mode); // Phase 3 modes: the main switch follows
    return mode;
  }
  // map-editor.js calls this when its panel goes from closed to open
  function editorShown() { if (current() !== "build") set("build"); }
  for (const [m, id] of [["play", "mapModePlay"], ["build", "mapModeBuild"]]) {
    const b = document.getElementById(id);
    if (b) b.addEventListener("click", () => set(m));
  }
  set(stored());
  root.MapTabMode = { KEY, MODES, stored, current, set, editorShown };
})(this);
