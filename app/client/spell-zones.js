"use strict";
// Spells that stay on the map (engine/zone-play.js): the server sends each screen the areas it may know of (state.zones: name,
// look, rings of points as fractions of the picture, and for a burning wall the strip that burns). They are drawn in one SVG
// layer on the map picture, under the tokens, and never take a press.
const SpellZones = (() => {
  const node = typeof module === "object" && module && module.exports;
  const n = v => Math.round(v * 100) / 100;
  // rings of points as one path in picture pixels; a ring inside another is a hole
  const path = (rings, w, h) => (Array.isArray(rings) ? rings : []).filter(r => Array.isArray(r) && r.length > 2).map(r => "M" + r.map(p => n(p[0] * w) + " " + n(p[1] * h)).join("L") + "Z").join("");
  // where the name stands: the top of the area, inside the picture
  function label(rings, w, h, size) {
    const all = rings.flat().map(p => [Math.min(1, Math.max(0, p[0])) * w, Math.min(1, Math.max(0, p[1])) * h]), xs = all.map(p => p[0]), top = Math.min(...all.map(p => p[1]));
    return { x: n((Math.min(...xs) + Math.max(...xs)) / 2), y: n(Math.max(size, top + size)) };
  }
  const LOOKS = ["fire", "poison", "ice", "dark", "plant", "light", "dust", "steel", "stone", "wind", "force"];
  if (node) { module.exports = { path, label, LOOKS }; return module.exports; }

  const NS = "http://www.w3.org/2000/svg"; let layer = null, drawn = "";
  const make = (tag, set) => { const el = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(set)) el.setAttribute(k, String(v)); return el; };
  // called whenever the tokens are drawn again (app.js renderTokens)
  function render() {
    const board = $("#board"), tokens = $("#tokens"), w = W(), h = Hh(), list = ((state && state.zones) || []).filter(z => z && z.map === viewMap());
    if (!board || (!list.length && !layer)) return;
    if (!layer) layer = make("svg", { id: "spellZones", preserveAspectRatio: "none", "aria-hidden": "true" });
    if (layer.parentNode !== board) { if (tokens && tokens.parentNode === board) board.insertBefore(layer, tokens); else board.appendChild(layer); }
    const size = Math.max(12, currentMapGrid().squareSizePx * 0.4), now = JSON.stringify([list, w, h, size]); if (now === drawn) return;
    drawn = now;
    layer.setAttribute("viewBox", `0 0 ${w} ${h}`);
    layer.replaceChildren(...(w > 0 && h > 0 ? list : []).flatMap(z => {
      const look = LOOKS.includes(z.look) ? z.look : "light", at = label(z.rings, w, h, size), name = make("text", { x: at.x, y: at.y, "font-size": n(size), "text-anchor": "middle" });
      name.textContent = z.name;
      const hot = z.hot ? [make("path", { class: z.burning === true ? "zone zone-fire" : `zone-hot zone-${look}`, d: path(z.hot, w, h), "fill-rule": "evenodd" })] : [], area = make("path", { class: `zone zone-${look}`, d: path(z.rings, w, h), "fill-rule": "evenodd" });
      return z.burning === true ? [area, ...hot, name] : [...hot, area, name]; // (webs on fire: the flames lie on top)
    }));
  }
  return { render };
})();
