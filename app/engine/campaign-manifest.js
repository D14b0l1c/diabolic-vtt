"use strict";
const fs = require("node:fs");
const path = require("node:path");
const Rulesets = require("./rulesets.js");
const Contract = require("./content-contract.js");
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
// campaign.json "extraNotes": [{ path, group?, audience?, reveal? }]. A bad entry is left out with one warning, never an error.
// audience is "dm" (the default) or "players"; "players" opens a note to players only where its own front matter already says
// visibility: player-open (the server checks that), so the list never widens who may read a note.
// reveal "dm" (the only value) makes such a note a handout: the DM's until the DM shows it to the players, then theirs.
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
    if (e.reveal !== undefined && e.reveal !== "dm") return say('its reveal is not "dm"');
    const key = e.path.toLowerCase(); if (seen.has(key)) return say("it is listed twice"); seen.add(key);
    out.push(Object.freeze({ path: e.path, group, audience, ...(e.reveal ? { reveal: "dm" } : {}) }));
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
// A picture path as campaign.json may give it (a book's cover): the same rules as a note path, but a .png, .jpg, .jpeg, .webp
// or .gif file, and never under "DM Secrets/" (a cover is shown to players once its book is). "" when it is fine.
const PICTURE = /\.(png|jpe?g|webp|gif)$/i;
function picturePathProblem(p) {
  const problem = notePathProblem(typeof p === "string" && PICTURE.test(p) ? p.replace(PICTURE, ".md") : p);
  if (problem && problem !== "it is not a .md note") return problem;
  if (!PICTURE.test(p)) return "it is not a .png, .jpg, .webp or .gif picture";
  if (p.split("/")[0].toLowerCase() === "dm secrets") return "a cover players may be shown cannot be under DM Secrets";
  return "";
}
// campaign.json "library": { title?, rules?: [note path], books: [{ title, cover, id?, discovery?, rarity?, source?, manuscript?,
// reference?, reward?, rules? }] }. The DM's Library (client/library-panel.js): a gallery of book covers, the book the players'
// roll found chosen by its cover, and that book's notes in one panel. id is the book's lasting key in a saved game (its title
// when not given); discovery the roll result that finds it (a whole number, each used once); rarity and source short labels
// (source stands where a book has no discovery number, such as a gift). manuscript is the note players may be given to read
// (never under "DM Secrets/"); reference and reward the DM's notes; rules the rule notes shown with every book (the library's)
// or with this one. A bad book is left out with one warning; a bad note path leaves out that note only. Absent: null.
const MAX_BOOKS = 200, MAX_RULES = 10;
const label = (v, n) => typeof v === "string" && v.trim() && v.trim().length <= n && !/[\u0000-\u001f<>]/.test(v);
function libraryRules(list, where, warn) {
  if (list === undefined) return [];
  if (!Array.isArray(list)) { warn(`library: ${where} rules is not a list; no rule notes were used there.`); return []; }
  const out = [];
  list.forEach((p, i) => {
    if (i >= MAX_RULES) return warn(`library: ${where} rule note ${i + 1} was left out: at most ${MAX_RULES} rule notes.`);
    const problem = notePathProblem(p); if (problem) return warn(`library: ${where} rule note ${i + 1} was left out: ${problem}.`);
    if (!out.some(x => x.toLowerCase() === p.toLowerCase())) out.push(p);
  });
  return out;
}
function library(v, warn) {
  if (v === undefined) return null;
  if (!record(v) || !Array.isArray(v.books)) { warn("library is not an object with a list of books; no Library was used."); return null; }
  let title = "Library";
  if (v.title !== undefined) { if (label(v.title, 80)) title = v.title.trim(); else warn("library: its title is not a short plain label; it is called Library."); }
  const books = [], ids = new Set(), rolls = new Set();
  v.books.forEach((b, i) => {
    const say = why => warn(`library book ${i + 1}${record(b) && typeof b.title === "string" ? ` ("${b.title.slice(0, 80)}")` : ""} was left out: ${why}.`);
    if (i >= MAX_BOOKS) return say(`at most ${MAX_BOOKS} books`);
    if (!record(b)) return say("it is not an object with a title and a cover");
    if (!label(b.title, 120)) return say("its title is not a short plain label");
    const cover = picturePathProblem(b.cover); if (cover) return say("its cover: " + cover);
    const id = b.id === undefined ? b.title.trim().toLowerCase() : typeof b.id === "string" && label(b.id, 120) ? b.id.trim().toLowerCase() : null;
    if (!id) return say("its id is not a short plain label");
    if (ids.has(id)) return say("another book has the same id (or title)");
    let discovery = null;
    if (b.discovery !== undefined && b.discovery !== null) {
      if (!Number.isInteger(b.discovery) || b.discovery < 1 || b.discovery > 1000) return say("its discovery number is not a whole number from 1 to 1000");
      if (rolls.has(b.discovery)) return say(`another book has discovery number ${b.discovery}`);
      discovery = b.discovery;
    }
    const opt = (k, n) => { if (b[k] === undefined) return null; if (label(b[k], n)) return b[k].trim(); warn(`library book ${i + 1} ("${b.title.slice(0, 80)}"): its ${k} is not a short plain label and was left out.`); return null; };
    const rarity = opt("rarity", 30), source = opt("source", 60), notes = {};
    for (const k of ["manuscript", "reference", "reward"]) {
      if (b[k] === undefined) continue;
      let problem = notePathProblem(b[k]);
      if (!problem && k === "manuscript" && b[k].split("/")[0].toLowerCase() === "dm secrets") problem = "a note players may be given cannot be under DM Secrets";
      if (problem) warn(`library book ${i + 1} ("${b.title.slice(0, 80)}"): its ${k} note was left out: ${problem}.`); else notes[k] = b[k];
    }
    ids.add(id); if (discovery !== null) rolls.add(discovery);
    books.push(Object.freeze({ id, title: b.title.trim(), cover: b.cover, discovery, rarity, source, ...notes, rules: Object.freeze(libraryRules(b.rules, `book ${i + 1}`, warn)) }));
  });
  return Object.freeze({ title, rules: Object.freeze(libraryRules(v.rules, "the library's", warn)), books: Object.freeze(books) });
}
// campaign.json "visionAtStart": true starts a new game with vision switched on for every map whose shipped room setup has a
// vision setup (server.js visionAtStart). Absent or false: every map starts with vision off, as before. Anything else is said
// and taken as false.
function visionAtStart(v, warn) {
  if (v === undefined || typeof v === "boolean") return v === true;
  warn("visionAtStart is neither true nor false; vision starts switched off."); return false;
}
// campaign.json "collections": [{ source, versions?, required? }]: the content collections the campaign needs or suggests. It owns
// none of them. The content contract has the rules; a row it refuses is left out with one warning. Whether they are there is
// for engine/campaign-collections.js to say.
function collections(list, warn) {
  const { collections: rows, findings } = Contract.checkCollections(list), told = new Set();
  for (const f of findings) {
    const [, i] = f.path.match(/^\/collections\/(\d+)/) || [];
    if (i === undefined) { warn(`collections: ${f.message}${f.severity === "error" ? " No collection was read from it." : ""}`); continue; }
    if (told.has(i)) continue;
    const refused = findings.find(x => x.severity === "error" && (x.path + "/").startsWith(`/collections/${i}/`));
    if (refused) told.add(i);
    const source = record(list[i]) && typeof list[i].source === "string" ? ` ("${list[i].source.slice(0, 80)}")` : "";
    warn(`collections entry ${Number(i) + 1}${source}${refused ? " was left out" : ""}: ${(refused || f).message}`);
  }
  return rows;
}
// warn(message): told of each extra note, navigation map, library entry or collection left out (the rest of the manifest is all or nothing).
function normalizeManifest(v, warn = () => {}) {
  if (!record(v) || v.version !== 1 || !Rulesets.isSupported(v.ruleset)) throw new TypeError("Unsupported campaign manifest");
  if (typeof v.id !== "string" || !slug.test(v.id)) throw new TypeError("Invalid campaign id");
  if (typeof v.title !== "string" || !v.title.trim() || v.title.length > 120) throw new TypeError("Invalid campaign title");
  if (!record(v.features)) throw new TypeError("Expected feature configuration");
  for (const [k,x] of Object.entries(v.features)) if (!FEATURES.includes(k) || typeof x !== "boolean") throw new TypeError("Invalid campaign feature: " + k);
  return {version:1, ruleset:v.ruleset, id:v.id, title:v.title.trim(), features:Object.fromEntries(FEATURES.map(k=>[k,v.features[k]===true])),
    extraNotes:extraNotes(v.extraNotes, warn), navigationMaps:navigationMaps(v.navigationMaps, warn), library:library(v.library, warn),
    creatureForms:require("./creature-forms.js").normalize(v.creatureForms, warn), // creatures with forms (engine/creature-forms.js)
    visionAtStart:visionAtStart(v.visionAtStart, warn),
    ...(v.collections === undefined || v.collections === null ? {} : {collections:collections(v.collections, warn)}), // only when the campaign has the field
    ...(v.hideMapNumbers === true ? {hideMapNumbers:true} : {})}; // players see a map's name without its file number
}
function loadManifest(root, warn) {
  const filename = path.join(root,"campaign.json");
  let raw;
  try { raw = fs.readFileSync(filename); } catch(e) { if(e.code==="ENOENT") return null; throw e; }
  if(raw.length>65536) throw new RangeError("Campaign manifest too large");
  return normalizeManifest(JSON.parse(raw.toString("utf8")), warn);
}
// The actions of the tabletop that belong to one feature switch. A campaign.json that switches the feature off closes them on the
// server, whatever a screen sends: the screens hide the controls (client/campaign-features.js) but are not what keeps them closed.
// A campaign without campaign.json has no switches and nothing is closed (the Halloween pack).
const FEATURE_LABELS = Object.freeze({ campaignClock: "the campaign clock", tricksOrTreats: "tricks and treats", essence: "Essences and clues", finalProgression: "the final progression", devilsDie: "the Devil's Die", splitParty: "groups in different rooms", interactiveDoors: "doors players open" });
const FEATURE_ACTIONS = Object.freeze({ essenceAdd: "essence", essenceChange: "essence", essenceUse: "essence", essenceLearn: "essence", candy: "tricksOrTreats", candyUse: "tricksOrTreats", candyGive: "tricksOrTreats",
  candyFeed: "tricksOrTreats", fifthToll: "finalProgression", dawnStep: "finalProgression", campaignEnd: "finalProgression",
  expedition: "devilsDie", embark: "devilsDie",                                  // the roll for each group's door, and sending a group through it
  playerDoor: "interactiveDoors",                                                // a player opens or closes a door; the DM always can
  team: "splitParty", teamsImport: "splitParty", teamRoom: "splitParty", lairGroupOpen: "splitParty" }); // who goes with whom, a group sent to a room, a lair opened for one group
// The features an action needs. The tracker's one action needs a switch only for what it changes: the round the clock, the
// Essences and clues theirs, and the trust, which only the final summoning reads, the final progression.
// Three switches are kept in campaign.json and close nothing: dynamicLighting (vision is switched on map by map),
// individualFog and dynamicScaling. The wizard and the Creator do not offer them.
function featuresOf(action) {
  if (!record(action) || typeof action.type !== "string") return [];
  if (action.type === "campaign") return [..."round" in action ? ["campaignClock"] : [], ..."essences" in action || "clues" in action ? ["essence"] : [], ..."trust" in action ? ["finalProgression"] : []];
  return Object.hasOwn(FEATURE_ACTIONS, action.type) ? [FEATURE_ACTIONS[action.type]] : [];
}
// null when the action may run, else { feature, label }.
function switchedOff(manifest, action) {
  if (!manifest || !record(manifest.features)) return null;
  const feature = featuresOf(action).find(f => manifest.features[f] !== true);
  return feature ? { feature, label: FEATURE_LABELS[feature] } : null;
}
// The campaign.json of a pack that has none (the Halloween campaign), for a copy or a ZIP of it, which need one. It says how such
// a pack plays: every feature on, and a new game starts with vision on (server.js visionAtStart).
function unwritten({ id, title, description = "", schemaVersion = 1 }) {
  return { version: 1, ruleset: Rulesets.DEFAULT, id, title, ...(description ? { description } : {}), schemaVersion, status: "published", visionAtStart: true, features: Object.fromEntries(FEATURES.map(k => [k, true])) };
}
module.exports = {FEATURES, unwritten, featuresOf, switchedOff, FEATURE_ACTIONS, AUDIENCES, DEFAULT_NOTE_GROUP, notePathProblem, picturePathProblem, normalizeManifest, loadManifest};
