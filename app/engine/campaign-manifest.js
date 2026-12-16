"use strict";
const fs = require("node:fs");
const path = require("node:path");
const FEATURES = Object.freeze(["dynamicLighting","individualFog","interactiveDoors","dynamicScaling","splitParty","campaignClock","devilsDie","tricksOrTreats","essence","finalProgression"]);
const slug = /^[a-z0-9][a-z0-9-]{0,79}$/;
const AUDIENCES = Object.freeze(["dm","players"]);
const DEFAULT_NOTE_GROUP = "Campaign notes";
const MAX_EXTRA_NOTES = 100, MAX_NAVIGATION_MAPS = 100;
function record(v) { return v !== null && typeof v === "object" && !Array.isArray(v); }
// A note path as campaign.json may give it: inside the campaign folder, written with "/", a .md file, no "..", "." or empty
// part, no part that starts with "." (hidden folders), not absolute, no drive letter, no backslash, nothing under the private
// content/map-configs folder. Answers the reason it is refused, or "" when it is fine. (The server checks the disk as well.)
function notePathProblem(p) {
  if (typeof p !== "string" || !p.length) return "it has no path";
  if (p.length > 300) return "the path is too long";
  if (p !== p.trim() || /[\u0000-\u001f\\:*?"<>|]/.test(p)) return "the path has characters a note path cannot have";
  if (p.startsWith("/")) return "the path is absolute";
  const parts = p.split("/");
  if (parts.some(s => s === "" || s === "." || s === ".." || s.startsWith("."))) return "the path climbs out of the campaign folder or names a hidden folder";
  if (!p.endsWith(".md")) return "it is not a .md note";
  if (parts.length > 2 && parts[0].toLowerCase() === "content" && parts[1].toLowerCase() === "map-configs") return "it is in a private folder";
  return "";
}
// campaign.json "extraNotes": [{ path, group?, audience? }]. A bad entry is left out with one warning, never an error.
// audience is "dm" (the default) or "players"; "players" opens a note to players only where its own front matter already says
// visibility: player-open (the server checks that), so the list never widens who may read a note.
function extraNotes(list, warn) {
  if (list === undefined) return [];
  if (!Array.isArray(list)) { warn("extraNotes is not a list; no extra notes were used."); return []; }
  const out = [], seen = new Set();
  list.forEach((e, i) => {
    const say = why => warn(`extraNotes entry ${i + 1}${record(e) && typeof e.path === "string" ? ` ("${e.path.slice(0, 120)}")` : ""} was left out: ${why}.`);
    if (i >= MAX_EXTRA_NOTES) return say(`at most ${MAX_EXTRA_NOTES} extra notes`);
    if (!record(e)) return say("it is not an object with a path");
    const problem = notePathProblem(e.path); if (problem) return say(problem);
    let group = DEFAULT_NOTE_GROUP;
    if (e.group !== undefined) {
      if (typeof e.group !== "string" || !e.group.trim() || e.group.trim().length > 60 || /[\u0000-\u001f]/.test(e.group)) return say("its group is not a short plain label");
      group = e.group.trim();
    }
    const audience = e.audience === undefined ? "dm" : e.audience;
    if (!AUDIENCES.includes(audience)) return say('its audience is neither "dm" nor "players"');
    const key = e.path.toLowerCase(); if (seen.has(key)) return say("it is listed twice"); seen.add(key);
    out.push(Object.freeze({ path: e.path, group, audience }));
  });
  return out;
}
// campaign.json "navigationMaps": [map name]: maps drawn without a grid (a travel overview), by the name the catalog gives them.
function navigationMaps(list, warn) {
  if (list === undefined) return [];
  if (!Array.isArray(list)) { warn("navigationMaps is not a list; no map was marked as a navigation map."); return []; }
  const out = [];
  list.forEach((n, i) => {
    if (i >= MAX_NAVIGATION_MAPS) return warn(`navigationMaps entry ${i + 1} was left out: at most ${MAX_NAVIGATION_MAPS} navigation maps.`);
    if (typeof n !== "string" || !n.trim() || n.length > 120 || /[\u0000-\u001f]/.test(n)) return warn(`navigationMaps entry ${i + 1} was left out: it is not a map name.`);
    if (!out.includes(n.trim())) out.push(n.trim());
  });
  return out;
}
// warn(message): told of each extra note or navigation map entry left out (the rest of the manifest is all or nothing).
function normalizeManifest(v, warn = () => {}) {
  if (!record(v) || v.version !== 1 || v.ruleset !== "5e-2014") throw new TypeError("Unsupported campaign manifest");
  if (typeof v.id !== "string" || !slug.test(v.id)) throw new TypeError("Invalid campaign id");
  if (typeof v.title !== "string" || !v.title.trim() || v.title.length > 120) throw new TypeError("Invalid campaign title");
  if (!record(v.features)) throw new TypeError("Expected feature configuration");
  for (const [k,x] of Object.entries(v.features)) if (!FEATURES.includes(k) || typeof x !== "boolean") throw new TypeError("Invalid campaign feature: " + k);
  return {version:1, ruleset:v.ruleset, id:v.id, title:v.title.trim(), features:Object.fromEntries(FEATURES.map(k=>[k,v.features[k]===true])),
    extraNotes:extraNotes(v.extraNotes, warn), navigationMaps:navigationMaps(v.navigationMaps, warn)};
}
function loadManifest(root, warn) {
  const filename = path.join(root,"campaign.json");
  let raw;
  try { raw = fs.readFileSync(filename); } catch(e) { if(e.code==="ENOENT") return null; throw e; }
  if(raw.length>65536) throw new RangeError("Campaign manifest too large");
  return normalizeManifest(JSON.parse(raw.toString("utf8")), warn);
}
module.exports = {FEATURES, AUDIENCES, DEFAULT_NOTE_GROUP, notePathProblem, normalizeManifest, loadManifest};
