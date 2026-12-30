"use strict";
// A monster as a stat block (docs/monster-builder.md): the fields of one entry of app/catalogs/srd-5.1/monsters.json, with the
// text of its traits and actions as printed. This module
//   check(data)       reads one monster's fields and says what is wrong with each, by its path
//   readText(text)    reads stat blocks pasted as text (the layout of the SRD 5.1)
//   readFile(text)    reads a monster file (JSON) or, when it is no JSON, pasted stat blocks
//   gaps(raw, findings)   what could not be read, as boxes a person can fill in or skip; fill(raw, findings, answers) puts the answers in
//   pack(list)        writes monsters as such a file
//   validate(entry)   the findings for one entry of such a file ({ name, data }), for whoever reads the file's envelope
//   compile(data)     makes the creature profile (engine/creature-profiles.js) the tabletop rolls from, and says what stays with the DM
//   markdown(data)    writes the stat block for the creature's note
//   attackRow, attackText   an attack's text as the builder's fields, and back
// Pure: no file, no network, no dice. The server checks with it and the Creator's page previews with the same code.
(function (root, factory) {
  if (typeof module !== "undefined" && module.exports) module.exports = factory(() => require("./creature-profiles.js"), require("./rulesets.js"), () => require("./monster-scaling.js")); else root.MonsterStatblock = factory(() => root.CreatureProfiles, root.Rulesets, () => root.MonsterScaling);
})(typeof globalThis !== "undefined" ? globalThis : this, function (profiles, Rulesets, Scaling) {
  const FORMAT = "diabolic-vtt-homebrew", RULESET = Rulesets.DEFAULT;
  const ABIL = ["str", "dex", "con", "int", "wis", "cha"];
  const ABILITY = { strength: "str", dexterity: "dex", constitution: "con", intelligence: "int", wisdom: "wis", charisma: "cha" };
  const SIZES = ["Tiny", "Small", "Medium", "Large", "Huge", "Gargantuan"];
  const XP = { "0": 10, "1/8": 25, "1/4": 50, "1/2": 100, 1: 200, 2: 450, 3: 700, 4: 1100, 5: 1800, 6: 2300, 7: 2900, 8: 3900, 9: 5000, 10: 5900, 11: 7200, 12: 8400, 13: 10000, 14: 11500, 15: 13000, 16: 15000,
    17: 18000, 18: 20000, 19: 22000, 20: 25000, 21: 33000, 22: 41000, 23: 50000, 24: 62000, 25: 75000, 26: 90000, 27: 105000, 28: 120000, 29: 135000, 30: 155000 };
  const CRS = ["0", "1/8", "1/4", "1/2", ...Array.from({ length: 30 }, (_, i) => String(i + 1))];
  const SECTIONS = ["traits", "actions", "reactions", "legendaryActions"];
  const LIMIT = { monsters: 200, fileChars: 2e6, entries: 30, name: 60, line: 400, text: 4000, profile: 200000, attacks: 12, powerText: 600, note: 300 };
  // the text fields and how long each may be
  const LINES = { type: 60, tags: 80, alignment: 80, class: 60, acNote: 120, hitDice: 40, speed: 120, saves: 120, skills: 300, vulnerabilities: LIMIT.line, resistances: LIMIT.line, immunities: LIMIT.line, conditionImmunities: LIMIT.line, senses: 160, languages: LIMIT.line, legendaryIntro: 1000 };
  const KNOWN = new Set(["id", "name", "page", "size", "ac", "hp", "abilities", "cr", "xp", "classLevel", "source", "scaling", ...Object.keys(LINES), ...SECTIONS]);
  const record = v => v !== null && typeof v === "object" && !Array.isArray(v);
  const sign = n => (n >= 0 ? "+" : "") + n;
  const mod = score => Math.floor((score - 10) / 2);
  const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
  // One line of plain text: quotes and minus signs as a keyboard writes them, no control characters, no angle brackets.
  const clean = v => String(v == null ? "" : v).normalize("NFC").replace(/[\u2018\u2019]/g, "'").replace(/[\u201c\u201d]/g, '"').replace(/[\u2212\u2010\u2011]/g, "-").replace(/\u00ad/g, "").replace(/(\d)\u2013(?=\d)/g, "$1-")
    .replace(/</g, "(").replace(/>/g, ")").replace(/[\s\u0000-\u001f\u007f\u200b\ufeff]+/g, " ").trim();
  const slug = name => clean(name).toLowerCase().normalize("NFD").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 80).replace(/-+$/, "") || "monster";
  const proficiency = cr => { const n = Number(cr); return n >= 1 ? 2 + Math.floor((n - 1) / 4) : 2; }; // a fraction ("1/4") is no number: +2
  // What is wrong with one field: severity "error" (the monster cannot be used) or "warning", a fixed code, and the field ("actions[0].name", "" for all).
  // where in an entry of a monster file a field is, as a JSON Pointer: "actions[0].name" is "/data/actions/0/name"
  const pointer = p => (!p ? "" : p === "name" ? "/name" : "/data/" + p.replace(/[[.]/g, "/").replace(/\]/g, ""));
  const finding = (severity, code, path, message) => ({ severity, code, path, message });

  // ---------- a monster whose numbers grow with the party's level ----------
  // { name, form: "levels", profile }: a whole creature profile, as a campaign keeps in content/monster-profiles. It is carried as it is.
  function checkLevels(raw) {
    const stop = (p, m, code = "BAD_VALUE") => ({ data: null, findings: [finding("error", code, pointer(p), m)] });
    if (raw.form !== "levels") return stop("form", raw.form === "formula" ? "Only the application's own collections may hold a formula monster." : "This version does not know this form of monster.", "FORM_UNSUPPORTED");
    const name = clean(raw.name), p = raw.profile;
    if (!name || !/[a-z]/i.test(name)) return stop("name", "The monster needs a name with at least one letter.", "MISSING");
    if (name.length > LIMIT.name) return stop("name", "The name is longer than " + LIMIT.name + " characters.");
    if (!record(p)) return stop("profile", "The profile is missing.", "MISSING");
    if (clean(p.name) !== name) return stop("profile.name", "The profile's name is not the monster's name.");
    if (JSON.stringify(p).length > LIMIT.profile) return stop("profile", "The profile is over " + LIMIT.profile / 1000 + " KB.");
    let why = ""; if (!profiles().check(p, m => { why = m.replace(/^.*? was left out: /, ""); })) return stop("profile", "The profile cannot be used: " + why.slice(0, 300));
    const { statBlock, ...profile } = p, extra = Object.keys(raw).filter(k => !["id", "name", "form", "profile"].includes(k)), findings = [];
    if (statBlock !== undefined) findings.push(finding("warning", "UNKNOWN_FIELD", pointer("profile.statBlock"), "The stat block inside the profile is not kept: this monster plays by its levels."));
    if (extra.length) findings.push(finding("warning", "UNKNOWN_FIELD", "", "Not kept, because the format has no such field: " + extra.map(k => clean(k).slice(0, 40)).join(", ") + "."));
    return { data: { name, form: "levels", profile }, findings };
  }
  const leveled = p => ({ name: p.name, form: "levels", profile: p }); // a profile file as such a monster

  // ---------- one monster, checked ----------
  // Answers { data, findings }: data holds the known fields alone, or is null when an "error" finding stops the monster.
  function check(raw) {
    const findings = [], err = (p, m, code = "BAD_VALUE") => findings.push(finding("error", code, pointer(p), m)), warn = (p, m, code = "DEFAULT_USED") => findings.push(finding("warning", code, pointer(p), m));
    if (!record(raw)) return { data: null, findings: [finding("error", "BAD_SHAPE", "", "This monster is not an object.")] };
    if (raw.form !== undefined) return checkLevels(raw);
    const out = {}, name = typeof raw.name === "string" ? clean(raw.name) : "";
    if (!name || !/[a-z]/i.test(name)) err("name", "The monster needs a name with at least one letter.", "MISSING");
    else if (name.length > LIMIT.name) err("name", "The name is longer than " + LIMIT.name + " characters.");
    out.name = name;
    const size = cap(clean(raw.size).toLowerCase());
    if (SIZES.includes(size)) out.size = size; else err("size", "The size is one of " + SIZES.join(", ") + ".");
    for (const [k, max] of Object.entries(LINES)) {
      if (raw[k] === undefined || raw[k] === null || raw[k] === "") continue;
      if (typeof raw[k] !== "string") { err(k, "This is not a text."); continue; }
      const v = clean(raw[k]); if (!v) continue;
      if (v.length > max) err(k, "This is longer than " + max + " characters."); else out[k] = v;
    }
    if (!out.type) err("type", "The monster needs a type, like beast or undead.", "MISSING");
    if (!out.speed) { out.speed = "30 ft."; warn("speed", "No speed was given: 30 ft. is used."); }
    const whole = (k, lo, hi, what) => { const n = typeof raw[k] === "string" && raw[k].trim() ? Number(raw[k]) : raw[k]; if (Number.isInteger(n) && n >= lo && n <= hi) out[k] = n; else err(k, what + " is a whole number from " + lo + " to " + hi + "."); };
    whole("ac", 1, 40, "Armor class"); whole("hp", 1, 9999, "Hit points");
    if (out.hitDice && !/^\d{1,3}d\d{1,3}( ?[+-] ?\d{1,4})?$/.test(out.hitDice)) err("hitDice", "Hit dice look like 2d6 or 19d12 + 133.");
    if (!record(raw.abilities)) err("abilities", "The six ability scores are missing.", "MISSING");
    else {
      out.abilities = {};
      for (const k of ABIL) { const n = Number(raw.abilities[k]); if (raw.abilities[k] !== "" && raw.abilities[k] !== null && Number.isInteger(n) && n >= 1 && n <= 30) out.abilities[k] = n; else err("abilities." + k, k.toUpperCase() + " is a whole number from 1 to 30."); }
    }
    // some monsters have a class as a hero has, with its level; most have neither
    if (raw.classLevel !== undefined && raw.classLevel !== null && raw.classLevel !== "") { whole("classLevel", 1, 20, "The level of the class"); if (!out.class) err("class", "A level needs the class it is of.", "MISSING"); }
    if (out.saves && !savesOf(out.saves)) err("saves", "Saving throws look like Dex +6, Con +13.");
    const cr = clean(raw.cr);
    if (!cr) warn("cr", "No challenge rating was given: a proficiency bonus of +2 is used.");
    else if (CRS.includes(cr)) out.cr = cr; else err("cr", "The challenge rating is 0, 1/8, 1/4, 1/2 or 1 to 30.");
    if (raw.xp !== undefined && raw.xp !== null && raw.xp !== "") whole("xp", 0, 1e6, "The experience"); else if (out.cr) out.xp = XP[out.cr];
    for (const s of SECTIONS) {
      if (raw[s] === undefined || raw[s] === null) continue;
      if (!Array.isArray(raw[s])) { err(s, "This is not a list."); continue; }
      if (raw[s].length > LIMIT.entries) { err(s, "There are more than " + LIMIT.entries + " entries."); continue; }
      const list = [];
      raw[s].forEach((e, i) => {
        const at = s + "[" + i + "]", n = record(e) && typeof e.name === "string" ? clean(e.name) : "", t = record(e) && typeof e.text === "string" ? clean(e.text) : "";
        if (!n) return err(at + ".name", "This entry needs a name.", "MISSING");
        if (n.length > 80) return err(at + ".name", "The name is longer than 80 characters.");
        if (!t) return err(at + ".text", n + " has no text.", "MISSING");
        if (t.length > LIMIT.text) return err(at + ".text", n + " is longer than " + LIMIT.text + " characters.");
        list.push({ ...(typeof e.id === "string" && /^[a-z0-9][a-z0-9-]{0,79}$/.test(e.id) ? { id: e.id } : {}), name: n, text: t });
      });
      if (list.length) out[s] = list;
    }
    if (record(raw.source)) {
      const s = {}; for (const [k, max] of [["name", 120], ["license", 120], ["attribution", 600]]) if (typeof raw.source[k] === "string" && clean(raw.source[k])) s[k] = clean(raw.source[k]).slice(0, max);
      if (Object.keys(s).length) out.source = s;
    }
    // how its numbers follow the party's level (engine/monster-scaling.js), read against the attacks and powers it has
    if (raw.scaling !== undefined && raw.scaling !== null && Scaling()) {
      const whole = !findings.some(f => f.severity === "error") && profiles().check({ ...compile(out).profile }), read = Scaling().validate(raw.scaling, whole || undefined);
      for (const f of read.findings) findings.push({ ...f, path: "/data/scaling" + f.path }); if (read.scaling) out.scaling = read.scaling;
    }
    const extra = Object.keys(raw).filter(k => !KNOWN.has(k)).slice(0, 12);
    if (extra.length) warn("", "Not kept, because the format has no such field: " + extra.map(k => clean(k).slice(0, 40)).join(", ") + ".", "UNKNOWN_FIELD");
    return { data: findings.some(f => f.severity === "error") ? null : out, findings };
  }
  // "Dex +6, Con +13" -> { dex: 6, con: 13 }, or null
  function savesOf(text) {
    const out = {};
    for (const part of String(text || "").split(",")) {
      const m = /^\s*(str|dex|con|int|wis|cha)[a-z]*\s*([+-]\s?\d{1,2})\s*$/i.exec(part); if (!m) return null;
      out[m[1].toLowerCase()] = Number(m[2].replace(/\s/g, ""));
    }
    return out;
  }

  // ---------- an attack's text ----------
  const DAMAGE = "(\\d+)(?: \\((\\d+d\\d+(?: ?[+-] ?\\d+)?)\\))? ([a-z]+(?: or [a-z]+)*) damage";
  const HEAD = /^(Melee or Ranged|Melee|Ranged) (Weapon|Spell) Attack: ?([+-]\d+) to hit\b,? ?(.*?) ?Hit: ?(.*)$/i;
  const HIT = new RegExp("^" + DAMAGE + "(?: plus " + DAMAGE + ")?", "i");
  const tight = s => s.replace(/\s/g, "");
  // { mode: "melee" | "ranged" | "both", spell, toHit, reach?, range?, long?, target, damage?, damageType?, extraDamage?, extraType?, after },
  // or null for a text that is no attack. An attack that deals no damage first has no damage, and its words in after.
  function attackRow(text) {
    const m = HEAD.exec(clean(text)); if (!m) return null;
    const mode = /or/i.test(m[1]) ? "both" : m[1].toLowerCase(), reach = /reach (\d+) ?(?:ft\.?|feet)/i.exec(m[4]), range = /ranged? (\d+)(?: ?(?:ft\.?)?\/(\d+))? ?(?:ft\.?|feet)/i.exec(m[4]);
    const target = m[4].replace(/^.*(?:ft\.?|feet),? ?/i, "").replace(/\.$/, "").trim(), hit = HIT.exec(m[5]);
    const out = { mode, spell: /spell/i.test(m[2]), toHit: Number(m[3]), target };
    if (reach) out.reach = Number(reach[1]); if (range) { out.range = Number(range[1]); if (range[2]) out.long = Number(range[2]); }
    if (hit) { out.damage = tight(hit[2] || hit[1]); out.damageType = hit[3].toLowerCase(); if (hit[4]) { out.extraDamage = tight(hit[5] || hit[4]); out.extraType = hit[6].toLowerCase(); } }
    out.after = (hit ? m[5].slice(hit[0].length) : m[5]).replace(/^\. ?/, "").trim();
    return out;
  }
  const spaced = d => tight(d).replace(/([+-])/g, " $1 ");
  function average(dice) {
    const m = /^(\d+)d(\d+)(?:([+-]\d+))?$/.exec(tight(dice)); return m ? Math.max(1, Math.floor(Number(m[1]) * (Number(m[2]) + 1) / 2) + Number(m[3] || 0)) : null;
  }
  const damageText = (dice, type) => { const d = tight(dice), n = average(d); return (n === null ? d : n + " (" + spaced(d) + ")") + " " + type + " damage"; };
  // The text of an attack made of the builder's fields, as the SRD words it.
  function attackText(row) {
    const both = row.mode === "both", reach = "reach " + (row.reach ?? 5) + " ft.", range = "range " + (row.range || 60) + (row.long ? "/" + row.long : "") + " ft.";
    const head = (both ? "Melee or Ranged" : row.mode === "ranged" ? "Ranged" : "Melee") + (row.spell ? " Spell" : " Weapon") + " Attack: " + sign(row.toHit) + " to hit, " +
      (both ? reach + " or " + range : row.mode === "ranged" ? range : reach) + ", " + (clean(row.target) || "one target") + ".";
    const after = clean(row.after), dmg = row.damage ? damageText(row.damage, clean(row.damageType) || "bludgeoning") + (row.extraDamage ? " plus " + damageText(row.extraDamage, clean(row.extraType) || "fire") : "") : "";
    return clean(head + " Hit: " + (dmg ? dmg + (!after ? "." : /^[,;]/.test(after) ? after : /^[(a-z]/.test(after) ? " " + after : ". " + after) : after));
  }

  // ---------- pasted stat blocks ----------
  const SIZE_LINE = new RegExp("^(" + SIZES.join("|") + ")(?:\\s+or\\s+(?:" + SIZES.join("|") + "))?\\s+([a-z][^(,]*?)\\s*(?:\\(([^)]*)\\))?\\s*,\\s*(.+)$", "i");
  const FIELD = [["ac", /^armor class\b\s*:*\s*/i], ["hp", /^hit points\b\s*:*\s*/i], ["speed", /^speed\b\s*:*\s*/i], ["saves", /^saving throws\b\s*:*\s*/i], ["skills", /^skills\b\s*:*\s*/i], ["vulnerabilities", /^damage vulnerabilit(?:ies|y)\b\s*:*\s*/i],
    ["resistances", /^damage resistances?\b\s*:*\s*/i], ["immunities", /^damage immunit(?:ies|y)\b\s*:*\s*/i], ["conditionImmunities", /^condition immunities\b\s*:*\s*/i], ["senses", /^senses\b\s*:*\s*/i], ["languages", /^languages\b\s*:*\s*/i], ["cr", /^challenge(?: rating)?\b\s*:*\s*/i]];
  const HEADING = { traits: "traits", actions: "actions", "bonus actions": "actions", reactions: "reactions", "legendary actions": "legendaryActions" };
  const LAIR = /^(?:lair actions|regional effects|mythic actions)$/i, BONUS = /^\+?\d{1,2}$/, PROFICIENCY = /^proficiency bonus\b\s*:*\s*(?:\+?\d{1,2})?$/i, XP_LINE = /^\(?[\d,]+ ?XP\)?$/i;
  const SMALL = /^(a|an|and|as|at|by|for|from|in|into|of|on|or|the|to|with|per|vs)$/;
  // The name an entry begins with ("Fire Breath (Recharge 5-6)"), or "": its words are capitalized, unlike those of a sentence.
  function entryName(line) {
    const m = /^([^.:!?(]{1,60}(?:\([^)]{1,60}\))?)[.!] ?(?=\S|$)/.exec(line); if (!m) return "";
    const words = m[1].replace(/\([^)]*\)/g, "").trim().split(/[\s/-]+/).filter(Boolean);
    return words.length && words.length <= 8 && /^[A-Z]/.test(words[0]) && words.every((w, i) => /^[A-Z0-9']/.test(w) || (i > 0 && SMALL.test(w))) ? m[1].trim() : "";
  }
  // Answers { monsters: [raw data], findings }: the fields as read, still to be checked.
  function readText(text) {
    const lines = String(text || "").replace(/\t\r[ \u00a0]*/g, " ").replace(/\r\n?/g, "\n").split("\n").filter(l => !/^\s*(?:\{\{.*|\}\}|\\?column|\\?page|:+)\s*$/i.test(l)).map(l => l.replace(/^[\s>]+/, "").replace(/<br\s*\/?>/gi, " ").replace(/^[\s>#|_-]+(?=[A-Za-z*|0-9])/, "").replace(/\*+|_{2,}/g, "").replace(/\|/g, " ")).map(l => clean(l).replace(/-{2,}/g, "-"))
      .filter(l => l && !/^[-:=\s]+$/.test(l) && !/^(?:(?:\d+ )?System Reference Document 5\.1(?: \d+)?|Monsters \([A-Z]\))$/i.test(l));
    // "Small humanoid (goblinoid)," broken before its alignment
    for (let i = 1; i < lines.length - 1; i++) if (/,$/.test(lines[i]) && SIZE_LINE.test(lines[i] + " x")) lines.splice(i, 2, lines[i] + " " + lines[i + 1]);
    const starts = []; lines.forEach((l, i) => { if (i > 0 && SIZE_LINE.test(l) && lines.slice(i + 1, i + 3).some(x => FIELD[0][1].test(x))) starts.push(i - 1); });
    if (!starts.length) return { monsters: [], findings: [finding("error", "NO_MONSTER", "", "No stat block was found. It starts with the name, then a line like \"Small humanoid (goblinoid), neutral evil\", then Armor Class.")] };
    const findings = starts[0] > 0 ? [finding("warning", "TEXT_SKIPPED", "", "The text above the first stat block was passed over.")] : [], lairs = [];
    const monsters = starts.map((s, i) => readBlock(lines.slice(s, starts[i + 1]), lairs));
    if (lairs.length) findings.push(finding("warning", "TEXT_SKIPPED", "", "Lair actions, regional effects and mythic actions are not taken, a monster here has no place for them: " + lairs.slice(0, 8).join(", ") + (lairs.length > 8 ? " and " + (lairs.length - 8) + " more" : "") + "."));
    return { monsters, findings };
  }
  // A line and the next one: a word broken at its hyphen ("disease-" "curing") is joined again.
  const join = (a, b) => (/[a-z0-9]-$/i.test(a) && /^[a-z]/.test(b) ? a + b : (a + " " + b).trim());
  function readBlock(lines, lairs = []) {
    while (lines.length > 2 && !FIELD[0][1].test(lines[2])) lines = [lines[0], join(lines[1], lines[2]), ...lines.slice(3)]; // a kind line of two lines
    const kind = SIZE_LINE.exec(lines[1]), out = { name: lines[0], size: cap(kind[1].toLowerCase()), type: kind[2].trim(), alignment: kind[4].trim() }; if (kind[3]) out.tags = kind[3];
    let i = 2, last = null; const scores = [], head = {};
    for (; i < lines.length; i++) { // the top: fields by their names, the ability table, and lines that carry on the one before
      const l = lines[i], f = FIELD.find(x => x[1].test(l));
      if (HEADING[l.toLowerCase()] || LAIR.test(l)) break;
      if (PROFICIENCY.test(l)) { if (BONUS.test(lines[i + 1] || "")) i++; continue; } // the table counts it from the challenge
      if (f && head[f[0]] === undefined) { head[f[0]] = l.replace(f[1], ""); last = f[0]; continue; }
      if (scores.length < 6 && /^(?:(?:STR|DEX|CON|INT|WIS|CHA)\b ?)+/i.test(l) || last === "scores" && scores.length < 6) {
        for (const m of l.matchAll(/(\d{1,2})(?: ?\( ?[+-]? ?\d+ ?\))?/g)) if (scores.length < 6) scores.push(Number(m[1])); last = "scores"; continue;
      }
      if (head.cr) { if (/\(/.test(head.cr) || !XP_LINE.test(l)) break; head.cr += " (" + l.replace(/[()]/g, "") + ")"; continue; }
      if (last === "cr" && !/^[\d/]+\b/.test(l)) break;
      if (last && last !== "scores") head[last] = join(head[last], l); else break;
    }
    const ac = /^(\d+)\s*(?:\((.*)\))?(.*)$/.exec(head.ac || ""), hp = /^(\d+)\s*(?:\(([^)]*)\))?/.exec(head.hp || ""), cr = /^([\d/]+)\s*(?:\(([\d,]+) ?XP\b)?/i.exec(head.cr || "");
    if (ac) { out.ac = Number(ac[1]); const note = ac[2] || ac[3].trim(); if (note) out.acNote = note; }
    if (hp) { out.hp = Number(hp[1]); if (hp[2]) out.hitDice = hp[2]; }
    if (cr) { out.cr = cr[1]; if (cr[2]) out.xp = Number(cr[2].replace(/,/g, "")); }
    for (const k of ["speed", "saves", "skills", "vulnerabilities", "resistances", "immunities", "conditionImmunities", "senses", "languages"]) if (head[k]) out[k] = head[k];
    if (scores.length === 6) out.abilities = Object.fromEntries(ABIL.map((k, n) => [k, scores[n]]));
    let section = "traits", entry = null, bonus = false, cut = false;
    for (; i < lines.length; i++) {
      const l = lines[i], to = HEADING[l.toLowerCase()];
      if (to) { section = to; entry = null; cut = false; bonus = /^bonus/i.test(l); continue; }
      if (LAIR.test(l)) { cut = true; if (!lairs.includes(out.name)) lairs.push(out.name); } if (cut) continue;
      // an entry ends with its sentence; a list of spells ends without a full stop
      const ended = !entry || /[.!?:)"']$/.test(entry.text) || /\bspells\b[^.]*:/i.test(entry.text), name = ended ? entryName(l) : "";
      if (name) { entry = { name: bonus && !/bonus action/i.test(name) ? name + " (Bonus Action)" : name, text: l.slice(l.indexOf(name) + name.length + 1).trim() }; (out[section] = out[section] || []).push(entry); }
      else if (entry) entry.text = join(entry.text, l);
      else if (section === "legendaryActions") out.legendaryIntro = join(out.legendaryIntro || "", l);
      else { entry = { name: "Description", text: l }; (out[section] = out[section] || []).push(entry); }
    }
    return out;
  }

  // ---------- what could not be read ----------
  // One box for each spot a person can put right: { path, label, help, box: "text" | "long" | "number" | "choice", options?, value, skip, optional? }.
  // path is the finding's own, value what was read there, and skip the sentence that says what happens when the box is left empty. After those come,
  // marked optional, the other standard fields of a 2014 stat block that are empty: many monsters have no use for them.
  const TITLES = { traits: "trait", actions: "action", reactions: "reaction", legendaryActions: "legendary action" };
  const ABILITY_NAMES = { str: "Strength", dex: "Dexterity", con: "Constitution", int: "Intelligence", wis: "Wisdom", cha: "Charisma" };
  // path of a plain field -> [label, help, box, stand-in ("" leaves it out), options]
  const SPOTS = {
    name: ["Name", "What is it called?", "text", "Unnamed monster"], size: ["Size", "", "choice", "Medium", SIZES], type: ["Kind of creature", "For example: beast, undead, dragon", "text", "creature"],
    ac: ["Armor class", "A number from 1 to 40", "number", "10"], hp: ["Hit points", "A number from 1 to 9999", "number", "10"], speed: ["Speed", "For example: 30 ft., fly 60 ft.", "text", "30 ft."],
    cr: ["Challenge rating", "How hard it is to beat", "choice", "", CRS], xp: ["Experience points", "A number", "number", ""], hitDice: ["Hit dice", "For example: 2d6 or 19d12 + 133", "text", ""], saves: ["Saving throws", "For example: Dex +6, Con +13", "text", ""],
    tags: ["Tags", "For example: goblinoid", "text", ""], alignment: ["Alignment", "For example: neutral evil", "text", ""], acNote: ["Armor", "For example: natural armor", "text", ""], skills: ["Skills", "For example: Stealth +6", "text", ""],
    senses: ["Senses", "For example: darkvision 60 ft.", "text", ""], languages: ["Languages", "For example: Common", "text", ""], vulnerabilities: ["Vulnerable to", "For example: fire", "text", ""], resistances: ["Resists", "For example: cold", "text", ""],
    immunities: ["Immune to damage", "For example: poison", "text", ""], conditionImmunities: ["Immune to conditions", "For example: charmed", "text", ""], legendaryIntro: ["Legendary actions, the first lines", "", "long", ""] };
  const STANDARD = ["alignment", "tags", "acNote", "hitDice", "saves", "skills", "vulnerabilities", "resistances", "immunities", "conditionImmunities", "senses", "languages"];
  const segments = path => path.split("/").slice(path.startsWith("/data/") ? 2 : 1);
  function gaps(raw, findings) {
    if (!record(raw) || raw.form !== undefined) return [];
    const out = [], shown = v => (typeof v === "string" || typeof v === "number" ? clean(v) : "");
    const plain = (path, k) => { const [label, help, box, stand, options] = SPOTS[k]; out.push({ path, label, help, box, ...(options ? { options: options.slice() } : {}), value: shown(raw[k]), skip: k === "cr" ? "it is left open, and the bonus for skills and saves is +2" : stand ? stand + " is used" : "it is left out" }); };
    const score = k => out.push({ path: "/data/abilities/" + k, label: ABILITY_NAMES[k], help: "A number from 1 to 30", box: "number", value: record(raw.abilities) ? shown(raw.abilities[k]) : "", skip: "10 is used" });
    for (const f of findings) {
      const [k, i, part] = segments(f.path || "");
      if (k === "abilities") { if (i) score(i); else ABIL.forEach(score); }
      else if (SECTIONS.includes(k) && part) {
        const e = Array.isArray(raw[k]) && record(raw[k][i]) ? raw[k][i] : {}, name = shown(e.name), text = shown(e.text), what = TITLES[k];
        if (part === "name") out.push({ path: f.path, label: "Name of the " + what, help: text ? "It says: " + text.slice(0, 120) : "", box: "text", value: name, skip: "this " + what + " is left out" });
        else out.push({ path: f.path, label: "What “" + name.slice(0, 80) + "” does", help: "", box: "long", value: text, skip: "this " + what + " is left out" });
      } else if (Object.hasOwn(SPOTS, k) && i === undefined) plain(f.path, k);
    }
    const asked = new Set(out.map(g => g.path)), add = path => { if (!asked.has(path)) out[out.length - 1].optional = true; };
    for (const k of STANDARD) if (!asked.has("/data/" + k) && !shown(raw[k]) && (raw[k] ?? "") === "") { plain("/data/" + k, k); add("/data/" + k); }
    if (!asked.has("/data/actions") && !(Array.isArray(raw.actions) && raw.actions.length)) { out.push({ path: "/data/actions", label: "What it can do on its turn", help: "One line for each, with its name first. For example: Bite. Melee Weapon Attack: +4 to hit, reach 5 ft., one target. Hit: 5 (1d6 + 2) piercing damage.", box: "long", value: "", skip: "it has no actions" }); add("/data/actions"); }
    return out;
  }
  // lines as a person types them, "Bite. What it does." -> entries; a line that does not begin with a name carries on the one before
  function entriesOf(text) {
    const out = [];
    for (const l of String(text || "").split(/\n/).map(clean).filter(Boolean)) { const name = entryName(l); if (name) out.push({ name, text: l.slice(name.length + 1).trim() || name }); else if (out.length) out[out.length - 1].text += " " + l; else out.push({ name: "Action", text: l }); }
    return out;
  }
  // The monster with the answers in it: answers is { path: text }, an empty or missing one is a spot that was skipped. Answers { raw, skipped }: the
  // fields, to be checked again, and one sentence for each skipped spot, for the person and the DM's notes.
  function fill(raw, findings, answers) {
    const out = structuredClone(raw), skipped = [], drop = new Set();
    for (const g of gaps(raw, findings)) {
      if (g.path === "/data/actions") { const list = entriesOf(record(answers) ? answers[g.path] : ""); if (list.length) out.actions = list; continue; }
      const given = clean(record(answers) && Object.hasOwn(answers, g.path) ? answers[g.path] : ""), [k, i, part] = segments(g.path);
      if (!given && g.optional) continue;
      if (!given) skipped.push(g.label + ": " + g.skip + ".");
      if (k === "abilities") { if (!record(out.abilities)) out.abilities = {}; out.abilities[i] = given || 10; }
      else if (part) { if (!given) drop.add(k + "/" + i); else { if (!record(out[k][i])) out[k][i] = {}; out[k][i][part] = given; } }
      else if (given || SPOTS[k][3]) out[k] = given || SPOTS[k][3];
      else delete out[k];
    }
    for (const s of SECTIONS) if (Array.isArray(out[s])) out[s] = out[s].filter((_, i) => !drop.has(s + "/" + i));
    return { raw: out, skipped };
  }

  // ---------- files ----------
  // A monster file: this app's homebrew file ({ format, schemaVersion: 1, ruleset, entries: [{ kind: "monster", id, name, data }] }), one monster's
  // fields, or a list of them. Anything that is no JSON is read as pasted stat blocks. Answers { monsters: [{ data, findings, name }], skipped, findings }.
  function readFile(text) {
    const s = String(text || "").replace(/^\ufeff/, "").trim(), stop = m => ({ monsters: [], skipped: [], findings: [finding("error", "FORMAT_UNSUPPORTED", "", m)] });
    if (!s) return stop("There is nothing to read.");
    if (s.startsWith("%PDF-")) return stop("This is a PDF, which cannot be read here. Open it, select the monster's text, copy it, and paste it in the box.");
    if (s.length > LIMIT.fileChars) return stop("The file is over " + LIMIT.fileChars / 1e6 + " MB.");
    let list = [], skipped = [], findings = [];
    if (/^(?:\[|\{(?!\{))/.test(s)) {
      let v; try { v = JSON.parse(s); } catch (e) { return stop("The file looks like JSON but cannot be read: " + clean(e.message).slice(0, 160)); }
      if (Array.isArray(v)) list = v;
      else if (v.format !== undefined) {
        if (v.format !== FORMAT) return stop("This file's format is " + clean(v.format).slice(0, 60) + ", which cannot be read here.");
        if (v.schemaVersion !== 1) return stop("This file was made for another version of the format (" + clean(v.schemaVersion).slice(0, 20) + ").");
        if (!Rulesets.fromAnySpelling(v.ruleset)) return stop("This file is for the rules " + (clean(v.ruleset).slice(0, 40) || "it does not name") + "; only " + RULESET + " is supported.");
        if (!Array.isArray(v.entries)) return stop("The file has no list of entries.");
        for (const e of v.entries) if (record(e) && (e.kind === "monster" || e.kind === "creature")) list.push({ ...(record(e.data) ? e.data : {}), name: e.name }); else skipped.push(clean(record(e) ? (e.name || e.id || "an entry") + " (" + (e.kind || "no kind") + ")" : "an entry").slice(0, 100));
      } else if (v.version === 1 && Array.isArray(v.statLines)) list = [leveled(v)]; // a file of a campaign's content/monster-profiles
      else if (v.baseAttributes !== undefined && v.size === undefined) return stop("This is one of the application's own profiles, which hold formulas and no stat block. It cannot be brought in.");
      else if (v.name !== undefined) list = [v];
      else return stop("This JSON holds no monster in a form that can be read here.");
    } else { const r = readText(s); list = r.monsters; findings = r.findings; }
    if (list.length > LIMIT.monsters) return stop("A file may hold up to " + LIMIT.monsters + " monsters; this one has " + list.length + ".");
    if (!list.length && !findings.length) findings.push(finding("error", "NO_MONSTER", "", "The file holds no monster."));
    return { monsters: list.map((x, i) => ({ name: (record(x) && clean(x.name).slice(0, 80)) || "Monster " + (i + 1), raw: x, ...check(x) })), skipped, findings };
  }
  const validate = entry => check(record(entry) && record(entry.data) ? { ...entry.data, name: entry.name } : null).findings;
  // Ids that belong to the application or name no collection: a campaign called "Winter Wonderland" exports as "my-winter-wonderland".
  const RESERVED = ["srd-5-1", "halloween-haunted-mansion", "winter-wonderland", "campaign", "custom", "system", "core"];
  const cut = (text, max) => text.slice(0, max).replace(/-+$/, "");
  const sourceId = text => { const s = cut(slug(text), 77); return RESERVED.includes(s) ? "my-" + s : s; };
  function pack(list, { id = "my-monsters", author = "" } = {}) {
    const used = new Set();
    return { format: FORMAT, schemaVersion: 1, source: { id: sourceId(id), ...(clean(author) ? { author: clean(author) } : {}), sharing: "private" }, packVersion: "1.0.0", ruleset: RULESET,
      entries: list.map(d => { let k = cut(slug(d.name), 60), n = 1; const base = cut(k, 56); while (used.has(k)) k = base + "-" + ++n; used.add(k); const { name, ...data } = d; return { kind: "monster", id: k, name, data }; }) };
  }

  // ---------- the profile the tabletop plays ----------
  const TYPE_WORDS = "acid|bludgeoning|cold|fire|force|lightning|necrotic|piercing|poison|psychic|radiant|slashing|thunder";
  const NUMBER = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8 };
  // "cold; bludgeoning, piercing, and slashing from nonmagical attacks" -> what the table applies by itself (["cold"]) and, in
  // one piece and without commas, what depends on the attack, which it must not read as three plain damage types.
  function defenseList(text) {
    const out = [], byHand = [];
    for (const part of String(text || "").split(";").map(s => s.trim()).filter(Boolean)) {
      if (/\b(from|that|with|by|while|made)\b/i.test(part)) { const v = "only some attacks: " + part.replace(/,? and /g, " and ").replace(/, /g, " / "); out.push(v.slice(0, 160)); byHand.push(part); }
      else out.push(...part.split(/,\s*(?:and\s+)?|\s+and\s+/).map(s => s.trim()).filter(Boolean));
    }
    return { list: out, byHand };
  }
  const areaOf = t => { const m = /(\d+)-foot(?:-radius)?[ -](cone|cube|line|radius|sphere|cylinder)/i.exec(t) || /(\d+)-foot-(radius)/i.exec(t); if (m) return m[1] + "-ft " + m[2].toLowerCase(); const l = /(\d+)[ -]f(?:ee|oo)t(?: long)? line|line that is (\d+) feet/i.exec(t); return l ? (l[1] || l[2]) + "-ft line" : ""; };
  const shorten = (s, n, tail) => (s.length <= n ? s : s.slice(0, n - tail.length).replace(/\s+\S*$/, "") + tail);
  // data: what check() answered. Answers { profile, support: [{ section, name, plays }], byHand: [text] }; plays is "attack" (a button rolls to hit and
  // damage), "save" (a button with its DC and damage) or "text" (read, and applied by the DM).
  function compile(data) {
    if (data.form === "levels") return { profile: data.profile, byHand: [], support: [...data.profile.attacks.map(a => ({ section: "actions", name: a.name, plays: "attack" })),
      ...(data.profile.powers || []).map(p => ({ section: "actions", name: p.name, plays: p.save || p.attack ? "save" : "text" }))] };
    const pb = proficiency(data.cr), abil = data.abilities, support = [], byHand = [], attacks = [], powers = [], names = new Set(), pnames = new Set();
    const saves = { ...Object.fromEntries(ABIL.map(k => [k, mod(abil[k])])), ...(savesOf(data.saves) || {}) };
    const unique = (set, name) => { const base = name.slice(0, 60).trim(); let v = base, n = 1; while (set.has(v.toLowerCase())) { n++; v = base.slice(0, 56) + " " + n; } set.add(v.toLowerCase()); return v; };
    let toHit = null, dc = null, perAction = 1, resist = 0;
    const power = (section, e) => {
      const limited = /\((?:[^)]*?)(\d+)\/(day|turn)/i.exec(e.name), recharge = /\(recharge (\d)/i.exec(e.name), text = e.text;
      const w = { name: unique(pnames, e.name), ...(e.id ? { id: e.id } : {}), kind: { traits: "passive", actions: "action", reactions: "reaction", legendaryActions: "legendary" }[section], text: shorten(text, LIMIT.powerText, " ... (the rest is on its page)") };
      if (limited) { w.uses = Math.min(20, Math.max(1, Number(limited[1]))); w.per = limited[2].toLowerCase(); }
      else if (recharge) { w.uses = 1; w.per = "encounter"; if (Number(recharge[1]) >= 2 && Number(recharge[1]) <= 6) w.recharge = Number(recharge[1]); }
      const save = section !== "traits" && /DC (\d+) (Strength|Dexterity|Constitution|Intelligence|Wisdom|Charisma) saving throw/i.exec(text);
      if (save) {
        w.save = ABILITY[save[2].toLowerCase()]; w.dc = Math.min(40, Math.max(1, Number(save[1]))); if (dc === null) dc = w.dc;
        const d = new RegExp("saving throw(?:[^.]*?|\\. (?:On a failed save|On a failure|If it fails)\\b[^.]*?)\\b(?:taking|takes?) (\\d+)(?: \\((\\d+d\\d+(?: ?[+-] ?\\d+)?)\\))? (" + TYPE_WORDS + ") damage", "i").exec(text);
        if (d) { w.fixedDamage = tight(d[2] || d[1]); w.damageType = d[3].toLowerCase(); w.onSave = /half as much|half (?:the |that )?(?:[a-z]+ )?damage/i.test(text) ? "half" : "none"; }
        const area = areaOf(text), within = /within (\d+) (?:feet|ft)/i.exec(text); if (area || within) w.range = area || within[1] + " ft";
        if (!area && !/\beach\b/i.test(text)) w.targets = 1;
      }
      powers.push(w); support.push({ section, name: e.name, plays: save ? "save" : "text" });
    };
    for (const section of SECTIONS) for (const e of data[section] || []) {
      if (section === "actions" && /^multiattack\b/i.test(e.name)) {
        const m = new RegExp("\\bmakes? (?:up to |either )?(" + Object.keys(NUMBER).join("|") + ")\\b[^.]*?\\battacks?\\b", "i").exec(e.text); // "makes three attacks", "makes two claw attacks"
        if (m) perAction = Math.min(6, NUMBER[m[1].toLowerCase()]);
        if (!m) byHand.push("Multiattack: the number of attacks was not clear, so one an action is used.");
        else if (NUMBER[m[1].toLowerCase()] > 6) byHand.push("Multiattack: the table makes 6 attacks an action at most.");
        powers.push({ name: unique(pnames, "Multiattack"), kind: "passive", text: shorten(e.text, LIMIT.powerText, " ... (the rest is on its page)") });
        support.push({ section, name: e.name, plays: m ? "attack" : "text" }); continue;
      }
      if (section === "traits") { const r = /^legendary resistance \((\d+)\/day/i.exec(e.name); if (r) resist = Math.min(10, Number(r[1])); }
      const row = section === "actions" ? attackRow(e.text) : null;
      if (!row || !row.damage || attacks.length + (row.mode === "both" ? 2 : 1) > LIMIT.attacks) { power(section, e); continue; }
      if (toHit === null) toHit = Math.min(30, Math.max(-5, row.toHit));
      const one = (kind, name) => {
        const a = { name: unique(names, name), ...(e.id ? { id: kind === "ranged" && row.mode === "both" ? e.id.slice(0, 73) + "-thrown" : e.id } : {}), kind, [kind === "melee" ? "reach" : "range"]: Math.min(1000, Math.max(1, (kind === "melee" ? row.reach : row.range) || (kind === "melee" ? 5 : 60))), damageType: row.damageType.slice(0, 40), fixedDamage: row.damage };
        if (row.extraDamage) { a.extraFixed = row.extraDamage; a.extraType = row.extraType.slice(0, 40); }
        const bonus = Math.min(10, Math.max(-10, row.toHit - toHit)); if (bonus) a.bonus = bonus;
        const note = [kind === "ranged" && row.long ? "Disadvantage beyond " + row.range + " ft., to " + row.long + " ft. at most." : "", cap(row.after.replace(/^[,;] ?(?:and )?/, ""))].filter(Boolean).join(" ");
        if (note) a.note = shorten(note, LIMIT.note, " ... (see its page)");
        attacks.push(a);
      };
      if (row.mode === "both") { one("melee", e.name); one("ranged", e.name.slice(0, 51) + " (thrown)"); } else one(row.mode, e.name);
      support.push({ section, name: e.name, plays: "attack" });
      if (row.after) byHand.push(e.name + ": after a hit, " + shorten(row.after.replace(/^[,;] ?(?:and )?/, ""), 140, " ..."));
    }
    const spell = (data.traits || []).map(t => /spell save DC (\d+)/i.exec(t.text)).find(Boolean); if (spell && dc === null) dc = Number(spell[1]);
    const line = { levels: "1-20", pb, hp: data.hp, ac: data.ac, attack: toHit === null ? Math.min(30, pb + Math.max(mod(abil.str), mod(abil.dex))) : toHit, attacksPerAction: perAction, saves };
    if (dc !== null) line.dc = Math.min(40, Math.max(1, dc));
    if ((data.legendaryActions || []).length) { const n = /take (\d+) legendary actions?/i.exec(data.legendaryIntro || ""); line.legendaryActions = n ? Math.min(10, Number(n[1])) : 3; }
    if (resist) line.legendaryResistance = resist;
    const defenses = {};
    for (const [from, to] of [["vulnerabilities", "vulnerabilities"], ["resistances", "resistances"], ["immunities", "damageImmunities"], ["conditionImmunities", "conditionImmunities"]]) {
      const d = defenseList(data[from]); defenses[to] = d.list.slice(0, 12); for (const x of d.byHand) byHand.push(cap(from === "immunities" ? "damage immunities" : from) + " that depend on the attack: " + x + ".");
    }
    const profile = { version: 1, name: data.name, type: typeLine(data).slice(0, 120), speed: data.speed, ...(data.senses ? { senses: data.senses } : {}), abilities: { ...abil }, defenses, attacks, ...(powers.length ? { powers } : {}), statLines: [line],
      notes: [["Challenge", data.cr && data.cr + " (" + (data.xp ?? XP[data.cr]) + " XP)"], ["Skills", data.skills], ["Languages", data.languages]].filter(x => x[1]).map(x => (x[0] + ": " + x[1]).slice(0, 400)) };
    if (!profile.notes.length) delete profile.notes;
    if (data.scaling) profile.scaling = data.scaling;
    return { profile, support, byHand };
  }
  const typeLine = d => d.size + " " + d.type + (d.tags ? " (" + d.tags + ")" : "") + (d.alignment ? ", " + d.alignment : "");

  // ---------- the note ----------
  function markdown(d) {
    const out = ["*" + typeLine(d) + "*", "", "- **Armor Class** " + d.ac + (d.acNote ? " (" + d.acNote + ")" : ""), "- **Hit Points** " + d.hp + (d.hitDice ? " (" + d.hitDice + ")" : ""), "- **Speed** " + d.speed, "",
      "| " + ABIL.map(k => k.toUpperCase()).join(" | ") + " |", "|" + ABIL.map(() => "---").join("|") + "|", "| " + ABIL.map(k => d.abilities[k] + " (" + sign(mod(d.abilities[k])) + ")").join(" | ") + " |", ""];
    for (const [k, title] of [["saves", "Saving Throws"], ["skills", "Skills"], ["vulnerabilities", "Damage Vulnerabilities"], ["resistances", "Damage Resistances"], ["immunities", "Damage Immunities"], ["conditionImmunities", "Condition Immunities"], ["senses", "Senses"], ["languages", "Languages"]]) if (d[k]) out.push("- **" + title + "** " + d[k]);
    if (d.cr) out.push("- **Challenge** " + d.cr + " (" + (d.xp ?? XP[d.cr]) + " XP)");
    for (const [k, title] of [["traits", ""], ["actions", "Actions"], ["reactions", "Reactions"], ["legendaryActions", "Legendary Actions"]]) {
      if (!(d[k] || []).length) continue;
      if (title) out.push("", "## " + title); if (k === "legendaryActions" && d.legendaryIntro) out.push("", d.legendaryIntro);
      for (const e of d[k]) out.push("", "**" + e.name + ".** " + e.text);
    }
    if (d.source) out.push("", "*" + (d.source.attribution || ["Source: " + (d.source.name || "not named"), d.source.license].filter(Boolean).join(", ") + ".") + "*");
    return out.join("\n");
  }
  return Object.freeze({ FORMAT, RULESET, ABIL, SIZES, CRS, XP, SECTIONS, LIMIT, clean, slug, pointer, proficiency, check, savesOf, attackRow, attackText, average, readText, readFile, entriesOf, gaps, fill, pack, validate, leveled, compile, markdown, typeLine });
});
