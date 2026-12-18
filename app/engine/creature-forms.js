"use strict";
// Creatures with forms (campaign.json "creatureForms") and the region trigger that changes them (engine/map-regions.js).
// A creature such as the Corrupted Elf is one creature in several forms. Each form has a tag (the region tag that calls it),
// a name ("Fire Form"), a token picture and, optionally, the note or note section holding that form's powers and a die the
// server rolls when the form is taken (the Convergence form's first influence).
//
// On the board the form lives on the token: t.form = { creature, tag, auto }. A change of form swaps the token's picture, the
// form name at the end of its name and t.form.tag, and nothing else: its id, hit points, conditions, effects (kept by token
// id), initiative place and position stay as they were. The server sends t.form to the DM alone.
//
// A defeated creature (0 hit points) keeps the form it fell in: a move across a boundary changes nothing. A form's entry roll
// is rolled when the form is taken and again at the start of each of the creature's turns in initiative while it wears the
// form (turnRoll; "eachTurn": false keeps it to the entry alone). The last result is kept on the token, t.form.rolled, for the
// DM; players who can see the creature are told the result's name (never the die), without anything written in brackets.
const fs = require("node:fs");
const path = require("node:path");
const MapRegions = require("./map-regions.js");
const MAX_CREATURES = 20, MAX_FORMS = 12, MAX_DIE = 20;
const PICTURE = /\.(png|jpe?g|webp|gif)$/i;
const record = v => v !== null && typeof v === "object" && !Array.isArray(v);
const plain = (s, max) => typeof s === "string" && s.trim().length > 0 && s.trim().length <= max && !/[\u0000-\u001f\u007f<>[\]|#]/.test(s);
// A path inside the campaign folder, as campaign.json gives it (the shape only; the server checks the disk as well): written
// with "/", no "..", "." or empty part, no hidden folder, not absolute, no drive letter or backslash, nothing in the private
// content/map-configs folder. Answers the reason it is refused, or "".
function pathProblem(p, ext, what) {
  if (typeof p !== "string" || !p.length) return "it has no " + what;
  if (p.length > 300) return "the " + what + " path is too long";
  if (p !== p.trim() || /[\u0000-\u001f\\:*?"<>|#]/.test(p)) return "the " + what + " path has characters a path cannot have";
  if (p.startsWith("/")) return "the " + what + " path is absolute";
  const parts = p.split("/");
  if (parts.some(s => s === "" || s === "." || s === ".." || s.startsWith("."))) return "the " + what + " path climbs out of the campaign folder or names a hidden folder";
  if (!ext.test(p)) return "the " + what + " is not a " + (ext === PICTURE ? "picture" : ".md note");
  if (parts.length > 2 && parts[0].toLowerCase() === "content" && parts[1].toLowerCase() === "map-configs") return "the " + what + " is in a private folder";
  return "";
}
// One form, or the reason it is left out.
function form(f) {
  if (!record(f)) return "it is not an object";
  for (const k of Object.keys(f)) if (!["tag", "name", "token", "powers", "entryRoll"].includes(k)) return "it has an unknown field " + k;
  if (typeof f.tag !== "string" || !MapRegions.TAG.test(f.tag)) return "its tag is not a short lower-case word";
  if (!plain(f.name, 40)) return "its name is not a short plain label";
  const bad = pathProblem(f.token, PICTURE, "token picture"); if (bad) return bad;
  const out = { tag: f.tag, name: f.name.trim(), token: f.token };
  if (f.powers !== undefined) {
    if (typeof f.powers !== "string") return "its powers are not a note path";
    const at = f.powers.indexOf("#"), note = at < 0 ? f.powers : f.powers.slice(0, at), heading = at < 0 ? "" : f.powers.slice(at + 1).trim();
    const problem = pathProblem(note, /\.md$/, "powers note"); if (problem) return problem;
    if (at >= 0 && (!heading || heading.length > 120 || /[\u0000-\u001f\u007f<>]/.test(heading))) return "its powers heading is not a plain heading";
    out.powers = { note, ...(heading ? { heading } : {}) };
  }
  if (f.entryRoll !== undefined) {
    const r = f.entryRoll;
    if (!record(r) || Object.keys(r).some(k => !["die", "label", "results", "eachTurn"].includes(k))) return "its entryRoll is not { die, label, results }";
    if (r.eachTurn !== undefined && typeof r.eachTurn !== "boolean") return "its entryRoll eachTurn is not true or false";
    if (!Number.isInteger(r.die) || r.die < 2 || r.die > MAX_DIE) return "its entryRoll die is not 2 to 20";
    if (!plain(r.label, 60)) return "its entryRoll label is not a short plain label";
    if (r.results !== undefined && (!Array.isArray(r.results) || r.results.length !== r.die || !r.results.every(x => plain(x, 80)))) return "its entryRoll results are not one short label per face";
    out.entryRoll = { die: r.die, label: r.label.trim(), ...(r.results ? { results: r.results.map(x => x.trim()) } : {}), ...(r.eachTurn === false ? { eachTurn: false } : {}) };
  }
  return out;
}
// campaign.json "creatureForms": [{ creature, forms: [{ tag, name, token, powers?, entryRoll? }] }]. A bad creature or form is
// left out with one warning, never an error; a creature needs two forms or more.
function normalize(list, warn = () => {}) {
  if (list === undefined) return [];
  if (!Array.isArray(list)) { warn("creatureForms is not a list; no creature has forms."); return []; }
  const out = [], names = new Set();
  list.forEach((c, i) => {
    const label = `creatureForms entry ${i + 1}${record(c) && typeof c.creature === "string" ? ` ("${c.creature.slice(0, 60)}")` : ""}`;
    const say = why => warn(`${label} was left out: ${why}.`);
    if (i >= MAX_CREATURES) return say(`at most ${MAX_CREATURES} creatures`);
    if (!record(c) || Object.keys(c).some(k => !["creature", "forms"].includes(k))) return say("it is not { creature, forms }");
    if (!plain(c.creature, 60)) return say("its creature is not a short plain name");
    const key = c.creature.trim().toLowerCase(); if (names.has(key)) return say("it is listed twice");
    if (!Array.isArray(c.forms)) return say("its forms are not a list");
    const forms = [], tags = new Set(), formNames = new Set();
    c.forms.forEach((f, j) => {
      const tell = why => warn(`${label}, form ${j + 1}${record(f) && typeof f.name === "string" ? ` ("${f.name.slice(0, 40)}")` : ""} was left out: ${why}.`);
      if (j >= MAX_FORMS) return tell(`at most ${MAX_FORMS} forms`);
      const r = form(f); if (typeof r === "string") return tell(r);
      if (tags.has(r.tag)) return tell("its tag is used by another form");
      if (formNames.has(r.name.toLowerCase())) return tell("its name is used by another form");
      tags.add(r.tag); formNames.add(r.name.toLowerCase()); forms.push(Object.freeze(r));
    });
    if (forms.length < 2) return say("a creature with forms needs at least two good forms");
    names.add(key); out.push(Object.freeze({ creature: c.creature.trim(), forms: Object.freeze(forms) }));
  });
  return out;
}
// The disk check the server makes when a game is bound: each token picture and powers note must be a file inside the campaign
// folder (its real path, so a link cannot lead out). A form that fails is left out with one line; a creature left with fewer
// than two forms is left out too.
function checked(list, root, warn = () => {}) {
  let real; try { real = fs.realpathSync(root); } catch { real = root; }
  const fold = s => process.platform === "win32" ? s.toLowerCase() : s;
  const inside = rel => {
    const full = path.resolve(root, "." + path.sep + rel);
    if (!fold(full).startsWith(fold(path.resolve(root) + path.sep))) return "it is outside the campaign folder";
    let r; try { r = fs.realpathSync(full); } catch { return "there is no such file"; }
    if (!fold(r).startsWith(fold(real + path.sep))) return "it leads outside the campaign folder";
    try { if (!fs.statSync(r).isFile()) return "it is not a file"; } catch { return "there is no such file"; }
    return "";
  };
  const out = [];
  for (const c of list || []) {
    const forms = c.forms.filter(f => {
      const bad = inside(f.token) || (f.powers ? inside(f.powers.note) : "");
      if (bad) warn(`creatureForms: the ${f.name} of ${c.creature} was left out: ${bad} (${(inside(f.token) ? f.token : f.powers.note).slice(0, 120)}).`);
      return !bad;
    });
    if (forms.length >= 2) out.push(Object.freeze({ creature: c.creature, forms: Object.freeze(forms) }));
    else warn(`creatureForms: ${c.creature} was left out: fewer than two of its forms are in the campaign folder.`);
  }
  return out;
}
const urlOf = rel => "/content/" + encodeURI(rel);
// A picture address compared as the file it names (decoded, lower case).
function same(a, b) {
  const d = u => { try { return decodeURIComponent(String(u || "")).toLowerCase(); } catch { return String(u || "").toLowerCase(); } };
  return d(a) === d(b);
}
// The DM's catalog entry: the forms with their picture and powers addresses. Never sent to a player.
function catalogEntries(list) {
  return (list || []).map(c => ({ creature: c.creature, forms: c.forms.map(f => ({ tag: f.tag, name: f.name, url: urlOf(f.token),
    ...(f.powers ? { powers: { url: urlOf(f.powers.note), ...(f.powers.heading ? { heading: f.powers.heading } : {}) } } : {}),
    ...(f.entryRoll ? { entryRoll: f.entryRoll } : {}) })) }));
}
// A token named as the creature itself: "Corrupted Elf", "Corrupted Elf 2", "Corrupted Elf #3", each with or without a form name after a
// dash or in brackets ("Corrupted Elf - Fire Form"); never a longer name ("Corrupted Elf Captain"). Not a hero's token.
function namedAs(t, c) {
  if (!t || t.kind === "player" || typeof t.name !== "string") return false;
  const n = t.name.trim().toLowerCase(), k = c.creature.toLowerCase();
  return n.startsWith(k) && /^(\s*#?\d{1,3})?(\s+[-\u2013\u2014(].*)?$/.test(n.slice(k.length));
}
// The creature a token is and the form it wears now: by its t.form, else by its picture (a form's token picture), else by
// its identity, the creature's name on it (a token put down with the creature's own picture, not a form's): form null, a
// creature in no form yet (unless its name ends in a form's name), which takes one by region or from the DM's choice. null
// for every other token.
function identify(t, list) {
  if (!t || !Array.isArray(list)) return null;
  if (record(t.form) && typeof t.form.creature === "string") {
    const c = list.find(x => x.creature === t.form.creature);
    if (c) return { creature: c, form: c.forms.find(f => f.tag === t.form.tag) || c.forms.find(f => same(urlOf(f.token), t.url)) || null };
  }
  for (const c of list) { const f = c.forms.find(f => same(urlOf(f.token), t.url)); if (f) return { creature: c, form: f }; }
  for (const c of list) if (namedAs(t, c)) {
    const n = t.name.trim().toLowerCase();
    return { creature: c, form: c.forms.find(f => n.endsWith(" - " + f.name.toLowerCase()) || n.endsWith(" (" + f.name.toLowerCase() + ")")) || null };
  }
  return null;
}
// The token's name with its form name changed: "Corrupted Elf - Spirit Form" -> "Corrupted Elf - Fire Form". A name without
// the old form's name at its end gets " - <new form>" after it. At most 60 characters.
function renamed(name, from, to) {
  const n = String(name || "").trim();
  for (const f of from ? [from] : []) {
    for (const [a, b] of [[" - " + f.name, " - " + to.name], [" (" + f.name + ")", " (" + to.name + ")"]])
      if (n.toLowerCase().endsWith(a.toLowerCase())) return (n.slice(0, n.length - a.length) + b).slice(0, 60);
  }
  return ((n || "Creature") + " - " + to.name).slice(0, 60);
}
// What a move does: the form the token takes when it ends a move at `to` coming from `from` (points in fractions of the
// picture), or null. It changes only when the region tag at `to` names one of its forms, differs from the tag at `from` (a
// crossing: moving inside one region changes nothing) and is not the form it already wears; never when automatic change is
// off for the token, and never for a defeated creature (it stays in the form it fell in). from null: the token was just placed
// (the destination decides).
const defeated = t => Number.isFinite(t.hp) && t.hp <= 0;
// What players are told of a roll: the result's name without anything in brackets ("Perfect Convergence (the DM chooses...)"
// -> "Perfect Convergence"), or "" when the roll has no named results. Never the number.
const shown = rolled => rolled && rolled.result ? rolled.result.replace(/\s*\([^)]*\)/g, "").trim() : "";
function rollOf(r, roll) {
  const n = roll(r.die);
  return { n, die: r.die, label: r.label, ...(r.results ? { result: r.results[n - 1] } : {}) };
}
function onMove(t, from, to, regions, list) {
  const who = identify(t, list); if (!who) return null;
  if (defeated(t)) return null;
  if (record(t.form) && t.form.auto === false) return null;
  const tag = MapRegions.tagAt(regions, to); if (!tag) return null;
  if (from && MapRegions.tagAt(regions, from) === tag) return null;
  const next = who.creature.forms.find(f => f.tag === tag);
  if (!next || (who.form && who.form.tag === next.tag)) return null;
  return { creature: who.creature, from: who.form, to: next, region: MapRegions.at(regions, to).find(r => r.tag === tag) || null };
}
// The change itself, on the same token: picture, name, form. roll(n): a number from 1 to n (the server's dice), for a form's
// entry roll. Answers what the log says of it: { dm, players, rolled? }.
function apply(t, change, roll) {
  const { creature, from, to } = change, before = t.name;
  t.url = urlOf(to.token);
  t.name = renamed(t.name, from, to);
  t.form = { creature: creature.creature, tag: to.tag, auto: !(record(t.form) && t.form.auto === false) };
  let rolled = null;
  if (to.entryRoll && typeof roll === "function") { rolled = rollOf(to.entryRoll, roll); t.form.rolled = { n: rolled.n, ...(rolled.result ? { result: rolled.result } : {}) }; }
  const where = change.region ? ` entering ${change.region.name}` : change.manual ? " (set by the DM)" : "";
  const hp = Number.isFinite(t.hpMax) ? ` HP ${t.hp}/${t.hpMax} kept.` : "";
  const dm = `${before} changes form${where}: ${from ? from.name : "no form"} to ${to.name}, now ${t.name}.${hp}` +
    (rolled ? ` ${rolled.label}: d${rolled.die} ${rolled.n}${rolled.result ? " (" + rolled.result + ")" : ""}.` : "");
  return { dm, players: `${creature.creature} changes into its ${to.name}${shown(rolled) ? " (" + shown(rolled) + ")" : ""}.`, ...(rolled ? { rolled } : {}) };
}
// The start of the creature's turn in initiative: a living creature whose form has an entry roll rolls it again (unless the
// form says "eachTurn": false). Answers what the log says of it, { dm, players, rolled }, or null when nothing is rolled.
function turnRoll(t, list, roll) {
  const who = identify(t, list); if (!who || !who.form || !who.form.entryRoll || who.form.entryRoll.eachTurn === false) return null;
  if (defeated(t) || typeof roll !== "function") return null;
  const rolled = rollOf(who.form.entryRoll, roll);
  t.form = { creature: who.creature.creature, tag: who.form.tag, auto: !(record(t.form) && t.form.auto === false), rolled: { n: rolled.n, ...(rolled.result ? { result: rolled.result } : {}) } };
  return { dm: `${t.name} starts its turn in its ${who.form.name}: d${rolled.die} ${rolled.n}${rolled.result ? " (" + rolled.result + ")" : ""}.`,
    players: shown(rolled) ? `${t.name} now shows ${shown(rolled)}.` : "", rolled };
}
module.exports = { MAX_CREATURES, MAX_FORMS, normalize, checked, catalogEntries, identify, namedAs, renamed, onMove, apply, turnRoll, defeated, pathProblem };
