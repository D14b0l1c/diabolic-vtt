"use strict";
// Diabolic VTT - what a hero's own features do to a saving throw forced on them (2014): advantage, extra proficiency,
// immunity to a condition and what is left of the damage. Pure: no I/O, no dice.
const Conditions = require("./conditions-2014.js");
const has = (derived, id) => ((derived && derived.features) || []).find(f => f.id === id) || null;
const chosen = (derived, id, pick) => { const f = has(derived, id); return !!f && JSON.stringify(f.choices || []).includes(pick); };
const level = (derived, cls) => (((derived && derived.classes) || []).find(c => c.id === cls) || {}).level || 0;

// Whether a condition cannot be put on this hero at all. ctx: { raging, boons: [immune lists], courage, devotion, source }
function immune(derived, cond, ctx = {}) {
  if ((ctx.boons || []).includes(cond)) return true;
  if (ctx.raging && has(derived, "mindless-rage") && (cond === "charmed" || cond === "frightened")) return true;
  if (cond === "poisoned" && (has(derived, "purity-of-body") || has(derived, "natures-ward"))) return true;
  if (cond === "frightened" && ctx.courage) return true;
  if (cond === "charmed" && ctx.devotion) return true;
  if ((cond === "charmed" || cond === "frightened") && has(derived, "natures-ward") && /fairy|fey|sprite|nymph|elemental/i.test(String(ctx.source || ""))) return true;
  return false;
}
// Why the save is rolled with advantage ([] when it is not). move: { abil, cond, magic, type }. ctx.saveAdvCond: the
// conditions a lasting help gives advantage against.
function advantages(derived, move, ctx = {}) {
  const why = [], cond = move.cond, mind = ["int", "wis", "cha"].includes(move.abil);
  if (move.abil === "dex" && has(derived, "danger-sense") && !(ctx.conds || []).some(c => c === "blinded" || c === "deafened" || c === "incapacitated") && !Conditions.doing(ctx.conds, "no-actions").length) why.push("Danger Sense");
  if (move.magic && mind && has(derived, "gnome-cunning")) why.push("Gnome Cunning");
  if (cond === "frightened" && has(derived, "brave")) why.push("Brave");
  if (cond === "charmed" && has(derived, "fey-ancestry")) why.push("Fey Ancestry");
  if ((cond === "poisoned" || move.type === "poison") && has(derived, "dwarven-resilience")) why.push("Dwarven Resilience");
  if (cond === "frightened" && chosen(derived, "defensive-tactics", "steel-will")) why.push("Steel Will");
  if (move.abil === "str" && ctx.raging) why.push("rage");
  if ((ctx.saveAdv || []).includes("all") || (ctx.saveAdv || []).includes(move.abil)) why.push("magic help");
  if (cond && (ctx.saveAdvCond || []).includes(cond)) why.push("a lasting power");
  return why;
}
// What is added to the sheet's own save bonus by a feature the sheet's number does not hold.
function bonus(derived, move, ctx = {}) {
  const prof = (derived && derived.proficiencyBonus) || 2;
  const trained = ((derived && derived.saves && derived.saves[move.abil]) || {}).proficient === true;
  const gains = !trained && (has(derived, "diamond-soul") || (move.abil === "wis" && has(derived, "slippery-mind")));
  return (gains ? prof : 0) + (ctx.aura || 0);
}
// The damage left of `amount` after a save. Evasion: none on a success and half on a failure, for half-damage Dex saves.
function evasion(derived) {
  return !!has(derived, "evasion") || chosen(derived, "superior-hunters-defense", "evasion");
}
function left(derived, move, made, amount) {
  if (move.abil === "dex" && move.half && evasion(derived)) return made ? 0 : Math.floor(amount / 2);
  return made ? (move.half ? Math.floor(amount / 2) : 0) : amount;
}
// Resistance from the hero's people, spells and features to this damage type.
function resists(derived, type, ctx = {}) {
  const t = String(type || "").toLowerCase(), boon = ctx.resist || [];
  if (boon.includes("all") || boon.includes(t)) return true;
  if (ctx.raging && /bludgeoning|piercing|slashing/.test(t)) return true;
  return said(derived && derived.resistances, t);
}
const said = (list, t) => (Array.isArray(list) ? list : []).some(x => String(x).toLowerCase() === t);
// What is left of damage of this type: none for the immune, half for the resistant, twice for the vulnerable (2014: resistance first).
function taken(derived, type, amount, ctx = {}) {
  const t = String(type || "").toLowerCase();
  if (said(derived && derived.immunities, t)) return 0;
  const n = resists(derived, type, ctx) ? Math.floor(amount / 2) : amount;
  return said(derived && derived.vulnerabilities, t) ? n * 2 : n;
}
module.exports = Object.freeze({ has, chosen, level, immune, advantages, bonus, evasion, left, resists, taken });
