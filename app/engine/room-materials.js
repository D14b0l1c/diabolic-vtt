"use strict";
// Diabolic VTT - what belongs to each map (content/room-materials.json, optional in a campaign pack). The DM's screen shows
// only the materials of the map the DM is viewing (client/room-materials.js); players are sent nothing of it.
//   { "version": 1, "everywhere"?: <lists>, "rooms": { "<map name>": <lists> } }
//   <lists>: { "creatures"?: [token or monster name], "events"?: [area or event id], "books"?: [Library book title], "items"?: [the name of a thing the DM can give],
//              "essences"?: [Essence name], "tools"?: ["candy"], "notes"?: ["Folder/Note.md" or "Folder/"] }
//   "bookPlaces"?: { "<book title>": "<where the DM is told it is>" }, in place of the shelf rooms.
//   "itemCards"?: { "<item name>": { "text"?, "art"? } }: what a hero who holds that item reads and sees.
//   A room may also have "reminders": [{ "text", "until"?: Library book title }]: a line for the DM on that map, gone once
//   that book has been shown to the players.
// A map without an entry is shown everything, as before. On a map with an entry, a kind of material the file names anywhere
// shows that map's list and the "everywhere" list; a kind the file never names is not filtered. A name the campaign does not
// have is said once and passed over. Nothing here throws on what a file holds, and nothing here names a campaign.
const fs = require("node:fs"), path = require("node:path");
const FILE = "content/room-materials.json";
const MAX_BYTES = 512 * 1024, MAX_ROOMS = 300, MAX_LIST = 500;
const KINDS = Object.freeze(["creatures", "events", "books", "items", "essences", "tools", "notes"]);
// the DM's controls a room can own: the Trick-or-Treat rolls, held candy and Tricks ledger; the Devil's Die (grouping,
// rolling, sending a group in); the Fifth Toll (summoning and what follows); the campaign clock; a resurrection; trust.
// One that no entry names is not filtered.
const TOOLS = Object.freeze(["candy", "devilsDie", "fifthToll", "clock", "resurrection", "trust"]);
const record = v => v !== null && typeof v === "object" && !Array.isArray(v);
const word = v => typeof v === "string" && !!v.trim() && v.length <= 300 && !/[\u0000-\u001f]/.test(v);

// the lists of one entry: only the known kinds, only usable words, each once
function listsOf(v, where, warn, room) {
  const out = {};
  if (!record(v)) { warn(`${where} is not an object of lists and was left out.`); return null; }
  for (const [k, list] of Object.entries(v)) {
    if (k === "reminders" && room) {
      const kept = (Array.isArray(list) ? list : []).slice(0, 20).filter(r => record(r) && word(r.text)).map(r => ({ text: r.text.trim(), ...(word(r.until) ? { until: r.until.trim() } : {}) }));
      if (!Array.isArray(list) || kept.length < list.length) warn(`${where}: some of its reminders could not be used.`);
      if (kept.length) out.reminders = kept;
      continue;
    }
    // "warded": true on a room whose own books cannot be recovered until its ward is open
    if (k === "warded" && room) { if (list === true) out.warded = true; else warn(`${where}: warded is true or left out.`); continue; }
    // "sections": ["Folder/Note.md#Heading"]: a part of a note that belongs to this room; elsewhere the note is shown without it
    if (k === "sections" && room) {
      const kept = (Array.isArray(list) ? list : []).slice(0, MAX_LIST).filter(s => word(s) && s.indexOf("#") > 0).map(s => s.trim());
      if (!Array.isArray(list) || kept.length < list.length) warn(`${where}: some of its sections could not be used.`);
      if (kept.length) out.sections = [...new Set(kept)];
      continue;
    }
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
    const lists = listsOf(v, `room "${name.slice(0, 80)}"`, warn, true);
    if (lists) rooms[name] = lists;
  }
  const everywhere = raw.everywhere === undefined ? {} : listsOf(raw.everywhere, "everywhere", warn) || {};
  const places = record(raw.bookPlaces) ? Object.entries(raw.bookPlaces).filter(([t, p]) => word(t) && word(p)).slice(0, MAX_LIST) : [];
  return { everywhere, rooms, cards: cardsOf(raw.itemCards, warn), places };
}
// "itemCards": { "<item name>": { "text"?: what the holder reads, "art"?: a picture in the pack } }, keyed here in lower case
function cardsOf(v, warn) {
  const cards = new Map();
  if (v === undefined) return cards;
  if (!record(v)) { warn("itemCards is not an object of items and was left out."); return cards; }
  for (const [name, c] of Object.entries(v).slice(0, MAX_LIST)) {
    const text = record(c) && typeof c.text === "string" ? c.text.trim().slice(0, 4000) : "";
    const art = record(c) && word(c.art) && /\.(png|jpe?g|webp|gif)$/i.test(c.art) && c.art.split("/").every(p => p && p !== "." && p !== ".." && !p.includes("\\")) ? c.art : "";
    if (!word(name) || (!text && !art)) warn(`the item card "${name.slice(0, 80)}" has no text or picture that can be used and was left out.`);
    else cards.set(name.trim().toLowerCase(), { ...(text ? { text } : {}), ...(art ? { art } : {}) });
  }
  return cards;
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
    items: n => [n], // a thing by name, as the DM gives it (engine/party-ledger.js)
    essences: n => essences.has(n) ? [n] : (unknown("Essence", n), []),
    tools: n => TOOLS.includes(n) ? [n] : (unknown("tool", n), []),
    notes: n => known.noteExists(n) ? [known.url(n.replace(/\/$/, "")) + (n.endsWith("/") ? "/" : "")] : (unknown("note", n), [])
  };
  const lists = v => Object.fromEntries(Object.entries(v || {}).filter(([k]) => !["reminders", "sections", "warded"].includes(k)).map(([k, list]) => [k, list.flatMap(one[k])]));
  const every = lists(pack.everywhere), rooms = {}, named = {}; // named: the kinds each room's own entry writes down
  const kinds = KINDS.filter(k => pack.everywhere[k] !== undefined || Object.values(pack.rooms).some(r => r[k] !== undefined));
  const namedTools = new Set([...(pack.everywhere.tools || []), ...Object.values(pack.rooms).flatMap(r => r.tools || [])]);
  const section = entry => {
    const at = entry.indexOf("#"), note = entry.slice(0, at), heading = entry.slice(at + 1).trim();
    return known.noteExists(note) && heading ? [known.url(note) + "#" + heading] : (unknown("note", note), []);
  };
  for (const [name, v] of Object.entries(pack.rooms)) {
    if (!maps.has(name)) { unknown("map", name); continue; }
    const own = lists(v);
    named[name] = Object.keys(own);
    rooms[name] = Object.fromEntries(kinds.map(k => [k, [...new Set([...(every[k] || []), ...(own[k] || [])])]]));
    if (v.warded) rooms[name].warded = true;
    if (v.sections) rooms[name].sections = v.sections.flatMap(section);
    if (v.reminders) rooms[name].reminders = v.reminders.map(r => ({ text: r.text, ...(r.until && one.books(r.until)[0] ? { until: one.books(r.until)[0] } : {}) }));
  }
  // "bookPlaces": where the DM is told a book is, where the rooms' shelves do not say it well enough (a gift)
  const places = Object.fromEntries((pack.places || []).flatMap(([title, place]) => one.books(title).map(id => [id, place])));
  return { places, kinds, rooms, own: named, ...(namedTools.size ? { tools: [...namedTools] } : {}) };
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
// The Campaign Creator's save: one map's own lists, or null to take its entry out (that map shows everything again). The
// other rooms and "everywhere" are kept as they were. Throws rather than write over a file that cannot be read.
function save(root, map, lists) {
  const fail = message => { throw Object.assign(new Error(message), { code: "BAD_MATERIALS" }); };
  if (!word(map) || Object.prototype.hasOwnProperty.call(Object.prototype, map)) fail("Choose a map.");
  const file = path.join(root, ...FILE.split("/"));
  let data = { version: 1, rooms: {} };
  try {
    const raw = fs.readFileSync(file, "utf8");
    try { data = JSON.parse(raw); } catch { data = null; }
    if (!normalize(data)) fail(FILE + " cannot be read, so it was left as it is. Correct it or remove it first.");
  } catch (e) { if (e.code !== "ENOENT") throw e; }
  if (lists === null) delete data.rooms[map];
  else {
    const bad = [], checked = listsOf(lists, "this map", m => bad.push(m));
    if (bad.length) fail(bad[0]);
    for (const k of ["reminders", "sections", "warded"]) if (data.rooms[map] && data.rooms[map][k]) checked[k] = data.rooms[map][k]; // the Creator has no boxes for them
    data.rooms[map] = checked;
  }
  const text = JSON.stringify(data, null, 1) + "\n";
  if (Buffer.byteLength(text) > MAX_BYTES) fail("The room materials would be too large.");
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file + ".tmp", text);
  fs.renameSync(file + ".tmp", file);
}
module.exports = { FILE, MAX_BYTES, KINDS, TOOLS, normalize, resolve, load, save };
