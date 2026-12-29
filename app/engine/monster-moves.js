"use strict";
// Diabolic VTT - the things a monster does that a hero answers with a saving throw, read from its profile so that a monster's
// turn can use them without anybody choosing. Pure: no I/O, no dice.
const { areaOfWords } = require("./spell-areas.js");
// A move: { name, abil, dc, dice, type, half, cond, area, range, once, magic, shape }: shape is the cone or the line it says it has (engine/spell-areas.js)
const ABIL = { strength: "str", dexterity: "dex", constitution: "con", intelligence: "int", wisdom: "wis", charisma: "cha" };
const CONDS = ["prone", "restrained", "blinded", "frightened", "paralyzed", "poisoned", "stunned", "incapacitated", "charmed"];
const TYPES = ["acid", "bludgeoning", "cold", "fire", "force", "lightning", "necrotic", "piercing", "poison", "psychic", "radiant", "slashing", "thunder"];
const feet = (text, fallback) => { const m = /(\d+)(?:-ft| ft)/i.exec(String(text || "")); return m ? Number(m[1]) : fallback; };
// "a 30-ft cone", "60 ft line": only one that says its length
const shapeOf = text => { const m = /\d+[ -]?(?:foot|feet|ft\.?)?[ -]*(?:long )?(?:cone|line)\b/i.exec(String(text || "")), shape = m && areaOfWords(m[0], ""); return shape && shape.size >= 10 ? { shape } : {}; };
const condOf = text => CONDS.find(c => new RegExp("\\b" + c + "\\b", "i").test(text)) || "";

// A profile without structured powers: its ability descriptions, where H is half the monster's level.
function fromDescription(a, L, dc) {
  const text = String(a.description || ""), save = /(Strength|Dexterity|Constitution|Intelligence|Wisdom|Charisma) sav/i.exec(text);
  // on its own turn only: auras, hit riders and reactions have their own moments and are not chosen as a move
  if (!save || a.level > L || (a.kind !== "action" && a.kind !== "bonus action") || /^\s*(move up to|while mounted)/i.test(text)) return null;
  const H = Math.ceil(L / 2), d = /(\d?)H d(\d+)(?:\s+([a-z]+))?/i.exec(text);
  const type = d && TYPES.includes(String(d[3] || "").toLowerCase()) ? d[3].toLowerCase() : TYPES.find(t => new RegExp("\\b" + t + "\\b", "i").test(text)) || "";
  return { name: a.name, abil: ABIL[save[1].toLowerCase()], dc, dice: d ? (Number(d[1]) || 1) * H + "d" + d[2] : "", type, half: /half/i.test(text), cond: condOf(text),
    area: /enemies|creatures|radius|line\b|cone/i.test(text), range: feet(text, 30), once: /once per|recharge/i.test(text), magic: /psychic|necrotic|charm|curse|glare|gaze|spell|magic/i.test(a.name + " " + text), ...shapeOf(text) };
}
// A structured power of a campaign's own profile, at the monster's level (stats: CreatureProfiles.stats).
function fromPower(w) {
  if (!w.save || (w.kind && w.kind !== "action" && w.kind !== "bonus action")) return null;
  const words = [w.text, w.counter].filter(Boolean).join(" ");
  return { name: w.name, abil: w.save, dc: w.dc || 12, dice: w.expr || "", type: TYPES.find(t => new RegExp("\\b" + t + "\\b", "i").test(w.damageType || "")) || "", half: w.onSave === "half",
    cond: condOf(words), area: /radius|line|cone|area|each/i.test(String(w.range || "") + " " + words), range: feet(w.range, 30), once: !!w.uses, magic: true, ...shapeOf(String(w.range || "") + " " + words), ...(w.targets ? { targets: w.targets } : {}) };
}
module.exports = Object.freeze({ fromDescription, fromPower, condOf });
