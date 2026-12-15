"use strict";
// Diabolic VTT - the map by keyboard (docs/ui-design-system.md, K7). With the focus on the map (Tab to it, or click it) and no
// token selected that this screen may move: the arrow keys look around the map (80 px a press), + and - zoom in and out about
// the middle of the screen, and 0 fits the whole map on the screen again. With a token selected the arrow keys stay the
// token's (app.js). Nothing while the map editor is open (its own keys) or with Alt, Ctrl or Cmd held.
(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.MapKeys = api;
})(typeof globalThis === "object" ? globalThis : this, function () {
  const STEP = 80, ZOOM = 1.2, MIN = 0.05, MAX = 8;
  const PAN = { ArrowUp: [0, STEP], ArrowDown: [0, -STEP], ArrowLeft: [STEP, 0], ArrowRight: [-STEP, 0] };
  // The view { x, y, z } a key leads to, "fit" for 0, or null when the key is not the map's. w, h: the map box on screen.
  function next(view, key, w, h) {
    if (!view || !Number.isFinite(view.z) || view.z <= 0) return null;
    const pan = PAN[key];
    if (pan) return { x: view.x + pan[0], y: view.y + pan[1], z: view.z };
    const f = key === "+" || key === "=" ? ZOOM : key === "-" || key === "_" ? 1 / ZOOM : 0;
    if (f) {
      const z = Math.min(Math.max(view.z * f, MIN), MAX), k = z / view.z, cx = (Number(w) || 0) / 2, cy = (Number(h) || 0) / 2;
      return { x: cx - (cx - view.x) * k, y: cy - (cy - view.y) * k, z };
    }
    return key === "0" ? "fit" : null;
  }
  // page: { stage, busy() (a movable token is selected, or the map editor is open), view(), set(view), fit() }
  function wire(page) {
    if (!page || !page.stage || !page.stage.addEventListener) return false;
    page.stage.addEventListener("keydown", e => {
      if (e.target !== page.stage || e.altKey || e.ctrlKey || e.metaKey || page.busy()) return;
      const v = next(page.view(), e.key, page.stage.clientWidth, page.stage.clientHeight); if (!v) return;
      e.preventDefault();
      if (v === "fit") page.fit(); else page.set(v);
    });
    return true;
  }
  return Object.freeze({ next, wire, STEP, ZOOM });
});
// in the page: the map of app.js (view, apply, fit, sel, canMove)
if (typeof document === "object" && typeof view === "object" && typeof apply === "function") MapKeys.wire({
  stage: (st => {
    // one Tab stop, named with its keys; the focus ring is drawn inside it (style.css)
    if (st) { st.tabIndex = 0; st.setAttribute("role", "region"); st.setAttribute("aria-label", "Map. Arrow keys look around, plus and minus zoom, 0 shows the whole map."); }
    return st;
  })(document.getElementById("stage")),
  busy: () => {
    const board = document.getElementById("board");
    if (board && board.classList.contains("map-editing")) return true;
    const t = (state.tokens || []).find(x => x.id === sel);
    return !!t && canMove(t);
  },
  view: () => view,
  set: v => { Object.assign(view, v); apply(); },
  fit: () => fit(),
});
