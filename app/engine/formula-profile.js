"use strict";
// Diabolic VTT - a monster of app/monster-profiles (numbers by a formula, client/scaling.js) as a creature profile, so that scaling
// (engine/monster-scaling.js) can treat it like any other. It is only used for one whose scaling the DM asked for: every other keeps being built
// by the formula. The numbers at each level are exactly the formula's. Pure.
const Scaling = require("../client/scaling.js"), Moves = require("./monster-moves.js"), CreatureProfiles = require("./creature-profiles.js");
const TYPES = /\b(acid|bludgeoning|cold|fire|force|lightning|necrotic|piercing|poison|psychic|radiant|slashing|thunder)\b/i;
const KINDS = { action: "action", "bonus action": "bonus action", reaction: "reaction", "legendary action": "legendary" };
const line = (s, max) => { const t = String(s || "").replace(/</g, "(").replace(/>/g, ")").replace(/[\s\u0000-\u001f\u007f]+/g, " ").trim(); return t.length > max ? t.slice(0, max - 4).trim() + " ..." : t; };

// data: the profile file; L: the level whose ability scores it shows. Answers a checked creature profile with a line for each level.
function of(data, L = 1) {
  const all = data.abilities || [], strike = all.find(a => a.kind === "attack") || { name: "Attack", description: "" }, names = new Set(), stats = Array.from({ length: 20 }, (_, i) => Scaling.build(data, i + 1)), now = stats[Scaling.clampL(L) - 1];
  const powers = [], damage = stats.map(s => ({ Strike: s.dmg })), reach = Number((/reach (\d+)|^(\d+)-ft melee/i.exec(strike.description) || []).slice(1).find(Boolean)) || 5;
  for (const a of all) {
    if (a === strike || names.has(a.name)) continue; names.add(a.name);
    const move = Moves.fromDescription(a, 20, now.dc), w = { name: line(a.name, 60), level: a.level, kind: KINDS[a.kind] || "passive", text: line(a.description, 600) };
    if (move) {
      w.save = move.abil; w.onSave = move.half ? "half" : "none"; w.range = move.range + " ft"; if (!move.area) w.targets = 1; if (move.type) w.damageType = move.type; if (move.once) { w.uses = 1; w.per = "encounter"; }
      if (move.dice) { w.damage = w.name; stats.forEach((s, i) => { damage[i][w.name] = Moves.fromDescription(a, Math.max(a.level, s.L), s.dc).dice; }); }
    }
    powers.push(w);
  }
  const senses = [/darkvision \d+ ft/i.exec(all.map(a => a.description).join(" ")), ["passive Perception " + now.passive]].filter(Boolean).map(m => m[0]).join(", ");
  const raw = { version: 1, name: data.name, speed: "30 ft.", senses, abilities: now.abil, defenses: data.defenses || {}, attacks: [{ name: line(strike.name, 60), kind: "melee", reach, damage: "Strike", ...(TYPES.test(strike.description) ? { damageType: TYPES.exec(strike.description)[1].toLowerCase() } : {}) }], powers,
    statLines: stats.map((s, i) => ({ levels: s.L, pb: s.pb, hp: s.hp, ac: s.ac, attack: s.atk, dc: s.dc, attacksPerAction: s.attacks, saves: s.saves, damage: damage[i] })) };
  let why = ""; const p = CreatureProfiles.check(raw, m => { why = m; }); if (!p) throw Error(why);
  return p;
}
module.exports = Object.freeze({ of });
