"use strict";
// Diabolic VTT - how many of a monster come (docs/monster-scaling.md). Independent of the monster's own numbers: the same rule fits any monster.
//   { schemaVersion: 1, spawn: { mode: "dice" | "fixed", count?, dice?: { count, sides }, rollPer?: "hero" | "group", divisor?, divide?: "total" | "each", rounding?: "floor" | "ceil" | "round",
//     bonus?, minimum?, maximum?: { type: "none" | "fixed" | "perHero", count, levels?: { "5": 6, "11-20": 8 } } } }
// The dice are added up, then divided, rounded, and held between the minimum and the maximum; with divide "each" every die is divided and
// rounded by itself before they are added. A maximum may be another one from a level on, and one per hero may be a part of a monster: 1.5 for
// five heroes is 7.5, which is rounded up to 8.
// most: a difficulty's limit, so many per hero (engine/monster-scaling.js PRESETS). A rule's own maximum, and an exact number, go before it.
// Pure: the dice come from the caller, roll(n) = 1 to n.
(function (root, factory) {
  if (typeof module !== "undefined" && module.exports) module.exports = factory(); else root.EncounterSpawn = factory();
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  const SCHEMA = 1, MOST = 40, SIDES = [2, 3, 4, 6, 8, 10, 12, 20, 100];
  const record = v => v !== null && typeof v === "object" && !Array.isArray(v), whole = (v, lo, hi) => Number.isInteger(v) && v >= lo && v <= hi;
  const ROUND = { floor: Math.floor, ceil: Math.ceil, round: Math.round }, KNOWN = { fixed: ["mode", "count", "minimum", "maximum"], dice: ["mode", "dice", "rollPer", "divisor", "divide", "rounding", "bonus", "minimum", "maximum"] };
  function validate(raw) {
    const findings = [], err = (path, message, code = "BAD_VALUE") => { findings.push({ severity: "error", code, path, message }); }, done = spawn => ({ spawn: findings.some(f => f.severity === "error") ? null : spawn, findings });
    if (!record(raw) || !record(raw.spawn)) { err("", "A spawn rule is { schemaVersion: 1, spawn: { ... } }.", "BAD_SHAPE"); return done(null); }
    if (raw.schemaVersion !== SCHEMA) { err("/schemaVersion", "The schemaVersion of a spawn rule is " + SCHEMA + ".", "FORMAT_UNSUPPORTED"); return done(null); }
    const s = raw.spawn, out = { mode: s.mode }, p = "/spawn/";
    if (!Object.hasOwn(KNOWN, String(s.mode))) { err(p + "mode", "The mode is dice or fixed."); return done(null); }
    for (const k of Object.keys(s)) if (!KNOWN[s.mode].includes(k)) findings.push({ severity: "warning", code: "UNKNOWN_FIELD", path: p + k.slice(0, 40), message: "Not kept: a rule of this kind has no such field." });
    if (s.mode === "fixed") { if (whole(s.count, 0, MOST)) out.count = s.count; else err(p + "count", "How many is a whole number from 0 to " + MOST + "."); }
    else {
      if (record(s.dice) && whole(s.dice.count, 1, 20) && SIDES.includes(s.dice.sides)) out.dice = { count: s.dice.count, sides: s.dice.sides }; else err(p + "dice", "Write the dice like 1d4: 1 to 20 dice with " + SIDES.join(", ").replace(/, (\d+)$/, " or $1") + " sides.");
      if (["hero", "group"].includes(s.rollPer ?? "group")) out.rollPer = s.rollPer ?? "group"; else err(p + "rollPer", "The dice are rolled per hero or per group.");
      if (whole(s.divisor ?? 1, 1, 10)) out.divisor = s.divisor ?? 1; else err(p + "divisor", "The divisor is a whole number from 1 to 10.");
      if (["total", "each"].includes(s.divide ?? "total")) { if (s.divide === "each") out.divide = "each"; } else err(p + "divide", "What is divided is the total or each die.");
      if (Object.hasOwn(ROUND, String(s.rounding ?? "floor"))) out.rounding = s.rounding ?? "floor"; else err(p + "rounding", "Rounding is floor, ceil or round.");
      if (whole(s.bonus ?? 0, -20, 20)) { if (s.bonus) out.bonus = s.bonus; } else err(p + "bonus", "The bonus is a whole number from -20 to 20.");
    }
    if (whole(s.minimum ?? 0, 0, MOST)) out.minimum = s.minimum ?? 0; else err(p + "minimum", "The minimum is a whole number from 0 to " + MOST + ".");
    const m = s.maximum ?? { type: "none" };
    if (!record(m) || !["none", "fixed", "perHero"].includes(m.type)) err(p + "maximum", "The maximum is of the type none, fixed or perHero.");
    else if (m.type === "none") out.maximum = { type: "none" };
    else {
      const limit = m.type === "perHero" ? perHero : v => whole(v, 1, MOST), says = m.type === "perHero" ? "a number per hero from 0.25 to 20, like 1.5" : "a whole number from 1 to " + MOST;
      if (!limit(m.count)) err(p + "maximum/count", "The most that may come is " + says + ".");
      out.maximum = { type: m.type, count: m.count };
      if (m.levels !== undefined) {
        const rows = record(m.levels) ? Object.entries(m.levels) : null; if (!rows || rows.length > 20 || !rows.every(([k, v]) => span(k) && limit(v))) err(p + "maximum/levels", "These are the most that may come by level, like { \"5\": 6 }."); else out.maximum.levels = { ...m.levels };
      }
    }
    return done({ schemaVersion: SCHEMA, spawn: out });
  }
  const span = k => { const m = /^(\d{1,2})(?:-(\d{1,2}))?$/.exec(k); if (!m) return null; const a = Number(m[1]), b = Number(m[2] || a); return a >= 1 && b <= 20 && a <= b ? [a, b] : null; };
  // the most that may come: the last level written carries on until the next, as in a scaling profile
  const perHero = v => typeof v === "number" && v >= 0.25 && v <= 20 && Number.isInteger(v * 100), forAll = (n, heroes) => Math.max(1, Math.min(MOST, Math.ceil(Number((n * heroes).toFixed(4)))));
  function most(rule, heroes, level, by) {
    const m = rule.maximum; if (!m || m.type === "none") return by && rule.mode === "dice" ? forAll(by, heroes) : MOST;
    const row = Object.entries(m.levels || {}).map(([k, v]) => [span(k)[0], v]).filter(([from]) => from <= level).sort((a, b) => a[0] - b[0]).pop(), n = row ? row[1] : m.count;
    return m.type === "perHero" ? forAll(n, heroes) : Math.min(MOST, n);
  }
  // the most this rule lets come, for a hero who gets there later (server.js encounterJoin)
  const limit = ({ spawn: rule }, { heroes, level = 1, most: by }) => (rule.mode === "fixed" ? Math.min(rule.count, most(rule, heroes, level)) : most(rule, party(heroes), level, by));
  const party = v => Math.min(12, Math.max(1, Math.floor(Number(v)) || 1));
  // times: a difficulty's number for how many come. A rule for exactly so many is what its maker wants and is not multiplied; the most
  // that may come holds for every difficulty.
  const one = (rule, v) => (rule.divide === "each" ? ROUND[rule.rounding](v / rule.divisor) : v); // what a die counts for
  function settle(rule, total, { heroes, level, times = 1, most: by }) {
    let n = rule.mode === "fixed" ? rule.count : (rule.divide === "each" ? total : ROUND[rule.rounding](total / rule.divisor)) + (rule.bonus || 0);
    if (rule.mode === "dice") n = Math.round(n * times);
    return Math.max(0, Math.min(most(rule, heroes, level, by), Math.max(rule.minimum, n)));
  }
  const diceIn = (rule, heroes) => (rule.mode === "fixed" ? 0 : rule.dice.count * (rule.rollPer === "hero" ? heroes : 1));
  // { count, rolls, total }: how many come this time
  function roll({ spawn: rule }, { heroes, level = 1, times = 1, most }, die) {
    heroes = party(heroes); const rolls = Array.from({ length: diceIn(rule, heroes) }, () => die(rule.dice.sides)), total = rolls.reduce((a, b) => a + one(rule, b), 0);
    return { count: settle(rule, total, { heroes, level, times, most }), rolls, total };
  }
  // { minimum, average, maximum, chances: [[count, chance]] }, worked out exactly
  function preview({ spawn: rule }, { heroes, level = 1, times = 1, most }) {
    heroes = party(heroes); let sums = new Map([[0, 1]]); const n = diceIn(rule, heroes);
    for (let i = 0; i < n; i++) { const next = new Map(); for (const [s, c] of sums) for (let f = 1; f <= rule.dice.sides; f++) { const v = s + one(rule, f); next.set(v, (next.get(v) || 0) + c / rule.dice.sides); } sums = next; }
    const by = new Map(); for (const [s, c] of sums) { const k = settle(rule, s, { heroes, level, times, most }); by.set(k, (by.get(k) || 0) + c); }
    const chances = [...by].sort((a, b) => a[0] - b[0]);
    return { minimum: chances[0][0], maximum: chances[chances.length - 1][0], average: chances.reduce((a, [k, c]) => a + k * c, 0), chances };
  }
  // The rule in words: "1d4 per hero, halved (rounded down), at least 1, at most 1 per hero"
  function words({ spawn: r }) {
    const cap = r.maximum || { type: "none" }, out = [r.mode === "fixed" ? "exactly " + r.count : r.dice.count + "d" + r.dice.sides + " per " + r.rollPer];
    if (r.mode === "dice" && r.divisor > 1) out.push((r.divide === "each" ? "each " : "") + (r.divisor === 2 ? "halved" : "divided by " + r.divisor) + " (rounded " + ({ floor: "down", ceil: "up", round: "to the nearest" })[r.rounding] + ")");
    if (r.bonus) out.push((r.bonus > 0 ? "plus " : "minus ") + Math.abs(r.bonus)); if (r.minimum) out.push("at least " + r.minimum); if (cap.type !== "none") out.push("at most " + cap.count + (cap.type === "perHero" ? " per hero" : "") + (cap.levels ? " (more by level)" : ""));
    return out.join(", ");
  }
  return Object.freeze({ SCHEMA, MOST, SIDES, validate, roll, preview, words, forAll, limit });
});
