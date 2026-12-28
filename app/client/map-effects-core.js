"use strict";
// Lighting and surface effects on the map: everything that is worked out without a graphics chip. The choice kept in this
// browser, which lights and walls this screen may use, where the canvas lies on the board and how strong the blurs are.
// The drawing is map-effects.js with the programs in map-effects-shaders.js. Pure: no page, no network.
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.MapEffectsCore = factory();
})(typeof globalThis === "object" ? globalThis : this, function () {
  const KEY = "dvtt-effects", MAX_LIGHTS = 32, FEET = 5;
  const EFFECTS = Object.freeze(["displacement", "normal", "roughness", "occlusion", "shadows", "subsurface", "fog", "depth", "motion", "bloom", "detail", "grass", "reflection", "rim", "clouds", "film"]);
  const LEVELS = Object.freeze({ off: Object.freeze([]), light: Object.freeze(["normal", "roughness", "occlusion", "shadows", "bloom"]), full: Object.freeze(EFFECTS.filter(e => e !== "clouds")) }); // clouds are for open-air maps: chosen by hand
  // What a player is told of a light on the map is its place, not its reach: a torch's bright light stands in for it.
  const PLAIN_REACH = 30, CARRIED = Object.freeze({ candle: 10, torch: 40, lamp: 45, "hooded-lantern": 60, light: 40 });

  // The choice as stored: a level's name, or a JSON list of effects ("own"). Anything else is off.
  function read(store) {
    let raw = null; try { raw = store.getItem(KEY); } catch {}
    if (raw && Object.hasOwn(LEVELS, raw)) return { level: raw, on: [...LEVELS[raw]] };
    try { const list = JSON.parse(raw); if (Array.isArray(list)) return { level: "own", on: EFFECTS.filter(e => list.includes(e)) }; } catch {}
    return { level: "off", on: [] };
  }
  function write(store, level, on) {
    const value = level === "own" ? JSON.stringify(EFFECTS.filter(e => (on || []).includes(e))) : Object.hasOwn(LEVELS, level) && level !== "off" ? level : null;
    try { if (value === null) store.removeItem(KEY); else store.setItem(KEY, value); } catch {}
  }

  // The part of the board the stage shows, in picture pixels: it may reach past the picture's edges.
  const shown = (view, stage) => ({ x: -view.x / view.z, y: -view.y / view.z, w: stage.w / view.z, h: stage.h / view.z });
  // The canvas in device pixels: never more than `most` of them, and `scale` of that on a slow device.
  function buffer(stage, ratio, most, scale) {
    const k = Math.min(ratio, Math.sqrt(most / Math.max(1, stage.w * stage.h))) * scale;
    return { w: Math.max(1, Math.round(stage.w * k)), h: Math.max(1, Math.round(stage.h * k)) };
  }

  // The lights that burn on this map, in picture pixels: { x, y, reach }. Only what this screen was sent is used.
  // The DM's screen has the room setup; a player's has the light markers its hero can see, and the lights heroes carry.
  function lights({ map, size, square, configuration = null, extinguished = [], markers = null, tokens = [], carried = {} }) {
    const out = [], add = (p, feet) => { if (Number.isFinite(p.x) && Number.isFinite(p.y)) out.push({ x: p.x * size.w, y: p.y * size.h, reach: feet / FEET * square }); };
    if (configuration && configuration.map === map) {
      const off = new Set(extinguished), ids = configuration.lightIds || [];
      ((configuration.vision || {}).lights || []).forEach((l, i) => { if (!off.has(ids[i])) add(l.position, l.dimFeet || l.brightFeet || PLAIN_REACH); });
    } else if (markers && markers.map === map) for (const m of markers.markers || []) if (m.lit) add(m, PLAIN_REACH);
    for (const t of tokens) { const kind = t.sheetId && Object.hasOwn(carried, t.sheetId) ? carried[t.sheetId] : ""; if (Object.hasOwn(CARRIED, kind)) add(t, CARRIED[kind]); }
    return out;
  }
  // The lights that matter for what is on screen, nearest the middle first, never more than the programs can take.
  function near(list, r) {
    const cx = r.x + r.w / 2, cy = r.y + r.h / 2, away = (v, from, long) => Math.max(from - v, 0, v - from - long);
    return list.filter(l => Math.hypot(away(l.x, r.x, r.w), away(l.y, r.y, r.h)) < l.reach)
      .sort((a, b) => Math.hypot(a.x - cx, a.y - cy) - Math.hypot(b.x - cx, b.y - cy)).slice(0, MAX_LIGHTS);
  }
  // What throws a shadow besides tokens: walls that stop sight and shut doors, as lines in picture pixels. A player's screen
  // is never sent them, so it has none.
  function walls(configuration, map, size) {
    if (!configuration || configuration.map !== map || !configuration.vision) return [];
    const v = configuration.vision, line = s => [s.a.x * size.w, s.a.y * size.h, s.b.x * size.w, s.b.y * size.h];
    return [...(v.walls || []).filter(w => w.blocksSight !== false), ...(v.doors || []).filter(d => d.state !== "open" && !d.darknessOnly)].map(line);
  }

  // How far the picture moved on the screen since the last frame, as a part of the canvas, held to `most` so a jump does not smear.
  function velocity(before, now, most = .03) {
    if (!before || before.w !== now.w || before.h !== now.h) return [0, 0]; // zooming or another window size: no blur
    let x = (before.x - now.x) / now.w, y = (before.y - now.y) / now.h; const long = Math.hypot(x, y);
    if (long > .5) return [0, 0]; // the map jumped, it did not slide
    if (long > most) { x *= most / long; y *= most / long; }
    return [x, y];
  }
  // Where the eye looks: the one whose turn it is, else the token this screen plays or picked, else the middle of the screen.
  function focus(tokens, ids, size, r) {
    for (const id of ids) { const t = id && tokens.find(t => t.id === id); if (t) return [t.x * size.w, t.y * size.h]; }
    return [r.x + r.w / 2, r.y + r.h / 2];
  }
  // A slow device: frames that keep taking longer than `slow` ms ask for fewer pixels, and at the least for a still picture.
  function pace({ slow = 50, count = 12, least = .4 } = {}) {
    let scale = 1, still = false, times = [];
    return { get scale() { return scale; }, get still() { return still; },
      frame(ms) {
        times.push(ms); if (times.length < count) return false;
        const middle = times.sort((a, b) => a - b)[count >> 1]; times = [];
        if (middle <= slow || still) return false;
        if (scale > least) scale = Math.max(least, scale * .7); else still = true;
        return true;
      } };
  }
  return Object.freeze({ KEY, EFFECTS, LEVELS, MAX_LIGHTS, read, write, shown, buffer, lights, near, walls, velocity, focus, pace });
});
