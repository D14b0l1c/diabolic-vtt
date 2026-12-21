"use strict";
// Diabolic VTT - what belongs to each map (content/room-materials.json, optional in a campaign pack). The DM's screen shows
// only the materials of the map the DM is viewing (client/room-materials.js); players are sent nothing of it.
//   { "version": 1, "everywhere"?: <lists>, "rooms": { "<map name>": <lists> } }
//   <lists>: { "creatures"?: [token or monster name], "events"?: [area or event id], "books"?: [Library book title],
//              "essences"?: [Essence name], "tools"?: ["candyRolls"], "notes"?: ["Folder/Note.md" or "Folder/"] }
// A map without an entry is shown everything, as before. On a map with an entry, a kind of material the file names anywhere
// shows that map's list and the "everywhere" list; a kind the file never names is not filtered. A name the campaign does not
// have is said once and passed over. Nothing here throws on what a file holds, and nothing here names a campaign.
const fs = require("node:fs"), path = require("node:path");
const FILE = "content/room-materials.json";
const MAX_BYTES = 512 * 1024, MAX_ROOMS = 300, MAX_LIST = 500;
const KINDS = Object.freeze(["creatures", "events", "books", "essences", "tools", "notes"]);
const TOOLS = Object.freeze(["candyRolls"]); // the DM's controls a room can own: the Trick-or-Treat roll buttons (held candy is used anywhere)
const record = v => v !== null && typeof v === "object" && !Array.isArray(v);
const word = v => typeof v === "string" && !!v.trim() && v.length <= 300 && !/[\u0000-\u001f]/.test(v);

// the lists of one entry: only the known kinds, only usable words, each once
function listsOf(v, where, warn) {
  const out = {};
  if (!record(v)) { warn(`${where} is not an object of lists and was left out.`); return null; }
  for (const [k, list] of Object.entries(v)) {
    if (!KINDS.includes(k)) { warn(`${where}: "${k.slice(0, 40)}" is not a kind of material and was left out.`); continue; }
    if (!Array.isArray(list)) { warn(`${where}: its ${k} is not a list and was left out.`); continue; }
    const kept = list.slice(0, MAX_LIST).filter(word).map(s => s.trim());
    if (kept.length < list.length) warn(`${where}: ${list.length - kept.length} of its ${k} could not be used.`);
    out[k] = [...new Set(kept)];
  }
  return out;
}

function normalize(raw, warn = () => {}) {
  if (!record(raw) || raw.version !== 1 || !record(raw.rooms)) { warn("it is not a version 1 list of rooms; every map shows everything."); return null; }
  const rooms = {};
  const entries = Object.entries(raw.rooms);
  if (entries.length > MAX_ROOMS) warn(`at most ${MAX_ROOMS} rooms; the rest were left out.`);
  for (const [name, v] of entries.slice(0, MAX_ROOMS)) {
    const lists = listsOf(v, `room "${name.slice(0, 80)}"`, warn);
    if (lists) rooms[name] = lists;
  }
  const everywhere = raw.everywhere === undefined ? {} : listsOf(raw.everywhere, "everywhere", warn) || {};
  return { everywhere, rooms };
}

// The checked file against what the campaign has, ready for the DM's catalog: { kinds, rooms: { <map name>: <lists> }, own: { <map name>: [kind] } }, each
// room's lists joined with "everywhere", area ids turned into their events' ids, book titles into ids and note paths into
// their addresses. known: { maps: [name], creatures: [name], areas: [{ id, events: [{ id }] }], books: [{ id, title }],
// essences: [name], noteExists(path), url(path) }. warn(message) is told of each name the campaign does not have.
function resolve(pack, known, warn = () => {}) {
  if (!pack) return null;
  const maps = new Set(known.maps), creatures = new Map((known.creatures || []).map(n => [n.toLowerCase(), n]));
  const areas = new Map((known.areas || []).map(a => [a.id, a.events.map(e => e.id)])), events = new Set([...areas.values()].flat());
  const books = new Map((known.books || []).flatMap(b => [[b.id.toLowerCase(), b.id], [b.title.toLowerCase(), b.id]]));
  const essences = new Set(known.essences || []), told = new Set();
  const unknown = (what, name) => { const k = what + " " + name; if (!told.has(k)) { told.add(k); warn(`there is no ${what} "${name}"; it was passed over.`); } };
  const one = {
    creatures: n => creatures.has(n.toLowerCase()) ? [creatures.get(n.toLowerCase())] : (unknown("creature or token", n), []),
    events: n => areas.has(n) ? areas.get(n) : events.has(n) ? [n] : (unknown("area or event", n), []),
    books: n => books.has(n.toLowerCase()) ? [books.get(n.toLowerCase())] : (unknown("Library book", n), []),
    essences: n => essences.has(n) ? [n] : (unknown("Essence", n), []),
    tools: n => TOOLS.includes(n) ? [n] : (unknown("tool", n), []),
    notes: n => known.noteExists(n) ? [known.url(n.replace(/\/$/, "")) + (n.endsWith("/") ? "/" : "")] : (unknown("note", n), [])
  };
  const lists = v => Object.fromEntries(Object.entries(v || {}).map(([k, list]) => [k, list.flatMap(one[k])]));
  const every = lists(pack.everywhere), rooms = {}, named = {}; // named: the kinds each room's own entry writes down
  const kinds = KINDS.filter(k => pack.everywhere[k] !== undefined || Object.values(pack.rooms).some(r => r[k] !== undefined));
  for (const [name, v] of Object.entries(pack.rooms)) {
    if (!maps.has(name)) { unknown("map", name); continue; }
    const own = lists(v);
    named[name] = Object.keys(own);
    rooms[name] = Object.fromEntries(kinds.map(k => [k, [...new Set([...(every[k] || []), ...(own[k] || [])])]]));
  }
  return { kinds, rooms, own: named };
}

// A campaign folder's file, checked, or null: without the file (nothing is said), or when it cannot be used (one warning).
function load(root, warn = () => {}) {
  let raw;
  try { raw = fs.readFileSync(path.join(root, ...FILE.split("/"))); } catch (e) { if (e.code !== "ENOENT") warn("it could not be read (" + e.code + "); every map shows everything."); return null; }
  if (raw.length > MAX_BYTES) { warn(`it is larger than ${MAX_BYTES} bytes; every map shows everything.`); return null; }
  let parsed;
  try { parsed = JSON.parse(raw.toString("utf8")); } catch { warn("it is not JSON; every map shows everything."); return null; }
  return normalize(parsed, warn);
}
module.exports = { FILE, MAX_BYTES, KINDS, TOOLS, normalize, resolve, load };
