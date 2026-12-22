"use strict";
// Diabolic VTT - area events (content/area-events.json, optional in a campaign pack; the DM's Events panel draws them,
// client/area-events-panel.js). The file is the campaign's own list of what can happen in each of its areas:
//   { "version": 1, "areas": [{ "id", "title", "summary"?, "events": [{ "id", "title", "context"?, "type"?, "where"?,
//     "chapters"?, "frequency"?, "required"?, "trigger"?, "readAloud"?, "readAloudFrom"?, "play"?, "more"?, "tables"?,
//     "checks"?, "encounters"?, "victory"?, "reward"?, "record"?, "limits"?, "byHand"?, "tabletop"?, "notes"?, "creatures"?, "opensWhen"?, "doneWhen"? }] }] }
// Everything in it is the DM's. An event's id is its lasting key in a saved game (lower case with hyphens, one use in the
// whole file) and is never shown; its title is what the table reads. A check is a row shaped like a row of
// content/room-checks.json (label, kind, ability, skills, dc, trigger, success, failure, fixedAbility).
// What is read is checked and capped: an area or event without a usable id and title, or with an id used before, is left
// out; a field of the wrong kind or over its size is left out and the event kept; each with one warning. Keys this module
// does not know are passed over without a word, so a pack may carry more than the tabletop shows. Nothing here throws on
// what a file holds, and nothing here names a campaign.
const fs = require("node:fs"), path = require("node:path");
const HeroCues = require("../client/hero-cues.js");
const GoalRules = require("./goal-rules.js");
const FILE = "content/area-events.json";
const MAX_BYTES = 2 * 1024 * 1024, MAX_AREAS = 60, MAX_AREA_EVENTS = 200, MAX_EVENTS = 1000, MAX_CHECKS = 30, MAX_LIST = 30, MAX_TABLES = 10, MAX_ROWS = 60, MAX_COLUMNS = 12;
const STATUSES = Object.freeze(["available", "resolved", "deferred"]);
const ABILITIES = Object.freeze(["str", "dex", "con", "int", "wis", "cha"]);
const SKILLS = Object.freeze({ Acrobatics: "dex", "Animal Handling": "wis", Arcana: "int", Athletics: "str", Deception: "cha", History: "int", Insight: "wis", Intimidation: "cha", Investigation: "int",
  Medicine: "wis", Nature: "int", Perception: "wis", Performance: "cha", Persuasion: "cha", Religion: "int", "Sleight of Hand": "dex", Stealth: "dex", Survival: "wis" });
const KEY = /^[a-z0-9][a-z0-9-]{0,79}$/;
// the text fields of an event and the most characters each may have
const TEXTS = Object.freeze({ context: 300, type: 120, where: 300, chapters: 60, frequency: 80, trigger: 2000, readAloud: 2000, readAloudFrom: 1000, play: 6000, victory: 2000, reward: 2000, record: 2000, limits: 2000, tabletop: 600 });
const record = v => v !== null && typeof v === "object" && !Array.isArray(v);
// a text as the file may give it: a string of at most max characters with no control character but a new line or a tab
const text = (v, max) => typeof v === "string" && v.length <= max && !/[\u0000-\u0008\u000b-\u001f\u007f]/.test(v);
const label = (v, max) => text(v, max) && !!v.trim() && !/[\n\t<>]/.test(v);
// One check row, as the room checks are checked (client/room-check-controls.js roomCheckValid), or null.
function checkRow(r) {
  if (!record(r) || !label(r.label, 90) || !["check", "save"].includes(r.kind) || !ABILITIES.includes(r.ability)) return null;
  if (!Array.isArray(r.skills) || r.skills.length > 18 || !r.skills.every(s => s === "" || Object.hasOwn(SKILLS, s)) || (r.kind === "save" && r.skills.length)) return null;
  if (!["easy", "medium", "hard"].includes(r.dc) && !(Number.isInteger(r.dc) && r.dc >= 1 && r.dc <= 30)) return null;
  if (!["trigger", "success", "failure"].every(k => text(r[k], 2000))) return null;
  if (r.fixedAbility !== undefined && typeof r.fixedAbility !== "boolean") return null;
  return Object.freeze({ label: r.label.trim(), kind: r.kind, ability: r.ability, skills: Object.freeze([...new Set(r.skills.filter(Boolean))]), dc: r.dc, trigger: r.trigger, success: r.success, failure: r.failure, ...(r.fixedAbility ? { fixedAbility: true } : {}) });
}
// The DC of a row at encounter level L: its own number, or the campaign scale's easy, medium or hard (as the room checks).
function dcOf(row, L) {
  const l = Math.max(1, Math.min(20, Number(L) || 1));
  return Number.isInteger(row.dc) ? row.dc : { easy: 10 + Math.floor(l / 4), medium: 12 + Math.floor(l / 3), hard: 14 + Math.floor(l / 2) }[row.dc];
}
// An event that happens once: its frequency says "Once" and nothing more ("Once per hero" and "Once, later meetings
// repeatable" can come up again, so they are not).
const isOnce = frequency => typeof frequency === "string" && /^once$/i.test(frequency.trim());
// a list of the file: each entry through one(entry), which answers the entry to keep or null; say(n) is told what was left out
function listOf(v, max, one, say) {
  if (v === undefined) return null;
  if (!Array.isArray(v)) { say("is not a list"); return null; }
  const out = []; let bad = 0;
  for (const x of v.slice(0, max)) { const kept = one(x); if (kept === null) bad++; else out.push(kept); }
  if (v.length > max) say(`has more than ${max} entries; the rest were left out`);
  if (bad) say(`had ${bad} ${bad === 1 ? "entry" : "entries"} that could not be used`);
  return out.length ? Object.freeze(out) : null;
}
const cell = c => typeof c === "number" && Number.isFinite(c) ? String(c) : text(c, 600) ? c : null;
function tableOf(t) {
  if (!record(t) || !Array.isArray(t.columns) || !t.columns.length || t.columns.length > MAX_COLUMNS || !Array.isArray(t.rows) || t.rows.length > MAX_ROWS) return null;
  const columns = t.columns.map(cell), rows = t.rows.map(r => Array.isArray(r) && r.length <= MAX_COLUMNS ? r.map(cell) : [null]);
  if (columns.includes(null) || rows.some(r => r.includes(null))) return null;
  return Object.freeze({ ...(label(t.with, 200) && t.with !== "play" ? { title: t.with.trim() } : {}), columns: Object.freeze(columns), rows: Object.freeze(rows.map(r => Object.freeze(r))) });
}
// an encounter of an event: its name, the room it is met in, and who is met by party size, as one line for each size
function encounterOf(e) {
  if (!record(e) || !label(e.name, 120) || !record(e.groups)) return null;
  const sizes = [];
  for (const [size, list] of Object.entries(e.groups).slice(0, 12)) {
    if (!label(size, 60) || !Array.isArray(list) || list.length > 20 || !list.every(g => record(g) && label(g.creature, 120) && Number.isInteger(g.count) && g.count >= 1 && g.count <= 99)) return null;
    sizes.push(Object.freeze({ size: size.trim(), creatures: list.map(g => g.count + " " + g.creature.trim()).join(", ") }));
  }
  return Object.freeze({ name: e.name.trim(), ...(label(e.room, 120) ? { room: e.room.trim() } : {}), sizes: Object.freeze(sizes) });
}
function eventOf(e, say) {
  const out = { id: e.id, title: e.title.trim() };
  for (const [k, max] of Object.entries(TEXTS)) {
    if (e[k] === undefined) continue;
    if (!text(e[k], max)) { say(`its ${k} is not a text of at most ${max} characters and was left out`); continue; }
    if (e[k].trim()) out[k] = e[k].trim();
  }
  if (e.required !== undefined) { if (typeof e.required === "boolean") out.required = e.required; else say("its required is neither true nor false and was left out"); }
  if (isOnce(out.frequency)) out.once = true;
  const lists = { more: [MAX_LIST, m => record(m) && label(m.label, 200) && text(m.text, 6000) ? Object.freeze({ label: m.label.trim(), text: m.text }) : null], tables: [MAX_TABLES, tableOf],
    checks: [MAX_CHECKS, checkRow], encounters: [MAX_LIST, encounterOf], byHand: [MAX_LIST, s => text(s, 600) && s.trim() ? s.trim() : null],
    notes: [MAX_LIST, s => label(s, 300) ? s.trim() : null], creatures: [MAX_LIST, c => record(c) && label(c.name, 120) ? Object.freeze({ name: c.name.trim(), ...(label(c.note, 300) ? { note: c.note.trim() } : {}) }) : null] };
  for (const [k, [max, one]] of Object.entries(lists)) { const list = listOf(e[k], max, one, why => say(`its ${k} ${why}`)); if (list) out[k] = list; }
  // a goal's conditions for opening and resolving by itself (engine/goal-rules.js); a list that cannot be used is left out whole
  // counts: the things that show how far a quest has come ("2 of 5")
  if (Array.isArray(e.counts)) out.counts = e.counts.filter(n => typeof n === "string" && n).slice(0, 20);
  for (const k of ["opensWhen", "doneWhen"]) { const list = GoalRules.conditionsOf(e[k], why => say(`its ${k} ${why} and was left out`)); if (list) out[k] = list; }
  return Object.freeze(out);
}
// The file's content, checked: { areas: [{ id, title, summary?, events: [...] }], count }, or null when it is not a version 1
// list of areas. warn(message) is told of everything left out, one line for each area, event or field.
function normalize(raw, warn = () => {}) {
  if (!record(raw) || raw.version !== 1 || !Array.isArray(raw.areas)) { warn("it is not a version 1 list of areas; no events were used."); return null; }
  const areas = [], areaIds = new Set(), eventIds = new Set(); let count = 0;
  raw.areas.forEach((a, i) => {
    const named = `area ${i + 1}${record(a) && typeof a.title === "string" ? ` ("${a.title.slice(0, 80)}")` : ""}`, out = why => warn(`${named} was left out: ${why}.`);
    if (i >= MAX_AREAS) return out(`at most ${MAX_AREAS} areas`);
    if (!record(a) || typeof a.id !== "string" || !KEY.test(a.id)) return out("its id is not a key of lower-case letters, digits and hyphens");
    if (!label(a.title, 120)) return out("its title is not a short plain label");
    if (areaIds.has(a.id)) return out("another area has the same id");
    if (!Array.isArray(a.events)) return out("it has no list of events");
    areaIds.add(a.id);
    const area = { id: a.id, title: a.title.trim(), events: [] };
    if (a.summary !== undefined) { if (text(a.summary, 6000)) { if (a.summary.trim()) area.summary = a.summary.trim(); } else warn(`${named}: its summary is not a text of at most 6000 characters and was left out.`); }
    a.events.forEach((e, k) => {
      const which = `${named}, event ${k + 1}${record(e) && typeof e.title === "string" ? ` ("${e.title.slice(0, 80)}")` : ""}`, drop = why => warn(`${which} was left out: ${why}.`);
      if (k >= MAX_AREA_EVENTS) return drop(`at most ${MAX_AREA_EVENTS} events in an area`);
      if (count >= MAX_EVENTS) return drop(`at most ${MAX_EVENTS} events in a campaign`);
      if (!record(e) || typeof e.id !== "string" || !KEY.test(e.id)) return drop("its id is not a key of lower-case letters, digits and hyphens");
      if (!label(e.title, 90)) return drop("its title is not a plain label of at most 90 characters");
      if (eventIds.has(e.id)) return drop("another event has the same id");
      eventIds.add(e.id); count++;
      area.events.push(eventOf(e, why => warn(`${which}: ${why}.`)));
    });
    Object.freeze(area.events); areas.push(Object.freeze(area));
  });
  return Object.freeze({ areas: Object.freeze(areas), count });
}
// A campaign folder's events, or null: without the file (nothing is said), or when it is too large, is not JSON or is not a
// version 1 list (one warning). Never an error.
function load(root, warn = () => {}) {
  let raw;
  try { raw = fs.readFileSync(path.join(root, ...FILE.split("/"))); } catch (e) { if (e.code !== "ENOENT") warn("it could not be read (" + e.code + "); no events were used."); return null; }
  if (raw.length > MAX_BYTES) { warn(`it is larger than ${MAX_BYTES} bytes; no events were used.`); return null; }
  let parsed;
  try { parsed = JSON.parse(raw.toString("utf8")); } catch { warn("it is not JSON; no events were used."); return null; }
  try { return normalize(parsed, warn); } catch (e) { warn("it could not be checked (" + e.message + "); no events were used."); return null; }
}
// { area, event } for an event's key, or null
function find(pack, id) {
  if (!pack || typeof id !== "string") return null;
  for (const area of pack.areas) { const event = area.events.find(e => e.id === id); if (event) return { area, event }; }
  return null;
}
// ----- what a game keeps of the events: { status: { <event id>: "resolved" | "deferred" } }; an event without an entry is available -----
// The saved table as the pack knows it: only events the pack has, only the two statuses that are kept.
function statusOf(stored, pack) {
  const out = {}, from = record(stored) && record(stored.status) ? stored.status : {};
  if (!pack) return out;
  for (const area of pack.areas) for (const e of area.events) if (Object.hasOwn(from, e.id) && (from[e.id] === "resolved" || from[e.id] === "deferred")) out[e.id] = from[e.id];
  return out;
}
// The table after the DM sets one event's status: { event, changed, status } (status: the new table), or null when the pack
// has no such event or the status is not one of STATUSES.
function setStatus(stored, pack, id, status) {
  const hit = find(pack, id);
  if (!hit || !STATUSES.includes(status)) return null;
  const table = statusOf(stored, pack), before = table[id] || "available";
  if (status === "available") delete table[id]; else table[id] = status;
  return { event: hit.event, changed: before !== status, status: table };
}
// ----- asking a hero for one of an event's checks -----
// The roll request for row number `check` of an event, for the server's own check request (the encounterRequest action):
// { label, kind, ability, dc, bonus, adv }. label is the event's title and nothing else: the player who rolls reads it, and a
// row's own label, trigger and outcomes can give the answer away. skill: one of the row's skills (its first when not given);
// the ability is the skill's own unless the row fixes it. bonus: the hero's modifier as the DM's roll request works it out,
// ability modifier plus proficiency (a save: when proficient in it; a check: by the sheet's skill level). L: the encounter
// level, for a row whose DC is easy, medium or hard. Throws an Error that says what is wrong.
function checkRequest(pack, ask, sheet, L) {
  const hit = find(pack, ask && ask.event);
  if (!hit) throw Error("That event is not in the campaign's events.");
  const row = Number.isInteger(ask.check) && hit.event.checks ? hit.event.checks[ask.check] : null;
  if (!row) throw Error("That event has no such check.");
  if (!record(sheet)) throw Error("Choose a hero for this check.");
  let skill = "";
  if (row.kind === "check" && row.skills.length) {
    skill = ask.skill === undefined || ask.skill === null || ask.skill === "" ? row.skills[0] : ask.skill;
    if (!row.skills.includes(skill)) throw Error("That skill is not one this check allows.");
  }
  const ability = row.fixedAbility || !skill ? row.ability : SKILLS[skill];
  return { label: hit.event.title, kind: row.kind, ability, dc: dcOf(row, L), bonus: Math.max(-99, Math.min(99, HeroCues.checkBonus(sheet, row.kind, ability, skill))), adv: ask.adv === "adv" || ask.adv === "dis" ? ask.adv : "" };
}
module.exports = { FILE, MAX_BYTES, STATUSES, SKILLS, checkRow, dcOf, isOnce, normalize, load, find, statusOf, setStatus, checkRequest };
