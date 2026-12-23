// Diabolic VTT - monster scaling shared by the server and the DM panel.
// Reads a profile from app/monster-profiles (see "Dynamic Monster Profiles") and builds the monster at level L.
(function (root) {
  const fl = Math.floor, ABIL = ["str", "dex", "con", "int", "wis", "cha"];
  const pos = (v, max) => Number.isFinite(v) && v > 0 && v <= max;
  const tier = L => (L <= 4 ? 1 : L <= 10 ? 2 : 3);
  const mod = s => fl((s - 10) / 2);
  const sign = n => (n >= 0 ? "+" : "") + n;
  const clampL = L => Math.min(20, Math.max(1, fl(Number(L)) || 1));
  // the shared baseline (Lair Scaling), with each profile's validated overrides on top
  function build(p, L) {
    L = clampL(L);
    const H = Math.ceil(L / 2), T = tier(L), pb = 2 + fl((L - 1) / 4), sc = (p && p.scaling) || {};
    const lin = (o, b, d) => (o && Number.isFinite(o.base) && (o.levelDivisor === undefined || pos(o.levelDivisor, 20)) ? o : null) ? o.base + fl(L / (o.levelDivisor || d)) : b + fl(L / d);
    const hp = sc.hp && Number.isFinite(sc.hp.base) && Number.isFinite(sc.hp.perLevel) ? sc.hp.base + sc.hp.perLevel * L : 15 + 10 * L;
    const die = sc.damage && [4, 6, 8, 10, 12].includes(sc.damage.dieSides) ? sc.damage.dieSides : 8;
    const attacks = sc.attacks && pos(sc.attacks.fixed, 5) ? sc.attacks.fixed : T;
    const abil = {};
    for (const k of ABIL) abil[k] = Number((p && p.baseAttributes || {})[k]) || 10;
    for (const inc of (p && p.attributeIncreases) || []) if (inc.level <= L) for (const k of ABIL) if (inc[k]) abil[k] = Math.min(20, abil[k] + inc[k]);
    const saves = {}; for (const k of ABIL) saves[k] = mod(abil[k]) + (((p && p.saves) || []).includes(k) ? pb : 0);
    const skills = Object.entries((p && p.skills) || {}).map(([s, k]) => ({ name: s, bonus: mod(abil[k] || 10) + pb }));
    const passive = 10 + ((skills.find(s => s.name === "perception") || {}).bonus ?? mod(abil.wis));
    const abilities = ((p && p.abilities) || []).filter(a => a.level <= L);
    const next = ((p && p.abilities) || []).filter(a => a.level > L);
    let spells = null;
    if (p && p.spellcasting) {
      const sp = p.spellcasting, row = (sp.budget || []).filter(b => b.level <= L).pop();
      spells = { ability: sp.ability, maxSpellLevel: row ? row.maxSpellLevel : 0, uses: row ? row.uses : 0,
        list: (sp.spells || []).filter(s => s.level <= L && (!row || s.spellLevel <= row.maxSpellLevel)) };
    }
    return { L, H, T, pb, hp, ac: lin(sc.ac, 12, 3), dc: saveDC(p, L).dc, atk: 3 + H, dmg: `${1 + fl(L / 4)}d${die}+${H}`,
      attacks, init: H, special: `${H}d10`, big: `${2 * H}d10`, abil, saves, skills, passive, abilities, next, spells,
      defenses: (p && p.defenses) || {} };
  }
  // A monster's own save DC at level L and the formula it comes from: the profile's scaling.dc (base + floor(L / levelDivisor)),
  // else the shared baseline 10 + floor(L / 2); always the number build() gives. A room check with dc "monster" uses it.
  function saveDC(p, L) {
    L = clampL(L);
    const o = p && p.scaling && p.scaling.dc, ok = o && Number.isFinite(o.base) && (o.levelDivisor === undefined || pos(o.levelDivisor, 20));
    const base = ok ? o.base : 10, d = (ok && o.levelDivisor) || 2;
    return { L, dc: base + fl(L / d), formula: `${base} + floor(L/${d})` };
  }
  function umbraeth(L) {
    L = clampL(L);
    const H = Math.ceil(L / 2), T = tier(L);
    return { L, H, T, hp: 20 + 15 * L, ac: 13 + fl(L / 3), atk: 3 + H, dc: 11 + fl(L / 2), saves: 1 + H,
      claw: `${1 + fl(L / 3)}d8+${2 + fl(L / 4)}`, claws: T, grasp: `${L + 1}d6`, graspSize: [10, 20, 30][T - 1],
      legendary: T, resist: L <= 4 ? 0 : L <= 8 ? 1 : L <= 12 ? 2 : 3 };
  }
  // "Haunted Dolls" / "Frankenstein’s Monster" -> "haunteddoll" / "frankensteinsmonster"
  // A lair's whole group as one fair fight (balance ruling, 2026-12-23): L the heroes' average level, P the heroes who went
  // in, N the creatures the hidden die gave. The group's health and its attacks each round follow P and are shared out among
  // the N, so four creatures are no deadlier than one. K = ceil(L/6).
  function group(L, P, N) {
    L = clampL(L); P = Math.min(12, Math.max(1, fl(Number(P)) || 1)); N = Math.min(12, Math.max(1, fl(Number(N)) || 1));
    // a hero alone meets three quarters of that health and a strike one point lighter (ruling of 2026-12-23, lone hero)
    const H = Math.ceil(L / 2), K = Math.ceil(L / 6), total = Math.ceil(P * (8 + 4 * L + Math.min(8, L)) * (P === 1 ? 1 - 0.1 * (N - 1) : 1)), plus = Math.max(0, H - 1 - (L === 1 || P === 1 ? 1 : 0));
    return { L, H, K, P, N, total, hp: Math.ceil(total / N), ac: 13 + fl(L / 4), atk: 3 + fl(L / 3), dmg: `${K}d4+${plus}`, dc: 10 + fl(L / 3),
      area: `${K}d4+${fl(H / 2)}`, slots: P, twist: 10 + fl(L / 3), trap: 12 + fl(L / 3) };
  }
  // The group's own powers under that ruling (moves: engine/monster-moves.js): one on a hero does a strike's damage and none
  // on a save, one on an area the area's and half on a save, on at most P heroes; a condition holds for one round.
  const fit = (moves, g) => moves.filter(m => m.dc && (m.dice || m.cond)).map(m => ({ name: m.name, abil: m.abil, dc: g.dc, dice: m.dice ? (m.area ? g.area : g.dmg) : "", type: m.type || "", half: !!(m.dice && m.area),
    cond: m.cond || "", rounds: 1, area: !!(m.dice && m.area), targets: g.P, range: m.range, once: true, magic: m.magic }));
  // One attack on each hero in a round, whoever of the group makes it: the heroes (ids) the group may still strike, nearest
  // first as given. Attacks left over when every hero in reach has had one are lost.
  const unstruck = (heroes, struck) => heroes.filter(id => !struck.includes(id));
  // how many of the group's P attacks one creature makes this round: shared among the A still standing, the rest taking turns
  const share = (P, A, i, round) => (A > 0 ? fl(P / A) + ((((i + round) % A) + A) % A < P % A ? 1 : 0) : 0);
  // The villain of that ruling, for P heroes: his claws follow P, and what his Essences add is held to these limits
  // (one empowered hit a round, a burst, health back from one budget for the whole fight).
  function villain(L, P) {
    L = clampL(L); P = Math.min(12, Math.max(1, fl(Number(P)) || 1));
    const H = Math.ceil(L / 2), K = Math.ceil(L / 6), hp = P * (12 + 2 * L);
    return { L, H, T: tier(L), K, P, hp, ac: 13 + fl(L / 4), atk: 4 + fl(L / 3), dc: 11 + fl(L / 3), saves: 1 + H, claw: `${K}d4+${Math.max(0, H - 2)}`, claws: P,
      empowered: Math.ceil(H * Math.min(P, 4) / 4), burst: `${K}d6`, regen: Math.ceil(L / 2), stand: Math.ceil(hp / 12), budget: Math.ceil(hp / 4), back: `${K}d4` };
  }
  const key = n => String(n || "").toLowerCase().replace(/[’']/g, "").replace(/[^a-z]/g, "").replace(/s$/, "");
  // scaled trap and hazard difficulties (campaign note: Lair Scaling). H = half the level, rounded up
  function traps(L) {
    L = clampL(L); const H = Math.ceil(L / 2);
    return [{ name: "Easy", dc: 10 + fl(L / 4), dmg: `${H}d6` }, { name: "Medium", dc: 12 + fl(L / 3), dmg: `${H}d8` }, { name: "Hard", dc: 14 + fl(L / 2), dmg: `${H}d10` }];
  }
  const api = { build, saveDC, umbraeth, group, share, fit, unstruck, villain, traps, key, mod, sign, tier, clampL, ABIL };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.Scaling = api;
})(this);
