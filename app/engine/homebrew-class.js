"use strict";
// A class made at home (docs/workshop.md, "Classes"). A hero carries its own copy in build.custom.classes, so it stays what it was
// chosen as, in any game. classes-2014.js answers for it as for the twelve, but only while that hero's build is worked on:
//   within(build, fn)   runs fn (never an async one) with the class of this build known, then forgets it
//   local(id)           the class of that id, or null
//   read(raw, say)      a class made safe, or null; say(path, words) hears what is wrong with it
//   fromEntry(option)   the copy a hero takes of an installed entry
// Pure: no I/O, and nothing is kept between two calls of within.
const CORE = Object.freeze(["barbarian", "bard", "cleric", "druid", "fighter", "monk", "paladin", "ranger", "rogue", "sorcerer", "warlock", "wizard"]);
const ABILITIES = ["str", "dex", "con", "int", "wis", "cha"], ARMOR = ["light", "medium", "heavy", "shields"], DICE = [6, 8, 10, 12];
const SKILLS = ["Acrobatics", "Animal Handling", "Arcana", "Athletics", "Deception", "History", "Insight", "Intimidation", "Investigation", "Medicine", "Nature", "Perception", "Performance", "Persuasion", "Religion", "Sleight of Hand", "Stealth", "Survival"];
const IMPROVEMENTS = [4, 8, 12, 16, 19], CASTING = ["full", "half", "pact"], MODES = ["known", "prepared"];
const LIMIT = 12000; // characters of JSON: a hero's whole build has room for 30,000
const ID = /^[a-z][a-z0-9-]{0,39}$/, THING = /^[a-z][a-z0-9-]{0,59}$/, GEAR = /^srd-5-1:(item|weapon|armor):[a-z0-9][a-z0-9-]{0,59}$/, SPELL = /^(srd-5-1|hb-[a-z0-9][a-z0-9-]{0,76}):spell:[a-z0-9][a-z0-9-]{0,59}$/;
const FIELDS = Object.freeze(["hitDie", "saves", "armor", "weapons", "tools", "skillCount", "skills", "improvementLevels", "featuresByLevel", "attacksByLevel", "casting", "pathLevel", "paths", "gear"]);
const isObj = v => !!v && typeof v === "object" && !Array.isArray(v);
const whole = (v, lo, hi) => Number.isInteger(v) && v >= lo && v <= hi;

function read(raw, say = () => {}) {
  if (!isObj(raw)) { say("", "A class must be an object."); return null; }
  let sound = true;
  const no = (path, words) => { sound = false; say(path, words); }, out = {}, given = k => raw[k] !== undefined && raw[k] !== null;
  const words = (k, most, ok, what, need) => { // a list of different words
    if (!given(k)) { if (need) no("/" + k, `"${k}" is missing.`); return []; }
    if (!Array.isArray(raw[k]) || raw[k].length > most || new Set(raw[k]).size !== raw[k].length || !raw[k].every(x => typeof x === "string" && ok(x))) { no("/" + k, `"${k}" must be ${what}.`); return []; }
    return [...raw[k]];
  };
  const steps = (v, path, most) => { // [{ level, count }]: from that level on, that many
    if (v === undefined || v === null) return [];
    if (!Array.isArray(v) || !v.length || v.length > 20 || !v.every((s, i) => isObj(s) && whole(s.level, 1, 20) && whole(s.count, 0, most) && (!i || (s.level > v[i - 1].level && s.count >= v[i - 1].count)))) {
      no(path, `This must be a list such as [{"level":1,"count":2},{"level":4,"count":3}], with levels that rise, and counts up to ${most} that do not fall.`); return [];
    }
    return v.map(s => ({ level: s.level, count: s.count }));
  };
  const features = (v, path, from) => {
    if (!Array.isArray(v) || !v.length || v.length > 60) { no(path, 'This must be a list of 1 to 60 features, such as [{"level":1,"name":"Tide Step","text":"..."}].'); return []; }
    const seen = new Set();
    return v.map((f, i) => {
      const at = path + "/" + i, name = isObj(f) && typeof f.name === "string" ? f.name.trim() : "";
      if (!name || name.length > 120 || !whole(f.level, 1, 20)) { no(at, "A feature needs a level from 1 to 20 and a name of at most 120 characters."); return null; }
      if (f.text !== undefined && f.text !== null && (typeof f.text !== "string" || f.text.length > 4000)) no(at + "/text", "The text of a feature has at most 4000 characters.");
      if (f.level < from) no(at + "/level", `The paths begin at level ${from}, so nothing can come at level ${f.level}.`);
      const key = f.level + " " + name.toLowerCase(); if (seen.has(key)) no(at + "/name", `"${name}" is there twice at level ${f.level}.`); seen.add(key);
      return { level: f.level, name };
    }).filter(Boolean);
  };
  if (!DICE.includes(raw.hitDie)) no("/hitDie", '"hitDie" must be 6, 8, 10 or 12.'); else out.hitDie = raw.hitDie;
  out.saves = words("saves", 2, x => ABILITIES.includes(x), "two of str, dex, con, int, wis and cha", true);
  if (sound && out.saves.length !== 2) no("/saves", '"saves" must be two of str, dex, con, int, wis and cha.');
  out.armor = words("armor", 4, x => ARMOR.includes(x), "a list from light, medium, heavy and shields");
  out.weapons = words("weapons", 20, x => THING.test(x), 'a list such as ["simple","martial"] or ["dagger","longsword"]');
  out.tools = words("tools", 6, x => THING.test(x), 'a list of tools by their ids, such as ["thieves-tools"]');
  out.skills = words("skills", 18, x => SKILLS.includes(x), "a list of different skills, from: " + SKILLS.join(", "), true);
  if (!whole(raw.skillCount, 0, 6)) no("/skillCount", '"skillCount", how many of the skills are chosen, must be a whole number from 0 to 6.');
  else { out.skillCount = raw.skillCount; if (out.skills.length && raw.skillCount > out.skills.length) no("/skillCount", `There are only ${out.skills.length} skills to choose ${raw.skillCount} from.`); }
  if (!given("improvementLevels")) out.improvementLevels = [...IMPROVEMENTS];
  else if (!Array.isArray(raw.improvementLevels) || raw.improvementLevels.length > 7 || !raw.improvementLevels.every((n, i, l) => whole(n, 1, 20) && (!i || n > l[i - 1]))) no("/improvementLevels", '"improvementLevels" must be at most seven levels in order, such as [4,8,12,16,19].');
  else out.improvementLevels = [...raw.improvementLevels];
  if (!given("featuresByLevel")) no("/featuresByLevel", '"featuresByLevel" is missing.'); else out.featuresByLevel = features(raw.featuresByLevel, "/featuresByLevel", 1);
  const attacks = steps(raw.attacksByLevel, "/attacksByLevel", 4); if (attacks.length) out.attacksByLevel = attacks;
  if (given("casting")) {
    const c = raw.casting;
    if (!isObj(c)) no("/casting", '"casting" must be an object such as {"type":"full","ability":"wis","mode":"prepared","lists":["druid"]}.');
    else {
      for (const k of Object.keys(c)) if (!["type", "ability", "mode", "cantrips", "known", "lists", "spells"].includes(k)) no("/casting/" + k.slice(0, 40), `The game does not know "${k.slice(0, 40)}" here.`);
      if (!CASTING.includes(c.type)) no("/casting/type", "This must be full, half or pact: whose spell slots the class has (a wizard's, a paladin's or a warlock's).");
      if (!["int", "wis", "cha"].includes(c.ability)) no("/casting/ability", "This must be int, wis or cha.");
      if (!MODES.includes(c.mode)) no("/casting/mode", "This must be known (a fixed number of spells) or prepared (chosen anew each day).");
      const made = { type: c.type, ability: c.ability, mode: c.mode }, cantrips = steps(c.cantrips, "/casting/cantrips", 10), known = steps(c.known, "/casting/known", 40);
      if (cantrips.length) made.cantrips = cantrips;
      if (known.length) made.known = known;
      if (c.mode === "known" && !known.length) no("/casting/known", 'A class that knows its spells needs "known": how many at which level.');
      if (c.mode === "prepared" && known.length) no("/casting/known", "A class that prepares its spells has as many as its level and ability give, so it has no list of this kind.");
      if (c.lists !== undefined && (!Array.isArray(c.lists) || c.lists.length > 12 || !c.lists.every(x => CORE.includes(x)))) no("/casting/lists", "This must be a list of the game's own classes whose spells this class may take.");
      else if (c.lists && c.lists.length) made.lists = [...new Set(c.lists)];
      if (c.spells !== undefined && (!Array.isArray(c.spells) || c.spells.length > 200 || !c.spells.every(x => typeof x === "string" && SPELL.test(x)))) no("/casting/spells", 'This must be a list of at most 200 spells by their whole ids, such as ["srd-5-1:spell:light"].');
      else if (c.spells && c.spells.length) made.spells = [...new Set(c.spells)];
      out.casting = made;
    }
  }
  if (given("paths") || given("pathLevel")) {
    if (!whole(raw.pathLevel, 1, 20)) no("/pathLevel", '"pathLevel", the level at which a path is chosen, must be a whole number from 1 to 20.');
    if (!Array.isArray(raw.paths) || !raw.paths.length || raw.paths.length > 12) no("/paths", '"paths" must be a list of 1 to 12 paths, each with an id, a name and featuresByLevel.');
    else {
      const seen = new Set(); out.pathLevel = raw.pathLevel;
      out.paths = raw.paths.map((p, i) => {
        const at = "/paths/" + i;
        if (!isObj(p) || typeof p.id !== "string" || !THING.test(p.id) || typeof p.name !== "string" || !p.name.trim() || p.name.length > 80) { no(at, "A path needs an id (small letters, digits and hyphens) and a name of at most 80 characters."); return null; }
        if (seen.has(p.id)) no(at + "/id", `The path "${p.id}" is there twice.`); seen.add(p.id);
        const list = features(p.featuresByLevel, at + "/featuresByLevel", raw.pathLevel);
        if (list.length && whole(raw.pathLevel, 1, 20) && !list.some(f => f.level === raw.pathLevel)) no(at + "/featuresByLevel", `There is nothing at level ${raw.pathLevel}, when this path is chosen.`);
        return { id: p.id, name: p.name.trim(), featuresByLevel: list };
      }).filter(Boolean);
    }
  }
  if (given("gear")) {
    if (!Array.isArray(raw.gear) || raw.gear.length > 20 || !raw.gear.every(g => isObj(g) && typeof g.id === "string" && GEAR.test(g.id) && whole(g.quantity, 1, 99))) no("/gear", '"gear" must be a list of at most 20 things of the basic rules, such as [{"id":"srd-5-1:weapon:dagger","quantity":2}].');
    else out.gear = raw.gear.map(g => ({ id: g.id, quantity: g.quantity }));
  }
  if (sound && JSON.stringify(out).length > LIMIT) no("", `The class is too large for a hero to carry: ${LIMIT} characters is the most, without the texts.`);
  return sound ? out : null;
}

// The copy in a hero's build, checked: { id, name, ref, ...fields }, or null.
function clean(raw) {
  if (!isObj(raw) || typeof raw.id !== "string" || !ID.test(raw.id) || CORE.includes(raw.id) || typeof raw.name !== "string" || !raw.name.trim()) return null;
  const fields = read(raw); if (!fields) return null;
  return { id: raw.id, name: raw.name.replace(/[<>]/g, "").trim().slice(0, 80) || raw.id, ...(typeof raw.ref === "string" && /^[A-Za-z0-9][A-Za-z0-9:_-]{0,159}$/.test(raw.ref) ? { ref: raw.ref } : {}), ...fields };
}
// A short id of its own for the build, which is never one of the twelve. The whole one is kept in ref.
function fromEntry(option) {
  const own = String(option.id).split(":").pop().replace(/^[^a-z]+/, "").slice(0, 31).replace(/-+$/, "") || "class";
  return clean({ ...option, id: CORE.includes(own) ? own + "-homebrew" : own, ref: option.id });
}

// The rest speaks of a clean copy as classes-2014.js and its neighbours speak of a class.
const at = (steps, level, otherwise = 0) => (steps || []).reduce((n, s) => (level >= s.level ? s.count : n), otherwise);
const byLevel = list => { const out = {}; for (const f of list) (out[f.level] = out[f.level] || []).push(f.name); return out; };
function record(d) {
  const levels = d.paths ? [...new Set([d.pathLevel, ...d.paths.flatMap(p => p.featuresByLevel.map(f => f.level))])].sort((a, b) => a - b) : [];
  return { id: d.id, name: d.name, hitDie: d.hitDie, averageHp: d.hitDie / 2 + 1, saves: [...d.saves], armor: [...d.armor], weapons: [...d.weapons], skillCount: d.skillCount, skills: [...d.skills], subclassLevels: levels,
    casting: d.casting ? d.casting.type : "none", spellAbility: d.casting ? d.casting.ability : null, asiLevels: [...d.improvementLevels], tools: [...d.tools], toolChoice: null, restrictions: [] };
}
const paths = d => (d.paths || []).map(p => ({ id: p.id, classId: d.id, name: p.name, features: byLevel(p.featuresByLevel) }));
const spellId = key => (key.startsWith("srd-5-1:") ? key.split(":").pop() : key); // as a build and its catalogs name a spell
const onList = (d, spell) => { const of = Array.isArray(spell.classes) ? spell.classes : [], c = d.casting || {}; return of.includes(d.id) || (c.lists || []).some(x => of.includes(x)) || (c.spells || []).some(x => spellId(x) === spell.id); };

let known = [];
const own = build => (isObj(build) && isObj(build.custom) && Array.isArray(build.custom.classes) ? build.custom.classes.slice(0, 1).map(clean).filter(Boolean) : []);
function within(build, fn) {
  const before = known;
  known = own(build);
  try { return fn(); } finally { known = before; }
}
const allPaths = () => known.flatMap(paths);
const local = id => known.find(d => d.id === id) || null;

module.exports = { CORE, FIELDS, read, clean, fromEntry, record, allPaths, byLevel, at, onList, within, local };
