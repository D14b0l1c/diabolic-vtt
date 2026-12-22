"use strict";
// Diabolic VTT - the DM's step-by-step guide (content/dm-guide.json, optional in a campaign pack; docs/dm-guide.md). Short
// steps in the campaign's order: where it happens, what to read aloud, what to do, a fight if there is one, and buttons that
// take the DM to the feature each line is about. The texts read aloud come from the campaign's own notes, room lines and
// events, so they are written once. Players are sent nothing of it. Pure: the caller answers what the campaign has.
//   { "version": 1, "title"?, "steps": [{ "id", "part", "title", "map"?: "<map name>",
//       "say"?: { "text" } | { "room": "<map name>" } | { "event": "<event id>" } | { "note": "<path>" },
//       "do"?: ["short line"], "buttons"?: [{ "type", "label", "ref"? }],
//       "fight"?: { "when"?, "creatures"?: ["<creature>"], "turn"?: ["line"], "end"?: ["line"] } }] }
// Button types and what "ref" names: travel (none) | map (a map name) | event (an event id) | monsters (a creature) |
// roll, combat, attacks, sheets (none) | give (the thing's name) | picture (a picture in the pack) | note (a note in the pack).
const FILE = "content/dm-guide.json";
const TYPES = ["travel", "map", "event", "monsters", "roll", "combat", "attacks", "sheets", "give", "picture", "note"];
const record = v => v !== null && typeof v === "object" && !Array.isArray(v);
const word = (v, max = 300) => typeof v === "string" && !!v.trim() && v.length <= max && !/[\u0000-\u001f]/.test(v);
const lines = v => (Array.isArray(v) ? v : []).filter(x => word(x)).slice(0, 12).map(x => x.trim());

// The read-aloud of a note: its quoted lines (a note with none: its plain text), without the marks.
function quoted(markdown) {
  const text = String(markdown || "").replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n/, "");
  let kept = text.split(/\r?\n/).filter(l => l.startsWith(">")).map(l => l.replace(/^>\s?/, ""));
  // a note with no quoted lines: its plain paragraphs (no headings, tables, embedded pictures or one-line italic remarks)
  if (!kept.length) kept = text.split(/\r?\n/).filter(l => !/^#|^!\[|^\*[^*].*\*$|^\|/.test(l));
  return kept.join("\n").replace(/\*\*|__|!?\[\[|\]\]/g, "").replace(/\n{3,}/g, "\n\n").trim().slice(0, 4000);
}

// has: { map(name) -> url, note(path) -> url, picture(path) -> url, read(path) -> text, room(name) -> the room's player line,
// event(id) -> the event, creature(name) -> { attacks: [name], powers: [{ name, level, once }] } }
function normalize(raw, has, warn = () => {}) {
  if (!record(raw) || raw.version !== 1 || !Array.isArray(raw.steps)) { warn("it is not a version 1 list of steps."); return null; }
  const steps = [], seen = new Set();
  for (const s of raw.steps.slice(0, 300)) {
    if (!record(s) || !word(s.id, 60) || !word(s.title, 120) || seen.has(s.id)) { warn("a step was left out: it needs its own id and a title."); continue; }
    seen.add(s.id);
    const step = { id: s.id, part: word(s.part, 80) ? s.part.trim() : "", title: s.title.trim(), do: lines(s.do), buttons: [] };
    const gone = what => warn(`step "${s.id}": the campaign has no ${what}.`);
    if (s.map !== undefined) { const url = has.map(s.map); if (url) { step.map = url; step.mapName = s.map; } else gone("map " + String(s.map).slice(0, 80)); }
    const say = record(s.say) ? s.say : null;
    if (say) {
      step.say = typeof say.text === "string" && say.text.length <= 4000 && say.text.trim() ? say.text.trim() : say.room ? has.room(say.room) : say.event ? has.event(say.event)?.readAloud || "" : say.note ? quoted(has.read(say.note)) : "";
      if (!step.say) { delete step.say; gone("text to read for it"); }
    }
    for (const b of (Array.isArray(s.buttons) ? s.buttons : []).slice(0, 12)) {
      if (!record(b) || !TYPES.includes(b.type) || !word(b.label, 80)) { warn(`step "${s.id}": a button was left out.`); continue; }
      const ref = word(b.ref) ? b.ref : "", button = { type: b.type, label: b.label.trim() };
      if (["map", "picture", "note"].includes(b.type)) button.ref = has[b.type](ref);
      else if (b.type === "event") button.ref = has.event(ref) ? ref : "";
      else if (b.type === "monsters" || b.type === "give") button.ref = ref;
      if ("ref" in button && !button.ref) { gone(b.type + " " + ref.slice(0, 80)); continue; }
      step.buttons.push(button);
    }
    if (record(s.fight)) {
      const creatures = lines(s.fight.creatures).map(name => ({ name, ...(has.creature(name) || { attacks: [], powers: [] }) }));
      step.fight = { when: word(s.fight.when) ? s.fight.when.trim() : "", creatures, turn: lines(s.fight.turn), end: lines(s.fight.end) };
    }
    steps.push(step);
  }
  return steps.length ? { title: word(raw.title, 80) ? raw.title.trim() : "Guide", steps } : null;
}

module.exports = { FILE, TYPES, normalize, quoted };
