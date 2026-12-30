// Diabolic VTT - the spells and weapons a character sheet names, found in the game's own lists (docs/sheet-pdf.md): a spell
// becomes one the hero can cast, a weapon it carries becomes an attack. A name is the same name or it is not: one that only looks
// alike is offered to the player (near), never taken. No rules text is made up here, and nothing is looked up elsewhere.
// Pure: no page, no network. sheet-pdf.js uses it.
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.SheetMatch = factory();
})(typeof globalThis === "object" ? globalThis : this, function () {
  const arr = v => (Array.isArray(v) ? v : []);
  const plain = s => String(s || "").toLowerCase().replace(/[\u2018\u2019]/g, "'").replace(/\s*[\[(][^\])]*[\])]/g, "").replace(/[^a-z0-9'+ ]+/g, " ").replace(/\s+/g, " ").trim();
  const slug = s => plain(s).replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 50) || "spell";

  // how many letters differ, counted no further than max
  function apart(a, b, max) {
    if (Math.abs(a.length - b.length) > max) return max + 1;
    let row = Array.from({ length: b.length + 1 }, (_, i) => i);
    for (let i = 1; i <= a.length; i++) {
      const next = [i];
      for (let j = 1; j <= b.length; j++) next.push(Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)));
      if (Math.min(...next) > max) return max + 1;
      row = next;
    }
    return row[b.length];
  }
  // the entry of a list with this name, or null. The free rules leave out whose spell it is ("Somebody's Acid Arrow").
  function find(list, name) {
    const n = plain(name); if (!n) return null;
    const is = want => arr(list).find(x => plain(x.name) === want) || null;
    return is(n) || (/^[a-z]+'s /.test(n) ? is(n.replace(/^[a-z]+'s /, "")) : null);
  }
  // the names of a list that look like this one, the likeliest first
  function near(list, name) {
    const n = plain(name), max = n.length < 5 ? 0 : n.length < 8 ? 1 : 2; if (!max) return [];
    return arr(list).map(x => ({ x, d: apart(n, plain(x.name), max) })).filter(o => o.d > 0 && o.d <= max).sort((a, b) => a.d - b.d || (a.x.name < b.x.name ? -1 : 1)).slice(0, 5).map(o => o.x);
  }

  // ---------- spells ----------
  const DAILY = ["cleric", "druid", "paladin", "wizard"]; // classes that prepare spells
  const ITEM = /\b(staff|wand|rod|ring|scroll|amulet|orb|robe|helm|boots|cloak)\b/i;
  const TIMES = [[/^1\s*BA\b/i, "1 bonus action"], [/^1\s*R\b/i, "1 reaction"], [/^1\s*A\b(?!.*\+)/i, "1 action"], [/^(\d+)\s*m\b/i, m => m[1] + " minute" + (m[1] === "1" ? "" : "s")], [/^(\d+)\s*h\b/i, m => m[1] + " hour" + (m[1] === "1" ? "" : "s")]];
  function castingTime(t) { for (const [re, to] of TIMES) { const m = re.exec(String(t || "").trim()); if (m) return typeof to === "string" ? to : to(m); } return /\+/.test(String(t)) ? "1 action" : ""; }
  // rows: [{ name, level, def?, source?, mark?, time?, range?, duration?, save? }]; def: the list's spell it is, when found. classes: the
  // hero's [{ classId, level }]. casters: the classes that cast. Answers { casting?, growth?, manual: [names cast without rules here],
  // unmarked: [classes whose prepared spells the sheet does not mark] }.
  function spells(rows, classes, casters) {
    const mine = arr(classes).map(c => c.classId).filter(c => casters.includes(c)), out = [], apartFrom = [], manual = [], seen = new Set(), unmarked = new Set();
    const marked = rows.some(r => r.mark === "P");
    for (const r of rows) {
      const id = r.def ? r.def.id : slug(r.name), source = String(r.source || "").toLowerCase(), level = r.def ? r.def.level : r.level;
      if (seen.has(id) || !Number.isInteger(level) || ITEM.test(source)) continue; // an item's spell costs the item's charges, not a slot
      const named = mine.find(c => source === c || source.startsWith(c + " (")), of = named || mine.find(c => r.def && arr(r.def.classes).includes(c)) || mine[0];
      const time = castingTime(r.time), about = r.def ? {} : { name: String(r.name).slice(0, 80), level, castingTime: time || "1 action", ...(r.range ? { range: String(r.range).slice(0, 80) } : {}), ...(r.duration ? { duration: String(r.duration).slice(0, 80), ...(/^concentration/i.test(r.duration) ? { concentration: true } : {}) } : {}), ...(r.save ? { save: r.save } : {}) };
      if (of) {
        // the sheet marks what is prepared, or a feature always has it ready; a sheet without marks lists what the hero uses
        const daily = level > 0 && DAILY.includes(of), ready = r.mark === undefined || r.mark === "P" || /always prepared/.test(source) || (source !== "" && !named);
        if (daily && !ready) { if (!marked) unmarked.add(of); if (of !== "wizard") continue; }
        out.push({ id, classId: of, ...about, ...(daily && ready ? { prepared: true } : {}), ...(r.def && !arr(r.def.classes).includes(of) ? { anyList: true } : {}) });
      } else apartFrom.push({ id, ...about, ...(r.def ? { name: r.def.name } : {}), ...(level > 0 ? { uses: { max: 1, recharge: "long-rest" } } : {}) });
      seen.add(id); if (!r.def) manual.push(String(r.name));
    }
    return { ...(out.length ? { casting: { spells: out.slice(0, 400) } } : {}), ...(apartFrom.length ? { growth: { spells: apartFrom.slice(0, 40) } } : {}), manual, unmarked: [...unmarked] };
  }

  // ---------- weapons and armor ----------
  const bonusOf = name => { const m = /\+\s*([1-3])\b/.exec(String(name)); return m ? Number(m[1]) : 0; };
  const bare = name => plain(name).replace(/\+\s*[1-3]\b/g, " ").replace(/\s+/g, " ").trim();
  // "+1 Longsword", "Daggers", "Crossbow, Light" -> the entry of the list, or null
  function thing(list, name) {
    const n = bare(name), turned = /,/.test(String(name)) ? bare(String(name).split(",").reverse().join(" ")) : "";
    for (const want of [n, n.replace(/s$/, ""), turned]) { const hit = want && arr(list).find(x => plain(x.name) === want || plain(String(x.name).split(",").reverse().join(" ")) === want); if (hit) return hit; }
    return null;
  }
  const signed = n => (n < 0 ? String(n) : n ? "+" + n : "");
  // the attack of a weapon with a hero's own numbers: { name, hit, dmg }, or null for one that does no damage. mods: { str, dex }.
  function attack(def, name, { mods, prof, trained }) {
    if (!def || !def.damage) return null;
    const plus = bonusOf(name), props = arr(def.properties), mod = def.kind === "ranged" ? mods.dex : props.includes("finesse") ? Math.max(mods.str, mods.dex) : mods.str;
    return { name: String(name).replace(/\s+/g, " ").trim().slice(0, 40), hit: mod + plus + (trained(def) ? prof : 0), dmg: (def.damage + signed(mod + plus) + (def.damageType ? " " + def.damageType : "")).slice(0, 40) };
  }
  // Armor Class of the best armor among these names, or null when there is none
  function armorClass(list, names, dex) {
    let best = null, shield = 0;
    for (const name of names) {
      const def = thing(list, name) || thing(list, String(name) + " armor"); if (!def) continue;
      if (def.category === "shield") { shield = Math.max(shield, 2 + bonusOf(name)); continue; }
      if (!Number.isInteger(def.baseAc)) continue;
      const most = /^max(\d)$/.exec(String(def.dex)), ac = def.baseAc + bonusOf(name) + (def.dex === "full" ? dex : most ? Math.min(dex, Number(most[1])) : 0);
      best = Math.max(best ?? 0, ac);
    }
    return best === null ? null : best + shield;
  }
  return { find, near, thing, spells, attack, armorClass, castingTime, plain };
});
