"use strict";
// Diabolic VTT - goals that open or resolve by themselves (docs/campaign-creator.md, Goals). A goal is an area event of the type
// "Goal" (engine/campaign-creator.js). It may carry two lists of conditions, each a list that must all hold:
//   opensWhen  the goal is told to the players (as the DM's Show does), once
//   doneWhen   the goal is marked resolved, once, and only after it has been told to the players
// A condition is one of:
//   { "kind": "map", "map": "<map name>" }                          the party has been on that map
//   { "kind": "goal", "goal": "<goal id>" }                         another goal is resolved
//   { "kind": "event", "event": "<event id>" }                      an area event is resolved
//   { "kind": "defeated", "creature": "<name>", "map"?: "<map>" }   a token of the creature fell (0 hit points) and none of it is
//                                                                    left standing (on that map); a token removed or hidden is no defeat
//   { "kind": "item", "item": "<name>" }                            the party's list (a thing the DM showed) or a hero holds the item
// Goals and events are named by their ids, maps by their name (the map picture's file name without " map"), creatures and items
// by their names, without case. A goal without lists, or with an empty one, is never touched. Each automatic step is done once
// in a game and remembered (state.goalAuto), so a DM who undoes it by hand is never overridden. Pure: no files, no server.
const KEY = /^[a-z0-9][a-z0-9-]{0,79}$/;
const KINDS = Object.freeze(["map", "goal", "event", "defeated", "item"]);
const MAX_CONDITIONS = 10, GOAL = "Goal";
const record = v => v !== null && typeof v === "object" && !Array.isArray(v);
const label = (v, max) => typeof v === "string" && !!v.trim() && v.length <= max && !/[\u0000-\u001f\u007f<>]/.test(v);
// a name as it is compared: lower case, single spaces; a token's number ("Goblin 2", "Goblin #2", "Goblin (2)") is not part of it
const nameKey = v => String(v == null ? "" : v).toLowerCase().replace(/\s+/g, " ").trim();
const creatureKey = v => nameKey(v).replace(/\s*(#\s*\d+|\(\d+\)|\d+)$/, "").trim();
// "/content/Lairs/images/01%20Cottage%20map.png" -> "01 cottage"; an uploaded map's file name the same way
function mapKey(url) {
  let s = String(url == null ? "" : url).split(/[?#]/)[0]; s = s.slice(s.lastIndexOf("/") + 1);
  try { s = decodeURIComponent(s); } catch {}
  return nameKey(s.replace(/\.[a-z0-9]+$/i, "").replace(/ map$/i, ""));
}
// One condition as the file may give it, or null.
function conditionOf(c) {
  if (!record(c) || !KINDS.includes(c.kind)) return null;
  if (c.kind === "map") return label(c.map, 120) ? Object.freeze({ kind: "map", map: c.map.trim() }) : null;
  if (c.kind === "goal") return typeof c.goal === "string" && KEY.test(c.goal) ? Object.freeze({ kind: "goal", goal: c.goal }) : null;
  if (c.kind === "event") return typeof c.event === "string" && KEY.test(c.event) ? Object.freeze({ kind: "event", event: c.event }) : null;
  if (c.kind === "item") return label(c.item, 80) ? Object.freeze({ kind: "item", item: c.item.trim() }) : null;
  if (!label(c.creature, 120) || (c.map !== undefined && !label(c.map, 120))) return null;
  return Object.freeze({ kind: "defeated", creature: c.creature.trim(), ...(c.map !== undefined ? { map: c.map.trim() } : {}) });
}
// A list of conditions, or null (absent). say(why) is told when the list or an entry cannot be used; such a list is left out
// whole, so a goal never opens on half of what its author wrote.
function conditionsOf(v, say = () => {}) {
  if (v === undefined) return null;
  if (!Array.isArray(v)) { say("is not a list"); return null; }
  if (v.length > MAX_CONDITIONS) { say(`has more than ${MAX_CONDITIONS} conditions`); return null; }
  const out = v.map(conditionOf);
  if (out.includes(null)) { say("has a condition that could not be used"); return null; }
  return out.length ? Object.freeze(out) : null;
}
const goalsOf = pack => (pack && Array.isArray(pack.areas) ? pack.areas.flatMap(a => (a.events || []).filter(e => e.type === GOAL)) : []);
const eventIds = pack => new Set((pack && Array.isArray(pack.areas) ? pack.areas : []).flatMap(a => (a.events || []).map(e => e.id)));
// The goals that wait on each other in a ring (a goal's conditions name a goal whose conditions name the first, and so on): the
// ids in the first ring found, or [] when there is none. Such a goal could never open or resolve by itself.
function cycle(pack) {
  const goals = goalsOf(pack), next = new Map(goals.map(g => [g.id, [...(g.opensWhen || []), ...(g.doneWhen || [])].filter(c => c.kind === "goal").map(c => c.goal)]));
  const state = new Map(), path = [];
  const visit = id => {
    if (state.get(id) === 1) return path.slice(path.indexOf(id));
    if (state.get(id) === 2 || !next.has(id)) return null;
    state.set(id, 1); path.push(id);
    for (const n of next.get(id)) { const ring = visit(n); if (ring) return ring; }
    path.pop(); state.set(id, 2); return null;
  };
  for (const g of goals) { const ring = visit(g.id); if (ring) return ring; }
  return [];
}
// What an author should hear about the conditions of a pack: [message], for the Creator's check.
function problems(pack) {
  const out = [], ids = eventIds(pack), goalIds = new Set(goalsOf(pack).map(g => g.id));
  for (const g of goalsOf(pack)) for (const [list, words] of [["opensWhen", "opens"], ["doneWhen", "is done"]]) for (const c of g[list] || []) {
    if (c.kind === "goal" && !goalIds.has(c.goal)) out.push(`The goal "${g.title}" ${words} after a goal the campaign does not have (${c.goal}).`);
    if (c.kind === "goal" && c.goal === g.id) out.push(`The goal "${g.title}" ${words} after itself.`);
    if (c.kind === "event" && !ids.has(c.event)) out.push(`The goal "${g.title}" ${words} after an event the campaign does not have (${c.event}).`);
  }
  const ring = cycle(pack);
  if (ring.length > 1) out.push("These goals wait on each other, so none of them can open or resolve by itself: " + ring.join(", ") + ".");
  return out;
}
// facts: { maps: Set(mapKey), status: { id: "resolved" | "deferred" }, told: Set(goal id), fallen: Set("creature|map" and
// "creature|*"), standing: the same for creatures with a token on its feet, items: Set(nameKey) }
function holds(c, f) {
  if (c.kind === "map") return f.maps.has(nameKey(c.map));
  if (c.kind === "goal") return f.status[c.goal] === "resolved";
  if (c.kind === "event") return f.status[c.event] === "resolved";
  if (c.kind === "item") return f.items.has(nameKey(c.item));
  const k = creatureKey(c.creature) + "|" + (c.map ? nameKey(c.map) : "*");
  return f.fallen.has(k) && !f.standing.has(k);
}
const allHold = (list, f) => !!(list && list.length) && list.every(c => holds(c, f));
// The record a game keeps: { opened: [goal id], resolved: [goal id], fallen: ["creature|map"] }, read as it is stored.
function cleanAuto(raw) {
  const ids = v => (Array.isArray(v) ? [...new Set(v.filter(x => typeof x === "string" && KEY.test(x)))] : []).slice(0, 1000);
  const keys = v => (Array.isArray(v) ? [...new Set(v.filter(x => typeof x === "string" && x.length <= 260 && x.includes("|")))] : []).slice(-1000);
  const r = record(raw) ? raw : {};
  return { opened: ids(r.opened), resolved: ids(r.resolved), fallen: keys(r.fallen) };
}
// One pass: what to do now. { open: [goal], resolve: [goal], auto } (auto: the record to keep). A goal the DM already told or
// resolved by hand is only written into the record, so nothing is done for it later. Opening comes first, so a goal whose two
// lists hold at once is told and then resolved, in that order.
function step(pack, facts, stored) {
  const auto = cleanAuto(stored), opened = new Set(auto.opened), resolved = new Set(auto.resolved), told = new Set(facts.told), status = { ...facts.status };
  const open = [], resolve = [];
  for (const g of goalsOf(pack)) {
    if (g.opensWhen && !opened.has(g.id) && allHold(g.opensWhen, facts)) { opened.add(g.id); if (!told.has(g.id)) { told.add(g.id); open.push(g); } }
  }
  // a resolved goal can be what another goal waits on: go round until nothing more changes (at most once a goal)
  for (let changed = true, rounds = 0; changed && rounds <= goalsOf(pack).length; rounds++) {
    changed = false;
    const f = { ...facts, status };
    for (const g of goalsOf(pack)) {
      if (!g.doneWhen || resolved.has(g.id) || !told.has(g.id)) continue;
      if (status[g.id] === "resolved") { resolved.add(g.id); continue; }
      if (!allHold(g.doneWhen, f)) continue;
      resolved.add(g.id); status[g.id] = "resolved"; resolve.push(g); changed = true;
      for (const h of goalsOf(pack)) if (h.opensWhen && !opened.has(h.id) && allHold(h.opensWhen, { ...facts, status })) { opened.add(h.id); if (!told.has(h.id)) { told.add(h.id); open.push(h); } }
    }
  }
  return { open, resolve, auto: { opened: [...opened], resolved: [...resolved], fallen: auto.fallen } };
}

// ---------- the Creator's words for conditions ----------
// One line each, as the Goals tab shows and takes them:
//   map: <map name>   goal: <goal title or id>   event: <event title or id>   defeated: <creature> [on <map name>]   item: <name>
// lookup: { goal(textOrId) -> id | null, event(textOrId) -> id | null }. Throws an Error with words for a person.
function parseLines(text, lookup) {
  const lines = String(text == null ? "" : text).replace(/\r\n?/g, "\n").split("\n").map(x => x.trim()).filter(Boolean);
  if (lines.length > MAX_CONDITIONS) throw new Error(`at most ${MAX_CONDITIONS} conditions`);
  return lines.map(line => {
    const m = line.match(/^(map|goal|event|defeated|item)\s*:\s*(.+)$/i);
    if (!m) throw new Error(`"${line.slice(0, 60)}" is not a condition: begin it with map:, goal:, event:, defeated: or item:`);
    const kind = m[1].toLowerCase(), v = m[2].trim();
    let c;
    if (kind === "goal" || kind === "event") { const id = lookup[kind](v); if (!id) throw new Error(`the campaign has no ${kind} "${v.slice(0, 60)}"`); c = { kind, [kind]: id }; }
    else if (kind === "defeated") { const on = v.match(/^(.+?)\s+on\s+(.+)$/i); c = on ? { kind, creature: on[1], map: on[2] } : { kind, creature: v }; }
    else c = { kind, [kind]: v };
    const ok = conditionOf(c); if (!ok) throw new Error(`"${line.slice(0, 60)}" could not be used`);
    return ok;
  });
}
// The lines for a list, goal and event ids shown by their titles.
function toLines(list, titleOf = id => id) {
  return (list || []).map(c => c.kind === "goal" || c.kind === "event" ? `${c.kind}: ${titleOf(c[c.kind]) || c[c.kind]}` : c.kind === "defeated" ? `defeated: ${c.creature}${c.map ? " on " + c.map : ""}` : `${c.kind}: ${c[c.kind]}`).join("\n");
}

module.exports = { KINDS, MAX_CONDITIONS, nameKey, creatureKey, mapKey, conditionOf, conditionsOf, cycle, problems, holds, cleanAuto, step, parseLines, toLines };
