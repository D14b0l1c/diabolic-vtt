"use strict";
// A hand-filled or quick-built sheet (no build record) that changes level or classes: what follows for the numbers it stores.
// Rules numbers are from the SRD 5.1 (CC BY 4.0, see LICENSE-SRD.md): hit points per level and the proficiency bonus.
//   Hit point maximum: moved by the difference between what the class list gives before and after (multiclass-2014 baseMaxHp:
//     the full die at level 1, then the average, Constitution on every level, at least 1 a level). The difference is added to
//     the stored maximum, so anything typed by hand on top of it stays.
//   Current hit points: raised by the same amount when the maximum rises (a hero at 0 stays at 0); only brought down to the
//     maximum when it falls.
//   Attack bonuses: only the lines the quick builder wrote, and only while the stored bonus is still the proficiency bonus of the
//     old level plus the ability modifier. A number somebody typed is never touched.
// The proficiency bonus itself, the spell save DC and the spell attack are not stored on such a sheet: every screen works them
// out from the level. Pure: no I/O, no clock, no randomness.
const { baseMaxHp } = require("./multiclass-2014");
const { CLASSES } = require("./character-build");
const ClassText = require("../client/class-text.js");

const NAMES = CLASSES.map(c => c[0].toUpperCase() + c.slice(1));
// The attack lines of the quick builder's starting kits (client/player.js KITS) and the ability each one uses; "cast" is the
// sheet's spellcasting ability. A test keeps this in step with the kits.
const KIT_ATTACKS = Object.freeze({ "Greataxe": "str", "Rapier": "dex", "Mace": "str", "Scimitar": "dex", "Longsword": "str", "Unarmed strike": "dex",
  "Shortsword": "dex", "Longbow": "dex", "Shortbow": "dex", "Fire Bolt (spell)": "cast", "Dagger": "dex", "Eldritch Blast (spell)": "cast", "Quarterstaff": "str" });
// The armour of each starting kit: [base, the most Dexterity adds, shield and the like, a second ability that counts].
const KIT_AC = Object.freeze({ barbarian: [10, 9, 0, "con"], bard: [11, 9, 0], cleric: [14, 2, 2], druid: [11, 9, 2], fighter: [16, 0, 2], monk: [10, 9, 0, "wis"],
  paladin: [16, 0, 2], ranger: [14, 2, 0], rogue: [11, 9, 0], sorcerer: [13, 9, 0], warlock: [11, 9, 0], wizard: [10, 9, 0] });
// The skills each starting kit is proficient in: the class's own count from its own list, and the two of the kit's background.
const KIT_SKILLS = Object.freeze({ barbarian: ["Athletics", "Perception"], bard: ["Perception", "Performance", "Persuasion"], cleric: ["Medicine", "Persuasion"], druid: ["Nature", "Perception"],
  fighter: ["Athletics", "Perception"], monk: ["Acrobatics", "Stealth"], paladin: ["Athletics", "Persuasion"], ranger: ["Perception", "Stealth", "Survival"],
  rogue: ["Stealth", "Perception", "Acrobatics", "Sleight of Hand"], sorcerer: ["Arcana", "Persuasion"], warlock: ["Arcana", "Deception"], wizard: ["Arcana", "Investigation"] });
const KIT_BACKGROUND = Object.freeze({ name: "Acolyte", skills: Object.freeze(["Insight", "Religion"]) });
// the line the quick builder used to write when it left the skills to the player
const SKILLS_TODO = /^To finish your hero: pick \d+ skills you are good at \(tap the dot next to a skill\)\.[ \t]*\n?/m;
const SKILLS_DONE = "Skills: the filled dots on your sheet are picked for you. Tap a dot to change one.";
// The Armor Class a kit's armour gives at these ability scores; null for a class without a kit.
function kitAc(classId, abil) {
  const k = Object.hasOwn(KIT_AC, classId) ? KIT_AC[classId] : null;
  return k ? k[0] + Math.min(k[1], mod((abil || {}).dex)) + k[2] + (k[3] ? mod((abil || {})[k[3]]) : 0) : null;
}
// The ability an attack line uses, told from its name: a kit's line, a damage cantrip, a bow, a light blade, any other weapon.
// "cast": the sheet's spellcasting ability. null: the name tells nothing.
function attackAbility(row, sheet) {
  const name = String((row && row.name) ?? ""), plain = squash(name.replace(/\s*\([^)]*\)\s*$/, "")), abil = (sheet && sheet.abil) || {};
  if (Object.hasOwn(KIT_ATTACKS, name)) return KIT_ATTACKS[name];
  if (Object.hasOwn(CANTRIP_DIE, plain) || plain === "eldritch blast") return "cast";
  if (/bow|sling|dart|blowgun/.test(plain)) return "dex";
  if (/rapier|dagger|shortsword|scimitar|whip/.test(plain)) return mod(abil.dex) > mod(abil.str) ? "dex" : "str";
  return /sword|axe|mace|hammer|club|staff|spear|maul|flail|glaive|halberd|pike|lance|morningstar|trident|sickle|javelin|unarmed/.test(plain) ? "str" : null;
}
const isRanged = row => /bow|sling|dart|blowgun/.test(squash(row && row.name));
// the kits' weapons that are held in one hand
const oneHanded = row => ["Longsword", "Mace", "Scimitar", "Rapier", "Shortsword", "Dagger"].includes(row && row.name);
// A damage text whose modifier is what the old ability gave ("1d8+2 slashing"), with what the new one gives. extra: bonuses
// that may stand on top of it (a fighting style). Anything else was typed by hand and comes back as it is.
function moveDamage(dmg, from, to, extra = [0], bare = true) {
  const m = /^(\s*\d*d\d+)\s*([+-]\s*\d+)?(?![\dd])(.*)$/i.exec(String(dmg ?? ""));
  if (!m || /^\s*[+-]/.test(m[3]) || (!m[2] && !bare)) return dmg;
  const had = m[2] ? Number(m[2].replace(/\s/g, "")) : 0, off = extra.find(o => had === from + o);
  if (off === undefined) return dmg;
  return m[1] + (to + off ? signed(to + off) : "") + m[3];
}
// A quick-made hero saved before its numbers were kept whole, put right in place. Answers what was done, in words.
//   damage   a kit's weapon line whose attack bonus is exactly what the sheet gives now (so the game keeps it) and whose
//            damage is still the kit's own die with a smaller modifier: the modifier of the ability as it is now
//   skills   no skill chosen and the builder's "To finish your hero" line still there: the kit's skills, and the line goes;
//            skills chosen: only the line goes
// A line somebody typed (another name, another bonus, other dice) is never touched.
// Only a sheet that still carries the old quick maker's own "To finish your hero" line is such a hero, and only once: the
// sheet then says so (repaired: 1) and is never looked at again. Any other sheet is a hand-filled one whose numbers are its
// player's: a hero that wears other armour, an off-hand blade with no modifier, a spell row typed with other dice.
function repair(sheet) {
  const done = [];
  if (!sheet || typeof sheet !== "object" || sheet.build || sheet.role) return done;
  if (sheet.repaired || typeof sheet.features !== "string" || !SKILLS_TODO.test(sheet.features)) return done;
  sheet.repaired = 1;
  const rows = rowsOf(sheet), abil = sheet.abil || {}, prof = proficiency(sheet.level);
  for (const a of Array.isArray(sheet.attacks) ? sheet.attacks : []) {
    const key = a && Object.hasOwn(KIT_ATTACKS, a.name) ? KIT_ATTACKS[a.name] : null;
    if (!key || key === "cast" || Number(a.hit) !== prof + mod(abil[key]) || typeof a.dmg !== "string") continue;
    const m = /^(1d\d+)([+-]\d+)?( [a-z]+)?$/.exec(a.dmg), had = m ? Number(m[2] || 0) : 0, want = mod(abil[key]);
    if (!m || had >= want) continue;
    a.dmg = m[1] + (want ? signed(want) : "") + (m[3] || "");
    done.push(a.name + ": damage " + a.dmg);
  }
  // Armor Class of a quick-made hero (every attack row is its kit's own) that stayed behind while Dexterity and the like
  // grew: put at what the kit's armour gives now, with the Defense style's 1. Never lowered; armour typed higher is kept.
  const first = rows && rows[0] ? rows[0].classId : null, growth = sheet.growth && typeof sheet.growth === "object" ? sheet.growth : {};
  const kitRows = Array.isArray(sheet.attacks) && sheet.attacks.length > 0 && sheet.attacks.every(a => a && Object.hasOwn(KIT_ATTACKS, a.name));
  if (first && kitRows && rows.length === 1 && Number.isFinite(Number(sheet.ac)) && (first !== "sorcerer" || (growth.subclasses || {}).sorcerer === "draconic-bloodline")) {
    const styles = Object.values(growth.options && typeof growth.options === "object" ? growth.options : {}).flatMap(o => (o && Array.isArray(o["fighting-style"]) ? o["fighting-style"] : []));
    // only a number that is the kit's own: what the kit's armour gave at lower scores (leather, no armour), or, for armour
    // that takes nothing from the scores, exactly the kit's number, to which the Defense style's 1 is added
    const lower = Object.fromEntries(Object.entries(abil).map(([k, v]) => [k, (Number(v) || 10) - 6])), kitNow = kitAc(first, abil), kitLow = kitAc(first, lower);
    const want = kitNow + (styles.includes("defense") ? 1 : 0), had = Number(sheet.ac);
    if (had < want && (kitLow < kitNow ? had >= kitLow - (first === "sorcerer" ? 3 : 0) : had === kitNow)) { sheet.ac = want; done.push("Armor Class " + had + " → " + want); } // (a sorcerer's kit once began at 10)
  }
  // a damage cantrip rolls the dice of the hero's whole level: a row left with another level's dice is put right
  const dice = cantripDice(Number(sheet.level) || 1);
  for (const a of Array.isArray(sheet.attacks) ? sheet.attacks : []) {
    // (a name with a note of its own in brackets, other than the maker's "(spell)", was typed by the player)
    const die = a && CANTRIP_DIE[squash(String(a.name ?? "").replace(/\s*\(spell\)\s*$/i, ""))], m = die && typeof a.dmg === "string" ? new RegExp("^\\s*([1-4])d" + die + "\\b").exec(a.dmg) : null;
    if (!m || Number(m[1]) === dice) continue;
    a.dmg = a.dmg.replace(m[0], dice + "d" + die);
    done.push(a.name + ": " + dice + "d" + die + " at level " + (Number(sheet.level) || 1));
  }
  if (typeof sheet.features === "string" && SKILLS_TODO.test(sheet.features)) {
    const chosen = Object.values(sheet.skills && typeof sheet.skills === "object" ? sheet.skills : {}).some(v => Number(v) > 0);
    const kit = rows && rows[0] && Object.hasOwn(KIT_SKILLS, rows[0].classId) ? [...KIT_SKILLS[rows[0].classId], ...KIT_BACKGROUND.skills] : null;
    if (!chosen && kit) { sheet.skills = Object.fromEntries(kit.map(n => [n, 1])); done.push("Skills: " + kit.join(", ")); }
    if (chosen || kit) sheet.features = sheet.features.replace(SKILLS_TODO, chosen ? "" : SKILLS_DONE + "\n").trimEnd();
  }
  return done;
}
// The die of each SRD damage cantrip. A character's level gives the number of dice (Eldritch Blast gains beams instead).
const CANTRIP_DIE = Object.freeze({ "acid splash": 6, "chill touch": 8, "fire bolt": 10, "poison spray": 12, "produce flame": 8,
  "ray of frost": 8, "sacred flame": 8, "shocking grasp": 8, "vicious mockery": 4 });
const cantripDice = level => (level >= 17 ? 4 : level >= 11 ? 3 : level >= 5 ? 2 : 1);
// Only dice that are the single die of the spell, or what the old level gave, follow the level: anything else was typed by hand.
function scaleCantrips(attacks, from, to) {
  const want = cantripDice(to);
  for (const a of attacks) {
    const die = a && CANTRIP_DIE[squash(String(a.name ?? "").replace(/\s*\([^)]*\)\s*$/, ""))];
    if (!die || typeof a.dmg !== "string") continue;
    a.dmg = a.dmg.replace(new RegExp("\\b(\\d)d" + die + "\\b"), (all, n) => (Number(n) === 1 || Number(n) === cantripDice(from) ? want + "d" + die : all));
  }
}
const mod = score => Math.floor(((Number.isFinite(Number(score)) ? Number(score) : 10) - 10) / 2);
const proficiency = level => 2 + Math.floor((Math.min(20, Math.max(1, Number(level) || 1)) - 1) / 4);
const signed = n => (n >= 0 ? "+" : "") + n;
const squash = t => String(t ?? "").replace(/\s+/g, " ").trim().toLowerCase();

// The class list of a sheet: its own list, or its class text when that reads as classes and levels. null when it cannot be told.
function rowsOf(sheet) {
  if (!sheet) return null;
  if (Array.isArray(sheet.classes) && sheet.classes.length) return sheet.classes.map(c => ({ classId: c.classId, level: c.level }));
  const rows = ClassText.parse(sheet.cls, sheet.level, NAMES);
  if (rows) return rows;
  // A class line that reads as classes and levels, with numbers that add up to less than the sheet's level: levels were given
  // since and the line was left as its player typed it ("Cleric 2 (Life) / Druid 2 (Circle of the Moon)" at level 6). The
  // levels the line does not count belong to its first class, as they did when they were given.
  const level = Number(sheet.level);
  for (let sum = Number.isInteger(level) ? Math.min(20, level) - 1 : 0; sum >= 1; sum--) {
    const read = ClassText.parse(sheet.cls, sum, NAMES);
    if (read) { read[0].level += level - sum; return read; }
  }
  return null;
}
const history = rows => rows.flatMap(r => Array.from({ length: r.level }, () => ({ classId: r.classId })));
const constitution = sheet => Math.min(30, Math.max(1, Math.round(Number((sheet.abil || {}).con)) || 10));
// The hit point maximum the class list gives at that Constitution: the rule the quick builder uses when it makes a hero.
function hpFor(rows, con) { return baseMaxHp(history(rows), con); }

// `before`: the sheet as it was. `after`: the same sheet with its new level (and class list, when it has one); it is changed in
// place. Returns what happened: { from, to, hpMaxFrom, hpMaxTo, hpFrom, hpTo, proficiencyFrom, proficiency, attacks, hpKnown }.
function relevel(before, after) {
  const from = Number(before.level) || 1, to = Number(after.level) || 1, con = constitution(after);
  const oldRows = rowsOf(before);
  let newRows = Array.isArray(after.classes) && after.classes.length ? rowsOf(after) : null;
  // no class list: the levels gained or lost belong to the first class of the class text
  if (!newRows && oldRows && to - from + oldRows[0].level >= 1) newRows = oldRows.map((r, i) => ({ ...r, level: r.level + (i === 0 ? to - from : 0) }));
  let delta = null;
  if (oldRows && newRows) delta = hpFor(newRows, con) - hpFor(oldRows, con);
  else if (newRows && to >= from) { // the old class text could not be read: the levels gained are the last ones of the new list
    const all = history(newRows);
    delta = to === from ? 0 : baseMaxHp(all, con) - baseMaxHp(all.slice(0, from), con);
  } else if (!newRows) { // neither can be read: the hit dice text may still name the one die
    const m = /^\s*(\d{1,2})\s*d\s*(6|8|10|12)\s*$/i.exec(String(before.hitDice ?? ""));
    if (m && Number(m[1]) === from) delta = (to - from) * Math.max(1, Number(m[2]) / 2 + 1 + mod(con));
    if (to === from) delta = 0;
  }
  // Draconic Resilience: one more hit point for each sorcerer level of a hero whose growth names the bloodline
  const sorcerer = rows => ((rows || []).find(r => r.classId === "sorcerer") || {}).level || 0;
  if (delta !== null && oldRows && newRows && ((after.growth || {}).subclasses || {}).sorcerer === "draconic-bloodline") delta += sorcerer(newRows) - sorcerer(oldRows);
  const out = { from, to, hpMaxFrom: before.hpMax, hpMaxTo: before.hpMax, hpFrom: before.hp, hpTo: before.hp, proficiencyFrom: proficiency(from),
    proficiency: proficiency(to), attacks: 0, hpKnown: delta !== null };
  if (delta) {
    const max = Math.min(999, Math.max(1, (Number(before.hpMax) || 1) + delta)), gained = max - (Number(before.hpMax) || 1);
    after.hpMax = max;
    if (Number.isFinite(Number(before.hp))) after.hp = gained > 0 ? (before.hp > 0 ? before.hp + gained : before.hp) : Math.min(before.hp, max);
    out.hpMaxTo = after.hpMax; out.hpTo = after.hp;
  }
  // a sheet without a class list keeps its own text: follow it only where it still says what the old level gave
  if (!(Array.isArray(after.classes) && after.classes.length) && oldRows && newRows) {
    const dice = rows => { const by = {}; for (const e of history(rows)) { const d = hpDie(e.classId); by[d] = (by[d] || 0) + 1; }
      return Object.entries(by).sort((a, b) => Number(b[0]) - Number(a[0])).map(([d, n]) => n + "d" + d).join(" + "); };
    if (squash(after.hitDice) === squash(dice(oldRows))) after.hitDice = dice(newRows);
    if (squash(after.cls) === squash(ClassText.label(oldRows, NAMES))) after.cls = ClassText.label(newRows, NAMES);
    else if (typeof after.cls === "string") {
      // a line with words of its own beside the classes (a path in brackets): only the number beside a class that grew moves
      for (const [i, r] of oldRows.entries()) {
        const to = (newRows[i] || {}).level;
        if (!to || to === r.level || (newRows[i] || {}).classId !== r.classId) continue;
        after.cls = after.cls.replace(new RegExp("\\b(" + r.classId + ")( ?)" + r.level + "(?!\\d)", "i"), (all, name, gap) => name + gap + to);
      }
    }
  }
  if (to !== from && Array.isArray(after.attacks)) scaleCantrips(after.attacks, from, to);
  if (out.proficiency !== out.proficiencyFrom && Array.isArray(after.attacks)) {
    for (const a of after.attacks) {
      const uses = a && Object.hasOwn(KIT_ATTACKS, a.name) ? KIT_ATTACKS[a.name] : null, key = uses === "cast" ? after.spellAbil : uses;
      if (!key || !Number.isFinite(Number(a.hit))) continue;
      const m = mod((after.abil || {})[key]);
      if (Number(a.hit) === out.proficiencyFrom + m) { a.hit = out.proficiency + m; out.attacks++; }
    }
  }
  return out;
}
// the hit die of a class, read from the one table (multiclass-2014): a level 1 character with Constitution 10 has exactly that
function hpDie(classId) { return baseMaxHp([{ classId }], 10); }

// "Test Hero A is now level 3: HP 12 → 28, proficiency +2"
function note(name, r) {
  const hp = r.hpKnown === false ? "HP not changed (the class is not one the sheet knows: set the maximum by hand)" : `HP ${r.hpMaxFrom} → ${r.hpMaxTo}`;
  return `${name} is now level ${r.to}: ${hp}, proficiency ${signed(r.proficiency)}`;
}

module.exports = { KIT_ATTACKS, KIT_AC, KIT_SKILLS, KIT_BACKGROUND, SKILLS_DONE, NAMES, proficiency, rowsOf, hpFor, relevel, note, kitAc, attackAbility, isRanged, oneHanded, moveDamage, repair };
