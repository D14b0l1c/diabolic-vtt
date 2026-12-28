"use strict";
// The SRD 5.1 (2014) conditions as rules: what a creature's conditions do to the d20 rolls the tabletop makes and to its speed.
// Pure functions over a list of condition names as a token carries them ("poisoned", "exhaustion 3"); nothing is stored here,
// so taking a condition off a token takes away everything it did. Rules data: SRD 5.1, CC BY 4.0 (LICENSE-SRD.md).
// Effects that depend on something the tabletop does not know (who frightened or charmed a creature, whether a check needs
// sight or hearing, who can see an invisible creature) are applied where the rule is plain and described in RULES below.

const ABILITIES = ["str", "dex", "con", "int", "wis", "cha"];
const KINDS = ["attack", "check", "save", "initiative", "death-save"];
// conditions that include incapacitated (PHB appendix A)
const INCAPACITATING = ["incapacitated", "paralyzed", "petrified", "stunned", "unconscious"];
const SPEED_ZERO = ["grappled", "restrained", "paralyzed", "petrified", "stunned", "unconscious"];
const AUTO_FAIL_STR_DEX = ["paralyzed", "petrified", "stunned", "unconscious"];
// attacks against a creature with one of these have advantage
const TARGET_ADVANTAGE = ["blinded", "paralyzed", "petrified", "restrained", "stunned", "unconscious"];
// a hit from within 5 feet is a critical hit
const TARGET_CRITICAL = ["paralyzed", "unconscious"];

// What each condition does here, in plain words (for documentation and the DM's reference).
const RULES = {
  blinded: "Its attack rolls have disadvantage; attack rolls against it have advantage. Checks that need sight are the DM's call.",
  charmed: "No roll change here: it cannot attack its charmer and the charmer has advantage on social checks, which the DM applies.",
  deafened: "No roll change here: checks that need hearing fail, which the DM applies.",
  frightened: "Disadvantage on ability checks and attack rolls (while the source of its fear is in sight: the DM removes the condition otherwise).",
  grappled: "Speed 0.",
  incapacitated: "Cannot take actions: a player's attack roll is refused.",
  invisible: "Its attack rolls have advantage; attack rolls against it have disadvantage.",
  paralyzed: "Incapacitated, speed 0, fails Strength and Dexterity saves; attacks against it have advantage and a hit from within 5 feet is a critical hit.",
  petrified: "Incapacitated, speed 0, fails Strength and Dexterity saves; attacks against it have advantage.",
  poisoned: "Disadvantage on attack rolls and ability checks.",
  prone: "Its attack rolls have disadvantage; attacks against it have advantage from within 5 feet and disadvantage from farther away.",
  restrained: "Speed 0; its attack rolls and Dexterity saves have disadvantage; attacks against it have advantage.",
  stunned: "Incapacitated, speed 0, fails Strength and Dexterity saves; attacks against it have advantage.",
  unconscious: "Incapacitated, speed 0, fails Strength and Dexterity saves, and counts as prone; attacks against it have advantage and a hit from within 5 feet is a critical hit.",
  exhaustion: "1: disadvantage on ability checks. 2: speed halved. 3: disadvantage on attack rolls and saving throws. 4: hit point maximum halved (the DM's). 5: speed 0. 6: death (the DM's). Each level includes the ones below it."
};

// ----- conditions of one's own -----
// A homebrew collection may have conditions. One is on a token as its whole key ("hb-tar:condition:tar-soaked"), and what it does is chosen from
// a fixed list (engine/homebrew-fields.js DOES), each a thing the conditions above do already. Whoever has the definitions says how to find
// one: provide(key => ({ name, does: [...] }) or null). Without that, and for a key nobody knows, it is a label and does nothing.
// What a roll says of it is its name.
let find = () => null;
const provide = fn => { find = typeof fn === "function" ? fn : () => null; };
function ownOf(list) {
  const out = [];
  for (const key of list) if (key.startsWith("hb-")) { const c = find(key); if (c && Array.isArray(c.does)) out.push({ name: String(c.name), does: c.does }); }
  return out;
}
// The conditions of one's own in a list that do this, by name.
const doing = (conds, ...codes) => read(conds).own(...codes);

// { has(name), exhaustion: 0..6 } from a token's list; anything unknown is ignored
function read(conds) {
  const list = Array.isArray(conds) ? conds.filter(c => typeof c === "string") : [];
  let exhaustion = 0;
  for (const c of list) { const m = /^exhaustion ([1-6])$/.exec(c); if (m) exhaustion = Math.max(exhaustion, Number(m[1])); }
  const set = new Set(list), mine = ownOf(set);
  return { has: c => set.has(c), any: cs => cs.find(c => set.has(c)) || null, all: cs => cs.filter(c => set.has(c)), own: (...codes) => mine.filter(c => codes.some(x => c.does.includes(x))).map(c => c.name), exhaustion };
}

// Speed from a base speed and the conditions: { speed, reasons } (reasons: what changed it, in plain words).
function speed(conds, base = 30) {
  const c = read(conds), b = Number.isFinite(base) && base >= 0 ? base : 30;
  const zero = [...c.all(SPEED_ZERO), ...c.own("speed-zero")];
  if (c.exhaustion >= 5) zero.push("exhaustion " + c.exhaustion);
  if (zero.length) return { speed: 0, reasons: zero };
  const half = [...(c.exhaustion >= 2 ? ["exhaustion " + c.exhaustion] : []), ...c.own("speed-half")]; // halved once, however many say so
  if (half.length) return { speed: Math.floor(b / 2), reasons: half.map(r => r + " (speed halved)") };
  return { speed: b, reasons: [] };
}

// The conditions that stop a creature from taking actions, or null.
function incapacitated(conds) { const c = read(conds); return c.any(INCAPACITATING) || c.own("no-actions")[0] || null; }

// A d20 roll under the conditions of the one rolling (self) and, for an attack, its target.
// kind: attack, check, save, initiative (a Dexterity check) or death-save (a saving throw with no ability).
// requested: the advantage or disadvantage the roller chose ("adv", "dis" or null): one more source, as the rules count it.
// near: for an attack, whether the target is within 5 feet (true, false, or null when that is not known).
// Answers { mode: "adv" | "dis" | null, advantage: [reasons], disadvantage: [reasons], autoFail: reason | null,
// cannotAct: reason | null, critical: reason | null (a hit is a critical hit), notes: [...], why: plain text or "" }.
// extra: more sources of advantage and disadvantage, by reason (the active effects on the roller, engine/effects.js
// rollEffects): they count and cancel exactly like the conditions' own.
function d20({ kind, ability = null, self = [], target = null, near = null, requested = null, extra = null } = {}) {
  if (!KINDS.includes(kind)) throw new RangeError("Unsupported roll kind: " + kind);
  const me = read(self), them = target ? read(target) : null;
  const advantage = [], disadvantage = [], notes = [];
  let autoFail = null, cannotAct = null, critical = null;
  const ex = n => me.exhaustion >= n ? ["exhaustion " + me.exhaustion] : [];
  if (kind === "attack") {
    cannotAct = me.any(INCAPACITATING) || me.own("no-actions")[0] || null;
    advantage.push(...me.own("attack-advantage")); disadvantage.push(...me.own("attack-disadvantage"));
    disadvantage.push(...me.all(["blinded", "frightened", "poisoned", "prone", "restrained"]), ...ex(3));
    if (me.has("invisible")) advantage.push("invisible");
    if (them) {
      advantage.push(...them.all(TARGET_ADVANTAGE).map(c => "target " + c));
      if (them.has("invisible")) disadvantage.push("target invisible");
      // an unconscious creature falls prone (2014): it counts as prone without a prone chip of its own, and only once
      const prone = them.has("prone") ? "target prone" : them.has("unconscious") ? "target prone (unconscious)" : null;
      if (prone) {
        if (near === true) advantage.push(prone + " within 5 feet");
        else if (near === false) disadvantage.push(prone + " beyond 5 feet");
        else notes.push(prone + ": advantage within 5 feet, disadvantage farther away (distance not known)");
      }
      advantage.push(...them.own("attacked-with-advantage").map(c => "target " + c)); disadvantage.push(...them.own("attacked-with-disadvantage").map(c => "target " + c));
      const crit = them.any(TARGET_CRITICAL) || them.own("critical-within-5")[0] || null;
      if (crit && near === true) critical = "target " + crit + " within 5 feet";
      else if (crit && near === null) notes.push("a hit from within 5 feet is a critical hit (target " + crit + ")");
    }
  } else if (kind === "check" || kind === "initiative") {
    disadvantage.push(...me.all(["frightened", "poisoned"]), ...ex(1), ...me.own("check-disadvantage")); advantage.push(...me.own("check-advantage"));
  } else { // save, death-save
    if (kind === "save") {
      if (!ABILITIES.includes(ability)) throw new RangeError("A saving throw needs its ability");
      if (ability === "str" || ability === "dex") autoFail = me.any(AUTO_FAIL_STR_DEX);
      autoFail = autoFail || me.own("fail-save-" + ability)[0] || null;
      if (ability === "dex" && me.has("restrained")) disadvantage.push("restrained");
    }
    const all = m => me.own("save-" + m, ...(kind === "save" ? ["save-" + ability + "-" + m] : []));
    disadvantage.push(...ex(3), ...all("disadvantage")); advantage.push(...all("advantage"));
  }
  if (extra) {
    for (const r of Array.isArray(extra.advantage) ? extra.advantage : []) if (typeof r === "string" && r) advantage.push(r);
    for (const r of Array.isArray(extra.disadvantage) ? extra.disadvantage : []) if (typeof r === "string" && r) disadvantage.push(r);
  }
  const chose = requested === "adv" || requested === "dis" ? requested : null;
  const conditional = advantage.length + disadvantage.length > 0;
  const adv = advantage.length > 0 || chose === "adv", dis = disadvantage.length > 0 || chose === "dis";
  // 2014: any advantage and any disadvantage cancel, however many of each
  const mode = adv && dis ? null : adv ? "adv" : dis ? "dis" : null;
  const why = describe({ advantage, disadvantage, chose, autoFail, cannotAct, critical, notes, conditional });
  return { mode, advantage, disadvantage, autoFail, cannotAct, critical, notes, why };
}

function describe({ advantage, disadvantage, chose, autoFail, cannotAct, critical, notes, conditional }) {
  const parts = [];
  if (cannotAct) parts.push("cannot take actions: " + cannotAct);
  if (autoFail) parts.push("automatic failure: " + autoFail);
  if (conditional) {
    const a = [...(chose === "adv" ? ["chosen"] : []), ...advantage], d = [...(chose === "dis" ? ["chosen"] : []), ...disadvantage];
    if (a.length && d.length) parts.push("straight roll: advantage (" + a.join(", ") + ") and disadvantage (" + d.join(", ") + ") cancel");
    else if (a.length) parts.push("advantage: " + a.join(", "));
    else parts.push("disadvantage: " + d.join(", "));
  }
  if (critical) parts.push("a hit is a critical hit: " + critical);
  parts.push(...notes);
  return parts.join("; ");
}

// What a roll's label says it is, for a roll sent with only its label: "Hero: Strength save", "Hero: Stealth", "Hero: Longsword
// to hit". Answers { kind, ability } or null when the label names no d20 roll the rules change.
const ABILITY_NAMES = { strength: "str", dexterity: "dex", constitution: "con", intelligence: "int", wisdom: "wis", charisma: "cha",
  str: "str", dex: "dex", con: "con", int: "int", wis: "wis", cha: "cha" };
const SKILLS = ["acrobatics", "animal handling", "arcana", "athletics", "deception", "history", "insight", "intimidation", "investigation",
  "medicine", "nature", "perception", "performance", "persuasion", "religion", "sleight of hand", "stealth", "survival"];
function kindOf(text) {
  const s = String(text || "").trim().toLowerCase().replace(/\s+/g, " ");
  if (!s) return null;
  if (/^death sav(e|ing throw)$/.test(s)) return { kind: "death-save", ability: null };
  if (s === "initiative") return { kind: "initiative", ability: "dex" };
  let m = /^(\w+) (save|saving throw|check)$/.exec(s);
  if (m && ABILITY_NAMES[m[1]]) return { kind: m[2] === "check" ? "check" : "save", ability: ABILITY_NAMES[m[1]] };
  if (SKILLS.includes(s)) return { kind: "check", ability: null };
  if (/ to hit$/.test(s) || s === "spell attack" || s === "to hit") return { kind: "attack", ability: null };
  return null;
}

module.exports = { ABILITIES, KINDS, RULES, INCAPACITATING, SPEED_ZERO, provide, doing, read, speed, incapacitated, d20, kindOf };
