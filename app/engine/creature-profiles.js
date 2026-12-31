"use strict";
// Creature profiles a campaign pack brings (content/monster-profiles/*.json): the statistics of its own creatures, written
// as the campaign's notes give them. A profile is a table of stat lines by level, the creature's attacks and powers, and,
// for a creature with forms (campaign.json "creatureForms"), what each form changes. Nothing here is worked out by a
// formula of the tabletop: the numbers are the pack's. (The monsters of app/monster-profiles are built by client/scaling.js.)
//
// One file, version 1:
//   { version: 1, name, tokenNames?, token?, note?, powersNote?, type?, speed?, senses?, abilities?, defenses?, initiative?,
//     attacks: [{ name, kind: "melee" | "ranged", reach?, range?, damageType?, damage? | fixedDamage?, extraDamage? |
//                 extraFixed?, extraType?, bonus?, multiattack?, note? }],
//     powers?: [{ name, level?, kind?, uses?, per?, recharge?, cost?, attack?, save?, dc?, onSave?, range?, damage? | fixedDamage?,
//                 damageType?, text?, counter? }],
//     pools?: [{ name, start, max }],
//     statLines: [{ levels: 3 | "1-4", pb?, hp?, ac?, attack?, dc?, attacksPerAction?, saves?, damage?, values?, pools?,
//                   legendaryActions?, legendaryResistance?, maxSpellLevel?, regeneration?, spellAttack?, spellDc? }],
//     forms?: { <form tag>: { attack?, resistance?, casting?, powers?, spells?, influences? } },
//     spellcasting?: { pool, costs, saveBase? }, notes?, scaling? (engine/monster-scaling.js) }
// Every stat line that covers a level is merged, in the file's order (a later line wins), so a pack may write twenty whole
// lines or a few bands. A number may be written by the number of heroes in the fight, { "3": 50, "4": 62, "5": 74 }: the
// column for the heroes present is used, the nearest one when there are fewer or more.
//
// On the board the choice lives on the token, t.stat = { L, heroes, pools: { name: left }, max: { name: max }, used: { power:
// times }, influence? }, set once when the fight starts (lock) and kept: the token keeps its level, its spent pools and its
// used powers until the DM chooses again, through a change of form too (a form swap changes the picture, the name and
// t.form alone). t.temp holds temporary hit points. The server sends t.stat and t.temp to the DM alone.
(function (root, factory) {
  if (typeof module !== "undefined" && module.exports) module.exports = factory(); else root.CreatureProfiles = factory();
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  const ABIL = ["str", "dex", "con", "int", "wis", "cha"];
  const LIMIT = { tokenNames: 6, attacks: 12, powers: 60, lines: 80, forms: 12, spells: 60, pools: 6, notes: 12, values: 24, damage: 24 };
  const KINDS = ["action", "bonus action", "reaction", "legendary", "passive"];
  const PER = ["encounter", "round", "turn", "mark", "day"];
  const record = v => v !== null && typeof v === "object" && !Array.isArray(v);
  const text = (s, max) => typeof s === "string" && s.trim().length > 0 && s.trim().length <= max && !/[\u0000-\u001f\u007f<>]/.test(s) ? s.trim() : null;
  const int = (v, lo, hi) => Number.isInteger(v) && v >= lo && v <= hi ? v : null;
  const sign = n => (n >= 0 ? "+" : "") + n;
  const mod = score => Math.floor((score - 10) / 2);
  const clampL = L => Math.min(20, Math.max(1, Math.floor(Number(L)) || 1));
  // "Hollow Spirit 2" / "Frankenstein's Monster" -> "hollowspirit" / "frankensteinsmonster" (as client/scaling.js key)
  const key = n => String(n || "").toLowerCase().replace(/[’']/g, "").replace(/[^a-z]/g, "").replace(/s$/, "");
  // A damage expression the dice can roll ("1d6+2", "2d8+5+1d8", "1"), without its spaces; null for anything else.
  function rollable(s) {
    const e = String(s == null ? "" : s).replace(/\s/g, "").toLowerCase();
    return /^(\d{1,2}d\d{1,3}|\d{1,3})([+-](\d{1,2}d\d{1,3}|\d{1,3})){0,5}$/.test(e) ? e : null;
  }
  // A number, or one by the number of heroes ({ "3": 50, "4": 62 }): checked, or undefined.
  function amount(v, lo, hi) {
    if (int(v, lo, hi) !== null) return v;
    if (!record(v)) return undefined;
    const keys = Object.keys(v);
    if (!keys.length || keys.length > 8 || !keys.every(k => /^[1-9]$/.test(k) && int(v[k], lo, hi) !== null)) return undefined;
    return Object.fromEntries(keys.sort().map(k => [k, v[k]]));
  }
  // The value for a fight of `heroes` heroes: the column of that number, else the nearest one.
  function forHeroes(v, heroes) {
    if (!record(v)) return v;
    const keys = Object.keys(v).map(Number).sort((a, b) => a - b), n = Number.isInteger(heroes) && heroes > 0 ? heroes : keys[0];
    return v[keys.includes(n) ? n : n < keys[0] ? keys[0] : keys.filter(k => k <= n).pop()];
  }
  // Whether hit points (or any number) written by heroes have no column for this many heroes.
  const offTable = (v, heroes) => record(v) && Number.isInteger(heroes) && !Object.keys(v).includes(String(heroes));
  function levels(v) {
    if (int(v, 1, 20) !== null) return [v, v];
    const m = typeof v === "string" && v.trim().match(/^(\d{1,2})(?:\s*[-–]\s*(\d{1,2}))?$/);
    if (!m) return null;
    const a = Number(m[1]), b = Number(m[2] || m[1]);
    return a >= 1 && b <= 20 && a <= b ? [a, b] : null;
  }
  const named = (o, max, check) => {
    if (!record(o)) return undefined;
    const out = {};
    for (const [k, v] of Object.entries(o).slice(0, max)) { const name = text(k, 60), val = check(v); if (name && val !== undefined && val !== null) out[name] = val; }
    return out;
  };
  // Feet a round from a stat block's speed line: how it walks, or how it flies when it does not walk ("0 ft., fly 40 ft."). null: no number.
  function speedOf(line) {
    const walk = /^\s*(\d{1,3})\b/.exec(String(line || "")), fly = /\bfly (\d{1,3})\b/i.exec(String(line || ""));
    return walk && Number(walk[1]) > 0 ? Number(walk[1]) : fly ? Number(fly[1]) : walk ? 0 : null;
  }
  // An attack or a power may carry an id of its own, by which a scaling profile knows it whatever it is called (engine/monster-scaling.js).
  const idOf = o => (typeof o.id === "string" && /^[a-z0-9][a-z0-9-]{0,79}$/.test(o.id) ? { id: o.id } : {});
  const scalingModule = () => (typeof module !== "undefined" && module.exports ? require("./monster-scaling.js") : typeof MonsterScaling === "object" ? MonsterScaling : null);
  // ---- one file, checked: the profile as the tabletop uses it, or null with one line of why ----
  function attack(a, why) {
    if (!record(a)) return why("an attack is not an object");
    const name = text(a.name, 60); if (!name) return why("an attack has no name");
    if (a.kind !== "melee" && a.kind !== "ranged") return why(`the attack ${name} is neither melee nor ranged`);
    const out = { name, ...idOf(a), kind: a.kind };
    for (const k of ["reach", "range"]) if (a[k] !== undefined) { if (int(a[k], 1, 1000) === null) return why(`the ${k} of ${name} is not a number of feet`); out[k] = a[k]; }
    for (const k of ["damageType", "extraType"]) if (a[k] !== undefined) { const v = text(a[k], 40); if (!v) return why(`the ${k} of ${name} is not a short text`); out[k] = v; }
    for (const k of ["damage", "extraDamage"]) if (a[k] !== undefined) { const v = text(a[k], 60); if (!v) return why(`the ${k} of ${name} does not name a damage column`); out[k] = v; }
    for (const k of ["fixedDamage", "extraFixed"]) if (a[k] !== undefined) { const v = rollable(a[k]); if (!v) return why(`the ${k} of ${name} is not dice or a number`); out[k] = v; }
    if (a.bonus !== undefined) { if (int(a.bonus, -35, 35) === null) return why(`the bonus of ${name} is not a small number`); out.bonus = a.bonus; }
    if (a.multiattack === true) out.multiattack = true;
    if (a.extraNotDoubled === true) out.extraNotDoubled = true;
    if (a.note !== undefined) { const v = text(a.note, 300); if (v) out.note = v; }
    return out;
  }
  function power(p, why) {
    if (!record(p)) return why("a power is not an object");
    const name = text(p.name, 60); if (!name) return why("a power has no name");
    const out = { name, ...idOf(p), level: 1, kind: "action" };
    if (p.level !== undefined) { if (int(p.level, 1, 20) === null) return why(`the level of ${name} is not 1 to 20`); out.level = p.level; }
    if (p.kind !== undefined) { if (!KINDS.includes(p.kind)) return why(`the kind of ${name} is not one of ${KINDS.join(", ")}`); out.kind = p.kind; }
    if (p.uses !== undefined) { if (int(p.uses, 1, 20) === null) return why(`the uses of ${name} are not a small number`); out.uses = p.uses; out.per = PER.includes(p.per) ? p.per : "encounter"; }
    // the lowest number of the d6 that gives a spent power back at the start of the creature's turn (5: "Recharge 5-6")
    if (p.recharge !== undefined) { if (int(p.recharge, 2, 6) === null) return why(`the recharge of ${name} is not 2 to 6`); out.recharge = p.recharge; }
    if (p.cost !== undefined) { const c = named(p.cost, 4, v => int(v, 1, 20)); if (!c || !Object.keys(c).length) return why(`the cost of ${name} is not { pool: number }`); out.cost = c; }
    // a band of levels at which the power is held back ("5-8")
    if (p.except !== undefined) { if (!levels(p.except)) return why(`the except of ${name} is not a level or a band of levels`); out.except = p.except; }
    if (p.attack === true) out.attack = true;
    // the most creatures one use of the power catches (none: every one in its range)
    if (p.targets !== undefined) { if (int(p.targets, 1, 12) === null) return why(`the targets of ${name} is not 1 to 12`); out.targets = p.targets; }
    if (p.save !== undefined) { if (!ABIL.includes(p.save)) return why(`the save of ${name} is not an ability`); out.save = p.save; }
    if (p.dc !== undefined) { if (int(p.dc, 1, 40) === null) return why(`the dc of ${name} is not 1 to 40`); out.dc = p.dc; } // its own, in place of the stat line's
    if (p.onSave !== undefined) { if (!["half", "none"].includes(p.onSave)) return why(`the onSave of ${name} is not half or none`); out.onSave = p.onSave; }
    if (p.damage !== undefined) { const v = text(p.damage, 60); if (!v) return why(`the damage of ${name} does not name a damage column`); out.damage = v; }
    if (p.fixedDamage !== undefined) { const v = rollable(p.fixedDamage); if (!v) return why(`the fixedDamage of ${name} is not dice or a number`); out.fixedDamage = v; }
    for (const [k, max] of [["range", 120], ["damageType", 120], ["text", 600], ["counter", 400]]) if (p[k] !== undefined) { const v = text(p[k], max); if (!v) return why(`the ${k} of ${name} is not a short text`); out[k] = v; }
    return out;
  }
  function statLine(l, why) {
    if (!record(l)) return why("a stat line is not an object");
    const span = levels(l.levels); if (!span) return why("a stat line's levels are not a level or a band like 1-4");
    const out = { from: span[0], to: span[1] };
    for (const [k, lo, hi] of [["pb", 0, 10], ["ac", 0, 40], ["attack", -5, 30], ["dc", 1, 40], ["attacksPerAction", 1, 6], ["maxSpellLevel", 0, 9], ["regeneration", 0, 999], ["spellAttack", -5, 30], ["spellDc", 1, 40]])
      if (l[k] !== undefined) { if (int(l[k], lo, hi) === null) return why(`${k} of the stat line for ${l.levels} is not a whole number in range`); out[k] = l[k]; }
    for (const [k, lo, hi] of [["hp", 1, 9999], ["legendaryActions", 0, 10], ["legendaryResistance", 0, 10]])
      if (l[k] !== undefined) { const v = amount(l[k], lo, hi); if (v === undefined) return why(`${k} of the stat line for ${l.levels} is not a number, or numbers by heroes`); out[k] = v; }
    if (l.saves !== undefined) { if (!record(l.saves) || !Object.entries(l.saves).every(([k, v]) => ABIL.includes(k) && int(v, -10, 30) !== null)) return why(`the saves of the stat line for ${l.levels} are not { ability: bonus }`); out.saves = { ...l.saves }; }
    if (l.damage !== undefined) { const d = named(l.damage, LIMIT.damage, v => text(v, 60)); if (!d) return why(`the damage of the stat line for ${l.levels} is not { name: dice }`); out.damage = d; }
    if (l.values !== undefined) { const d = named(l.values, LIMIT.values, v => typeof v === "string" ? text(v, 80) : amount(v, -9999, 9999)); if (!d) return why(`the values of the stat line for ${l.levels} are not { label: value }`); out.values = d; }
    if (l.pools !== undefined) { const d = named(l.pools, LIMIT.pools, v => int(v, 0, 99)); if (!d) return why(`the pools of the stat line for ${l.levels} are not { name: number }`); out.pools = d; }
    return out;
  }
  function form(f, why) {
    if (!record(f)) return why("a form is not an object");
    const out = { powers: [], spells: [] };
    if (f.attack !== undefined) {
      if (!record(f.attack)) return why("a form's attack is not { name, damageType }");
      out.attack = {};
      for (const k of ["name", "damageType"]) if (f.attack[k] !== undefined) { const v = text(f.attack[k], 60); if (!v) return why("a form's attack " + k + " is not a short text"); out.attack[k] = v; }
    }
    if (f.resistance !== undefined) {
      const r = f.resistance, type = record(r) && text(r.type, 40);
      if (!type || (r.level !== undefined && int(r.level, 1, 20) === null)) return why("a form's resistance is not { type, level }");
      out.resistance = { type, level: r.level || 1 };
    }
    if (f.casting !== undefined) {
      const c = f.casting;
      if (!record(c) || (c.ability !== undefined && !ABIL.includes(c.ability)) || int(c.modifier, -5, 10) === null || (c.maxSpellLevel !== undefined && int(c.maxSpellLevel, 0, 9) === null)) return why("a form's casting is not { ability, modifier, maxSpellLevel }");
      out.casting = { modifier: c.modifier, ...(c.ability ? { ability: c.ability } : {}), ...(c.maxSpellLevel !== undefined ? { maxSpellLevel: c.maxSpellLevel } : {}), ...(text(c.archetype, 40) ? { archetype: text(c.archetype, 40) } : {}) };
    }
    for (const p of Array.isArray(f.powers) ? f.powers.slice(0, LIMIT.powers) : []) { const r = power(p, why); if (!r) return null; out.powers.push(r); }
    for (const s of Array.isArray(f.spells) ? f.spells.slice(0, LIMIT.spells) : []) {
      const name = record(s) && text(s.name, 60);
      if (!name || (s.level !== undefined && int(s.level, 1, 20) === null) || (s.spellLevel !== undefined && int(s.spellLevel, 0, 9) === null)) return why("a form's spell is not { name, level, spellLevel }");
      out.spells.push({ name, level: s.level || 1, ...(s.spellLevel !== undefined ? { spellLevel: s.spellLevel } : {}), ...(text(s.note, 200) ? { note: text(s.note, 200) } : {}) });
    }
    if (f.influences !== undefined) {
      if (!Array.isArray(f.influences) || f.influences.length < 2 || f.influences.length > 20 || !f.influences.every(x => x === null || /^[a-z][a-z0-9-]{0,39}$/.test(x))) return why("a form's influences are not a list of form tags");
      out.influences = f.influences.slice();
    }
    return out;
  }
  function check(raw, warn = () => {}) {
    const label = record(raw) && typeof raw.name === "string" ? ` ("${raw.name.slice(0, 60)}")` : "";
    const why = m => { warn(`A creature profile${label} was left out: ${m}.`); return null; };
    if (!record(raw)) return why("it is not an object");
    if (raw.version !== 1) return why("its version is not 1");
    const name = text(raw.name, 60); if (!name || !key(name)) return why("it has no name");
    const out = { name, tokenNames: [], attacks: [], powers: [], pools: [], lines: [], notes: [] };
    for (const n of Array.isArray(raw.tokenNames) ? raw.tokenNames.slice(0, LIMIT.tokenNames) : []) { const v = text(n, 60); if (v && key(v)) out.tokenNames.push(v); }
    for (const k of ["note", "powersNote", "token"]) if (raw[k] !== undefined) {
      const v = text(raw[k], 300);
      if (!v || v.startsWith("/") || /[\\:*?"|#]/.test(v) || v.split("/").some(s => !s || s === "." || s === ".." || s.startsWith(".")) || !(k === "token" ? /\.(png|jpe?g|webp|gif)$/i : /\.md$/).test(v)) return why(`its ${k} is not a path inside the campaign folder`);
      out[k] = v;
    }
    for (const [k, max] of [["type", 120], ["speed", 120], ["senses", 160]]) if (raw[k] !== undefined) { const v = text(raw[k], max); if (!v) return why(`its ${k} is not a short text`); out[k] = v; }
    if (raw.abilities !== undefined) {
      if (!record(raw.abilities) || !ABIL.every(k => int(raw.abilities[k], 1, 30) !== null)) return why("its abilities are not six scores");
      out.abilities = Object.fromEntries(ABIL.map(k => [k, raw.abilities[k]]));
    }
    if (raw.powersWithAttacks === true) out.powersWithAttacks = true; // a power comes on top of its attacks, not in their place
    if (raw.initiative !== undefined) { if (int(raw.initiative, -5, 20) === null) return why("its initiative is not a bonus"); out.initiative = raw.initiative; }
    if (raw.defenses !== undefined) {
      if (!record(raw.defenses)) return why("its defenses are not an object");
      out.defenses = {};
      for (const k of ["resistances", "damageImmunities", "conditionImmunities", "vulnerabilities"]) out.defenses[k] = (Array.isArray(raw.defenses[k]) ? raw.defenses[k] : []).slice(0, 12).map(s => text(s, 160)).filter(Boolean);
    }
    if (!Array.isArray(raw.attacks) || raw.attacks.length > LIMIT.attacks) return why("its attacks are not a list");
    for (const a of raw.attacks) { const r = attack(a, why); if (!r) return null; out.attacks.push(r); }
    if (raw.powers !== undefined && (!Array.isArray(raw.powers) || raw.powers.length > LIMIT.powers)) return why("its powers are not a list");
    for (const p of raw.powers || []) { const r = power(p, why); if (!r) return null; out.powers.push(r); }
    for (const p of Array.isArray(raw.pools) ? raw.pools.slice(0, LIMIT.pools) : []) {
      const n = record(p) && text(p.name, 60);
      if (!n || int(p.max, 1, 99) === null || int(p.start === undefined ? p.max : p.start, 0, p.max) === null) return why("a pool is not { name, start, max }");
      out.pools.push({ name: n, start: p.start === undefined ? p.max : p.start, max: p.max });
    }
    if (!Array.isArray(raw.statLines) || !raw.statLines.length || raw.statLines.length > LIMIT.lines) return why("it has no stat lines");
    for (const l of raw.statLines) { const r = statLine(l, why); if (!r) return null; out.lines.push(r); }
    for (let L = 1; L <= 20; L++) { const l = lineAt(out, L); if (!l || l.hp === undefined || l.ac === undefined) return why(`its stat lines give no hit points or armor class at level ${L}`); }
    if (raw.forms !== undefined) {
      if (!record(raw.forms) || Object.keys(raw.forms).length > LIMIT.forms) return why("its forms are not an object by form tag");
      out.forms = {};
      for (const [tag, f] of Object.entries(raw.forms)) {
        if (!/^[a-z][a-z0-9-]{0,39}$/.test(tag)) return why("a form tag is not a short lower-case word");
        const r = form(f, why); if (!r) return null; out.forms[tag] = r;
      }
    }
    if (raw.spellcasting !== undefined) {
      const s = raw.spellcasting, pool = record(s) && text(s.pool, 60);
      if (!pool || !Array.isArray(s.costs) || s.costs.length > 10 || !s.costs.every(c => int(c, 0, 99) !== null) || (s.saveBase !== undefined && int(s.saveBase, 0, 20) === null)) return why("its spellcasting is not { pool, costs }");
      out.spellcasting = { pool, costs: s.costs.slice(), saveBase: s.saveBase === undefined ? 8 : s.saveBase, ...(text(s.capValue, 60) ? { capValue: text(s.capValue, 60) } : {}) };
    }
    for (const n of Array.isArray(raw.notes) ? raw.notes.slice(0, LIMIT.notes) : []) { const v = text(n, 400); if (v) out.notes.push(v); }
    // a damage column an attack or a power names must exist at some level
    const columns = new Set(out.lines.flatMap(l => Object.keys(l.damage || {})));
    const every = [...out.attacks, ...out.powers, ...Object.values(out.forms || {}).flatMap(f => f.powers)];
    for (const a of every) for (const k of ["damage", "extraDamage"]) if (a[k] && !columns.has(a[k])) return why(`${a.name} names the damage column "${a[k]}", which no stat line has`);
    for (const a of out.attacks) if (!a.damage && !a.fixedDamage) return why(`the attack ${a.name} has no damage`);
    // how it may follow the party's level, as its maker set it; one that cannot be read is left out, the monster stays
    if (raw.scaling !== undefined) {
      const S = scalingModule(), read = S ? S.validate(raw.scaling, out) : { scaling: raw.scaling, findings: [] }, wrong = read.findings.find(f => f.severity === "error");
      if (read.scaling) out.scaling = read.scaling; else warn(`The scaling of a creature profile${label} was not used: ${wrong.message}`);
    }
    return out;
  }
  // ---- the numbers at a level ----
  // Every stat line that covers L, merged in order. null when none does.
  function lineAt(p, L) {
    let out = null;
    for (const l of p.lines) if (l.from <= L && L <= l.to) {
      out = out || { saves: {}, damage: {}, values: {}, pools: {} };
      for (const [k, v] of Object.entries(l)) {
        if (k === "from" || k === "to") continue;
        if (k === "saves" || k === "damage" || k === "values" || k === "pools") Object.assign(out[k], v); else out[k] = v;
      }
    }
    return out;
  }
  // What a form adds, for a token's t.form tag and, for a form of several influences, the influence it shows now (a form tag).
  function faces(p, formTag, influence) {
    const form = p.forms && formTag ? p.forms[formTag] || null : null;
    const shown = form && form.influences ? (influence && p.forms[influence]) || null : form;
    return { form, shown, choosing: !!(form && form.influences && !shown) };
  }
  // The influence a roll names: a form's "influences" lists one form tag per face of its entry roll (null: the DM chooses).
  function influenceOf(p, formTag, rolled, chosen) {
    const form = p.forms && formTag ? p.forms[formTag] : null;
    if (!form || !form.influences) return null;
    const byRoll = rolled && Number.isInteger(rolled.n) ? form.influences[rolled.n - 1] : null;
    return byRoll || (chosen && p.forms[chosen] && !p.forms[chosen].influences ? chosen : null);
  }
  // The creature at level L: { L, pb, hp, ac, atk, dc, attacks (per action), init, saves, attackList, powers, locked, ... }.
  // opt: { heroes, form, influence }.
  function stats(p, L, opt = {}) {
    L = clampL(L);
    const l = lineAt(p, L) || { saves: {}, damage: {}, values: {}, pools: {} }, heroes = opt.heroes;
    const { form, shown, choosing } = faces(p, opt.form, opt.influence);
    const dice = a => a.fixedDamage || (a.damage ? l.damage[a.damage] : undefined);
    const attackList = p.attacks.map((a, i) => {
      const face = i === 0 && shown && shown.attack ? shown.attack : null, main = dice(a), extra = a.extraFixed || (a.extraDamage ? l.damage[a.extraDamage] : undefined);
      const expr = main === undefined ? null : rollable(extra === undefined ? main : main + "+" + extra);
      return { ...a, ...(face || {}), bonus: (l.attack || 0) + (a.bonus || 0), damageText: main === undefined ? "" : extra === undefined ? main : main + " + " + extra, expr,
        ...(i === 0 && choosing ? { damageType: "the influence the DM chooses" } : {}) };
    });
    const held = w => { const band = w.except !== undefined && levels(w.except); return !!band && L >= band[0] && L <= band[1]; };
    const all = [...p.powers, ...(form ? form.powers : []), ...(shown && shown !== form ? shown.powers : [])].filter(w => !held(w));
    const resolve = w => ({ ...w, ...(w.save ? { dc: w.dc ?? l.dc } : {}), ...(w.attack ? { bonus: l.attack } : {}),
      ...(dice(w) !== undefined ? { damageText: dice(w), expr: rollable(dice(w)) || rollable(String(dice(w)).replace(/[a-z]{2,}/gi, "")) } : {}) });
    const casting = shown && shown.casting ? shown.casting : null;
    const maxSpell = casting ? Math.min(casting.maxSpellLevel ?? 9, l.maxSpellLevel ?? 9) : null;
    const spells = casting && p.spellcasting ? {
      ...casting, attack: l.spellAttack ?? (l.pb || 0) + casting.modifier, dc: l.spellDc ?? p.spellcasting.saveBase + (l.pb || 0) + casting.modifier, maxSpellLevel: maxSpell, pool: p.spellcasting.pool, costs: p.spellcasting.costs,
      ...(p.spellcasting.capValue && l.values[p.spellcasting.capValue] !== undefined ? { cap: forHeroes(l.values[p.spellcasting.capValue], heroes), capLabel: p.spellcasting.capValue } : {}),
      list: shown.spells.filter(s => s.level <= L && (s.spellLevel === undefined || s.spellLevel <= maxSpell)),
    } : null;
    const resistance = shown && shown.resistance && shown.resistance.level <= L ? shown.resistance.type : null;
    const first = attackList[0] || null;
    const pools = { ...Object.fromEntries(p.pools.map(x => [x.name, { start: x.start, max: x.max }])), ...Object.fromEntries(Object.entries(l.pools).map(([n, v]) => [n, { start: v, max: v }])) };
    return {
      L, pack: true, name: p.name, pb: l.pb, hp: forHeroes(l.hp, heroes), hpByHeroes: record(l.hp) ? l.hp : null, ac: l.ac, atk: l.attack, dc: l.dc,
      ...(p.powersWithAttacks ? { powersWithAttacks: true } : {}),
      attacks: l.attacksPerAction || 1, dmg: first ? first.damageText : "", init: p.initiative !== undefined ? p.initiative : p.abilities ? mod(p.abilities.dex) : null,
      saves: l.saves, values: Object.fromEntries(Object.entries(l.values).map(([k, v]) => [k, forHeroes(v, heroes)])),
      legendaryActions: forHeroes(l.legendaryActions, heroes), legendaryResistance: forHeroes(l.legendaryResistance, heroes), ...(l.regeneration ? { regeneration: l.regeneration } : {}),
      attackList, powers: all.filter(w => w.level <= L).map(resolve), locked: all.filter(w => w.level > L).map(resolve), pools, spells, resistance, choosing, influences: form && form.influences ? [...new Set(form.influences.filter(Boolean))] : null,
      type: p.type, speed: p.speed, senses: p.senses, abilities: p.abilities, defenses: p.defenses, notes: p.notes,
    };
  }
  // ---- the token ----
  const finite = Number.isFinite;
  const tracked = t => record(t.stat) && Number.isInteger(t.stat.L);
  // The level of a token's statistics: its own once the fight has started, else the level given.
  const levelOf = (t, L) => tracked(t) ? t.stat.L : clampL(L);
  // The fight starts for this token (or the DM chooses its level again): its level and the number of heroes are kept on it,
  // its hit points and armor class become the profile's (damage it has already taken stays taken), and its pools are filled
  // once. Choosing again keeps what was spent. Answers the line for the DM's log.
  function lock(t, p, { L, heroes } = {}) {
    L = clampL(L);
    const s = stats(p, L, { heroes }), before = { hp: t.hp, hpMax: t.hpMax, ac: t.ac }, again = tracked(t), old = again ? t.stat : null;
    const lost = finite(t.hpMax) && finite(t.hp) ? Math.max(0, t.hpMax - t.hp) : 0, down = finite(t.hp) && t.hp <= 0;
    t.hpMax = s.hp; t.hp = down ? 0 : Math.max(1, s.hp - lost);
    if (s.ac !== undefined) t.ac = s.ac;
    const pools = {}, max = {};
    for (const [n, v] of Object.entries(s.pools)) {
      max[n] = v.max;
      pools[n] = old && finite(old.pools && old.pools[n]) ? Math.max(0, Math.min(v.max, v.max - ((old.max && old.max[n]) ?? v.max) + old.pools[n])) : v.start;
    }
    t.stat = { L, ...(Number.isInteger(heroes) && heroes > 0 ? { heroes } : {}), pools, max, used: old && record(old.used) ? old.used : {}, ...(old && old.influence ? { influence: old.influence } : {}) };
    const poolsText = Object.entries(pools).map(([n, v]) => `, ${n} ${v}`).join("");
    const seeded = finite(before.hpMax) && (before.hpMax !== t.hpMax || (finite(before.ac) && before.ac !== t.ac));
    const column = offTable(s.hpByHeroes, heroes) ? ` Its notes give hit points for ${Object.keys(s.hpByHeroes).join(", ")} heroes: with ${heroes} here the nearest column is used.` : "";
    return `${t.name}: level ${L} statistics from its profile${again ? " (chosen again)" : ""}: HP ${t.hp}/${t.hpMax}, AC ${t.ac}${poolsText}.` +
      (seeded ? ` The token had HP ${before.hp}/${before.hpMax}${finite(before.ac) ? ", AC " + before.ac : ""}.` : "") + column;
  }
  // The statistics of a token now: at its kept level and heroes, in its form. form: the tag of the form the token is in, as
  // the caller identified it (a token put down in a form it never changed carries no t.form); left out, t.form's.
  function tokenStats(t, p, L, form) {
    const tag = form !== undefined && form !== null ? form : record(t.form) ? t.form.tag : undefined;
    return stats(p, levelOf(t, L), { heroes: tracked(t) ? t.stat.heroes : undefined, form: tag,
      influence: influenceOf(p, tag, record(t.form) ? t.form.rolled : null, tracked(t) ? t.stat.influence : null) });
  }
  // Damage against a token's temporary hit points first: answers what they took, the rest is the caller's to take off.
  function absorb(t, amountDealt) {
    const had = finite(t.temp) && t.temp > 0 ? t.temp : 0, taken = Math.min(had, Math.max(0, amountDealt));
    if (had) { t.temp = had - taken; if (!t.temp) delete t.temp; }
    return taken;
  }
  // A power is used (or, with undo, taken back): its uses in the fight and its cost in the token's pools are checked and
  // kept on the token. Answers { power, text }; throws the reason it cannot be used.
  function usePower(t, p, name, { undo = false, form } = {}) {
    if (!tracked(t)) throw Error(`${t.name} has no level yet: start the fight or choose its level first.`);
    const s = tokenStats(t, p, undefined, form), w = s.powers.find(x => x.name === name);
    if (!w) throw Error(s.locked.some(x => x.name === name) ? `${name} unlocks at level ${s.locked.find(x => x.name === name).level}: ${t.name} is level ${s.L}.` : `${t.name} has no power "${String(name).slice(0, 60)}" in this form.`);
    const used = t.stat.used[name] || 0, cost = Object.entries(w.cost || {});
    if (undo) {
      if (!used) throw Error(`${name} has not been used.`);
      if (used > 1) t.stat.used[name] = used - 1; else delete t.stat.used[name];
      for (const [n, c] of cost) if (finite(t.stat.pools[n])) t.stat.pools[n] = Math.min(t.stat.max[n] ?? 99, t.stat.pools[n] + c);
      return { power: w, text: `${t.name}: ${name} taken back.` + leftText(t, cost) };
    }
    if (w.uses && (!w.per || w.per === "encounter") && used >= w.uses) throw Error(w.recharge ? `${name} has not recharged. At the start of ${t.name}'s turn roll 1d6: on ${w.recharge === 6 ? "a 6" : w.recharge + " to 6"}, take its use back.` : `${name} is already used (${w.uses} per encounter).`);
    for (const [n, c] of cost) if (!(t.stat.pools[n] >= c)) throw Error(`${name} costs ${c} of ${n}: ${t.name} has ${t.stat.pools[n] || 0} left.`);
    for (const [n, c] of cost) t.stat.pools[n] -= c;
    t.stat.used[name] = used + 1;
    const how = [w.attack ? `attack ${sign(w.bonus)}` : "", w.save ? `${w.save.toUpperCase()} save DC ${w.dc}${w.onSave === "half" ? ", half on a success" : ""}` : "", w.range || "",
      w.damageText ? `${w.damageText}${w.damageType ? " " + w.damageType : ""}` : ""].filter(Boolean).join(" · ");
    return { power: w, text: `${t.name} uses ${name}${how ? " (" + how + ")" : ""}.` + leftText(t, cost) + (w.uses && (!w.per || w.per === "encounter") ? (w.recharge ? ` It recharges on ${w.recharge === 6 ? "a 6" : w.recharge + " to 6"}.` : ` Used ${used + 1} of ${w.uses} this encounter.`) : "") };
  }
  const leftText = (t, cost) => cost.map(([n]) => ` ${n}: ${t.stat.pools[n]} left.`).join("");
  // A spell is cast from the form's list: its level's cost comes off the spellcasting pool. A spell the profile gives no
  // level for takes the level the DM names. Answers { spell, text }.
  function castSpell(t, p, name, { spellLevel, form } = {}) {
    if (!tracked(t)) throw Error(`${t.name} has no level yet: start the fight or choose its level first.`);
    const s = tokenStats(t, p, undefined, form), sp = s.spells;
    if (!sp) throw Error(s.choosing ? `Choose ${t.name}'s influence first.` : `${t.name} casts no spells in this form.`);
    const spell = sp.list.find(x => x.name === name); if (!spell) throw Error(`${String(name).slice(0, 60)} is not a spell ${t.name} can cast in this form at level ${s.L}.`);
    const lv = spell.spellLevel !== undefined ? spell.spellLevel : int(spellLevel, 0, 9);
    if (lv === null) throw Error(`Give the spell level of ${name} (0 for a cantrip).`);
    if (lv > sp.maxSpellLevel) throw Error(`${name} is a level ${lv} spell: ${t.name} casts up to level ${sp.maxSpellLevel}.`);
    const cost = sp.costs[lv]; if (cost === undefined) throw Error(`The profile gives no cost for a level ${lv} spell.`);
    const left = t.stat.pools[sp.pool] || 0;
    if (left < cost) throw Error(`${name} costs ${cost} of ${sp.pool}: ${t.name} has ${left} left.`);
    t.stat.pools[sp.pool] = left - cost;
    return { spell, text: `${t.name} casts ${name} (${lv ? "level " + lv : "cantrip"}, ${cost} of ${sp.pool}; ${left - cost} left). Spell attack ${sign(sp.attack)}, spell save DC ${sp.dc}.` +
      (sp.cap !== undefined ? ` ${sp.capLabel}: ${sp.cap}.` : "") };
  }
  // The DM's own corrections: { temp?, pools?: { name: left }, used?: { power: times }, influence? }. Answers what changed.
  function adjust(t, p, a, form) {
    const said = [];
    if (a.temp !== undefined) { const v = int(a.temp, 0, 999); if (v === null) throw Error("temp is 0 to 999."); if (v) t.temp = v; else delete t.temp; said.push(`temporary HP ${v}`); }
    const needs = a.pools !== undefined || a.used !== undefined || a.influence !== undefined;
    if (needs && !tracked(t)) throw Error(`${t.name} has no level yet: start the fight or choose its level first.`);
    if (a.pools !== undefined) {
      if (!record(a.pools)) throw Error("pools is { name: number }.");
      for (const [n, v] of Object.entries(a.pools)) {
        if (!(n in t.stat.pools) || int(v, 0, t.stat.max[n] ?? 99) === null) throw Error(`${String(n).slice(0, 60)} is 0 to ${t.stat.max[n] ?? 0}.`);
        t.stat.pools[n] = v; said.push(`${n} ${v}`);
      }
    }
    if (a.used !== undefined) {
      if (!record(a.used)) throw Error("used is { power: times }.");
      const known = new Set([...p.powers, ...Object.values(p.forms || {}).flatMap(f => f.powers)].map(w => w.name));
      for (const [n, v] of Object.entries(a.used)) {
        if (!known.has(n) || int(v, 0, 20) === null) throw Error(`${String(n).slice(0, 60)} is not one of its powers, or the times are not 0 to 20.`);
        if (v) t.stat.used[n] = v; else delete t.stat.used[n]; said.push(`${n} used ${v}`);
      }
    }
    if (a.influence !== undefined) {
      const tag = form !== undefined && form !== null ? form : record(t.form) ? t.form.tag : undefined, f = p.forms && tag ? p.forms[tag] : null;
      if (!f || !f.influences) throw Error(`${t.name} is not in a form that takes an influence.`);
      if (a.influence === null) delete t.stat.influence;
      else { if (typeof a.influence !== "string" || !f.influences.includes(a.influence)) throw Error("That is not one of the form's influences."); t.stat.influence = a.influence; }
      said.push(`influence ${a.influence || "cleared"}`);
    }
    if (!said.length) throw Error("Give temp, pools, used or influence.");
    return `${t.name}: ${said.join(", ")}.`;
  }
  // A token as a player's screen is sent it: nothing of its statistics.
  const forPlayer = t => ({ stat: undefined, temp: undefined });
  return { ABIL, LIMIT, KINDS, key, rollable, forHeroes, check, speedOf, lineAt, stats, influenceOf, tracked, levelOf, lock, tokenStats, absorb, usePower, castSpell, adjust, forPlayer, sign, mod, clampL };
});
