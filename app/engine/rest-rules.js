"use strict";
// Diabolic VTT - where a campaign lets the heroes rest, and which fights it warns of (content/rest-rules.json, optional in a
// campaign pack). Without the file a hero may rest anywhere outside a fight and nothing is warned of.
// { "version": 1,
//   "places": [{ "maps": ["<map>"], "short": true, "long": true | false | { "cleared": ["<map>"] }, "say"?: "<why not>" }],
//   "elsewhere"?: { "short": false, "long": false, "say"?: "<why not, and where to go>" },   (maps in no place; left out: allowed)
//   "cleared"?: "stay",      a map whose monsters were beaten is never filled again by the table's dice, DM or no DM
//   "major"?: [{ "map" | "guardian": "<map>", "say"?: "<line>" }, { "ending": "<step id>", "say"?: "<line>" }] }
// A place is for resting once nothing hostile is left in it; { "cleared": [...] } also waits for those maps. "major" asks
// before the heroes go to a map while its fight is still to come, before the last job that wakes a map's sleeping guardian
// ("guardians" in content/map-things.json), and before a step of the campaign's ending. Nobody is ever healed by any of this: resting is the players' own press.
// Pure: nothing here touches the game or names a campaign.
const FILE = "content/rest-rules.json";
const record = v => v !== null && typeof v === "object" && !Array.isArray(v);
const line = v => typeof v === "string" && !!v.trim() && v.length <= 300 && !/[\u0000-\u001f<>]/.test(v);
const name = v => typeof v === "string" && !!v.trim() && v.length <= 200;

// mapUrl(name) answers a map's address or "". What cannot be used is said and left out; null when the file is of no use.
function normalize(raw, mapUrl, warn = () => {}) {
  if (!record(raw) || raw.version !== 1) { warn("it is not a version 1 file of rest rules."); return null; }
  const known = (list, where) => (Array.isArray(list) ? list : []).slice(0, 200).map(n => { const url = name(n) ? mapUrl(n) : ""; if (!url) warn(`${where}: there is no map called ${String(n).slice(0, 80)}.`); return url; });
  // true, false, or the maps that must be cleared first; a rule that cannot be read allows nothing, and says so
  const kind = (v, where) => {
    if (typeof v === "boolean") return v;
    if (record(v) && Array.isArray(v.cleared) && v.cleared.length) { const maps = known(v.cleared, where); if (maps.every(Boolean)) return { cleared: maps }; }
    warn(`${where}: "short" and "long" are true, false or { "cleared": [maps] }; this one is taken as false.`);
    return false;
  };
  const rule = (p, where) => ({ short: kind(p.short, where), long: kind(p.long, where), ...(line(p.say) ? { say: p.say.trim() } : {}) });
  const places = new Map();
  for (const [i, p] of (Array.isArray(raw.places) ? raw.places : []).slice(0, 200).entries()) {
    const where = `place ${i + 1}`;
    if (!record(p) || !Array.isArray(p.maps)) { warn(`${where} was left out: it needs "maps".`); continue; }
    const r = rule(p, where);
    for (const url of known(p.maps, where)) if (url) places.set(url, r);
  }
  const major = new Map();
  for (const m of (Array.isArray(raw.major) ? raw.major : []).slice(0, 200)) {
    const what = record(m) ? ["map", "guardian", "ending"].filter(k => m[k] !== undefined) : [];
    const id = what.length === 1 && name(m[what[0]]) ? (what[0] === "ending" ? m.ending : mapUrl(m[what[0]])) : "";
    if (!id) { warn(`a line of "major" was left out: it needs one of "map" or "guardian" (a map of this campaign) or "ending".`); continue; }
    major.set(what[0] + ":" + id, line(m.say) ? m.say.trim() : "");
  }
  return { places, elsewhere: record(raw.elsewhere) ? rule(raw.elsewhere, "elsewhere") : { short: true, long: true }, stay: raw.cleared === "stay", major };
}

const NO_PLACE = "This is no place to rest. Find a safer one first.";
const UNSAFE = "It is not safe to rest here yet. Something hostile is still here.";
// Why a hero on this map cannot take this rest ("short" or "long") now; "" when it can.
// secure(map, away): whether nothing hostile is left there (away: a map other than the hero's own); label(map): its name
function refusal(rules, which, map, secure, label) {
  if (!rules) return "";
  const place = rules.places.get(map) || rules.elsewhere, rule = place[which];
  if (!rule) return place.say || NO_PLACE;
  if (!secure(map, false)) return UNSAFE;
  const left = rule === true ? [] : rule.cleared.filter(m => !secure(m, true));
  if (!left.length) return "";
  return `It is not safe enough for a ${which} rest yet. First clear: ${left.map(label).join(", ")}.`;
}

// the words of the question before a hard fight. heroes: [{ name, hp, hpMax }] of the group that is about to go
function warning(say, heroes) {
  const hurt = heroes.filter(h => h.hpMax > 0 && h.hp < h.hpMax);
  return `${say || "A hard fight waits there."} ${hurt.length ? "Hurt: " + hurt.map(h => `${h.name} ${h.hp} of ${h.hpMax} HP`).join(", ") + "." : "Nobody is hurt."} Go on?`;
}

module.exports = { FILE, NO_PLACE, UNSAFE, normalize, refusal, warning };
