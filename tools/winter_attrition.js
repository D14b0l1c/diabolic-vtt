"use strict";
// Winter Wonderland attrition and fight validation, rerunnable from the repository root:
//   node tools/winter_attrition.js                full run, Markdown report on standard output
//   node tools/winter_attrition.js --quick        small run (the tests use it)
//   node tools/winter_attrition.js --json FILE    also write every number as JSON
// Seeded dice simulation of the campaign's 23 fight events (content/area-events.json) with the creature profiles
// (content/monster-profiles) as the tabletop computes them (app/engine/creature-profiles.js), and whole campaigns
// with hit points, Hit Dice, spell slots and short-rest features carried between fights under the recovery rules
// of Mechanics/Rest, Death and Defeat. The heroes and policies are a model, not a table: see MODEL below.
const fs = require("node:fs");
const path = require("node:path");
const Profiles = require("../app/engine/creature-profiles.js");

const ROOT = path.resolve(__dirname, "..");
const PACK = path.join(ROOT, "campaigns", "winter-wonderland");
const BASE_SEED = 20261218;

// ---------- dice ----------
function rng(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
function hashSeed(text) { let h = BASE_SEED; for (const c of text) h = Math.imul(h ^ c.charCodeAt(0), 2654435761) >>> 0; return h; }
const d = (R, n) => 1 + Math.floor(R() * n);
function parseExpr(expr) {
  const terms = [];
  for (const m of String(expr).replace(/\s+/g, "").matchAll(/([+-]?)(?:(\d*)d(\d+)|(\d+))/g)) {
    const sign = m[1] === "-" ? -1 : 1;
    if (m[3]) terms.push({ n: sign * (m[2] ? Number(m[2]) : 1), s: Number(m[3]) }); else terms.push({ k: sign * Number(m[4]) });
  }
  return terms;
}
function roll(R, terms, crit = false) {
  let t = 0;
  for (const x of terms) {
    if (x.k !== undefined) { t += x.k; continue; }
    const n = Math.abs(x.n) * (crit ? 2 : 1); let s = 0; for (let i = 0; i < n; i++) s += d(R, x.s); t += Math.sign(x.n) * s;
  }
  return Math.max(0, t);
}
const dice = (n, s, k = 0) => [{ n, s }, { k }];

// ---------- heroes (MODEL) ----------
// 2014 rules, human, standard array, Constitution +2, average hit points, no feats or magic items. Primary ability
// modifier +3 at levels 1-3, +4 at 4-7, +5 from 8. Three heroes are Fighter, Cleric and Wizard; four add the Rogue; five add the Ranger.
const FULL = [[2], [3], [4, 2], [4, 3], [4, 3, 2], [4, 3, 3], [4, 3, 3, 1], [4, 3, 3, 2], [4, 3, 3, 3, 1], [4, 3, 3, 3, 2], [4, 3, 3, 3, 2, 1], [4, 3, 3, 3, 2, 1],
  [4, 3, 3, 3, 2, 1, 1], [4, 3, 3, 3, 2, 1, 1], [4, 3, 3, 3, 2, 1, 1, 1], [4, 3, 3, 3, 2, 1, 1, 1], [4, 3, 3, 3, 2, 1, 1, 1, 1], [4, 3, 3, 3, 3, 1, 1, 1, 1], [4, 3, 3, 3, 3, 2, 1, 1, 1], [4, 3, 3, 3, 3, 2, 2, 1, 1]];
const HALF = [[], [2], [3], [3], [4, 2], [4, 2], [4, 3], [4, 3], [4, 3, 2], [4, 3, 2], [4, 3, 3], [4, 3, 3], [4, 3, 3, 1], [4, 3, 3, 1], [4, 3, 3, 2], [4, 3, 3, 2], [4, 3, 3, 3, 1], [4, 3, 3, 3, 1], [4, 3, 3, 3, 2], [4, 3, 3, 3, 2]];
const CLASSES = {
  Fighter: { die: 10, prim: "str", mods: { dex: 1, con: 2, int: -1, wis: 1, cha: 0 }, saves: ["str", "con"], melee: true },
  Cleric: { die: 8, prim: "wis", mods: { str: 2, dex: 0, con: 2, int: -1, cha: 1 }, saves: ["wis", "cha"], melee: true, slots: FULL },
  Wizard: { die: 6, prim: "int", mods: { str: -1, dex: 2, con: 2, wis: 1, cha: 0 }, saves: ["int", "wis"], melee: false, slots: FULL },
  Rogue: { die: 8, prim: "dex", mods: { str: 0, con: 2, int: 1, wis: 1, cha: 0 }, saves: ["dex", "int"], melee: true },
  Ranger: { die: 10, prim: "dex", mods: { str: 1, con: 2, int: 0, wis: 2, cha: -1 }, saves: ["str", "dex"], melee: false, slots: HALF }
};
const PARTY = { 3: ["Fighter", "Cleric", "Wizard"], 4: ["Fighter", "Cleric", "Wizard", "Rogue"], 5: ["Fighter", "Cleric", "Wizard", "Rogue", "Ranger"] };
const pbOf = L => 2 + Math.floor((L - 1) / 4);
const primOf = L => L < 4 ? 3 : L < 8 ? 4 : 5;
const tierOf = L => 1 + (L >= 5) + (L >= 11) + (L >= 17);
function hero(cls, L) {
  const c = CLASSES[cls], P = primOf(L), pb = pbOf(L);
  const mods = { ...c.mods, [c.prim]: P };
  const save = {}; for (const k of ["str", "dex", "con", "int", "wis", "cha"]) save[k] = mods[k] + (c.saves.includes(k) ? pb : 0);
  const max = c.die + 2 + (L - 1) * (c.die / 2 + 1 + 2);
  const ac = cls === "Fighter" || cls === "Cleric" ? (L < 3 ? 18 : L < 6 ? 19 : 20) : cls === "Wizard" ? 15 : (L < 3 ? 11 : 12) + P;
  const slots = c.slots ? [...c.slots[L - 1]] : [];
  return { cls, L, P, pb, mods, save, max, hp: max, ac, melee: c.melee, die: c.die, hd: L, slotsMax: [...slots], slots, dead: false, down: false, stable: false,
    fails: 0, succ: 0, surge: cls === "Fighter" && L >= 2 ? (L >= 17 ? 2 : 1) : 0, wind: cls === "Fighter" ? 1 : 0, recovery: cls === "Wizard" ? 1 : 0, conc: null };
}
const slotLevels = h => h.slots.reduce((t, n, i) => t + n * (i + 1), 0);
const slotLevelsMax = h => h.slotsMax.reduce((t, n, i) => t + n * (i + 1), 0);
function takeSlot(h, min, highest) {
  if (highest) { for (let i = h.slots.length - 1; i >= min - 1; i--) if (h.slots[i] > 0) { h.slots[i]--; return i + 1; } return 0; }
  for (let i = min - 1; i < h.slots.length; i++) if (h.slots[i] > 0) { h.slots[i]--; return i + 1; }
  return 0;
}

// ---------- creatures ----------
let PROFILE_CACHE = null;
function profiles() {
  if (PROFILE_CACHE) return PROFILE_CACHE;
  const dir = path.join(PACK, "content", "monster-profiles");
  PROFILE_CACHE = new Map();
  for (const f of fs.readdirSync(dir).filter(f => f.endsWith(".json")).sort()) {
    const p = Profiles.check(JSON.parse(fs.readFileSync(path.join(dir, f), "utf8")), m => { throw new Error(m); });
    PROFILE_CACHE.set(p.name, p);
  }
  return PROFILE_CACHE;
}
const ABIL = ["str", "dex", "con", "int", "wis", "cha"];
const abilMod = v => Math.floor((v - 10) / 2);
function defenseSet(list) { return new Set((list || []).map(s => String(s).toLowerCase().match(/^[a-z]+/)?.[0]).filter(Boolean)); }
const isBoss = s => !!s.hpByHeroes;
function classify(w) {
  const t = (w.text || "") + " " + (w.range || "");
  const delayed = /start of (his|her|its) next turn|erupts?|turns? active|pulses at the start/i.test(t) && !/mark the target until/i.test(t);
  const area = /radius|cone|line|lane|squares|channel|area|every other creature|every hostile creature|each creature/i.test(t);
  const self = /around (him|her|it)self/i.test(t);
  const control = /incapacitated|restrained/i.test(t) ? "skip" : /frightened|grappled|disadvantage|cannot willingly move|reactions/i.test(t) ? "impair" : null;
  return { delayed, area, self, control };
}
const MONSTER_CACHE = new Map();
function monster(name, L, heroes) {
  const k = name + "|" + L + "|" + heroes;
  if (!MONSTER_CACHE.has(k)) MONSTER_CACHE.set(k, makeMonster(name, L, heroes));
  const t = MONSTER_CACHE.get(k);
  return { ...t, used: new Set(), pending: [], fury: 0, target: null };
}
// from: another set of checked profiles by name (the level sweep compares two); form: a creature form tag
function makeMonster(name, L, heroes, { from = profiles(), form } = {}) {
  const p = from.get(name); if (!p) throw new Error("No profile for " + name);
  const s = Profiles.stats(p, L, { heroes, form });
  const main = s.attackList.find(a => a.multiattack) || s.attackList[0];
  const values = s.values || {};
  const la = s.legendaryActions ?? values["Legendary actions (" + heroes + " heroes)"] ?? 0;
  const lr = s.legendaryResistance ?? values["Legendary Resistance (" + heroes + " heroes)"] ?? 0;
  const save = {}; for (const k of ABIL) save[k] = s.saves && s.saves[k] !== undefined ? s.saves[k] : abilMod((s.abilities || {})[k] || 10);
  const sigs = [];
  for (const w of s.powers || []) {
    if (w.kind !== "action" || !w.uses || w.per !== "encounter" || w.name === "Multiattack" || w.name === "Covetous Wrapping") continue;
    sigs.push({ name: w.name, level: w.level, save: w.save || null, onSave: w.onSave || "half", dc: w.dc || s.dc, terms: w.expr ? parseExpr(w.expr) : null, ...classify(w),
      fury: /fury charges/i.test(w.text || "") });
  }
  sigs.sort((a, b) => b.level - a.level);
  const legendaryHit = (s.powers || []).find(w => w.kind === "legendary" && w.expr && w.per === "round");
  return { name, L, hp: s.hp, max: s.hp, ac: s.ac, atk: s.atk, attacks: Math.max(1, s.attacks || 1), terms: parseExpr(main.expr), reach: main.kind === "melee",
    boss: isBoss(s), la, lr, save, sigs, used: new Set(), pending: [], fury: 0, legendaryTerms: legendaryHit ? parseExpr(legendaryHit.expr) : null,
    res: defenseSet(s.defenses && s.defenses.resistances), imm: defenseSet(s.defenses && s.defenses.damageImmunities), target: null };
}
const dmgTo = (m, amount, type) => m.imm.has(type) ? 0 : m.res.has(type) ? Math.floor(amount / 2) : amount;

// ---------- one fight ----------
// opts: { R, persistent monsters (for re-entry), allowWithdraw, maxRounds, stats }
function fight(party, foes, opts) {
  const R = opts.R, st = opts.stats;
  const alive = () => foes.filter(m => m.hp > 0);
  const up = () => party.filter(h => !h.dead && !h.down);
  const living = () => party.filter(h => !h.dead);
  const bossFight = foes.some(m => m.boss);
  const budget = new Map(party.map(h => [h, bossFight ? 99 : 1]));
  const startHp = party.reduce((t, h) => t + (h.dead ? 0 : h.hp), 0);
  for (const h of party) { h.impair = 0; h.skip = 0; h.sw = 0; h.hm = 0; h.shieldRound = -1; }
  let round = 0, dealt = 0, taken = 0, drop = false;
  const heroesFirst = R() < 0.5;

  function damageHero(h, amount, crit, source) {
    if (h.dead || amount <= 0) return;
    taken += Math.min(amount, h.hp);
    if (h.down) { h.fails += crit ? 2 : 1; if (amount >= h.max) h.fails = 3; if (h.fails >= 3) die(h, source); return; }
    if (h.cls === "Rogue" && h.L >= 5 && !h.dodged) { amount = Math.floor(amount / 2); h.dodged = true; }
    if (h.conc) { const dc = Math.max(10, Math.floor(amount / 2)); if (d(R, 20) + h.save.con < dc) { h.conc = null; h.sg = 0; h.hm = 0; } }
    h.hp -= amount;
    if (h.hp <= 0) {
      const over = -h.hp; h.hp = 0; drop = true; st.drops++;
      if (over >= h.max) { die(h, "massive"); return; }
      h.down = true; h.fails = 0; h.succ = 0; h.stable = false; h.conc = null; h.sg = 0; h.hm = 0;
    }
  }
  function die(h, cause) { h.dead = true; h.down = false; h.hp = 0; st.deaths.push(cause); }
  function heal(h, amount) { if (h.dead) return; if (h.down) { h.down = false; h.fails = 0; h.succ = 0; h.hp = 0; } h.hp = Math.min(h.max, h.hp + amount); }
  function pickHero(m) {
    const c = up(); if (!c.length) return null;
    if (m.target && c.includes(m.target) && R() < 0.7) return m.target;
    const w = c.map(h => m.reach ? (h.melee ? 3 : 1) : 1), tot = w.reduce((a, b) => a + b, 0);
    let r = R() * tot; for (let i = 0; i < c.length; i++) { r -= w[i]; if (r <= 0) return (m.target = c[i]); }
    return (m.target = c[c.length - 1]);
  }
  function monsterAttack(m, h, terms, bonus) {
    const nat = d(R, 20), adv = h.skip > 0 || h.restrained;
    const nat2 = adv ? Math.max(nat, d(R, 20)) : nat;
    if (nat2 === 1) return;
    let total = nat2 + bonus;
    if (nat2 !== 20 && total >= h.ac && total < h.ac + 5 && h.cls === "Wizard" && h.shieldRound !== round && h.slots[0] > 0 && (h.hp < h.max * 0.6)) { h.slots[0]--; h.shieldRound = round; st.shields++; return; }
    if (nat2 === 20 || total >= h.ac) { const dm = roll(R, terms, nat2 === 20); damageHero(h, dm, nat2 === 20, "hit"); }
  }
  function saveHero(h, abil, dc) { return d(R, 20) + h.save[abil] >= dc || (h.cls === "Rogue" && h.L >= 7 && abil === "dex" && false); }
  function sigDamage(m, sig, targets) {
    for (const h of targets) {
      let amount = sig.terms ? roll(R, sig.terms) : 0, ok = false;
      if (sig.save) ok = saveHero(h, sig.save, sig.dc);
      if (sig.save && ok) amount = sig.onSave === "half" ? (h.cls === "Rogue" && h.L >= 7 && sig.save === "dex" ? 0 : Math.floor(amount / 2)) : 0;
      else if (sig.save && h.cls === "Rogue" && h.L >= 7 && sig.save === "dex") amount = Math.floor(amount / 2);
      if (!sig.save && sig.terms) { // an attack-roll signature
        const nat = d(R, 20); if (nat === 1 || (nat !== 20 && nat + m.atk < h.ac)) continue; amount = roll(R, sig.terms, nat === 20) + roll(R, m.terms, nat === 20);
      }
      if (amount) damageHero(h, amount, false, sig.delayed ? "delayed" : "signature");
      if (sig.control && (!sig.save || !ok) && !h.dead && !h.down) { if (sig.control === "skip") h.skip = 1; else h.impair = 1; }
    }
    st.signatures[m.name + ": " + sig.name] = (st.signatures[m.name + ": " + sig.name] || 0) + 1;
  }
  function sigTargets(m, sig) {
    const c = up(); if (!c.length) return [];
    if (sig.self) return c.filter(h => h.melee).slice(0, 2).length ? c.filter(h => h.melee).slice(0, 2) : [c[0]];
    if (sig.area) { const sh = [...c].sort(() => R() - 0.5); return sh.slice(0, Math.min(2, sh.length)); }
    return [pickHero(m)];
  }
  function maEV(m) { const h = up()[0]; if (!h) return 0; const p = Math.min(0.95, Math.max(0.05, (21 - (h.ac - m.atk)) / 20)); return m.attacks * p * m.terms.reduce((t, x) => t + (x.k !== undefined ? x.k : x.n * (x.s + 1) / 2), 0); }
  function sigEV(m, sig) { if (!sig.terms) return sig.control ? Infinity : 0; const avg = sig.terms.reduce((t, x) => t + (x.k !== undefined ? x.k : x.n * (x.s + 1) / 2), 0); return avg * (sig.area ? 2 : 1) * (sig.delayed ? 0.4 : 0.6) + (sig.save ? 0 : maEV(m) / m.attacks); }
  function monsterTurn(m) {
    // delayed areas resolve at the start of the creature's turn; a hero that can move steps out (Standard policy) 60% of the time
    for (const p of m.pending.splice(0)) sigDamage(m, p.sig, p.targets.filter(h => !h.dead && !h.down && (h.skip > 0 || h.restrained || R() < 0.4)));
    if (!up().length) return;
    const avail = m.sigs.filter(s => !m.used.has(s.name) && (!s.fury || m.fury >= 3));
    let sig = null;
    if (avail.length) {
      if (m.boss) { if (round % 2 === 1) sig = avail[0]; }
      else if (round === 1 || avail[0].fury) { const best = avail[0]; if (sigEV(m, best) >= 0.8 * maEV(m)) sig = best; }
    }
    if (sig) {
      m.used.add(sig.name); if (sig.fury) m.fury -= 3;
      const targets = sigTargets(m, sig);
      if (sig.delayed) m.pending.push({ sig, targets }); else sigDamage(m, sig, targets);
      return;
    }
    for (let i = 0; i < m.attacks; i++) { const h = pickHero(m); if (!h) return; monsterAttack(m, h, m.terms, m.atk); }
  }
  // ---- hero damage helpers
  function pickFoe() { const a = alive(); if (!a.length) return null; return a.reduce((x, y) => y.hp < x.hp ? y : x); }
  function hurt(m, amount, type) { const v = dmgTo(m, amount, type); const real = Math.min(m.hp, v); m.hp -= real; dealt += real; if (m.name === "Wrath Elemental" && real > 0 && type !== "fire" && m.furyRound !== round) { m.fury = Math.min(3, m.fury + 1); m.furyRound = round; } }
  function weapon(h, m, bonus, terms, type, critMin = 20, extra = null) {
    const adv = 0, dis = h.impair > 0;
    let nat = d(R, 20); if (dis) nat = Math.min(nat, d(R, 20)); else if (adv) nat = Math.max(nat, d(R, 20));
    if (nat === 1 || (nat < critMin && nat + bonus < m.ac)) return false;
    const crit = nat >= critMin;
    hurt(m, roll(R, terms, crit) + (extra ? roll(R, extra, crit) : 0), type); return true;
  }
  function monsterSave(m, abil, dc, important) {
    const ok = d(R, 20) + m.save[abil] >= dc;
    if (!ok && important && m.lr > 0) { m.lr--; st.lrUsed++; return true; }
    return ok;
  }
  function spellArea(h, terms, abil, type, count, important) {
    const t = alive().sort(() => R() - 0.5).slice(0, count), dc = 8 + h.pb + h.P;
    for (const m of t) { const a = roll(R, terms) + (h.cls === "Wizard" && h.L >= 10 ? h.P : 0); hurt(m, monsterSave(m, abil, dc, important) ? Math.floor(a / 2) : a, type); }
  }
  const resists = (m, type) => m.imm.has(type) || m.res.has(type);
  function heroTurn(h) {
    h.dodged = false;
    if (h.dead) return;
    if (h.down) {
      if (h.stable) return;
      const r = d(R, 20);
      if (r === 20) { h.down = false; h.hp = 1; return; }
      if (r === 1) h.fails += 2; else if (r >= 10) h.succ++; else h.fails++;
      if (h.fails >= 3) die(h, "death saves"); else if (h.succ >= 3) h.stable = true;
      return;
    }
    if (h.skip > 0) { h.skip--; return; }
    const m = pickFoe(); if (!m) return;
    const many = alive().length >= 2;
    const spend = () => { const b = budget.get(h); if (b <= 0) return false; budget.set(h, b - 1); return true; };
    // Rescue (the DM Guide's advice): with no healing to hand, a hero other than the cleric spends its action to
    // stabilize a dying ally, a DC 10 Wisdom (Medicine) check.
    if (opts.rescue && h.cls !== "Cleric") {
      const dying = party.find(x => x.down && !x.dead && !x.stable), cleric = party.find(x => x.cls === "Cleric");
      if (dying && (!cleric || cleric.dead || cleric.down || !cleric.slots.some(n => n > 0))) { if (d(R, 20) + h.mods.wis >= 10) dying.stable = true; st.rescues++; return; }
    }
    if (h.cls === "Fighter") {
      if (h.hp < h.max / 2 && h.wind > 0) { h.wind--; h.hp = Math.min(h.max, h.hp + d(R, 10) + h.L); }
      let n = h.L >= 20 ? 4 : h.L >= 11 ? 3 : h.L >= 5 ? 2 : 1;
      if (h.surge > 0 && (round === 1 || bossFight)) { h.surge--; n *= 2; }
      const critMin = h.L >= 15 ? 18 : h.L >= 3 ? 19 : 20;
      for (let i = 0; i < n; i++) { const t = pickFoe(); if (!t) break; weapon(h, t, h.pb + h.P, dice(1, 8, h.P + 2), "slashing", critMin); }
    } else if (h.cls === "Rogue") {
      const t = m; if (weapon(h, t, h.pb + h.P, dice(1, 8, h.P), "piercing", 20, [{ n: Math.ceil(h.L / 2), s: 6 }])) {}
    } else if (h.cls === "Ranger") {
      if (!h.hm && h.slots.length && (bossFight || many) && spend()) { if (takeSlot(h, 1)) { h.hm = 1; h.conc = "mark"; } }
      const n = h.L >= 5 ? 2 : 1; let slayer = h.L >= 3;
      for (let i = 0; i < n; i++) {
        const t = pickFoe(); if (!t) break;
        const extra = []; if (h.hm) extra.push({ n: 1, s: 6 }); if (slayer && t.hp < t.max) { extra.push({ n: 1, s: 8 }); slayer = false; }
        weapon(h, t, h.pb + h.P + 2, dice(1, 8, h.P), "piercing", 20, extra.length ? extra : null);
      }
    } else if (h.cls === "Cleric") {
      const downed = party.find(x => x.down && !x.dead);
      let bonusUsed = false;
      if (downed) { const sl = takeSlot(h, 1); if (sl) { heal(downed, roll(R, [{ n: sl, s: 4 }]) + h.P + 2 + sl); bonusUsed = true; st.heals++; } }
      if (h.L >= 5 && !h.sg && (bossFight || many) && spend()) { const sl = takeSlot(h, 3, bossFight); if (sl) { h.sg = sl; h.conc = "guardians"; } }
      else if (h.L >= 3 && !h.sw && !bonusUsed && (bossFight || many) && spend()) { const sl = takeSlot(h, 2); if (sl) { h.sw = sl; bonusUsed = true; } }
      else { const dc = 8 + h.pb + h.P; const t = m; const a = roll(R, [{ n: tierOf(h.L), s: 8 }]); if (!monsterSave(t, "dex", dc, false)) hurt(t, a, "radiant"); }
      if (h.sw && !bonusUsed) { const t = pickFoe(); if (t) weapon(h, t, h.pb + h.P, [{ n: 1 + Math.floor((h.sw - 2) / 2), s: 8 }, { k: h.P }], "force"); }
      if (h.sg) { const t = alive().sort(() => R() - 0.5).slice(0, bossFight ? 1 : 2); const dc = 8 + h.pb + h.P; for (const x of t) { const a = roll(R, [{ n: h.sg, s: 8 }]); hurt(x, monsterSave(x, "wis", dc, false) ? Math.floor(a / 2) : a, "radiant"); } }
    } else if (h.cls === "Wizard") {
      const fireBad = alive().every(x => resists(x, "fire"));
      if (many && spend()) {
        if (h.L >= 17 && h.slots[8] > 0 && bossFight) { h.slots[8]--; spellArea(h, [{ n: 20, s: 6 }], "dex", "fire", 2, true); spellArea(h, [{ n: 20, s: 6 }], "dex", "bludgeoning", 2, true); return; }
        if (h.L >= 5 && !fireBad) { const sl = takeSlot(h, 3, bossFight); if (sl) { spellArea(h, [{ n: 8 + sl - 3, s: 6 }], "dex", "fire", 2, true); return; } }
        if (h.L >= 3) { const sl = takeSlot(h, 2, bossFight); if (sl) { spellArea(h, [{ n: 3 + sl - 2, s: 8 }], "con", "thunder", 2, true); return; } }
        if (!fireBad) { const sl = takeSlot(h, 1); if (sl) { spellArea(h, [{ n: 3 + sl - 1, s: 6 }], "dex", "fire", 2, true); return; } }
        budget.set(h, budget.get(h) + 1);
      } else if (!many && (bossFight || m.hp > 30) && spend()) {
        if (h.L >= 3 && !resists(m, "fire")) { const sl = takeSlot(h, 2, bossFight); if (sl) { for (let i = 0; i < sl + 1; i++) weapon(h, m, h.pb + h.P, dice(2, 6, h.L >= 10 && i === 0 ? h.P : 0), "fire"); return; } }
        const sl = takeSlot(h, 1, bossFight); if (sl) { for (let i = 0; i < sl + 2; i++) hurt(m, d(R, 4) + 1 + (h.L >= 10 && i === 0 ? h.P : 0), "force"); return; }
        budget.set(h, budget.get(h) + 1);
      }
      const t = m; const useCold = resists(t, "fire") && !resists(t, "cold");
      weapon(h, t, h.pb + h.P, [{ n: tierOf(h.L), s: useCold ? 8 : 10 }, { k: h.L >= 10 ? h.P : 0 }], useCold ? "cold" : "fire");
    }
  }
  // ---- rounds
  let outcome = "unresolved";
  const foesHp0 = foes.reduce((t, m) => t + m.max, 0);
  while (round < (opts.maxRounds || 30)) {
    round++;
    const sides = heroesFirst ? ["h", "m"] : ["m", "h"];
    for (const side of sides) {
      if (side === "h") for (const h of party) { heroTurn(h); if (!alive().length) break; if (h.impair > 0) h.impair--; }
      else for (const m of alive()) { monsterTurn(m); }
      if (!alive().length) { outcome = "win"; break; }
      if (!up().length && !party.some(h => h.down && !h.dead && !h.stable)) { outcome = "defeat"; break; }
      if (!up().length) { outcome = "defeat"; break; } // every hero down at once counts as a total party defeat
    }
    if (outcome !== "unresolved") break;
    // legendary actions: the creature's 1/round reduced strike, at the end of the round
    for (const m of alive()) if (m.la > 0 && m.legendaryTerms) { const h = pickHero(m); if (h) monsterAttack(m, h, m.legendaryTerms, m.atk); }
    if (opts.allowWithdraw && opts.withdrawals < 3) {
      const lv = living(), downN = lv.filter(h => h.down).length, hpFrac = lv.reduce((t, h) => t + h.hp, 0) / Math.max(1, lv.reduce((t, h) => t + h.max, 0));
      const foeFrac = alive().reduce((t, m) => t + m.hp, 0) / foesHp0;
      if ((downN * 2 >= lv.length || hpFrac < 0.25) && foeFrac > 0.2 && up().length) {
        for (const m of alive()) if (m.reach) { const h = pickHero(m); if (h) monsterAttack(m, h, m.terms, m.atk); }
        outcome = "withdraw"; break;
      }
    }
  }
  // after the fight: the dying are stabilized by their friends; concentration and summoned weapons end
  for (const h of party) { if (h.down && !h.dead) { h.stable = true; } h.conc = null; h.sg = 0; h.sw = 0; h.hm = 0; h.impair = 0; h.skip = 0; }
  const endHp = party.reduce((t, h) => t + (h.dead ? 0 : h.hp), 0);
  return { outcome, rounds: round, dealt, taken, drop, hpLost: startHp - endHp };
}

// ---------- the campaign's fights ----------
let EVENTS = null, COMPS = null;
function events() {
  if (EVENTS) return EVENTS;
  const a = JSON.parse(fs.readFileSync(path.join(PACK, "content", "area-events.json"), "utf8"));
  const out = [];
  for (const area of a.areas) for (const e of area.events) if (e.encounters) out.push({ area: area.id, areaTitle: area.title, id: e.id, title: e.title, required: e.required === true, encounters: e.encounters });
  return (EVENTS = out);
}
function groupFor(enc, heroes) {
  for (const [k, v] of Object.entries(enc.groups)) {
    const m = k.match(/^(\d)(?:–(\d))? heroes$/); if (!m) continue;
    const lo = Number(m[1]), hi = Number(m[2] || m[1]);
    if (heroes >= lo && heroes <= hi) return v;
  }
  throw new Error("No group for " + heroes + " heroes in " + enc.name);
}
// One composition the route budget names that is not one of the area events' rows: Air Creature Scaling, Windborne Lament.
const EXTRA = { name: "Windborne Lament", groups: { "3–4 heroes": [{ creature: "Frostwind Specter", count: 1 }, { creature: "Weeping Harpy", count: 1 }], "5 heroes": [{ creature: "Frostwind Specter", count: 1 }, { creature: "Weeping Harpy", count: 2 }] } };
function compositions() {
  if (COMPS) return COMPS;
  const list = [];
  for (const e of events()) for (const c of e.encounters) list.push({ event: e, enc: c });
  const air = events().find(e => e.area === "hall-of-silent-bells" && e.id === "the-lost-procession-and-unanswered-choir");
  list.push({ event: air, enc: EXTRA });
  return (COMPS = list);
}
// District order and the level model of Mechanics/Campaign Encounter and Advancement Budget: the first fight of the first
// district at the starting level, the rest of it and its guardian at +1, districts two and three at +2, four and five at +3,
// the palace and Morvanna at +4, the Forsaken Claus at +5.
const PRESETS = [1, 3, 5, 6, 10, 13];
const DISTRICTS = [
  { area: "archives-of-eternal-winter", label: "Spirit", offset: 1, guardian: "Astravex, the Hope Eater" },
  { area: "hall-of-silent-bells", label: "Air", offset: 2, guardian: "Vaeloria, the Silent Song" },
  { area: "house-of-the-hearth", label: "Fire", offset: 2, guardian: "Ignarok, the Black Hearth" },
  { area: "grand-workshop", label: "Earth", offset: 3, guardian: "Gildrath, the Hoarder" },
  { area: "starlit-reindeer-barn", label: "Water", offset: 3, guardian: "Crysalith, the Heartless" }
];
const ROUTES = {
  Focused: { Spirit: [], Air: [], Fire: [], Earth: [], Water: [], palace: [], road: [] },
  Standard: { Spirit: ["The Wandering Guide", "The Broken Celestial Oath", "Guardians of Forbidden Knowledge"], Air: ["The Lost Procession", "Sacred Bell Approach"],
    Fire: ["The Burning Household Guard", "Combined (High threat)"], Earth: ["The Greedy Assembly", "Combined (High threat)"], Water: ["The Waters of Distrust", "Combined (High threat)"],
    palace: ["The Gates of the First Winter", "The Chamber of Ancient Spirit", "The Chamber of the Primordial Flame"], road: [] },
  Completionist: { Spirit: ["The Wandering Guide", "The Broken Celestial Oath", "The Stolen Restoration", "The Keeper of the Lost Records", "Guardians of the Sacred Testament", "Guardians of Forbidden Knowledge"],
    Air: ["The Lost Procession", "The Unanswered Choir", "Windborne Lament", "Sacred Bell Approach"], Fire: ["The Burning Household Guard", "The Kindling of Wrath", "The Wrathful Guard", "Combined (High threat)"],
    Earth: ["The Greedy Assembly", "The Locked Collection", "The Hoard's Protectors", "Combined (High threat)"], Water: ["The Waters of Distrust", "The Broken Promise", "The Frozen Watch", "Combined (High threat)"],
    palace: ["The Gates of the First Winter", "The Chamber of Ancient Spirit", "The Chamber of the Primordial Flame", "The Chamber of Ancient Foundations"], road: ["A Shadow at the Crossroads"] }
};
function findComp(area, name) {
  const c = compositions().find(x => (area ? x.event.area === area : true) && x.enc.name === name);
  if (!c) throw new Error("No composition " + name + " in " + area); return c;
}
// Every composition with the level it is met at for a preset.
function levelFor(comp, start) {
  const a = comp.event.area;
  const dist = DISTRICTS.find(x => x.area === a);
  if (dist) return Math.min(20, start + (dist.label === "Spirit" && comp.enc.name === "The Wandering Guide" ? 0 : dist.offset));
  if (a === "crown-of-eternal-frost") return Math.min(20, start + 4);
  if (a === "final-encounter-and-recovery") return Math.min(20, start + 5);
  return Math.min(20, start + 1); // the village roads, between the first and second districts
}
function route(name, start) {
  const r = ROUTES[name], fights = [];
  const push = (comp, L, stage, kind) => fights.push({ comp, L, stage, kind });
  for (const [i, dist] of DISTRICTS.entries()) {
    for (const [j, n] of r[dist.label].entries()) push(findComp(dist.area, n), Math.min(20, start + (i === 0 && j === 0 ? 0 : dist.offset)), dist.label, "regular");
    push(findComp(dist.area, dist.guardian), Math.min(20, start + dist.offset), dist.label, "guardian");
    if (i === 0) for (const n of r.road) push(findComp(null, n), Math.min(20, start + 1), "Road", "regular");
  }
  for (const n of r.palace) push(findComp("crown-of-eternal-frost", n), Math.min(20, start + 4), "Palace", "regular");
  push(findComp("crown-of-eternal-frost", "Severance of the Primordial Ward Network"), Math.min(20, start + 4), "Palace", "boss");
  push(findComp("final-encounter-and-recovery", "The Forsaken Claus"), Math.min(20, start + 5), "Final", "boss");
  return fights;
}
const foesOf = (comp, L, heroes) => groupFor(comp.enc, heroes).flatMap(g => Array.from({ length: g.count }, () => monster(g.creature, L, heroes)));

// ---------- fresh-party fight table ----------
function newStats() { return { drops: 0, deaths: [], signatures: {}, heals: 0, shields: 0, lrUsed: 0, rescues: 0 }; }
function pct(x, n) { return n ? 100 * x / n : 0; }
function quant(arr, q) { if (!arr.length) return 0; const s = [...arr].sort((a, b) => a - b); return s[Math.min(s.length - 1, Math.floor(q * (s.length - 1) + 0.5))]; }
function runScenario(comp, L, heroes, n) {
  const R = rng(hashSeed(comp.event.id + "|" + comp.enc.name + "|" + L + "|" + heroes));
  let win = 0, defeat = 0, unresolved = 0, deathFights = 0, dropFights = 0, lostFrac = [], rounds = [], dealtPR = [], takenPR = [];
  for (let i = 0; i < n; i++) {
    const party = PARTY[heroes].map(c => hero(c, L)), maxHp = party.reduce((t, h) => t + h.max, 0);
    const st = newStats();
    const r = fight(party, foesOf(comp, L, heroes), { R, stats: st });
    if (r.outcome === "win") win++; else if (r.outcome === "defeat") defeat++; else unresolved++;
    if (st.deaths.length) deathFights++; if (r.drop) dropFights++;
    lostFrac.push(r.hpLost / maxHp); rounds.push(r.rounds); dealtPR.push(r.dealt / r.rounds); takenPR.push(r.taken / r.rounds);
  }
  const mean = a => a.reduce((x, y) => x + y, 0) / a.length;
  return { event: comp.event.title, area: comp.event.area, composition: comp.enc.name, L, heroes, n, win: pct(win, n), defeat: pct(defeat, n), unresolved: pct(unresolved, n),
    death: pct(deathFights, n), drop: pct(dropFights, n), hpLost: 100 * mean(lostFrac), hpLost90: 100 * quant(lostFrac, 0.9), rounds: quant(rounds, 0.5), rounds90: quant(rounds, 0.9),
    dealtPerRound: mean(dealtPR), takenPerRound: mean(takenPR) };
}
// Bands (MODEL): deadly at 2% or more party defeats or 3% or more fights with a hero death; hard when half or more
// of fights drop a hero; trivial when the party loses under 5% of its hit points on average, drops nobody in 99% of
// fights and needs two rounds or fewer.
function band(r) {
  if (r.defeat >= 2 || r.death >= 3) return "deadly";
  if (r.drop >= 50) return "hard";
  if (r.hpLost < 5 && r.drop < 1 && r.rounds <= 2) return "trivial";
  return "in band";
}
function fightTable(n) {
  const rows = [];
  for (const comp of compositions()) {
    const levels = [...new Set(PRESETS.map(s => levelFor(comp, s)))];
    for (const L of levels) for (const heroes of [3, 4, 5]) { const r = runScenario(comp, L, heroes, n); r.band = band(r); rows.push(r); }
  }
  return rows;
}

// ---------- whole campaigns ----------
// Recovery (MODEL of Rest, Death and Defeat): each fight 1 hour, travel between districts 2 hours, short rest 1 hour,
// long rest 8 hours and one per 24 hours (the party waits if it needs one sooner), a long rest in the Sanctum before the
// Forsaken Claus. "Rules-aligned": after a won fight a long rest below 50% hit points or a third of spell slot levels
// (75% / 60% before a guardian or boss), otherwise a short rest below 70% (85%). "Pressing on": long rest below 35% or
// 20% (60% / 40%), short rest below 55% (70%). Withdrawal: at the end of a round with half the party down or under 25% of
// its hit points while the enemies keep over 20% of theirs; every melee enemy gets one opportunity attack; the party rests
// and comes back to the same creatures with their hit points and spent powers, at most three times. A dead hero is
// replaced by a fresh one of the same class at the next district, the palace or the final summoning.
const POLICIES = {
  "Rules-aligned": { long: [0.5, 1 / 3], longBoss: [0.75, 0.6], short: 0.7, shortBoss: 0.85 },
  "Pressing on": { long: [0.35, 0.2], longBoss: [0.6, 0.4], short: 0.55, shortBoss: 0.7 }
};
function partyState(party) {
  const lv = party.filter(h => !h.dead);
  const hp = lv.reduce((t, h) => t + h.hp, 0) / Math.max(1, lv.reduce((t, h) => t + h.max, 0));
  const sMax = lv.reduce((t, h) => t + slotLevelsMax(h), 0), sNow = lv.reduce((t, h) => t + slotLevels(h), 0);
  return { hp, slots: sMax ? sNow / sMax : 1, slotLevels: sNow, slotMax: sMax, hpNow: lv.reduce((t, h) => t + h.hp, 0), hpMax: lv.reduce((t, h) => t + h.max, 0) };
}
function shortRest(party, R) {
  for (const h of party) {
    if (h.dead) continue;
    if (h.down) { h.down = false; h.stable = false; h.hp = Math.max(h.hp, 1); }
    while (h.hd > 0 && h.hp < h.max * 0.85) { h.hd--; h.hp = Math.min(h.max, h.hp + d(R, h.die) + 2); }
    if (h.cls === "Fighter") { h.surge = h.L >= 2 ? (h.L >= 17 ? 2 : 1) : 0; h.wind = 1; }
    if (h.cls === "Wizard" && h.recovery > 0) { h.recovery = 0; let budget = Math.ceil(h.L / 2); for (let i = Math.min(5, h.slots.length) - 1; i >= 0 && budget > 0; i--) while (h.slots[i] < h.slotsMax[i] && budget >= i + 1) { h.slots[i]++; budget -= i + 1; } }
  }
}
function longRest(party) {
  for (const h of party) {
    if (h.dead) continue;
    h.down = false; h.stable = false; h.hp = h.max; h.hd = Math.min(h.L, h.hd + Math.max(1, Math.floor(h.L / 2))); h.slots = [...h.slotsMax];
    if (h.cls === "Fighter") { h.surge = h.L >= 2 ? (h.L >= 17 ? 2 : 1) : 0; h.wind = 1; }
    if (h.cls === "Wizard") h.recovery = 1;
  }
}
function levelUp(party, L) {
  return party.map(h => {
    if (h.dead || h.L === L) return h;
    const n = hero(h.cls, L), lostHp = h.max - h.hp;
    n.hp = Math.max(h.down ? 0 : 1, n.max - lostHp); n.down = h.down; n.stable = h.stable; n.hd = Math.min(L, h.hd + (L - h.L));
    n.slots = n.slotsMax.map((m, i) => Math.max(0, m - ((h.slotsMax[i] || 0) - (h.slots[i] || 0))));
    n.surge = h.surge; n.wind = h.wind; n.recovery = h.recovery; return n;
  });
}
function runCampaign(routeName, start, heroes, policyName, seed) {
  const R = rng(seed), pol = POLICIES[policyName], fights = route(routeName, start);
  let party = PARTY[heroes].map(c => hero(c, fights[0].L));
  let clock = 0, lastLong = -24, longs = 0, shorts = 0, waited = 0, withdrawals = 0, deaths = 0, replaced = 0, tpd = false;
  const deathsAt = [];
  const checkpoints = {}, days = []; let day = { fights: 0, taken: 0, hpMax: partyState(party).hpMax, slotsStart: partyState(party).slotLevels, slotsSpent: 0, slotMax: partyState(party).slotMax };
  const closeDay = () => { days.push({ fights: day.fights, taken: day.taken / Math.max(1, day.hpMax), slots: day.slotMax ? day.slotsSpent / day.slotMax : 0 }); };
  const doLong = () => { const wait = Math.max(0, lastLong + 24 - clock); waited += wait; clock += wait + 8; lastLong = clock - 8; longRest(party); longs++; closeDay(); const s = partyState(party); day = { fights: 0, taken: 0, hpMax: s.hpMax, slotsStart: s.slotLevels, slotsSpent: 0, slotMax: s.slotMax }; };
  let prevStage = null;
  for (const [i, f] of fights.entries()) {
    if (f.stage !== prevStage) {
      if (prevStage !== null) clock += 2;
      if (["Air", "Fire", "Earth", "Water", "Palace", "Final"].includes(f.stage) && prevStage !== "Road") party = party.map(h => h.dead ? (replaced++, hero(h.cls, f.L)) : h);
      prevStage = f.stage;
    }
    party = levelUp(party, f.L);
    if (f.stage === "Final") doLong();
    const before = partyState(party);
    if (f.kind !== "regular") checkpoints[f.comp.enc.name] = { hp: before.hp, slots: before.slots };
    const foes = foesOf(f.comp, f.L, heroes);
    let tries = 0, res;
    for (;;) {
      const st = newStats(), slotBefore = partyState(party).slotLevels;
      res = fight(party, foes, { R, stats: st, allowWithdraw: true, withdrawals: tries, rescue: true });
      deaths += st.deaths.length; for (const c of st.deaths) deathsAt.push(f.stage + ": " + f.comp.enc.name + " (level " + f.L + ", " + c + ")"); day.taken += res.taken; day.slotsSpent += Math.max(0, slotBefore - partyState(party).slotLevels); clock += 1;
      if (res.outcome !== "withdraw") break;
      tries++; withdrawals++;
      doLong();
    }
    day.fights++;
    if (res.outcome === "defeat" || !party.some(h => !h.dead)) { tpd = true; break; }
    // recovery before the next fight
    const next = fights[i + 1]; if (!next) break;
    const s = partyState(party), boss = next.kind !== "regular";
    const [lh, ls] = boss ? pol.longBoss : pol.long;
    if (next.stage !== "Final" && (s.hp < lh || s.slots < ls)) doLong();
    else if (s.hp < (boss ? pol.shortBoss : pol.short) || party.some(h => h.down)) { clock += 1; shortRest(party, R); shorts++; }
  }
  closeDay();
  return { tpd, deaths, deathsAt, replaced, longs, shorts, waited, withdrawals, hours: clock, checkpoints, days, completed: !tpd };
}
function campaignTable(n) {
  const rows = [];
  for (const policy of Object.keys(POLICIES)) for (const routeName of Object.keys(ROUTES)) for (const start of PRESETS) for (const heroes of [3, 4, 5]) {
    const runs = []; for (let i = 0; i < n; i++) runs.push(runCampaign(routeName, start, heroes, policy, hashSeed(policy + routeName + start + "|" + heroes + "|" + i)));
    const mean = f => runs.reduce((t, r) => t + f(r), 0) / n;
    const cps = {};
    for (const r of runs) for (const [k, v] of Object.entries(r.checkpoints)) { (cps[k] ||= { hp: [], slots: [] }); cps[k].hp.push(v.hp); cps[k].slots.push(v.slots); }
    const allDays = runs.flatMap(r => r.days.filter(x => x.fights > 0));
    const at = {}; for (const r of runs) for (const x of r.deathsAt) at[x] = (at[x] || 0) + 1;
    rows.push({ policy, route: routeName, start, heroes, n, deathsAt: Object.entries(at).sort((a, b) => b[1] - a[1]),
      noDeath: pct(runs.filter(r => r.completed && !r.deaths).length, n), afterDeath: pct(runs.filter(r => r.completed && r.deaths).length, n), tpd: pct(runs.filter(r => r.tpd).length, n),
      longs: mean(r => r.longs), shorts: mean(r => r.shorts), waited: mean(r => r.waited), withdrawals: mean(r => r.withdrawals), hours: mean(r => r.hours),
      days: allDays.length / n, fightsPerDay: allDays.reduce((t, x) => t + x.fights, 0) / Math.max(1, allDays.length),
      dayTaken: 100 * allDays.reduce((t, x) => t + x.taken, 0) / Math.max(1, allDays.length), dayTaken90: 100 * quant(allDays.map(x => x.taken), 0.9),
      daySlots: 100 * allDays.reduce((t, x) => t + x.slots, 0) / Math.max(1, allDays.length),
      checkpoints: Object.fromEntries(Object.entries(cps).map(([k, v]) => [k, { hp: 100 * v.hp.reduce((a, b) => a + b, 0) / v.hp.length, minHp: 100 * Math.min(...v.hp), slots: 100 * v.slots.reduce((a, b) => a + b, 0) / v.slots.length }])) });
  }
  return rows;
}

// ---------- report ----------
const f1 = x => (Math.round(x * 10) / 10).toFixed(1);
const f0 = x => String(Math.round(x));
function report(fightRows, campRows, opts) {
  const L = [];
  L.push("# Winter attrition run", "", "Seed " + BASE_SEED + "; " + opts.fights + " fights per fight row, " + opts.campaigns + " campaigns per campaign row. Generated by node tools/winter_attrition.js" + (opts.quick ? " --quick" : "") + ".", "");
  L.push("## Fights, fresh party, at the levels the presets meet them", "", "| Event | Composition | Level | Heroes | Victory | Defeat | Death | Drop | HP lost | HP lost, 90th | Rounds | Party damage / round | Creature damage / round | Band |", "|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---|");
  for (const r of fightRows) L.push(`| ${r.event} | ${r.composition} | ${r.L} | ${r.heroes} | ${f1(r.win)}% | ${f1(r.defeat)}% | ${f1(r.death)}% | ${f0(r.drop)}% | ${f0(r.hpLost)}% | ${f0(r.hpLost90)}% | ${r.rounds} | ${f0(r.dealtPerRound)} | ${f0(r.takenPerRound)} | ${r.band} |`);
  const count = {}; for (const r of fightRows) count[r.band] = (count[r.band] || 0) + 1;
  L.push("", "Bands: " + Object.entries(count).map(([k, v]) => k + " " + v).join(", ") + " of " + fightRows.length + " rows.", "");
  L.push("## Whole campaigns", "", "| Recovery | Route | Start | Heroes | No death | Finished after a death | Total party defeat | Long rests | Short rests | Hours waited | Withdrawals | Days | Fights per day | Damage per day | Damage per day, 90th | Slots per day |", "|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|");
  for (const r of campRows) L.push(`| ${r.policy} | ${r.route} | ${r.start} | ${r.heroes} | ${f1(r.noDeath)}% | ${f1(r.afterDeath)}% | ${f1(r.tpd)}% | ${f1(r.longs)} | ${f1(r.shorts)} | ${f1(r.waited)} | ${f1(r.withdrawals)} | ${f1(r.days)} | ${f1(r.fightsPerDay)} | ${f0(r.dayTaken)}% | ${f0(r.dayTaken90)}% | ${f0(r.daySlots)}% |`);
  L.push("", "## Party state on reaching each guardian and boss (mean hit points / lowest / spell slots)", "", "| Recovery | Route | Start | Heroes | " + ["Astravex, the Hope Eater", "Vaeloria, the Silent Song", "Ignarok, the Black Hearth", "Gildrath, the Hoarder", "Crysalith, the Heartless", "Severance of the Primordial Ward Network", "The Forsaken Claus"].map(n => n.split(",")[0].replace("Severance of the Primordial Ward Network", "Morvanna")).join(" | ") + " |", "|---|---|---:|---:|---|---|---|---|---|---|---|");
  for (const r of campRows) L.push(`| ${r.policy} | ${r.route} | ${r.start} | ${r.heroes} | ` + ["Astravex, the Hope Eater", "Vaeloria, the Silent Song", "Ignarok, the Black Hearth", "Gildrath, the Hoarder", "Crysalith, the Heartless", "Severance of the Primordial Ward Network", "The Forsaken Claus"].map(k => { const c = r.checkpoints[k]; return c ? f0(c.hp) + "/" + f0(c.minHp) + "/" + f0(c.slots) : "–"; }).join(" | ") + " |");
  return L.join("\n") + "\n";
}
function main() {
  const args = process.argv.slice(2), quick = args.includes("--quick");
  const jsonAt = args.indexOf("--json");
  const opts = { quick, fights: quick ? 60 : 1000, campaigns: quick ? 20 : 300 };
  const fightRows = fightTable(opts.fights), campRows = campaignTable(opts.campaigns);
  process.stdout.write(report(fightRows, campRows, opts));
  if (jsonAt >= 0) fs.writeFileSync(args[jsonAt + 1], JSON.stringify({ seed: BASE_SEED, ...opts, fights: fightRows, campaigns: campRows }, null, 1));
}
module.exports = { rng, hashSeed, parseExpr, roll, hero, monster, makeMonster, fight, events, compositions, route, levelFor, runScenario, band, fightTable, runCampaign, campaignTable, report, PRESETS, ROUTES, PARTY, newStats, foesOf };
if (require.main === module) main();
