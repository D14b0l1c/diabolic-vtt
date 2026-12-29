"use strict";
// Diabolic VTT - what the `effects` list of an item, a feat or a feature (docs/import-formats.md, "Effects") does on a hero's sheet.
// The game carries out what holds by itself for as long as the hero has the thing: numbers, resistances, proficiencies, spells,
// advantage. Whatever needs a moment, a choice, a die or somebody else stays with the table and is answered in `left`.
// A number that the entry also has in a field of its own (acBonus, saveBonus...) is that field's: it never counts twice.
// Pure, and shared with the browser: no other module is needed.
//   read(entry, { level, weapon, feat, has }) -> { bag, operations, boon, spells, features, left }
//     bag         numbers in the words of derive-sheet.js (acBonus, abilityBonus, resistances, proficiencies...)
//     operations  what has no such word (a limit, a fixed value), in those of effects.js
//     boon        what counts while a die is rolled (play-powers.js): checkAdv, checkAdvOn, saveAdv, saveAdvCond, deathAdv, adv, immune
//     spells      spells with uses of their own: [{ id, uses }]
//     features    things with a counter, and abilities given: [{ id, name, uses }]
const ABIL = ["str", "dex", "con", "int", "wis", "cha"];
const SKILLS = ["Acrobatics", "Animal Handling", "Arcana", "Athletics", "Deception", "History", "Insight", "Intimidation", "Investigation", "Medicine", "Nature", "Perception",
  "Performance", "Persuasion", "Religion", "Sleight of Hand", "Stealth", "Survival"];
const DAMAGE = ["acid", "bludgeoning", "cold", "fire", "force", "lightning", "necrotic", "piercing", "poison", "psychic", "radiant", "slashing", "thunder"];
const FIELD = { ac: "acBonus", attack: "attackBonus", damage: "damageBonus", saves: "saveBonus", abilityChecks: "abilityCheckBonus", spellAttack: "spellAttackBonus", spellDc: "spellDcBonus",
  speed: "speedBonus", hpMax: "hpMaxBonus", initiative: "initiativeBonus" };
const DEFENSE = { resistance: "resistances", immunity: "immunities", vulnerability: "vulnerabilities" };
const WEARER = /^(the )?(hero|wearer|bearer|holder|wielder|owner|user|carrier|self|you)$/i;
const record = v => v !== null && typeof v === "object" && !Array.isArray(v), list = v => v === undefined || v === null ? [] : Array.isArray(v) ? v : [v];
const slug = v => String(v).toLowerCase().replace(/['\u2019]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
const title = id => String(id).split("-").map(w => (w ? w[0].toUpperCase() + w.slice(1) : w)).join(" ");
const skillOf = id => SKILLS.find(s => slug(s) === slug(id)) || null;
// "long rest" and "short rest" are the two the sheet's counters know; dawn and the like stay with the table
const recharge = v => (/^(a )?long[ -]rest$/i.test(String(v || "").trim()) ? "long-rest" : /^(a )?short([ -]or[ -]long)?[ -]rest$/i.test(String(v || "").trim()) ? "short-or-long-rest" : null);
// what an effect is at this level: its own numbers, or those of the last stage reached
function at(e, level) {
  const s = list(e.levels).filter(l => record(l) && l.level <= level).pop();
  return s ? { ...e, ...(s.value !== undefined ? { value: s.value } : {}), ...(s.uses !== undefined ? { uses: s.uses } : {}) } : e;
}
// It holds by itself, on the one who has the thing, for as long as they have it.
const holds = e => !e.when && !e.stage && !e.choose && !e.dice && !e.save && !e.usedUp && !e.plus && !e.charges && !e.uses && !e.concentration && (!e.action || e.action === "none")
  && (!e.recharge || /^at will$/i.test(e.recharge)) && (!e.target || WEARER.test(e.target)) && (!e.duration || e.duration.kind === "permanent" || (e.duration.kind === "event" && e.duration.event === "unequip"));

function read(entry, { level = 20, weapon = false, feat = false, has = () => false } = {}) {
  const bag = {}, operations = [], boon = {}, spells = [], features = [], left = [];
  const out = { bag, operations, boon, spells, features, left };
  if (!record(entry)) return out;
  const own = k => (entry[k] !== undefined && entry[k] !== null) || has(k), name = String(entry.name || title(entry.id || "thing"));
  const join = (to, k, v) => { to[k] = [...new Set([...(to[k] || []), ...v])]; };
  const counter = (id, words, max, back) => { if (!features.some(f => f.id === id)) features.push({ id, name: words, uses: { max, recharge: back } }); };
  const thing = slug(entry.id && String(entry.id).split(":").pop() || name).slice(0, 40);
  // a thing with charges that a rest brings back has a counter for them
  const charges = record(entry.charges) ? entry.charges : null;
  if (charges && Number.isInteger(charges.max) && charges.max > 0 && recharge(charges.recharge)) counter("item-" + thing + "-charges", name + ": charges", charges.max, recharge(charges.recharge));
  // something eaten, drunk or thrown gives nothing by being carried
  if (entry.consumable === true) { left.push(...list(entry.effects).filter(record)); return out; }
  for (const raw of list(entry.effects)) {
    if (!record(raw)) continue;
    if (Number.isInteger(raw.level) && raw.level > level) continue; // not yet
    const e = at(raw, level);
    if (!apply(e)) left.push(raw);
  }
  // Answers whether the game carries it out. A thing with uses keeps its words with the table and gets a counter.
  function apply(e) {
    const uses = Number.isInteger(e.uses) && e.uses > 0 && !e.stage && !e.choose ? { max: e.uses, recharge: recharge(e.recharge) } : null;
    if (uses && uses.recharge && e.kind === "grant" && e.category === "spell" && !e.when && (!e.target || WEARER.test(e.target))) { for (const id of list(e.id)) if (!spells.some(s => s.id === id)) spells.push({ id, uses }); return true; }
    if (uses && uses.recharge) { const what = e.name || (list(e.id).length === 1 ? title(list(e.id)[0]) : title(e.kind)); counter("item-" + thing + "-" + slug(what).slice(0, 40), what === name ? name : name + ": " + what, uses.max, uses.recharge); return false; }
    // advantage on a save "against being frightened" is one that a lasting help can say
    const against = e.kind === "roll-mode" && e.mode === "advantage" && list(e.roll).every(r => r === "save") && /^against (?:being |becoming )?([a-z]+)$/i.exec(e.when || "");
    if (against && holds({ ...e, when: undefined })) { join(boon, "saveAdvCond", [against[1].toLowerCase()]); return true; }
    if (!holds(e)) return false;
    switch (e.kind) {
      case "add": case "minimum": case "maximum": case "set": return list(e.stat).length > 0 && list(e.stat).map(stat => number(e, stat)).every(Boolean);
      case "defense": {
        const key = DEFENSE[e.mode]; if (!key) return false;
        if (!own(key)) join(bag, key, list(e.damage).flatMap(d => (d === "all" ? DAMAGE : [d])));
        return true;
      }
      case "condition-immunity": join(boon, "immune", list(e.id)); return true;
      case "roll-mode": return e.mode === "advantage" && list(e.roll).map(edge).every(Boolean);
      case "grant": return granted(e);
      default: return false;
    }
  }
  function number(e, stat) {
    if (!Number.isInteger(e.value)) return false;
    const ability = /^ability\.(...)$/.exec(stat), k = ability && ability[1];
    // up to a limit (20 for a feat, which the sheet keeps by itself): the limit on a thing stays with the table
    const capped = Number.isInteger(e.highest) && !(k && (e.highest >= 30 || (e.highest === 20 && feat)));
    if (e.kind === "add") {
      if (capped) return false;
      if (k) { if (!own("abilityBonus")) (bag.abilityBonus ||= {})[k] = (bag.abilityBonus[k] || 0) + e.value; return true; }
      if (stat === "criticalThreshold") { if (weapon) return false; operations.push({ kind: "add", stat, value: e.value }); return true; }
      const key = FIELD[stat]; if (!key) return false;
      if (!own(key)) bag[key] = (bag[key] || 0) + e.value;
      return true;
    }
    // "your Strength is 19": the better score stays (2014), so on a thing a fixed score is the least it can be
    if (k) { if (e.kind === "maximum") return false; if (!own("abilitySet")) (bag.abilitySet ||= {})[k] = Math.max((bag.abilitySet[k] || 0), e.value); return true; }
    if (!["ac", "speed", "hpMax", "initiative"].includes(stat) && !(stat === "criticalThreshold" && !weapon)) return false;
    operations.push({ kind: e.kind, stat, value: e.value });
    return true;
  }
  function edge(roll) {
    const [kind, of] = String(roll).split("."), skill = of && skillOf(of);
    if (roll === "check") boon.checkAdv = true;
    else if (kind === "check" && ABIL.includes(of)) join(boon, "checkAdvOn", [of]);
    else if (kind === "check" && skill) join(boon, "checkAdvOn", [skill]);
    else if (roll === "save") { join(boon, "saveAdv", ["all"]); boon.deathAdv = true; }
    else if (kind === "save" && ABIL.includes(of)) join(boon, "saveAdv", [of]);
    else if (roll === "death-save") boon.deathAdv = true;
    else if (roll === "initiative") boon.initAdv = true;
    else if (roll === "attack") boon.adv = true;
    else return false;
    return true;
  }
  function granted(e) {
    const ids = list(e.id);
    if (e.category === "skill") { const known = ids.map(skillOf); if (!known.length || known.includes(null)) return false; const p = (bag.proficiencies ||= {}); if (!own("proficiencies")) join(p, "skills", known); return true; }
    if (e.category === "spell") { if (!own("spells")) join(bag, "spells", ids); return ids.length > 0; }
    // an ability by its name: the sheet lists it, and one the game knows ("evasion") works
    if (e.category === "ability") { for (const id of ids) if (!features.some(f => f.id === slug(id))) features.push({ id: slug(id), name: title(slug(id)), uses: null }); return ids.length > 0; }
    return false;
  }
  if (bag.proficiencies && !Object.keys(bag.proficiencies).length) delete bag.proficiencies;
  return out;
}

module.exports = Object.freeze({ read, SKILLS, recharge });
