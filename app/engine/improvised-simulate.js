// How strong a ruling for an improvised action is: worked out for one try against one creature, and put beside what the same
// hero's own attack does to it (docs/improvised-actions.md, "How strong is a ruling?"). Nothing is rolled: every chance of one
// try can be counted exactly. The DM's form shows it while the numbers are chosen; the tests hold it against real dice.
//   hero: { level, prof, mods: { str.. }, bonus(skill, ability), attack?: { name, hit, dice, type, count, crit } }
//   foe:  { name?, ac, saves: { str.. }, skills: { Athletics.. }, takes: { fire: 0.5 } }      what is left out is a plain creature
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory(require("./improvised-actions.js"));
  else root.ImprovisedSimulate = factory(root.ImprovisedActions);
})(typeof self !== "undefined" ? self : this, function (R) {
  "use strict";
  const PLAIN = Object.freeze({ ac: 14, save: 2, skill: 2 }); // a creature nobody has named: armor class 14, +2 on what it resists with
  // every total of an expression such as "2d6+3 + 1d4" or "7", with its chance
  function totals(expr) {
    let out = new Map([[0, 1]]);
    for (const m of String(expr || "").replace(/\s+/g, "").matchAll(/([+-]?)(?:(\d*)d(\d+)|(\d+))/gi)) {
      const sign = m[1] === "-" ? -1 : 1, sides = Number(m[3]) || 0, times = sides ? Math.min(100, Number(m[2] || 1)) : 1;
      for (let i = 0; i < times; i++) {
        const next = new Map(), faces = sides ? Array.from({ length: Math.min(100, sides) }, (_, n) => n + 1) : [Number(m[4])];
        for (const [sum, p] of out) for (const f of faces) next.set(sum + sign * f, (next.get(sum + sign * f) || 0) + p / faces.length);
        out = next;
      }
    }
    return out;
  }
  const mean = (expr, turn = n => n) => { let sum = 0; for (const [n, p] of totals(expr)) sum += p * turn(Math.max(0, n)); return sum; };
  const twice = expr => String(expr || "").replace(/(\d*)d(\d+)/gi, (_, n, s) => `${2 * Number(n || 1)}d${s}`); // a critical hit rolls the dice twice, not what is added
  const critChance = (mode, from = 20) => { const p = (21 - from) / 20; return mode === "adv" ? 1 - (1 - p) ** 2 : mode === "dis" ? p * p : p; };
  // what one attack does on average
  function swing(bonus, dice, ac, { mode = null, crit = 20 } = {}) {
    const sure = critChance(mode, crit), hit = Math.max(R.attackChance(bonus, ac, mode), sure);
    return (hit - sure) * mean(dice) + sure * mean(twice(dice));
  }
  const takes = (foe, type) => { const n = foe && foe.takes && foe.takes[type]; return Number.isFinite(n) ? n : 1; };
  // the hero's own Attack action, all of its attacks
  function ownAttack(hero, foe) {
    const a = hero && hero.attack; if (!a) return null;
    const each = swing(Number(a.hit) || 0, a.dice, (foe && foe.ac) || PLAIN.ac, { crit: a.crit || 20 }) * takes(foe, a.type);
    return { name: a.name, count: a.count || 1, each, all: each * (a.count || 1) };
  }
  // One try. Answers { works, half, fails, harm, self, sets: [{ name, chance, length }] }: chances of 0 to 1, damage on average over all tries.
  function oneTry(action, hero, foe = {}, settings = R.DEFAULTS) {
    const a = action, mode = a.mode === "adv" || a.mode === "dis" ? a.mode : null, level = hero.level || 1, mod = k => Number((hero.mods || {})[k]) || 0;
    const saveOf = k => Number((foe.saves || {})[k] ?? PLAIN.save), dc = R.dcOf(a, settings, 8 + (hero.prof || 2) + mod(a.ability || (["wis", "cha", "int"].includes(a.save) ? "cha" : "dex"))), bonus = a.skill || a.ability ? Number(hero.bonus ? hero.bonus(a.skill, a.ability) : mod(a.ability)) || 0 : 0;
    const vs = a.kind === "contest" ? Math.max(...a.vs.map(s => Number((foe.skills || {})[s] ?? PLAIN.skill))) : 0, ac = foe.ac || PLAIN.ac, swingBonus = mod(a.ability) + (a.trained ? hero.prof || 2 : 0);
    const reach = less => (a.kind === "check" ? R.chance(bonus, dc - less, mode) : R.contestChance(bonus, vs - less, mode));
    const works = a.kind === "check" || a.kind === "contest" ? reach(0) : a.kind === "save" ? 1 - R.chance(saveOf(a.save), dc, null) : a.kind === "attack" ? R.attackChance(swingBonus, ac, mode) : 1;
    const half = settings.nearMiss && a.partial && (a.kind === "check" || a.kind === "contest") ? reach(a.partial.within) - works : 0, fails = Math.max(0, 1 - works - half);
    let harm = 0, self = 0; const sets = new Map();
    const add = (name, chance, length) => { if (chance > 0) { const was = sets.get(name); sets.set(name, { name, chance: (was ? was.chance : 0) + chance, length }); } };
    const count = (list, p) => {
      for (const e of list || []) {
        const me = e.to === "self" || (a.target === "self" && e.to !== "area"), caught = e.to === "area" ? 1 - R.chance(saveOf(a.areaSave || "dex"), a.areaDc || 12, null) : 1;
        if (e.do === "damage") {
          const dice = R.dangerDice(e.dice, level);
          if (a.kind === "attack" && e.to === "target" && list === a.success) { const more = mod(a.ability); if (e === list.find(x => x.do === "damage" && x.to === "target")) harm += swing(swingBonus, dice + (more ? (more > 0 ? "+" : "") + more : ""), ac, { mode }) * takes(foe, e.type); continue; }
          const n = caught * mean(dice) + (e.to === "area" && e.half ? (1 - caught) * mean(dice, x => Math.floor(x / 2)) : 0);
          if (me) self += p * n; else harm += p * n * takes(foe, e.type);
        } else if (e.do === "fall") { const n = p * 3.5 * R.fallDice(e.feet); if (me) self += n; else harm += n * takes(foe, "bludgeoning"); }
        else if (me) continue;
        else if (e.do === "condition") add(e.cond, p * caught, e.cond === "prone" ? "until it gets up" : e.rounds && e.rounds < 100 ? `for ${e.rounds} round${e.rounds > 1 ? "s" : ""}` : "until something ends it");
        else if (e.do === "push") add(`pushed ${e.feet} feet`, p, ""); else if (e.do === "shaky") add("disadvantage on its next attack", p, ""); else if (e.do === "opening") add("advantage on the next attack against it", p, "");
      }
    };
    count(a.success, works); if (half > 0) count(a.partial.effects, half); count(a.failure, fails);
    return { works, half, fails, harm, self, sets: [...sets.values()] };
  }
  // both, side by side. What takes the place of one attack is held against one attack, everything else against the whole Attack action.
  function compare(action, hero, foe, settings) {
    const it = oneTry(action, hero, foe, settings), own = ownAttack(hero, foe), beside = own ? (action.cost === "attack" ? own.each : own.all) : 0;
    return { ...it, own, beside, ratio: it.harm > 0 && beside > 0 ? it.harm / beside : null };
  }
  const num = n => { const r = Math.round(n * 10) / 10; return String(r); }, pct = p => `${Math.round(p * 100)} in 100`;
  // the same in a few plain words. What a condition is worth is for the DM to judge, so it stands beside the damage and is not counted in.
  function words(action, hero, foe, settings) {
    const c = compare(action, hero, foe, settings), out = [], who = foe && foe.name ? foe.name : "a creature with armor class " + ((foe && foe.ac) || PLAIN.ac);
    if (c.harm > 0) out.push(`${num(c.harm)} damage on average against ${who}, misses counted in.`);
    if (c.own && c.beside > 0) {
      const one = action.cost === "attack" || c.own.count === 1, mine = `the hero's own ${c.own.name}${one ? "" : ` (${c.own.count} attacks)`} does ${num(c.beside)}`, r = c.ratio;
      if (r === null) out.push(`It does no damage itself; ${mine}.`);
      else out.push(`${r < 0.4 ? "Much weaker than" : r < 0.8 ? "Weaker than" : r <= 1.25 ? "About as good as" : r <= 2 ? "Stronger than" : "Much stronger than"} an attack: ${mine}.`);
      if (["bonus", "reaction", "movement"].includes(action.cost) && (c.harm > 0 || c.sets.length)) out.push("It comes on top of the attack, because it does not cost the action.");
    }
    for (const s of c.sets) out.push(`${s.name[0].toUpperCase() + s.name.slice(1)}${s.length ? " " + s.length : ""}: ${pct(s.chance)}.`);
    if (c.self > 0) out.push(`It costs the hero ${num(c.self)} hit points on average.`);
    if (c.ratio !== null && c.ratio > 2 && action.repeat === "repeat") out.push("It can be repeated, so players may stop attacking. Once per fight would be safer.");
    return out;
  }
  return { totals, mean, swing, ownAttack, oneTry, compare, words, PLAIN };
});
