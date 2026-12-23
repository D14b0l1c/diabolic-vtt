"use strict";
// Diabolic VTT - what the Essences that summoned a campaign's villain give him in a fight the table runs by itself
// (content/villain-powers.json). Pure: no I/O, no dice. Each summoning type may give one or more of:
//   move    something the heroes answer with a saving throw (an aura, a gaze, a burst), used on his turn like any monster's move
//   rider   more damage on one hit each round ("one empowered hit per round": only one rider is used in a round)
//   ranged  an attack from afar          reach   feet added to his melee reach
//   regen   health back at the start of his turn        heal   health back when his rider lands
//   returns how many times he may stay at 1 hit point instead of falling (a Constitution save, 5 + the damage taken)
// A number may be one value or three, for the villain's tier (levels 1-4, 5-10, 11-20). In dice and amounts H is half his
// level rounded up and L his level: "Hd6", "2Hd8", "L", "2L". What a type's entry does not give, the table does not play.
const FILE = "content/villain-powers.json";
const ABIL = ["str", "dex", "con", "int", "wis", "cha"];
const CONDS = ["prone", "restrained", "blinded", "frightened", "paralyzed", "poisoned", "stunned", "incapacitated", "charmed"];
const TYPES = ["acid", "bludgeoning", "cold", "fire", "force", "lightning", "necrotic", "piercing", "poison", "psychic", "radiant", "slashing", "thunder"];
const text = (v, max = 200) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const tiered = v => (Array.isArray(v) ? [0, 1, 2].map(i => v[Math.min(i, v.length - 1)]) : [v, v, v]);
const DICE = /^(\d*)(H?)d(4|6|8|10|12)$/, AMOUNT = /^(\d*)([HL]?)$/;
const okDice = v => tiered(v).every(x => typeof x === "string" && DICE.test(x));
const okAmount = v => tiered(v).every(x => (typeof x === "number" && x >= 0 && x <= 500) || (typeof x === "string" && x !== "" && AMOUNT.test(x)));
const okFeet = v => tiered(v).every(x => Number.isInteger(x) && x >= 0 && x <= 120);

function normalize(raw) {
  if (!raw || typeof raw !== "object" || raw.version !== 1) throw new Error("version must be 1");
  const powers = {};
  for (const [type, p] of Object.entries(raw.powers && typeof raw.powers === "object" ? raw.powers : {})) {
    if (!p || typeof p !== "object" || !text(p.power, 60)) continue;
    const out = { power: text(p.power, 60), form: text(p.form) };
    const m = p.move;
    if (m && typeof m === "object" && ABIL.includes(m.save) && okFeet(m.feet) && (m.dice === undefined || okDice(m.dice)) && (m.cond === undefined || CONDS.includes(m.cond)) && (m.dice || m.cond))
      out.move = { save: m.save, feet: tiered(m.feet), ...(m.dice ? { dice: tiered(m.dice) } : {}), ...(TYPES.includes(m.type) ? { type: m.type } : {}), ...(m.cond ? { cond: m.cond } : {}),
        half: m.half === true, area: m.area === true, once: m.once === true, ...(m.targets !== undefined && tiered(m.targets).every(n => Number.isInteger(n) && n > 0 && n <= 8) ? { targets: tiered(m.targets) } : {}) };
    const r = p.rider;
    if (r && typeof r === "object" && okDice(r.dice)) out.rider = { dice: tiered(r.dice), type: TYPES.includes(r.type) ? r.type : "" };
    const g = p.ranged;
    if (g && typeof g === "object" && okDice(g.dice) && okFeet(g.feet) && text(g.name, 60)) out.ranged = { name: text(g.name, 60), dice: tiered(g.dice), type: TYPES.includes(g.type) ? g.type : "", feet: tiered(g.feet) };
    if (p.reach !== undefined && okFeet(p.reach)) out.reach = tiered(p.reach);
    if (p.regen !== undefined && okAmount(p.regen)) out.regen = tiered(p.regen);
    if (p.heal !== undefined && okAmount(p.heal)) out.heal = tiered(p.heal);
    if (p.returns !== undefined && tiered(p.returns).every(n => Number.isInteger(n) && n >= 0 && n <= 5)) out.returns = tiered(p.returns);
    powers[type] = out;
  }
  return { version: 1, shape: text(raw.shape, 300), powers };
}
// The villain these summoning types make, at his level: u = { L, H, T, dc, atk } (Scaling.umbraeth).
function build(data, types, u) {
  const i = Math.min(2, Math.max(0, (u.T || 1) - 1)), H = u.H, L = u.L;
  const dice = v => { const m = DICE.exec(v[i]); return (m[2] ? (Number(m[1]) || 1) * H : Number(m[1]) || 1) + "d" + m[3]; };
  const amount = v => { const x = v[i]; if (typeof x === "number") return x; const m = AMOUNT.exec(x); return m[2] ? (Number(m[1]) || 1) * (m[2] === "H" ? H : L) : Number(m[1]) || 0; };
  const kit = { powers: [], forms: [], moves: [], riders: [], ranged: null, reach: 0, regen: 0, returns: 0, healCap: L * (i + 1), unplayed: [] };
  for (const type of [...new Set(types || [])]) {
    const p = (data.powers || {})[type]; if (!p) continue;
    kit.powers.push(p.power); if (p.form) kit.forms.push(p.form);
    let played = false;
    if (p.move) { const m = p.move; played = true;
      kit.moves.push({ name: p.power, abil: m.save, dc: u.dc, dice: m.dice ? dice(m.dice) : "", type: m.type || "", half: m.half, cond: m.cond || "", area: m.area || !!m.targets, range: m.feet[i], once: m.once, magic: true, ...(m.targets ? { targets: m.targets[i] } : {}) }); }
    if (p.rider) { played = true; kit.riders.push({ name: p.power, dice: dice(p.rider.dice), type: p.rider.type, heal: p.heal ? amount(p.heal) : 0 }); }
    if (p.ranged && !kit.ranged) { played = true; kit.ranged = { name: p.ranged.name, kind: "ranged", range: p.ranged.feet[i], bonus: u.atk, expr: dice(p.ranged.dice), type: p.ranged.type }; }
    if (p.reach && p.reach[i]) { played = true; kit.reach += p.reach[i]; }
    if (p.regen && amount(p.regen)) { played = true; kit.regen += amount(p.regen); }
    if (p.returns && p.returns[i]) { played = true; kit.returns += p.returns[i]; }
    if (!played) kit.unplayed.push(p.power);
  }
  return kit;
}
// which of his moves comes first this round, so that every one of them gets its turn
const rotate = (list, by) => (list.length ? list.map((_, k) => list[(k + (((by % list.length) + list.length) % list.length)) % list.length]) : []);
// the public line of his taking shape: what the heroes see, never a number
function shape(data, kit, name) {
  if (!kit.forms.length) return "";
  return (data.shape || "{name} takes shape:").replace("{name}", name) + " " + kit.forms.join("; ") + ".";
}
module.exports = Object.freeze({ FILE, normalize, build, rotate, shape });
