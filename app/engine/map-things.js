"use strict";
// Diabolic VTT - the things a hero can use on a map, and what a hero can try with an NPC.
// content/map-things.json (optional in a campaign pack; the DM's file, players are sent nothing of it):
//   { "version": 1,
//     "maps"?: { "<map name>": [ { "item" | "book" | "handout" | "picture": "<name or path>", "col", "row", "hidden"?: true,
//                                  "find"?: { "dc", "skill"? }, "party"?: true } ] },
//     "npcs"?: { "<token name>": { "about"?: what every player may read, "languages"?: [name], "animal"?: true,
//                                  "options"?: [{ "skill": name }], "pictures"?: [path],
//                                  "choices"?: [{ "key", "label", "event"?: id, "check"?: { "skill", "dc", "pass", "fail" },
//                                                 "after"?: event id, "before"?: event id }] } },
//     "pins"?: { "<pin title>": { "pictures": [path] } },
//     "story"?: [ { "id", "event": id, "map"?: name, "npc"?: name, "after"?: step id, "pin"?: title, "pictures"?: [path],
//                   "now"?: one line for the players, "quests"?: [goal event id],
//                   "lock"?: { "map", "door": [x, y], "needs": [ { "event": id, "say": what is still to do } ] } } ] }
// A choice is a step of the story. "event": its read-aloud (content/area-events.json) opens for every hero in the room.
// "check": the hero rolls and is told "pass" or "fail". Neither: the DM is asked and answers. "after" / "before": offered
// only once that event has happened, or only until then. A choice the DM answers may "mark" an event as happened.
// "pins": the pictures shown with a pinned note a player opens. "story": steps that play by themselves, in order. A step
// without "after" plays when a hero is on its "map". One with "after" plays once every hero in the room has read that step,
// or a hero stands next to its "npc" (with a "map" and no "npc": once a hero is on that map). "lock": a door players cannot
// open until everything it needs has happened and been read; the DM always can. "talk": the step plays only when the heroes
// bring it on by talking to the NPC. "ask": once the step before is read, the NPC asks this; the story waits until the DM
// says the questions are done ("guide": what the DM is told then; "answers": { q, hint, say } to read or send).
// "ending": what the story does by itself with no DM once the party holds what it came for (docs/campaign-authoring.md):
//   { "map", "npc", "boss", "spot": [x, y], "stand": [[x, y]], "steps": [ { "id", "items"?: [name], "defeated"?: creature,
//     "here"?: true, "press"?: label, "summon"?: true, "becomes"?: { "name", "art" }, "events"?: [id], "tell"?: words,
//     "pin"?: { "x", "y", "title", "note" }, "next": words, "again"?: words, "optional"?: true,
//     "farewell"?: { "question": words, "choices": [{ "key", "label", "line" }], "closing"?: words } } ] }
// "farewell": once that step is done each player picks one of the choices ({name} in its line: the hero); "closing" is said
// when everybody at a screen has picked.
// col and row count the map's squares from 1. "hidden": the DM shows it first (a search, a roll, a trap).
// With no DM at work (docs/campaign-authoring.md, "With no DM"): "find" on a hidden thing, "reveal": "victory" (with "at":
// "fallen" and "opens": [x, y]), "gives": book on a choice, and at the top "shelves" and "guardians".
const fs = require("node:fs"), path = require("node:path");
const FILE = "content/map-things.json", MAX_BYTES = 256 * 1024;
const KINDS = Object.freeze(["item", "book", "handout", "picture"]);
const SKILL_ABILITY = Object.freeze({ "Animal Handling": "wis", Arcana: "int", Deception: "cha", History: "int", Insight: "wis", Intimidation: "cha",
  Investigation: "int", Medicine: "wis", Nature: "int", Perception: "wis", Performance: "cha", Persuasion: "cha", Religion: "int", "Sleight of Hand": "dex" });
const TALK_SKILLS = ["Persuasion", "Deception", "Intimidation", "Insight", "Performance"];
const TALK_SPELLS = ["Comprehend Languages", "Tongues", "Charm Person", "Friends", "Detect Thoughts", "Suggestion", "Zone of Truth", "Message"];
const record = v => v !== null && typeof v === "object" && !Array.isArray(v);
const word = (v, n = 300) => typeof v === "string" && !!v.trim() && v.length <= n && !/[\u0000-\u001f]/.test(v);

const pictures = list => (Array.isArray(list) ? list : []).filter(p => word(p, 200) && !p.split("/").includes("..")).slice(0, 4);
function choice(c) {
  if (!record(c) || !/^[a-z0-9-]{1,40}$/.test(c.key || "") || !word(c.label, 60)) return null;
  const out = { key: c.key, label: c.label.trim() };
  for (const k of ["event", "after", "before", "marks"]) if (c[k] !== undefined) { if (!word(c[k], 80)) return null; out[k] = c[k]; }
  if (word(c.tell)) out.tell = c.tell; // a line the hero is told at once
  if (c.once === true) out.once = true; // one try for each hero
  if (word(c.gives, 120)) out.gives = c.gives.trim(); // a book of the Library, given to every hero
  if (c.check !== undefined) {
    const k = c.check;
    if (!record(k) || !Object.hasOwn(SKILL_ABILITY, k.skill) || !Number.isInteger(k.dc) || !word(k.pass, 600) || !word(k.fail, 600)) return null;
    out.check = { skill: k.skill, ability: SKILL_ABILITY[k.skill], dc: k.dc, pass: k.pass, fail: k.fail };
  }
  return out;
}
const spot = p => Array.isArray(p) && p.length === 2 && p.every(v => Number.isFinite(v) && v >= 0 && v <= 1) ? [p[0], p[1]] : null;
const names = list => (Array.isArray(list) ? list : []).filter(n => word(n, 120)).slice(0, 20);
// what each player is asked at the very end, and what is told
function farewell(f) {
  if (!record(f) || !word(f.question, 200) || !Array.isArray(f.choices)) return null;
  const choices = f.choices.slice(0, 4).filter(c => record(c) && /^[a-z0-9-]{1,20}$/.test(c.key || "") && word(c.label, 40) && word(c.line, 300)).map(c => ({ key: c.key, label: c.label, line: c.line }));
  return choices.length ? { question: f.question, choices, ...(word(f.closing, 600) ? { closing: f.closing } : {}) } : null;
}
function ending(raw, warn) {
  if (!record(raw) || !word(raw.map, 120) || !word(raw.npc, 120) || !Array.isArray(raw.steps)) return null;
  const steps = [];
  for (const s of raw.steps.slice(0, 30)) {
    if (!record(s) || !/^[a-z0-9-]{1,40}$/.test(s.id || "") || !word(s.next, 300)) { warn("a step of the ending could not be used."); return null; }
    const pin = record(s.pin) && spot([s.pin.x, s.pin.y]) && word(s.pin.title, 60) && word(s.pin.note, 600) ? { x: s.pin.x, y: s.pin.y, title: s.pin.title, note: s.pin.note } : null;
    const becomes = record(s.becomes) && word(s.becomes.name, 80) && pictures([s.becomes.art]).length ? { name: s.becomes.name, art: s.becomes.art } : null;
    steps.push({ id: s.id, next: s.next, items: names(s.items), events: names(s.events), ...(word(s.defeated, 120) ? { defeated: s.defeated } : {}),
      ...Object.fromEntries(["here", "summon", "optional"].filter(k => s[k] === true).map(k => [k, true])), ...(word(s.press, 60) ? { press: s.press } : {}),
      ...(word(s.tell, 900) ? { tell: s.tell } : {}), ...(word(s.again, 300) ? { again: s.again } : {}), ...(pin ? { pin } : {}), ...(becomes ? { becomes } : {}), ...(farewell(s.farewell) ? { farewell: farewell(s.farewell) } : {}) });
  }
  return steps.length ? { map: raw.map, npc: raw.npc, boss: word(raw.boss, 120) ? raw.boss : "", spot: spot(raw.spot) || [0.5, 0.5],
    stand: (Array.isArray(raw.stand) ? raw.stand : []).map(spot).filter(Boolean).slice(0, 12), steps } : null;
}
// the story choices offered now; happened(event id) says whether that part of the story has been
const story = (npc, happened) => ((npc && npc.choices) || []).filter(c => (!c.after || happened(c.after)) && (!c.before || !happened(c.before)));
function normalize(raw, warn = () => {}) {
  const out = { things: [], npcs: new Map(), pins: new Map(), story: [], finale: FINALE, quests: [], shelves: null, guardians: [], ending: null };
  if (!record(raw) || raw.version !== 1) { warn("it is not a version 1 file; nothing on the maps comes from it."); return out; }
  for (const [map, list] of Object.entries(record(raw.maps) ? raw.maps : {}).slice(0, 300)) {
    for (const e of (Array.isArray(list) ? list : []).slice(0, 100)) {
      const kinds = record(e) ? KINDS.filter(k => word(e[k])) : [];
      if (kinds.length !== 1 || !Number.isInteger(e.col) || !Number.isInteger(e.row) || e.col < 1 || e.row < 1 || e.col > 200 || e.row > 200) { warn(`a thing on "${map.slice(0, 80)}" could not be used.`); continue; }
      // "find": the search that turns it up (a hidden thing with no "find" stays the DM's to show); "party": everybody may read it
      const f = record(e.find) && Number.isInteger(e.find.dc) ? { dc: e.find.dc, ...(Object.hasOwn(SKILL_ABILITY, e.find.skill) ? { skill: e.find.skill } : {}) } : null;
      out.things.push({ map, kind: kinds[0], ref: e[kinds[0]].trim(), col: e.col, row: e.row, ...(e.hidden === true ? { hidden: true } : {}), ...(f ? { find: f } : {}), ...(e.party === true ? { party: true } : {}),
        // "reveal": "victory": hidden until the fight in its room is won; "at": "fallen" lays it where the strongest foe fell;
        // "opens": [x, y] of a door on the same map that opens with it
        ...(e.reveal === "victory" ? { reveal: "victory", ...(e.at === "fallen" ? { at: "fallen" } : {}), ...(Array.isArray(e.opens) && e.opens.length === 2 && e.opens.every(Number.isFinite) ? { opens: [...e.opens] } : {}) } : {}) });
    }
  }
  for (const [name, n] of Object.entries(record(raw.npcs) ? raw.npcs : {}).slice(0, 300)) {
    if (!word(name) || !record(n)) continue;
    out.npcs.set(name.trim().toLowerCase(), {
      ...(word(n.about, 600) ? { about: n.about.trim() } : {}),
      languages: (Array.isArray(n.languages) ? n.languages : []).filter(l => word(l, 40)).slice(0, 12),
      animal: n.animal === true, ...(n.protected === true ? { protected: true } : {}),
      skills: (Array.isArray(n.options) ? n.options : []).map(o => record(o) ? o.skill : null).filter(s => Object.hasOwn(SKILL_ABILITY, s)),
      pictures: pictures(n.pictures),
      choices: (Array.isArray(n.choices) ? n.choices : []).slice(0, 20).map(c => choice(c) || (warn(`a choice of "${name.slice(0, 80)}" could not be used.`), null)).filter(Boolean)
    });
    // an object (a panel, a mechanism): something to work, with nothing that says it is a creature. No talk, no attack.
    const it = out.npcs.get(name.trim().toLowerCase());
    if (it.choices.length && !it.languages.length && !it.animal && !it.protected && !it.skills.length && !it.pictures.length) it.object = true;
  }
  for (const [title, v] of Object.entries(record(raw.pins) ? raw.pins : {}).slice(0, 300)) if (word(title) && record(v)) out.pins.set(title.trim().toLowerCase(), { pictures: pictures(v.pictures) });
  // "shelves": rooms whose books a search turns up by the campaign's discovery numbers (a d20 and a d10); books shelved on
  // the "restricted" map are only located until the event "until" has happened
  const sh = raw.shelves;
  if (record(sh) && Array.isArray(sh.maps)) out.shelves = { maps: sh.maps.filter(m => word(m, 120)).slice(0, 40),
    ...(record(sh.restricted) && word(sh.restricted.map, 120) && word(sh.restricted.until, 80) ? { restricted: { map: sh.restricted.map, until: sh.restricted.until } } : {}) };
  // "guardians": creatures of a room that do not stir until every event in "until" has happened
  out.guardians = (Array.isArray(raw.guardians) ? raw.guardians : []).filter(g => record(g) && word(g.map, 120) && Array.isArray(g.names) && Array.isArray(g.until)).slice(0, 60)
    .map(g => ({ map: g.map, names: g.names.filter(n => word(n, 120)), until: g.until.filter(n => word(n, 80)), ...(word(g.say) ? { say: g.say } : {}) }));
  out.ending = ending(raw.ending, warn);
  if (record(raw.finale)) out.finale = Object.fromEntries(["pins", "tokens"].map(k => [k, (Array.isArray(raw.finale[k]) ? raw.finale[k] : []).filter(n => word(n, 120)).slice(0, 100)]));
  // "quests": goals of this campaign's story, listed with its area events while it is played: { id, title, text, counts }
  out.quests = (Array.isArray(raw.quests) ? raw.quests : []).slice(0, 40).filter(q => record(q) && word(q.id, 80) && word(q.title, 120)).map(q => ({ id: q.id, title: q.title, type: "Goal",
    ...(word(q.text) ? { readAloud: q.text } : {}), counts: (Array.isArray(q.counts) ? q.counts : []).filter(n => word(n, 80)).slice(0, 20) }));
  for (const s of (Array.isArray(raw.story) ? raw.story : []).slice(0, 60)) {
    if (!record(s) || !/^[a-z0-9-]{1,40}$/.test(s.id || "") || !word(s.event, 80) || !(word(s.map) || word(s.after))) { warn("a story step could not be used."); continue; }
    const l = s.lock, lock = record(l) && word(l.map) && Array.isArray(l.door) && l.door.length === 2 && l.door.every(Number.isFinite) ? { map: l.map, door: [...l.door],
      needs: (Array.isArray(l.needs) ? l.needs : []).filter(n => record(n) && word(n.event, 80) && word(n.say, 120)).slice(0, 12).map(n => ({ event: n.event, say: n.say })) } : null;
    out.story.push({ id: s.id, event: s.event, pictures: pictures(s.pictures), ...(s.talk === true ? { talk: true } : {}),
      guide: (Array.isArray(s.guide) ? s.guide : []).filter(n => word(n, 200)).slice(0, 8),
      answers: (Array.isArray(s.answers) ? s.answers : []).filter(n => record(n) && word(n.q, 120) && (word(n.hint) || word(n.say))).slice(0, 16).map(n => ({ q: n.q, ...(word(n.hint) ? { hint: n.hint } : {}), ...(word(n.say) ? { say: n.say } : {}) })), quests: (Array.isArray(s.quests) ? s.quests : []).filter(q => word(q, 80)).slice(0, 20),
      ...Object.fromEntries(["map", "npc", "after", "pin", "now", "ask", "doneNow"].filter(k => word(s[k])).map(k => [k, s[k]])), ...(lock ? { lock } : {}),
      // "held": the line said instead of doneNow once a hero holds that item ({name}: the hero)
      ...(record(s.held) && word(s.held.item, 120) && word(s.held.line) ? { held: { item: s.held.item, line: s.held.line } } : {}) });
  }
  return out;
}
// What the DM's screen leaves out until the finale starts: the DM's own pinned notes of these titles and hidden tokens of
// these names. Built in, so games already started are tidied too; a campaign may name its own ("finale": { "pins", "tokens" }).
const FINALE = Object.freeze({ tokens: ["The Forsaken Claus"], pins: ["The finale: order of play",
  "Return with the ashes",
  "The Rite of Five Realms: placements and the word",
  "The Forsaken Claus: his token and his numbers",
  "The Forsaken Claus: what to track and what to tell",
  "Spirit point: the north pedestal",
  "Air point: the north-east pedestal",
  "Fire point: the south-east pedestal",
  "Earth point: the south-west pedestal",
  "Water point: the north-west pedestal",
  "Central control: the dais",
  "Ash-circle release: the south star of the circle",
  "Fire control: the north-east star of the circle",
  "Fire control: the west star of the circle",
  "Three endings: what decides each",
  "The Restoration of the Sacred Star: five stages",
  "Nicholas's fate, the relics and the Returning Stars",
  "Eldrivar's place in the finale",
  "Leaving in the middle, and coming back",
  "The return with the ashes"] });
let cache = { at: -2, file: "", pack: null };
function load(root, warn = () => {}) {
  const file = path.join(root, ...FILE.split("/"));
  let at = -1; try { at = fs.statSync(file).mtimeMs; } catch {}
  if (at !== cache.at || file !== cache.file) {
    let pack = { things: [], npcs: new Map(), pins: new Map(), story: [], finale: FINALE, quests: [], shelves: null, guardians: [], ending: null };
    if (at >= 0) try {
      const raw = fs.readFileSync(file);
      if (raw.length > MAX_BYTES) warn("it is too large.");
      else pack = normalize(JSON.parse(raw.toString("utf8")), warn);
    } catch (e) { warn("it could not be read: " + e.message); }
    cache = { at, file, pack };
  }
  return cache.pack;
}

// a skill is never a button's name by itself: the button says what the hero tries
const TRY = Object.freeze({ Persuasion: "Ask nicely for help", Deception: "Try to trick them", Intimidation: "Speak firmly to them", Insight: "Work out how they feel", Perception: "Look them over closely",
  Investigation: "Look for clues about them", Performance: "Put on a show for them", "Animal Handling": "Calm the animal", Medicine: "Check if they are hurt", History: "Remember what you know of them",
  Arcana: "Sense their magic", Religion: "Think of the old teachings", Nature: "Study what kind of creature it is", Survival: "Read their tracks", Stealth: "Slip past quietly", Athletics: "Show your strength", Acrobatics: "Show a clever move", "Sleight of Hand": "Try a quick-fingered trick" });
// What a hero may try with an NPC: [{ key, label, skill?, ability? }]. Talk is everybody's; the rest is what the hero's own
// sheet supports, and the checks the campaign gives this NPC. hero: { skills, spells (text), languages: [name] }.
function options(hero, npc) {
  const n = npc || {}, h = hero || {}, out = [{ key: "talk", label: "Talk" }];
  if (n.object) return []; // only its own story choices
  const has = s => Number((h.skills || {})[s]) > 0;
  const skills = new Set([...TALK_SKILLS.filter(has), ...(n.animal && has("Animal Handling") ? ["Animal Handling"] : []), ...(n.skills || [])]);
  for (const skill of skills) out.push({ key: "skill:" + skill, label: TRY[skill] || "Try " + skill, skill, ability: SKILL_ABILITY[skill] });
  const spoken = new Set((h.languages || []).map(l => String(l).toLowerCase()));
  for (const l of n.languages || []) if (l.toLowerCase() !== "common" && spoken.has(l.toLowerCase())) out.push({ key: "language:" + l, label: "Speak " + l });
  const spells = String(h.spells || "").toLowerCase();
  for (const s of [...(n.animal ? ["Speak with Animals"] : []), ...TALK_SPELLS]) if (new RegExp("\\b" + s.toLowerCase() + "\\b").test(spells)) out.push({ key: "spell:" + s, label: "Use " + s });
  return out;
}
module.exports = Object.freeze({ FILE, KINDS, SKILL_ABILITY, normalize, load, options, story });
