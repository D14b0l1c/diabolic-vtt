"use strict";
// Diabolic VTT - monster scaling (docs/monster-scaling.md): how the numbers of any monster may follow the party's level, how a group of them may
// share one budget, and how a difficulty changes them. A monster is a checked creature profile (engine/creature-profiles.js), whatever it came
// from. This module
//   validate(scaling, base)   reads a scaling profile (schemaVersion 1) and says what is wrong with it, by its path (a JSON Pointer)
//   resolve(base, options)    the monster at a level: a new creature profile with fixed numbers, and where each number came from
//   recommend(base, options)  a table a person may start from: numbers for levels 1 to 20, worked out from the free rules' monsters
//   settings(raw), merge(...) what a DM set for a campaign, a saved game and one map, read and put on top of each other
//   difficulty(raw)           Story, Standard, Hard or one's own numbers
// The monster given is never changed, nothing is made up for it (an attack or a power it does not have is refused), and a profile holds
// numbers alone: no formula is ever run. Pure: no file, no network, no dice.
(function (root, factory) {
  if (typeof module !== "undefined" && module.exports) module.exports = factory(() => require("./creature-profiles.js")); else root.MonsterScaling = factory(() => root.CreatureProfiles);
})(typeof globalThis !== "undefined" ? globalThis : this, function (profiles) {
  const SCHEMA = 1;
  // The fourteen things that can follow the level. The ids are in saved games and files: they never change, whatever the words on the screen are.
  const PROPERTIES = Object.freeze({ maxHp: "Maximum HP", armorClass: "Armor class", attackBonus: "Attack bonus", damageDice: "Damage dice", damageModifier: "Damage modifier", saveDc: "Saving throw DC", abilityScores: "Ability scores",
    multiattack: "Multiattack", specialAbilities: "Special abilities", spellcasting: "Spellcasting", movementSpeed: "Movement speed", legendaryActions: "Legendary actions", legendaryResistances: "Legendary resistances", regeneration: "Regeneration" });
  const IDS = Object.freeze(Object.keys(PROPERTIES)), METHODS = Object.freeze({ fixed: "Fixed stat block", level: "Level-based progression", budget: "Shared encounter budget" });
  const SIDES = [2, 3, 4, 6, 8, 10, 12, 20, 100], ABIL = ["str", "dex", "con", "int", "wis", "cha"], MOVES = ["walk", "burrow", "climb", "fly", "swim"];
  // the numbers a plain property may have
  const RANGE = Object.freeze({ maxHp: [1, 9999], armorClass: [0, 40], attackBonus: [-5, 30], damageModifier: [-20, 99], saveDc: [1, 40], multiattack: [1, 6], legendaryActions: [0, 10], legendaryResistances: [0, 10], regeneration: [0, 999] });
  const LIMIT = { rows: 20, actions: 60, monsters: 200, maps: 200, kinds: 12, chars: 200000 };
  const record = v => v !== null && typeof v === "object" && !Array.isArray(v), own = (o, k) => record(o) && Object.hasOwn(o, k);
  const whole = (v, lo, hi) => Number.isInteger(v) && v >= lo && v <= hi, sign = n => (n >= 0 ? "+" : "") + n, mod = score => Math.floor((score - 10) / 2);
  const say = v => JSON.stringify(v === undefined ? null : v).slice(0, 40), at = (...parts) => parts.map(p => "/" + String(p).replace(/~/g, "~0").replace(/\//g, "~1")).join("");
  const slug = name => String(name || "").normalize("NFD").replace(/[\u0300-\u036f'\u2019]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60).replace(/-+$/, "") || "action";

  // ---------- what a monster can do, by ids that stay when a name is changed ----------
  // The id written with an attack or a power, else one made of its name; two of the same get a number in the monster's own order.
  function named(list) {
    const used = new Set(list.map(x => x.id).filter(Boolean));
    return list.map(x => { if (x.id) return [x.id, x]; const base = slug(x.name); let id = base, n = 1; while (used.has(id)) id = base + "-" + ++n; used.add(id); return [id, x]; });
  }
  const powersOf = p => [...(p.powers || []), ...Object.values(p.forms || {}).flatMap(f => f.powers || [])];
  const actionIds = base => ({ attacks: named(base.attacks || []).map(([id, a]) => ({ id, name: a.name })), powers: named(powersOf(base)).map(([id, w]) => ({ id, name: w.name })) });

  // ---------- damage: "2d6+3+1d8" as { count, sides, rest, modifier } ----------
  function readDamage(expr) {
    const e = profiles().rollable(expr); if (!e) return null;
    const out = { count: 0, sides: 6, rest: [], modifier: 0 }; let first = true;
    for (const [, s, n, d] of e.matchAll(/([+-]?)(\d+)(?:d(\d+))?/g)) {
      if (!d) out.modifier += (s === "-" ? -1 : 1) * Number(n);
      else if (first && s !== "-") { out.count = Number(n); out.sides = Number(d); first = false; }
      else out.rest.push((s || "+") + n + "d" + d);
    }
    return out;
  }
  const writeDamage = d => { const text = (d.count ? d.count + "d" + d.sides : "") + d.rest.join("") + (d.modifier || !(d.count || d.rest.length) ? sign(d.modifier) : ""); return text.replace(/^\+/, ""); };
  function facts(expr) {
    const d = readDamage(expr); if (!d) return null;
    let min = d.modifier + d.count, max = d.modifier + d.count * d.sides;
    for (const r of d.rest) { const [, s, n, k] = /([+-])(\d+)d(\d+)/.exec(r), a = Number(n), b = a * Number(k); if (s === "-") { min -= b; max -= a; } else { min += a; max += b; } }
    return { min, max, average: (min + max) / 2 };
  }
  // The same damage times a number, as dice again: the flat part takes up what the dice do not give. It never falls under 1 unless it did before.
  function timesDamage(expr, times) {
    const d = readDamage(expr), was = facts(expr); if (!d || times === 1) return expr;
    const target = was.average * times, tries = [], floor = Math.min(1, was.min), rest = facts(writeDamage({ ...d, count: 0, modifier: 0 }));
    const counts = d.count >= 5 ? [Math.max(1, Math.round(d.count * times))] : [d.count];
    for (const count of counts) for (const sides of d.count && times < 1 ? SIDES.filter(s => s >= 4 && s <= d.sides || s === d.sides).reverse() : [d.sides]) {
      const dice = count * (sides + 1) / 2 + rest.average, modifier = Math.max(Math.round(target - dice), floor - count - rest.min);
      tries.push({ d: { ...d, count, sides, modifier }, off: Math.abs(dice + modifier - target) });
    }
    return writeDamage(tries.reduce((a, b) => (b.off < a.off - 0.25 ? b : a)).d); // the monster's own dice, unless smaller ones come clearly closer
  }

  // ---------- one level's values ----------
  // { maxHp: 24, attacks: { scimitar: { attackBonus, damageDice, damageModifier } }, specialAbilities: { "fire-breath": { ... } }, ... }. null, for any
  // of them, is "the original from here on". Answers the known values alone; err(path, message) is told of each that cannot be used.
  const DICE = (v, path, err) => { if (record(v) && whole(v.count, 0, 40) && SIDES.includes(v.sides)) return { count: v.count, sides: v.sides }; err(path, "Write damage dice like 2d6: 0 to 40 dice with " + SIDES.join(", ").replace(/, (\d+)$/, " or $1") + " sides."); };
  const number = (v, [lo, hi], path, err, what) => { if (whole(v, lo, hi)) return v; err(path, what + " is a whole number from " + lo + " to " + hi + ", not " + say(v) + "."); };
  const ACTION = { attackBonus: "Attack bonus", damageDice: "Damage dice", damageModifier: "Damage modifier" };
  const POWER = { saveDc: "Saving throw DC", damageDice: "Damage dice", damageModifier: "Damage modifier", uses: "Uses", recharge: "Recharge", unlocked: "Unlocked" };
  function part(v, known, path, err, read) {
    if (!record(v)) return void err(path, "This is not a list of values by name.");
    const out = {};
    for (const k of Object.keys(v)) {
      if (!Object.hasOwn(known, k)) { err(path + at(k), "There is no value called " + say(k) + " here."); continue; }
      const x = v[k] === null ? null : read(k, v[k], path + at(k)); if (x !== undefined) out[k] = x;
    }
    return out;
  }
  const actionPart = (v, known, path, err) => part(v, known, path, err, (k, x, p) => k === "damageDice" ? DICE(x, p, err) : k === "uses" ? number(x, [1, 20], p, err, "Uses") : k === "recharge" ? number(x, [2, 6], p, err, "Recharge")
    : k === "unlocked" ? (typeof x === "boolean" ? x : void err(p, "Unlocked is true or false.")) : number(x, RANGE[k], p, err, known[k]));
  function values(raw, path, err, ids) {
    if (!record(raw)) return void err(path, "The values of a level are not an object.");
    const out = {}, byId = (v, list, known, p, what) => {
      if (!record(v)) return void err(p, "These are not values by the id of " + what + ".");
      const o = {}; if (Object.keys(v).length > LIMIT.actions) return void err(p, "There are more than " + LIMIT.actions + " here.");
      for (const [id, x] of Object.entries(v)) {
        if (!/^[a-z0-9][a-z0-9-]{0,79}$/.test(id)) { err(p + at(id), say(id) + " is no id."); continue; }
        if (list && !list.some(a => a.id === id)) { err(p + at(id), "This monster has no " + what.replace(/^an? /, "") + " with the id " + say(id) + "." + (list.length ? " It has: " + list.map(a => a.id).slice(0, 20).join(", ") + "." : "") + " Scaling never adds one.", "UNKNOWN_ACTION"); continue; }
        const r = actionPart(x, known, p + at(id), err); if (r) o[id] = r;
      }
      return o;
    };
    for (const [k, v] of Object.entries(raw)) {
      const p = path + at(k); let x;
      if (k === "attacks") x = byId(v, ids && ids.attacks, ACTION, p, "an attack");
      else if (!IDS.includes(k)) { err(p, "There is no property called " + say(k) + ". The properties are " + IDS.join(", ") + ", and attacks.", "UNKNOWN_PROPERTY"); continue; }
      else if (v === null) x = null;
      else if (k === "damageDice") x = DICE(v, p, err);
      else if (k === "specialAbilities") x = byId(v, ids && ids.powers, POWER, p, "a power");
      else if (k === "abilityScores") x = part(v, Object.fromEntries(ABIL.map(a => [a, a])), p, err, (a, n, q) => number(n, [1, 30], q, err, a.toUpperCase()));
      else if (k === "movementSpeed") x = part(typeof v === "number" ? { walk: v } : v, Object.fromEntries([...MOVES, "hover"].map(a => [a, a])), p, err, (a, n, q) => a === "hover" ? (typeof n === "boolean" ? n : void err(q, "Hover is true or false.")) : number(n, [0, 1000], q, err, "The speed"));
      else if (k === "spellcasting") x = part(v, { saveDc: 1, attackBonus: 1, maxSpellLevel: 1, slots: 1, pools: 1 }, p, err, (a, n, q) => {
        if (a === "slots" || a === "pools") {
          if (!record(n) || Object.keys(n).length > 9) return void err(q, a === "slots" ? "Slots are { spell level: how many }." : "Pools are { name: how many }.");
          const o = {}; for (const [s, c] of Object.entries(n)) { if (a === "slots" && !/^[1-9]$/.test(s)) { err(q + at(s), "A spell level is 1 to 9."); continue; } const r = number(c, [0, 99], q + at(s), err, "This"); if (r !== undefined) o[s] = r; }
          return o;
        }
        return number(n, a === "maxSpellLevel" ? [0, 9] : RANGE[a], q, err, a === "saveDc" ? "The spell save DC" : a === "attackBonus" ? "The spell attack bonus" : "The highest spell level");
      });
      else x = number(v, RANGE[k], p, err, PROPERTIES[k]);
      if (x !== undefined) out[k] = x;
    }
    return out;
  }
  const span = key => { const m = /^(\d{1,2})(?:\s*[-\u2013]\s*(\d{1,2}))?$/.exec(String(key).trim()); if (!m) return null; const a = Number(m[1]), b = Number(m[2] || m[1]); return a >= 1 && b <= 20 && a <= b ? [a, b] : null; };

  // ---------- a scaling profile ----------
  // Older versions of the format become the newest one here, one step at a time: { 1: v => version 2 }. There is only one version so far.
  const MIGRATIONS = Object.freeze({});
  const KNOWN = ["schemaVersion", "enabled", "method", "minimumLevel", "maximumLevel", "missingValuePolicy", "scalableProperties", "levels"];
  // Answers { scaling, findings }: the profile with its known fields, or null when an "error" finding stops it. base: the monster it is for, when that is
  // known; an attack or a power it lacks is then an error.
  function validate(raw, base) {
    const findings = [], err = (path, message, code = "BAD_VALUE") => { findings.push({ severity: "error", code, path, message }); }, stop = (path, message, code) => { err(path, message, code); return { scaling: null, findings }; };
    if (!record(raw)) return stop("", "A scaling profile is an object.", "BAD_SHAPE");
    let v = raw; if (JSON.stringify(v).length > LIMIT.chars) return stop("", "The scaling profile is over " + LIMIT.chars / 1000 + " KB.");
    while (v.schemaVersion !== SCHEMA && Object.hasOwn(MIGRATIONS, v.schemaVersion)) v = MIGRATIONS[v.schemaVersion](v);
    if (v.schemaVersion !== SCHEMA) return stop("/schemaVersion", Number.isInteger(v.schemaVersion) && v.schemaVersion > SCHEMA ? "This scaling profile was made for a newer version of the format (" + v.schemaVersion + ")." : "The schemaVersion of a scaling profile is " + SCHEMA + ".", "FORMAT_UNSUPPORTED");
    const out = { schemaVersion: SCHEMA, enabled: v.enabled !== false, method: "level", minimumLevel: 1, maximumLevel: 20, missingValuePolicy: "inheritBase", scalableProperties: [], levels: {} };
    if (v.enabled !== undefined && typeof v.enabled !== "boolean") err("/enabled", "Enabled is true or false.");
    if (v.method !== undefined) { if (Object.hasOwn(METHODS, String(v.method))) out.method = v.method; else err("/method", "The method is one of " + Object.keys(METHODS).join(", ") + "."); }
    for (const k of ["minimumLevel", "maximumLevel"]) if (v[k] !== undefined) { if (whole(v[k], 1, 20)) out[k] = v[k]; else err("/" + k, "This is a level from 1 to 20."); }
    if (out.minimumLevel > out.maximumLevel) err("/minimumLevel", "The lowest level is above the highest one.");
    if (v.missingValuePolicy !== undefined && v.missingValuePolicy !== "inheritBase") err("/missingValuePolicy", "This version knows only inheritBase: what has no value stays as the monster was made.");
    if (!Array.isArray(v.scalableProperties)) err("/scalableProperties", "This is the list of the properties that may change.", "MISSING");
    else v.scalableProperties.forEach((k, i) => { if (!IDS.includes(k)) err("/scalableProperties/" + i, "There is no property called " + say(k) + ".", "UNKNOWN_PROPERTY"); else if (!out.scalableProperties.includes(k)) out.scalableProperties.push(k); });
    const ids = base ? actionIds(base) : null;
    if (v.levels !== undefined && !record(v.levels)) err("/levels", "The levels are values by level.");
    else {
      const rows = Object.entries(v.levels || {}).map(([k, x]) => [k, span(k), x]), seen = [];
      if (rows.length > LIMIT.rows) err("/levels", "There are more than " + LIMIT.rows + " levels.");
      else for (const [k, s, x] of rows.sort((a, b) => (a[1] ? a[1][0] : 0) - (b[1] ? b[1][0] : 0))) {
        const p = at("levels", k); if (!s) { err(p, say(k) + " is not a level from 1 to 20 or a band like 5-9."); continue; }
        const clash = seen.find(o => o[1] >= s[0]); if (clash) { err(p, "The levels " + k + " and " + clash[2] + " overlap."); continue; }
        const key = s[0] === s[1] ? String(s[0]) : s.join("-"); seen.push([...s, key]);
        const r = values(x, p, err, ids); if (r) out.levels[key] = r;
      }
    }
    const extra = Object.keys(v).filter(k => !KNOWN.includes(k)); if (extra.length) findings.push({ severity: "warning", code: "UNKNOWN_FIELD", path: "", message: "Not kept, because the format has no such field: " + extra.slice(0, 12).map(k => k.slice(0, 40)).join(", ") + "." });
    return { scaling: findings.some(f => f.severity === "error") ? null : out, findings };
  }
  // The value each thing has at a level, as [path, value, the level it was written at]: the last level filled in carries on until the next one that
  // gives the same thing. Null, the original again, is left out. Only the properties that may change are looked at.
  const LEAVES = { attacks: 2, specialAbilities: 2, abilityScores: 1, movementSpeed: 1, spellcasting: 1 };
  function valuesAt(scaling, level) {
    const L = Math.min(scaling.maximumLevel, Math.max(scaling.minimumLevel, level)), found = new Map(), on = k => scaling.scalableProperties.includes(k);
    const put = (path, v, from) => { const key = path.join("\n"); for (const k of [...found.keys()]) if (k.startsWith(key + "\n")) found.delete(k); found.delete(key); if (v !== null) found.set(key, [path, v, from]); };
    const walk = (path, v, deep, from) => { if (deep && record(v)) for (const [k, x] of Object.entries(v)) walk([...path, k], x, deep - 1, from); else put(path, v, from); };
    for (const [key, row] of Object.entries(scaling.levels).map(([k, v]) => [span(k), v]).filter(([s]) => s && s[0] <= L).sort((a, b) => a[0][0] - b[0][0])) for (const [k, v] of Object.entries(row)) walk([k], v, LEAVES[k] || 0, key[0]);
    return [...found.values()].filter(([p]) => on(p[0] === "attacks" ? p[2] : p[0]));
  }

  // ---------- difficulty ----------
  // Times for how many come, hit points and damage; numbers added to armor class, attack and save DC; most: how many may come for each hero when
  // their rule names no limit itself (0: no limit), a part of one rounded up for the whole party. These are for trying out: change them here.
  const NEUTRAL = Object.freeze({ count: 1, most: 0, hp: 1, damage: 1, armorClass: 0, attackBonus: 0, saveDc: 0 });
  const PRESETS = Object.freeze({ story: Object.freeze({ ...NEUTRAL, most: 1, count: 0.75, hp: 0.8, damage: 0.8 }), standard: Object.freeze({ ...NEUTRAL, most: 1.5 }), hard: Object.freeze({ ...NEUTRAL, most: 2, count: 1.25, hp: 1.15, damage: 1.1 }) });
  const DIFFICULTY = Object.freeze({ story: "Story", standard: "Standard", hard: "Hard" });
  // presets: a DM's own numbers for some of them, { hard: { hp: 1.3 } }
  function presets(raw, err = () => {}, path = "/presets") {
    const out = {}; if (raw === undefined) return out; if (!record(raw)) { err(path, "Presets are numbers by the name of a difficulty."); return out; }
    for (const [k, v] of Object.entries(raw)) {
      if (!Object.hasOwn(PRESETS, k) || !record(v)) { err(path + at(k), "The difficulties are " + Object.keys(PRESETS).join(", ") + "."); continue; }
      out[k] = {}; for (const [n, x] of Object.entries(v)) {
        const times = ["count", "hp", "damage"].includes(n);
        if (Object.hasOwn(NEUTRAL, n) && (n === "most" ? typeof x === "number" && (x === 0 || (x >= 0.25 && x <= 10)) && Number.isInteger(x * 100) : times ? typeof x === "number" && x >= 0.25 && x <= 4 : whole(x, -10, 10))) out[k][n] = x; else err(path + at(k, n), !Object.hasOwn(NEUTRAL, n) ? "There is no " + say(n) + " in a difficulty." : n === "most" ? "This is how many may come for each hero, from 0.25 to 10, or 0 for no limit." : times ? "This is a number from 0.25 to 4." : "This is a whole number from -10 to 10.");
      }
    }
    return out;
  }
  // Without a name nobody chose one: nothing changes, and nothing is limited.
  const difficulty = (name, custom) => { if (!name) return { name: "standard", ...NEUTRAL }; const k = Object.hasOwn(PRESETS, String(name)) ? name : "standard"; return { name: k, ...PRESETS[k], ...(custom && custom[k]) }; };

  // ---------- the monster at a level ----------
  const readSpeed = text => { const out = { hover: /hover/i.test(text || "") }; for (const [, k, n] of String(text || "").matchAll(/\b(?:(walk|burrow|climb|fly|swim)[a-z]*\s+)?(\d{1,4})\s*(?:ft|feet)/gi)) out[(k || "walk").toLowerCase()] ??= Number(n); return out; };
  const writeSpeed = s => [(s.walk ?? 0) + " ft.", ...MOVES.slice(1).filter(k => s[k] > 0).map(k => k + " " + s[k] + " ft." + (k === "fly" && s.hover ? " (hover)" : ""))].join(", ");
  const DC = /\bDC (\d{1,2})\b/g;
  // base: a checked creature profile. options: { level, heroes, count: how many of it are in the encounter, scaling: a checked scaling profile,
  // difficulty: difficulty(...), override: one level's values the DM typed for this one creature }.
  // Answers { profile, level, changes: [{ property, label, of?, original, value, from }], skipped: [text] }. from is "level 5", "shared budget",
  // "Hard" or "the DM". profile is a new creature profile with one line of numbers; without any change it plays as base does at that level.
  function resolve(base, options = {}) {
    const E = profiles(), L = E.clampL(options.level), heroes = whole(options.heroes, 1, 12) ? options.heroes : 1, count = whole(options.count, 1, 200) ? options.count : 0;
    const line = structuredClone(E.lineAt(base, L)), changes = [], skipped = [], D = { ...NEUTRAL, ...(options.difficulty || {}) }, scaling = options.scaling && options.scaling.enabled !== false && options.scaling.method !== "fixed" ? options.scaling : null;
    const { lines: _l, scaling: _s, ...rest } = structuredClone(base), p = { version: 1, ...rest }, all = powersOf(p);
    const note = (property, from, original, value, of) => { if (JSON.stringify(original) !== JSON.stringify(value)) changes.push({ property, label: PROPERTIES[property], ...(of ? { of } : {}), original: original ?? null, value, from }); };
    // every attack and power with its own dice, bonus and DC, so that one of them can change alone
    const dice = a => a.fixedDamage || (a.damage ? line.damage[a.damage] : undefined), attacks = named(p.attacks || []), powers = named(all);
    const worded = [];
    for (const [, a] of attacks) { a.hit = (line.attack || 0) + (a.bonus || 0); if (dice(a) !== undefined) { a.fixedDamage = dice(a); delete a.damage; } if (a.extraDamage && line.damage[a.extraDamage] !== undefined) { a.extraFixed = line.damage[a.extraDamage]; delete a.extraDamage; } }
    for (const [, w] of powers) { if (w.save) w.dc ??= line.dc; const plain = w.damage && line.damage[w.damage] !== undefined && E.rollable(String(line.damage[w.damage] ?? "").replace(/[a-z]{2,}/gi, "")); if (plain) { worded.push([w, w.damage, plain]); w.fixedDamage = plain; delete w.damage; } }
    // dice with words in them, "2d8+3+1d8 fire": untouched they stay as they are written, changed the words go into the power's text
    const reworded = () => { for (const [w, column, plain] of worded) { const was = String(line.damage[column]); if (w.fixedDamage === plain) { w.damage = column; delete w.fixedDamage; } else if (/[a-z]{2,}/i.test(was)) w.text = ((w.text || "") + " Its damage was written as " + was + ".").trim(); } };
    const moveDC = (x, by) => { for (const k of ["text", "counter", "note"]) if (x[k]) x[k] = x[k].replace(DC, (_, n) => "DC " + Math.min(40, Math.max(1, Number(n) + by))); };
    // The words of a power say its dice too: "45 (13d6)" becomes what it is now.
    const retold = (x, was, now) => { const f = facts(now), a = was.replace(/([+-])/g, " ?\\$1 ?"); if (f) for (const k of ["text", "note"]) if (x[k]) x[k] = x[k].replace(new RegExp("\\d+ \\(" + a + "\\)", "g"), Math.floor(f.average) + " (" + now.replace(/([+-])/g, " $1 ") + ")").replace(new RegExp("(?<![\\dd])" + a + "(?![\\dd])", "g"), now); };
    const setDamage = (x, now) => { retold(x, x.fixedDamage, now); x.fixedDamage = now; };
    const setAll = (property, k, delta, from) => { // a number that all of one kind share, moved by the same amount: what set them apart stays
      if (k === "attack") { const was = line.attack; line.attack = Math.min(30, Math.max(-5, (was || 0) + delta)); for (const [, a] of attacks) a.hit += delta; note(property, from, was, line.attack); return; }
      const was = line.dc ?? (powers.find(([, w]) => w.dc !== undefined) || [0, {}])[1].dc; if (was === undefined) { skipped.push("It has no saving throw DC to change."); return; }
      const now = Math.min(40, Math.max(1, was + delta)), by = now - was; if (line.dc !== undefined) line.dc = now;
      for (const [, w] of powers) { if (w.dc !== undefined) w.dc = Math.min(40, Math.max(1, w.dc + by)); moveDC(w, by); } for (const [, a] of attacks) moveDC(a, by);
      note(property, from, was, now);
    };
    const perHeroes = f => (record(line.hp) ? Object.fromEntries(Object.entries(line.hp).map(([k, v]) => [k, f(v, Number(k))])) : f(line.hp, heroes)), hpNow = () => E.forHeroes(line.hp, heroes);
    const damageOf = (x, k, v) => { const d = readDamage(x.fixedDamage); if (!d) return null; if (k === "damageDice") { d.count = v.count; d.sides = v.sides; } else d.modifier = v; return writeDamage(d); };
    const oneDamage = (x, id, k, v, from) => { const was = x.fixedDamage, now = was === undefined ? null : damageOf(x, k, v); if (now === null) { skipped.push(x.name + " has no dice that can be changed."); return; } setDamage(x, now); note(k, from, was, now, id); };
    const setPlain = { maxHp: v => { line.hp = v; }, armorClass: v => { line.ac = v; }, multiattack: v => { line.attacksPerAction = v; }, legendaryActions: v => { line.legendaryActions = v; }, legendaryResistances: v => { line.legendaryResistance = v; }, regeneration: v => { line.regeneration = v; } };
    const getPlain = { maxHp: hpNow, armorClass: () => line.ac, multiattack: () => line.attacksPerAction || 1, legendaryActions: () => E.forHeroes(line.legendaryActions, heroes) ?? 0, legendaryResistances: () => E.forHeroes(line.legendaryResistance, heroes) ?? 0, regeneration: () => line.regeneration || 0 };
    const gone = new Set();
    function apply(list, from) {
      // what holds for the whole monster first, then what is written for one attack or power
      const order = ([path]) => (path[0] === "attacks" || path[0] === "specialAbilities" ? 2 : path[0] === "abilityScores" ? 0 : 1);
      for (const [path, v, level] of [...list].sort((a, b) => order(a) - order(b))) {
        const [k, id, field] = path, by = from || "level " + level;
        if (setPlain[k]) { const was = getPlain[k](); setPlain[k](v); note(k, by, was, v); }
        else if (k === "attackBonus") { if (attacks.length || line.attack !== undefined) setAll(k, "attack", v - (line.attack || 0), by); }
        else if (k === "saveDc") { const now = line.dc ?? (powers.find(([, w]) => w.dc !== undefined) || [0, {}])[1].dc; setAll(k, "dc", v - (now ?? v), by); }
        else if (k === "damageDice" || k === "damageModifier") { if (!attacks.length) skipped.push("It has no attack whose damage could change."); for (const [i, a] of attacks) oneDamage(a, i, k, v, by); }
        else if (k === "abilityScores") {
          if (!p.abilities) { skipped.push("It has no ability scores to change."); continue; }
          const was = p.abilities[id], step = mod(v) - mod(was); p.abilities[id] = v; if (line.saves[id] !== undefined) line.saves[id] = Math.min(30, Math.max(-10, line.saves[id] + step)); note(k, by, was, v, id);
        }
        else if (k === "movementSpeed") { const s = readSpeed(p.speed ?? "30 ft."), was = id === "hover" ? s.hover : s[id] ?? null; s[id] = v; p.speed = writeSpeed(s); note(k, by, was, v, id); }
        else if (k === "spellcasting") spell(id, v, by);
        else if (k === "attacks") {
          const a = (attacks.find(([i]) => i === id) || [])[1]; if (!a) { skipped.push("It has no attack " + id + "."); continue; }
          if (field === "attackBonus") { const was = a.hit; a.hit = v; note(field, by, was, v, id); } else oneDamage(a, id, field, v, by);
        } else if (k === "specialAbilities") {
          const w = (powers.find(([i]) => i === id) || [])[1]; if (!w) { skipped.push("It has no power " + id + "."); continue; }
          const told = (was, now) => note(k, by, was, now, id + " " + field);
          if (field === "saveDc") { if (w.dc === undefined) { skipped.push(w.name + " asks for no saving throw."); continue; } const was = w.dc; moveDC(w, v - was); w.dc = v; told(was, v); }
          else if (field === "damageDice" || field === "damageModifier") { const was = w.fixedDamage, now = was === undefined ? null : damageOf(w, field, v); if (now === null) skipped.push(w.name + " has no dice that can be changed."); else { setDamage(w, now); told(was, now); } }
          else if (field === "uses") { const was = w.uses ?? null; w.uses = v; w.per ??= "encounter"; told(was, v); }
          else if (field === "recharge") { const was = w.recharge ?? null; w.recharge = v; w.uses ??= 1; w.per ??= "encounter"; told(was, v); }
          else { const was = !gone.has(w) && w.level <= L; if (v) { gone.delete(w); w.level = Math.min(w.level, L); delete w.except; } else gone.add(w); told(was, v); }
        }
      }
    }
    // A caster of a campaign has pools and a highest spell level; one of a stat block says its numbers in the words of a trait. Nobody else becomes one.
    function spell(k, v, by) {
      const words = powers.map(([, w]) => w).filter(w => /spell save DC \d+/i.test(w.text || "")), told = (was, now, of = k) => note("spellcasting", by, was, now, of), before = changes.length + skipped.length;
      if (!p.spellcasting && !words.length) { if (!skipped.includes("It casts no spells, so nothing of its spellcasting changes.")) skipped.push("It casts no spells, so nothing of its spellcasting changes."); return; }
      const swap = (re, what) => { for (const w of words) w.text = w.text.replace(re, (all, a, n, z) => { if (Number(n) !== v) told(Number(n), v); return a + (what ? sign(v) : v) + (z || ""); }); };
      if (k === "saveDc") { if (p.spellcasting) { told(line.spellDc ?? null, v); line.spellDc = v; } swap(/(spell save DC )(\d+)()/gi); }
      else if (k === "attackBonus") { if (p.spellcasting) { told(line.spellAttack ?? null, v); line.spellAttack = v; } swap(/()([+-]\d+)( to hit with spell attacks)/gi, true); }
      else if (k === "maxSpellLevel" && p.spellcasting) { told(line.maxSpellLevel ?? null, v); line.maxSpellLevel = v; }
      else if (k === "pools" && p.spellcasting) for (const [n, c] of Object.entries(v)) { const known = Object.hasOwn(line.pools, n) || (p.pools || []).some(x => x.name === n); if (!known) { skipped.push("It has no pool called " + n.slice(0, 60) + "."); continue; } told(line.pools[n] ?? (p.pools.find(x => x.name === n) || {}).max ?? null, c, n); line.pools[n] = c; }
      else if (k === "slots" && words.length) for (const [n, c] of Object.entries(v)) { let hit = false; for (const w of words) w.text = w.text.replace(new RegExp("(\\b" + n + "(?:st|nd|rd|th) level \\()(\\d+)( slots?\\))", "i"), (_, a, was, z) => { hit = true; told(Number(was), c, "slots of level " + n); return a + c + z.replace(/slots?/, c === 1 ? "slot" : "slots"); }); if (!hit) skipped.push("It has no spell slots of level " + n + "."); }
      else if (changes.length + skipped.length === before) skipped.push("Its spellcasting has no " + k + " to change.");
    }
    if (scaling) apply(valuesAt(scaling, L));
    const damageTimes = (times, from) => { if (times === 1) return; for (const [id, x] of [...attacks, ...powers]) for (const k of ["fixedDamage", "extraFixed"]) if (x[k] !== undefined && E.rollable(x[k])) { const was = x[k], now = timesDamage(was, times); if (k === "fixedDamage") setDamage(x, now); else x[k] = now; note("damageDice", from, was, now, id); } };
    // One budget for the whole group: the health is written for one creature for each hero and shared out among however many there are; more of
    // them than heroes each hit less hard, fewer hit as written.
    if (scaling && scaling.method === "budget" && count) {
      const was = hpNow(); line.hp = perHeroes((v, n) => Math.max(1, Math.ceil(v * n / count))); note("maxHp", "shared budget", was, hpNow()); damageTimes(Math.min(1, heroes / count), "shared budget");
    }
    const word = DIFFICULTY[D.name] || "difficulty";
    if (D.hp !== 1) { const was = hpNow(); line.hp = perHeroes(v => Math.min(9999, Math.max(1, Math.round(v * D.hp)))); note("maxHp", word, was, hpNow()); }
    damageTimes(D.damage, word);
    if (D.armorClass) { const was = line.ac; line.ac = Math.min(40, Math.max(0, was + D.armorClass)); note("armorClass", word, was, line.ac); }
    if (D.attackBonus) setAll("attackBonus", "attack", D.attackBonus, word);
    if (D.saveDc) setAll("saveDc", "dc", D.saveDc, word);
    if (options.override) apply(valuesAt({ minimumLevel: 1, maximumLevel: 20, scalableProperties: IDS, levels: { [L]: options.override } }, L), "the DM");
    // back to one line: the first attack's bonus is the line's, the others say how far they are from it
    if (attacks.length) line.attack = Math.min(30, Math.max(-5, attacks[0][1].hit));
    for (const [, a] of attacks) { const b = Math.min(35, Math.max(-35, a.hit - line.attack)); delete a.hit; if (b) a.bonus = b; else delete a.bonus; }
    reworded();
    p.powers = (p.powers || []).filter(w => !gone.has(w)); for (const f of Object.values(p.forms || {})) f.powers = f.powers.filter(w => !gone.has(w));
    for (const x of [...attacks, ...powers].map(a => a[1])) {
      for (const k of ["damage", "extraDamage"]) if (x[k] && line.damage[x[k]] === undefined) delete x[k]; // a power of a later level has no dice yet
      for (const [k, most] of [["text", 600], ["counter", 400], ["note", 300]]) if (x[k] && x[k].length > most) x[k] = x[k].slice(0, most - 4).trim() + " ...";
    }
    p.statLines = [{ levels: "1-20", ...line }];
    let why = ""; const checked = E.check(p, m => { why = m; }); if (!checked) throw Error("The scaled monster cannot be used. " + why);
    return { profile: p, level: L, changes, skipped: [...new Set(skipped)] };
  }
  // What a table or a card shows of a creature profile at a level.
  function summary(profile, level, heroes) {
    const E = profiles(), c = profile.lines ? profile : E.check(profile), s = E.stats(c, level, { heroes }), ids = named(c.attacks);
    return { level: s.L, maxHp: s.hp, armorClass: s.ac, attackBonus: s.atk ?? null, saveDc: s.dc ?? null, multiattack: s.attacks, speed: s.speed || "", legendaryActions: s.legendaryActions ?? 0, legendaryResistances: s.legendaryResistance ?? 0, regeneration: s.regeneration || 0, abilities: s.abilities || null,
      attacks: s.attackList.map((a, i) => ({ id: ids[i][0], name: a.name, attackBonus: a.bonus, damage: a.damageText, ...(a.expr ? { ...facts(a.expr) } : {}) })), powers: s.powers.map(w => ({ name: w.name, ...(w.dc !== undefined ? { saveDc: w.dc } : {}), ...(w.damageText ? { damage: w.damageText } : {}), ...(w.uses ? { uses: w.uses } : {}), ...(w.recharge ? { recharge: w.recharge } : {}) })) };
  }

  // ---------- numbers to start from ----------
  // What the monsters of the free rules (SRD 5.1) have, in the middle, by challenge rating: hit points and the damage of a whole turn as points of a
  // line, armor class, attack and save DC as a straight one. Only how much they grow is used, never the numbers themselves.
  const HP = [[0, 3], [0.125, 9], [0.25, 13], [0.5, 20], [1, 27], [2, 45], [3, 62], [4, 80], [5, 95], [6, 112], [7, 126], [8, 138], [10, 165], [13, 190], [15, 212], [17, 250], [20, 300], [22, 430], [24, 545], [30, 676]];
  const HURT = [[0, 1], [0.125, 4.5], [0.25, 5.5], [0.5, 7], [1, 10], [2, 13], [3, 16], [4, 20], [5, 25], [6, 32], [7, 39], [8, 43], [10, 50], [13, 60], [15, 66], [17, 75], [20, 84], [24, 105], [30, 150]];
  const on = (points, x) => { let i = 1; while (i < points.length - 1 && points[i][0] < x) i++; const [[a, u], [b, v]] = [points[i - 1], points[i]]; return u + (v - u) * Math.min(1, Math.max(0, (x - a) / (b - a))); };
  const challengeOf = base => { const m = (base.notes || []).map(n => /^Challenge: (\d+)(?:\/(\d+))?/.exec(n)).find(Boolean); return m ? Number(m[1]) / Number(m[2] || 1) : null; };
  // Answers a whole scaling profile, or null for a monster without a challenge rating when none is given. meets: "group", about one of it for each hero
  // (its challenge then grows by one every three levels), or "alone", one against the party (it grows with every level). At the level it is
  // made for the numbers are its own. A monster that has numbers by level already is given exactly those.
  function recommend(base, { challenge, meets } = {}) {
    const E = profiles(), ids = named(base.attacks || []), byLevel = base.lines.length > 1, cr = typeof challenge === "number" && challenge >= 0 && challenge <= 30 ? challenge : challengeOf(base), levels = {};
    const alone = meets === "alone" || (meets !== "group" && ((E.lineAt(base, 1).legendaryActions || 0) !== 0 || (cr || 0) >= 5)); if (!byLevel && cr === null) return null;
    const home = Math.min(20, Math.max(1, Math.round(alone ? cr : cr * 3))), start = Math.max(cr || 0, 0.125);
    for (let L = 1; L <= 20; L++) {
      const s = E.stats(base, L), c = Math.min(30, Math.max(0.125, start + (L - home) / (alone ? 1 : 3))), grow = points => on(points, c) / on(points, start), step = per => Math.round((c - start) * per), row = levels[L] = {};
      row.maxHp = Math.max(1, Math.round(s.hp * (byLevel ? 1 : grow(HP)))); row.armorClass = Math.max(5, Math.min(30, s.ac + (byLevel ? 0 : step(0.42)))); if (s.dc !== undefined) row.saveDc = Math.max(8, Math.min(30, s.dc + (byLevel ? 0 : step(0.42))));
      row.attacks = Object.fromEntries(s.attackList.map((a, i) => { const d = readDamage(a.fixedDamage || E.lineAt(base, L).damage[a.damage]); return [ids[i][0], { attackBonus: Math.max(0, Math.min(20, a.bonus + (byLevel ? 0 : step(0.55)))), ...(d ? more(d, byLevel ? 1 : grow(HURT)) : {}) }]; }));
    }
    return { schemaVersion: SCHEMA, enabled: true, method: "level", minimumLevel: 1, maximumLevel: 20, missingValuePolicy: "inheritBase", scalableProperties: ["maxHp", "armorClass", "attackBonus", "damageDice", "damageModifier", "saveDc"], levels };
  }
  // More damage as more dice of the same kind, and a flat part that grows slowly beside them.
  function more(d, times) {
    if (times === 1 || !d.count) return { damageDice: { count: d.count, sides: d.sides }, damageModifier: Math.max(-20, Math.min(99, d.count ? d.modifier : Math.max(1, Math.round(d.modifier * times)))) };
    const each = (d.sides + 1) / 2, target = (d.count * each + d.modifier) * times, flat = Math.round(d.modifier * Math.sqrt(times)), count = Math.min(40, Math.max(1, Math.round((target - flat) / each)));
    return { damageDice: { count, sides: d.sides }, damageModifier: Math.max(1 - count, Math.min(99, Math.round(target - count * each))) };
  }

  // ---------- what a DM set ----------
  // One scope (the campaign's content/scaling.json, a saved game, or a map of it):
  //   { schemaVersion: 1, mode: "authored" | "custom" | "off", difficulty, presets, monsters: { <monster id>: { mode: "scaled" | "fixed", scaling, spawn } } }
  // authored: every monster as its maker made it. custom: what is set here counts too. off: fixed stat blocks, a maker's scaling as well.
  // spawns: engine/encounter-spawn.js validate, given by the caller, so that this module needs no dice.
  // encounters: { "<map name>": { entries: [{ monster, spawn?, fixed? }], difficulty?, start: "arrive" | "dm" } }: what waits on a map. arrive: it is
  // rolled and placed when the first heroes get there; dm: only when the DM builds it. fixed: the monster's own numbers, whatever the settings say.
  const START = Object.freeze({ dm: "when the DM builds it", arrive: "when the first heroes get there" });
  const MODES = Object.freeze({ authored: "As each monster was made", custom: "My settings", off: "Off" });
  function settings(raw, spawns) {
    const findings = [], err = (path, message, code = "BAD_VALUE") => { findings.push({ severity: "error", code, path, message }); }, done = value => ({ settings: findings.some(f => f.severity === "error") ? null : value, findings });
    if (!record(raw)) { err("", "Scaling settings are an object.", "BAD_SHAPE"); return done(null); }
    if (raw.schemaVersion !== SCHEMA) { err("/schemaVersion", "The schemaVersion of scaling settings is " + SCHEMA + ".", "FORMAT_UNSUPPORTED"); return done(null); }
    const out = { schemaVersion: SCHEMA };
    if (raw.mode !== undefined) { if (Object.hasOwn(MODES, String(raw.mode))) out.mode = raw.mode; else err("/mode", "The mode is one of " + Object.keys(MODES).join(", ") + "."); }
    if (raw.difficulty !== undefined) { if (Object.hasOwn(PRESETS, String(raw.difficulty))) out.difficulty = raw.difficulty; else err("/difficulty", "The difficulty is one of " + Object.keys(PRESETS).join(", ") + "."); }
    const own = presets(raw.presets, err); if (Object.keys(own).length) out.presets = own;
    if (raw.monsters !== undefined && !record(raw.monsters)) err("/monsters", "These are settings by the id of a monster.");
    const list = Object.entries(record(raw.monsters) ? raw.monsters : {}); if (list.length > LIMIT.monsters) err("/monsters", "There are more than " + LIMIT.monsters + " monsters here.");
    else if (list.length) {
      const kept = {};
      for (const [id, m] of list) {
        const p = at("monsters", id), one = {}; if (!MONSTER_ID.test(id) || !record(m)) { err(p, say(id) + " is no monster's id, or its settings are not an object."); continue; }
        if (m.mode !== undefined) { if (["scaled", "fixed"].includes(m.mode)) one.mode = m.mode; else err(p + "/mode", "The mode of a monster is scaled or fixed."); }
        for (const [k, check, key] of [["scaling", validate, "scaling"], ["spawn", spawns, "spawn"]]) if (m[k] !== undefined && check) { const r = check(m[k]); for (const f of r.findings) findings.push({ ...f, path: p + "/" + k + f.path }); if (r[key]) one[k] = r[key]; }
        if (Object.keys(one).length) kept[id] = one;
      }
      out.monsters = kept;
    }
    if (raw.encounters !== undefined && !record(raw.encounters)) err("/encounters", "These are encounters by the name of a map.");
    const maps = Object.entries(record(raw.encounters) ? raw.encounters : {}); if (maps.length > LIMIT.maps) err("/encounters", "There are more than " + LIMIT.maps + " maps with an encounter here.");
    else if (maps.length) out.encounters = Object.fromEntries(maps.map(([name, e]) => {
      const p = at("encounters", name), one = { entries: [] }; if (!name.trim() || name.length > 160 || name === "__proto__" || !record(e) || !Array.isArray(e.entries) || !e.entries.length || e.entries.length > LIMIT.kinds) { err(p, "An encounter is { entries: 1 to " + LIMIT.kinds + " kinds of monsters }, by the name of its map."); return [name.slice(0, 160), null]; }
      e.entries.forEach((x, i) => {
        const q = p + "/entries/" + i; if (!record(x) || !MONSTER_ID.test(String(x.monster))) return void err(q, "A kind of monster is { monster: its id, spawn }.");
        const kind = { monster: x.monster }; if (x.fixed === true) kind.fixed = true;
        if (x.spawn !== undefined && spawns) { const r = spawns(x.spawn); for (const f of r.findings) findings.push({ ...f, path: q + "/spawn" + f.path }); if (r.spawn) kind.spawn = r.spawn; }
        one.entries.push(kind);
      });
      if (e.difficulty !== undefined) { if (Object.hasOwn(PRESETS, String(e.difficulty))) one.difficulty = e.difficulty; else err(p + "/difficulty", "The difficulty is one of " + Object.keys(PRESETS).join(", ") + "."); }
      if (Object.hasOwn(START, String(e.start ?? "dm"))) one.start = e.start ?? "dm"; else err(p + "/start", "An encounter starts with arrive or dm.");
      return [name, one];
    }));
    return done(out);
  }
  // srd-5-1:monster:goblin, hb-my-monsters:monster:ogre-king, campaign:monster:corrupted-elf, or the number a monster added from the Monster Builder has
  const MONSTER_ID = /^(?:[a-z0-9][a-z0-9-]{0,99}:monster:[a-z0-9][a-z0-9-]{0,99}|[0-9a-f]{32})$/;
  // The scopes from the widest to the narrowest (campaign, saved game, map): a narrower one wins, field by field.
  function merge(...scopes) {
    const out = { schemaVersion: SCHEMA, mode: "authored", presets: {}, monsters: {}, encounters: {} };
    for (const s of scopes.filter(Boolean)) {
      for (const k of ["mode", "difficulty"]) if (s[k] !== undefined) out[k] = s[k];
      for (const [k, v] of Object.entries(s.presets || {})) out.presets[k] = { ...out.presets[k], ...v };
      for (const [k, v] of Object.entries(s.monsters || {})) out.monsters[k] = { ...out.monsters[k], ...v };
      Object.assign(out.encounters, s.encounters);
    }
    return out;
  }
  // What counts for one monster of an encounter: { scaling: a scaling profile or null, difficulty, spawn or null, changed: whether anything does }.
  // own: the scaling its maker gave it. A maker's numbers count unless scaling is off; the DM's only when the mode is custom.
  function choose(merged, id, own) {
    const mine = merged.mode === "custom" ? merged.monsters[id] || {} : {}, off = merged.mode === "off" || mine.mode === "fixed";
    const scaling = off ? null : mine.scaling || own || null, level = merged.mode === "custom" ? difficulty(merged.difficulty, merged.presets) : difficulty();
    const used = scaling && scaling.enabled !== false && scaling.method !== "fixed" ? scaling : null;
    return { scaling: used, difficulty: level, spawn: mine.spawn || null, changed: !!used || Object.keys(NEUTRAL).some(k => !["count", "most"].includes(k) && level[k] !== NEUTRAL[k]) };
  }
  return Object.freeze({ SCHEMA, PROPERTIES, IDS, METHODS, MODES, START, SIDES, RANGE, LIMIT, PRESETS, DIFFICULTY, MONSTER_ID, slug, actionIds, readDamage, writeDamage, facts, timesDamage, values, validate, valuesAt, difficulty, presets, resolve, summary, challengeOf, recommend, settings, merge, choose });
});
