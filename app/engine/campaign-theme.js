"use strict";
// A campaign's colour scheme: content/theme.json in the campaign folder. It names colours for the page's CSS variables
// (style.css :root); the page sets them on <body> once a screen has joined the game. Only these names and only colours
// written as #rgb, #rgba, #rrggbb or #rrggbbaa are taken, so a theme can change how the page looks and nothing else.
//   { "version": 1, "name": "Halloween", "colors": { "accent": "#ff7a1a", "bg": "#120d16", ... } }
// A colour left out keeps the app's own. A campaign without the file uses the app's colours. campaign.json may carry the
// same object as "theme" instead.
const fs = require("node:fs");
const path = require("node:path");
const COLORS = Object.freeze(["bg", "panel", "line", "ink", "dim", "accent", "accent-ink", "accent-soft", "accent-faint",
  "gold", "blood", "control", "overlay", "overlay-soft"]);
const HEX = /^#(?:[0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i;
const record = v => v !== null && typeof v === "object" && !Array.isArray(v);
function normalizeTheme(v) {
  if (!record(v) || v.version !== 1) throw new TypeError("Unsupported campaign theme");
  if (v.name !== undefined && (typeof v.name !== "string" || v.name.length > 60)) throw new TypeError("Invalid theme name");
  if (!record(v.colors)) throw new TypeError("Expected theme colors");
  const colors = {};
  for (const [k, x] of Object.entries(v.colors)) {
    if (!COLORS.includes(k)) throw new TypeError("Unknown theme colour: " + k);
    if (typeof x !== "string" || !HEX.test(x)) throw new TypeError("Invalid theme colour: " + k);
    colors[k] = x.toLowerCase();
  }
  return { version: 1, ...(v.name ? { name: v.name.trim() } : {}), colors };
}
// The theme of the campaign in folder root: content/theme.json, or else a "theme" in campaign.json (the same shape).
// null when neither has one; throws when the one there cannot be used.
function loadTheme(root) {
  const read = (file, cap) => {
    let raw;
    try { raw = fs.readFileSync(path.join(root, file)); } catch (e) { if (e.code === "ENOENT") return null; throw e; }
    if (raw.length > cap) throw new RangeError(file + " too large");
    return JSON.parse(raw.toString("utf8"));
  };
  const own = read(path.join("content", "theme.json"), 16384);
  if (own !== null) return normalizeTheme(own);
  const manifest = read("campaign.json", 65536);
  return record(manifest) && manifest.theme !== undefined ? normalizeTheme(manifest.theme) : null;
}
module.exports = { COLORS, normalizeTheme, loadTheme };
