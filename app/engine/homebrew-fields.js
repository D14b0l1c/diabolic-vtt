// Diabolic VTT - the standard 5e fields of every kind of homebrew: what an import looks for, what each is called on a page, and how an
// answer somebody types is read. One list for every way in: a PDF, pasted text, a table, a file with errors (docs/homebrew-pdf.md).
// The fields are those the rules catalog and the database keep (rules-catalog.js FIELDS); a test holds the two together. A monster's are
// in monster-statblock.js.
//   of(kind)                       the fields, in the order a rulebook has them: { key, label, how, ask, example, help, options, skip }
//                                  ask: "must" the game cannot use the entry without it, "usual" a rulebook always says it, "more" the rest
//   read(kind, key, text)          the value, or a FieldError in words for the person
//   show(kind, key, value)         a value as the text a person would type
//   gaps(raw, findings)            the boxes of an entry: [{ path, label, help, box, options, value, skip, why, optional, found }]
//   fill(raw, findings, answers)   { raw, skipped, wrong } with the answers put in; an empty answer leaves its field out
//   stuck(raw, findings)           what is wrong with an entry and no box can put right, in words
// raw is an entry of a homebrew file: { kind, id, name, dmOnly, data }. Pure: no page, no files; the browser and the server use the same.
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory(require("./monster-statblock.js"), () => require("./improvised-actions.js"));
  else root.HomebrewFields = factory(root.MonsterStatblock, () => root.ImprovisedActions);
})(typeof globalThis === "object" ? globalThis : this, function (Statblock, improvised) {
  "use strict";
  class FieldError extends Error {}
  const ABILITIES = { strength: "str", dexterity: "dex", constitution: "con", intelligence: "int", wisdom: "wis", charisma: "cha" };
  const SCHOOLS = ["abjuration", "conjuration", "divination", "enchantment", "evocation", "illusion", "necromancy", "transmutation"];
  const DAMAGE = ["acid", "bludgeoning", "cold", "fire", "force", "lightning", "necrotic", "piercing", "poison", "psychic", "radiant", "slashing", "thunder"];
  const CLASSES = ["barbarian", "bard", "cleric", "druid", "fighter", "monk", "paladin", "ranger", "rogue", "sorcerer", "warlock", "wizard"];
  const SKILLS = ["Acrobatics", "Animal Handling", "Arcana", "Athletics", "Deception", "History", "Insight", "Intimidation", "Investigation", "Medicine", "Nature", "Perception", "Performance", "Persuasion", "Religion", "Sleight of Hand", "Stealth", "Survival"];
  const PROPERTIES = ["ammunition", "finesse", "heavy", "light", "loading", "reach", "special", "thrown", "two-handed", "versatile"];
  const RARITIES = ["common", "uncommon", "rare", "very rare", "legendary", "artifact", "varies"];
  const plain = v => String(v).normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
  const slug = v => String(v).normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase().replace(/['\u2019]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");

  // ---------- what an effect does, in words ----------
  const STATS = { ac: "armor class", speed: "speed", attack: "attack rolls", damage: "damage", saves: "saving throws", abilityChecks: "ability checks", initiative: "initiative", spellAttack: "spell attacks", spellDc: "spell save DC", hpMax: "hit points", ...Object.fromEntries(Object.entries(ABILITIES).map(([w, k]) => ["ability." + k, w[0].toUpperCase() + w.slice(1)])) };
  const ROLLS = { attack: "attack rolls", check: "ability checks", save: "saving throws", initiative: "initiative", "death-save": "death saving throws" }, BOUNDS = { set: "is", minimum: "is at least", maximum: "is at most" };
  const ENDS = { "short-rest": "a short rest", "long-rest": "a long rest", "encounter-end": "the end of the fight", death: "death", "campaign-end": "the end of the campaign", "concentration-end": "the end of concentration", unequip: "it is taken off" };
  // ---------- what a condition of one's own does: a fixed list, each a thing the rules of the 2014 conditions do already (conditions-2014.js) ----------
  const DOES = Object.freeze({ "attack-advantage": "Advantage on its attack rolls", "attack-disadvantage": "Disadvantage on its attack rolls", "check-advantage": "Advantage on ability checks", "check-disadvantage": "Disadvantage on ability checks",
    "save-advantage": "Advantage on saving throws", "save-disadvantage": "Disadvantage on saving throws",
    ...Object.fromEntries(Object.entries(ABILITIES).flatMap(([w, k]) => { const W = w[0].toUpperCase() + w.slice(1); return [["save-" + k + "-advantage", `Advantage on ${W} saving throws`], ["save-" + k + "-disadvantage", `Disadvantage on ${W} saving throws`], ["fail-save-" + k, `Fails ${W} saving throws`]]; })),
    "attacked-with-advantage": "Attacks against it have advantage", "attacked-with-disadvantage": "Attacks against it have disadvantage", "critical-within-5": "A hit from within 5 feet is a critical hit", "no-actions": "Cannot act", "speed-zero": "Speed 0", "speed-half": "Speed halved" });
  const doing = x => { const k = plain(x); return Object.keys(DOES).find(c => plain(c) === k || plain(DOES[c]) === k) || bad(`"${x.slice(0, 60)}" is not something a condition can do. Choose from the list, such as Disadvantage on its attack rolls, Speed 0 or Cannot act; anything else belongs in the description.`); };
  const LEVEL = /^(?:level\s*)?(\d{1,2})\s*[:.)-]\s*(.+)$/is, wordOf = (map, w) => (Object.entries(map).find(([k, v]) => plain(v) === plain(w) || plain(k) === plain(w)) || [])[0];
  function change(x) {
    if (x.startsWith("{")) { try { return JSON.parse(x); } catch { bad(`"${x.slice(0, 60)}" cannot be read.`); } } // (what these words cannot say, as a file has it)
    let m = /^([+-]\s?\d{1,3})\s+(?:to\s+)?(.+)$/i.exec(x), k; if (m && (k = wordOf(STATS, m[2]))) return { kind: "add", stat: k, value: Number(m[1].replace(/\s/, "")) };
    m = /^(advantage|disadvantage)\s+(?:on|to)\s+(.+)$/i.exec(x); if (m && (k = wordOf(ROLLS, m[2]))) return { kind: "roll-mode", roll: k, mode: m[1].toLowerCase() };
    m = /^(resistance|immunity|vulnerability)\s+to\s+([a-z]+)(?: damage)?$/i.exec(x); if (m && DAMAGE.includes(m[2].toLowerCase())) return { kind: "defense", damage: m[2].toLowerCase(), mode: m[1].toLowerCase() };
    m = /^(.+?)\s+is\s+(at least\s+|at most\s+)?(\d{1,3})$/i.exec(x); if (m && (k = wordOf(STATS, m[1]))) return { kind: !m[2] ? "set" : /least/i.test(m[2]) ? "minimum" : "maximum", stat: k, value: Number(m[3]) };
    return bad(`"${x.slice(0, 60)}" is not a change the game knows, such as +1 saving throws, advantage on attack rolls or resistance to fire.`);
  }
  // an effect of any thing (content-effects.js): a change as above, or dice, healing or a condition; more than that is written as in a file
  function outcome(x) {
    let m = /^(\d{1,2}d\d{1,3}(?:[+-]\d{1,3})?|\d{1,3}) ([a-z]+) damage$/i.exec(x); if (m && DAMAGE.includes(m[2].toLowerCase())) return { kind: "damage", damage: m[2].toLowerCase(), dice: m[1].toLowerCase() };
    m = /^(?:regain )?(\d{1,2}d\d{1,3}(?:[+-]\d{1,3})?|\d{1,3}) (temporary )?hit points$/i.exec(x); if (m) return { kind: m[2] ? "temporary-hp" : "heal", dice: m[1].toLowerCase() };
    m = /^(ends |immune to )?(blinded|charmed|deafened|exhaustion|frightened|grappled|incapacitated|invisible|paralyzed|petrified|poisoned|prone|restrained|stunned|unconscious)$/i.exec(x);
    return m ? { kind: !m[1] ? "condition" : /^e/i.test(m[1]) ? "end-condition" : "condition-immunity", id: m[2].toLowerCase() } : change(x);
  }
  const outcomeText = o => {
    const plainly = !o || typeof o !== "object" ? String(o) : o.kind === "damage" ? `${o.dice} ${o.damage} damage` : o.kind === "heal" ? `regain ${o.dice} hit points` : o.kind === "temporary-hp" ? `${o.dice} temporary hit points` : o.kind === "condition" ? String(o.id) : o.kind === "end-condition" ? "ends " + o.id : o.kind === "condition-immunity" ? "immune to " + o.id : changeText(o);
    try { return JSON.stringify(outcome(plainly)) === JSON.stringify(o) ? plainly : JSON.stringify(o); } catch { return JSON.stringify(o); } // (words that would lose a part of it are no words for it)
  };
  const changeText = o => !o || typeof o !== "object" ? String(o) : o.kind === "add" && STATS[o.stat] ? signed(o.value) + " " + STATS[o.stat] : o.kind === "roll-mode" && ROLLS[o.roll] ? o.mode + " on " + ROLLS[o.roll] : o.kind === "defense" ? o.mode + " to " + o.damage : BOUNDS[o.kind] && STATS[o.stat] ? STATS[o.stat] + " " + BOUNDS[o.kind] + " " + o.value : JSON.stringify(o);

  // ---------- reading one answer: the value, or a FieldError that says what was expected ----------
  const bad = message => { throw new FieldError(message); };
  const decimal = v => /^[+-]?\d+(\.\d+)?$/.test(v) ? Number(v) : bad(/^\d+,\d+$/.test(v) ? `"${v}" could be a decimal or thousands. Write it with a point, or without a separator.` : `"${v}" is not a number.`);
  const parts = v => v.split(/[,;|]/).map(x => x.trim()).filter(Boolean);
  const READ = {
    line: v => v.replace(/\s+/g, " "),
    text: v => v.replace(/\r\n?/g, "\n"),
    word: v => v.toLowerCase(),
    bool: v => /^(yes|y|true|1|x)$/i.test(v) ? true : /^(no|n|false|0)$/i.test(v) ? false : bad(`"${v}" is not yes or no.`),
    whole: v => /^[+-]?\d{1,9}$/.test(v) ? Number(v) : bad(`"${v}" is not a whole number.`),
    number: decimal,
    list: v => parts(v).map(x => x.toLowerCase()),
    // "3: Shadow Step", with ". What it does" behind it if somebody says it; one in a line, or with semicolons between them
    levels: v => {
      const some = v.includes("\n") ? v.split("\n").map(x => x.trim()).filter(Boolean).reduce((out, x) => { if (out.length && !LEVEL.test(x)) out[out.length - 1] += " " + x; else out.push(x); return out; }, []) : / *[;|] *(?=(?:level *)?\d{1,2} *[:.)-])/i.test(v) || !/\. /.test(v) ? v.split(/[;|]/) : [v];
      return some.map(x => x.trim()).filter(Boolean).map(x => { const m = LEVEL.exec(x) || bad(`"${x.slice(0, 60)}" is not a level and a feature, such as 3: Shadow Step.`), t = /^(.{1,100}?)\.\s+(\S.*)$/s.exec(m[2]); return { level: Number(m[1]), name: t ? t[1] : m[2], ...(t ? { text: t[2] } : {}) }; });
    },
    changes: v => v.split(/[;\n]/).map(x => x.trim()).filter(Boolean).map(change),
    effects: v => v.split("\n").map(x => x.trim()).filter(Boolean).map(outcome),
    difficulty: v => /^\d{1,2}$/.test(v) ? Number(v) : v.replace(/\s+/g, " "),
    lasts: v => {
      const t = v.toLowerCase().replace(/^(for|lasts?|until)\s+/, "").replace(/^(the|an?)\s+/, "").replace(/\.$/, ""), m = /^(\d{1,5}) ?(rounds?|minutes?|hours?)$/.exec(t);
      if (m) return { kind: "rounds", rounds: Number(m[1]) * (m[2][0] === "r" ? 1 : m[2][0] === "m" ? 10 : 600) };
      if (/^(permanent|always|dm takes it off)$/.test(t)) return { kind: "permanent" };
      const e = Object.entries(ENDS).find(([, w]) => w.replace(/^(the|an?)\s+/, "") === t); return e ? { kind: "event", event: e[0] } : bad(`"${v.slice(0, 60)}" is not how long something lasts, such as 10 rounds, 1 minute or until a long rest.`);
    },
    names: parts,
    skills: v => parts(v).map(x => SKILLS.find(s => plain(s) === plain(x)) || bad(`"${x.slice(0, 40)}" is not one of the skills.`)),
    reach: v => { const m = /^(\d{1,4})\s*\/\s*(\d{1,4})(\s*(ft\.?|feet))?$/i.exec(v); return m ? [Number(m[1]), Number(m[2])] : bad(`"${v}" is not a weapon's range: write the normal and the long range in feet, such as 20/60.`); },
    dex: v => { const k = plain(v); return ["full", "yes", "all"].includes(k) ? "full" : ["none", "no"].includes(k) ? "none" : ["max2", "2"].includes(k) ? "max2" : bad(`"${v}" does not say how much Dexterity counts: write full, max2 or none.`); },
    abilities: v => Object.fromEntries(parts(v).map(x => { // "Dex +2, wis +1"
      const m = /^([a-z]+)\s*([+-]?\d{1,2})$/i.exec(x.replace(/^([+-]?\d{1,2})\s*([a-z]+)$/i, "$2 $1")) || bad(`"${x.slice(0, 40)}" is not an ability and a number, such as dex +2.`); return [READ.ability(m[1]), Number(m[2])]; })),
    level: v => /^cantrip$/i.test(v) ? 0 : /^(\d)(st|nd|rd|th)?( level)?$/i.test(v) ? Number(v[0]) : bad(`"${v}" is not a spell level: write 0 to 9, or cantrip.`),
    dice: v => v.replace(/\s/g, "").toLowerCase(),
    ability: v => { const a = v.toLowerCase(); return Object.values(ABILITIES).includes(a) ? a : Object.hasOwn(ABILITIES, a) ? ABILITIES[a] : bad(`"${v}" is not an ability.`); },
    cost: v => { const m = /^([\d.,]+)\s*(cp|sp|ep|gp|pp)$/i.exec(v); return m ? { amount: decimal(m[1]), unit: m[2].toLowerCase() } : bad(`"${v}" is not a price: write an amount and a coin, such as 5 gp.`); },
    components: v => { // "V, S, M (a feather)": the letters, and the material in brackets
      const m = /^([^()]*)(?:\((.*)\))?\s*$/s.exec(v), letters = m ? m[1].split(/[,;|\s]+/).filter(Boolean).map(x => x.toUpperCase()) : [];
      if (!letters.length || letters.some(x => !["V", "S", "M"].includes(x))) bad(`"${v.slice(0, 80)}" is not a list of V, S and M.`);
      return { letters: [...new Set(letters)], material: m[2] && m[2].trim() };
    },
    charges: v => { // "3", or "3, back at dawn"
      const m = /^(\d{1,3})(?:\s*[,;:]?\s*(?:back at |regained? )?(.{1,80}))?$/i.exec(v) || bad(`"${v.slice(0, 40)}" does not start with a number of charges, such as 3 or 3, back at dawn.`); return m[2] ? { max: Number(m[1]), recharge: m[2].trim() } : Number(m[1]); },
    saves: v => { const out = [...new Set(parts(v.replace(/ and /gi, ",")).map(READ.ability))]; return out.length === 2 ? out : bad("A class has two saving throws, such as Dexterity, Wisdom."); },
    armors: v => parts(v).map(x => { const k = plain(x).replace(/armou?r$/, "").replace(/^shield$/, "shields"); return ["light", "medium", "heavy", "shields"].includes(k) ? k : bad(`"${x.slice(0, 40)}" is not light, medium, heavy or shields.`); }),
    does: v => [...new Set(v.split(/[,;\n]/).map(x => x.trim().replace(/^- |\.$/g, "")).filter(Boolean).map(doing))],
    scores: v => { // "Str 8, Dex 14": a stat block's scores; one nobody says is 10
      const out = {}; for (const x of parts(v)) { const m = /^([a-z]+)\s*:?\s*(\d{1,2})(?:\s*\([+-]?\d+\))?$/i.exec(x) || bad(`"${x.slice(0, 40)}" is not an ability and its score, such as Dex 14.`); out[READ.ability(m[1])] = Number(m[2]); } return out; },
    ruling: v => { const r = improvised().actionFrom(v); return r.action ? plainRuling(r.action) : bad(r.errors[0]); }, // of an improvised action (docs/improvised-actions.md)
    entries: v => Statblock.entriesOf(v),
    monster: v => { if (v.includes(":")) return v.replace(/\s/g, ""); const id = slug(v); return id ? "srd-5-1:monster:" + id : bad(`"${v.slice(0, 40)}" is not the name of a monster.`); },
    slugs: v => parts(v).map(slug).filter(Boolean),
    casting: v => { const [type, ability] = v.split(" "); return ["full", "half", "pact"].includes(type) && ["int", "wis", "cha"].includes(ability) ? { type, ability, mode: "prepared" } : bad("Choose one of the list."); },
    pounds: v => { const m = /^(.*?)\s*(lbs?\.?|pounds?)?$/i.exec(v); return decimal(m[1]); },
  };
  // the same values as the text somebody would type
  const inLine = t => t.replace(/\s+/g, " ").trim(), signed = n => (n < 0 ? "" : "+") + n, joined = v => Array.isArray(v) ? v.join(", ") : v;
  const plainRuling = ({ id, name, guarded, say, ...a }) => a;
  const SHOW = {
    ruling: v => { if (!isObject(v)) return v; const a = improvised().readAction({ ...v, name: "Ruling" }, { ...improvised().DEFAULTS, autoSuccess: true }).action; return a ? improvised().actionText(a) : JSON.stringify(v); },
    changes: v => Array.isArray(v) ? v.map(changeText).join("\n") : v, effects: v => Array.isArray(v) ? v.map(outcomeText).join("\n") : v,
    lasts: v => !v || typeof v !== "object" ? v : v.kind === "rounds" ? v.rounds + (v.rounds === 1 ? " round" : " rounds") : v.kind === "event" && ENDS[v.event] ? "until " + ENDS[v.event] : v.kind === "permanent" ? "until the DM takes it off" : v,
    does: v => Array.isArray(v) ? v.map(x => DOES[x] || x).join("\n") : v, scores: v => isObject(v) ? Object.entries(v).map(([k, n]) => k[0].toUpperCase() + k.slice(1) + " " + n).join(", ") : v,
    entries: v => Array.isArray(v) ? v.map(e => e && e.name + ". " + e.text).join("\n") : v,
    saves: joined, armors: joined, slugs: joined, casting: v => v && typeof v === "object" ? v.type + " " + v.ability : v,
    bool: v => v === true ? "yes" : v === false ? "no" : String(v), list: joined, names: joined, skills: joined, components: joined, reach: v => Array.isArray(v) ? v.join("/") : v,
    levels: v => Array.isArray(v) ? v.map(f => f && f.level + ": " + f.name + (typeof f.text === "string" && f.text.trim() ? ". " + inLine(f.text) : "")).join("\n") : v, abilities: v => v && typeof v === "object" ? Object.entries(v).map(([k, n]) => k + " " + signed(n)).join(", ") : v,
    cost: v => v && typeof v === "object" ? v.amount + " " + v.unit : v, charges: v => v && typeof v === "object" ? [v.max ?? v.roll, v.recharge].filter(x => x !== undefined).join(", ") : v,
  };

  // ---------- the list ----------
  const YES = [["yes", "Yes"], ["no", "No"]], pick = list => list.map(v => [v, v[0].toUpperCase() + v.slice(1)]), ABILITY = Object.entries(ABILITIES).map(([k, v]) => [v, k[0].toUpperCase() + k.slice(1)]);
  const f = (key, label, how, ask, example, more = {}) => Object.freeze({ key, label, how, ask, example, ...(how === "bool" ? { options: YES } : {}), ...more });
  const TEXT = f("text", "Description", "text", "usual", "", { skip: "Players see only the numbers." });
  const EFFECTS = f("effects", "Effects", "effects", "more", "+1 Strength", { long: true, help: "One in a line, such as +1 armor class, resistance to fire, 2d6 fire damage, or poisoned." });
  const SAVE = f("save", "Saving throw", "ability", "usual", "", { options: ABILITY, skip: "Nobody rolls against it." }), DC = f("dc", "Difficulty", "difficulty", "usual", "15", { skip: "The DM says it." });
  const PAGE = f("page", "Page in the book", "whole", "more", "12"), COST = f("cost", "Price", "cost", "usual", "5 gp", { skip: "It has no price." }), WEIGHT = f("weight", "Weight in pounds", "weight", "usual", "3", { skip: "Its weight does not count." });
  const BONUS = { acBonus: "Bonus to armor class", attackBonus: "Bonus to attack rolls", damageBonus: "Bonus to damage", saveBonus: "Bonus to saving throws", abilityCheckBonus: "Bonus to ability checks", spellAttackBonus: "Bonus to spell attacks", spellDcBonus: "Bonus to spell save DC", initiativeBonus: "Bonus to initiative" };
  const bonuses = (...keys) => keys.map(k => f(k, BONUS[k], "whole", "more", "1"));
  const without = (as, says) => ({ as, skip: says });
  const CASTS = [["full", "wizard"], ["half", "paladin"], ["pact", "warlock"]];
  const FIELDS = {
    spell: [
      f("level", "Spell level", "level", "must", "", { options: [["0", "Cantrip"], ...[1, 2, 3, 4, 5, 6, 7, 8, 9].map(n => [String(n), "Level " + n])], ...without("ability", "Without a level it is kept as a rule to look up, not as a spell to cast.") }),
      f("school", "School of magic", "word", "usual", "", { options: pick(SCHOOLS) }),
      f("castingTime", "Casting time", "line", "usual", "1 action"), f("range", "Range", "line", "usual", "60 feet"),
      f("components", "Components", "components", "usual", "V, S, M (a feather)", { help: "V for voice, S for gestures, M for a material." }), f("material", "Material", "line", "more", "a feather"),
      f("duration", "Duration", "line", "usual", "Up to 1 minute"), f("concentration", "Needs concentration", "bool", "more"), f("ritual", "Can be cast as a ritual", "bool", "more"),
      f("classes", "Classes that can learn it", "list", "usual", "wizard, sorcerer", { help: "With commas between them.", skip: "No class is offered it. The DM can still give it to a hero." }),
      f("damage", "Damage", "dice", "more", "2d6"), f("damageType", "Damage type", "word", "more", "", { options: pick(DAMAGE) }),
      f("attack", "Spell attack", "word", "more", "", { options: [["ranged", "Ranged"], ["melee", "Melee"]] }), f("save", "Saving throw", "ability", "more", "", { options: ABILITY }), TEXT, PAGE],
    item: [COST, WEIGHT, f("group", "Group", "line", "more", "Adventuring gear"), f("tool", "Is a tool", "bool", "more"), f("pack", "Is a pack of several things", "bool", "more"), f("mountOrVehicle", "Is a mount or vehicle", "bool", "more"), f("capacity", "Carries, in pounds", "number", "more", "480"),
      f("type", "Kind of magic item", "line", "more", "Wondrous item"), f("category", "Category", "line", "more", "wondrous item"), f("rarity", "Rarity", "list", "more", "uncommon"), f("attunement", "Needs attunement", "bool", "more"), f("charges", "Charges", "charges", "more", "3, back at dawn"), f("consumable", "Is used up", "bool", "more"),
      ...bonuses("acBonus", "attackBonus", "damageBonus", "saveBonus", "abilityCheckBonus", "spellAttackBonus", "spellDcBonus"), EFFECTS, { ...TEXT, ask: "more" }, PAGE],
    "magic-item": [f("type", "Kind of magic item", "line", "usual", "Wondrous item"), f("category", "Category", "line", "more", "wondrous item"), f("rarity", "Rarity", "list", "usual", "", { options: pick(RARITIES) }), f("attunement", "Needs attunement", "bool", "usual", "", { skip: "It counts as one that needs none." }),
      f("charges", "Charges", "charges", "more", "3, back at dawn"), f("consumable", "Is used up", "bool", "more"), f("weight", "Weight in pounds", "weight", "more", "3"), ...bonuses("acBonus", "attackBonus", "damageBonus", "saveBonus", "abilityCheckBonus", "spellAttackBonus", "spellDcBonus"), EFFECTS, TEXT, PAGE],
    weapon: [
      f("category", "Simple or martial", "word", "must", "", { options: pick(["simple", "martial"]), ...without("item", "Without it the weapon is kept as a thing to carry, with no attack.") }), f("weaponKind", "Melee or ranged", "word", "must", "", { options: pick(["melee", "ranged"]), ...without("item", "Without it the weapon is kept as a thing to carry, with no attack.") }),
      f("damage", "Damage", "dice", "must", "1d8", without("item", "Without damage it is kept as a thing to carry, with no attack.")), f("damageType", "Damage type", "word", "must", "", { options: pick(DAMAGE), ...without("item", "Without it the weapon is kept as a thing to carry, with no attack.") }),
      f("properties", "Properties", "list", "usual", "finesse, light", { help: "With commas between them.", skip: "It has none." }), f("range", "Range, normal and long, in feet", "reach", "more", "20/60"), f("versatile", "Damage with two hands", "dice", "more", "1d10"), ...bonuses("attackBonus", "damageBonus"), COST, WEIGHT, EFFECTS, { ...TEXT, ask: "more" }],
    armor: [
      f("category", "Kind of armor", "word", "must", "", { options: pick(["light", "medium", "heavy", "shield"]), ...without("item", "Without it the armor is kept as a thing to carry that does not protect.") }), f("baseAc", "Armor class without Dexterity (a shield: 2)", "whole", "must", "14", without("item", "Without an armor class it is kept as a thing to carry that does not protect.")),
      f("dex", "Dexterity that counts", "dex", "usual", "", { options: [["full", "All of it"], ["max2", "2 at most"], ["none", "None"]], skip: "The sheet goes by the kind of armor." }), f("strength", "Strength needed", "whole", "more", "13"), f("stealthDisadvantage", "Disadvantage on Stealth", "bool", "more"), ...bonuses("acBonus"), COST, WEIGHT, EFFECTS, { ...TEXT, ask: "more" }],
    feat: [f("prerequisite", "Prerequisite", "line", "more", "Dexterity 13 or higher"), f("abilityBonus", "Ability scores that go up", "abilities", "more", "dex +1"), ...bonuses("acBonus", "saveBonus", "initiativeBonus"),
      f("speedBonus", "Feet of speed more", "whole", "more", "10"), f("hpPerLevel", "Hit points more for each level", "whole", "more", "2"), f("hpMaxBonus", "Hit points more", "whole", "more", "5"), EFFECTS, TEXT, PAGE],
    background: [f("skills", "Two skills it teaches", "skills", "must", "Insight, Religion", { help: "Two, with a comma between them.", ...without("ability", "Without its two skills it is kept as a rule to look up, not offered to new heroes.") }),
      f("toolChoices", "Tools to choose", "whole", "usual", "", { options: [["0", "None"], ["1", "One"], ["2", "Two"]], help: "Tools and languages come to two together.", skip: "The hero builder decides." }), f("languageChoices", "Languages to choose", "whole", "usual", "", { options: [["0", "None"], ["1", "One"], ["2", "Two"]], skip: "The hero builder decides." }),
      f("tools", "Tools it names", "names", "more", "Forgery kit"), f("feature", "Its feature", "line", "usual", "Shelter of the Faithful"), TEXT],
    race: [f("abilityBonus", "Ability scores that go up", "abilities", "usual", "dex +2, wis +1"), f("size", "Size", "word", "usual", "", { options: pick(["small", "medium", "large"]), skip: "It counts as medium." }), f("speed", "Speed in feet", "whole", "usual", "30", { skip: "It counts as 30 feet." }),
      f("darkvision", "Darkvision in feet", "whole", "more", "60"), f("languages", "Languages", "names", "usual", "Common, Elvish"), f("traits", "Names of its traits", "names", "usual", "Keen Senses, Trance"), f("skills", "Skills it knows", "skills", "more", "Perception"), f("tools", "Tools it knows", "names", "more", "Smith's tools"),
      f("weapons", "Weapons it knows", "names", "more", "Longsword, shortbow"), f("resistances", "Damage it resists", "list", "more", "poison"), f("hpPerLevel", "Hit points more for each level", "whole", "more", "1"), TEXT],
    subclass: [f("subclassOf", "Path of which class", "word", "must", "", { options: pick(CLASSES), ...without("ability", "Without its class it is kept as a rule to look up, not offered to heroes.") }),
      f("featuresByLevel", "Features and their levels", "levels", "must", "3: Shadow Step", { long: true, help: "One in a line: the level, a colon, the name.", ...without("ability", "Without its features it is kept as a rule to look up, not offered to heroes.") }), TEXT],
    class: [f("hitDie", "Hit die", "whole", "must", "", { options: [6, 8, 10, 12].map(n => [String(n), "d" + n]), ...without("ability", "Without a hit die it is kept as a rule to look up, not offered to heroes.") }), f("saves", "Its two saving throws", "saves", "must", "Dexterity, Wisdom", without("ability", "Without its saving throws it is kept as a rule to look up, not offered to heroes.")),
      f("skillCount", "How many skills it chooses", "whole", "must", "2", without("ability", "Without its skills it is kept as a rule to look up, not offered to heroes.")), f("skills", "Skills to choose from", "skills", "must", "Athletics, Insight, Survival", without("ability", "Without its skills it is kept as a rule to look up, not offered to heroes.")),
      f("armor", "Armor it knows", "armors", "usual", "light, medium, shields", { skip: "It knows none." }), f("weapons", "Weapons it knows", "slugs", "usual", "simple, longsword", { skip: "It knows none." }), f("tools", "Tools it knows", "slugs", "more", "Thieves' tools"),
      f("featuresByLevel", "Features and their levels", "levels", "must", "1: Carried Flame", { long: true, help: "One in a line: the level, a colon, the name.", ...without("ability", "Without its features it is kept as a rule to look up, not offered to heroes.") }),
      f("casting", "Spell slots", "casting", "more", "", { options: CASTS.flatMap(([t, as]) => ["int", "wis", "cha"].map(a => [t + " " + a, `Like a ${as}, with ${ABILITY.find(x => x[0] === a)[1]}`])) }), TEXT],
    effect: [f("operations", "What it changes", "changes", "must", "+1 saving throws", { long: true, help: "One in a line, such as advantage on attack rolls, or resistance to fire.", ...without("ability", "Without a change it is kept as a rule to look up, not as an effect to put on somebody.") }),
      f("duration", "How long it lasts", "lasts", "usual", "10 rounds", { skip: "It lasts until the DM takes it off." }), TEXT],
    // somebody with a name of their own (npc.js): their numbers are those of a monster, or written here in the fields of a stat block
    npc: [f("race", "Race", "line", "must", "Half-elf", { skip: "Somebody with a name has a race too. Without one they cannot be added." }), f("class", "Class", "word", "more", "wizard"), f("level", "Level of the class", "whole", "more", "3"), f("subclass", "Path of the class", "line", "more", "School of the Lamp"),
      f("role", "Who they are", "line", "usual", "Keeper of the harbor lamp"), f("size", "Size", "line", "more", "", { options: Statblock.SIZES.map(v => [v, v]) }), f("type", "Kind of creature", "line", "more", "humanoid"), f("alignment", "Alignment", "line", "more", "neutral good"),
      f("text", "What players may know", "text", "usual", "", { skip: "Nothing is told of them." }), f("dmNotes", "Notes for the DM only", "text", "usual", "She put the lamp out herself.", { skip: "There are none." }), f("picture", "Picture", "line", "more", "/uploads/lamp-keeper.png", { help: "Only a picture this table keeps." }),
      f("monster", "Uses the numbers of", "monster", "more", "Mage", { help: "A monster of the free rules by its name, or any by its key." }),
      ...[["ac", "Armor class", "whole", "usual", "12", "It is 10, unless they use a monster's numbers."], ["hp", "Hit points", "whole", "usual", "18", "They have 4, unless they use a monster's numbers."], ["hitDice", "Hit dice", "line", "more", "4d8"], ["speed", "Speed", "line", "more", "30 ft."], ["abilities", "Ability scores", "scores", "usual", "Str 8, Dex 14, Con 11, Int 16, Wis 12, Cha 13", "Each is 10, unless they use a monster's numbers."],
        ["saves", "Saving throws", "line", "more", "Int +5, Wis +3"], ["skills", "Skills", "line", "more", "Arcana +5"], ["vulnerabilities", "Vulnerable to", "line", "more", "fire"], ["resistances", "Resists", "line", "more", "cold"], ["immunities", "Immune to damage", "line", "more", "poison"], ["conditionImmunities", "Immune to conditions", "line", "more", "charmed"],
        ["senses", "Senses", "line", "more", "darkvision 60 ft."], ["languages", "Languages", "line", "more", "Common"], ["cr", "Challenge rating", "line", "more", "1/2"],
        ...[["traits", "Traits", "Lamp Sight. She sees in dim light as if it were bright."], ["actions", "Actions", "Dagger. Melee Weapon Attack: +4 to hit, reach 5 ft., one target. Hit: 4 (1d4 + 2) piercing damage."], ["reactions", "Reactions", "Shutter. She closes the lamp when somebody comes near."]].map(([k, l, e]) => [k, l, "entries", "more", e])]
        .map(([k, label, how, ask, example, skip]) => f("statBlock/" + k, label, how, ask, example, { ...(skip ? { skip } : {}), ...(how === "entries" ? { long: true } : {}) }))],
    condition: [f("does", "What it does", "does", "usual", "Disadvantage on its attack rolls, Speed 0", { long: true, help: "One in a line, from the list on the page of standard formats.", skip: "It is a label, with no effect on any roll." }), TEXT],
    ability: [EFFECTS, TEXT],
    poison: [f("type", "How it gets in", "word", "usual", "", { options: pick(["contact", "ingested", "inhaled", "injury"]) }), COST, SAVE, DC, { ...EFFECTS, ask: "usual" }, TEXT, PAGE],
    disease: [f("starts", "How somebody catches it", "line", "usual", "the bite of a rat"), f("lasts", "How long it lasts, and what ends it", "line", "usual", "until three saving throws succeed"), SAVE, DC, { ...EFFECTS, ask: "usual" }, TEXT, PAGE],
    trap: [f("type", "Kind of trap", "word", "usual", "", { options: pick(["mechanical", "magic", "hazard"]) }), f("starts", "What sets it off", "line", "usual", "stepping on the loose plank"), f("detect", "How it is found", "line", "usual", "DC 15 Wisdom (Perception)"), f("disarm", "How it is taken away", "line", "usual", "DC 15 Dexterity with thieves' tools"),
      SAVE, DC, { ...EFFECTS, ask: "usual" }, TEXT, PAGE],
    madness: [f("type", "Kind of madness", "word", "usual", "", { options: [["short-term", "Short-term"], ["long-term", "Long-term"], ["indefinite", "Indefinite"]] }), f("lasts", "How long it lasts, and what ends it", "line", "usual", "1d10 minutes"), SAVE, DC, { ...EFFECTS, ask: "usual" }, TEXT, PAGE],
    // what has no place among the rules of the game
    mechanic: [f("group", "Group", "line", "more", "Harbor tides"), f("ruling", "Ruling for Try Something Cool", "ruling", "more", "Roll: Athletics, DC 15 | Costs: 1 action | On: creature within 5 feet | Works: prone | Fails: hero prone | Often: once per encounter", { long: true, help: "Heroes can choose it under Try Something Cool. Its parts are Roll, Costs, On, Works, Fails and Often, each on a line of its own or with a | between them." }), EFFECTS, TEXT, PAGE],
    lore: [f("group", "Group", "line", "more", "Harbor songs"), TEXT, PAGE],
  };
  for (const list of Object.values(FIELDS)) Object.freeze(list); Object.freeze(FIELDS);
  const CALLED = { spell: "Spell", item: "Item", "magic-item": "Magic item", weapon: "Weapon", armor: "Armor", feat: "Feat", background: "Background", race: "Race", subclass: "Path of a class", ability: "Rule or feature", monster: "Monster", class: "Class", effect: "Effect", npc: "NPC", condition: "Condition", poison: "Poison", disease: "Disease", trap: "Trap", madness: "Madness", mechanic: "Campaign rule", lore: "Story text" };
  const of = kind => Object.hasOwn(FIELDS, kind) ? FIELDS[kind] : [], fieldOf = (kind, key) => of(kind).find(x => x.key === key);
  function read(kind, key, text) {
    const d = fieldOf(kind, key) || bad("This kind has no such field."), v = valueOf(d, String(text).trim());
    const out = d.how === "weight" ? READ.pounds(v) : d.how === "components" ? READ.components(v).letters : READ[d.how](v);
    if (d.options && !["list", "level", "whole", "bool", "dex", "casting", "changes", "lasts"].includes(d.how) && !d.options.some(([x]) => x === out)) bad(`Choose one of: ${d.options.map(o => o[1]).join(", ")}.`);
    if (d.how === "dice" && !/^(\d{1,2}d\d{1,3}|\d{1,3})([+-](\d{1,2}d\d{1,3}|\d{1,3})){0,3}$/.test(out)) bad(`"${v.slice(0, 40)}" is not dice, such as 2d6 or 1d8+2.`);
    return out;
  }
  const show = (kind, key, v) => { const d = fieldOf(kind, key); if (v === undefined || v === null) return ""; const s = d && Object.hasOwn(SHOW, d.how) ? SHOW[d.how](v) : v; return typeof s === "object" ? JSON.stringify(s) : String(s); };

  // ---------- the boxes of an entry ----------
  const NAME = Object.freeze({ key: "", label: "Name", how: "line", ask: "must", example: "", skip: "Without a name it cannot be added." });
  const isObject = v => !!v && typeof v === "object" && !Array.isArray(v), dataOf = raw => isObject(raw.data) ? raw.data : {};
  // a key with a slash is a field inside another: "statBlock/ac"
  const at = (data, key) => { const [a, b] = key.split("/"); return b ? isObject(data[a]) ? data[a][b] : undefined : data[a]; };
  const put = (data, key, v) => { const [a, b] = key.split("/"); if (!b) { if (v === undefined) delete data[a]; else data[a] = v; return; } const { [b]: _was, ...rest } = isObject(data[a]) ? data[a] : {}; if (v !== undefined) rest[b] = v; if (Object.keys(rest).length) data[a] = rest; else delete data[a]; };
  const flat = raw => ({ ...dataOf(raw), name: raw.name });
  const errors = findings => (findings || []).filter(x => x.severity === "error"), rootOf = path => { const m = /^(\/name|\/data\/[^/]+)/.exec(path || ""); return m ? m[1] : path || ""; };
  const boxOf = (kind, path) => { const m = /^\/data\/([^/]+\/[^/]+)/.exec(path || ""); return m && fieldOf(kind, m[1]) ? "/data/" + m[1] : rootOf(path); };
  const empty = v => v === undefined || v === null || v === "" || Array.isArray(v) && !v.length;
  const skipOf = d => { const s = d.skip || "It is left empty."; return s[0].toLowerCase() + s.slice(1).replace(/\.$/, ""); }; // (it follows "Leave it empty to skip: ")
  const labelOf = (d, v) => ((d.options || []).find(o => o[0] === v) || [, ""])[1], valueOf = (d, text) => ((d.options || []).find(o => o[1].toLowerCase() === text.toLowerCase()) || [text])[0];
  // The boxes are drawn by client/import-gaps.js. found marks a field that was read and can be put right, optional one that may stay empty.
  // set aside (raw.left): the paths somebody chose to leave empty, so that they are not asked for again
  function gaps(raw, findings = []) {
    if (raw.kind === "monster") { // (a value that is there and will not do says why)
      const said = new Map(errors(findings).map(x => [x.path, x.message])); return Statblock.gaps(flat(raw), errors(findings)).filter(g => !(raw.left || []).includes(g.path)).map(g => !g.optional && g.value && said.has(g.path) ? { ...g, why: said.get(g.path) } : g);
    }
    const said = new Map(errors(findings).map(x => [boxOf(raw.kind, x.path), x.message])), data = dataOf(raw), left = raw.left || [];
    return [NAME, ...of(raw.kind)].map(d => {
      const path = d.key ? "/data/" + d.key : "/name", v = d.key ? at(data, d.key) : raw.name, why = said.get(path), missing = empty(v), open = !!why || (missing && d.ask !== "more" && !left.includes(path) && !(raw.kind === "npc" && data.monster && d.key.startsWith("statBlock/"))); // (whoever has the numbers of a monster needs none)
      const now = d.key ? show(raw.kind, d.key, v) : String(v || ""), known = !d.options || !now || d.options.some(([x]) => x === now);
      return { path, label: d.label, help: [d.help, d.example && "For example: " + d.example].filter(Boolean).join(" "), box: d.options && known ? "choice" : d.how === "text" || d.long ? "long" : ["whole", "number"].includes(d.how) ? "number" : "text",
        ...(d.options && known ? { options: d.options.map(o => o[1]) } : {}), value: d.options && known ? labelOf(d, now) : now, skip: skipOf(d), ...(why && !missing ? { why } : {}), ...(open ? {} : { optional: true, ...(missing ? {} : { found: true }) }) };
    });
  }
  // Why an entry cannot be used, whatever is typed: a class's paths or a reference have no boxes.
  function stuck(raw, findings = []) {
    const boxes = new Set(gaps(raw, findings).map(g => g.path)); return [...new Set(errors(findings).filter(x => !boxes.has(raw.kind === "monster" ? x.path : boxOf(raw.kind, x.path))).map(x => x.message))];
  }
  function fill(raw, findings = [], answers = {}) {
    if (raw.kind === "monster") {
      const boxes = gaps(raw, findings), done = Statblock.fill(flat(raw), errors(findings), answers), { name, ...data } = done.raw, left = boxes.filter(g => !g.optional && !String(answers[g.path] ?? "").trim()).map(g => g.path);
      return { raw: { ...raw, name, data, ...(left.length || raw.left ? { left: [...(raw.left || []), ...left] } : {}) }, skipped: done.skipped, wrong: {} };
    }
    const boxes = gaps(raw, findings), out = { ...raw, data: { ...dataOf(raw) }, left: [...(raw.left || [])] }, skipped = [], wrong = {}; let as = null;
    for (const g of boxes) {
      if (!Object.hasOwn(answers, g.path)) continue;
      const text = String(answers[g.path] ?? "").trim(), key = g.path === "/name" ? "" : g.path.slice(6), d = key ? fieldOf(raw.kind, key) : NAME;
      if (g.optional && text === g.value.trim()) continue;
      out.left = out.left.filter(p => p !== g.path);
      if (!text) {
        if (!key) { wrong[g.path] = "It needs a name."; continue; }
        put(out.data, key); if (d.ask !== "more") out.left.push(g.path); if (!g.optional || d.ask === "must") skipped.push(d.label + ": " + g.skip + "."); if (d.as) as = d.as; continue;
      }
      try {
        if (!key) { out.name = READ.line(text).slice(0, 80); if (raw.kind === "condition" && raw.id === slug(raw.name)) delete out.id; } else put(out.data, key, kept(d.how, at(out.data, key), read(raw.kind, key, text))); // (a condition named as one of the game's gets another id with its other name)
        if (d.how === "components") { const m = READ.components(text).material; if (m) out.data.material = m; }
      } catch (e) { if (!(e instanceof FieldError)) throw e; wrong[g.path] = e.message; }
    }
    if (as && !Object.keys(wrong).length) return { raw: turned(out, as), skipped, wrong };
    if (!out.left.length) delete out.left;
    return { raw: out, skipped, wrong };
  }
  // A box shows a feature's text in one line, and of a class's spells not how many: the paragraphs and the numbers stay when the box is changed.
  function kept(how, before, now) {
    if (how === "levels" && Array.isArray(before)) return now.map(f => { const same = before.find(b => b && plain(b.name) === plain(f.name)); return same && typeof same.text === "string" && f.text && inLine(same.text) === inLine(f.text) ? { ...f, text: same.text } : f; });
    return how === "casting" && isObject(before) ? { ...before, ...now, mode: before.mode || "prepared" } : now;
  }
  // The same thing as a plainer kind, with whatever that one has room for. What it has no room for goes into its text.
  function turned(raw, kind) {
    const data = {}, lost = [], texts = (Array.isArray(raw.data.featuresByLevel) ? raw.data.featuresByLevel : []).filter(x => x && x.text).map(x => x.name + ". " + x.text); for (const [k, v] of Object.entries(raw.data)) if (fieldOf(kind, k)) data[k] = v; else if (!empty(v)) lost.push(((fieldOf(raw.kind, k) || {}).label || k) + ": " + show(raw.kind, k, v).replace(/\n/g, "; "));
    if (lost.length) data.text = [lost.join(". ") + ".", data.text, ...texts].filter(Boolean).join("\n\n").slice(0, 15000);
    const { left, ...rest } = raw; return { ...rest, kind, data, ...(left && kind !== "ability" ? { left: of(kind).filter(d => d.ask !== "more" && empty(data[d.key])).map(d => "/data/" + d.key) } : { left: ["/data/text"] }) };
  }
  return { DOES, at, put, of, read, show, gaps, fill, stuck, turned, READ, FieldError, plain, slug, called: k => CALLED[k] || k, KINDS: Object.freeze(Object.keys(FIELDS)), SKILLS, SCHOOLS, DAMAGE, CLASSES, PROPERTIES, RARITIES, ABILITIES };
});
