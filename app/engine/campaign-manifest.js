"use strict";
const fs = require("node:fs");
const path = require("node:path");
const FEATURES = Object.freeze(["dynamicLighting","individualFog","interactiveDoors","dynamicScaling","splitParty","campaignClock","devilsDie","tricksOrTreats","essence","finalProgression"]);
const slug = /^[a-z0-9][a-z0-9-]{0,79}$/;
function record(v) { return v !== null && typeof v === "object" && !Array.isArray(v); }
function normalizeManifest(v) {
  if (!record(v) || v.version !== 1 || v.ruleset !== "5e-2014") throw new TypeError("Unsupported campaign manifest");
  if (typeof v.id !== "string" || !slug.test(v.id)) throw new TypeError("Invalid campaign id");
  if (typeof v.title !== "string" || !v.title.trim() || v.title.length > 120) throw new TypeError("Invalid campaign title");
  if (!record(v.features)) throw new TypeError("Expected feature configuration");
  for (const [k,x] of Object.entries(v.features)) if (!FEATURES.includes(k) || typeof x !== "boolean") throw new TypeError("Invalid campaign feature: " + k);
  return {version:1, ruleset:v.ruleset, id:v.id, title:v.title.trim(), features:Object.fromEntries(FEATURES.map(k=>[k,v.features[k]===true]))};
}
function loadManifest(root) {
  const filename = path.join(root,"campaign.json");
  let raw;
  try { raw = fs.readFileSync(filename); } catch(e) { if(e.code==="ENOENT") return null; throw e; }
  if(raw.length>65536) throw new RangeError("Campaign manifest too large");
  return normalizeManifest(JSON.parse(raw.toString("utf8")));
}
module.exports = {FEATURES, normalizeManifest, loadManifest};
